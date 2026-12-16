import { mountHeader } from './brand.js';
import { esc, toast, footer } from './ui.js';
import { openStore } from './store.js';
import { TEMPLATES } from './templates.js';
mountHeader('projects');
document.querySelector('[data-footer]').outerHTML = footer();
const $ = (s) => document.querySelector(s);
const shapes = { blank: [['var(--soft)', 40, 44]], vlog: [['var(--ct)', 22, 14], ['var(--cv)', 40, 30], ['var(--cv)', 30, 30], ['var(--ca)', 50, 12]], short: [['var(--cv)', 22, 44], ['var(--ct)', 22, 20]], slideshow: [['var(--cv)', 30, 30], ['var(--cv)', 30, 30], ['var(--cv)', 30, 30]] };
$('#tpl').innerHTML = TEMPLATES.map((t) => `<a href="editor.html#new-${t.id}"><span class="shape">${shapes[t.id].map(([c, w, h]) => `<i style="background:${c};width:${w}px;height:${h}px"></i>`).join('')}</span><b>${esc(t.name)}</b><span>${esc(t.note)}</span></a>`).join('');

const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
let store;
async function render() {
  const list = store ? await store.listProjects() : [];
  if (!list.length) { $('#proj').innerHTML = `<p class="empty" style="grid-column:1/-1">No projects yet. Pick a starting point above, or press New project.</p>`; return; }
  $('#proj').innerHTML = list.map((p) => {
    const th = p.thumb || p.media?.find((m) => m.thumb)?.thumb || '';
    return `<article class="pc" data-id="${esc(p.id)}"><a class="th" href="editor.html#${esc(p.id)}" style="${th ? `background-image:url('${esc(th)}')` : ''}" aria-label="Open ${esc(p.name)}"></a>
      <div class="meta"><input value="${esc(p.name)}" aria-label="Project name" data-rename><small>${p.clips.length} clips · edited ${ago(p.updated)}</small></div>
      <div class="acts"><a class="btn" href="editor.html#${esc(p.id)}">Open</a><button class="btn" data-del>Delete</button></div></article>`;
  }).join('');
}
document.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-rename]')) return;
  const id = e.target.closest('.pc').dataset.id; const p = await store.getProject(id);
  p.name = e.target.value.trim() || 'Untitled project'; p.updated = Date.now(); await store.saveProject(p); toast('Renamed'); render();
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  const card = b.closest('.pc');
  if (b.dataset.sure) { await store.deleteProject(card.dataset.id); toast('Project deleted'); render(); return; }
  b.dataset.sure = '1'; b.textContent = 'Press again to delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000);
});
openStore().then((s) => {
  store = s;
  if (!s) $('#store-note').innerHTML = `<p class="note">Projects won't be saved in this browser, because it blocks storage (often in private windows). You can still edit and export.</p>`;
  render();
});
