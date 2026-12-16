// Offcut editor: state, panels, timeline interaction, playback and autosave.
import { logoSVG } from './brand.js';
import { esc, toast } from './ui.js';
import * as TL from './timeline.js';
import { formatTC, formatShort } from './time.js';
import { openStore, MemoryStore, writableStore } from './store.js';
import { fromTemplate } from './templates.js';
import { TEXT_EFFECTS, LOOKS, TRANSITIONS, filterString } from './effects.js';
import { renderFrame } from './render.js';
import { take } from './queue.js';
import { setupExport, exportHint } from './export.js';
import { setupPacks } from './packs-editor.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
$('#home-logo').innerHTML = logoSVG(22);

// ---------------------------------------------------------------- state
const S = {
  project: null, history: new TL.History(), store: null,
  sel: null, binSel: null, t: 0, playing: false, tool: 'select', zoom: 60, snap: true,
  target: { video: 'V1', audio: 'A1', text: 'T1' }, srcIO: {}, quality: 1,
};
const pool = new Map(); // clip id -> { el, failed, title, src }
const urls = new Map(); // media id -> object URL for stored files
const canvas = $('#screen'), ctx = canvas.getContext('2d');
let audio = null; // { ac, master, aL, aR, nodes: WeakMap }

const media = (id) => S.project.media.find((m) => m.id === id);
const clip = (id) => S.project.clips.find((c) => c.id === id);
const duration = () => TL.projectDuration(S.project);
const kindOfTrack = (id) => S.project.tracks.find((t) => t.id === id)?.kind;
const fits = (mkind, track) => ({ video: 'video', image: 'video', audio: 'audio', text: 'text' }[mkind] === kindOfTrack(track));

// ---------------------------------------------------------------- commit / save
let saveT;
function commit(label = 'Edit', opts = {}) {
  S.project = { ...S.project, updated: Date.now() };
  S.history.push(S.project, label);
  scheduleSave();
  renderAll(opts);
}
function scheduleSave() {
  $('#save-state').textContent = 'Saving…';
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try {
      const th = document.createElement('canvas'); th.width = 320; th.height = Math.round(320 * S.project.height / S.project.width);
      th.getContext('2d').drawImage(canvas, 0, 0, th.width, th.height);
      let thumb = ''; try { thumb = th.toDataURL('image/jpeg', 0.7); } catch { /* tainted canvas */ }
      await S.store.saveProject({ ...S.project, thumb });
      $('#save-state').textContent = S.store.persistent ? 'Saved' : 'Not saved (storage blocked)';
    } catch (e) { $('#save-state').textContent = "Couldn't save"; }
  }, 700);
}
function undo() { if (!S.history.canUndo) return; S.project = TL.keepMedia(S.history.undo(), S.project); afterJump(); }
function redo() { if (!S.history.canRedo) return; S.project = TL.keepMedia(S.history.redo(), S.project); afterJump(); }
function afterJump() { if (S.sel && !clip(S.sel)) S.sel = null; scheduleSave(); renderAll(); }

// ---------------------------------------------------------------- media
function srcFor(m) {
  if (m.stored) return urls.get(m.id) || '';
  return m.src;
}
async function hydrateStored() {
  for (const m of S.project.media) if (m.stored && !urls.has(m.id)) {
    const blob = await S.store.getMedia(m.id).catch(() => null);
    if (blob) urls.set(m.id, URL.createObjectURL(blob));
  }
}
function makeEl(m) {
  const src = srcFor(m);
  let el;
  if (m.kind === 'image') { el = new Image(); }
  else { el = document.createElement(m.kind === 'audio' ? 'audio' : 'video'); el.preload = 'auto'; el.playsInline = true; }
  if (/^https?:/.test(src) && !src.startsWith(location.origin)) el.crossOrigin = 'anonymous';
  el.src = src || 'about:invalid';
  return el;
}
// Reads duration and a thumbnail for a media entry. Marks it offline when it can't load.
function probe(m) {
  return new Promise((done) => {
    if (m.kind === 'image') {
      const im = makeEl(m); im.onload = () => { m.duration = m.duration || 5; m.w = im.naturalWidth; m.h = im.naturalHeight; if (!m.thumb) m.thumb = srcFor(m); m.offline = false; done(); };
      im.onerror = () => { m.offline = true; done(); }; return;
    }
    const el = makeEl(m);
    el.muted = true;
    const fail = () => { m.offline = true; done(); };
    el.onerror = fail;
    el.onloadedmetadata = () => {
      m.duration = el.duration; m.offline = false;
      if (m.kind === 'video') { m.w = el.videoWidth; m.h = el.videoHeight; }
      if (m.kind === 'video' && !m.thumb) {
        el.currentTime = Math.min(1, el.duration / 2);
        el.onseeked = () => { try { const c = document.createElement('canvas'); c.width = 192; c.height = 108; c.getContext('2d').drawImage(el, 0, 0, 192, 108); m.thumb = c.toDataURL('image/jpeg', 0.7); } catch {} done(); };
      } else done();
    };
    setTimeout(() => { if (m.duration == null && m.offline == null) fail(); }, 15000);
  });
}
async function addMedia(list) {
  const added = [];
  for (const m of list) {
    if (S.project.media.some((x) => x.id === m.id)) continue;
    S.project = { ...S.project, media: [...S.project.media, m] };
    added.push(m);
  }
  renderBin();
  await Promise.all(added.map(probe));
  renderBin(); renderTimeline();
  if (added.length) scheduleSave();
  return added;
}
async function importFiles(files) {
  const list = [];
  for (const f of files) {
    const kind = f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : f.type.startsWith('image') ? 'image' : null;
    if (!kind) { toast(`${f.name} isn't a video, audio or image file.`); continue; }
    const id = TL.uid('f');
    try { await S.store.putMedia(id, f); } catch { toast('This file is too big to keep in browser storage. It works until you close the tab.'); }
    urls.set(id, URL.createObjectURL(f));
    list.push({ id, kind, title: f.name, stored: true });
  }
  if (list.length) { await addMedia(list); toast(`Imported ${list.length} file${list.length > 1 ? 's' : ''}`); }
}

