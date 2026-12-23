// Social images (D-082): the color pairs, the four shapes, the designs the form suggests, and the
// picture of one the form shows. Used by the form, the API and the drafter. Pure functions only.
// The pairs’ values are in tokens/pairs.json, the shapes’ drawings in assets/shapes.

export const PAIRS = [
  { name: 'green-middle', label: 'Bright green on dark green' },
  { name: 'gold-middle', label: 'Brown on yellow' },
  { name: 'purple-light', label: 'Purple on pale purple' },
  { name: 'red-dark', label: 'Red on dark red' },
  { name: 'green-light', label: 'Dark green on pale green' },
  { name: 'purple-dark', label: 'Light purple on dark purple' },
  { name: 'gold-light', label: 'Brown on pale yellow' },
  { name: 'red-middle', label: 'Pale red on red' },
  { name: 'purple-middle', label: 'Pale purple on purple' },
  { name: 'gold-dark', label: 'Yellow on brown' },
  { name: 'red-light', label: 'Red on pale red' },
]; // in the order they are suggested: any three in a row are from three color families
export const SHAPES = [
  { name: 'step', label: 'Step' },
  { name: 'wave', label: 'Wave' },
  { name: 'stack', label: 'Stack' },
  { name: 'pebble', label: 'Pebble' },
];
export const POSITIONS = ['top', 'bottom'];
export const MAX_LINES = 3; // of a post’s title
const byName = (list, name) => list.find((x) => x.name === name);
export const pairByName = (name) => byName(PAIRS, name);
export const shapeByName = (name) => byName(SHAPES, name);

// The image area is 960px wide, and as tall as the title’s lines leave: 990, 890 or 790px.
export const areaFor = (lines = 1) => ({ width: 960, height: 990 - 100 * (Math.min(MAX_LINES, Math.max(1, lines)) - 1) });
// What a shape’s place is worked out against when the title’s lines aren’t known, as on the server.
// The template holds the image to the shape it draws, so no part of it is ever empty.
export const AREA = areaFor(2);

// Every design there is, best varied first: the colors in turn, the text at the top then the
// bottom, and, for an image, each shape in turn. Only a post’s text moves, so without a post
// (`positions` false) only the colors and shapes change. `start` picks where the list begins, so that
// different pictures get different suggestions; `keep` is a design to put first.
export function designs({ start = 0, shapes = false, positions = true, keep = null } = {}) {
  const n = PAIRS.length * (positions ? POSITIONS.length : 1);
  const all = [];
  for (let pass = 0; pass < (shapes ? SHAPES.length : 1); pass++) {
    for (let i = 0; i < n; i++) {
      all.push({ colors: PAIRS[(i + start) % PAIRS.length].name, position: positions ? POSITIONS[i % 2] : '', shape: shapes ? SHAPES[(i + pass + start) % SHAPES.length].name : '' });
    }
  }
  if (!keep) return all;
  const same = (d) => d.colors === keep.colors && (!positions || !keep.position || d.position === keep.position) && (!shapes || !keep.shape || d.shape === keep.shape);
  const first = all.find(same);
  return first ? [first, ...all.filter((d) => d !== first)] : all;
}
// The same picture always starts at the same place in the list.
export const startFor = (id = '') => [...String(id)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0) % PAIRS.length;

export const designText = (d) => [pairByName(d.colors)?.label || d.colors, d.position ? `text at the ${d.position}` : '', d.shape ? `${(shapeByName(d.shape)?.label || d.shape).toLowerCase()} shape` : ''].filter(Boolean).join(', ');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// One social image, as _includes/gg/social-image.html draws it: change both together. The pictures
// are { url, width, height }; `url` turns a path on the site into an address. It is a preview, so
// nothing in it is a heading or has alt text; whatever holds it says what it shows.
export function socialHtml({ size = 'post', title = '', details = '', colors, position = 'top', shape = 'step', crop = null, photo = null, spot = null, logos, url = (p) => p }) {
  const c = crop || { x: 0.5, y: 0.5, zoom: 1 };
  const words = String(details).trim();
  const mark = (a) => `<span class="gg-wordmark"><span class="gg-wordmark__mark gg-theme-logo" style="--gg-wordmark-src: url('${esc(url(a.url))}'); aspect-ratio: ${a.width} / ${a.height}"></span></span>`;
  const small = size !== 'banner' && (photo || spot);
  const picture = photo
    ? `<div class="gg-social-image__area" style="${[990, 890, 790].map((h) => `--gg-shape-${h}: url('${esc(url(`/assets/shapes/${shape || 'step'}-${h}.svg`))}'); `).join('')}--gg-photo: ${photo.width / photo.height}; --gg-x: ${c.x}; --gg-y: ${c.y}; --gg-zoom: ${c.zoom}"><div class="gg-social-image__cut"><img src="${esc(url(photo.url))}" alt="" draggable="false"></div></div>`
    : spot ? `<div class="gg-social-image__area"><div class="gg-social-image__spot" style="--gg-mask: url('${esc(url(spot.url))}')"></div></div>`
      : `<div class="gg-social-image__mark">${mark(logos.circle)}</div>`;
  return `<div class="gg-social-image gg-social-image--${size} gg-social-image--${position || 'top'} gg-pair-${colors}${title.length > 32 ? ' gg-social-image--long-title' : ''}${words.length > 90 ? ' gg-social-image--long-details' : ''}"><div class="gg-social-image__frame">
    <div class="gg-social-image__words">${small ? `<div class="gg-social-image__logo">${mark(logos.line)}</div>` : ''}${size === 'post' ? '<div class="gg-social-image__rule"></div>' : ''}<div class="gg-social-image__title">${esc(title)}</div>${words ? `<div class="gg-social-image__details">${esc(words).replace(/\n/g, '<br>')}</div>` : ''}</div>
    <div class="gg-social-image__picture">${picture}</div>
  </div></div>`;
}
