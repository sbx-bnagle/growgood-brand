#!/usr/bin/env node
// Makes each spot’s silhouette, the shape a photo is clipped to in a social image (D-077). A spot
// is an ink drawing, so its file can’t clip a picture: only the lines would show. This fills the
// drawing from its outer edge inward, closing gaps in the line up to twice `close`.
// The shapes come only from the approved spots in the asset library, and change only with them.
// Usage: node tools/build-masks.mjs   Writes assets/masks/<spot>.png. Needs Chrome or Chromium.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/serve-build.mjs';
import { SPOTS } from '../request/flyer.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LONG = 1200; // px on the longer side: more than any social image shows

// Runs in the page: the drawing’s silhouette as a PNG, cropped to its edges.
const silhouette = async ({ src, long, close }) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const s = long / Math.max(img.naturalWidth, img.naturalHeight);
  const pad = close + 4;
  const w = Math.round(img.naturalWidth * s) + 2 * pad;
  const h = Math.round(img.naturalHeight * s) + 2 * pad;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, pad, pad, w - 2 * pad, h - 2 * pad);
  const data = g.getImageData(0, 0, w, h);
  // Distance to the nearest marked pixel, near enough to round (a 3-4 chamfer).
  const distance = (on) => {
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = on[i] ? 0 : 1e6;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = Math.min(d[y * w + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 4 / 3, at(x + 1, y - 1) + 4 / 3);
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) d[y * w + x] = Math.min(d[y * w + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 4 / 3, at(x - 1, y + 1) + 4 / 3);
    return d;
  };
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = data.data[i * 4 + 3] > 100 ? 1 : 0;
  const toInk = distance(ink);
  // Everything reachable from the corner without coming within `close` of the ink is outside.
  const out = new Uint8Array(w * h);
  const stack = [0];
  out[0] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < out.length && !out[j] && toInk[j] > close) { out[j] = 1; stack.push(j); }
  }
  // Grow the outside back by the same amount, up to the ink. The edge fades over one pixel.
  const toOut = distance(out);
  let l = w; let t = h; let r = 0; let b = 0;
  for (let i = 0; i < ink.length; i++) {
    const a = ink[i] ? 1 : Math.max(0, Math.min(1, toOut[i] - close));
    data.data.set([0, 0, 0, Math.round(a * 255)], i * 4);
    if (a > 0) { const x = i % w; const y = (i - x) / w; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  }
  const o = document.createElement('canvas');
  o.width = r - l + 1; o.height = b - t + 1;
  o.getContext('2d').putImageData(data, -l, -t);
  return { png: o.toDataURL('image/png').split(',')[1], width: o.width, height: o.height };
};

const browser = await launch();
if (!browser) { console.error('No Chrome or Chromium to draw with.'); process.exit(1); }
try {
  mkdirSync(join(ROOT, 'assets', 'masks'), { recursive: true });
  const files = readdirSync(join(ROOT, 'assets', 'library'));
  await Promise.all(SPOTS.map(async (s) => {
    const page = await browser.newPage();
    const file = files.find((f) => f.startsWith(`${s.asset}-`));
    const src = `data:image/svg+xml;base64,${readFileSync(join(ROOT, 'assets', 'library', file)).toString('base64')}`;
    const m = await page.evaluate(silhouette, { src, long: LONG, close: s.close ?? 14 });
    const bytes = Buffer.from(m.png, 'base64');
    writeFileSync(join(ROOT, 'assets', 'masks', `${s.name}.png`), bytes);
    console.log(`${s.name}: ${m.width}×${m.height}px, ${Math.round(bytes.length / 1024)}KB`);
  }));
} finally {
  await browser.close();
}
