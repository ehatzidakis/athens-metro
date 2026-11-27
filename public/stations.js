// Metro lines in track order. Names are exactly what the departures API accepts
// (upper case, no accents, its own abbreviations). Checked against the API on 2026-11-27.
// `null` marks stations the API did not recognise under any name tried; they are kept
// for ordering but hidden from the station picker.
export const LINES = {
  M1: {
    color: '#00a651',
    stops: ['ΠΕΙΡΑΙΑΣ', 'ΦΑΛΗΡΟ', 'ΜΟΣΧΑΤΟ', 'ΚΑΛΛΙΘΕΑ', 'ΤΑΥΡΟΣ', 'ΠΕΤΡΑΛΩΝΑ', 'ΘΗΣΕΙΟ', 'ΜΟΝΑΣΤΗΡΑΚΙ',
      'ΟΜΟΝΟΙΑ', 'ΒΙΚΤΩΡΙΑ', 'ΑΤΤΙΚΗ', 'ΑΓΙΟΣ ΝΙΚΟΛΑΟΣ', 'ΚΑΤΩ ΠΑΤΗΣΙΑ', 'ΑΓΙΟΣ ΕΛΕΥΘΕΡΙΟΣ', 'ΑΝΩ ΠΑΤΗΣΙΑ',
      'ΠΕΡΙΣΣΟΣ', 'ΠΕΥΚΑΚΙΑ', 'ΝΕΑ ΙΩΝΙΑ', 'ΗΡΑΚΛΕΙΟ', 'ΕΙΡΗΝΗ', 'ΝΕΡΑΤΖΙΩΤΙΣΣΑ', 'ΜΑΡΟΥΣΙ', 'ΚΑΤ', 'ΚΗΦΙΣΙΑ'],
  },
  M2: {
    color: '#e30613',
    stops: ['ΑΝΘΟΥΠΟΛΗ', 'ΠΕΡΙΣΤΕΡΙ', 'ΑΓΙΟΣ ΑΝΤΩΝΙΟΣ', 'ΣΕΠΟΛΙΑ', 'ΑΤΤΙΚΗ', 'ΛΑΡΙΣΑ?', 'ΜΕΤΑΞΟΥΡΓΕΙΟ',
      'ΟΜΟΝΟΙΑ', 'ΠΑΝΕΠΙΣΤΗΜΙΟ', 'ΣΥΝΤΑΓΜΑ', 'ΑΚΡΟΠΟΛΗ', 'ΣΥΓΓΡΟΥ-ΦΙΞ', 'ΝΕΟΣ ΚΟΣΜΟΣ?', 'ΑΓΙΟΣ ΙΩΑΝΝΗΣ',
      'ΔΑΦΝΗ', 'ΑΓ. ΔΗΜΗΤΡΙΟΣ', 'ΗΛΙΟΥΠΟΛΗ', 'ΑΛΙΜΟΣ', 'ΑΡΓΥΡΟΥΠΟΛΗ', 'ΕΛΛΗΝΙΚΟ'],
  },
  M3: {
    color: '#0072bc',
    stops: ['ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ', 'ΠΕΙΡΑΙΑΣ', 'ΜΑΝΙΑΤΙΚΑ', 'ΝΙΚΑΙΑ', 'ΚΟΡΥΔΑΛΛΟΣ', 'ΑΓΙΑ ΒΑΡΒΑΡΑ', 'ΑΓΙΑ ΜΑΡΙΝΑ',
      'ΑΙΓΑΛΕΩ', 'ΕΛΑΙΩΝΑΣ', 'ΚΕΡΑΜΙΚΟΣ', 'ΜΟΝΑΣΤΗΡΑΚΙ', 'ΣΥΝΤΑΓΜΑ', 'ΕΥΑΓΓΕΛΙΣΜΟΣ', 'ΜΕΓΑΡΟ ΜΟΥΣΙΚΗΣ',
      'ΑΜΠΕΛΟΚΗΠΟΙ', 'ΠΑΝΟΡΜΟΥ', 'ΚΑΤΕΧΑΚΗ', 'ΕΘΝΙΚΗ ΑΜΥΝΑ', 'ΧΟΛΑΡΓΟΣ', 'ΝΟΜΙΣΜΑΤΟΚΟΠΕΙΟ', 'ΑΓΙΑ ΠΑΡΑΣΚΕΥΗ',
      'ΧΑΛΑΝΔΡΙ', 'Δ. ΠΛΑΚΕΝΤΙΑΣ', 'ΠΑΛΛΗΝΗ', 'ΠΑΙΑΝΙΑ-ΚΑΝΤΖΑ?', 'ΚΟΡΩΠΙ', 'ΕΛ. ΒΕΝΙΖΕΛΟΣ'],
  },
};

// Friendlier display names where the API abbreviates.
export const DISPLAY = {
  'ΑΓ. ΔΗΜΗΤΡΙΟΣ': 'ΑΓΙΟΣ ΔΗΜΗΤΡΙΟΣ',
  'Δ. ΠΛΑΚΕΝΤΙΑΣ': 'ΔΟΥΚΙΣΣΗΣ ΠΛΑΚΕΝΤΙΑΣ',
  'ΕΛ. ΒΕΝΙΖΕΛΟΣ': 'ΑΕΡΟΔΡΟΜΙΟ',
};
export const display = (name) => DISPLAY[name] ?? name;

// Shown first in the picker, in this order.
export const FAVORITES = ['ΚΑΤΩ ΠΑΤΗΣΙΑ', 'ΗΡΑΚΛΕΙΟ', 'ΝΕΑ ΙΩΝΙΑ', 'ΜΟΝΑΣΤΗΡΑΚΙ', 'ΣΥΝΤΑΓΜΑ', 'ΠΑΝΕΠΙΣΤΗΜΙΟ', 'ΣΥΓΓΡΟΥ-ΦΙΞ'];

const unverified = (s) => s.endsWith('?');

/** Every station the API answers for, sorted, with the lines it is on. */
export function stationList() {
  const map = new Map();
  for (const [line, { stops }] of Object.entries(LINES)) {
    for (const s of stops) {
      if (unverified(s)) continue;
      if (!map.has(s)) map.set(s, []);
      map.get(s).push(line);
    }
  }
  return [...map].map(([api, lines]) => ({ api, name: display(api), lines }))
    .sort((a, b) => a.name.localeCompare(b.name, 'el'));
}

/** The two directions of each line serving a station (termini only; a station at a terminus has one). */
export function directionsFor(station) {
  const dirs = [];
  for (const line of station.lines) {
    const { stops, color } = LINES[line];
    const i = stops.indexOf(station.api);
    if (i > 0) dirs.push({ key: `${line}|${stops[0]}`, line, color, terminus: stops[0], sign: -1 });
    if (i < stops.length - 1) dirs.push({ key: `${line}|${stops.at(-1)}`, line, color, terminus: stops.at(-1), sign: 1 });
  }
  return dirs;
}