// Keep one element per clip, so two clips of the same file can play at different times.
function syncPool() {
  const live = new Set();
  for (const c of S.project.clips) {
    if (c.kind === 'text') continue;
    live.add(c.id);
    const m = media(c.mediaId);
    const want = m ? srcFor(m) : '';
    let e = pool.get(c.id);
    if (e && e.src === want) continue;
    if (e) { e.el.pause?.(); }
    if (!m) { pool.set(c.id, { failed: true, title: 'Missing media', src: want }); continue; }
    const el = makeEl(m);
    e = { el, src: want, failed: !!m.offline, title: m.title };
    el.onerror = () => { e.failed = true; m.offline = true; renderTimeline(); renderBin(); };
    el.onloadeddata = () => { if (e.failed) { e.failed = false; m.offline = false; renderTimeline(); } };
    pool.set(c.id, e);
    if (audio && el.tagName !== 'IMG') route(el);
  }
  for (const [id, e] of pool) if (!live.has(id)) { e.el?.pause?.(); pool.delete(id); }
}

// ---------------------------------------------------------------- audio graph (created on first gesture)
function ensureAudio() {
  if (audio) { if (audio.ac.state === 'suspended') audio.ac.resume(); return audio; }
  try {
    const ac = new AudioContext();
    const master = ac.createGain(); master.connect(ac.destination);
    const split = ac.createChannelSplitter(2); master.connect(split);
    const aL = ac.createAnalyser(), aR = ac.createAnalyser(); aL.fftSize = aR.fftSize = 1024;
    split.connect(aL, 0); split.connect(aR, 1);
    audio = { ac, master, aL, aR, routed: new WeakSet() };
    for (const e of pool.values()) if (e.el && e.el.tagName !== 'IMG') route(e.el);
  } catch { /* no Web Audio: elements play directly */ }
  return audio;
}
function route(el) {
  if (!audio || audio.routed.has(el)) return;
  try { audio.ac.createMediaElementSource(el).connect(audio.master); audio.routed.add(el); } catch { /* already routed */ }
}
const peak = (an) => { const a = new Float32Array(an.fftSize); an.getFloatTimeDomainData(a); let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m; };
const meterH = (v) => `${Math.max(0, Math.min(100, ((20 * Math.log10(v || 1e-6) + 48) / 48) * 100))}%`;

// ---------------------------------------------------------------- playback
let playWall = 0, playFrom = 0;
function play() {
  if (S.playing) return;
  if (duration() <= 0) return toast('Add a clip to the timeline first.');
  if (S.t >= duration() - 0.02) S.t = 0;
  ensureAudio();
  S.playing = true; playWall = performance.now(); playFrom = S.t;
  $('#play-btn').classList.add('on'); $('#play-btn').setAttribute('aria-label', 'Pause');
}
function pause() {
  if (!S.playing) return;
  S.playing = false;
  for (const e of pool.values()) e.el?.pause?.();
  $('#play-btn').classList.remove('on'); $('#play-btn').setAttribute('aria-label', 'Play');
  renderTimeUI();
}
function seek(t) { S.t = Math.max(0, Math.min(t, Math.max(duration(), 0))); if (S.playing) { playWall = performance.now(); playFrom = S.t; } renderTimeUI(); }
const solo = () => S.project.tracks.filter((t) => t.solo).map((t) => t.id);
function trackAudible(id) { const tr = S.project.tracks.find((t) => t.id === id); const so = solo(); return tr && !tr.muted && (!so.length || so.includes(id)); }

function syncMedia() {
  const t = S.t;
  for (const c of S.project.clips) {
    if (c.kind === 'text') continue;
    const e = pool.get(c.id); if (!e || !e.el || e.failed || e.el.tagName === 'IMG') continue;
    const el = e.el, active = t >= c.start && t < TL.end(c), want = c.in + (t - c.start);
    const tr = S.project.tracks.find((x) => x.id === c.track);
    const vol = ((c.props.volume ?? 100) / 100) * ((tr?.volume ?? 100) / 100) * TL_fade(c, t);
    el.volume = Math.max(0, Math.min(1, vol));
    el.muted = !trackAudible(c.track) || (c.kind === 'video' && c.props.mute);
    if (active) {
      if (S.playing) {
        if (el.paused) { if (Math.abs(el.currentTime - want) > 0.05) el.currentTime = want; el.play().catch(() => {}); }
        else if (Math.abs(el.currentTime - want) > 0.2) el.currentTime = want;
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - want) > 0.02 && !el.seeking) el.currentTime = want;
      }
    } else {
      if (!el.paused) el.pause();
      // Pre-roll the next clip so it starts on time.
      if (c.start > t && c.start - t < 1 && Math.abs(el.currentTime - c.in) > 0.05 && !el.seeking) el.currentTime = c.in;
    }
  }
}
function TL_fade(c, t) { const local = t - c.start, d = TL.dur(c), fi = c.props.fadeIn || 0, fo = c.props.fadeOut || 0; let a = 1; if (fi && local < fi) a = Math.min(a, local / fi); if (fo && local > d - fo) a = Math.min(a, (d - local) / fo); return Math.max(0, a); }

