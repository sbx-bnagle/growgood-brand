#!/usr/bin/env node
// Renders a flyer spec (brand/formats/flyer.md) to a PDF and a PNG preview, and reports what does
// not fit. The template owns the grid, type and spacing; the spec owns the words, their line
// breaks, the spot and the logo corner. Usage:
//   node tools/flyer/render.mjs <spec.json>... [--out dir]
// Each spec writes <name>.pdf, <name>.png and <name>.report.json; the run exits 1 if any spec has
// errors.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../lib/serve-build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIB = path.join(ROOT, 'assets/library');
const SPOTS = { aster: 'A-0023', bird: 'A-0024', fern: 'A-0025', glove: 'A-0026', oak: 'A-0027', pruner: 'A-0028', rabbit: 'A-0029', watercan: 'A-0030', worm: 'A-0031' };
const LOGO = 'A-0032';

// Reads an SVG from the library and returns its paths and viewBox, so it can be drawn in black,
// or in white as a knockout halo, without its own stylesheet leaking into the page.
function svgParts(id) {
  const file = fs.readdirSync(LIB).find((f) => f.startsWith(id + '-') && f.endsWith('.svg'));
  const src = fs.readFileSync(path.join(LIB, file), 'utf8');
  const vb = src.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const paths = (src.match(/<path\b[^>]*\/>/g) || []).map((p) => p.replace(/\sclass="[^"]*"/, '')).join('');
  return { w: vb[2], h: vb[3], vb: vb.join(' '), paths };
}

const PAGE_SCRIPT = String.raw`
const PT = 4 / 3; // CSS px per pt
const FMT = {
  full: { w: 612, h: 792, ruleTop: 636, titleCol: 279, whatCol: 130.5, cols: [18, 166.5, 315, 463.5], colW: 130.5, bottom: 771, image: [18, 18, 594, 618], logo: [96, 126], gap: 18 },
  '4up': { w: 306, h: 396, titleCol: 270, whatCol: 270, cols: [18, 162], colW: 126, last: 366, image: [18, 18, 288, null], logo: [42, 60], gap: 9, minImage: 96 },
};
const offsets = {};
function baselineOffset(cls) {
  if (offsets[cls] != null) return offsets[cls];
  const d = document.createElement('div'); d.className = 't ' + cls; d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden';
  d.innerHTML = 'Hg<span style="display:inline-block;width:0;height:0;vertical-align:baseline"></span>';
  document.body.appendChild(d); const o = d.lastChild.offsetTop / PT; d.remove();
  return (offsets[cls] = o);
}
function el(parent, cls, x, y, w, html) {
  const d = document.createElement('div'); d.className = cls;
  d.style.left = x + 'pt'; d.style.top = y + 'pt'; if (w != null) d.style.width = w + 'pt';
  if (html != null) d.innerHTML = html;
  parent.appendChild(d); return d;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// One line set by hand: placed so its baseline lands on y. Returns its width in pt.
function line(parent, cls, x, baseline, text) {
  const d = el(parent, 't ' + cls + ' nowrap', x, baseline - baselineOffset(cls), null, '<span>' + esc(text) + '</span>');
  return d.firstChild.getBoundingClientRect().width / PT;
}
// A paragraph the template wraps. Returns its line count.
function para(parent, cls, x, baseline, w, text) {
  const d = el(parent, 't ' + cls, x, baseline - baselineOffset(cls), w, esc(text));
  return Math.round(d.getBoundingClientRect().height / PT / 9);
}
function measureLines(cls, w, text) { // line count before placing
  const d = el(document.body, 't ' + cls, 0, 0, w, esc(text)); d.style.visibility = 'hidden';
  const n = Math.round(d.getBoundingClientRect().height / PT / 9); d.remove(); return n;
}
function rect(parent, x, y, w, h, cls) { return el(parent, cls || 'rule', x, y, w).style.height = h + 'pt'; }

function svg(parent, art, x, y, w, halo) {
  const h = w * art.h / art.w;
  const k = art.w / w; // svg units per pt
  const s = '<svg viewBox="' + art.vb + '" width="' + w + 'pt" height="' + h + 'pt" style="position:absolute;left:' + x + 'pt;top:' + y + 'pt;overflow:visible">' +
    (halo ? '<g fill="#fff" stroke="#fff" stroke-width="' + (2 * halo * k) + '" stroke-linejoin="round">' + art.paths + '</g>' : '') +
    '<g fill="#000">' + art.paths + '</g></svg>';
  parent.insertAdjacentHTML('beforeend', s);
  return { x, y, w, h };
}

function checkWords(spec, errors, warnings) {
  const lines = (k) => (Array.isArray(spec[k]) ? spec[k] : []);
  for (const k of ['title', 'what', 'when', 'where']) lines(k).forEach((l, i) => { if (/,\s*$/.test(l)) errors.push(k + ' line ' + (i + 1) + ' ends in a comma'); });
  lines('when').forEach((l) => {
    if (/\b[A-Z][a-z]+ \d\b/.test(l)) errors.push('when: zero-pad a one-digit day (‘May 05’): ' + l);
    if (/\b0\d:/.test(l)) errors.push('when: hours are not zero-padded: ' + l);
    if (/(\d:\d\d|am|pm|noon)\s*,\s*\d{1,2}:/.test(l)) errors.push('when: join two times with ‘and’, not a comma: ' + l);
  });
  const abbrev = /\b(St|Ave|Blvd|Rd|Dr|Pl|Ct|Pkwy|N|S|E|W)\./;
  lines('where').forEach((l) => { if (abbrev.test(l)) errors.push('where: no periods in abbreviations: ' + l); });
  if (/^free$/i.test((spec.cost || '').trim())) errors.push('cost: write ‘Free event’, not ‘Free’');
  for (const k of ['what', 'when', 'where']) if (lines(k).some((l) => l.includes('&'))) errors.push(k + ': an ampersand belongs only in the title');
  for (const k of ['description', 'cost', 'note']) if ((spec[k] || '').includes('&')) errors.push(k + ': an ampersand belongs only in the title');
  if (lines('what').length && /\.\s*$/.test(lines('what').slice(-1)[0])) warnings.push('what: no period at the end of the phrase');
  const all = JSON.stringify(spec);
  const words = [].concat(lines('title'), lines('what'), lines('when'), lines('where'), [spec.cost || '', spec.description || '', spec.note || '']);
  words.forEach((w) => { const m = w.match(/\$?\d[\d:.,]*(?:am|pm|in|ft)?\s+to\s+\$?\d[\d:.,]*(?:am|pm|in|ft)?/); if (m) errors.push('a range takes an en dash with no spaces, not ‘to’ (MECH-001): ' + m[0]); });
  if (/[\u2014]/.test(all)) errors.push('an em dash (MECH-001)');
  if (/"[^"]*"/.test([spec.description, spec.note].join(' '))) errors.push('straight double quotes (MECH-004)');
  if (/!/.test(all)) errors.push('an exclamation mark (MECH-012)');
}

window.renderFlyer = function (spec, art) {
  const errors = [], warnings = [];
  const f = FMT[spec.format];
  if (!f) return { errors: ['format must be full or 4up'], warnings };
  const L = (k) => (Array.isArray(spec[k]) ? spec[k].filter((s) => String(s).trim()) : []);
  const title = L('title'), what = L('what'), when = L('when'), where = L('where');
  const cost = (spec.cost || '').trim(), note = (spec.note || '').trim();
  let description = (spec.description || '').trim();
  if (spec.format === '4up' && description) { warnings.push('4up has no description; it was left out'); description = ''; }
  if (!title.length) errors.push('title is empty');
  if (title.length > 3) errors.push('title has ' + title.length + ' lines; the most is 3');
  if (what.length > 2) errors.push('what has ' + what.length + ' lines; the most is 2');
  if (when.length > 3) errors.push('when has ' + when.length + ' lines; the most is 3');
  if (where.length > 3) errors.push('where has ' + where.length + ' lines; the most is 3');
  checkWords(spec, errors, warnings);
  const logo = spec.logo || {}, spot = spec.spot || {};
  if (!['tl', 'tr', 'bl', 'br'].includes(logo.corner)) errors.push('logo.corner must be tl, tr, bl or br');
  const size = Number(logo.size);
  if (!(size >= f.logo[0] && size <= f.logo[1])) errors.push('logo.size ' + logo.size + ' is outside ' + f.logo.join('–') + 'pt');
  if (!art.spot) errors.push('spot.name ‘' + spot.name + '’ is not a spot');
  const overlap = Number(spot.overlap || 0);
  if (spec.format === '4up' && !(overlap >= 0 && overlap <= 12)) errors.push('spot.overlap must be 0–12');

  const page = el(document.body, 'page', 0, 0, f.w); page.style.height = f.h + 'pt';
  const wide = (got, max, what) => { if (got > max + 0.5) errors.push(what + ' is ' + got.toFixed(0) + 'pt wide; the column is ' + max + 'pt'); };
  const lines = (arr, cls, x, b0, step, max, label) => arr.map((s, i) => { wide(line(page, cls, x, b0 + i * step, s), max, label + ' line ' + (i + 1) + ' ‘' + s + '’'); return b0 + i * step; });
  const blocks = [when, where, cost ? [cost] : []].filter((b) => b.length);
  let ruleTop, last = 0;

  if (spec.format === 'full') {
    ruleTop = f.ruleTop;
    rect(page, 18, ruleTop, 576, 2);
    const tb = lines(title, 'title', 18, ruleTop + 36, 27, f.titleCol, 'title');
    const body0 = ruleTop + 27;
    const stack = (x, b, items) => { // what (optional), then the detail blocks, 15pt apart
      let y = b;
      items.forEach((blk, i) => { const ys = lines(blk.lines, blk.cls, x, y, 9, f.colW, blk.label); y = ys[ys.length - 1] + 15; });
      return y - 15;
    };
    const detailItems = blocks.map((b) => ({ lines: b, cls: 'body', label: b === when ? 'when' : b === where ? 'where' : 'cost' }));
    if (description) {
      if (what.length) last = Math.max(last, lines(what, 'what', 18, tb[tb.length - 1] + 18, 9, f.whatCol, 'what').pop());
      const n = para(page, 'body', f.cols[2], body0, f.colW, description); last = Math.max(last, body0 + (n - 1) * 9);
      let y = detailItems.length ? stack(f.cols[3], body0, detailItems) : null;
      if (note) {
        let nb = body0;
        if (y != null) { rect(page, f.cols[3], y + 9 - 0.2, f.colW, 0.4, 'hair'); nb = y + 18; }
        const nn = para(page, 'body', f.cols[3], nb, f.colW, note); y = nb + (nn - 1) * 9;
      }
      if (y != null) last = Math.max(last, y);
    } else {
      const items = (what.length ? [{ lines: what, cls: 'what', label: 'what' }] : []).concat(detailItems);
      if (items.length) last = Math.max(last, stack(f.cols[2], body0, items.map((it) => (it.cls === 'what' ? Object.assign({}, it) : it))));
      if (note) { const nn = para(page, 'body', f.cols[3], body0, f.colW, note); last = Math.max(last, body0 + (nn - 1) * 9); }
      if (!items.length && !note) warnings.push('only a title: columns 3 and 4 are empty');
    }
    if (title.length) last = Math.max(last, tb[tb.length - 1]);
    if (last > f.bottom) errors.push('text runs to a baseline at ' + last + 'pt, past the bottom margin (' + f.bottom + 'pt)');
  } else {
    // 4-up: build from the bottom up so shorter text moves down.
    let b = f.last; // the next block's first baseline sits relative to this
    const nn = note ? measureLines('body', 270, note) : 0;
    let noteFirst = null, hair = null, detLast = null, whatFirst = null;
    if (note) { noteFirst = b - (nn - 1) * 9; b = noteFirst - 18; hair = noteFirst - 9; }
    const col1 = [].concat(when.length ? [when] : [], cost ? [[cost]] : []);
    const col1Off = col1.length === 2 ? (when.length - 1) * 9 + 15 : col1.length ? (col1[0].length - 1) * 9 : -1;
    const col2Off = where.length ? (where.length - 1) * 9 : -1;
    const detOff = Math.max(col1Off, col2Off);
    let detFirst = null;
    if (detOff >= 0) { detLast = b; detFirst = detLast - detOff; b = detFirst - 15; }
    else if (!note) b = f.last + 15; // nothing below the what line
    let whatLast = null;
    if (what.length) {
      whatLast = detFirst != null ? detFirst - 15 : note ? hair - 9 : f.last;
      whatFirst = whatLast - (what.length - 1) * 9;
    }
    const below = whatFirst != null ? whatFirst : detFirst != null ? detFirst : noteFirst != null ? hair : f.last + 27;
    const titleLast = below - 27;
    const titleFirst = titleLast - (title.length - 1) * 27;
    ruleTop = titleFirst - 36;
    rect(page, 18, ruleTop, 270, 2);
    lines(title, 'title', 18, titleFirst, 27, f.titleCol, 'title');
    if (what.length) lines(what, 'what', 18, whatFirst, 9, f.whatCol, 'what');
    if (detFirst != null) {
      let y = detFirst;
      if (when.length) { lines(when, 'body', f.cols[0], y, 9, f.colW, 'when'); y += (when.length - 1) * 9 + 15; }
      if (cost) lines([cost], 'body', f.cols[0], y, 9, f.colW, 'cost');
      if (where.length) lines(where, 'body', f.cols[1], detFirst, 9, f.colW, 'where');
    }
    if (note) { if (detFirst != null || what.length) rect(page, 18, hair - 0.2, 270, 0.4, 'hair'); para(page, 'body', 18, noteFirst, 270, note); }
    if (ruleTop - 18 < f.minImage) errors.push('the text leaves ' + (ruleTop - 18) + 'pt for the image; the least is ' + f.minImage + 'pt');
  }

  // The image area above the rule: the logo in its corner, the spot in the larger space left.
  const ia = f.image.slice(); if (ia[3] == null) ia[3] = ruleTop;
  const out = { ruleTop };
  if (art.spot && ['tl', 'tr', 'bl', 'br'].includes(logo.corner) && size) {
    const g = f.gap, A = ia, W = A[2] - A[0], H = A[3] - A[1];
    const left = logo.corner[1] === 'l', top = logo.corner[0] === 't';
    const lx = left ? A[0] : A[2] - size;
    const ly = top ? A[1] : A[3] - size - (spec.format === '4up' ? 9 : 0);
    const a = art.spot.w / art.spot.h;
    const fit = (bw, bh) => { const w = Math.min(bw, bh * a); return { w, h: w / a }; };
    const beside = { x0: left ? lx + size + g : A[0], x1: left ? A[2] : lx - g, y0: A[1], y1: A[3] };
    const stacked = { x0: A[0], x1: A[2], y0: top ? ly + size + g : A[1], y1: top ? A[3] : ly - g };
    const bands = spec.format === '4up' ? [beside] : [beside, stacked];
    let best = null;
    for (const bd of bands) { const s = fit(bd.x1 - bd.x0, bd.y1 - bd.y0); if (!best || s.w * s.h > best.s.w * best.s.h) best = { bd, s }; }
    const { bd, s } = best;
    const sx = bd.x0 + (bd.x1 - bd.x0 - s.w) / 2;
    const sy = spec.format === '4up' ? A[3] + overlap - s.h : bd.y0 + (bd.y1 - bd.y0 - s.h) / 2;
    out.spot = svg(page, art.spot, sx, sy, s.w, spec.format === '4up' ? 2.5 : 0);
    out.logo = svg(page, art.logo, lx, ly, size, 0);
    if (s.w < W * 0.45 && s.h < H * 0.6) warnings.push('the spot came out small (' + s.w.toFixed(0) + '×' + s.h.toFixed(0) + 'pt); try another logo corner');
  }
  return { errors, warnings, layout: out };
};
`;

const CSS = `
@page { size: 8.5in 11in; margin: 0 }
html, body { margin: 0; padding: 0 }
body { width: 612pt; height: 792pt; position: relative; background: #fff; }
.page { position: absolute; overflow: hidden; }
.page div, .page svg { position: absolute; }
.t { font-family: 'Alegreya Sans'; color: #000; font-variant-numeric: oldstyle-nums proportional-nums; font-kerning: normal; }
.nowrap { white-space: nowrap }
.title { font-size: 30pt; line-height: 27pt; font-weight: 700; }
.what { font-size: 8pt; line-height: 9pt; font-weight: 700; }
.body { font-size: 8pt; line-height: 9pt; font-weight: 400; }
.rule, .hair { background: #000; }
.cut { position: absolute; background: #000; }
`;

async function renderOne(browser, file, outDir) {
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const name = path.basename(file).replace(/\.json$/, '');
  const art = { logo: svgParts(LOGO), spot: SPOTS[spec.spot && spec.spot.name] ? svgParts(SPOTS[spec.spot.name]) : null };
  const page = await browser.newPage({ viewport: { width: 816, height: 1056 } });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><script>${PAGE_SCRIPT}</script></body></html>`);
  await page.evaluate(() => document.fonts.load("700 30pt 'Alegreya Sans'").then(() => document.fonts.load("400 8pt 'Alegreya Sans'")));
  let report;
  if (spec.format === '4up') {
    // Four cards to a Letter sheet, with cut lines between them. `cards` (1–4 entries of spot and
    // logo) gives variations, repeated in order; without it every card uses `spot` and `logo`.
    const cards = Array.isArray(spec.cards) && spec.cards.length ? spec.cards.slice(0, 4) : [{ spot: spec.spot, logo: spec.logo }];
    const errors = new Set(), warnings = new Set(), layout = [];
    for (let i = 0; i < 4; i++) {
      const v = cards[i % cards.length];
      const s = Object.assign({}, spec, { spot: v.spot || spec.spot, logo: v.logo || spec.logo });
      const a = { logo: art.logo, spot: SPOTS[s.spot && s.spot.name] ? svgParts(SPOTS[s.spot.name]) : null };
      const r = await page.evaluate(([s, a, i]) => { const r = window.renderFlyer(s, a); const p = document.querySelectorAll('.page'); const c = p[p.length - 1]; c.style.left = (i % 2) * 306 + 'pt'; c.style.top = Math.floor(i / 2) * 396 + 'pt'; return r; }, [s, a, i]);
      const tag = cards.length > 1 ? 'card ' + (i % cards.length + 1) + ': ' : '';
      r.errors.forEach((e) => errors.add(/^(logo|spot)/.test(e) ? tag + e : e));
      r.warnings.forEach((w) => warnings.add(/spot|logo/.test(w) ? tag + w : w));
      layout.push(r.layout);
    }
    if (Array.isArray(spec.cards) && spec.cards.length > 4) errors.add('cards has ' + spec.cards.length + ' entries; a sheet holds 4');
    report = { errors: [...errors], warnings: [...warnings], layout };
    await page.evaluate(() => {
      const cut = (x, y, w, h) => { const d = document.createElement('div'); d.className = 'cut'; Object.assign(d.style, { left: x + 'pt', top: y + 'pt', width: w + 'pt', height: h + 'pt' }); document.body.appendChild(d); };
      cut(305.75, 18, 0.5, 756); cut(18, 395.75, 576, 0.5);
    });
  } else {
    report = await page.evaluate(([s, a]) => window.renderFlyer(s, a), [spec, art]);
  }
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight));
  const fontOk = await page.evaluate(() => document.fonts.check("700 30pt 'Alegreya Sans'") && document.fonts.check("400 8pt 'Alegreya Sans'"));
  if (!fontOk) report.errors.push('Alegreya Sans did not load ' + JSON.stringify(fonts));
  await page.pdf({ path: path.join(outDir, name + '.pdf'), width: '8.5in', height: '11in', printBackground: true });
  await page.screenshot({ path: path.join(outDir, name + '.png'), clip: { x: 0, y: 0, width: 816, height: 1056 } });
  await page.close();
  fs.writeFileSync(path.join(outDir, name + '.report.json'), JSON.stringify(report, null, 2) + '\n');
  return { name, report };
}

const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const outDir = oi >= 0 ? args.splice(oi, 2)[1] : process.cwd();
fs.mkdirSync(outDir, { recursive: true });
const browser = await launch();
if (!browser) { console.error('No Chrome or Chromium to render with.'); process.exit(2); }
let failed = 0;
for (const file of args) {
  const { name, report } = await renderOne(browser, file, outDir);
  if (report.errors.length) failed++;
  console.log(`${report.errors.length ? 'FAIL' : 'ok  '} ${name}` + report.errors.map((e) => '\n     error: ' + e).join('') + report.warnings.map((w) => '\n     warning: ' + w).join(''));
}
await browser.close();
process.exit(failed ? 1 : 0);
