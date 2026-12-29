// Rewrites the [Buildings and props] section of public/CREDITS.txt from the parts that ship (staged index.json) and the saved
// provenance records (prov/<uid>.json).   node tools/credits.mjs [--dry]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), REPO = '/home/user/-/seven-fronts';
const index = JSON.parse(fs.readFileSync(process.env.BX_INDEX || path.resolve(ROOT, '../models2/assets/index.json'), 'utf8'));
const EXTRA = fs.existsSync(ROOT + '/credits-extra.json') ? JSON.parse(fs.readFileSync(ROOT + '/credits-extra.json', 'utf8')) : {};   // non-Sketchfab sources: id -> { name, by, url, lic }
const uids = [...new Set(Object.values(index.parts).map(p => p.src).filter(Boolean))];
const rows = [];
for (const u of uids) {
  if (EXTRA[u]) { const e = EXTRA[u]; rows.push({ name: e.name, by: e.by, url: e.url, lic: e.lic }); continue; }
  const f = `${ROOT}/prov/${u}.json`; if (!fs.existsSync(f)) throw new Error('no provenance record for ' + u);
  const p = JSON.parse(fs.readFileSync(f, 'utf8')), slug = (p.license || {}).slug;
  const lic = slug === 'by' ? 'CC BY 4.0' : slug === 'cc0' ? 'CC0 1.0' : null; if (!lic) throw new Error('licence of ' + u + ' is not CC BY / CC0: ' + JSON.stringify(p.license));
  rows.push({ name: String(p.name).replace(/\s+/g, ' ').trim(), by: p.user.displayName || p.user.username, url: p.viewerUrl, lic });
}
rows.sort((a, b) => a.name.localeCompare(b.name));
const head = ['Base buildings and props are assembled from parts of the models listed here (CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ ,',
  'CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/). Every one was modified for the game: polygon count reduced, pieces',
  'removed or separated, resized, colours re-graded, lettering and printed marks painted out, textures repacked into shared sheets.'];
const body = head.concat(rows.map(r => `"${r.name}" by ${r.by}, ${r.url}, ${r.lic}, modified`));
if (rows.some(r => /Tiny Yerevan/.test(r.name))) body.push('Outlines of the "Tiny Yerevan" buildings: (c) OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright');
// sources named by the authors of the crates
if (rows.some(r => /Pepper Crate/.test(r.name))) body.push('Inside "Pepper Crate" and "Crate of Pears": "Paprika" by nedo, https://skfb.ly/ZFNY ; "Red Pepper 3D Scan - Artec Spider" by CIMtech Inc., https://skfb.ly/E6vQ ; "Red Pear #1" by mjkzz, https://skfb.ly/6TDWo ; "Simple Crate" by Blender3D, https://skfb.ly/6zswK ; all CC BY 4.0');
const file = REPO + '/public/CREDITS.txt', txt = fs.readFileSync(file, 'utf8'), tag = '[Buildings and props]';
const a = txt.indexOf(tag); if (a < 0) throw new Error('section not found');
let b = txt.indexOf('\n[', a + tag.length); if (b < 0) b = txt.length;
const out = txt.slice(0, a) + tag + '\n' + body.join('\n') + '\n' + (b < txt.length ? txt.slice(b) : '');
if (process.argv.includes('--dry')) console.log(tag + '\n' + body.join('\n'));
else { fs.writeFileSync(file + '.bld.tmp', out); fs.renameSync(file + '.bld.tmp', file); console.log('credits:', rows.length, 'models'); }
