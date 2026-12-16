import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
const catalog = JSON.parse(readFileSync(new URL('../media/catalog.json', import.meta.url)));

// Apply Vercel rewrites the way the platform does: first matching source wins.
function rewrite(path) {
  for (const r of vercel.rewrites) {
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

test('every bundled clip and thumbnail rewrites to its Mixkit URL', () => {
  const list = items();
  assert.ok(list.length > 150);
  for (const it of list) {
    if (it.local) assert.equal(rewrite("/" + it.local), it.src, it.local);
    if (it.thumbLocal && it.thumb) assert.equal(rewrite('/' + it.thumbLocal), it.thumb, it.thumbLocal);
  }
});
