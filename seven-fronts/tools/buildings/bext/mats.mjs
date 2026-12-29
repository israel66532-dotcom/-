// per-material bounding boxes: node tools/mats.mjs <file.glb>
import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]), acc = new Map();
for (const d of g.draws) { const k = d.material; let e = acc.get(k); if (!e) acc.set(k, e = { tris: 0, n: 0, bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }); e.tris += d.idx.length / 3; e.n++;
  for (let i = 0; i < d.pos.length; i += 3) for (let c = 0; c < 3; c++) { const v = d.pos[i + c]; if (v < e.bb[c]) e.bb[c] = v; if (v > e.bb[c + 3]) e.bb[c + 3] = v; } }
for (const [k, e] of [...acc].sort((a, b) => b[1].tris - a[1].tris)) { const m = g.materials[k] || {}; console.log(String(k).padStart(3), String(m.name).padEnd(26), String(e.tris).padStart(6), 'draws', String(e.n).padStart(3), 'bb', e.bb.map(v => v.toFixed(2)).join(' '), 'base', (m.base || []).slice(0, 3).map(v => v.toFixed(2)).join(','), m.baseTex ? 'TEX' : ''); }
