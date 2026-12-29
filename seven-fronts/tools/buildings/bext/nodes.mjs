// nodes.mjs <uid|glb> [max] : groups of nodes with triangle counts and boxes
import { readGltf } from './gltf.mjs';
const a = process.argv[2], g = readGltf(a.includes('/') ? a : `raw/${a}/model.glb`), m = {};
for (const d of g.draws) { const k = String(d.node || d.mesh).split('/').slice(-2).join('/').replace(/[._]?\d+$/, '').slice(-60); const b = m[k] ??= [0, 1e9, 1e9, 1e9, -1e9, -1e9, -1e9, 0]; b[7]++; b[0] += (d.idx ? d.idx.length : d.pos.length / 3) / 3; for (let i = 0; i < d.pos.length; i += 3) for (let c = 0; c < 3; c++) { b[1 + c] = Math.min(b[1 + c], d.pos[i + c]); b[4 + c] = Math.max(b[4 + c], d.pos[i + c]); } }
console.log(a, Object.keys(m).length, 'groups'); for (const k of Object.keys(m).slice(0, +process.argv[3] || 40)) console.log('  ', k, 'x' + m[k][7], m[k].slice(0, 7).map(v => +v.toFixed(1)).join(' '));
