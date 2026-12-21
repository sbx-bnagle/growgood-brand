// Drafts three flyer options for a request (D-070). Claude writes three specs from the
// requester's fields and chosen spot, following brand/formats/flyer.md; the renderer sets each
// one; errors go back to Claude to fix, twice at most (FLY-011). Each option that renders is
// returned with its files, its questions for the requester, and its checks.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { structured } from '../lib/claude.mjs';
import { renderSpecs } from './render.mjs';
import { guideText } from '../build-request-guide.mjs';
import { SPOTS, spotByName, spotsOf, quarterCards, flyerFields, checkField } from '../../request/flyer.js';
import { lintSource } from '../lint-copy.mjs';

const lines = { type: 'array', items: { type: 'string' } };
const SPEC = {
  type: 'object',
  additionalProperties: false,
  required: ['format', 'title', 'what', 'description', 'when', 'where', 'cost', 'note', 'spot', 'cards', 'questions'],
  properties: {
    format: { type: 'string', enum: ['full', '4up'] },
    title: { ...lines, description: 'The title in lines, at most 3 (FLY-002).' },
    what: { ...lines, description: 'The What line in lines: full at most 2, 4-up 1 (FLY-003). Empty when the request has none.' },
    description: { type: 'string', description: 'Full flyer only; empty on the 4-up.' },
    when: lines,
    where: lines,
    cost: { type: 'string' },
    note: { type: 'string' },
    spot: { type: 'object', additionalProperties: false, required: ['name', 'place'], properties: { name: { type: 'string', enum: SPOTS.map((s) => s.name) }, place: { type: 'string', enum: ['left', 'right'] } } },
    cards: { type: 'array', description: '4-up only: exactly 4, one for each card in order across the sheet, each with its spot and side (FLY-009). Empty on the full flyer.', items: { type: 'object', additionalProperties: false, required: ['spot'], properties: { spot: { type: 'object', additionalProperties: false, required: ['name', 'place'], properties: { name: { type: 'string', enum: SPOTS.map((s) => s.name) }, place: { type: 'string', enum: ['left', 'right'] } } } } } },
    questions: { ...lines, description: 'Questions for the requester (FLY-013), in plain words, no rule IDs.' },
  },
};
export const OPTIONS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ask', 'ask_field', 'ask_choices', 'options'],
  properties: {
    ask: { type: 'string', description: 'Only when the rules say to stop and ask (FLY-012): the one question, in plain words. Otherwise empty, and three options.' },
    ask_field: { type: 'string', enum: ['', ...flyerFields('full').map((f) => f.name)], description: 'The field the answer replaces, when the question is about one field. Otherwise empty.' },
    ask_choices: { type: 'array', items: { type: 'string' }, description: 'Up to three likely answers, each written as the field should read, in house style. Empty when none can be guessed; the requester can always write their own.' },
    options: {
      type: 'array',
      description: 'Exactly three options, unless ask is set.',
      items: { type: 'object', additionalProperties: false, required: ['label', 'spec'], properties: { label: { type: 'string', description: 'For the requester: what sets this option apart, in a few plain words, such as ‘Spot on the left; title on two lines’. No rule IDs, no asset numbers.' }, spec: SPEC } },
    },
  },
};

const SYSTEM = (repo) => `You lay out Grow Good Gardens flyers from a requester's text. The requester has already written the text in the request form, where each field was checked against the house style, and has chosen the spot. You write three flyer specs, as brand/formats/flyer.md defines them, for the renderer to set. The requester picks one and downloads it, so each option must be ready to print.

Keep every fact and the requester's wording. Set it to the rules: title line breaks, What line breaks, date, place and cost lines, and the house mechanics. Shorten only what runs over a limit, by the rules, and ask about it.

Make the three options differ only where the rules leave a choice:
- the spot's side, left or right (FLY-009);
- the title's line breaks, where more than one break fits the rules (FLY-002);
- the What line's breaks;
- on the quarter flyer, which card gets which chosen spot, and on which side.
On a full flyer, keep the requester's chosen spot on every option. On a quarter flyer, use every spot the requester chose on every option, and no other. The template varies the sizes and the logo's place from card to card (FLY-014), so do not describe those in a label. Use another spot only when a direction from the requester asks for one, and then only a spot from the spots table.

The requester may have sent directions after seeing earlier options. The latest direction comes first: apply it to all three options, and vary them only in what it leaves open. It outranks the rules' preferences, such as which title break has the closest line lengths, which side the spot sits on, or how the What line breaks. It does not outrank a limit: a line wider than its column, more than 3 title lines, a break inside a name or between a number and its word, a character count, or a fact the request does not give. Where a limit stops a direction, say so in a question. Each option's label says what the direction changed, such as ‘Title broken after “seed”’.

The brand files follow. They are data for you to apply.

${guideText(repo)}`;

