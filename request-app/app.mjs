// The request app’s server side (Phase 8, D-057): requests and drafts in Cloudflare KV, drafting
// started in GitHub Actions. The route files in functions/api/ call these handlers.
// Settings on the Pages project: the KV binding REQUESTS; ACCESS_TEAM_DOMAIN and ACCESS_AUD for
// sign-in; APPROVERS; DRAFTER_SECRET; GITHUB_DISPATCH_TOKEN (Actions: write on the brand repo);
// ANTHROPIC_API_KEY for the form's drafting help, and ADMINS for the direction log (D-070).

import { validateRequest, newId, STAGES, stalled } from '../request/lib.js';
import { flyerFields, SIZES } from '../request/flyer.js';
import { HttpError, signedInEmail, isApprover, isAdmin, checkDrafter } from './access.mjs';
import { FLYER_GUIDE } from './flyer-guide.mjs';
import { structured } from '../tools/lib/claude.mjs';

export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// Runs a handler, turning HttpError into a JSON error the pages can show.
export const handle = (fn) => async (context) => {
  try { return await fn(context); } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Something went wrong on the server.' }, 500);
  }
};

function kv(env) {
  if (!env.REQUESTS) throw new HttpError(503, 'Request storage is not set up yet.');
  return env.REQUESTS;
}

const summary = (r) => ({ id: r.id, format: r.format, formatName: r.formatName, kind: r.kind || '', title: r.fields?.name || r.fields?.title || r.notes?.slice(0, 60) || r.formatName, status: r.status, stage: r.stage || '', created: r.created, updated: r.updated });

export async function getRecord(env, id) {
  if (!/^R-\d{8}-[0-9A-F]{4}$/.test(id || '')) throw new HttpError(404, 'No such request.');
  const r = await kv(env).get(`req:${id}`, 'json');
  if (!r) throw new HttpError(404, 'No such request.');
  return r;
}

export async function putRecord(env, r) {
  r.updated = new Date().toISOString();
  await kv(env).put(`req:${r.id}`, JSON.stringify(r), { metadata: summary(r) });
}

const log = (r, who, what, note = '') => r.history.push({ at: new Date().toISOString(), who, what, ...(note ? { note } : {}) });

// Marks a request as drafting and starts the workflow. If it cannot start, the request fails at
// once, so the page stops waiting and offers to try again.
async function startDraft(env, r, fetchImpl) {
  r.status = 'drafting';
  r.stage = 'queued';
  r.draftingSince = new Date().toISOString();
  await putRecord(env, r);
  const problem = await dispatchDraft(env, r.id, { fetchImpl });
  if (problem) {
    r.status = 'failed';
    delete r.stage;
    log(r, 'system', 'drafting did not start', problem);
    await putRecord(env, r);
  }
}

