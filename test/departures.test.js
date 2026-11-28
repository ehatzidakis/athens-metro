import test from 'node:test';
import assert from 'node:assert/strict';
import { trainsFor, clock, waitParts, previousStop, segmentSeconds, progress } from '../public/departures.js';
import { stationList, directionsFor, FAVORITES } from '../public/stations.js';

// Trimmed real response for ΣΥΝΤΑΓΜΑ, captured 2026-11-27 ~00:33 Athens (some rows added for coverage).
const syntagma = {
  stop: 'ΣΥΝΤΑΓΜΑ', indicative: true,
  departures: [
    { line: 'M2', headsign: 'ΑΝΘΟΥΠΟΛΗ', t: '24:37', in_s: 274 },
    { line: 'M3', headsign: 'Δ. ΠΛΑΚΕΝΤΙΑΣ', t: '24:38', in_s: 317 },
    { line: 'M3', headsign: 'ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ', t: '24:40', in_s: 422 },
    { line: 'M2', headsign: 'ΕΛΛΗΝΙΚΟ', t: '24:46', in_s: 788 },
    { line: 'M3', headsign: 'Δ. ΠΛΑΚΕΝΤΙΑΣ', t: '24:50', in_s: 1037 },
    { line: 'M2', headsign: 'ΣΕΠΟΛΙΑ', t: '24:50', in_s: 1054 },
    { line: 'M3', headsign: 'ΕΛ. ΒΕΝΙΖΕΛΟΣ', t: '24:52', in_s: 1200 },
    { line: 'M2', headsign: 'ΑΓ. ΔΗΜΗΤΡΙΟΣ', t: '24:58', in_s: 1500 },
    { line: 'M3', headsign: 'ΜΟΝΑΣΤΗΡΑΚΙ', t: '24:59', in_s: 1560 },
    { line: 'T6', headsign: 'Πικροδάφνη', t: '24:39', in_s: 300 },
  ],
};
const station = stationList().find((s) => s.api === 'ΣΥΝΤΑΓΜΑ');
const dir = (key) => directionsFor(station).find((d) => d.key === key);

test('station list hides unverified names and merges interchanges', () => {
  assert.deepEqual(station.lines, ['M2', 'M3']);
  assert.ok(!stationList().some((s) => s.api.endsWith('?')));
  assert.equal(stationList().find((s) => s.api === 'Δ. ΠΛΑΚΕΝΤΙΑΣ').name, 'ΔΟΥΚΙΣΣΗΣ ΠΛΑΚΕΝΤΙΑΣ');
});

test('interchange has two directions per line; a terminus has one', () => {
  assert.deepEqual(directionsFor(station).map((d) => d.key),
    ['M2|ΑΝΘΟΥΠΟΛΗ', 'M2|ΕΛΛΗΝΙΚΟ', 'M3|ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ', 'M3|ΕΛ. ΒΕΝΙΖΕΛΟΣ']);
  const kifisia = stationList().find((s) => s.api === 'ΚΗΦΙΣΙΑ');
  assert.deepEqual(directionsFor(kifisia).map((d) => d.key), ['M1|ΠΕΙΡΑΙΑΣ']);
});

test('short runs count toward their direction', () => {
  const r = trainsFor(syntagma, station, dir('M2|ΑΝΘΟΥΠΟΛΗ'));
  assert.deepEqual(r.map((x) => x.headsign), ['ΑΝΘΟΥΠΟΛΗ', 'ΣΕΠΟΛΙΑ']);
  assert.equal(r[1].shortRun, true);
  const e = trainsFor(syntagma, station, dir('M2|ΕΛΛΗΝΙΚΟ'));
  assert.deepEqual(e.map((x) => x.headsign), ['ΕΛΛΗΝΙΚΟ', 'ΑΓΙΟΣ ΔΗΜΗΤΡΙΟΣ']);
});

test('airport-bound M3 includes Plakentias short runs, not trams', () => {
  const r = trainsFor(syntagma, station, dir('M3|ΕΛ. ΒΕΝΙΖΕΛΟΣ'));
  assert.deepEqual(r.map((x) => x.clock), ['00:38', '00:50', '00:52']);
  const w = trainsFor(syntagma, station, dir('M3|ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ'));
  assert.deepEqual(w.map((x) => x.headsign), ['ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ', 'ΜΟΝΑΣΤΗΡΑΚΙ']);
});