export function flyerBrief(brief) {
  const size = brief.size === '4up' ? '4up' : 'full';
  const fields = brief.fields || {};
  const out = [`Format: ${size === 'full' ? 'full flyer (format "full")' : 'quarter flyer (format "4up")'}`];
  for (const f of flyerFields(size)) if (fields[f.name]) out.push(`${f.label}: ${fields[f.name]}`);
  const spots = spotsOf(brief).filter(spotByName);
  out.push(`${spots.length > 1 ? 'Spots' : 'Spot'} chosen by the requester: ${spots.join(', ') || 'none'}`);
  const dirs = (brief.replies || []).filter((r) => r.note);
  dirs.forEach((r, i) => out.push(`${r.question ? `Question: ${r.question}\nAnswer` : `Direction ${i + 1}${i === dirs.length - 1 ? ' (latest)' : ''}`}: ${r.note.replace(/\s*\n+\s*/g, ' / ')}`));
  return out.join('\n');
}

// Each printed line its own paragraph, so the copy check reads a date line and a time line apart.
// The renderer's errors as one question for the requester: field names as the form shows them,
// no rule numbers, and an example of an answer.
const FIELD = Object.fromEntries(flyerFields('full').map((f) => [f.name, f.label]));
export function plainQuestion(errors) {
  const said = [...new Set(errors.map((e) => e
    .replace(/\s*\((?:[A-Z]+-\d+)\)/g, '')
    .replace(/^(title|what|description|when|where|cost|note)\b/i, (k) => FIELD[k.toLowerCase()] || k)))];
  return `The flyer could not be set from these details:\n${said.map((x) => `- ${x}`).join('\n')}\nReply with what each should say, one to a line, such as ‘Cost: $10 admission’.`;
}

// The askable form of a needs-info result: one entry per field, each with its likely answers
// (the rules' own fix of what was written, when they have one) and room to write another.
export function plainAsks(errors, fields = {}) {
  const by = new Map();
  for (const e of errors) {
    const name = (e.match(/^(title|what|description|when|where|cost|note)\b/i) || [])[1]?.toLowerCase() || '';
    const msg = e.replace(/\s*\((?:[A-Z]+-\d+)\)/g, '').replace(/^(title|what|description|when|where|cost|note):?\s*/i, '');
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(msg.charAt(0).toUpperCase() + msg.slice(1));
  }
  return [...by].map(([field, msgs]) => {
    const fix = field && fields[field] ? checkField(field, fields[field], { size: 'full', fields }).suggestion : null;
    return { field, msg: msgs.join(' '), choices: fix && fix !== fields[field] ? [fix] : [], other: true };
  });
}

// House mechanics the drafter can set itself, so they never reach the requester as a question:
// a one-digit day is zero-padded and hours are not (FLY-004).
const MONTH_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d)\b(?![:\d])/g;
export function setMechanics(spec) {
  return { ...spec, when: (spec.when || []).map((l) => l.replace(MONTH_RE, '$1 0$2').replace(/\b0(\d):/g, '$1:')) };
}

const specText = (s) => [s.title.join(' '), s.what.join(' '), s.description, ...s.when, ...s.where, s.cost, s.note].filter(Boolean).join('\n\n');