function hiddenTracks() { return new Set(S.project.tracks.filter((t) => t.hidden).map((t) => t.id)); }
function frame(now) {
  if (S.playing) {
    S.t = playFrom + (now - playWall) / 1000;
    if (S.t >= duration()) { S.t = duration(); pause(); }
    renderTimeUI();
  }
  syncMedia();
  renderFrame(ctx, S.project, S.t, pool, canvas.width, canvas.height, hiddenTracks());
  if (audio) { $('#mL').style.height = meterH(peak(audio.aL)); $('#mR').style.height = meterH(peak(audio.aR)); }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- render: all
function renderAll(opts = {}) {
  syncPool();
  $('#proj-name').value = S.project.name;
  $('#pm-title').textContent = `Program: ${S.project.name}`;
  $('#seq-title').textContent = S.project.name;
  $('#bin-title').textContent = `Project: ${S.project.name}`;
  sizeCanvas();
  renderBin(); renderTimeline(); renderTimeUI(); renderHistory(); renderMarkers(); renderMixer();
  if (!opts.keepEC) renderEC();
  const empty = duration() <= 0;
  const ex = $('#export-video'), hint = exportHint(duration()); ex.disabled = empty; ex.title = hint || 'Export video (Ctrl+M)'; $('#export-hint').textContent = hint;
  $('#undo').disabled = !S.history.canUndo; $('#redo').disabled = !S.history.canRedo;
}
function sizeCanvas() {
  const w = Math.round(S.project.width * S.quality), h = Math.round(S.project.height * S.quality);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  $('#stage').style.aspectRatio = `${S.project.width}/${S.project.height}`;
}
function renderTimeUI() {
  const d = duration();
  $('#tc-now').textContent = $('#tc-tl').textContent = formatTC(S.t);
  $('#tc-dur').textContent = formatTC(d);
  const pct = d ? (S.t / d) * 100 : 0;
  $('#scrub-head').style.left = $('#scrub-fill').style.width = `${pct}%`;
  $('#playhead').style.left = `${S.t * S.zoom}px`;
  if (S.playing) { const b = $('#tl-body'), x = S.t * S.zoom; if (x > b.scrollLeft + b.clientWidth - 40) b.scrollLeft = x - 80; }
}

// ---------------------------------------------------------------- bin
function renderBin() {
  const items = S.project.media;
  $('#bin-count').textContent = `${S.binSel ? 1 : 0} of ${items.length} items selected`;
  if (!items.length) { $('#bin').innerHTML = `<p class="empty-bin">Drop video, audio or image files here, press Import, or add clips from <a href="stock.html">Free stock</a>.</p>`; return; }
  $('#bin').innerHTML = items.map((m) => `<button class="bin-item" draggable="true" data-id="${esc(m.id)}" aria-selected="${S.binSel === m.id}" title="${esc(m.title)}${m.offline ? ' (offline)' : ''}">
    <span class="th ${m.offline ? 'offline' : m.kind === 'audio' ? 'audio' : ''}" style="${m.thumb && !m.offline ? `background-image:url('${esc(m.thumb)}')` : ''}"></span>
    <span class="meta"><span>${esc(m.title)}</span><span>${m.offline ? 'Offline' : m.duration ? formatShort(m.duration) : '…'}</span></span></button>`).join('');
}
$('#bin').addEventListener('click', (e) => { const b = e.target.closest('.bin-item'); if (!b) return; S.binSel = b.dataset.id; renderBin(); renderSource(); });
$('#bin').addEventListener('dblclick', (e) => { const b = e.target.closest('.bin-item'); if (!b) return; S.binSel = b.dataset.id; showPane('left', 'src'); renderSource(); });
$('#bin').addEventListener('dragstart', (e) => { const b = e.target.closest('.bin-item'); if (!b) return; e.dataTransfer.setData('text/offcut-media', b.dataset.id); e.dataTransfer.effectAllowed = 'copy'; });
for (const ev of ['dragover', 'dragenter']) $('#bin').addEventListener(ev, (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); $('#bin').classList.add('drop'); } });
$('#bin').addEventListener('dragleave', () => $('#bin').classList.remove('drop'));
$('#bin').addEventListener('drop', (e) => { e.preventDefault(); $('#bin').classList.remove('drop'); if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });
$('#file-in').addEventListener('change', (e) => { importFiles([...e.target.files]); e.target.value = ''; });

// ---------------------------------------------------------------- source monitor (three-point editing)
function srcRange(m) { const io = S.srcIO[m.id] || {}; return { in: io.in ?? 0, out: io.out ?? (m.duration || 5) }; }
function renderSource() {
  const m = S.binSel && media(S.binSel);
  if (!m) { $('#src').innerHTML = `<p class="muted">Select a clip in the Project panel to preview it here. Mark In (I) and Out (O), then press Insert (,) or Overwrite (.) to put it on the timeline at the playhead.</p>`; return; }
  const r = srcRange(m), D = m.duration || 5;
  $('#src').innerHTML = `<div class="src-wrap">${m.kind === 'video' && !m.offline ? `<video id="src-v" src="${esc(srcFor(m))}" controls muted playsinline ${/^https?:/.test(m.src || '') ? 'crossorigin="anonymous"' : ''}></video>` : m.kind === 'image' ? `<img class="ph" style="object-fit:contain" src="${esc(srcFor(m))}" alt="">` : m.kind === 'audio' ? `<audio id="src-v" src="${esc(srcFor(m))}" controls></audio>` : `<div class="ph"></div>`}
    <div class="src-range" id="src-range"><div class="io" style="left:${(r.in / D) * 100}%;width:${((r.out - r.in) / D) * 100}%"></div></div>
    <div class="src-row"><b>${esc(m.title)}</b><span class="muted">In ${formatTC(r.in)} · Out ${formatTC(r.out)} · ${formatTC(r.out - r.in)}</span></div>
    <div class="src-row"><button class="btn small" data-src="in">Mark In (I)</button><button class="btn small" data-src="out">Mark Out (O)</button><button class="btn small" data-src="clear">Clear</button><span class="flex"></span><button class="btn small" data-src="insert">Insert (,)</button><button class="btn small" data-src="overwrite">Overwrite (.)</button></div>
    ${m.offline ? '<p class="muted">This file is offline. Check your connection, or import it again.</p>' : ''}${m.source ? `<p class="muted">Source: <a href="${esc(m.source)}" target="_blank" rel="noopener">Mixkit</a>, free under the Mixkit License.</p>` : ''}</div>`;
}
function markSrc(which) {
  const m = S.binSel && media(S.binSel); if (!m) return;
  const v = $('#src-v'); const at = v ? v.currentTime : 0; const io = { ...(S.srcIO[m.id] || {}) };
  if (which === 'clear') delete S.srcIO[m.id]; else { io[which] = at; if (io.in != null && io.out != null && io.out <= io.in) delete io[which === 'in' ? 'out' : 'in']; S.srcIO[m.id] = io; }
  renderSource(); if (v) setTimeout(() => { const nv = $('#src-v'); if (nv) nv.currentTime = at; }, 0);
}
function placeFromBin(mode) {
  const m = S.binSel && media(S.binSel);
  if (!m) return toast('Select a clip in the Project panel first.');
  if (m.duration == null && !m.offline) return toast('Still reading this file. Try again in a moment.');
  const r = srcRange(m), track = m.kind === 'audio' ? S.target.audio : S.target.video;
  const c = { track, mediaId: m.id, in: m.offline ? 0 : r.in, out: m.offline ? 5 : r.out, kind: m.kind, props: {} };
  S.project = mode === 'insert' ? TL.insertClip(S.project, c, S.t) : TL.overwriteClip(S.project, c, S.t);
  const placed = S.project.clips[S.project.clips.length - 1];
  S.sel = placed.id; seek(placed.start + TL.dur(placed));
  commit(mode === 'insert' ? `Insert ${m.title}` : `Overwrite ${m.title}`);
}
$('#src').addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (!b) return; const a = b.dataset.src; if (a === 'insert' || a === 'overwrite') placeFromBin(a); else markSrc(a); });

