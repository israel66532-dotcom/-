// Seven Fronts — buildings and props composed from library parts (free CC0 / CC BY models, credited in public/CREDITS.txt).
// The part geometry and its texture layers live in assets/buildings/ and reach the bundle through models-bext-data.js;
// this file only decodes and places them. Without that data (plain node, missing files) every key falls back to the
// procedural model, so models.js stays importable everywhere.
//
// A composed model has the usual shape { nodes:[{name,pos,geo}], muzzle, height }. Its geometry additionally carries `uv`;
// triangles of textured parts use surf = 32 + layer (see CONTRACT.md, photoreal direction) once the texture layers are loaded,
// and a vertex-coloured preview with ordinary surface ids before that. Geometry already handed out is upgraded in place.
import { NOW } from './models-bkit.js';
import { MARK } from './models-bext-sign.js';
import * as THREE from 'three';
import { G, M, bake } from './models-core.js';
import { siteParts, clipBody } from './models-bext-site.js';
import { SIDED, ROOF, dress, sideCol, faded } from './models-bext-paint.js';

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
/** middle and height of the largest level field of a part above y0 (a flat roof): something can stand there */
export function flatOf(id, y0 = 2) {
  const P = decode(id, 1), B = new Map(); if (!P) return null; const { pos, idx } = P;
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], y = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3; if (y < y0) continue; const u = [0, 1, 2].map(i => pos[b + i] - pos[a + i]), v = [0, 1, 2].map(i => pos[c + i] - pos[a + i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-6 || Math.abs(n[1]) / l < 0.985) continue;
    const k = Math.round(y / 0.12), q = B.get(k) || [0, 0, 0, 0]; q[0] += l; q[1] += l * (pos[a] + pos[b] + pos[c]) / 3; q[2] += l * y; q[3] += l * (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3; B.set(k, q); }
  let m = null; for (const q of B.values()) if (!m || q[0] > m[0]) m = q; return m && [m[1] / m[0], m[2] / m[0], m[3] / m[0]];
}
export const partInfo = id => (D && D.index && D.index.parts[id]) || null;
// tools and tests: supply the data by hand ({ bin, index, ready, quality })
export function setBuildingData(d) { D = d; decoded.clear(); cutDone.clear(); pieces.clear(); AOX.clear(); if (D) D.onChange = refreshLive; refreshLive(); }
if (D) D.onChange = refreshLive;

const lodNow = () => (D && D.ready && (D.quality === 'high' || D.quality === 'ultra') ? 0 : 1);
const s2l = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) S2L[i] = s2l(i / 255);

