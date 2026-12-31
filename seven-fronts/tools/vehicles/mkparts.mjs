// Hull, turret and barrel of "Merkava Mk4" by Arlassar (CC BY 4.0), straightened and scaled to the old game size (x 0.6); shared by the tank and the heavy carrier.
import { loadSoup, components, bounds, subSoup, applyM, mul, rotY, transM, scaleM } from './lib.mjs';
import { growLabels } from './classify.mjs'; import { EXT } from './pipe.mjs'; import { loadRGB, uvMask, paintColour, inpaint, dilate } from './tex.mjs';
const s = await loadSoup(EXT + '/../skfb/dl/00_merkava.glb'); const { list } = components(s);
const A = 25 * Math.PI / 180, ca = Math.cos(A), sa = Math.sin(A), CX = 0, CZ = -1.10;
const loc = (x, z) => { const dx = x - CX, dz = z - CZ; return [dx * ca - dz * sa, dx * sa + dz * ca]; };
const shell = list[3], sb = { min: [1e9, 1e9], max: [-1e9, -1e9] };
for (const t of shell.tris) for (let j = 0; j < 3; j++) { const v = s.idx[t * 3 + j], [lx, lz] = loc(s.pos[v * 3], s.pos[v * 3 + 2]); sb.min[0] = Math.min(sb.min[0], lx); sb.max[0] = Math.max(sb.max[0], lx); sb.min[1] = Math.min(sb.min[1], lz); sb.max[1] = Math.max(sb.max[1], lz); }
const seed = (c, i) => {
  if (i === 3) return 1; if (i === 138) return 2; if (i === 154) return 0;
  if (c.max[1] < 2.05) return 0;
  const [lx, lz] = loc(c.ctr[0], c.ctr[2]);
  if (c.min[1] > 2.75 && lx > sb.min[0] - .3 && lx < sb.max[0] + .3 && lz > sb.min[1] - 1.2 && lz < sb.max[1] + .3) return 1;
  return -1;
};
const lab = growLabels(s, list, seed, { labels: 3, tie: (c) => (c.ctr[1] > 2.45 ? 1 : 0) });
// only things well in front of the turret shell and near the gun axis may ride on the barrel
list.forEach((c, i) => { if (lab[i] === 2 && i !== 138) { const [lx, lz] = loc(c.ctr[0], c.ctr[2]); if (!(lz > sb.max[1] + 0.35 && Math.abs(lx) < 0.45)) lab[i] = 1; } });
const T = [[], [], []]; list.forEach((c, i) => { for (const t of c.tris) T[lab[i] < 0 ? 0 : lab[i]].push(t); });
let hull = subSoup(s, T[0]), turret = subSoup(s, T[1]), barrel = subSoup(s, T[2]);
console.log('hull', T[0].length, 'turret', T[1].length, 'barrel', T[2].length);
// --- whip antennas: squash everything above y = 3.75 (source units) so they stay short
for (const part of [hull, turret]) { const p = part.pos; for (let v = 1; v < p.length; v += 3) if (p[v] > 3.75) p[v] = 3.75 + (p[v] - 3.75) * 0.33; }
// --- straighten the turret, centre, scale
// --- straighten the turret, centre, scale
const unrot = mul(transM(CX, 0, CZ), mul(rotY(-A), transM(-CX, 0, -CZ)));
applyM(turret, unrot); applyM(barrel, unrot);
const hb = bounds(hull.pos, hull.idx), sh = list[154], zc = (sh.min[2] + sh.max[2]) / 2, xc = (sh.min[0] + sh.max[0]) / 2, S = 0.6;   // centred on the hull shell
console.log('hull bounds (source)', hb.min.map(v => v.toFixed(2)), hb.max.map(v => v.toFixed(2)), 'scale', S.toFixed(4));
const N = mul(scaleM(S), transM(-xc, -hb.min[1], -zc)); for (const p of [hull, turret, barrel]) applyM(p, N);
const bb = bounds(barrel.pos, barrel.idx), tb = bounds(turret.pos, turret.idx);
console.log('barrel', bb.min.map(v => v.toFixed(2)), bb.max.map(v => v.toFixed(2)), 'turret', tb.min.map(v => v.toFixed(2)), tb.max.map(v => v.toFixed(2)));
const pivot = [(CX - xc) * S, (2.12 - hb.min[1]) * S, (CZ - zc) * S], muzzle = [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, bb.max[2]];
const texDir = EXT + '/work/merkava/tex';
const a = await loadRGB(texDir + '/t0.jpg'), o = await loadRGB(texDir + '/t1.png'), n = await loadRGB(texDir + '/t2.png');
const mask = uvMask(s, a.w, a.h, 1), before = paintColour(a, mask);
// tactical markings (white chevrons, barrel rings, plates): bright neutral texels are painted over from their surroundings
const white = new Uint8Array(a.w * a.h); let nw = 0;
for (let i = 0; i < a.w * a.h; i++) { const r = a.d[i * 3], g = a.d[i * 3 + 1], b = a.d[i * 3 + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b); if (mask[i] && mn > 150 && mx - mn < 40) { white[i] = 1; nw++; } }
const left = inpaint(a, dilate(white, a.w, a.h, 2), 80);
console.log('paint before', before.dominant.map(Math.round), 'share', before.share.toFixed(2), 'white texels', nw, 'not filled', left);
const m0 = s.mats[hull.triMat[0]]; export { hull, turret, barrel, pivot, muzzle, a, o, before }; export const TEX = new Map([[m0.bc, a], [m0.mr, o]]);
