# Next Metro (Athens)

Pick a station and a direction, see the next three trains. Plain HTML/JS, no framework, no build step.

## Data source

Departures come from `https://transit.haroldpoi.dev/v1/rail/stasy/departures?stop=<NAME>`, called straight from
the browser (it sends `Access-Control-Allow-Origin: *`, so no proxy is needed).

Things to know about that API (checked 2026-11-27):

- It is a third-party service, not OASA/STASY. No SLA, and it rate-limits at 3 requests/second (HTTP 429). The app fetches every 3 seconds, skips while a request is still running, and pauses when the app is in the background.
- It returns `"indicative": true`: times come from the STASY timetable, not live train positions.
- Stop names must be upper case without accents, using its own spellings (`ΚΕΡΑΜΙΚΟΣ`, `ΑΓ. ΔΗΜΗΤΡΙΟΣ`, `Δ. ΠΛΑΚΕΝΤΙΑΣ`, `ΕΛ. ΒΕΝΙΖΕΛΟΣ`).
- There is no stop-list endpoint, so the station list lives in `public/stations.js`. Λαρίσης, Παιανία-Κάντζα and the M2 Νέος Κόσμος
  station did not answer under any name tried, so they are hidden (marked with `?`).
- Responses include tram (T6/T7) rows at some stops; the app ignores anything that isn't M1–M3.

The bar at the bottom moves a small train from the previous stop to your station for the next train.
Travel time for that hop is read from the previous stop's timetable (same line and headsign, fetched every 30 s);
if no matching train is found there (e.g. a train that starts at your station), it assumes 2 minutes. It is timetable-based too, not a live position.

If the API is unreachable, the app shows the last saved response for that station and keeps counting down.

## Develop

```
npm test      # direction/countdown logic
npm run dev   # serves public/ locally
```

## Deploy (Vercel)

Import the GitHub repo in Vercel. `vercel.json` sets `public/` as the output folder, no build command.

## iPhone

Open the site in Safari, Share → Add to Home Screen. It opens full-screen and remembers your station and direction.

## Files

- `public/stations.js` – line order and API station names
- `public/departures.js` – picks the next 3 trains for a direction (short runs like M2 → ΣΕΠΟΛΙΑ count)
- `public/app.js` – UI, fetching, offline fallback
