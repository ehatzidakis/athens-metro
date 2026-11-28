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
    .map((d) => ({ inSeconds: d.in_s - elapsed, clock: clock(d.t), headsign: display(d.headsign), rawHeadsign: d.headsign, shortRun: d.headsign !== dir.terminus }))
    .filter((d) => d.inSeconds > -30)
    .sort((a, b) => a.inSeconds - b.inSeconds)
    .slice(0, n);
}

/** GTFS-style "24:43" → "00:43". */
export function clock(t) {
  const [h, m] = t.split(':');
  return `${String(Number(h) % 24).padStart(2, '0')}:${m}`;
}

/**
 * Wait as display parts, like the platform monitors: under an hour it counts down in
 * 30-second steps (3 → 2:30 → 2 min). [] means "now", otherwise [[value, unit], ...],
 * e.g. 150 s → [['2:30', 'min']], 75 min → [[1, 'h'], [15, 'min']].
 */
export function waitParts(seconds) {
  const steps = Math.floor(seconds / 30); // whole 30-second steps, rounded down
  if (steps < 1) return [];
  const total = Math.floor(steps / 2);
  if (total < 60) return [[steps % 2 ? `${total}:30` : total, 'min']];
  const h = Math.floor(total / 60), m = total % 60;
  return m ? [[h, 'h'], [m, 'min']] : [[h, 'h']];
}

/** Guess used when the previous stop's timetable doesn't show the same train. Athens metro hops are mostly 1.5–2.5 min. */
export const DEFAULT_SEGMENT_S = 120;

/** The stop a train in this direction calls at just before `station`, or null if trains start here. */
export function previousStop(station, dir) {
  const stops = LINES[dir.line].stops;
  for (let i = stops.indexOf(station.api) - dir.sign; i >= 0 && i < stops.length; i -= dir.sign) {
    if (!stops[i].endsWith('?')) return stops[i]; // skip stations the API doesn't know
  }
  return null;
}

/**
 * Seconds the train needs from the previous stop to this one, read from the previous stop's
 * timetable: the latest departure there of the same line and headsign that is before this train's
 * time here. Returns null when no plausible match (then use DEFAULT_SEGMENT_S).
 */
export function segmentSeconds(train, dir, prevResponse, prevElapsed = 0) {
  let best = null;
  for (const d of prevResponse?.departures ?? []) {
    if (d.line !== dir.line || d.headsign !== train.rawHeadsign) continue;
    const gap = train.inSeconds - (d.in_s - prevElapsed);
    if (gap >= 30 && gap <= 600 && (best === null || gap < best)) best = gap;
  }
  return best;
}

/** Where to draw the train: 0 = at the previous stop, 1 = at this station. */
export function progress(train, segment) {
  if (train.inSeconds <= 0) return { fraction: 1, waitingAtPrev: 0 };
  if (train.inSeconds >= segment) return { fraction: 0, waitingAtPrev: train.inSeconds - segment };
  return { fraction: 1 - train.inSeconds / segment, waitingAtPrev: 0 };
}
