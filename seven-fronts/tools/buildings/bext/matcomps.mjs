// components of selected materials in source space: node tools/matcomps.mjs <file.glb> <material,material> [max]
import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]), want = process.argv[3].split(','), max = +(process.argv[4] || 30);
for (const name of want) {
  const rows = [];
  for (const d of g.draws) { if ((g.materials[d.material] || {}).name !== name) continue; const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < d.pos.length; i += 3) for (let c = 0; c < 3; c++) { const v = d.pos[i + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
    rows.push([d.idx.length / 3, bb]); }
  console.log(name, rows.length, 'draws'); for (const [n, bb] of rows.slice(0, max)) console.log('   ', String(n).padStart(5), bb.map(v => v.toFixed(2)).join(' '));
}
