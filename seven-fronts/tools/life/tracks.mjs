// A tank track modelled as hundreds of separate links does not survive simplification (every link is too small to keep).
// trackBands() replaces the links by one simple band per side that follows the outline of the track run, plus a dark wall
// between the wheel discs; wheels stay. The bands are returned on their own so that the far LODs can carry a fixed, coarser version.
import { components, subSoup, mergeSoups } from './lib.mjs';
function hull2(pts) { // Andrew monotone chain, returns CCW polygon
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
function fewer(P, k) { // drop the corner whose removal loses the least area until k corners are left
  P = P.slice(); while (P.length > k) { let bi = 0, ba = 1e9; for (let i = 0; i < P.length; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); if (ar < ba) { ba = ar; bi = i; } } P.splice(bi, 1); } return P;
}
/**
 * s: soup in final model space (+Z front, +Y up). o: { inGear(component) -> true for pieces of the running gear, wheel(component) -> true to keep (default: round pieces),
 *    thick (band thickness), wall (0..1: position of the dark backing across the band width), uv:[u,v] for band vertices (textured models), minEdge, mat, src }
 * returns { rest (soup without links), band(maxPts) -> soup of both bands, soup (rest + full bands), removed, sides }
 */
export function trackBands(s, o = {}) {
  const { list } = components(s, o.eps), keep = [], env = [[], []], xr = [[1e9, -1e9], [1e9, -1e9]]; let removed = 0;
  const round = c => { const dy = c.size[1], dz = c.size[2]; return dy > (o.minWheel || 0.3) && Math.abs(dy - dz) < 0.22 * Math.max(dy, dz); };
  for (const c of list) {
    if (!o.inGear(c)) { for (const t of c.tris) keep.push(t); continue; }
    if ((o.wheel || round)(c)) { for (const t of c.tris) keep.push(t); continue; }
    const side = c.ctr[0] > 0 ? 1 : 0; removed += c.tris.length;
    for (const t of c.tris) for (let j = 0; j < 3; j++) { const v = s.idx[t * 3 + j]; env[side].push([s.pos[v * 3 + 2], s.pos[v * 3 + 1]]); const ax = Math.abs(s.pos[v * 3]); if (c.size[0] > (o.minWidth || 0.2)) { xr[side][0] = Math.min(xr[side][0], ax); xr[side][1] = Math.max(xr[side][1], ax); } }
  }
  keep.sort((a, b) => a - b); const rest = subSoup(s, keep), th = o.thick || 0.08, uv = o.uv || [0, 0], me = o.minEdge || 0.05;
  const polys = [0, 1].map(side => { if (env[side].length < 3 || xr[side][0] > xr[side][1]) return null; let P = hull2(env[side]); return P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > me; }); });
  function band(maxPts = 99) {
    const parts = [];
    for (const side of [0, 1]) {
      if (!polys[side]) continue; const P = fewer(polys[side], maxPts);
      const n = P.length, N = P.map((p, i) => { const q = P[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });  // outward normals of edge i (CCW polygon)
      const In = P.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i], k = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] - th * (a[0] + b[0]) / Math.max(0.3, k), p[1] - th * (a[1] + b[1]) / Math.max(0.3, k)]; });
      const sg = side ? 1 : -1, x0 = xr[side][0] * sg, x1 = xr[side][1] * sg, pos = [], nrm = [], idx = [];
      const quad = (a, b, c, d, nn) => { const i0 = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(...p); nrm.push(...nn); } const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; if (fx * nn[0] + fy * nn[1] + fz * nn[2] >= 0) idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); else idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2); };
      for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], pi = In[i], qi = In[(i + 1) % n], nn = N[i];
        quad([x0, p[1], p[0]], [x1, p[1], p[0]], [x1, q[1], q[0]], [x0, q[1], q[0]], [0, nn[1], nn[0]]);                 // tread (outer wall)
        if (maxPts > 12) quad([x0, pi[1], pi[0]], [x1, pi[1], pi[0]], [x1, qi[1], qi[0]], [x0, qi[1], qi[0]], [0, -nn[1], -nn[0]]);       // inner wall
        quad([x1, p[1], p[0]], [x1, q[1], q[0]], [x1, qi[1], qi[0]], [x1, pi[1], pi[0]], [sg, 0, 0]);                    // outer edge of the band
        if (maxPts > 12) quad([x0, p[1], p[0]], [x0, q[1], q[0]], [x0, qi[1], qi[0]], [x0, pi[1], pi[0]], [-sg, 0, 0]); }
      if (o.wall != null) { const xw = (xr[side][0] + (maxPts > 12 ? o.wall : Math.max(o.wall, 0.8)) * (xr[side][1] - xr[side][0])) * sg, i0 = pos.length / 3; for (const q of In) { pos.push(xw, q[1], q[0]); nrm.push(sg, 0, 0); }
        for (let i = 1; i < n - 1; i++) { const a = [xw, In[0][1], In[0][0]], b = [xw, In[i][1], In[i][0]], c = [xw, In[i + 1][1], In[i + 1][0]], fx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); if (fx * sg >= 0) idx.push(i0, i0 + i, i0 + i + 1); else idx.push(i0, i0 + i + 1, i0 + i); } }
      const nv = pos.length / 3, nt = idx.length / 3, U = new Float32Array(nv * 2); for (let v = 0; v < nv; v++) { U[v * 2] = uv[0]; U[v * 2 + 1] = uv[1]; }
      parts.push({ pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: U, idx: Uint32Array.from(idx), triMat: new Uint16Array(nt).fill(o.mat ?? s.triMat[0] ?? 0), triSrc: new Uint16Array(nt).fill(o.src ?? s.triSrc[0] ?? 0), mats: s.mats, srcs: s.srcs, textures: s.textures });
    }
    return parts.length ? mergeSoups(parts) : null;
  }
  const full = band();
  return { rest, band, soup: full ? mergeSoups([rest, full]) : rest, removed, sides: polys.map((p, i) => p && { pts: p.length, x: xr[i] }) };
}

