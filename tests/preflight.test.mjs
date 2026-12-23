// Print and social preflight (D-054, checks/preflight.md): format pages are found in a build,
// and a run finds a wrong size, content outside the padding, a low-resolution image and a font
// that is not Alegreya Sans.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPagesIn, checkFormats, judge } from '../tools/preflight.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const site = () => {
  const root = mkdtempSync(join(tmpdir(), 'preflight-'));
  const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>*{box-sizing:border-box;margin:0} body{font-family:serif}</style></head><body>${body}</body></html>`;
  writeFileSync(join(root, 'dot.png'), PNG);
  writeFileSync(join(root, 'feed.html'), page('<div class="gg-format gg-format--social"><div class="gg-social gg-social--feed" style="width:1080px;height:1350px;padding:80px"><p>Inside</p></div></div>'));
  writeFileSync(join(root, 'short-feed.html'), page('<div class="gg-format gg-format--social"><div class="gg-social gg-social--feed" style="width:1080px;height:1300px;padding:80px"><p>Inside</p></div></div>'));
  writeFileSync(join(root, 'flyer.html'), page('<div class="gg-format gg-format--flyer" style="width:612px;height:792px;padding:32px;overflow:hidden"><p style="margin-left:-20px">Too far left</p><img src="/dot.png" alt="" style="width:144px;height:144px"></div>'));
  writeFileSync(join(root, 'about.html'), page('<p>Not a format</p>'));
  writeFileSync(join(root, 'story.html'), page('<div class="gg-format gg-format--social"><div class="gg-social gg-social--story" style="width:1080px;height:1920px;padding:80px"><h2 style="margin:220px 0 0">Inside</h2><p style="position:absolute;top:1500px;margin:0">Covered</p><div class="gg-art" style="position:absolute;top:1600px"><p>Art</p></div></div></div>'));
  return root;
};

test('an image cut to a shape is checked where it shows, and for its full size (D-080)', { timeout: 120000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'preflight-cut-'));
  writeFileSync(join(root, 'dot.png'), PNG);
  writeFileSync(join(root, 'cut.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>*{box-sizing:border-box;margin:0}</style></head><body><div class="gg-format gg-format--social"><div class="gg-social gg-social--feed" style="width:1080px;height:1350px;padding:80px"><div style="position:relative;overflow:hidden;width:900px;height:900px"><img src="/dot.png" alt="" style="position:absolute;left:-600px;top:-600px;width:2000px;height:2000px"></div></div></div></body></html>');
  const r = await checkFormats(root);
  if (r.skipped) { t.skip(r.skipped); return; }
  assert.deepEqual(r.findings.map((f) => f.check), ['images'], 'no margin finding for the part the shape hides');
});

test('a post’s title may take three lines, and a social image keeps its own padding (D-082)', { timeout: 120000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'preflight-title-'));
  const post = (lines) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>*{box-sizing:border-box;margin:0}</style></head><body><div class="gg-format gg-format--social"><div class="gg-social gg-social--feed" style="width:1080px;height:1350px"><div class="gg-social-image gg-social-image--post"><div class="gg-social-image__frame" style="height:1350px;padding:45px 60px"><h2 class="gg-social-image__title">${Array(lines).fill('Line').join('<br>')}</h2></div></div></div></div></body></html>`;
  writeFileSync(join(root, 'three.html'), post(3));
  writeFileSync(join(root, 'four.html'), post(4));
  const r = await checkFormats(root);
  if (r.skipped) { t.skip(r.skipped); return; }
  assert.deepEqual(r.findings.map((f) => [f.page, f.check, f.rule, f.level]), [['/four.html', 'title', 'D-082', 'error']]);
});

test('formatPagesIn finds pages with a format frame', () => {
  assert.deepEqual(formatPagesIn(site()).sort(), ['/feed.html', '/flyer.html', '/short-feed.html', '/story.html']);
});

test('judge reads sizes and image resolution without a browser', async () => {
  const m = { format: 'flyer', size: [612, 792], outside: [], images: [{ src: '/a.jpg', natural: [300, 300], placed: [144, 144], fit: 'fill', target: 'img' }] };
  assert.deepEqual(await judge('/f', m), []); // 300px over 2in is 150ppi
  m.images[0].natural = [200, 200];
  assert.equal((await judge('/f', m))[0].check, 'images');
  const social = { format: 'social-story', size: [1080, 1920], outside: [], images: [{ src: '/a.jpg', natural: [500, 500], placed: [1000, 1000], fit: 'cover', target: 'img' }] };
  assert.match((await judge('/s', social))[0].help, /2\.00× its pixel size/);
});

test('a run finds a wrong size, content outside the padding, a low-resolution image and a fallback font', { timeout: 120000 }, async (t) => {
  const r = await checkFormats(site());
  if (r.skipped) { t.skip(r.skipped); return; }
  const found = (page, check) => r.findings.filter((f) => f.page === page && f.check === check);
  assert.equal(r.pages, 4);
  // Words low in a story may be covered by the app; the art may run there (D-076).
  assert.deepEqual(found('/story.html', 'safe').map((f) => [f.rule, f.level, f.target]), [['D-076', 'warn', 'p']]);
  assert.deepEqual(r.findings.filter((f) => f.page === '/feed.html'), []);
  assert.match(found('/short-feed.html', 'size')[0]?.help || '', /1080×1300px; it should be 1080×1350px/);
  assert.match(found('/flyer.html', 'margin')[0]?.help || '', /20px left/);
  assert.match(found('/flyer.html', 'images')[0]?.help || '', /prints at 1ppi/);
  assert.ok(found('/flyer.html', 'fonts').some((f) => f.rule === 'D-020'), JSON.stringify(r.findings));
  assert.equal(found('/flyer.html', 'pages').length, 0);
});