// ---------------------------------------------------------------- timeline
const lanesEl = $('#lanes'), body = $('#tl-body');
function renderTimeline() {
  const d = Math.max(duration() + 20, body.clientWidth / S.zoom + 5);
  const W = d * S.zoom;
  lanesEl.style.width = $('#ruler').style.width = `${W}px`;
  // heads
  $('#heads').innerHTML = S.project.tracks.map((t) => `<div class="th-row" data-track="${t.id}">
      <button data-h="lock" aria-pressed="${t.locked}" title="Lock track" aria-label="Lock ${t.id}">${t.locked ? '🔒' : '·'}</button>
      <button class="tgt" data-h="target" aria-pressed="${Object.values(S.target).includes(t.id)}" title="Target for Insert/Overwrite">${t.id}</button>
      ${t.kind === 'audio' ? `<button data-h="muted" aria-pressed="${t.muted}" title="Mute">M</button><button data-h="solo" aria-pressed="${t.solo}" title="Solo">S</button>` : `<button data-h="hidden" aria-pressed="${t.hidden}" title="Hide track">${t.hidden ? '◌' : '◉'}</button>`}</div>`).join('');
  // ruler
  const step = S.zoom > 120 ? 1 : S.zoom > 40 ? 5 : S.zoom > 15 ? 10 : 30;
  let r = '';
  for (let s = 0; s < d; s += step) { r += `<span class="tick" style="left:${s * S.zoom}px">${formatTC(s).slice(3, 8)}</span>`; for (let k = 1; k < 5; k++) r += `<span class="tick minor" style="left:${(s + (k * step) / 5) * S.zoom}px"></span>`; }
  r += S.project.markers.map((m) => `<span class="mk" data-marker="${m.id}" style="left:${m.t * S.zoom}px" title="${esc(m.label)}"></span>`).join('');
  $('#ruler').innerHTML = r;
  // lanes + clips
  lanesEl.innerHTML = S.project.tracks.map((t) => `<div class="lane" data-track="${t.id}">${S.project.clips.filter((c) => c.track === t.id).map(clipHTML).join('')}</div>`).join('');
  renderTimeUI();
}
function clipHTML(c) {
  const m = c.mediaId ? media(c.mediaId) : null;
  const off = c.kind !== 'text' && (!m || m.offline || pool.get(c.id)?.failed);
  const name = c.kind === 'text' ? (c.props.text || 'Title').split('\n')[0] : m?.title || 'Missing media';
  const fx = [c.props.look && 'look', c.props.effect && TEXT_EFFECTS.find((x) => x.id === c.props.effect)?.name].filter(Boolean)[0];
  const bg = c.kind !== 'text' && c.kind !== 'audio' && m?.thumb && !off ? `background-image:url('${esc(m.thumb)}')` : '';
  const trW = c.props.transition ? Math.min(TL.dur(c), c.props.transitionDur ?? 0.8) * S.zoom : 0;
  return `<div class="clip ${c.kind}${S.sel === c.id ? ' sel' : ''}${off ? ' offline' : ''}" data-id="${c.id}" style="left:${c.start * S.zoom}px;width:${Math.max(4, TL.dur(c) * S.zoom)}px;${bg}" title="${esc(name)}${off ? ' (media offline)' : ''}">
    ${c.kind === 'audio' ? '<span class="wave"></span>' : ''}${trW ? `<span class="tr" style="width:${trW}px"></span>` : ''}<span class="nm">${esc(off ? `Offline: ${name}` : name)}</span>${fx ? `<span class="fx">fx</span>` : ''}
    <span class="edge l" data-edge="in"></span><span class="edge r" data-edge="out"></span></div>`;
}
const timeAtX = (clientX) => Math.max(0, (clientX - lanesEl.getBoundingClientRect().left) / S.zoom);
const laneAt = (x, y) => document.elementsFromPoint(x, y).find((n) => n.classList?.contains('lane'))?.dataset.track;

$('#heads').addEventListener('click', (e) => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  const id = b.closest('.th-row').dataset.track, h = b.dataset.h, tr = S.project.tracks.find((t) => t.id === id);
  if (h === 'target') { S.target[tr.kind] = id; renderTimeline(); return; }
  S.project = TL.updateTrack(S.project, id, { [h]: !tr[h] }); commit(`${h === 'hidden' ? 'Toggle visibility' : h[0].toUpperCase() + h.slice(1)} ${id}`, { keepEC: true });
});

