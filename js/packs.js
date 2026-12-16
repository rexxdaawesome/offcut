// Asset packs store page: grid of packs, a detail view at #<pack-id>, and "Add to editor".
import { mountHeader } from './brand.js';
import { esc, toast, footer } from './ui.js';
import { PACKS, KINDS, packById, packMeta, searchPacks } from './packs-data.js';
import { filterString, resolveProps } from './effects.js';
import { getLibrary, toggleLibrary } from './packs-library.js';
mountHeader('packs');
document.querySelector('[data-footer]').outerHTML = footer();

const $ = (s) => document.querySelector(s);
const state = { q: '', kind: '' };
const catalog = fetch('media/catalog.json').then((r) => r.json()).catch(() => ({ music: [], sfx: [] }));
let audio;

const addBtn = (p, cls = 'add') => { const on = getLibrary().includes(p.id); return `<button class="${cls}" data-add="${p.id}" aria-pressed="${on}">${on ? 'In your editor' : 'Add to editor'}</button>`; };

function renderCollage() {
  const picks = ['golden-hour-looks', 'social-captions', 'lo-fi-beats', 'glitch-kit'].map(packById);
  $('#collage').innerHTML = picks.map((p) => `<figure><img src="${p.cover}" alt=""><figcaption>${esc(p.name)}</figcaption></figure>`).join('');
}
function renderKinds() {
  $('#kinds').innerHTML = KINDS.map(([k, label]) => `<button class="chip" data-kind="${k}" aria-pressed="${state.kind === k}">${label}</button>`).join('');
}
function renderGrid() {
  const list = searchPacks(state.q, state.kind);
  $('#count').textContent = `${list.length} of ${PACKS.length} packs`;
  if (!list.length) {
    $('#cards').innerHTML = `<div class="empty"><p>No packs match “${esc(state.q)}”. Try another word, or clear the search.</p><button class="btn" id="clear">Clear search</button></div>`;
    return;
  }
  $('#cards').innerHTML = `<div class="packs-grid">${list.map((p) => `
    <article class="pack-card">
      <a class="cover" href="#${p.id}" aria-label="${esc(p.name)}"><img src="${p.cover}" alt="" loading="lazy"><span class="badge">Free</span></a>
      <h3><a href="#${p.id}">${esc(p.name)}</a></h3>
      <p class="meta">${packMeta(p)}</p>
      <p class="price">Free</p>
      ${addBtn(p)}
    </article>`).join('')}</div>`;
}
function renderCta() {
  const n = getLibrary().length;
  $('#cta').hidden = !n;
  $('#cta-text').textContent = `${n} pack${n === 1 ? '' : 's'} in your editor's Packs tab`;
}

// ---------------------------------------------------------------- detail
const typeName = { look: 'Look', text: 'Title', transition: 'Transition', sfx: 'Sound effect', music: 'Music' };
function preview(it, p) {
  if (it.type === 'look') return `<img src="${p.cover}" alt="" style="filter:${filterString(resolveProps({ look: it.id, lookAmount: it.amount / 100 }))}">`;
  if (it.type === 'text') {
    const c = esc(it.props.color || '#fff');
    if (it.id === 'lower-third') return `<img src="${p.cover}" alt="" style="filter:brightness(.6)"><span class="lt" style="color:${c}">${esc(it.props.text)}</span>`;
    const fx = { neon: `text-shadow:0 0 10px ${c},0 0 22px ${c}`, outline: `-webkit-text-stroke:2px ${c};color:transparent`, glitch: 'text-shadow:3px 0 #ff2e63,-3px 0 #08d9d6' }[it.id] || '';
    return `<img src="${p.cover}" alt="" style="filter:brightness(.55)"><span class="txt" style="color:${c};font-size:${Math.round(Math.min(34, it.props.size / 3.2))}px;${fx}">${esc(it.props.text)}</span>`;
  }
  if (it.type === 'transition') return '<span class="tr" aria-hidden="true"><i></i><i></i></span>';
  return `<button class="play" data-play="${it.id}" aria-label="Play ${esc(it.name)}">▶</button>`;
}
function renderDetail(p) {
  const media = p.preview ? `<video src="${p.preview}" poster="${p.cover}" muted loop playsinline autoplay></video>` : `<img src="${p.cover}" alt="">`;
  $('#detail').innerHTML = `
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#">Asset packs</a> / ${esc(p.name)}</nav>
    <div class="pack-detail">
      <div class="hero-media">${media}<span class="badge">Free</span></div>
      <div>
        <h1>${esc(p.name)}</h1>
        <p class="price">Free</p>
        <p class="lead">${esc(p.blurb)}</p>
        <p class="meta" style="color:var(--dim)">${packMeta(p)}</p>
        <div class="actions">${addBtn(p, 'btn primary')}<a class="btn" href="packs/${p.id}.json" download="${p.id}.json">Download pack (.json)</a></div>
        <p class="credit">${esc(p.credit || 'Offcut presets. Free to use in any video, personal or commercial.')}</p>
      </div>
    </div>
    <h2 style="font-size:24px;margin:0 0 16px">What's inside</h2>
    <div class="items">${p.items.map((it) => `<div class="item"><div class="pv">${preview(it, p)}</div><div class="nm">${esc(it.name)}<span class="ty">${typeName[it.type]}</span></div></div>`).join('')}</div>`;
  document.title = `${p.name} — Offcut asset packs`;
}

function route() {
  const p = packById(location.hash.slice(1));
  $('#store').hidden = !!p; $('#detail').hidden = !p;
  audio?.pause();
  if (p) { renderDetail(p); scrollTo(0, 0); } else document.title = 'Asset packs — Offcut';
  if (!p && location.hash === '#all-packs') $('#all-packs').scrollIntoView();
}

document.addEventListener('click', async (e) => {
  const add = e.target.closest('[data-add]');
  if (add) {
    const on = toggleLibrary(add.dataset.add), p = packById(add.dataset.add);
    document.querySelectorAll(`[data-add="${p.id}"]`).forEach((b) => { b.setAttribute('aria-pressed', on); b.textContent = on ? 'In your editor' : 'Add to editor'; });
    toast(on ? `${p.name} added. Find it in the editor's Packs tab.` : `${p.name} removed from your editor.`);
    renderCta(); return;
  }
  const k = e.target.closest('[data-kind]');
  if (k) { state.kind = k.dataset.kind; renderKinds(); renderGrid(); return; }
  if (e.target.id === 'clear') { state.q = ''; state.kind = ''; $('#q').value = ''; renderKinds(); renderGrid(); $('#q').focus(); return; }
  const pl = e.target.closest('[data-play]');
  if (pl) {
    const cat = await catalog, m = [...cat.music, ...cat.sfx].find((x) => x.id === pl.dataset.play);
    if (!m) return;
    const was = pl.getAttribute('aria-pressed') === 'true';
    audio?.pause(); document.querySelectorAll('[data-play]').forEach((b) => { b.textContent = '▶'; b.setAttribute('aria-pressed', 'false'); });
    if (was) return;
    audio = new Audio(m.local || m.src); audio.play().catch(() => toast("This sound couldn't play."));
    audio.onended = () => { pl.textContent = '▶'; pl.setAttribute('aria-pressed', 'false'); };
    pl.textContent = '❚❚'; pl.setAttribute('aria-pressed', 'true');
  }
});
let deb;
$('#q').addEventListener('input', (e) => { clearTimeout(deb); deb = setTimeout(() => { state.q = e.target.value; renderGrid(); }, 150); });
addEventListener('hashchange', route);

renderCollage(); renderKinds(); renderGrid(); renderCta(); route();
