// Instanced scenery: trees, bushes, rocks. One InstancedMesh per (geometry variant, map region) so regions cull,
// swap-remove for clearDecor. Geometry comes from models.js DECOR when present, else from small built-in fallbacks.
import * as THREE from 'three';
import { DSTRIDE, DECOR_TYPES } from './world-terrain.js';
import { PSTRIDE } from './world-features.js';
import { PROPS, PROP_META } from './world-props.js';

const VARIANTS = [3, 3, 3, 3, 3, 4];
const REGION = 80;

// ---- fallback geometry (only used when models.js has no DECOR entry)
function colored(geo, hex, surf) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
  const n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3), gl = new Float32Array(n), sf = new Float32Array(n).fill(surf);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1)); g.setAttribute('surf', new THREE.BufferAttribute(sf, 1));
  g.deleteAttribute('uv');
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry(), names = ['position', 'normal', 'color', 'glow', 'surf'], sizes = [3, 3, 3, 1, 1];
  names.forEach((nm, k) => { const a = new Float32Array(n * sizes[k]); let o = 0; for (const g of list) { a.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; } out.setAttribute(nm, new THREE.BufferAttribute(a, sizes[k])); });
  for (const g of list) g.dispose();
  return out;
}
function fallbackGeo(type, seed) {
  let s = (seed * 2654435761) >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const parts = [];
  const cone = (r, h, y, hex, seg = 7) => { const g = new THREE.ConeGeometry(r, h, seg, 1); g.translate(0, y + h / 2, 0); parts.push(colored(g, hex, 7)); };
  const trunk = (r, h, hex) => { const g = new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1); g.translate(0, h / 2, 0); parts.push(colored(g, hex, 8)); };
  const blob = (x, y, z, rx, ry, hex, surf = 7) => { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(rx, ry, rx); g.translate(x, y, z); parts.push(colored(g, hex, surf)); };
  if (type === 0) { const h = 2.9 + R(); trunk(0.14, h * 0.4, 0x5a4530); for (let i = 0; i < 3; i++) cone(1.05 - i * 0.28, h * 0.42, h * (0.24 + i * 0.22), 0x47783f); }
  else if (type === 1) { const h = 3.3 + R(); trunk(0.1, 0.5, 0x4a3a28); cone(0.48, h, 0.3, 0x3a6b3c, 8); }
  else if (type === 2) { trunk(0.2, 1.0, 0x6a5a44); for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); blob(Math.cos(a) * 0.6, 1.6 + R() * 0.3, Math.sin(a) * 0.6, 0.8, 0.55, 0x7a8a58); } }
  else if (type === 3) { const h = 3.2 + R(); trunk(0.16, h, 0x7a6444); for (let i = 0; i < 7; i++) { const a = i * 0.9, g = new THREE.ConeGeometry(0.28, 1.7, 4, 1); g.rotateZ(-1.15); g.translate(0.8, 0, 0); g.rotateY(a); g.translate(0, h, 0); parts.push(colored(g, 0x4c8a3a, 7)); } }
  else if (type === 4) { for (let i = 0; i < 3; i++) blob((R() - 0.5) * 0.9, 0.25, (R() - 0.5) * 0.9, 0.55 + R() * 0.3, 0.45 + R() * 0.2, 0x5f7a40); }
  else { const n = 1 + (R() * 2 | 0); for (let i = 0; i < n; i++) blob(i ? (R() - 0.5) * 1.6 : 0, 0.2, i ? (R() - 0.5) * 1.6 : 0, (i ? 0.5 : 0.9) + R() * 0.4, (i ? 0.35 : 0.6) + R() * 0.3, 0x9a8f7c, 2); }
  return merge(parts);
}

