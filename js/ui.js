// Small shared helpers for pages.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let tt;
export function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 2200);
}
import { logoSVG } from './brand.js';
export const footer = () => `<footer class="site-foot"><a class="brand" href="index.html" aria-label="Offcut home">${logoSVG(22)}<span>offcut</span></a><span>Offcut is a free video editor for creators. It runs in your browser and saves projects on your device.</span><span>Stock video, music and sound effects from <a href="https://mixkit.co">Mixkit</a>, free under the <a href="https://mixkit.co/license/">Mixkit License</a>.</span></footer>`;
