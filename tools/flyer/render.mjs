#!/usr/bin/env node
// Renders a flyer spec (brand/formats/flyer.md) to a PDF and a PNG preview, and reports what does
// not fit. The template owns the grid, type and spacing; the spec owns the words, their line
// breaks, and the spot and where it sits. The template sizes the spot and puts the logo in the
// open space left; on a 4-up sheet it varies both from card to card (FLY-014). Usage:
//   node tools/flyer/render.mjs <spec.json>... [--out dir]
// Each spec writes <name>.pdf, <name>.png and <name>.report.json; the run exits 1 if any spec has
// errors. The request drafter calls renderSpecs() instead.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../lib/serve-build.mjs';
import { SPOTS as SPOT_LIST, specFindings, quarterCards } from '../../request/flyer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIB = path.join(ROOT, 'assets/library');
const SPOTS = Object.fromEntries(SPOT_LIST.map((s) => [s.name, s.asset]));
const LOGO = 'A-0032';
const turnOf = (name) => SPOT_LIST.find((s) => s.name === name)?.turn || 0;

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
const WEB = 'For more info: growgoodgardens.com'; // C-019; the last line of every flyer, bold
const FMT = {
  full: { w: 612, h: 792, ruleTop: 630, titleCol: 279, whatCol: 130.5, cols: [18, 166.5, 315, 463.5], colW: 130.5, bottom: 771, image: [18, 18, 594, 612], logo: [96, 126], logoTarget: 108, room: 1.3, gap: 18, },
  '4up': { w: 306, h: 396, titleCol: 270, whatCol: 270, cols: [18, 162], colW: 126, last: 366, image: [18, 18, 288, null], logo: [42, 60], logoTarget: 51, logoBase: 54, room: 1.8, gap: 9, minImage: 96, },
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
// Rules, spots and the logo are drawn in one SVG layer per page, in points. A CSS box would be
// snapped to whole pixels in the PDF (a 0.4pt hairline prints at 0.75pt); SVG geometry is not.
const NS = 'http://www.w3.org/2000/svg';
function layer(parent, w, h) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); s.setAttribute('width', w + 'pt'); s.setAttribute('height', h + 'pt');
  s.style.cssText = 'position:absolute;left:0;top:0;overflow:visible'; parent.appendChild(s); return s;
}
function rect(ov, x, y, w, h, fill) {
  const r = document.createElementNS(NS, 'rect');
  [['x', x], ['y', y], ['width', w], ['height', h], ['fill', fill || '#000']].forEach(([k, v]) => r.setAttribute(k, v));
  ov.appendChild(r);
}
function svg(ov, art, x, y, w) {
  const h = w * art.h / art.w;
  ov.insertAdjacentHTML('beforeend', '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + art.vb + '"><g fill="#000">' + art.paths + '</g></svg>');
  return { x: +x.toFixed(1), y: +y.toFixed(1), w: +w.toFixed(1), h: +h.toFixed(1) };
}

// The spot as a bitmap, so the template can see its shape: where it is open, and where its lower
// edge meets the rule. S is a summed-area table of ink pixels.
const masks = {};
async function artMask(art) {
  const key = art.vb + art.paths.length;
  if (masks[key]) return masks[key];
  const W = 800, H = Math.round(W * art.h / art.w);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="' + NS + '" viewBox="' + art.vb + '" width="' + W + '" height="' + H + '"><g fill="#000">' + art.paths + '</g></svg>');
  await img.decode();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const S = new Int32Array((W + 1) * (H + 1));
  let lowest = 0;
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) { const ink = d[(y * W + x) * 4 + 3] > 127 ? 1 : 0; row += ink; if (ink) lowest = y; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
  }
  return (masks[key] = { W, H, S, lowest });
}
// The same art rotated by deg (clockwise when positive), in a box drawn tight around its ink.
async function turned(art, deg) {
  if (!deg) return art;
  const D = Math.ceil(Math.hypot(art.w, art.h)), [vx, vy] = art.vb.split(' ').map(Number);
  const cx = vx + art.w / 2, cy = vy + art.h / 2, x0 = cx - D / 2, y0 = cy - D / 2;
  const paths = '<g transform="rotate(' + deg + ' ' + cx + ' ' + cy + ')">' + art.paths + '</g>';
  const m = await artMask({ w: D, h: D, vb: [x0, y0, D, D].join(' '), paths });
  const u = D / m.W; let l = 0, r = m.W, t = 0, b = m.H;
  while (l < r && !inkIn(m, l, 0, l + 1, m.H)) l++;
  while (r > l && !inkIn(m, r - 1, 0, r, m.H)) r--;
  while (t < b && !inkIn(m, 0, t, m.W, t + 1)) t++;
  while (b > t && !inkIn(m, 0, b - 1, m.W, b)) b--;
  const w = (r - l) * u, h = (b - t) * u;
  return { w, h, vb: [x0 + l * u, y0 + t * u, w, h].join(' '), paths, turn: deg };
}
function inkIn(m, x0, y0, x1, y1) { // ink pixels in a box of mask pixels
  const cx = (v) => Math.max(0, Math.min(m.W, Math.round(v))), cy = (v) => Math.max(0, Math.min(m.H, Math.round(v)));
  x0 = cx(x0); x1 = cx(x1); y0 = cy(y0); y1 = cy(y1);
  if (x1 <= x0 || y1 <= y0) return 0;
  const W1 = m.W + 1;
  return m.S[y1 * W1 + x1] - m.S[y0 * W1 + x1] - m.S[y1 * W1 + x0] + m.S[y0 * W1 + x0];
}
// Squared distance transform in one dimension (Felzenszwalb and Huttenlocher).
function dt1(f, n) {
  const d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  let k = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  return d;
}
// The open space left in the logo area, split into areas where the spot pinches it. R is, for
// each cell, the radius of the largest circle centred there that keeps 'gap' from the ink and
// stays inside the area. Areas are grown from the widest places down (a watershed): where two
// meet at a pinch, they stay apart unless the narrower one is barely wider than the pinch. Each
// area has a size (cells) and a peak (its widest circle).
function openSpace(m, sp, LA, gap, cell, prominence) {
  const nx = Math.ceil((LA[2] - LA[0]) / cell), ny = Math.ceil((LA[3] - LA[1]) / cell), N = nx * ny;
  const k = m.W / sp.w;
  const g = new Float64Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = LA[0] + i * cell, y = LA[1] + j * cell;
    g[j * nx + i] = inkIn(m, (x - sp.x) * k, (y - sp.y) * k, (x + cell - sp.x) * k, (y + cell - sp.y) * k) ? 0 : 1e20;
  }
  const col = new Float64Array(ny);
  for (let i = 0; i < nx; i++) { for (let j = 0; j < ny; j++) col[j] = g[j * nx + i]; const d = dt1(col, ny); for (let j = 0; j < ny; j++) g[j * nx + i] = d[j]; }
  const row = new Float64Array(nx), R = new Float64Array(N);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) row[i] = g[j * nx + i];
    const d = dt1(row, nx);
    for (let i = 0; i < nx; i++) {
      const x = LA[0] + (i + 0.5) * cell, y = LA[1] + (j + 0.5) * cell;
      R[j * nx + i] = Math.min(Math.sqrt(d[i]) * cell - cell - gap, x - LA[0], LA[2] - x, y - LA[1], LA[3] - y);
    }
  }
  const order = []; for (let q = 0; q < N; q++) if (R[q] > 0) order.push(q);
  order.sort((p, q) => R[q] - R[p]);
  const parent = new Int32Array(N).fill(-1), peak = new Float64Array(N), size = new Int32Array(N);
  const find = (q) => { while (parent[q] !== q) { parent[q] = parent[parent[q]]; q = parent[q]; } return q; };
  for (const q of order) {
    const i = q % nx, j = (q - i) / nx, roots = [];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj;
      if ((di || dj) && a >= 0 && b >= 0 && a < nx && b < ny && parent[b * nx + a] >= 0) { const r = find(b * nx + a); if (!roots.includes(r)) roots.push(r); }
    }
    if (!roots.length) { parent[q] = q; peak[q] = R[q]; size[q] = 1; continue; }
    roots.sort((p, r) => peak[r] - peak[p]);
    const best = roots[0];
    for (const r of roots.slice(1)) if (peak[r] - R[q] < prominence) { parent[r] = best; size[best] += size[r]; }
    parent[q] = best; size[best]++;
  }
  const areas = [];
  for (const q of order) if (parent[q] === q) areas.push({ id: q, size: size[q] * cell * cell, peak: peak[q] });
  areas.sort((p, q) => q.size - p.size);
  // Where in an area a logo of radius r goes: the middle of its widest part, off the page's
  // centre line when it can be.
  const at = (area, r) => {
    const mid = (LA[0] + LA[2]) / 2, band = (LA[2] - LA[0]) * 0.06;
    let cells = order.filter((q) => R[q] >= Math.max(r, area.peak - 3) && find(q) === area.id);
    const xOf = (q) => LA[0] + (q % nx + 0.5) * cell, yOf = (q) => LA[1] + (Math.floor(q / nx) + 0.5) * cell;
    const off = cells.filter((q) => Math.abs(xOf(q) - mid) > band);
    if (off.length) cells = off;
    if (!cells.length) return null;
    let cx = 0, cy = 0; cells.forEach((q) => { cx += xOf(q); cy += yOf(q); }); cx /= cells.length; cy /= cells.length;
    let best = cells[0]; const dd = (q) => (xOf(q) - cx) ** 2 + (yOf(q) - cy) ** 2;
    cells.forEach((q) => { if (dd(q) < dd(best)) best = q; });
    return { x: xOf(best), y: yOf(best) };
  };
  const cells = (r) => order.filter((q) => R[q] >= r).map((q) => ({ x: LA[0] + (q % nx + 0.5) * cell, y: LA[1] + (Math.floor(q / nx) + 0.5) * cell, r: R[q] }));
  return { areas, at, cells };
}
// 4-up: the rule columns the spot comes within 2.5pt of. Each is cut through the rule's
// full height, so no thin strip of rule is left under the spot. Returns [x0, x1] runs in points,
// and how much of the cut is not covered by ink.
function ruleCuts(m, sp, ruleTop, clear) {
  const k = m.W / sp.w, R = clear * k;
  const b0 = (ruleTop - sp.y) * k, b1 = (ruleTop + 2 - sp.y) * k;
  const runs = []; let open = 0;
  for (let x = -Math.ceil(R); x < m.W + Math.ceil(R); x++) {
    let touched = false;
    for (let dx = -Math.floor(R); dx <= Math.floor(R) && !touched; dx++) {
      const e = Math.sqrt(R * R - dx * dx);
      if (inkIn(m, x + dx, b0 - e, x + dx + 1, b1 + e)) touched = true;
    }
    if (!touched) continue;
    if (!(inkIn(m, x, b0, x + 1, b1) >= Math.round(b1) - Math.round(b0))) open++;
    const px = sp.x + x / k;
    if (runs.length && px - runs[runs.length - 1][1] < 1.5 / k) runs[runs.length - 1][1] = px + 1 / k;
    else runs.push([px, px + 1 / k]);
  }
  // A scrap of rule shorter than 15pt between two cuts reads as a stray mark: cut it too.
  const merged = [];
  runs.forEach((r) => { if (merged.length && r[0] - merged[merged.length - 1][1] < 15) merged[merged.length - 1][1] = r[1]; else merged.push(r.slice()); });
  return { runs: merged, open: open / k };
}

