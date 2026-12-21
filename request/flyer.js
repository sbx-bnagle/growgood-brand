// The flyer's request rules (brand/formats/flyer.md, D-065 to D-070), shared by the request form in
// the browser, the request app's API, the drafter and the flyer renderer, so a limit or a check is
// written once. Pure functions only: no DOM, no storage, no network.
//
// Each field check returns findings ({ rule, msg }) and, where the house style has one clear form,
// a suggestion: the same text set in style. The form shows the suggestion; the findings go in its
// collapsed list of checks.

export const SIZES = {
  full: { label: 'Full flyer', title: 50, what: 70, description: 470, note: 100, noteAlone: 300, when: 100, where: 100, cost: 50 },
  '4up': { label: 'Quarter flyer', title: 50, what: 80, description: 0, note: 210, when: 100, where: 100, cost: 50 },
};

// The note shares the details column beside a description; alone, it has column 4 (FLY-007).
export const noteLimit = (size, hasDescription) => (size === 'full' && !hasDescription ? SIZES.full.noteAlone : SIZES[size].note);
export const limitFor = (size, name, fields = {}) => (name === 'note' ? noteLimit(size, !!String(fields.description || '').trim()) : SIZES[size]?.[name] || 0);

// The fields a flyer asks for, in order. Only the title is required (FLY-001, FLY-013); the
// quarter flyer has no description.
export function flyerFields(size) {
  return [
    { name: 'title', label: 'Title', required: true, hint: 'The event’s name, in sentence case.', placeholder: 'The event’s name, such as Seed swap' },
    { name: 'what', label: 'One-line summary', hint: 'What it is, in a phrase. It prints in bold under the title.', placeholder: 'What it is, in a few words' },
    { name: 'description', label: 'Description', multiline: 6, hint: 'A few sentences: what people will do, who it is for, what to bring.', placeholder: 'What people will do, who it’s for, and what to bring' },
    { name: 'when', label: 'Date and time', multiline: 3, hint: 'One date to a line, with its time.', placeholder: '' },
    { name: 'where', label: 'Place', multiline: 3, hint: 'The place as people say it, then the street address. Up to three lines.', placeholder: 'The place people know it by, then the street address' },
    { name: 'cost', label: 'Cost', hint: 'Say what the money is for: ‘$10 admission’, ‘Free event’.', placeholder: 'Free, or the price and what it pays for' },
    { name: 'note', label: 'Note', multiline: 3, hint: 'The practical line: parking, what to bring, access, a sign-up page.', placeholder: 'Parking, access, what to bring, or a sign-up page' },
  ].filter((f) => SIZES[size][f.name] > 0).map((f) => ({ ...f, required: !!f.required }));
}

// The spots a flyer may use (FLY-008, the spots table in brand/formats/flyer.md), with the words
// that make each one fit and the words that rule it out. Nothing else is offered for a flyer.
// `turn` is how many degrees the template rotates a spot, one way or the other (FLY-015).
export const SPOTS = [
  { name: 'aster', label: 'Aster', asset: 'A-0023', fits: 'any flower or bloom, native plants, pollinators, plant sales', words: ['plant', 'seed', 'flower', 'bloom', 'aster', 'native plant', 'native garden', 'pollinator', 'plant sale', 'plant swap', 'meadow', 'perennial', 'prairie', 'lawn to garden'] },
  { name: 'bird', label: 'Bird', asset: 'A-0024', fits: 'wildlife, birds, habitat, pollinators', words: ['bird', 'wildlife', 'habitat', 'nest', 'pollinator', 'feeder', 'migration'] },
  { name: 'fern', label: 'Fern', asset: 'A-0025', fits: 'shade gardens, woodland', words: ['shade', 'woodland', 'fern', 'forest'] },
  { name: 'glove', label: 'Glove', asset: 'A-0026', turn: 15, fits: 'volunteering, community planting, tools', words: ['glove', 'hands-on', 'hands on', 'dirt', 'dig', 'volunteer', 'workday', 'work day', 'community planting', 'cleanup', 'clean-up', 'weeding', 'tools', 'help desk', 'ask a gardener'] },
  { name: 'oak', label: 'Oak leaf', asset: 'A-0027', fits: 'trees, leaves, woodland', words: ['tree', 'leaf', 'leaves', 'oak', 'acorn', 'woodland', 'orchard'] },
  { name: 'pruner', label: 'Pruners', asset: 'A-0028', fits: 'pruning, care', words: ['prune', 'pruning', 'pruner', 'trim', 'care', 'cutting'] },
  { name: 'rabbit', label: 'Rabbit', asset: 'A-0029', fits: 'wildlife, small spaces', words: ['rabbit', 'wildlife', 'small space', 'small yard', 'critter'] },
  { name: 'watercan', label: 'Watering can', asset: 'A-0030', fits: 'watering, new plantings', words: ['water', 'new planting', 'seed', 'sowing', 'transplant'], not: ['rain garden'] },
  { name: 'worm', label: 'Worm', asset: 'A-0031', fits: 'soil, compost', words: ['soil', 'compost', 'worm', 'vermicompost', 'mulch', 'scraps'] },
];
export const spotByName = (name) => SPOTS.find((s) => s.name === name);

