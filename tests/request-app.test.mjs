// The request app (Phase 8, D-057): the shared rules, sign-in tokens, the API on an in-memory
// store, and the drafter with stand-ins for Claude, the renderer and the judge.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fieldsFor, outputsFor, picturesFor, validateRequest, briefText, newId, takesImage, stalled, readable } from '../request/lib.js';
import { clampCrop, resolution } from '../request/crop.js';
import { PAIRS, SHAPES, POSITIONS, areaFor, designs, designText, socialHtml } from '../request/social.js';
import { signedInEmail, HttpError } from '../request-app/access.mjs';
import * as app from '../request-app/app.mjs';
import { loadData, draftRequest, draftSchema, partsFor, templateText } from '../tools/draft-request.mjs';

const DATA = loadData();
const fmt = (id) => DATA.formats.find((f) => f.id === id);
const TEAM = 'growgood.cloudflareaccess.com';
const AUD = 'aud-tag';

test('each format asks for its template’s request fields', () => {
  assert.deepEqual(fieldsFor(fmt('postcard'), DATA.contracts).map((f) => `${f.name}${f.required ? '*' : ''}`), ['name*', 'what*', 'when*', 'where*', 'cost*']);
  for (const id of ['social-feed', 'social-story', 'social-cover']) assert.deepEqual(fieldsFor(fmt(id), DATA.contracts).map((f) => f.name), ['name', 'what', 'when', 'where', 'cost'], `${id}: no button label (D-076)`);
  assert.deepEqual(fieldsFor(fmt('web-page'), DATA.contracts), []);
  assert.match(newId(new Date('2026-11-17T12:00:00Z'), () => 0.5), /^R-20261117-8000$/);
});

test('a request needs its required fields, notes for a web page, and the G1 confirmation', () => {
  const v = validateRequest({ format: 'postcard', fields: { name: 'Seed swap' } }, DATA);
  assert.deepEqual(v.problems, ['What it is is needed.', 'When is needed.', 'Where is needed.', 'Cost is needed.', 'Confirm the brief before sending it.']);
  assert.deepEqual(validateRequest({ format: 'web-page', confirmed: true }, DATA).problems, ['Describe the page you need.']);
  const ok = validateRequest({ format: 'postcard', confirmed: true, fields: { name: ' Seed swap ', what: 'Swap seeds', when: 'sat mar 6 10am', where: 'Library', cost: 'Free', href: 'x' } }, DATA);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.request.fields, { name: 'Seed swap', what: 'Swap seeds', when: 'sat mar 6 10am', where: 'Library', cost: 'Free' });
  assert.equal(briefText({ ...ok.request, replies: [{ from: 'reviewer', note: 'Shorter.' }] }), 'Format: Postcards\nEvent name: Seed swap\nWhat it is: Swap seeds\nWhen: sat mar 6 10am\nWhere: Library\nCost: Free\nReviewer added: Shorter.');
  assert.equal(briefText({ formatName: 'Flyer', fields: {}, replies: [{ from: 'requester', question: 'Which branch?', note: 'Rogers Park' }] }), 'Format: Flyer\nDrafter asked: Which branch?\nRequester answered: Rogers Park');
});

test('an approved image can be chosen for a format with art, and is read back with its alt text', () => {
  assert.ok(DATA.assets.length > 0 && DATA.assets.every((a) => a.type !== 'logo'));
  assert.equal(takesImage(fmt('postcard')), true);
  assert.equal(takesImage(fmt('web-page')), false);
  const base = { format: 'postcard', confirmed: true, fields: { name: 'A', what: 'B', when: 'C', where: 'D', cost: 'E' } };
  const bee = validateRequest({ ...base, image: 'A-0001' }, DATA);
  assert.equal(bee.request.image, 'A-0001');
  assert.match(briefText(bee.request, DATA.assets), /^Image: Hand-drawn bee/m);
  assert.deepEqual(validateRequest({ ...base, image: 'A-9999' }, DATA).problems, ['Choose an image from the approved list.']);
  const logos = parseYaml(readFileSync('_data/assets.yml', 'utf8')).items.filter((a) => a.type === 'logo');
  assert.ok(logos.length > 0);
  for (const logo of logos) assert.deepEqual(validateRequest({ ...base, image: logo.id }, DATA).problems, ['Choose an image from the approved list.'], 'a logo is not offered as art');
  assert.equal(validateRequest(base, DATA).request.image, undefined);
});

test('social media images: a title, optional details, one picture, and a banner when asked (D-077)', () => {
  const f = fmt('social');
  assert.deepEqual(DATA.formats.filter((x) => x.menu !== false && /^social/.test(x.id)).map((x) => x.id), ['social'], 'one entry on the menu');
  assert.deepEqual(fieldsFor(f, DATA.contracts).map((x) => [x.name, x.required, x.limit]), [['title', true, 60], ['details', false, 160]]);
  assert.ok(picturesFor(f, DATA.assets).every((a) => ['photo', 'illustration'].includes(a.type)));
  const base = { format: 'social', confirmed: true, fields: { title: 'Seed swap' } };
  const plain = validateRequest(base, DATA);
  assert.equal(plain.ok, true, plain.problems.join(' '));
  assert.deepEqual([plain.request.image, plain.request.shape, plain.request.spot, plain.request.banner], ['', undefined, '', false]);
  assert.deepEqual(outputsFor(f, plain.request).map((o) => o.name), ['post', 'story']);
  assert.equal(briefText(plain.request, DATA.assets), 'Format: Social media images\nTitle: Seed swap\nPicture: the logo\nDesign: Bright green on dark green, text at the top\nImages: post, story');

  const cut = validateRequest({ ...base, fields: { title: 'Seed swap', details: 'Saturday, March 6\nThe library' }, image: 'A-0021', colors: 'purple-middle', position: 'bottom', shape: 'stack', spot: 'oak', banner: true }, DATA).request;
  assert.deepEqual([cut.colors, cut.position, cut.shape, cut.spot], ['purple-middle', 'bottom', 'stack', ''], 'an image leaves no room for a spot');
  assert.match(briefText(cut, DATA.assets), /\nPicture: Leah Fagan.*\nDesign: Pale purple on purple, text at the bottom, stack shape, image at 100%\nImages: post, story, Facebook event banner$/);
  const [post, story, banner] = outputsFor(f, cut);
  assert.deepEqual(partsFor(post, cut.fields, DATA.contracts, cut.image, cut)[0].params, { title: 'Seed swap', size: 'post', colors: 'purple-middle', position: 'bottom', image: 'A-0021', shape: 'stack', crop: '0.5 0.5 1', logo: true });
  assert.equal(partsFor(story, cut.fields, DATA.contracts, cut.image, cut)[0].params.logo, true);
  assert.equal(partsFor(banner, cut.fields, DATA.contracts, cut.image, cut)[0].params.logo, undefined, 'no logo on an event banner (D-078)');
  assert.equal(partsFor(post, { title: 'A' }, DATA.contracts, '', {})[0].params.logo, undefined, 'the logo is not repeated');
  assert.equal(partsFor(story, cut.fields, DATA.contracts, cut.image, cut)[0].params.details, 'Saturday, March 6\nThe library');
  assert.equal(partsFor(banner, cut.fields, DATA.contracts, cut.image, cut)[0].params.details, undefined, 'only a story shows the details');
  assert.deepEqual(partsFor(post, { title: 'A' }, DATA.contracts, '', { spot: 'aster' })[0].params, { title: 'A', size: 'post', colors: PAIRS[0].name, position: 'top', spot: 'A-0023', logo: true });
  assert.deepEqual([story, banner].map((o) => partsFor(o, cut.fields, DATA.contracts, cut.image, cut)[0].params).map((x) => [x.size, x.colors, x.position, x.shape]), [['story', 'purple-middle', undefined, 'stack'], ['banner', 'purple-middle', undefined, 'stack']], 'the set shares its colors and shape; only a post’s text moves (D-082)');

  // The requester ticks which images to make (D-079).
  const only = (o) => validateRequest({ ...base, fields: { title: 'Seed swap', details: 'Saturday' }, ...o }, DATA);
  assert.deepEqual(outputsFor(f, only({ story: false }).request).map((o) => o.name), ['post']);
  assert.equal(only({ story: false }).request.fields.details, undefined, 'details go only with a story');
  assert.deepEqual(outputsFor(f, only({ post: false }).request).map((o) => o.name), ['story']);
  assert.match(briefText(only({ post: false }).request, DATA.assets), /\nImages: story$/);
  assert.deepEqual(outputsFor(f, only({ post: false, story: false, banner: true }).request).map((o) => o.name), ['event-banner']);
  assert.deepEqual(only({ post: false, story: false }).problems, ['Choose at least one image to make.']);
  assert.deepEqual(outputsFor(f, { banner: true }).map((o) => o.name), ['post', 'story', 'event-banner'], 'an older request keeps its images');

  const spot = validateRequest({ ...base, shape: 'wave', spot: 'aster' }, DATA).request;
  assert.deepEqual([spot.shape, spot.spot], [undefined, 'aster'], 'no shape without an image');
  assert.deepEqual(validateRequest({ ...base, image: 'A-0023' }, DATA).problems, ['Choose an image from the approved list.'], 'a spot is not a photo');
  for (const bad of [{ colors: 'x' }, { position: 'x' }, { image: 'A-0021', shape: 'x' }]) assert.deepEqual(validateRequest({ ...base, ...bad }, DATA).problems, ['Choose a design from those shown.']);
  assert.deepEqual(validateRequest({ ...base, fields: { title: 'x'.repeat(61) } }, DATA).problems, ['Title is 61 characters; the most is 60.']);
});