// Full flyer: sizes and places the spot and the logo in the image area. The spot sits at the
// bottom of the area at its 'place', as large as it can be while the largest open area left still
// holds the logo with room around it; the logo goes in the middle of that area's widest part.
async function placeArt(f, ov, art, place, errors, warnings) {
  const m = await artMask(art.spot);
  const A = f.image;
  const a = art.spot.w / art.spot.h;
  // The spot is at most 85% of the area's width, so it always sits to one side; the logo takes
  // the largest open area that holds it with room around it.
  const wMax = Math.min((A[2] - A[0]) * 0.85, (A[3] - A[1]) * a);
  const need = f.logo[0] * f.room / 2, want = f.logoTarget * f.room / 2;
  let pick = null;
  for (let w = wMax; w > wMax * 0.25; w *= 0.97) {
    const h = w / a;
    const sp = { x: place === 'left' ? A[0] : A[2] - w, y: A[3] - h, w, h };
    const o = openSpace(m, sp, A, f.gap, 3, want * 0.2);
    const area = o.areas.find((ar) => ar.peak >= need) || null;
    pick = { sp, o, area };
    if (area && area.peak >= want) break;
  }
  const { sp, o, area } = pick;
  const size = area ? Math.min(f.logo[1], 2 * area.peak / f.room) : 0;
  if (!area) errors.push('no room for the logo beside the spot; try the other spot.place');
  const c = area ? o.at(area, size / 2 * f.room * 0.9) || o.at(area, size / 2) : null;
  const out = { spot: svg(ov, art.spot, sp.x, sp.y, sp.w) };
  if (area && c) out.logo = svg(ov, art.logo, c.x - size / 2, c.y - size / 2, size);
  if (sp.w * sp.h < (A[2] - A[0]) * (A[3] - A[1]) * 0.3) warnings.push('the spot came out small (' + sp.w.toFixed(0) + '×' + sp.h.toFixed(0) + 'pt); try the other spot.place');
  return out;
}

