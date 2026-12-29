// Geometry processing for library parts: selection, transform, UV normalisation, simplification (meshoptimizer), double-siding, quantisation.
import { MeshoptSimplifier as MS } from '/home/user/-/seven-fronts/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';
import { readGltf } from './gltf.mjs';
await MS.ready;

const DEG = Math.PI / 180;
export const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const hex = h => { const n = typeof h === 'string' ? parseInt(h.replace('#', ''), 16) : h; return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; };

// guess a procedural surface id for untextured materials from the name / pbr values
export function guessSurf(m) {
  const n = (m.name || '').toLowerCase();
  if (/glass|window|lens/.test(n)) return 3;
  if (/rubber|tyre|tire|track/.test(n)) return 4;
  if (/camo.?net|netting/.test(n)) return 19;
  if (/sandbag|hessian|burlap|sack/.test(n)) return 17;
  if (/canvas|cloth|fabric|tarp|rope|string|tent|strap/.test(n)) return 5;
  if (/wood|plank|timber|bark|ply/.test(n)) return 8;
  if (/dirt|soil|earth|sand|mud|gravel/.test(n)) return 20;
  if (/stone|rock|brick|masonry/.test(n)) return 18;
  if (/concrete|cement|plaster|asphalt/.test(n)) return /asphalt/.test(n) ? 6 : 2;
  if (/corrugat|roof_sheet|sheet/.test(n)) return 13;
  if (/rust|rebar/.test(n)) return 16;
  if (/galv|steel|alumin|iron|chrome|wire|metal/.test(n) && !/paint/.test(n)) return 1;
  return 0;
}

// --- mesh container: unified indexed mesh with per-vertex group id -------------------------------------------------
// { pos Float32Array, nor Float32Array, uv Float32Array, grp Uint16Array (per vertex), idx Uint32Array, groups: [...] }

export function loadPart(spec, ROOT) {
  const g = readGltf(spec.src.startsWith('/') ? spec.src : ROOT + '/' + spec.src);
  const only = spec.only ? new RegExp(spec.only) : null, not = spec.not ? new RegExp(spec.not) : null;
  const cfgOf = mi => { const m = g.materials[mi]; const c = spec.mats && m ? (spec.mats[m.name] ?? spec.mats[String(mi)]) : null; return Object.assign({}, spec.mats && spec.mats['*'], c); };
  let draws = g.draws.filter(d => (!only || only.test(d.node + '#' + d.mesh)) && (!not || !not.test(d.node + '#' + d.mesh)) && !cfgOf(d.material).drop);
  if (!draws.length) throw new Error(spec.id + ': no geometry selected');
  // groups by material
  const gmap = new Map(), groups = [];
  for (const d of draws) {
    if (gmap.has(d.material)) continue;
    const m = g.materials[d.material] || { name: '(none)', base: [1, 1, 1, 1], metal: 0, rough: 0.8, alphaMode: 'OPAQUE', doubleSided: false }, c = cfgOf(d.material);
    const textured = !!(m.baseTex && g.images[m.baseTex.image] && g.images[m.baseTex.image].bytes) && c.surf == null;
    const gr = { mi: d.material, name: m.name, mat: m, cfg: c, kind: textured ? 'tex' : 'surf', ds: c.ds ?? spec.ds ?? 'auto', w: c.w ?? 1 };
    if (!textured) { gr.surf = c.surf ?? guessSurf(m); gr.color = c.color != null ? hex(c.color) : [m.base[0], m.base[1], m.base[2]]; }
    gmap.set(d.material, groups.length); groups.push(gr);
  }
  let nv = 0, ni = 0; for (const d of draws) { nv += d.pos.length / 3; ni += d.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), grp = new Uint16Array(nv), idx = new Uint32Array(ni);
  let vo = 0, io = 0, missingN = false;
  for (const d of draws) {
    const n = d.pos.length / 3, gi = gmap.get(d.material);
    pos.set(d.pos, vo * 3); if (d.nor) nor.set(d.nor, vo * 3); else missingN = true;
    if (d.uv) { const xf = groups[gi].mat.baseTex?.xf; if (xf) { const o = xf.offset || [0, 0], s = xf.scale || [1, 1], r = xf.rotation || 0, cs = Math.cos(r), sn = Math.sin(r); for (let k = 0; k < n; k++) { const u = d.uv[k * 2] * s[0], v = d.uv[k * 2 + 1] * s[1]; uv[(vo + k) * 2] = cs * u + sn * v + o[0]; uv[(vo + k) * 2 + 1] = -sn * u + cs * v + o[1]; } } else uv.set(d.uv, vo * 2); }
    grp.fill(gi, vo, vo + n);
    for (let k = 0; k < d.idx.length; k++) idx[io + k] = d.idx[k] + vo;
    vo += n; io += d.idx.length;
  }
  const mesh = { pos, nor, uv, grp, idx, groups, src: g };
  dropDegenerate(mesh);
  // vertex normals against the winding: opposing triangles of two-sided materials are turned over, the rest is reported
  if (!missingN) { let opp = 0, fixd = 0; const I = mesh.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const d = (uy * vz - uz * vy) * (nor[a] + nor[b] + nor[c]) + (uz * vx - ux * vz) * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + (ux * vy - uy * vx) * (nor[a + 2] + nor[b + 2] + nor[c + 2]);
      if (d < 0) { opp++; if (groups[grp[I[t]]].mat.doubleSided) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; fixd++; } }
    }
    mesh.opposed = opp; mesh.turned = fixd; }
  if (missingN) computeNormals(mesh, 44);
  return mesh;
}

