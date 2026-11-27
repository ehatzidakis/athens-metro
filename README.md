# Next Metro (Athens)

Pick a station and a direction, see the next three trains. Plain HTML/JS, no framework, no build step for the page.

## Important: these are scheduled times, not live

Athens metro (STASY, lines 1–3) has no public real-time arrivals feed. The OASA telematics API
(`telematics.oasa.gr/api/?act=getStopArrivals…`) covers buses and trolleys only. So this app reads STASY's
published GTFS timetable and computes the next departures in the browser. The metro runs close to timetable,
so this is usually good to within a minute or two.

## Get real data

The repo ships with a **sample** timetable (a few stations, fake 5/9-minute headways) so the page works out of the box.

1. Download the STASY GTFS feed from data.gov.gr (search "ΣΤΑΣΥ GTFS" / "STASY GTFS"). If it is a `.rar`, extract it.
2. `npm install`
3. `npm run build-data -- path/to/feed.zip` (or the extracted folder). This writes `public/data/metro.json`.
4. Commit the JSON. Repeat when STASY publishes a new timetable.

## Develop

```
npm install
npm test          # schedule logic tests
npm run dev       # serves public/ on http://localhost:3000
```

## Deploy (Vercel)

Import the GitHub repo in Vercel. `vercel.json` sets `public/` as the output folder, no build command.

## iPhone

Open the site in Safari, Share → Add to Home Screen. It opens full-screen, remembers your station and direction,
and keeps working offline (service worker caches the timetable).

## Files

- `public/schedule.js` – next-departures logic (Athens time zone, after-midnight trips, holiday exceptions)
- `public/app.js` – UI
- `scripts/build-data.mjs` – GTFS → compact JSON
- `test/fixture/` – the sample GTFS feed
