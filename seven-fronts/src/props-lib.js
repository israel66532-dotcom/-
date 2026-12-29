// Seven Fronts — scenery props composed from library models (free CC0 / CC BY models, credited in public/CREDITS.txt).
// The part geometry and its texture layers live in assets/props/ and reach the bundle through props-data.js; cars come from the
// shared civil models (life-files.js). This file only decodes, places and scales them. Without that data (plain node, missing files)
// hasLib() is false and world-decor.js keeps drawing the generated models of world-props.js.
import * as THREE from 'three';
import { getAssets } from './assets-state.js';

let D = null, LF = null, MX = null;
try { D = require('./props-data.js').PRP; } catch (e) { D = null; }         // bundlers only; plain ESM has no require
try { LF = require('./life-files.js'); } catch (e) { LF = null; }
try { MX = require('./models-ext.js'); } catch (e) { MX = null; }
/** picture store of the vehicle models (models-ext.js), null without it */
export const extStore = () => (MX ? MX.extStore() : null);
const CAR = (LF && LF.CAR_SCALE) || 0.75, LORRY = (LF && LF.LORRY_SCALE) || 0.8;

// ---- the compositions. A variant is a list of parts: [part id, x, y, z, yaw in degrees, scale | [sx, sy, sz], { tint:[r,g,b], pitch, roll, near }]
// (near: only drawn in the finest level) or { ext: [file, node], s } for a model of the vehicle store. Sizes and origins follow the
// generated models: vehicles look along +Z, barriers run 4 u along X, the origin lies on the ground in the middle.
const car = (n) => ({ ext: ['lcars', n], s: CAR }), lorry = (n) => ({ ext: ['lwork', n], s: LORRY });
const row = (id, n, step, s, o) => Array.from({ length: n }, (_, i) => [id, (i - (n - 1) / 2) * step, 0, 0, (i % 2) * 180, s, o]);
export const LIB = {
  car: [car('sedan'), car('hatch'), car('compact'), car('wagon'), car('suv'), car('hatch'), car('minivan'), car('sedan'), car('pickup')],
  van: [lorry('van')],
  wreck: [[['wr_a', 0, -0.04, 0, 0, 1]], [['wr_b', 0, -0.04, 0, 0, 1]], [['wr_c', 0, -0.05, 0, 0, 0.92]]],
  ruin: [
    [['ru_shell', 0, -0.05, 0, 0, 1], ['rb_b', 1.5, -0.03, 1.25, 30, 0.5]],
    [['bw_c', -1.15, -0.05, -0.95, 0, [1.25, 1, 1.2]], ['bw_l', 0.75, -0.05, -1.4, 0, [0.9, 0.85, 1.3]], ['bw_p', 1.5, -0.08, 0.95, 20, 0.9], ['rb_b', 0.35, -0.04, 0.2, 70, [0.95, 1.15, 0.8]], ['bw_l', -1.5, -0.35, 0.75, 90, [0.55, 0.6, 1.3]]],
    [['ru_shell', 0, -0.05, 0, 180, [0.95, 0.82, 1]], ['rb_a', -1.0, -0.05, 1.5, 0, [0.6, 0.6, 0.5]], ['bw_p', 1.6, -0.1, 1.2, 0, 0.6]],
    [['bw_l', 0, -0.05, -1.35, 180, [1.5, 0.95, 1.4]], ['bw_l', 1.6, -0.05, -0.2, 90, [1.0, 0.7, 1.4]], ['bw_c', -1.2, -0.05, 0.5, 90, [1, 0.72, 1]], ['rb_a', 0.2, -0.05, 0.5, 0, [0.9, 0.7, 0.75]], ['rb_b', 0.2, -0.05, -0.35, 200, [0.9, 1, 0.7]]],
  ],
  rubble: [
    [['rb_b', 0, 0, 0, 0, 0.95]], [['rb_b', 0, 0, 0, 140, [0.85, 1.25, 0.95]], ['bw_p', 0.5, 0.16, 0.2, 40, 0.55, { roll: 84 }]],
    [['rb_a', 0, -0.03, 0.55, 0, [0.72, 0.62, 0.62]], ['rb_a', 0, -0.03, -0.55, 180, [0.68, 0.55, 0.62]]], [['rb_b', 0.15, 0, 0, 250, 0.8], ['rb_a', -0.2, -0.05, 0.35, 160, 0.4]],
  ],
  wall: [[['fw_a', 0, 0, 0, 0, 1]], [['fw_b', 0, 0, 0, 0, 1]], [['fw_a', 0, 0, 0, 180, 1]], [['fw_b', 0, 0, 0, 180, 1]]],
  fence: [[['fe_p', 0, 0, 0, 0, 1]]],
  bfence: [[['bf_p', 0, 0, 0, 0, 1], ['coil', -1, 2.42, 0, 0, [1, 0.8, 0.8]], ['coil', 1, 2.42, 0, 0, [1, 0.8, 0.8]]]],
  twall: [row('tw', 4, 1, [1.02, 0.86, 0.9])],
  hesco: [row('hes', 4, 1, [0.76, 0.76, 0.76]), row('hes', 4, 1, [0.76, 0.72, 0.8])],
  sandbag: [[['sbag_a', 0, 0, 0, 0, 0.95]], [['sbag_a', 0, 0, 0, 0, [1, 0.86, 1.1]]]],
  boat: [[['bo_row', 0, 0, 0, 0, 1]], [['bo_f', 0, 0, 0, 0, 0.84]], { ext: ['lmisc', 'sail'], s: 0.7 }, [['bo_row', 0, 0, 0, 180, [0.95, 1, 0.95], { tint: [2.0, 1.5, 1.35] }]]],
};
/** how a name is drawn when its library model replaces the generated one (world-props.js PROP_META otherwise) */
export const LIB_META = { van: { shadow: 1, tint: 1 }, wall: { hug: 1, shadow: 1 }, rubble: { hug: 1, shadow: 1 }, fence: { hug: 1 }, barrel: { shadow: 1 } };

