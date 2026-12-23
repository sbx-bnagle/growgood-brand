// Where an image sits inside the shape it is cut to (D-080, D-082). Used by the form, the API and the
// drafter. Pure functions only. `x` and `y` are the point of the image, from 0 to 1 across and
// down, at the middle of the shape. `zoom` is the image’s size: 1 just fills the shape’s frame.

export const MAX_ZOOM = 4;
export const START = { x: 0.5, y: 0.5, zoom: 1 };
const ratio = (a) => a.width / a.height;
const round = (n) => Math.round(n * 1000) / 1000;

// The image’s size as multiples of the frame’s, at a zoom.
export function sizeIn(photo, shape, zoom) {
  const p = ratio(photo);
  const s = ratio(shape);
  return { w: zoom * Math.max(1, p / s), h: zoom * Math.max(1, s / p) };
}

// The nearest place that leaves no part of the shape empty.
export function clampCrop(crop, photo, shape) {
  const num = (v, or) => (Number.isFinite(Number(v)) ? Number(v) : or);
  const zoom = Math.min(MAX_ZOOM, Math.max(1, num(crop?.zoom, 1)));
  const { w, h } = sizeIn(photo, shape, zoom);
  const hold = (v, size) => Math.min(1 - 0.5 / size, Math.max(0.5 / size, num(v, 0.5)));
  return { x: round(hold(crop?.x, w)), y: round(hold(crop?.y, h)), zoom: round(zoom) };
}

// How many times its real size the image is shown at in a picture space of `room` px. Over 1 it
// is enlarged and looks soft. The shape fits inside the space whole.
export function enlarged(photo, shape, zoom, room) {
  const s = ratio(shape);
  const width = Math.min(room[0], room[1] * s);
  return (width * sizeIn(photo, shape, zoom).w) / photo.width;
}

// The image’s resolution over the outputs asked for: the worst case, and the largest zoom that
// keeps every one sharp (under 1 when the image is too small at any size). 1% over is allowed,
// as preflight allows it (D-054).
export function resolution(photo, shape, zoom, outputs) {
  const each = outputs.filter((o) => o.room).map((o) => ({ label: o.label || o.name, times: enlarged(photo, shape, zoom, o.room) }));
  const worst = each.reduce((a, b) => (b.times > a.times ? b : a), { label: '', times: 0 });
  return { ...worst, low: worst.times > 1.01, sharpTo: worst.times ? zoom / worst.times : MAX_ZOOM };
}

export const cropText = (c) => `${c.x} ${c.y} ${c.zoom}`;
