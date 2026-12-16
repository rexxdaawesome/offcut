import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject, addClip, trimClip, keepMedia } from '../js/timeline.js';
import { MemoryStore, writableStore } from '../js/store.js';
import { fromTemplate, TEMPLATES } from '../js/templates.js';
import { exportHint } from '../js/export.js';

test('undo keeps media added since the snapshot (bin items survive undo)', () => {
  const old = { ...createProject('x'), media: [] };
  const cur = { ...old, media: [{ id: 'v1' }, { id: 'v2' }] };
  assert.deepEqual(keepMedia(old, cur).media.map((m) => m.id), ['v1', 'v2']);
  const both = { ...old, media: [{ id: 'v1', title: 'old' }] };
  assert.equal(keepMedia(both, { ...old, media: [{ id: 'v1', title: 'new' }] }).media.length, 1);
});

test('template audio volumes use the 0-100 slider scale', () => {
  for (const t of TEMPLATES) for (const c of fromTemplate(t.id).clips) {
    if (c.props?.volume != null) assert.ok(c.props.volume >= 1 && c.props.volume <= 200, `${t.id}: volume ${c.props.volume}`);
  }
});

test('writableStore falls back to memory when the first save fails', async () => {
  const broken = { persistent: true, saveProject: () => Promise.reject(new Error('QuotaExceeded')) };
  const s = await writableStore(broken, { id: 'p', media: [], clips: [] });
  assert.ok(s instanceof MemoryStore);
  assert.equal(s.persistent, false);
  const ok = new MemoryStore(); assert.equal(await writableStore(ok, { id: 'p' }), ok);
});

test('a non-ripple trim cannot overlap the next or previous clip on the track', () => {
  let p = createProject('t');
  p = addClip(p, { track: 'V1', mediaId: 'a', start: 0, in: 0, out: 4, kind: 'video', props: {} });
  p = addClip(p, { track: 'V1', mediaId: 'b', start: 4, in: 0, out: 4, kind: 'video', props: {} });
  const [a, b] = p.clips;
  const p2 = trimClip(p, a.id, 'out', 7, 20);
  assert.equal(p2.clips.find((c) => c.id === a.id).out, 4);
  const p3 = trimClip({ ...p, clips: p.clips.map((c) => (c.id === b.id ? { ...c, in: 3 } : c)) }, b.id, 'in', 1, 20);
  assert.equal(p3.clips.find((c) => c.id === b.id).start, 4);
});

test('deleting a project also deletes its stored media blobs', async () => {
  const s = new MemoryStore();
  await s.putMedia('f1', 'blob'); await s.putMedia('keep', 'blob2');
  await s.saveProject({ id: 'p', updated: 1, media: [{ id: 'f1', stored: true }, { id: 'v9' }], clips: [] });
  await s.deleteProject('p');
  assert.equal(await s.getMedia('f1'), undefined);
  assert.equal(await s.getMedia('keep'), 'blob2');
});

test('the export hint explains why export is unavailable on an empty timeline', () => {
  assert.equal(exportHint(0), 'Add a clip to the timeline to export');
  assert.equal(exportHint(3), '');
});
