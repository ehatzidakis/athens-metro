#!/usr/bin/env node
// Turns a STASY (Athens metro) GTFS feed into one compact JSON file the page reads.
//
// Usage:
//   node scripts/build-data.mjs <path-to-gtfs.zip | path-to-extracted-folder> [out.json]
//
// The feed is published on data.gov.gr (search "ΣΤΑΣΥ GTFS"). If the download is a
// .rar, extract it first and pass the folder.
//
// Output shape (all times are seconds after midnight; GTFS allows > 24h for
// trips that run past midnight):
// {
//   generated: ISO date,
//   services: { [serviceId]: { days: [Mon..Sun 0/1], start: "YYYYMMDD", end: "YYYYMMDD", add: [...], remove: [...] } },
//   stations: [ { name, lines: ["1"], dirs: [ { key, line, color, headsign, deps: { [serviceId]: [delta-encoded seconds] } } ] } ]
// }

import fs from 'node:fs';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';

const [, , input, outArg] = process.argv;
if (!input) {
  console.error('Usage: node scripts/build-data.mjs <gtfs.zip | folder> [out.json]');
  process.exit(1);
}
const out = outArg ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'data', 'metro.json');

function loadFiles(p) {
  const files = {};
  if (fs.statSync(p).isDirectory()) {
    for (const f of fs.readdirSync(p)) if (f.endsWith('.txt')) files[f] = fs.readFileSync(path.join(p, f), 'utf8');
  } else {
    const z = unzipSync(fs.readFileSync(p));
    for (const [name, data] of Object.entries(z)) if (name.endsWith('.txt')) files[path.basename(name)] = strFromU8(data);
  }
  return files;
}

// Small CSV parser that handles quoted fields and a BOM.
function parseCsv(text = '') {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  const h = head.map((s) => s.trim());
  return body.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const toSec = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + (s || 0); };

const files = loadFiles(input);
for (const need of ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt']) {
  if (!files[need]) { console.error(`Missing ${need} in feed`); process.exit(1); }
}

const stops = new Map(parseCsv(files['stops.txt']).map((s) => [s.stop_id, s]));
const routes = new Map(parseCsv(files['routes.txt']).map((r) => [r.route_id, r]));
const trips = new Map(parseCsv(files['trips.txt']).map((t) => [t.trip_id, t]));

// Services
const services = {};
for (const c of parseCsv(files['calendar.txt'])) {
  services[c.service_id] = {
    days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => Number(c[d] || 0)),
    start: c.start_date, end: c.end_date, add: [], remove: [],
  };
}
for (const d of parseCsv(files['calendar_dates.txt'])) {
  const s = (services[d.service_id] ??= { days: [0, 0, 0, 0, 0, 0, 0], start: '', end: '', add: [], remove: [] });
  (d.exception_type === '1' ? s.add : s.remove).push(d.date);
}

// Group stop_times by trip to find each trip's last stop (fallback headsign).
const byTrip = new Map();
for (const st of parseCsv(files['stop_times.txt'])) {
  const time = st.departure_time || st.arrival_time;
  if (!time) continue;
  let arr = byTrip.get(st.trip_id);
  if (!arr) byTrip.set(st.trip_id, (arr = []));
  arr.push({ stop: st.stop_id, seq: Number(st.stop_sequence), t: toSec(time) });
}

const stationName = (stopId) => {
  const s = stops.get(stopId);
  if (!s) return stopId;
  const parent = s.parent_station && stops.get(s.parent_station);
  return (parent?.stop_name || s.stop_name).trim();
};
const lineName = (r) => (r.route_short_name || r.route_long_name || r.route_id).replace(/^M/i, '').trim();

const stations = new Map(); // name -> { name, lines:Set, dirs: Map }
for (const [tripId, sts] of byTrip) {
  const trip = trips.get(tripId);
  if (!trip) continue;
  const route = routes.get(trip.route_id) ?? { route_id: trip.route_id };
  sts.sort((a, b) => a.seq - b.seq);
  const last = sts[sts.length - 1];
  const headsign = trip.trip_headsign || stationName(last.stop);
  const line = lineName(route);
  for (const st of sts.slice(0, -1)) { // the last stop has no departure
    const name = stationName(st.stop);
    let station = stations.get(name);
    if (!station) stations.set(name, (station = { name, lines: new Set(), dirs: new Map() }));
    station.lines.add(line);
    const key = `${line}|${headsign}`;
    let dir = station.dirs.get(key);
    if (!dir) station.dirs.set(key, (dir = { key, line, color: route.route_color ? `#${route.route_color}` : null, headsign, deps: {} }));
    (dir.deps[trip.service_id] ??= []).push(st.t);
  }
}

const deltaEncode = (arr) => {
  arr.sort((a, b) => a - b);
  const outArr = [];
  let prev = 0;
  for (const t of arr) { if (outArr.length && t === prev) continue; outArr.push(t - prev); prev = t; }
  return outArr;
};

const result = {
  generated: new Date().toISOString(),
  sample: process.env.SAMPLE === '1',
  services,
  stations: [...stations.values()]
    .map((s) => ({
      name: s.name,
      lines: [...s.lines].sort(),
      dirs: [...s.dirs.values()]
        .map((d) => ({ ...d, deps: Object.fromEntries(Object.entries(d.deps).map(([k, v]) => [k, deltaEncode(v)])) }))
        .sort((a, b) => a.line.localeCompare(b.line) || a.headsign.localeCompare(b.headsign)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'el')),
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(result));
console.log(`Wrote ${out}: ${result.stations.length} stations, ${Object.keys(services).length} services, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