// Starts the drafting workflow for one request. Only the id, and the mode, leave Cloudflare:
// ‘draft’ writes the draft; ‘publish’ opens the site pull request for an approved post (D-059).
export async function dispatchDraft(env, id, { fetchImpl = fetch, mode = 'draft' } = {}) {
  if (!env.GITHUB_DISPATCH_TOKEN) return 'GITHUB_DISPATCH_TOKEN is not set';
  const res = await fetchImpl(`https://api.github.com/repos/${env.GITHUB_REPO || 'sbx-bnagle/growgood-brand'}/actions/workflows/draft-request.yml/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'growgood-request-app', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: { id, mode } }),
  });
  return res.status === 204 ? '' : `GitHub answered ${res.status}`;
}

async function formatsData(context) {
  const url = new URL('/request/formats.json', context.request.url);
  const res = context.env.ASSETS ? await context.env.ASSETS.fetch(url) : await (context.fetchImpl || fetch)(url);
  if (!res.ok) throw new HttpError(503, 'The format list is missing.');
  return res.json();
}

export async function listRequests({ request, env, fetchImpl }) {
  await signedInEmail(request, env, { fetchImpl });
  const out = [];
  let cursor;
  do {
    const page = await kv(env).list({ prefix: 'req:', cursor });
    out.push(...page.keys.map((k) => k.metadata).filter(Boolean));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return json({ requests: out.sort((a, b) => (b.created || '').localeCompare(a.created || '')) });
}

export async function createRequest(context) {
  const { request, env, fetchImpl } = context;
  const email = await signedInEmail(request, env, { fetchImpl });
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, 'The request was not readable.'); }
  const v = validateRequest(body, await formatsData(context));
  if (!v.ok) return json({ error: v.problems.join(' '), problems: v.problems }, 400);
  const now = new Date();
  const r = { id: newId(now), ...v.request, replies: [], requester: email, created: now.toISOString(), history: [], draft: null, question: '' };
  const brief = (await formatsData(context)).formats.find((f) => f.id === r.format)?.ladder === 'brief';
  log(r, email, 'sent the request, confirming the brief (G1)');
  if (brief) {
    r.status = 'brief-a-person';
    log(r, 'system', 'a web page is briefed to Brad (LADDER-003)');
    await putRecord(env, r);
  } else {
    await startDraft(env, r, fetchImpl);
  }
  return json({ id: r.id, status: r.status }, 201);
}

export async function readRequest({ request, env, params, fetchImpl }) {
  const email = await signedInEmail(request, env, { fetchImpl });
  const r = await getRecord(env, params.id);
  return json({ ...r, canApprove: canApprove(r, email, env), isAdmin: isAdmin(email, env) });
}

// A flyer's requester approves one of its options and downloads it (D-070); an approver can too.
// Every other format waits for an approver (G2).
const canApprove = (r, email, env) => (r.kind === 'flyer' ? email === r.requester || isApprover(email, env) : isApprover(email, env));

// Review gate G2: an approver approves a draft that is ready for review. An approved journal
// post goes back to the workflow, which opens the site pull request that publishes it (D-059).
export async function approveRequest({ request, env, params, fetchImpl }) {
  const email = await signedInEmail(request, env, { fetchImpl });
  const r = await getRecord(env, params.id);
  if (!canApprove(r, email, env)) throw new HttpError(403, r.kind === 'flyer' ? 'Only the requester or an approver can approve this flyer.' : 'Only an approver can approve.');
  if (r.status !== 'review') throw new HttpError(409, 'Only a draft ready for review can be approved.');
  if (r.kind === 'flyer') {
    let n = 0;
    try { n = Number((await request.json()).option) || 0; } catch { /* empty */ }
    if (!r.draft?.options?.some((o) => o.n === n)) throw new HttpError(400, 'Choose one of the options.');
    r.status = 'approved';
    r.chosen = n;
    log(r, email, `approved option ${n} (D-070)`);
    await putRecord(env, r);
    return json({ id: r.id, status: r.status, chosen: n });
  }
  r.status = 'approved';
  log(r, email, 'approved the draft (G2)');
  if (r.draft?.kind === 'post') {
    r.stage = 'publishing';
    await putRecord(env, r);
    const problem = await dispatchDraft(env, r.id, { fetchImpl, mode: 'publish' });
    if (problem) { delete r.stage; log(r, 'system', 'the site pull request did not start', problem); }
  }
  await putRecord(env, r);
  return json({ id: r.id, status: r.status });
}

// A note back to the drafter: the reviewer’s changes, or the requester’s answer to a question.
export async function replyToRequest(context) {
  const { request, env, params, fetchImpl } = context;
  const email = await signedInEmail(request, env, { fetchImpl });
  const r = await getRecord(env, params.id);
  // A request the drafter briefed to Brad can go back to it, when its format has a template.
  const briefedByDrafter = r.status === 'brief-a-person' && (await formatsData(context)).formats.find((f) => f.id === r.format)?.ladder !== 'brief';
  if (!['review', 'needs-info', 'failed'].includes(r.status) && !stalled(r) && !briefedByDrafter) throw new HttpError(409, 'This request is not waiting on a note.');
  let body = {};
  try { body = await request.json(); } catch { /* empty */ }
  let note = String(body.note || '').trim();
  // Answers to a flyer's questions: each replaces its field, so the next draft starts from it,
  // and together they are the note the history keeps (D-070).
  if (r.status === 'needs-info' && Array.isArray(body.answers)) {
    const fields = r.kind === 'flyer' ? flyerFields(r.size === '4up' ? '4up' : 'full') : [];
    const said = [];
    for (const a of body.answers.slice(0, 8)) {
      const value = String(a?.value || '').trim().slice(0, 2000);
      if (!value) continue;
      const f = fields.find((x) => x.name === a.field);
      if (f) { r.fields = { ...r.fields, [f.name]: value }; said.push(`${f.label}: ${value}`); } else said.push(value);
    }
    note = said.join('\n');
  }
  if (!note || note.length > 2000) throw new HttpError(400, 'Write a note of up to 2,000 characters.');
  // A note on a flyer's options is a direction: it asks for three more, and goes in the log an
  // admin reads for trends in what the rules get wrong (D-070).
  const direction = r.kind === 'flyer' && r.status === 'review';
  const from = r.status === 'needs-info' ? 'requester' : direction ? 'direction' : 'reviewer';
  const at = new Date().toISOString();
  // An answer keeps its question, so the log and the next draft read them as a pair.
  r.replies.push({ from, note, at, ...(from === 'requester' && r.question ? { question: r.question } : {}) });
  log(r, email, from === 'requester' ? 'answered the question' : direction ? 'asked for new options' : r.status === 'review' ? 'sent the draft back' : 'asked for another try', note);
  if (direction) {
    const entry = { at, id: r.id, format: r.format, formatName: r.formatName, title: r.fields?.title || '', spot: r.spot || '', ...(r.spots ? { spots: r.spots } : {}), note, by: email, round: r.replies.filter((x) => x.from === 'direction').length, shown: (r.draft?.options || []).map((o) => o.label), reviewed: false };
    await kv(env).put(`dir:${at}:${r.id}`, JSON.stringify(entry), { metadata: { at, format: r.format, reviewed: false } });
  }
  r.question = '';
  r.asks = [];
  await startDraft(env, r, fetchImpl);
  return json({ id: r.id, status: r.status });
}

export async function readFile({ request, env, params, fetchImpl }) {
  await signedInEmail(request, env, { fetchImpl });
  const r = await getRecord(env, params.id);
  const file = r.draft?.files?.find((f) => f.name === params.name);
  if (!file) throw new HttpError(404, 'No such file.');
  const body = await kv(env).get(`file:${r.id}:${file.name}`, 'arrayBuffer');
  if (!body) throw new HttpError(404, 'No such file.');
  const disposition = new URL(request.url).searchParams.has('download') ? 'attachment' : 'inline';
  return new Response(body, { headers: { 'Content-Type': file.type, 'Content-Disposition': `${disposition}; filename="${r.id}-${file.name}"`, 'Cache-Control': 'private, no-store' } });
}

// The drafter reads the brief (never the requester’s email) and posts its draft back.
export async function drafterRead({ request, env, params }) {
  checkDrafter(request, env);
  const r = await getRecord(env, params.id);
  const draft = r.draft ? { ...r.draft, files: undefined } : null;
  return json({ id: r.id, format: r.format, formatName: r.formatName, kind: r.kind || '', size: r.size || '', spot: r.spot || '', ...(r.spots ? { spots: r.spots } : {}), fields: r.fields, image: r.image || '', colors: r.colors || '', position: r.position || '', shape: r.shape || '', crop: r.crop, post: r.post, story: r.story, banner: r.banner === true, notes: r.notes, replies: r.replies, status: r.status, draft });
}

const DRAFT_STATUSES = new Set(['review', 'needs-info', 'brief-a-person', 'failed']);

export async function drafterWrite({ request, env, params }) {
  checkDrafter(request, env);
  const r = await getRecord(env, params.id);
  const body = await request.json();
  // A progress report: the step the drafter is on. No history line; the page shows it live.
  // The site pull request for an approved post, or why it could not be opened (D-059).
  if ((body.pr || body.publishError) && !body.status) {
    if (r.status !== 'approved' || r.draft?.kind !== 'post') throw new HttpError(409, 'Only an approved post gets a pull request.');
    delete r.stage;
    if (body.pr) {
      const pr = { url: String(body.pr.url || ''), number: Number(body.pr.number) || 0, path: String(body.pr.path || '') };
      if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(pr.url)) throw new HttpError(400, 'Bad pull request address.');
      r.draft.pr = pr;
      log(r, 'drafter', `opened site pull request #${pr.number}; merging it publishes the post (G3)`);
    } else {
      log(r, 'drafter', 'could not open the site pull request', String(body.publishError));
    }
    await putRecord(env, r);
    return json({ id: r.id, status: r.status });
  }
  if (body.stage && !body.status) {
    if (!STAGES[body.stage]) throw new HttpError(400, 'Unknown stage.');
    if (r.status !== 'drafting' && !(r.status === 'approved' && body.stage === 'publishing')) throw new HttpError(409, 'This request is not being drafted.');
    r.stage = body.stage;
    await putRecord(env, r);
    return json({ id: r.id, stage: r.stage });
  }
  if (!DRAFT_STATUSES.has(body.status)) throw new HttpError(400, 'Unknown status.');
  const files = [];
  for (const f of body.draft?.files || []) {
    if (!/^[\w.-]+\.(pdf|png)$/.test(f.name)) throw new HttpError(400, `Bad file name ${f.name}.`);
    const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
    await kv(env).put(`file:${r.id}:${f.name}`, bytes, { metadata: { type: f.type } });
    files.push({ name: f.name, type: f.type, size: bytes.length });
  }
  r.status = body.status;
  delete r.stage;
  r.question = body.status === 'needs-info' ? String(body.question || '') : '';
  // A question's parts, for the page to ask as choices: the field, the likely answers, and
  // whether the requester may write their own.
  r.asks = body.status === 'needs-info' && Array.isArray(body.asks) ? body.asks.slice(0, 8).map((a) => ({ field: String(a?.field || ''), msg: String(a?.msg || '').slice(0, 1000), choices: (Array.isArray(a?.choices) ? a.choices : []).slice(0, 3).map((c) => String(c).slice(0, 500)), other: a?.other !== false })).filter((a) => a.msg) : [];
  r.draft = body.draft ? { ...body.draft, files, at: new Date().toISOString() } : null;
  log(r, 'drafter', { review: 'drafted it; ready for review', 'needs-info': 'asked a question (LADDER-004)', 'brief-a-person': 'briefed Brad (LADDER-003)', failed: 'could not draft it' }[r.status], r.status === 'needs-info' ? r.question : body.message || '');
  await putRecord(env, r);
  return json({ id: r.id, status: r.status });
}

