#!/usr/bin/env node
// A local copy of the request app, for trying the form in a browser (D-070). Serves the built
// playbook from _site, runs the API handlers on an in-memory store, signs you in as a test user,
// and drafts in this process instead of GitHub Actions. With ANTHROPIC_API_KEY set it calls Claude;
// with --stub it answers with a stand-in that sets fields by the rules alone, so the pages can be
// tried with no key. Nothing is saved: the store empties when it stops.
// Usage: bundle exec jekyll build && node tools/request-dev.mjs [--port 4300] [--stub]

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as app from '../request-app/app.mjs';
import { draftRequest } from './draft-request.mjs';
import { flyerFields, checkField, quarterCards } from '../request/flyer.js';
import { label } from '../request/lib.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, '_site');
const args = process.argv.slice(2);
const PORT = Number(args[args.indexOf('--port') + 1]) || 4300;
const STUB = args.includes('--stub');
const USER = 'requester@example.org';
const ADMIN = 'admin@example.org';

// Sign-in: a key made at start, and Access's certs answered from it.
const TEAM = 'dev.cloudflareaccess.com';
const AUD = 'dev-aud';
const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'dev' };
const b64 = (s) => Buffer.from(s).toString('base64url');
async function token(email) {
  const h = b64(JSON.stringify({ alg: 'RS256', kid: 'dev' }));
  const p = b64(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], email, exp: Math.floor(Date.now() / 1000) + 86400 }));
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${h}.${p}`))).toString('base64url');
  return `${h}.${p}.${sig}`;
}

const store = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (!v) return null; if (type === 'json') return JSON.parse(v.value); if (type === 'arrayBuffer') return v.value; return v.value; },
  async put(k, value, opts = {}) { store.set(k, { value, metadata: opts.metadata }); },
  async list({ prefix }) { return { keys: [...store].filter(([k]) => k.startsWith(prefix)).map(([name, v]) => ({ name, metadata: v.metadata })), list_complete: true }; },
};

// A stand-in for Claude: the shapes structured() reads, filled by the rules (--stub only).
function stubClient() {
  const fieldsFrom = (text) => {
    const labels = flyerFields('full').map((f) => f.label);
    const out = {};
    const re = new RegExp(`^(${labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}): `, 'm');
    let rest = text;
    let m;
    while ((m = re.exec(rest))) {
      const after = rest.slice(m.index + m[0].length);
      const next = after.search(new RegExp(`\\n(${labels.join('|')}|Spots? chosen[^:\\n]*|Direction[^:\\n]*|Question): `));
      const value = next < 0 ? after : after.slice(0, next);
      out[flyerFields('full').find((f) => f.label === m[1]).name] = value.trim();
      rest = next < 0 ? '' : after.slice(next + 1);
    }
    return out;
  };
  const split = (s, n) => {
    if (!s || s.length <= n) return s ? [s] : [];
    const words = s.split(' ');
    let best = [s];
    let diff = Infinity;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '); const b = words.slice(i).join(' '); const d = Math.abs(a.length - b.length); if (!/,$/.test(a) && d < diff) { diff = d; best = [a, b]; } }
    return best;
  };
  const answer = (params) => {
    const schema = params.output_config.format.schema;
    const user = params.messages[0].content;
    if (schema.properties.options) {
      const size = /format "4up"/.test(user) ? '4up' : 'full';
      const block = (user.match(/<request>\n([\s\S]*?)\n<\/request>/) || [])[1] || '';
      const f = fieldsFrom(block);
      // ‘Cost: $10 admission’ in an answer or a direction replaces that field.
      for (const line of block.split('\n')) {
        const said = line.match(/^(?:Answer|Direction[^:]*):\s*(.*)$/);
        if (!said) continue;
        for (const part of said[1].split(/;\s*|\s*\/\s*/)) {
          const m = part.match(/^\s*([A-Za-z -]+?):\s*[‘'"]?(.+?)[’'"]?\s*$/);
          const field = m && flyerFields('full').find((x) => x.label.toLowerCase().startsWith(m[1].toLowerCase()) || x.name === m[1].toLowerCase());
          if (field) f[field.name] = m[2];
        }
      }
      for (const k of Object.keys(f)) f[k] = checkField(k, f[k], { size: /format "4up"/.test(user) ? '4up' : 'full', fields: f }).suggestion ?? f[k];
      const spots = ((user.match(/Spots? chosen by the requester: ([\w, ]+)/) || [])[1] || 'aster').split(', ');
      const spot = spots[0];
      const title = f.title || 'Untitled';
      const base = { format: size, title: title.length > 18 ? split(title, 18) : [title], what: f.what ? (size === 'full' ? split(f.what, 40) : [f.what]) : [], description: size === 'full' ? f.description || '' : '', when: (f.when || '').split('\n').filter(Boolean), where: (f.where || '').split('\n').filter(Boolean), cost: f.cost || '', note: f.note || '', cards: [], questions: [] };
      const words = title.split(' ');
      const alt = words.length > 2 ? [words.slice(0, words.length - 1).join(' '), words[words.length - 1]] : base.title;
      const opt = (label, extra) => ({ label, spec: { ...base, ...extra } });
      const options = size === '4up'
        ? [[spots, 'right'], [spots, 'left'], [[...spots.slice(1), spots[0]], 'right']].map(([names, first], i) => {
          const cards = quarterCards(names, first);
          return opt(['First card’s image on the right', 'First card’s image on the left', spots.length > 1 ? 'Images in another order' : 'First card’s image on the right; other sizes'][i], { spot: cards[0].spot, cards });
        })
        : [opt('Spot on the right', { spot: { name: spot, place: 'right' } }), opt('Spot on the left', { spot: { name: spot, place: 'left' } }), opt('Spot on the right; title broken later', { spot: { name: spot, place: 'right' }, title: alt })];
      // The latest free-text direction. Claude reads any note; the stand-in reads only a
      // title line break (‘break the title after Neighborhood’) and says so for anything else.
      const latest = (block.match(/^Direction \d+ \(latest\): (.*)$/m) || [])[1] || '';
      if (latest && /break|two lines|2 lines|new line|split/i.test(latest) && words.length > 1) {
        const clean = (w) => w.toLowerCase().replace(/[^a-z0-9’'-]/g, '');
        const pos = (re, off) => { const m = latest.match(re); const i = m ? words.findIndex((w) => clean(w) === clean(m[1])) : -1; return i < 0 ? -1 : i + off; };
        let at = pos(/after\s+(?:the\s+word\s+)?[‘'"“]?([^\s’'"”,.]+)/i, 1);
        if (at < 1 || at >= words.length) at = pos(/before\s+(?:the\s+word\s+)?[‘'"“]?([^\s’'"”,.]+)/i, 0);
        const two = (i) => [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        const asked = at > 0 && at < words.length;
        const breaks = asked ? [[two(at), `broken after ‘${words[at - 1]}’`]]
          : [...new Map([[split(title, 0), 'broken at the middle'], [two(1), 'broken after the first word'], [two(words.length - 1), 'broken before the last word']].map((b) => [b[0].join('|'), b])).values()];
        options.forEach((o, i) => { const [t, how] = breaks[i % breaks.length]; o.spec.title = t; o.label = `${o.label.replace(/; title broken later$/, '')}; title ${how}`; });
      } else if (latest && !/^\s*[A-Za-z -]+:\s/.test(latest)) {
        options[0].label += ' (the local stand-in can’t read your note; Claude can)';
      }
      return { ask: '', options };
    }
    // Any other format’s words, as typed (D-057, D-077). A break in a field is ‘ / ’ in the brief.
    if (schema.properties.ladder && schema.properties.fields) {
      const brief = (user.match(/<brief>\n([\s\S]*?)\n<\/brief>/) || [])[1] || '';
      const fields = Object.fromEntries(Object.keys(schema.properties.fields.properties).map((k) => [k, ((brief.match(new RegExp(`^${label(k)}: (.*)$`, 'm')) || [])[1] || '').replace(/ \/ /g, '\n')]));
      return { ladder: 'make', note: 'The local stand-in sets the words as typed. Claude puts them in house style.', question: '', fields };
    }
    if (schema.properties.fields && /^Fields so far:/m.test(user)) {
      return { fields: Object.fromEntries(Object.keys(schema.properties.fields.properties).map((k) => [k, ''])), questions: ['The stand-in can’t add text. With the API key set, Claude fills in the thin fields from what is there.'] };
    }
    if (schema.properties.fields) {
      const text = (user.match(/<description>\n([\s\S]*)\n<\/description>/) || [])[1] || '';
      const first = text.split(/[.\n]/)[0].trim();
      return { fields: Object.fromEntries(Object.keys(schema.properties.fields.properties).map((k) => [k, k === 'title' ? first.slice(0, 50) : k === 'description' ? text.slice(0, 400) : ''])), questions: ['This is the local stand-in, which copies your words instead of drafting them. To try real drafting, start the local server with Claude (see tools/request-dev.mjs).'] };
    }
    if (schema.properties.fixes) {
      const fixes = [];
      const unclear = [];
      for (const line of user.split('<fields>\n')[1].split('\n</fields>')[0].split('\n')) {
        const [field, ...rest] = line.split(': ');
        const text = rest.join(': ');
        const words = text.match(/[A-Za-z’']+/g) || [];
        let unknown = 0;
        for (const w of words) {
          const lw = w.toLowerCase().replace(/[’']s$/, '');
          if (lw.length < 3 || known(lw)) continue;
          const to = nearest(lw);
          if (to) fixes.push({ field, from: w, to: w[0] === w[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to }); else unknown++;
        }
        if (words.length && unknown / words.length > 0.5) unclear.push({ field, msg: 'This doesn’t read as words. Check what you meant.' });
      }
      return { fixes, unclear };
    }
    return {};
  };
  return { beta: { messages: { stream: (params) => ({ finalMessage: async () => ({ model: 'stub', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify(answer(params)) }] }) }) } } };
}
// The system word list, and the nearest word one edit away, for the stand-in's spelling check.
const WORDS = new Set((existsSync('/usr/share/dict/words') ? readFileSync('/usr/share/dict/words', 'utf8') : '').toLowerCase().split('\n'));
const USED = new Map();
for (const dir of ['brand', 'brand/verbal', 'brand/formats', 'brand/system', 'brand/visual']) {
  if (!existsSync(join(ROOT, dir))) continue;
  for (const name of readdirSync(join(ROOT, dir))) {
    if (!name.endsWith('.md')) continue;
    for (const w of readFileSync(join(ROOT, dir, name), 'utf8').toLowerCase().match(/[a-z]+/g) || []) USED.set(w, (USED.get(w) || 0) + 1);
  }
}
function nearest(w) {
  const abc = 'abcdefghijklmnopqrstuvwxyz';
  const edits = [];
  for (let i = 0; i <= w.length; i++) {
    if (i < w.length) edits.push(w.slice(0, i) + w.slice(i + 1));
    if (i < w.length - 1) edits.push(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
    for (const c of abc) { if (i < w.length) edits.push(w.slice(0, i) + c + w.slice(i + 1)); edits.push(w.slice(0, i) + c + w.slice(i)); }
  }
  // Insertions and swaps first: a dropped letter is the commonest typo.
  // The word the brand files use most, then insertions and swaps: a dropped letter is the
  // commonest typo. Real Claude reads the sentence; this is only a stand-in.
  const rank = (e) => (e.length > w.length ? 0 : e.length === w.length ? 1 : 2);
  return [...new Set(edits)].filter((e) => e.length > 2 && known(e)).sort((a, b) => (USED.get(b) || 0) - (USED.get(a) || 0) || rank(a) - rank(b))[0] || '';
}
// A word, or a word with a common ending: weeding, planted, gardens, plants.
function known(w) {
  if (WORDS.has(w)) return true;
  for (const [end, add] of [['ing', ''], ['ing', 'e'], ['ed', ''], ['ed', 'e'], ['es', ''], ['s', ''], ['er', ''], ['ers', ''], ['ly', '']]) {
    if (w.endsWith(end)) { const stem = w.slice(0, -end.length); if (WORDS.has(stem + add) || (stem.length > 3 && stem.at(-1) === stem.at(-2) && WORDS.has(stem.slice(0, -1)))) return true; }
  }
  return false;
}
const client = STUB ? stubClient() : null;

const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, REQUESTS: KV, APPROVERS: '', ADMINS: ADMIN, DRAFTER_SECRET: 'dev-secret', GITHUB_DISPATCH_TOKEN: 'dev', ...(process.env.ANTHROPIC_API_KEY ? { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY } : {}) };
const base = `http://localhost:${PORT}`;
const fetchImpl = async (url, opts) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return Response.json({ keys: [jwk] });
  // GitHub's dispatch: draft here instead, a moment later, as the workflow would.
  if (u.includes('/actions/workflows/draft-request.yml/dispatches')) {
    const { id, mode } = JSON.parse(opts.body).inputs;
    setTimeout(() => draftRequest(id, { mode, api: base, secret: env.DRAFTER_SECRET, client, judgeFn: async () => ({ skipped: 'not run locally' }) }).then((r) => console.log(`${id}: ${r.status}`)).catch((e) => console.error(`${id}: ${e.message}`)), 200);
    return new Response(null, { status: 204 });
  }
  return fetch(url, opts);
};

