// Color, looks, text effects and transitions. Pure functions plus canvas drawing helpers.
export const COLOR_DEFAULTS = { exposure: 0, contrast: 0, saturation: 100, temperature: 0, hue: 0, blur: 0, vignette: 0, tint: 0 };

export function filterString(p = {}) {
  const v = { ...COLOR_DEFAULTS, ...p };
  const parts = [`brightness(${+(1 + v.exposure).toFixed(3)})`, `contrast(${+(1 + v.contrast / 100).toFixed(3)})`, `saturate(${+(v.saturation / 100).toFixed(3)})`];
  if (v.temperature > 0) parts.push(`sepia(${+(v.temperature / 250).toFixed(3)})`);
  if (v.temperature < 0) parts.push(`hue-rotate(${+(v.temperature * 0.12).toFixed(2)}deg)`);
  if (v.hue) parts.push(`hue-rotate(${v.hue}deg)`);
  if (v.blur) parts.push(`blur(${v.blur}px)`);
  return parts.join(' ');
}

export const LOOKS = [
  { id: 'golden-hour', name: 'Golden hour', props: { exposure: 0.06, contrast: 8, saturation: 118, temperature: 45, vignette: 0.25 } },
  { id: 'teal-orange', name: 'Teal & orange', props: { contrast: 18, saturation: 125, hue: -8, temperature: 18, tint: 0.12 }, tintColor: '#0b6b73' },
  { id: 'mono', name: 'Mono', props: { saturation: 0, contrast: 22, vignette: 0.3 } },
  { id: 'faded-film', name: 'Faded film', props: { contrast: -18, saturation: 80, exposure: 0.08, temperature: 20, tint: 0.1 }, tintColor: '#3b2a1a' },
  { id: 'cool-night', name: 'Cool night', props: { exposure: -0.12, contrast: 12, saturation: 85, temperature: -60, vignette: 0.35 } },
  { id: 'vivid', name: 'Vivid', props: { contrast: 15, saturation: 150, exposure: 0.04 } },
  { id: 'matte', name: 'Matte', props: { contrast: -25, saturation: 92, exposure: 0.05 } },
  { id: 'warm-vintage', name: 'Warm vintage', props: { temperature: 80, contrast: -6, saturation: 90, vignette: 0.4, tint: 0.08 }, tintColor: '#6b3d12' },
];
export const lookById = (id) => LOOKS.find((l) => l.id === id);

// Clip color props after applying its look at lookAmount (0..1). Looks add their offset from neutral.
export function resolveProps(props = {}) {
  const out = { ...COLOR_DEFAULTS };
  for (const k in COLOR_DEFAULTS) if (props[k] != null) out[k] = props[k];
  const look = lookById(props.look);
  if (look) {
    const a = props.lookAmount ?? 1;
    for (const [k, v] of Object.entries(look.props)) out[k] = +(out[k] + (v - COLOR_DEFAULTS[k]) * a).toFixed(4);
    out.tintColor = look.tintColor;
  }
  return out;
}

export function fadeAt(c, t) {
  const local = t - c.start, d = c.out - c.in;
  const fi = c.props?.fadeIn || 0, fo = c.props?.fadeOut || 0;
  let a = 1;
  if (fi > 0 && local < fi) a = Math.min(a, Math.max(0, local / fi));
  if (fo > 0 && local > d - fo) a = Math.min(a, Math.max(0, (d - local) / fo));
  return a;
}

// Vignette and tint are drawn as overlays after the frame.
export function drawGrade(ctx, W, H, r) {
  if (r.tint > 0 && r.tintColor) { ctx.save(); ctx.globalAlpha = Math.min(1, r.tint); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = r.tintColor; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  if (r.vignette > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, r.vignette)})`);
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
}

// ---------- Text effects ----------
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const back = (x) => { x = Math.min(1, Math.max(0, x)); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
function font(ctx, st, S) { ctx.font = `${st.weight || 400} ${Math.round(st.size * S)}px ${st.family || "'Archivo Black', 'Archivo', sans-serif"}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
const outFade = (t, d) => Math.min(1, Math.max(0, (d - t) / 0.3));
function lines(text) { return String(text || '').split('\n'); }
function fillLines(ctx, text, x, y, S, st, mode = 'fill') {
  const L = lines(text), lh = st.size * S * 1.1;
  L.forEach((l, i) => { const yy = y + (i - (L.length - 1) / 2) * lh; if (mode !== 'stroke') ctx.fillText(l, x, yy); if (mode !== 'fill') ctx.strokeText(l, x, yy); });
}

