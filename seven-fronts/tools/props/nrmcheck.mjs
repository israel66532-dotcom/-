// consistency of vertex normals with the triangle winding, per material:  node tools/nrmcheck.mjs <file.glb>
import { readGltf } from './gltf.mjs';
const g = readGltf(process.argv[2]);
const acc = new Map();
for (const d of g.draws) {
  const name = (g.materials[d.material] || {}).name || '(none)'; let e = acc.get(name); if (!e) acc.set(name, e = { agree: 0, oppose: 0, none: 0, up: 0, upAgree: 0 });
  if (!d.nor) { e.none += d.idx.length / 3; continue; }
  const P = d.pos, N = d.nor;
  for (let t = 0; t < d.idx.length; t += 3) {
    const a = d.idx[t] * 3, b = d.idx[t + 1] * 3, c = d.idx[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const dot = fx * (N[a] + N[b] + N[c]) + fy * (N[a + 1] + N[b + 1] + N[c + 1]) + fz * (N[a + 2] + N[b + 2] + N[c + 2]);
    if (dot >= 0) e.agree++; else e.oppose++;
  }
}
for (const [k, e] of acc) console.log(k.padEnd(26), 'agree', e.agree, 'oppose', e.oppose, 'no normals', e.none);
