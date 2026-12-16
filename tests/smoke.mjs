// Browser smoke test for the editor. Run: npm run smoke  (BASE=https://... to test a deployed site)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright/index.js'); }
const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
let server, BASE = process.env.BASE;
if (!BASE) {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      const buf = await readFile(join(root, path === '/' ? 'index.html' : path));
      const range = req.headers.range;
      if (range) { const [a, b] = range.replace('bytes=', '').split('-'); const s = Number(a) || 0; const end = b ? Math.min(Number(b), buf.length - 1) : buf.length - 1;
        res.writeHead(206, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Content-Range': `bytes ${s}-${end}/${buf.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - s + 1 }); res.end(buf.subarray(s, end + 1)); return; }
      res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' }); res.end(buf);
    } catch { res.writeHead(404); res.end(); }
  }).listen(0);
  BASE = `http://localhost:${server.address().port}/`;
}
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const ok = (name) => console.log('ok -', name);
const clips = () => page.evaluate(() => window.offcut.project.clips.length);
try {
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => localStorage.setItem('offcut.pendingAdds', JSON.stringify([
    { id: 'v44818', kind: 'video', title: 'Ink', src: 'media/video/44818.mp4', thumb: 'media/thumbs/44818.jpg' },
    { id: 'bad', kind: 'video', title: 'Broken', src: 'media/video/does-not-exist.mp4' }])));
  await page.goto(BASE + 'editor.html#new-blank');
  await page.waitForFunction(() => window.offcut?.ready);
  assert.equal(await page.locator('.bin-item').count(), 2); ok('stock adds land in the bin');

  // Export is disabled on an empty timeline
  assert.equal(await page.locator('#export-video').isDisabled(), true);
  assert.match(await page.locator('#export-video').getAttribute('title'), /Add a clip to the timeline to export/);
  assert.equal(await page.locator('#export-hint').textContent(), 'Add a clip to the timeline to export'); ok('export disabled when empty, with a visible reason');

  // Insert the clip at the playhead with ","
  await page.locator('.bin-item[data-id="v44818"]').click();
  await page.waitForFunction(() => window.offcut.project.media.find((m) => m.id === 'v44818').duration > 0);
  await page.keyboard.press(',');
  assert.equal(await clips(), 1); ok('insert with comma');

  // Play advances the timecode
  await page.evaluate(() => window.offcut.seek(0));
  const t0 = await page.evaluate(() => window.offcut.time);
  await page.keyboard.press('Space'); await page.waitForTimeout(900); await page.keyboard.press('Space');
  assert.ok((await page.evaluate(() => window.offcut.time)) > t0 + 0.3, 'time advanced'); ok('playback advances');

  // Razor: C, click mid-clip → 2 clips; undo → 1
  await page.keyboard.press('c');
  const box = await page.locator('.clip').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(await clips(), 2); ok('razor splits');
  await page.keyboard.press('Control+z');
  assert.equal(await clips(), 1); ok('undo');
  await page.keyboard.press('Control+z');
  assert.equal(await clips(), 0);
  assert.equal(await page.locator('.bin-item').count(), 2); ok('undo keeps stock in the bin');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await clips(), 1);
  await page.keyboard.press('v');

  // Offline media: insert the broken clip, it shows as offline, playback still runs
  await page.evaluate(() => { window.offcut.seek(window.offcut.duration); });
  await page.locator('.bin-item[data-id="bad"]').click();
  await page.keyboard.press(',');
  await page.waitForSelector('.clip.offline');
  await page.evaluate(() => window.offcut.seek(window.offcut.duration - 2.5));
  const t1 = await page.evaluate(() => window.offcut.time);
  await page.keyboard.press('Space'); await page.waitForTimeout(700); await page.keyboard.press('Space');
  assert.ok((await page.evaluate(() => window.offcut.time)) > t1 + 0.2); ok('offline clip does not stall playback');

  if (process.env.EXPORT) {
    await page.evaluate(() => window.offcut.seek(0));
    const size = await page.evaluate(() => window.offcut.exportBlob({ seconds: 2 }).then((b) => b.size));
    assert.ok(size > 0, 'export blob has bytes'); ok('export produces a video blob (' + size + ' bytes)');
  }
  // Asset packs: add a pack on the store, then use it from the editor's Packs tab
  await page.goto(BASE + 'packs.html');
  await page.locator('[data-add="glitch-kit"]').click();
  assert.equal(await page.locator('[data-add="glitch-kit"]').getAttribute('aria-pressed'), 'true');
  await page.goto(BASE + 'editor.html');
  await page.waitForFunction(() => window.offcut?.ready);
  await page.locator('.ptabs [data-pane="packs"]').click();
  await page.locator('.clip.video').first().click();
  await page.locator('#packs-pane .tile', { hasText: 'Cold screen' }).click();
  assert.equal(await page.evaluate(() => window.offcut.project.clips.find((c) => c.kind === 'video').props.look), 'cool-night');
  await page.locator('#packs-pane .tile', { hasText: 'Game over' }).click();
  await page.waitForFunction(() => window.offcut.project.media.some((m) => m.id === 's213'));
  ok('pack looks and sounds apply in the editor');
  assert.deepEqual(errors, []); ok('no page errors');
} catch (e) { console.error('FAIL', e.message, errors); process.exitCode = 1; }
finally { await browser.close(); server?.close(); }
