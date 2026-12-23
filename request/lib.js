// The request app’s shared rules (Phase 8, D-057), used by the request pages in the browser and by
// the Cloudflare Pages Functions in functions/api/. Pure functions only: no DOM, no storage.
// A flyer’s fields, limits and checks are in flyer.js (D-070).

import { flyerFields, limitFor, spotByName, spotsOf, maxSpots, rankSpots, SIZES } from './flyer.js';
import { clampCrop } from './crop.js';
import { AREA, PAIRS, POSITIONS, SHAPES, pairByName, shapeByName, designText } from './social.js';

export const STATUS = {
  drafting: 'Being drafted',
  options: 'Options ready',
  'needs-info': 'Needs an answer',
  'brief-a-person': 'With Brad',
  review: 'Ready for review',
  approved: 'Approved',
  failed: 'Something went wrong',
};

export const LIMITS = { field: 500, longtext: 4000, notes: 2000 };

// What the drafter is doing, as it reports each step (D-057).
export const STAGES = {
  queued: 'Waiting for the drafter to start',
  writing: 'Writing the words',
  rendering: 'Rendering the files',
  checking: 'Running the checks',
  publishing: 'Opening the pull request on the site',
};

// A draft taking longer than this has stalled: the workflow stops at 20 minutes.
export const STALLED_MS = 25 * 60 * 1000;
export const stalled = (r, now = Date.now()) => r.status === 'drafting' && now - Date.parse(r.draftingSince || r.updated || 0) > STALLED_MS;

// Formats whose templates hold the art placeholder can take an approved image in its place.
// A post takes one too, set at its top (D-059).
// A flyer takes a spot instead (FLY-008).
export const takesImage = (format) => format.kind !== 'flyer' && (format.image === true || (format.outputs || []).some((o) => (o.parts || []).includes('art-placeholder')));
export const isFlyer = (format) => format?.kind === 'flyer';

// Social media images (D-077, D-079): a post, a story and an event banner, as ticked. The picture is
// a photo or a render from the library, cut to one of four shapes; with none, a spot or the logo. The
// requester picks one design, its colors, text position and shape, from those suggested (D-082).
export const isSocial = (format) => format?.kind === 'social';
export const picturesFor = (format, assets = []) => (isSocial(format) ? assets.filter((a) => ['photo', 'illustration'].includes(a.type)) : assets);
// The files a request makes: every output, except an optional one it did not ask for. A request
// that does not say, such as one made before D-079, gets the outputs that start ticked.
export const outputsFor = (format, request = {}) => (format.outputs || []).filter((o) => !o.option || (request[o.option] ?? o.default) === true);

// The fields a format asks the requester for: each request-sourced param of its parts, in order,
// once, except those the format omits. Required when any part’s contract requires it.
export function fieldsFor(format, contracts) {
  if (isFlyer(format)) return flyerFields(format.size).map((f) => ({ name: f.name, type: f.multiline ? 'longtext' : 'text', placeholder: f.placeholder, required: f.required, label: f.label, rows: f.multiline || 0, limit: SIZES[format.size][f.name] }));
  const out = new Map();
  for (const output of format.outputs || []) {
    for (const id of output.parts || []) {
      for (const p of contracts[id]?.params || []) {
        if (p.source !== 'request' || (format.omit || []).includes(p.name)) continue;
        const prev = out.get(p.name);
        out.set(p.name, { name: p.name, type: p.type, notes: p.notes || '', required: !!p.required || !!prev?.required });
      }
    }
  }
  // Fields a format names itself, such as a journal post’s (D-059).
  for (const f of format.fields || []) out.set(f.name, { name: f.name, type: f.type, notes: f.notes || '', required: !!f.required, ...(f.values ? { values: f.values } : {}), ...(f.limit ? { limit: f.limit } : {}), ...(f.rows ? { rows: f.rows } : {}) });
  return [...out.values()];
}

