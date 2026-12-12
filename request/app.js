// The request pages (Phase 8, D-057): a new request with its read-back (G1), the queue, and one
// request with its draft, check report, approval (G2) and download (G3). The API is
// /api/requests on the same site, behind the same sign-in. Pages update by themselves while a
// draft is being made, so nobody has to reload.

import { STATUS, STAGES, fieldsFor, label, briefText, validateRequest, takesImage, stalled, readable, isFlyer } from './lib.js';
import { checkField, limitFor, rankSpots, sparse, SPOTS } from './flyer.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const say = (msg) => { $('rq-status').textContent = msg; };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
const root = new URL('../', document.querySelector('script[src$="request/app.js"]').src);
const page = (p) => new URL(p, root).pathname;
const formatsData = () => fetch(page('request/formats.json')).then((r) => r.json());
const ORDER = ['queued', 'writing', 'rendering', 'checking'];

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

// One form control for a field: a list for a choice, a box for long text, else a line. A field
// with a limit shows its count at its bottom right (D-070).
function control(x) {
  const described = [x.notes ? `rq-h-${x.name}` : '', x.limit ? `rq-c-${x.name}` : ''].filter(Boolean).join(' ');
  const attrs = `id="rq-f-${x.name}" name="${x.name}"${x.required ? ' required' : ''}${described ? ` aria-describedby="${described}"` : ''}`;
  if (x.values) return `<select ${attrs}><option value="">Choose one</option>${x.values.map((v) => `<option value="${esc(v.value)}">${esc(v.label)}</option>`).join('')}</select>`;
  const box = x.type === 'longtext' ? `<textarea ${attrs} rows="${x.rows || 6}" maxlength="${x.limit ? x.limit * 2 : 4000}"></textarea>` : `<input ${attrs} type="${x.type === 'url' ? 'url' : 'text'}" maxlength="${x.limit ? x.limit * 2 : 500}">`;
  return x.limit ? `<span class="rq-input">${box}<span class="rq-count" id="rq-c-${x.name}" aria-live="off"></span></span>` : box;
}

const fieldHtml = (x) => `<p class="rq-field"><label for="rq-f-${x.name}">${esc(x.label || label(x.name))}${x.required ? '' : ' (optional)'}</label>${x.notes ? `<span class="rq-hint" id="rq-h-${x.name}">${esc(x.notes)}</span>` : ''}${control(x)}</p>${x.limit ? `<div class="rq-check" id="rq-k-${x.name}" aria-live="polite"></div>` : ''}`;

// A list of checks, closed, in two columns, with their rule IDs (D-070).
function checksList(items, title = 'Checks') {
  if (!items.length) return '';
  return `<details class="rq-checks"><summary>${esc(title)} (${items.length})</summary><ul class="rq-two">${items.map((f) => `<li>${f.rule ? `<strong>${esc(f.rule)}</strong> ` : ''}${esc(f.msg)}${f.text ? `: ‘${esc(f.text)}’` : ''}</li>`).join('')}</ul></details>`;
}

async function assist(body) {
  const res = await fetch('/api/requests/assist', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `The server answered ${res.status}.`);
  return out;
}

