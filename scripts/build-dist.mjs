// Builds dist/ for hosting: one minified bundle per page, minified CSS, and the catalog and pack files.
// Media is not copied; vercel.json rewrites /media/* to the same files on Mixkit's CDN.
import { execSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
const sh = (c) => execSync(c, { stdio: 'inherit' });
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/media', { recursive: true }); mkdirSync('dist/packs', { recursive: true });
const pages = ['editor', 'effects-page', 'home', 'packs', 'stock'].map((p) => `js/${p}.js`).join(' ');
sh(`npx --yes esbuild@0.24.0 ${pages} --bundle --splitting --chunk-names=chunk-[hash] --minify --format=esm --target=es2022 --outdir=dist/js --log-level=warning`);
sh(`npx --yes esbuild@0.24.0 css/*.css --minify --outdir=dist/css --log-level=warning`);
for (const f of readdirSync('.').filter((f) => f.endsWith('.html') || f === 'favicon.svg' || f === 'vercel.json')) copyFileSync(f, `dist/${f}`);
for (const f of readdirSync('packs')) copyFileSync(`packs/${f}`, `dist/packs/${f}`);
writeFileSync('dist/media/catalog.json', JSON.stringify(JSON.parse(readFileSync('media/catalog.json', 'utf8'))));
console.log('dist ready');