// Pointer interactions on clips and lanes
let drag = null;
lanesEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const cEl = e.target.closest('.clip'), laneEl = e.target.closest('.lane');
  const t = timeAtX(e.clientX);
  if (S.tool === 'hand') { drag = { mode: 'pan', x: e.clientX, y: e.clientY, sl: body.scrollLeft, st: body.scrollTop }; return lanesEl.setPointerCapture(e.pointerId); }
  if (S.tool === 'text' && laneEl?.dataset.track === 'T1' && !cEl) { addText(TEXT_EFFECTS[0].id, t); return; }
  if (!cEl) { S.sel = null; renderTimeline(); renderEC(); return; }
  const c = clip(cEl.dataset.id);
  const tr = S.project.tracks.find((x) => x.id === c.track);
  if (tr.locked) return toast(`${tr.id} is locked. Unlock it in the track header.`);
  if (S.tool === 'razor') {
    const tracks = e.shiftKey ? null : [c.track];
    const next = TL.splitAt(S.project, t, tracks);
    if (next !== S.project) { S.project = next; commit('Razor'); }
    return;
  }
  S.sel = c.id; renderEC();
  const edge = e.target.dataset.edge;
  drag = { mode: edge ? 'trim' : 'move', edge, id: c.id, x0: e.clientX, base: S.project, start: c.start, moved: false, ripple: S.tool === 'ripple' };
  lanesEl.setPointerCapture(e.pointerId);
  renderTimeline();
});
lanesEl.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.mode === 'pan') { body.scrollLeft = drag.sl - (e.clientX - drag.x); body.scrollTop = drag.st - (e.clientY - drag.y); return; }
  const dt = (e.clientX - drag.x0) / S.zoom;
  if (!drag.moved && Math.abs(e.clientX - drag.x0) < 3) return;
  drag.moved = true;
  const c = drag.base.clips.find((x) => x.id === drag.id);
  const tol = S.snap ? 8 / S.zoom : 0;
  if (drag.mode === 'move') {
    let track = laneAt(e.clientX, e.clientY) || c.track;
    if (!fits(c.kind, track) || S.project.tracks.find((x) => x.id === track)?.locked) track = c.track;
    S.project = TL.moveClip(drag.base, drag.id, track, drag.start + dt, S.snap, tol, S.t);
  } else {
    const m = c.mediaId && media(c.mediaId); const srcD = c.kind === 'video' || c.kind === 'audio' ? m?.duration ?? Infinity : Infinity;
    let pt = (drag.edge === 'in' ? c.start : TL.end(c)) + dt;
    if (S.snap) { for (const s of [...TL.snapPoints(drag.base, drag.id), S.t]) if (Math.abs(s - pt) < tol) pt = s; }
    let next = TL.trimClip(drag.base, drag.id, drag.edge, pt, srcD);
    if (drag.ripple) {
      const before = c, after = next.clips.find((x) => x.id === drag.id);
      if (drag.edge === 'out') next = TL.shiftAfter(next, c.track, TL.end(before), TL.end(after) - TL.end(before));
      else { const dIn = after.in - before.in; next = TL.updateClip(next, drag.id, { start: before.start }); next = TL.shiftAfter({ ...next, clips: next.clips }, c.track, TL.end(before), -dIn); next = { ...next, clips: next.clips.map((x) => (x.id === drag.id ? { ...x, start: before.start } : x)) }; }
    }
    S.project = next;
  }
  renderTimeline();
});
lanesEl.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.mode !== 'pan' && d.moved) commit(d.mode === 'move' ? 'Move clip' : d.ripple ? 'Ripple trim' : 'Trim clip');
});

// Drop from bin onto a lane
lanesEl.addEventListener('dragover', (e) => { if (!e.dataTransfer.types.includes('text/offcut-media')) return; e.preventDefault(); $$('.lane.drop').forEach((l) => l.classList.remove('drop')); e.target.closest('.lane')?.classList.add('drop'); });
lanesEl.addEventListener('dragleave', (e) => e.target.closest('.lane')?.classList.remove('drop'));
lanesEl.addEventListener('drop', (e) => {
  e.preventDefault(); $$('.lane.drop').forEach((l) => l.classList.remove('drop'));
  const id = e.dataTransfer.getData('text/offcut-media'); const m = media(id); const lane = e.target.closest('.lane'); if (!m || !lane) return;
  let track = lane.dataset.track;
  if (!fits(m.kind, track)) track = m.kind === 'audio' ? S.target.audio : S.target.video;
  const r = srcRange(m);
  S.project = TL.addClip(S.project, { track, mediaId: m.id, start: timeAtX(e.clientX), in: m.offline ? 0 : r.in, out: m.offline ? 5 : r.out, kind: m.kind, props: {} });
  S.sel = S.project.clips[S.project.clips.length - 1].id;
  commit(`Add ${m.title}`);
});

