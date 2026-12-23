#!/usr/bin/env node
// Counts the spots flyer specs use and the subjects no spot fits (spot.gap, FLY-008), so an
// overused spot and the spots worth drawing next show up over time. Usage:
//   node tools/flyer/spot-tally.mjs <dir or spec.json>...
// A 4-up spec counts once per distinct spot on its sheet. Files named *.v1.json and *.report.json
// are skipped.
import fs from 'node:fs';
import path from 'node:path';

const files = process.argv.slice(2).flatMap((p) => (fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).filter((f) => f.endsWith('.json') && !/\.(v\d+|report)\.json$/.test(f)).map((f) => path.join(p, f))
  : [p]));
const used = {}, gaps = {};
let flyers = 0;
for (const file of files) {
  let spec;
  try { spec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
  if (!spec.format || !spec.spot) continue;
  flyers++;
  const spots = [spec.spot].concat((spec.cards || []).map((c) => Object.assign({}, spec.spot, c.spot)));
  new Set(spots.map((s) => s.name)).forEach((n) => { used[n] = (used[n] || 0) + 1; });
  spots.map((s) => (s.gap || '').trim().toLowerCase()).filter(Boolean)
    .forEach((g, i, all) => { if (all.indexOf(g) === i) gaps[g] = (gaps[g] || 0) + 1; });
}
const rows = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${k.padEnd(24)} ${v}`).join('\n') || '  none';
console.log(`${flyers} flyers\n\nSpots used (flyers):\n${rows(used)}\n\nSubjects with no good spot (spot.gap):\n${rows(gaps)}`);
