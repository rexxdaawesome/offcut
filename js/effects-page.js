import { mountHeader } from './brand.js';
import { esc, toast, footer } from './ui.js';
import { TEXT_EFFECTS, LOOKS, TRANSITIONS, filterString, resolveProps, drawGrade } from './effects.js';
import { queue } from './queue.js';
mountHeader('effects');
document.querySelector('[data-footer]').outerHTML = footer();
const card = (kind, x) => `<figure><canvas width="640" height="360" data-kind="${kind}" data-id="${x.id}"></canvas><figcaption><b>${esc(x.name)}</b><button class="add" data-use="${kind}:${x.id}">Use in editor</button></figcaption></figure>`;
document.getElementById('fx-text').innerHTML = TEXT_EFFECTS.map((x) => card('text', x)).join('');
document.getElementById('fx-looks').innerHTML = LOOKS.map((x) => card('look', x)).join('');
document.getElementById('fx-tr').innerHTML = TRANSITIONS.map((x) => card('transition', x)).join('');

const vid = (src) => Object.assign(document.createElement('video'), { src, muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous', autoplay: true });
const A = vid('media/video/4530.mp4'), B = vid('media/video/49878.mp4');
const SAMPLE = { 'lower-third': 'Maya Lopez\nTravel creator', karaoke: 'this is how it starts', typewriter: 'Day one in Tokyo' };
const cover = (ctx, v, W, H, alpha = 1) => { if (v.readyState < 2) return; const r = Math.max(W / v.videoWidth, H / v.videoHeight); const w = v.videoWidth * r, h = v.videoHeight * r; ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); ctx.restore(); };
const visible = new Set();
const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target))));
document.querySelectorAll('canvas').forEach((c) => io.observe(c));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const t0 = performance.now();
function frame(now) {
  const T = reduce ? 1.2 : (now - t0) / 1000;
  for (const c of visible) {
    const ctx = c.getContext('2d'); const W = c.width, H = c.height; const { kind, id } = c.dataset;
    ctx.clearRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.filter = 'none';
    if (kind === 'text') {
      ctx.filter = 'brightness(.7)'; cover(ctx, A, W, H); ctx.filter = 'none';
      const d = 3.2, t = T % (d + 0.6);
      if (t < d) { ctx.save(); TEXT_EFFECTS.find((x) => x.id === id).draw(ctx, SAMPLE[id] || 'Summer, unedited', t, d, W, H, { size: 64, color: '#FFFFFF', x: 0.5, y: id === 'lower-third' ? 0.78 : 0.5 }, H / 720); ctx.restore(); }
    } else if (kind === 'look') {
      const r = resolveProps({ look: id, lookAmount: 1 }); const split = W * (0.5 + 0.35 * Math.sin(T * 0.8));
      cover(ctx, A, W, H); ctx.save(); ctx.beginPath(); ctx.rect(split, 0, W - split, H); ctx.clip(); ctx.filter = filterString(r); cover(ctx, A, W, H); ctx.filter = 'none'; drawGrade(ctx, W, H, r); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.fillRect(split - 1, 0, 2, H);
    } else {
      const cyc = T % 3; const p = Math.min(1, Math.max(0, (cyc - 1) / 1.2));
      TRANSITIONS.find((x) => x.id === id).apply(ctx, (a) => cover(ctx, A, W, H, a), (a) => cover(ctx, B, W, H, a), p, W, H);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-use]'); if (!b) return;
  const [type, id] = b.dataset.use.split(':');
  if (!queue('offcut.pendingEffects', { type, id })) return toast("Your browser blocked storage, so this can't be sent to the editor.");
  b.textContent = 'Sent'; b.setAttribute('aria-pressed', 'true'); toast('Sent to the editor. Open it to apply.');
});
