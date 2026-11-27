import { LINES, display } from './stations.js';

export const API = 'https://transit.haroldpoi.dev/v1/rail/stasy/departures';

/**
 * Picks the next `n` trains for one direction out of an API response.
 * A train belongs to a direction when its headsign lies beyond the station on that side of the line,
 * so short runs (e.g. M1 to ΑΤΤΙΚΗ, M2 to ΣΕΠΟΛΙΑ) count too. Trains ending at this station are dropped.
 * `elapsed` is seconds since the response was fetched, so the countdown keeps going between fetches.
 */
export function trainsFor(response, station, dir, elapsed = 0, n = 3) {
  const stops = LINES[dir.line].stops;
  const here = stops.indexOf(station.api);
  return (response?.departures ?? [])
    .filter((d) => d.line === dir.line)
    .map((d) => {
      const there = stops.indexOf(d.headsign);
      return { ...d, side: there < 0 ? 0 : Math.sign(there - here) };
    })
    .filter((d) => d.side === dir.sign)
    .map((d) => ({ inSeconds: d.in_s - elapsed, clock: clock(d.t), headsign: display(d.headsign), shortRun: d.headsign !== dir.terminus }))
    .filter((d) => d.inSeconds > -30)
    .sort((a, b) => a.inSeconds - b.inSeconds)
    .slice(0, n);
}

/** GTFS-style "24:43" → "00:43". */
export function clock(t) {
  const [h, m] = t.split(':');
  return `${String(Number(h) % 24).padStart(2, '0')}:${m}`;
}

/** Wait as display parts: [] means "now", otherwise [[value, unit], ...], e.g. 75 min → [[1, 'h'], [15, 'min']]. */
export function waitParts(seconds) {
  const total = Math.floor(seconds / 60);
  if (total < 1) return [];
  if (total < 60) return [[total, 'min']];
  const h = Math.floor(total / 60), m = total % 60;
  return m ? [[h, 'h'], [m, 'min']] : [[h, 'h']];
}