// 4-up: how much larger or smaller than its base size each card's spot and logo print, from 10%
// smaller to 10% larger (FLY-014). Three mixes, one for each option the requester sees.
const MIX = [
  { spot: [1.1, 0.95, 0.9, 1.05], logo: [0.9, 1.1, 1.05, 0.95] },
  { spot: [0.95, 1.1, 1.05, 0.9], logo: [1.05, 0.95, 0.9, 1.1] },
  { spot: [0.9, 1.05, 1.1, 0.95], logo: [1.1, 0.9, 0.95, 1.05] },
];
// The spot stands on the rule: its lowest ink 1pt below the rule's foot, then as far down as 12pt
// to cover more of it. Returns its box and the cuts in the rule.
// 'quick' skips the second step, for trying sizes.
function standOnRule(m, x, w, h, ruleTop, quick) {
  const lowest = (m.lowest + 1) * h / m.H, ov0 = 3 + h - lowest;
  if (quick) return { sp: { x, y: ruleTop + ov0 - h, w, h }, cuts: [] };
  let best = null;
  for (let ovl = ov0; ovl <= Math.max(ov0, 12); ovl += 0.5) {
    const c = ruleCuts(m, { x, y: ruleTop + ovl - h, w }, ruleTop, 2.5);
    if (!best || c.open < best.c.open - 0.25) best = { ovl, c };
  }
  return { sp: { x, y: ruleTop + best.ovl - h, w, h }, cuts: best.c.runs };
}
// The places a logo of this size can go beside the spot: the middle of the widest open part first,
// then the places farthest from those already found, each moved to the roomiest cell close by.
function logoPlaces(o, size, f, mid, band) {
  const cells = o.cells(size / 2 * f.room * 0.9).filter((c) => Math.abs(c.x - mid) > band);
  if (!cells.length) return [];
  const d2 = (p, q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
  const roomiest = (c) => cells.reduce((b, q) => (d2(q, c) <= 100 && q.r > b.r + 0.01 ? q : b), c);
  const found = [roomiest(cells[0])];
  while (found.length < 6) {
    let far = null, fd = 0;
    for (const c of cells) { const d = Math.min(...found.map((q) => d2(q, c))); if (d > fd) { fd = d; far = c; } }
    if (!far || fd < 24 * 24) break;
    const c = roomiest(far);
    found.push(Math.min(...found.map((q) => d2(q, c))) >= 18 * 18 ? c : far);
  }
  return found;
}
// 4-up: the four cards of a sheet are planned together (FLY-014). Each image gets a base size, the
// largest that leaves room for the logo at the largest size any of its cards prints; each card
// then varies from the base by its mix. Of the places the logo can go, the cards take the four
// that differ most in where the logo sits from the spot. Where a spot leaves too few, two cards
// may share one.
window.placeCards = async function (cards, mix) {
  // A spot that turns (FLY-015) turns the other way on each next card that has it.
  const turns = {};
  for (const c of cards) if (c.turn) { const n = (turns[c.name] = (turns[c.name] ?? (mix || 0)) + 1); c.art.spot = await turned(c.art.spot, n % 2 ? c.turn : -c.turn); }
  const f = FMT['4up'], k = MIX[(mix || 0) % MIX.length], ruleTop = sheet[0].ruleTop;
  const A = [f.image[0], f.image[1], f.image[2], ruleTop], LA = [A[0], A[1], A[2], ruleTop - f.gap];
  const mid = (A[0] + A[2]) / 2, band = (A[2] - A[0]) * 0.06;
  const want = f.logoTarget * f.room / 2;
  const masksOf = await Promise.all(cards.map((c) => artMask(c.art.spot)));
  const stand = (i, w, quick) => { const a = cards[i].art.spot.w / cards[i].art.spot.h; return standOnRule(masksOf[i], cards[i].place === 'left' ? A[0] : A[2] - w, w, w / a, ruleTop, quick); };
  const open = (i, sp) => openSpace(masksOf[i], sp, LA, f.gap, 1.5, want * 0.2);
  const plan = cards.map(() => null), errors = cards.map(() => []), warnings = cards.map(() => []);
  // The logo's base size is the same on every card. It steps down only where long text leaves so
  // little height that a spot would have to come out small to make room.
  const smallest = f.logo[0] / 0.9;
  for (const logoBase of [f.logoBase, (f.logoBase + smallest) / 2, smallest]) {
    let fits = true;
    for (const name of new Set(cards.map((c) => c.name))) {
      const own = cards.map((c, i) => i).filter((i) => cards[i].name === name);
      const wMax = Math.min((A[2] - A[0]) * 0.85, ...own.map((i) => (A[3] - A[1]) * cards[i].art.spot.w / cards[i].art.spot.h));
      const least = wMax * (logoBase === smallest ? 0.25 : 0.5);
      let base = wMax / 1.1, done = false;
      const at = (i, quick) => {
        const st = stand(i, base * k.spot[i], quick), size = logoBase * k.logo[i];
        return { ...st, size, places: logoPlaces(open(i, st.sp), size, f, mid, band) };
      };
      for (; base > least && !done; base *= 0.97) {
        if (!own.every((i) => at(i, true).places.length)) continue;
        own.forEach((i) => { plan[i] = at(i); });
        done = own.every((i) => plan[i].places.length);
      }
      if (!done) { fits = false; own.forEach((i) => { plan[i] = at(i); }); }
    }
    if (fits) break;
  }
  plan.forEach(({ sp, places }, i) => {
    if (!places.length) errors[i].push('no room for the logo beside the spot; try the other spot.place');
    if (sp.w * sp.h < (A[2] - A[0]) * (A[3] - A[1]) * 0.25) warnings[i].push('the spot came out small (' + sp.w.toFixed(0) + '×' + sp.h.toFixed(0) + 'pt); try the other spot.place');
  });
  // Every way to give each card one of its places; keep the one that sets the cards farthest apart,
  // two by two. Past 50pt apart, farther is no better, so one close pair does not hide another.
  // The mirror of a place counts as partly the same.
  const from = (i, c) => ({ x: c.x - plan[i].sp.x - plan[i].sp.w / 2, y: c.y - plan[i].sp.y - plan[i].sp.h / 2, r: c.r });
  const options = plan.map((p, i) => (p.places.length ? p.places.map((c) => ({ c, v: from(i, c) })) : [null]));
  let best = null;
  const walk = (i, picked) => {
    if (i < options.length) { options[i].forEach((o) => walk(i + 1, picked.concat([o]))); return; }
    let score = 0;
    picked.forEach((p, n) => {
      if (!p) return;
      score += 0.2 * p.v.r;
      picked.slice(n + 1).forEach((q) => {
        if (!q) return;
        score += Math.min(50, Math.hypot(p.v.x - q.v.x, p.v.y - q.v.y)) + 0.5 * Math.min(50, Math.hypot(Math.abs(p.v.x) - Math.abs(q.v.x), p.v.y - q.v.y));
      });
    });
    if (!best || score > best.score) best = { score, picked };
  };
  walk(0, []);
  return plan.map((p, i) => {
    const ov = sheet[i].ov, art = cards[i].art;
    p.cuts.forEach(([x0, x1]) => rect(ov, x0, ruleTop - 0.25, x1 - x0, 2.5, '#fff'));
    const layout = { ruleTop, spot: svg(ov, art.spot, p.sp.x, p.sp.y, p.sp.w) };
    const o = best.picked[i];
    if (o) { layout.logo = svg(ov, art.logo, o.c.x - p.size / 2, o.c.y - p.size / 2, p.size); layout.places = p.places.length; }
    if (art.spot.turn) layout.turn = art.spot.turn;
    layout.scale = { spot: k.spot[i], logo: k.logo[i] };
    return { errors: errors[i], warnings: warnings[i], layout };
  });
};
const sheet = []; // each 4-up card's drawing layer and rule, for placeCards

window.renderFlyer = async function (spec, art) {
  const errors = [], warnings = [];
  const f = FMT[spec.format];
  if (!f) return { errors: ['format must be full or 4up'], warnings };
  const L = (k) => (Array.isArray(spec[k]) ? spec[k].filter((s) => String(s).trim()) : []);
  const title = L('title'), what = L('what'), when = L('when'), where = L('where');
  const cost = (spec.cost || '').trim(), note = (spec.note || '').trim().replace(/^note:\s*/i, '');
  let description = (spec.description || '').trim();
  if (spec.format === '4up' && description) { warnings.push('4up has no description; it was left out'); description = ''; }
  if (!title.length) errors.push('title is empty');
  if (title.length > 3) errors.push('title has ' + title.length + ' lines; the most is 3');
  if (what.length > 2) errors.push('what has ' + what.length + ' lines; the most is 2');
  if (when.length > 3) errors.push('when has ' + when.length + ' lines; the most is 3');
  if (where.length > 3) errors.push('where has ' + where.length + ' lines; the most is 3');
  // The word checks and character limits run outside the page, from request/flyer.js.
  const spot = spec.spot || {};
  if (!art.spot) errors.push('spot.name ‘' + spot.name + '’ is not a spot');
  const place = spot.place || 'right';
  if (!['left', 'right'].includes(place)) errors.push('spot.place must be left or right; a centered spot makes the flyer symmetrical');

  const page = el(document.body, 'page', 0, 0, f.w); page.style.height = f.h + 'pt';
  const ov = layer(page, f.w, f.h);
  const wide = (got, max, what) => { if (got > max + 0.5) errors.push(what + ' is ' + got.toFixed(0) + 'pt wide; the column is ' + max + 'pt'); };
  const lines = (arr, cls, x, b0, step, max, label) => arr.map((s, i) => { wide(line(page, cls, x, b0 + i * step, s), max, label + ' line ' + (i + 1) + ' ‘' + s + '’'); return b0 + i * step; });
  const blocks = [when, where, cost ? [cost] : []].filter((b) => b.length);
  let ruleTop, last = 0;

  if (spec.format === 'full') {
    ruleTop = f.ruleTop;
    rect(ov, 18, ruleTop, 576, 2);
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
      // The note, then the website line, each under a hairline when something is above it.
      for (const [cls, text] of (note ? [['body', 'Note: ' + note]] : []).concat([['what', WEB]])) {
        let nb = body0;
        if (y != null) { rect(ov, f.cols[3], y + 9 - 0.2, f.colW, 0.4); nb = y + 18; }
        if (cls === 'what') { wide(line(page, 'what', f.cols[3], nb, text), f.colW, 'the website line'); y = nb; }
        else { const nn = para(page, 'body', f.cols[3], nb, f.colW, text); y = nb + (nn - 1) * 9; }
      }
      last = Math.max(last, y);
    } else {
      const items = (what.length ? [{ lines: what, cls: 'what', label: 'what' }] : []).concat(detailItems);
      if (items.length) last = Math.max(last, stack(f.cols[2], body0, items.map((it) => (it.cls === 'what' ? Object.assign({}, it) : it))));
      let y = null;
      if (note) { const nn = para(page, 'body', f.cols[3], body0, f.colW, 'Note: ' + note); y = body0 + (nn - 1) * 9; }
      if (y != null) { rect(ov, f.cols[3], y + 9 - 0.2, f.colW, 0.4); y += 18; } else y = body0;
      wide(line(page, 'what', f.cols[3], y, WEB), f.colW, 'the website line'); last = Math.max(last, y);
      if (!items.length && !note) warnings.push('only a title and the website line: column 3 is empty');
    }
    if (title.length) last = Math.max(last, tb[tb.length - 1]);
    if (last > f.bottom) errors.push('text runs to a baseline at ' + last + 'pt, past the bottom margin (' + f.bottom + 'pt)');
  } else {
    // 4-up: build from the bottom up so shorter text moves down.
    const base = f.last - 18; // the website line sits on the last baseline, under a hairline
    let b = base; // the next block's first baseline sits relative to this
    const nn = note ? measureLines('body', 270, 'Note: ' + note) : 0;
    let noteFirst = null, hair = null, detLast = null, whatFirst = null;
    if (note) { noteFirst = b - (nn - 1) * 9; b = noteFirst - 18; hair = noteFirst - 9; }
    const col1 = [].concat(when.length ? [when] : [], cost ? [[cost]] : []);
    const col1Off = col1.length === 2 ? (when.length - 1) * 9 + 15 : col1.length ? (col1[0].length - 1) * 9 : -1;
    const col2Off = where.length ? (where.length - 1) * 9 : -1;
    const detOff = Math.max(col1Off, col2Off);
    let detFirst = null;
    if (detOff >= 0) { detLast = b; detFirst = detLast - detOff; b = detFirst - 15; }
    else if (!note) b = base + 15; // nothing below the what line
    let whatLast = null;
    if (what.length) {
      whatLast = detFirst != null ? detFirst - 15 : note ? hair - 9 : base;
      whatFirst = whatLast - (what.length - 1) * 9;
    }
    const below = whatFirst != null ? whatFirst : detFirst != null ? detFirst : noteFirst != null ? hair : base + 27;
    const titleLast = below - (whatFirst != null ? 18 : 27); // the What line sits 18pt under the title, as on the full flyer
    const titleFirst = titleLast - (title.length - 1) * 27;
    ruleTop = titleFirst - 36;
    rect(ov, 18, ruleTop, 270, 2);
    lines(title, 'title', 18, titleFirst, 27, f.titleCol, 'title');
    if (what.length) lines(what, 'what', 18, whatFirst, 9, f.whatCol, 'what');
    if (detFirst != null) {
      let y = detFirst;
      if (when.length) { lines(when, 'body', f.cols[0], y, 9, f.colW, 'when'); y += (when.length - 1) * 9 + 15; }
      if (cost) lines([cost], 'body', f.cols[0], y, 9, f.colW, 'cost');
      if (where.length) lines(where, 'body', f.cols[1], detFirst, 9, f.colW, 'where');
    }
    if (note) { if (detFirst != null || what.length) rect(ov, 18, hair - 0.2, 270, 0.4); para(page, 'body', 18, noteFirst, 270, 'Note: ' + note); }
    rect(ov, 18, f.last - 9 - 0.2, 270, 0.4);
    wide(line(page, 'what', 18, f.last, WEB), 270, 'the website line');
    if (ruleTop - 18 < f.minImage) errors.push('the text leaves ' + (ruleTop - 18) + 'pt for the image; the least is ' + f.minImage + 'pt');
  }

  const out = { ruleTop };
  if (spec.format === '4up') sheet.push({ ov, ruleTop }); // placeCards draws the art
  // Full flyer: a spot that turns leans in over the page, away from its own side (FLY-015).
  else if (art.spot) Object.assign(out, await placeArt(f, ov, { ...art, spot: await turned(art.spot, place === 'left' ? art.turn : -art.turn) }, place, errors, warnings));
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
`;

async function renderOne(browser, spec, name, outDir) {
  const art = { turn: turnOf(spec.spot && spec.spot.name), logo: svgParts(LOGO), spot: SPOTS[spec.spot && spec.spot.name] ? svgParts(SPOTS[spec.spot.name]) : null };
  const page = await browser.newPage({ viewport: { width: 816, height: 1056 } });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><script>${PAGE_SCRIPT}</script></body></html>`);
  await page.evaluate(() => document.fonts.load("700 30pt 'Alegreya Sans'").then(() => document.fonts.load("400 8pt 'Alegreya Sans'")));
  let report;
  if (spec.format === '4up') {
    // Four cards to a Letter sheet, with cut lines between them. `cards` (1–4 entries of `spot`)
    // names each card's image and side, repeated in order; without it every card uses `spot`, on
    // alternating sides. The text is set first, then the art of all four together (FLY-014).
    const given = Array.isArray(spec.cards) && spec.cards.length ? spec.cards.slice(0, 4) : quarterCards([spec.spot && spec.spot.name], spec.spot && spec.spot.place);
    const cards = [0, 1, 2, 3].map((i) => Object.assign({}, spec.spot, given[i % given.length].spot));
    const errors = new Set(), warnings = new Set();
    let layout = [];
    const arts = cards.map((c) => ({ logo: art.logo, spot: SPOTS[c.name] ? svgParts(SPOTS[c.name]) : null }));
    const add = (r, i) => {
      const tag = given.length > 1 ? 'card ' + (i % given.length + 1) + ': ' : '';
      r.errors.forEach((e) => errors.add(/spot|logo/.test(e) ? tag + e : e));
      r.warnings.forEach((w) => warnings.add(/spot|logo/.test(w) ? tag + w : w));
    };
    for (let i = 0; i < 4; i++) {
      const r = await page.evaluate(async ([s, a, i]) => { const r = await window.renderFlyer(s, a); const p = document.querySelectorAll('.page'); const c = p[p.length - 1]; c.style.left = (i % 2) * 306 + 'pt'; c.style.top = Math.floor(i / 2) * 396 + 'pt'; return r; }, [Object.assign({}, spec, { spot: cards[i] }), arts[i], i]);
      add(r, i);
      layout.push(r.layout);
    }
    // Too little height for an image, or a spot that is none, is reported above; there is nothing to place.
    if (arts.every((a) => a.spot) && layout[0].ruleTop - 18 >= 96) {
      const placed = await page.evaluate(([c, mix]) => window.placeCards(c, mix), [cards.map((c, i) => ({ name: c.name, place: c.place || 'right', turn: turnOf(c.name), art: arts[i] })), spec.mix || 0]);
      placed.forEach(add);
      layout = placed.map((r) => r.layout);
    }
    if (Array.isArray(spec.cards) && spec.cards.length > 4) errors.add('cards has ' + spec.cards.length + ' entries; a sheet holds 4');
    report = { errors: [...errors], warnings: [...warnings], layout };
    await page.evaluate(() => {
      const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ov.setAttribute('viewBox', '0 0 612 792'); ov.setAttribute('width', '612pt'); ov.setAttribute('height', '792pt');
      ov.style.cssText = 'position:absolute;left:0;top:0'; document.body.appendChild(ov);
      ov.insertAdjacentHTML('beforeend', '<rect x="305.75" y="18" width="0.5" height="756"/><rect x="18" y="395.75" width="576" height="0.5"/>');
    });
  } else {
    report = await page.evaluate(([s, a]) => window.renderFlyer(s, a), [spec, art]);
    report.layout = [report.layout];
  }
  const words = specFindings(spec);
  report.errors.unshift(...words.errors);
  report.warnings.unshift(...words.warnings);
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight));
  const fontOk = await page.evaluate(() => document.fonts.check("700 30pt 'Alegreya Sans'") && document.fonts.check("400 8pt 'Alegreya Sans'"));
  if (!fontOk) report.errors.push('Alegreya Sans did not load ' + JSON.stringify(fonts));
  await page.pdf({ path: path.join(outDir, name + '.pdf'), width: '8.5in', height: '11in', printBackground: true });
  await page.screenshot({ path: path.join(outDir, name + '.png'), clip: { x: 0, y: 0, width: 816, height: 1056 } });
  await page.close();
  report.questions = Array.isArray(spec.questions) ? spec.questions : [];
  report.spotGap = (spec.spot && spec.spot.gap) || '';
  fs.writeFileSync(path.join(outDir, name + '.report.json'), JSON.stringify(report, null, 2) + '\n');
  return { name, report };
}

// Renders specs ({ name, spec }) into outDir with one browser. Returns [{ name, report }].
export async function renderSpecs(items, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await launch();
  if (!browser) throw new Error('No Chrome or Chromium to render with.');
  try {
    const out = [];
    for (const { name, spec } of items) out.push(await renderOne(browser, spec, name, outDir));
    return out;
  } finally { await browser.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const oi = args.indexOf('--out');
  const outDir = oi >= 0 ? args.splice(oi, 2)[1] : process.cwd();
  let failed = 0;
  let results;
  try { results = await renderSpecs(args.map((file) => ({ name: path.basename(file).replace(/\.json$/, ''), spec: JSON.parse(fs.readFileSync(file, 'utf8')) })), outDir); } catch (e) { console.error(e.message); process.exit(2); }
  for (const { name, report } of results) {
    if (report.errors.length) failed++;
    console.log(`${report.errors.length ? 'FAIL' : 'ok  '} ${name}` + report.errors.map((e) => '\n     error: ' + e).join('') + report.warnings.map((w) => '\n     warning: ' + w).join('') + report.questions.map((q) => '\n     question for the requester: ' + q).join(''));
  }
  process.exit(failed ? 1 : 0);
}
