// The quarter flyer's four cards vary (FLY-014, D-075). Renders real sheets, so it needs a browser
// and is skipped where there is none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from '../tools/lib/serve-build.mjs';
import { renderSpecs } from '../tools/flyer/render.mjs';
import { quarterCards } from '../request/flyer.js';

const probe = await launch().catch(() => null);
await probe?.close();

test('the cards of a quarter flyer vary in size and in where the logo sits', { skip: probe ? false : 'no browser' }, async () => {
  const spec = (names, mix) => ({ format: '4up', title: ['Seed swap'], what: [], description: '', when: ['Saturday, May 01', '9:00–11:00am'], where: [], cost: 'Free event', note: '', spot: { name: names[0], place: 'right' }, cards: quarterCards(names), questions: [], mix });
  const dir = mkdtempSync(join(tmpdir(), 'flyer-test-'));
  try {
    const sheets = await renderSpecs([{ name: 'one', spec: spec(['glove'], 0) }, { name: 'four', spec: spec(['aster', 'watercan', 'glove', 'worm'], 1) }, { name: 'fern', spec: spec(['fern'], 2) }], dir);
    assert.ok(sheets[0].report.layout.every((c) => c.places > 1), 'the glove leaves more than one place');
    for (const { name, report } of sheets) {
      assert.deepEqual(report.errors, [], name);
      const cards = report.layout;
      assert.equal(cards.length, 4);
      const logos = cards.map((c) => c.logo.w);
      assert.ok(Math.min(...logos) >= 54 * 0.9 - 0.1 && Math.max(...logos) <= 54 * 1.1 + 0.1, `${name}: logos ${logos}`);
      assert.equal(new Set(logos).size, 4, `${name}: four logo sizes`);
      for (const c of cards) assert.ok(c.logo.x >= 18 && c.logo.x + c.logo.w <= 288 && c.logo.y >= 18 && c.logo.y + c.logo.h <= c.ruleTop, `${name}: the logo is inside the image area`);
      const from = cards.map((c) => [c.logo.x + c.logo.w / 2 - c.spot.x - c.spot.w / 2, c.logo.y + c.logo.h / 2 - c.spot.y - c.spot.h / 2]);
      from.forEach((p, i) => from.slice(i + 1).forEach((q, k) => {
        // Two cards may share a place only when neither spot leaves another.
        if (cards[i].places === 1 && cards[i + 1 + k].places === 1) return;
        assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 15, `${name}: two cards share a place`);
      }));
    }
    // The glove turns 15°, the other way on each next card; no other spot turns (FLY-015).
    assert.deepEqual(sheets[0].report.layout.map((c) => c.turn), [15, -15, 15, -15]);
    assert.deepEqual(sheets[1].report.layout.map((c) => Math.abs(c.turn || 0)), [0, 0, 15, 0]);
    // One spot on every card prints from 10% smaller to 10% larger than its base.
    const widths = sheets[2].report.layout.map((c) => c.spot.w);
    assert.equal(new Set(widths).size, 4);
    assert.ok(Math.abs(Math.max(...widths) / Math.min(...widths) - 1.1 / 0.9) < 0.01, `spot widths ${widths}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
