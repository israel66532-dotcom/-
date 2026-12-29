// node tools/updates/publish.mjs <app.asar> <version> <updates folder> "note" "note" ...
// Cuts the game's file into parts (a file on GitHub may not pass 100 MB) and writes latest.json, which installed games read.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const { readManifest, SHELL } = createRequire(import.meta.url)('../../electron/update.cjs');
const [asar, version, out, ...notes] = process.argv.slice(2), b = fs.readFileSync(asar), PART = 48e6, parts = [];
for (const f of fs.readdirSync(out)) if (/^game-[\d.]+\.\d+$/.test(f)) fs.unlinkSync(path.join(out, f));
for (let o = 0, i = 1; o < b.length; o += PART, i++) { const p = b.subarray(o, o + PART), name = `game-${version}.${i}`; fs.writeFileSync(path.join(out, name), p); parts.push({ name, size: p.length }); }
const m = { version, shell: SHELL, sha256: crypto.createHash('sha256').update(b).digest('hex'), parts, notes };
if (!readManifest(m)) throw new Error('the game would refuse this list');
fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify(m, null, 1) + '\n'); console.log(version, b.length, parts.length + ' parts', m.sha256);
