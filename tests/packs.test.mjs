import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PACKS, packById, packMediaIds } from '../js/packs-data.js';
import { LOOKS, TEXT_EFFECTS, TRANSITIONS } from '../js/effects.js';

const cat = JSON.parse(readFileSync(new URL('../media/catalog.json', import.meta.url)));
const media = new Map([...cat.videos, ...cat.music, ...cat.sfx].map((m) => [m.id, m]));
const NAMES = ['Golden Hour Looks', 'Bold Titles', 'Social Captions', 'Smooth Transitions', 'Whoosh & Hit', 'Lo-fi Beats', 'Clean Lower Thirds', 'Glitch Kit'];

test('there are the 8 named packs, each with a unique id', () => {
  assert.deepEqual(PACKS.map((p) => p.name), NAMES);
  assert.equal(new Set(PACKS.map((p) => p.id)).size, 8);
});

test("every pack item references an id that exists", () => {
  const known = { look: LOOKS, text: TEXT_EFFECTS, transition: TRANSITIONS };
  for (const p of PACKS) for (const it of p.items) {
    if (known[it.type]) assert.ok(known[it.type].some((x) => x.id === it.id), `${p.id}: ${it.type} ${it.id}`);
    else assert.ok(media.has(it.id), `${p.id}: media ${it.id}`);
  }
});

test('media in packs is bundled, so packs work offline', () => {
  for (const id of PACKS.flatMap(packMediaIds)) assert.ok(media.get(id).local, id);
});

test('count matches items and the cover is a bundled catalog thumbnail', () => {
  const thumbs = new Set(cat.videos.map((v) => v.thumbLocal).filter(Boolean));
  for (const p of PACKS) {
    assert.equal(p.count, p.items.length, p.id);
    assert.ok(thumbs.has(p.cover), p.cover);
  }
});

test('packById finds a pack and returns undefined for unknown ids', () => {
  assert.equal(packById('glitch-kit').name, 'Glitch Kit');
  assert.equal(packById('nope'), undefined);
});

test('the downloadable packs/<id>.json files match the data', () => {
  for (const p of PACKS) assert.deepEqual(JSON.parse(readFileSync(new URL(`../packs/${p.id}.json`, import.meta.url))).items, p.items, p.id);
});

test('library toggles a pack in and out of localStorage', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const { getLibrary, toggleLibrary } = await import('../js/packs-library.js');
  assert.deepEqual(getLibrary(), []);
  assert.equal(toggleLibrary('lo-fi-beats'), true);
  assert.deepEqual(JSON.parse(mem.get('offcut.packs')), ['lo-fi-beats']);
  assert.equal(toggleLibrary('lo-fi-beats'), false);
  mem.set('offcut.packs', '{bad json');
  assert.deepEqual(getLibrary(), []);
  delete globalThis.localStorage;
});

test('searchPacks filters by kind and text, and can return nothing', async () => {
  const { searchPacks } = await import('../js/packs-data.js');
  assert.deepEqual(searchPacks('', 'music').map((p) => p.id), ['lo-fi-beats']);
  assert.ok(searchPacks('whoosh').some((p) => p.id === 'whoosh-and-hit'));
  assert.deepEqual(searchPacks('zzzz'), []);
});

test('pack items map to editor actions with their preset values', async () => {
  const { itemAction } = await import('../js/packs-editor.js');
  assert.deepEqual(itemAction({ type: 'look', id: 'mono', amount: 55 }).args, ['look', 'mono', { lookAmount: 0.55 }]);
  assert.deepEqual(itemAction({ type: 'transition', id: 'zoom', dur: 0.25 }).args, ['transition', 'zoom', { transitionDur: 0.25 }]);
  assert.equal(itemAction({ type: 'sfx', id: 's1489' }).fn, 'addMedia');
});