const store = () => { const a = getAssets(); return D && D.bin && D.index && a && a.prp && a.prp.big && a.prp.big.texA && a.prp.small && a.prp.small.texA ? a.prp : null; };
export const libReady = () => !!store();
const extNode = (v) => { if (!extStore()) return null; const m = MX.extModel(v.ext[0]); return (m && m.nodes.find((n) => n.name === v.ext[1])) || null; };
/** true when every variant of the prop can be drawn from library models right now */
export function hasLib(name) {
  const L = LIB[name]; if (!L) return false;
  try { return L.every((v) => (v.ext ? !!extNode(v) : libReady() && v.every((p) => !!D.index.parts[p[0]]))); } catch (e) { return false; }
}
export const libNames = () => Object.keys(LIB);

const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const parts = new Map();
// quantised part -> float arrays. Layout per level: position u16 x3, octahedral normal i8 x2, uv u16 x2, preview colour u8 x3, indices
function decode(id, lod) {
  const E = D.index.parts[id]; lod = Math.min(lod, E.lods.length - 1);
  const key = id + '|' + lod; let p = parts.get(key); if (p) return p;
  const L = E.lods[lod], bb = E.bb, ub = E.uvb, nv = L.nv, nt = L.nt; let o = L.o;
  const take = (T, n) => { const bytes = n * T.BYTES_PER_ELEMENT, u = new Uint8Array(bytes); u.set(D.bin.subarray(o, o + bytes)); o += bytes + (4 - bytes % 4) % 4; return new T(u.buffer); };
  const P = take(Uint16Array, nv * 3), N = take(Int8Array, nv * 2), U = take(Uint16Array, nv * 2), K = take(Uint8Array, nv * 3), idx = take(L.w === 4 ? Uint32Array : Uint16Array, nt * 3);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), srf = new Float32Array(nv);
  for (let v = 0; v < nv; v++) {
    for (let c = 0; c < 3; c++) { pos[v * 3 + c] = bb[c] + P[v * 3 + c] * (bb[c + 3] - bb[c]) / 65535; col[v * 3 + c] = s2l(K[v * 3 + c] / 255); }
    let x = N[v * 2] / 127, y = N[v * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const tx = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), ty = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = tx; y = ty; }
    const l = Math.hypot(x, y, z) || 1; nor[v * 3] = x / l; nor[v * 3 + 1] = y / l; nor[v * 3 + 2] = z / l;
    uv[v * 2] = ub[0] + U[v * 2] * (ub[2] - ub[0]) / 65535; uv[v * 2 + 1] = ub[1] + U[v * 2 + 1] * (ub[3] - ub[1]) / 65535;
  }
  let t = 0; for (const [c, s] of L.g) { for (const e = (t + c) * 3; t * 3 < e; t++) for (let k = 0; k < 3; k++) srf[idx[t * 3 + k]] = s; }
  // vertices are shared inside one group only; textured surfaces take their colour from the picture
  for (let v = 0; v < nv; v++) if (srf[v] >= 32) col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = 1;
  p = { pos, nor, uv, col, srf, idx, nv, nt }; parts.set(key, p); return p;
}

