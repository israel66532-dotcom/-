// Seven Fronts — buildings and props composed from library parts (free CC0 / CC BY models, credited in public/CREDITS.txt).
// The part geometry and its texture layers live in assets/buildings/ and reach the bundle through models-bext-data.js;
// this file only decodes and places them. Without that data (plain node, missing files) every key falls back to the
// procedural model, so models.js stays importable everywhere.
//
// A composed model has the usual shape { nodes:[{name,pos,geo}], muzzle, height }. Its geometry additionally carries `uv`;
// triangles of textured parts use surf = 32 + layer (see CONTRACT.md, photoreal direction) once the texture layers are loaded,
// and a vertex-coloured preview with ordinary surface ids before that. Geometry already handed out is upgraded in place.
import * as THREE from 'three';
import { G, M, bake } from './models-core.js';

let D = null;                                   // { bin: Uint8Array, index, ready, quality, onChange }
try { D = require('./models-bext-data.js').BLD; } catch (e) { D = null; }   // bundlers only; plain ESM has no require

const decoded = new Map();
const LIVE = [];                                // models handed out, refreshed when the textures arrive or go away
const AOX = new Map();                          // bake key -> per stamp vertex occlusion
export const BX = {};                           // key -> pal => { nodes:[[name,pos,g,opts]], muzzle, height, bake }
export const PROPS = {};                        // name -> (g, o) => void : single props for the world (see buildProp)

export const bextReady = () => !!(D && D.bin && D.index);
export const bextTextured = () => !!(D && D.ready);
export const hasPart = id => !!(D && D.index && D.index.parts[id]);
export const partInfo = id => (D && D.index && D.index.parts[id]) || null;
// tools and tests: supply the data by hand ({ bin, index, ready, quality })
export function setBuildingData(d) { D = d; decoded.clear(); AOX.clear(); if (D) D.onChange = refreshLive; refreshLive(); }
if (D) D.onChange = refreshLive;

const lodNow = () => (D && D.ready && (D.quality === 'high' || D.quality === 'ultra') ? 0 : 1);
const s2l = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) S2L[i] = s2l(i / 255);

// quantised part -> float arrays (cached). Layout per lod: pos u16 x3, normal oct i8 x2, uv u16 x2, preview colour u8 x3, indices.
function decode(id, lod) {
  const E = D.index.parts[id]; if (!E) return null;
  lod = Math.min(lod, E.lods.length - 1);
  const key = id + '|' + lod; let p = decoded.get(key); if (p) return p;
  const L = E.lods[lod], bb = E.bb, ub = E.uvb, nv = L.nv, nt = L.nt, bin = D.bin;
  let o = L.o;
  const take = (T, n) => { const bytes = n * T.BYTES_PER_ELEMENT, u = new Uint8Array(bytes); u.set(bin.subarray(o, o + bytes)); o += bytes + (4 - bytes % 4) % 4; return new T(u.buffer); };
  const P = take(Uint16Array, nv * 3), N = take(Int8Array, nv * 2), U = take(Uint16Array, nv * 2), K = take(Uint8Array, nv * 3), I = take(L.w === 4 ? Uint32Array : Uint16Array, nt * 3);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  const sx = (bb[3] - bb[0]) / 65535, sy = (bb[4] - bb[1]) / 65535, sz = (bb[5] - bb[2]) / 65535, su = (ub[2] - ub[0]) / 65535, sv = (ub[3] - ub[1]) / 65535;
  for (let v = 0; v < nv; v++) {
    pos[v * 3] = bb[0] + P[v * 3] * sx; pos[v * 3 + 1] = bb[1] + P[v * 3 + 1] * sy; pos[v * 3 + 2] = bb[2] + P[v * 3 + 2] * sz;
    let x = N[v * 2] / 127, y = N[v * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const tx = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), ty = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = tx; y = ty; }
    const l = Math.hypot(x, y, z) || 1; nor[v * 3] = x / l; nor[v * 3 + 1] = y / l; nor[v * 3 + 2] = z / l;
    uv[v * 2] = ub[0] + U[v * 2] * su; uv[v * 2 + 1] = ub[1] + U[v * 2 + 1] * sv;
    col[v * 3] = S2L[K[v * 3]]; col[v * 3 + 1] = S2L[K[v * 3 + 1]]; col[v * 3 + 2] = S2L[K[v * 3 + 2]];
  }
  p = { id, pos, nor, uv, col, idx: I, nv, nt, groups: L.g, bb };
  decoded.set(key, p); return p;
}

