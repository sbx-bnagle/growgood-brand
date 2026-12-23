// The request pages (Phase 8, D-057): a new request with its read-back (G1), the queue, and one
// request with its draft, check report, approval (G2) and download (G3). The API is
// /api/requests on the same site, behind the same sign-in. Pages update by themselves while a
// draft is being made, so nobody has to reload.

import { STATUS, STAGES, fieldsFor, label, briefText, validateRequest, takesImage, stalled, readable, isFlyer, isSocial, picturesFor } from './lib.js';
import { makeCropper } from './cropper.js';
import { designs, designText, startFor, socialHtml, areaFor, shapeByName, MAX_LINES } from './social.js';
import { SPOTS, checkField, limitFor, rankSpots, maxSpots, sparse, setDateText, setTimeText, isoDate } from './flyer.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const say = (msg) => { $('rq-status').textContent = msg; };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
const root = new URL('../', document.querySelector('script[src$="request/app.js"]').src);
const page = (p) => new URL(p, root).pathname;
const formatsData = () => fetch(page('request/formats.json')).then((r) => r.json());
const ORDER = ['queued', 'writing', 'rendering', 'checking'];

// Requesters read no rule or decision numbers in running text (D-070): ‘(D-007)’ and ‘(G1)’ go.
// Where a number is wanted, as in a check list, it sits in a small black pill.
const plain = (t) => String(t ?? '').replace(/\s*\((?:[A-Z]+-\d+|G\d)(?:,\s*(?:[A-Z]+-\d+|G\d))*\)/g, '');
const pill = (id) => `<span class="rq-pill">${esc(id)}</span>`;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// A step that appears fades in, and the page scrolls to it.
function reveal(el) {
  el.hidden = false;
  el.classList.remove('rq-reveal');
  void el.offsetWidth; // restart the fade
  el.classList.add('rq-reveal');
  el.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
}

async function api(path = '', opts = {}) {
  const res = await fetch(`/api/requests${path}`, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `The server answered ${res.status}.`);
  return body;
}

