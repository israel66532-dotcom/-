// smallest plan rectangle of a model: node tools/rect.mjs <glb>
import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]); let best = null;
for (let a = -90; a < 0; a += 0.5) { const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), b = [1e9, 1e9, -1e9, -1e9]; for (const d of g.draws) for (let i = 0; i < d.pos.length; i += 3) { const x = d.pos[i] * c + d.pos[i + 2] * s, z = -d.pos[i] * s + d.pos[i + 2] * c; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } const A = (b[2] - b[0]) * (b[3] - b[1]); if (!best || A < best.A) best = { A, rotY: a, w: b[2] - b[0], d: b[3] - b[1] }; }
console.log(best);