// Soften low-poly vegetation: leaves get normals blended towards an ellipsoid around the canopy (reads as one soft volume
// instead of facets), a dark-inside / bright-top gradient, and proper surface ids (7 foliage, 8 bark).
function softenFoliage(g) {
  const P = g.attributes.position, N = g.attributes.normal, Cc = g.attributes.color; if (!P || !N || !Cc) return g;
  const n = P.count, leaf = new Uint8Array(n); let cnt = 0, cx = 0, cy = 0, cz = 0, y0 = 1e9, y1 = -1e9, r2 = 0;
  for (let i = 0; i < n; i++) { const r = Cc.getX(i), gg = Cc.getY(i), b = Cc.getZ(i); if (gg > r * 1.04 && gg > b * 1.2) { leaf[i] = 1; cnt++; cx += P.getX(i); cy += P.getY(i); cz += P.getZ(i); const y = P.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  let sf = g.attributes.surf; if (!sf) { sf = new THREE.BufferAttribute(new Float32Array(n), 1); g.setAttribute('surf', sf); }
  if (!g.attributes.glow) g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
  if (!cnt) { for (let i = 0; i < n; i++) if (sf.getX(i) === 0) sf.setX(i, 8); return g; }
  cx /= cnt; cy /= cnt; cz /= cnt;
  for (let i = 0; i < n; i++) if (leaf[i]) { const dx = P.getX(i) - cx, dz = P.getZ(i) - cz; r2 = Math.max(r2, dx * dx + dz * dz); }
  const ey = Math.max(0.2, (y1 - y0) * 0.5), er = Math.max(0.2, Math.sqrt(r2)), yc = cy - ey * 0.25;
  for (let i = 0; i < n; i++) {
    if (!leaf[i]) { if (sf.getX(i) === 0) sf.setX(i, 8); continue; }
    sf.setX(i, 7);
    let dx = (P.getX(i) - cx) / (er * er), dy = (P.getY(i) - yc) / (ey * ey), dz = (P.getZ(i) - cz) / (er * er);
    const il = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= il; dy *= il; dz *= il;
    let nx = N.getX(i) * 0.4 + dx * 0.6, ny = N.getY(i) * 0.4 + dy * 0.6 + 0.12, nz = N.getZ(i) * 0.4 + dz * 0.6;
    const nl = 1 / (Math.hypot(nx, ny, nz) || 1); N.setXYZ(i, nx * nl, ny * nl, nz * nl);
    const t = (P.getY(i) - y0) / (y1 - y0 || 1), tri = (i / 3) | 0, k = (0.66 + 0.46 * t) * (0.93 + 0.14 * (((tri * 2654435761) >>> 0) / 4294967296));
    Cc.setXYZ(i, Cc.getX(i) * k, Cc.getY(i) * k, Cc.getZ(i) * k);
  }
  N.needsUpdate = true; Cc.needsUpdate = true; sf.needsUpdate = true;
  return g;
}

export function createDecor(T, tier, mats, look, LIB) {
  const group = new THREE.Group(); group.name = 'world-decor';
  const geos = [], meshes = [];
  // geometry variants
  const geoOf = DECOR_TYPES.map((name, t) => {
    const list = [];
    for (let v = 0; v < VARIANTS[t]; v++) {
      let g = null;
      try { if (LIB && typeof LIB[name] === 'function') g = LIB[name](T.seed * 31 + t * 7 + v * 13 + 5); } catch (e) { g = null; }
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.color) g = fallbackGeo(t, T.seed + t * 7 + v);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (t < 5) softenFoliage(g);
      geos.push(g); list.push(g);
    }
    return list;
  });
  const tintOf = [look.treeTint, look.treeTint, look.treeTint, look.treeTint, look.bushTint, look.rockTint];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const regOf = (v) => Math.max(-1, Math.min(3, Math.floor(v / REGION)));
  let total = 0, tris = 0;
  for (let t = 0; t < DECOR_TYPES.length; t++) {
    const a = T.decor[t], n = a.length / DSTRIDE; if (!n) continue;
    const buckets = new Map();
    for (let i = 0; i < n; i++) {
      const o = i * DSTRIDE; if (a[o + 8] > tier.decor) continue;
      const v = ((i * 7 + Math.abs(a[o] * 3.1 | 0)) >>> 0) % VARIANTS[t];
      const key = v * 100 + (regOf(a[o + 2]) + 1) * 5 + regOf(a[o]) + 1;
      let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(i);
    }
    for (const [key, list] of buckets) {
      const v = (key / 100) | 0, geo = geoOf[t][v], rock = t === 5;
      const mesh = new THREE.InstancedMesh(geo, rock ? mats.rock : mats.decor, list.length);
      mesh.name = 'decor-' + DECOR_TYPES[t];
      const ix = new Float32Array(list.length), iz = new Float32Array(list.length), ifl = new Uint8Array(list.length);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
      list.forEach((i, k) => {
        const o = i * DSTRIDE, x = a[o], y = a[o + 1], z = a[o + 2], s = a[o + 3], yaw = a[o + 4];
        if (rock) { e.set((a[o + 5] - 1) * 1.2, yaw, (a[o + 6] - 1) * 1.2); sc.set(s * (0.85 + 0.4 * ((i * 13) % 7) / 7), s * (0.7 + 0.4 * ((i * 5) % 9) / 9), s); p.set(x, y - 0.08 * s, z); }
        else { e.set(0, yaw, 0); sc.set(s, s * (0.92 + 0.16 * ((i * 11) % 5) / 5), s); p.set(x, y - 0.06, z); }
        q.setFromEuler(e); m4.compose(p, q, sc); mesh.setMatrixAt(k, m4);
        const tn = tintOf[t]; col.setRGB(a[o + 5] * tn[0], a[o + 6] * tn[1], a[o + 7] * tn[2]); mesh.setColorAt(k, col);
        ix[k] = x; iz[k] = z; ifl[k] = a[o + 9];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      const big = t < 4 || rock;
      mesh.castShadow = tier.decorShadow && (t < 4 || (rock && tier.rockShadow)); mesh.receiveShadow = true;
      if (!rock && mats.depthWind) mesh.customDepthMaterial = mats.depthWind;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0 + 8, z1 - z0) / 2 + 4);
      mesh.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - 3, y0 - 1, z0 - 3), new THREE.Vector3(x1 + 3, y1 + 7, z1 + 3));
      mesh.matrixAutoUpdate = false; mesh.userData.w = { ix, iz, ifl, big };
      group.add(mesh); meshes.push(mesh); total += list.length; tris += list.length * geo.attributes.position.count / 3;
    }
  }

  // ---- props (world-props.js models placed by world-features.js): one InstancedMesh per (model variant, 120 u region)
  let propCount = 0, propTris = 0;
  const regP = (v) => Math.max(-1, Math.min(2, Math.floor(v / 120)));
  const lushRef = [0.37, 0.43, 0.15];
  for (const name in (T.props || {})) {
    const a = T.props[name], meta = PROP_META[name], n = a.length / PSTRIDE; if (!n || !meta || !PROPS[name]) continue;
    if (meta.minTier && tier.decor < meta.minTier) continue;
    const nv = meta.v || 1, list = [];
    for (let v = 0; v < nv; v++) { const g = PROPS[name](T.seed * 17 + v * 13 + 3); geos.push(g); list.push(g); }
    const buckets = new Map();
    for (let i = 0; i < n; i++) { const o = i * PSTRIDE; if (a[o + 11] > tier.decor) continue; const v = ((i * 5 + Math.abs(a[o] * 2.3 | 0)) >>> 0) % nv, key = v * 100 + (regP(a[o + 2]) + 1) * 5 + regP(a[o]) + 1; let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(i); }
    const mat = meta.wind ? mats.decor : meta.hug ? mats.prophug : mats.prop;
    for (const [key, items] of buckets) {
      const geo = list[(key / 100) | 0], gr = geo.boundingSphere.radius + geo.boundingSphere.center.length();
      const mesh = new THREE.InstancedMesh(geo, mat, items.length); mesh.name = 'prop-' + name;
      const ix = new Float32Array(items.length), iz = new Float32Array(items.length), ifl = new Uint8Array(items.length), ibr = new Float32Array(items.length);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, rad = 0;
      items.forEach((i, k) => {
        const o = i * PSTRIDE, x = a[o], y = a[o + 1], z = a[o + 2], yaw = a[o + 3], sx = a[o + 4], sy = a[o + 5], sz = a[o + 6];
        if (meta.span) { const c = Math.cos(yaw), sn = Math.sin(yaw); m4.set(c * sx, 0, sn * sz, x, a[o + 7], sy, 0, y, -sn * sx, 0, c * sz, z, 0, 0, 0, 1); rad = Math.max(rad, sx + 10); }
        else { e.set(a[o + 7], yaw, 0, 'YXZ'); q.setFromEuler(e); p.set(x, y, z); sc.set(sx, sy, sz); m4.compose(p, q, sc); rad = Math.max(rad, gr * Math.max(sx, sy, sz)); }
        mesh.setMatrixAt(k, m4);
        if (meta.wind) { const vg = a[o + 8], br = a[o + 9]; col.setRGB((look.dry[0] + (look.lush[0] - look.dry[0]) * vg) / lushRef[0] * br, (look.dry[1] + (look.lush[1] - look.dry[1]) * vg) / lushRef[1] * br, (look.dry[2] + (look.lush[2] - look.dry[2]) * vg) / lushRef[2] * br); }
        else col.setRGB(a[o + 8], a[o + 9], a[o + 10]);
        mesh.setColorAt(k, col);
        ix[k] = x; iz[k] = z; ibr[k] = a[o + 12]; ifl[k] = a[o + 12] > 0 ? 1 : 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
      });
      e.set(0, 0, 0, 'XYZ');
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = !!(tier.decorShadow && meta.shadow); mesh.receiveShadow = true;
      if (meta.hug && mats.depthHug) mesh.customDepthMaterial = mats.depthHug;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + rad + 1);
      mesh.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - rad, y0 - rad, z0 - rad), new THREE.Vector3(x1 + rad, y1 + rad, z1 + rad));
      mesh.matrixAutoUpdate = false; mesh.userData.w = { ix, iz, ifl, ibr, big: false };
      group.add(mesh); meshes.push(mesh); propCount += items.length; propTris += items.length * geo.attributes.position.count / 3;
    }
  }

  const tmpA = new THREE.Matrix4(), tmpC = new THREE.Color();
  // remove instances within r of (x,z); blockers (flag 1) only inside rBlock. Returns removed blocker cells via callback.
  function clear(x, z, r, rBlock, onBlocker) {
    const r2 = r * r, rb2 = rBlock * rBlock; let removed = 0;
    for (const mesh of meshes) {
      const s = mesh.boundingSphere; if (Math.hypot(s.center.x - x, s.center.z - z) > s.radius + r) continue;
      const w = mesh.userData.w; let n = mesh.count, ch = false;
      for (let i = n - 1; i >= 0; i--) {
        const dx = w.ix[i] - x, dz = w.iz[i] - z, d2 = dx * dx + dz * dz;
        if (d2 > r2 || (w.ifl[i] && d2 > rb2)) continue;
        if (w.ifl[i] && onBlocker) onBlocker(w.ix[i], w.iz[i], w.ibr ? w.ibr[i] : 0);
        n--; removed++; ch = true;
        if (i !== n) { mesh.getMatrixAt(n, tmpA); mesh.setMatrixAt(i, tmpA); mesh.getColorAt(n, tmpC); mesh.setColorAt(i, tmpC); w.ix[i] = w.ix[n]; w.iz[i] = w.iz[n]; w.ifl[i] = w.ifl[n]; if (w.ibr) w.ibr[i] = w.ibr[n]; }
      }
      if (ch) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.visible = n > 0; }
    }
    return removed;
  }
  return { group, meshes, total, tris, propCount, propTris, clear, dispose() { for (const g of geos) g.dispose(); for (const m of meshes) m.dispose(); } };
}
