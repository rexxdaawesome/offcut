// The editor's Packs tab: lists packs added on the Asset packs page and applies their items.
import { esc, toast } from './ui.js';
import { packById, packMeta } from './packs-data.js';
import { getLibrary, toggleLibrary } from './packs-library.js';

const ICON = { look: '◑', text: 'Aa', transition: '⇄', sfx: '♪', music: '♫' };

/** What clicking a pack item does, as a plain action description. Pure, so it can be tested. */
export function itemAction(it) {
  if (it.type === 'look') return { fn: 'applyFx', args: ['look', it.id, { lookAmount: it.amount / 100 }] };
  if (it.type === 'transition') return { fn: 'applyFx', args: ['transition', it.id, { transitionDur: it.dur }] };
  if (it.type === 'text') return { fn: 'addText', args: [it.id, undefined, it.props.text, it.props] };
  return { fn: 'addMedia', id: it.id };
}

export function setupPacks({ S, addMedia, applyFx, addText, showPane }) {
  const el = document.getElementById('packs-pane');
  if (!el) return;
  let catalog = null;
  const loadCatalog = () => (catalog ??= fetch('media/catalog.json').then((r) => r.json()).then((c) => new Map([...c.music.map((m) => ({ ...m, kind: 'audio' })), ...c.sfx.map((m) => ({ ...m, kind: 'audio' }))].map((m) => [m.id, m]))));

  function render() {
    const lib = getLibrary().map(packById).filter(Boolean);
    if (!lib.length) {
      el.innerHTML = `<p class="hint">Packs you add on the Asset packs page show up here, ready to click.</p><p><a class="btn" href="packs.html">Browse asset packs</a></p>`;
      return;
    }
    el.innerHTML = `<p class="hint">Titles land at the playhead. Looks and transitions apply to the selected clip. Sounds go to your Project bin.</p>` +
      lib.map((p) => `<section class="pack-sec">
        <div class="pack-h"><strong>${esc(p.name)}</strong><span>${packMeta(p)}</span><button class="link" data-remove="${p.id}" aria-label="Remove ${esc(p.name)} from the editor">Remove</button></div>
        <div class="tiles">${p.items.map((it, i) => `<button class="tile" data-pack="${p.id}:${i}"><span class="aa" style="font-size:18px">${ICON[it.type]}</span>${esc(it.name)}</button>`).join('')}</div>
      </section>`).join('') + `<p><a class="btn" href="packs.html">Get more packs</a></p>`;
  }

  el.addEventListener('click', async (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) { toggleLibrary(rm.dataset.remove); render(); return; }
    const b = e.target.closest('[data-pack]'); if (!b) return;
    const [pid, i] = b.dataset.pack.split(':'); const it = packById(pid)?.items[+i]; if (!it) return;
    const a = itemAction(it);
    if (a.fn === 'applyFx') return applyFx(...a.args);
    if (a.fn === 'addText') { const [id, , text, props] = a.args; return addText(id, S.t, text, props); }
    const m = (await loadCatalog().catch(() => new Map())).get(a.id);
    if (!m) return toast("This sound isn't available right now.");
    const added = await addMedia([{ id: m.id, kind: 'audio', title: m.title, src: m.local || m.src, thumb: '', source: 'https://mixkit.co' }]);
    toast(added.length ? `${m.title} added to your Project bin.` : `${m.title} is already in your Project bin.`);
  });
  render();
  addEventListener('storage', (e) => { if (e.key === 'offcut.packs') render(); });
  if (new URLSearchParams(location.search).get('pane') === 'packs') showPane('right', 'packs');
}
