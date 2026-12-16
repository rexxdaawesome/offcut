// Writes vercel.json's /media rewrites from media/catalog.json.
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
  if (v.local && v.src !== generic.video(id)) explicit.push({ source: '/' + v.local, destination: v.src });
  if (v.thumbLocal && v.thumb && v.thumb !== generic.thumb(id)) explicit.push({ source: '/' + v.thumbLocal, destination: v.thumb });
}

vercel.rewrites = [
  ...explicit,
  { source: '/media/video/:id.mp4', destination: generic.video(':id') },
  { source: '/media/thumbs/:id.jpg', destination: generic.thumb(':id') },
  { source: '/media/audio/m:id.mp3', destination: 'https://assets.mixkit.co/music/:id/:id.mp3' },
  { source: '/media/audio/s:id.mp3', destination: 'https://assets.mixkit.co/active_storage/sfx/:id/:id-preview.mp3' },
];
writeFileSync('vercel.json', JSON.stringify(vercel, null, 1) + '\n');
console.log(`vercel.json: ${explicit.length} explicit rewrites + 4 patterns`);