// Polls fn every `ms` while it returns true, and once more when the tab comes back into view.
function poll(fn, ms) {
  let timer;
  const tick = async () => { clearTimeout(timer); if (await fn()) timer = setTimeout(tick, ms); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  return tick;
}

// The approved images a requester can choose, with the art placeholder first (D-058). Each is
// named by what it shows; register numbers stay out of the page.
function imagePicker(assets) {
  const option = (a) => `<label class="rq-image"><input type="radio" name="image" value="${esc(a.id)}"><img src="${esc(page(a.url.replace(/^\//, '')))}" alt="" loading="lazy"><span>${esc(a.alt)}<br><small>${esc(a.type)}</small></span></label>`;
  return `<fieldset class="rq-images"><legend>Image (optional)</legend><p class="rq-hint">Only approved images can be used. A small image may be flagged as too low in resolution for print.</p><label class="rq-image rq-image--none"><input type="radio" name="image" value="" checked><span>No image yet: the art placeholder holds its place</span></label><div class="rq-image-grid">${assets.map(option).join('')}</div></fieldset>`;
}

// Which social images to make (D-079), each with what it is for. The details are asked for only
// when a story, the one image that shows them, is ticked.
const outputPicker = (format) => `<fieldset class="rq-images rq-outputs" id="rq-outputs"><legend>What to make</legend>${format.outputs.map((o) => `<p><label><input type="checkbox" name="${esc(o.option)}"${o.default ? ' checked' : ''}> <strong>${esc(o.label)}</strong></label><span class="rq-hint">${esc(o.about)}</span></p>`).join('')}</fieldset>`;

// A social image’s picture (D-077, D-082): a photo or render; or, with neither, a spot or the
// circle logo. Then the designs, and where the image sits in its shape. Only what applies shows.
const card = (name, value, picture, text, checked = false) => `<label class="rq-image rq-spot"><span class="rq-spot__pick"><input type="radio" name="${name}" value="${esc(value)}"${checked ? ' checked' : ''}><span class="rq-spot__selected">Selected</span></span>${picture}<span>${text}</span></label>`;
function socialPicker(format, assets) {
  const img = (src) => `<img src="${esc(src)}" alt="" loading="lazy">`;
  const lib = (a) => page(a.url.replace(/^\//, ''));
  const blank = '<span class="rq-shape--none" aria-hidden="true"></span>';
  return `<fieldset class="rq-images"><legend>Photo or render (optional)</legend><p class="rq-hint">Only approved images can be used. The image is cut to a shape. A small image may be flagged as too low in resolution.</p>
      <div class="rq-image-grid">${card('image', '', blank, '<strong>None</strong><br><small>Use a spot or the logo</small>', true)}${picturesFor(format, assets).map((a) => card('image', a.id, img(lib(a)), `${esc(a.alt)}<br><small>${esc(a.type)}</small>`)).join('')}</div></fieldset>
    <fieldset class="rq-images" id="rq-standins"><legend>Spot or logo</legend><div id="rq-spots"></div></fieldset>
    <fieldset class="rq-images" id="rq-designs"><legend>Choose a design</legend>
      <div class="rq-design-grid"></div>
      <p><button type="button" class="rq-button rq-button--quiet" id="rq-more-designs">Show three more</button></p></fieldset>
    <fieldset class="rq-images" id="rq-place" hidden><legend>Place the image in the shape</legend><p class="rq-hint">Check that the shape doesn’t cut into anyone’s face.</p><div id="rq-cropper"></div></fieldset>`;
}

// One form control for a field: a list for a choice, a box for long text, else a line. A field
// with a limit shows its count at its bottom right (D-070).
function control(x) {
  const described = [x.notes ? `rq-h-${x.name}` : '', x.limit ? `rq-c-${x.name}` : '', x.limit ? `rq-k-${x.name}` : ''].filter(Boolean).join(' ');
  const attrs = `id="rq-f-${x.name}" name="${x.name}"${x.required ? ' required aria-required="true"' : ''}${x.placeholder ? ` placeholder="${esc(x.placeholder)}"` : ''}${described ? ` aria-describedby="${described}"` : ''}`;
  if (x.values) return `<select ${attrs}><option value="">Choose one</option>${x.values.map((v) => `<option value="${esc(v.value)}">${esc(v.label)}</option>`).join('')}</select>`;
  const box = x.type === 'longtext' ? `<textarea ${attrs} rows="${x.rows || 6}" maxlength="${x.limit ? x.limit * 2 : 4000}"></textarea>` : `<input ${attrs} type="${x.type === 'url' ? 'url' : 'text'}" maxlength="${x.limit ? x.limit * 2 : 500}">`;
  return x.limit ? `<span class="rq-input">${box}<span class="rq-count" id="rq-c-${x.name}" aria-live="off"></span></span>` : box;
}

const fieldHtml = (x) => `<p class="rq-field"><label for="rq-f-${x.name}">${esc(x.label || label(x.name))}${x.required ? ' <span class="rq-required" aria-hidden="true">*</span><span class="gg-visually-hidden"> (required)</span>' : ''}</label>${x.notes ? `<span class="rq-hint" id="rq-h-${x.name}">${esc(x.notes)}</span>` : ''}${control(x)}</p>${x.limit ? `<p class="rq-flag" id="rq-k-${x.name}" aria-live="polite"></p>` : ''}`;

// A list of checks, closed, in two columns, with their rule IDs (D-070).
function checksList(items, title = 'Checks') {
  if (!items.length) return '';
  return `<details class="rq-checks"><summary>${esc(title)} (${items.length})</summary><ul class="rq-two">${items.map((f) => `<li>${f.rule ? `${pill(f.rule)} ` : ''}${esc(plain(f.msg))}${f.text ? `: ‘${esc(f.text)}’` : ''}</li>`).join('')}</ul></details>`;
}

function marked(from, to) {
  const a = String(from).split(/(\s+)/);
  const b = String(to).split(/(\s+)/);
  const n = a.length; const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0; let j = 0; let out = ''; let run = '';
  const flush = () => { if (run) { out += /\S/.test(run) ? `<mark>${esc(run)}</mark>` : esc(run); run = ''; } };
  while (j < m) {
    if (i < n && a[i] === b[j]) { flush(); out += esc(b[j]); i++; j++; } else if (i < n && L[i + 1][j] >= L[i][j + 1]) i++; else { run += b[j]; j++; }
  }
  flush();
  return out;
}

async function assist(body) {
  const res = await fetch('/api/requests/assist', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `The server answered ${res.status}.`);
  return out;
}

// A new request: one question at a time. What you need comes first, from one large list; then
// only that format's fields fade in; for a flyer, then its image (a spot), then three flyers.
// The form does not rewrite what the requester types. House style is applied when the flyers
// are made, and every change is listed, with a spelling check, before they are (D-070). The
// form speaks up only about what looks like a mistake: a date that has passed, or text that
// can't be read.
async function newRequest() {
  const data = await formatsData();
  const menu = data.formats.filter((f) => f.menu !== false);
  const pick = $('rq-format');
  // The arrow beside the menu opens it, where the browser allows, or else moves focus to it.
  document.querySelector('.rq-select-arrow')?.addEventListener('click', () => { try { pick.showPicker(); } catch { pick.focus(); } });
  pick.innerHTML = `<option value="">Choose one</option>${menu.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}`;
  const chosen = () => data.formats.find((f) => f.id === pick.value);
  const step = { fields: $('rq-step-fields'), spot: $('rq-step-spot'), send: $('rq-step-send') };
  const values = {}; // what was typed, kept when the format changes
  const keep = () => { for (const el of step.fields.querySelectorAll('[id^="rq-f-"]')) values[el.name] = el.value; };
  const fieldsOf = (f) => fieldsFor(f, data.contracts);
  const valueOf = (f) => Object.fromEntries(fieldsOf(f).map((x) => [x.name, $(`rq-f-${x.name}`)?.value || '']));

  const draw = () => {
    keep();
    const f = chosen();
    $('rq-format-about').textContent = f ? plain(f.summary) : '';
    for (const s of [step.spot, step.send]) { s.hidden = true; s.innerHTML = ''; }
    if (!f) { step.fields.hidden = true; return; }
    if (isFlyer(f)) drawFlyer(f); else drawOther(f);
    for (const x of fieldsOf(f)) { const el = $(`rq-f-${x.name}`); if (el && values[x.name] != null) el.value = values[x.name]; }
    if (isFlyer(f)) { whenRows.fill(values.when || ''); prompts(f); }
    for (const x of fieldsOf(f)) if (x.limit) count(f, x.name);
    reveal(step.fields);
  };

  // ---- any format but a flyer: its fields, an image, notes, then the read-back (G1) ----
  let crop = null; // where the image sits in its shape (D-080)
  let design = null; // the colors, text position and shape chosen (D-082)
  let titleLines = 1; // how many lines the title takes on a post
  const drawOther = (f) => {
    const brief = f.ladder === 'brief';
    step.fields.innerHTML = (isSocial(f) ? outputPicker(f) : '') + fieldsOf(f).map(fieldHtml).join('') + (isSocial(f) ? socialPicker(f, data.assets || []) : takesImage(f) ? imagePicker(data.assets || []) : '')
      + `<p class="rq-field"><label for="rq-notes">${brief ? 'Describe the page you need' : 'Anything else the draft should know'}</label><textarea id="rq-notes" name="notes" rows="4" maxlength="2000" placeholder="${brief ? 'What it is for, what it says, and any facts it must include' : ''}"></textarea></p>`
      + '<p><button type="submit" class="rq-button">Check the brief</button></p>';
    for (const x of fieldsOf(f)) if (x.limit) { const el = $(`rq-f-${x.name}`); el.addEventListener('input', () => count(f, x.name)); }
    if (isSocial(f)) drawSocial(f);
  };

  // ---- social images: the picture, three designs at a time drawn as they will come out, and the
  // placing tool. The designs follow the title and the picture as they change (D-082).
  const drawSocial = (f) => {
    const assets = data.assets || [];
    const asset = (id) => assets.find((x) => x.id === id);
    const picked = (name) => new FormData($('rq-form')).get(name) || '';
    const made = () => f.outputs.filter((o) => step.fields.querySelector(`input[name="${o.option}"]`).checked);
    const grid = step.fields.querySelector('.rq-design-grid');
    const title = $('rq-f-title');
    let cropper = null;
    let shown = 3;
    let list = [];
    let touched = false; // whether the requester has chosen a spot, or the logo, themselves
    let settled = false; // and a design
    crop = null;
    design = null;

    // The spots that fit the title first, the best already chosen; the rest a click away.
    const drawSpotList = () => {
      const { suggested, more, matched } = rankSpots(valueOf(f));
      const had = touched ? picked('spot') : matched ? suggested[0].name : '';
      const open = $('rq-spots').querySelector('.rq-more')?.open;
      const spotCard = (s) => card('spot', s.name, `<img src="${esc(spotImg(s))}" alt="" loading="lazy">`, `<strong>${esc(s.label)}</strong><br><small>Fits ${esc(s.fits)}</small>`, s.name === had);
      const logo = card('spot', '', `<img src="${esc(page('assets/library/A-0032-primary.svg'))}" alt="" loading="lazy">`, '<strong>Logo</strong><br><small>Fits anything</small>', !had);
      $('rq-spots').innerHTML = `<div class="rq-image-grid">${matched ? suggested.map(spotCard).join('') : ''}${logo}</div>
        <details class="rq-more"${open || (had && matched && !suggested.some((s) => s.name === had)) || (had && !matched) ? ' open' : ''}><summary>See more spots</summary><div class="rq-image-grid">${(matched ? more : [...suggested, ...more]).map(spotCard).join('')}</div></details>`;
    };
    const url = (p) => page(p.replace(/^\//, ''));
    const preview = (d) => {
      const o = made()[0] || f.outputs[0];
      const spot = SPOTS.find((s) => s.name === picked('spot'));
      return socialHtml({ size: o.size, title: title.value.trim() || 'Your title', details: o.fields.includes('details') ? $('rq-f-details').value : '', ...d, crop, photo: asset(picked('image')), spot: spot ? { ...asset(spot.asset), url: asset(spot.asset)?.url || `/assets/library/${spot.asset}-spot-${spot.name}.svg` } : null, logos: data.logos, url });
    };
    // The lines the title takes on a post, as the browser sets them. The most is three.
    const measure = () => {
      const el = grid.querySelector('.gg-social-image--post .gg-social-image__title');
      if (!el) { titleLines = 1; return; }
      const range = document.createRange();
      range.selectNodeContents(el);
      titleLines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size || 1;
    };
    const flagTitle = () => { $('rq-k-title').textContent = titleLines > MAX_LINES ? `The title takes ${titleLines} lines on a post, and the most is three. Shorten it.` : ''; };
    const place = () => {
      const photo = asset(picked('image'));
      $('rq-place').hidden = !photo;
      if (!photo) { cropper = null; crop = null; $('rq-cropper').innerHTML = ''; return; }
      const first = made()[0]?.size;
      const shape = areaFor(first === 'post' ? titleLines : first === 'banner' ? 2 : 1);
      cropper = makeCropper($('rq-cropper'), { photo, shape, photoUrl: url(photo.url), shapeUrl: page(`assets/shapes/${design.shape}-${shape.height}.svg`), name: shapeByName(design.shape).label, crop, outputs: made(), onChange: (c) => {
        crop = c;
        for (const el of grid.querySelectorAll('.gg-social-image__area')) for (const k of ['x', 'y', 'zoom']) el.style.setProperty(`--gg-${k}`, c[k]);
      } });
    };
    const key = (d) => `${d.colors} ${d.position} ${d.shape}`;
    const drawDesigns = () => {
      grid.innerHTML = list.slice(0, shown).map((d) => `<label class="rq-image rq-spot rq-design"><span class="rq-spot__pick"><input type="radio" name="design" value="${esc(key(d))}"${key(d) === key(design) ? ' checked' : ''}><span class="rq-spot__selected">Selected</span></span><span class="rq-design__picture" aria-hidden="true">${preview(d)}</span><small>${esc(designText(d))}</small></label>`).join('');
      $('rq-more-designs').hidden = shown >= list.length;
      measure();
      flagTitle();
    };
    // A new picture gets new suggestions. A design the requester chose is kept, first.
    const suggest = () => {
      const image = picked('image');
      list = designs({ start: startFor(image || picked('spot')), shapes: !!image, positions: made().some((o) => o.size === 'post'), keep: settled ? design : null });
      design = list[0];
      drawDesigns();
      place();
    };
    let timer;
    const later = (fn) => { clearTimeout(timer); timer = setTimeout(fn, 250); };

    drawSpotList();
    suggest();
    document.fonts?.ready.then(() => { if (grid.isConnected) { measure(); flagTitle(); } });
    grid.addEventListener('change', (e) => { settled = true; design = list.find((d) => key(d) === e.target.value) || design; place(); });
    $('rq-more-designs').addEventListener('click', () => {
      const from = shown;
      shown += 3;
      drawDesigns();
      grid.querySelectorAll('input')[from]?.focus();
    });
    const words = () => later(() => { const was = titleLines; const had = picked('spot'); if (!touched) drawSpotList(); if (picked('spot') !== had && !picked('image')) suggest(); else { drawDesigns(); if (titleLines !== was) place(); } });
    title.addEventListener('input', words);
    $('rq-f-details').addEventListener('input', words);
    $('rq-spots').addEventListener('change', () => { touched = true; suggest(); });
    for (const el of step.fields.querySelectorAll('input[name="image"]')) el.addEventListener('change', () => { $('rq-standins').hidden = !!picked('image'); crop = null; suggest(); });
    const details = () => { $('rq-f-details').closest('.rq-field').hidden = !step.fields.querySelector('input[name="story"]').checked; };
    $('rq-outputs').addEventListener('change', () => { details(); suggest(); });
    details();
  };
  const otherBody = () => {
    const f = chosen();
    const form = new FormData($('rq-form'));
    const fields = valueOf(f);
    if (isSocial(f) && form.get('story') !== 'on') fields.details = '';
    return { format: f.id, fields, notes: $('rq-notes')?.value || '', image: takesImage(f) ? (form.get('image') || '') : '', ...(isSocial(f) ? { ...design, crop, spot: form.get('spot') || '', ...Object.fromEntries(f.outputs.map((o) => [o.option, form.get(o.option) === 'on'])) } : {}) };
  };

  // ---- a flyer: the fields, with drafting help in a sidebar ----
  const drawFlyer = (f) => {
    const html = (x) => (x.name === 'when' ? whenHtml() : fieldHtml(x));
    step.fields.innerHTML = `<div class="rq-layout">
      <div class="rq-layout__main">
        ${fieldsOf(f).map(html).join('')}
        <div id="rq-prompts" class="rq-prompts" aria-live="polite"></div>
        <p><button type="button" class="rq-button" id="rq-to-spot">Next: choose image</button></p>
      </div>
      <aside class="rq-layout__aside" aria-labelledby="rq-draft-title"><div class="rq-panel">
        <h2 id="rq-draft-title">Draft the text for me</h2>
        <p class="rq-field"><label for="rq-prompt" class="gg-visually-hidden">Describe the event</label><textarea id="rq-prompt" rows="8" maxlength="4000" placeholder="Describe the event in your own words: what happens, when, where, what it costs, and anything people need to know."></textarea></p>
        <p><button type="button" class="rq-button" id="rq-draft-go">Draft the text</button></p>
        <p class="rq-panel__status" id="rq-draft-status" role="status"></p>
      </div></aside>
    </div>`;
    $('rq-draft-go').addEventListener('click', () => draftText(f));
    $('rq-to-spot').addEventListener('click', () => toSpot(f));
    whenRows.bind(f);
    for (const x of fieldsOf(f)) {
      if (x.name === 'when') continue;
      const el = $(`rq-f-${x.name}`);
      el.addEventListener('input', () => {
        count(f, x.name);
        if (x.name === 'description') count(f, 'note');
        changed(f);
        if (['title', 'what', 'description', 'note'].includes(x.name) && !step.spot.hidden) respot(f);
      });
      el.addEventListener('blur', () => { review(f, x.name); prompts(f); });
    }
  };

  // A change after the last step is shown takes that step away: it is made again from the new text.
  const changed = () => { if (!step.send.hidden) { step.send.hidden = true; step.send.innerHTML = ''; } };

  // ---- date and time: rows of a date box with a calendar, and a time box. What is typed stays
  // as typed; it is set in house style on the flyer (NAMES-003, NAMES-004). The rows are kept in
  // the hidden `when` field, one date to a line with its time (FLY-004).
  const whenHtml = () => `<fieldset class="rq-when"><legend class="gg-visually-hidden">Date and time</legend>
      <div id="rq-when-rows"></div>
      <p class="rq-when-more"><button type="button" class="rq-button rq-button--quiet rq-button--small" id="rq-when-add">Add another date</button></p>
      <input type="hidden" id="rq-f-when" name="when">
    </fieldset>`;
  const whenRows = (() => {
    let f = null;
    const box = () => $('rq-when-rows');
    const rowHtml = (i, date = '', t = '') => `<div class="rq-when-row" data-row="${i}">
        <p class="rq-field"><label for="rq-wd-${i}">Date${i ? ` ${i + 1}` : ''}</label><span class="rq-date"><input type="text" id="rq-wd-${i}" class="rq-when-date" value="${esc(date)}" placeholder="Type it, or use the calendar" autocomplete="off" aria-describedby="rq-wf-${i}"><button type="button" class="rq-cal" data-cal="${i}" aria-label="Choose date${i ? ` ${i + 1}` : ''} on a calendar"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 8h15M6.5 2v4M13.5 2v4" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button><input type="date" class="rq-when-pick" data-pick="${i}" tabindex="-1" aria-hidden="true"></span></p>
        <p class="rq-field"><label for="rq-wt-${i}">Time${i ? ` ${i + 1}` : ''}</label><input type="text" id="rq-wt-${i}" class="rq-when-time" value="${esc(t)}" placeholder="When it starts and ends" autocomplete="off" aria-describedby="rq-wf-${i}"></p>
        ${i ? `<button type="button" class="rq-button rq-button--quiet rq-button--small" data-drop="${i}">Remove</button>` : '<span></span>'}
        <p class="rq-flag" id="rq-wf-${i}" aria-live="polite"></p>
      </div>`;
    const rows = () => [...box().querySelectorAll('.rq-when-row')].map((r) => ({ date: r.querySelector('.rq-when-date').value.trim(), time: r.querySelector('.rq-when-time').value.trim() }));
    // One date: its line, then its time. Several: one line each, with its time (NAMES-005).
    const save = () => {
      const r = rows().filter((x) => x.date || x.time);
      $('rq-f-when').value = r.length === 1 ? [r[0].date, r[0].time].filter(Boolean).join('\n') : r.map((x) => [x.date, x.time].filter(Boolean).join(', ')).join('\n');
      $('rq-when-add').hidden = rows().length >= 3;
      changed();
    };
    const draw = (list) => { box().innerHTML = (list.length ? list : [{}]).map((x, i) => rowHtml(i, x.date, x.time)).join(''); save(); };
    // Text in the `when` field, back into rows: from a draft, or when the format changes.
    const fill = (text) => {
      const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
      const isTime = (l) => !!setTimeText(l) && !setDateText(l).text;
      let list;
      if (lines.length === 2 && isTime(lines[1])) list = [{ date: lines[0], time: lines[1] }];
      else list = lines.map((l) => { const m = l.match(/^(.*?\d{1,2}(?:, \d{4})?),\s*((?:\d{1,2}(?::\d\d)?\s*[ap]m|\d{1,2}(?::\d\d)?–|noon|midnight).*)$/i); return m ? { date: m[1], time: m[2] } : isTime(l) ? { date: '', time: l } : { date: l, time: '' }; });
      draw(list.slice(0, 3));
    };
    // Only what looks like a mistake: a date or time that can't be read, a date that has passed,
    // or a weekday that doesn't match its date (FLY-012).
    const flag = (i) => {
      const row = box().querySelector(`[data-row="${i}"]`);
      if (!row) return;
      const date = row.querySelector('.rq-when-date').value.trim();
      const t = row.querySelector('.rq-when-time').value.trim();
      const msgs = [];
      if (date) { const d = setDateText(date); msgs.push(...(d.text ? d.findings.filter((x) => x.ask) : d.findings).map((x) => x.msg)); }
      if (t && !setTimeText(t)) msgs.push(`Can’t read ‘${t}’ as a time. Try something like 10am to noon.`);
      $(`rq-wf-${i}`).textContent = msgs.join(' ');
    };
    const bind = (format) => {
      f = format;
      $('rq-when-add').addEventListener('click', () => { const list = rows(); if (list.length < 3) { draw([...list, {}]); $(`rq-wd-${list.length}`)?.focus(); } });
      box().addEventListener('click', (e) => {
        const cal = e.target.closest('[data-cal]');
        if (cal) {
          const i = cal.dataset.cal;
          const p = box().querySelector(`[data-pick="${i}"]`);
          p.value = isoDate($(`rq-wd-${i}`).value) || '';
          try { p.showPicker(); } catch { p.focus(); p.click(); }
        }
        const drop = e.target.closest('[data-drop]');
        if (drop) { draw(rows().filter((_, i) => String(i) !== drop.dataset.drop)); $('rq-wd-0')?.focus(); }
      });
      box().addEventListener('change', (e) => {
        if (!e.target.matches('.rq-when-pick') || !e.target.value) return;
        const i = e.target.dataset.pick;
        const [y, m, d] = e.target.value.split('-').map(Number);
        $(`rq-wd-${i}`).value = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
        save(); flag(i); $(`rq-wt-${i}`).focus();
      });
      box().addEventListener('input', save);
      box().addEventListener('focusout', (e) => { const row = e.target.closest('[data-row]'); if (row) flag(row.dataset.row); prompts(f); });
    };
    return { fill, bind };
  })();

  const count = (f, name) => {
    const el = $(`rq-f-${name}`); const out = $(`rq-c-${name}`);
    if (!el || !out) return;
    const max = isFlyer(f) ? limitFor(f.size, name, valueOf(f)) : fieldsOf(f).find((x) => x.name === name).limit;
    const n = el.value.trim().replace(/\n/g, ' ').length;
    out.textContent = `${n} / ${max}`;
    out.classList.toggle('rq-count--over', n > max);
  };

  // On leaving a field: only text that can't be read is called out. Spelling fixes are made at
  // the end, with the rest of the edits, so nothing here rewrites what was typed.
  let assistOn = null;
  const reviewed = {};
  const review = async (f, name) => {
    const el = $(`rq-f-${name}`); const out = $(`rq-k-${name}`);
    if (!el || !out || reviewed[name] === el.value) return;
    reviewed[name] = el.value;
    if (!el.value.trim() || assistOn === false || name === 'cost') { out.textContent = ''; return; }
    try {
      const r = await assist({ mode: 'review', size: f.size, field: name, fields: valueOf(f) });
      assistOn = true;
      if (reviewed[name] === el.value) out.textContent = r.unclear.map((x) => x.msg).join(' ');
    } catch (err) { if (/not set up/.test(err.message)) assistOn = false; }
  };

  // What a flyer is missing or thin on, once it has a title (FLY-013), with a button that
  // drafts those fields from what is already written.
  const prompts = (f) => {
    const v = valueOf(f);
    const list = v.title.trim() ? sparse(f.size, v) : [];
    $('rq-prompts').innerHTML = list.length ? `<div class="rq-panel"><h3>Worth adding</h3><ul>${list.map((p) => `<li><a href="#${p.field === 'when' ? 'rq-wd-0' : `rq-f-${esc(p.field)}`}">${esc(fieldsOf(f).find((x) => x.name === p.field)?.label || p.field)}</a>: ${esc(p.msg)}</li>`).join('')}</ul><p><button type="button" class="rq-button" id="rq-worth-go">Draft it for me</button></p><p class="rq-panel__status" id="rq-worth-status" role="status"></p></div>` : '';
    $('rq-worth-go')?.addEventListener('click', () => fillThin(f, list.map((p) => p.field)));
  };
  // Only the listed fields change, and only from what the other fields say: a date, place or
  // cost that isn't written anywhere comes back as a question, not a guess (CLAIM-002).
  const fillThin = async (f, names) => {
    const v = valueOf(f);
    const status = $('rq-worth-status');
    $('rq-worth-go').disabled = true;
    status.innerHTML = '<span class="rq-spinner" aria-hidden="true"></span> Drafting…';
    const labelOf = (n) => fieldsOf(f).find((x) => x.name === n)?.label || n;
    const prompt = `Fields so far:\n${fieldsOf(f).filter((x) => v[x.name].trim()).map((x) => `${x.label}: ${v[x.name].replace(/\n/g, ' / ')}`).join('\n')}\n\nFill in or extend only these, from what is written above: ${names.map(labelOf).join(', ')}. Keep every other field exactly as it is. Leave a field empty when nothing above says it.`;
    try {
      const r = await assist({ mode: 'draft', size: f.size, prompt });
      const changed = [];
      for (const n of names) {
        const text = String(r.fields?.[n] || '').trim();
        if (!text || text === v[n].trim()) continue;
        if (n === 'when') whenRows.fill(text); else { $(`rq-f-${n}`).value = text; count(f, n); }
        changed.push(labelOf(n));
      }
      prompts(f);
      const after = $('rq-worth-status') || $('rq-prompts');
      const msg = changed.length ? `Drafted: ${changed.join(', ')}. Check each.` : 'Nothing to add from what is written.';
      if ($('rq-worth-status')) after.textContent = msg; else after.insertAdjacentHTML('afterbegin', `<p class="rq-done" role="status">${esc(msg)}</p>`);
      if (r.questions?.length) $('rq-prompts').insertAdjacentHTML('beforeend', `<div class="rq-panel"><h3>Questions about the draft</h3><ul>${r.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>`);
    } catch (err) { status.textContent = err.message; $('rq-worth-go').disabled = false; }
  };

  const draftText = async (f) => {
    const prompt = $('rq-prompt').value.trim();
    const status = $('rq-draft-status');
    if (!prompt) { status.textContent = 'Describe the event first.'; $('rq-prompt').focus(); return; }
    const typed = Object.values(valueOf(f)).some((v) => v.trim());
    if (typed && !confirm('Replace what is in the fields with the draft?')) return;
    $('rq-draft-go').disabled = true;
    status.innerHTML = '<span class="rq-spinner" aria-hidden="true"></span> Drafting…';
    try {
      const r = await assist({ mode: 'draft', size: f.size, prompt });
      for (const x of fieldsOf(f)) { if (x.name === 'when') whenRows.fill(r.fields.when || ''); else $(`rq-f-${x.name}`).value = r.fields[x.name] || ''; count(f, x.name); }
      // What the draft still needs, beside the button that made it.
      status.innerHTML = `Drafted. Check each field.${r.questions?.length ? `<span class="rq-panel__asks">Still needed:</span><ul>${r.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}`;
      prompts(f);
      $('rq-f-title').focus();
    } catch (err) { status.textContent = err.message; } finally { $('rq-draft-go').disabled = false; }
  };

  // ---- the image: suggested spots first, the rest a click away; only spots, and only those the
  // rules allow for this event (FLY-008). The suggestions follow the text as it changes.
  const toSpot = (f) => {
    const fields = valueOf(f);
    if (!fields.title.trim()) { say('Add a title first.'); $('rq-f-title').focus(); return; }
    say('');
    drawSpots(f);
  };
  const spotImg = (s) => page((data.assets.find((a) => a.id === s.asset)?.url || `/assets/library/${s.asset}-spot-${s.name}.svg`).replace(/^\//, ''));
  const pickedSpots = () => new FormData($('rq-form')).getAll('spot');
  const drawSpots = (f, quiet = false) => {
    const had = pickedSpots();
    const most = maxSpots(f.size);
    const open = step.spot.querySelector('.rq-more')?.open;
    const { suggested, more } = rankSpots(valueOf(f));
    const card = (s) => `<label class="rq-image rq-spot"><span class="rq-spot__pick"><input type="${most > 1 ? 'checkbox' : 'radio'}" name="spot" value="${esc(s.name)}"${had.includes(s.name) ? ' checked' : ''}${most > 1 ? ' aria-describedby="rq-spot-count"' : ''}><span class="rq-spot__selected">Selected</span></span><img src="${esc(spotImg(s))}" alt="" loading="lazy"><span><strong>${esc(s.label)}</strong><br><small>Fits ${esc(s.fits)}</small></span></label>`;
    step.spot.innerHTML = `<fieldset class="rq-images"><legend id="rq-spot-title" tabindex="-1">${most > 1 ? `Choose up to ${most} images` : 'Choose an image'}</legend>
      ${most > 1 ? '<p class="rq-hint" id="rq-spot-count" aria-live="polite"></p>' : ''}
      ${suggested.length ? `<div class="rq-image-grid">${suggested.map(card).join('')}</div>` : ''}
      <details class="rq-more"${!suggested.length || open ? ' open' : ''}><summary>See more images</summary><div class="rq-image-grid">${more.map(card).join('')}</div></details>
      </fieldset><p><button type="button" class="rq-button" id="rq-to-send">Next: check the details</button></p>`;
    $('rq-to-send').addEventListener('click', () => toSend(f));
    // Four cards to a sheet: once four images are chosen the rest wait until one is taken off.
    const count = () => {
      if (most === 1) return;
      const n = pickedSpots().length;
      for (const b of step.spot.querySelectorAll('input[name="spot"]')) b.disabled = n >= most && !b.checked;
      $('rq-spot-count').textContent = `${n} of ${most} chosen. ${n >= most ? 'Take one off to choose another.' : 'The four flyers on the sheet share them.'}`;
    };
    count();
    step.spot.querySelector('fieldset').addEventListener('change', () => { count(); changed(); });
    if (!quiet) { reveal(step.spot); $('rq-spot-title').focus({ preventScroll: true }); }
  };
  let spotTimer;
  const respot = (f) => { clearTimeout(spotTimer); spotTimer = setTimeout(() => drawSpots(f, true), 300); };

  // ---- the edits and the read-back (G1). Spelling first, then house style: each field as typed
  // and as it will print, with an undo. Questions the rules can't settle are listed with them.
  const toSend = async (f) => {
    const typed = valueOf(f);
    const spots = pickedSpots();
    const first = validateRequest({ format: f.id, fields: typed, spots, confirmed: true }, data);
    if (!first.ok) { say(first.problems.join(' ')); return; }
    say('Checking the spelling…');
    let fixes = [];
    let unclear = [];
    try { ({ fixes, unclear } = await assist({ mode: 'review', size: f.size, fields: typed })); } catch { /* no spelling check without drafting help */ }
    say('');
    const edits = fieldsOf(f).map((x) => {
      let text = typed[x.name];
      const spelt = fixes.filter((y) => y.field === x.name);
      for (const y of spelt) text = text.replace(new RegExp(`(^|[^\\p{L}’'])${y.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}’'])`, 'gu'), `$1${y.to}`);
      const r = checkField(x.name, text, { size: f.size, fields: typed });
      const to = r.suggestion ?? text.trim();
      return { x, from: typed[x.name].trim(), to, spelt, asks: r.findings.filter((y) => y.ask).map((y) => y.msg), unclear: unclear.filter((y) => y.field === x.name).map((y) => y.msg) };
    }).filter((e) => e.from);
    const undone = new Set();
    const own = {}; // the requester's own wording for a field, typed over an edit
    const valueFor = (name) => { const e = edits.find((y) => y.x.name === name); if (!e) return typed[name].trim(); if (own[name] != null) return own[name].trim(); return undone.has(name) ? e.from : e.to; };
    const final = () => Object.fromEntries(fieldsOf(f).map((x) => [x.name, valueFor(x.name)]));
    const oneLine = (t) => String(t).replace(/\n/g, ' / ');
    // The brief, with each word that differs from what was typed marked.
    const briefHtml = () => {
      const v = validateRequest({ format: f.id, fields: final(), spots, confirmed: true }, data);
      const byLabel = Object.fromEntries(fieldsOf(f).map((x) => [x.label, x.name]));
      return briefText(v.request).split('\n').map((line) => {
        const m = line.match(/^([^:]+): (.*)$/);
        const name = m && byLabel[m[1]];
        if (!name || valueFor(name) === typed[name].trim()) return esc(line);
        return `${esc(m[1])}: ${marked(oneLine(typed[name].trim()), m[2])}`;
      }).join('\n');
    };
    const show = () => {
      const changedOnes = edits.filter((e) => e.from !== e.to);
      const notes = edits.filter((e) => e.asks.length || e.unclear.length);
      const box = (e) => {
        const id = `rq-e-${e.x.name}`;
        const val = esc(valueFor(e.x.name));
        return e.x.name === 'description' || e.x.name === 'note' || e.x.name === 'when' || e.x.name === 'where' ? `<textarea id="${id}" data-own="${esc(e.x.name)}" rows="3">${val}</textarea>` : `<input type="text" id="${id}" data-own="${esc(e.x.name)}" value="${val}">`;
      };
      step.send.innerHTML = `<h2 id="rq-send-title" tabindex="-1">Is this right?</h2>
        <div class="rq-send">
          <div><pre id="rq-send-brief">${briefHtml()}</pre>
          ${changedOnes.length ? '<p class="rq-hint"><mark>Highlighted</mark>: changed from what you wrote.</p>' : ''}
          <p><label><input type="checkbox" id="rq-ok"> The details are right</label></p>
          <p><button type="button" class="rq-button" id="rq-make">Show me some flyers</button></p></div>
          <div class="rq-panel rq-edits-panel" tabindex="0" aria-label="Edits made"><h3>Edits made</h3>${changedOnes.length ? `<ul class="rq-edits">${changedOnes.map((e) => `<li><p class="rq-field"><label for="rq-e-${esc(e.x.name)}"><strong>${esc(e.x.label)}</strong> updated to</label>${box(e)}</p>
              <p class="rq-edit-undo"><button type="button" class="rq-linkbutton" data-undo="${esc(e.x.name)}">${undone.has(e.x.name) && own[e.x.name] == null ? 'Use the edit' : 'Use what I wrote'}</button></p></li>`).join('')}</ul>` : '<p>None needed.</p>'}
          ${notes.length ? `<h3>Worth checking</h3><ul>${notes.map((e) => `<li><a href="#${e.x.name === 'when' ? 'rq-wd-0' : `rq-f-${esc(e.x.name)}`}">${esc(e.x.label)}</a>: ${esc([...e.unclear, ...e.asks].join(' '))}</li>`).join('')}</ul>` : ''}</div>
        </div>`;
      for (const b of step.send.querySelectorAll('[data-undo]')) b.addEventListener('click', () => { const k = b.dataset.undo; delete own[k]; if (undone.has(k)) undone.delete(k); else undone.add(k); show(); step.send.querySelector(`[data-undo="${k}"]`)?.focus(); });
      // Typing over an edit: the brief follows, and the box keeps its focus.
      for (const el of step.send.querySelectorAll('[data-own]')) el.addEventListener('input', () => { own[el.dataset.own] = el.value; $('rq-send-brief').innerHTML = briefHtml(); });
      $('rq-make').addEventListener('click', async () => {
        if (!$('rq-ok').checked) { say('Tick ‘The details are right’ first.'); return; }
        const body = { format: f.id, fields: final(), spots, confirmed: true };
        const ok = validateRequest(body, data);
        if (!ok.ok) { say(ok.problems.join(' ')); return; }
        $('rq-make').disabled = true;
        say('Sending…');
        try {
          const r = await api('', { method: 'POST', body: JSON.stringify(body) });
          location.href = `${page('request/item.html')}?id=${encodeURIComponent(r.id)}`;
        } catch (err) { say(err.message); $('rq-make').disabled = false; }
      });
    };
    show();
    reveal(step.send);
    $('rq-send-title').focus({ preventScroll: true });
  };

  pick.addEventListener('change', draw);
  draw();
  $('rq-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = chosen();
    if (!f || isFlyer(f)) return;
    const v = validateRequest({ ...otherBody(), confirmed: true }, data);
    if (!v.ok) { say(v.problems.join(' ')); return; }
    if (isSocial(f) && v.request.post && titleLines > MAX_LINES) { say(`The title takes ${titleLines} lines on a post, and the most is three. Shorten it.`); $('rq-f-title').focus(); return; }
    say('');
    $('rq-brief').textContent = briefText({ ...v.request, fields: readable(f, v.request.fields), image: takesImage(f) ? (v.request.image || '') : undefined }, data.assets);
    $('rq-confirm').checked = false;
    $('rq-form').hidden = true;
    $('rq-readback').hidden = false;
    $('rq-readback-title').focus();
  });
  $('rq-edit').addEventListener('click', () => { $('rq-readback').hidden = true; $('rq-form').hidden = false; });
  $('rq-send').addEventListener('click', async () => {
    if (!$('rq-confirm').checked) { say('Tick ‘The details are right’ first.'); return; }
    $('rq-send').disabled = true;
    say('Sending…');
    try {
      const r = await api('', { method: 'POST', body: JSON.stringify({ ...otherBody(), confirmed: true }) });
      location.href = `${page('request/item.html')}?id=${encodeURIComponent(r.id)}`;
    } catch (err) { say(err.message); $('rq-send').disabled = false; }
  });
}

const statusText = (r) => (r.stage && (r.status === 'drafting' || r.status === 'approved') ? `${STATUS[r.status]}: ${STAGES[r.stage] || r.stage}` : r.kind === 'flyer' && r.status === 'review' ? STATUS.options : STATUS[r.status] || r.status);

// Every request. Refreshes while any is being drafted.
async function queue() {
  let last = '';
  const tick = poll(async () => {
    const { requests } = await api().catch((err) => { say(err.message); return { requests: null }; });
    if (!requests) return true;
    const key = JSON.stringify(requests);
    if (key !== last) {
      last = key;
      say(requests.length ? '' : 'No requests yet.');
      const rows = requests.map((r) => `<tr><td><a href="${page('request/item.html')}?id=${encodeURIComponent(r.id)}">${esc(r.title)}</a><br>${pill(r.id)}</td><td>${esc(r.formatName)}</td><td>${r.status === 'drafting' ? '<span class="rq-spinner" aria-hidden="true"></span> ' : ''}${esc(statusText(r))}</td><td>${esc(when(r.updated))}</td></tr>`).join('');
      $('rq-queue').innerHTML = requests.length ? `<table><caption class="gg-visually-hidden">Requests</caption><thead><tr><th scope="col">Request</th><th scope="col">Format</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead><tbody>${rows}</tbody></table>` : '';
    }
    return requests.some((r) => r.status === 'drafting');
  }, 8000);
  await tick();
}

const list = (items, empty) => (items.length ? `<ul>${items.join('')}</ul>` : `<p>${empty}</p>`);

// The check report, closed, in two columns (D-070). Rule IDs belong here.
function report(checks = {}) {
  const pre = (checks.preflight || []).map((f) => ({ rule: f.rule, msg: `${f.output}: ${f.check}${f.target ? ` (${f.target})` : ''}: ${f.help}` }));
  const copy = (checks.copy || []).map((f) => ({ rule: f.rule, msg: f.msg, text: f.text }));
  const j = checks.judge || {};
  const judged = j.skipped ? [] : (j.findings || []).map((f) => ({ rule: f.rule, msg: `${f.level === 'error' ? 'Blocks: ' : ''}‘${f.quote}’. ${f.problem} Fix: ${f.fix}` }));
  const all = [...pre, ...copy, ...judged];
  const notes = [Array.isArray(checks.preflight) && !pre.length ? 'Preflight: size, padding, pages, fonts and images pass.' : '', j.skipped ? `Brand judge not run: ${j.skipped}.` : j.summary || ''].filter(Boolean);
  return `${notes.map((n) => `<p>${esc(n)}</p>`).join('')}${all.length ? checksList(all, 'Findings') : '<p>No findings.</p>'}`;
}

function replyForm(labelText, button) {
  return `<form id="rq-reply" class="rq-form"><p class="rq-field"><label for="rq-note">${labelText}</label><textarea id="rq-note" rows="4" maxlength="2000" required></textarea></p><p><button type="submit" class="rq-button">${button}</button></p></form>`;
}

// The drafting panel: where the drafter is, step by step.
// What went wrong, for the requester. The drafter's own words go to Brad, under ‘Details’.
function plainFailure(why, kind) {
  const thing = kind === 'flyer' ? 'the options' : 'the draft';
  if (/stopped with an error|did not come back|unknown format|SITE_PR_TOKEN|no ANTHROPIC_API_KEY/i.test(why)) return `The drafting service stopped before it finished ${thing}. Nothing you wrote caused it. Try again; if it happens again, Brad can look into it.`;
  if (/no option rendered|could not be set/i.test(why)) return `The flyer could not be set from these details. Add a note saying what to change, such as ‘Cost: $10 admission’, and try again.`;
  return `The drafter could not finish ${thing}. Try again, with a note if something should change; if it happens again, Brad can look into it.`;
}

function progress(r) {
  if (stalled(r)) return `<div class="rq-state rq-state--stalled" id="rq-progress" tabindex="-1"><p><strong>This is taking longer than it should.</strong> The drafter may have stopped. Add a note and try again, or ask Brad to look at the Draft a request run.</p></div>${replyForm('Add a note and try again', 'Try again')}`;
  const flyer = r.kind === 'flyer';
  const list = flyer ? [...ORDER, 'ready', 'approved'] : ORDER;
  const label = { ...STAGES, rendering: flyer ? 'Setting the flyers' : STAGES.rendering, ready: 'Ready to choose', approved: 'Approved' };
  // A question stops the drafter where the flyers are set; it starts again from the answer.
  if (r.status === 'needs-info') label.rendering = `${label.rendering}: waiting on your answer`;
  const at = r.status === 'approved' ? list.length - 1 : r.status === 'review' ? list.indexOf('ready') : r.status === 'needs-info' ? ORDER.indexOf('rendering') : r.status === 'drafting' ? ORDER.indexOf(r.stage || 'queued') : -1;
  const steps = list.map((s, i) => `<li class="${i < at || (i === at && s === 'approved') ? 'rq-step--done' : i === at ? 'rq-step--now' : ''}"${i === at ? ' aria-current="step"' : ''}>${esc(label[s])}${i < at ? ' <span class="gg-visually-hidden">(done)</span>' : ''}</li>`).join('');
  const head = r.status === 'drafting' ? `<p><span class="rq-spinner" aria-hidden="true"></span> Started ${esc(time(r.draftingSince || r.updated))}. This page updates by itself; it usually takes a few minutes.</p>` : '';
  return `<div class="rq-progress" id="rq-progress" tabindex="-1">${head}<ol class="rq-steps">${steps}</ol></div>`;
}

// A question from the drafter, asked as choices: each likely answer, and a box to write
// another, filled with what the field says now so it can be corrected rather than retyped.
function askForm(r, data) {
  const asks = r.asks || [];
  if (!asks.length) return `<div class="rq-state rq-state--ask"><h2>A question for you</h2><p class="rq-question">${esc(plain(r.question))}</p>${replyForm('Your answer', 'Send the answer')}</div>`;
  const fields = r.kind === 'flyer' ? fieldsFor(data.formats?.find((f) => f.id === r.format) || { kind: 'flyer', size: r.size || 'full' }, data.contracts) : [];
  const nl = (t) => esc(t).replace(/\n/g, '<br>');
  const one = (a, i) => {
    const f = fields.find((x) => x.name === a.field);
    const now = f ? String(r.fields?.[f.name] || '') : '';
    const other = f && (f.rows || f.name === 'when') ? `<textarea id="rq-a-${i}-other" rows="3" data-other="rq-a-${i}-o" aria-label="Your own answer">${esc(now)}</textarea>` : `<input type="text" id="rq-a-${i}-other" value="${esc(now)}" data-other="rq-a-${i}-o" aria-label="Your own answer">`;
    const choices = a.choices.map((c, k) => `<li><label><input type="radio" name="rq-a-${i}" value="${esc(c)}"${k === 0 ? ' checked' : ''}> ${nl(c)}</label></li>`).join('');
    return `<fieldset class="rq-ask"><legend>${f ? `<strong>${esc(f.label)}</strong>: ` : ''}${esc(plain(a.msg))}</legend>
      ${a.choices.length ? `<ul class="rq-choices">${choices}${a.other ? `<li class="rq-choices__other"><label><input type="radio" name="rq-a-${i}" value="__other" id="rq-a-${i}-o"> Something else</label>${other}</li>` : ''}</ul>` : other.replace(/ data-other="[^"]*"/, '').replace('aria-label="Your own answer"', 'aria-label="Your answer"')}
    </fieldset>`;
  };
  return `<form class="rq-state rq-state--ask" id="rq-answers"><h2>${asks.length === 1 ? 'A question before the flyers' : 'Some questions before the flyers'}</h2>${asks.map(one).join('')}<p><button type="submit" class="rq-button">Send and make the flyers</button></p></form>`;
}

function flyerOptions(r) {
  const d = r.draft;
  const src = (name) => `/api/requests/${encodeURIComponent(r.id)}/files/${encodeURIComponent(name)}?v=${encodeURIComponent(d.at || '')}`;
  const approved = r.status === 'approved';
  const old = r.status === 'drafting' ? ' These are the previous options, kept until the new ones are ready.' : '';
  const one = (o) => {
    const chosen = approved && r.chosen === o.n;
    const checks = [...(o.checks?.render || []), ...(o.checks?.copy || [])];
    return `<figure class="rq-option${chosen ? ' rq-option--chosen' : ''}"><a href="${src(`option-${o.n}.pdf`)}"><img src="${src(`option-${o.n}.png`)}" alt="Option ${o.n}: ${esc(o.label)}"></a>
      <figcaption><strong>Option ${o.n}</strong>${chosen ? ' (approved)' : ''}. ${esc(o.label)}
      ${o.questions?.length ? `<p class="rq-note">Questions for you:</p><ul>${o.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
      ${checksList(checks)}
      <p>${chosen ? `<a class="rq-button" href="${src(`option-${o.n}.pdf`)}&download">Download the PDF</a>` : !approved && r.status === 'review' && r.canApprove ? `<button type="button" class="rq-button" data-option="${o.n}">Download</button>` : `<a href="${src(`option-${o.n}.pdf`)}">Open the PDF</a>`}</p></figcaption></figure>`;
  };
  const list = approved ? [...d.options].sort((a, b) => (b.n === r.chosen) - (a.n === r.chosen)) : d.options;
  return `<h2>${approved ? 'Approved' : 'Choose a flyer'}</h2>${approved ? `<p>Option ${r.chosen} is approved. Print it on pastel paper.</p>` : old ? `<p>${old.trim()}</p>` : ''}<div class="rq-options">${list.map(one).join('')}</div>`;
}

// One request. Updates in place while it is being drafted, and after every action.
async function item() {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { say('No request was named.'); return; }
  const data = await formatsData().catch(() => ({ assets: [] }));
  let last = '';
  let focusNext = false;
  const draw = (r) => {
    const name = r.fields?.name || r.fields?.title;
    $('rq-title').textContent = name ? `${r.formatName}: ${name}` : r.formatName;
    const parts = [];
    const brief = `<aside class="rq-layout__aside" aria-labelledby="rq-brief-title"><div class="rq-panel"><h2 id="rq-brief-title">The brief</h2><p>${pill(r.id)} Asked by ${esc(r.requester)} on ${esc(when(r.created))}.</p><pre>${esc(briefText({ ...r, fields: readable(data.formats?.find((f) => f.id === r.format), r.fields), replies: [] }, data.assets))}</pre></div></aside>`;
    if (r.status === 'drafting' || r.kind === 'flyer') parts.push(progress(r));
    if (r.status === 'needs-info') parts.push(askForm(r, data));
    if (r.status === 'brief-a-person') {
      if (data.formats?.find((f) => f.id === r.format)?.ladder === 'brief') parts.push('<h2>With Brad</h2><p>No template fits this request, so Brad has the brief and will build it.</p>');
      else parts.push(`<div class="rq-state rq-state--ask"><h2>With Brad</h2><p>The drafter decided the template cannot carry this request, so it wrote a brief for Brad.</p>${r.draft?.note ? `<p><strong>Its reason:</strong> ${esc(plain(r.draft.note))}</p>` : ''}${replyForm('If the template can carry it, send it back to the drafter with a note', 'Send it back to the drafter')}</div>`);
    }
    const d = r.draft;
    if (d?.kind === 'flyer' && d.options?.length) parts.push(flyerOptions(r));
    if (d?.kind === 'post' && d.post) {
      const approved = r.status === 'approved';
      parts.push(`<h2>The draft</h2><p>${approved ? (d.pr ? `Approved. <a href="${esc(d.pr.url)}">Pull request #${esc(d.pr.number)}</a> on the site adds it as <code>${esc(d.pr.path)}</code>; merging it publishes the post.` : r.stage === 'publishing' ? 'Approved. The pull request on the site is being opened.' : 'Approved. The pull request on the site has not been opened; see the history.') : 'A draft, not yet approved. Approving it opens a pull request on the site; merging that publishes it.'}</p>`);
      parts.push(`<article class="rq-post"><h1>${esc(d.post.title)}</h1><p class="rq-hint">${esc(d.post.description)}</p>${d.post.html}</article>`);
      parts.push(`<details><summary>The file, as the site will keep it</summary><pre>${esc(d.post.markdown)}</pre></details>`);
      if (d.note) parts.push(`<h3>Drafter’s note (${esc(d.ladder)})</h3><p>${esc(d.note)}</p>`);
      parts.push(`<h2>Check report</h2>${report(d.checks)}`);
    }
    if (d?.files?.length && d.kind !== 'flyer') {
      const approved = r.status === 'approved';
      const old = r.status === 'drafting' ? ' The previous draft, kept until the new one is ready.' : '';
      parts.push(`<h2>The draft</h2><p>${approved ? 'Approved. Download each file to print or post it.' : `A draft, not yet approved. Do not print or post it.${old}`}</p>`);
      // Words pushed outside the page are the one problem a glance at the file can miss.
      const outside = (d.checks?.preflight || []).filter((f) => f.check === 'margin');
      if (outside.length) parts.push(`<div class="rq-state rq-state--stalled"><p><strong>Something falls outside the page.</strong> Preflight found ${outside.length === 1 ? 'one part' : `${outside.length} parts`} outside the template’s padding, so words may be missing from the file. Send it back, or see the check report below.</p></div>`);
      for (const f of d.files) {
        const src = `/api/requests/${encodeURIComponent(r.id)}/files/${encodeURIComponent(f.name)}?v=${encodeURIComponent(d.at || '')}`;
        parts.push(`<figure class="rq-file">${f.type === 'image/png' ? `<img src="${src}" alt="Draft ${esc(f.name)}">` : `<iframe src="${src}" title="Draft ${esc(f.name)}"></iframe>`}<figcaption>${esc(f.name)}. <a href="${src}">Open</a>${approved ? `. <a href="${src}&download">Download</a>` : ''}</figcaption></figure>`);
      }
      if (d.note) parts.push(`<h3>Drafter’s note (${esc(d.ladder)})</h3><p>${esc(d.note)}</p>`);
      parts.push(`<h2>Check report</h2>${report(d.checks)}`);
    }
    if (r.status === 'review' && r.kind === 'flyer') {
      parts.push(`<details class="rq-accordion"><summary>None of these?</summary><p>Say what to change and three new flyers are made. Your note also goes in a log the brand’s admins read, to improve the rules.</p>${replyForm('What should change', 'Show me three more')}</details>`);
    } else if (r.status === 'review') {
      parts.push('<h2>Review</h2>');
      if (r.canApprove) parts.push('<p><button type="button" id="rq-approve" class="rq-button">Approve the draft</button></p>');
      parts.push(replyForm('Or send it back with a note on what to change', 'Send it back'));
    }
    if (r.status === 'failed') {
      const why = [...r.history].reverse().find((h) => h.who === 'drafter' && h.note)?.note || '';
      parts.push(`<div class="rq-state rq-state--ask"><p>${esc(plainFailure(why, r.kind))}</p>${why ? `<details class="rq-checks"><summary>Details for Brad</summary><p>${esc(why)}</p></details>` : ''}${replyForm('Add a note and try again', 'Try again')}</div>`);
    }
    // The history, directions included, closed, in two columns.
    parts.push(`<details class="rq-accordion rq-history"><summary>History (${r.history.length})</summary><ul class="rq-two">${r.history.map((h) => `<li>${esc(when(h.at))}: ${esc(h.who)} ${esc(plain(h.what))}${h.note ? `: ‘${esc(plain(h.note).replace(/\s*\n+\s*/g, ' / '))}’` : ''}</li>`).join('')}</ul></details>`);
    $('rq-item').innerHTML = `<div class="rq-layout rq-layout--item"><div class="rq-layout__main">${parts.join('')}</div>${brief}</div>`;
    $('rq-approve')?.addEventListener('click', () => act(`/${encodeURIComponent(r.id)}/approve`, null, 'Approved.'));
    // Download approves the option, then fetches its PDF: one click does both (D-070).
    for (const b of document.querySelectorAll('[data-option]')) b.addEventListener('click', async () => {
      const n = b.dataset.option;
      if (await act(`/${encodeURIComponent(r.id)}/approve`, { option: Number(n) }, `Option ${n} approved. Its PDF is downloading.`)) location.href = `/api/requests/${encodeURIComponent(r.id)}/files/option-${n}.pdf?v=${encodeURIComponent(r.draft?.at || '')}&download`;
    });
    $('rq-answers')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const answers = (r.asks || []).map((a, i) => {
        const picked = e.target.querySelector(`input[name="rq-a-${i}"]:checked`);
        const other = $(`rq-a-${i}-other`);
        return { field: a.field, value: !picked || picked.value === '__other' ? other?.value || '' : picked.value };
      });
      if (answers.some((x) => !x.value.trim())) { say('Answer each question, or write your own.'); return; }
      act(`/${encodeURIComponent(r.id)}/reply`, { answers }, 'Sent. Making three new options.');
    });
    for (const el of document.querySelectorAll('[data-other]')) el.addEventListener('focus', () => { const radio = $(el.dataset.other); if (radio) radio.checked = true; });
    $('rq-reply')?.addEventListener('submit', (e) => { e.preventDefault(); act(`/${encodeURIComponent(r.id)}/reply`, { note: $('rq-note').value }, r.kind === 'flyer' ? 'Sent. Making three new options.' : 'Sent. Drafting again.'); });
  };
  const tick = poll(async () => {
    let r;
    try { r = await api(`/${encodeURIComponent(id)}`); } catch (err) { say(err.message); return true; }
    const key = `${r.updated}|${r.stage || ''}|${stalled(r)}`;
    if (key !== last) {
      const was = last;
      last = key;
      draw(r);
      if (was) say(statusText(r)); // tell screen readers what changed, not the first load
      if (focusNext) { focusNext = false; $('rq-progress')?.focus(); }
    }
    return (r.status === 'drafting' && !stalled(r)) || (r.status === 'approved' && r.stage === 'publishing');
  }, 4000);
  const act = async (path, body, done) => {
    try {
      await api(path, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
      say(done);
      focusNext = true;
      await tick();
      return true;
    } catch (err) { say(err.message); return false; }
  };
  say('Loading…');
  await tick();
  if ($('rq-status').textContent === 'Loading…') say('');
}

// The direction log (D-070): what requesters asked for when no option worked. An admin marks
// entries reviewed, or picks the ones a rule change would answer and asks for that refinement.
async function directions() {
  let data;
  const STOP = new Set('a an and the to of in on for with it is be more less make it’s its this that not no too very please use than as at by or so but can could would should i me my we our'.split(' '));
  const load = async () => { data = await api('/directions'); draw(); };
  const draw = () => {
    const open = $('rq-dir-filter')?.value !== 'all';
    const rows = data.entries.filter((e) => !open || !e.reviewed);
    const words = {};
    for (const e of data.entries.filter((x) => !x.reviewed)) for (const w of new Set(e.note.toLowerCase().match(/[a-z’']+/g) || [])) if (!STOP.has(w) && w.length > 2) words[w] = (words[w] || 0) + 1;
    const common = Object.entries(words).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 10);
    $('rq-directions').innerHTML = `<p><label for="rq-dir-filter">Show</label> <select id="rq-dir-filter"><option value="open"${open ? ' selected' : ''}>Not yet reviewed</option><option value="all"${open ? '' : ' selected'}>All</option></select></p>
      ${common.length ? `<p><strong>Words that come back</strong> in unreviewed directions: ${common.map(([w, n]) => `${esc(w)} (${n})`).join(', ')}.</p>` : ''}
      ${rows.length ? `<table><caption class="gg-visually-hidden">Directions</caption><thead><tr><th scope="col"><span class="gg-visually-hidden">Choose</span></th><th scope="col">Direction</th><th scope="col">Flyer</th><th scope="col">When</th></tr></thead><tbody>${rows.map((e) => `<tr><td><input type="checkbox" name="dir" value="${esc(e.key)}" aria-label="Choose this direction"></td><td>${esc(e.note)}${e.reviewed ? `<br><small>Reviewed${e.refinement ? ', in a refinement' : ''}</small>` : ''}</td><td><a href="${page('request/item.html')}?id=${encodeURIComponent(e.id)}">${esc(e.title || e.id)}</a><br><small>${esc(e.formatName)}, round ${esc(e.round)}</small></td><td>${esc(when(e.at))}</td></tr>`).join('')}</tbody></table>
      <p><button type="button" class="rq-button rq-button--quiet" id="rq-dir-reviewed">Mark the chosen ones reviewed</button></p>
      <form id="rq-refine" class="rq-form"><p class="rq-field"><label for="rq-refine-note">Ask for a rule refinement from the chosen ones</label><span class="rq-hint" id="rq-h-refine">What should the rules do differently? Brad drafts it as a decision for Leah.</span><textarea id="rq-refine-note" rows="3" maxlength="2000" aria-describedby="rq-h-refine"></textarea></p><p><button type="submit" class="rq-button">Ask for the refinement</button></p></form>` : '<p>Nothing to show.</p>'}
      <h2>Refinements asked for</h2>${data.refinements.length ? `<ul>${data.refinements.map((x) => `<li>${esc(when(x.at))}, ${esc(x.by)}: ${esc(x.note)} <small>(${x.entries.length} ${x.entries.length === 1 ? 'direction' : 'directions'})</small></li>`).join('')}</ul>` : '<p>None yet.</p>'}`;
    $('rq-dir-filter').addEventListener('change', draw);
    const keys = () => [...document.querySelectorAll('input[name="dir"]:checked')].map((x) => x.value);
    const post = async (body, done) => {
      if (!body.keys.length) { say('Choose at least one direction.'); return; }
      try { await api('/directions', { method: 'POST', body: JSON.stringify(body) }); say(done); await load(); } catch (err) { say(err.message); }
    };
    $('rq-dir-reviewed')?.addEventListener('click', () => post({ action: 'reviewed', keys: keys() }, 'Marked reviewed.'));
    $('rq-refine')?.addEventListener('submit', (e) => { e.preventDefault(); post({ action: 'refine', keys: keys(), note: $('rq-refine-note').value }, 'Refinement asked for.'); });
  };
  say('Loading…');
  await load();
  if ($('rq-status').textContent === 'Loading…') say('');
}

const run = $('rq-form') ? newRequest : $('rq-queue') ? queue : $('rq-directions') ? directions : item;
run().catch((err) => say(err.message));