test('an image is placed inside its shape, never leaves a gap, and says when it is too small (D-080)', () => {
  const square = { width: 1600, height: 1600 };
  const wide = { width: 840, height: 560 };
  const shape = { width: 600, height: 600 };
  assert.deepEqual(clampCrop(undefined, square, shape), { x: 0.5, y: 0.5, zoom: 1 });
  assert.deepEqual(clampCrop({ x: 0, y: 1, zoom: 0.2 }, square, shape), { x: 0.5, y: 0.5, zoom: 1 }, 'at size 1 a square has no room to move');
  assert.deepEqual(clampCrop({ x: 0, y: 1, zoom: 2 }, square, shape), { x: 0.25, y: 0.75, zoom: 2 });
  assert.deepEqual(clampCrop({ x: 0, y: 0, zoom: 1 }, wide, shape), { x: 0.333, y: 0.5, zoom: 1 }, 'a wide image slides across');
  assert.equal(clampCrop({ x: 'x', y: null, zoom: 99 }, square, shape).zoom, 4);

  const outputs = fmt('social').outputs;
  assert.ok(outputs.every((o) => o.room), 'every image says how much room its picture has');
  assert.equal(resolution(square, shape, 1, outputs).low, false);
  const r = resolution(square, shape, 2, outputs);
  assert.deepEqual([r.low, r.label, Number(r.times.toFixed(2)), Number(r.sharpTo.toFixed(2))], [true, 'Post', 1.2, 1.67]);
  assert.ok(resolution(wide, shape, 1, outputs).sharpTo < 1, 'too small at any size');
  assert.equal(resolution(square, shape, 1.8, outputs.filter((o) => o.name === 'event-banner')).low, false, 'only the images asked for count');

  const sent = validateRequest({ format: 'social', confirmed: true, fields: { title: 'A' }, image: 'A-0020', shape: 'pebble', crop: { x: 0.1, y: 0.4, zoom: 1.5 } }, DATA).request;
  assert.equal(sent.crop.zoom, 1.5);
  assert.ok(sent.crop.x > 0.1, 'held inside the shape');
  const params = partsFor(outputsFor(fmt('social'), sent)[0], sent.fields, DATA.contracts, sent.image, sent)[0].params;
  assert.deepEqual([params.shape, params.crop], ['pebble', `${sent.crop.x} ${sent.crop.y} 1.5`]);
  assert.equal(validateRequest({ format: 'social', confirmed: true, fields: { title: 'A' }, spot: 'oak', crop: { x: 0, y: 0, zoom: 2 } }, DATA).request.crop, undefined, 'no image, no place');
});

test('the designs offered match the tokens, the contract and the shape files (D-082)', () => {
  const tokens = JSON.parse(readFileSync('tokens/pairs.json', 'utf8'));
  const names = Object.keys(tokens.pair).filter((k) => !k.startsWith('$')).sort();
  assert.deepEqual(PAIRS.map((p) => p.name).sort(), names);
  const values = (n) => DATA.contracts['social-image'].params.find((p) => p.name === n).values;
  assert.deepEqual([...values('colors')].sort(), names);
  assert.deepEqual(values('position'), POSITIONS);
  assert.deepEqual(values('shape'), SHAPES.map((s) => s.name));
  for (const s of SHAPES) for (const lines of [1, 2, 3]) {
    const { width, height } = areaFor(lines);
    const file = `assets/shapes/${s.name}-${height}.svg`;
    assert.ok(existsSync(file), file);
    assert.match(readFileSync(file, 'utf8'), new RegExp(`viewBox="0 0 ${width} ${height}"`));
  }
  assert.deepEqual([1, 2, 3].map((n) => areaFor(n).height), [990, 890, 790]);

  const family = (d) => d.colors.split('-')[0];
  for (const shapes of [false, true]) for (const start of [0, 5, 17]) {
    const all = designs({ start, shapes });
    assert.equal(new Set(all.map(designText)).size, all.length, 'no design twice');
    for (let i = 0; i < all.length; i += 3) { const three = all.slice(i, i + 3).map(family); assert.equal(new Set(three).size, three.length, `three color families at ${i}`); }
  }
  const keep = { colors: 'gold-light', position: 'bottom', shape: 'wave' };
  assert.deepEqual(designs({ shapes: true, keep })[0], keep, 'a chosen design stays, first');

  // The form’s preview and the template draw the same parts.
  const include = readFileSync('_includes/gg/social-image.html', 'utf8');
  const html = ['A-0021', ''].map((image) => socialHtml({ size: 'post', title: 'A', colors: PAIRS[0].name, position: 'top', shape: 'step', photo: DATA.assets.find((a) => a.id === image), spot: null, logos: { circle: { url: '/c.svg', width: 1, height: 1 }, line: { url: '/l.svg', width: 1, height: 1 } } })).join('');
  for (const c of new Set(html.match(/gg-social-image__[a-z]+/g))) assert.ok(include.includes(c), `${c} is in the template`);
});

