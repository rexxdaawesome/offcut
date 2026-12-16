// Writes vercel.json's /media redirects from media/catalog.json.
// Media is redirected to Mixkit (which sends CORS *), not proxied: a proxied rewrite let Vercel's CDN
// cache a partial Range response and serve it for every later request.
// Most Mixkit files follow a pattern; clips on Mixkit's newer storage path don't, so each gets its own rule.
import { readFileSync, writeFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync('media/catalog.json'));
const vercel = JSON.parse(readFileSync('vercel.json'));

const generic = {
  video: id => `https://assets.mixkit.co/videos/${id}/${id}-360.mp4`,
  thumb: id => `https://assets.mixkit.co/videos/${id}/${id}-thumb-360-0.jpg`,
};
const explicit = [];
for (const v of catalog.videos) {
  const id = v.id.slice(1);
  if (v.local && v.src !== generic.video(id)) explicit.push({ source: '/' + v.local, destination: v.src, permanent: false });
  if (v.thumbLocal && v.thumb && v.thumb !== generic.thumb(id)) explicit.push({ source: '/' + v.thumbLocal, destination: v.thumb, permanent: false });
}

delete vercel.rewrites;
vercel.headers = (vercel.headers || []).filter((h) => !h.source.startsWith('/media/'));
if (!vercel.headers.length) delete vercel.headers;
vercel.redirects = [
  ...explicit,
  { source: '/media/video/:id.mp4', destination: generic.video(':id'), permanent: false },
  { source: '/media/thumbs/:id.jpg', destination: generic.thumb(':id'), permanent: false },
  { source: '/media/audio/m:id.mp3', destination: 'https://assets.mixkit.co/music/:id/:id.mp3', permanent: false },
  { source: '/media/audio/s:id.mp3', destination: 'https://assets.mixkit.co/active_storage/sfx/:id/:id-preview.mp3', permanent: false },
];
writeFileSync('vercel.json', JSON.stringify(vercel, null, 1) + '\n');
console.log(`vercel.json: ${explicit.length} explicit redirects + 4 patterns`);
