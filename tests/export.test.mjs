import test from 'node:test';
import assert from 'node:assert/strict';
import { exportSize, safeName, pickMime } from '../js/export.js';

test('exportSize keeps the aspect ratio with the short side at the chosen resolution', () => {
  assert.deepEqual(exportSize({ width: 1280, height: 720 }, '720p'), { width: 1280, height: 720 });
  assert.deepEqual(exportSize({ width: 1280, height: 720 }, '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(exportSize({ width: 720, height: 1280 }, '1080p'), { width: 1080, height: 1920 });
});

test('safeName strips path characters and adds one extension', () => {
  assert.equal(safeName('My/cut: v2', 'webm'), 'Mycut v2.webm');
  assert.equal(safeName('frame.jpg', 'jpg'), 'frame.jpg');
  assert.equal(safeName('  ', 'png'), 'Offcut.png');
});

test('pickMime returns null where MediaRecorder is missing', () => {
  assert.equal(pickMime(), null);
});