function dropDegenerate(m) {
  const { pos, idx } = m; let o = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz > 1e-24 && idx[k] !== idx[k + 1] && idx[k + 1] !== idx[k + 2] && idx[k] !== idx[k + 2]) { idx[o] = idx[k]; idx[o + 1] = idx[k + 1]; idx[o + 2] = idx[k + 2]; o += 3; }
  }
  m.idx = idx.slice(0, o);
}

// connected components over welded positions: returns { comp: Int32Array per triangle, n }
export function components(m) {
  const { pos, idx } = m, nt = idx.length / 3, remap = MS.generatePositionRemap(pos, 3);
  const par = new Int32Array(pos.length / 3).map((_, i) => i), find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < nt; t++) { const a = find(remap[idx[t * 3]]), b = find(remap[idx[t * 3 + 1]]), c = find(remap[idx[t * 3 + 2]]); par[b] = a; par[find(c)] = a; }
  const ids = new Map(), comp = new Int32Array(nt);
  for (let t = 0; t < nt; t++) { const r = find(remap[idx[t * 3]]); let i = ids.get(r); if (i === undefined) ids.set(r, i = ids.size); comp[t] = i; }
  return { comp, n: ids.size };
}
// statistics per component: triangles, area, mean triangle width (area / longest edge), bounding box
export function componentStats(m) {
  const { pos, idx } = m, { comp, n } = components(m), st = Array.from({ length: n }, () => ({ tris: 0, area: 0, len: 0, bb: [1e30, 1e30, 1e30, -1e30, -1e30, -1e30], grp: -1 }));
  for (let t = 0; t < idx.length / 3; t++) {
    const s = st[comp[t]], a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const e = (p, q) => Math.hypot(pos[p] - pos[q], pos[p + 1] - pos[q + 1], pos[p + 2] - pos[q + 2]);
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), le = Math.max(e(a, b), e(b, c), e(c, a));
    s.tris++; s.area += ar; s.len += le; s.grp = m.grp[idx[t * 3]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { if (pos[v + k] < s.bb[k]) s.bb[k] = pos[v + k]; if (pos[v + k] > s.bb[k + 3]) s.bb[k + 3] = pos[v + k]; }
  }
  for (const s of st) { s.width = 2 * s.area / Math.max(1e-12, s.len); const d = [s.bb[3] - s.bb[0], s.bb[4] - s.bb[1], s.bb[5] - s.bb[2]].sort((p, q) => p - q); s.dims = d; }
  return { comp, st };
}
// remove components by a predicate on their statistics (wires, ropes, loose debris)
export function dropComponents(m, pred) {
  const { comp, st } = componentStats(m), kill = st.map((s, i) => !!pred(s, i)), idx = m.idx; let o = 0, n = 0;
  for (let t = 0; t < idx.length / 3; t++) { if (kill[comp[t]]) { n++; continue; } idx[o++] = idx[t * 3]; idx[o++] = idx[t * 3 + 1]; idx[o++] = idx[t * 3 + 2]; }
  m.idx = idx.slice(0, o); m.dropped = (m.dropped || 0) + n; return m;
}

