// Helpers for the high quality vehicles: joining soups of different sources, outlines for the thin bands, antenna with pennant, stowage from the library.
import { loadSoup, components, bounds, subSoup, applyM, mul, rotX, rotY, rotZ, transM, scaleM } from './lib.mjs';
import { EXT } from './pipe.mjs';
export const D = Math.PI / 180, DL = EXT + '/../skfb/dl2/';
/** like mergeSoups, but every part keeps its own materials (renamed to `tag` when given) */
export function join(list) {
  list = list.filter(s => s && s.idx.length); const cat = (k, C) => { const n = list.reduce((a, s) => a + s[k].length, 0), o = new C(n); let p = 0; for (const s of list) { o.set(s[k], p); p += s[k].length; } return o; };
  const o = { pos: cat('pos', Float32Array), nrm: cat('nrm', Float32Array), uv: cat('uv', Float32Array), idx: cat('idx', Uint32Array), triMat: cat('triMat', Uint16Array), triSrc: cat('triSrc', Uint16Array), mats: [], srcs: [], textures: list[0].textures }; let v = 0, i = 0, t = 0;
  for (const s of list) { for (let k = 0; k < s.idx.length; k++) o.idx[i + k] += v; const nt = s.idx.length / 3, m0 = o.mats.length, s0 = o.srcs.length; for (let k = 0; k < nt; k++) { o.triMat[t + k] += m0; o.triSrc[t + k] += s0; } o.mats.push(...s.mats); o.srcs.push(...s.srcs); v += s.pos.length / 3; i += s.idx.length; t += nt; }
  return o;
}
/** all triangles get one plain class: the material name says which */
export function tag(s, name) { s.mats = [{ name, base: [1, 1, 1, 1], rough: .8, metal: 0, bc: -1, nr: -1, mr: -1, oc: -1, em: -1 }]; s.triMat = new Uint16Array(s.idx.length / 3); return s; }
export const clone = s => ({ ...s, pos: s.pos.slice(), nrm: s.nrm.slice(), uv: s.uv.slice(), idx: s.idx.slice(), triMat: s.triMat.slice(), triSrc: s.triSrc.slice(), mats: s.mats.slice() });
/** centre on the origin, standing on y = 0, longest side `len`, then rotations [['y', 90], ...], then move */
export function put(s, len, rots, at) { s = clone(s); let b = bounds(s.pos, s.idx); const k = len / Math.max(...b.size); applyM(s, mul(scaleM(k), transM(-b.ctr[0], -b.ctr[1], -b.ctr[2]))); for (const [a, g] of rots || []) applyM(s, (a === 'x' ? rotX : a === 'y' ? rotY : rotZ)(g * D)); b = bounds(s.pos, s.idx); applyM(s, transM(at[0], at[1] - b.min[1], at[2])); return s; }
const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export function hull2(pts) { const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), lo = [], up = []; for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } lo.pop(); up.pop(); return lo.concat(up); }
/** distance from the outline of a convex polygon, positive inside */
export const inside = (P, x, y) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; d = Math.min(d, cr(a, b, [x, y]) / l); } return d; };
export const topOutline = (s, sel) => hull2((sel || Array.from({ length: s.idx.length / 3 }, (_, i) => i)).flatMap(t => [0, 1, 2].map(j => { const v = s.idx[t * 3 + j] * 3; return [s.pos[v], s.pos[v + 2]]; })));
function mesh(pos, idx, name) { const nv = pos.length / 3, nrm = new Float32Array(nv * 3), nt = idx.length / 3; for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nrm[q + k] += n[k]; } for (let v = 0; v < nv * 3; v += 3) { const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1; for (let k = 0; k < 3; k++) nrm[v + k] /= l; }
  return tag({ pos: Float32Array.from(pos), nrm, uv: new Float32Array(nv * 2), idx: Uint32Array.from(idx), triSrc: new Uint16Array(nt), srcs: [name], textures: [] }, name); }
/** whip antenna (thin, four sided) from `at`, height h, leaning back; pennant { l, w } on it flying to the rear (both faces) */
export function whip(at, h, o = {}) {
  const pos = [], idx = [], n = 4, r0 = o.r || .022, lean = o.lean ?? -.1, seg = 3, c = k => [at[0] + (o.side || 0) * k * k * h, at[1] + h * k, at[2] + lean * h * k * k];
  for (let i = 0; i <= seg; i++) { const k = i / seg, r = r0 * (1 - .55 * k), p = c(k); for (let j = 0; j < n; j++) { const a = j / n * 6.2832 + .785; pos.push(p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  const parts = [mesh(pos, idx, 'whip')];
  if (o.flag) { const { l, w } = o.flag, F = [], I = [], m = 4, y1 = 1 - (o.flag.drop || .02); for (const s of [0, 1]) { const b = F.length / 3; for (let i = 0; i <= m; i++) { const k = i / m, wv = Math.sin(k * 5.2) * .07 * l * (k + .2), t = o.flag.taper ?? .25; for (const q of [0, 1]) { const y = at[1] + h * y1 - q * w * (1 - t * k * .5) - t * k * w * .5 * (q ? 0 : 1) - k * k * .12 * l, p = c(Math.min(1, (y - at[1]) / h)); F.push(p[0] + wv + (s ? .006 : -.006), y, p[2] - k * l - .01); } }
      for (let i = 0; i < m; i++) { const a = b + i * 2; if (s) I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } } parts.push(mesh(F, I, 'pennant')); }
  return join(parts);
}
const cache = {}; export async function lib(key, sel) { const k = key; cache[k] ||= await loadSoup(DL + key + '/' + key + '.glb'); return sel ? subSoup(cache[k], sel(cache[k])) : cache[k]; }
export const compIds = (s, ids) => { const { list } = components(s); return ids.flatMap(i => list[i].tris).sort((a, b) => a - b); };
