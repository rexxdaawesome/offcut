import test from 'node:test'; import assert from 'node:assert/strict';
import { formatTC } from '../js/time.js';
import { createProject, addClip, moveClip, trimClip, splitAt, rippleDelete, clipsAt, projectDuration, addMarker, History } from '../js/timeline.js';

const base = () => addClip(createProject('t'), { id: 'a', track: 'V1', mediaId: 'm', start: 0, in: 0, out: 10, kind: 'video', props: {} });

test('formatTC', () => { assert.equal(formatTC(6.9), '00:00:06:27'); assert.equal(formatTC(3725.5), '01:02:05:15'); });
test('createProject has five tracks', () => assert.deepEqual(createProject('x').tracks.map(t => t.id), ['T1','V2','V1','A1','A2']));
test('splitAt divides a clip', () => {
  const p = splitAt(base(), 4);
  const cs = p.clips.filter(c => c.track === 'V1').sort((a,b)=>a.start-b.start);
  assert.equal(cs.length, 2);
  assert.deepEqual([cs[0].start, cs[0].in, cs[0].out], [0, 0, 4]);
  assert.deepEqual([cs[1].start, cs[1].in, cs[1].out], [4, 4, 10]);
  assert.notEqual(cs[0].id, cs[1].id);
});
test('splitAt at an edge or empty space does nothing', () => {
  const p = base();
  assert.equal(splitAt(p, 0), p); assert.equal(splitAt(p, 10), p); assert.equal(splitAt(p, 50), p);
});
test('rippleDelete closes the gap', () => {
  let p = addClip(base(), { id: 'b', track: 'V1', mediaId: 'm', start: 10, in: 0, out: 5, kind: 'video', props: {} });
  p = rippleDelete(p, 'a');
  assert.equal(p.clips.length, 1); assert.equal(p.clips[0].start, 0);
});
test('moveClip snaps to nearby edges', () => {
  let p = addClip(base(), { id: 'b', track: 'V2', mediaId: 'm', start: 30, in: 0, out: 5, kind: 'video', props: {} });
  p = moveClip(p, 'b', 'V2', 10.08);
  assert.equal(p.clips.find(c => c.id === 'b').start, 10);
});
test('moveClip never overlaps on a track', () => {
  let p = addClip(base(), { id: 'b', track: 'V2', mediaId: 'm', start: 30, in: 0, out: 5, kind: 'video', props: {} });
  p = moveClip(p, 'b', 'V1', 3, false);
  assert.equal(p.clips.find(c => c.id === 'b').start, 10);
});
test('trimClip changes in and out', () => {
  let p = trimClip(base(), 'a', 'in', 2);
  let c = p.clips[0]; assert.deepEqual([c.start, c.in, c.out], [2, 2, 10]);
  p = trimClip(p, 'a', 'out', 8); c = p.clips[0]; assert.equal(c.out, 8);
});
test('functions do not mutate input', () => { const p = base(); const s = JSON.stringify(p); splitAt(p, 3); rippleDelete(p,'a'); assert.equal(JSON.stringify(p), s); });
test('clipsAt and duration and markers', () => {
  const p = addMarker(base(), 2, 'Hook');
  assert.equal(clipsAt(p, 5).length, 1); assert.equal(clipsAt(p, 10).length, 0);
  assert.equal(projectDuration(p), 10); assert.equal(p.markers[0].label, 'Hook');
});
test('History undo/redo', () => {
  const h = new History(); const a = createProject('a'), b = base(), c = splitAt(b, 3);
  h.push(a); h.push(b); h.push(c);
  assert.equal(h.undo(), b); assert.equal(h.undo(), a); assert.equal(h.canUndo, false);
  assert.equal(h.redo(), b);
});
import { insertClip, overwriteClip, shiftAfter, editPoints } from '../js/timeline.js';
test('insertClip at playhead splits and pushes later clips right', () => {
  const p = insertClip(base(), { id: 'n', track: 'V1', mediaId: 'm2', in: 0, out: 3, kind: 'video', props: {} }, 4);
  const cs = p.clips.filter(c => c.track === 'V1').sort((a,b)=>a.start-b.start).map(c => [c.mediaId, c.start, c.in, c.out]);
  assert.deepEqual(cs, [['m',0,0,4],['m2',4,0,3],['m',7,4,10]]);
});
test('overwriteClip replaces the covered range', () => {
  const p = overwriteClip(base(), { id: 'n', track: 'V1', mediaId: 'm2', in: 0, out: 3, kind: 'video', props: {} }, 4);
  const cs = p.clips.filter(c => c.track === 'V1').sort((a,b)=>a.start-b.start).map(c => [c.mediaId, c.start, c.in, c.out]);
  assert.deepEqual(cs, [['m',0,0,4],['m2',4,0,3],['m',7,7,10]]);
});
test('shiftAfter moves clips on a track that start at or after t', () => {
  let p = addClip(base(), { id: 'b', track: 'V1', mediaId: 'm', start: 12, in: 0, out: 2, kind: 'video', props: {} });
  p = shiftAfter(p, 'V1', 11, -2); assert.equal(p.clips.find(c => c.id === 'b').start, 10);
});
test('editPoints lists sorted unique clip edges', () => {
  const p = addClip(base(), { id: 'b', track: 'A1', mediaId: 'a', start: 2, in: 0, out: 8, kind: 'audio', props: {} });
  assert.deepEqual(editPoints(p), [0, 2, 10]);
});