export function bboxOf(pos) { const b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let k = 0; k < pos.length; k += 3) for (let c = 0; c < 3; c++) { const v = pos[k + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } return b; }

// transform into part space: optional axis fix, yaw, scale / fit, centre on the footprint, bottom on y = 0
export function place(m, xf = {}) {
  const { pos, nor } = m, n = pos.length / 3;
  const rot = (ax, a) => { if (!a) return; const c = Math.cos(a), s = Math.sin(a), [i, j] = ax === 'x' ? [1, 2] : ax === 'y' ? [2, 0] : [0, 1]; for (const A of [pos, nor]) for (let k = 0; k < n; k++) { const p = A[k * 3 + i], q = A[k * 3 + j]; A[k * 3 + i] = c * p - s * q; A[k * 3 + j] = s * p + c * q; } };
  if (xf.up === 'z') rot('x', -Math.PI / 2);
  if (xf.rotX) rot('x', xf.rotX * DEG);
  if (xf.rotZ) rot('z', xf.rotZ * DEG);
  if (xf.rotY) rot('y', xf.rotY * DEG);
  let b = bboxOf(pos), s = xf.scale ?? 1;
  if (xf.fit) { const ax = Object.keys(xf.fit)[0], i = 'xyz'.indexOf(ax); s = xf.fit[ax] / (b[i + 3] - b[i]); }
  let sv = Array.isArray(xf.stretch) ? xf.stretch : [1, 1, 1];
  // box: exact outer size per axis ([x, y, z], null = follow the first given axis)
  if (xf.box) { const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], f = xf.box.findIndex(v => v != null); s = xf.box[f] / d[f]; sv = xf.box.map((v, i) => (v == null ? 1 : v / d[i] / s)); }
  const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, cy = xf.ground === false ? 0 : b[1];
  const piv = xf.pivot || [0, 0, 0];
  for (let k = 0; k < n; k++) {
    pos[k * 3] = (pos[k * 3] - (xf.center === false ? 0 : cx)) * s * sv[0] - piv[0];
    pos[k * 3 + 1] = (pos[k * 3 + 1] - cy) * s * sv[1] - piv[1] - (xf.sink || 0);
    pos[k * 3 + 2] = (pos[k * 3 + 2] - (xf.center === false ? 0 : cz)) * s * sv[2] - piv[2];
  }
  if (sv[0] !== 1 || sv[1] !== 1 || sv[2] !== 1) for (let k = 0; k < n; k++) { let x = nor[k * 3] / sv[0], y = nor[k * 3 + 1] / sv[1], z = nor[k * 3 + 2] / sv[2]; const l = Math.hypot(x, y, z) || 1; nor[k * 3] = x / l; nor[k * 3 + 1] = y / l; nor[k * 3 + 2] = z / l; }
  m.scale = s; return m;
}

