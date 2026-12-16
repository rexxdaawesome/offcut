import { mountHeader } from './brand.js';
import { esc, toast, footer } from './ui.js';
import { loadCatalog, search, CATS, toPending, queueForEditor, mediaURL } from './catalog.js';
import { formatShort } from './time.js';
mountHeader('stock');
document.querySelector('[data-footer]').outerHTML = footer();

const $ = (s) => document.querySelector(s);
const state = { tab: 'videos', q: '', cat: '' };
let cat, audio;
const queued = new Set((() => { try { return JSON.parse(localStorage.getItem('offcut.pendingAdds') || '[]').map((x) => x.id); } catch { return []; } })());

const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function renderCats() {
  const el = $('#cats');
  el.hidden = state.tab !== 'videos';
  el.innerHTML = ['', ...CATS].map((c) => `<button class="chip" data-cat="${c}" aria-pressed="${state.cat === c}">${c ? title(c) : 'All'}</button>`).join('');
}
const addBtn = (it) => `<button class="add" data-add="${esc(it.id)}" aria-pressed="${queued.has(it.id)}">${queued.has(it.id) ? 'Added' : 'Add to project'}</button>`;
function render() {
  const items = search(cat[state.tab], state.q, state.tab === 'videos' ? state.cat : '');
  $('#count').textContent = `${items.length} ${state.tab === 'videos' ? 'videos' : state.tab === 'music' ? 'tracks' : 'sounds'}`;
  if (!items.length) {
    $('#results').innerHTML = `<div class="empty"><p>Nothing matches “${esc(state.q)}”. Try a broader word, or clear the search.</p><button class="btn" id="clear">Clear search</button></div>`;
    return;
  }
  if (state.tab === 'videos') {
    $('#results').innerHTML = `<div class="grid">${items.map((v) => `
      <article class="media-card"><div class="frame">
        ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy">` : ''}
        <video muted loop playsinline preload="none" data-src="${esc(mediaURL(v))}" ${v.thumb ? '' : 'preload="metadata"'}></video>
        <span class="tag">${esc(title(v.cat))}${v.local ? '' : ' · streams'}</span></div>
        <div class="row"><span class="title">${esc(v.title)}</span>${addBtn(v)}</div>
        <a class="src" href="${esc(v.page)}" target="_blank" rel="noopener">Mixkit</a></article>`).join('')}</div>`;
    for (const f of document.querySelectorAll('.frame')) {
      const vid = f.querySelector('video');
      if (!f.querySelector('img')) vid.src = vid.dataset.src, vid.style.opacity = 1;
      f.addEventListener('mouseenter', () => { if (!vid.src) vid.src = vid.dataset.src; vid.play().catch(() => {}); });
      f.addEventListener('mouseleave', () => vid.pause());
    }
  } else {
    $('#results').innerHTML = `<div class="audio-list">${items.map((a) => `
      <div class="audio-row ${state.tab}"><button class="play" data-play="${esc(mediaURL(a))}" aria-label="Play ${esc(a.title)}">▶</button>
      <span class="t">${esc(a.title)}</span><span class="wave"></span><span class="d">${esc(a.dur)}</span>${addBtn(a)}</div>`).join('')}</div>`;
  }
}
function updateCTA() {
  $('#cta').hidden = !queued.size;
  $('#cta-text').textContent = `${queued.size} item${queued.size === 1 ? '' : 's'} waiting in your editor's bin`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-cat],[data-add],[data-play],#clear');
  if (!t) return;
  if (t.dataset.tab) {
    state.tab = t.dataset.tab; state.cat = '';
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b === t));
    renderCats(); render();
  } else if (t.dataset.cat !== undefined) { state.cat = t.dataset.cat; renderCats(); render(); }
  else if (t.id === 'clear') { state.q = ''; $('#q').value = ''; state.cat = ''; renderCats(); render(); }
  else if (t.dataset.play) {
    if (audio && audio.src.endsWith(t.dataset.play) && !audio.paused) { audio.pause(); t.textContent = '▶'; return; }
    audio?.pause(); document.querySelectorAll('[data-play]').forEach((b) => (b.textContent = '▶'));
    audio = new Audio(t.dataset.play); audio.play().then(() => (t.textContent = '❚❚')).catch(() => toast("This sound couldn't play. Check your connection."));
    audio.onended = () => (t.textContent = '▶');
  } else if (t.dataset.add) {
    const it = [...cat.videos, ...cat.music, ...cat.sfx].find((x) => x.id === t.dataset.add);
    if (queued.has(it.id)) return;
    if (!queueForEditor([toPending(it)])) return toast("Your browser blocked storage, so this can't be sent to the editor.");
    queued.add(it.id); t.textContent = 'Added'; t.setAttribute('aria-pressed', 'true'); updateCTA(); toast('Added. It will be in your bin when you open the editor.');
  }
});
let deb;
$('#q').addEventListener('input', (e) => { clearTimeout(deb); deb = setTimeout(() => { state.q = e.target.value; render(); }, 120); });
const params = new URLSearchParams(location.search);
loadCatalog().then((c) => { cat = c; if (params.get('tab') in c) state.tab = params.get('tab'); document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === state.tab)); renderCats(); render(); updateCTA(); })
  .catch((err) => { $('#results').innerHTML = `<p class="empty">${esc(err.message)} Reload the page to try again.</p>`; });