const ROUTES = [
  [/^\/api\/requests\/?$/, { GET: app.listRequests, POST: app.createRequest }],
  [/^\/api\/requests\/assist$/, { POST: app.assist }],
  [/^\/api\/requests\/directions$/, { GET: app.listDirections, POST: app.updateDirections }],
  [/^\/api\/requests\/(?<id>[^/]+)\/approve$/, { POST: app.approveRequest }],
  [/^\/api\/requests\/(?<id>[^/]+)\/reply$/, { POST: app.replyToRequest }],
  [/^\/api\/requests\/(?<id>[^/]+)\/files\/(?<name>[^/]+)$/, { GET: app.readFile }],
  [/^\/api\/requests\/(?<id>[^/]+)$/, { GET: app.readRequest }],
  [/^\/api\/drafter\/(?<id>[^/]+)$/, { GET: app.drafterRead, POST: app.drafterWrite }],
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon' };

createServer(async (req, res) => {
  const url = new URL(req.url, base);
  // ?as=admin signs in as the admin, for the direction log; anything else as the requester.
  const who = url.searchParams.get('as') === 'admin' || /dev_as=admin/.test(req.headers.cookie || '') ? ADMIN : USER;
  const route = ROUTES.find(([re]) => re.test(url.pathname));
  if (route) {
    const handler = route[1][req.method];
    if (!handler) { res.writeHead(405).end(); return; }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
    if (!url.pathname.startsWith('/api/drafter')) headers.set('Cf-Access-Jwt-Assertion', await token(who));
    const request = new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const params = url.pathname.match(route[0]).groups || {};
    const out = await app.handle(handler)({ request, env, params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, decodeURIComponent(v)])), fetchImpl, client });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
    return;
  }
  let file = join(SITE, decodeURIComponent(url.pathname));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(SITE) || !existsSync(file)) { res.writeHead(404).end('Not found'); return; }
  const set = url.searchParams.get('as') === 'admin' ? { 'Set-Cookie': 'dev_as=admin; Path=/' } : {};
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', ...set });
  res.end(readFileSync(file));
}).listen(PORT, () => console.log(`Request app on ${base}/request/ (${STUB ? 'stand-in for Claude' : env.ANTHROPIC_API_KEY ? 'Claude' : 'no drafting help: no ANTHROPIC_API_KEY'}). Admin: ${base}/request/directions.html?as=admin`));

// The format list, as Pages serves it from the build.
env.ASSETS = { fetch: async (u) => new Response(readFileSync(join(SITE, new URL(u).pathname)), { headers: { 'Content-Type': 'application/json' } }) };
