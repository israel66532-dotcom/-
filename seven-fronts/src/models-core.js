// Seven Fronts — models v2 core: colour helpers, geometry builder with real modelling primitives
// (bevelled boxes, lofts, lathes, sweeps, bevelled extrusions, blobs), authored normals,
// voxel cone-traced ambient occlusion and baked weathering. Geometry only (runs in plain node).
import * as THREE from 'three';

// ───────────────────────────── colour (linear working space) ─────────────────────────────
const _col = new THREE.Color();
const _cc = new Map();
export function C(c) {
  if (typeof c === 'number') {
    let v = _cc.get(c);
    if (!v) { _col.setHex(c); v = [_col.r, _col.g, _col.b]; _cc.set(c, v); }
    return v;
  }
  return Array.isArray(c) ? c : c.c;
}
// material = colour + surface id (+ glow). surf: 0 paint, 1 bare metal, 2 concrete/plaster, 3 glass, 4 rubber,
// 5 fabric/skin, 6 asphalt/ground slab, 7 foliage, 8 bark/wood
export const M = (c, s = 0, g = 0) => ({ c: C(c), s, g });
const isM = m => typeof m === 'object' && !Array.isArray(m);
const asM = m => (isM(m) ? m : { c: C(m), s: 0, g: 0 });
export function mix(a, b, t) {
  const x = C(a), y = C(b), c = [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  return isM(a) ? { c, s: a.s, g: a.g } : c;
}
export function sh(a, f) {
  const x = C(a), c = [x[0] * f, x[1] * f, x[2] * f];
  return isM(a) ? { c, s: a.s, g: a.g } : c;
}
export function desat(a, t) {
  const x = C(a), l = x[0] * 0.3 + x[1] * 0.55 + x[2] * 0.15, c = [x[0] + (l - x[0]) * t, x[1] + (l - x[1]) * t, x[2] + (l - x[2]) * t];
  return isM(a) ? { c, s: a.s, g: a.g } : c;
}
export const S = (a, s, g) => ({ c: C(a), s, g: g ?? (isM(a) ? a.g : 0) });       // same colour, other surface
export const glow = (a, g) => ({ c: C(a), s: isM(a) ? a.s : 0, g });

export function rng(seed) {
  let a = (seed | 0) + 0x9e3779b9 | 0;
  return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// deterministic 3D value noise, 0..1
function h3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = h3(xi, yi, zi), b = h3(xi + 1, yi, zi), c = h3(xi, yi + 1, zi), d = h3(xi + 1, yi + 1, zi);
  const e = h3(xi, yi, zi + 1), f = h3(xi + 1, yi, zi + 1), g = h3(xi, yi + 1, zi + 1), h = h3(xi + 1, yi + 1, zi + 1);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx;
  const lo = ab + (cd - ab) * fy, hi = ef + (gh - ef) * fy;
  return lo + (hi - lo) * fz;
}
export const fbm3 = (x, y, z) => noise3(x, y, z) * 0.6 + noise3(x * 2.3 + 7.1, y * 2.3 + 3.3, z * 2.3 + 5.7) * 0.4;

// ───────────────────────────── small vector helpers ─────────────────────────────
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const V = { sub, add, mul, dot, cross, len, norm, lerp: lerp3 };

// ───────────────────────────── ring / path helpers ─────────────────────────────
// All rings: closed loops, counter-clockwise seen from +Z (or from the +axis of the loft); sections ordered along the axis.
// ellipse ring in the XY plane at depth z
export const ell = (z, rx, ry, cy = 0, n = 12, cx = 0, rot = -Math.PI / 2) => {
  const r = [];
  for (let i = 0; i < n; i++) { const t = rot + Math.PI / n + i * 2 * Math.PI / n; r.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, z]); }
  return r;
};
// superellipse ring (e = 2 ellipse, larger = boxier), starts at the bottom centre
export const sup = (z, rx, ry, cy = 0, n = 16, e = 2.6, cx = 0, eTop = e) => {
  const r = [];
  for (let i = 0; i < n; i++) {
    const t = -Math.PI / 2 + i * 2 * Math.PI / n, c = Math.cos(t), s = Math.sin(t), ee = s > 0 ? eTop : e;
    r.push([cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / ee) * rx, cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / ee) * ry, z]);
  }
  return r;
};
// symmetric section from a half profile [[x,y]...] listed from the bottom centre-line up to the top (x >= 0)
export const sec = (z, half) => {
  const r = [], n = half.length;
  for (let i = 0; i < n; i++) r.push([half[i][0], half[i][1], z]);
  for (let i = n - 1; i >= 0; i--) if (half[i][0] > 1e-6) r.push([-half[i][0], half[i][1], z]);
  return r;
};
// four / six point rings compatible with the v1 helpers
export const rr = (z, w, y0, y1, wt = w, xo = 0) => [[xo - w / 2, y0, z], [xo + w / 2, y0, z], [xo + wt / 2, y1, z], [xo - wt / 2, y1, z]];
export const r6 = (z, wb, y0, wm, ym, wt, y1) => [[-wb / 2, y0, z], [wb / 2, y0, z], [wm / 2, ym, z], [wt / 2, y1, z], [-wt / 2, y1, z], [-wm / 2, ym, z]];
// chamfer every corner of a closed ring: each corner becomes two points (b along each neighbouring edge)
export function chamf(ring, b) {
  const n = ring.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i], a = ring[(i + n - 1) % n], c = ring[(i + 1) % n];
    const da = sub(a, p), dc = sub(c, p), la = len(da), lc = len(dc);
    const ka = Math.min(b, la * 0.45) / (la || 1), kc = Math.min(b, lc * 0.45) / (lc || 1);
    out.push([p[0] + da[0] * ka, p[1] + da[1] * ka, p[2] + da[2] * ka], [p[0] + dc[0] * kc, p[1] + dc[1] * kc, p[2] + dc[2] * kc]);
  }
  return out;
}
// Catmull-Rom resample of a list of rings (same point count): `steps` rings between each pair of key rings
export function spline(rings, steps = 3) {
  const out = [], n = rings.length, m = rings[0].length;
  for (let s = 0; s < n - 1; s++) {
    const p0 = rings[Math.max(0, s - 1)], p1 = rings[s], p2 = rings[s + 1], p3 = rings[Math.min(n - 1, s + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t, r = [];
      for (let i = 0; i < m; i++) {
        const q = [0, 0, 0];
        for (let c = 0; c < 3; c++) q[c] = 0.5 * ((2 * p1[i][c]) + (-p0[i][c] + p2[i][c]) * t + (2 * p0[i][c] - 5 * p1[i][c] + 4 * p2[i][c] - p3[i][c]) * t2 + (-p0[i][c] + 3 * p1[i][c] - 3 * p2[i][c] + p3[i][c]) * t3);
        r.push(q);
      }
      out.push(r);
    }
  }
  out.push(rings[n - 1]);
  return out;
}
// Catmull-Rom smoothing of an open path
export function smoothPath(pts, steps = 4) {
  const out = [], n = pts.length;
  for (let s = 0; s < n - 1; s++) {
    const p0 = pts[Math.max(0, s - 1)], p1 = pts[s], p2 = pts[s + 1], p3 = pts[Math.min(n - 1, s + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t, q = [0, 0, 0];
      for (let c = 0; c < 3; c++) q[c] = 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
      out.push(q);
    }
  }
  out.push(pts[n - 1]);
  return out;
}
// round the interior corners of a polyline with arcs of radius `rad`
export function fillet(pts, rad = 0.1, seg = 3) {
  const out = [pts[0]], n = pts.length;
  for (let i = 1; i < n - 1; i++) {
    const p = pts[i], a = sub(pts[i - 1], p), c = sub(pts[i + 1], p), la = len(a), lc = len(c);
    const r = Math.min(rad, la * 0.45, lc * 0.45), pa = add(p, mul(a, r / la)), pc = add(p, mul(c, r / lc));
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t; out.push([u * u * pa[0] + 2 * u * t * p[0] + t * t * pc[0], u * u * pa[1] + 2 * u * t * p[1] + t * t * pc[1], u * u * pa[2] + 2 * u * t * p[2] + t * t * pc[2]]); }
  }
  out.push(pts[n - 1]);
  return out;
}

// ───────────────────────────── icosphere cache ─────────────────────────────
const _ico = [];
function ico(level) {
  if (_ico[level]) return _ico[level];
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const mid = new Map(), nf = [];
    const mp = (a, b) => { const k = a < b ? a * 4096 + b : b * 4096 + a; let i = mid.get(k); if (i === undefined) { i = v.length; v.push(norm(add(v[a], v[b]))); mid.set(k, i); } return i; };
    for (const [a, b, c] of f) { const ab = mp(a, b), bc = mp(b, c), ca = mp(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return (_ico[level] = { v, f });
}

const _eu = new THREE.Euler(), _m4 = new THREE.Matrix4();
const DEG = Math.PI / 180;

// ───────────────────────────── geometry builder ─────────────────────────────
export class G {
  constructor() {
    this.P = []; this.N = []; this.K = []; this.L = []; this.S = []; this.F = []; this.Q = [];
    this.m = null;        // 3x4 affine, row major
    this.fl = false;      // mirrored
    this.flags = 3;       // 1 receives AO, 2 casts AO, 4 keeps its colour (no weathering)
    this.aoMul = 1;       // extra darkening for parts authored inside recesses
  }
  get tris() { return this.P.length / 9; }

  // ── raw emission ──
  _v(p, n, c, gl, s) {
    const m = this.m;
    let x = p[0], y = p[1], z = p[2], nx = n[0], ny = n[1], nz = n[2];
    if (m) {
      const X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7], Z = m[8] * x + m[9] * y + m[10] * z + m[11];
      const q = this.nm;
      const NX = q[0] * nx + q[1] * ny + q[2] * nz, NY = q[3] * nx + q[4] * ny + q[5] * nz, NZ = q[6] * nx + q[7] * ny + q[8] * nz, l = Math.hypot(NX, NY, NZ) || 1;
      x = X; y = Y; z = Z; nx = NX / l; ny = NY / l; nz = NZ / l;
    }
    this.P.push(x, y, z); this.N.push(nx, ny, nz);
    const k = this.aoMul;
    if (k !== 1 && gl < 0.3) this.K.push(c[0] * k, c[1] * k, c[2] * k); else this.K.push(c[0], c[1], c[2]);
    this.L.push(gl); this.S.push(s); this.F.push(this.flags);
  }
  _t(a, b, c, na, nb, nc, mt) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return false;
    const k = mt.c, g = mt.g, s = mt.s;
    this._v(a, na, k, g, s); this._v(b, nb, k, g, s); this._v(c, nc, k, g, s);
    return true;
  }
  // smooth triangle / quad with explicit normals. Quads are (a,b,c,d) counter-clockwise seen from outside.
  triN(a, b, c, na, nb, nc, mat) { const mt = asM(mat); return this.fl ? this._t(a, c, b, na, nc, nb, mt) : this._t(a, b, c, na, nb, nc, mt); }
  quadN(a, b, c, d, na, nb, nc, nd, mat) {
    const mt = asM(mat);
    if (this.fl) { let t = b; b = d; d = t; t = nb; nb = nd; nd = t; }
    const i0 = this.L.length;
    const t1 = this._t(a, b, c, na, nb, nc, mt), t2 = this._t(a, c, d, na, nc, nd, mt);
    if (t1 && t2) this.Q.push(i0);
    return this;
  }
  tri(a, b, c, mat) { const n = norm(cross(sub(b, a), sub(c, a))); return this.triN(a, b, c, n, n, n, mat), this; }
  quad(a, b, c, d, mat) { const n = norm(cross(sub(c, a), sub(d, b))); return this.quadN(a, b, c, d, n, n, n, n, mat); }
  // flat quad subdivided into a grid (max cell size s) so that baked AO / weathering has resolution
  quadS(a, b, c, d, mat, s = 1) {
    const nu = Math.max(1, Math.ceil(Math.max(len(sub(b, a)), len(sub(c, d))) / s)), nv = Math.max(1, Math.ceil(Math.max(len(sub(d, a)), len(sub(c, b))) / s));
    if (nu === 1 && nv === 1) return this.quad(a, b, c, d, mat);
    const n = norm(cross(sub(c, a), sub(d, b))), P = (u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) this.quadN(P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv), n, n, n, n, mat);
    return this;
  }
  // double sided flat quad / tri (thin sheets: nets, flags, leaves)
  quad2(a, b, c, d, mat, mat2) { this.quad(a, b, c, d, mat); return this.quad(a, d, c, b, mat2 ?? mat); }
  tri2(a, b, c, mat, mat2) { this.tri(a, b, c, mat); return this.tri(a, c, b, mat2 ?? mat); }

  // ── transforms ──
  xf(e, fn) {                         // e: 3x4 row-major affine, composed with the current transform
    const pm = this.m, pn = this.nm, pf = this.fl;
    let m = e;
    if (pm) {
      m = new Array(12);
      for (let r = 0; r < 3; r++) {
        const a = pm[r * 4], b = pm[r * 4 + 1], c = pm[r * 4 + 2];
        m[r * 4] = a * e[0] + b * e[4] + c * e[8]; m[r * 4 + 1] = a * e[1] + b * e[5] + c * e[9]; m[r * 4 + 2] = a * e[2] + b * e[6] + c * e[10];
        m[r * 4 + 3] = a * e[3] + b * e[7] + c * e[11] + pm[r * 4 + 3];
      }
    }
    // normal matrix = cofactor matrix (inverse transpose times determinant)
    const a = m[0], b = m[1], c = m[2], d = m[4], f = m[5], g = m[6], h = m[8], i = m[9], j = m[10];
    const det = a * (f * j - g * i) - b * (d * j - g * h) + c * (d * i - f * h), sg = det < 0 ? -1 : 1;
    this.nm = [(f * j - g * i) * sg, (g * h - d * j) * sg, (d * i - f * h) * sg, (c * i - b * j) * sg, (a * j - c * h) * sg, (b * h - a * i) * sg, (b * g - c * f) * sg, (c * d - a * g) * sg, (a * f - b * d) * sg];
    this.m = m; this.fl = det < 0;
    fn(this);
    this.m = pm; this.nm = pn; this.fl = pf;
    return this;
  }
  // translate + rotate (euler YXZ like three's default for vehicles) [+ scale number | [sx,sy,sz]]
  at(p, r, fn, s) {
    if (typeof r === 'function') { fn = r; r = null; }
    let e;
    if (r && (r[0] || r[1] || r[2])) { _m4.makeRotationFromEuler(_eu.set(r[0], r[1], r[2], 'YXZ')); const q = _m4.elements; e = [q[0], q[4], q[8], p[0], q[1], q[5], q[9], p[1], q[2], q[6], q[10], p[2]]; }
    else e = [1, 0, 0, p[0], 0, 1, 0, p[1], 0, 0, 1, p[2]];
    if (s !== undefined) { const sx = s[0] ?? s, sy = s[1] ?? s, sz = s[2] ?? s; e[0] *= sx; e[4] *= sx; e[8] *= sx; e[1] *= sy; e[5] *= sy; e[9] *= sy; e[2] *= sz; e[6] *= sz; e[10] *= sz; }
    return this.xf(e, fn);
  }
  // run fn twice: as is, and mirrored in X (fn receives +1 / -1)
  sym(fn) { fn(1); return this.xf([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], () => fn(-1)); }
  // emit without casting AO (thin wires, antennas, fences) / with other flags
  thin(fn) { const f = this.flags; this.flags = f & ~2; fn(this); this.flags = f; return this; }
  keep(fn) { const f = this.flags; this.flags = f | 4; fn(this); this.flags = f; return this; }
  dark(k, fn) { const f = this.aoMul; this.aoMul = f * k; fn(this); this.aoMul = f; return this; }
  // stamp another builder (prefab part) with a transform
  put(part, p = [0, 0, 0], r, s) {
    return this.at(p, r, () => {
      const P = part.P, N = part.N, K = part.K, L = part.L, Sf = part.S, F = part.F, n = L.length, base = this.L.length, fl = this.fl;
      const pa = [0, 0, 0], na = [0, 0, 0];
      for (let t = 0; t < n; t += 3) {
        for (let q = 0; q < 3; q++) {
          const i = t + (fl ? (q === 1 ? 2 : q === 2 ? 1 : 0) : q), j = i * 3;
          pa[0] = P[j]; pa[1] = P[j + 1]; pa[2] = P[j + 2]; na[0] = N[j]; na[1] = N[j + 1]; na[2] = N[j + 2];
          const fo = this.flags, ao = this.aoMul; this.flags = F[i] & fo | (F[i] & 4); this.aoMul = 1;
          this._v(pa, na, [K[j] * ao, K[j + 1] * ao, K[j + 2] * ao], L[i], Sf[i]);
          this.flags = fo; this.aoMul = ao;
        }
      }
      if (!fl) for (const q of part.Q) this.Q.push(base + q);
    }, s);
  }

  // place a library part (models-bext.js): recorded with the current transform, resolved after the bake.
  // o: { tint:[r,g,b] linear multiplier, cast:false (no AO shadow), ao:0..1, lod, flat:true (never textured) }
  part(id, p = [0, 0, 0], r, s, o) {
    return this.at(p, r || null, () => { (this.X || (this.X = [])).push({ id, m: this.m.slice(), nm: this.nm.slice(), fl: this.fl, o: o || null }); }, s);
  }

  // ── grid surface with crease-aware smooth normals ──
  // R: rows of points. o.cu / o.cv close the surface along columns / rows. o.crease in degrees (default 50),
  // o.cf(i,j) -> material of the quad, o.vm(i,j) -> colour multiplier of a grid vertex, o.flip reverses the facing
  surface(R, mat, o = {}) {
    const mt = asM(mat), nr = R.length, nc = R[0].length, cu = !!o.cu, cv = !!o.cv;
    const qr = cv ? nr : nr - 1, qc = cu ? nc : nc - 1, cs = Math.cos((o.crease ?? 50) * DEG), fs = o.flip ? -1 : 1;
    const FN = new Float64Array(qr * qc * 3), FU = new Float64Array(qr * qc * 3), FA = new Float64Array(qr * qc);
    for (let i = 0; i < qr; i++) {
      const A = R[i], B = R[(i + 1) % nr];
      for (let j = 0; j < qc; j++) {
        const a = A[j], b = A[(j + 1) % nc], c = B[(j + 1) % nc], d = B[j];
        const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
        const nx = (uy * vz - uz * vy) * fs, ny = (uz * vx - ux * vz) * fs, nz = (ux * vy - uy * vx) * fs, l = Math.hypot(nx, ny, nz), k = (i * qc + j) * 3;
        FN[k] = nx; FN[k + 1] = ny; FN[k + 2] = nz; FA[i * qc + j] = l;
        if (l > 1e-12) { FU[k] = nx / l; FU[k + 1] = ny / l; FU[k + 2] = nz / l; }
      }
    }
    // collapsed rows (poles)
    const pole = new Uint8Array(nr);
    for (let i = 0; i < nr; i++) {
      const p = R[i][0]; let same = true;
      for (let j = 1; j < nc && same; j++) { const q = R[i][j]; if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) > 1e-7) same = false; }
      pole[i] = same ? 1 : 0;
    }
    const acc = [0, 0, 0];
    const addQ = (qi, qj, ux, uy, uz) => {
      if (qi < 0 || qi >= qr) { if (!cv) return; qi = (qi + qr) % qr; }
      if (qj < 0 || qj >= qc) { if (!cu) return; qj = (qj + qc) % qc; }
      const k = (qi * qc + qj) * 3;
      if (FA[qi * qc + qj] < 1e-12) return;
      if (FU[k] * ux + FU[k + 1] * uy + FU[k + 2] * uz >= cs) { acc[0] += FN[k]; acc[1] += FN[k + 1]; acc[2] += FN[k + 2]; }
    };
    const vn = (vi, vj, qi, qj) => {            // normal of grid vertex (vi,vj) as seen by quad (qi,qj)
      const k = (qi * qc + qj) * 3, ux = FU[k], uy = FU[k + 1], uz = FU[k + 2];
      acc[0] = acc[1] = acc[2] = 0;
      const r = vi % nr;
      if (pole[r]) { for (let j = 0; j < qc; j++) { addQ(vi - 1, j, ux, uy, uz); addQ(vi, j, ux, uy, uz); } }
      else { addQ(vi - 1, vj - 1, ux, uy, uz); addQ(vi - 1, vj, ux, uy, uz); addQ(vi, vj - 1, ux, uy, uz); addQ(vi, vj, ux, uy, uz); }
      const l = Math.hypot(acc[0], acc[1], acc[2]);
      return l > 1e-12 ? [acc[0] / l, acc[1] / l, acc[2] / l] : [ux, uy, uz];
    };
    const cf = o.cf, vm = o.vm;
    for (let i = 0; i < qr; i++) {
      const i1 = (i + 1) % nr, A = R[i], B = R[i1];
      for (let j = 0; j < qc; j++) {
        if (FA[i * qc + j] < 1e-12) continue;
        const j1 = (j + 1) % nc;
        let m = (cf && cf(i, j)) || mt; if (!isM(m)) m = asM(m);
        const na = vn(i, j, i, j), nb = vn(i, j + 1, i, j), nc2 = vn(i + 1, j + 1, i, j), nd = vn(i + 1, j, i, j);
        if (vm) {
          const base = this.L.length, k0 = this.K.length;
          if (o.flip) this.quadN(A[j], B[j], B[j1], A[j1], na, nd, nc2, nb, m); else this.quadN(A[j], A[j1], B[j1], B[j], na, nb, nc2, nd, m);
          const n = this.L.length - base;
          if (n) {            // multiply the emitted vertex colours by the per-vertex factors
            const fa = vm(i, j), fb = vm(i, j1), fc = vm(i1, j1), fd = vm(i1, j);
            const ord = o.flip ? (this.fl ? [fa, fb, fc, fa, fc, fd] : [fa, fd, fc, fa, fc, fb]) : (this.fl ? [fa, fd, fc, fa, fc, fb] : [fa, fb, fc, fa, fc, fd]);
            if (n === 6) for (let q = 0; q < 6; q++) { const f = ord[q], kk = k0 + q * 3, K = this.K; if (typeof f === 'number') { K[kk] *= f; K[kk + 1] *= f; K[kk + 2] *= f; } else { K[kk] *= f[0]; K[kk + 1] *= f[1]; K[kk + 2] *= f[2]; } }
          }
        } else if (o.flip) this.quadN(A[j], B[j], B[j1], A[j1], na, nd, nc2, nb, m); else this.quadN(A[j], A[j1], B[j1], B[j], na, nb, nc2, nd, m);
      }
    }
    return this;
  }

  // flat n-gon cap (fan from the centroid). pts counter-clockwise seen from the outside.
  cap(pts, mat) {
    const n = pts.length; if (n < 3) return this;
    const c = [0, 0, 0], nm = [0, 0, 0];
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; nm[0] += (p[1] - q[1]) * (p[2] + q[2]); nm[1] += (p[2] - q[2]) * (p[0] + q[0]); nm[2] += (p[0] - q[0]) * (p[1] + q[1]); }
    const N = norm(nm);
    if (n === 3) return this.triN(pts[0], pts[1], pts[2], N, N, N, mat), this;
    if (n === 4) return this.quadN(pts[0], pts[1], pts[2], pts[3], N, N, N, N, mat);
    for (let i = 0; i < n; i++) this.triN(c, pts[i], pts[(i + 1) % n], N, N, N, mat);
    return this;
  }
  // concave planar polygon (triangulated). pts counter-clockwise seen from the outside.
  poly(pts, mat) {
    const n = pts.length, nm = [0, 0, 0];
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; nm[0] += (p[1] - q[1]) * (p[2] + q[2]); nm[1] += (p[2] - q[2]) * (p[0] + q[0]); nm[2] += (p[0] - q[0]) * (p[1] + q[1]); }
    const N = norm(nm), ax = Math.abs(N[0]), ay = Math.abs(N[1]), az = Math.abs(N[2]);
    const k = ax > ay && ax > az ? 0 : ay > az ? 1 : 2, u = (k + 1) % 3, v = (k + 2) % 3;
    const fs = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[u], p[v])), []);
    for (const f of fs) {
      const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]], cr = cross(sub(b, a), sub(c, a));
      if (dot(cr, N) >= 0) this.triN(a, b, c, N, N, N, mat); else this.triN(a, c, b, N, N, N, mat);
    }
    return this;
  }

  // ── loft through closed rings ──
  // o.caps (default true), o.c0/o.c1 cap materials, o.cf(seg, face), o.eb end bevel size (o.eb0 / o.eb1 per end), o.crease
  loft(rings, mat, o = {}) {
    let R = rings;
    const n = R[0].length;
    const cen = r => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0] / r.length; c[1] += p[1] / r.length; c[2] += p[2] / r.length; } return c; };
    // orientation: ring winding must be counter-clockwise seen from the direction of travel
    let ax = null;
    for (let s = 0; s < R.length - 1 && !ax; s++) { const d = sub(cen(R[s + 1]), cen(R[s])); if (len(d) > 1e-6) ax = d; }
    let flip = false;
    if (ax) {
      let best = 0, nmB = null;
      for (const r of R) { const nm = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; nm[0] += (p[1] - q[1]) * (p[2] + q[2]); nm[1] += (p[2] - q[2]) * (p[0] + q[0]); nm[2] += (p[0] - q[0]) * (p[1] + q[1]); } const l = len(nm); if (l > best) { best = l; nmB = nm; } }
      if (nmB && dot(nmB, ax) < 0) flip = true;
    }
    const eb0 = o.eb0 ?? o.eb ?? 0, eb1 = o.eb1 ?? o.eb ?? 0;
    if (eb0 || eb1) {
      R = R.slice();
      const bev = (r, nx, b) => {            // returns [capRing, movedRing]
        const c = cen(r), cap = [], mv = [];
        for (let i = 0; i < n; i++) {
          const p = r[i], d = sub(nx[i], p), l = len(d) || 1, k = Math.min(b, l * 0.45) / l;
          mv.push([p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]);
          const e = sub(c, p), le = len(e) || 1, ke = Math.min(b, le * 0.6) / le;
          cap.push([p[0] + e[0] * ke, p[1] + e[1] * ke, p[2] + e[2] * ke]);
        }
        return [cap, mv];
      };
      if (eb1) { const [cap, mv] = bev(R[R.length - 1], R[R.length - 2], eb1); R[R.length - 1] = mv; R.push(cap); }
      if (eb0) { const [cap, mv] = bev(R[0], R[1], eb0); R[0] = mv; R.unshift(cap); }
    }
    const off = eb0 ? 1 : 0, last = R.length - 1;
    const cf = o.cf && ((i, j) => o.cf(Math.min(Math.max(i - off, 0), rings.length - 2), j));
    this.surface(R, mat, { cu: true, crease: o.crease, cf, vm: o.vm, flip });
    if (o.caps !== false) {
      const A = R[0], B = R[last];
      if (o.cap0 !== false) (o.concave ? this.poly : this.cap).call(this, flip ? A : A.slice().reverse(), o.c0 ?? mat);
      if (o.cap1 !== false) (o.concave ? this.poly : this.cap).call(this, flip ? B.slice().reverse() : B, o.c1 ?? mat);
    }
    return this;
  }

  // ── lathe: profile [[r, t], ...] revolved around an axis ──
  // Listing the profile from the start of the axis to its end with the outside on the right gives outward normals:
  // [[0,0],[R,0],[R,L],[0,L]] is a closed cylinder. o.at base point, o.ax 'x'|'y'|'z'|[dx,dy,dz], o.n sides,
  // o.cs materials per profile segment, o.cf(seg, j), o.crease, o.arc [a0,a1] partial revolution, o.roll
  lathe(prof, mat, o = {}) {
    const n = o.n || 12, at = o.at || [0, 0, 0];
    let w, u, v;
    const ax = o.ax || 'y';
    if (ax === 'y') { w = [0, 1, 0]; u = [1, 0, 0]; v = [0, 0, -1]; }
    else if (ax === 'z') { w = [0, 0, 1]; u = [1, 0, 0]; v = [0, 1, 0]; }
    else if (ax === 'x') { w = [1, 0, 0]; u = [0, 1, 0]; v = [0, 0, 1]; }
    else { w = norm(ax); u = Math.abs(w[1]) < 0.99 ? norm(cross([0, 1, 0], w)) : [1, 0, 0]; v = cross(w, u); }
    const arc = o.arc, a0 = arc ? arc[0] : 0, a1 = arc ? arc[1] : Math.PI * 2, cols = arc ? n + 1 : n, roll = o.roll ?? 0;
    const cs = [], sn = [];
    for (let j = 0; j < cols; j++) { const t = roll + a0 + (a1 - a0) * j / n; cs.push(Math.cos(t)); sn.push(Math.sin(t)); }
    const R = prof.map(([r, t]) => {
      const row = [];
      for (let j = 0; j < cols; j++) { const c = cs[j] * r, s = sn[j] * r; row.push([at[0] + w[0] * t + u[0] * c + v[0] * s, at[1] + w[1] * t + u[1] * c + v[1] * s, at[2] + w[2] * t + u[2] * c + v[2] * s]); }
      return row;
    });
    const csm = o.cs, cf = o.cf;
    return this.surface(R, mat, { cu: !arc, crease: o.crease ?? 42, cf: (csm || cf) ? (i, j) => (cf && cf(i, j)) || (csm && csm[i]) : null, vm: o.vm });
  }
  // straight strut / cylinder / cone between two points. o.n sides, o.r2 end radius, o.caps, o.c0/o.c1 cap materials
  tube(a, b, r, mat, o = {}) {
    const d = sub(b, a), L = len(d); if (L < 1e-9) return this;
    const n = o.n || 6, r2 = o.r2 ?? r, caps = o.caps !== false, k0 = caps && o.cap0 !== false, k1 = caps && o.cap1 !== false;
    const prof = [[r, 0], [r2, L]], cs = [mat];
    if (k0) { prof.unshift([0, 0]); cs.unshift(o.c0 ?? mat); }
    if (k1) { prof.push([0, L]); cs.push(o.c1 ?? mat); }
    return this.lathe(prof, mat, { at: a, ax: d, n, roll: o.roll ?? Math.PI / n, crease: o.crease ?? (n <= 5 ? 180 : 42), cs });
  }
  cyl(x, y, z, r, L, ax, mat, o = {}) {
    const b = ax === 'x' ? [x + L, y, z] : ax === 'z' ? [x, y, z + L] : [x, y + L, z];
    return this.tube([x, y, z], b, r, mat, { n: 10, ...o });
  }
  // swept tube along a path. r number | array per point | fn(t 0..1). o.n sides, o.caps, o.el [ex,ey] cross-section squash
  pipe(pts, r, mat, o = {}) {
    const n = o.n || 6, m = pts.length, R = [];
    let u = null, tp = null;
    const el = o.el;
    for (let i = 0; i < m; i++) {
      const t = norm(sub(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)]));
      if (!u) { u = o.up ? norm(sub(o.up, mul(t, dot(o.up, t)))) : Math.abs(t[1]) < 0.99 ? norm(cross([0, 1, 0], t)) : [1, 0, 0]; }
      else { u = norm(sub(u, mul(t, dot(u, t)))); }
      const v = cross(t, u), rad = typeof r === 'function' ? r(i / (m - 1)) : Array.isArray(r) ? r[i] : r, row = [];
      for (let j = 0; j < n; j++) {
        const a = (o.roll ?? 0) + j * 2 * Math.PI / n, c = Math.cos(a) * rad * (el ? el[0] : 1), s = Math.sin(a) * rad * (el ? el[1] : 1);
        row.push([pts[i][0] + u[0] * c + v[0] * s, pts[i][1] + u[1] * c + v[1] * s, pts[i][2] + u[2] * c + v[2] * s]);
      }
      R.push(row); tp = t;
    }
    this.surface(R, mat, { cu: true, crease: o.crease ?? (n <= 5 ? 180 : 50), cf: o.cf });
    if (o.caps !== false) { this.cap(R[0].slice().reverse(), o.c0 ?? mat); this.cap(R[m - 1], o.c1 ?? mat); }
    return this;
  }

  // ── bevelled box: (x,z) centre, y = bottom ──
  // o.b bevel (0 = plain), o.t top scale (n | [sx,sz]), o.s top shift [dx,dz], o.r rotation about the base centre,
  // o.ct/o.cf/o.cb/o.cs/o.cu top / front(+z) / back / sides / underside materials, o.nb no bottom, o.sub grid size for AO
  box(x, y, z, w, h, d, mat, o = {}) {
    if (o.r) { const r = o.r; return this.at([x, y, z], r, () => this.box(0, 0, 0, w, h, d, mat, { ...o, r: null })); }
    const t = o.t ?? 1, sx = Array.isArray(t) ? t[0] : t, sz = Array.isArray(t) ? t[1] : t;
    const dx = o.s ? o.s[0] : 0, dz = o.s ? o.s[1] : 0;
    const a = w / 2, b = d / 2, A = a * sx, B = b * sz, Y = y + h;
    const p = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b],
      [x - A + dx, Y, z - B + dz], [x + A + dx, Y, z - B + dz], [x + A + dx, Y, z + B + dz], [x - A + dx, Y, z + B + dz]];
    const mt = asM(mat), mats = [o.ct ?? mt, o.cu ?? mt, o.cf ?? mt, o.cb ?? mt, o.cs ?? mt, o.cs ?? mt];
    // faces: top, bottom, front(+z), back(-z), right(+x), left(-x); corners counter-clockwise from outside
    const faces = [[4, 7, 6, 5], [0, 1, 2, 3], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]];
    const mn = Math.min(w, h, d);
    let bv = o.b ?? (mn >= 0.15 ? Math.min(0.045, mn * 0.14) : 0);
    const sb = o.sub;
    if (!bv) {
      for (let f = 0; f < 6; f++) { if (f === 1 && o.nb) continue; const q = faces[f]; sb ? this.quadS(p[q[0]], p[q[1]], p[q[2]], p[q[3]], mats[f], sb) : this.quad(p[q[0]], p[q[1]], p[q[2]], p[q[3]], mats[f]); }
      return this;
    }
    const nb = !!o.nb, fn = [], ins = [];
    for (let f = 0; f < 6; f++) {
      const q = faces[f], c = [p[q[0]], p[q[1]], p[q[2]], p[q[3]]];
      fn.push(norm(cross(sub(c[2], c[0]), sub(c[3], c[1]))));
      const r = [];
      for (let k = 0; k < 4; k++) {
        const e1 = sub(c[(k + 1) % 4], c[k]), e2 = sub(c[(k + 3) % 4], c[k]), l1 = len(e1) || 1, l2 = len(e2) || 1;
        let k1 = Math.min(bv, l1 * 0.4) / l1, k2 = Math.min(bv, l2 * 0.4) / l2;
        if (nb && f > 1) {            // no bevel along the bottom edge when the box sits on something
          const isB = q[k] < 4;       // bottom corner: only move horizontally (along the bottom edge)
          if (isB) { if (q[(k + 1) % 4] >= 4) k1 = 0; if (q[(k + 3) % 4] >= 4) k2 = 0; }
        }
        r.push([c[k][0] + e1[0] * k1 + e2[0] * k2, c[k][1] + e1[1] * k1 + e2[1] * k2, c[k][2] + e1[2] * k1 + e2[2] * k2]);
      }
      ins.push(r);
    }
    for (let f = 0; f < 6; f++) {
      if (f === 1 && nb) continue;
      const r = ins[f], N = fn[f];
      if (sb) this.quadS(r[0], r[1], r[2], r[3], mats[f], sb); else this.quadN(r[0], r[1], r[2], r[3], N, N, N, N, mats[f]);
    }
    // edge strips: for every pair of faces sharing an edge
    const at = (f, corner) => ins[f][faces[f].indexOf(corner)];
    for (let f = 0; f < 6; f++) for (let g = f + 1; g < 6; g++) {
      if (nb && (f === 1 || g === 1)) continue;
      const sh2 = faces[f].filter(c => faces[g].includes(c));
      if (sh2.length !== 2) continue;
      const qf = faces[f], i0 = qf.indexOf(sh2[0]), i1 = qf.indexOf(sh2[1]);
      // order the shared edge as it runs in face f (counter-clockwise); the strip runs the other way round
      let c0 = sh2[0], c1 = sh2[1];
      if ((i0 + 1) % 4 !== i1) { c0 = sh2[1]; c1 = sh2[0]; }
      this.quadN(at(f, c1), at(f, c0), at(g, c0), at(g, c1), fn[f], fn[f], fn[g], fn[g], mats[f === 0 ? g : f]);
    }
    // corner triangles
    const cornerFaces = c => [0, 1, 2, 3, 4, 5].filter(f => faces[f].includes(c));
    for (let c = 0; c < 8; c++) {
      if (nb && c < 4) continue;
      const fs = cornerFaces(c), A0 = at(fs[0], c), A1 = at(fs[1], c), A2 = at(fs[2], c);
      const nn = cross(sub(A1, A0), sub(A2, A0)), cen = sub(A0, [x + dx / 2, y + h / 2, z + dz / 2]);
      const m3 = mats[fs.find(f => f > 1) ?? fs[0]];
      if (dot(nn, cen) >= 0) this.triN(A0, A1, A2, fn[fs[0]], fn[fs[1]], fn[fs[2]], m3); else this.triN(A0, A2, A1, fn[fs[0]], fn[fs[2]], fn[fs[1]], m3);
    }
    return this;
  }

  // ── bevelled extrusion of a 2D polygon ──
  _prism(pts, w0, w1, map, mat, o) {
    let n = pts.length, ar = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
    if (ar < 0) pts = pts.slice().reverse();
    const t = o.t ?? 1, mt = asM(mat);
    let cu = 0, cv = 0;
    for (const q of pts) { cu += q[0] / n; cv += q[1] / n; }
    if (o.tc) { cu = o.tc[0]; cv = o.tc[1]; }
    const su = o.s ? o.s[0] : 0, sv = o.s ? o.s[1] : 0;
    const top = pts.map(q => [cu + (q[0] - cu) * t + su, cv + (q[1] - cv) * t + sv]);
    const bv = Math.min(o.b ?? 0.03, Math.abs(w1 - w0) * 0.3);
    // 2D inset of a polygon by distance b (mitre, clamped)
    const inset = (P, b) => P.map((p, i) => {
      const a = P[(i + n - 1) % n], c = P[(i + 1) % n];
      let e1x = p[0] - a[0], e1y = p[1] - a[1], e2x = c[0] - p[0], e2y = c[1] - p[1];
      const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1; e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
      // inward normals of a counter-clockwise polygon: (-ey, ex)
      const n1x = -e1y, n1y = e1x, n2x = -e2y, n2y = e2x;
      let mx = n1x + n2x, my = n1y + n2y; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
      const cosh = Math.max(0.35, mx * n1x + my * n1y), k = Math.min(b / cosh, l1 * 0.45, l2 * 0.45);
      return [p[0] + mx * k, p[1] + my * k];
    });
    const dir = map(0, 0, 1), org = map(0, 0, 0), wn = norm(sub(dir, org));          // extrusion direction
    const wflip = (w1 - w0) < 0 ? -1 : 1;
    // check handedness of the mapping: does a counter-clockwise polygon face +w?
    const e1 = sub(map(1, 0, 0), org), e2 = sub(map(0, 1, 0), org), hand = dot(cross(e1, e2), wn) > 0 ? 1 : -1;
    const lo = Math.min(w0, w1), hi = Math.max(w0, w1);
    const P0 = pts, P1 = top, I0 = bv ? inset(P0, bv) : P0, I1 = bv ? inset(P1, bv) : P1;
    const A = P0.map(q => map(q[0], q[1], lo + (bv && !o.n0 ? bv : 0))), B = P1.map(q => map(q[0], q[1], hi - (bv && !o.n1 ? bv : 0)));
    const CA = I0.map(q => map(q[0], q[1], lo)), CB = I1.map(q => map(q[0], q[1], hi));
    const nLo = mul(wn, -1), nHi = wn;
    // side normals per edge, smoothed across shallow corners
    const en = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; const nn = cross(sub(A[j], A[i]), sub(B[i], A[i])); en.push(norm(hand > 0 ? nn : mul(nn, -1))); }
    const cs = Math.cos((o.crease ?? 40) * DEG);
    const vnorm = (i, e) => {            // normal at polygon vertex i for edge e (e = i or i-1)
      const o2 = e === i ? (i + n - 1) % n : i;
      const a = en[e], b = en[o2];
      return dot(a, b) >= cs ? norm(add(a, b)) : a;
    };
    const ms = asM(o.cs ?? mt), m0 = asM(o.c0 ?? mt), m1 = asM(o.c1 ?? mt), sb = o.sub;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, na = vnorm(i, i), nb2 = vnorm(j, i);
      const mm = o.cf ? asM(o.cf(i) || ms) : ms;
      if (hand < 0) {
        if (sb) this.quadS(A[j], A[i], B[i], B[j], mm, sb); else this.quadN(A[j], A[i], B[i], B[j], nb2, na, na, nb2, mm);
        if (bv && !o.n0) this.quadN(CA[j], CA[i], A[i], A[j], nLo, nLo, na, nb2, mm);
        if (bv && !o.n1) this.quadN(B[j], B[i], CB[i], CB[j], nb2, na, nHi, nHi, mm);
      } else {
        if (sb) this.quadS(A[i], A[j], B[j], B[i], mm, sb); else this.quadN(A[i], A[j], B[j], B[i], na, nb2, nb2, na, mm);
        if (bv && !o.n0) this.quadN(CA[i], CA[j], A[j], A[i], nLo, nLo, nb2, na, mm);
        if (bv && !o.n1) this.quadN(B[i], B[j], CB[j], CB[i], na, nb2, nHi, nHi, mm);
      }
    }
    const fs = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], q[1])), []);
    for (const f of fs) {
      let i = f[0], j = f[1], k = f[2];
      const cr = (pts[j][0] - pts[i][0]) * (pts[k][1] - pts[i][1]) - (pts[j][1] - pts[i][1]) * (pts[k][0] - pts[i][0]);
      if ((cr < 0) !== (hand < 0)) { const s = j; j = k; k = s; }
      if (!o.n0) this.triN(CA[i], CA[k], CA[j], nLo, nLo, nLo, m0);
      if (!o.n1) this.triN(CB[i], CB[j], CB[k], nHi, nHi, nHi, m1);
    }
    void wflip;
    return this;
  }
  // polygon [[x,z]..] in plan, extruded y..y+h  (o.c1 top material, o.c0 bottom, o.cs sides, o.t top scale, o.b bevel, o.n0/o.n1 skip caps)
  ext(pts, y, h, mat, o = {}) { return this._prism(pts, y, y + h, (u, v, w) => [u, w, v], mat, o); }
  // side profile [[z,y]..] extruded along x from x0 to x1
  prof(pts, x0, x1, mat, o = {}) { return this._prism(pts, Math.min(x0, x1), Math.max(x0, x1), (u, v, w) => [w, v, u], mat, o); }
  // front profile [[x,y]..] extruded along z from z0 to z1
  profz(pts, z0, z1, mat, o = {}) { return this._prism(pts, Math.min(z0, z1), Math.max(z0, z1), (u, v, w) => [u, v, w], mat, o); }

  // ── ellipsoid (centre). o.hemi upper half only, o.n lon, o.m lat, o.cap closes a hemisphere, o.cf(i,j) ──
  sph(x, y, z, rx, ry, rz, mat, o = {}) {
    const n = o.n || 10, m = o.m || (o.hemi ? 3 : 6), top = o.hemi ? Math.PI / 2 : Math.PI, R = [];
    for (let i = 0; i <= m; i++) {
      const row = [], ph = top * i / m, sp = Math.sin(ph), cp = Math.cos(ph);
      for (let j = 0; j < n; j++) { const th = -2 * Math.PI * j / n + (o.tw || 0); row.push([x + sp * Math.cos(th) * rx, y + cp * ry, z + sp * Math.sin(th) * rz]); }
      R.push(row);
    }
    this.surface(R, mat, { cu: true, crease: o.crease ?? 60, cf: o.cf });
    if (o.hemi && o.cap) this.cap(R[m], o.cc ?? mat);
    return this;
  }
  // displaced icosphere: o.lv subdivision (0..2), o.d(nx,ny,nz) -> radius factor, o.crease, o.cf(vertexDir) -> colour factor
  blob(x, y, z, rx, ry, rz, mat, o = {}) {
    const { v, f } = ico(o.lv ?? 1), d = o.d, mt = asM(mat);
    const P = v.map(q => { const k = d ? d(q[0], q[1], q[2]) : 1; return [x + q[0] * rx * k, y + q[1] * ry * k, z + q[2] * rz * k]; });
    return this.mesh(P, f, mt, { crease: o.crease ?? 70, vm: o.vm ? i => o.vm(v[i], P[i]) : null });
  }
  // indexed triangle mesh with crease-aware smooth normals. o.vm(vertexIndex) -> colour factor
  mesh(P, faces, mat, o = {}) {
    const mt = asM(mat), cs = Math.cos((o.crease ?? 50) * DEG), nf = faces.length, FN = new Array(nf), FU = new Array(nf), inc = P.map(() => []);
    for (let i = 0; i < nf; i++) { const [a, b, c] = faces[i], nn = cross(sub(P[b], P[a]), sub(P[c], P[a])); FN[i] = nn; FU[i] = norm(nn); inc[a].push(i); inc[b].push(i); inc[c].push(i); }
    const vn = (vi, fi) => { const u = FU[fi], acc = [0, 0, 0]; for (const g of inc[vi]) if (dot(FU[g], u) >= cs) { acc[0] += FN[g][0]; acc[1] += FN[g][1]; acc[2] += FN[g][2]; } return norm(acc); };
    const vm = o.vm;
    for (let i = 0; i < nf; i++) {
      const [a, b, c] = faces[i], k0 = this.K.length;
      if (this.triN(P[a], P[b], P[c], vn(a, i), vn(b, i), vn(c, i), mt) && vm) {
        const fa = vm(a), fb = vm(b), fc = vm(c), ord = this.fl ? [fa, fc, fb] : [fa, fb, fc], K = this.K;
        for (let q = 0; q < 3; q++) { const fq = ord[q], kk = k0 + q * 3; if (typeof fq === 'number') { K[kk] *= fq; K[kk + 1] *= fq; K[kk + 2] *= fq; } else { K[kk] *= fq[0]; K[kk + 1] *= fq[1]; K[kk + 2] *= fq[2]; } }
      }
    }
    return this;
  }

  // ── flat helpers ──
  // upward facing painted quad, o.r yaw, o.sub grid
  flat(x, y, z, w, d, mat, o = {}) {
    if (o.r) return this.at([x, y, z], [0, o.r, 0], () => this.flat(0, 0, 0, w, d, mat, { ...o, r: 0 }));
    const a = w / 2, b = d / 2;
    return o.sub ? this.quadS([x - a, y, z - b], [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], mat, o.sub) : this.quad([x - a, y, z - b], [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], mat);
  }
  // grid of +Z facing quads (cells, louvres, windows). centred x, bottom y
  cells(x, y, z, w, h, nx, ny, mat, o = {}) {
    const gap = o.gap ?? 0.2, cw = w / nx, ch = h / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x0 = x - w / 2 + i * cw + cw * gap / 2, x1 = x0 + cw * (1 - gap), y0 = y + j * ch + ch * (o.gapy ?? gap) / 2, y1 = y0 + ch * (1 - (o.gapy ?? gap));
      this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], o.cf ? o.cf(i, j) : mat);
    }
    return this;
  }
  // flat ring / disc facing +Y
  ring(x, y, z, r0, r1, mat, n = 16) {
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, p = (r, t) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      if (r0 > 1e-6) this.quad(p(r0, a), p(r0, b), p(r1, b), p(r1, a), mat); else this.tri(p(0, a), p(r1, b), p(r1, a), mat);
    }
    return this;
  }
}

