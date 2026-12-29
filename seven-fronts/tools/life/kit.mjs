// Small helpers shared by the per-model build scripts: triangle selection, duplicate removal, orientation, scale.
import { loadSoup, components, bounds, subSoup, mergeSoups, applyM, mul, rotX, rotY, rotZ, scaleM, transM } from './lib.mjs';
export const D = Math.PI / 180;
export const r3 = a => Array.from(a, v => +(+v).toFixed(3));

/** per triangle facts: ctx(t) -> { t, src (last two path parts), mat, c:[x,y,z] centroid, mn:[..], mx:[..] } */
export function triCtx(s) {
  const { pos, idx } = s, names = s.srcs.map(n => n.split('/').slice(-2).join('/')), full = s.srcs;
  return t => {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, mn = [0, 0, 0], mx = [0, 0, 0], ctr = [0, 0, 0];
    for (let k = 0; k < 3; k++) { mn[k] = Math.min(pos[a + k], pos[b + k], pos[c + k]); mx[k] = Math.max(pos[a + k], pos[b + k], pos[c + k]); ctr[k] = (pos[a + k] + pos[b + k] + pos[c + k]) / 3; }
    return { t, src: names[s.triSrc[t]], path: full[s.triSrc[t]], mat: s.mats[s.triMat[t]].name, mi: s.triMat[t], c: ctr, mn, mx, uv: s.uv ? [(s.uv[idx[t * 3] * 2] + s.uv[idx[t * 3 + 1] * 2] + s.uv[idx[t * 3 + 2] * 2]) / 3, (s.uv[idx[t * 3] * 2 + 1] + s.uv[idx[t * 3 + 1] * 2 + 1] + s.uv[idx[t * 3 + 2] * 2 + 1]) / 3] : null };
  };
}
/** triangles for which pred(ctx) is true */
export function pick(s, pred) { const ctx = triCtx(s), out = []; for (let t = 0; t < s.idx.length / 3; t++) if (pred(ctx(t))) out.push(t); return out; }
/** soup without the triangles for which pred is true */
export function drop(s, pred) { const ctx = triCtx(s), keep = []; for (let t = 0; t < s.idx.length / 3; t++) if (!pred(ctx(t))) keep.push(t); return subSoup(s, keep); }
/** whole connected components for which pred(component, index, facts) is true are removed. facts: { srcs:Set, mats:Set } */
export function dropComponents(s, pred, eps) {
  const { list } = components(s, eps), keep = [], names = s.srcs.map(n => n.split('/').slice(-2).join('/'));
  list.forEach((c, i) => { const srcs = new Set(), mats = new Set(); for (const t of c.tris) { srcs.add(names[s.triSrc[t]]); mats.add(s.mats[s.triMat[t]].name); } if (!pred(c, i, { srcs, mats })) for (const t of c.tris) keep.push(t); });
  keep.sort((a, b) => a - b); return subSoup(s, keep);
}
/** remove exact duplicate triangles (same three welded corners, any winding) */
export function dedupe(s, eps) {
  const b = bounds(s.pos, s.idx), inv = 1 / (eps || Math.max(...b.size) * 2e-5), key = v => Math.round(s.pos[v * 3] * inv) + '_' + Math.round(s.pos[v * 3 + 1] * inv) + '_' + Math.round(s.pos[v * 3 + 2] * inv);
  const seen = new Set(), keep = []; let dup = 0, deg = 0;
  for (let t = 0; t < s.idx.length / 3; t++) { const k = [key(s.idx[t * 3]), key(s.idx[t * 3 + 1]), key(s.idx[t * 3 + 2])]; if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) { deg++; continue; } const kk = k.sort().join('|'); if (seen.has(kk)) { dup++; continue; } seen.add(kk); keep.push(t); }
  const o = subSoup(s, keep); o.dup = dup; o.deg = deg; return o;
}
/** rotations in order, e.g. [['y', 90], ['x', -90]] (degrees) */
export function orient(s, rots) { for (const [ax, deg] of rots) applyM(s, (ax === 'x' ? rotX : ax === 'y' ? rotY : rotZ)(deg * D)); return s; }
/** mirror across the YZ plane (x -> -x), keeping the winding right */
export function mirrorX(s) { applyM(s, scaleM(-1, 1, 1)); return s; }
/**
 * uniform scale + translation so that the model sits on y = 0, centred in x and z.
 * o: { scale } or { len } (z extent) or { wid } (x extent) or { hei }; cx/cz: centre to use (source units, default bounds centre); y0: source y that becomes 0 (default bounds min)
 * returns { S, M, b (new bounds) }
 */
export function place(s, o = {}) {
  const b = bounds(s.pos, s.idx), S = o.scale || (o.len ? o.len / b.size[2] : o.wid ? o.wid / b.size[0] : o.hei ? o.hei / b.size[1] : 1);
  const M = mul(scaleM(S), transM(-(o.cx ?? b.ctr[0]), -(o.y0 ?? b.min[1]), -(o.cz ?? b.ctr[2]))); applyM(s, M);
  return { S, M, b: bounds(s.pos, s.idx) };
}
/** split into node soups by a label function over triangles: label(ctx) -> node index (or -1 to drop) */
export function splitBy(s, n, label) { const ctx = triCtx(s), T = Array.from({ length: n }, () => []); for (let t = 0; t < s.idx.length / 3; t++) { const l = label(ctx(t)); if (l >= 0) T[l].push(t); } return T.map(tr => subSoup(s, tr)); }
/** label whole components: label(component, index, facts) -> node index; returns node soups */
export function splitComponents(s, n, label, eps) {
  const { list } = components(s, eps), T = Array.from({ length: n }, () => []), names = s.srcs.map(x => x.split('/').slice(-2).join('/'));
  list.forEach((c, i) => { const srcs = new Set(), mats = new Set(); for (const t of c.tris) { srcs.add(names[s.triSrc[t]]); mats.add(s.mats[s.triMat[t]].name); } const l = label(c, i, { srcs, mats }); if (l >= 0) for (const t of c.tris) T[l].push(t); });
  return T.map(tr => subSoup(s, tr.sort((a, b) => a - b)));
}
export { loadSoup, components, bounds, subSoup, mergeSoups, applyM, mul, rotX, rotY, rotZ, scaleM, transM };