// A new request: one question at a time. What you need comes first; then only that format's
// fields; for a flyer, then its spot, then the three options (D-070).
async function newRequest() {
  const data = await formatsData();
  const box = $('rq-formats');
  box.innerHTML = data.formats.map((f) => `<p><label><input type="radio" name="format" value="${esc(f.id)}"> <strong>${esc(f.name)}</strong>. ${esc(f.summary)}</label></p>`).join('');
  const chosen = () => data.formats.find((f) => f.id === new FormData($('rq-form')).get('format'));
  const step = { fields: $('rq-step-fields'), spot: $('rq-step-spot'), send: $('rq-step-send') };
  const values = {}; // what was typed, kept when the format changes
  const keep = () => { for (const el of step.fields.querySelectorAll('[id^="rq-f-"]')) values[el.name] = el.value; };
  const fieldsOf = (f) => fieldsFor(f, data.contracts);
  const valueOf = (f) => Object.fromEntries(fieldsOf(f).map((x) => [x.name, $(`rq-f-${x.name}`)?.value || '']));

  const draw = () => {
    keep();
    const f = chosen();
    step.spot.hidden = true; step.send.hidden = true; step.spot.innerHTML = ''; step.send.innerHTML = '';
    if (!f) { step.fields.hidden = true; return; }
    step.fields.hidden = false;
    if (isFlyer(f)) drawFlyer(f); else drawOther(f);
    for (const x of fieldsOf(f)) { const el = $(`rq-f-${x.name}`); if (el && values[x.name] != null) el.value = values[x.name]; }
    if (isFlyer(f)) { for (const x of fieldsOf(f)) count(f, x.name); prompts(f); }
  };

  // ---- any format but a flyer: its fields, an image, notes, then the read-back (G1) ----
  const drawOther = (f) => {
    const brief = f.ladder === 'brief';
    step.fields.innerHTML = fieldsOf(f).map(fieldHtml).join('') + (takesImage(f) ? imagePicker(data.assets || []) : '')
      + `<p class="rq-field"><label for="rq-notes">${brief ? 'Describe the page you need: what it is for, what it says, and any facts it must include' : 'Anything else the draft should know (optional)'}</label><textarea id="rq-notes" name="notes" rows="4" maxlength="2000"></textarea></p>`
      + '<p><button type="submit" class="rq-button">Check the brief</button></p>';
  };
  const otherBody = () => {
    const f = chosen();
    return { format: f.id, fields: valueOf(f), notes: $('rq-notes')?.value || '', image: takesImage(f) ? (new FormData($('rq-form')).get('image') || '') : '' };
  };

  // ---- a flyer: drafting help, the fields with counts and checks, then the spot ----
  const drawFlyer = (f) => {
    step.fields.innerHTML = `<details class="rq-draft" id="rq-draft"><summary>Draft the text for me</summary>
        <p class="rq-field"><label for="rq-prompt">Describe the event in your own words</label><span class="rq-hint" id="rq-h-prompt">What happens, when, where, what it costs, and anything people need to know. The draft uses only what you write here.</span><textarea id="rq-prompt" rows="5" maxlength="4000" aria-describedby="rq-h-prompt"></textarea></p>
        <p><button type="button" class="rq-button rq-button--quiet" id="rq-draft-go">Draft the text</button> <span class="rq-hint" id="rq-draft-status" role="status"></span></p>
      </details>
      <p class="rq-hint">Only the title is needed. The rest is optional, but a flyer reads better with a summary, a date and a place.</p>
      ${fieldsOf(f).map(fieldHtml).join('')}
      <div id="rq-prompts" class="rq-prompts" aria-live="polite"></div>
      <p><button type="button" class="rq-button" id="rq-to-spot">Next: choose a spot</button></p>`;
    $('rq-draft-go').addEventListener('click', () => draftText(f));
    $('rq-to-spot').addEventListener('click', () => toSpot(f));
    for (const x of fieldsOf(f)) {
      const el = $(`rq-f-${x.name}`);
      el.addEventListener('input', () => { count(f, x.name); if (x.name === 'description') count(f, 'note'); });
      el.addEventListener('blur', () => { check(f, x.name); prompts(f); });
    }
  };

  const count = (f, name) => {
    const el = $(`rq-f-${name}`); const out = $(`rq-c-${name}`);
    if (!el || !out) return;
    const max = limitFor(f.size, name, valueOf(f));
    const n = el.value.trim().replace(/\n/g, ' ').length;
    const lines = el.tagName === 'TEXTAREA' && ['when', 'where'].includes(name) ? el.value.split('\n').filter((l) => l.trim()).length : 0;
    out.textContent = `${lines ? `${lines} of 3 lines · ` : ''}${n} / ${max}`;
    out.classList.toggle('rq-count--over', n > max || lines > 3);
  };

  // On leaving a field: the rules' checks at once, then Claude's, when drafting help is set up.
  const checked = {};
  const check = async (f, name) => {
    const el = $(`rq-f-${name}`); const out = $(`rq-k-${name}`);
    if (!el || !out) return;
    const v = el.value;
    if (checked[name] === v) return;
    checked[name] = v;
    const fields = valueOf(f);
    const own = checkField(name, v, { size: f.size, fields });
    const show = (suggestion, findings, nudge = '', busy = false) => {
      const asks = findings.filter((x) => x.ask || (!suggestion && /most is|No date|already ends|vague/.test(x.msg)));
      out.innerHTML = (suggestion ? `<p class="rq-suggest"><span>In house style:</span> <span class="rq-suggest__text">${esc(suggestion).replace(/\n/g, '<br>')}</span> <button type="button" class="rq-button rq-button--small" data-use="${esc(name)}">Use this</button></p>` : '')
        + asks.map((x) => `<p class="rq-note">${esc(x.msg)}</p>`).join('')
        + (nudge ? `<p class="rq-note">${esc(nudge)}</p>` : '')
        + (busy ? '<p class="rq-hint"><span class="rq-spinner" aria-hidden="true"></span> Checking the wording…</p>' : '')
        + checksList(findings);
      out.querySelector('[data-use]')?.addEventListener('click', () => { el.value = suggestion; checked[name] = undefined; count(f, name); out.innerHTML = ''; check(f, name); prompts(f); el.focus(); });
    };
    if (!v.trim()) { out.innerHTML = ''; return; }
    const free = ['title', 'what', 'description', 'note'].includes(name);
    show(own.suggestion, own.findings, '', free && assistOn !== false);
    if (!free || assistOn === false) return;
    try {
      const r = await assist({ mode: 'check', size: f.size, field: name, fields });
      assistOn = true;
      if (checked[name] !== v) return; // changed since
      show(own.suggestion || r.suggestion || null, [...own.findings, ...r.reasons], r.prompt);
    } catch (err) {
      if (/not set up/.test(err.message)) assistOn = false;
      if (checked[name] === v) show(own.suggestion, own.findings);
    }
  };
  let assistOn = null;

  const prompts = (f) => {
    const list = sparse(f.size, valueOf(f));
    $('rq-prompts').innerHTML = list.length ? `<h3>Worth adding</h3><ul>${list.map((p) => `<li><a href="#rq-f-${esc(p.field)}">${esc(fieldsOf(f).find((x) => x.name === p.field)?.label || p.field)}</a>: ${esc(p.msg)}</li>`).join('')}</ul>` : '';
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
      for (const x of fieldsOf(f)) { $(`rq-f-${x.name}`).value = r.fields[x.name] || ''; checked[x.name] = undefined; count(f, x.name); }
      status.textContent = 'Drafted. Check each field below.';
      for (const x of fieldsOf(f)) check(f, x.name);
      prompts(f);
      if (r.questions?.length) $('rq-prompts').insertAdjacentHTML('afterbegin', `<h3>Questions about the draft</h3><ul>${r.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`);
      $('rq-f-title').focus();
    } catch (err) { status.textContent = err.message; } finally { $('rq-draft-go').disabled = false; }
  };

  // ---- the spot: suggested ones first, the rest a click away; only spots, and only those the
  // rules allow for this event (FLY-008) ----
  const toSpot = (f) => {
    const fields = valueOf(f);
    if (!fields.title.trim()) { say('Add a title first.'); $('rq-f-title').focus(); return; }
    const problems = validateRequest({ format: f.id, fields, spot: SPOTS[0].name, confirmed: true }, data).problems.filter((p) => !/spot/i.test(p));
    if (problems.length) { say(problems.join(' ')); return; }
    say('');
    const had = new FormData($('rq-form')).get('spot') || '';
    const { suggested, more, matched } = rankSpots(fields);
    const card = (s) => `<label class="rq-image rq-spot"><input type="radio" name="spot" value="${esc(s.name)}"${s.name === had ? ' checked' : ''}><img src="${esc(page((data.assets.find((a) => a.id === s.asset)?.url || `/assets/library/${s.asset}-spot-${s.name}.svg`).replace(/^\//, '')))}" alt="" loading="lazy"><span><strong>${esc(s.label)}</strong><br><small>Fits ${esc(s.fits)}</small></span></label>`;
    step.spot.hidden = false;
    step.spot.innerHTML = `<fieldset class="rq-images"><legend id="rq-spot-title" tabindex="-1">Choose a spot</legend>
      <p class="rq-hint">${matched ? 'Suggested for this event.' : 'No spot matches this event closely. Choose the closest, or see them all.'} A flyer uses one hand-drawn spot; the template sizes it and places the logo.</p>
      ${suggested.length ? `<div class="rq-image-grid">${suggested.map(card).join('')}</div>` : ''}
      <details class="rq-more"${suggested.length ? '' : ' open'}><summary>See more spots</summary><div class="rq-image-grid">${more.map(card).join('')}</div></details>
      </fieldset><p><button type="button" class="rq-button" id="rq-to-send">Next: check and make options</button></p>`;
    $('rq-to-send').addEventListener('click', () => toSend(f));
    $('rq-spot-title').focus();
  };

  // ---- the read-back (G1) and three options ----
  const toSend = (f) => {
    const body = { format: f.id, fields: valueOf(f), spot: new FormData($('rq-form')).get('spot') || '', confirmed: true };
    const v = validateRequest(body, data);
    if (!v.ok) { say(v.problems.join(' ')); return; }
    say('');
    step.send.hidden = false;
    step.send.innerHTML = `<h2 id="rq-send-title" tabindex="-1">Is this right?</h2><p>The options use only what is here. Check each detail.</p><pre>${esc(briefText(v.request))}</pre>
      <p><label><input type="checkbox" id="rq-ok"> The details are right</label></p>
      <p><button type="button" class="rq-button" id="rq-make">Make three options</button></p>`;
    $('rq-send-title').focus();
    $('rq-make').addEventListener('click', async () => {
      if (!$('rq-ok').checked) { say('Tick ‘The details are right’ first.'); return; }
      $('rq-make').disabled = true;
      say('Sending…');
      try {
        const r = await api('', { method: 'POST', body: JSON.stringify({ ...body, fields: valueOf(f), spot: new FormData($('rq-form')).get('spot') || '' }) });
        location.href = `${page('request/item.html')}?id=${encodeURIComponent(r.id)}`;
      } catch (err) { say(err.message); $('rq-make').disabled = false; }
    });
  };

  box.addEventListener('change', draw);
  draw();
  $('rq-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = chosen();
    if (!f || isFlyer(f)) return;
    const v = validateRequest({ ...otherBody(), confirmed: true }, data);
    if (!v.ok) { say(v.problems.join(' ')); return; }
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
      const rows = requests.map((r) => `<tr><td><a href="${page('request/item.html')}?id=${encodeURIComponent(r.id)}">${esc(r.title)}</a><br><small>${esc(r.id)}</small></td><td>${esc(r.formatName)}</td><td>${r.status === 'drafting' ? '<span class="rq-spinner" aria-hidden="true"></span> ' : ''}${esc(statusText(r))}</td><td>${esc(when(r.updated))}</td></tr>`).join('');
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
function progress(r) {
  if (stalled(r)) return `<div class="rq-state rq-state--stalled"><p><strong>This is taking longer than it should.</strong> The drafter may have stopped. Add a note and try again, or ask Brad to look at the Draft a request run.</p></div>${replyForm('Add a note and try again', 'Try again')}`;
  const at = ORDER.indexOf(r.stage || 'queued');
  const steps = ORDER.map((s, i) => `<li class="${i < at ? 'rq-step--done' : i === at ? 'rq-step--now' : ''}"${i === at ? ' aria-current="step"' : ''}>${esc(STAGES[s])}${i < at ? ' <span class="gg-visually-hidden">(done)</span>' : ''}</li>`).join('');
  return `<div class="rq-state rq-state--drafting"><p><span class="rq-spinner" aria-hidden="true"></span> <strong>Being drafted</strong> since ${esc(time(r.draftingSince || r.updated))}. This page updates by itself; it usually takes a few minutes.</p><ol class="rq-steps">${steps}</ol></div>`;
}

// Every question the drafter asked and its answer, then the notes sent back, in order.
function conversation(r) {
  const qa = r.replies.filter((x) => x.question).map((x) => `<li><p><strong>Drafter asked:</strong> ${esc(x.question)}</p><p><strong>Answer</strong> (${esc(when(x.at))}): ${esc(x.note)}</p></li>`);
  if (r.status === 'needs-info' && r.question) qa.push(`<li><p><strong>Drafter asked:</strong> ${esc(r.question)}</p><p><em>Waiting for an answer.</em></p></li>`);
  const notes = r.replies.filter((x) => !x.question).map((x) => `<li>${esc(when(x.at))}, ${x.from === 'reviewer' ? 'sent back' : x.from === 'direction' ? 'asked for new options' : 'added'}: ${esc(x.note)}</li>`);
  return `${qa.length ? `<h2>Questions and answers</h2><ol class="rq-qa">${qa.join('')}</ol>` : ''}${notes.length ? `<h2>${r.kind === 'flyer' ? 'Directions' : 'Notes sent back'}</h2><ul>${notes.join('')}</ul>` : ''}`;
}

// A flyer's three options (D-070): each with what sets it apart, its questions and its checks.
// The requester approves one and downloads it; after that, the chosen one leads.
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
      <p>${chosen ? `<a class="rq-button" href="${src(`option-${o.n}.pdf`)}&download">Download the PDF</a>` : !approved && r.status === 'review' && r.canApprove ? `<button type="button" class="rq-button" data-option="${o.n}">Approve and download</button>` : `<a href="${src(`option-${o.n}.pdf`)}">Open the PDF</a>`}</p></figcaption></figure>`;
  };
  const list = approved ? [...d.options].sort((a, b) => (b.n === r.chosen) - (a.n === r.chosen)) : d.options;
  return `<h2>${approved ? 'Approved' : 'Choose an option'}</h2><p>${approved ? `Option ${r.chosen} is approved. Print it on pastel paper.` : `${d.options.length === 3 ? 'Three options' : `${d.options.length} options`}, each set to the flyer rules. Approve one to download it, or ask for three more.${old}`}</p><div class="rq-options">${list.map(one).join('')}</div>`;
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
    const parts = [`<p class="rq-summary" id="rq-summary" tabindex="-1"><strong>${esc(statusText(r))}</strong>. ${esc(r.id)}, asked by ${esc(r.requester)} on ${esc(when(r.created))}.</p>`];
    if (r.status === 'drafting') parts.push(progress(r));
    if (r.status === 'needs-info') parts.push(`<div class="rq-state rq-state--ask"><h2>A question for you</h2><p>${esc(r.question)}</p>${replyForm('Your answer', 'Send the answer')}</div>`);
    if (r.status === 'brief-a-person') {
      if (data.formats?.find((f) => f.id === r.format)?.ladder === 'brief') parts.push('<h2>With Brad</h2><p>No template fits this request, so Brad has the brief and will build it (LADDER-003).</p>');
      else parts.push(`<div class="rq-state rq-state--ask"><h2>With Brad</h2><p>The drafter decided the template cannot carry this request, so it wrote a brief for Brad (LADDER-003).</p>${r.draft?.note ? `<p><strong>Its reason:</strong> ${esc(r.draft.note)}</p>` : ''}${replyForm('If the template can carry it, send it back to the drafter with a note', 'Send it back to the drafter')}</div>`);
    }
    const d = r.draft;
    if (d?.kind === 'flyer' && d.options?.length) parts.push(flyerOptions(r));
    if (d?.kind === 'post' && d.post) {
      const approved = r.status === 'approved';
      parts.push(`<h2>The draft</h2><p>${approved ? (d.pr ? `Approved. <a href="${esc(d.pr.url)}">Pull request #${esc(d.pr.number)}</a> on the site adds it as <code>${esc(d.pr.path)}</code>; merging it publishes the post (G3).` : r.stage === 'publishing' ? 'Approved. The pull request on the site is being opened.' : 'Approved. The pull request on the site has not been opened; see the history.') : 'A draft, not yet approved. Approving it opens a pull request on the site; merging that publishes it.'}</p>`);
      parts.push(`<article class="rq-post"><h1>${esc(d.post.title)}</h1><p class="rq-hint">${esc(d.post.description)}</p>${d.post.html}</article>`);
      parts.push(`<details><summary>The file, as the site will keep it</summary><pre>${esc(d.post.markdown)}</pre></details>`);
      if (d.note) parts.push(`<h3>Drafter’s note (${esc(d.ladder)})</h3><p>${esc(d.note)}</p>`);
      parts.push(`<h2>Check report</h2>${report(d.checks)}`);
    }
    if (d?.files?.length && d.kind !== 'flyer') {
      const approved = r.status === 'approved';
      const old = r.status === 'drafting' ? ' The previous draft, kept until the new one is ready.' : '';
      parts.push(`<h2>The draft</h2><p>${approved ? 'Approved. Download each file to print or post it (G3).' : `A draft, not yet approved. Do not print or post it.${old}`}</p>`);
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
      parts.push(`<div class="rq-state rq-state--ask"><h2>None of these?</h2><p>Say what to change and three new options are made. Your note also goes in a log the brand’s admins read, to improve the rules.</p>${replyForm('What should change', 'Make three more')}</div>`);
    } else if (r.status === 'review') {
      parts.push('<h2>Review</h2>');
      if (r.canApprove) parts.push('<p><button type="button" id="rq-approve" class="rq-button">Approve the draft</button></p>');
      parts.push(replyForm('Or send it back with a note on what to change', 'Send it back'));
    }
    if (r.status === 'failed') parts.push(`<h2>Drafting failed</h2><p>${esc([...r.history].reverse().find((h) => h.note)?.note || '')}</p>${replyForm('Add a note and try again', 'Try again')}`);
    parts.push(conversation(r));
    parts.push(`<h2>The brief</h2><pre>${esc(briefText({ ...r, fields: readable(data.formats?.find((f) => f.id === r.format), r.fields), replies: [] }, data.assets))}</pre>`);
    parts.push(`<h2>History</h2>${list(r.history.map((h) => `<li>${esc(when(h.at))}: ${esc(h.who)} ${esc(h.what)}${h.note ? `: ${esc(h.note)}` : ''}</li>`), 'Nothing yet.')}`);
    $('rq-item').innerHTML = parts.join('');
    $('rq-approve')?.addEventListener('click', () => act(`/${encodeURIComponent(r.id)}/approve`, null, 'Approved.'));
    for (const b of document.querySelectorAll('[data-option]')) b.addEventListener('click', () => act(`/${encodeURIComponent(r.id)}/approve`, { option: Number(b.dataset.option) }, `Option ${b.dataset.option} approved. Download it below.`));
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
      if (focusNext) { focusNext = false; $('rq-summary')?.focus(); }
    }
    return (r.status === 'drafting' && !stalled(r)) || (r.status === 'approved' && r.stage === 'publishing');
  }, 4000);
  const act = async (path, body, done) => {
    try {
      await api(path, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
      say(done);
      focusNext = true;
      await tick();
    } catch (err) { say(err.message); }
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
