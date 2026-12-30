// node tools/credits.mjs [--write]   builds the "[Vehicles, aircraft, soldiers]" section of public/CREDITS.txt from the credit fields in assets/models/*.bin
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIR = ROOT + 'assets/models', FILE = ROOT + 'public/CREDITS.txt';
const head = f => { const b = fs.readFileSync(DIR + '/' + f); if (b.toString('latin1', 0, 4) !== 'SFX1') return null; return JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4))); };
const by = new Map();
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.bin')).sort()) { const h = head(f); if (!h || !h.credit) { console.error('no credit in', f); continue; } const c = h.credit, id = c.url; if (!by.has(id)) by.set(id, { c, keys: [] }); by.get(id).keys.push(h.key); for (const x of c.also || []) { if (!by.has(x.url)) by.set(x.url, { c: x, keys: [] }); by.get(x.url).keys.push(h.key); } }
const rows = [...by.values()].sort((a, b) => a.c.title.localeCompare(b.c.title)).map(({ c, keys }) => `"${c.title}" by ${c.author}, ${c.url}, ${c.license}, modified${c.note ? ' (' + c.note + ')' : ''} [${[...new Set(keys)].join(', ')}]`);
const text = ['[Vehicles, aircraft, soldiers]',
  'Vehicle, aircraft, drone and soldier models are built from the models listed here (CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ ,',
  'CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/). Every one was modified for the game: polygon count reduced, parts removed,',
  'separated or re-posed, resized, repainted or re-graded, national and unit markings, numbers and lettering removed, textures re-baked into one',
  'sheet per model; soldier poses were baked from the rig. The names in brackets are the game units that use the model.',
  ...rows].join('\n') + '\n';
if (!process.argv.includes('--write')) { console.log(text); process.exit(0); }
const src = fs.readFileSync(FILE, 'utf8'), a = src.indexOf('[Vehicles, aircraft, soldiers]'); if (a < 0) throw new Error('section header missing');
let b = src.indexOf('\n[', a + 5); if (b < 0) b = src.length; else b += 1;
fs.writeFileSync(FILE, src.slice(0, a) + text + '\n' + src.slice(b)); console.log('wrote', rows.length, 'credit rows');
