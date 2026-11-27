import { nextDepartures, athensParts } from './schedule.js';

const LINE_COLORS = { 1: '#00A651', 2: '#E2231A', 3: '#0072BC' };
const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const data = await fetch('data/metro.json').then((r) => r.json());
$('sample').hidden = !data.sample;
$('generated').textContent = `Data built ${new Date(data.generated).toLocaleDateString('en-GB')}.`;

let station = data.stations.find((s) => s.name === store.get('station')) ?? data.stations[0];
let dirKey = store.get('dir');

for (const s of data.stations) {
  const o = new Option(`${s.name}  ·  ${s.lines.map((l) => 'M' + l).join(' ')}`, s.name);
  $('station').add(o);
}
$('station').value = station.name;
$('station').addEventListener('change', (e) => {
  station = data.stations.find((s) => s.name === e.target.value);
  store.set('station', station.name);
  renderDirs();
});

function renderDirs() {
  if (!station.dirs.some((d) => d.key === dirKey)) dirKey = station.dirs[0]?.key;
  $('dirs').replaceChildren(...station.dirs.map((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'radio';
    b.ariaChecked = String(d.key === dirKey);
    b.style.setProperty('--line', d.color ?? LINE_COLORS[d.line] ?? '#888');
    b.innerHTML = `<span class="pill">M${d.line}</span><span>to ${d.headsign}</span>`;
    b.onclick = () => { dirKey = d.key; store.set('dir', dirKey); renderDirs(); };
    return b;
  }));
  renderTrains();
}

function renderTrains() {
  const now = new Date();
  const { sec } = athensParts(now);
  $('clock').textContent = `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}`;
  const dir = station.dirs.find((d) => d.key === dirKey);
  if (!dir) { $('trains').replaceChildren(); return; }
  const trains = nextDepartures(data.services, dir, now, 3);
  if (!trains.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No more trains scheduled.';
    $('trains').replaceChildren(li);
    return;
  }
  $('trains').replaceChildren(...trains.map((t) => {
    const li = document.createElement('li');
    const min = Math.floor(t.inSeconds / 60);
    li.innerHTML = `<span class="mins">${min < 1 ? 'now' : `${min}<small> min</small>`}</span><span class="at">${t.clock}</span>`;
    return li;
  }));
}

renderDirs();
setInterval(renderTrains, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderTrains(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
