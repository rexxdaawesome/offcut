// Compositor: draws the project at time t into a 2D canvas.
import { end } from './timeline.js';
import { filterString, resolveProps, drawGrade, fadeAt, drawText, transitionById } from './effects.js';

// Draws an element so it covers (fit = 'cover') or fits inside ('contain') the frame, then applies motion.
function drawEl(ctx, el, W, H, props, alpha) {
  const iw = el.videoWidth || el.naturalWidth, ih = el.videoHeight || el.naturalHeight;
  if (!iw || !ih) return false;
  const r = (props.fit === 'contain' ? Math.min : Math.max)(W / iw, H / ih);
  const sc = (props.scale ?? 100) / 100, rot = ((props.rotation || 0) * Math.PI) / 180;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2 + ((props.x || 0) * W) / 100, H / 2 + ((props.y || 0) * H) / 100);
  ctx.rotate(rot); ctx.scale(sc, sc);
  ctx.drawImage(el, (-iw * r) / 2, (-ih * r) / 2, iw * r, ih * r);
  ctx.restore();
  return true;
}

function offlineSlate(ctx, W, H, alpha, title) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = '#2a1616'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e8a59d'; ctx.font = `600 ${Math.round(H / 24)}px Archivo, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Media offline', W / 2, H / 2 - H / 30);
  ctx.fillStyle = '#9a7a76'; ctx.font = `400 ${Math.round(H / 36)}px Archivo, sans-serif`; ctx.fillText(title || '', W / 2, H / 2 + H / 30);
  ctx.restore();
}

export function drawClip(ctx, clip, pool, W, H, alpha = 1, t) {
  const p = clip.props || {};
  const a = alpha * ((p.opacity ?? 100) / 100) * (t == null ? 1 : fadeAt(clip, t));
  const m = pool.get(clip.id);
  if (!m || m.failed) { offlineSlate(ctx, W, H, a, m?.title); return; }
  const r = resolveProps(p);
  ctx.save();
  ctx.filter = filterString(r);
  if (p.blend && p.blend !== 'normal') ctx.globalCompositeOperation = p.blend;
  drawEl(ctx, m.el, W, H, p, a);
  ctx.restore();
  if (r.vignette || r.tint) { ctx.save(); ctx.globalAlpha = a; drawGrade(ctx, W, H, r); ctx.restore(); }
}

export function renderFrame(ctx, project, t, pool, W, H, hidden = new Set()) {
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore();
  for (const track of ['V1', 'V2']) {
    if (hidden.has(track)) continue;
    const list = project.clips.filter((c) => c.track === track).sort((a, b) => a.start - b.start);
    const i = list.findIndex((c) => t >= c.start && t < end(c));
    if (i < 0) continue;
    const c = list[i], prev = list[i - 1];
    const tr = transitionById(c.props?.transition), td = c.props?.transitionDur ?? 0.8, local = t - c.start;
    if (tr && prev && Math.abs(end(prev) - c.start) < 0.05 && local < td) {
      tr.apply(ctx, (al) => drawClip(ctx, prev, pool, W, H, al, end(prev) - 0.001), (al) => drawClip(ctx, c, pool, W, H, al, t), local / td, W, H);
    } else drawClip(ctx, c, pool, W, H, 1, t);
  }
  if (!hidden.has('T1')) for (const c of project.clips) if (c.track === 'T1' && t >= c.start && t < end(c)) drawText(ctx, c, t, W, H);
}