// ---- drafting help in the form (D-070) -------------------------------------------------------
// One Claude call per use, from the signed-in form: draft a flyer's fields from a description,
// or check one field and suggest it in house style. Only the text the requester typed is sent.

const ASSIST_RULES = `You help someone at Grow Good Gardens fill in a request for a flyer. The brand files below are the rules, the voice rules included. Use only facts the requester gives (CLAIM-001, CLAIM-002): never add a date, time, place, price, name, number or promise they did not write. Write to the requester in plain words, with no rule IDs and no asset numbers.



${FLYER_GUIDE}`;

// What drafting is for: the requester's notes are raw material, and the draft is the flyer's
// text, written from them in the house voice, with each fact in its own field (D-070).
const DRAFT_STEPS = (kind) => `Draft the fields for ${kind} from the requester's notes. The notes are raw material, not copy. Write the flyer's text from them, in the house voice, so someone passing it on a wall understands what the event is and why to come. Fit each field to its limit.

- Title: the event's name, as short as it can be (VOICE-010), such as ‘Seed swap’, not a sentence about it. Use a name the notes give; otherwise name it plainly by what it is.
- One-line summary: what it is, in one plain phrase with no period (FLY-003). It adds to the title; it does not repeat it.
- Description: two to four sentences on what people will do, who it is for and what to bring, then one sentence on why it is worth coming, stated as a fact (VOICE-010). Second person, few adjectives, neighborly, no exclamation marks (VOICE-001, VOICE-004, VOICE-009, MECH-012).
- Each fact goes in one field only: the place in Place, the date and time in Date and time, the cost in Cost, practical details such as parking or what is provided in Note. The description does not repeat the title, the place or the date.
- You may say what an event of that kind involves when the notes name the kind: at a seed swap, people bring seeds and take others home. Never add a fact the notes don't give: no date, time, address, price, name, number, quantity, food or promise. Leave a field empty rather than guess.
- Questions: one short question for each fact the flyer needs and the notes don't give, such as the date and time, the street address or the cost.

How this works, as an example of the approach and not of wording to reuse: from ‘compost workshop at maple library saturday morning, bring a jar’, the title is ‘Compost workshop’; the summary ‘Starting and keeping a compost pile’; the description ‘See what goes in a pile, what stays out, and how to tell when it is ready. Bring a jar.’; the place ‘Maple library’; the date and time and the cost empty; and the questions ask which Saturday and what time, the library's street address, and whether it is free.`;