// ───────────────────────────── baking: ambient occlusion + weathering → BufferGeometry ─────────────────────────────
// 20 well spread directions (vertices of a dodecahedron)
const DIRS = (() => {
  const p = (1 + Math.sqrt(5)) / 2, q = 1 / p, d = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) d.push([a, b, c]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) d.push([0, a * q, b * p], [a * q, b * p, 0], [a * p, 0, b * q]);
  return d.map(norm);
})();
const TS = [0.75, 1.7, 3.0, 5.0, 8.0, 12.0];          // sample distances along a ray, in voxels
const TMAX = 14, NTS = TS.length;

// weathering per surface id: [noise amplitude, dust factor, AO strength]
const WX = [
  [0.13, 1.0, 1.0],   // 0 paint
  [0.08, 0.8, 1.0],   // 1 metal
  [0.12, 0.7, 1.0],   // 2 concrete / plaster
  [0.00, 0.3, 0.6],   // 3 glass
  [0.08, 1.3, 1.0],   // 4 rubber / tracks
  [0.10, 0.8, 0.9],   // 5 fabric / skin
  [0.10, 0.4, 0.9],   // 6 asphalt / slab
  [0.16, 0.0, 1.1],   // 7 foliage
  [0.12, 0.6, 1.0],   // 8 wood
];
// optional ids of the photoreal material set (anything else falls back to paint)
WX[12] = [0.12, 0.7, 1.0];   // painted plaster / stucco
WX[13] = [0.10, 0.9, 1.0];   // corrugated sheet
WX[14] = [0.14, 0.5, 1.0];   // clay roof tiles
WX[15] = [0.10, 0.5, 0.9];   // roof felt / bitumen
WX[16] = [0.12, 0.8, 1.0];   // rusty steel
WX[17] = [0.10, 0.8, 0.9];   // sandbags / hessian
WX[18] = [0.14, 0.7, 1.0];   // stone / masonry
WX[19] = [0.12, 0.5, 0.8];   // camo net
WX[20] = [0.12, 0.3, 0.9];   // bare earth / compacted soil
const DUST = C(0x9c8c6a);

