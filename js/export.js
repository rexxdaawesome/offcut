// Export video (WebM via MediaRecorder) and Export frame (JPEG/PNG), with dialogs styled like the reference.
import { esc, toast } from './ui.js';

const RES = { '720p': 720, '1080p': 1080 };

/** Why Export video is unavailable, or '' when it can run. */
export const exportHint = (duration) => (duration > 0 ? '' : 'Add a clip to the timeline to export');

/** Size for an export, keeping the project's aspect ratio. Height is the short side for landscape. */
export function exportSize(project, res = '720p') {
  const short = RES[res] || 720, ar = project.width / project.height;
  const w = ar >= 1 ? Math.round(short * ar) : short, h = ar >= 1 ? short : Math.round(short / ar);
  return { width: w - (w % 2), height: h - (h % 2) };
}

export function pickMime() {
  const MR = globalThis.MediaRecorder;
  if (!MR) return null;
  for (const m of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) if (MR.isTypeSupported(m)) return m;
  return '';
}

export function safeName(name, ext) {
  const base = String(name || 'Offcut').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Offcut';
  return base.toLowerCase().endsWith('.' + ext) ? base : `${base}.${ext}`;
}

function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Draw the current frame at full project size and download it. Returns the Blob. */
export async function exportFrame(api, name, format = 'jpeg') {
  const c = api.ctx(), p = c.S.project;
  const cv = document.createElement('canvas'); cv.width = p.width; cv.height = p.height;
  c.renderFrame(cv.getContext('2d'), p, c.S.t, c.pool, cv.width, cv.height, c.hiddenTracks());
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((r) => cv.toBlob(r, type, 0.92));
  download(blob, safeName(name, format === 'png' ? 'png' : 'jpg'));
  return blob;
}

/**
 * Plays the timeline in real time into a canvas stream plus the master audio bus and records it.
 * opts: { width, height, fps, seconds?, signal? }. Resolves with a WebM Blob.
 */
export function exportVideo(api, { width, height, fps = 30, seconds, signal } = {}, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const c = api.ctx(), mime = pickMime();
    if (mime === null) return reject(new Error("This browser can't record video. Try Chrome, Edge or Firefox."));
    const total = Math.min(api.duration, seconds ?? Infinity);
    if (!(total > 0)) return reject(new Error('Add a clip to the timeline to export'));
    const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
    const g = cv.getContext('2d');
    const stream = cv.captureStream(fps);
    const audio = c.ensureAudio();
    let dest = null;
    if (audio) { dest = audio.ac.createMediaStreamDestination(); audio.master.connect(dest); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); }
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: height >= 1080 ? 8e6 : 5e6 } : undefined);
    const chunks = []; let cancelled = false, raf = 0;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      cancelAnimationFrame(raf);
      if (dest) { try { audio.master.disconnect(dest); } catch {} }
      stream.getTracks().forEach((t) => t.stop());
      if (cancelled) return reject(new DOMException('Export cancelled', 'AbortError'));
      resolve(new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] }));
    };
    const finish = () => { c.pause(); if (rec.state !== 'inactive') rec.stop(); };
    signal?.addEventListener('abort', () => { cancelled = true; finish(); });
    c.pause(); c.seek(0);
    const tick = () => {
      const t = api.time;
      c.renderFrame(g, c.S.project, t, c.pool, width, height, c.hiddenTracks());
      onProgress(Math.min(1, t / total));
      if (t >= total - 1e-3 || (!c.S.playing && t > 0)) return finish();
      raf = requestAnimationFrame(tick);
    };
    // Let the pool seek to frame 0 before recording starts.
    setTimeout(() => { rec.start(250); c.play(); raf = requestAnimationFrame(tick); }, 250);
  });
}

// ---------------------------------------------------------------- dialogs
function dialogShell(title, body, okLabel) {
  return `<form method="dialog">
    <div class="dh"><strong>${esc(title)}</strong><button value="cancel" aria-label="Close">×</button></div>
    <div class="db">${body}</div>
    <div class="df"><button class="ok" value="ok">${esc(okLabel)}</button><button value="cancel" formnovalidate>Cancel</button></div>
  </form>`;
}