// A quarter flyer prints four to a sheet, so its requester may choose up to four spots; a full
// flyer has one (FLY-009).
export const maxSpots = (size) => (size === '4up' ? 4 : 1);
// The spots a request chose. `spots` is the list; a request made before D-075 has only `spot`.
export const spotsOf = (r) => (Array.isArray(r?.spots) && r.spots.length ? r.spots : r?.spot ? [r.spot] : []);

// The four cards of a sheet, in order across it: every chosen spot used, none more than one card
// ahead of another, and the sides alternating so that a repeated spot changes sides (FLY-009).
export function quarterCards(names, first = 'right') {
  const n = names.slice(0, 4);
  const order = n.length === 1 ? [0, 0, 0, 0] : n.length === 2 ? [0, 1, 1, 0] : n.length === 3 ? [0, 1, 2, 0] : [0, 1, 2, 3];
  const other = first === 'left' ? 'right' : 'left';
  const sides = n.length === 1 ? [first, other, other, first] : [first, other, first, other];
  return order.map((k, i) => ({ spot: { name: n[k], place: sides[i] } }));
}

// Spots ranked for an event: matches in the title count most, then the summary, then the rest.
// A spot whose subject the rules rule out (the watering can for a rain garden) is left out of
// both lists. `suggested` holds up to three that match; `more` holds every other allowed spot.
export function rankSpots(fields = {}) {
  const parts = [[fields.title, 3], [fields.what, 2], [fields.description, 1], [fields.note, 1]].map(([t, w]) => [String(t || '').toLowerCase(), w]);
  const all = parts.map(([t]) => t).join(' ');
  const score = (s) => parts.reduce((n, [t, w]) => n + s.words.filter((k) => t.includes(k)).length * w, 0);
  const allowed = SPOTS.filter((s) => !(s.not || []).some((k) => all.includes(k)));
  const ranked = allowed.map((s) => ({ ...s, score: score(s) })).sort((a, b) => b.score - a.score || SPOTS.indexOf(a) - SPOTS.indexOf(b));
  const matched = ranked.some((s) => s.score > 0);
  // With no word to go on, the aster, which stands for any flower (FLY-008), and the rabbit.
  const suggested = matched ? ranked.filter((s) => s.score > 0).slice(0, 3) : ['aster', 'rabbit'].map((n) => ranked.find((s) => s.name === n)).filter(Boolean);
  return { suggested, more: ranked.filter((s) => !suggested.includes(s)), matched };
}

// ---- house mechanics, for any field ----------------------------------------------------------

const UNITS = { feet: 'ft', foot: 'ft', ft: 'ft', inches: 'in', inch: 'in', in: 'in', miles: 'mi', mile: 'mi', pounds: 'lb', pound: 'lb', lbs: 'lb', gallons: 'gal', gallon: 'gal' };