const lim = (size) => Object.fromEntries(flyerFields(size).map((f) => [f.name, SIZES[size][f.name]]));
const DRAFT_SCHEMA = (size) => ({
  type: 'object',
  additionalProperties: false,
  required: ['fields', 'questions'],
  properties: {
    fields: { type: 'object', additionalProperties: false, required: flyerFields(size).map((f) => f.name), properties: Object.fromEntries(flyerFields(size).map((f) => [f.name, { type: 'string', description: `${f.label}, at most ${lim(size)[f.name]} characters. ${f.hint} Empty when the description gives nothing for it.${['when', 'where'].includes(f.name) ? ' One item to a line, separated by \\n.' : ''}` }])) },
    questions: { type: 'array', items: { type: 'string' }, description: 'What the requester should add or confirm: a missing date, place or cost; anything vague. Short, plain questions.' },
  },
});
// The review: spelling only, and text that cannot be read. House style is the rules' job, made
// when the flyer is set; the requester is told only of a misspelling or of text that makes no
// sense (D-070).
const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['fixes', 'unclear'],
  properties: {
    fixes: { type: 'array', description: 'Misspelled words only, each with its correction. Leave names of people, places and plants as written unless plainly a typo.', items: { type: 'object', additionalProperties: false, required: ['field', 'from', 'to'], properties: { field: { type: 'string' }, from: { type: 'string', description: 'The misspelled word, exactly as written.' }, to: { type: 'string' } } } },
    unclear: { type: 'array', description: 'Only fields whose text cannot be understood even after spelling fixes, such as random letters. Not short or plain text.', items: { type: 'object', additionalProperties: false, required: ['field', 'msg'], properties: { field: { type: 'string' }, msg: { type: 'string', description: 'One short, plain sentence to the requester.' } } } },
  },
};

