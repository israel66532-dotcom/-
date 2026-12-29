// write the base-colour images of a model to a directory, for inspection: node tools/dumpimg.mjs <file.glb> <outdir> [all]
import fs from 'node:fs'; import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]), out = process.argv[3], all = process.argv[4] === 'all'; fs.mkdirSync(out, { recursive: true });
const seen = new Set();
for (const [mi, m] of g.materials.entries()) {
  const list = all ? [['b', m.baseTex], ['n', m.normalTex], ['mr', m.mrTex], ['ao', m.aoTex], ['sg', m.sgTex]] : [['b', m.baseTex]];
  for (const [k, t] of list) { if (!t) continue; const im = g.images[t.image]; if (!im || !im.bytes || seen.has(k + t.image)) continue; seen.add(k + t.image);
    const f = `${out}/${String(mi).padStart(2, '0')}_${(m.name || 'mat').replace(/[^\w.-]/g, '_').slice(0, 30)}_${k}${t.image}.${im.type === 'jpg' ? 'jpg' : im.type}`; fs.writeFileSync(f, im.bytes); console.log(f, im.bytes.length); }
}
