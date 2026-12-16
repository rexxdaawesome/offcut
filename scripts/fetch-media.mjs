// Downloads the bundled Mixkit media (videos, audio, thumbnails) listed in media/catalog.json into media/.
// These files are not kept in the repository. Run: npm run media
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
const cat = JSON.parse(readFileSync('media/catalog.json', 'utf8'));
const jobs = [];
for (const v of cat.videos) {
  if (v.local) jobs.push([v.src, v.local]);
  if (v.thumbLocal && v.thumb) jobs.push([v.thumb, v.thumbLocal]);
}
for (const a of [...cat.music, ...cat.sfx]) if (a.local) jobs.push([a.src, a.local]);
for (const d of ['media/video', 'media/audio', 'media/thumbs']) mkdirSync(d, { recursive: true });
let done = 0, failed = 0;
const todo = jobs.filter(([, to]) => !existsSync(to));
async function worker() {
  while (todo.length) {
    const [from, to] = todo.shift();
    try { const r = await fetch(from); if (!r.ok) throw new Error(r.status); writeFileSync(to, Buffer.from(await r.arrayBuffer())); done++; }
    catch (e) { failed++; console.error('failed', from, e.message); }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`downloaded ${done}, failed ${failed}, already present ${jobs.length - done - failed}`);
if (failed) process.exitCode = 1;
