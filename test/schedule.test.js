import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextDepartures, shiftDate, athensParts } from '../public/schedule.js';

const services = {
  WK: { days: [1, 1, 1, 1, 1, 0, 0], start: '20260101', end: '20271231', add: [], remove: ['20261225'] },
  WE: { days: [0, 0, 0, 0, 0, 1, 1], start: '20260101', end: '20271231', add: ['20261225'], remove: [] },
};
// 08:00, 08:05, 08:10, 08:15 weekdays; 10:00, 10:10 weekends; 24:20 (00:20 next day) weekdays
const dir = { deps: { WK: [28800, 300, 300, 300, 57900], WE: [36000, 600] } };

// Athens is UTC+2 in winter.
const at = (iso) => new Date(iso);

test('shiftDate handles month ends and weekdays', () => {
  assert.deepEqual(shiftDate('20261130', 1), { ymd: '20261201', weekday: 1 }); // Tue
  assert.deepEqual(shiftDate('20270101', -1), { ymd: '20261231', weekday: 3 }); // Thu
});

test('uses Athens time even though the test machine may be UTC', () => {
  assert.equal(athensParts(at('2026-11-27T06:00:00Z')).sec, 8 * 3600);
});

test('next three on a weekday morning', () => {
  const r = nextDepartures(services, dir, at('2026-11-27T05:59:00Z')); // Fri 07:59 Athens
  assert.deepEqual(r.map((x) => x.clock), ['08:00', '08:05', '08:10']);
  assert.equal(r[0].inSeconds, 60);
});

test('weekend service on Saturday', () => {
  const r = nextDepartures(services, dir, at('2026-11-28T06:00:00Z')); // Sat 08:00
  // Saturday 10:00, 10:10, then Sunday 10:00
  assert.deepEqual(r.map((x) => x.clock), ['10:00', '10:10', '10:00']);
});

test('holiday exception swaps weekday for weekend service', () => {
  const r = nextDepartures(services, dir, at('2026-12-25T06:00:00Z')); // Fri, Christmas
  assert.equal(r[0].clock, '10:00');
});

test('after-midnight trips belong to the previous service day', () => {
  const r = nextDepartures(services, dir, at('2026-11-27T22:10:00Z')); // Sat 00:10 Athens, Friday's 24:20 trip
  assert.equal(r[0].clock, '00:20');
  assert.equal(r[0].inSeconds, 600);
});

test('built sample data answers for every direction', () => {
  const data = JSON.parse(readFileSync(new URL('../public/data/metro.json', import.meta.url)));
  for (const s of data.stations) for (const d of s.dirs) {
    assert.ok(nextDepartures(data.services, d, at('2026-11-27T10:00:00Z')).length === 3, `${s.name} ${d.key}`);
  }
});
