// Distance versions of the non-indexed building geometries. A building comes as one mesh per node; the two coarser levels are made
// from it by the mesh simplifier that ships with three.js. Where that cannot run, or leaves too much, vertex clustering does it: every corner moves to the vertex that carries the largest surface in its grid cell, triangles
// that collapse are dropped (railings, cables, window sills go first, walls and roofs stay). All other attributes keep their values.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

let ready = false; if (MS.supported) MS.ready.then(() => { ready = true; }, () => {});

function reduce(geo, max, err) {
  const N = Object.keys(geo.attributes), A = N.map(k => geo.attributes[k]), ix = geo.index ? geo.index.array : null, nc = ix ? ix.length : A[0].count, seen = new Map(), idx = new Uint32Array(nc), src = [], P = geo.attributes.position;
  for (let i = 0; i < nc; i++) {                                                 // corners that agree in everything become one vertex
    const v = ix ? ix[i] : i; let k = ''; for (let a = 0; a < A.length; a++) { const at = A[a], z = at.itemSize, q = N[a] === 'position' ? 500 : at.normalized || !(at.array instanceof Float32Array) ? 1 : 24; for (let j = 0; j < z; j++) k += Math.round(at.array[v * z + j] * q) + ','; }
    let w = seen.get(k); if (w === undefined) { seen.set(k, w = src.length); src.push(v); } idx[i] = w;
  }
  const pos = new Float32Array(src.length * 3); src.forEach((v, i) => { for (let j = 0; j < 3; j++) pos[i * 3 + j] = Math.round(P.array[v * 3 + j] * 500) / 500; });
  let [out] = MS.simplify(idx, pos, 3, max * 3, err, ['Prune']);
  if (out.length > max * 4.5) [out] = MS.simplify(idx, pos, 3, max * 3, err * 1.6, ['Prune', 'Permissive']);   // may also collapse across changes of colour or shading
  if (!out.length) return null;
  const g = new THREE.BufferGeometry(); N.forEach((k, a) => { const at = A[a], z = at.itemSize, arr = new at.array.constructor(out.length * z); for (let i = 0; i < out.length; i++) { const v = src[out[i]]; for (let j = 0; j < z; j++) arr[i * z + j] = at.array[v * z + j]; } g.setAttribute(k, new THREE.BufferAttribute(arr, z, at.normalized)); });
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

function cluster(geo, cell, skip) {
  const P = geo.attributes.position.array, ix = geo.index ? geo.index.array : null, nc = ix ? ix.length : P.length / 3, inv = 1 / cell;
  const cells = new Map(), best = [], area = [], of = new Int32Array(nc), va = (i) => (ix ? ix[i] : i) * 3;
  const top = new Map();                                                         // summed area per exact position inside a cell
  for (let t = 0; t < nc; t += 3) {
    const a = va(t), b = va(t + 1), c = va(t + 2), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const S = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c, x = Math.round(P[v] * inv), y = Math.round(P[v + 1] * inv), z = Math.round(P[v + 2] * inv), key = (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
      let i = cells.get(key); if (i === undefined) { i = best.length; cells.set(key, i); best.push(v); area.push(0); } of[t + k] = i;
      const pk = i + ':' + Math.round(P[v] * 200) + ',' + Math.round(P[v + 1] * 200) + ',' + Math.round(P[v + 2] * 200), s = (top.get(pk) || 0) + S; top.set(pk, s); if (s > area[i]) { area[i] = s; best[i] = v; }
    }
  }
  const keep = [], seen = new Set();
  for (let t = 0; t < nc; t += 3) {
    const a = of[t], b = of[t + 1], c = of[t + 2]; if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = (lo * 131072 + (a + b + c - lo - hi)) * 131072 + hi; if (seen.has(k)) continue; seen.add(k); keep.push(t);
  }
  if (skip && !skip(keep.length)) return { n: keep.length };
  const out = new THREE.BufferGeometry(), n = keep.length * 3, pos = new Float32Array(n * 3), M = [];
  for (const name of Object.keys(geo.attributes)) if (name !== 'position') { const at = geo.attributes[name], arr = new at.array.constructor(n * at.itemSize); out.setAttribute(name, new THREE.BufferAttribute(arr, at.itemSize, at.normalized)); M.push([at.array, arr, at.itemSize]); }
  let w = 0;
  for (const t of keep) for (let k = 0; k < 3; k++) { const v = best[of[t + k]], s = va(t + k) / 3; pos[w * 3] = P[v]; pos[w * 3 + 1] = P[v + 1]; pos[w * 3 + 2] = P[v + 2]; for (const [S, D, z] of M) for (let j = 0; j < z; j++) D[w * z + j] = S[s * z + j]; w++; }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeBoundingSphere(); out.computeBoundingBox(); return { n: keep.length, geo: out };
}
/** about `max` triangles; err: allowed deviation as a share of the size, cell: first cell size of the clustering; the geometry itself when it is small already */
export function simplified(geo, max, cell, err = .02) {
  const count = g => (g.index ? g.index.count : g.attributes.position.count) / 3; if (count(geo) <= max) return geo;
  if (ready) { try { const g = reduce(geo, max, err); if (g) { if (count(g) <= max * 3) return g; geo = g; } } catch (e) { ready = false; console.warn('view: mesh simplifier stopped, clustering instead', e); } }
  for (let i = 0; i < 6; i++, cell *= 1.4) { const r = cluster(geo, cell, (k) => k <= max || i === 5); if (r.geo) return r.geo; }
  return geo;
}