test('a draft stalls after 25 minutes', () => {
  const now = Date.parse('2026-11-19T12:00:00Z');
  assert.equal(stalled({ status: 'drafting', draftingSince: '2026-11-19T11:40:00Z' }, now), false);
  assert.equal(stalled({ status: 'drafting', draftingSince: '2026-11-19T11:30:00Z' }, now), true);
  assert.equal(stalled({ status: 'review', draftingSince: '2026-11-19T10:00:00Z' }, now), false);
});

// A signing key and Access’s published certs, as Cloudflare would serve them.
const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' };
const b64 = (s) => Buffer.from(s).toString('base64url');
async function token(claims = {}) {
  const h = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
  const p = b64(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], email: 'Leah@Example.org', exp: Math.floor(Date.now() / 1000) + 600, ...claims }));
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${h}.${p}`))).toString('base64url');
  return `${h}.${p}.${sig}`;
}
const certsFetch = async (url) => (url === `https://${TEAM}/cdn-cgi/access/certs` ? Response.json({ keys: [jwk] }) : new Response('', { status: 404 }));
const ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };

test('sign-in tokens are checked against Access’s keys, audience and expiry', async () => {
  const req = async (t) => new Request('https://x/api/requests', { headers: { 'Cf-Access-Jwt-Assertion': await t } });
  assert.equal(await signedInEmail(await req(token()), ENV, { fetchImpl: certsFetch }), 'leah@example.org');
  const status = async (t, env = ENV) => { try { await signedInEmail(await req(t), env, { fetchImpl: certsFetch }); return 200; } catch (e) { assert.ok(e instanceof HttpError); return e.status; } };
  assert.equal(await status(token({ aud: ['other'] })), 401);
  assert.equal(await status(token({ exp: 1 })), 401);
  assert.equal(await status(token().then((t) => `${t.slice(0, -4)}AAAA`)), 401);
  assert.equal(await status(Promise.resolve('')), 401);
  assert.equal(await status(token(), {}), 503);
});

const memoryKV = () => {
  const m = new Map();
  return {
    m,
    async get(k, type) { const v = m.get(k); if (!v) return null; return type === 'json' ? JSON.parse(v.value) : v.value; },
    async put(k, value, opts = {}) { m.set(k, { value, metadata: opts.metadata }); },
    async list({ prefix }) { return { keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, v]) => ({ name, metadata: v.metadata })), list_complete: true }; },
  };
};