// AO casters for the procedural geometry: the part triangles as an untextured, never drawn builder
function ghost(gh, P, x) {
  const m = x.m, { pos, idx } = P, n = [0, 1, 0], c = [0, 0, 0];
  const q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let t = 0; t < idx.length; t += 3) {
    for (let k = 0; k < 3; k++) { const j = idx[t + k] * 3, X = pos[j], Y = pos[j + 1], Z = pos[j + 2]; q[k][0] = m[0] * X + m[1] * Y + m[2] * Z + m[3]; q[k][1] = m[4] * X + m[5] * Y + m[6] * Z + m[7]; q[k][2] = m[8] * X + m[9] * Y + m[10] * Z + m[11]; }
    for (let k = 0; k < 3; k++) { gh.P.push(q[k][0], q[k][1], q[k][2]); gh.N.push(n[0], n[1], n[2]); gh.K.push(c[0], c[1], c[2]); gh.L.push(0); gh.S.push(0); gh.F.push(2); }
  }
}

// Build (or rebuild) a composed model. Returns null when the key has no composition or the data is missing.
function assemble(key, pal, budget) {
  const m = BX[key](pal);
  const textured = bextTextured(), lod = lodNow(), bkey = 'bx:' + key + ':' + lod;
  const parts = m.nodes.map(([, pos, g, o]) => ({ g, pos, ...(o || {}) }));
  // resolve the stamps
  const stamps = m.nodes.map(([, , g]) => (g.X || []).map(x => ({ x, P: decode(x.id, x.o && x.o.lod != null ? x.o.lod : lod) })).filter(s => s.P));
  let extTris = 0, ghostTris = 0; const ghosts = [];
  m.nodes.forEach(([, pos], i) => {
    if (!stamps[i].length) return;
    const gh = new G();
    for (const s of stamps[i]) { extTris += s.P.nt; if (!(s.x.o && s.x.o.cast === false)) { const lo = decode(s.x.id, 1); ghost(gh, lo, s.x); } }
    ghostTris += gh.L.length / 3;
    if (gh.L.length) ghosts.push({ g: gh, pos, recv: false });
  });
  let ax = AOX.get(bkey) || null, fresh = null;
  const onAO = ax ? null : ao => {
    fresh = m.nodes.map(([, pos], i) => stamps[i].map(s => {
      const { pos: P, nor: N, nv } = s.P, a = new Float32Array(nv), M = s.x.m, Q = s.x.nm;
      const k = s.x.o && s.x.o.ao != null ? s.x.o.ao : 0.5;       // only real crevices and contacts darken; the textures carry their own fine AO
      if (k <= 0) return a.fill(1);
      for (let v = 0; v < nv; v++) {
        const j = v * 3, X = P[j], Y = P[j + 1], Z = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2];
        let NX = Q[0] * nx + Q[1] * ny + Q[2] * nz, NY = Q[3] * nx + Q[4] * ny + Q[5] * nz, NZ = Q[6] * nx + Q[7] * ny + Q[8] * nz; const l = Math.hypot(NX, NY, NZ) || 1; NX /= l; NY /= l; NZ /= l;
        const occ = 1 - ao(M[0] * X + M[1] * Y + M[2] * Z + M[3] + pos[0], M[4] * X + M[5] * Y + M[6] * Z + M[7] + pos[1], M[8] * X + M[9] * Y + M[10] * Z + M[11] + pos[2], NX, NY, NZ);
        a[v] = 1 - Math.min(1, Math.max(0, (occ - 0.4) / 0.6)) * k;
      }
      return a;
    }));
  };
  const geos = bake(parts.concat(ghosts), { key: bkey, maxTris: Math.max(600, budget - extTris + ghostTris), ...(m.bake || {}), onAO });
  if (fresh) { ax = fresh; AOX.set(bkey, ax); }
  const nodes = m.nodes.map(([name, pos], i) => ({ name, pos, geo: merge(geos[i], stamps[i], ax && ax[i], textured) }));
  return { nodes, muzzle: m.muzzle, height: m.height };
}