// smooth normals with a crease angle (degrees), per corner on welded positions; rewrites the mesh un-indexed -> re-indexed
export function computeNormals(m, crease = 44) {
  const { pos, idx } = m, nt = idx.length / 3, fn = new Float32Array(nt * 3), cosT = Math.cos(crease * DEG);
  const remap = MS.generatePositionRemap(pos, 3), fan = new Map();
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx;                 // area weighted
    for (let k = 0; k < 3; k++) { const p = remap[idx[t * 3 + k]]; let l = fan.get(p); if (!l) fan.set(p, l = []); l.push(t); }
  }
  const nv2 = idx.length, P = new Float32Array(nv2 * 3), N = new Float32Array(nv2 * 3), U = new Float32Array(nv2 * 2), G = new Uint16Array(nv2), I = new Uint32Array(nv2);
  for (let t = 0; t < nt; t++) {
    const fx = fn[t * 3], fy = fn[t * 3 + 1], fz = fn[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1;
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k], o = t * 3 + k; let x = 0, y = 0, z = 0;
      for (const q of fan.get(remap[v])) { const gx = fn[q * 3], gy = fn[q * 3 + 1], gz = fn[q * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1; if ((fx * gx + fy * gy + fz * gz) / (fl * gl) >= cosT) { x += gx; y += gy; z += gz; } }
      const l = Math.hypot(x, y, z) || 1;
      P[o * 3] = pos[v * 3]; P[o * 3 + 1] = pos[v * 3 + 1]; P[o * 3 + 2] = pos[v * 3 + 2]; N[o * 3] = x / l; N[o * 3 + 1] = y / l; N[o * 3 + 2] = z / l;
      U[o * 2] = m.uv[v * 2]; U[o * 2 + 1] = m.uv[v * 2 + 1]; G[o] = m.grp[v]; I[o] = o;
    }
  }
  m.pos = P; m.nor = N; m.uv = U; m.grp = G; m.idx = I; weld(m); return m;
}

// merge identical vertices (position, normal, uv, group)
export function weld(m, q = 1e5) {
  const { pos, nor, uv, grp, idx } = m, nv = pos.length / 3, map = new Map(), re = new Uint32Array(nv); let o = 0;
  const P = [], N = [], U = [], G = [];
  for (let v = 0; v < nv; v++) {
    const key = `${Math.round(pos[v * 3] * q)},${Math.round(pos[v * 3 + 1] * q)},${Math.round(pos[v * 3 + 2] * q)},${Math.round(nor[v * 3] * 500)},${Math.round(nor[v * 3 + 1] * 500)},${Math.round(nor[v * 3 + 2] * 500)},${Math.round(uv[v * 2] * 16384)},${Math.round(uv[v * 2 + 1] * 16384)},${grp[v]}`;
    let i = map.get(key);
    if (i === undefined) { i = o++; map.set(key, i); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); U.push(uv[v * 2], uv[v * 2 + 1]); G.push(grp[v]); }
    re[v] = i;
  }
  const I = new Uint32Array(idx.length); for (let k = 0; k < idx.length; k++) I[k] = re[idx[k]];
  m.pos = Float32Array.from(P); m.nor = Float32Array.from(N); m.uv = Float32Array.from(U); m.grp = Uint16Array.from(G); m.idx = I; dropDegenerate(m); return m;
}

