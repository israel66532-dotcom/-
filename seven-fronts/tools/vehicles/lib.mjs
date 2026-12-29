// Shared pipeline helpers: load + flatten GLB, components, transforms, debug GLB export.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
export { MeshoptSimplifier, MeshoptEncoder };

// ---- tiny matrix helpers (column-major 4x4 like glTF) ----
export function mul(a, b) { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
export function trs(t, q, s) { const [x, y, z, w] = q, [sx, sy, sz] = s; const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2; return Float64Array.from([(1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0, (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0, (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0, t[0], t[1], t[2], 1]); }
export const IDENT = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return Float64Array.from([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); }
export function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return Float64Array.from([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }
export function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return Float64Array.from([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
export function scaleM(x, y = x, z = x) { return Float64Array.from([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]); }
export function transM(x, y, z) { return Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
function normalMat(m) { // inverse transpose of upper 3x3
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, D = -(b * i - c * h), E = a * i - c * g, F = -(a * h - b * g), G = b * f - c * e, H = -(a * f - c * d), I = a * e - b * d;
  const det = a * A + b * B + c * C || 1; return [A / det, B / det, C / det, D / det, E / det, F / det, G / det, H / det, I / det]; // rows of inverse-transpose
}

/** Flatten a GLB into one triangle soup.
 * returns { pos Float32(nv*3), nrm Float32(nv*3), uv Float32(nv*2), idx Uint32(nt*3), triMat Uint16(nt), triSrc Uint16(nt), mats:[{name, base:[r,g,b,a], rough, metal, bc, nr, mr, oc, em, alpha, ext}], srcs:[names], textures:[{mime,image}], skin? }
 */
export async function loadSoup(file, opts = {}) {
  const doc = await io.read(file), root = doc.getRoot();
  const texList = root.listTextures(), matList = root.listMaterials();
  const ti = t => (t ? texList.indexOf(t) : -1);
  const mats = matList.map(m => { const sg = m.getExtension('KHR_materials_pbrSpecularGlossiness'); return { name: m.getName(), base: sg ? sg.getDiffuseFactor() : m.getBaseColorFactor(), rough: sg ? 1 - sg.getGlossinessFactor() : m.getRoughnessFactor(), metal: sg ? 0 : m.getMetallicFactor(), bc: ti(sg ? sg.getDiffuseTexture() : m.getBaseColorTexture()), nr: ti(m.getNormalTexture()), mr: ti(m.getMetallicRoughnessTexture()), oc: ti(m.getOcclusionTexture()), em: ti(m.getEmissiveTexture()), emf: m.getEmissiveFactor(), alpha: m.getAlphaMode(), ds: m.getDoubleSided(), sg: !!sg, specTex: sg ? ti(sg.getSpecularGlossinessTexture()) : -1 }; });
  mats.push({ name: '(none)', base: [0.6, 0.6, 0.6, 1], rough: 0.8, metal: 0, bc: -1, nr: -1, mr: -1, oc: -1, em: -1, alpha: 'OPAQUE' });
  const P = [], N = [], T = [], I = [], TM = [], TS = [], srcs = [], JW = [], JI = []; let nv = 0; const skins = root.listSkins();
  const visit = (node, parentM, path) => {
    const m = mul(parentM, trs(node.getTranslation(), node.getRotation(), node.getScale())), name = path + '/' + node.getName(), mesh = node.getMesh();
    if (mesh) {
      const skin = node.getSkin(); const M = skin && opts.keepSkin ? IDENT : m; // skinned meshes: vertices stay in mesh space (bind pose), node transform is ignored per glTF
      const nm = normalMat(M), det = M[0] * (M[5] * M[10] - M[9] * M[6]) - M[4] * (M[1] * M[10] - M[9] * M[2]) + M[8] * (M[1] * M[6] - M[5] * M[2]);
      let si = srcs.indexOf(name); if (si < 0) { si = srcs.length; srcs.push(name); }
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) continue;
        const pa = prim.getAttribute('POSITION'), na = prim.getAttribute('NORMAL'), ua = prim.getAttribute('TEXCOORD_0'), ia = prim.getIndices(), n = pa.getCount();
        const ja = prim.getAttribute('JOINTS_0'), wa = prim.getAttribute('WEIGHTS_0');
        const p = pa.getArray(), nn = na ? na.getArray() : null, uu = ua ? ua.getArray() : null; const pn = pa.getNormalized(), un = ua ? ua.getNormalized() : false;
        const el = [0, 0, 0];
        for (let i = 0; i < n; i++) {
          pa.getElement(i, el); const x = el[0], y = el[1], z = el[2];
          P.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
          if (na) { na.getElement(i, el); let a = nm[0] * el[0] + nm[1] * el[1] + nm[2] * el[2], b = nm[3] * el[0] + nm[4] * el[1] + nm[5] * el[2], c = nm[6] * el[0] + nm[7] * el[1] + nm[8] * el[2]; const l = Math.hypot(a, b, c) || 1; N.push(a / l, b / l, c / l); } else N.push(0, 0, 0);
          if (ua) { const e2 = [0, 0]; ua.getElement(i, e2); T.push(e2[0], e2[1]); } else T.push(0, 0);
          if (opts.keepSkin) { if (ja && wa) { const j = [0, 0, 0, 0], w = [0, 0, 0, 0]; ja.getElement(i, j); wa.getElement(i, w); const sIdx = skins.indexOf(skin); JI.push(j[0], j[1], j[2], j[3]); JW.push(w[0], w[1], w[2], w[3]); } else { JI.push(0, 0, 0, 0); JW.push(0, 0, 0, 0); } }
        }
        const mi = prim.getMaterial() ? matList.indexOf(prim.getMaterial()) : mats.length - 1;
        const cnt = ia ? ia.getCount() : n, flip = det < 0;
        for (let i = 0; i + 2 < cnt; i += 3) { const a = (ia ? ia.getScalar(i) : i) + nv, b = (ia ? ia.getScalar(i + 1) : i + 1) + nv, c = (ia ? ia.getScalar(i + 2) : i + 2) + nv; if (flip) I.push(a, c, b); else I.push(a, b, c); TM.push(mi); TS.push(si); }
        nv += n;
      }
    }
    for (const c of node.listChildren()) visit(c, m, name);
  };
  for (const s of root.listScenes()) for (const n of s.listChildren()) visit(n, IDENT, '');
  const soup = { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: Uint32Array.from(I), triMat: Uint16Array.from(TM), triSrc: Uint16Array.from(TS), mats, srcs, textures: texList.map(t => ({ mime: t.getMimeType(), image: t.getImage(), size: t.getSize() })), doc };
  if (opts.keepSkin) { soup.ji = Uint16Array.from(JI); soup.jw = Float32Array.from(JW); }
  fixNormals(soup);
  return soup;
}
// fill in missing (zero) normals with face normals
export function fixNormals(s) {
  const { pos, nrm, idx } = s; let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (nrm[a * 3] || nrm[a * 3 + 1] || nrm[a * 3 + 2]) continue; bad++;
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const v of [a, b, c]) { nrm[v * 3] = nx; nrm[v * 3 + 1] = ny; nrm[v * 3 + 2] = nz; }
  }
  return bad;
}
export function bounds(pos, idx, triSel) {
  const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30];
  const add = v => { for (let k = 0; k < 3; k++) { const x = pos[v * 3 + k]; if (x < mn[k]) mn[k] = x; if (x > mx[k]) mx[k] = x; } };
  if (!idx) { for (let v = 0; v < pos.length / 3; v++) add(v); } else if (!triSel) { for (let i = 0; i < idx.length; i++) add(idx[i]); } else for (const t of triSel) { add(idx[t * 3]); add(idx[t * 3 + 1]); add(idx[t * 3 + 2]); }
  return { min: mn, max: mx, size: mx.map((v, k) => v - mn[k]), ctr: mx.map((v, k) => (v + mn[k]) / 2) };
}
// apply a 4x4 to all vertices (positions + normals) of the soup, optionally only those flagged in vsel (Uint8 per vertex)
export function applyM(s, M, vsel) {
  const nm = normalMat(M), { pos, nrm } = s;
  for (let v = 0; v < pos.length / 3; v++) {
    if (vsel && !vsel[v]) continue;
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    pos[v * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[v * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[v * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    const a = nrm[v * 3], b = nrm[v * 3 + 1], c = nrm[v * 3 + 2]; let nx = nm[0] * a + nm[1] * b + nm[2] * c, ny = nm[3] * a + nm[4] * b + nm[5] * c, nz = nm[6] * a + nm[7] * b + nm[8] * c; const l = Math.hypot(nx, ny, nz) || 1;
    nrm[v * 3] = nx / l; nrm[v * 3 + 1] = ny / l; nrm[v * 3 + 2] = nz / l;
  }
  const det = M[0] * (M[5] * M[10] - M[9] * M[6]) - M[4] * (M[1] * M[10] - M[9] * M[2]) + M[8] * (M[1] * M[6] - M[5] * M[2]);
  if (det < 0 && !vsel) { const idx = s.idx; for (let t = 0; t < idx.length; t += 3) { const b = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = b; } }
}
// weld by position -> Uint32 remap (vertex -> welded id), used for connectivity only
export function weldIds(pos, eps) {
  const n = pos.length / 3, id = new Uint32Array(n), map = new Map(); let k = 0; const inv = 1 / eps;
  for (let v = 0; v < n; v++) { const key = Math.round(pos[v * 3] * inv) + '_' + Math.round(pos[v * 3 + 1] * inv) + '_' + Math.round(pos[v * 3 + 2] * inv); let w = map.get(key); if (w === undefined) { w = k++; map.set(key, w); } id[v] = w; }
  return { id, count: k };
}
// connected components over welded vertices. returns { comp: Int32(nt) component id per triangle, list: [{tris:[...], min,max,ctr,size, area}] }
export function components(s, eps) {
  const { pos, idx } = s, nt = idx.length / 3, b = bounds(pos, idx); eps = eps || Math.max(...b.size) * 2e-5;
  const { id, count } = weldIds(pos, eps), parent = new Uint32Array(count); for (let i = 0; i < count; i++) parent[i] = i;
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < nt; t++) { const a = find(id[idx[t * 3]]), b2 = find(id[idx[t * 3 + 1]]), c = find(id[idx[t * 3 + 2]]); if (a !== b2) parent[b2] = a; const a2 = find(a), c2 = find(c); if (a2 !== c2) parent[c2] = a2; }
  const comp = new Int32Array(nt), ids = new Map(), list = [];
  for (let t = 0; t < nt; t++) { const r = find(id[idx[t * 3]]); let ci = ids.get(r); if (ci === undefined) { ci = list.length; ids.set(r, ci); list.push({ tris: [] }); } comp[t] = ci; list[ci].tris.push(t); }
  for (const c of list) { const bb = bounds(pos, idx, c.tris); Object.assign(c, bb); let area = 0, cx = 0, cy = 0, cz = 0; for (const t of c.tris) { const a = idx[t * 3] * 3, b3 = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3; const ux = pos[b3] - pos[a], uy = pos[b3 + 1] - pos[a + 1], uz = pos[b3 + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2]; const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; area += ar; cx += ar * (pos[a] + pos[b3] + pos[d]) / 3; cy += ar * (pos[a + 1] + pos[b3 + 1] + pos[d + 1]) / 3; cz += ar * (pos[a + 2] + pos[b3 + 2] + pos[d + 2]) / 3; } c.area = area; c.cen = area > 0 ? [cx / area, cy / area, cz / area] : c.ctr.slice(); }
  return { comp, list };
}
// extract a sub-soup from selected triangles (array of tri indices); compacts vertices
export function subSoup(s, tris) {
  const { pos, nrm, uv, idx } = s, map = new Int32Array(pos.length / 3).fill(-1), P = [], N = [], T = [], I = new Uint32Array(tris.length * 3), TM = new Uint16Array(tris.length), TS = new Uint16Array(tris.length); let nv = 0; const JI = [], JW = [];
  tris.forEach((t, k) => { for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; let w = map[v]; if (w < 0) { w = map[v] = nv++; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); T.push(uv[v * 2], uv[v * 2 + 1]); if (s.ji) { JI.push(s.ji[v * 4], s.ji[v * 4 + 1], s.ji[v * 4 + 2], s.ji[v * 4 + 3]); JW.push(s.jw[v * 4], s.jw[v * 4 + 1], s.jw[v * 4 + 2], s.jw[v * 4 + 3]); } } I[k * 3 + j] = w; } TM[k] = s.triMat[t]; TS[k] = s.triSrc[t]; });
  const o = { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: I, triMat: TM, triSrc: TS, mats: s.mats, srcs: s.srcs, textures: s.textures };
  if (s.ji) { o.ji = Uint16Array.from(JI); o.jw = Float32Array.from(JW); }
  return o;
}
export function mergeSoups(list) {
  const nv = list.reduce((a, s) => a + s.pos.length / 3, 0), nt = list.reduce((a, s) => a + s.idx.length / 3, 0);
  const o = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), idx: new Uint32Array(nt * 3), triMat: new Uint16Array(nt), triSrc: new Uint16Array(nt), mats: list[0].mats, srcs: list[0].srcs, textures: list[0].textures }; let v0 = 0, t0 = 0;
  for (const s of list) { o.pos.set(s.pos, v0 * 3); o.nrm.set(s.nrm, v0 * 3); o.uv.set(s.uv, v0 * 2); for (let i = 0; i < s.idx.length; i++) o.idx[t0 * 3 + i] = s.idx[i] + v0; o.triMat.set(s.triMat, t0); o.triSrc.set(s.triSrc, t0); v0 += s.pos.length / 3; t0 += s.idx.length / 3; }
  return o;
}
/** Debug GLB: parts = [{ name, soup | {pos,nrm,uv,idx}, color:[r,g,b] , tex?: Buffer(png/jpg/webp albedo) }] */
export async function writeDebugGLB(file, parts) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('s');
  for (const p of parts) {
    const s = p.soup; if (!s.idx.length) continue;
    const mat = doc.createMaterial(p.name).setBaseColorFactor([...(p.color || [1, 1, 1]), 1]).setRoughnessFactor(p.rough ?? 0.8).setMetallicFactor(0).setDoubleSided(true);
    if (p.tex) mat.setBaseColorTexture(doc.createTexture(p.name + '_a').setImage(p.tex).setMimeType(p.mime || 'image/png'));
    if (p.ntex) mat.setNormalTexture(doc.createTexture(p.name + '_n').setImage(p.ntex).setMimeType(p.mime || 'image/png'));
    if (p.otex) { const t = doc.createTexture(p.name + '_o').setImage(p.otex).setMimeType(p.mime || 'image/png'); mat.setMetallicRoughnessTexture(t).setOcclusionTexture(t).setRoughnessFactor(1).setMetallicFactor(1); }
    const prim = doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(s.idx)).setBuffer(buf)).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(s.pos)).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(s.nrm)).setBuffer(buf));
    if (s.uv) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(Float32Array.from(s.uv)).setBuffer(buf));
    const node = doc.createNode(p.name).setMesh(doc.createMesh(p.name).addPrimitive(prim)); if (p.at) node.setTranslation(p.at); scene.addChild(node);
  }
  await io.write(file, doc);
}
