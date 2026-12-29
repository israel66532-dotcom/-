// node tools/credits.mjs   (re)writes the "[Civil life]" section of public/CREDITS.txt from the credit fields of the ships (assets/models/t*.bin with kind 'ship') and assets/life/*.bin
import fs from 'node:fs';
const R = '/home/user/-/seven-fronts/', FILE = R + 'public/CREDITS.txt', by = new Map();
const head = f => { const b = fs.readFileSync(f); return JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4))); };
const SHIPS = ['tcontainer', 'tcargo', 'ttanker', 'tfishing', 'tferry'].map(k => R + `assets/models/${k}.bin`), LIFE = fs.existsSync(R + 'assets/life') ? fs.readdirSync(R + 'assets/life').filter(f => f.endsWith('.bin')).map(f => R + 'assets/life/' + f) : [];
for (const f of [...SHIPS, ...LIFE].filter(f => fs.existsSync(f))) { const h = head(f); for (const c of [h.credit, ...(h.credit.also || [])]) { if (!by.has(c.url)) by.set(c.url, { c, keys: [] }); by.get(c.url).keys.push(h.key); } }
const rows = [...by.values()].sort((a, b) => a.c.title.localeCompare(b.c.title)).map(({ c, keys }) => `"${c.title}" by ${c.author}, ${c.url}, ${c.license}, modified${c.note ? ' (' + c.note + ')' : ''} [${[...new Set(keys)].join(', ')}]`);
const text = ['[Civil life]', 'Merchant ships, small craft, cars, buses, lorries, farm machines and people (CC BY 4.0: https://creativecommons.org/licenses/by/4.0/). Every model was', 'modified for the game: polygon count reduced, resized, company names, numbers, plates and flags removed, textures re-baked into one sheet per file.', 'The names in brackets are the game files that use the model. The parts of the economic sites are listed under [Buildings and props].', ...rows].join('\n') + '\n';
let s = fs.readFileSync(FILE, 'utf8'); const a = s.indexOf('[Civil life]');
if (a >= 0) { let b = s.indexOf('\n[', a + 5); b = b < 0 ? s.length : b + 1; s = s.slice(0, a) + text + (b < s.length ? '\n' : '') + s.slice(b); } else { const m = s.indexOf('[Map data]'); s = m < 0 ? s.trimEnd() + '\n\n' + text : s.slice(0, m) + text + '\n' + s.slice(m); }
fs.writeFileSync(FILE, s); console.log(rows.join('\n'));
