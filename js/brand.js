// Offcut brand: logo mark and the shared site header.
export const logoSVG = (size = 28) =>
  `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><path d="M4 14 L4 60 L50 60 Z" fill="#B39BFF"/><path d="M16 4 L60 4 L60 48 Z" fill="#3D8BFF"/></svg>`;

export const NAV = [
  ['projects', 'index.html', 'Projects'],
  ['editor', 'editor.html', 'Editor'],
  ['stock', 'stock.html', 'Stock'],
  ['effects', 'effects.html', 'Effects'],
  ['packs', 'packs.html', 'Asset packs'],
];

export const renderHeader = (active) => `
<header class="site-head">
  <a class="brand" href="index.html" aria-label="Offcut home">${logoSVG(26)}<span>offcut</span></a>
  <nav class="site-nav">${NAV.map(([k, href, label]) =>
    `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
  <a class="btn primary" href="editor.html">Open editor</a>
</header>`;

export function mountHeader(active) {
  const slot = document.querySelector('[data-header]');
  if (slot) slot.outerHTML = renderHeader(active);
}
