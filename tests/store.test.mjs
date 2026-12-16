import test from 'node:test'; import assert from 'node:assert/strict';
import { openStore, MemoryStore } from '../js/store.js';
test('openStore resolves null when IndexedDB throws', async () => {
  globalThis.indexedDB = { open() { throw new Error('blocked'); } };
  assert.equal(await openStore(), null);
  delete globalThis.indexedDB;
});
test('openStore resolves null when IndexedDB is missing', async () => assert.equal(await openStore(), null));
test('MemoryStore round-trips projects sorted by update time', async () => {
  const s = new MemoryStore();
  await s.saveProject({ id: 'a', name: 'A', updated: 1, clips: [] });
  await s.saveProject({ id: 'b', name: 'B', updated: 2, clips: [] });
  assert.deepEqual((await s.listProjects()).map(p => p.id), ['b', 'a']);
  await s.deleteProject('b'); assert.equal((await s.getProject('b')), undefined);
});
import { fromTemplate, TEMPLATES } from '../js/templates.js';
test('every template builds a project whose clips reference its media', () => {
  for (const t of TEMPLATES) {
    const p = fromTemplate(t.id);
    for (const c of p.clips) if (c.mediaId) assert.ok(p.media.some(m => m.id === c.mediaId), `${t.id} ${c.mediaId}`);
  }
  assert.equal(fromTemplate('short').height, 1280);
});