// quantised part -> float arrays (cached). Layout per lod: pos u16 x3, normal oct i8 x2, uv u16 x2, preview colour u8 x3, indices.
function decode(id, lod) {
  const E = D.index.parts[id]; if (!E) return null;
  lod = E.f2 && lod === 1 ? 0 : Math.min(lod, E.lods.length - 1);     // f2: fine and far level only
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

// the triangles of a part above (1) or below (-1) a height, for things whose upper half turns: o.cut = [height, side]
const pieces = new Map();
function piece(P, o) {
  if (!P || !o || !o.cut) return P; const [h, s] = o.cut, key = P.id + '|' + P.nt + '|' + h + '|' + s; let r = pieces.get(key); if (r) return r; const idx = [], groups = []; let t = 0;
  for (const g of P.groups) { let c = 0; for (const e = t + g[0]; t < e; t++) { const [a, b, d] = [P.idx[t * 3], P.idx[t * 3 + 1], P.idx[t * 3 + 2]]; if (((P.pos[a * 3 + 1] + P.pos[b * 3 + 1] + P.pos[d * 3 + 1]) / 3 > h) === s > 0) { idx.push(a, b, d); c++; } } groups.push([c, ...g.slice(1)]); }
  pieces.set(key, r = { ...P, idx: new Uint32Array(idx), nt: idx.length / 3, groups }); return r;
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
function assemble(key, pal, budget, own = null) {
  NOW.mark = MARK[key.split('@')[0]] || null; let m; try { m = own || BX[key](pal); } finally { if (own) NOW.mark = null; } const side = SIDED.has(key) ? sideCol(pal) : null; if (side) dress(m, pal, key); NOW.mark = null;
  const textured = bextTextured(), light = D.quality === 'low' && /^ruin/.test(key), lod = light ? 2 : lodNow(), bkey = 'bx:' + key + ':' + lod;
  const parts = m.nodes.map(([, pos, g, o]) => ({ g, pos, ...(o || {}) }));
  // resolve the stamps
  const stamps = m.nodes.map(([, , g]) => (g.X || []).map(x => { const P = piece(decode(x.id, light ? 2 : x.o && x.o.lod != null ? x.o.lod : lod), x.o); return { x, P: P && side && !(x.o && x.o.paint === false) ? cutPart(P) : P }; }).filter(s => s.P));
  let extTris = 0, ghostTris = 0; const ghosts = [];
  m.nodes.forEach(([, pos], i) => {
    if (!stamps[i].length) return;
    const gh = new G();
    for (const s of stamps[i]) { extTris += s.P.nt; if (!(s.x.o && s.x.o.cast === false)) { const lo = piece(decode(s.x.id, 1), s.x.o); ghost(gh, lo, s.x); } }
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
  const nodes = m.nodes.map(([name, pos], i) => ({ name, pos, geo: merge(geos[i], stamps[i], ax && ax[i], textured, side, m.nodes[i][2].flags3) }));
  // army and enemy sites bring their own light shell: the far level of every part and the plain slab, kerb and flags
  if (side || own) { const fs = m.nodes.map(([, , g]) => (g.X || []).map(x => { const P = decode(D.index.parts[x.id + '_f'] ? x.id + '_f' : x.id, 2); return { x, P: P && !(x.o && x.o.paint === false) ? cutPart(P) : P }; }).filter(s => s.P));
    const fg = bake(m.nodes.map(([, , g]) => ({ g, pos: [0, 0, 0] })), { key: null, ao: 0, refine: false }); nodes.forEach((n, i) => { n.far = merge(fg[i], fs[i], null, textured, side, m.nodes[i][2].flags3); }); }
  return { nodes, muzzle: m.muzzle, height: m.height, vents: m.vents, anim: m.anim, weld: m.weld };
}

// a part cut along the edges of its painted fields (roof band, wall stripe), so that the paint has straight borders at any triangle size
const cutDone = new Map();
function cutPart(P) {
  const q = ROOF[P.id]; if (!q || (!q.r && !q.b)) return P; const key = P.id + '|' + P.nt; let r = cutDone.get(key); if (r) return r;
  const pos = [...P.pos], nor = [...P.nor], uv = [...P.uv], col = [...P.col]; let tris = [], t = 0; P.groups.forEach((g, gi) => { for (const e = t + g[0]; t < e; t++) tris.push([P.idx[t * 3], P.idx[t * 3 + 1], P.idx[t * 3 + 2], gi]); });
  const steep = T => { const [a, b, c] = T.map(i => i * 3), u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; return Math.abs(y) / (Math.hypot(x, y, z) || 1); };
  const cut = (ax, at, pick) => { const out = [], seen = new Map(), mid = (i, j) => { const k = i < j ? i + '_' + j : j + '_' + i; let v = seen.get(k); if (v != null) return v; const f = (at - pos[i * 3 + ax]) / (pos[j * 3 + ax] - pos[i * 3 + ax]); v = pos.length / 3;
      for (const [A, n] of [[pos, 3], [nor, 3], [uv, 2], [col, 3]]) for (let c = 0; c < n; c++) A.push(A[i * n + c] + (A[j * n + c] - A[i * n + c]) * f); seen.set(k, v); return v; };
    for (const T of tris) { const d = [0, 1, 2].map(k => pos[T[k] * 3 + ax] - at), lo = Math.min(...d), hi = Math.max(...d); if (lo > -0.01 || hi < 0.01 || hi - lo < 0.35 || !pick(T)) { out.push(T); continue; }
      const poly = [[], []]; for (let k = 0; k < 3; k++) { const i = T[k], j = T[(k + 1) % 3], a = d[k], b = d[(k + 1) % 3]; if (a >= 0) poly[0].push(i); if (a <= 0) poly[1].push(i); if (a * b < 0) { const m = mid(i, j); poly[0].push(m); poly[1].push(m); } }
      for (const L of poly) for (let k = 1; k + 1 < L.length; k++) out.push([L[0], L[k], L[k + 1], T[3]]); } tris = out; };
  const top = T => (pos[T[0] * 3 + 1] + pos[T[1] * 3 + 1] + pos[T[2] * 3 + 1]) / 3 >= q.y && steep(T) >= q.n * 0.8, wall = T => steep(T) < 0.3;
  if (q.r) { cut(q.r[0], q.r[1], top); cut(q.r[0], q.r[2], top); } if (q.b) { cut(1, q.b[0], wall); cut(1, q.b[1], wall); }
  tris.sort((a, b) => a[3] - b[3]); const cnt = P.groups.map((_, i) => tris.filter(T => T[3] === i).length);
  r = { id: P.id, pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Float32Array(col), idx: new Uint32Array(tris.flatMap(T => [T[0], T[1], T[2]])), nv: pos.length / 3, nt: tris.length, groups: P.groups.map((g, i) => [cnt[i], ...g.slice(1)]), bb: P.bb };
  cutDone.set(key, r); return r;
}
// faces of a part that carry the side's colour (1 roof, 2 wall stripe), and the multipliers that move their mean texture colour to it
function paintOf({ P, x }, side) {
  const q = ROOF[x.id]; if (!q) return null; const { pos, col, idx, nt } = P, m = x.m, on = new Uint8Array(nt), sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let t = 0; t < nt; t++) {
    const T = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3], [a, b, c] = T, mid = k => (pos[a + k] + pos[b + k] + pos[c + k]) / 3, y = mid(1);
    const w = T.map(i => [0, 4, 8].map(r => m[r] * pos[i] + m[r + 1] * pos[i + 1] + m[r + 2] * pos[i + 2])), u = [0, 1, 2].map(i => w[1][i] - w[0][i]), v = [0, 1, 2].map(i => w[2][i] - w[0][i]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; const up = Math.abs(ny) / l;
    if (y >= q.y && up >= q.n && (!q.r || (mid(q.r[0]) >= q.r[1] && mid(q.r[0]) <= q.r[2]))) on[t] = 1; else if (q.b && up < 0.3 && y >= q.b[0] && y <= q.b[1]) on[t] = 2; else continue;
    const S = sum[on[t] - 1]; S[3] += l; for (let i = 0; i < 3; i++) S[i] += l * (col[a + i] + col[b + i] + col[c + i]) / 3;
  }
  const mul = (S, c0) => { const c = c0.map((v, i) => v / Math.max(0.005, S[i] / (S[3] || 1))); return Math.max(...c) > 6 ? { c: c0, plain: true } : { c }; };   // a dark texture would be blown up to blotches: plain paint there
  return { on, k: [null, mul(sum[0], q.r ? faded(side) : side), mul(sum[1], side)] };
}

// a sloping face of a roof (o.tiles of a part: { y: from this height, c: multiplier }): the scan's tiles are bleached, the roofs of these places are red
const tiled = (P, idx, t, m, y0) => { const w = [0, 1, 2].map(k => { const j = idx[t * 3 + k] * 3; return [0, 4, 8].map(r => m[r] * P[j] + m[r + 1] * P[j + 1] + m[r + 2] * P[j + 2] + m[r + 3]); }); if ((w[0][1] + w[1][1] + w[2][1]) / 3 < y0) return false;
  const u = [0, 1, 2].map(i => w[1][i] - w[0][i]), v = [0, 1, 2].map(i => w[2][i] - w[0][i]), nx = u[1] * v[2] - u[2] * v[1], ny = Math.abs(u[2] * v[0] - u[0] * v[2]), nz = u[0] * v[1] - u[1] * v[0], q = ny / (Math.hypot(nx, ny, nz) || 1); return q > 0.6 && q < 0.985; };
// procedural geometry + stamped parts -> one non-indexed geometry with uv
function merge(geo, stamps, aox, textured, side = null, flags = null) {
  const p0 = geo.getAttribute('position').array, n0 = geo.getAttribute('normal').array, c0 = geo.getAttribute('color').array, g0 = geo.getAttribute('glow').array, s0 = geo.getAttribute('surf').array;
  let nv = g0.length; const base = nv; for (const s of stamps) nv += s.P.nt * 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glw = new Float32Array(nv), srf = new Float32Array(nv), uv = new Float32Array(nv * 2);
  pos.set(p0); nor.set(n0); col.set(c0); glw.set(g0); srf.set(s0);
  // flags: uv = (4 x sixteenths of the width + place along the cloth 0..1, place down the cloth 0..1), the normal straight across it; world-unit.js bends them in the wind
  if (flags) for (let i = 0; i < base; i++) if (s0[i] === 31 || s0[i] === 30) {
    const j = i * 3, F = flags.length === 1 ? flags[0] : flags.reduce((a, b) => Math.hypot(b[0] - p0[j], b[2] - p0[j + 2]) < Math.hypot(a[0] - p0[j], a[2] - p0[j + 2]) ? b : a), S = Math.sin(F[3]), K = Math.cos(F[3]);
    const u = ((p0[j] - F[0]) * K - (p0[j + 2] - F[2]) * S) / F[4], q = n0[j] * S + n0[j + 2] * K < 0 ? -1 : 1; uv[i * 2] = Math.round(F[4] * 16) * 4 + Math.min(1, Math.max(0, u)); uv[i * 2 + 1] = Math.min(1, Math.max(0, (F[1] - p0[j + 1]) / F[5])); nor[j] = S * q; nor[j + 1] = 0; nor[j + 2] = K * q;
  }
  let w = base;
  stamps.forEach((s, si) => {
    const { pos: P, nor: N, uv: U, col: K, idx, groups } = s.P, M = s.x.m, Q = s.x.nm, fl = s.x.fl, o = s.x.o || {}, A = aox && aox[si];
    const tint = o.tint || null, t0 = tint ? tint[0] : 1, t1 = tint ? tint[1] : 1, t2 = tint ? tint[2] : 1, flat = !textured || o.flat, pt = side && o.paint !== false ? paintOf(s, side) : null;
    let t = 0;
    for (const g of groups) {
      const tex = g[1] >= 32 && !flat, surf = tex ? g[1] : (g[1] >= 32 ? g[2] : g[1]), pre = !tex;
      for (let e = t + g[0]; t < e; t++) {
        const pc = pt ? pt.k[pt.on[t]] : null, pl = pc && pc.plain, rf = o.tiles && tiled(P, idx, t, M, o.tiles.y) ? o.tiles.c : null, tr = pc ? pc.c[0] : rf ? rf[0] : t0, tg = pc ? pc.c[1] : rf ? rf[1] : t1, tb = pc ? pc.c[2] : rf ? rf[2] : t2;
        for (let k = 0; k < 3; k++) {
          const v = idx[t * 3 + (fl ? (k === 1 ? 2 : k === 2 ? 1 : 0) : k)], j = v * 3, X = P[j], Y = P[j + 1], Z = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2];
          pos[w * 3] = M[0] * X + M[1] * Y + M[2] * Z + M[3]; pos[w * 3 + 1] = M[4] * X + M[5] * Y + M[6] * Z + M[7]; pos[w * 3 + 2] = M[8] * X + M[9] * Y + M[10] * Z + M[11];
          const NX = Q[0] * nx + Q[1] * ny + Q[2] * nz, NY = Q[3] * nx + Q[4] * ny + Q[5] * nz, NZ = Q[6] * nx + Q[7] * ny + Q[8] * nz, l = Math.hypot(NX, NY, NZ) || 1;
          nor[w * 3] = NX / l; nor[w * 3 + 1] = NY / l; nor[w * 3 + 2] = NZ / l;
          const a = A ? A[v] : 1;
          if (pl) { col[w * 3] = tr * a; col[w * 3 + 1] = tg * a; col[w * 3 + 2] = tb * a; } else if (pre) { col[w * 3] = K[j] * tr * a; col[w * 3 + 1] = K[j + 1] * tg * a; col[w * 3 + 2] = K[j + 2] * tb * a; }
          else { col[w * 3] = tr * a; col[w * 3 + 1] = tg * a; col[w * 3 + 2] = tb * a; }
          srf[w] = pl ? 0 : surf; uv[w * 2] = U[v * 2]; uv[w * 2 + 1] = U[v * 2 + 1];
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
      for (const k of ['geo', 'far']) { const to = n[k], from = s[k]; if (!to || !from) continue;
        to.dispose();                                          // frees the buffers of the attributes it carried
        for (const a of ATTRS) { const at = from.getAttribute(a); if (at) to.setAttribute(a, at); else to.deleteAttribute(a); }
        to.boundingSphere = from.boundingSphere; to.boundingBox = from.boundingBox; }
    });
  }
}

// a building site 'key@n': the body cut at the height of this stage, and what stands round it. The last assembled body is kept for the next stages.
let lastFull = null;
const cutGeo = (geo, mass, n) => clipBody(geo, ATTRS, L => { const g = new THREE.BufferGeometry(); for (const [a, v, s] of L) g.setAttribute(a, new THREE.BufferAttribute(v, s)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }, mass, n);
function assembleStage(key, n, pal, budget) {
  const m = BX[key](pal), s = assemble(key + '@' + n, pal, 60000, siteParts(pal, m, n, key)); if (n === 3) return s;
  const id = key + '|' + pal.accent + '|' + stateNow(); if (!lastFull || lastFull.id !== id) lastFull = { id, f: assemble(key, pal, budget) };
  const f = lastFull.f.nodes[0], mass = m.mass || [[0, -(m.nodes[0][2].slabD || 10) * 0.1, (m.nodes[0][2].slabW || 10) * 0.6, (m.nodes[0][2].slabD || 10) * 0.5, 2.6]];
  s.nodes.unshift({ name: 'body', pos: [0, 0, 0], geo: cutGeo(f.geo, mass, n), far: f.far ? cutGeo(f.far, mass, n) : undefined }); return s;
}

// models.js entry: composed model for a key, or null (caller falls back to the procedural model)
export function buildExt(key, pal, budget) {
  if (!bextReady()) return null;
  const q = /^(\w+)@([0-3])$/.exec(key); if (q ? !BX[q[1]] : !BX[key]) return null;
  let out = null; if (q) { const make = () => assembleStage(q[1], +q[2], pal, budget); try { out = make(); } catch (e) { if (typeof console !== 'undefined') console.warn('models-bext: ' + key + ' (' + e.message + ')'); return null; } LIVE.push({ out, st: stateNow(), make }); return out; }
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
const FLAT = new Set(['t_round', 't_slab', 't_hotel']);    // bodies light enough to serve as their own far shell
const CIVIL = /^(house|vill|c[a-z])/;              // army and enemy models have moving parts and their own palette: never through here
export function buildCity(key, far = false) {
  if (!CIVIL.test(key) || !bextReady() || !BX[key]) return null;
  if (!far) { const m = buildExt(key, CITY_PAL, 14000); return m ? m.nodes[0].geo : null; }
  const make = () => {
    const m = BX[key](CITY_PAL), X = m.nodes[0][2].X || [], g = new G(), f = m.lot || [6, 6];
    g.box(0, -1.5, 0, f[0], 1.7, f[1], M(0x8f8a7e, 2), { nb: true });
    m.nodes[0][2].sunFar?.(g, m.nodes[0][2].sun);
    const fid = x => (D.index.parts[x.id + '_f'] ? x.id + '_f' : FLAT.has(x.id) ? x.id : null);
    const stamps = X.filter(fid).map(x => ({ x: Object.assign({}, x, { id: fid(x), o: Object.assign({}, x.o, { lod: 0 }) }), P: decode(fid(x), 0) }));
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
