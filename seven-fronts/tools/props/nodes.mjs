// per-node summary of a model: node tools/nodes.mjs <file.glb> [depth]   (groups draws by the first <depth> path elements after the scene root)
import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]), depth = +(process.argv[3] || 99), acc = new Map();
for (const d of g.draws) {
  const parts = d.node.split('/').filter(Boolean), key = parts.slice(0, depth).join('/');
  let e = acc.get(key); if (!e) acc.set(key, e = { tris: 0, bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], mats: new Set() });
  e.tris += d.idx.length / 3; e.mats.add((g.materials[d.material] || {}).name || '-');
  for (let k = 0; k < d.pos.length; k += 3) for (let c = 0; c < 3; c++) { const v = d.pos[k + c]; if (v < e.bb[c]) e.bb[c] = v; if (v > e.bb[c + 3]) e.bb[c + 3] = v; }
}
for (const [k, e] of acc) console.log(k.split('/').slice(-2).join('/').slice(-60).padEnd(60), String(e.tris).padStart(6), 'size', [e.bb[3] - e.bb[0], e.bb[4] - e.bb[1], e.bb[5] - e.bb[2]].map(v => v.toFixed(2)).join(' x '), 'at', [(e.bb[0] + e.bb[3]) / 2, e.bb[1], (e.bb[2] + e.bb[5]) / 2].map(v => v.toFixed(2)).join(','), '|', [...e.mats].join(',').slice(0, 60));
