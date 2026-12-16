import test from 'node:test'; import assert from 'node:assert/strict';
import { filterString, LOOKS, TEXT_EFFECTS, TRANSITIONS, fadeAt, resolveProps } from '../js/effects.js';
test('neutral color gives identity filter', () => assert.equal(filterString({ exposure: 0, contrast: 0, saturation: 100 }), 'brightness(1) contrast(1) saturate(1)'));
test('filter adds blur, hue and temperature parts', () => {
  const f = filterString({ exposure: 0.5, contrast: 20, saturation: 50, blur: 4, hue: 30, temperature: 20 });
  assert.match(f, /brightness\(1\.5\)/); assert.match(f, /contrast\(1\.2\)/); assert.match(f, /saturate\(0\.5\)/); assert.match(f, /blur\(4px\)/); assert.match(f, /hue-rotate\(30deg\)/); assert.match(f, /sepia\(/);
});
test('catalog sizes', () => { assert.equal(LOOKS.length, 8); assert.equal(TEXT_EFFECTS.length, 8); assert.equal(TRANSITIONS.length, 6); });
test('ids are kebab-case and unique', () => { for (const L of [LOOKS, TEXT_EFFECTS, TRANSITIONS]) { const ids = L.map(x => x.id); assert.equal(new Set(ids).size, ids.length); ids.forEach(i => assert.match(i, /^[a-z]+(-[a-z]+)*$/)); } });
test('fadeAt ramps in and out', () => {
  const c = { start: 10, in: 0, out: 5, props: { fadeIn: 1, fadeOut: 2 } };
  assert.equal(fadeAt(c, 10), 0); assert.equal(fadeAt(c, 11), 1); assert.equal(fadeAt(c, 10.5), 0.5);
  assert.equal(fadeAt(c, 14), 0.5); assert.equal(fadeAt({ start: 0, in: 0, out: 5, props: {} }, 2), 1);
});
test('look blends with clip props by intensity', () => {
  const r = resolveProps({ look: 'mono', lookAmount: 1, saturation: 100 });
  assert.equal(r.saturation, 0);
  const h = resolveProps({ look: 'mono', lookAmount: 0.5, saturation: 100 });
  assert.equal(h.saturation, 50);
});