const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), E3 = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), R = Math.PI / 180;
function compose(list, lod) {
  const use = list.filter((p) => !(p[6] && p[6].near && lod > 0)).map((p) => [p, decode(p[0], lod)]);
  let nv = 0, ni = 0; for (const [, d] of use) { nv += d.nv; ni += d.nt * 3; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), srf = new Float32Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v0 = 0, i0 = 0;
  for (const [p, d] of use) {
    const s = p[5] === undefined ? 1 : p[5], o = p[6] || {}, t = o.tint || [1, 1, 1];
    E3.set((o.pitch || 0) * R, (p[4] || 0) * R, (o.roll || 0) * R, 'YXZ'); M.compose(V.set(p[1], p[2], p[3]), Q.setFromEuler(E3), Array.isArray(s) ? SC.set(s[0], s[1], s[2]) : SC.set(s, s, s)); NM.getNormalMatrix(M);
    for (let v = 0; v < d.nv; v++) {
      const a = v * 3, b = (v0 + v) * 3;
      V.set(d.pos[a], d.pos[a + 1], d.pos[a + 2]).applyMatrix4(M); pos[b] = V.x; pos[b + 1] = V.y; pos[b + 2] = V.z;
      V.set(d.nor[a], d.nor[a + 1], d.nor[a + 2]).applyMatrix3(NM).normalize(); nor[b] = V.x; nor[b + 1] = V.y; nor[b + 2] = V.z;
      for (let c = 0; c < 3; c++) col[b + c] = d.col[a + c] * t[c];
    }
    uv.set(d.uv, v0 * 2); srf.set(d.srf, v0); for (let i = 0; i < d.nt * 3; i++) idx[i0 + i] = d.idx[i] + v0;
    v0 += d.nv; i0 += d.nt * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(nv), 1)); g.setAttribute('surf', new THREE.BufferAttribute(srf, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
/** -> [{ geo:[near, middle, far], tex: null | store key }] : three detail levels per variant; tex names a vehicle-store picture set */
export function libVariants(name) {
  return LIB[name].map((v) => {
    if (!v.ext) return { geo: [0, 1, 2].map((l) => compose(v, l)), tex: null };
    const n = extNode(v), last = n.lods[2] || n.lods[1] || n.lods[0];
    return { tex: v.ext[0], geo: [0, 1, 2].map((l) => {
      const s = n.lods[l] || last, g = new THREE.BufferGeometry(), nv = s.attributes.position.count, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), P = s.attributes.position, N = s.attributes.normal, U = s.attributes.uv;
      for (let i = 0; i < nv; i++) { pos[i * 3] = P.getX(i) * v.s; pos[i * 3 + 1] = P.getY(i) * v.s; pos[i * 3 + 2] = P.getZ(i) * v.s; nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(nv), 1));
      if (s.index) g.setIndex(new THREE.BufferAttribute(s.index.array.slice(), 1)); g.computeBoundingSphere(); return g;
    }) };
  });
}
