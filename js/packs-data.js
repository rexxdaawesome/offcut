// Offcut asset packs. Looks, titles and transitions are Offcut presets; sound and music packs list bundled Mixkit files.
const T = (id, name, props) => ({ type: 'text', id, name, props });
const L = (id, name, amount = 100) => ({ type: 'look', id, name, amount });
const X = (id, name, dur = 0.8) => ({ type: 'transition', id, name, dur });
const S = (id, name) => ({ type: 'sfx', id, name });
const M = (id, name) => ({ type: 'music', id, name });

const raw = [
  { id: 'golden-hour-looks', name: 'Golden Hour Looks', kind: 'looks', cover: 'media/thumbs/41576.jpg', preview: 'media/video/41576.mp4',
    blurb: 'Five warm grades for travel and outdoor footage. Each one applies at a set strength you can change in Effect Controls.',
    items: [L('golden-hour', 'Golden hour'), L('golden-hour', 'Golden hour, soft', 55), L('warm-vintage', 'Warm vintage'), L('faded-film', 'Faded film', 80), L('teal-orange', 'Sunset teal and orange', 70), L('matte', 'Warm matte', 60)] },
  { id: 'bold-titles', name: 'Bold Titles', kind: 'titles', cover: 'media/thumbs/49845.jpg',
    blurb: 'Big, heavy titles for intros and chapter cards. Add one at the playhead and type over it.',
    items: [T('pop-in', 'Pop title', { text: 'Big news', size: 120, color: '#FFFFFF' }), T('slide-up', 'Rise up', { text: 'Chapter one', size: 96, color: '#FFFFFF' }),
      T('outline', 'Outline', { text: 'LOUD', size: 140, color: '#FFE45C' }), T('neon', 'Neon sign', { text: 'Open late', size: 104, color: '#B39BFF' }),
      T('pop-in', 'Pop, lilac', { text: 'Watch this', size: 110, color: '#B39BFF' })] },
  { id: 'social-captions', name: 'Social Captions', kind: 'titles', cover: 'media/thumbs/4530.jpg',
    blurb: 'Caption styles sized for Shorts, Reels and TikTok. They sit in the lower third, clear of the app buttons.',
    items: [T('karaoke', 'Word highlight', { text: 'this is how I edit every video', size: 60, color: '#FFFFFF', y: 0.78 }),
      T('typewriter', 'Typed caption', { text: 'wait for it…', size: 56, color: '#FFFFFF', y: 0.78 }),
      T('pop-in', 'Pop caption', { text: 'no way', size: 72, color: '#FFE45C', y: 0.75 }),
      T('outline', 'Outlined caption', { text: 'part 2', size: 64, color: '#FFFFFF', y: 0.8 })] },
  { id: 'smooth-transitions', name: 'Smooth Transitions', kind: 'transitions', cover: 'media/thumbs/31562.jpg', preview: 'media/video/31562.mp4',
    blurb: 'Six transitions with timings that feel right out of the box. Select the clip after the cut, then click one.',
    items: [X('cross-dissolve', 'Soft dissolve', 1), X('dip-to-black', 'Dip to black', 0.8), X('dip-to-white', 'Flash', 0.4), X('wipe-left', 'Wipe', 0.6), X('push', 'Push', 0.5), X('zoom', 'Zoom punch', 0.35)] },
  { id: 'whoosh-and-hit', name: 'Whoosh & Hit', kind: 'sound', cover: 'media/thumbs/47282.jpg', credit: 'Sound effects from Mixkit, free under the Mixkit License.',
    blurb: 'Whooshes, sweeps and hits to sell your cuts. Put one under each transition.',
    items: [S('s1489', 'Air woosh'), S('s1490', 'Fast whoosh'), S('s1491', 'Arrow whoosh'), S('s1492', 'Cinematic whoosh'), S('s166', 'Small sweep'), S('s1714', 'Rocket whoosh'), S('s2608', 'Air zoom'), S('s2909', 'Trailer impact'), S('s488', 'Heartbeat swoosh')] },
  { id: 'lo-fi-beats', name: 'Lo-fi Beats', kind: 'music', cover: 'media/thumbs/4401.jpg', credit: 'Music from Mixkit, free under the Mixkit License.',
    blurb: 'Laid-back tracks for vlogs, study videos and b-roll. Each one is long enough for a full video.',
    items: [M('m132', 'Hazy After Hours'), M('m738', 'Hip Hop 02'), M('m580', 'Sun and His Daughter'), M('m130', 'Tech House vibes'), M('m32', 'Driving Ambition')] },
  { id: 'clean-lower-thirds', name: 'Clean Lower Thirds', kind: 'titles', cover: 'media/thumbs/4840.jpg',
    blurb: 'Name and role tags for interviews and talking heads. Two lines: name first, then what they do.',
    items: [T('lower-third', 'Classic', { text: 'Your name\nWhat you do', size: 44, color: '#FFFFFF' }), T('lower-third', 'Lilac', { text: 'Sam Rivera\nFood writer', size: 44, color: '#B39BFF' }),
      T('lower-third', 'Blue', { text: 'Ana Ortiz\nDirector', size: 44, color: '#3D8BFF' }), T('slide-up', 'Location tag', { text: 'Lisbon, Portugal', size: 40, color: '#FFFFFF', y: 0.86 })] },
  { id: 'glitch-kit', name: 'Glitch Kit', kind: 'looks', cover: 'media/thumbs/31497.jpg', preview: 'media/video/31497.mp4', credit: 'Sound effects from Mixkit, free under the Mixkit License.',
    blurb: 'Digital glitch titles, cold grades, hard transitions and retro bleeps for tech and gaming edits.',
    items: [T('glitch', 'Glitch title', { text: 'SYSTEM ERROR', size: 96, color: '#FFFFFF' }), T('glitch', 'Glitch, lilac', { text: 'loading…', size: 72, color: '#B39BFF' }),
      L('cool-night', 'Cold screen'), L('mono', 'Monochrome'), X('zoom', 'Zoom glitch', 0.25), X('push', 'Hard push', 0.3), S('s212', 'Retro notification'), S('s1000', 'Retro alarm'), S('s213', 'Game over')] },
];

export const KINDS = [['', 'All packs'], ['looks', 'Looks'], ['titles', 'Titles'], ['transitions', 'Transitions'], ['sound', 'Sound effects'], ['music', 'Music']];
export const PACKS = raw.map((p) => ({ ...p, count: p.items.length }));
export const packById = (id) => PACKS.find((p) => p.id === id);
export const packMediaIds = (p) => p.items.filter((i) => i.type === 'sfx' || i.type === 'music').map((i) => i.id);
/** Short meta line for a card, e.g. "6 looks" or "9 sound effects". */
export function packMeta(p) {
  const n = { look: 'look', text: 'title', transition: 'transition', sfx: 'sound effect', music: 'track' };
  const counts = {}; for (const i of p.items) counts[i.type] = (counts[i.type] || 0) + 1;
  return Object.entries(counts).map(([k, v]) => `${v} ${n[k]}${v > 1 ? 's' : ''}`).join(', ');
}
/** Search packs by name, blurb or item names, then filter by kind. */
export function searchPacks(q = '', kind = '') {
  const s = q.trim().toLowerCase();
  return PACKS.filter((p) => (!kind || p.kind === kind) && (!s || [p.name, p.blurb, ...p.items.map((i) => i.name)].join(' ').toLowerCase().includes(s)));
}