/** solid stand-in for a bundle of small parts (rocket tubes, slat cages): convex outline in the side view, extruded across the width.
 *  s: soup, o: { maxPts (default 6), mat, src, inset } -> soup */
export function prism(s, o = {}) {
  const pts = []; let x0 = 1e9, x1 = -1e9; for (let v = 0; v < s.pos.length; v += 3) { pts.push([s.pos[v + 2], s.pos[v + 1]]); x0 = Math.min(x0, s.pos[v]); x1 = Math.max(x1, s.pos[v]); }
  const P = fewer(hull2(pts), o.maxPts || 6), n = P.length, pos = [], nrm = [], idx = [], ins = o.inset || 0; x0 += ins; x1 -= ins;
  const quad = (a, b, c, d, nn) => { const i0 = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(...p); nrm.push(...nn); } const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; if (fx * nn[0] + fy * nn[1] + fz * nn[2] >= 0) idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); else idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2); };
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; quad([x0, p[1], p[0]], [x1, p[1], p[0]], [x1, q[1], q[0]], [x0, q[1], q[0]], [0, -dx / l, dy / l]); }
  for (const [x, sg] of [[x0, -1], [x1, 1]]) { const i0 = pos.length / 3; for (const q of P) { pos.push(x, q[1], q[0]); nrm.push(sg, 0, 0); } for (let i = 1; i < n - 1; i++) { const a = P[0], b = P[i], c = P[i + 1], fx = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); if (fx * sg >= 0) idx.push(i0, i0 + i, i0 + i + 1); else idx.push(i0, i0 + i + 1, i0 + i); } }
  const nv = pos.length / 3, nt = idx.length / 3;
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: new Float32Array(nv * 2), idx: Uint32Array.from(idx), triMat: new Uint16Array(nt).fill(o.mat ?? s.triMat[0] ?? 0), triSrc: new Uint16Array(nt).fill(o.src ?? s.triSrc[0] ?? 0), mats: s.mats, srcs: s.srcs, textures: s.textures };
}

/** one prism per group of triangles (e.g. per wheel): key(ctx) -> group name or null.  returns { soup (all prisms), n } */
export function prismsBy(s, key, o = {}) {
  const names = s.srcs.map(x => x), groups = new Map(), nt = s.idx.length / 3;
  for (let t = 0; t < nt; t++) { const k = key({ path: names[s.triSrc[t]], src: names[s.triSrc[t]].split('/').slice(-2).join('/'), mat: s.mats[s.triMat[t]].name }); if (k == null) continue; let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(t); }
  const parts = []; for (const tr of groups.values()) parts.push(prism(subSoup(s, tr), o));
  return { soup: parts.length ? mergeSoups(parts) : null, n: parts.length };
}
