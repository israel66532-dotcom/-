// Seven Fronts — draws the scenery props placed by world-features.js (T.props, stride PSTRIDE).
// Library models (props-lib.js): one pooled InstancedMesh per variant and detail level for the whole map. The instances live in cells of
// 40 u; when the camera moves, visible cells are written into the pools at the detail their size on screen deserves, and what would cover
// only a pixel or two is left out. Generated models keep one static InstancedMesh per 120 u region.
import * as THREE from 'three';
import { PROPS, PROP_META, PSTRIDE } from './world-props.js';
import { MAP } from './world-terrain.js';
import { hasLib, libVariants, LIB_META, extStore } from './props-lib.js';

const CELL = 40, MARGIN = 14;                  // MARGIN: what stands just outside the picture still throws its shadow into it
/** ctx = { group, meshes, geos } of world-decor.js: static meshes go there and share its clear() */
export function createProps(T, tier, mats, look, ctx) {
  const { group, meshes, geos } = ctx, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let propCount = 0, propTris = 0;
  const make = mats.prop.userData.wMake, own = [], bound = [], sets = [], cells = new Map();
  const bias = tier.decor >= 1 ? 1 : tier.decor >= 0.7 ? 0.75 : 0.55;
  const low = tier.decor < 0.4, K0 = low ? 0.006 : 0.0028, K1 = low ? 0.022 : 0.014, K2 = low ? 0.06 : 0.04, FAR = low ? 190 : 1e9, small = [];      // smallest size on screen that is drawn, sizes of the detail steps, reach of the generated small things
  let dirty = true;
  const mat = new Map();
  // one material per picture set: the vehicle store, the scenery parts ('prp') or the buildings kit ('bld', the ordinary prop material)
  const matOf = (vr, hug) => {
    if (!vr.tex && vr.set === 'bld') return hug ? mats.prophug : mats.prop;
    const key = vr.tex || (hug ? '#hug' : '#prop'); let m = mat.get(key); if (m) return m;
    if (vr.tex) { const t = extStore().textures(vr.tex); m = make({ map: t.map, normalMap: t.normalMap || undefined, ormMap: t.ormMap || undefined }); if (t.bind) { t.bind(m); bound.push([t, m]); } }
    else m = make({ set: 'prp' }, hug ? 'prophug' : 'prop');
    m.name = 'prop-' + key; own.push(m); mat.set(key, m); return m;
  };
  let grass = null; const grassMat = () => { if (!grass) { grass = make({ set: 'prp', wind: 1 }, 'prop'); grass.name = 'prop-grass'; own.push(grass); } return grass; };
  function addLib(name) {
    if (name === 'folk') return;      // the people of the beach and the promenade walk and run: src/life-town.js
    const a = T.props[name], n = a.length / PSTRIDE; if (!n) return;
    const meta = Object.assign({}, PROP_META[name], LIB_META[name]), vars = libVariants(name), nv = vars.length, count = new Uint32Array(nv), items = [];
    for (let i = 0; i < n; i++) { const o = i * PSTRIDE; if (a[o + 11] > tier.decor) continue; const v = ((i * 5 + Math.abs(a[o] * 2.3 | 0)) >>> 0) % nv; items.push(i, v); count[v]++; }
    const pools = vars.map((vr, v) => vr.geo.map((g, l) => {
      geos.push(g); if (!count[v]) return null;
      const mesh = new THREE.InstancedMesh(g, matOf(vr, meta.hug), count[v]); mesh.name = 'prop-' + name + '-' + v + '-' + l; mesh.count = 0; mesh.visible = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count[v] * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = !!(tier.decorShadow && meta.shadow); mesh.receiveShadow = true; if (meta.hug && !vr.tex && mats.depthHug) mesh.customDepthMaterial = mats.depthHug;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; group.add(mesh); return { mesh, n: 0, was: 0, tiny: mesh.castShadow && vr.geo[0].boundingSphere.radius < 2.1 };
    }));
    const si = sets.length, rad = vars.map((vr) => vr.geo[0].boundingSphere.radius + vr.geo[0].boundingSphere.center.length() * 0.5);
    sets.push({ name, pools, folk: name === 'folk', f: low && meta.coarse || 1 });
    for (let k = 0; k < items.length; k += 2) {
      const o = items[k] * PSTRIDE, v = items[k + 1], x = a[o], y = a[o + 1], z = a[o + 2];
      e.set(a[o + 7], a[o + 3], 0, 'YXZ'); q.setFromEuler(e); m4.compose(p.set(x, y, z), q, sc.set(a[o + 4], a[o + 5], a[o + 6]));
      const key = Math.floor(z / CELL) * 4096 + Math.floor(x / CELL); let c = cells.get(key);
      if (!c) cells.set(key, c = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, y0: y, y1: y, r: 0, list: [] });
      const r = rad[v] * Math.max(a[o + 4], a[o + 5], a[o + 6]); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); c.r = Math.max(c.r, r);
      c.list.push({ s: si, v, w: (k * 0.309017) % 1, x, y, z, r, m: m4.toArray(new Float32Array(16)), c: [a[o + 8], a[o + 9], a[o + 10]], br: a[o + 12] });
      propCount++; propTris += vars[v].geo[2].index ? vars[v].geo[2].index.count / 3 : vars[v].geo[2].attributes.position.count / 3;
    }
    e.set(0, 0, 0, 'XYZ');
  }

  // ---- generated models (world-props.js): grass and reeds, and every name without a library model: one InstancedMesh per (model variant, 120 u region)
    const regP = (v) => Math.max(-1, Math.min(Math.ceil(MAP / 120), Math.floor(v / 120)));
  const lushRef = [0.37, 0.43, 0.15];
  for (const name in (T.props || {})) {
    const meta = PROP_META[name], lib = hasLib(name); if (lib && !(meta && meta.wind)) { addLib(name); continue; }
    const a = T.props[name], n = a.length / PSTRIDE; if (!n || !meta || !PROPS[name]) continue;
    if (meta.minTier && tier.decor < meta.minTier) continue;
    const list = lib ? libVariants(name).map((vr) => { for (const g of vr.geo) geos.push(g); return vr.geo[0]; }) : [], nv = lib ? list.length : meta.v || 1;
    for (let v = 0; v < nv && !lib; v++) { const g = PROPS[name](T.seed * 17 + v * 13 + 3); geos.push(g); list.push(g); }
    const buckets = new Map();
    for (let i = 0; i < n; i++) { const o = i * PSTRIDE; if (a[o + 11] > tier.decor) continue; const v = ((i * 5 + Math.abs(a[o] * 2.3 | 0)) >>> 0) % nv, key = v * 256 + (regP(a[o + 2]) + 1) * 16 + regP(a[o]) + 1; let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(i); }
    const mat = lib ? grassMat() : meta.wind ? mats.decor : meta.hug ? mats.prophug : mats.prop;
    for (const [key, items] of buckets) {
      const geo = list[(key / 256) | 0], gr = geo.boundingSphere.radius + geo.boundingSphere.center.length();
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
      if (low && rad < 9) small.push(mesh); group.add(mesh); meshes.push(mesh); propCount += items.length; propTris += items.length * (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
  }


  /** further models in the same cells and levels: geo = [near, far], list = [{ x, y, z, m: Matrix4 array, c: [r, g, b], s }] */
  function addModels(name, geo, mat, list, coarse = 1) {
    const g = [geo[0], geo[0], geo[1] || geo[0]], b = geo[0].boundingSphere || (geo[0].computeBoundingSphere(), geo[0].boundingSphere), rad = b.radius + b.center.length() * 0.5, si = sets.length;
    const mk = (x, l) => { const mesh = new THREE.InstancedMesh(x, mat, list.length); mesh.name = name + '-0-' + l; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage); mesh.castShadow = tier.decorShadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; group.add(mesh); return { mesh, n: 0, was: 0 }; };
    const near = mk(g[0], 0), far = geo[1] ? mk(g[2], 2) : near; sets.push({ name, pools: [[near, near, far]], f: low ? coarse : 1 });
    for (const it of list) { const key = Math.floor(it.z / CELL) * 4096 + Math.floor(it.x / CELL), r = rad * it.s; let c = cells.get(key); if (!c) cells.set(key, c = { x: (Math.floor(it.x / CELL) + 0.5) * CELL, z: (Math.floor(it.z / CELL) + 0.5) * CELL, y0: it.y, y1: it.y, r: 0, list: [] }); c.y0 = Math.min(c.y0, it.y); c.y1 = Math.max(c.y1, it.y); c.r = Math.max(c.r, r); c.list.push({ s: si, v: 0, x: it.x, y: it.y, z: it.z, r, m: it.m, c: it.c, br: 0 }); }
    dirty = true;
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), last = new Float32Array(16).fill(NaN);
  // the part of the people that is out: nobody lies on the beach at night, and it empties when the alert sounds
  let crowd = 1;
  function people(k) { if (k === crowd || (Math.abs(k - crowd) < 0.04 && k > 0 && k < 1)) return; crowd = k; dirty = true; }
  function update(camera) {
    if (!sets.length || !camera) return;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let moved = dirty; for (let i = 0; i < 16 && !moved; i++) if (!(Math.abs(pm.elements[i] - last[i]) < 1e-3)) moved = true;
    if (!moved) return;
    dirty = false; last.set(pm.elements); fr.setFromProjectionMatrix(pm);
    const cx = camera.matrixWorld.elements[12], cy = camera.matrixWorld.elements[13], cz = camera.matrixWorld.elements[14];
    // apparent size: radius over distance, for the field of view of the picture
    const zoom = camera.projectionMatrix.elements[5] / 2.4 * bias;
    for (const m of small) { const c = m.boundingSphere, d = Math.hypot(c.center.x - cx, c.center.y - cy, c.center.z - cz) - c.radius; m.visible = m.count > 0 && d < FAR; }
    for (const s of sets) for (const v of s.pools) for (const l of v) if (l) l.n = 0;
    for (const c of cells.values()) {
      if (!c.list.length) continue;
      sp.center.set(c.x, (c.y0 + c.y1) / 2, c.z); sp.radius = CELL * 0.71 + (c.y1 - c.y0) / 2 + c.r + MARGIN; if (!fr.intersectsSphere(sp)) continue;
      for (const it of c.list) {
        if (crowd < 1 && it.w >= crowd && sets[it.s].folk) continue;
        sp.center.set(it.x, it.y, it.z); sp.radius = it.r + MARGIN; if (!fr.intersectsSphere(sp)) continue;
        const dx = it.x - cx, dy = it.y - cy, dz = it.z - cz, k = it.r * zoom / Math.sqrt(dx * dx + dy * dy + dz * dz + 1); if (k < K0) continue;
        const l = sets[it.s].pools[it.v][k > K2 * sets[it.s].f ? 0 : k > K1 * sets[it.s].f ? 1 : 2], i = l.n++;
        l.mesh.instanceMatrix.array.set(it.m, i * 16); l.mesh.instanceColor.array.set(it.c, i * 3);
      }
    }
    for (const s of sets) for (const v of s.pools) for (const l of v) {
      if (!l) continue; const m = l.mesh; m.count = l.n; m.visible = l.n > 0; if (!l.n) continue; if (l.tiny) m.castShadow = cy < 120;      // (from high up the shadow of a crate is less than a pixel)
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, l.n * 16); m.instanceMatrix.needsUpdate = true;
      m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, l.n * 3); m.instanceColor.needsUpdate = true;
    }
  }
  /** same rules as clear() of world-decor.js: everything within r goes, blockers only within rBlock (reported through onBlocker) */
  function clear(x, z, r, rBlock, onBlocker) {
    const r2 = r * r, rb2 = rBlock * rBlock; let removed = 0;
    for (const c of cells.values()) {
      if (Math.abs(c.x - x) > CELL / 2 + r || Math.abs(c.z - z) > CELL / 2 + r) continue;
      for (let i = c.list.length - 1; i >= 0; i--) {
        const it = c.list[i], d2 = (it.x - x) * (it.x - x) + (it.z - z) * (it.z - z); if (d2 > r2 || (it.br > 0 && d2 > rb2)) continue;
        if (it.br > 0 && onBlocker) onBlocker(it.x, it.z, it.br);
        c.list[i] = c.list[c.list.length - 1]; c.list.pop(); removed++; dirty = true;
      }
    }
    return removed;
  }
  function dispose() { for (const [t, m] of bound) if (t.unbind) t.unbind(m); for (const m of own) m.dispose(); for (const s of sets) for (const v of s.pools) for (const l of v) if (l) l.mesh.dispose(); }
  return { propCount, propTris, update, people, clear, addModels, dispose };
}