export const TEXT_EFFECTS = [
  { id: 'pop-in', name: 'Pop in', draw(ctx, text, t, d, W, H, st, S) {
    font(ctx, st, S); const k = back(t / 0.45); ctx.globalAlpha *= Math.min(1, t / 0.15) * outFade(t, d);
    ctx.translate(st.x * W, st.y * H); ctx.scale(k, k); ctx.fillStyle = st.color; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18 * S; fillLines(ctx, text, 0, 0, S, st);
  } },
  { id: 'typewriter', name: 'Typewriter', draw(ctx, text, t, d, W, H, st, S) {
    st = { ...st, family: "'Archivo', sans-serif", weight: 600 }; font(ctx, st, S); ctx.textAlign = 'left';
    const n = Math.floor(t * 18), shown = String(text).slice(0, n); ctx.globalAlpha *= outFade(t, d);
    const full = ctx.measureText(String(text).split('\n')[0]).width; const x = st.x * W - full / 2;
    ctx.fillStyle = st.color; const L = shown.split('\n'); const lh = st.size * S * 1.15;
    L.forEach((l, i) => ctx.fillText(l, x, st.y * H + i * lh));
    if (Math.floor(t * 2) % 2 === 0) { const w = ctx.measureText(L[L.length - 1]).width; ctx.fillRect(x + w + 4 * S, st.y * H + (L.length - 1) * lh - st.size * S * 0.45, 3 * S, st.size * S * 0.9); }
  } },
  { id: 'neon', name: 'Neon', draw(ctx, text, t, d, W, H, st, S) {
    font(ctx, st, S); const flick = t < 0.6 ? (Math.sin(t * 60) > 0 ? 1 : 0.3) : 0.85 + 0.15 * Math.sin(t * 5);
    ctx.globalAlpha *= flick * outFade(t, d); const c = st.color === '#FFFFFF' ? '#B39BFF' : st.color;
    ctx.shadowColor = c; ctx.strokeStyle = c; ctx.lineWidth = 3 * S;
    for (const b of [40, 20, 8]) { ctx.shadowBlur = b * S; fillLines(ctx, text, st.x * W, st.y * H, S, st, 'stroke'); }
    ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.globalAlpha *= 0.9; fillLines(ctx, text, st.x * W, st.y * H, S, st);
  } },
  { id: 'slide-up', name: 'Slide up', draw(ctx, text, t, d, W, H, st, S) {
    font(ctx, st, S); const k = ease(t / 0.5); ctx.globalAlpha *= k * outFade(t, d);
    ctx.fillStyle = st.color; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 14 * S; fillLines(ctx, text, st.x * W, st.y * H + (1 - k) * 50 * S, S, st);
  } },
  { id: 'lower-third', name: 'Lower third', draw(ctx, text, t, d, W, H, st, S) {
    const [a, b = ''] = lines(text); const k = ease(t / 0.5); ctx.globalAlpha *= outFade(t, d);
    const sz = st.size * S * 0.6, x0 = W * 0.06, y0 = H * 0.76;
    ctx.font = `400 ${sz}px 'Archivo Black', sans-serif`; const wA = ctx.measureText(a).width; ctx.font = `500 ${sz * 0.6}px 'Archivo', sans-serif`; const wB = ctx.measureText(b).width;
    const w = Math.max(wA, wB) + sz * 1.2;
    ctx.fillStyle = '#3D8BFF'; ctx.fillRect(x0, y0, 6 * S, sz * (b ? 2.1 : 1.4));
    ctx.fillStyle = 'rgba(16,16,16,.82)'; ctx.fillRect(x0 + 6 * S, y0, w * k, sz * (b ? 2.1 : 1.4));
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w * k + 6 * S, sz * 2.2); ctx.clip();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = st.color; ctx.font = `400 ${sz}px 'Archivo Black', sans-serif`; ctx.fillText(a, x0 + sz * 0.6, y0 + sz * 0.7);
    if (b) { ctx.fillStyle = '#B9B9B9'; ctx.font = `500 ${sz * 0.6}px 'Archivo', sans-serif`; ctx.fillText(b, x0 + sz * 0.6, y0 + sz * 1.55); }
    ctx.restore();
  } },
  { id: 'karaoke', name: 'Karaoke', draw(ctx, text, t, d, W, H, st, S) {
    st = { ...st, family: "'Archivo', sans-serif", weight: 800 }; font(ctx, st, S); ctx.globalAlpha *= Math.min(1, t / 0.15) * outFade(t, d);
    const words = String(text).replace(/\n/g, ' ').split(' '); const sp = ctx.measureText(' ').width;
    const ws = words.map((w) => ctx.measureText(w).width); const total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    let x = st.x * W - total / 2; const y = st.y * H; const active = Math.min(words.length - 1, Math.floor((t / Math.max(0.1, d - 0.3)) * words.length));
    ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    words.forEach((w, i) => { ctx.lineWidth = 8 * S; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(w, x, y); ctx.fillStyle = i === active ? '#C8E04A' : i < active ? st.color : 'rgba(255,255,255,.75)';
      if (i === active) { ctx.save(); ctx.translate(x + ws[i] / 2, y); ctx.scale(1.08, 1.08); ctx.fillText(w, -ws[i] / 2, 0); ctx.restore(); } else ctx.fillText(w, x, y); x += ws[i] + sp; });
  } },
  { id: 'glitch', name: 'Glitch', draw(ctx, text, t, d, W, H, st, S) {
    font(ctx, st, S); ctx.globalAlpha *= Math.min(1, t / 0.1) * outFade(t, d); const j = (Math.sin(t * 37) * Math.sin(t * 13)) > 0.6 || t < 0.4;
    const o = j ? 6 * S : 1.5 * S; ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ff2b6a'; fillLines(ctx, text, st.x * W - o, st.y * H, S, st); ctx.fillStyle = '#2bd4ff'; fillLines(ctx, text, st.x * W + o, st.y * H + (j ? 2 * S : 0), S, st);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = st.color; fillLines(ctx, text, st.x * W, st.y * H, S, st);
  } },
  { id: 'outline', name: 'Outline', draw(ctx, text, t, d, W, H, st, S) {
    font(ctx, st, S); ctx.globalAlpha *= Math.min(1, t / 0.2) * outFade(t, d); ctx.lineWidth = 2.5 * S; ctx.strokeStyle = st.color;
    fillLines(ctx, text, st.x * W, st.y * H, S, st, 'stroke');
    const k = ease((t - 0.3) / 0.8); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * st.x - W / 2 + W * k, H); ctx.clip(); ctx.fillStyle = st.color; fillLines(ctx, text, st.x * W, st.y * H, S, st); ctx.restore();
  } },
];
export const textEffectById = (id) => TEXT_EFFECTS.find((e) => e.id === id) || TEXT_EFFECTS[0];