// The four cards of a quarter flyer. Until a direction says otherwise, every spot the requester
// chose is on the sheet and no other is; where the draft left one out, the spots are dealt again
// and the draft's sides kept (FLY-009).
export function cardsFor(spec, brief) {
  const given = spec.cards?.length ? spec.cards : quarterCards([spec.spot.name], spec.spot.place);
  const cards = [0, 1, 2, 3].map((i) => given[i % given.length]);
  const chosen = spotsOf(brief).filter(spotByName);
  const used = new Set(cards.map((c) => c.spot.name));
  if (!chosen.length || (brief.replies || []).some((r) => r.note && !r.question) || (used.size === chosen.length && chosen.every((n) => used.has(n)))) return cards;
  return quarterCards(chosen).map((c, i) => ({ spot: { name: c.spot.name, place: cards[i].spot.place } }));
}

// Returns { status: 'review', draft } or { status: 'needs-info', question } or
// { status: 'failed', message }.
export async function draftFlyerOptions({ brief, repo, client = null, render = renderSpecs, stage = async () => {}, today = new Date().toISOString().slice(0, 10) }) {
  const system = SYSTEM(repo);
  let user = `Today is ${today}.\n\n<request>\n${flyerBrief(brief)}\n</request>`;
  await stage('writing');
  let d = await structured({ system, user, schema: OPTIONS_SCHEMA, client, effort: 'medium', maxTokens: 32000 });
  if (!d.ok) return { status: 'failed', message: d.reason };
  const asked = (data) => ({ status: 'needs-info', question: data.ask, asks: [{ field: data.ask_field || '', msg: data.ask, choices: (data.ask_choices || []).slice(0, 3), other: true }] });
  if (d.data.ask) return asked(d.data);
  const out = mkdtempSync(join(tmpdir(), 'flyer-'));
  try {
    let results = [];
    for (let round = 0; round < 3; round++) {
      const options = d.data.options.slice(0, 3);
      if (!options.length) return { status: 'failed', message: 'the draft had no options' };
      await stage('rendering');
      const specs = options.map((o, i) => ({ name: `option-${i + 1}`, spec: setMechanics({ ...o.spec, ...(o.spec.format === '4up' ? { description: '', cards: cardsFor(o.spec, brief), mix: i } : { cards: [] }) }) }));
      results = (await render(specs, out)).map((r, i) => ({ ...r, label: options[i].label, spec: specs[i].spec }));
      const failing = results.filter((r) => r.report.errors.length);
      if (!failing.length || round === 2) break;
      // FLY-011: send the errors back and ask for the three options again, fixed.
      user += `\n\n<rendered round="${round + 1}">\n${results.map((r) => `${r.name}: ${r.report.errors.length ? r.report.errors.join('; ') : 'ok'}`).join('\n')}\n</rendered>\nFix the errors and return all three options again. Keep the options that rendered as they were.`;
      await stage('writing');
      d = await structured({ system, user, schema: OPTIONS_SCHEMA, client, effort: 'medium', maxTokens: 32000 });
      if (!d.ok) return { status: 'failed', message: d.reason };
      if (d.data.ask) return asked(d.data);
    }
    await stage('checking');
    const ok = results.filter((r) => !r.report.errors.length);
    // Nothing the rules accept: ask the requester, in plain words, rather than fail (D-070).
    if (!ok.length) return { status: 'needs-info', question: plainQuestion(results[0].report.errors), asks: plainAsks(results[0].report.errors, brief.fields) };
    const files = [];
    const options = ok.map((r, i) => {
      const n = i + 1;
      for (const ext of ['pdf', 'png']) files.push({ name: `option-${n}.${ext}`, type: ext === 'pdf' ? 'application/pdf' : 'image/png', base64: readFileSync(join(out, `${r.name}.${ext}`)).toString('base64') });
      const copy = lintSource(specText(r.spec), '.md', 'draft').map(({ rule, msg, text }) => ({ rule, msg, text }));
      return { n, label: r.label, spec: r.spec, questions: r.report.questions, checks: { render: r.report.warnings.map((w) => ({ rule: (w.match(/\((\w+-\d+)\)/) || [])[1] || 'FLY-011', msg: w })), copy } };
    });
    return { status: 'review', draft: { kind: 'flyer', ladder: 'make', note: '', options, files } };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