const _aoCache = new Map();

// parts: [{ g, pos:[x,y,z], cast?:bool, recv?:bool }]
// o: { key, ground: y | null, vs, ao (strength), refine (default true), maxTris, dust:{c,h,a,top} | null, noise, nf }
export function bake(parts, o = {}) {
  const ground = o.ground === undefined ? 0 : o.ground, aoS = o.ao ?? 1.15;
  let hit = o.key ? _aoCache.get(o.key) : null;
  if (hit && (hit.n0.length !== parts.length || hit.n0.some((n, i) => n !== parts[i].g.L.length))) hit = null;
  let ao;
  if (hit) {
    parts.forEach((p, i) => {
      const dead = new Set();
      for (const op of hit.ops[i]) { splitTri(p.g, op[0], op[1]); dead.add(op[0]); }
      if (dead.size) { const Q = p.g.Q; for (let k = 0; k < Q.length; k++) if (dead.has(Q[k]) || dead.has(Q[k] + 3)) Q[k] = -1; }
    });
    ao = hit.ao;
  }
  else {
    const n0 = parts.map(p => p.g.L.length);
    const r = aoS > 0 ? computeAO(parts, ground, o) : { ao: parts.map(p => new Float32Array(p.g.L.length).fill(1)), ops: parts.map(() => []) };
    ao = r.ao;
    if (o.key) _aoCache.set(o.key, { n0, ops: r.ops, ao });
  }
  const dust = o.dust === null ? null : { c: DUST, h: 0.8, a: 0.3, top: 0.05, ...(o.dust || {}) };
  const dc = dust && C(dust.c), nAmp = o.noise ?? 1, nf = o.nf ?? 0.9;
  return parts.map((part, pi) => {
    const g = part.g, P = g.P, N = g.N, K = g.K, L = g.L, Sf = g.S, F = g.F, n = L.length, A = ao[pi], py = part.pos[1], px = part.pos[0], pz = part.pos[2];
    const pos = new Float32Array(P), nor = new Float32Array(N), col = new Float32Array(n * 3), glw = new Float32Array(L), srf = new Float32Array(Sf);
    const fac = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = i * 3, s = Sf[i], w = WX[s] || WX[0];
      let r = K[j], gg = K[j + 1], b = K[j + 2];
      if (L[i] < 0.3) {
        const x = P[j] + px, y = P[j + 1] + py, z = P[j + 2] + pz;
        let f = 1;
        if (!(F[i] & 4)) {
          if (w[0] && nAmp) f *= 1 + (fbm3(x * nf + 11.3, y * nf * 1.3 + 4.1, z * nf + 7.7) - 0.5) * 2 * w[0] * nAmp;
          if (dust && w[1]) {
            let k = 0;
            if (ground !== null) { const t = 1 - Math.min(1, Math.max(0, (y - ground) / dust.h)); k = t * t * dust.a; }
            const ny = N[j + 1]; if (ny > 0.3) k += dust.top * (ny - 0.3) / 0.7;
            k = Math.min(0.85, k * w[1]);
            if (k > 0) { r += (dc[0] - r) * k; gg += (dc[1] - gg) * k; b += (dc[2] - b) * k; }
          }
        }
        const a = F[i] & 1 ? A[i] : 1, st = w[2] * aoS;
        const occ = (1 - a) * st, fa = Math.max(0.2, 1 - occ * 0.85);
        f *= fa;
        // occluded areas drift slightly warm and dirty
        r *= f * (1 - occ * 0.04); gg *= f * (1 - occ * 0.07); b *= f * (1 - occ * 0.12);
        fac[i] = fa;
      } else fac[i] = 1;
      col[j] = r; col[j + 1] = gg; col[j + 2] = b;
    }
    // pick the quad diagonal that hides AO interpolation creases
    for (const q of g.Q) {
      if (q < 0) continue;
      // slots: a b c a c d
      const fa = fac[q], fb = fac[q + 1], fc = fac[q + 2], fd = fac[q + 5];
      if (Math.abs(fa - fc) > Math.abs(fb - fd) + 0.02) {
        cp(pos, 3, q + 5, q + 2); cp(nor, 3, q + 5, q + 2); cp(col, 3, q + 5, q + 2); glw[q + 2] = glw[q + 5]; srf[q + 2] = srf[q + 5];
        cp(pos, 3, q + 1, q + 3); cp(nor, 3, q + 1, q + 3); cp(col, 3, q + 1, q + 3); glw[q + 3] = glw[q + 1]; srf[q + 3] = srf[q + 1];
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('glow', new THREE.BufferAttribute(glw, 1));
    geo.setAttribute('surf', new THREE.BufferAttribute(srf, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  });
}
function cp(a, s, from, to) { for (let k = 0; k < s; k++) a[to * s + k] = a[from * s + k]; }

// split triangle t (first vertex index) of builder g. mask: bit0 edge v0-v1, bit1 edge v1-v2, bit2 edge v2-v0.
// The first child replaces the triangle, the others are appended. Returns the list of child triangle starts.
function splitTri(g, t, mask) {
  const P = g.P, N = g.N, K = g.K, L = g.L, Sf = g.S, F = g.F;
  const rd = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], K[i * 3], K[i * 3 + 1], K[i * 3 + 2], L[i], Sf[i], F[i]];
  const md = (a, b) => {
    const nx = a[3] + b[3], ny = a[4] + b[4], nz = a[5] + b[5], l = Math.hypot(nx, ny, nz) || 1;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, nx / l, ny / l, nz / l, (a[6] + b[6]) / 2, (a[7] + b[7]) / 2, (a[8] + b[8]) / 2, (a[9] + b[9]) / 2, a[10], a[11]];
  };
  const v0 = rd(t), v1 = rd(t + 1), v2 = rd(t + 2);
  const m0 = mask & 1 ? md(v0, v1) : null, m1 = mask & 2 ? md(v1, v2) : null, m2 = mask & 4 ? md(v2, v0) : null;
  let ch;
  switch (mask) {
    case 7: ch = [[v0, m0, m2], [m0, v1, m1], [m2, m1, v2], [m0, m1, m2]]; break;
    case 1: ch = [[v0, m0, v2], [m0, v1, v2]]; break;
    case 2: ch = [[v0, v1, m1], [v0, m1, v2]]; break;
    case 4: ch = [[v0, v1, m2], [m2, v1, v2]]; break;
    case 3: ch = [[m0, v1, m1], [v0, m0, m1], [v0, m1, v2]]; break;
    case 6: ch = [[m2, m1, v2], [v0, v1, m1], [v0, m1, m2]]; break;
    case 5: ch = [[v0, m0, m2], [m0, v1, v2], [m0, v2, m2]]; break;
    default: return [];
  }
  const starts = [];
  for (let c = 0; c < ch.length; c++) {
    const at = c === 0 ? t : L.length; starts.push(at);
    for (let q = 0; q < 3; q++) {
      const v = ch[c][q], i = at + q, j = i * 3;
      P[j] = v[0]; P[j + 1] = v[1]; P[j + 2] = v[2]; N[j] = v[3]; N[j + 1] = v[4]; N[j + 2] = v[5]; K[j] = v[6]; K[j + 1] = v[7]; K[j + 2] = v[8]; L[i] = v[9]; Sf[i] = v[10]; F[i] = v[11];
    }
  }
  return starts;
}

