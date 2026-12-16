// The packs a person has added to their editor, kept in localStorage under "offcut.packs".
const KEY = 'offcut.packs';
const store = () => globalThis.localStorage;

export function getLibrary() {
  try { const v = JSON.parse(store()?.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
/** Adds the pack if missing, removes it if present. Returns true when the pack is now in the library. */
export function toggleLibrary(id) {
  const lib = getLibrary(), on = !lib.includes(id);
  const next = on ? [...lib, id] : lib.filter((x) => x !== id);
  try { store()?.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: the change lasts for this page only */ }
  return on;
}