test('the API: send, list, draft, approve, download, and reply', async () => {
  const dispatched = [];
  const fetchImpl = async (url, opts) => {
    if (String(url).includes('/actions/workflows/draft-request.yml/dispatches')) { dispatched.push(JSON.parse(opts.body).inputs.id); return new Response(null, { status: 204 }); }
    return certsFetch(String(url));
  };
  const env = { ...ENV, REQUESTS: memoryKV(), APPROVERS: 'leah@example.org', DRAFTER_SECRET: 's3cret', GITHUB_DISPATCH_TOKEN: 't', ASSETS: { fetch: async () => Response.json({ formats: DATA.formats, contracts: DATA.contracts, assets: DATA.assets }) } };
  const as = async (email) => ({ 'Cf-Access-Jwt-Assertion': await token({ email }) });
  const call = async (fn, { method = 'GET', path = '/api/requests', body, headers, params = {} } = {}) => {
    headers ??= await as('brad@example.org');
    const res = await fn({ request: new Request(`https://playbook.test${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }), env, params, fetchImpl });
    return { status: res.status, body: res.headers.get('Content-Type')?.startsWith('application/json') ? await res.json() : await res.arrayBuffer() };
  };
  const h = (fn) => app.handle(fn);

  const bad = await call(h(app.createRequest), { method: 'POST', body: { format: 'postcard', fields: {} } });
  assert.equal(bad.status, 400);
  const made = await call(h(app.createRequest), { method: 'POST', body: { format: 'postcard', confirmed: true, fields: { name: 'Seed swap', what: 'Swap seeds', when: 'Sat Mar 6, 10am', where: 'Library', cost: 'Free' } } });
  assert.equal(made.status, 201);
  const id = made.body.id;
  assert.deepEqual(dispatched, [id], 'only the id goes to GitHub');
  assert.deepEqual((await call(h(app.listRequests))).body.requests.map((r) => [r.id, r.title, r.status]), [[id, 'Seed swap', 'drafting']]);

  const drafter = { Authorization: 'Bearer s3cret' };
  assert.equal((await call(h(app.drafterRead), { params: { id }, headers: { Authorization: 'Bearer wrong' } })).status, 401);
  const brief = (await call(h(app.drafterRead), { params: { id }, headers: drafter })).body;
  assert.equal(brief.requester, undefined, 'the drafter never sees the requester');
  assert.equal((await call(h(app.readRequest), { params: { id } })).body.stage, 'queued');
  assert.equal((await call(h(app.drafterWrite), { method: 'POST', params: { id }, headers: drafter, body: { stage: 'rendering' } })).body.stage, 'rendering');
  assert.equal((await call(h(app.listRequests))).body.requests[0].stage, 'rendering', 'the queue shows the step');
  assert.equal((await call(h(app.drafterWrite), { method: 'POST', params: { id }, headers: drafter, body: { stage: 'dancing' } })).status, 400);

  // A question, its answer, and the pair kept for the log and the next draft.
  await call(h(app.drafterWrite), { method: 'POST', params: { id }, headers: drafter, body: { status: 'needs-info', question: 'Which library branch?' } });
  assert.equal((await call(h(app.replyToRequest), { method: 'POST', params: { id }, body: { note: 'Rogers Park' } })).body.status, 'drafting');
  const asked = (await call(h(app.readRequest), { params: { id } })).body;
  assert.deepEqual(asked.replies.map((x) => [x.question, x.note]), [['Which library branch?', 'Rogers Park']]);
  assert.equal(asked.stage, 'queued');
  assert.equal(dispatched.length, 2, 'the answer starts drafting again');
  const pdf = Buffer.from('%PDF-1.7 test').toString('base64');
  assert.equal((await call(h(app.drafterWrite), { method: 'POST', params: { id }, headers: drafter, body: { status: 'review', draft: { ladder: 'make', note: '', files: [{ name: 'flyer.pdf', type: 'application/pdf', base64: pdf }], checks: {} } } })).body.status, 'review');
  assert.equal((await call(h(app.readRequest), { params: { id } })).body.stage, undefined, 'a finished draft has no step');

  assert.equal((await call(h(app.approveRequest), { method: 'POST', params: { id } })).status, 403, 'Brad is not an approver');
  const read = await call(h(app.readRequest), { params: { id }, headers: await as('leah@example.org') });
  assert.equal(read.body.canApprove, true);
  assert.equal((await call(h(app.approveRequest), { method: 'POST', params: { id }, headers: await as('leah@example.org') })).body.status, 'approved');
  const file = await call(h(app.readFile), { path: `/api/requests/${id}/files/flyer.pdf?download`, params: { id, name: 'flyer.pdf' } });
  assert.equal(Buffer.from(file.body).toString(), '%PDF-1.7 test');
  assert.equal((await call(h(app.replyToRequest), { method: 'POST', params: { id }, body: { note: 'Again' } })).status, 409, 'an approved request takes no notes');
  assert.match((await call(h(app.readRequest), { params: { id } })).body.history.map((x) => x.what).join(' | '), /sent the request, confirming the brief \(G1\) \| asked a question \(LADDER-004\) \| answered the question \| drafted it; ready for review \| approved the draft \(G2\)/);

  const web = await call(h(app.createRequest), { method: 'POST', body: { format: 'web-page', confirmed: true, notes: 'A page for the spring plant sale.' } });
  assert.equal(web.body.status, 'brief-a-person');
  assert.equal((await call(h(app.replyToRequest), { method: 'POST', params: { id: web.body.id }, body: { note: 'Please draft it' } })).status, 409, 'a web page stays with Brad');
  assert.equal(dispatched.length, 2, 'a web page is not drafted automatically');

  // A flyer the drafter briefed to Brad can be sent back to the drafter with a note.
  const flyer = await call(h(app.createRequest), { method: 'POST', body: { format: 'postcard', confirmed: true, fields: { name: 'X', what: 'Y', when: 'Z', where: 'W', cost: 'V' }, image: DATA.assets[0].id } });
  await call(h(app.drafterWrite), { method: 'POST', params: { id: flyer.body.id }, headers: drafter, body: { status: 'brief-a-person', draft: { ladder: 'brief', note: 'The template has no image slot.', files: [] } } });
  assert.equal((await call(h(app.readRequest), { params: { id: flyer.body.id } })).body.draft.note, 'The template has no image slot.');
  assert.equal((await call(h(app.replyToRequest), { method: 'POST', params: { id: flyer.body.id }, body: { note: 'The image replaces the placeholder.' } })).body.status, 'drafting');

  // A flyer's question is asked as choices; the answer replaces its field, and both go in the history.
  const askFlyer = await call(h(app.createRequest), { method: 'POST', body: { format: 'flyer', confirmed: true, spot: 'aster', fields: { title: 'Seed swap', when: 'December 7, 2026\n10am-noon' } } });
  const fid = askFlyer.body.id;
  await call(h(app.drafterWrite), { method: 'POST', params: { id: fid }, headers: drafter, body: { status: 'needs-info', question: 'Which date?', asks: [{ field: 'when', msg: 'December 07, 2026 has passed. Check the date.', choices: ['Monday, December 07, 2026\n10:00am–noon'] }] } });
  const waiting = (await call(h(app.readRequest), { params: { id: fid } })).body;
  assert.deepEqual(waiting.asks, [{ field: 'when', msg: 'December 07, 2026 has passed. Check the date.', choices: ['Monday, December 07, 2026\n10:00am–noon'], other: true }]);
  assert.equal((await call(h(app.replyToRequest), { method: 'POST', params: { id: fid }, body: { answers: [{ field: 'when', value: 'Monday, December 06, 2027\n10:00am–noon' }] } })).body.status, 'drafting');
  const answered = (await call(h(app.readRequest), { params: { id: fid } })).body;
  assert.equal(answered.fields.when, 'Monday, December 06, 2027\n10:00am–noon', 'the answer replaces the field');
  assert.deepEqual(answered.asks, []);
  assert.deepEqual(answered.history.slice(-2).map((x) => x.note), ['Which date?', 'Date and time: Monday, December 06, 2027\n10:00am–noon']);

  // When GitHub refuses to start the draft, the request fails at once instead of waiting.
  const refused = await call(h(app.createRequest), { method: 'POST', body: { format: 'postcard', confirmed: true, fields: { name: 'X', what: 'Y', when: 'Z', where: 'W', cost: 'V' } } });
  assert.equal(refused.body.status, 'drafting');
  env.GITHUB_DISPATCH_TOKEN = '';
  const failed = await call(h(app.createRequest), { method: 'POST', body: { format: 'postcard', confirmed: true, fields: { name: 'X', what: 'Y', when: 'Z', where: 'W', cost: 'V' } } });
  assert.equal(failed.body.status, 'failed');
  assert.equal((await call(h(app.readRequest), { params: { id: 'nope' } })).status, 404);
});

test('the drafter writes the fields, renders each output, checks it and posts it back', async () => {
  const out = mkdtempSync(join(tmpdir(), 'draft-test-'));
  const posted = [];
  const brief = { id: 'R-20261117-0001', format: 'postcard', formatName: 'Postcards', fields: { name: 'Seed swap', what: 'swap seeds', when: 'sat mar 6 10am', where: 'Library', cost: 'Free' }, notes: '', replies: [] };
  const fetchImpl = async (url, opts) => {
    if (opts.method === 'GET') return Response.json(brief);
    posted.push(JSON.parse(opts.body));
    return Response.json({ status: JSON.parse(opts.body).status });
  };
  const fields = { name: 'Seed swap', what: 'Swap seeds with your neighbors.', when: 'Saturday, March 6, 10:00am', where: 'The library', cost: 'Free' };
  const reply = (data) => ({ beta: { messages: { stream: () => ({ finalMessage: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify(data) }] }) }) } } });
  const rendered = [];
  const render = async ({ format, parts }) => { rendered.push([format, parts.map((p) => `${p.component}:${Object.keys(p.params).join(',')}`)]); const f = join(out, `${format}-${rendered.length}.pdf`); writeFileSync(f, '%PDF'); return { ok: true, ref: 'abc1234', files: [f], findings: [] }; };
  const judgeFn = async () => ({ skipped: 'no ANTHROPIC_API_KEY', findings: [] });

  const r = await draftRequest(brief.id, { api: 'https://playbook.test', secret: 's', fetchImpl, client: reply({ ladder: 'make', note: 'Wrote the date as NAMES-005 asks.', question: '', fields }), render, judgeFn });
  assert.equal(r.status, 'review');
  assert.deepEqual(rendered, [['postcard-sheet', ['art-placeholder:', 'wordmark:']], ['postcard-sheet', ['event-details:name,what,when,where,cost', 'wordmark:']]]);
  assert.deepEqual(posted.filter((p) => p.stage).map((p) => p.stage), ['writing', 'rendering', 'checking'], 'the page sees each step');

  rendered.length = 0;
  brief.image = 'A-0001';
  await draftRequest(brief.id, { api: 'https://playbook.test', secret: 's', fetchImpl, client: reply({ ladder: 'make', note: '', question: '', fields }), render, judgeFn });
  assert.deepEqual(rendered[0], ['postcard-sheet', ['image:id', 'wordmark:']], 'a chosen image takes the art placeholder’s place');
  assert.match(templateText(fmt('postcard'), 'A-0001', DATA.assets), /^front: image A-0001 \(Hand-drawn bee[^)]*\), chosen by the requester, wordmark\nback: event-details, wordmark$/);
  assert.equal(templateText(fmt('postcard'), '', DATA.assets), 'front: art-placeholder, wordmark\nback: event-details, wordmark');
  delete brief.image;
  const sent = posted.at(-1);
  assert.deepEqual(sent.draft.files.map((f) => [f.name, f.type]), [['front.pdf', 'application/pdf'], ['back.pdf', 'application/pdf']]);
  assert.deepEqual(sent.draft.checks.judge, { skipped: 'no ANTHROPIC_API_KEY' });
  assert.deepEqual(sent.draft.fields, fields);

  const asked = await draftRequest(brief.id, { api: 'https://playbook.test', secret: 's', fetchImpl, client: reply({ ladder: 'ask', note: '', question: 'Which library?', fields }), render, judgeFn });
  assert.equal(asked.status, 'needs-info');
  assert.equal(posted.at(-1).question, 'Which library?');
  const schema = draftSchema(fieldsFor(fmt('postcard'), DATA.contracts));
  assert.deepEqual(schema.properties.fields.required, ['name', 'what', 'when', 'where', 'cost']);
  assert.deepEqual(partsFor({ parts: ['wordmark', 'event-details'] }, { name: 'A', link: '' }, DATA.contracts), [{ component: 'wordmark', params: {} }, { component: 'event-details', params: { name: 'A' } }]);
});

// Journal posts (D-059).
import { postFile, linkFindings } from '../tools/draft-request.mjs';

test('a journal post asks for title, category, points and links, and takes an image', () => {
  const post = fmt('journal-post');
  assert.deepEqual(fieldsFor(post, DATA.contracts).map((f) => `${f.name}:${f.type}${f.required ? '*' : ''}`), ['title:text*', 'category:enum*', 'points:longtext*', 'links:longtext']);
  assert.equal(takesImage(post), true);
  const base = { format: 'journal-post', confirmed: true, fields: { title: 'Seed swap recap', category: 'events', points: 'Forty people came.' } };
  assert.equal(validateRequest(base, DATA).ok, true);
  assert.deepEqual(validateRequest({ ...base, fields: { ...base.fields, category: 'gossip' } }, DATA).problems, ['Choose a category from the list.']);
  assert.deepEqual(validateRequest({ ...base, fields: { ...base.fields, points: 'x'.repeat(4001) } }, DATA).problems, ['What it says is too long.']);
  assert.equal(readable(post, { category: 'howto', title: 'A' }).category, 'How-to');
});

test('a post file has the site’s front matter, the image with its alt text, and a safe preview', () => {
  const f = postFile({ post: { title: 'Seed swap recap', description: 'How it went.', body: 'We swapped <script>x</script> [seeds](https://example.org).' }, category: 'events', image: 'A-0001', assets: DATA.assets });
  assert.match(f.markdown, /^---\nlayout: post\ntitle: Seed swap recap\ncategory: events\ndescription: How it went.\n---\n\n!\[Hand-drawn bee[^\]]*\]\(\/assets\/library\/A-0001-spot-bee.gif\)\n\nWe swapped/);
  assert.ok(f.html.includes('&lt;script&gt;'), 'raw HTML is shown as text in the preview');
  assert.deepEqual(linkFindings('See https://a.org/x and https://b.org.', 'https://a.org/x/').map((x) => x.text), ['https://b.org']);
});

test('approving a post opens its site pull request; the drafter reports it back', async () => {
  const dispatched = [];
  const fetchImpl = async (url, opts) => {
    if (String(url).includes('/dispatches')) { dispatched.push(JSON.parse(opts.body).inputs); return new Response(null, { status: 204 }); }
    return certsFetch(String(url));
  };
  const env = { ...ENV, REQUESTS: memoryKV(), APPROVERS: 'leah@example.org', DRAFTER_SECRET: 's', GITHUB_DISPATCH_TOKEN: 't', ASSETS: { fetch: async () => Response.json({ formats: DATA.formats, contracts: DATA.contracts, assets: DATA.assets }) } };
  const call = async (fn, { method = 'GET', body, headers, params = {} } = {}) => {
    headers ??= { 'Cf-Access-Jwt-Assertion': await token({ email: 'leah@example.org' }) };
    const res = await app.handle(fn)({ request: new Request('https://playbook.test/api/requests', { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }), env, params, fetchImpl });
    return { status: res.status, body: await res.json() };
  };
  const drafter = { Authorization: 'Bearer s' };
  const id = (await call(app.createRequest, { method: 'POST', body: { format: 'journal-post', confirmed: true, fields: { title: 'Recap', category: 'events', points: 'It went well.' } } })).body.id;
  assert.deepEqual(dispatched.at(-1), { id, mode: 'draft' });
  await call(app.drafterWrite, { method: 'POST', params: { id }, headers: drafter, body: { status: 'review', draft: { kind: 'post', ladder: 'make', note: '', post: { title: 'Recap', markdown: '---\n---\n', html: '<p>x</p>' }, files: [], checks: {} } } });
  assert.equal((await call(app.drafterWrite, { method: 'POST', params: { id }, headers: drafter, body: { pr: { url: 'https://github.com/a/b/pull/1', number: 1 } } })).status, 409, 'no pull request before approval');
  assert.equal((await call(app.approveRequest, { method: 'POST', params: { id } })).body.status, 'approved');
  assert.deepEqual(dispatched.at(-1), { id, mode: 'publish' });
  assert.equal((await call(app.readRequest, { params: { id } })).body.stage, 'publishing');
  assert.equal((await call(app.drafterRead, { params: { id }, headers: drafter })).body.draft.post.title, 'Recap', 'publishing reads the approved post');
  assert.equal((await call(app.drafterWrite, { method: 'POST', params: { id }, headers: drafter, body: { pr: { url: 'javascript:alert(1)', number: 1 } } })).status, 400);
  await call(app.drafterWrite, { method: 'POST', params: { id }, headers: drafter, body: { pr: { url: 'https://github.com/sbx-bnagle/growgood/pull/42', number: 42, path: '_posts/events/2026-11-19-recap.markdown' } } });
  const r = (await call(app.readRequest, { params: { id } })).body;
  assert.equal(r.draft.pr.number, 42);
  assert.equal(r.stage, undefined);
  assert.match(r.history.at(-1).what, /opened site pull request #42; merging it publishes the post \(G3\)/);
});

test('the drafter writes a post, then publishes it as a site pull request', async () => {
  const posted = [];
  let brief = { id: 'R-20261119-00AA', format: 'journal-post', formatName: 'Journal post', fields: { title: 'recap', category: 'howto', points: 'Plant in fall.', links: 'https://example.org/fall' }, image: '', notes: '', replies: [], status: 'drafting' };
  const appFetch = async (url, opts) => {
    if (opts.method === 'GET') return Response.json(brief);
    posted.push(JSON.parse(opts.body));
    return Response.json({ ok: true });
  };
  const post = { title: 'Plant in the fall', description: 'Why fall planting works.', slug: 'plant_in_fall', body: 'Plant in fall. See [this](https://example.org/fall) and [that](https://other.org).' };
  const client = { beta: { messages: { stream: () => ({ finalMessage: async () => ({ model: 'm', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify({ ladder: 'make', note: 'Sentence case.', question: '', post }) }] }) }) } } };
  await draftRequest(brief.id, { api: 'https://p.test', secret: 's', fetchImpl: appFetch, client, judgeFn: async () => ({ skipped: 'no key', findings: [] }) });
  const sent = posted.at(-1);
  assert.equal(sent.status, 'review');
  assert.equal(sent.draft.post.folder, 'howtos', 'the how-to category lives in the howtos folder');
  assert.match(sent.draft.post.markdown, /\ncategory: howto\n/);
  assert.deepEqual(sent.draft.checks.copy.filter((c) => c.rule === 'CLAIM-001').map((c) => c.text), ['https://other.org']);
  assert.deepEqual(posted.filter((p) => p.stage).map((p) => p.stage), ['writing', 'checking']);

  // Publishing, against a stand-in GitHub that already has the branch.
  brief = { ...brief, status: 'approved', draft: sent.draft };
  const gh = [];
  const both = async (url, opts) => {
    if (!String(url).startsWith('https://api.github.com/')) return appFetch(url, opts);
    const path = String(url).replace('https://api.github.com/repos/sbx-bnagle/growgood', '');
    gh.push(`${opts.method} ${path.replace(/\?.*/, '')}`);
    if (path === '/git/ref/heads/main') return Response.json({ object: { sha: 'abc' } });
    if (path === '/git/refs') return Response.json({}, { status: 422 });
    if (path.startsWith('/git/refs/heads/')) return Response.json({}, { status: 200 });
    if (path.startsWith('/contents/')) { assert.match(Buffer.from(JSON.parse(opts.body).content, 'base64').toString(), /^---\nlayout: post/); return Response.json({}, { status: 201 }); }
    if (path.startsWith('/pulls?')) return Response.json([]);
    if (path === '/pulls') return Response.json({ html_url: 'https://github.com/sbx-bnagle/growgood/pull/7', number: 7 }, { status: 201 });
    return Response.json({}, { status: 404 });
  };
  await draftRequest(brief.id, { mode: 'publish', api: 'https://p.test', secret: 's', token: 'tok', fetchImpl: both });
  assert.deepEqual(gh, ['GET /git/ref/heads/main', 'POST /git/refs', 'PATCH /git/refs/heads/request/r-20261119-00aa', `PUT /contents/_posts/howtos/${new Date().toISOString().slice(0, 10)}-plant_in_fall.markdown`, 'GET /pulls', 'POST /pulls']);
  assert.equal(posted.at(-1).pr.number, 7);
  await draftRequest(brief.id, { mode: 'publish', api: 'https://p.test', secret: 's', token: '', fetchImpl: both });
  assert.equal(posted.at(-1).publishError, 'SITE_PR_TOKEN is not set');
});

// ---- flyers (D-070) ------------------------------------------------------------------------

test('a flyer asks for its own fields, only the title is needed, and a spot is chosen', () => {
  assert.deepEqual(fieldsFor(fmt('flyer'), DATA.contracts).map((f) => `${f.name}${f.required ? '*' : ''}`), ['title*', 'what', 'description', 'when', 'where', 'cost', 'note']);
  assert.ok(!fieldsFor(fmt('flyer-quarter'), DATA.contracts).some((f) => f.name === 'description'), 'a quarter flyer has no description');
  assert.equal(takesImage(fmt('flyer')), false, 'a flyer takes a spot, not an image');
  assert.deepEqual(validateRequest({ format: 'flyer', confirmed: true, fields: {} }, DATA).problems, ['Title is needed.', 'Choose a spot.']);
  const ok = validateRequest({ format: 'flyer', confirmed: true, fields: { title: 'Seed swap' }, spot: 'aster' }, DATA);
  assert.equal(ok.ok, true);
  assert.deepEqual(validateRequest({ format: 'flyer', confirmed: true, fields: { title: 'Seed swap' }, spot: 'aster', image: 'A-0001' }, DATA).problems, ['Choose an image from the approved list.'], 'a flyer takes no image');
  assert.deepEqual([ok.request.kind, ok.request.size, ok.request.spot, ok.request.image], ['flyer', 'full', 'aster', undefined]);
  assert.match(briefText(ok.request), /^Spot: Aster$/m);
  assert.doesNotMatch(briefText(ok.request), /A-00\d\d/, 'no asset numbers in the requester’s text');
  assert.deepEqual(validateRequest({ format: 'flyer', confirmed: true, fields: { title: 'Seed swap' }, spot: 'logo' }, DATA).problems, ['Choose a spot from the list.']);
  const long = validateRequest({ format: 'flyer-quarter', confirmed: true, fields: { title: 'x'.repeat(51) }, spot: 'aster' }, DATA);
  assert.match(long.problems[0], /51 characters; the most is 50/);
});

test('a quarter flyer takes up to four spots; a full flyer takes one', async () => {
  const { quarterCards, spotsOf, SPOTS } = await import('../request/flyer.js');
  const { cardsFor, flyerBrief } = await import('../tools/flyer/draft.mjs');
  const ask = (format, spots) => validateRequest({ format, confirmed: true, fields: { title: 'Seed swap' }, spots }, DATA);
  const four = ['aster', 'bird', 'glove', 'worm'];
  const ok = ask('flyer-quarter', four);
  assert.equal(ok.ok, true);
  assert.deepEqual([ok.request.spots, ok.request.spot], [four, 'aster']);
  assert.match(briefText(ok.request), /^Spots: Aster, Bird, Glove, Worm$/m);
  assert.match(flyerBrief(ok.request), /^Spots chosen by the requester: aster, bird, glove, worm$/m);
  assert.deepEqual(ask('flyer-quarter', [...four, 'fern']).problems, ['Choose up to 4 spots.']);
  assert.deepEqual(ask('flyer-quarter', []).problems, ['Choose a spot.']);
  assert.deepEqual(ask('flyer-quarter', ['aster', 'logo']).problems, ['Choose a spot from the list.']);
  assert.deepEqual(ask('flyer-quarter', ['aster', 'aster']).request.spots, ['aster'], 'the same spot twice counts once');
  assert.deepEqual(ask('flyer', ['aster', 'bird']).problems, ['Choose one spot.']);
  assert.deepEqual(spotsOf({ spot: 'aster' }), ['aster'], 'a request made before spots was a list');

  // Every chosen spot is on the sheet, and a repeated one changes sides.
  for (let n = 1; n <= 4; n++) {
    const names = SPOTS.slice(0, n).map((s) => s.name);
    const cards = quarterCards(names).map((c) => c.spot);
    assert.equal(cards.length, 4);
    assert.deepEqual([...new Set(cards.map((c) => c.name))].sort(), [...names].sort());
    assert.equal(new Set(cards.map((c) => `${c.name} ${c.place}`)).size, n === 1 ? 2 : 4);
    assert.equal(cards.filter((c) => c.place === 'left').length, 2);
  }
  // A draft that leaves a chosen spot out is dealt again; a direction is left alone.
  const spec = { spot: { name: 'aster', place: 'left' }, cards: [{ spot: { name: 'aster', place: 'left' } }, { spot: { name: 'aster', place: 'right' } }] };
  const dealt = cardsFor(spec, { spots: ['aster', 'bird'] });
  assert.deepEqual(dealt.map((c) => c.spot), [{ name: 'aster', place: 'left' }, { name: 'bird', place: 'right' }, { name: 'bird', place: 'left' }, { name: 'aster', place: 'right' }]);
  assert.ok(cardsFor(spec, { spots: ['aster', 'bird'], replies: [{ note: 'Only the aster.' }] }).every((c) => c.spot.name === 'aster'));
});

test('the flyer rules copy the request app reads is current', async () => {
  const { guideModule, GUIDE_OUT } = await import('../tools/build-request-guide.mjs');
  assert.equal(readFileSync(GUIDE_OUT, 'utf8'), guideModule(), 'run node tools/build-request-guide.mjs');
});

test('a flyer: the requester approves an option; a direction is logged for admins', async () => {
  const fetchImpl = async (url) => (String(url).includes('/dispatches') ? new Response(null, { status: 204 }) : certsFetch(String(url)));
  const env = { ...ENV, REQUESTS: memoryKV(), APPROVERS: 'leah@example.org', ADMINS: 'admin@example.org', DRAFTER_SECRET: 's', GITHUB_DISPATCH_TOKEN: 't', ASSETS: { fetch: async () => Response.json({ formats: DATA.formats, contracts: DATA.contracts, assets: DATA.assets }) } };
  const call = async (fn, { method = 'GET', body, email = 'pat@example.org', params = {}, headers } = {}) => {
    const res = await app.handle(fn)({ request: new Request('https://playbook.test/api/requests', { method, headers: { 'Content-Type': 'application/json', ...(headers || { 'Cf-Access-Jwt-Assertion': await token({ email }) }) }, body: body && JSON.stringify(body) }), env, params, fetchImpl });
    return { status: res.status, body: await res.json() };
  };
  const made = await call(app.createRequest, { method: 'POST', body: { format: 'flyer', confirmed: true, fields: { title: 'Seed swap' }, spot: 'aster' } });
  assert.equal(made.status, 201);
  const id = made.body.id;
  const options = [1, 2, 3].map((n) => ({ n, label: `Option ${n}`, questions: [], checks: {} }));
  await call(app.drafterWrite, { method: 'POST', params: { id }, headers: { Authorization: 'Bearer s' }, body: { status: 'review', draft: { kind: 'flyer', ladder: 'make', note: '', options, files: [] } } });
  const seen = await call(app.readRequest, { params: { id } });
  assert.equal(seen.body.canApprove, true, 'the requester can approve their own flyer');
  assert.equal((await call(app.readRequest, { params: { id }, email: 'sam@example.org' })).body.canApprove, false);

  // None of these: the note asks for three more and goes in the log.
  assert.equal((await call(app.replyToRequest, { method: 'POST', params: { id }, body: { note: 'Make the title bigger.' } })).body.status, 'drafting');
  assert.equal((await call(app.listDirections)).status, 403, 'only admins read the log');
  const log = (await call(app.listDirections, { email: 'admin@example.org' })).body;
  assert.deepEqual(log.entries.map((e) => [e.id, e.note, e.round, e.reviewed, e.shown.length]), [[id, 'Make the title bigger.', 1, false, 3]]);
  assert.equal((await call(app.listDirections, { email: 'leah@example.org' })).status, 200, 'an approver is an admin');
  const key = log.entries[0].key;
  assert.equal((await call(app.updateDirections, { method: 'POST', email: 'admin@example.org', body: { action: 'refine', keys: [key], note: 'Allow a larger title on short names.' } })).status, 200);
  const after = (await call(app.listDirections, { email: 'admin@example.org' })).body;
  assert.equal(after.entries[0].reviewed, true);
  assert.deepEqual(after.refinements.map((x) => [x.note, x.entries]), [['Allow a larger title on short names.', [key]]]);

  // The new options come back; the requester approves one.
  await call(app.drafterWrite, { method: 'POST', params: { id }, headers: { Authorization: 'Bearer s' }, body: { status: 'review', draft: { kind: 'flyer', ladder: 'make', note: '', options, files: [] } } });
  assert.equal((await call(app.approveRequest, { method: 'POST', params: { id }, email: 'sam@example.org', body: { option: 1 } })).status, 403);
  assert.equal((await call(app.approveRequest, { method: 'POST', params: { id }, body: { option: 9 } })).status, 400);
  const approved = await call(app.approveRequest, { method: 'POST', params: { id }, body: { option: 2 } });
  assert.deepEqual([approved.body.status, approved.body.chosen], ['approved', 2]);
});

test('drafting help: draft and review, and a clear answer when it is not set up', async () => {
  const env = { ...ENV, REQUESTS: memoryKV() };
  const reply = (data) => ({ beta: { messages: { stream: () => ({ finalMessage: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify(data) }] }) }) } } });
  const call = async (body, client) => {
    const res = await app.handle(app.assist)({ request: new Request('https://playbook.test/api/requests/assist', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Cf-Access-Jwt-Assertion': await token() }, body: JSON.stringify(body) }), env, params: {}, fetchImpl: certsFetch, client });
    return { status: res.status, body: await res.json() };
  };
  assert.equal((await call({ mode: 'draft', size: 'full', prompt: 'A seed swap' })).status, 503, 'no key: not set up yet');
  const fields = { title: 'Seed swap', what: '', when: '', where: '', cost: '', note: '' };
  const drafted = await call({ mode: 'draft', size: '4up', prompt: 'A seed swap' }, reply({ fields, questions: ['When is it?'] }));
  assert.deepEqual(drafted.body.questions, ['When is it?']);
  // The review: spelling fixes only to words that are there, and text that can't be read.
  const reviewed = await call({ mode: 'review', size: 'full', fields: { title: 'Seed swpa', what: 'qzx vbn' } }, reply({ fixes: [{ field: 'title', from: 'swpa', to: 'swap' }, { field: 'title', from: 'absent', to: 'x' }, { field: 'cost', from: 'Free', to: 'free' }], unclear: [{ field: 'what', msg: 'This doesn’t read as words.' }] }));
  assert.deepEqual(reviewed.body.fixes, [{ field: 'title', from: 'swpa', to: 'swap' }]);
  assert.equal(reviewed.body.unclear.length, 1);
  assert.deepEqual((await call({ mode: 'review', size: 'full', fields: {} }, reply({}))).body, { fixes: [], unclear: [] });
  assert.equal((await call({ mode: 'check', size: 'full', fields: {} }, reply({}))).status, 400);
});

test('the drafter makes three flyer options, fixing errors before it posts them', async () => {
  const { draftFlyerOptions } = await import('../tools/flyer/draft.mjs');
  const spec = (place) => ({ format: 'full', title: ['Seed swap'], what: [], description: '', when: [], where: [], cost: '', note: '', spot: { name: 'aster', place }, cards: [], questions: [] });
  const answers = [
    { ask: '', options: [{ label: 'Spot on the right', spec: spec('right') }, { label: 'Spot on the left', spec: spec('left') }, { label: 'Too long', spec: { ...spec('right'), title: ['x'.repeat(60)] } }] },
    { ask: '', options: [{ label: 'Spot on the right', spec: spec('right') }, { label: 'Spot on the left', spec: spec('left') }, { label: 'Title broken later', spec: spec('right') }] },
  ];
  const prompts = [];
  const client = { beta: { messages: { stream: (p) => { prompts.push(p.messages[0].content); return { finalMessage: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify(answers[prompts.length - 1]) }] }) }; } } } };
  const render = async (items, dir) => items.map(({ name, spec: s }) => {
    writeFileSync(join(dir, `${name}.pdf`), '%PDF');
    writeFileSync(join(dir, `${name}.png`), 'png');
    return { name, report: { errors: s.title[0].length > 50 ? ['title runs over (FLY-002)'] : [], warnings: [], questions: [] } };
  });
  const brief = { fields: { title: 'Seed swap' }, size: 'full', spot: 'aster', replies: [{ from: 'direction', note: 'Try the spot on the left.' }] };
  const r = await draftFlyerOptions({ brief, client, render });
  assert.equal(r.status, 'review');
  assert.deepEqual(r.draft.options.map((o) => [o.n, o.label]), [[1, 'Spot on the right'], [2, 'Spot on the left'], [3, 'Title broken later']]);
  assert.deepEqual(r.draft.files.map((f) => f.name), ['option-1.pdf', 'option-1.png', 'option-2.pdf', 'option-2.png', 'option-3.pdf', 'option-3.png']);
  assert.equal(prompts.length, 2, 'one fix round');
  assert.match(prompts[0], /Direction 1 \(latest\): Try the spot on the left\./);
  assert.match(prompts[1], /option-3: title runs over/);
});

test('the date and time boxes read what people type and set it in house style', async () => {
  const { setDateText, setTimeText, isoDate, checkField, wordDates } = await import('../request/flyer.js');
  const today = '2026-12-11';
  assert.equal(wordDates('02/20/27, 7am-12pm'), 'Feb 20, 2027, 7am-12pm');
  assert.equal(setDateText('02/20/27', today).text, 'Saturday, February 20');
  assert.equal(setDateText('2027-08-07', today).text, 'Saturday, August 07, 2027', 'more than six months away: the year');
  assert.equal(setDateText('next week', today).text, '');
  assert.equal(setTimeText('7am-12pm'), '7:00am–noon');
  assert.equal(setTimeText('6-8pm'), '6:00–8:00pm');
  assert.equal(setTimeText('soon'), '');
  assert.equal(isoDate('Saturday, February 20', today), '2027-02-20');
  assert.equal(checkField('when', '02/20/27, 7am-12pm', { today }).suggestion, 'Saturday, February 20\n7:00am–noon');
  const cost = checkField('cost', '10', { today });
  assert.equal(cost.suggestion, '$10 admission');
  assert.ok(cost.findings.some((f) => f.ask), 'admission is a guess, so it asks');
  assert.equal(checkField('cost', '5-15', { today }).suggestion, '$5–$15 admission');
});

test('a flyer the rules still refuse is asked about in plain words, not failed', async () => {
  const { draftFlyerOptions, plainQuestion } = await import('../tools/flyer/draft.mjs');
  const spec = { format: 'full', title: ['Seed swap'], what: [], description: '', when: [], where: [], cost: '10', note: '', spot: { name: 'aster', place: 'right' }, cards: [], questions: [] };
  const client = { beta: { messages: { stream: () => ({ finalMessage: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify({ ask: '', options: [1, 2, 3].map((n) => ({ label: `Option ${n}`, spec })) }) }] }) }) } } };
  const render = async (items) => items.map(({ name }) => ({ name, report: { errors: ['cost: say what the price is for (‘$10 admission’, ‘$5 suggested donation’): 10', 'title line 1 ends in a comma (MECH-015)'], warnings: [], questions: [] } }));
  const r = await draftFlyerOptions({ brief: { fields: { title: 'Seed swap', cost: '10' }, size: 'full', spot: 'aster' }, client, render });
  assert.equal(r.status, 'needs-info');
  assert.equal(r.question, plainQuestion(['cost: say what the price is for (‘$10 admission’, ‘$5 suggested donation’): 10', 'title line 1 ends in a comma (MECH-015)']));
  assert.match(r.question, /^The flyer could not be set from these details:\n- Cost: say what/);
  assert.match(r.question, /- Title line 1 ends in a comma\n/);
  assert.doesNotMatch(r.question, /MECH-/, 'no rule numbers for the requester');
});

test('the drafter pads days itself, and asks what it can\u2019t set as choices', async () => {
  const { setMechanics, plainAsks } = await import('../tools/flyer/draft.mjs');
  assert.deepEqual(setMechanics({ when: ['Monday, December 7, 2026', '09:00–11:00am'] }).when, ['Monday, December 07, 2026', '9:00–11:00am']);
  const asks = plainAsks(['cost: a bare figure; say what it is for (FLY-006)', 'title: runs over 50 characters (FLY-002)'], { title: 'Seed swap', cost: '10' });
  assert.deepEqual(asks.map((a) => [a.field, a.choices, a.other]), [['cost', ['$10 admission'], true], ['title', [], true]]);
  assert.equal(asks[0].msg, 'A bare figure; say what it is for');
});

test('a past date is still set in house style, and flagged', async () => {
  const { checkField, rankSpots } = await import('../request/flyer.js');
  const r = checkField('when', 'December 7, 2026\n10am-noon', { size: 'full', fields: {}, today: '2026-12-11' });
  assert.equal(r.suggestion, 'Monday, December 07\n10:00am–noon');
  assert.ok(r.findings.some((f) => f.ask && /has passed/.test(f.msg)));
  assert.equal(rankSpots({ title: 'Seed swap', what: 'Meet your neighbors and trade', description: 'Grow relationships and plant and community.' }).suggested[0].name, 'aster');
  assert.equal(rankSpots({ title: 'Gloves day', what: 'Hands-on', description: 'Dirt under your nails.' }).suggested[0].name, 'glove');
  assert.deepEqual(rankSpots({ title: 'Annual meeting' }).suggested.map((x) => x.name), ['aster', 'rabbit'], 'with nothing to go on, the aster and the rabbit');
  assert.deepEqual((await import('../request/flyer.js')).setWhere('Rogers Park library\n6907 North Clark Street, Chicago'), ['Rogers Park library', '6907 N Clark St, Chicago']);
});

test('the drafter is handed everything a social request chose (D-082)', async () => {
  const { request } = validateRequest({ format: 'social', confirmed: true, fields: { title: 'Seed swap' }, image: 'A-0021', colors: 'red-light', position: 'bottom', shape: 'wave', crop: { x: 0.5, y: 0.5, zoom: 1.4 }, banner: true }, DATA);
  const id = 'R-20261222-0082';
  const env = { DRAFTER_SECRET: 's', REQUESTS: memoryKV() };
  await env.REQUESTS.put(`req:${id}`, JSON.stringify({ id, ...request, replies: [], status: 'drafting' }), {});
  const read = await (await app.drafterRead({ request: new Request(`https://x.example/api/drafter/${id}`, { headers: { Authorization: 'Bearer s' } }), env, params: { id } })).json();
  for (const [k, v] of Object.entries(request)) assert.deepEqual(read[k], v, k);
});