test('countdown subtracts time since fetch and drops departed trains', () => {
  const r = trainsFor(syntagma, station, dir('M3|ΕΛ. ΒΕΝΙΖΕΛΟΣ'), 400);
  assert.equal(r[0].inSeconds, 637);
});

test('clock wraps after midnight', () => {
  assert.equal(clock('24:43'), '00:43');
  assert.equal(clock('05:06'), '05:06');
});

test('waits over an hour show hours and minutes', () => {
  assert.deepEqual(waitParts(29), []);
  assert.deepEqual(waitParts(59 * 60 + 59), [['59:30', 'min']]);
  assert.deepEqual(waitParts(3600), [[1, 'h']]);
  assert.deepEqual(waitParts(75 * 60 + 20), [[1, 'h'], [15, 'min']]);
  assert.deepEqual(waitParts(14870), [[4, 'h'], [7, 'min']]);
});

test('every favourite is a known station', () => {
  const apis = stationList().map((s) => s.api);
  for (const f of FAVORITES) assert.ok(apis.includes(f), f);
});

test('under an hour counts down in 30-second steps', () => {
  assert.deepEqual(waitParts(180), [[3, 'min']]);
  assert.deepEqual(waitParts(179), [['2:30', 'min']]);
  assert.deepEqual(waitParts(150), [['2:30', 'min']]);
  assert.deepEqual(waitParts(149), [[2, 'min']]);
  assert.deepEqual(waitParts(45), [['0:30', 'min']]);
  assert.deepEqual(waitParts(30), [['0:30', 'min']]);
});

test('previous stop follows the direction and skips unknown stations', () => {
  assert.equal(previousStop(station, dir('M2|ΕΛΛΗΝΙΚΟ')), 'ΠΑΝΕΠΙΣΤΗΜΙΟ');
  assert.equal(previousStop(station, dir('M2|ΑΝΘΟΥΠΟΛΗ')), 'ΑΚΡΟΠΟΛΗ');
  const meta = stationList().find((s) => s.api === 'ΜΕΤΑΞΟΥΡΓΕΙΟ');
  const toEll = directionsFor(meta).find((d) => d.key === 'M2|ΕΛΛΗΝΙΚΟ');
  assert.equal(previousStop(meta, toEll), 'ΑΤΤΙΚΗ'); // ΛΑΡΙΣΑ is unverified, skipped
  const kifisia = stationList().find((s) => s.api === 'ΚΗΦΙΣΙΑ');
  assert.equal(previousStop(kifisia, directionsFor(kifisia)[0]), null);
});

test('segment time comes from the previous stop timetable', () => {
  const train = trainsFor(syntagma, station, dir('M2|ΕΛΛΗΝΙΚΟ'))[0]; // in 788 s
  const prev = { departures: [
    { line: 'M2', headsign: 'ΕΛΛΗΝΙΚΟ', t: '24:44', in_s: 690 },
    { line: 'M2', headsign: 'ΕΛΛΗΝΙΚΟ', t: '24:32', in_s: 0 },
    { line: 'M2', headsign: 'ΑΝΘΟΥΠΟΛΗ', t: '24:45', in_s: 760 },
  ] };
  assert.equal(segmentSeconds(train, dir('M2|ΕΛΛΗΝΙΚΟ'), prev), 98);
  assert.equal(segmentSeconds(train, dir('M2|ΕΛΛΗΝΙΚΟ'), { departures: [] }), null);
});

test('progress is 0 before the previous stop and fills to 1 on arrival', () => {
  assert.deepEqual(progress({ inSeconds: 300 }, 120), { fraction: 0, waitingAtPrev: 180 });
  assert.deepEqual(progress({ inSeconds: 60 }, 120), { fraction: 0.5, waitingAtPrev: 0 });
  assert.deepEqual(progress({ inSeconds: -5 }, 120), { fraction: 1, waitingAtPrev: 0 });
});
