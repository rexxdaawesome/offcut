// Writes packs/<id>.json from js/packs-data.js. Run: node scripts/build-packs.mjs
import { writeFileSync } from 'node:fs';
import { PACKS } from '../js/packs-data.js';
for (const p of PACKS) {
  const out = { format: 'offcut-pack', version: 1, id: p.id, name: p.name, description: p.blurb, license: p.credit || 'Offcut presets, free to use in any video.', items: p.items };
  writeFileSync(new URL(`../packs/${p.id}.json`, import.meta.url), JSON.stringify(out, null, 2) + '\n');
}
console.log(`wrote ${PACKS.length} packs`);