async function claudeClient(context) {
  if (context.client) return context.client;
  if (!context.env.ANTHROPIC_API_KEY) throw new HttpError(503, 'Drafting help is not set up yet.');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return new Anthropic({ apiKey: context.env.ANTHROPIC_API_KEY });
}

export async function assist(context) {
  const { request, env, fetchImpl } = context;
  await signedInEmail(request, env, { fetchImpl });
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, 'The request was not readable.'); }
  const size = body.size === '4up' ? '4up' : 'full';
  const fields = Object.fromEntries(flyerFields(size).map((f) => [f.name, String(body.fields?.[f.name] || '').slice(0, 2000)]));
  const today = new Date().toISOString().slice(0, 10);
  const client = await claudeClient(context);
  const kind = size === 'full' ? 'a full flyer' : 'a quarter flyer (no description)';
  if (body.mode === 'draft') {
    const prompt = String(body.prompt || '').trim();
    if (!prompt || prompt.length > 4000) throw new HttpError(400, 'Describe the event in up to 4,000 characters.');
    const r = await structured({ system: ASSIST_RULES, user: `Today is ${today}.\n\n${DRAFT_STEPS(kind)}\n\n<description>\n${prompt}\n</description>`, schema: DRAFT_SCHEMA(size), client, effort: 'medium', maxTokens: 8000 });
    if (!r.ok) throw new HttpError(502, `The draft did not come back: ${r.reason}.`);
    return json(r.data);
  }
  if (body.mode === 'review') {
    // One field (on leaving it) or every field (before the flyers are made).
    const only = body.field ? [String(body.field)] : Object.keys(fields);
    const text = only.filter((k) => fields[k] && k !== 'when').map((k) => `${k}: ${fields[k]}`).join('\n');
    if (!text) return json({ fixes: [], unclear: [] });
    const r = await structured({ system: ASSIST_RULES, user: `Check the spelling of these fields of ${kind}, and say which, if any, cannot be understood.\n\n<fields>\n${text}\n</fields>`, schema: REVIEW_SCHEMA, client, effort: 'low', maxTokens: 4000 });
    if (!r.ok) throw new HttpError(502, `The review did not come back: ${r.reason}.`);
    // Only fixes to words that are there, in fields that were sent.
    const fixes = r.data.fixes.filter((x) => only.includes(x.field) && x.from && x.from !== x.to && String(fields[x.field]).includes(x.from));
    return json({ fixes, unclear: r.data.unclear.filter((x) => only.includes(x.field)) });
  }
  throw new HttpError(400, 'Unknown mode.');
}

