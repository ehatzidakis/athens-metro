// Pure schedule logic, shared by the page and the tests.

const TZ = 'Europe/Athens';
const DAY = 86400;

/** Athens wall-clock parts for a given instant, independent of the device's time zone. */
export function athensParts(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return {
    ymd: `${p.year}${p.month}${p.day}`,
    sec: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second),
  };
}

/** Shift a YYYYMMDD date by whole days; returns { ymd, weekday } with Monday = 0. */
export function shiftDate(ymd, days) {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + days));
  const iso = d.toISOString().slice(0, 10).replaceAll('-', '');
  return { ymd: iso, weekday: (d.getUTCDay() + 6) % 7 };
}

export function serviceRuns(service, ymd, weekday) {
  if (!service) return false;
  if (service.remove.includes(ymd)) return false;
  if (service.add.includes(ymd)) return true;
  return service.days[weekday] === 1 && (!service.start || service.start <= ymd) && (!service.end || ymd <= service.end);
}

export function decode(deltas) {
  let t = 0;
  return deltas.map((d) => (t += d));
}

/**
 * Next `count` scheduled departures for one station direction.
 * Looks at yesterday's service too, because GTFS times past 24:00 belong to the previous service day.
 * Returns [{ inSeconds, clock: "HH:MM" }].
 */
export function nextDepartures(services, dir, now = new Date(), count = 3) {
  const { ymd, sec } = athensParts(now);
  const found = [];
  for (const offset of [-1, 0, 1]) {
    const day = shiftDate(ymd, offset);
    for (const [serviceId, deltas] of Object.entries(dir.deps)) {
      if (!serviceRuns(services[serviceId], day.ymd, day.weekday)) continue;
      for (const t of decode(deltas)) {
        const rel = t + offset * DAY - sec;
        if (rel >= 0) found.push(rel);
      }
    }
  }
  found.sort((a, b) => a - b);
  return [...new Set(found)].slice(0, count).map((rel) => {
    const wall = (sec + rel) % DAY;
    const hh = String(Math.floor(wall / 3600)).padStart(2, '0');
    const mm = String(Math.floor((wall % 3600) / 60)).padStart(2, '0');
    return { inSeconds: rel, clock: `${hh}:${mm}` };
  });
}
