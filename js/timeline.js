// Pure timeline model. Every function returns a new project and never mutates its input.
export const TRACKS = [
  { id: 'T1', kind: 'text' }, { id: 'V2', kind: 'video' }, { id: 'V1', kind: 'video' },
  { id: 'A1', kind: 'audio' }, { id: 'A2', kind: 'audio' },
];
const EPS = 1e-6;
let seq = 0;
export const uid = (p = 'c') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const dur = (c) => c.out - c.in;
export const end = (c) => c.start + dur(c);

export function createProject(name = 'Untitled project') {
  return {
    id: uid('p'), name, fps: 30, width: 1280, height: 720,
    tracks: TRACKS.map((t) => ({ ...t, muted: false, solo: false, hidden: false, locked: false })),
    clips: [], markers: [], media: [], updated: Date.now(),
  };
}
const withClips = (p, clips) => ({ ...p, clips });
const trackClips = (p, track, exceptId) => p.clips.filter((c) => c.track === track && c.id !== exceptId).sort((a, b) => a.start - b.start);

// Place `start` so a clip of length d does not overlap others on the track: push right past blockers.
function freeStart(p, track, start, d, exceptId) {
  let s = Math.max(0, start);
  for (let guard = 0; guard < 500; guard++) {
    const hit = trackClips(p, track, exceptId).find((o) => s < end(o) - EPS && s + d > o.start + EPS);
    if (!hit) return s;
    s = end(hit);
  }
  return s;
}

export function addClip(p, clip) {
  const c = { props: {}, ...clip, id: clip.id || uid() };
  c.start = freeStart(p, c.track, c.start ?? 0, dur(c), c.id);
  return withClips(p, [...p.clips, c]);
}

export function updateClip(p, id, patch) {
  return withClips(p, p.clips.map((c) => (c.id === id ? { ...c, ...patch, props: { ...c.props, ...(patch.props || {}) } } : c)));
}

export function snapPoints(p, exceptId) {
  const pts = [0];
  for (const c of p.clips) if (c.id !== exceptId) pts.push(c.start, end(c));
  for (const m of p.markers) pts.push(m.t);
  return pts;
}

export function moveClip(p, id, track, start, snap = true, tol = 0.1, playhead) {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  let s = Math.max(0, start);
  if (snap) {
    const pts = snapPoints(p, id); if (playhead != null) pts.push(playhead);
    let best = null;
    for (const pt of pts) for (const off of [0, dur(c)]) {
      const d = Math.abs(s + off - pt);
      if (d <= tol && (!best || d < best.d)) best = { d, s: pt - off };
    }
    if (best) s = Math.max(0, best.s);
  }
  s = freeStart(p, track, s, dur(c), id);
  return withClips(p, p.clips.map((x) => (x.id === id ? { ...x, track, start: s } : x)));
}

/** A history snapshot with the media bin kept as it is now: media is not part of undo. */
export function keepMedia(snapshot, current) {
  const ids = new Set(current.media.map((m) => m.id));
  return { ...snapshot, media: [...current.media, ...snapshot.media.filter((m) => !ids.has(m.id))] };
}

/** Trims one edge. Without ripple the clip cannot grow into its neighbours on the same track. */
export function trimClip(p, id, edge, t, srcDuration = Infinity) {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  const min = 1 / 30;
  const same = p.clips.filter((x) => x.track === c.track && x.id !== id);
  if (edge === 'in') {
    const prevEnd = Math.max(0, ...same.filter((x) => end(x) <= c.start + 1e-6).map(end));
    t = Math.max(t, prevEnd);
    const nin = Math.min(Math.max(0, c.in + (t - c.start)), c.out - min);
    return updateClip(p, id, { in: nin, start: c.start + (nin - c.in) });
  }
  const nextStart = Math.min(Infinity, ...same.filter((x) => x.start >= end(c) - 1e-6).map((x) => x.start));
  t = Math.min(t, nextStart);
  const nout = Math.max(c.in + min, Math.min(srcDuration, c.in + (t - c.start)));
  return updateClip(p, id, { out: nout });
}

export function splitAt(p, t, trackIds) {
  const hits = p.clips.filter((c) => (!trackIds || trackIds.includes(c.track)) && t > c.start + EPS && t < end(c) - EPS);
  if (!hits.length) return p;
  const out = [];
  for (const c of p.clips) {
    if (!hits.includes(c)) { out.push(c); continue; }
    const cut = c.in + (t - c.start);
    out.push({ ...c, out: cut, props: { ...c.props, fadeOut: 0 } });
    out.push({ ...c, id: uid(), start: t, in: cut, props: { ...c.props, fadeIn: 0 } });
  }
  return withClips(p, out);
}

export function removeClip(p, id) { return withClips(p, p.clips.filter((c) => c.id !== id)); }

export function rippleDelete(p, id) {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  const d = dur(c), e = end(c);
  return withClips(p, p.clips.filter((x) => x.id !== id).map((x) => (x.track === c.track && x.start >= e - EPS ? { ...x, start: x.start - d } : x)));
}

export const clipsAt = (p, t) => p.clips.filter((c) => t >= c.start - EPS && t < end(c) - EPS);
export const projectDuration = (p) => p.clips.reduce((m, c) => Math.max(m, end(c)), 0);
export const addMarker = (p, t, label = 'Marker') => ({ ...p, markers: [...p.markers, { id: uid('m'), t, label }].sort((a, b) => a.t - b.t) });
export const updateTrack = (p, id, patch) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

export class History {
  constructor(limit = 200) { this.stack = []; this.i = -1; this.limit = limit; }
  push(p, label = 'Edit') {
    this.stack = this.stack.slice(0, this.i + 1);
    this.stack.push({ p, label, at: Date.now() });
    if (this.stack.length > this.limit) this.stack.shift();
    this.i = this.stack.length - 1;
  }
  get canUndo() { return this.i > 0; }
  get canRedo() { return this.i < this.stack.length - 1; }
  undo() { if (this.canUndo) this.i--; return this.stack[this.i]?.p; }
  redo() { if (this.canRedo) this.i++; return this.stack[this.i]?.p; }
  jump(i) { this.i = Math.max(0, Math.min(i, this.stack.length - 1)); return this.stack[this.i].p; }
}

export const shiftAfter = (p, track, t, delta) =>
  withClips(p, p.clips.map((c) => (c.track === track && c.start >= t - EPS ? { ...c, start: Math.max(0, c.start + delta) } : c)));

// Insert: cut at t on the track, push everything after right, place the clip at t.
export function insertClip(p, clip, t) {
  let q = splitAt(p, t, [clip.track]);
  q = shiftAfter(q, clip.track, t, dur(clip));
  return withClips(q, [...q.clips, { props: {}, ...clip, id: clip.id || uid(), start: t }]);
}

// Overwrite: clear [t, t+dur) on the track, then place the clip.
export function overwriteClip(p, clip, t) {
  const e = t + dur(clip);
  let q = splitAt(splitAt(p, t, [clip.track]), e, [clip.track]);
  q = withClips(q, q.clips.filter((c) => !(c.track === clip.track && c.start >= t - EPS && end(c) <= e + EPS)));
  return withClips(q, [...q.clips, { props: {}, ...clip, id: clip.id || uid(), start: t }]);
}

export const editPoints = (p) => [...new Set(p.clips.flatMap((c) => [+c.start.toFixed(4), +end(c).toFixed(4)]))].sort((a, b) => a - b);