// Ruler and monitor scrub
function scrubber(el, toTime) {
  el.addEventListener('pointerdown', (e) => {
    if (e.target.dataset.marker) { const m = S.project.markers.find((x) => x.id === e.target.dataset.marker); seek(m.t); return; }
    el.setPointerCapture(e.pointerId); seek(toTime(e));
    const mv = (ev) => seek(toTime(ev)); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
}
scrubber($('#ruler'), (e) => timeAtX(e.clientX));
scrubber($('#scrub'), (e) => { const r = $('#scrub').getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * duration(); });
body.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.15 : 0.87)); }, { passive: false });
function setZoom(z) { S.zoom = Math.max(8, Math.min(400, z)); $('#zoom').value = S.zoom; renderTimeline(); }
$('#zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('#snap').addEventListener('click', () => { S.snap = !S.snap; $('#snap').setAttribute('aria-pressed', S.snap); toast(S.snap ? 'Snapping on' : 'Snapping off'); });
$('#add-marker').addEventListener('click', () => addMarker());
$('#add-edit').addEventListener('click', () => addEdit());
function addMarker() { S.project = TL.addMarker(S.project, S.t, `Marker ${S.project.markers.length + 1}`); commit('Add marker', { keepEC: true }); }
function addEdit() { const n = TL.splitAt(S.project, S.t); if (n === S.project) return toast('No clip under the playhead to cut.'); S.project = n; commit('Add edit'); }

// ---------------------------------------------------------------- tools
function setTool(t) { S.tool = t; $$('#tools [data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === t)); document.body.className = `ed tool-${t}`; }
$('#tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });

// ---------------------------------------------------------------- Effect Controls
const num = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString();
function slider(key, label, v, min, max, step = 1, unit = '') {
  return `<div class="prop"><label for="p-${key}">${label}</label><input type="range" id="p-${key}" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${v}"><input class="val" data-k="${key}" data-num value="${num(v, step < 1 ? 2 : 1)}${unit}" aria-label="${label} value"></div>`;
}
function select(key, label, v, opts) { return `<div class="prop"><label for="p-${key}">${label}</label><select id="p-${key}" data-k="${key}">${opts.map(([id, n]) => `<option value="${id}"${id === (v ?? '') ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`; }
const sec = (title, inner, open = true) => `<details class="sec"${open ? ' open' : ''}><summary>${title}</summary>${inner}</details>`;
function renderEC() {
  const c = S.sel && clip(S.sel);
  if (!c) { $('#ec').innerHTML = `<p class="muted">(no clip selected)</p><p class="muted">Select a clip on the timeline to change its motion, opacity, color, look and transition.</p>`; return; }
  const p = c.props, m = c.mediaId && media(c.mediaId);
  let h = `<div class="ec-head"><span>${esc(c.kind === 'text' ? 'Text' : m?.title || 'Clip')}</span><span>·</span><span>${c.track}</span><span>·</span><span>${formatTC(TL.dur(c))}</span><button class="reset" data-reset>Reset all</button></div>`;
  if (c.kind === 'text') {
    h += sec('Text', `<div class="prop"><label for="p-text">Words</label><textarea id="p-text" data-k="text">${esc(p.text ?? '')}</textarea></div>
      ${select('effect', 'Effect', p.effect, TEXT_EFFECTS.map((x) => [x.id, x.name]))}
      ${slider('size', 'Size', p.size ?? 64, 16, 200)}
      <div class="prop"><label for="p-color">Color</label><input type="color" id="p-color" data-k="color" value="${esc(p.color || '#FFFFFF')}"></div>
      ${slider('x', 'Position X', p.x ?? 0.5, 0, 1, 0.01)}${slider('y', 'Position Y', p.y ?? 0.78, 0, 1, 0.01)}`);
    h += sec('Opacity', `${slider('opacity', 'Opacity', p.opacity ?? 100, 0, 100, 1, ' %')}${slider('fadeIn', 'Fade in', p.fadeIn ?? 0, 0, 3, 0.1, ' s')}${slider('fadeOut', 'Fade out', p.fadeOut ?? 0, 0, 3, 0.1, ' s')}`);
  } else if (c.kind === 'audio') {
    h += sec('Audio', `${slider('volume', 'Volume', p.volume ?? 100, 0, 100, 1, ' %')}${slider('fadeIn', 'Fade in', p.fadeIn ?? 0, 0, 5, 0.1, ' s')}${slider('fadeOut', 'Fade out', p.fadeOut ?? 0, 0, 5, 0.1, ' s')}`);
  } else {
    h += sec('Motion', `${slider('x', 'Position X', p.x ?? 0, -100, 100, 1, ' %')}${slider('y', 'Position Y', p.y ?? 0, -100, 100, 1, ' %')}${slider('scale', 'Scale', p.scale ?? 100, 10, 400, 1, ' %')}${slider('rotation', 'Rotation', p.rotation ?? 0, -180, 180, 1, '°')}${select('fit', 'Frame fit', p.fit || 'cover', [['cover', 'Fill frame'], ['contain', 'Fit inside']])}`);
    h += sec('Opacity', `${slider('opacity', 'Opacity', p.opacity ?? 100, 0, 100, 1, ' %')}${select('blend', 'Blend mode', p.blend || 'normal', [['normal', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['difference', 'Difference']])}${slider('fadeIn', 'Fade in', p.fadeIn ?? 0, 0, 3, 0.1, ' s')}${slider('fadeOut', 'Fade out', p.fadeOut ?? 0, 0, 3, 0.1, ' s')}`);
    h += sec('Color', `${slider('exposure', 'Exposure', p.exposure ?? 0, -1, 1, 0.01)}${slider('contrast', 'Contrast', p.contrast ?? 0, -100, 100)}${slider('saturation', 'Saturation', p.saturation ?? 100, 0, 200)}${slider('temperature', 'Temperature', p.temperature ?? 0, -100, 100)}${slider('blur', 'Blur', p.blur ?? 0, 0, 30, 0.5, ' px')}`);
    h += sec(`Look${p.look ? `: ${esc(LOOKS.find((l) => l.id === p.look)?.name || '')}` : ''}`, `${select('look', 'Look', p.look || '', [['', 'None'], ...LOOKS.map((l) => [l.id, l.name])])}${slider('lookAmount', 'Intensity', (p.lookAmount ?? 1) * 100, 0, 100, 1, ' %')}`);
    h += sec('Transition in', `${select('transition', 'Type', p.transition || '', [['', 'None (cut)'], ...TRANSITIONS.map((x) => [x.id, x.name])])}${slider('transitionDur', 'Duration', p.transitionDur ?? 0.8, 0.2, 3, 0.1, ' s')}<p class="muted" style="padding-left:16px">Blends from the clip right before this one on ${c.track}.</p>`, !!p.transition);
    if (c.kind === 'video') h += sec('Audio', `${slider('volume', 'Volume', p.volume ?? 100, 0, 100, 1, ' %')}<div class="prop"><label for="p-mute">Mute clip</label><input type="checkbox" id="p-mute" data-k="mute" ${p.mute ? 'checked' : ''}></div>`, false);
  }
  $('#ec').innerHTML = h;
}
function readVal(el) {
  const k = el.dataset.k;
  if (el.type === 'checkbox') return el.checked;
  if (el.dataset.num !== undefined || el.type === 'range') { let v = parseFloat(el.value); if (isNaN(v)) return undefined; if (k === 'lookAmount') v /= 100; return v; }
  return el.value || undefined;
}
function setProp(k, v, live) {
  S.project = TL.updateClip(S.project, S.sel, { props: { [k]: v } });
  if (live) { const c = clip(S.sel); const el = lanesEl.querySelector(`.clip[data-id="${S.sel}"]`); if (el) el.outerHTML = clipHTML(c); }
}
$('#ec').addEventListener('input', (e) => {
  const el = e.target; if (!el.dataset.k || !S.sel) return; const v = readVal(el); if (v === undefined) return;
  setProp(el.dataset.k, v, true);
  if (el.type === 'range') { const tw = el.parentElement.querySelector('[data-num]'); if (tw) tw.value = num(el.dataset.k === 'lookAmount' ? v * 100 : v, +el.step < 1 ? 2 : 1); }
});
$('#ec').addEventListener('change', (e) => {
  const el = e.target; if (!el.dataset.k || !S.sel) return; const v = readVal(el);
  if (v !== undefined || el.tagName === 'SELECT') setProp(el.dataset.k, v ?? null, false);
  commit(`Change ${el.dataset.k}`, { keepEC: el.tagName !== 'SELECT' });
});
$('#ec').addEventListener('click', (e) => {
  if (!e.target.closest('[data-reset]')) return;
  const c = clip(S.sel); const keep = c.kind === 'text' ? { text: c.props.text, effect: c.props.effect } : {};
  S.project = { ...S.project, clips: S.project.clips.map((x) => (x.id === c.id ? { ...x, props: keep } : x)) };
  commit('Reset effects');
});

// ---------------------------------------------------------------- right panel: text, looks, transitions
const readyFx = take('offcut.pendingEffects');
function renderTiles() {
  const ready = (type, id) => (readyFx.some((r) => r.type === type && r.id === id) ? ' ready' : '');
  const firstThumb = S.project.media.find((m) => m.thumb && !m.offline)?.thumb || 'media/thumbs/4530.jpg';
  $('#tiles-text').innerHTML = `<p class="hint" style="grid-column:1/-1">Click to add a title at the playhead, or to restyle the selected text clip.</p>` + TEXT_EFFECTS.map((x) => `<button class="tile${ready('text', x.id)}" data-fx="text:${x.id}"><span class="aa" style="${x.id === 'neon' ? 'color:#B39BFF;text-shadow:0 0 10px #B39BFF' : x.id === 'typewriter' ? 'font-family:var(--ui);font-weight:600;color:var(--meter)' : x.id === 'karaoke' ? 'color:var(--ct)' : x.id === 'outline' ? 'color:transparent;-webkit-text-stroke:1px #E6E6E6' : x.id === 'lower-third' ? 'color:var(--blue)' : ''}">Aa</span>${x.name}</button>`).join('');
  $('#tiles-looks').innerHTML = `<p class="hint" style="grid-column:1/-1">Select a video clip, then click a look. Adjust its intensity in Effect Controls.</p>` + LOOKS.map((l) => `<button class="tile${ready('look', l.id)}" data-fx="look:${l.id}"><span class="sw" style="background-image:url('${esc(firstThumb)}');filter:${filterString(l.props)}"></span>${l.name}</button>`).join('');
  $('#tiles-trans').innerHTML = `<p class="hint" style="grid-column:1/-1">Select the incoming clip, then click a transition.</p>` + TRANSITIONS.map((x) => `<button class="tile${ready('transition', x.id)}" data-fx="transition:${x.id}"><span class="aa" style="font-size:16px">${{ 'cross-dissolve': '◐', 'dip-to-black': '●', 'dip-to-white': '○', 'wipe-left': '◧', push: '⇤', zoom: '⤢' }[x.id]}</span>${x.name}</button>`).join('');
}
function addText(effect, at = S.t, text, extra = {}) {
  const c = { track: 'T1', mediaId: null, start: at, in: 0, out: 3, kind: 'text', props: { text: text || (effect === 'lower-third' ? 'Your name\nWhat you do' : 'Your title'), effect, size: 64, color: '#FFFFFF', x: 0.5, y: effect === 'karaoke' ? 0.82 : 0.5, ...extra } };
  S.project = TL.addClip(S.project, c); S.sel = S.project.clips[S.project.clips.length - 1].id;
  commit('Add title');
}
function applyFx(type, id, extra = {}) {
  const c = S.sel && clip(S.sel);
  if (type === 'text') { if (c?.kind === 'text') { setProp('effect', id); commit('Change text effect'); } else addText(id); return; }
  if (!c || !['video', 'image'].includes(c.kind)) return toast(`Select a video clip on the timeline first, then click ${type === 'look' ? 'a look' : 'a transition'}.`);
  setProp(type, id);
  for (const [k, v] of Object.entries(extra)) setProp(k, v);
  if (type === 'transition') { const prev = S.project.clips.filter((x) => x.track === c.track && Math.abs(TL.end(x) - c.start) < 0.05 && x.id !== c.id); if (!prev.length) toast('Transition set. It shows once this clip touches the clip before it.'); }
  commit(type === 'look' ? 'Apply look' : 'Apply transition');
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-fx]'); if (!b) return; const [type, id] = b.dataset.fx.split(':'); b.classList.remove('ready'); applyFx(type, id); });

// ---------------------------------------------------------------- markers, history, mixer
function renderMarkers() {
  const ms = S.project.markers;
  $('#markers').innerHTML = ms.length ? ms.map((m) => `<div class="list-row" data-mk="${m.id}"><span class="dot"></span><span class="tc">${formatTC(m.t)}</span><input value="${esc(m.label)}" aria-label="Marker name" data-mk-name><button class="reset" data-mk-del>Delete</button></div>`).join('') : `<p class="muted">No markers yet. Press M to drop one at the playhead.</p>`;
}
$('#markers').addEventListener('click', (e) => {
  const row = e.target.closest('[data-mk]'); if (!row) return; const id = row.dataset.mk;
  if (e.target.closest('[data-mk-del]')) { S.project = { ...S.project, markers: S.project.markers.filter((m) => m.id !== id) }; commit('Delete marker', { keepEC: true }); }
  else if (!e.target.matches('input')) seek(S.project.markers.find((m) => m.id === id).t);
});
$('#markers').addEventListener('change', (e) => { const row = e.target.closest('[data-mk]'); if (!row) return; S.project = { ...S.project, markers: S.project.markers.map((m) => (m.id === row.dataset.mk ? { ...m, label: e.target.value } : m)) }; commit('Rename marker', { keepEC: true }); });
function renderHistory() {
  const h = S.history;
  $('#history').innerHTML = h.stack.map((s, i) => `<div class="list-row${i === h.i ? ' cur' : ''}" data-hi="${i}" style="${i > h.i ? 'opacity:.45' : ''}">${esc(s.label)}</div>`).reverse().join('');
}
$('#history').addEventListener('click', (e) => { const r = e.target.closest('[data-hi]'); if (!r) return; S.project = TL.keepMedia(S.history.jump(+r.dataset.hi), S.project); afterJump(); });
function renderMixer() {
  $('#mix').innerHTML = `<div class="mixer">${S.project.tracks.filter((t) => t.kind !== 'text').map((t) => `<div class="strip" data-track="${t.id}"><span class="muted">${t.kind === 'audio' ? 'Audio' : 'Video'}</span><input type="range" min="0" max="100" value="${t.volume ?? 100}" data-vol aria-label="${t.id} volume"><div class="ms"><button data-h="muted" aria-pressed="${t.muted}" title="Mute">M</button><button data-h="solo" aria-pressed="${t.solo}" title="Solo">S</button></div><b>${t.id}</b></div>`).join('')}</div>`;
}
$('#mix').addEventListener('input', (e) => { if (!e.target.matches('[data-vol]')) return; const id = e.target.closest('.strip').dataset.track; S.project = TL.updateTrack(S.project, id, { volume: +e.target.value }); });
$('#mix').addEventListener('change', (e) => { if (e.target.matches('[data-vol]')) commit('Track volume', { keepEC: true }); });
$('#mix').addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; const id = b.closest('.strip').dataset.track; const tr = S.project.tracks.find((t) => t.id === id); S.project = TL.updateTrack(S.project, id, { [b.dataset.h]: !tr[b.dataset.h] }); commit(`${b.dataset.h === 'muted' ? 'Mute' : 'Solo'} ${id}`, { keepEC: true }); });

// ---------------------------------------------------------------- panel tabs
function showPane(group, pane) {
  const tabs = $(`.ptabs[data-group="${group}"]`); const panel = tabs.parentElement;
  $$('button', tabs).forEach((b) => b.setAttribute('aria-selected', b.dataset.pane === pane));
  $$('.pane', panel).forEach((p) => (p.hidden = p.dataset.pane !== pane));
  if (pane === 'src') renderSource();
}
$$('.ptabs[data-group]').forEach((tabs) => tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-pane]'); if (b) showPane(tabs.dataset.group, b.dataset.pane); }));

// ---------------------------------------------------------------- transport + keyboard
function stepEdit(dir) { const pts = TL.editPoints(S.project); const t = dir > 0 ? pts.find((p) => p > S.t + 0.001) : [...pts].reverse().find((p) => p < S.t - 0.001); if (t != null) seek(t); }
const actions = {
  play: () => (S.playing ? pause() : play()), marker: addMarker, 'prev-edit': () => stepEdit(-1), 'next-edit': () => stepEdit(1),
  'step-back': () => { pause(); seek(S.t - 1 / 30); }, 'step-fwd': () => { pause(); seek(S.t + 1 / 30); }, 'export-frame': () => window.offcut.exportFrame(),
};
$('.transport').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](); });
$('#undo').addEventListener('click', undo); $('#redo').addEventListener('click', redo);
$('#quality').addEventListener('change', (e) => { S.quality = +e.target.value; sizeCanvas(); });
$('#proj-name').addEventListener('change', (e) => { S.project = { ...S.project, name: e.target.value.trim() || 'Untitled project' }; commit('Rename project', { keepEC: true }); });

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input,textarea,select,[contenteditable]') && e.key !== 'Escape') return;
  if ($('#dlg').open) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod && k === 'k') { e.preventDefault(); addEdit(); return; }
  if (mod && k === 'm') { e.preventDefault(); const h = exportHint(duration()); if (h) toast(h); else $('#export-video').click(); return; }
  if (mod) return;
  const handled = () => e.preventDefault();
  switch (e.key) {
    case ' ': handled(); actions.play(); break;
    case 'ArrowLeft': handled(); pause(); seek(S.t - (e.shiftKey ? 10 : 1) / 30); break;
    case 'ArrowRight': handled(); pause(); seek(S.t + (e.shiftKey ? 10 : 1) / 30); break;
    case 'ArrowUp': handled(); stepEdit(-1); break;
    case 'ArrowDown': handled(); stepEdit(1); break;
    case 'Home': handled(); seek(0); break;
    case 'End': handled(); seek(duration()); break;
    case 'Delete': case 'Backspace': if (S.sel) { handled(); S.project = e.shiftKey ? TL.rippleDelete(S.project, S.sel) : TL.removeClip(S.project, S.sel); S.sel = null; commit(e.shiftKey ? 'Ripple delete' : 'Delete clip'); } break;
    case ',': handled(); placeFromBin('insert'); break;
    case '.': handled(); placeFromBin('overwrite'); break;
    case '=': case '+': setZoom(S.zoom * 1.25); break;
    case '-': setZoom(S.zoom * 0.8); break;
    case 'Escape': S.sel = null; renderTimeline(); renderEC(); break;
    default:
      if (k === 'k') pause();
      else if (k === 'l') play();
      else if (k === 'j') { pause(); seek(S.t - 1); }
      else if (k === 'v') setTool('select'); else if (k === 'c') setTool('razor'); else if (k === 'b') setTool('ripple'); else if (k === 'h') setTool('hand'); else if (k === 't') setTool('text');
      else if (k === 'm') addMarker(); else if (k === 's') $('#snap').click();
      else if (k === 'i') markSrc('in'); else if (k === 'o') markSrc('out');
      else if (k === 'e' && e.shiftKey) { e.preventDefault(); window.offcut.exportFrame(); }
  }
});
window.addEventListener('resize', () => renderTimeline());

// ---------------------------------------------------------------- boot
async function boot() {
  S.store = (await openStore()) || new MemoryStore();
  const hash = decodeURIComponent(location.hash.slice(1));
  let p = null;
  if (hash.startsWith('new')) p = fromTemplate(hash.slice(4) || 'blank');
  else if (hash) { p = await S.store.getProject(hash).catch(() => null); if (!p) toast("That project isn't saved in this browser, so a new one was started."); }
  else { const list = await S.store.listProjects().catch(() => []); p = list[0] ? await S.store.getProject(list[0].id).catch(() => null) : null; }
  if (!p) p = fromTemplate('blank');
  delete p.thumb;
  for (const m of p.media) { delete m.offline; }
  S.project = p;
  history.replaceState(null, '', `#${p.id}`);
  await hydrateStored();
  S.history.push(S.project, 'Open project');
  S.store = await writableStore(S.store, S.project);
  if (!S.store.persistent) { $('#banner').hidden = false; $('#banner').textContent = "Projects won't be saved in this browser, because it blocks storage (often in private windows). You can still edit and export."; }
  renderTiles(); renderAll(); renderSource(); setTool('select');
  requestAnimationFrame(frame);
  // Stock picked on the Stock page, effects from the Effects page
  const pend = take('offcut.pendingAdds');
  const ps = S.project.media.filter((m) => !m.stored && m.duration == null);
  await Promise.all([addMedia(pend.map((x) => ({ id: x.id, kind: x.kind, title: x.title, src: x.src, thumb: x.thumb, source: x.source }))), ...ps.map(probe)]);
  renderBin(); renderTimeline();
  if (pend.length) toast(`${pend.length} stock item${pend.length > 1 ? 's' : ''} added to your bin`);
  if (readyFx.length) { toast('Effects from the Effects page are outlined in the right panel. Select a clip and click one.'); const first = readyFx[0].type; showPane('right', first === 'text' ? 'text' : first === 'look' ? 'looks' : 'trans'); }
  setupPacks({ S, addMedia, applyFx, addText, showPane, commit });
  window.offcut.ready = true;
}

window.offcut = {
  ready: false,
  get project() { return S.project; }, get time() { return S.t; }, get duration() { return duration(); },
  seek, play, pause, exportFrame: () => {}, exportBlob: null,
  ctx: () => ({ S, pool, canvas, importFiles, ensureAudio: () => ensureAudio(), get audio() { return audio; }, renderFrame, hiddenTracks, syncMedia, seek, pause, play }),
};
setupExport(window.offcut);
boot().catch((e) => { console.error(e); $('#banner').hidden = false; $('#banner').textContent = `The editor couldn't start: ${e.message}. Reload the page to try again.`; });
