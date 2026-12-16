// Free stock catalog (Mixkit). Local files are bundled; the rest stream from Mixkit.
export const CATS = ['nature', 'city', 'people', 'food', 'abstract', 'technology'];
export function normalize(raw) {
  const vid = (raw.videos || []).map((v) => ({ ...v, kind: 'video', thumb: v.thumbLocal && !v.noThumb ? v.thumbLocal : v.thumb }));
  const aud = (list, kind) => (list || []).map((a) => ({ ...a, kind, cat: kind === 'music' ? 'music' : 'sound effect' }));
  return { videos: vid, music: aud(raw.music, 'music'), sfx: aud(raw.sfx, 'sfx') };
}
export async function loadCatalog(url = 'media/catalog.json') {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Couldn't load the stock list (${r.status}).`);
  return normalize(await r.json());
}
export function search(items, query = '', cat = '') {
  const q = query.trim().toLowerCase();
  return items.filter((i) => (!cat || i.cat === cat) && (!q || i.title.toLowerCase().includes(q) || (i.cat || '').toLowerCase().includes(q)));
}
export const mediaURL = (item) => item.local || item.src;
// What the editor needs to bring a stock item into a project.
export const toPending = (item) => ({ id: item.id, kind: item.kind === 'video' ? 'video' : 'audio', title: item.title, src: mediaURL(item), thumb: item.thumb || '', source: item.page || 'https://mixkit.co' });
export function queueForEditor(items) {
  const key = 'offcut.pendingAdds';
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    for (const it of items) if (!list.some((x) => x.id === it.id)) list.push(it);
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch { return false; }
}
// True when a media src may be served from another origin (hosted /media paths redirect to Mixkit),
// so the element must be requested with CORS or the editor's canvas can't be exported.
export function needsCors(src) { return !!src && !/^(blob|data):/.test(src); }