// Checks a request as the form sends it. Returns { ok, problems, request }.
export function validateRequest(body, data) {
  const problems = [];
  const format = (data.formats || []).find((f) => f.id === body?.format);
  if (!format) return { ok: false, problems: ['Choose a format.'] };
  const fields = {};
  const flyer = isFlyer(format);
  const typed = Object.fromEntries(Object.entries(body.fields || {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : '']));
  for (const f of fieldsFor(format, data.contracts || {})) {
    const v = typeof body.fields?.[f.name] === 'string' ? body.fields[f.name].trim() : '';
    const max = flyer ? limitFor(format.size, f.name, typed) : f.limit ? f.limit : f.type === 'longtext' ? LIMITS.longtext : LIMITS.field;
    if (v.replace(/\n/g, ' ').length > max) problems.push(f.limit ? `${f.label || label(f.name)} is ${v.replace(/\n/g, ' ').length} characters; the most is ${max}.` : `${label(f.name)} is too long.`);
    if (flyer && ['when', 'where'].includes(f.name) && v.split('\n').filter(Boolean).length > 3) problems.push(`${f.label} has more than three lines.`);
    if (v && f.values && !f.values.some((x) => x.value === v)) problems.push(`Choose a ${label(f.name).toLowerCase()} from the list.`);
    if (f.required && !v) problems.push(`${f.label || label(f.name)} is needed.`);
    if (v) fields[f.name] = v;
  }
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  if (notes.length > LIMITS.notes) problems.push('The notes are too long.');
  // An optional approved image, by its register id (D-009, D-058).
  const image = typeof body.image === 'string' ? body.image.trim() : '';
  if (image && (!takesImage(format) || !picturesFor(format, data.assets).some((a) => a.id === image))) problems.push('Choose an image from the approved list.');
  if (format.ladder === 'brief' && !notes) problems.push('Describe the page you need.');
  // A flyer’s spots, from the spots table, that the rules allow for this event (FLY-008): one on a
  // full flyer, up to four on a quarter flyer (FLY-009).
  const spots = [...new Set(spotsOf(body).map((x) => (typeof x === 'string' ? x.trim() : '')))].filter(Boolean);
  if (flyer) {
    const allowed = [...rankSpots(fields).suggested, ...rankSpots(fields).more].map((x) => x.name);
    const most = maxSpots(format.size);
    if (!spots.length) problems.push('Choose a spot.');
    else if (spots.some((x) => !spotByName(x) || !allowed.includes(x))) problems.push('Choose a spot from the list.');
    else if (spots.length > most) problems.push(most === 1 ? 'Choose one spot.' : `Choose up to ${most} spots.`);
  }
  // A social image’s picture and its design (D-077, D-082): with an image, the shape it is cut to;
  // with none, the spot shown instead, or else the logo. A design left out is the first of each.
  const social = isSocial(format);
  const named = (k) => (social && typeof body[k] === 'string' ? body[k].trim() : '');
  const spot = image ? '' : named('spot');
  const colors = named('colors') || PAIRS[0].name;
  const position = named('position') || POSITIONS[0];
  const shape = image ? named('shape') || SHAPES[0].name : '';
  if (social && (!pairByName(colors) || !POSITIONS.includes(position) || (shape && !shapeByName(shape)))) problems.push('Choose a design from those shown.');
  const options = social ? Object.fromEntries(format.outputs.map((o) => [o.option, (body[o.option] ?? o.default) === true])) : {};
  if (social && !Object.values(options).some(Boolean)) problems.push('Choose at least one image to make.');
  // Only a story shows the details.
  if (social && !options.story) delete fields.details;
  if (spot && !spotByName(spot)) problems.push('Choose a spot from the list.');
  // Where the image sits in the shape (D-080), held to places that leave no part of it empty.
  const photo = social && image ? (data.assets || []).find((a) => a.id === image) : null;
  const crop = photo ? clampCrop(body.crop, photo, AREA) : null;
  // Review gate G1: the requester confirms the brief as it was read back (CLAIM-002).
  if (body.confirmed !== true) problems.push('Confirm the brief before sending it.');
  return { ok: !problems.length, problems, request: { format: format.id, formatName: format.name, fields, notes: flyer ? '' : notes, ...(image && !flyer ? { image } : {}), ...(flyer ? { kind: 'flyer', size: format.size, spot: spots[0] || '', ...(format.size === '4up' ? { spots } : {}) } : {}), ...(social ? { kind: 'social', image, spot, colors, ...(options.post ? { position } : {}), ...(shape ? { shape } : {}), ...(crop ? { crop } : {}), ...options } : {}) } };
}