function computeAO(parts, ground, o) {
  // bounds of the casting geometry (model space)
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, any = false;
  for (const part of parts) {
    if (part.cast === false) continue;
    const P = part.g.P, F = part.g.F, px = part.pos[0], py = part.pos[1], pz = part.pos[2];
    for (let i = 0, n = F.length; i < n; i++) {
      if (!(F[i] & 2)) continue;
      const x = P[i * 3] + px, y = P[i * 3 + 1] + py, z = P[i * 3 + 2] + pz;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; any = true;
    }
  }
  const out = parts.map(p => new Float32Array(p.g.L.length).fill(1)), ops = parts.map(() => []);
  if (!any) return { ao: out, ops };
  if (ground !== null && y0 < ground - 0.3) y0 = ground - 0.3;          // foundations below ground do not matter
  const ext = Math.max(x1 - x0, y1 - y0, z1 - z0);
  const vs = o.vs ?? Math.min(0.26, Math.max(0.05, ext / 72)), iv = 1 / vs, pad = 2;
  const ox = x0 - pad * vs, oy = y0 - pad * vs, oz = z0 - pad * vs;
  const nx = Math.ceil((x1 - x0) * iv) + 2 * pad + 1, ny = Math.ceil((y1 - y0) * iv) + 2 * pad + 1, nz = Math.ceil((z1 - z0) * iv) + 2 * pad + 1;
  const g0 = new Uint8Array(nx * ny * nz);
  // voxelize by sampling the triangles
  for (const part of parts) {
    if (part.cast === false) continue;
    const P = part.g.P, F = part.g.F, px = part.pos[0] - ox, py = part.pos[1] - oy, pz = part.pos[2] - oz;
    for (let t = 0, n = F.length; t < n; t += 3) {
      if (!(F[t] & 2)) continue;
      const j = t * 3;
      const ax = (P[j] + px) * iv, ay = (P[j + 1] + py) * iv, az = (P[j + 2] + pz) * iv;
      const bx = (P[j + 3] + px) * iv, by = (P[j + 4] + py) * iv, bz = (P[j + 5] + pz) * iv;
      const cx = (P[j + 6] + px) * iv, cy = (P[j + 7] + py) * iv, cz = (P[j + 8] + pz) * iv;
      const e1 = Math.hypot(bx - ax, by - ay, bz - az), e2 = Math.hypot(cx - ax, cy - ay, cz - az), e3 = Math.hypot(cx - bx, cy - by, cz - bz);
      const m = Math.max(1, Math.ceil(Math.max(e1, e2, e3) / 0.85)), im = 1 / m;
      for (let a = 0; a <= m; a++) for (let b = 0; b <= m - a; b++) {
        const u = a * im, v = b * im, w = 1 - u - v;
        const X = ax * w + bx * u + cx * v | 0, Y = ay * w + by * u + cy * v | 0, Z = az * w + bz * u + cz * v | 0;
        if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz) g0[(Z * ny + Y) * nx + X] = 1;
      }
    }
  }
  // two coarser levels holding coverage estimates (0..255)
  const mip = (src, sx, sy, sz, norm2) => {
    const mx = (sx + 1) >> 1, my = (sy + 1) >> 1, mz = (sz + 1) >> 1, d = new Uint8Array(mx * my * mz), cnt = new Uint16Array(mx * my * mz);
    for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) { const ro = (z * sy + y) * sx, rd = ((z >> 1) * my + (y >> 1)) * mx; for (let x = 0; x < sx; x++) cnt[rd + (x >> 1)] += src[ro + x]; }
    for (let i = 0; i < d.length; i++) d[i] = Math.min(255, cnt[i] * norm2);
    return [d, mx, my, mz];
  };
  const [g1, n1x, n1y, n1z] = mip(g0, nx, ny, nz, 64);              // 4 of 8 voxels = a wall = opaque
  const g1c = new Uint8Array(g1.length); for (let i = 0; i < g1.length; i++) g1c[i] = Math.min(4, g1[i] >> 6);
  const [g2, n2x, n2y, n2z] = mip(g1c, n1x, n1y, n1z, 16);          // 16 of 64
  const gy = ground === null ? -1e9 : (ground - oy) * iv;
  const ND = DIRS.length;
  // occlusion of a point (voxel coordinates) with unit normal
  const memo = new Map();
  const aoAt = (x, y, z, nX, nY, nZ) => {
    const key = ((((Math.round(x * 8) + 2048) & 4095) * 4096 + ((Math.round(y * 8) + 2048) & 4095)) * 4096 + ((Math.round(z * 8) + 2048) & 4095)) * 4096
      + (Math.round((nX + 1) * 7.5) * 256 + Math.round((nY + 1) * 7.5) * 16 + Math.round((nZ + 1) * 7.5));
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const v = aoRaw(x, y, z, nX, nY, nZ);
    memo.set(key, v);
    return v;
  };
  const aoRaw = (x, y, z, nX, nY, nZ) => {
    const off = 1.3 / Math.max(Math.abs(nX), Math.abs(nY), Math.abs(nZ), 0.5);
    const sx = x + nX * off, sy = y + nY * off, sz = z + nZ * off;
    let wsum = 0, osum = 0;
    for (let d = 0; d < ND; d++) {
      const D = DIRS[d], cs = D[0] * nX + D[1] * nY + D[2] * nZ;
      if (cs < 0.22) continue;
      let tr = 1;
      for (let k = 0; k < NTS; k++) {
        const t = TS[k], X = sx + D[0] * t, Y = sy + D[1] * t, Z = sz + D[2] * t;
        let a = 0;
        if (Y < gy) a = 1;
        else {
          const h = off + t * cs;
          if (h < 3.4) { const xi = X | 0, yi = Y | 0, zi = Z | 0; if (X >= 0 && Y >= 0 && Z >= 0 && xi < nx && yi < ny && zi < nz) a = g0[(zi * ny + yi) * nx + xi]; }
          else if (h < 6.8) { const xi = X >> 1, yi = Y >> 1, zi = Z >> 1; if (X >= 0 && Y >= 0 && Z >= 0 && xi < n1x && yi < n1y && zi < n1z) a = g1[(zi * n1y + yi) * n1x + xi] * 0.0039216; }
          else { const xi = X >> 2, yi = Y >> 2, zi = Z >> 2; if (X >= 0 && Y >= 0 && Z >= 0 && xi < n2x && yi < n2y && zi < n2z) a = g2[(zi * n2y + yi) * n2x + xi] * 0.0039216; }
        }
        if (a > 0) { tr *= 1 - a * (1 - t / TMAX); if (tr < 0.03) break; }
      }
      wsum += cs; osum += cs * (1 - tr);
    }
    return wsum > 0 ? 1 - osum / wsum : 1;
  };
  let total0 = 0; for (const p of parts) total0 += p.g.L.length / 3;
  const maxAll = o.maxTris ?? 1e9, extra = Math.max(0, Math.min(maxAll - total0, Math.max(total0 * 0.3, 1400)));
  let total = 0, maxTris = 0;
  const refine = o.refine !== false, minLen = o.minLen ?? 4.2, thr = o.thr ?? 0.085;
  for (let pi = 0; pi < parts.length; pi++) {
    const part = parts[pi];
    if (part.recv === false) continue;
    const g = part.g, P = g.P, N = g.N, F = g.F, L = g.L, px = part.pos[0] - ox, py = part.pos[1] - oy, pz = part.pos[2] - oz;
    const A = new Array(L.length);
    total = L.length / 3; maxTris = total + extra * total / total0;          // every part gets its share of the refinement budget
    for (let i = 0, n = L.length; i < n; i++) {
      if (!(F[i] & 1) || L[i] >= 0.3) { A[i] = 1; continue; }
      const j = i * 3;
      A[i] = aoAt((P[j] + px) * iv, (P[j + 1] + py) * iv, (P[j + 2] + pz) * iv, N[j], N[j + 1], N[j + 2]);
    }
    if (refine) {
      // adaptive refinement: split long edges whose midpoint occlusion differs from the interpolated value
      const op = ops[pi], qDead = new Set();
      let from = 0;
      const edge = (i, j) => {
        const a = i * 3, b = j * 3;
        const dx = P[a] - P[b], dy = P[a + 1] - P[b + 1], dz = P[a + 2] - P[b + 2];
        if ((dx * dx + dy * dy + dz * dz) * iv * iv < minLen * minLen) return -1;
        let nX = N[a] + N[b], nY = N[a + 1] + N[b + 1], nZ = N[a + 2] + N[b + 2]; const l = Math.hypot(nX, nY, nZ) || 1; nX /= l; nY /= l; nZ /= l;
        const am = aoAt(((P[a] + P[b]) / 2 + px) * iv, ((P[a + 1] + P[b + 1]) / 2 + py) * iv, ((P[a + 2] + P[b + 2]) / 2 + pz) * iv, nX, nY, nZ);
        return Math.abs(am - (A[i] + A[j]) / 2) > thr ? am : -1;
      };
      for (let pass = 0; pass < 3 && total < maxTris; pass++) {
        const nT = L.length;
        let did = false;
        for (let t = from; t < nT && total < maxTris; t += 3) {
          if (!(F[t] & 1) || L[t] >= 0.3 || L[t + 1] >= 0.3 || L[t + 2] >= 0.3) continue;
          const e0 = edge(t, t + 1), e1 = edge(t + 1, t + 2), e2 = edge(t + 2, t);
          const mask = (e0 >= 0 ? 1 : 0) | (e1 >= 0 ? 2 : 0) | (e2 >= 0 ? 4 : 0);
          if (!mask) continue;
          const a0 = A[t], a1 = A[t + 1], a2 = A[t + 2];
          const st = splitTri(g, t, mask);
          op.push([t, mask]); qDead.add(t); did = true; total += st.length - 1;
          let ch;
          switch (mask) {
            case 7: ch = [[a0, e0, e2], [e0, a1, e1], [e2, e1, a2], [e0, e1, e2]]; break;
            case 1: ch = [[a0, e0, a2], [e0, a1, a2]]; break;
            case 2: ch = [[a0, a1, e1], [a0, e1, a2]]; break;
            case 4: ch = [[a0, a1, e2], [e2, a1, a2]]; break;
            case 3: ch = [[e0, a1, e1], [a0, e0, e1], [a0, e1, a2]]; break;
            case 6: ch = [[e2, e1, a2], [a0, a1, e1], [a0, e1, e2]]; break;
            default: ch = [[a0, e0, e2], [e0, a1, a2], [e0, a2, e2]]; break;
          }
          for (let c = 0; c < st.length; c++) { A[st[c]] = ch[c][0]; A[st[c] + 1] = ch[c][1]; A[st[c] + 2] = ch[c][2]; }
        }
        if (!did) break;
        from = 0;
      }
      if (qDead.size) { const Q = g.Q; for (let k = 0; k < Q.length; k++) if (qDead.has(Q[k]) || qDead.has(Q[k] + 3)) Q[k] = -1; }
    }
    out[pi] = Float32Array.from(A);
  }
  if (o.onAO) o.onAO((x, y, z, nX, nY, nZ) => aoAt((x - ox) * iv, (y - oy) * iv, (z - oz) * iv, nX, nY, nZ));
  return { ao: out, ops };
}
