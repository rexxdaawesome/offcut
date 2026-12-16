// Starter projects. Media entries point at bundled Mixkit files.
import { createProject, addClip } from './timeline.js';
const M = {
  v41576: { id: 'v41576', kind: 'video', title: 'Mountain highway', src: 'media/video/41576.mp4', thumb: 'media/thumbs/41576.jpg' },
  v4401: { id: 'v4401', kind: 'video', title: 'Street crossing', src: 'media/video/4401.mp4', thumb: 'media/thumbs/4401.jpg' },
  v4530: { id: 'v4530', kind: 'video', title: 'Lavender field', src: 'media/video/4530.mp4', thumb: 'media/thumbs/4530.jpg' },
  v4840: { id: 'v4840', kind: 'video', title: 'Rooftop sunset', src: 'media/video/4840.mp4', thumb: 'media/thumbs/4840.jpg' },
  v2213: { id: 'v2213', kind: 'video', title: 'Waterfall', src: 'media/video/2213.mp4', thumb: 'media/thumbs/2213.jpg' },
  m738: { id: 'm738', kind: 'audio', title: 'Hip Hop 02', src: 'media/audio/m738.mp3' },
  m132: { id: 'm132', kind: 'audio', title: 'Hazy After Hours', src: 'media/audio/m132.mp3' },
  s1489: { id: 's1489', kind: 'audio', title: 'Air woosh', src: 'media/audio/s1489.mp3' },
};
const v = (mediaId, track, start, len, props = {}) => ({ mediaId, track, start, in: 0, out: len, kind: M[mediaId].kind, props });
const text = (start, len, text, effect, props = {}) => ({ mediaId: null, track: 'T1', start, in: 0, out: len, kind: 'text', props: { text, effect, size: 64, color: '#FFFFFF', x: 0.5, y: 0.78, ...props } });

export const TEMPLATES = [
  { id: 'blank', name: 'Blank project', note: '16:9, empty timeline' },
  { id: 'vlog', name: 'Vlog intro', note: '16:9 · title, three shots, music' },
  { id: 'short', name: 'Short', note: '9:16 vertical · captions' },
  { id: 'slideshow', name: 'Slideshow', note: '16:9 · dissolves and a soft look' },
];

export function fromTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
  let p = createProject(t.id === 'blank' ? 'Untitled project' : t.name);
  const use = (ids) => { p = { ...p, media: ids.map((i) => M[i]) }; };
  const add = (c) => { p = addClip(p, c); };
  if (t.id === 'vlog') {
    use(['v4530', 'v4401', 'v41576', 'm738', 's1489']);
    add(v('v4530', 'V1', 0, 4, { fadeIn: 0.5, look: 'golden-hour' })); add(v('v4401', 'V1', 4, 3.5, { transition: 'cross-dissolve' })); add(v('v41576', 'V1', 7.5, 4.5, { fadeOut: 1 }));
    add(text(0.6, 3, 'Summer, unedited', 'pop-in')); add(v('m738', 'A1', 0, 12, { volume: 70, fadeOut: 1.5 })); add(v('s1489', 'A2', 3.6, 1.2));
  } else if (t.id === 'short') {
    p = { ...p, width: 720, height: 1280 };
    use(['v4840', 'v4401', 'm132']);
    add(v('v4840', 'V1', 0, 4)); add(v('v4401', 'V1', 4, 4, { transition: 'push' }));
    add(text(0.3, 3.5, 'POV: golden hour hits', 'karaoke', { y: 0.7, size: 56 })); add(text(4.2, 3.5, 'and the city wakes up', 'karaoke', { y: 0.7, size: 56 }));
    add(v('m132', 'A1', 0, 8, { volume: 60, fadeOut: 1 }));
  } else if (t.id === 'slideshow') {
    use(['v2213', 'v4530', 'v41576', 'm132']);
    ['v2213', 'v4530', 'v41576'].forEach((id, i) => add(v(id, 'V1', i * 4, 4, { look: 'faded-film', transition: i ? 'cross-dissolve' : undefined, fadeIn: i ? 0 : 1 })));
    add(text(0.5, 3, 'Weekend away', 'slide-up')); add(v('m132', 'A1', 0, 12, { fadeOut: 2 }));
  }
  return p;
}