// ---- the direction log (D-070) ----------------------------------------------------------------

async function directionEntries(env) {
  const out = [];
  let cursor;
  do {
    const page = await kv(env).list({ prefix: 'dir:', cursor });
    for (const k of page.keys) { const v = await kv(env).get(k.name, 'json'); if (v) out.push({ key: k.name, ...v }); }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export async function listDirections({ request, env, fetchImpl }) {
  const email = await signedInEmail(request, env, { fetchImpl });
  if (!isAdmin(email, env)) throw new HttpError(403, 'Only an admin can read the direction log.');
  const refinements = [];
  const page = await kv(env).list({ prefix: 'refine:' });
  for (const k of page.keys) { const v = await kv(env).get(k.name, 'json'); if (v) refinements.push(v); }
  return json({ entries: await directionEntries(env), refinements: refinements.sort((a, b) => b.at.localeCompare(a.at)) });
}

// Marks entries reviewed, or asks for a refinement to the rules from a set of them.
export async function updateDirections({ request, env, fetchImpl }) {
  const email = await signedInEmail(request, env, { fetchImpl });
  if (!isAdmin(email, env)) throw new HttpError(403, 'Only an admin can change the direction log.');
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, 'The request was not readable.'); }
  const keys = (Array.isArray(body.keys) ? body.keys : []).filter((k) => /^dir:[\d\-T:.Z]+:R-\d{8}-[0-9A-F]{4}$/.test(k));
  if (!keys.length) throw new HttpError(400, 'Choose at least one entry.');
  const at = new Date().toISOString();
  if (body.action === 'refine') {
    const note = String(body.note || '').trim();
    if (!note || note.length > 2000) throw new HttpError(400, 'Write the refinement in up to 2,000 characters.');
    await kv(env).put(`refine:${at}`, JSON.stringify({ at, by: email, note, entries: keys }));
  } else if (body.action !== 'reviewed') throw new HttpError(400, 'Unknown action.');
  for (const key of keys) {
    const v = await kv(env).get(key, 'json');
    if (!v) continue;
    v.reviewed = true;
    v.reviewedAt = at;
    if (body.action === 'refine') v.refinement = at;
    await kv(env).put(key, JSON.stringify(v), { metadata: { at: v.at, format: v.format, reviewed: true } });
  }
  return json({ ok: true });
}

