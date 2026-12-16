import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { search, mediaURL, normalize } from '../js/catalog.js';
const cat = normalize(JSON.parse(readFileSync(new URL('../media/catalog.json', import.meta.url))));
test('search is case-insensitive over category', () => { const r = search(cat.videos, 'CITY'); assert.ok(r.length >= 10); assert.ok(r.every(v => v.cat === 'city' || /city/i.test(v.title))); });
test('search with category filter', () => assert.ok(search(cat.videos, '', 'food').every(v => v.cat === 'food')));
test('no matches gives empty array', () => assert.deepEqual(search(cat.videos, 'zzzqqq'), []));
test('mediaURL prefers local file', () => { const v = cat.videos.find(v => v.local); assert.equal(mediaURL(v), v.local); const r = cat.videos.find(v => !v.local); assert.match(mediaURL(r), /^https:\/\/assets\.mixkit\.co/); });
test('normalize gives every item an id and kind', () => { for (const k of ['videos','music','sfx']) assert.ok(cat[k].every(i => i.id && i.kind)); });
