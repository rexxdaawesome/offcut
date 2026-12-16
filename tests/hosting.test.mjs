import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
const catalog = JSON.parse(readFileSync(new URL('../media/catalog.json', import.meta.url)));

// Apply Vercel redirects the way the platform does: first matching source wins.
function rewrite(path) {
  for (const r of vercel.redirects) {
    const names = [];
    const re = new RegExp('^' + r.source.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+?)'; }) + '$');
    const m = path.match(re);
    if (!m) continue;
    let out = r.destination;
    names.forEach((n, i) => { out = out.split(':' + n).join(m[i + 1]); });
    return out;
  }
  return null;
}

function items() {
  const out = [];
  JSON.stringify(catalog, (k, v) => { if (v && typeof v === 'object' && !Array.isArray(v) && (v.local || v.thumbLocal)) out.push(v); return v; });
  return out;
}

test('every bundled clip and thumbnail redirects to its Mixkit URL', () => {
  const list = items();
  assert.ok(list.length > 150);
  for (const it of list) {
    if (it.local) assert.equal(rewrite("/" + it.local), it.src, it.local);
    if (it.thumbLocal && it.thumb) assert.equal(rewrite('/' + it.thumbLocal), it.thumb, it.thumbLocal);
  }
});

import { needsCors } from '../js/catalog.js';

test('media that may come from another origin is requested with CORS so the canvas stays exportable', () => {
  assert.equal(needsCors('media/video/44818.mp4'), true);   // redirected to Mixkit when hosted
  assert.equal(needsCors('https://assets.mixkit.co/videos/1/1-360.mp4'), true);
  assert.equal(needsCors('blob:https://offcut-zeta.vercel.app/abc'), false);
  assert.equal(needsCors('data:image/png;base64,AAAA'), false);
  assert.equal(needsCors(''), false);
});

test('media is redirected to Mixkit, never proxied, so the CDN cannot cache partial ranges', () => {
  assert.equal((vercel.rewrites || []).filter((r) => r.source.startsWith('/media/')).length, 0);
  assert.ok(vercel.redirects.length > 4);
  for (const r of vercel.redirects) assert.equal(r.permanent, false, r.source);
});