// bring the texture coordinates of textured groups into [0,1] (whole islands shifted by integers); flags groups that really tile
export function normaliseUv(m) {
  const { pos, nor, uv, grp, idx, groups } = m, nt = idx.length / 3;
  for (const g of groups) { g.tile = false; g.uvb = [1e9, 1e9, -1e9, -1e9]; }
  let need = false; const sh = new Int32Array(nt * 2);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], g = groups[grp[a]]; if (g.kind !== 'tex') continue;
    const u0 = Math.min(uv[a * 2], uv[b * 2], uv[c * 2]), u1 = Math.max(uv[a * 2], uv[b * 2], uv[c * 2]), v0 = Math.min(uv[a * 2 + 1], uv[b * 2 + 1], uv[c * 2 + 1]), v1 = Math.max(uv[a * 2 + 1], uv[b * 2 + 1], uv[c * 2 + 1]);
    if (u1 - u0 > 1.002 || v1 - v0 > 1.002) g.tile = true;
    const su = Math.floor((u0 + u1) / 2), sv = Math.floor((v0 + v1) / 2);
    // an island that touches a tile edge exactly stays where it is
    sh[t * 2] = (u0 >= -1e-4 && u1 <= 1.0001) ? 0 : su; sh[t * 2 + 1] = (v0 >= -1e-4 && v1 <= 1.0001) ? 0 : sv;
    if (sh[t * 2] || sh[t * 2 + 1]) need = true;
  }
  if (need) {
    // un-index, shift per triangle, weld again
    const nv2 = idx.length, P = new Float32Array(nv2 * 3), N = new Float32Array(nv2 * 3), U = new Float32Array(nv2 * 2), G = new Uint16Array(nv2), I = new Uint32Array(nv2);
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k], o = t * 3 + k, g = groups[grp[v]], tl = g.kind === 'tex' && !g.tile;
      P.set(pos.subarray(v * 3, v * 3 + 3), o * 3); N.set(nor.subarray(v * 3, v * 3 + 3), o * 3); G[o] = grp[v]; I[o] = o;
      U[o * 2] = uv[v * 2] - (tl ? sh[t * 2] : 0); U[o * 2 + 1] = uv[v * 2 + 1] - (tl ? sh[t * 2 + 1] : 0);
    }
    m.pos = P; m.nor = N; m.uv = U; m.grp = G; m.idx = I; weld(m);
  }
  for (let v = 0; v < m.grp.length; v++) { const g = groups[m.grp[v]]; if (g.kind !== 'tex') continue; if (!g.tile) { m.uv[v * 2] = Math.min(1, Math.max(0, m.uv[v * 2])); m.uv[v * 2 + 1] = Math.min(1, Math.max(0, m.uv[v * 2 + 1])); } const b = g.uvb; b[0] = Math.min(b[0], m.uv[v * 2]); b[1] = Math.min(b[1], m.uv[v * 2 + 1]); b[2] = Math.max(b[2], m.uv[v * 2]); b[3] = Math.max(b[3], m.uv[v * 2 + 1]); }
  return m;
}

export function triCount(m) { return m.idx.length / 3; }
function compact(m) {
  const { idx } = m, nv = m.pos.length / 3, used = new Int32Array(nv).fill(-1); let o = 0;
  for (let k = 0; k < idx.length; k++) if (used[idx[k]] < 0) used[idx[k]] = o++;
  const P = new Float32Array(o * 3), N = new Float32Array(o * 3), U = new Float32Array(o * 2), G = new Uint16Array(o);
  for (let v = 0; v < nv; v++) { const i = used[v]; if (i < 0) continue; P.set(m.pos.subarray(v * 3, v * 3 + 3), i * 3); N.set(m.nor.subarray(v * 3, v * 3 + 3), i * 3); U.set(m.uv.subarray(v * 2, v * 2 + 2), i * 2); G[i] = m.grp[v]; }
  const I = new Uint32Array(idx.length); for (let k = 0; k < idx.length; k++) I[k] = used[idx[k]];
  return Object.assign({}, m, { pos: P, nor: N, uv: U, grp: G, idx: I });
}

