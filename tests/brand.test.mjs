import test from 'node:test'; import assert from 'node:assert/strict';
import { logoSVG, renderHeader } from '../js/brand.js';
test('logo is two shapes at the requested size', () => {
  const s = logoSVG(28);
  assert.equal(s.match(/<path/g).length, 2);
  assert.match(s, /width="28"/);
});
test('header marks the active page', () => {
  const h = renderHeader('packs');
  assert.match(h, /href="packs.html"[^>]*aria-current="page"/);
  for (const f of ['index.html','editor.html','stock.html','effects.html','packs.html']) assert.ok(h.includes(`href="${f}"`), f);
});