export function drawText(ctx, clip, t, W, H) {
  const p = clip.props || {}; const local = t - clip.start; const d = clip.out - clip.in;
  const st = { size: p.size || 64, color: p.color || '#FFFFFF', x: p.x ?? 0.5, y: p.y ?? 0.78 };
  const S = H / 720; ctx.save(); ctx.globalAlpha = (p.opacity ?? 100) / 100;
  if (p.box) { /* optional caption box behind text */ }
  textEffectById(p.effect).draw(ctx, p.text ?? 'Your title', local, d, W, H, st, S); ctx.restore();
}

// ---------- Transitions (on the incoming clip, over its first `dur` seconds) ----------
export const TRANSITIONS = [
  { id: 'cross-dissolve', name: 'Cross dissolve', apply(ctx, A, B, p) { A(1); B(p); } },
  { id: 'dip-to-black', name: 'Dip to black', apply(ctx, A, B, p, W, H) { if (p < 0.5) { A(1); ctx.fillStyle = `rgba(0,0,0,${p * 2})`; ctx.fillRect(0, 0, W, H); } else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); B((p - 0.5) * 2); } } },
  { id: 'dip-to-white', name: 'Dip to white', apply(ctx, A, B, p, W, H) { if (p < 0.5) { A(1); ctx.fillStyle = `rgba(255,255,255,${p * 2})`; ctx.fillRect(0, 0, W, H); } else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); B((p - 0.5) * 2); } } },
  { id: 'wipe-left', name: 'Wipe left', apply(ctx, A, B, p, W, H) { A(1); ctx.save(); ctx.beginPath(); ctx.rect(W * (1 - p), 0, W * p, H); ctx.clip(); B(1); ctx.restore(); } },
  { id: 'push', name: 'Push', apply(ctx, A, B, p, W) { const e = ease(p); ctx.save(); ctx.translate(-W * e, 0); A(1); ctx.restore(); ctx.save(); ctx.translate(W * (1 - e), 0); B(1); ctx.restore(); } },
  { id: 'zoom', name: 'Zoom', apply(ctx, A, B, p, W, H) { B(1); ctx.save(); ctx.globalAlpha = 1 - p; ctx.translate(W / 2, H / 2); const s = 1 + p * 0.6; ctx.scale(s, s); ctx.translate(-W / 2, -H / 2); A(1 - p); ctx.restore(); } },
];
export const transitionById = (id) => TRANSITIONS.find((x) => x.id === id);
