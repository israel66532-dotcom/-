// Minimal skeleton tools: read a rigged GLB, change bone rotations, bake the deformed mesh (linear blend skinning).
import { io, mul, trs, IDENT } from './lib.mjs';
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = q => [-q[0], -q[1], -q[2], q[3]];
export const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };
export const qaxis = (ax, ang) => { const l = Math.hypot(...ax) || 1, s = Math.sin(ang / 2) / l; return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
export const qrot = (q, v) => { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
export const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], vlen = a => Math.hypot(a[0], a[1], a[2]), vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** shortest rotation taking unit a to unit b */
export function qarc(a, b) { const d = vdot(a, b); if (d > 0.999999) return [0, 0, 0, 1]; if (d < -0.999999) { let ax = vcross([1, 0, 0], a); if (vlen(ax) < 1e-4) ax = vcross([0, 1, 0], a); return qaxis(ax, Math.PI); } const c = vcross(a, b); return qnorm([c[0], c[1], c[2], 1 + d]); }
export function qmat(m) { // rotation of a 4x4 with uniform scale
  const sx = Math.hypot(m[0], m[1], m[2]) || 1, sy = Math.hypot(m[4], m[5], m[6]) || 1, sz = Math.hypot(m[8], m[9], m[10]) || 1;
  const m00 = m[0] / sx, m10 = m[1] / sx, m20 = m[2] / sx, m01 = m[4] / sy, m11 = m[5] / sy, m21 = m[6] / sy, m02 = m[8] / sz, m12 = m[9] / sz, m22 = m[10] / sz, tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return qnorm(q);
}
export function inv4(m) { // general 4x4 inverse
  const a = m, o = new Float64Array(16), b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; det = 1 / (det || 1);
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det; return o;
}
const xf = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
export { xf };

/** opts.skip(nodeName, meshName) -> true to leave a mesh out */
export async function loadRig(file, opts = {}) {
  const doc = await io.read(file), root = doc.getRoot(), all = root.listNodes(), texList = root.listTextures(), matList = root.listMaterials(), ti = t => (t ? texList.indexOf(t) : -1);
  const nodes = all.map(n => ({ name: n.getName(), parent: -1, t: n.getTranslation().slice(), r: n.getRotation().slice(), s: n.getScale().slice(), kids: [] }));
  all.forEach((n, i) => { for (const c of n.listChildren()) { const j = all.indexOf(c); nodes[j].parent = i; nodes[i].kids.push(j); } });
  const order = []; const walk = i => { order.push(i); for (const k of nodes[i].kids) walk(k); }; nodes.forEach((n, i) => { if (n.parent < 0) walk(i); });
  const mats = matList.map(m => ({ name: m.getName(), base: m.getBaseColorFactor(), rough: m.getRoughnessFactor(), metal: m.getMetallicFactor(), bc: ti(m.getBaseColorTexture()), nr: ti(m.getNormalTexture()), mr: ti(m.getMetallicRoughnessTexture()), oc: ti(m.getOcclusionTexture()), em: ti(m.getEmissiveTexture()), alpha: m.getAlphaMode(), ds: m.getDoubleSided() }));
  const rig = { nodes, order, mats, textures: texList.map(t => ({ mime: t.getMimeType(), image: t.getImage() })), srcs: [], palette: [], byName: new Map(nodes.map((n, i) => [n.name, i])) };
  const rest = worlds(rig, null); rig.rest = rest;
  const P = [], N = [], T = [], I = [], TM = [], TS = [], PI = [], PW = []; let nv = 0; const joints = new Set();
  const rigid = []; // { node, v0, v1 } rigid meshes, bound after the skinned ones are known
  all.forEach((n, ni) => {
    const mesh = n.getMesh(); if (!mesh) return; if (opts.skip && opts.skip(n.getName(), mesh.getName())) return;
    const skin = n.getSkin(), si = rig.srcs.length; rig.srcs.push(n.getName()); let base = -1, jn = null;
    if (skin) { jn = skin.listJoints().map(j => all.indexOf(j)); const ib = skin.getInverseBindMatrices(), el = new Array(16); base = rig.palette.length; jn.forEach((j, k) => { ib.getElement(k, el); rig.palette.push({ node: j, ibm: Float64Array.from(el) }); joints.add(j); }); }
    const v0 = nv;
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pa = prim.getAttribute('POSITION'), na = prim.getAttribute('NORMAL'), ua = prim.getAttribute('TEXCOORD_0'), ia = prim.getIndices(), ja = prim.getAttribute('JOINTS_0'), wa = prim.getAttribute('WEIGHTS_0'), n2 = pa.getCount(), e3 = [0, 0, 0], e2 = [0, 0], e4 = [0, 0, 0, 0], f4 = [0, 0, 0, 0];
      for (let i = 0; i < n2; i++) {
        pa.getElement(i, e3); P.push(e3[0], e3[1], e3[2]); if (na) { na.getElement(i, e3); N.push(e3[0], e3[1], e3[2]); } else N.push(0, 1, 0); if (ua) { ua.getElement(i, e2); T.push(e2[0], e2[1]); } else T.push(0, 0);
        if (skin && ja && wa) { ja.getElement(i, e4); wa.getElement(i, f4); const sum = f4[0] + f4[1] + f4[2] + f4[3] || 1; PI.push(base + e4[0], base + e4[1], base + e4[2], base + e4[3]); PW.push(f4[0] / sum, f4[1] / sum, f4[2] / sum, f4[3] / sum); } else { PI.push(0, 0, 0, 0); PW.push(-1, 0, 0, 0); }
      }
      const mi = prim.getMaterial() ? matList.indexOf(prim.getMaterial()) : 0, cnt = ia ? ia.getCount() : n2;
      for (let i = 0; i + 2 < cnt; i += 3) { I.push((ia ? ia.getScalar(i) : i) + nv, (ia ? ia.getScalar(i + 1) : i + 1) + nv, (ia ? ia.getScalar(i + 2) : i + 2) + nv); TM.push(mi); TS.push(si); }
      nv += n2;
    }
    if (!skin) rigid.push({ node: ni, v0, v1: nv });
  });
  Object.assign(rig, { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: Uint32Array.from(I), triMat: Uint16Array.from(TM), triSrc: Uint16Array.from(TS), pi: Uint16Array.from(PI), pw: Float32Array.from(PW), joints });
  // rigid meshes: follow the nearest joint above them; a mesh hanging outside the skeleton follows the joint that moves the skin next to it
  const stand = deform(rig, rest, true), under = i => { for (let p = i; p >= 0; p = nodes[p].parent) if (joints.has(p)) return p; return -1; };
  for (const r of rigid) {
    let J = under(r.node);
    if (J < 0) { // nearest skinned vertex to the centre of the mesh (in the stored pose)
      let c = [0, 0, 0]; for (let v = r.v0; v < r.v1; v++) { const p = xf(rest[r.node], [rig.pos[v * 3], rig.pos[v * 3 + 1], rig.pos[v * 3 + 2]]); c = vadd(c, p); } c = vmul(c, 1 / Math.max(1, r.v1 - r.v0));
      let best = 1e30, bv = -1; for (let v = 0; v < nv; v++) { if (rig.pw[v * 4] < 0) continue; const d = (stand.pos[v * 3] - c[0]) ** 2 + (stand.pos[v * 3 + 1] - c[1]) ** 2 + (stand.pos[v * 3 + 2] - c[2]) ** 2; if (d < best) { best = d; bv = v; } }
      if (bv >= 0) { let k = 0; for (let j = 1; j < 4; j++) if (rig.pw[bv * 4 + j] > rig.pw[bv * 4 + k]) k = j; J = rig.palette[rig.pi[bv * 4 + k]].node; }
    }
    const pe = rig.palette.length; rig.palette.push(J >= 0 ? { node: J, ibm: mul(inv4(rest[J]), rest[r.node]) } : { node: r.node, ibm: null }); r.joint = J;
    for (let v = r.v0; v < r.v1; v++) { rig.pi[v * 4] = pe; rig.pw[v * 4] = 1; }
  }
  rig.rigid = rigid;
  return rig;
}
/** world matrices for a pose (pose = { r: Map(index -> quat), t: Map(index -> vec3) } or null for the stored pose) */
export function worlds(rig, pose) {
  const W = new Array(rig.nodes.length);
  for (const i of rig.order) { const n = rig.nodes[i], L = trs(pose?.t?.get(i) || n.t, pose?.r?.get(i) || n.r, n.s); W[i] = n.parent < 0 ? L : mul(W[n.parent], L); }
  return W;
}
/** bake the mesh for the given world matrices -> soup */
export function deform(rig, W, raw) {
  const nv = rig.pos.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), M = rig.palette.map(p => (p.ibm ? mul(W[p.node], p.ibm) : W[p.node]));
  for (let v = 0; v < nv; v++) {
    const x = rig.pos[v * 3], y = rig.pos[v * 3 + 1], z = rig.pos[v * 3 + 2], a = rig.nrm[v * 3], b = rig.nrm[v * 3 + 1], c = rig.nrm[v * 3 + 2]; let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
    if (rig.pw[v * 4] < 0) { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nrm[v * 3] = a; nrm[v * 3 + 1] = b; nrm[v * 3 + 2] = c; continue; } // rigid meshes before they are bound
    for (let k = 0; k < 4; k++) { const w = rig.pw[v * 4 + k]; if (!w) continue; const m = M[rig.pi[v * 4 + k]]; px += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); py += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); pz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]); nx += w * (m[0] * a + m[4] * b + m[8] * c); ny += w * (m[1] * a + m[5] * b + m[9] * c); nz += w * (m[2] * a + m[6] * b + m[10] * c); }
    const l = Math.hypot(nx, ny, nz) || 1; pos[v * 3] = px; pos[v * 3 + 1] = py; pos[v * 3 + 2] = pz; nrm[v * 3] = nx / l; nrm[v * 3 + 1] = ny / l; nrm[v * 3 + 2] = nz / l;
  }
  if (raw) return { pos, nrm };
  return { pos, nrm, uv: rig.uv, idx: rig.idx, triMat: rig.triMat, triSrc: rig.triSrc, mats: rig.mats, srcs: rig.srcs, textures: rig.textures };
}
/** A pose under construction. Rotations are given in world space, so no knowledge of bone axes is needed. */
export class Pose {
  constructor(rig) { this.rig = rig; this.r = new Map(); this.t = new Map(); this.W = worlds(rig, this); }
  id(n) { const i = typeof n === 'number' ? n : this.rig.byName.get(n); if (i === undefined) throw new Error('no node ' + n); return i; }
  up() { this.W = worlds(this.rig, this); return this; }
  at(n) { const m = this.W[this.id(n)]; return [m[12], m[13], m[14]]; }
  rot(n) { return qmat(this.W[this.id(n)]); }
  /** turn a node (and what hangs on it) by `ang` about a world axis through its own origin */
  turn(n, axis, ang) { return this.setRot(n, qmul(qaxis(axis, ang), this.rot(n))); }
  /** give a node a world rotation */
  setRot(n, qw) { const i = this.id(n), p = this.rig.nodes[i].parent, qp = p < 0 ? [0, 0, 0, 1] : qmat(this.W[p]); this.r.set(i, qnorm(qmul(qinv(qp), qw))); return this.up(); }
  /** move a node by a world offset (root motion) */
  shift(n, d) { const i = this.id(n), nd = this.rig.nodes[i], p = nd.parent, cur = this.t.get(i) || nd.t; let loc = d; if (p >= 0) { const m = inv4(this.W[p]); loc = [m[0] * d[0] + m[4] * d[1] + m[8] * d[2], m[1] * d[0] + m[5] * d[1] + m[9] * d[2], m[2] * d[0] + m[6] * d[1] + m[10] * d[2]]; } this.t.set(i, vadd(cur, loc)); return this.up(); }
  /** two bone reach: a -> b -> c (c is the end, e.g. the hand). Puts c at `target`, elbow towards `pole`; optional world rotation for c */
  reach(a, b, c, target, pole, endRot) {
    const A = this.at(a), B = this.at(b), C = this.at(c), l1 = vlen(vsub(B, A)), l2 = vlen(vsub(C, B)); let d = vsub(target, A), L = vlen(d); const max = (l1 + l2) * 0.999, min = Math.abs(l1 - l2) * 1.001 + 1e-6; let over = 0;
    if (L > max) { over = L - max; d = vmul(d, max / L); L = max; } if (L < min) { d = vmul(vnorm(d), min); L = min; }
    const dir = vnorm(d), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); let side = vsub(pole, vmul(dir, vdot(pole, dir))); side = vlen(side) < 1e-5 ? vnorm(vcross(dir, [0, 1, 0])) : vnorm(side);
    const E = vadd(A, vadd(vmul(dir, x), vmul(side, h))), T2 = vadd(A, d);
    this.setRot(a, qmul(qarc(vnorm(vsub(B, A)), vnorm(vsub(E, A))), this.rot(a)));
    const B2 = this.at(b), C2 = this.at(c); this.setRot(b, qmul(qarc(vnorm(vsub(C2, B2)), vnorm(vsub(T2, B2))), this.rot(b)));
    if (endRot) this.setRot(c, endRot);
    return over;
  }
  soup() { return deform(this.rig, this.W); }
}
