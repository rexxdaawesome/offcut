// Timecode helpers.
const p2 = (n) => String(n).padStart(2, '0');
export function formatTC(sec, fps = 30) {
  const total = Math.max(0, Math.round(sec * fps));
  const f = total % fps, s = Math.floor(total / fps);
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}:${p2(f)}`;
}
export const formatShort = (sec) => `${Math.floor(sec / 60)}:${p2(Math.floor(sec % 60))}`;