// simplify to a triangle budget. Returns a new mesh (original vertices, new index buffer).
export function simplify(m, target, o = {}) {
  const nt = m.idx.length / 3; if (nt <= target * 1.03) return compact(m);
  // attributes: normal, uv and the material group (as two pseudo-random coordinates), so that collapses do not run across materials
  const nv = m.pos.length / 3, attr = new Float32Array(nv * 7);
  for (let v = 0; v < nv; v++) { const g = m.grp[v]; attr[v * 7] = m.nor[v * 3]; attr[v * 7 + 1] = m.nor[v * 3 + 1]; attr[v * 7 + 2] = m.nor[v * 3 + 2]; attr[v * 7 + 3] = m.uv[v * 2]; attr[v * 7 + 4] = m.uv[v * 2 + 1]; attr[v * 7 + 5] = (g * 0.618034) % 1; attr[v * 7 + 6] = (g * 0.754878) % 1; }
  const wn = o.wn ?? 0.6, wu = o.wu ?? 1.0, wg = o.wg ?? (m.groups.length > 1 ? 3 : 0), tgt = Math.max(3, Math.floor(target) * 3);
  let best = null;
  for (const [err, flags] of [[o.err ?? 0.02, o.flags || []], [0.06, ['Prune']], [0.15, ['Prune', 'Permissive']], [0.4, ['Prune', 'Permissive']]]) {
    const [idx, e] = MS.simplifyWithAttributes(m.idx, m.pos, 3, attr, 7, [wn, wn, wn, wu, wu, wg, wg], null, tgt, err, flags);
    best = { idx, e, err, flags };
    if (idx.length <= tgt * 1.12 || o.strict) break;
  }
  const r = compact(Object.assign({}, m, { idx: best.idx })); r.simpErr = best.e; r.simpPass = best.err; dropDegenerate(r);
  // triangles must not mix groups (texture cells)
  let mixed = 0; for (let k = 0; k < r.idx.length; k += 3) if (r.grp[r.idx[k]] !== r.grp[r.idx[k + 1]] || r.grp[r.idx[k]] !== r.grp[r.idx[k + 2]]) mixed++;
  r.mixed = mixed;
  if (mixed && r.groups.every(g => g.kind === 'surf')) {
    // flat-colour parts: give such a triangle to the group two of its corners agree on (else the first), on corners of its own
    const P = Array.from(r.pos), N = Array.from(r.nor), U = Array.from(r.uv), G = Array.from(r.grp), I = r.idx, dup = new Map();
    for (let k = 0; k < I.length; k += 3) {
      const a = G[I[k]], b = G[I[k + 1]], c = G[I[k + 2]]; if (a === b && b === c) continue;
      const g = b === c ? b : a;
      for (let j = 0; j < 3; j++) { const v = I[k + j]; if (G[v] === g) continue; const key = v * 4096 + g; let nv2 = dup.get(key);
        if (nv2 === undefined) { nv2 = G.length; dup.set(key, nv2); P.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); N.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); U.push(U[v * 2], U[v * 2 + 1]); G.push(g); }
        I[k + j] = nv2; }
    }
    r.pos = Float32Array.from(P); r.nor = Float32Array.from(N); r.uv = Float32Array.from(U); r.grp = Uint16Array.from(G); r.mixed = 0; r.unmixed = mixed;
  }
  return r;
}

// simplify, but materials marked keep (mats: { name: { keep: true } }) are reduced on their own and never pruned (panes, signs, small flat panels)
export function simplifyKeep(m, target, o = {}) {
  const kg = m.groups.map(g => !!(g.cfg && g.cfg.keep)); if (!kg.some(Boolean)) return simplify(m, target, o);
  const pick = want => { const I = []; for (let k = 0; k < m.idx.length; k += 3) if (kg[m.grp[m.idx[k]]] === want) I.push(m.idx[k], m.idx[k + 1], m.idx[k + 2]); return compact(Object.assign({}, m, { idx: Uint32Array.from(I) })); };
  const a = pick(true), ka = simplify(a, Math.max(4, o.keepTris ?? 64), { strict: true, err: o.keepErr ?? 0.01, wg: 0 });
  const kb = simplify(pick(false), Math.max(8, target - ka.idx.length / 3), o);
  const nb = kb.pos.length / 3, cat = (x, y, T) => { const r = new T(x.length + y.length); r.set(x); r.set(y, x.length); return r; };
  const I = new Uint32Array(kb.idx.length + ka.idx.length); I.set(kb.idx); for (let k = 0; k < ka.idx.length; k++) I[kb.idx.length + k] = ka.idx[k] + nb;
  return Object.assign({}, kb, { pos: cat(kb.pos, ka.pos, Float32Array), nor: cat(kb.nor, ka.nor, Float32Array), uv: cat(kb.uv, ka.uv, Float32Array), grp: cat(kb.grp, ka.grp, Uint16Array), idx: I, kept: ka.idx.length / 3 });
}