// Curly quotes and apostrophes, single quotes for quoting (MECH-003, MECH-004).
export function curl(s) {
  return s
    .replace(/(\w)'(\w)/g, '$1’$2')
    .replace(/(^|[\s(\[])"([^"]*)"/g, '$1‘$2’')
    .replace(/(^|[\s(\[])'([^']*)'/g, '$1‘$2’')
    .replace(/'/g, '’');
}

function mechanics(s, { title = false } = {}) {
  let t = s.replace(/\s+/g, ' ').trim();
  t = t.replace(/\s*\u2014\s*/g, ', '); // MECH-001: no em dash
  t = t.replace(/\b(\d+(?:\.\d+)?)\s*(?:to|-|–)\s*(\d+(?:\.\d+)?)\s+(feet|foot|ft|inches|inch|in|miles|mile|pounds|pound|lbs|gallons|gallon)\b/gi, (m, a, b, u) => `${a}–${b}${UNITS[u.toLowerCase()]}`);
  t = t.replace(/\b(\d+(?:\.\d+)?)\s+(feet|foot|inches|inch|miles|mile|pounds|pound|lbs|gallons|gallon)\b/gi, (m, a, u) => `${a}${UNITS[u.toLowerCase()]}`); // MECH-006
  t = t.replace(/(\$\d[\d,.]*)\s*(?:to|-)\s*(\$\d[\d,.]*)/g, '$1–$2');
  t = t.replace(/\b(\d{1,2}(?::\d\d)?)\s*([ap])\.?m\.?(?=\W|$)/gi, (m, h, ap) => `${h}${ap.toLowerCase()}m`); // MECH-005, MECH-006
  t = t.replace(/!+/g, '.').replace(/\.(\s*\.)+/g, '.').replace(/\.\s*$/, title ? '' : '.'); // MECH-012
  t = t.replace(/https?:\/\/(www\.)?/gi, '').replace(/\bwww\./gi, '');
  if (!title) t = t.replace(/\s&\s/g, ' and '); // MECH-014
  return curl(t);
}

function mechanicsFindings(before, after, { title = false } = {}) {
  const out = [];
  if (/\u2014/.test(before)) out.push({ rule: 'MECH-001', msg: 'No em dashes.' });
  if (/\d\s*(to|-)\s*\$?\d/.test(before) && /–/.test(after)) out.push({ rule: 'MECH-001', msg: 'A range takes an en dash with no spaces.' });
  if (/["']/.test(before)) out.push({ rule: 'MECH-004', msg: 'Curly quotes and apostrophes.' });
  if (/\d\s+(feet|foot|inches|inch|miles|pounds|gallons|[ap]\.?m)/i.test(before) || /\d\s*[AP]\.?M\b/.test(before)) out.push({ rule: 'MECH-006', msg: 'No space between a number and its unit, lowercase am and pm.' });
  if (/!/.test(before)) out.push({ rule: 'MECH-012', msg: 'No exclamation marks.' });
  if (!title && /\s&\s/.test(before)) out.push({ rule: 'MECH-014', msg: 'An ampersand belongs only in a title.' });
  if (/https?:\/\/|www\./i.test(before)) out.push({ rule: 'FLY-001', msg: 'Web addresses go without ‘https://’ or ‘www.’' });
  return out;
}

// ---- sentence case ---------------------------------------------------------------------------

const KEEP = ['Grow Good Gardens', 'Grow Good', 'Chicago', 'Chicagoland', 'Upper Midwest', 'Zoom', 'I'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// MECH-002. Lowercases capitalized words after the first, except names it knows and words in
// capitals (acronyms). Only applies when most later words are capitalized, as in Title Case.
export function sentenceCase(s) {
  const words = s.split(/(\s+)/);
  const later = words.filter((w, i) => i > 0 && /\S/.test(w) && /^[A-Za-z]/.test(w));
  const caps = later.filter((w) => /^[A-Z][a-z]/.test(w));
  if (later.length < 2 || caps.length < Math.ceil(later.length * 0.6)) return s;
  let out = s.replace(/\b([A-Z][a-z’']+)\b/g, (w, _m, at) => (at === 0 ? w : w.toLowerCase()));
  for (const name of [...KEEP, ...MONTHS, ...DAYS]) out = out.replace(new RegExp(`\\b${name.toLowerCase().replace(/ /g, '\\s')}\\b`, 'gi'), (m) => (m.toLowerCase() === name.toLowerCase() ? name : m));
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// ---- dates and times (NAMES-003 to NAMES-005, FLY-004) -----------------------------------------

const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const DAY = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const DATE_RE = /(?:\b(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)[a-z]*\.?,?\s+)?\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4}))?/gi;
const TIME = String.raw`(\d{1,2})(?::(\d\d))?\s*([ap]\.?m\.?)?|(noon|midnight)`;
const RANGE_RE = new RegExp(String.raw`(?:${TIME})(?:\s*(?:-|–|—|to|until)\s*(?:${TIME}))?`, 'gi');

const pad = (n) => String(n).padStart(2, '0');
function clock(h, m, mer) {
  if (h === 12 && m === 0 && mer === 'pm') return 'noon';
  if (h === 0 || (h === 12 && m === 0 && mer === 'am')) return 'midnight';
  return `${h}:${pad(m)}`;
}

// One time or a range, as found, set in house style: ‘10:00am–noon’, ‘6:00–8:00pm’.
function setTime(t) {
  const read = (h, m, mer, word) => (word ? { h: word.toLowerCase() === 'noon' ? 12 : 0, m: 0, mer: word.toLowerCase() === 'noon' ? 'pm' : 'am', word: true } : h ? { h: Number(h), m: Number(m || 0), mer: mer ? mer.replace(/\./g, '').toLowerCase() : '' } : null);
  const a = read(t[1], t[2], t[3], t[4]);
  const b = read(t[5], t[6], t[7], t[8]);
  if (!a || a.h > 12 || (b && b.h > 12)) return null;
  if (b) {
    if (!b.mer) b.mer = a.mer || (b.h >= 7 && b.h < 12 ? 'am' : 'pm');
    if (!a.mer) a.mer = a.h > b.h && b.h !== 12 ? 'am' : a.h === 12 ? 'pm' : b.mer;
    if (a.h === 12 && !a.word && a.mer === 'am' && b.mer === 'pm') a.mer = 'pm';
  } else if (!a.mer) {
    if (a.word) a.mer = 'pm'; else return null; // a bare number is not a time
  }
  const h12 = (x) => (x.h === 12 ? 12 : x.h);
  const one = (x, showMer) => { const c = clock(h12(x), x.m, x.mer); return /noon|midnight/.test(c) ? c : c + (showMer ? x.mer : ''); };
  if (!b) return one(a, true);
  const word = (x) => /noon|midnight/.test(clock(h12(x), x.m, x.mer));
  const sameMer = a.mer === b.mer && !word(a) && !word(b);
  return `${one(a, !sameMer)}–${one(b, true)}`;
}

// The next time a month and day comes, on or after today.
function nextDate(month, day, year, today) {
  if (year) return new Date(Date.UTC(year, month, day));
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  let d = new Date(Date.UTC(today.getFullYear(), month, day));
  if (d.getTime() < t) d = new Date(Date.UTC(today.getFullYear() + 1, month, day));
  return d;
}

// Reads the dates and times in a field and sets them in style. Returns { lines, findings } or
// null when it finds no date it can read.
// Numeric dates, as people type them or a date picker gives them, written with the month's name
// so the parser below reads them: ‘02/20/27’, ‘2/20/2027’, ‘2027-02-20’ become ‘Feb 20, 2027’.
// US order, month first. A month and day with no year (‘2/20’) keeps no year.
export function wordDates(text) {
  const name = (m) => MONTHS[m - 1]?.slice(0, 3);
  return String(text || '')
    .replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (all, y, m, d) => (name(+m) ? `${name(+m)} ${+d}, ${y}` : all))
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (all, m, d, y) => (name(+m) && +d <= 31 ? `${name(+m)} ${+d}${y ? `, ${y.length === 2 ? `20${y}` : y}` : ''}` : all));
}

export function setWhen(text, today = new Date()) {
  const src = wordDates(text).replace(/\s+/g, ' ').trim();
  if (!src) return null;
  const dates = [];
  let m;
  const plural = /\b(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)[a-z]*days\b/i.exec(src);
  DATE_RE.lastIndex = 0;
  while ((m = DATE_RE.exec(src))) dates.push({ at: m.index, end: m.index + m[0].length, wd: m[1] || (plural ? plural[1] : ''), month: MON[m[2].toLowerCase().slice(0, 4)] ?? MON[m[2].toLowerCase().slice(0, 3)], day: Number(m[3]), year: m[4] ? Number(m[4]) : 0 });
  if (!dates.length) return null;
  // Times: everything outside the dates.
  let rest = src;
  for (const d of [...dates].reverse()) rest = rest.slice(0, d.at) + ' '.repeat(d.end - d.at) + rest.slice(d.end);
  const times = [];
  RANGE_RE.lastIndex = 0;
  while ((m = RANGE_RE.exec(rest))) { if (!m[0].trim()) { RANGE_RE.lastIndex++; continue; } const t = setTime(m); if (t) times.push({ at: m.index, t }); }
  const findings = [];
  const six = new Date(Date.UTC(today.getFullYear(), today.getMonth() + 6, today.getDate()));
  const setDate = (d) => {
    const date = nextDate(d.month, d.day, d.year, today);
    if (d.day < 1 || d.day > 31 || date.getUTCMonth() !== d.month) { findings.push({ rule: 'FLY-012', msg: `${MONTHS[d.month]} ${d.day} is not a date.`, ask: true }); return null; }
    if (d.year && date.getTime() < Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) {
      findings.push({ rule: 'FLY-012', msg: `${MONTHS[d.month]} ${pad(d.day)}, ${d.year} has passed. Check the date.`, ask: true, past: true });
    }
    const wd = DAYS[date.getUTCDay()];
    if (d.wd && DAY[d.wd.toLowerCase().slice(0, 3)] !== date.getUTCDay() && DAY[d.wd.toLowerCase()] !== date.getUTCDay()) {
      findings.push({ rule: 'FLY-012', msg: `${MONTHS[d.month]} ${pad(d.day)}, ${date.getUTCFullYear()} is a ${wd}, not a ${DAYS[DAY[d.wd.toLowerCase().slice(0, 3)]]}. Check the date.`, ask: true });
    }
    return `${wd}, ${MONTHS[d.month]} ${pad(d.day)}${date > six ? `, ${date.getUTCFullYear()}` : ''}`;
  };
  const set = dates.map(setDate);
  // A date that is not one, or a weekday that does not match, is the requester's to settle.
  // A date that has passed is still set: it is flagged, and may be what was meant.
  if (set.some((s) => !s) || findings.some((f) => f.ask && !f.past)) return { lines: null, findings };
  let lines;
  if (dates.length === 1) {
    lines = [set[0]];
    if (times.length) lines.push(times.map((x) => x.t).join(' and ')); // FLY-004: several times, one line, ‘and’
  } else {
    // Several dates: one line each, with its time (NAMES-005). One time is shared by all.
    const timeFor = (i) => {
      if (times.length === 1) return times[0].t;
      if (times.length === dates.length) return times[i].t;
      const after = times.filter((x) => x.at > dates[i].at && (i === dates.length - 1 || x.at < dates[i + 1].at));
      return after.map((x) => x.t).join(' and ');
    };
    lines = set.map((s, i) => (timeFor(i) ? `${s}, ${timeFor(i)}` : s));
  }
  if (lines.length > 3) findings.push({ rule: 'FLY-004', msg: 'At most three date lines fit.' });
  return { lines, findings };
}

const toDate = (t) => (t instanceof Date ? t : t ? new Date(`${t}T12:00:00Z`) : new Date());

// One date in house style, for the date box: ‘Saturday, February 20, 2027’ (NAMES-003). Returns
// { text, findings }; text is empty when no date can be read.
export function setDateText(value, today) {
  const w = setWhen(value, toDate(today));
  if (!w) return { text: '', findings: [{ rule: 'NAMES-003', msg: 'Not a date this form can read. Try ‘May 16’ or ‘5/16/2027’, or use the calendar.' }] };
  // One date puts its time on a line of its own, so the first line is the date alone.
  return { text: w.lines ? w.lines[0] : '', findings: w.findings };
}

// One time or range in house style, for the time box: ‘7am-12pm’ becomes ‘7:00am–noon’
// (NAMES-004). Several times, ‘and’ between them. Returns '' when it reads no time.
export function setTimeText(value) {
  const out = [];
  let m;
  RANGE_RE.lastIndex = 0;
  const src = String(value || '');
  while ((m = RANGE_RE.exec(src))) { if (!m[0].trim()) { RANGE_RE.lastIndex++; continue; } const t = setTime(m); if (t) out.push(t); }
  return out.join(' and ');
}

// An ISO date (yyyy-mm-dd), for the calendar to open on, from a date box's text.
export function isoDate(value, today) {
  DATE_RE.lastIndex = 0;
  const m = DATE_RE.exec(wordDates(value));
  if (!m) return '';
  const month = MON[m[2].toLowerCase().slice(0, 4)] ?? MON[m[2].toLowerCase().slice(0, 3)];
  const date = nextDate(month, Number(m[3]), m[4] ? Number(m[4]) : 0, toDate(today));
  return date.toISOString().slice(0, 10);
}

// ---- place (NAMES-006, FLY-005) ---------------------------------------------------------------

// A street address shortens its street type and direction, as people write them on a sign:
// ‘450 North Maple Street’ becomes ‘450 N Maple St’ (NAMES-006).
const STREET = { street: 'St', avenue: 'Ave', boulevard: 'Blvd', road: 'Rd', drive: 'Dr', place: 'Pl', court: 'Ct', parkway: 'Pkwy', lane: 'Ln', highway: 'Hwy', terrace: 'Ter' };
const shortStreet = (p) => (/^\d/.test(p)
  ? p.replace(/^(\d+\w*)\s+(north|south|east|west)\s+(?=\S+\s+\S)/i, (_, n, d) => `${n} ${d[0].toUpperCase()} `)
    .replace(/\b(street|avenue|boulevard|road|drive|place|court|parkway|lane|highway|terrace)$/i, (w) => STREET[w.toLowerCase()])
  : p);

export function setWhere(text) {
  const raw = String(text || '').split(/\n/).flatMap((l) => l.split(/,\s*/)).map((s) => s.trim()).filter(Boolean);
  const parts = [];
  for (let i = 0; i < raw.length; i++) {
    let p = shortStreet(raw[i].replace(/\b(St|Ave|Blvd|Rd|Dr|Pl|Ct|Pkwy|Ln|Hwy|N|S|E|W)\./g, '$1'));
    // A street address keeps its city on the same line: ‘450 N Maple Ave, Chicago’.
    if (/^\d/.test(p) && raw[i + 1] && !/^\d/.test(raw[i + 1])) { p = `${p}, ${raw[i + 1].replace(/\.$/, '')}`; i++; }
    parts.push(p.charAt(0).toUpperCase() + p.slice(1));
  }
  return parts;
}

// ---- cost (NAMES-007, FLY-006) ----------------------------------------------------------------

export function setCost(text) {
  let t = mechanics(String(text || ''), { title: true }).replace(/\.$/, '');
  const findings = [];
  if (!t) return { text: '', findings };
  if (/^free(\s+event)?$/i.test(t)) t = 'Free event';
  else if (/^free(\s+event)?\s*[,;:–-]\s*/i.test(t)) t = t.replace(/^free(\s+event)?\s*[,;:–-]\s*/i, 'Free event; ');
  else if (/,\s/.test(t) && !/;/.test(t)) t = t.replace(/,\s/, '; ');
  if (/^free$/i.test(String(text).trim())) findings.push({ rule: 'NAMES-007', msg: 'A free event’s cost is ‘Free event’.' });
  if (/^\d[\d,.]*(\s*[–-]\s*\$?\d[\d,.]*)?$/.test(t)) t = '$' + t.replace(/\s*[–-]\s*\$?/, '–$');
  if (/^\$[\d,.–$]+$/.test(t)) { t = `${t} admission`; findings.push({ rule: 'FLY-006', msg: 'A price says what it is for. ‘admission’ is a guess: change it if it pays for something else.', ask: true }); }
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return { text: t, findings };
}

// ---- one field ------------------------------------------------------------------------------

// Checks one field as the requester typed it. ctx: { size, fields, today }. Returns
// { findings: [{ rule, msg, ask? }], suggestion } where suggestion is the in-style text, or null
// when the text is already in style or the rules give no one answer.
export function checkField(name, value, ctx = {}) {
  const size = ctx.size || 'full';
  const fields = ctx.fields || {};
  const v = String(value ?? '');
  const findings = [];
  let out = v.trim();
  if (!out) return { findings, suggestion: null };
  if (name === 'title') {
    out = sentenceCase(mechanics(out, { title: true }));
    findings.push(...mechanicsFindings(v, out, { title: true }));
    if (out !== mechanics(v, { title: true })) findings.push({ rule: 'MECH-002', msg: 'Sentence case for titles.' });
  } else if (name === 'what') {
    out = sentenceCase(mechanics(out, { title: true }));
    out = out.charAt(0).toUpperCase() + out.slice(1);
    findings.push(...mechanicsFindings(v, out));
    if (/\.\s*$/.test(v.trim())) findings.push({ rule: 'FLY-003', msg: 'A phrase, with no period at the end.' });
  } else if (name === 'description' || name === 'note') {
    out = mechanics(out.replace(/^note:\s*/i, ''));
    out = out.charAt(0).toUpperCase() + out.slice(1);
    findings.push(...mechanicsFindings(v, out));
    if (name === 'note' && /^note:/i.test(v.trim())) findings.push({ rule: 'FLY-007', msg: 'The flyer adds ‘Note:’ itself.' });
    if (name === 'note' && /(^|[\s.])(growgoodgardens\.com)\/?(\s|\.|$)/i.test(out.replace(/growgoodgardens\.com\/\w/gi, ''))) {
      findings.push({ rule: 'FLY-001', msg: 'Every flyer already ends with growgoodgardens.com. Keep a link here only for a page of its own, such as a sign-up page.' });
    }
  } else if (name === 'when') {
    const w = setWhen(out, toDate(ctx.today));
    if (w) { findings.push(...w.findings); out = w.lines ? w.lines.join('\n') : out; if (w.lines && out !== v.trim()) findings.push({ rule: 'NAMES-003', msg: 'Dates are weekday, month, day, written out; one-digit days zero-padded; times as ‘10:00am–noon’.' }); }
    else { out = mechanics(out, { title: true }); findings.push({ rule: 'NAMES-003', msg: 'No date found. Write the date as ‘Saturday, May 16’, if the event has one.' }); }
  } else if (name === 'where') {
    const lines = setWhere(out);
    out = lines.join('\n');
    if (out !== v.trim()) findings.push({ rule: 'NAMES-006', msg: 'One part of the place to a line, each starting with a capital; street types and directions shortened, with no periods.' });
    if (lines.length > 3) findings.push({ rule: 'FLY-005', msg: 'At most three place lines fit.' });
  } else if (name === 'cost') {
    const c = setCost(out);
    out = c.text;
    findings.push(...c.findings);
  }
  const max = limitFor(size, name, { ...fields, [name]: out });
  if (max && out.replace(/\n/g, ' ').length > max) {
    const rule = { title: 'FLY-002', what: 'FLY-003', description: 'FLY-007', note: 'FLY-007' }[name] || 'FLY-011';
    const where = name === 'note' && size === 'full' ? (String(fields.description || '').trim() ? ' beside a description' : ' with no description') : '';
    findings.push({ rule, msg: `${out.replace(/\n/g, ' ').length} characters; the most is ${max}${where}.${name === 'title' ? ' The rest can go in the summary line.' : ['description', 'note'].includes(name) ? ' Drop a sentence: keep access, safety and web addresses first.' : ''}` });
  }
  const seen = new Set();
  const unique = findings.filter((f) => { const k = f.rule + f.msg; if (seen.has(k)) return false; seen.add(k); return true; });
  return { findings: unique, suggestion: out !== v.trim() ? out : null };
}

// What a flyer request is missing or thin on: prompts for the requester, never errors (FLY-013).
export function sparse(size, fields = {}) {
  const t = (k) => String(fields[k] || '').trim();
  const out = [];
  if (t('title') && t('title').split(/\s+/).length < 2) out.push({ field: 'title', msg: 'A one-word title can be vague. Name the event so readers know what it is: ‘Seed swap’, not ‘Event’.' });
  if (!t('what') && !(size === 'full' && t('description'))) out.push({ field: 'what', msg: 'Add a one-line summary, so readers know what happens.' });
  if (size === 'full' && t('description') && t('description').length < 120) out.push({ field: 'description', msg: 'A few more sentences help: what people will do, who it is for, what to bring.' });
  if (size === 'full' && !t('description') && t('what')) out.push({ field: 'description', msg: 'A short description helps: what people will do and who it is for.' });
  if (!t('when')) out.push({ field: 'when', msg: 'Add the date and time, if the event has one.' });
  if (!t('where')) out.push({ field: 'where', msg: 'Add where it happens: the place, then the street address.' });
  return out;
}

// The words of a spec as one list, for the checks the renderer runs (FLY-011). Shares the
// field checks above, so the form and the renderer agree.
export function specFindings(spec) {
  const errors = [];
  const warnings = [];
  const size = spec.format === '4up' ? '4up' : 'full';
  const lines = (k) => (Array.isArray(spec[k]) ? spec[k].filter((s) => String(s).trim()) : []);
  const fields = { title: lines('title').join(' '), what: lines('what').join(' '), when: lines('when').join('\n'), where: lines('where').join('\n'), cost: spec.cost || '', description: spec.description || '', note: spec.note || '' };
  for (const k of ['title', 'what', 'when', 'where']) lines(k).forEach((l, i) => { if (/,\s*$/.test(l)) errors.push(`${k} line ${i + 1} ends in a comma (MECH-015)`); });
  for (const k of ['when', 'where']) lines(k).forEach((l) => { if (/^[a-z]/.test(l.trim())) errors.push(`${k}: start each line with a capital: ${l}`); });
  lines('when').forEach((l) => {
    if (/\b[A-Z][a-z]+ \d\b(?!:)/.test(l)) errors.push(`when: zero-pad a one-digit day (‘May 05’): ${l}`);
    if (/\b0\d:/.test(l)) errors.push(`when: hours are not zero-padded: ${l}`);
    if (/(\d:\d\d|am|pm|noon)\s*,\s*\d{1,2}:/.test(l)) errors.push(`when: join two times with ‘and’, not a comma: ${l}`);
  });
  lines('where').forEach((l) => { if (/\b(St|Ave|Blvd|Rd|Dr|Pl|Ct|Pkwy|N|S|E|W)\./.test(l)) errors.push(`where: no periods in abbreviations: ${l}`); });
  const cost = String(spec.cost || '').trim();
  if (/^free$/i.test(cost)) errors.push('cost: write ‘Free event’, not ‘Free’');
  else if (cost && !/^free event/i.test(cost) && !/[a-z]{3,}/i.test(cost.split(';')[0])) errors.push(`cost: say what the price is for (‘$10 admission’, ‘$5 suggested donation’): ${cost}`);
  for (const k of ['what', 'when', 'where']) if (lines(k).some((l) => l.includes('&'))) errors.push(`${k}: an ampersand belongs only in the title`);
  for (const k of ['description', 'cost', 'note']) if (String(spec[k] || '').includes('&')) errors.push(`${k}: an ampersand belongs only in the title`);
  if (lines('what').length && /\.\s*$/.test(lines('what').slice(-1)[0])) warnings.push('what: no period at the end of the phrase');
  const words = [].concat(lines('title'), lines('what'), lines('when'), lines('where'), [cost, spec.description || '', spec.note || '']);
  words.forEach((w) => { const m = w.match(/\$?\d[\d:.,]*(?:am|pm|in|ft)?\s+to\s+\$?\d[\d:.,]*(?:am|pm|in|ft)?/); if (m) errors.push(`a range takes an en dash with no spaces, not ‘to’ (MECH-001): ${m[0]}`); });
  const all = words.join(' ');
  if (/\u2014/.test(all)) errors.push('an em dash (MECH-001)');
  if (/"[^"]*"/.test([spec.description, spec.note].join(' '))) errors.push('straight double quotes (MECH-004)');
  if (/!/.test(all)) errors.push('an exclamation mark (MECH-012)');
  const count = (k, n) => { const max = limitFor(size, k, fields); if (max && n > max) errors.push(`${k} is ${n} characters; the most is ${max}${k === 'note' && size === 'full' ? (fields.description.trim() ? ' beside a description' : ' with no description') : ''} (FLY-${k === 'title' ? '002' : k === 'what' ? '003' : '007'})`); };
  count('title', fields.title.length);
  count('what', fields.what.length);
  if (size === 'full') count('description', fields.description.trim().length);
  count('note', String(spec.note || '').trim().replace(/^note:\s*/i, '').length);
  return { errors, warnings };
}
