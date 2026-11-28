import { stationList, directionsFor, display, FAVORITES } from './stations.js';
import { API, trainsFor, waitParts, previousStop, segmentSeconds, progress, DEFAULT_SEGMENT_S } from './departures.js';

const REFRESH_MS = 3_000; // API allows 3 requests/second; one every 3 s is well within it
const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const stations = stationList();
let station = stations.find((s) => s.api === store.get('station')) ?? stations.find((s) => s.api === 'ΣΥΝΤΑΓΜΑ');
let dirKey = store.get('dir');
let latest = null; // { response, fetchedAt, stale }
let inFlight = false;
let prev = null; // previous stop's response, for the travel time to this station: { api, response, fetchedAt }
const PREV_REFRESH_MS = 30_000;

const option = (s) => new Option(`${s.name}  ·  ${s.lines.join(' ')}`, s.api);
const group = (label, list) => { const g = document.createElement('optgroup'); g.label = label; g.append(...list.map(option)); return g; };
$('station').append(
  group('Favourites', FAVORITES.map((api) => stations.find((s) => s.api === api)).filter(Boolean)),
  group('All stations', stations.filter((s) => !FAVORITES.includes(s.api))),
);
$('station').value = station.api;
$('station').addEventListener('change', (e) => {
  station = stations.find((s) => s.api === e.target.value);
  store.set('station', station.api);
  latest = null;
  renderDirs();
  load();
});

function renderDirs() {
  const dirs = directionsFor(station);
  if (!dirs.some((d) => d.key === dirKey)) dirKey = dirs[0]?.key;
  $('dirs').replaceChildren(...dirs.map((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(d.key === dirKey));
    b.style.setProperty('--line', d.color);
    b.innerHTML = `<span class="pill">${d.line}</span><span>to ${display(d.terminus)}</span>`;
    b.onclick = () => { dirKey = d.key; store.set('dir', dirKey); renderDirs(); load(); };
    return b;
  }));
  render();
}

async function load() {
  if (inFlight || document.hidden) return; // no overlapping requests, none while the app is in the background
  inFlight = true;
  try {
    await fetchStation();
    await fetchPrevious(); // sequential, so at most one request at a time
  } finally { inFlight = false; }
}

async function fetchStation() {
  const api = station.api;
  const cacheKey = `resp:${api}`;
  try {
    const res = await fetch(`${API}?stop=${encodeURIComponent(api)}&n=12`, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status === 429 ? 'Too many requests, retrying soon' : `Server said ${res.status}`);
    const response = await res.json();
    if (api !== station.api) return; // user switched station meanwhile
    latest = { response, fetchedAt: Date.now(), stale: false };
    store.set(cacheKey, latest);
  } catch (err) {
    if (api !== station.api) return;
    const saved = store.get(cacheKey);
    latest = saved ? { ...saved, stale: true, error: err.message } : { response: null, error: err.message };
  }
  render();
}

async function fetchPrevious() {
  const dir = directionsFor(station).find((d) => d.key === dirKey);
  const api = dir && previousStop(station, dir);
  if (!api || (prev?.api === api && Date.now() - prev.fetchedAt < PREV_REFRESH_MS)) return;
  try {
    const res = await fetch(`${API}?stop=${encodeURIComponent(api)}&n=12`, { cache: 'no-store' });
    if (res.ok) prev = { api, response: await res.json(), fetchedAt: Date.now() };
  } catch { /* keep the old one; the bar falls back to a 2-minute guess */ }
  render();
}

function renderJourney(dir, train) {
  const prevApi = previousStop(station, dir);
  const bar = $('journey');
  if (!train || !prevApi) { bar.hidden = true; return; }
  const prevResp = prev?.api === prevApi ? prev : null;
  const segment = segmentSeconds(train, dir, prevResp?.response, prevResp ? Math.round((Date.now() - prevResp.fetchedAt) / 1000) : 0)
    ?? DEFAULT_SEGMENT_S;
  const { fraction, waitingAtPrev } = progress(train, segment);
  bar.hidden = false;
  bar.style.setProperty('--line', dir.color);
  $('train').style.left = `${(fraction * 100).toFixed(1)}%`;
  $('jPrev').textContent = display(prevApi);
  $('jHere').textContent = station.name;
  $('jText').textContent = fraction >= 1 ? 'Arriving'
    : waitingAtPrev > 0 ? `Reaches ${display(prevApi)} in ${fmt(waitingAtPrev)}`
    : 'On its way';
}

const fmt = (s) => { const p = waitParts(s); return p.length ? p.map(([v, u]) => `${v} ${u}`).join(' ') : 'under 30 s'; };

function render() {
  const athens = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  $('clock').textContent = athens.format(new Date());

  const dir = directionsFor(station).find((d) => d.key === dirKey);
  if (!latest?.response || !dir) $('journey').hidden = true;
  if (!latest || !dir) { $('trains').replaceChildren(row('Loading…')); $('status').textContent = ''; return; }
  if (!latest.response) { $('trains').replaceChildren(row(`Couldn’t load departures. ${latest.error}.`)); $('status').textContent = ''; return; }

  const elapsed = Math.round((Date.now() - latest.fetchedAt) / 1000);
  const trains = trainsFor(latest.response, station, dir, elapsed, 3);
  renderJourney(dir, trains[0]);
  $('trains').replaceChildren(...(trains.length ? trains.map((t) => {
    const li = document.createElement('li');
    const parts = waitParts(t.inSeconds);
    const wait = parts.length ? parts.map(([v, unit]) => `${v}<small> ${unit}</small>`).join(' ') : 'now';
    li.innerHTML = `<span class="mins">${wait}</span>
      <span class="right"><span class="at">${t.clock}</span>${t.shortRun ? `<span class="via">to ${t.headsign}</span>` : ''}</span>`;
    return li;
  }) : [row('No trains in the next few hours.')]));

  const ago = elapsed < 10 ? 'just now' : elapsed < 60 ? `${elapsed} s ago` : `${Math.floor(elapsed / 60)} min ago`;
  $('status').textContent = latest.stale
    ? `Offline (${latest.error}). Showing times saved ${ago}.`
    : `Updated ${ago}.`;
}

function row(text) {
  const li = document.createElement('li');
  li.className = 'empty';
  li.textContent = text;
  return li;
}

renderDirs();
load();
setInterval(load, REFRESH_MS);
setInterval(render, 1_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