const LABELS = { name: 'Event name', what: 'What it is', when: 'When', where: 'Where', cost: 'Cost', link: 'Button label', href: 'Link', title: 'Title', category: 'Category', points: 'What it says', links: 'Links' };
export const label = (name) => LABELS[name] || name.charAt(0).toUpperCase() + name.slice(1);
const FLYER_LABELS = Object.fromEntries(flyerFields('full').map((f) => [f.name, f.label]));
const labelIn = (request, name) => (request.kind === 'flyer' ? FLYER_LABELS[name] || label(name) : label(name));

// The brief as the requester confirms it and the drafter reads it. `assets` adds the image’s alt
// text, so the reader knows what it shows.
export function briefText(request, assets = []) {
  const lines = [`Format: ${request.formatName}`];
  for (const [k, v] of Object.entries(request.fields || {})) lines.push(`${labelIn(request, k)}: ${String(v).replace(/\n/g, ' / ')}`);
  // An image by what it shows, never by its register number.
  if (request.kind === 'social') {
    const a = assets.find((x) => x.id === request.image);
    lines.push(`Picture: ${request.image ? a?.alt || 'chosen from the library' : request.spot ? `${spotByName(request.spot)?.label || request.spot} spot` : 'the logo'}`);
    if (request.colors) lines.push(`Design: ${designText(request)}${request.crop ? `, image at ${Math.round(request.crop.zoom * 100)}%` : ''}`);
    lines.push(`Images: ${[request.post !== false && 'post', request.story !== false && 'story', request.banner && 'Facebook event banner'].filter(Boolean).join(', ')}`);
  } else if (request.image) {
    const a = assets.find((x) => x.id === request.image);
    lines.push(`Image: ${a ? a.alt : 'chosen from the library'}`);
  } else if (request.image === '') lines.push('Image: none');
  if (request.kind === 'flyer') { const s = spotsOf(request).map((x) => spotByName(x)?.label).filter(Boolean); lines.push(`${s.length > 1 ? 'Spots' : 'Spot'}: ${s.join(', ') || 'none'}`); }
  if (request.notes) lines.push(`Notes: ${request.notes}`);
  for (const r of request.replies || []) {
    if (r.question) lines.push(`Drafter asked: ${r.question}`, `Requester answered: ${r.note}`);
    else if (r.from === 'direction') lines.push(`Direction for new options: ${r.note}`);
    else lines.push(`${r.from === 'reviewer' ? 'Reviewer' : 'Requester'} added: ${r.note}`);
  }
  return lines.join('\n');
}

// The fields as a person reads them: a choice shows its label, not its stored value.
export function readable(format, fields = {}) {
  const out = { ...fields };
  for (const f of format?.fields || []) if (f.values && out[f.name]) out[f.name] = f.values.find((v) => v.value === out[f.name])?.label || out[f.name];
  return out;
}

// A short, unique, readable id: R-20261117-4F2A.
export function newId(now = new Date(), random = () => Math.random()) {
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `R-${day}-${Math.floor(random() * 0x10000).toString(16).toUpperCase().padStart(4, '0')}`;
}