// add back faces to open (sheet-like) components of double sided groups
export function doubleSide(m) {
  const { pos, idx, grp, groups } = m, nt = idx.length / 3, remap = MS.generatePositionRemap(pos, 3);
  const want = groups.map(g => g.ds === true || (g.ds === 'auto' && g.mat.doubleSided));
  if (!want.some(Boolean)) return m;
  // union-find over welded positions, boundary edges per component
  const par = new Int32Array(pos.length / 3).map((_, i) => i), find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const edges = new Map();
  for (let t = 0; t < nt; t++) {
    const a = remap[idx[t * 3]], b = remap[idx[t * 3 + 1]], c = remap[idx[t * 3 + 2]];
    par[find(a)] = find(b); par[find(b)] = find(c);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * 4294967296 + q : q * 4294967296 + p; edges.set(k, (edges.get(k) || 0) + 1); }
  }
  const open = new Map(), tot = new Map();
  for (const [k, c] of edges) { const p = Math.floor(k / 4294967296), r = find(p); tot.set(r, (tot.get(r) || 0) + 1); if (c === 1) open.set(r, (open.get(r) || 0) + 1); }
  const add = [];
  for (let t = 0; t < nt; t++) {
    const gi = grp[idx[t * 3]]; if (!want[gi]) continue;
    const r = find(remap[idx[t * 3]]), force = groups[gi].ds === true;
    if (force || (open.get(r) || 0) > 0) add.push(t);
  }
  if (!add.length) return m;
  const nv = pos.length / 3, extra = new Map(); let o = nv;
  for (const t of add) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; if (!extra.has(v)) extra.set(v, o++); }
  const P = new Float32Array(o * 3), N = new Float32Array(o * 3), U = new Float32Array(o * 2), G = new Uint16Array(o), I = new Uint32Array(idx.length + add.length * 3);
  P.set(pos); N.set(m.nor); U.set(m.uv); G.set(grp); I.set(idx);
  for (const [v, i] of extra) { P.set(pos.subarray(v * 3, v * 3 + 3), i * 3); N[i * 3] = -m.nor[v * 3]; N[i * 3 + 1] = -m.nor[v * 3 + 1]; N[i * 3 + 2] = -m.nor[v * 3 + 2]; U.set(m.uv.subarray(v * 2, v * 2 + 2), i * 2); G[i] = grp[v]; }
  let w = idx.length; for (const t of add) { I[w++] = extra.get(idx[t * 3]); I[w++] = extra.get(idx[t * 3 + 2]); I[w++] = extra.get(idx[t * 3 + 1]); }
  return Object.assign({}, m, { pos: P, nor: N, uv: U, grp: G, idx: I, backs: add.length });
}

// 3D surface area per group (texel allocation weights)
export function groupAreas(m) {
  const { pos, idx, grp, groups } = m, A = new Float64Array(groups.length);
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    A[grp[idx[k]]] += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return A;
}

// sort triangles by group; returns { idx (sorted), counts per group }
export function sortByGroup(m) {
  const { idx, grp, groups } = m, buckets = groups.map(() => []);
  for (let k = 0; k < idx.length; k += 3) buckets[grp[idx[k]]].push(idx[k], idx[k + 1], idx[k + 2]);
  const I = new Uint32Array(idx.length), counts = []; let o = 0;
  for (const b of buckets) { I.set(b, o); o += b.length; counts.push(b.length / 3); }
  return { idx: I, counts };
}

// octahedral normal encoding to two signed bytes
export function octEncode(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s;
  if (z < 0) { const tu = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), tv = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = tu; v = tv; }
  return [Math.max(-127, Math.min(127, Math.round(u * 127))), Math.max(-127, Math.min(127, Math.round(v * 127)))];
}

// light shell of a part made of many small pieces: vertices are merged in a grid, group by group, whatever they belong to
export function simplifyLoose(m, target) {
  const out = [], all = m.idx.length / 3, L = new Uint8Array(m.pos.length / 3);
  for (let g = 0; g < m.groups.length; g++) { const I = []; for (let k = 0; k < m.idx.length; k += 3) if (m.grp[m.idx[k]] === g) I.push(m.idx[k], m.idx[k + 1], m.idx[k + 2]); if (!I.length) continue;
    let [r] = MS.simplifySloppy(Uint32Array.from(I), m.pos, 3, L, Math.max(12, Math.round(target * I.length / 3 / all)) * 3, 1); for (const v of r) out.push(v); }
  return compact(Object.assign({}, m, { idx: Uint32Array.from(out) }));
}