function openFrameDialog(api) {
  const dlg = document.getElementById('dlg'), c = api.ctx();
  const tc = document.getElementById('tc-now')?.textContent.replace(/:/g, '-') || '';
  dlg.innerHTML = dialogShell('Export Frame', `
    <label for="xf-name">Name:</label><input id="xf-name" type="text" value="${esc(`${c.S.project.name} ${tc}`.trim())}" required>
    <label for="xf-fmt">Format:</label><select id="xf-fmt"><option value="jpeg">JPEG</option><option value="png">PNG</option></select>
    <label>Path:</label><span class="path">Your browser's Downloads folder</span>
    <div class="full"><input id="xf-import" type="checkbox"><label for="xf-import" style="text-align:left">Import into project</label></div>`, 'OK');
  dlg.returnValue = '';
  dlg.showModal();
  dlg.querySelector('#xf-name').select();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    const name = dlg.querySelector('#xf-name').value, fmt = dlg.querySelector('#xf-fmt').value;
    const imp = dlg.querySelector('#xf-import').checked;
    const blob = await exportFrame(api, name, fmt);
    if (imp) {
      const ext = fmt === 'png' ? 'png' : 'jpg';
      await c.importFiles([new File([blob], safeName(name, ext), { type: blob.type })]);
      toast('Frame exported and added to your project.');
    } else toast('Frame exported.');
  };
}

function openVideoDialog(api) {
  const dlg = document.getElementById('dlg'), c = api.ctx();
  if (!(api.duration > 0)) return toast('Add a clip to the timeline to export');
  dlg.innerHTML = dialogShell('Export Video', `
    <label for="xv-name">Name:</label><input id="xv-name" type="text" value="${esc(c.S.project.name)}" required>
    <label for="xv-res">Resolution:</label><select id="xv-res"><option>720p</option><option>1080p</option></select>
    <label>Format:</label><span>WebM (VP9 + Opus)</span>
    <p class="full note" style="color:#444">Export plays your timeline in real time. Keep this tab open until it finishes (${Math.ceil(api.duration)} s).</p>
    <div class="full" hidden id="xv-prog"><progress max="1" value="0"></progress><span id="xv-pct">0%</span></div>`, 'Export video');
  dlg.returnValue = '';
  const form = dlg.querySelector('form');
  let ctl = null;
  form.onsubmit = async (e) => {
    const btn = e.submitter;
    if (btn?.value === 'cancel') { ctl?.abort(); return; }
    e.preventDefault();
    if (ctl) return;
    const name = dlg.querySelector('#xv-name').value, res = dlg.querySelector('#xv-res').value;
    const { width, height } = exportSize(c.S.project, res);
    dlg.querySelector('#xv-prog').hidden = false;
    dlg.querySelector('.ok').disabled = true; dlg.querySelector('.ok').textContent = 'Exporting…';
    ctl = new AbortController();
    try {
      const blob = await exportVideo(api, { width, height, fps: c.S.project.fps || 30, signal: ctl.signal }, (p) => {
        dlg.querySelector('progress').value = p; dlg.querySelector('#xv-pct').textContent = `${Math.round(p * 100)}%`;
      });
      download(blob, safeName(name, 'webm'));
      dlg.close('done'); toast('Video exported to your Downloads folder.');
    } catch (err) {
      dlg.close('cancel');
      toast(err.name === 'AbortError' ? 'Export cancelled.' : err.message);
    }
  };
  dlg.onclose = () => { ctl?.abort(); };
  dlg.showModal();
}

/** Wires Export video / Export frame into the editor's public API object. */
export function setupExport(api) {
  api.exportFrame = () => openFrameDialog(api);
  api.exportBlob = (opts = {}) => {
    const p = api.ctx().S.project, { width, height } = exportSize(p, opts.res || '720p');
    return exportVideo(api, { width, height, fps: p.fps || 30, seconds: opts.seconds });
  };
  document.getElementById('export-video')?.addEventListener('click', () => openVideoDialog(api));
}