// procedural geometry + stamped parts -> one non-indexed geometry with uv
function merge(geo, stamps, aox, textured) {
  const p0 = geo.getAttribute('position').array, n0 = geo.getAttribute('normal').array, c0 = geo.getAttribute('color').array, g0 = geo.getAttribute('glow').array, s0 = geo.getAttribute('surf').array;
  let nv = g0.length; const base = nv; for (const s of stamps) nv += s.P.nt * 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glw = new Float32Array(nv), srf = new Float32Array(nv), uv = new Float32Array(nv * 2);
  pos.set(p0); nor.set(n0); col.set(c0); glw.set(g0); srf.set(s0);
  let w = base;
  stamps.forEach((s, si) => {
    const { pos: P, nor: N, uv: U, col: K, idx, groups } = s.P, M = s.x.m, Q = s.x.nm, fl = s.x.fl, o = s.x.o || {}, A = aox && aox[si];
    const tint = o.tint || null, tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1, flat = !textured || o.flat;
    let t = 0;
    for (const g of groups) {
      const tex = g[1] >= 32 && !flat, surf = tex ? g[1] : (g[1] >= 32 ? g[2] : g[1]), pre = !tex;
      for (let e = t + g[0]; t < e; t++) {
        for (let k = 0; k < 3; k++) {
          const v = idx[t * 3 + (fl ? (k === 1 ? 2 : k === 2 ? 1 : 0) : k)], j = v * 3, X = P[j], Y = P[j + 1], Z = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2];
          pos[w * 3] = M[0] * X + M[1] * Y + M[2] * Z + M[3]; pos[w * 3 + 1] = M[4] * X + M[5] * Y + M[6] * Z + M[7]; pos[w * 3 + 2] = M[8] * X + M[9] * Y + M[10] * Z + M[11];
          const NX = Q[0] * nx + Q[1] * ny + Q[2] * nz, NY = Q[3] * nx + Q[4] * ny + Q[5] * nz, NZ = Q[6] * nx + Q[7] * ny + Q[8] * nz, l = Math.hypot(NX, NY, NZ) || 1;
          nor[w * 3] = NX / l; nor[w * 3 + 1] = NY / l; nor[w * 3 + 2] = NZ / l;
          const a = A ? A[v] : 1;
          if (pre) { col[w * 3] = K[j] * tr * a; col[w * 3 + 1] = K[j + 1] * tg * a; col[w * 3 + 2] = K[j + 2] * tb * a; }
          else { col[w * 3] = tr * a; col[w * 3 + 1] = tg * a; col[w * 3 + 2] = tb * a; }
          srf[w] = surf; uv[w * 2] = U[v * 2]; uv[w * 2 + 1] = U[v * 2 + 1];
          w++;
        }
      }
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('glow', new THREE.BufferAttribute(glw, 1));
  out.setAttribute('surf', new THREE.BufferAttribute(srf, 1)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

const ATTRS = ['position', 'normal', 'color', 'glow', 'surf', 'uv'];
const stateNow = () => (bextTextured() ? 't' : 'p') + lodNow();
function refreshLive() {
  const st = stateNow();
  for (const e of LIVE) {
    if (e.st === st) continue;                                 // already built for this state
    let f = null;
    try { f = e.make(); } catch (err) { f = null; }
    if (!f) continue;
    e.st = st;
    e.out.nodes.forEach((n, i) => {
      const s = f.nodes[i]; if (!s) return;
      n.geo.dispose();                                         // frees the buffers of the attributes it carried
      for (const a of ATTRS) { const at = s.geo.getAttribute(a); if (at) n.geo.setAttribute(a, at); else n.geo.deleteAttribute(a); }
      n.geo.boundingSphere = s.geo.boundingSphere; n.geo.boundingBox = s.geo.boundingBox;
    });
  }
}

// models.js entry: composed model for a key, or null (caller falls back to the procedural model)
export function buildExt(key, pal, budget) {
  if (!bextReady() || !BX[key]) return null;
  let out = null;
  try { out = assemble(key, pal, budget); } catch (e) { if (typeof console !== 'undefined') console.warn('models-bext: ' + key + ' falls back to the procedural model (' + e.message + ')'); return null; }
  LIVE.push({ out, st: stateNow(), make: () => assemble(key, pal, budget) });
  return out;
}

// A single prop for the world (street furniture, base clutter): non-indexed geometry with position, normal, color, glow, surf, uv.
// Standing on y = 0, +Z front. Returns null for unknown names or when the library data is missing (use your own fallback then).
// The geometry is upgraded in place when the texture layers arrive, like the building models.
export function buildProp(name, o = {}) {
  if (!bextReady() || !PROPS[name]) return null;
  const make = () => {
    const g = new G(); PROPS[name](g, o);
    const lod = o.lod != null ? o.lod : lodNow();
    const stamps = (g.X || []).map(x => ({ x: Object.assign({}, x, { o: Object.assign({ lod }, x.o) }), P: decode(x.id, x.o && x.o.lod != null ? x.o.lod : lod) })).filter(s => s.P);
    const geo = bake([{ g, pos: [0, 0, 0] }], { key: null, ao: g.L.length ? 1 : 0, refine: false })[0];
    return { nodes: [{ name: 'hull', pos: [0, 0, 0], geo: merge(geo, stamps, null, bextTextured()) }] };
  };
  let out = null; try { out = make(); } catch (e) { return null; }
  LIVE.push({ out, st: stateNow(), make });
  return out.nodes[0].geo;
}
// City building as ONE geometry for instanced drawing. far = false: the composed model; far = true: about 300 triangles, the body
// (parts that carry a third level) on a plain foundation. null for unknown keys or when the library data is missing.
const CIVIL = /^(house|vill|c[a-z])/;              // army and enemy models have moving parts and their own palette: never through here
export function buildCity(key, far = false) {
  if (!CIVIL.test(key) || !bextReady() || !BX[key]) return null;
  if (!far) { const m = buildExt(key, CITY_PAL, 14000); return m ? m.nodes[0].geo : null; }
  const make = () => {
    const m = BX[key](CITY_PAL), X = m.nodes[0][2].X || [], g = new G(), f = m.lot || [6, 6];
    g.box(0, -1.5, 0, f[0], 1.7, f[1], M(0x8f8a7e, 2), { nb: true });
    const stamps = X.filter(x => D.index.parts[x.id + '_f']).map(x => ({ x: Object.assign({}, x, { id: x.id + '_f', o: Object.assign({}, x.o, { lod: 0 }) }), P: decode(x.id + '_f', 0) }));
    if (!stamps.length) return null;
    const geo = bake([{ g, pos: [0, 0, 0] }], { key: null, ao: 0, refine: false })[0];
    return { nodes: [{ name: 'hull', pos: [0, 0, 0], geo: merge(geo, stamps, null, bextTextured()) }] };
  };
  let out = null; try { out = make(); } catch (e) { return null; }
  if (!out) return null;
  LIVE.push({ out, st: stateNow(), make });
  return out.nodes[0].geo;
}
const CITY_PAL = { main: 0x8a8a68, dark: 0x4c4f3c, light: 0xb9b48f, accent: 0x3f78c9 };
export const PROP_KEYS = () => Object.keys(PROPS);
