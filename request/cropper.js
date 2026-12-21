// Places an image inside a spot’s shape by dragging and resizing it (D-080). Drag anywhere on the
// picture to move it; drag a corner, pinch, or use the slider to resize it. Buttons and the
// arrow, + and − keys do the same without dragging (A11Y). `outputs` gives the pixel room each
// finished image has, so the alert speaks for the images being made.

import { START, MAX_ZOOM, clampCrop, sizeIn, resolution } from './crop.js';

const FILL = 0.74; // the shape’s longer side, as a share of the stage

export function makeCropper(root, { photo, shape, photoUrl, shapeUrl, name, crop, outputs, onChange }) {
  const s = shape.width / shape.height;
  const frame = { w: FILL * Math.min(1, s), h: FILL * Math.min(1, 1 / s) };
  const vars = `--gg-mask: url('${shapeUrl}'); --gg-shape: ${s}; --gg-photo: ${photo.width / photo.height}`;
  root.innerHTML = `<div class="rq-crop" tabindex="0" role="group" aria-label="Image inside the ${name.toLowerCase()} shape" aria-describedby="rq-crop-help" data-lenis-prevent>
      <div class="rq-crop__frame" style="width: ${frame.w * 100}%; ${vars}">
        <div class="gg-social-image__cut rq-crop__ghost" aria-hidden="true"><img src="${photoUrl}" alt="" draggable="false"></div>
        <div class="gg-social-image__cut"><img src="${photoUrl}" alt="" draggable="false"></div>
      </div>
      ${['nw', 'ne', 'sw', 'se'].map((c) => `<span class="rq-crop__corner rq-crop__corner--${c}" data-corner="${c}" aria-hidden="true"></span>`).join('')}
    </div>
    <div class="rq-crop__tools">
      <label class="rq-crop__size" for="rq-crop-size">Size <input type="range" id="rq-crop-size" min="100" max="${MAX_ZOOM * 100}" step="1"><output for="rq-crop-size"></output></label>
      <span class="rq-crop__moves" role="group" aria-label="Move the image">${['left', 'up', 'down', 'right'].map((d) => `<button type="button" class="rq-crop__move" data-move="${d}" aria-label="Move ${d}"><span aria-hidden="true">→</span></button>`).join('')}</span>
      <button type="button" class="rq-button rq-button--quiet rq-button--small" data-reset>Start over</button>
    </div>
    <p class="rq-hint" id="rq-crop-help">Drag the image to move it. Drag a corner or the slider to resize it. The arrow, + and − keys work too.</p>
    <p class="rq-flag rq-crop__alert" role="alert"></p>`;
  const stage = root.querySelector('.rq-crop');
  const box = root.querySelector('.rq-crop__frame');
  const slider = root.querySelector('#rq-crop-size');
  const out = root.querySelector('output');
  const alert = root.querySelector('.rq-crop__alert');
  let made = outputs;
  let at = clampCrop(crop || START, photo, shape);

  // What the resolution alert says. It is rewritten only when the words change, so a screen
  // reader hears it once, not at every step of a drag.
  const warn = () => {
    const r = resolution(photo, shape, at.zoom, made);
    const over = Math.ceil((r.times - 1) * 100);
    const text = !r.low ? '' : r.sharpTo < 1
      ? `Low resolution: this image is ${photo.width}×${photo.height}px, too small for this shape at any size. On the ${r.label.toLowerCase()} it is enlarged by ${over}% and will look soft. Choose a larger image if you can.`
      : `Low resolution: at this size the image is enlarged by ${over}% on the ${r.label.toLowerCase()} and will look soft. Keep the size at ${Math.floor(r.sharpTo * 100)}% or less.`;
    if (alert.textContent !== text) alert.textContent = text;
  };
  const draw = () => {
    for (const [k, v] of [['--gg-x', at.x], ['--gg-y', at.y], ['--gg-zoom', at.zoom]]) box.style.setProperty(k, v);
    const pct = Math.round(at.zoom * 100);
    slider.value = pct;
    out.textContent = `${pct}%`;
    // The corners follow the image’s, and wait at the stage’s edge when the image runs past it.
    const size = sizeIn(photo, shape, at.zoom);
    const w = size.w * frame.w;
    const h = size.h * frame.h;
    const hold = (v) => Math.min(0.97, Math.max(0.03, v)) * 100;
    const left = hold(0.5 - at.x * w); const right = hold(0.5 + (1 - at.x) * w);
    const top = hold(0.5 - at.y * h); const bottom = hold(0.5 + (1 - at.y) * h);
    for (const el of stage.querySelectorAll('[data-corner]')) {
      el.style.left = `${el.dataset.corner.includes('w') ? left : right}%`;
      el.style.top = `${el.dataset.corner.includes('n') ? top : bottom}%`;
    }
    warn();
  };
  const set = (next) => { at = clampCrop({ ...at, ...next }, photo, shape); draw(); onChange(at); };
  // Moves the image by a distance on the screen, in px.
  const move = (from, dx, dy) => {
    const side = stage.clientWidth;
    const size = sizeIn(photo, shape, at.zoom);
    set({ x: from.x - dx / (size.w * frame.w * side), y: from.y - dy / (size.h * frame.h * side) });
  };

  // One pointer moves the image, or resizes it from a corner; two pinch it.
  const down = new Map();
  let start = null;
  const begin = (corner = '') => {
    const p = [...down.values()];
    const r = stage.getBoundingClientRect();
    const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const far = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : Math.hypot(p[0].x - mid.x, p[0].y - mid.y);
    start = { at, mid, far: Math.max(1, far), x: p[0].x, y: p[0].y, how: p.length > 1 ? 'pinch' : corner ? 'corner' : 'move' };
  };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || down.size > 1) return;
    stage.setPointerCapture(e.pointerId);
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin(e.target.dataset.corner);
    stage.classList.add('rq-crop--held');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...down.values()];
    if (start.how === 'pinch') set({ zoom: start.at.zoom * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / start.far });
    else if (start.how === 'corner') set({ zoom: start.at.zoom * Math.hypot(p[0].x - start.mid.x, p[0].y - start.mid.y) / start.far });
    else move(start.at, p[0].x - start.x, p[0].y - start.y);
  });
  const up = (e) => { if (!down.delete(e.pointerId)) return; if (down.size) begin(); else stage.classList.remove('rq-crop--held'); };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);

  const STEP = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const nudge = (d, far = 1) => { const px = stage.clientWidth * 0.02 * far; move(at, STEP[d][0] * px, STEP[d][1] * px); };
  stage.addEventListener('keydown', (e) => {
    const d = e.key.startsWith('Arrow') ? e.key.slice(5).toLowerCase() : '';
    if (d) nudge(d, e.shiftKey ? 5 : 1);
    else if (e.key === '+' || e.key === '=') set({ zoom: at.zoom + 0.05 });
    else if (e.key === '-' || e.key === '−') set({ zoom: at.zoom - 0.05 });
    else return;
    e.preventDefault();
  });
  slider.addEventListener('input', () => set({ zoom: slider.value / 100 }));
  for (const b of root.querySelectorAll('[data-move]')) b.addEventListener('click', () => nudge(b.dataset.move, 2));
  root.querySelector('[data-reset]').addEventListener('click', () => set(START));
  draw();
  onChange(at);
  return { outputs: (list) => { made = list; warn(); } };
}
