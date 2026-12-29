// Seven Fronts — models v1 (first pass). Fallback for keys that models v2 has not replaced yet.
// buildModel(key, pal) -> { nodes:[{name,pos,geo}], muzzle, height, walk? } ; +Z is front, +Y up.
import * as THREE from 'three';

// ───────────────────────────── colour helpers (linear working space) ─────────────────────────────
const _col = new THREE.Color();
const _cc = new Map();
function C(c) {
  if (Array.isArray(c)) return c;
  let v = _cc.get(c);
  if (!v) { _col.setHex(c); v = [_col.r, _col.g, _col.b]; _cc.set(c, v); }
  return v;
}
const mix = (a, b, t) => { a = C(a); b = C(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const sh = (a, f) => { a = C(a); return [a[0] * f, a[1] * f, a[2] * f]; };

const TRACK = 0x1f1f21, RUBBER = 0x242427, STEEL = 0x7d8288, DSTEEL = 0x3d4046, BLACK = 0x141416;
const GLASS = 0x4f8fb8, WARM = 0xffd68a, CYAN = 0x58e2ff, LAMP = 0xfff1c4, FIRE = 0xff8a30, RED = 0xff3524, GREEN = 0x6dff8a;
const CONC = 0xa39f94, CONC_D = 0x74716a, ASPH = 0x414347, SANDBAG = 0xb09a6c, WOOD = 0x80603a, WHITE = 0xe9e6dc;
const TILE = 0xad4a31, SANDST = 0xcdb78c, ROCK = 0x8a7f6c, SKIN = 0xc9976e, YELLOW = 0xe3b324, BOOT = 0x2a2622, DIRT = 0x8c7650;
const GREY_L = 0xb4b8bc, GREY_M = 0x868b90, GREY_D = 0x565a60;

function rng(seed) {
  let a = (seed | 0) + 0x9e3779b9 | 0;
  return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ───────────────────────────── geometry builder DSL ─────────────────────────────
const _eu = new THREE.Euler();
function xf(e, p) {
  const x = p[0], y = p[1], z = p[2];
  return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
}
// ring helpers for loft(): rings are CCW seen from +Z, sections ordered by increasing z
const rr = (z, w, y0, y1, wt = w, xo = 0) => [[xo - w / 2, y0, z], [xo + w / 2, y0, z], [xo + wt / 2, y1, z], [xo - wt / 2, y1, z]];
const r6 = (z, wb, y0, wm, ym, wt, y1) => [[-wb / 2, y0, z], [wb / 2, y0, z], [wm / 2, ym, z], [wt / 2, y1, z], [-wt / 2, y1, z], [-wm / 2, ym, z]];
const re = (z, rx, ry, cy, n = 8, cx = 0) => {
  const r = [];
  for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + Math.PI / n + i * 2 * Math.PI / n; r.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, z]); }
  return r;
};

class G {
  constructor() { this.P = []; this.K = []; this.L = []; this.M = null; }
  get tris() { return this.P.length / 9; }
  scl(k) { for (let i = 0; i < this.P.length; i++) this.P[i] *= k; return this; }
  tri(a, b, c, col, gl = 0) {
    const M = this.M;
    if (M) { a = xf(M, a); b = xf(M, b); c = xf(M, c); }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    const k = C(col);
    this.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.K.push(k[0], k[1], k[2], k[0], k[1], k[2], k[0], k[1], k[2]);
    this.L.push(gl, gl, gl);
  }
  quad(a, b, c, d, col, gl) { this.tri(a, b, c, col, gl); this.tri(a, c, d, col, gl); }
  at(p, r, fn) {
    const prev = this.M;
    const m = new THREE.Matrix4().makeRotationFromEuler(_eu.set(r[0], r[1], r[2], 'YXZ'));
    m.setPosition(p[0], p[1], p[2]);
    const e = m.elements.slice();
    if (prev) { // e = prev * m
      const o = new THREE.Matrix4().fromArray(prev).multiply(m);
      this.M = o.elements.slice();
    } else this.M = e;
    fn(this);
    this.M = prev;
    return this;
  }
  // box: (x,z) centre, y = bottom. o.t top scale (n or [sx,sz]), o.s top shift [dx,dz], o.r rotation about base centre,
  // o.ct top colour, o.cf front(+z) colour, o.g glow, o.gf glow of front face only
  box(x, y, z, w, h, d, col, o = {}) {
    if (o.r) { const r = o.r; return this.at([x, y, z], r, () => this.box(0, 0, 0, w, h, d, col, { ...o, r: null })); }
    const t = o.t ?? 1, sx = Array.isArray(t) ? t[0] : t, sz = Array.isArray(t) ? t[1] : t;
    const dx = o.s ? o.s[0] : 0, dz = o.s ? o.s[1] : 0, gl = o.g || 0;
    const a = w / 2, b = d / 2, A = a * sx, B = b * sz, Y = y + h;
    const p = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b],
      [x - A + dx, Y, z - B + dz], [x + A + dx, Y, z - B + dz], [x + A + dx, Y, z + B + dz], [x - A + dx, Y, z + B + dz]];
    this.quad(p[4], p[7], p[6], p[5], o.ct ?? col, gl);
    if (!o.nb) this.quad(p[0], p[1], p[2], p[3], col, gl);
    this.quad(p[3], p[2], p[6], p[7], o.cf ?? col, o.gf ?? gl);
    this.quad(p[1], p[0], p[4], p[5], o.cb ?? col, gl);
    this.quad(p[2], p[1], p[5], p[6], col, gl);
    this.quad(p[0], p[3], p[7], p[4], col, gl);
    return this;
  }
  _prism(pts, w0, w1, map, col, o) {
    const n = pts.length;
    let ar = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
    if (ar < 0) pts = pts.slice().reverse();
    const t = o.t ?? 1, gl = o.g || 0;
    let cu = 0, cv = 0;
    for (const q of pts) { cu += q[0] / n; cv += q[1] / n; }
    if (o.tc) { cu = o.tc[0]; cv = o.tc[1]; }
    const su = o.s ? o.s[0] : 0, sv = o.s ? o.s[1] : 0;
    const A = pts.map(q => map(q[0], q[1], w0));
    const B = pts.map(q => map(cu + (q[0] - cu) * t + su, cv + (q[1] - cv) * t + sv, w1));
    const fs = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], q[1])), []);
    for (const f of fs) {
      let i = f[0], j = f[1], k = f[2];
      const cr = (pts[j][0] - pts[i][0]) * (pts[k][1] - pts[i][1]) - (pts[j][1] - pts[i][1]) * (pts[k][0] - pts[i][0]);
      if (cr < 0) { const s = j; j = k; k = s; }
      if (!o.n0) this.tri(A[i], A[j], A[k], o.c0 ?? col, gl);
      this.tri(B[i], B[k], B[j], o.c1 ?? col, gl);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(A[i], B[i], B[j], A[j], o.cs ?? col, gl); }
    return this;
  }
  // polygon [[x,z]..] in plan, extruded y..y+h  (o.c1 = top colour, o.t top scale)
  ext(pts, y, h, col, o = {}) { return this._prism(pts, y, y + h, (u, v, w) => [u, w, v], col, o); }
  // side profile [[z,y]..] extruded along x from x0 to x1
  prof(pts, x0, x1, col, o = {}) { return this._prism(pts, Math.min(x0, x1), Math.max(x0, x1), (u, v, w) => [w, v, u], col, o); }
  // front profile [[x,y]..] extruded along z from z0 to z1
  profz(pts, z0, z1, col, o = {}) { return this._prism(pts.map(q => [q[1], q[0]]), Math.min(z0, z1), Math.max(z0, z1), (u, v, w) => [v, u, w], col, o); }
  // loft through rings (see rr/r6/re). o.cf(face, seg) -> colour override
  loft(rings, col, o = {}) {
    const n = rings[0].length, gl = o.g || 0;
    for (let s = 0; s < rings.length - 1; s++) {
      const A = rings[s], B = rings[s + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const c = (o.cf && o.cf(i, s)) || col;
        this.quad(A[i], A[j], B[j], B[i], c, gl);
      }
    }
    if (o.caps !== false) {
      const A = rings[0], B = rings[rings.length - 1];
      for (let i = 1; i < n - 1; i++) { this.tri(A[0], A[i + 1], A[i], o.c0 ?? col, o.g0 ?? gl); this.tri(B[0], B[i], B[i + 1], o.c1 ?? col, o.g1 ?? gl); }
    }
    return this;
  }
  // n-gon strut / cylinder / cone between two points. o.n sides, o.r2 end radius, o.caps, o.c1/o.g1 end cap colour+glow
  tube(a, b, r, col, o = {}) {
    const n = o.n || 4, r2 = o.r2 ?? r, gl = o.g || 0;
    let wx = b[0] - a[0], wy = b[1] - a[1], wz = b[2] - a[2];
    const L = Math.hypot(wx, wy, wz) || 1; wx /= L; wy /= L; wz /= L;
    let ux, uy, uz;
    if (Math.abs(wy) < 0.99) { ux = wz; uy = 0; uz = -wx; } else { ux = 1; uy = 0; uz = 0; } // u = Y x w
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const vx = wy * uz - wz * uy, vy = wz * ux - wx * uz, vz = wx * uy - wy * ux;
    const A = [], B = [], off = o.roll ?? Math.PI / n;
    for (let i = 0; i < n; i++) {
      const t = off + i * 2 * Math.PI / n, c = Math.cos(t), s = Math.sin(t);
      const dx = c * ux + s * vx, dy = c * uy + s * vy, dz = c * uz + s * vz;
      A.push([a[0] + dx * r, a[1] + dy * r, a[2] + dz * r]);
      B.push([b[0] + dx * r2, b[1] + dy * r2, b[2] + dz * r2]);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(A[i], A[j], B[j], B[i], col, gl); }
    if (o.caps !== false) for (let i = 1; i < n - 1; i++) {
      this.tri(A[0], A[i + 1], A[i], o.c0 ?? col, o.g0 ?? gl);
      this.tri(B[0], B[i], B[i + 1], o.c1 ?? col, o.g1 ?? gl);
    }
    return this;
  }
  // cylinder from base point along axis 'x'|'y'|'z'
  cyl(x, y, z, r, len, ax, col, o = {}) {
    const b = ax === 'x' ? [x + len, y, z] : ax === 'z' ? [x, y, z + len] : [x, y + len, z];
    return this.tube([x, y, z], b, r, col, { n: 8, ...o });
  }
  // ellipsoid (centre). o.hemi top half only, o.n lon, o.m lat, o.j jitter fn () -> 0..1, o.ja amplitude
  sph(x, y, z, rx, ry, rz, col, o = {}) {
    const n = o.n || 8, m = o.m || (o.hemi ? 2 : 4), gl = o.g || 0, top = o.hemi ? Math.PI / 2 : Math.PI;
    const P = [];
    for (let i = 0; i <= m; i++) {
      const row = [], ph = top * i / m;
      for (let j = 0; j < n; j++) {
        const th = 2 * Math.PI * j / n + (o.tw || 0);
        let k = 1;
        if (o.j) k = 1 + (o.j() - 0.5) * 2 * (o.ja ?? 0.25);
        const pole = i === 0 || (!o.hemi && i === m);
        if (pole) k = 1;
        row.push([x + Math.sin(ph) * Math.cos(th) * rx * k, y + Math.cos(ph) * ry * k, z + Math.sin(ph) * Math.sin(th) * rz * k]);
      }
      P.push(row);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      this.quad(P[i][j], P[i][j2], P[i + 1][j2], P[i + 1][j], o.cf ? o.cf(i, j) || col : col, gl);
    }
    if (o.hemi && o.cap) for (let j = 1; j < n - 1; j++) this.tri(P[m][0], P[m][j], P[m][j + 1], col, gl);
    return this;
  }
  // upward facing painted quad (single sided), o.r yaw
  flat(x, y, z, w, d, col, o = {}) {
    if (o.r) return this.at([x, y, z], [0, o.r, 0], () => this.flat(0, 0, 0, w, d, col, { ...o, r: 0 }));
    const a = w / 2, b = d / 2;
    return this.quad([x - a, y, z - b], [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], col, o.g || 0), this;
  }
  // grid of +Z facing quads (cells / windows). centred x, bottom y
  cells(x, y, z, w, h, nx, ny, col, o = {}) {
    const gap = o.gap ?? 0.2, cw = w / nx, ch = h / ny, gl = o.g || 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x0 = x - w / 2 + i * cw + cw * gap / 2, x1 = x0 + cw * (1 - gap), y0 = y + j * ch + ch * gap / 2, y1 = y0 + ch * (1 - gap);
      this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], o.cf ? o.cf(i, j) : col, gl);
    }
    return this;
  }
  // painted ring on the ground
  ring(x, y, z, r0, r1, col, n = 16, gl = 0) {
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
      const p = (r, t) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.quad(p(r0, a), p(r0, b), p(r1, b), p(r1, a), col, gl);
    }
    return this;
  }
  // bake to BufferGeometry. o.y = node pivot height (for ground AO), o.ao = AO height (0 = none)
  geo(o = {}) {
    const P = this.P, K = this.K, n = P.length / 3;
    const pos = new Float32Array(P), col = new Float32Array(n * 3), nor = new Float32Array(n * 3), glow = new Float32Array(this.L);
    const yo = o.y || 0, aoH = o.ao ?? 0.8, aoMin = o.aoMin ?? 0.68;
    for (let i = 0; i < n; i += 3) {
      const a = i * 3;
      const ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const face = ny < -0.35 ? 0.68 : ny > 0.6 ? 1.1 : 1;
      for (let k = 0; k < 3; k++) {
        const q = a + k * 3;
        nor[q] = nx; nor[q + 1] = ny; nor[q + 2] = nz;
        let f = face;
        if (aoH > 0 && glow[i + k] < 0.3 && ny < 0.6) {
          let t = Math.min(1, Math.max(0, (P[q + 1] + yo) / aoH)); t = t * t * (3 - 2 * t);
          f *= aoMin + (1 - aoMin) * t;
        } else if (glow[i + k] >= 0.3) f = 1;
        col[q] = K[q] * f; col[q + 1] = K[q + 1] * f; col[q + 2] = K[q + 2] * f;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// ───────────────────────────── shared kit ─────────────────────────────
function tracks(g, o) {
  const { x, w = 0.58, len, h = 0.76, z = 0, n = 6, hub = GREY_D } = o;
  const L = len / 2, r = o.wr ?? h * 0.34;
  for (const s of [-1, 1]) {
    const pts = [[z - L + 0.32, 0], [z + L - 0.42, 0], [z + L, h * 0.5], [z + L - 0.04, h * 0.82], [z + L - 0.3, h], [z - L + 0.26, h], [z - L, h * 0.74], [z - L, h * 0.42]];
    g.prof(pts, s * x - w / 2, s * x + w / 2, TRACK);
    const z0 = z - L + 0.42 + r * 0.6, z1 = z + L - 0.55 - r * 0.6;
    for (let i = 0; i < n; i++) {
      const zc = z0 + (z1 - z0) * i / (n - 1);
      g.tube([s * x, r + 0.04, zc], [s * (x + w / 2 + 0.04), r + 0.04, zc], r, hub, { n: 8, c0: hub });
      g.tube([s * (x + w / 2 + 0.04), r + 0.04, zc], [s * (x + w / 2 + 0.08), r + 0.04, zc], r * 0.4, sh(hub, 1.5), { n: 6 });
    }
    g.tube([s * x, h * 0.62, z + L - 0.3], [s * (x + w / 2 + 0.04), h * 0.62, z + L - 0.3], h * 0.26, hub, { n: 8 });
    g.tube([s * x, h * 0.6, z - L + 0.3], [s * (x + w / 2 + 0.04), h * 0.6, z - L + 0.3], h * 0.26, hub, { n: 8 });
  }
}
function wheels(g, x, zs, r, w, hub = GREY_D) {
  for (const zc of zs) for (const s of [-1, 1]) {
    g.tube([s * (x - w / 2), r, zc], [s * (x + w / 2), r, zc], r, RUBBER, { n: 10 });
    g.tube([s * (x + w / 2), r, zc], [s * (x + w / 2 + 0.04), r, zc], r * 0.55, hub, { n: 8 });
  }
}
function antenna(g, x, y, z, h, tip) {
  g.tube([x, y, z], [x, y + h, z], 0.02, BLACK, { n: 3, caps: false });
  if (tip) g.box(x, y + h, z, 0.07, 0.07, 0.07, tip, { g: 2 });
}
function soldier(pal, o, pose) {
  const g = new G();
  const u = o.uni, v = o.vest, a = pose * 0.62;
  for (const s of [-1, 1]) g.at([s * 0.15, 0.68, 0], [s * a, 0, 0], () => {
    g.box(0, -0.56, 0, 0.21, 0.6, 0.24, o.pants ?? u, { t: 1.12 });
    g.box(0, -0.68, 0.05, 0.23, 0.15, 0.38, BOOT);
  });
  g.box(0, 0.62, 0, 0.5, 0.16, 0.28, sh(u, 0.9));
  g.box(0, 0.76, 0, 0.56, 0.44, 0.33, v, { t: [1.06, 0.92] });
  g.box(0, 0.8, 0.17, 0.4, 0.17, 0.09, sh(v, 0.75));
  if (o.pack) g.box(0, 0.8, -0.25, 0.4, 0.42, 0.2, o.pack, { t: 0.85 });
  g.box(0, 1.2, 0.01, 0.3, 0.3, 0.31, SKIN);
  // head gear
  if (o.head === 'helmet') {
    g.sph(0, 1.4, 0, 0.25, 0.22, 0.26, o.helm, { hemi: true, n: 8, m: 2, cap: true });
    g.tube([0, 1.4, 0], [0, 1.47, 0], 0.262, pal.accent, { n: 8, r2: 0.245, roll: 0, caps: false });
    if (o.nvg) { g.box(0, 1.42, 0.22, 0.22, 0.1, 0.1, BLACK); g.box(0, 1.43, 0.27, 0.18, 0.07, 0.04, GREEN, { g: 2 }); }
  } else {
    g.box(0, 1.38, -0.01, 0.34, 0.17, 0.36, o.helm, { t: 0.85 });   // head wrap
    g.box(0, 1.39, 0, 0.36, 0.07, 0.38, pal.accent);              // head band
    g.box(0, 1.2, -0.14, 0.33, 0.2, 0.1, o.helm);
    if (o.mask) g.box(0, 1.2, 0.11, 0.32, 0.13, 0.13, o.helm);
  }
  g.box(-0.31, 1.02, 0, 0.06, 0.12, 0.2, pal.accent);            // arm band (team colour)
  let muzzle;
  if (o.weapon === 'tube') {
    const tc = o.tubeCol, L = o.tubeLen || 1.0;
    g.tube([0.33, 1.14, 0], [0.34, 1.22, 0.3], 0.085, u); g.box(0.34, 1.18, 0.3, 0.1, 0.1, 0.1, SKIN);
    g.tube([-0.33, 1.14, 0], [0.12, 1.16, 0.34], 0.08, u);
    g.tube([0.3, 1.36, -L * 0.45], [0.3, 1.36, L * 0.55], 0.1, tc, { n: 6 });
    g.tube([0.3, 1.36, L * 0.55], [0.3, 1.36, L * 0.55 + 0.1], 0.13, BLACK, { n: 6, c1: DSTEEL });
    g.tube([0.3, 1.36, -L * 0.45 - 0.08], [0.3, 1.36, -L * 0.45], 0.13, BLACK, { n: 6 });
    g.box(0.16, 1.38, 0.2, 0.14, 0.16, 0.2, DSTEEL); g.box(0.16, 1.42, 0.3, 0.1, 0.08, 0.03, CYAN, { g: 1.5 });
    if (o.tripod) for (const s of [-1, 1]) g.tube([0.3, 1.3, -0.1], [0.3 + s * 0.1, 1.08, -0.5], 0.025, BLACK, { n: 3 });
    muzzle = [0.3, 1.36, L * 0.55 + 0.1];
  } else {
    const wc = o.gun || BLACK, x = 0.1, y = 0.93;
    g.tube([0.33, 1.14, 0], [0.31, 0.9, 0.1], 0.085, u); g.tube([0.31, 0.9, 0.1], [0.14, 0.92, 0.3], 0.075, u);
    g.tube([-0.33, 1.14, 0], [-0.27, 0.93, 0.26], 0.085, u); g.tube([-0.27, 0.93, 0.26], [0.02, 0.95, 0.52], 0.075, u);
    g.box(0.14, 0.87, 0.3, 0.1, 0.1, 0.1, SKIN); g.box(0.03, 0.9, 0.54, 0.1, 0.1, 0.1, SKIN);
    g.box(x, y, 0.36, 0.075, 0.12, 0.62, wc);
    g.box(x, y, 0.0, 0.07, 0.1, 0.2, o.stock || wc);
    g.box(x, y - 0.17, 0.4, 0.06, 0.19, 0.1, wc, { r: [o.ak ? -0.35 : 0, 0, 0] });
    if (o.ak) g.box(x, y - 0.01, 0.56, 0.085, 0.1, 0.22, WOOD);
    g.box(x, y + 0.12, 0.34, 0.05, 0.06, 0.16, DSTEEL);
    const bl = o.sup ? 1.0 : 0.94;
    g.tube([x, y + 0.07, 0.66], [x, y + 0.07, bl], o.sup ? 0.05 : 0.03, o.sup ? DSTEEL : wc, { n: 4 });
    muzzle = [x, y + 0.07, bl];
  }
  if (pose) for (let i = 1; i < g.P.length; i += 3) g.P[i] -= 0.1;      // stride: body dips so the feet stay near the ground
  return { g, muzzle };
}
function soldierModel(pal, o) {
  const st = soldier(pal, o, 0);
  return { nodes: [['hull', [0, 0, 0], st.g]], muzzle: st.muzzle, height: 1.7, walk: [soldier(pal, o, 1).g.geo(), soldier(pal, o, -1).g.geo()] };
}

const D = {};

// ───────────────────────────── infantry ─────────────────────────────
D.rifle = p => soldierModel(p, { uni: p.main, vest: p.dark, helm: mix(p.main, p.dark, 0.4), head: 'helmet', pack: mix(p.dark, p.main, 0.3), weapon: 'rifle' });
D.spike = p => soldierModel(p, { uni: p.main, vest: p.dark, helm: mix(p.main, p.dark, 0.4), head: 'helmet', pack: p.dark, weapon: 'tube', tubeCol: mix(p.dark, 0x30382c, 0.5), tubeLen: 1.05 });
D.commando = p => soldierModel(p, { uni: mix(p.dark, BLACK, 0.35), vest: mix(p.dark, BLACK, 0.7), helm: mix(p.dark, BLACK, 0.6), head: 'helmet', nvg: true, weapon: 'rifle', sup: true });
D.militant = p => soldierModel(p, { uni: p.main, pants: mix(p.main, p.dark, 0.5), vest: p.dark, helm: mix(BLACK, p.dark, 0.3), head: 'wrap', mask: true, weapon: 'rifle', ak: true, stock: WOOD, gun: 0x2a2a2c });
D.kornet = p => soldierModel(p, { uni: p.main, pants: mix(p.main, p.dark, 0.5), vest: p.dark, helm: p.light, head: 'wrap', weapon: 'tube', tubeCol: mix(p.dark, 0x4a5038, 0.5), tubeLen: 1.25, tripod: true, pack: p.dark });

// ───────────────────────────── ground vehicles ─────────────────────────────
function truckCab(g, z0, z1, w, y0, h, col, o = {}) {
  const sl = o.slope ?? 0.28, hb = h * (o.belt ?? 0.48);
  g.prof([[z0, y0], [z1, y0], [z1, y0 + hb], [z1 - sl, y0 + h], [z0, y0 + h]], -w / 2, w / 2, col);
  // windshield on the sloped face
  const n = Math.hypot(sl, h - hb), ny = sl / n * 0.03, nz = (h - hb) / n * 0.03, m = 0.08;
  const a = [z1 - sl * 0.12, y0 + hb + (h - hb) * 0.12], b = [z1 - sl * 0.9, y0 + hb + (h - hb) * 0.9];
  const gl = o.glass ?? GLASS;
  g.quad([-w / 2 + m, a[1] + ny, a[0] + nz], [w / 2 - m, a[1] + ny, a[0] + nz], [w / 2 - m, b[1] + ny, b[0] + nz], [-w / 2 + m, b[1] + ny, b[0] + nz], gl, 0.5);
  for (const s of [-1, 1]) g.box(s * w / 2, y0 + hb + 0.06, (z0 + z1 - sl) / 2 + 0.03, 0.06, (h - hb) * 0.72, (z1 - z0 - sl) * 0.7, gl, { g: 0.5 });
  // lamps + bumper
  for (const s of [-1, 1]) g.box(s * (w / 2 - 0.2), y0 + 0.12, z1, 0.2, 0.13, 0.06, LAMP, { g: 1.6 });
  g.box(0, y0 - 0.08, z1 + 0.04, w + 0.06, 0.2, 0.16, o.bumper ?? DSTEEL);
}

D.truck = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  wheels(g, 0.72, [1.4, -0.75, -1.5], 0.42, 0.32, d);
  g.box(0, 0.45, -0.05, 1.1, 0.28, 4.0, DSTEEL);
  truckCab(g, 0.95, 2.0, 1.76, 0.62, 1.3, m);
  g.box(0, 1.92, 1.4, 1.3, 0.08, 0.7, l);
  g.box(0.6, 1.0, 0.75, 0.12, 1.5, 0.12, DSTEEL); g.box(0.6, 2.5, 0.75, 0.16, 0.1, 0.16, BLACK); // exhaust
  g.box(0, 0.72, -0.62, 1.8, 0.16, 2.95, d);
  for (const s of [-1, 1]) g.box(s * 0.87, 0.88, -0.62, 0.06, 0.4, 2.95, m);
  g.box(0, 0.88, -2.08, 1.8, 0.4, 0.06, m);
  const tarp = mix(l, 0xcfc8a8, 0.35);
  g.loft([r6(-2.06, 1.72, 1.2, 1.74, 1.75, 1.05, 2.12), r6(-1.25, 1.72, 1.2, 1.74, 1.75, 1.05, 2.12), r6(-0.85, 1.72, 1.2, 1.74, 1.75, 1.05, 2.12), r6(0.82, 1.72, 1.2, 1.74, 1.75, 1.05, 2.12)],
    tarp, { cf: (f, s) => s === 1 ? a : f === 3 ? sh(tarp, 1.08) : null, c0: sh(tarp, 0.45) });
  g.box(-0.45, 0.88, -1.75, 0.6, 0.5, 0.5, WOOD); g.box(0.4, 0.88, -1.7, 0.55, 0.38, 0.55, mix(WOOD, d, 0.4));
  for (const s of [-1, 1]) g.box(s * 0.7, 0.6, 0.35, 0.3, 0.3, 0.7, d);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1.5, 2], height: 2.3 };
};

function skirts(g, x, y, h, z0, z1, n, col, col2) {
  const dz = (z1 - z0) / n;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) g.box(s * x, y, z0 + dz * (i + 0.5), 0.08, h, dz - 0.05, i % 2 ? col2 : col);
}

D.merkava = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 1.08, w: 0.6, len: 5.3, h: 0.78, n: 6, hub: mix(d, GREY_D, 0.5) });
  g.prof([[-2.6, 0.3], [2.2, 0.3], [2.62, 0.7], [2.62, 0.85], [-2.6, 0.85]], -0.8, 0.8, d);
  g.prof([[-2.7, 0.72], [2.72, 0.72], [2.72, 0.84], [0.9, 1.2], [-2.7, 1.2]], -1.38, 1.38, m);
  skirts(g, 1.4, 0.36, 0.42, -2.6, 2.4, 7, mix(m, d, 0.25), mix(m, d, 0.4));
  for (const s of [-1, 1]) g.box(s * 1.445, 0.5, 0.4, 0.03, 0.2, 0.3, a);
  g.box(0.55, 1.03, 1.55, 0.9, 0.05, 0.75, d, { r: [0.205, 0, 0] });               // engine grille on the glacis
  g.box(-0.7, 1.1, 1.15, 0.55, 0.08, 0.5, mix(m, l, 0.4), { r: [0.205, 0, 0] });      // driver hatch
  g.box(1.2, 1.2, -0.2, 0.3, 0.14, 1.6, mix(m, d, 0.3)); g.box(-1.2, 1.2, -1.9, 0.3, 0.18, 1.2, mix(m, d, 0.3));
  g.box(0, 0.75, -2.74, 1.0, 0.42, 0.1, d);                                           // rear door
  for (const s of [-1, 1]) { g.box(s * 0.95, 0.8, -2.82, 0.7, 0.36, 0.26, mix(d, m, 0.4)); g.box(s * 1.2, 0.95, 2.74, 0.2, 0.1, 0.05, LAMP, { g: 1.5 }); }
  // turret — long wedge, set to the rear
  const tl = mix(m, l, 0.55);
  t.loft([r6(-1.8, 1.5, 0.3, 1.95, 0.45, 1.6, 0.62), r6(-1.0, 2.0, 0.04, 2.56, 0.36, 2.0, 0.74), r6(0.3, 2.1, 0.04, 2.62, 0.36, 1.9, 0.76),
    r6(1.55, 1.1, 0.04, 1.5, 0.3, 0.95, 0.5), r6(2.15, 0.5, 0.1, 0.7, 0.26, 0.45, 0.36)], m, { cf: f => f === 3 ? tl : f === 0 ? d : (f === 1 || f === 5) ? mix(m, d, 0.3) : null });
  t.box(0, 0.12, 2.05, 0.5, 0.34, 0.4, d);
  t.tube([0, 0.3, 2.1], [0, 0.3, 3.5], 0.115, mix(m, d, 0.2), { n: 8 });
  t.tube([0, 0.3, 3.1], [0, 0.3, 3.6], 0.15, m, { n: 8 });
  t.tube([0, 0.3, 3.6], [0, 0.3, 4.75], 0.085, mix(m, d, 0.35), { n: 8 });
  t.tube([0, 0.3, 4.75], [0, 0.3, 4.9], 0.105, d, { n: 8, c1: BLACK });
  for (const s of [-1, 1]) {                                                        // APS radar panels + launchers
    t.box(s * 1.22, 0.38, 0.75, 0.07, 0.3, 0.48, GREY_L, { r: [0, s * 0.38, s * 0.35] });
    t.box(s * 1.05, 0.38, -1.25, 0.07, 0.28, 0.42, GREY_L, { r: [0, -s * 0.3, s * 0.3] });
    t.box(s * 0.82, 0.74, -0.55, 0.3, 0.16, 0.36, d);
    t.box(s * 1.0, 0.45, 1.25, 0.14, 0.16, 0.3, d, { r: [0, s * 0.5, 0] });          // smoke dischargers
  }
  t.box(0.5, 0.75, 0.35, 0.42, 0.34, 0.42, mix(m, d, 0.3)); t.box(0.5, 0.87, 0.57, 0.3, 0.16, 0.03, CYAN, { g: 1.2 });
  t.box(-0.45, 0.75, -0.1, 0.62, 0.1, 0.62, mix(m, d, 0.2)); t.box(-0.45, 0.85, 0.2, 0.08, 0.14, 0.7, BLACK);
  t.box(0.1, 0.72, 1.0, 0.16, 0.14, 0.2, d); t.tube([0.1, 0.8, 1.0], [0.1, 0.8, 1.9], 0.03, BLACK, { n: 4 });
  t.box(0, 0.63, -1.45, 1.1, 0.03, 0.5, a);                                           // ID panel
  t.box(0, 0.36, -2.02, 1.8, 0.3, 0.42, mix(d, m, 0.3)); t.box(0, 0.66, -2.02, 1.5, 0.12, 0.3, mix(l, WOOD, 0.3));
  for (let i = -4; i <= 4; i++) {                                                   // chain-and-ball curtain under the bustle
    t.tube([i * 0.2, 0.36, -2.14], [i * 0.2, 0.14, -2.14], 0.022, BLACK, { n: 3, caps: false });
    t.box(i * 0.2, 0.03, -2.14, 0.12, 0.12, 0.12, STEEL, { r: [0, 0.78, 0] });
  }
  antenna(t, -0.8, 0.7, -1.5, 1.3); antenna(t, 0.85, 0.7, -1.4, 1.0);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.2, -0.45], t]], muzzle: [0, 0.3, 4.9], height: 2.35 };
};

D.abrams = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 1.08, w: 0.6, len: 5.45, h: 0.78, n: 7, hub: mix(d, GREY_D, 0.5) });
  g.prof([[-2.7, 0.3], [2.3, 0.3], [2.72, 0.7], [2.72, 0.85], [-2.7, 0.85]], -0.8, 0.8, d);
  g.prof([[-2.8, 0.72], [2.4, 0.72], [2.8, 0.9], [1.5, 1.16], [-2.8, 1.2]], -1.38, 1.38, m);
  skirts(g, 1.4, 0.4, 0.5, -2.5, 2.3, 7, mix(m, d, 0.2), mix(m, d, 0.3));
  g.box(0, 1.2, -2.05, 2.2, 0.05, 1.3, d);                                              // engine deck + rear grilles
  g.at([0, 0, 0], [0, Math.PI, 0], () => g.cells(0, 0.78, 2.83, 2.2, 0.36, 3, 1, BLACK, { gap: 0.12 }));
  for (const s of [-1, 1]) { g.box(s * 1.15, 0.98, 2.7, 0.22, 0.1, 0.06, LAMP, { g: 1.5 }); g.box(s * 1.25, 1.2, -0.3, 0.26, 0.1, 2.0, mix(m, d, 0.25)); }
  g.box(0, 1.1, 1.7, 0.6, 0.08, 0.45, mix(m, l, 0.4), { r: [0.2, 0, 0] });
  const tl = mix(m, l, 0.5);
  t.loft([rr(-1.95, 2.3, 0.14, 0.66, 2.2), rr(-0.7, 2.7, 0, 0.72, 2.5), rr(0.55, 2.7, 0, 0.72, 2.4), rr(1.55, 1.5, 0.02, 0.56, 1.3)], m, { cf: f => f === 2 ? tl : f === 0 ? d : null });
  t.box(0, 0.1, 1.5, 0.7, 0.4, 0.4, d);
  t.tube([0, 0.3, 1.6], [0, 0.3, 3.3], 0.1, mix(m, d, 0.3), { n: 8 });
  t.tube([0, 0.3, 3.0], [0, 0.3, 3.7], 0.15, m, { n: 8 });
  t.tube([0, 0.3, 3.7], [0, 0.3, 4.8], 0.09, mix(m, d, 0.3), { n: 8, c1: BLACK });
  t.box(0, 0.14, -2.25, 2.3, 0.42, 0.5, mix(d, m, 0.35)); t.box(0, 0.56, -2.25, 1.9, 0.14, 0.4, mix(l, WOOD, 0.4));
  t.box(0.6, 0.72, -0.2, 0.7, 0.12, 0.7, mix(m, d, 0.25)); t.box(-0.6, 0.72, -0.3, 0.6, 0.08, 0.6, mix(m, d, 0.25));
  t.box(0.6, 0.84, 0.05, 0.14, 0.14, 0.16, BLACK); t.tube([0.6, 0.92, 0.1], [0.6, 0.92, 1.1], 0.035, BLACK, { n: 4 });
  t.box(-0.75, 0.72, 0.55, 0.36, 0.4, 0.36, mix(m, d, 0.3)); t.box(-0.75, 0.88, 0.74, 0.24, 0.18, 0.03, CYAN, { g: 1.2 });
  for (const s of [-1, 1]) t.box(s * 1.33, 0.3, 0.2, 0.12, 0.22, 0.5, d);
  t.box(0, 0.73, -1.3, 1.2, 0.03, 0.5, a);
  antenna(t, -1.0, 0.66, -1.8, 1.3); antenna(t, 1.0, 0.66, -1.8, 1.3);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.2, 0.15], t]], muzzle: [0, 0.3, 4.8], height: 2.3 };
};

D.t72 = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 1.05, w: 0.55, len: 5.0, h: 0.72, n: 6, wr: 0.3, hub: mix(d, GREY_D, 0.4) });
  g.prof([[-2.45, 0.3], [2.1, 0.3], [2.5, 0.62], [2.5, 0.8], [-2.45, 0.8]], -0.8, 0.8, d);
  g.prof([[-2.55, 0.66], [2.25, 0.66], [2.6, 0.82], [1.35, 1.1], [-2.55, 1.1]], -1.34, 1.34, m);
  for (const s of [-1, 1]) { g.box(s * 1.36, 0.52, 0.4, 0.06, 0.2, 3.2, mix(d, RUBBER, 0.5)); g.box(s * 1.12, 1.1, -0.9, 0.4, 0.16, 1.9, mix(m, d, 0.3)); g.box(s * 1.0, 0.92, 2.55, 0.16, 0.12, 0.08, LAMP, { g: 1.4 }); }
  g.prof([[1.55, 1.07], [2.3, 0.9], [2.3, 0.98], [1.55, 1.17]], -1.0, 1.0, d);        // splash board
  g.box(0, 1.1, -1.9, 1.7, 0.06, 1.0, d);
  for (const s of [-1, 1]) g.tube([s * 0.08, 1.02, -2.72], [s * 1.1, 1.02, -2.72], 0.25, mix(m, d, 0.15), { n: 8 }); // fuel drums
  g.tube([-1.15, 0.62, -2.62], [1.15, 0.62, -2.62], 0.12, WOOD, { n: 6 });           // unditching log
  // round low turret
  const tc = mix(m, l, 0.3);
  t.tube([0, 0, 0], [0, 0.12, 0], 1.12, d, { n: 10 });
  t.sph(0, 0.1, 0, 1.2, 0.62, 1.3, m, { hemi: true, n: 10, m: 3, cf: i => i === 0 ? tc : null });
  for (let i = -2; i <= 2; i++) { const an = i * 0.36; t.box(Math.sin(an) * 1.08, 0.2, Math.cos(an) * 1.18, 0.3, 0.22, 0.12, mix(m, d, 0.4), { r: [-0.5, an, 0] }); }
  t.box(0, 0.2, 1.15, 0.4, 0.3, 0.3, d);
  t.tube([0, 0.34, 1.2], [0, 0.34, 3.0], 0.085, mix(m, d, 0.3), { n: 8 });
  t.tube([0, 0.34, 2.75], [0, 0.34, 3.25], 0.13, m, { n: 8 });
  t.tube([0, 0.34, 3.25], [0, 0.34, 4.55], 0.075, mix(m, d, 0.3), { n: 8, c1: BLACK });
  t.box(0.62, 0.42, 0.95, 0.3, 0.26, 0.22, d); t.box(0.62, 0.46, 1.07, 0.22, 0.18, 0.03, WARM, { g: 1.4 }); // IR searchlight
  t.tube([-0.5, 0.6, -0.2], [-0.5, 0.82, -0.2], 0.3, mix(m, d, 0.3), { n: 8 }); t.box(-0.5, 0.86, -0.1, 0.1, 0.12, 0.7, BLACK); t.tube([-0.5, 0.92, 0.2], [-0.5, 0.92, 0.9], 0.03, BLACK, { n: 3 });
  t.box(0.55, 0.6, -0.3, 0.5, 0.08, 0.5, mix(m, d, 0.25));
  t.box(0, 0.25, -1.4, 1.3, 0.34, 0.4, mix(d, m, 0.4)); t.tube([-1.0, 0.5, -1.0], [-1.0, 0.5, 0.6], 0.09, mix(m, d, 0.4), { n: 6 }); // stowage + snorkel
  t.box(0, 0.6, -1.36, 0.9, 0.03, 0.34, a); t.flat(0, 0.735, -0.45, 0.5, 0.5, a);
  antenna(t, 0.7, 0.5, -0.9, 1.4);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.1, 0.25], t]], muzzle: [0, 0.34, 4.55], height: 2.1 };
};

D.bmp = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 0.94, w: 0.46, len: 4.6, h: 0.6, n: 6, wr: 0.24, hub: mix(d, GREY_D, 0.4) });
  g.prof([[-2.3, 0.25], [1.8, 0.25], [2.4, 0.6], [-2.3, 0.6]], -0.72, 0.72, d);
  g.prof([[-2.38, 0.56], [2.0, 0.56], [2.42, 0.72], [0.75, 1.14], [-2.2, 1.18], [-2.38, 1.0]], -1.2, 1.2, m, { c1: m });
  for (let i = 0; i < 4; i++) g.box(0, 0.82 + i * 0.075, 2.0 - i * 0.3, 2.0, 0.035, 0.08, mix(m, d, 0.5), { r: [0.24, 0, 0] }); // ribbed glacis
  for (const s of [-1, 1]) {
    g.box(s * 1.22, 0.5, -0.1, 0.05, 0.14, 4.2, mix(m, d, 0.4));
    g.box(s * 0.55, 0.62, -2.42, 0.85, 0.5, 0.14, mix(m, d, 0.25), { t: 0.85 });   // bulged rear doors
    g.box(s * 0.7, 1.17, -1.3, 0.5, 0.05, 0.6, mix(m, d, 0.3));
    g.box(s * 0.95, 0.8, 2.3, 0.16, 0.1, 0.06, LAMP, { g: 1.4 });
  }
  g.box(-0.55, 1.13, 1.0, 0.5, 0.08, 0.45, mix(m, l, 0.4)); g.box(0.6, 1.14, 1.15, 0.7, 0.05, 0.5, d);
  g.flat(0, 1.2, -1.95, 1.2, 0.4, a);
  t.tube([0, 0, 0], [0, 0.42, 0], 0.7, m, { n: 10, r2: 0.46, c1: mix(m, l, 0.4) });
  t.box(0, 0.12, 0.5, 0.3, 0.22, 0.3, d);
  t.tube([0, 0.24, 0.55], [0, 0.24, 2.4], 0.05, mix(m, d, 0.4), { n: 6, c1: BLACK });
  t.tube([0, 0.24, 1.9], [0, 0.24, 2.25], 0.075, d, { n: 6 });
  t.box(0, 0.42, 0.15, 0.1, 0.16, 0.6, d); t.tube([0, 0.66, -0.25], [0, 0.66, 0.95], 0.085, mix(m, d, 0.2), { n: 6, c1: a }); // ATGM on rail
  t.box(-0.25, 0.42, -0.15, 0.36, 0.07, 0.36, mix(m, d, 0.3)); t.box(0.3, 0.42, 0.1, 0.16, 0.14, 0.2, BLACK);
  antenna(t, 0.3, 0.4, -0.35, 1.2);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.16, 0.1], t]], muzzle: [0, 0.24, 2.4], height: 1.95 };
};

D.namer = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 1.05, w: 0.58, len: 4.9, h: 0.8, n: 6, hub: mix(d, GREY_D, 0.5) });
  g.prof([[-2.4, 0.3], [2.0, 0.3], [2.42, 0.7], [2.42, 0.85], [-2.4, 0.85]], -0.78, 0.78, d);
  g.loft([rr(-2.5, 2.7, 0.74, 1.7, 2.3), rr(-2.2, 2.7, 0.74, 1.86, 2.3), rr(0.9, 2.7, 0.74, 1.8, 2.3), rr(2.2, 2.7, 0.74, 1.0, 2.4), rr(2.5, 2.7, 0.74, 0.9, 2.6)], m,
    { cf: f => f === 2 ? mix(m, l, 0.45) : f === 0 ? d : null });
  skirts(g, 1.37, 0.36, 0.44, -2.4, 2.3, 6, mix(m, d, 0.25), mix(m, d, 0.4));
  for (const s of [-1, 1]) { g.box(s * 1.42, 0.5, 0.3, 0.03, 0.2, 0.3, a); g.box(s * 1.1, 1.0, 2.5, 0.2, 0.1, 0.05, LAMP, { g: 1.5 }); }
  g.box(0, 0.8, -2.52, 1.5, 0.85, 0.08, mix(m, d, 0.35)); g.box(0, 1.05, -2.57, 0.5, 0.3, 0.04, d);   // rear ramp
  g.box(0.55, 1.45, 1.5, 0.9, 0.05, 0.7, d, { r: [0.56, 0, 0] });                    // engine grille
  g.box(-0.7, 1.84, 0.3, 0.6, 0.1, 0.6, mix(m, d, 0.25)); g.box(-0.7, 1.84, -1.2, 0.7, 0.08, 0.8, mix(m, d, 0.25)); g.box(0.6, 1.84, -1.5, 0.7, 0.08, 0.7, mix(m, d, 0.25));
  g.box(-0.7, 1.94, 0.55, 0.4, 0.14, 0.08, GLASS, { g: 0.5 });
  g.flat(0.1, 1.89, -2.0, 1.0, 0.35, a);
  antenna(g, -1.0, 1.8, -2.2, 1.2); antenna(g, 1.0, 1.8, -2.2, 0.9);
  // remote turret
  t.box(0, 0, 0, 1.3, 0.14, 1.3, d, { t: 0.9 });
  t.loft([rr(-0.75, 1.0, 0.12, 0.62, 0.9), rr(0.2, 1.1, 0.12, 0.66, 0.9), rr(0.85, 0.6, 0.14, 0.5, 0.5)], m, { cf: f => f === 2 ? mix(m, l, 0.5) : null });
  t.tube([0, 0.38, 0.8], [0, 0.38, 2.5], 0.06, mix(m, d, 0.4), { n: 6, c1: BLACK }); t.tube([0, 0.38, 0.8], [0, 0.38, 1.4], 0.1, d, { n: 6 });
  t.box(0.36, 0.66, 0.0, 0.3, 0.28, 0.34, mix(m, d, 0.3)); t.box(0.36, 0.76, 0.18, 0.2, 0.14, 0.03, CYAN, { g: 1.2 });
  t.box(-0.55, 0.3, 0.1, 0.16, 0.24, 0.8, d);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0.2, 1.84, -0.25], t]], muzzle: [0, 0.38, 2.5], height: 2.75 };
};

D.d9 = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const steel = mix(DSTEEL, d, 0.3);
  for (const s of [-1, 1]) {
    g.prof([[-1.75, 0], [1.5, 0], [1.85, 0.25], [1.8, 0.52], [-0.5, 1.32], [-0.9, 1.32], [-1.92, 0.5], [-1.95, 0.2]], s * 0.72, s * 1.36, TRACK);
    g.prof([[-1.5, 0.2], [1.45, 0.2], [1.5, 0.42], [-0.62, 1.0], [-0.8, 1.0], [-1.55, 0.42]], s * 1.0, s * 1.4, mix(m, d, 0.25));
    g.tube([s * 1.36, 1.02, -0.7], [s * 1.44, 1.02, -0.7], 0.24, d, { n: 8 });
    for (const z of [-1.2, -0.4, 0.4, 1.15]) g.tube([s * 1.4, 0.3, z], [s * 1.44, 0.3, z], 0.13, d, { n: 6 });
    g.tube([s * 1.5, 0.45, 0.1], [s * 1.5, 0.4, 2.15], 0.11, m, { n: 4 });           // push arm
    g.tube([s * 0.55, 1.6, 1.35], [s * 0.6, 1.15, 2.2], 0.07, STEEL, { n: 6 });      // lift ram
    g.tube([s * 0.55, 1.75, 1.0], [s * 0.55, 1.6, 1.35], 0.1, d, { n: 6 });
  }
  g.box(0, 0.35, -0.1, 1.5, 0.7, 3.5, d);
  g.box(0, 1.0, 0.98, 1.4, 0.85, 1.65, m, { t: [0.9, 1] });                           // engine hood
  g.cells(0, 1.08, 1.835, 1.1, 0.66, 5, 1, BLACK, { gap: 0.3 });
  for (const s of [-1, 1]) g.box(s * 0.705, 1.2, 1.0, 0.04, 0.45, 1.2, mix(m, d, 0.5));
  g.tube([0.4, 1.85, 1.35], [0.4, 2.6, 1.35], 0.07, DSTEEL, { n: 6 }); g.tube([0.4, 2.6, 1.35], [0.4, 2.68, 1.25], 0.09, BLACK, { n: 6 });
  g.tube([-0.4, 1.85, 1.2], [-0.4, 2.15, 1.2], 0.13, d, { n: 6 });
  // armoured cab
  g.box(0, 1.0, -0.62, 1.75, 0.75, 1.55, m);
  g.box(0, 1.75, -0.62, 1.75, 1.0, 1.55, mix(m, l, 0.15), { t: [0.86, 0.86] });
  g.box(0, 2.75, -0.62, 1.62, 0.1, 1.45, mix(m, d, 0.3));
  for (const s of [-1, 1]) {
    g.box(s * 0.83, 1.9, -0.62, 0.08, 0.5, 0.9, GLASS, { g: 0.5, r: [0, 0, s * 0.12] });
    for (const z of [-1.5, 0.26]) g.tube([s * 1.0, 1.05, z], [s * 0.9, 2.8, z], 0.035, d, { n: 4 });  // cage
    for (const y of [1.6, 2.2, 2.75]) g.tube([s * (1.0 - (y - 1.05) * 0.057), y, -1.5], [s * (1.0 - (y - 1.05) * 0.057), y, 0.26], 0.03, d, { n: 4 });
    g.box(s * 0.55, 2.85, 0.02, 0.22, 0.14, 0.14, LAMP, { g: 2, cb: DSTEEL });
  }
  g.box(0, 1.9, 0.12, 1.1, 0.5, 0.08, GLASS, { g: 0.5, r: [-0.12, 0, 0] });
  g.box(0, 1.9, -1.36, 1.1, 0.5, 0.08, GLASS, { g: 0.5, r: [0.12, 0, 0] });
  for (const y of [1.6, 2.2, 2.75]) g.tube([-0.95, y, -1.5], [0.95, y, -1.5], 0.03, d, { n: 4 });
  g.box(0, 2.85, -0.9, 0.2, 0.16, 0.2, a, { g: 1.2 });
  g.flat(0, 2.86, -0.5, 1.0, 0.45, a);
  antenna(g, -0.7, 2.85, -1.2, 1.0);
  g.box(0, 1.0, -1.72, 1.5, 0.7, 0.55, mix(m, d, 0.2));                               // fuel tank
  g.box(0, 0.5, -2.2, 0.9, 0.35, 0.6, steel); g.prof([[-2.3, 0.85], [-2.55, 0.7], [-2.45, 0.0], [-2.2, -0.02], [-2.25, 0.5]], -0.12, 0.12, steel); // ripper
  // blade
  const bp = [[2.1, 0.08], [2.56, 0.0], [2.42, 0.35], [2.36, 0.85], [2.42, 1.35], [2.6, 1.62], [2.3, 1.64], [2.12, 0.9]];
  g.prof(bp, -1.45, 1.45, steel);
  g.box(0, 0.0, 2.5, 2.96, 0.14, 0.1, GREY_L, { r: [-0.35, 0, 0] });
  for (const s of [-1, 1]) g.prof([[2.1, 0.02], [2.75, 0.0], [2.78, 1.62], [2.3, 1.66]], s * 1.45, s * 1.52, mix(steel, m, 0.4));
  for (let i = -2; i <= 2; i++) g.box(i * 0.56, 1.62, 2.44, 0.1, 0.3, 0.1, steel);
  g.tube([-1.3, 1.92, 2.44], [1.3, 1.92, 2.44], 0.04, steel, { n: 4 });
  g.scl(0.88);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.9, 2.3], height: 2.6 };
};

D.roem = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  wheels(g, 0.86, [2.2, 1.05, -0.95, -2.1], 0.5, 0.36, d);
  g.box(0, 0.5, 0, 1.3, 0.4, 5.8, DSTEEL);
  g.box(0, 0.86, -0.75, 2.16, 0.4, 4.3, mix(m, d, 0.2));
  truckCab(g, 1.5, 3.0, 2.14, 0.8, 1.2, m, { slope: 0.5, belt: 0.5 });
  g.box(0, 2.0, 1.95, 1.6, 0.06, 0.7, mix(m, l, 0.4));
  for (const s of [-1, 1]) { g.box(s * 0.95, 0.72, 0.1, 0.3, 0.34, 0.8, d); g.box(s * 0.9, 0.55, -2.75, 0.3, 0.5, 0.3, DSTEEL); g.tube([s * 0.95, 0.5, -2.75], [s * 0.95, 0.04, -2.75], 0.12, STEEL, { n: 6 }); }
  g.flat(0, 2.07, 1.95, 0.9, 0.4, a);
  t.loft([rr(-1.5, 2.1, 0, 1.3, 1.8), rr(0.6, 2.1, 0, 1.35, 1.8), rr(1.35, 1.6, 0.1, 1.0, 1.1)], m, { cf: f => f === 2 ? mix(m, l, 0.5) : f === 0 ? d : null });
  t.box(0, 0.5, -1.56, 1.5, 0.6, 0.1, mix(m, d, 0.4)); t.box(0.7, 1.35, -0.6, 0.5, 0.16, 0.6, mix(m, d, 0.3)); t.box(-0.6, 1.35, -0.3, 0.3, 0.3, 0.3, d);
  t.box(-0.6, 1.45, -0.14, 0.2, 0.14, 0.03, CYAN, { g: 1.2 });
  t.at([0, 0.72, 1.2], [-0.1, 0, 0], () => {
    t.box(0, -0.25, 0, 0.6, 0.5, 0.5, d);
    t.tube([0, 0, 0.1], [0, 0, 2.2], 0.15, mix(m, d, 0.25), { n: 8 });
    t.tube([0, 0, 2.2], [0, 0, 4.2], 0.11, mix(m, d, 0.35), { n: 8 });
    t.tube([0, 0, 4.2], [0, 0, 4.7], 0.17, d, { n: 8, c1: BLACK });
    t.box(0, -0.16, 4.45, 0.4, 0.32, 0.12, BLACK);
  });
  t.flat(0, 1.33, -0.9, 1.2, 0.4, a);
  antenna(t, -0.85, 1.3, -1.3, 1.2);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.26, -1.3], t]], muzzle: [0, 0.72 + 0.47, 1.2 + 4.68], height: 2.8 };
};

D.lahak = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  tracks(g, { x: 0.84, w: 0.5, len: 4.8, h: 0.68, n: 6, wr: 0.25, hub: mix(d, GREY_D, 0.5) });
  g.box(0, 0.3, 0, 1.3, 0.4, 4.6, d);
  g.box(0, 0.64, -0.1, 2.2, 0.36, 4.7, mix(m, d, 0.15));
  truckCab(g, 1.0, 2.4, 2.16, 0.95, 0.95, m, { slope: 0.45, belt: 0.4, glass: 0x2e4a5c });
  for (let i = 0; i < 3; i++) g.box(0, 1.42 + i * 0.13, 2.26 - i * 0.11, 2.0, 0.03, 0.12, mix(m, d, 0.4));  // window louvres
  g.box(0, 1.9, 1.7, 1.4, 0.06, 0.7, mix(m, l, 0.4));
  for (const s of [-1, 1]) g.box(s * 0.9, 1.0, -2.3, 0.3, 0.25, 0.3, d);
  t.box(0, 0, 0, 1.6, 0.2, 1.6, d, { t: 0.9 });
  t.at([0, 0.2, -0.3], [-0.38, 0, 0], () => {
    t.box(0, 0, 0.35, 2.1, 0.95, 3.1, m, { ct: mix(m, l, 0.5) });
    for (const s of [-1, 1]) { t.cells(s * 0.52, 0.1, 1.93, 0.9, 0.75, 2, 3, BLACK, { gap: 0.25 }); t.box(s * 0.52, 0.06, 1.92, 0.96, 0.83, 0.02, mix(m, d, 0.5)); }
    t.box(0, 0.955, 0.3, 0.12, 0.03, 3.0, d); t.flat(0, 0.99, -0.7, 1.6, 0.4, a);
    t.box(0, 0.1, -1.23, 1.8, 0.7, 0.06, mix(m, d, 0.4));
  });
  for (const s of [-1, 1]) t.tube([s * 0.6, 0.15, 0.4], [s * 0.6, 0.75, 1.0], 0.07, STEEL, { n: 6 });
  const mz = [0, 0.2 + 0.5 * Math.cos(0.38) + 1.93 * Math.sin(0.38), -0.3 + 1.93 * Math.cos(0.38) - 0.5 * Math.sin(0.38)];
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.0, -1.0], t]], muzzle: mz, height: 2.9 };
};

D.ew = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), r = new G();
  wheels(g, 0.78, [1.55, -0.6, -1.6], 0.44, 0.34, d);
  g.box(0, 0.48, -0.05, 1.2, 0.3, 4.3, DSTEEL);
  truckCab(g, 1.15, 2.25, 1.9, 0.66, 1.25, m);
  g.box(0, 0.78, -0.65, 2.0, 1.75, 3.2, mix(m, l, 0.2), { ct: mix(m, l, 0.5) });      // shelter
  g.box(0, 1.75, -0.65, 2.04, 0.16, 3.24, a);
  for (const s of [-1, 1]) { g.box(s * 1.01, 1.2, -0.2, 0.04, 0.4, 0.7, CYAN, { g: 1.3 }); g.box(s * 1.01, 1.05, -1.4, 0.05, 0.9, 0.6, d); g.box(s * 1.03, 1.3, -1.4, 0.03, 0.4, 0.4, mix(m, d, 0.5)); }
  g.box(0, 0.9, -2.27, 0.8, 1.4, 0.05, d); g.box(0.6, 2.53, -1.7, 0.5, 0.3, 0.6, GREY_L); g.box(-0.55, 2.53, -1.9, 0.5, 0.22, 0.4, GREY_D);
  // antenna farm
  g.tube([-0.6, 2.53, 0.5], [-0.6, 4.3, 0.5], 0.05, DSTEEL, { n: 4 });
  for (let i = 0; i < 5; i++) g.box(-0.6, 3.0 + i * 0.28, 0.5, 1.3 - i * 0.22, 0.04, 0.04, GREY_L);   // log-periodic
  g.tube([0.65, 2.53, 0.6], [0.65, 2.9, 0.6], 0.06, DSTEEL, { n: 4 }); g.sph(0.65, 3.1, 0.6, 0.3, 0.3, 0.3, WHITE, { n: 8, m: 4 });
  antenna(g, 0.85, 2.53, -0.6, 1.9, RED); antenna(g, -0.85, 2.53, -0.8, 1.6); antenna(g, 0.3, 2.53, -2.1, 2.2, CYAN);
  g.tube([0, 2.53, -1.0], [0, 3.3, -1.0], 0.09, DSTEEL, { n: 6 });
  r.tube([0, 0, 0], [0, 0.15, 0], 0.16, DSTEEL, { n: 6 });
  r.box(0, 0.12, 0, 1.7, 0.5, 0.1, GREY_L, { r: [-0.2, 0, 0] }); r.box(0, 0.16, 0.07, 1.5, 0.4, 0.04, mix(m, d, 0.5), { r: [-0.2, 0, 0] });
  r.box(0, 0.2, -0.2, 0.2, 0.2, 0.3, d);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [0, 3.3, -1.0], r]], muzzle: [0, 3, 0], height: 4.3 };
};

D.technical = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  const body = mix(l, WHITE, 0.45), b2 = sh(body, 0.8);
  wheels(g, 0.76, [1.25, -1.2], 0.4, 0.3, GREY_L);
  g.prof([[-1.98, 0.42], [1.9, 0.42], [2.0, 0.6], [1.95, 0.98], [0.85, 1.06], [-1.98, 1.02]], -0.9, 0.9, body);
  g.prof([[-0.35, 1.0], [0.85, 1.04], [0.45, 1.66], [-0.3, 1.68]], -0.86, 0.86, body, {});
  g.quad([-0.76, 1.12, 0.8], [0.76, 1.12, 0.8], [0.76, 1.6, 0.5], [-0.76, 1.6, 0.5], GLASS, 0.5);
  for (const s of [-1, 1]) {
    g.box(s * 0.87, 1.12, 0.12, 0.04, 0.42, 0.7, GLASS, { g: 0.5 });
    g.box(s * 0.905, 0.7, 0.2, 0.03, 0.12, 1.1, a);
    g.box(s * 0.82, 1.02, -1.15, 0.1, 0.3, 1.6, b2);
    g.box(s * 0.62, 0.72, 2.0, 0.26, 0.14, 0.05, LAMP, { g: 1.6 });
    g.box(s * 0.7, 0.72, -1.99, 0.2, 0.12, 0.04, RED, { g: 1.2 });
  }
  g.box(0, 1.02, -1.95, 1.7, 0.3, 0.08, b2); g.box(0, 1.03, -1.15, 1.56, 0.03, 1.56, mix(d, BLACK, 0.4));
  g.box(0, 0.45, 2.03, 1.8, 0.2, 0.12, DSTEEL); g.cells(0, 0.68, 2.01, 0.8, 0.2, 4, 1, BLACK);
  g.box(0, 1.69, 0.08, 1.2, 0.05, 0.6, a); g.flat(0, 1.08, 1.45, 0.5, 0.7, a);
  g.box(0.5, 1.06, -1.7, 0.4, 0.3, 0.3, mix(d, 0x3c4a34, 0.5)); g.box(-0.5, 1.06, -0.6, 0.35, 0.26, 0.5, WOOD);
  g.tube([0, 1.05, -1.05], [0, 1.6, -1.05], 0.07, DSTEEL, { n: 6 });
  t.box(0, 0, 0, 0.2, 0.14, 0.2, DSTEEL);
  t.box(0, 0.12, 0.1, 0.16, 0.18, 0.9, BLACK); t.tube([0, 0.22, 0.5], [0, 0.22, 1.55], 0.04, BLACK, { n: 6 }); t.tube([0, 0.22, 1.4], [0, 0.22, 1.6], 0.06, DSTEEL, { n: 6 });
  t.box(0, 0.0, 0.42, 0.8, 0.6, 0.05, mix(d, m, 0.4), { t: [0.8, 1] }); t.box(0.2, 0.08, 0.1, 0.22, 0.2, 0.3, mix(d, 0x3c4a34, 0.5));
  for (const s of [-1, 1]) t.tube([s * 0.1, 0.2, -0.35], [s * 0.1, 0.2, -0.6], 0.03, BLACK, { n: 4 });
  // gunner
  t.box(0, -0.5, -0.75, 0.42, 0.6, 0.26, d); t.box(0, 0.1, -0.75, 0.24, 0.24, 0.24, SKIN); t.box(0, 0.26, -0.76, 0.28, 0.12, 0.28, a);
  t.tube([0.2, 0.05, -0.7], [0.1, 0.2, -0.5], 0.06, d); t.tube([-0.2, 0.05, -0.7], [-0.1, 0.2, -0.5], 0.06, d);
  antenna(g, -0.8, 1.6, -0.25, 1.3);
  g.box(-0.8, 2.6, -0.45, 0.03, 0.26, 0.4, a);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.6, -1.05], t]], muzzle: [0, 0.22, 1.6], height: 2.3 };
};

D.grad = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  wheels(g, 0.8, [1.75, -0.9, -1.95], 0.48, 0.36, d);
  g.box(0, 0.5, -0.1, 1.2, 0.34, 5.2, DSTEEL);
  // bonneted cab
  g.box(0, 0.82, 2.2, 1.5, 0.75, 1.0, m, { t: [0.92, 1] }); g.cells(0, 0.92, 2.705, 1.0, 0.5, 5, 1, BLACK, { gap: 0.3 });
  truckCab(g, 0.6, 1.72, 1.96, 0.8, 1.35, m, { slope: 0.3, belt: 0.55 });
  for (const s of [-1, 1]) { g.box(s * 0.85, 0.96, 2.3, 0.3, 0.1, 1.1, d); g.box(s * 0.7, 1.2, 2.72, 0.22, 0.2, 0.06, LAMP, { g: 1.6 }); g.box(s * 0.95, 0.72, -0.1, 0.3, 0.36, 0.8, d); }
  g.box(0, 0.84, -1.3, 2.0, 0.22, 3.2, mix(m, d, 0.3));
  g.box(0.3, 1.06, 0.1, 0.9, 0.5, 0.5, mix(d, 0x3c4a34, 0.4));
  g.box(0, 2.17, 1.2, 1.2, 0.05, 0.6, a);
  t.tube([0, 0, 0], [0, 0.3, 0], 0.6, d, { n: 8 });
  for (const s of [-1, 1]) t.box(s * 0.75, 0.2, 0, 0.14, 0.7, 0.9, mix(m, d, 0.4), { t: [1, 0.6] });
  t.at([0, 0.75, 0], [-0.16, 0, 0], () => {
    t.box(0, -0.3, 0.7, 1.7, 0.78, 3.3, mix(m, d, 0.15), { ct: mix(m, l, 0.3) });
    t.cells(0, -0.26, 2.38, 1.62, 0.7, 10, 4, BLACK, { gap: 0.3 });
    t.at([0, 0, 0], [0, Math.PI, 0], () => t.cells(0, -0.26, 0.98, 1.62, 0.7, 10, 4, BLACK, { gap: 0.3 }));
    for (const z of [-0.3, 0.9, 2.0]) t.box(0, -0.33, z, 1.76, 0.84, 0.08, d);
    t.flat(0, 0.52, 0.3, 1.2, 0.5, a);
  });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.06, -1.5], t]], muzzle: [0, 0.75 + 0.1 * Math.cos(0.16) + 2.38 * Math.sin(0.16), 2.38], height: 2.9 };
};

// ───────────────────────────── aircraft ─────────────────────────────
const AIR = { ao: 0 };
function fin(g, pts, x, th, col, o = {}) { g.prof(pts, x - th / 2, x + th / 2, col, o); }
function prop(g, x, y, z, r, col, blades = 2) {      // static propeller facing ±Z
  for (let i = 0; i < blades; i++) g.at([x, y, z], [0, 0, i * Math.PI / blades + 0.4], () => g.box(0, -r, 0, r * 0.16, r * 2, 0.03, col));
  g.tube([x, y, z - 0.05], [x, y, z + 0.12], r * 0.14, DSTEEL, { n: 6, r2: r * 0.04 });
}

D.f35 = p => {
  const { accent: a } = p, g = new G();
  const c = 0x6d747c, cd = 0x4d535a, cl = 0x8a9198;
  g.loft([r6(-2.7, 0.7, 0.28, 1.0, 0.52, 0.7, 0.82), r6(-1.5, 1.2, 0.08, 1.75, 0.5, 1.0, 0.98), r6(0, 1.2, 0.04, 1.95, 0.5, 1.1, 1.02),
    r6(1.2, 0.8, 0.14, 1.5, 0.5, 0.6, 0.96), r6(2.4, 0.4, 0.28, 0.9, 0.5, 0.34, 0.8), r6(3.3, 0.04, 0.48, 0.1, 0.52, 0.04, 0.58)], c,
  { cf: (f, s) => f === 0 ? cl : (f === 3 || f === 2 || f === 4) ? (s === 4 ? cd : c) : cd });
  g.sph(0, 0.93, 1.45, 0.27, 0.26, 0.85, 0xd0a64e, { n: 8, m: 4, g: 0.45 });
  for (const s of [-1, 1]) {
    g.ext([[s * 0.8, 1.0], [s * 2.5, -0.7], [s * 2.5, -1.2], [s * 0.8, -1.65]], 0.44, 0.1, c, { c1: c, c0: cl });
    g.ext([[s * 0.65, -1.75], [s * 1.6, -2.75], [s * 1.6, -3.2], [s * 0.65, -2.85]], 0.46, 0.08, c, { c0: cl });
    g.at([s * 0.62, 0.8, -2.2], [0, 0, -s * 0.42], () => fin(g, [[0.75, 0], [-0.2, 1.0], [-0.7, 1.0], [-0.55, 0]], 0, 0.08, cd));
    g.at([s * 0.62, 0.8, -2.2], [0, 0, -s * 0.42], () => g.box(s * 0.045, 0.72, -0.42, 0.02, 0.2, 0.5, a));
    g.box(s * 0.7, 0.2, 1.3, 0.34, 0.42, 0.3, 0x1c1e22, { r: [0, s * 0.35, 0], t: 0.8 });    // intakes
    g.flat(s * 0.45, 1.03, -0.8, 0.3, 1.3, cd); g.flat(s * 1.2, 0.545, 0.05, 0.12, 1.0, cd, { r: -s * 0.72 }); g.box(s * 2.5, 0.42, -0.95, 0.05, 0.14, 0.5, cd);
    g.tube([s * 0.95, 0.3, -0.9], [s * 0.95, 0.3, 0.5], 0.09, 0xdadcdc, { n: 5, r2: 0.02 });
    g.flat(s * 2.2, 0.545, -0.95, 0.5, 0.42, a);
    g.flat(s * 1.4, 0.545, -0.5, 0.5, 0.9, cd);
  }
  g.tube([0, 0.55, -2.7], [0, 0.55, -3.15], 0.36, 0x2c2e32, { n: 8, r2: 0.3, c1: FIRE, g1: 2.5 });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.3, 2.0], height: 1.95 };
};

D.f15 = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const c1 = mix(l, 0xc8b98c, 0.5), c2 = mix(m, 0x6f7a52, 0.5), c3 = 0x8a6a48, belly = 0xb9bec2;
  g.loft([re(1.3, 0.5, 0.52, 0.62), re(2.3, 0.44, 0.46, 0.66), re(3.1, 0.3, 0.3, 0.64), re(3.95, 0.03, 0.03, 0.6)], c1, { cf: (f, s) => s === 2 ? GREY_D : f === 7 ? belly : null });
  g.loft([rr(-2.9, 1.9, 0.14, 0.82, 1.7), rr(-1.0, 2.1, 0.08, 0.92, 1.8), rr(0.6, 2.0, 0.08, 0.96, 1.6), rr(1.5, 1.2, 0.14, 1.0, 0.9)], c1, { cf: f => f === 0 ? belly : f === 2 ? c2 : null });
  g.sph(0, 1.08, 1.9, 0.3, 0.3, 1.0, 0x9fc4d8, { n: 8, m: 4, g: 0.45 });
  g.box(0, 1.0, 0.7, 0.55, 0.16, 1.6, c2, { t: [0.6, 1] });
  for (const s of [-1, 1]) {
    g.prof([[0.2, 0.1], [1.75, 0.3], [2.1, 0.95], [0.2, 0.95]], s * 0.55, s * 1.05, c1);        // raked intake
    g.box(s * 0.8, 0.3, 1.9, 0.42, 0.56, 0.06, BLACK, { r: [-0.5, 0, 0] });
    g.ext([[s * 0.95, 0.95], [s * 2.75, -0.95], [s * 3.05, -1.2], [s * 3.05, -1.65], [s * 0.95, -1.75]], 0.52, 0.11, c1, { c0: belly });
    g.flat(s * 1.7, 0.665, -0.7, 0.9, 1.0, c2, { r: s * 0.4 }); g.flat(s * 2.5, 0.665, -1.25, 0.6, 0.5, c3); g.flat(s * 1.3, 0.665, 0.0, 0.5, 0.6, c3, { r: -s * 0.5 });
    g.flat(s * 2.85, 0.67, -1.42, 0.3, 0.4, a);
    g.ext([[s * 0.95, -2.2], [s * 1.5, -2.45], [s * 2.05, -3.2], [s * 2.05, -3.6], [s * 0.95, -3.35]], 0.5, 0.09, c2, { c0: belly });
    fin(g, [[-1.5, 0.85], [-2.55, 2.3], [-3.1, 2.3], [-3.2, 0.85]], s * 0.88, 0.09, c1);
    g.box(s * 0.88, 2.0, -2.82, 0.11, 0.3, 0.56, a); g.box(s * 0.88, 1.2, -2.6, 0.105, 0.5, 0.6, c3);
    g.tube([s * 0.47, 0.5, -2.9], [s * 0.47, 0.5, -3.45], 0.38, 0x2c2e32, { n: 8, r2: 0.3, c1: FIRE, g1: 2.5 });
    g.tube([s * 1.75, 0.34, -1.2], [s * 1.75, 0.34, 0.2], 0.13, GREY_D, { n: 6, r2: 0.03 }); g.box(s * 1.75, 0.4, -0.9, 0.06, 0.14, 0.6, GREY_D);
  }
  g.tube([0, 0.2, -1.0], [0, 0.2, 0.7], 0.2, belly, { n: 6, r2: 0.04 }); g.tube([0, 0.2, -1.0], [0, 0.2, -1.5], 0.2, belly, { n: 6, r2: 0.06 });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.4, 2.5], height: 2.3 };
};

D.apache = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), r = new G(), tr = new G();
  const c = mix(m, d, 0.45), cd = mix(d, BLACK, 0.25), cl = mix(m, d, 0.15);
  g.loft([rr(-0.9, 0.7, 0.75, 1.7, 0.5), rr(0.1, 0.95, 0.4, 1.9, 0.6), rr(1.1, 0.9, 0.38, 1.78, 0.55), rr(1.35, 0.86, 0.38, 1.42, 0.55), rr(2.3, 0.7, 0.45, 1.25, 0.4), rr(2.95, 0.36, 0.55, 0.95, 0.25)], c,
    { cf: f => f === 2 ? cl : f === 0 ? cd : null });
  g.loft([rr(-3.0, 0.2, 1.4, 1.62), rr(-0.9, 0.5, 0.95, 1.6, 0.4)], c, { cf: f => f === 0 ? cd : null });
  // stepped tandem canopy
  g.box(0, 1.27, 1.78, 0.62, 0.36, 0.9, GLASS, { t: [0.6, 0.6], s: [0, -0.1], g: 0.5 });
  g.box(0, 1.8, 0.72, 0.7, 0.34, 0.8, GLASS, { t: [0.65, 0.7], g: 0.5 });
  g.box(0, 1.95, -0.15, 0.6, 0.3, 1.0, c, { t: [0.7, 0.9] });                     // rotor pylon / doghouse
  g.box(0, 0.62, 3.0, 0.4, 0.34, 0.3, cd); g.box(0, 0.7, 3.16, 0.24, 0.16, 0.03, CYAN, { g: 1.5 });  // nose sensor turret
  g.box(0, 0.16, 1.75, 0.26, 0.26, 0.5, cd); g.tube([0, 0.24, 1.9], [0, 0.24, 2.85], 0.04, BLACK, { n: 4 });  // chin gun
  for (const s of [-1, 1]) {
    g.tube([s * 0.66, 1.5, -1.0], [s * 0.66, 1.5, 0.5], 0.27, c, { n: 6, c1: BLACK, c0: 0x2c2e32 });
    g.box(s * 0.66, 1.3, -1.2, 0.3, 0.36, 0.3, cd);
    g.ext([[s * 0.42, 0.6], [s * 1.6, 0.45], [s * 1.6, -0.05], [s * 0.42, -0.3]], 0.98, 0.1, c);
    g.tube([s * 1.02, 0.78, -0.45], [s * 1.02, 0.78, 0.65], 0.17, cd, { n: 6, c1: BLACK });
    g.box(s * 1.5, 0.62, 0.15, 0.36, 0.3, 0.14, cd);
    for (const q of [-1, 1]) g.tube([s * 1.5 + q * 0.11, 0.66, -0.3], [s * 1.5 + q * 0.11, 0.66, 0.75], 0.065, GREY_M, { n: 4, c1: BLACK });
    g.tube([s * 0.4, 0.6, 1.3], [s * 0.82, 0.24, 1.2], 0.05, cd); g.tube([s * 0.74, 0.24, 1.2], [s * 0.94, 0.24, 1.2], 0.24, RUBBER, { n: 8 });
    g.ext([[s * 0.08, -2.72], [s * 0.95, -2.8], [s * 0.95, -3.12], [s * 0.08, -3.1]], 1.42, 0.07, c);
    g.flat(s * 1.2, 1.085, 0.2, 0.5, 0.3, a);
  }
  fin(g, [[-2.55, 1.5], [-3.0, 2.65], [-3.32, 2.65], [-3.2, 1.3], [-2.9, 1.3]], 0, 0.1, c);
  g.box(0, 2.3, -3.14, 0.11, 0.3, 0.3, a);
  g.tube([0, 1.3, -2.85], [0, 1.0, -2.95], 0.04, cd); g.tube([-0.06, 1.0, -2.95], [0.06, 1.0, -2.95], 0.13, RUBBER, { n: 6 });
  g.tube([0, 2.2, 0.15], [0, 2.9, 0.15], 0.07, DSTEEL, { n: 6 });
  g.sph(0, 2.98, 0.15, 0.4, 0.17, 0.4, cd, { n: 8, m: 4 });                         // mast radome
  r.tube([0, 0, 0], [0, 0.16, 0], 0.2, DSTEEL, { n: 6 });
  for (let i = 0; i < 4; i++) r.at([0, 0.08, 0], [0, i * Math.PI / 2 + 0.3, 0], () => { r.box(0, 0, 1.65, 0.24, 0.04, 2.9, 0x2a2c2e); r.box(0, 0.001, 3.0, 0.24, 0.045, 0.2, YELLOW); });
  tr.tube([0, 0, 0], [-0.12, 0, 0], 0.08, DSTEEL, { n: 6 });
  for (let i = 0; i < 2; i++) tr.at([-0.1, 0, 0], [i * 0.95 + 0.3, 0, 0], () => tr.box(0, -0.7, 0, 0.03, 1.4, 0.16, 0x2a2c2e));
  return { nodes: [['hull', [0, 0, 0], g, AIR], ['rotor', [0, 2.3, 0.15], r, AIR], ['trotor', [-0.08, 2.15, -3.05], tr, AIR]], muzzle: [0, 0.24, 2.85], height: 3.2 };
};

D.hermes = p => {
  const { accent: a } = p, g = new G();
  const c = 0xc3c8cc, cd = 0x8d9399;
  g.loft([re(-1.9, 0.14, 0.16, 0.6), re(-1.2, 0.3, 0.3, 0.58), re(0.6, 0.32, 0.32, 0.56), re(1.4, 0.34, 0.4, 0.62), re(2.0, 0.24, 0.3, 0.6), re(2.35, 0.05, 0.06, 0.55)], c, { cf: (f, s) => f === 7 ? cd : null });
  for (const s of [-1, 1]) {
    g.ext([[s * 0.15, 0.5], [s * 3.5, 0.26], [s * 3.5, -0.06], [s * 0.15, -0.3]], 0.84, 0.07, c, { c0: cd });
    g.flat(s * 3.25, 0.915, 0.1, 0.5, 0.33, a);
    g.at([s * 0.1, 0.62, -1.55], [0, 0, -s * 0.85], () => fin(g, [[0.35, 0], [-0.05, 1.05], [-0.4, 1.05], [-0.4, 0]], 0, 0.05, c));
    g.tube([s * 0.2, 0.35, 0.3], [s * 0.42, 0.12, 0.3], 0.03, cd); g.tube([s * 0.38, 0.12, 0.3], [s * 0.48, 0.12, 0.3], 0.12, RUBBER, { n: 6 });
  }
  g.box(0, 0.8, 0.1, 0.3, 0.12, 0.9, c, { t: 0.7 });
  g.sph(0, 0.22, 1.35, 0.2, 0.2, 0.2, 0x2a2c30, { n: 8, m: 4 }); g.box(0, 0.14, 1.53, 0.12, 0.12, 0.03, CYAN, { g: 1.5 });
  g.tube([0, 0.3, 1.8], [0, 0.1, 1.8], 0.03, cd); g.tube([-0.04, 0.1, 1.8], [0.04, 0.1, 1.8], 0.1, RUBBER, { n: 6 });
  prop(g, 0, 0.6, -1.98, 0.42, 0x2a2c30);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.3, 1.5], height: 1.5 };
};

D.harop = p => {
  const { accent: a } = p, g = new G();
  const c = 0x9aa0a6, cd = 0x646a70;
  g.loft([rr(-1.05, 0.3, 0.12, 0.42, 0.22), rr(-0.3, 0.4, 0.08, 0.48, 0.3), rr(0.8, 0.34, 0.1, 0.44, 0.24), rr(1.25, 0.2, 0.16, 0.38, 0.14)], c, { cf: f => f === 0 ? cd : null });
  g.sph(0, 0.27, 1.27, 0.13, 0.13, 0.15, 0x24262a, { n: 6, m: 3 }); g.box(0, 0.22, 1.4, 0.09, 0.09, 0.03, CYAN, { g: 1.5 });
  for (const s of [-1, 1]) {
    g.ext([[s * 0.15, 0.45], [s * 0.75, -0.55], [s * 1.2, -0.8], [s * 1.2, -1.05], [s * 0.15, -1.05]], 0.22, 0.06, c, { c0: cd });
    g.ext([[s * 0.15, 1.02], [s * 0.6, 0.88], [s * 0.6, 0.72], [s * 0.15, 0.74]], 0.26, 0.05, cd);
    fin(g, [[-0.6, 0.02], [-0.75, 0.6], [-1.05, 0.6], [-1.05, 0.02]], s * 1.2, 0.05, cd);
    g.flat(s * 0.95, 0.285, -0.9, 0.4, 0.22, a);
  }
  prop(g, 0, 0.27, -1.1, 0.26, 0x24262a);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.27, 1.4], height: 0.65 };
};

D.shahed = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const c = mix(l, 0xd8d2bc, 0.5), cd = mix(m, d, 0.4);
  g.loft([re(-1.15, 0.16, 0.16, 0.3, 6), re(-0.5, 0.24, 0.24, 0.3, 6), re(0.7, 0.23, 0.23, 0.3, 6), re(1.2, 0.15, 0.15, 0.3, 6), re(1.5, 0.03, 0.03, 0.3, 6)], c, { cf: (f, s) => s >= 3 ? cd : s === 1 && f !== 5 ? null : null });
  g.tube([0, 0.3, 0.2], [0, 0.3, 0.42], 0.245, a, { n: 6, caps: false });
  for (const s of [-1, 1]) {
    g.ext([[s * 0.12, 1.0], [s * 1.3, -0.8], [s * 1.3, -1.08], [s * 0.12, -1.02]], 0.24, 0.08, c, { c0: cd });
    fin(g, [[-0.5, -0.02], [-0.72, 0.62], [-1.08, 0.62], [-1.08, -0.02]], s * 1.3, 0.05, cd);
    g.flat(s * 0.9, 0.325, -0.8, 0.5, 0.3, a);
  }
  g.box(0, 0.2, -1.22, 0.24, 0.24, 0.2, DSTEEL);
  prop(g, 0, 0.3, -1.38, 0.3, WOOD);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.3, 1.5], height: 0.9 };
};

function quadFrame(g, R, y, armC, propC) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.tube([0, y, 0], [sx * R, y + 0.02, sz * R], 0.025, armC, { n: 4 });
    g.tube([sx * R, y - 0.03, sz * R], [sx * R, y + 0.09, sz * R], 0.045, DSTEEL, { n: 6 });
    g.ring(sx * R, y + 0.1, sz * R, R * 0.5, R * 0.64, propC, 8); g.box(sx * R, y + 0.085, sz * R, R * 1.2, 0.012, 0.035, propC, { r: [0, sx * sz * 0.7, 0] });
  }
}
D.quad = p => {
  const { dark: d, accent: a } = p, g = new G();
  quadFrame(g, 0.3, 0.17, DSTEEL, 0x3a3d42);
  g.box(0, 0.1, 0, 0.26, 0.14, 0.4, mix(d, GREY_D, 0.5), { t: 0.85 }); g.box(0, 0.24, -0.02, 0.2, 0.03, 0.26, a);
  g.box(0, 0.04, 0.2, 0.12, 0.1, 0.1, BLACK); g.box(0, 0.06, 0.26, 0.07, 0.06, 0.02, CYAN, { g: 2 });
  for (const s of [-1, 1]) { g.tube([s * 0.1, 0.1, 0.1], [s * 0.18, 0, 0.14], 0.015, BLACK, { n: 3 }); g.tube([s * 0.1, 0.1, -0.1], [s * 0.18, 0, -0.14], 0.015, BLACK, { n: 3 }); }
  g.box(0, 0.24, -0.2, 0.04, 0.04, 0.04, GREEN, { g: 2 });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.06, 0.26], height: 0.35 };
};
D.fpv = p => {
  const { main: m, dark: d, accent: a } = p, g = new G();
  quadFrame(g, 0.26, 0.16, BLACK, 0x3a3d42);
  g.box(0, 0.13, 0, 0.16, 0.05, 0.46, BLACK); g.box(0, 0.18, -0.04, 0.14, 0.09, 0.26, mix(d, 0x3a4a6a, 0.3)); g.box(0, 0.18, 0.0, 0.16, 0.095, 0.05, a);
  g.tube([0, 0.07, -0.2], [0, 0.07, 0.22], 0.045, mix(m, 0x4a5038, 0.6), { n: 6 }); g.tube([0, 0.07, 0.22], [0, 0.07, 0.44], 0.085, mix(m, 0x4a5038, 0.6), { n: 6, r2: 0.02 });
  g.tube([0, 0.07, 0.16], [0, 0.07, 0.22], 0.045, mix(m, 0x4a5038, 0.6), { n: 6, r2: 0.085 });
  g.box(0, 0.18, 0.2, 0.06, 0.06, 0.05, BLACK); g.box(0, 0.19, -0.2, 0.04, 0.04, 0.04, RED, { g: 2 });
  g.tube([0.05, 0.2, -0.18], [0.08, 0.42, -0.26], 0.01, BLACK, { n: 3 });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.07, 0.44], height: 0.42 };
};

D.c130 = p => {
  const { accent: a } = p, g = new G();
  const c = 0x8e959b, cd = 0x666c72, cl = 0xa9afb4;
  g.loft([re(-6.1, 0.14, 0.2, 2.3), re(-4.4, 0.75, 0.7, 1.85), re(-2.2, 1.08, 1.12, 1.35), re(4.0, 1.08, 1.12, 1.35), re(5.2, 0.78, 0.8, 1.2), re(5.95, 0.3, 0.32, 1.0), re(6.2, 0.04, 0.04, 0.95)], c,
    { cf: (f, s) => s >= 4 ? (s === 4 && (f === 2 || f === 3 || f === 4) ? null : 0x33363a) : f === 7 ? cd : (f === 3) ? cl : null });
  for (const s of [-1, 1]) {
    g.box(s * 0.62, 1.52, 4.72, 0.5, 0.3, 0.06, GLASS, { g: 0.6, r: [-0.75, s * 0.5, 0] });
    g.ext([[s * 0.6, 1.7], [s * 8, 0.95], [s * 8, 0.15], [s * 0.6, -0.55]], 2.38, 0.2, c, { c1: cl, c0: cd });
    g.flat(s * 7.5, 2.615, 0.55, 0.7, 0.8, a);
    for (const x of [2.4, 5.0]) {
      g.tube([s * x, 2.25, -0.6], [s * x, 2.25, 2.0], 0.36, cd, { n: 8 }); g.tube([s * x, 2.25, 2.0], [s * x, 2.25, 2.45], 0.3, 0x33363a, { n: 8, r2: 0.06 });
      prop(g, s * x, 2.25, 2.22, 1.05, 0x202224, 2);
    }
    g.tube([s * 3.7, 2.05, -0.5], [s * 3.7, 2.05, 1.5], 0.26, cl, { n: 6, r2: 0.05 }); g.box(s * 3.7, 2.2, 0.2, 0.08, 0.2, 0.8, c);
    g.loft([rr(-1.6, 0.6, 0.12, 0.9, 0.3, s * 1.05), rr(1.7, 0.6, 0.12, 0.9, 0.3, s * 1.05)], cd);
    g.ext([[s * 0.2, -4.5], [s * 2.9, -5.2], [s * 2.9, -5.9], [s * 0.2, -6.05]], 2.4, 0.14, c, { c1: cl, c0: cd });
    g.tube([s * 0.95, 0.24, -0.5], [s * 1.2, 0.24, -0.5], 0.26, RUBBER, { n: 8 }); g.tube([s * 0.95, 0.24, 0.4], [s * 1.2, 0.24, 0.4], 0.26, RUBBER, { n: 8 });
  }
  g.box(0, 2.3, 0.55, 1.4, 0.3, 2.3, c, { t: [0.8, 0.9] });
  fin(g, [[-3.3, 2.3], [-5.1, 5.3], [-6.1, 5.3], [-6.2, 2.2]], 0, 0.16, c);
  g.box(0, 4.7, -5.72, 0.18, 0.4, 0.86, a);
  g.tube([-0.12, 0.22, 4.4], [0.12, 0.22, 4.4], 0.22, RUBBER, { n: 8 });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 1, 6], height: 5.3 };
};

D.b2 = p => {
  const { accent: a } = p, g = new G();
  const c = 0x41454b, cd = 0x2b2e33, cl = 0x565b62;
  const half = [[0, 3.4], [8, -1.9], [7.5, -2.5], [5.0, -1.0], [3.4, -2.5], [1.7, -1.2], [0, -2.4]];
  const pts = half.concat(half.slice(1, -1).reverse().map(q => [-q[0], q[1]]));
  g.ext(pts, 0.3, 0.14, cd, { c1: c, t: 0.97, tc: [0, 0] });
  g.ext(pts, 0.44, 0.14, c, { c1: cl, t: 0.9, tc: [0, 0.2], n0: true });
  g.loft([r6(-2.1, 0.5, 0.2, 0.8, 0.5, 0.3, 0.62), r6(-0.6, 1.6, 0.1, 2.4, 0.5, 1.4, 1.1), r6(1.0, 1.6, 0.1, 2.3, 0.5, 1.2, 1.15), r6(2.2, 0.8, 0.2, 1.4, 0.5, 0.6, 0.9), r6(3.2, 0.1, 0.36, 0.2, 0.46, 0.1, 0.52)], c,
    { cf: f => f === 3 ? cl : f === 0 ? cd : null });
  g.box(0, 0.95, 2.0, 0.9, 0.2, 0.5, 0xd0a64e, { g: 0.5, r: [0.42, 0, 0], t: [0.7, 1] });
  for (const s of [-1, 1]) {
    g.loft([r6(-1.9, 0.9, 0.3, 1.2, 0.5, 0.7, 0.62, s), r6(-0.5, 1.3, 0.3, 1.7, 0.55, 1.0, 0.92), r6(0.9, 1.3, 0.3, 1.7, 0.55, 1.0, 0.92), r6(1.5, 1.1, 0.4, 1.4, 0.55, 0.9, 0.62)].map(r => r.map(q => [q[0] + s * 2.2, q[1], q[2]])), c, { cf: f => f === 3 ? cl : null });
    g.box(s * 2.2, 0.6, 1.2, 0.9, 0.26, 0.06, BLACK, { r: [-0.5, 0, 0] });
    g.flat(s * 2.2, 0.635, -2.0, 0.7, 0.5, BLACK);
    g.flat(s * 7.2, 0.59, -2.0, 0.5, 0.3, a, { r: s * 0.6 });
  }
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0.3, 0], height: 1.3 };
};

// ───────────────────────────── missiles / projectiles (centred on origin, +Z) ─────────────────────────────
function fins4(g, z0, z1, r, span, col, sweep = 0.1, th = 0.03) {
  for (let i = 0; i < 4; i++) g.at([0, 0, 0], [0, 0, i * Math.PI / 2 + Math.PI / 4], () => fin(g, [[z1, r * 0.8], [z1 - sweep, r + span], [z0, r + span], [z0, r * 0.8]], 0, th, col));
}
D.tomahawk = p => {
  const { accent: a } = p, g = new G(), c = 0xb9bec2;
  g.tube([0, 0, -1.0], [0, 0, 0.75], 0.14, c, { n: 8 }); g.tube([0, 0, 0.75], [0, 0, 1.2], 0.14, 0x8d9399, { n: 8, r2: 0.03 });
  g.tube([0, 0, -1.0], [0, 0, -1.2], 0.14, 0x55595e, { n: 8, r2: 0.09, c1: FIRE, g1: 3 }); g.tube([0, 0, 0.3], [0, 0, 0.42], 0.145, a, { n: 8, caps: false });
  for (const s of [-1, 1]) g.ext([[s * 0.1, 0.22], [s * 0.85, 0.08], [s * 0.85, -0.1], [s * 0.1, -0.14]], -0.05, 0.035, 0x8d9399);
  fins4(g, -1.15, -0.85, 0.14, 0.22, 0x8d9399);
  g.box(0, -0.24, -0.6, 0.14, 0.12, 0.4, 0x55595e, { t: [0.8, 0.7] });
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 1.2], height: 0.4 };
};
D.missile = p => {
  const { accent: a } = p, g = new G(), c = 0xc9ccce;
  g.tube([0, 0, -0.55], [0, 0, 0.3], 0.07, c, { n: 6, c0: FIRE, g0: 3 }); g.tube([0, 0, 0.3], [0, 0, 0.6], 0.07, 0x3a3d42, { n: 6, r2: 0.01 });
  g.tube([0, 0, 0.1], [0, 0, 0.2], 0.074, a, { n: 6, caps: false });
  fins4(g, -0.55, -0.3, 0.07, 0.13, 0x55595e, 0.08, 0.025); fins4(g, 0.05, 0.2, 0.07, 0.07, 0x55595e, 0.06, 0.025);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 0.6], height: 0.2 };
};
D.rocket = p => {
  const { main: m, dark: d, accent: a } = p, g = new G(), c = mix(m, 0x6a7058, 0.5);
  g.tube([0, 0, -0.75], [0, 0, 0.45], 0.075, c, { n: 6, c0: FIRE, g0: 3 }); g.tube([0, 0, 0.45], [0, 0, 0.8], 0.075, d, { n: 6, r2: 0.01 });
  g.tube([0, 0, 0.3], [0, 0, 0.42], 0.08, a, { n: 6, caps: false });
  fins4(g, -0.8, -0.5, 0.075, 0.12, d, 0.14, 0.025);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 0.8], height: 0.2 };
};
D.interceptor = p => {
  const { accent: a } = p, g = new G(), c = 0xe4e6e6;
  g.tube([0, 0, -0.9], [0, 0, 0.5], 0.055, c, { n: 6, c0: CYAN, g0: 3 }); g.tube([0, 0, 0.5], [0, 0, 0.9], 0.055, 0x2f3236, { n: 6, r2: 0.008 });
  g.tube([0, 0, -0.2], [0, 0, -0.08], 0.06, a, { n: 6, caps: false }); g.tube([0, 0, 0.3], [0, 0, 0.36], 0.06, 0x2f3236, { n: 6, caps: false });
  fins4(g, -0.9, -0.68, 0.055, 0.11, 0x6a6f75, 0.08, 0.02); fins4(g, 0.15, 0.28, 0.055, 0.05, 0x6a6f75, 0.05, 0.02);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 0.9], height: 0.2 };
};
D.ballistic = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), c = mix(l, 0xd6d2c4, 0.5);
  g.tube([0, 0, -2.3], [0, 0, 1.2], 0.3, c, { n: 8 }); g.tube([0, 0, 1.2], [0, 0, 2.5], 0.3, mix(m, d, 0.5), { n: 8, r2: 0.03 });
  g.tube([0, 0, -2.5], [0, 0, -2.3], 0.22, 0x2c2e32, { n: 8, r2: 0.3, c0: FIRE, g0: 3 });
  g.tube([0, 0, 0.8], [0, 0, 1.2], 0.305, a, { n: 8, caps: false }); g.tube([0, 0, -1.4], [0, 0, -1.2], 0.305, d, { n: 8, caps: false }); g.tube([0, 0, -0.2], [0, 0, 0.0], 0.305, d, { n: 8, caps: false });
  fins4(g, -2.4, -1.7, 0.3, 0.42, mix(m, d, 0.5), 0.4, 0.05);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 2.5], height: 0.8 };
};
D.bomb = p => {
  const { accent: a } = p, g = new G(), c = 0x5d6650;
  g.tube([0, 0, -0.25], [0, 0, 0.25], 0.13, c, { n: 8 }); g.tube([0, 0, 0.25], [0, 0, 0.6], 0.13, c, { n: 8, r2: 0.02 }); g.tube([0, 0, -0.55], [0, 0, -0.25], 0.07, 0x7d8288, { n: 8, r2: 0.13 });
  g.tube([0, 0, 0.12], [0, 0, 0.2], 0.135, a, { n: 8, caps: false });
  fins4(g, -0.6, -0.3, 0.08, 0.14, 0x7d8288, 0.12, 0.025);
  return { nodes: [['hull', [0, 0, 0], g, AIR]], muzzle: [0, 0, 0.6], height: 0.3 };
};

// ───────────────────────────── naval ─────────────────────────────
D.saar = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G(), r = new G();
  const hc = mix(GREY_M, m, 0.25), hl = mix(GREY_L, l, 0.2), dk = 0x4b5056, low = mix(0x5a2e28, d, 0.3);
  g.loft([r6(-8, 3.0, -0.6, 4.0, 0.12, 4.2, 1.3), r6(-2, 3.2, -0.7, 4.3, 0.12, 4.5, 1.3), r6(3.5, 2.2, -0.7, 3.7, 0.12, 4.2, 1.4), r6(6.5, 0.7, -0.6, 1.7, 0.12, 2.5, 1.6), r6(8, 0.04, 0.0, 0.08, 0.3, 0.16, 1.78)], hc,
    { cf: f => f === 3 ? dk : (f === 0 || f === 1 || f === 5) ? low : null });
  for (const s of [-1, 1]) g.box(s * 1.72, 1.0, 5.2, 0.04, 0.3, 1.2, a, { r: [0, s * 0.22, 0] });
  // superstructure
  g.loft([rr(-3.6, 3.6, 1.3, 2.7, 3.0), rr(-1.6, 3.6, 1.3, 2.9, 3.0), rr(2.0, 3.4, 1.3, 2.9, 2.7), rr(2.9, 2.6, 1.3, 2.3, 2.0)], hl, { cf: f => f === 2 ? hc : null });
  g.loft([rr(0.5, 2.9, 2.9, 3.75, 2.4), rr(2.1, 2.7, 2.9, 3.75, 2.2), rr(2.5, 2.3, 2.9, 3.4, 1.9)], hl, { cf: f => f === 2 ? hc : null });
  g.at([0, 0, 0], [-0.33, 0, 0], () => g.cells(0, 2.52, 3.42, 1.9, 0.3, 5, 1, GLASS, { g: 0.7, gap: 0.15 }));
  for (const s of [-1, 1]) g.box(s * 1.3, 3.25, 1.3, 0.05, 0.28, 1.3, GLASS, { g: 0.7, r: [0, 0, s * 0.29] });
  g.box(0, 3.75, 0.9, 1.3, 2.4, 1.3, hl, { t: 0.35 });                                 // stealth mast
  g.box(0, 6.15, 0.9, 0.3, 0.3, 0.3, dk); antenna(g, 0.2, 6.2, 0.7, 1.2, RED); antenna(g, -0.3, 5.0, 0.6, 1.6);
  g.sph(0, 4.2, 2.0, 0.34, 0.34, 0.34, WHITE, { n: 8, m: 4 });
  g.box(0, 2.9, -1.2, 1.5, 1.3, 1.5, hl, { t: [0.6, 0.6], s: [0, -0.2] }); g.box(0, 4.2, -1.4, 0.8, 0.06, 0.8, BLACK); // funnel
  g.box(0, 2.7, -2.9, 0.6, 0.2, 0.6, dk); g.sph(0, 3.3, -2.9, 0.34, 0.5, 0.34, WHITE, { n: 8, m: 4 }); g.tube([0, 3.2, -2.75], [0, 3.1, -2.2], 0.05, BLACK); // CIWS
  for (const s of [-1, 1]) for (const q of [0, 1]) g.tube([s * 0.3, 3.0 + q * 0.36, -0.3], [s * 1.5, 3.25 + q * 0.36, -0.1], 0.16, dk, { n: 6, c1: a });   // missile canisters
  g.box(1.9, 1.34, -1.0, 0.7, 0.4, 2.0, 0x30343a, { t: [0.7, 0.8] });                 // RHIB
  // foredeck
  g.box(0, 1.42, 3.9, 1.8, 0.12, 1.2, hc); g.at([0, 1.545, 3.9], [-Math.PI / 2, 0, 0], () => g.cells(0, -0.5, 0, 1.6, 1.0, 4, 3, dk, { gap: 0.2 }));
  g.box(0, 1.5, 5.3, 1.3, 0.14, 1.3, hc, { t: 0.9 });
  g.tube([0, 1.7, 7.2], [0, 2.4, 7.2], 0.03, dk, { n: 3 }); g.box(0, 1.6, 6.6, 0.3, 0.14, 0.3, dk);
  // helipad
  g.flat(0, 1.335, -5.9, 3.9, 4.0, 0x3e4349);
  g.ring(0, 1.37, -5.9, 1.25, 1.45, WHITE, 16); g.flat(-0.4, 1.37, -5.9, 0.16, 1.0, a); g.flat(0.4, 1.37, -5.9, 0.16, 1.0, a); g.flat(0, 1.37, -5.9, 0.8, 0.16, a);
  g.tube([0, 1.3, -7.9], [0, 2.5, -7.9], 0.03, dk, { n: 3 }); g.box(0, 2.1, -8.2, 0.03, 0.38, 0.6, a);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.tube([s * 2.05, 1.3, -7.6 + i * 0.95], [s * 2.05, 1.62, -7.6 + i * 0.95], 0.025, GREY_L, { n: 3, caps: false });
  for (const s of [-1, 1]) g.tube([s * 2.05, 1.62, -7.7], [s * 2.05, 1.62, -3.7], 0.02, GREY_L, { n: 3, caps: false });
  // bow gun
  t.sph(0, 0.1, 0, 0.62, 0.7, 0.8, hl, { hemi: true, n: 8, m: 2 }); t.box(0, 0, 0, 1.0, 0.14, 1.2, hc, { t: 0.9 });
  t.tube([0, 0.42, 0.5], [0, 0.5, 2.2], 0.075, dk, { n: 6, c1: BLACK }); t.tube([0, 0.4, 0.4], [0, 0.44, 1.0], 0.12, hc, { n: 6 });
  r.tube([0, 0, 0], [0, 0.2, 0], 0.12, dk, { n: 6 }); r.box(0, 0.2, 0, 2.0, 0.55, 0.14, dk, { r: [-0.15, 0, 0] }); r.box(0, 0.24, 0.08, 1.8, 0.45, 0.03, hl, { r: [-0.15, 0, 0] });
  return { nodes: [['hull', [0, 0, 0], g, { ao: 0.5 }], ['turret', [0, 1.62, 5.3], t], ['radar', [0, 6.45, 0.9], r]], muzzle: [0, 0.5, 2.2], height: 7.2 };
};

D.boat = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  g.loft([r6(-2.4, 1.2, -0.25, 1.7, 0.12, 1.8, 0.62), r6(0.7, 1.2, -0.25, 1.72, 0.12, 1.8, 0.64), r6(1.9, 0.5, -0.2, 1.0, 0.14, 1.2, 0.72), r6(2.55, 0.03, 0.2, 0.06, 0.4, 0.1, 0.84)], m,
    { cf: f => f === 3 ? mix(d, BLACK, 0.3) : (f === 0 || f === 1 || f === 5) ? mix(d, BLACK, 0.2) : null });
  for (const s of [-1, 1]) {
    g.box(s * 0.84, 0.62, -0.85, 0.14, 0.1, 3.1, mix(m, l, 0.4)); g.box(s * 0.915, 0.42, -0.6, 0.03, 0.12, 2.2, a);
    g.box(s * 0.35, 0.2, -2.55, 0.34, 0.75, 0.4, 0x26282c, { t: 0.8 }); g.box(s * 0.35, 0.95, -2.55, 0.3, 0.1, 0.34, a);
    g.box(s * 0.45, 0.66, -1.4, 0.4, 0.32, 0.4, d);
  }
  g.box(0, 0.66, 1.55, 1.1, 0.1, 1.3, mix(m, l, 0.3), { t: [0.5, 0.9] });
  g.box(0, 0.66, -0.35, 1.0, 0.55, 0.7, mix(m, d, 0.3), { t: [0.85, 0.8] }); g.box(0, 1.2, -0.1, 0.9, 0.34, 0.05, GLASS, { g: 0.6, r: [-0.4, 0, 0] });
  // bow HMG
  g.tube([0, 0.76, 1.3], [0, 1.15, 1.3], 0.05, DSTEEL, { n: 6 }); g.box(0, 1.1, 1.4, 0.12, 0.14, 0.6, BLACK); g.tube([0, 1.18, 1.7], [0, 1.18, 2.4], 0.035, BLACK, { n: 4 });
  g.box(0, 0.95, 1.52, 0.6, 0.45, 0.04, mix(d, m, 0.4), { t: [0.8, 1] });
  // rocket rack
  g.at([0, 0.9, -1.5], [-0.4, 0, 0], () => { for (let i = -1; i <= 1; i++) g.tube([i * 0.2, 0.3, -0.4], [i * 0.2, 0.3, 0.7], 0.085, mix(d, 0x3c4a34, 0.5), { n: 6, c1: BLACK }); g.box(0, 0, 0, 0.7, 0.24, 0.3, DSTEEL); });
  antenna(g, -0.4, 1.2, -0.6, 1.3); g.box(-0.4, 2.2, -0.8, 0.03, 0.26, 0.4, a);
  return { nodes: [['hull', [0, 0, 0], g, { ao: 0.4 }]], muzzle: [0, 1.18, 2.4], height: 1.6 };
};

// ───────────────────────────── building kit ─────────────────────────────
const T = 0.2;                                           // slab top; foundations go down to y = -1.5
function base(g, w, d, col, edge) {
  g.box(0, -1.5, 0, w, 1.5 + T - 0.06, d, edge ?? sh(col, 0.72), { nb: true });
  g.box(0, T - 0.06, 0, w, 0.06, d, col, { nb: true, t: [1 - 0.12 / w, 1 - 0.12 / d] });
}
function sandbags(g, x, y, z, len, ry, rows = 2, col = SANDBAG) {
  const bw = 0.5;
  g.at([x, y, z], [0, ry, 0], () => {
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.round(len / bw)) - (r % 2);
      for (let i = 0; i < n; i++) g.box(-len / 2 + bw / 2 + (r % 2) * bw / 2 + i * bw, r * 0.19, 0, bw - 0.03, 0.2, 0.36, (i + r) % 2 ? sh(col, 0.86) : col, { t: [0.84, 0.78], nb: true });
    }
  });
}
function crate(g, x, y, z, s, col = WOOD, ry = 0, h = s) {
  g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, s, h, s, col, { nb: true }); g.box(0, h * 0.42, 0, s + 0.04, h * 0.16, s + 0.04, sh(col, 0.7), { nb: true }); });
}
function barrel(g, x, y, z, col, r = 0.2, h = 0.58) { g.tube([x, y, z], [x, y + h, z], r, col, { n: 8, c1: sh(col, 0.7) }); g.tube([x, y + h * 0.45, z], [x, y + h * 0.55, z], r + 0.02, sh(col, 0.75), { n: 8, caps: false }); }
function acUnit(g, x, y, z, ry = 0) { g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, 0.8, 0.42, 0.55, GREY_L, { nb: true }); g.ring(0, 0.425, 0, 0.04, 0.2, BLACK, 8); g.box(0, 0.08, 0.28, 0.6, 0.26, 0.02, GREY_D); }); }
function vent(g, x, y, z, h = 0.5) { g.tube([x, y, z], [x, y + h, z], 0.12, GREY_M, { n: 6 }); g.tube([x, y + h, z], [x, y + h + 0.08, z], 0.2, GREY_D, { n: 6 }); }
function mast(g, x, y, z, h, o = {}) {
  const r = o.r ?? 0.32, c = o.col ?? GREY_L;
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.tube([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x, y + h, z], 0.03, c, { n: 3, caps: false }); }
  for (const f of [0.25, 0.5, 0.75]) g.tube([x, y + h * f, z], [x, y + h * f + 0.04, z], r * (1 - f) + 0.05, c, { n: 3 });
  g.tube([x, y + h, z], [x, y + h + 0.6, z], 0.02, BLACK, { n: 3, caps: false });
  g.box(x, y + h + 0.6, z, 0.09, 0.09, 0.09, RED, { g: 2.5 });
  if (o.arms) for (const f of [0.6, 0.85]) g.box(x, y + h * f, z, 0.9, 0.05, 0.05, c);
}
function dish(g, x, y, z, r, yaw = 0, pitch = -0.6, col = WHITE) {
  g.tube([x, y, z], [x, y + r * 0.9, z], 0.05, GREY_D, { n: 4 });
  g.at([x, y + r * 0.9, z], [pitch, yaw, 0], () => { g.tube([0, 0, -0.05], [0, 0, r * 0.35], r * 0.2, col, { n: 8, r2: r, c1: sh(col, 0.75) }); g.tube([0, 0, r * 0.35], [0, 0, r * 0.75], 0.02, GREY_D, { n: 3 }); });
}
function lamp(g, x, y, z, h = 2.4, dx = 0.4, dz = 0) {
  g.tube([x, y, z], [x, y + h, z], 0.04, GREY_D, { n: 4 }); g.tube([x, y + h, z], [x + dx, y + h + 0.05, z + dz], 0.03, GREY_D, { n: 4 });
  g.box(x + dx, y + h - 0.06, z + dz, 0.22, 0.08, 0.22, LAMP, { g: 2.5 });
}
function flag(g, x, y, z, h, col) { g.tube([x, y, z], [x, y + h, z], 0.035, GREY_L, { n: 4 }); g.box(x + 0.42, y + h - 0.5, z, 0.8, 0.46, 0.03, col); }
function door(g, x, y, z, w, h, col = DSTEEL, face = 'z') { face === 'z' ? g.box(x, y, z, w, h, 0.08, col) : g.box(x, y, z, 0.08, h, w, col); }
// row of n windows on a wall. face 'z': wall plane z=k, windows spread along x from a..b. face 'x': plane x=k spread along z.
function wins(g, face, k, y, a, b, n, w, h, col = GLASS, gl = 0.5) {
  for (let i = 0; i < n; i++) { const u = a + (b - a) * (i + 0.5) / n; face === 'z' ? g.box(u, y, k, w, h, 0.07, col, { g: gl }) : g.box(k, y, u, 0.07, h, w, col, { g: gl }); }
}
function parapet(g, x, y, z, w, d, h, col, th = 0.14) {
  g.box(x, y, z - d / 2 + th / 2, w, h, th, col, { nb: true }); g.box(x, y, z + d / 2 - th / 2, w, h, th, col, { nb: true });
  g.box(x - w / 2 + th / 2, y, z, th, h, d - 2 * th, col, { nb: true }); g.box(x + w / 2 - th / 2, y, z, th, h, d - 2 * th, col, { nb: true });
}
// simple block building with trim, roof and parapet
function bldg(g, x, y, z, w, h, d, col, o = {}) {
  g.box(x, y, z, w, h, d, col, { nb: true, ct: o.roof ?? sh(col, 0.8) });
  g.box(x, y, z, w + 0.08, 0.22, d + 0.08, o.trim ?? sh(col, 0.7), { nb: true });
  if (o.par !== 0) parapet(g, x, y + h, z, w + 0.06, d + 0.06, o.par ?? 0.2, o.pc ?? sh(col, 1.06));
  if (o.band) g.box(x, y + h - 0.42, z, w + 0.07, 0.2, d + 0.07, o.band, { nb: true });
}
function hesco(g, x, y, z, n, ry = 0, s = 0.9) {
  g.at([x, y, z], [0, ry, 0], () => { for (let i = 0; i < n; i++) { g.box((i - (n - 1) / 2) * s, 0, 0, s - 0.04, s, s - 0.04, i % 2 ? 0xa59673 : 0xb0a17c, { nb: true, ct: DIRT }); } });
}
function jersey(g, x, y, z, len, ry = 0, col = CONC) { g.at([x, y, z], [0, ry, 0], () => g.profz([[-0.25, 0], [0.25, 0], [0.25, 0.15], [0.09, 0.4], [0.07, 0.75], [-0.07, 0.75], [-0.09, 0.4], [-0.25, 0.15]].map(q => [q[0], q[1]]), -len / 2, len / 2, col)); }
function fence(g, x0, z0, x1, z1, y, h = 1.1, n = 4, col = GREY_M) {
  for (let i = 0; i <= n; i++) { const t = i / n; g.tube([x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], [x0 + (x1 - x0) * t, y + h, z0 + (z1 - z0) * t], 0.035, col, { n: 3 }); }
  for (const f of [0.55, 0.95]) g.tube([x0, y + h * f, z0], [x1, y + h * f, z1], 0.02, col, { n: 3, caps: false });
}
function net(g, x, y, z, w, d, ca, cb, seed = 1, poles = 0) {      // camouflage net on poles (double sided)
  const R = rng(seed), n = 3, H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(((i === 0 || i === n) && (j === 0 || j === n)) ? 0 : -0.15 - R() * 0.3 + ((i === 1 || i === 2) && (j === 1 || j === 2) ? 0.1 : 0)); }
  const P = (i, j) => [x - w / 2 + w * i / n, y + H[i][j], z - d / 2 + d * j / n];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = (i + j) % 2 ? ca : cb, c2 = R() > 0.5 ? ca : cb;
    g.tri(P(i, j), P(i, j + 1), P(i + 1, j + 1), c); g.tri(P(i, j), P(i + 1, j + 1), P(i + 1, j), c2);
    g.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), sh(c, 0.6)); g.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), sh(c2, 0.6));
  }
  if (poles !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([x + sx * w / 2, poles === true ? 0 : poles, z + sz * d / 2], [x + sx * w / 2, y, z + sz * d / 2], 0.04, WOOD, { n: 4 });
}
function tank(g, x, y, z, r, len, ax, col, band) {             // horizontal tank on saddles
  const a = ax === 'x' ? [x - len / 2, y + r + 0.15, z] : [x, y + r + 0.15, z - len / 2], b = ax === 'x' ? [x + len / 2, y + r + 0.15, z] : [x, y + r + 0.15, z + len / 2];
  g.tube(a, b, r, col, { n: 8 });
  const m = t => [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t];
  if (band) g.tube(m(0.42), m(0.58), r + 0.02, band, { n: 8, caps: false });
  for (const t of [0.2, 0.8]) { const q = m(t); g.box(q[0], y, q[2], ax === 'x' ? 0.2 : r * 1.6, r * 0.9, ax === 'x' ? r * 1.6 : 0.2, CONC_D); }
}
function miniDrone(g, x, y, z, ry, col, a, pitch = 0) {         // small delta drone prop
  g.at([x, y, z], [pitch, ry, 0], () => {
    g.loft([re(-0.7, 0.1, 0.1, 0.12, 6), re(-0.2, 0.16, 0.16, 0.12, 6), re(0.6, 0.14, 0.14, 0.12, 6), re(0.95, 0.02, 0.02, 0.12, 6)], col, { cf: (f, s) => s === 2 ? DSTEEL : null });
    for (const s of [-1, 1]) { g.ext([[s * 0.08, 0.6], [s * 0.85, -0.5], [s * 0.85, -0.7], [s * 0.08, -0.65]], 0.08, 0.05, col); g.box(s * 0.85, -0.05, -0.55, 0.04, 0.4, 0.3, a); }
  });
}
function miniUav(g, x, y, z, ry, col, a) {                      // small straight-wing UAV prop
  g.at([x, y, z], [0, ry, 0], () => {
    g.loft([re(-0.9, 0.08, 0.08, 0.3, 6), re(-0.3, 0.16, 0.16, 0.3, 6), re(0.7, 0.16, 0.18, 0.3, 6), re(1.05, 0.03, 0.03, 0.28, 6)], col);
    g.box(0, 0.44, 0.1, 3.2, 0.05, 0.36, col); g.box(1.45, 0.445, 0.1, 0.3, 0.05, 0.37, a); g.box(-1.45, 0.445, 0.1, 0.3, 0.05, 0.37, a);
    for (const s of [-1, 1]) g.box(s * 0.2, 0.3, -0.85, 0.5, 0.04, 0.25, col, { r: [0, 0, s * 0.7] });
    for (const s of [-1, 1]) g.tube([s * 0.1, 0.2, 0.2], [s * 0.3, 0, 0.2], 0.025, DSTEEL, { n: 3 });
    g.tube([0, 0.2, 0.75], [0, 0, 0.75], 0.025, DSTEEL, { n: 3 });
  });
}

// ───────────────────────────── Israeli buildings ─────────────────────────────
D.hq = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), r = new G();
  const wall = mix(l, 0xd4d0c2, 0.45), w2 = mix(m, CONC, 0.4);
  base(g, 12, 12, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    bldg(g, -2, 0, -3, 6.8, 2.7, 4.8, wall, { band: a, roof: CONC_D });
    bldg(g, -3.2, 2.7, -3.3, 3.4, 1.5, 3.2, w2, { roof: sh(w2, 0.7), par: 0.14 });
    g.box(-3.2, 3.2, -1.68, 3.0, 0.6, 0.06, GLASS, { g: 0.7 }); g.box(-1.48, 3.2, -3.3, 0.06, 0.6, 2.8, GLASS, { g: 0.7 }); g.box(-4.92, 3.2, -3.3, 0.06, 0.6, 2.8, GLASS, { g: 0.7 });
    wins(g, 'z', -0.58, 0.55, -5.1, 1.1, 6, 0.6, 0.6); wins(g, 'z', -0.58, 1.55, -5.1, 1.1, 6, 0.6, 0.5, WARM, 0.9);
    wins(g, 'x', 1.42, 0.6, -5, -1, 4, 0.6, 0.55); wins(g, 'x', 1.42, 1.55, -5, -1, 4, 0.6, 0.5);
    door(g, -2, 0, -0.56, 1.1, 1.3, d); g.box(-2, 1.35, -0.2, 1.8, 0.08, 0.8, a); for (const s of [-1, 1]) g.tube([-2 + s * 0.8, 0, 0.12], [-2 + s * 0.8, 1.35, 0.12], 0.04, GREY_D, { n: 4 });
    g.box(-2, 0, 0.1, 1.6, 0.08, 0.6, CONC_D);
    acUnit(g, 0.5, 2.7, -4.6); acUnit(g, 0.5, 2.7, -3.6); vent(g, -0.4, 2.7, -1.4); vent(g, 0.8, 2.7, -1.6);
    mast(g, -4.4, 4.2, -4.4, 3.4, { arms: true }); mast(g, -5.0, 2.7, -1.2, 2.6, { r: 0.22 });
    dish(g, 0.3, 2.7, -2.4, 0.7, 0.6); dish(g, -2.2, 4.2, -2.4, 0.45, -0.4);
    // radar tower
    g.box(4.3, 0, -4.2, 1.5, 3.2, 1.5, w2, { t: 0.8, nb: true }); g.box(4.3, 3.2, -4.2, 1.7, 0.14, 1.7, CONC_D); parapet(g, 4.3, 3.34, -4.2, 1.7, 1.7, 0.3, GREY_M, 0.05);
    door(g, 4.3, 0, -3.43, 0.6, 1.1, d); g.box(4.3, 2.3, -3.56, 0.8, 0.3, 0.06, GLASS, { g: 0.6 });
    // helipad
    g.flat(3.0, 0.03, 2.9, 5.2, 5.2, ASPH);
    g.ring(3.0, 0.06, 2.9, 1.85, 2.1, WHITE, 20); g.flat(2.4, 0.06, 2.9, 0.26, 1.7, a); g.flat(3.6, 0.06, 2.9, 0.26, 1.7, a); g.flat(3.0, 0.06, 2.9, 1.2, 0.26, a);
    for (const [x, z] of [[0.6, 0.5], [5.4, 0.5], [0.6, 5.3], [5.4, 5.3]]) g.box(x, 0, z, 0.16, 0.12, 0.16, GREEN, { g: 2.2 });
    // yard
    sandbags(g, -4.3, 0, 4.6, 2.5, 0, 3); sandbags(g, -5.4, 0, 3.6, 2.0, Math.PI / 2, 3); g.box(-4.4, 0, 3.6, 0.5, 0.5, 0.4, mix(d, 0x3c4a34, 0.5));
    hesco(g, -5.45, 0, 1.2, 2, Math.PI / 2);
    flag(g, -0.3, 0, 1.2, 3.4, a);
    g.box(3.2, 0, -1.3, 2.4, 1.0, 1.0, mix(d, GREY_D, 0.3)); g.cells(3.2, 0.2, -0.79, 2.2, 0.6, 6, 1, BLACK, { gap: 0.4 }); g.box(3.2, 1.0, -1.3, 2.0, 0.06, 0.7, GREY_D);
    barrel(g, 1.9, 0, -0.2, mix(d, 0x3c5a34, 0.5)); barrel(g, 2.35, 0, -0.1, a); crate(g, 5.2, 0, -1.9, 0.7); crate(g, 5.2, 0.7, -1.9, 0.5, mix(WOOD, d, 0.4), 0.4); crate(g, 5.3, 0, -1.0, 0.55, mix(WOOD, d, 0.4));
    lamp(g, -5.6, 0, 5.6, 2.6, 0.4, -0.3); lamp(g, 1.7, 0, 0.2, 2.6, -0.4, 0.2); lamp(g, 5.7, 0, -5.6, 2.6, -0.4, 0.2);
    g.flat(-2, 0.03, 3.0, 1.2, 5.2, CONC_D); g.flat(-2, 0.06, 3.0, 0.1, 4.6, YELLOW);
    jersey(g, -0.6, 0, 5.4, 1.0); jersey(g, -3.4, 0, 5.4, 1.0);
  });
  r.tube([0, 0, 0], [0, 0.5, 0], 0.16, DSTEEL, { n: 6 });
  r.box(0, 0.5, 0, 2.6, 0.9, 0.16, GREY_L, { r: [-0.18, 0, 0] }); r.at([0, 0.5, 0], [-0.18, 0, 0], () => r.cells(0, 0.06, 0.085, 2.5, 0.78, 6, 2, mix(m, d, 0.5), { gap: 0.15 }));
  r.box(0, 0.6, -0.3, 0.3, 0.3, 0.4, GREY_D);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [4.3, T + 3.34, -4.2], r]], muzzle: [0, 3, 0], height: 8.2 };
};

D.power = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, 0xcfd2d0, 0.5);
  base(g, 8, 8, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    bldg(g, -1.5, 0, -1.7, 4.2, 2.2, 3.8, wall, { band: a, roof: GREY_D, par: 0.12 });
    g.profz([[-2.0, 2.2], [2.0, 2.2], [1.4, 2.75], [-1.4, 2.75]].map(q => [q[0] - 1.5, q[1]]), -3.4, 0.0, mix(m, GREY_M, 0.5));
    door(g, -2.4, 0, 0.22, 1.2, 1.5, d); g.cells(-0.6, 0.5, 0.245, 1.6, 0.9, 2, 2, CYAN, { g: 1.6, gap: 0.25 }); g.box(-0.6, 0.42, 0.21, 1.8, 1.06, 0.05, BLACK);
    wins(g, 'x', -3.62, 1.2, -3.2, -0.2, 3, 0.6, 0.4);
    for (const x of [-2.5, -0.5]) {                                               // exhaust stacks
      g.tube([x, 2.7, -2.6], [x, 5.4, -2.6], 0.48, GREY_L, { n: 10, r2: 0.36, c1: BLACK });
      g.tube([x, 4.5, -2.6], [x, 4.8, -2.6], 0.42, a, { n: 10, r2: 0.4, caps: false }); g.box(x, 5.4, -2.6, 0.1, 0.1, 0.1, RED, { g: 2.5 });
    }
    g.box(-1.5, 2.75, -0.9, 1.6, 0.3, 1.0, GREY_M); g.tube([-1.5, 2.9, -1.4], [-1.5, 2.9, -2.4], 0.14, STEEL, { n: 6 });
    // cooling block with fans
    g.box(2.4, 0, -2.4, 2.4, 1.5, 2.2, GREY_M, { nb: true, ct: GREY_D }); for (const z of [-2.9, -1.9]) { g.ring(2.4, 1.53, z, 0.08, 0.42, BLACK, 10); g.ring(2.4, 1.53, z, 0.42, 0.5, GREY_L, 10); }
    g.at([0, 0, 0], [0, 0, 0], () => g.cells(2.4, 0.2, -1.27, 2.2, 1.1, 8, 1, DSTEEL, { gap: 0.4 }));
    g.tube([1.2, 0.5, -2.2], [0.6, 0.5, -2.2], 0.12, STEEL, { n: 6 });
    // transformer yard
    for (const x of [-2.4, -0.6]) {
      g.box(x, 0, 2.4, 1.1, 1.1, 0.9, GREY_D, { nb: true }); for (const s of [-1, 1]) g.cells(x, 0.15, 2.4 + s * 0.46, 1.0, 0.8, 6, 1, GREY_M, { gap: 0.5 });
      g.at([x, 0, 2.4], [0, Math.PI, 0], () => g.cells(0, 0.15, 0.46, 1.0, 0.8, 6, 1, GREY_M, { gap: 0.5 }));
      for (const q of [-0.3, 0, 0.3]) { g.tube([x + q, 1.1, 2.4], [x + q, 1.6, 2.4], 0.07, 0x8a4a34, { n: 6 }); g.box(x + q, 1.6, 2.4, 0.08, 0.08, 0.08, CYAN, { g: 2.5 }); }
    }
    g.tube([-3.2, 1.9, 2.4], [0.4, 1.9, 2.4], 0.025, BLACK, { n: 3, caps: false });
    for (const x of [-3.3, 0.5]) { g.tube([x, 0, 2.4], [x, 2.0, 2.4], 0.05, GREY_M, { n: 4 }); g.box(x, 1.85, 2.4, 0.08, 0.08, 1.0, GREY_M); }
    fence(g, -3.8, 3.6, 1.2, 3.6, 0, 1.0, 5); fence(g, 1.2, 3.6, 1.2, 1.4, 0, 1.0, 2);
    for (let i = 0; i < 6; i++) g.flat(-3.4 + i * 0.8, 0.03, 1.2, 0.4, 0.2, YELLOW);
    tank(g, 2.6, 0, 1.3, 0.6, 2.6, 'z', WHITE, a);
    g.tube([2.6, 1.35, 0.6], [2.6, 1.6, 0.6], 0.1, GREY_D, { n: 6 });
    mast(g, 3.3, 0, 3.3, 3.6, { arms: true, r: 0.3 });
    lamp(g, -3.7, 0, 0.6, 2.4, 0.3, 0.3); barrel(g, 1.0, 0, 0.4, a); barrel(g, 1.3, 0, 0.75, GREY_D);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 5.8 };
};

D.supply = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, 0xcfcab8, 0.5), roof = mix(m, GREY_M, 0.45);
  base(g, 10, 10, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    g.box(-2.1, 0, -0.8, 5.2, 2.0, 7.6, wall, { nb: true }); g.box(-2.1, 0, -0.8, 5.28, 0.25, 7.68, CONC_D, { nb: true });
    const arch = [[-2.7, 2.0], [2.7, 2.0], [2.3, 2.75], [1.2, 3.2], [-1.2, 3.2], [-2.3, 2.75]].map(q => [q[0] - 2.1, q[1]]);
    g.profz(arch, -4.7, 3.1, roof);
    for (const z of [-3.2, -1.2, 0.8, 2.6]) g.profz(arch.map(q => [(q[0] + 2.1) * 1.015 - 2.1, 2 + (q[1] - 2) * 1.03]), z - 0.07, z + 0.07, sh(roof, 0.75));
    g.box(-2.1, 2.0, 3.02, 4.0, 0.3, 0.05, a);
    door(g, -2.1, 0, 3.0, 2.6, 1.9, DSTEEL); g.cells(-2.1, 0.05, 3.045, 2.5, 1.8, 1, 7, GREY_D, { gap: 0.25 });
    for (const z of [-2.6, 0.6]) { door(g, 0.5, 0, z, 2.0, 1.7, DSTEEL, 'x'); g.box(0.56, 1.7, z, 0.05, 0.14, 2.2, YELLOW); g.box(0.9, 0, z, 0.8, 0.5, 2.2, CONC_D); }
    g.box(0.52, 0.9, -0.95, 0.06, 0.4, 0.5, WARM, { g: 1.0 });
    vent(g, -3.3, 3.2, -2.0); vent(g, -0.9, 3.2, 1.0); acUnit(g, -4.2, 0, 3.4, 0);
    // yard
    g.flat(3.0, 0.03, -0.9, 3.6, 7.6, ASPH);
    for (const z of [-4.4, -1.0, 2.6]) g.flat(3.0, 0.06, z, 3.4, 0.1, YELLOW); g.flat(1.4, 0.06, -0.9, 0.1, 7.0, YELLOW);
    g.box(3.5, 0, -3.5, 1.2, 1.2, 2.6, a, { nb: true, ct: sh(C(a), 0.8) }); g.cells(3.5, 0.1, -2.19, 1.1, 1.0, 2, 1, sh(C(a), 0.7), { gap: 0.1 }); g.box(3.5, 1.2, -3.5, 1.1, 1.1, 2.6, mix(d, 0x3f5a4a, 0.5), { nb: true });
    for (const x of [2.92, 4.08]) for (const q of [0, 1]) g.box(x, 0.1 + q * 1.2, -3.5, 0.03, 1.0, 2.4, q ? mix(d, 0x3f5a4a, 0.3) : sh(C(a), 0.8));
    crate(g, 2.2, 0, -0.9, 0.8); crate(g, 3.05, 0, -0.9, 0.8, mix(WOOD, d, 0.3)); crate(g, 2.6, 0.8, -0.9, 0.7, WOOD, 0.3); crate(g, 4.2, 0, -0.5, 0.7, mix(m, d, 0.3), 0.2);
    crate(g, 2.2, 0, 1.6, 0.9, mix(m, d, 0.3), 0, 0.6); crate(g, 3.2, 0, 1.7, 0.8, WOOD, 0.1); crate(g, 3.2, 0.8, 1.7, 0.6, mix(WOOD, l, 0.3), 0.5); crate(g, 4.2, 0, 1.6, 0.7, WOOD);
    g.box(4.2, 0, 0.6, 0.9, 0.1, 0.9, WOOD); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) barrel(g, 3.95 + j * 0.45, 0.1, 0.35 + i * 0.25 + (j ? 0.2 : 0), i === 1 ? a : mix(d, 0x3c5a34, 0.5), 0.16, 0.5);
    // forklift
    g.box(2.4, 0.12, 3.6, 0.7, 0.5, 1.1, YELLOW); g.box(2.4, 0.62, 3.4, 0.6, 0.6, 0.6, DSTEEL, { t: 0.9 }); for (const s of [-1, 1]) { g.tube([2.4 + s * 0.2, 0, 4.2], [2.4 + s * 0.2, 1.3, 4.2], 0.035, DSTEEL, { n: 4 }); g.box(2.4 + s * 0.2, 0.1, 4.55, 0.08, 0.04, 0.7, GREY_M); }
    wheels2(g, 2.4, 0.36, [3.2, 4.0], 0.17, 0.12); crate(g, 2.4, 0.16, 4.6, 0.55, WOOD);
    lamp(g, 4.7, 0, -4.7, 2.8, -0.4, 0.3); lamp(g, 4.7, 0, 3.0, 2.8, -0.4, 0); fence(g, 4.85, -4.8, 4.85, 4.6, 0, 1.0, 6);
    for (let i = 0; i < 4; i++) g.flat(-4.3 + i * 1.3, 0.03, 4.1, 0.1, 1.5, WHITE);
    sandbags(g, -0.2, 0, 4.6, 1.6, 0, 2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 3.6 };
};
function wheels2(g, cx, x, zs, r, w) { for (const zc of zs) for (const s of [-1, 1]) g.tube([cx + s * (x - w / 2), r, zc], [cx + s * (x + w / 2), r, zc], r, RUBBER, { n: 8 }); }

D.barracks = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, 0xd2ccb6, 0.45), roof = mix(m, d, 0.3);
  base(g, 10, 8, mix(CONC, DIRT, 0.25));
  g.at([0, T, 0], [0, 0, 0], () => {
    for (const cx of [-3.05, 1.0]) {
      g.box(cx, 0, -0.9, 3.3, 1.5, 5.6, wall, { nb: true }); g.box(cx, 0, -0.9, 3.38, 0.22, 5.68, CONC_D, { nb: true });
      g.profz([[-1.9, 1.42], [1.9, 1.42], [1.9, 1.52], [0, 2.5], [-1.9, 1.52]].map(q => [q[0] + cx, q[1]]), -3.95, 2.15, roof, { c1: wall, c0: wall });
      g.box(cx, 2.42, -0.9, 0.24, 0.12, 6.0, sh(roof, 0.7));
      door(g, cx, 0, 1.9, 0.8, 1.2, d); g.box(cx, 1.25, 1.93, 1.4, 0.16, 0.04, a); g.box(cx, 1.6, 1.93, 0.5, 0.35, 0.04, GLASS, { g: 0.6 });
      wins(g, 'x', cx + 1.66, 0.65, -3.5, 1.7, 4, 0.7, 0.5, WARM, 0.8); wins(g, 'x', cx - 1.66, 0.65, -3.5, 1.7, 4, 0.7, 0.5);
      g.box(cx, 0, 2.2, 1.2, 0.08, 0.5, CONC_D); vent(g, cx + 0.8, 1.95, -2.5, 0.4); acUnit(g, cx + 1.95, 0, -3.0, Math.PI / 2);
    }
    // parade ground + training corner
    g.flat(-1.0, 0.03, 3.1, 7.6, 1.5, ASPH); for (let i = 0; i < 6; i++) g.flat(-4.2 + i * 1.3, 0.06, 3.1, 0.1, 1.2, WHITE);
    flag(g, 3.4, 0, 3.2, 3.6, a); g.box(3.4, 0, 3.2, 0.5, 0.14, 0.5, CONC_D);
    for (const z of [-3.2, -2.0]) { g.tube([3.6, 0, z], [3.6, 1.1, z], 0.04, WOOD, { n: 4 }); g.box(3.6, 0.7, z, 0.06, 0.7, 0.6, WHITE); g.box(3.64, 0.9, z, 0.03, 0.26, 0.26, RED); }
    sandbags(g, 4.4, 0, -2.6, 2.4, Math.PI / 2, 3);
    g.box(4.2, 0, 0.1, 0.9, 0.05, 2.4, DIRT); for (let i = 0; i < 4; i++) g.tube([3.8, 0, -0.8 + i * 0.6], [4.6, 0, -0.8 + i * 0.6], 0.07, WOOD, { n: 4 });  // log obstacle
    for (const z of [-0.9, 1.0]) for (const s of [-1, 1]) g.tube([4.2 + s * 0.45, 0, z], [4.2 + s * 0.45, 1.5, z], 0.04, GREY_D, { n: 4 });
    for (let i = 0; i < 5; i++) g.tube([3.75, 1.5, -0.9 + i * 0.475], [4.65, 1.5, -0.9 + i * 0.475], 0.03, GREY_D, { n: 3, caps: false });
    for (const s of [-1, 1]) g.tube([4.2 + s * 0.45, 1.5, -0.9], [4.2 + s * 0.45, 1.5, 1.0], 0.03, GREY_D, { n: 3, caps: false });
    crate(g, -1.05, 0, 2.5, 0.6, mix(m, d, 0.4)); crate(g, -1.05, 0, -3.3, 0.7, mix(m, d, 0.4), 0.2); barrel(g, -1.0, 0, -2.5, mix(d, 0x3c5a34, 0.5));
    lamp(g, -4.8, 0, 3.8, 2.5, 0.4, -0.2); lamp(g, 2.7, 0, 3.85, 2.5, -0.4, -0.2);
    g.box(-1.05, 0, 0.3, 0.5, 0.4, 1.6, WOOD, { nb: true }); g.box(-1.05, 0.4, 0.3, 0.6, 0.05, 1.7, sh(WOOD, 1.2));
    mast(g, -4.6, 0, -3.7, 3.2, { r: 0.2 });
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9 };
};

D.factory = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, 0xc9c6b8, 0.5), steel = mix(m, GREY_M, 0.5);
  base(g, 12, 10, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    g.box(-1.4, 0, -1.5, 8.8, 3.0, 6.4, wall, { nb: true, ct: GREY_D }); g.box(-1.4, 0, -1.5, 8.88, 0.3, 6.48, CONC_D, { nb: true }); g.box(-1.4, 2.5, -1.5, 8.86, 0.22, 6.46, a, { nb: true });
    for (let k = 0; k < 3; k++) {                                                    // saw-tooth roof, glazing faces +Z
      const z1 = 1.7 - k * 2.13, z0 = z1 - 2.13;
      g.prof([[z1, 3.0], [z1, 3.95], [z0, 3.0]], -5.8, 3.0, steel);
      g.cells(-1.4, 3.1, z1 + 0.03, 8.4, 0.72, 8, 1, GLASS, { g: 0.8, gap: 0.12 });
    }
    for (const x of [-3.6, 0.6]) {                                                   // big doors at +Z
      door(g, x, 0, 1.7, 3.0, 2.3, DSTEEL); g.cells(x, 0.06, 1.745, 2.9, 2.2, 1, 8, GREY_D, { gap: 0.25 });
      g.cells(x, 2.32, 1.745, 3.0, 0.16, 8, 1, YELLOW, { gap: 0, cf: i => i % 2 ? BLACK : YELLOW });
      g.flat(x, 0.03, 3.3, 3.0, 3.2, ASPH); for (const s of [-1, 1]) g.flat(x + s * 1.4, 0.06, 3.3, 0.1, 3.0, YELLOW);
      g.box(x + 1.75, 1.9, 1.74, 0.16, 0.16, 0.08, x < 0 ? GREEN : RED, { g: 2.2 });
    }
    wins(g, 'x', -5.82, 1.3, -4.4, 1.4, 5, 0.8, 0.6); door(g, -5.8, 0, 0.9, 0.7, 1.2, d, 'x');
    // office annex
    bldg(g, 4.45, 0, -2.6, 2.6, 2.0, 4.0, mix(wall, WHITE, 0.3), { roof: CONC_D, par: 0.14 });
    wins(g, 'x', 5.77, 0.9, -4.3, -0.9, 3, 0.7, 0.6, WARM, 0.9); wins(g, 'z', -0.58, 0.9, 3.4, 5.5, 2, 0.6, 0.6); acUnit(g, 4.6, 2.0, -3.6); tank(g, 4.5, 2.0, -1.6, 0.4, 1.6, 'x', WHITE, a);
    for (const x of [3.6, 4.6]) { g.tube([x, 2.0, -4.2], [x, 5.6, -4.2], 0.3, mix(0x9a5a44, GREY_M, 0.4), { n: 8, r2: 0.22, c1: BLACK }); g.tube([x, 4.9, -4.2], [x, 5.15, -4.2], 0.26, WHITE, { n: 8, r2: 0.245, caps: false }); g.box(x, 5.6, -4.2, 0.08, 0.08, 0.08, RED, { g: 2.5 }); }
    g.tube([3.0, 2.2, -3.0], [3.5, 2.2, -4.0], 0.1, STEEL, { n: 6 }); vent(g, -4, 3.0, -4.3, 0.9); vent(g, -2, 3.0, -4.3, 0.9);
    // gantry crane + parts yard
    for (const z of [2.2, 4.6]) { g.tube([3.4, 0, z], [3.4, 2.7, z], 0.07, YELLOW, { n: 4 }); g.tube([5.6, 0, z], [5.6, 2.7, z], 0.07, YELLOW, { n: 4 }); g.box(4.5, 2.7, z, 2.4, 0.16, 0.14, YELLOW); }
    g.box(4.5, 2.86, 3.4, 0.22, 0.14, 2.7, YELLOW); g.box(4.5, 2.6, 3.2, 0.3, 0.26, 0.3, DSTEEL); g.tube([4.5, 2.6, 3.2], [4.5, 1.55, 3.2], 0.015, BLACK, { n: 3, caps: false });
    g.box(4.5, 0, 3.2, 1.3, 0.12, 1.3, WOOD);
    g.loft([rr(2.6, 1.1, 0.75, 1.2, 0.9, 4.5), rr(3.5, 1.2, 0.75, 1.22, 1.0, 4.5), rr(3.95, 0.6, 0.78, 1.1, 0.5, 4.5)], m); g.tube([4.5, 0.95, 3.9], [4.5, 0.95, 4.9], 0.05, mix(m, d, 0.4), { n: 6 }); // spare turret on the hook
    for (let i = 0; i < 3; i++) g.box(3.9 + i * 0.5, 0.12, 3.2, 0.3, 0.3, 1.0, TRACK);
    crate(g, 5.3, 0, 1.2, 0.8, mix(m, d, 0.3)); crate(g, 3.5, 0, 1.0, 0.7, WOOD, 0.2); barrel(g, 5.5, 0, 0.3, a); barrel(g, 5.1, 0, 0.2, GREY_D);
    lamp(g, -5.6, 0, 4.7, 2.8, 0.4, -0.2); lamp(g, 2.2, 0, 4.7, 2.8, -0.3, -0.2); jersey(g, -1.5, 0, 4.4, 1.2, Math.PI / 2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 6.0 };
};

D.airbase = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, 0xd2cfc2, 0.5), has = mix(m, CONC, 0.5);
  base(g, 24, 16, ASPH, CONC_D);
  g.at([0, T, 0], [0, 0, 0], () => {
    g.flat(0, 0.03, -5.3, 23.6, 5.0, CONC);
    for (const x of [-9, -3, 3, 9]) {                                                // parking pads
      g.flat(x, 0.03, 3, 5.0, 7.0, 0x4a4d52);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.flat(x + sx * 2.1, 0.06, 3 + sz * 3.4, 0.9, 0.12, YELLOW); g.flat(x + sx * 2.5, 0.06, 3 + sz * 3.05, 0.12, 0.8, YELLOW); }
      g.flat(x, 0.06, 2.6, 0.12, 5.0, YELLOW); g.flat(x, 0.06, 5.1, 1.6, 0.12, YELLOW); g.ring(x, 0.06, 3, 0.7, 0.82, WHITE, 12);
      g.flat(x, 0.06, -1.3, 0.12, 2.6, YELLOW);
    }
    for (let i = 0; i < 12; i++) g.flat(-11 + i * 2, 0.06, 7.2, 1.1, 0.12, WHITE);
    for (let i = 0; i < 9; i++) g.box(-11.6 + i * 2.9, 0, 7.8, 0.14, 0.1, 0.14, CYAN, { g: 2.5 });
    // control tower on the -Z edge
    bldg(g, -9.6, 0, -6.0, 3.6, 2.0, 3.2, wall, { band: a, roof: CONC_D });
    wins(g, 'z', -4.38, 0.8, -11.2, -8.0, 3, 0.7, 0.6); door(g, -9.6, 0, -4.38, 0.8, 1.2, d);
    g.box(-10.2, 2.0, -6.3, 1.6, 2.6, 1.6, wall, { nb: true }); g.box(-10.2, 4.6, -6.3, 1.9, 0.14, 1.9, CONC_D);
    g.box(-10.2, 4.74, -6.3, 1.9, 1.0, 1.9, GLASS, { g: 0.8, t: 1.22, nb: true }); g.box(-10.2, 5.74, -6.3, 2.5, 0.16, 2.5, sh(C(wall), 0.9)); g.box(-10.2, 5.9, -6.3, 2.52, 0.1, 2.52, a);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([-10.2 + sx * 0.93, 4.74, -6.3 + sz * 0.93], [-10.2 + sx * 1.14, 5.74, -6.3 + sz * 1.14], 0.04, GREY_D, { n: 4 });
    mast(g, -10.2, 6.0, -6.3, 1.4, { r: 0.18 }); g.box(-9.7, 6.0, -5.8, 0.14, 0.14, 0.14, GREEN, { g: 2.5 }); acUnit(g, -8.6, 2.0, -6.6); dish(g, -8.5, 2.0, -5.2, 0.45, 0.5);
    // hardened shelters
    const arch = [[-2.4, 0], [2.4, 0], [2.4, 1.5], [1.55, 2.55], [0, 2.95], [-1.55, 2.55], [-2.4, 1.5]];
    const inner = [[-1.95, 0], [1.95, 0], [1.95, 1.35], [1.25, 2.2], [0, 2.5], [-1.25, 2.2], [-1.95, 1.35]];
    [-4.4, 1.0, 6.4].forEach((x, i) => {
      g.profz(arch.map(q => [q[0] + x, q[1]]), -7.8, -3.0, has, { c1: sh(C(has), 1.1) });
      g.profz(inner.map(q => [q[0] + x, q[1]]), -3.0, -2.96, 0x1c1e22, { n0: true });
      g.box(x, 2.56, -2.95, 1.0, 0.24, 0.04, a); g.box(x, 1.9, -2.92, 0.3, 0.1, 0.05, LAMP, { g: 2.2 });
      for (const s of [-1, 1]) g.prof([[-3.0, 0], [-1.9, 0], [-3.0, 1.2]], x + s * 2.4 - 0.1, x + s * 2.4 + 0.1, CONC_D);
      vent(g, x, 2.9, -6.2, 0.4);
    });
    // fuel farm + truck
    tank(g, 10.6, 0, -6.2, 0.7, 2.6, 'z', WHITE, a); tank(g, 9.0, 0, -6.2, 0.7, 2.6, 'z', WHITE, a); fence(g, 8.0, -4.4, 11.6, -4.4, 0, 1.0, 4);
    g.box(10.2, 0.3, -3.3, 0.9, 0.2, 2.2, DSTEEL); g.tube([10.2, 0.85, -4.3], [10.2, 0.85, -3.0], 0.42, mix(m, GREY_L, 0.5), { n: 8 }); g.box(10.2, 0.45, -2.45, 0.9, 0.7, 0.6, m); g.box(10.2, 0.8, -2.14, 0.8, 0.26, 0.03, GLASS, { g: 0.5 });
    wheels2(g, 10.2, 0.45, [-4.0, -2.6], 0.24, 0.16);
    // flood lights + windsock
    for (const x of [-7.3, -1.7, 3.7, 11.6]) { g.tube([x, 0, -2.7], [x, 3.6, -2.7], 0.05, GREY_D, { n: 4 }); g.box(x, 3.6, -2.6, 0.5, 0.16, 0.14, LAMP, { g: 2.5, r: [0.5, 0, 0] }); }
    g.tube([11.4, 0, 6.6], [11.4, 2.4, 6.6], 0.035, GREY_L, { n: 4 }); g.tube([11.4, 2.3, 6.6], [10.6, 2.2, 6.7], 0.16, a, { n: 6, r2: 0.06 });
    crate(g, -6.9, 0, -5.2, 0.7, mix(m, d, 0.4)); barrel(g, -6.9, 0, -4.4, a); jersey(g, -11.5, 0, -3.3, 1.4);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 8.0 };
};

D.dronebase = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  base(g, 10, 8, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    // ground control containers
    for (const [x, z, c] of [[-3.2, -2.6, mix(m, l, 0.3)], [-3.2, -0.6, mix(m, d, 0.2)]]) {
      g.box(x, 0.12, z, 3.0, 1.35, 1.5, c, { nb: true, ct: sh(c, 0.85) }); g.cells(x, 0.2, z + 0.755, 2.9, 1.2, 9, 1, sh(c, 0.82), { gap: 0.5 }); g.box(x, 1.2, z, 3.03, 0.14, 1.53, a, { nb: true });
      for (const s of [-1, 1]) g.box(x + s * 1.3, 0, z, 0.2, 0.12, 1.3, CONC_D);
    }
    door(g, -1.68, 0.14, -0.6, 0.7, 1.05, d, 'x'); g.box(-1.68, 0.7, -2.6, 0.06, 0.4, 0.9, CYAN, { g: 1.6 });
    acUnit(g, -4.0, 1.47, -2.6); dish(g, -2.6, 1.47, -2.6, 0.6, 0.7, -0.7); dish(g, -3.9, 1.47, -0.6, 0.4, -0.3); antenna(g, -2.2, 1.47, -0.9, 1.6, CYAN); antenna(g, -2.6, 1.47, -0.3, 1.2);
    mast(g, -4.4, 0, 1.2, 4.2, { arms: true, r: 0.28 });
    // open maintenance shelter with a UAV inside
    const arch = [[-1.7, 0], [1.7, 0], [1.7, 1.2], [0.9, 1.75], [-0.9, 1.75], [-1.7, 1.2]], inn = [[-1.5, 0], [1.5, 0], [1.5, 1.1], [0.8, 1.55], [-0.8, 1.55], [-1.5, 1.1]];
    g.profz(arch.map(q => [q[0] + 0.6, q[1]]), -3.8, -1.4, mix(m, d, 0.35)); g.profz(inn.map(q => [q[0] + 0.6, q[1]]), -1.4, -1.37, 0x202328, { n0: true });
    miniUav(g, 0.6, 0.0, -0.75, 0, GREY_L, a);
    // catapult rail with UAV
    g.at([3.3, 0, 0.2], [-0.2, 0, 0], () => { for (const s of [-1, 1]) g.box(s * 0.22, 0.5, 0, 0.08, 0.1, 5.0, GREY_D); for (let i = 0; i < 6; i++) g.box(0, 0.48, -2.3 + i * 0.92, 0.5, 0.06, 0.08, GREY_M); g.box(0, 0.6, -0.9, 0.5, 0.14, 0.6, YELLOW); });
    for (const s of [-1, 1]) { g.tube([3.3 + s * 0.22, 0, 1.6], [3.3 + s * 0.22, 0.85, 1.6], 0.04, GREY_D, { n: 4 }); g.tube([3.3 + s * 0.5, 0, 0.9], [3.3 + s * 0.22, 0.7, 0.9], 0.03, GREY_D, { n: 3 }); }
    g.at([3.3, 0.72, -0.7], [-0.2, 0, 0], () => miniUav(g, 0, 0.1, 0, 0, GREY_L, a));
    g.box(3.3, 0, -2.4, 1.0, 0.4, 0.8, DSTEEL);
    // pads
    g.flat(0.4, 0.03, 2.3, 5.6, 2.8, ASPH);
    for (const x of [-1.2, 1.6]) { g.ring(x, 0.06, 2.3, 0.85, 1.0, WHITE, 14); g.flat(x - 0.25, 0.06, 2.3, 0.12, 0.8, a); g.flat(x + 0.25, 0.06, 2.3, 0.12, 0.8, a); g.flat(x, 0.06, 2.3, 0.5, 0.12, a); }
    g.at([-1.2, 0, 2.3], [0, 0.5, 0], () => { quadFrame(g, 0.42, 0.22, DSTEEL, 0x3a3d42); g.box(0, 0.1, 0, 0.36, 0.18, 0.5, mix(d, GREY_D, 0.5)); g.box(0, 0.28, 0, 0.26, 0.03, 0.3, a); });
    miniDrone(g, 1.6, 0.12, 2.3, -0.4, GREY_M, a);
    crate(g, 4.3, 0, 3.3, 0.7, mix(m, d, 0.3)); crate(g, 4.3, 0.7, 3.3, 0.5, WOOD, 0.4); crate(g, -3.4, 0, 3.2, 0.8, mix(m, d, 0.3), 0.1); barrel(g, -2.6, 0, 3.4, a);
    lamp(g, 4.7, 0, -3.7, 2.6, -0.4, 0.2); lamp(g, -4.7, 0, 3.7, 2.6, 0.4, -0.2);
    for (let i = 0; i < 5; i++) g.flat(-2.0 + i * 1.2, 0.06, 0.75, 0.6, 0.1, YELLOW);
    sandbags(g, 2.2, 0, 3.75, 2.0, 0, 2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 5.2 };
};

D.tech = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const white = 0xe4e6e4, frame = 0xb9bec2;
  base(g, 10, 10, 0xb5b3aa);
  g.at([0, T, 0], [0, 0, 0], () => {
    // glass ops centre: podium + cantilevered upper floor
    g.box(-1.2, 0, -1.6, 6.4, 1.5, 5.2, white, { nb: true }); g.box(-1.2, 0, -1.6, 6.48, 0.2, 5.28, CONC_D, { nb: true });
    g.cells(-1.2, 0.3, 1.03, 6.0, 1.05, 8, 1, GLASS, { g: 0.8, gap: 0.1 });
    g.at([2.03, 0, -1.6], [0, Math.PI / 2, 0], () => g.cells(0, 0.3, 0, 4.8, 1.05, 6, 1, GLASS, { g: 0.8, gap: 0.1 }));
    g.box(-0.9, 1.5, -1.3, 7.2, 1.5, 5.0, frame, { nb: true, ct: 0x8d9399 });
    g.cells(-0.9, 1.62, 1.23, 7.0, 1.26, 10, 2, 0x5fa8d8, { g: 0.9, gap: 0.08 });
    g.at([2.73, 0, -1.3], [0, Math.PI / 2, 0], () => g.cells(0, 1.62, 0, 4.8, 1.26, 7, 2, 0x5fa8d8, { g: 0.9, gap: 0.08 }));
    g.at([-4.53, 0, -1.3], [0, -Math.PI / 2, 0], () => g.cells(0, 1.62, 0, 4.8, 1.26, 7, 2, GLASS, { g: 0.6, gap: 0.08 }));
    g.box(-0.9, 3.0, -1.3, 7.3, 0.14, 5.1, white); g.box(-0.9, 3.14, -1.3, 7.34, 0.08, 5.14, a);
    g.prof([[-3.6, 3.22], [1.0, 3.22], [-3.6, 3.9]], -4.2, 0.2, frame);                 // angled roof wedge
    door(g, -1.2, 0, 1.04, 1.4, 1.3, 0x20262c); g.box(-1.2, 1.32, 1.5, 2.2, 0.08, 1.0, white); for (const s of [-1, 1]) g.tube([-1.2 + s * 1.0, 0, 1.9], [-1.2 + s * 1.0, 1.32, 1.9], 0.04, frame, { n: 4 });
    // big outdoor screen
    g.box(-3.3, 0, 3.4, 0.2, 2.5, 0.2, DSTEEL); g.box(-0.9, 0, 3.4, 0.2, 2.5, 0.2, DSTEEL); g.box(-2.1, 1.0, 3.4, 3.0, 1.6, 0.16, 0x16181c);
    g.cells(-2.1, 1.08, 3.49, 2.84, 1.44, 1, 1, 0x1c5a78, { g: 1.2, gap: 0 }); g.cells(-2.1, 1.2, 3.5, 2.6, 0.5, 6, 1, CYAN, { g: 2.2, gap: 0.3, cf: i => i % 3 === 1 ? a : CYAN });
    g.cells(-2.9, 1.85, 3.5, 0.9, 0.55, 1, 1, GREEN, { g: 1.8, gap: 0 }); g.cells(-1.5, 1.85, 3.5, 1.5, 0.55, 5, 2, CYAN, { g: 2, gap: 0.3 });
    // radomes
    g.tube([3.5, 0, -3.3], [3.5, 1.3, -3.3], 0.8, white, { n: 8, r2: 0.6 }); g.sph(3.5, 2.25, -3.3, 1.25, 1.25, 1.25, 0xf2f2ee, { n: 10, m: 5, cf: (i, j) => (i + j) % 2 ? 0xe2e4e2 : null });
    g.sph(0.9, 3.75, -2.6, 0.75, 0.75, 0.75, 0xf2f2ee, { n: 8, m: 4, cf: (i, j) => (i + j) % 2 ? 0xe2e4e2 : null }); g.tube([0.9, 3.2, -2.6], [0.9, 3.4, -2.6], 0.5, frame, { n: 8 });
    dish(g, 1.9, 3.22, 0.2, 0.6, 0.5, -0.8); antenna(g, -4.2, 3.9, -3.2, 1.8, CYAN); antenna(g, -3.6, 3.7, -3.5, 1.2, RED); acUnit(g, 0.6, 3.22, -0.3);
    // server cooling
    g.box(3.6, 0, -0.5, 1.8, 1.3, 2.2, GREY_M, { nb: true, ct: GREY_D }); for (const z of [-1.0, 0.0]) g.ring(3.6, 1.33, z, 0.08, 0.38, BLACK, 10);
    g.at([4.52, 0, -0.5], [0, Math.PI / 2, 0], () => g.cells(0, 0.2, 0, 2.0, 0.9, 8, 1, DSTEEL, { gap: 0.4 })); g.box(3.6, 0.5, 0.62, 0.5, 0.3, 0.04, CYAN, { g: 2 });
    // landscaping + lights
    g.flat(-1.2, 0.03, 2.6, 1.6, 4.4, 0xd0cec4);
    for (const [x, z] of [[1.2, 3.0], [2.6, 3.0], [4.0, 3.0]]) { g.box(x, 0, z, 1.0, 0.3, 1.0, white, { nb: true }); g.sph(x, 0.5, z, 0.45, 0.4, 0.45, 0x4f7a3a, { n: 6, m: 3 }); }
    for (let i = 0; i < 4; i++) { g.box(-0.2, 0, 1.6 + i * 0.9, 0.1, 0.3, 0.1, GREY_D); g.box(-0.2, 0.3, 1.6 + i * 0.9, 0.12, 0.06, 0.12, CYAN, { g: 2.5 }); }
    g.flat(2.6, 0.03, 4.3, 4.0, 0.14, CYAN, { g: 1.5 }); flag(g, 4.0, 0, 1.6, 3.0, a);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 6.0 };
};

D.irondome = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  base(g, 6, 6, mix(CONC, DIRT, 0.3));
  g.at([0, T, 0], [0, 0, 0], () => {
    // launcher base with outriggers
    g.box(-0.9, 0.15, 0.3, 1.6, 0.3, 2.4, mix(m, d, 0.4)); g.tube([-0.9, 0.45, 0.3], [-0.9, 0.7, 0.3], 0.5, d, { n: 8 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.tube([-0.9 + sx * 0.7, 0.3, 0.3 + sz * 1.0], [-0.9 + sx * 1.25, 0.2, 0.3 + sz * 1.5], 0.06, mix(m, d, 0.4), { n: 4 }); g.box(-0.9 + sx * 1.25, 0, 0.3 + sz * 1.5, 0.3, 0.2, 0.3, DSTEEL); }
    // radar truck
    g.box(1.9, 0.35, -1.0, 1.3, 0.25, 3.2, DSTEEL); wheels2(g, 1.9, 0.6, [-2.2, -0.2, 0.3], 0.3, 0.22);
    g.box(1.9, 0.6, 0.15, 1.4, 0.9, 0.9, m, { t: [0.95, 0.8] }); g.box(1.9, 1.05, 0.59, 1.2, 0.3, 0.04, GLASS, { g: 0.5 });
    g.box(1.9, 0.6, -1.5, 1.4, 0.6, 2.0, mix(m, d, 0.3));
    g.at([1.9, 1.2, -1.6], [-0.3, -0.5, 0], () => { g.box(0, 0, 0, 1.5, 1.7, 0.18, GREY_L); g.cells(0, 0.08, 0.095, 1.4, 1.54, 4, 5, mix(m, GREY_D, 0.5), { gap: 0.12 }); g.box(0, 0.3, -0.25, 0.3, 0.9, 0.3, d); });
    g.tube([0.2, 0.04, -0.6], [1.2, 0.04, -1.0], 0.04, BLACK, { n: 3 }); g.tube([-0.5, 0.04, -0.8], [0.2, 0.04, -0.6], 0.04, BLACK, { n: 3 });
    g.box(-1.9, 0, -2.2, 1.4, 1.1, 1.0, mix(m, l, 0.3), { nb: true }); g.box(-1.9, 1.1, -2.2, 1.44, 0.1, 1.04, a); door(g, -1.9, 0, -1.68, 0.5, 0.9, d); antenna(g, -2.4, 1.2, -2.5, 1.5, CYAN);
    sandbags(g, -0.9, 0, 2.65, 3.0, 0, 2); sandbags(g, -2.7, 0, 1.2, 2.5, Math.PI / 2, 2); crate(g, 0.6, 0, 2.2, 0.6, mix(m, d, 0.3)); lamp(g, 2.7, 0, 2.6, 2.3, -0.3, -0.2);
    g.ring(-0.9, 0.03, 0.3, 1.7, 1.82, YELLOW, 16);
  });
  t.tube([0, 0, 0], [0, 0.14, 0], 0.55, mix(m, d, 0.3), { n: 8 });
  for (const s of [-1, 1]) t.box(s * 0.92, 0.1, 0, 0.12, 1.0, 0.7, mix(m, d, 0.3), { t: [1, 0.5] });
  t.at([0, 0.85, -0.1], [-0.95, 0, 0], () => {
    t.box(0, -0.9, 0.3, 1.7, 2.0, 2.3, m, { ct: mix(m, l, 0.5) });
    t.cells(0, -0.82, 1.48, 1.56, 1.84, 4, 5, 0x24262a, { gap: 0.22 }); t.cells(0, -0.86, 1.465, 1.64, 1.92, 1, 1, mix(l, WHITE, 0.3), { gap: 0 });
    t.box(0, 1.1, 0.3, 1.74, 0.03, 0.4, a); for (const s of [-1, 1]) t.box(s * 0.86, -0.3, 0.3, 0.03, 0.4, 1.2, a);
    for (const z of [-0.5, 1.0]) t.box(0, -0.93, z, 1.76, 2.06, 0.08, mix(m, d, 0.4));
  });
  t.tube([0, 0.2, 0.5], [0, 0.6, 1.0], 0.07, STEEL, { n: 6 });
  const c = Math.cos(0.95), s = Math.sin(0.95);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, T + 0.7, 0.3], t]], muzzle: [0, 0.85 + 0.1 * c + 1.48 * s, -0.1 + 1.48 * c - 0.1 * s], height: 3.6 };
};

D.sling = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  base(g, 6, 6, mix(CONC, DIRT, 0.3));
  g.at([0, T, 0], [0, 0, 0], () => {
    // trailer with erected 12-canister pack
    g.box(-0.9, 0.5, 0, 1.7, 0.3, 4.6, mix(m, d, 0.35)); wheels2(g, -0.9, 0.75, [-1.5, -0.8], 0.34, 0.24);
    for (const sx of [-1, 1]) for (const z of [1.9, -2.0]) { g.tube([-0.9 + sx * 0.8, 0.6, z], [-0.9 + sx * 1.4, 0.25, z], 0.06, mix(m, d, 0.4), { n: 4 }); g.box(-0.9 + sx * 1.4, 0, z, 0.3, 0.25, 0.3, DSTEEL); }
    g.at([-0.9, 0.8, 0.9], [0.14, 0, 0], () => {
      g.box(0, 0, -0.55, 1.6, 3.3, 0.14, mix(m, d, 0.4));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.tube([-0.75 + i * 0.5, 0.15, -0.3 + j * 0.44], [-0.75 + i * 0.5, 3.5, -0.3 + j * 0.44], 0.2, j === 1 ? mix(m, l, 0.25) : m, { n: 6, c1: a });
      g.box(0, 3.3, 0.08, 2.1, 0.12, 1.2, mix(m, d, 0.4)); g.box(0, 1.5, 0.08, 2.1, 0.1, 1.2, mix(m, d, 0.4)); g.box(0, 0.1, 0.08, 2.1, 0.14, 1.2, d);
    });
    for (const s of [-1, 1]) g.tube([-0.9 + s * 0.6, 0.8, -1.2], [-0.9 + s * 0.6, 2.6, 0.5], 0.07, STEEL, { n: 6 });
    g.box(-0.9, 0.8, -1.6, 1.5, 0.7, 1.2, mix(m, l, 0.2)); g.box(-0.9, 1.5, -1.6, 1.52, 0.08, 1.22, a);
    // multi-mission radar
    g.box(1.8, 0.3, -1.2, 1.5, 0.5, 2.6, mix(m, d, 0.3)); wheels2(g, 1.8, 0.65, [-2.0, -0.4], 0.3, 0.22);
    g.at([1.8, 0.8, -1.2], [-0.35, -0.3, 0], () => { g.box(0, 0, 0, 1.9, 2.1, 0.2, GREY_L); g.cells(0, 0.08, 0.105, 1.8, 1.94, 5, 5, mix(m, GREY_D, 0.5), { gap: 0.1 }); g.box(0, 0.2, -0.3, 0.4, 1.2, 0.4, d); });
    g.box(1.8, 0, 1.6, 1.5, 1.2, 1.3, mix(m, l, 0.3), { nb: true }); g.box(1.8, 1.2, 1.6, 1.54, 0.1, 1.34, a); door(g, 1.8, 0, 2.27, 0.5, 0.95, d); g.box(1.02, 0.6, 1.6, 0.05, 0.3, 0.5, CYAN, { g: 1.6 }); antenna(g, 2.3, 1.3, 1.2, 1.5, CYAN);
    g.tube([0.1, 0.04, 0.5], [1.2, 0.04, 1.4], 0.04, BLACK, { n: 3 });
    sandbags(g, -0.9, 0, 2.7, 3.0, 0, 2); sandbags(g, -2.75, 0, 0.6, 2.5, Math.PI / 2, 2); lamp(g, -2.7, 0, -2.6, 2.3, 0.3, 0.2); crate(g, 0.3, 0, -2.5, 0.6, mix(m, d, 0.3));
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-0.9, T + 4.3, 0.6], height: 4.6 };
};

D.arrow = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  base(g, 8, 8, mix(CONC, DIRT, 0.25));
  g.at([0, T, 0], [0, 0, 0], () => {
    // vertical six-pack launcher
    g.box(-1.9, 0.35, 0.4, 2.0, 0.35, 5.2, mix(m, d, 0.35)); wheels2(g, -1.9, 0.9, [1.6, 2.4], 0.36, 0.26);
    for (const sx of [-1, 1]) for (const z of [-1.8, 0.6]) { g.tube([-1.9 + sx * 0.9, 0.5, z], [-1.9 + sx * 1.6, 0.25, z], 0.07, mix(m, d, 0.4), { n: 4 }); g.box(-1.9 + sx * 1.6, 0, z, 0.36, 0.25, 0.36, DSTEEL); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = -2.55 + i * 0.65, z = -1.0 + j * 0.7;
      g.tube([x, 0.7, z], [x, 5.2, z], 0.31, j ? mix(m, l, 0.25) : m, { n: 8, c1: a }); g.tube([x, 4.6, z], [x, 4.8, z], 0.33, d, { n: 8, caps: false }); g.tube([x, 2.2, z], [x, 2.4, z], 0.33, d, { n: 8, caps: false });
    }
    g.box(-1.9, 0.7, -0.65, 2.3, 0.2, 1.8, d); g.box(-1.9, 0.9, -1.6, 2.0, 4.0, 0.16, mix(m, d, 0.4)); g.box(-1.9, 3.3, -0.65, 2.2, 0.12, 1.6, mix(m, d, 0.4));
    for (const s of [-1, 1]) g.tube([-1.9 + s * 0.7, 0.7, 1.6], [-1.9 + s * 0.7, 3.0, -0.2], 0.08, STEEL, { n: 6 });
    g.box(-1.9, 0.7, 2.2, 1.6, 0.8, 1.3, mix(m, l, 0.2)); g.box(-1.9, 1.5, 2.2, 1.62, 0.08, 1.32, a);
    g.ring(-1.9, 0.03, -0.65, 1.85, 2.0, YELLOW, 16);
    // big flat phased-array radar
    g.box(2.0, 0, -2.2, 3.0, 0.9, 1.8, mix(m, d, 0.3), { nb: true }); g.box(2.0, 0.9, -2.2, 1.0, 0.5, 1.0, d);
    g.at([2.0, 1.2, -2.3], [-0.42, 0, 0], () => { g.box(0, 0, 0, 3.6, 3.0, 0.3, GREY_L); g.cells(0, 0.1, 0.155, 3.44, 2.8, 8, 6, mix(m, GREY_D, 0.55), { gap: 0.1 }); g.box(0, 0.4, -0.3, 2.6, 2.0, 0.3, mix(m, d, 0.4)); g.box(0, 3.0, 0, 3.64, 0.08, 0.34, a); });
    for (const s of [-1, 1]) g.tube([2.0 + s * 1.2, 0.9, -3.0], [2.0 + s * 1.2, 2.6, -3.3], 0.07, STEEL, { n: 6 });
    // control shelter + generator
    bldg(g, 2.3, 0, 1.9, 2.4, 1.4, 1.8, mix(m, l, 0.35), { band: a, par: 0.1 }); door(g, 2.3, 0, 2.81, 0.6, 1.0, d); g.box(1.08, 0.6, 1.9, 0.05, 0.4, 0.8, CYAN, { g: 1.6 });
    acUnit(g, 2.8, 1.4, 1.6); dish(g, 1.7, 1.4, 1.7, 0.4, -0.6); antenna(g, 3.3, 1.5, 2.6, 1.8, RED);
    g.box(3.3, 0, 0.1, 0.9, 0.8, 1.2, GREY_D, { nb: true }); g.at([2.84, 0, 0.1], [0, -Math.PI / 2, 0], () => g.cells(0, 0.15, 0, 1.0, 0.5, 5, 1, BLACK, { gap: 0.4 }));
    g.tube([0.3, 0.04, 0.2], [1.2, 0.04, 1.6], 0.04, BLACK, { n: 3 }); g.tube([2.2, 0.04, -1.2], [2.3, 0.04, 1.0], 0.04, BLACK, { n: 3 });
    fence(g, -3.85, 3.85, 3.85, 3.85, 0, 1.0, 7); lamp(g, 3.7, 0, 3.5, 2.5, -0.4, -0.2); lamp(g, -3.7, 0, -3.6, 2.5, 0.4, 0.2); sandbags(g, 0.1, 0, 3.3, 2.0, 0, 2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-1.9, T + 5.3, -0.65], height: 5.7 };
};

D.beam = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  base(g, 4, 4, CONC);
  g.at([0, T, 0], [0, 0, 0], () => {
    g.tube([0, 0, 0.4], [0, 0.5, 0.4], 1.05, CONC_D, { n: 8, r2: 0.95 }); g.tube([0, 0.5, 0.4], [0, 1.3, 0.4], 0.6, mix(m, d, 0.2), { n: 8, r2: 0.5 }); g.tube([0, 0.9, 0.4], [0, 1.02, 0.4], 0.58, a, { n: 8, r2: 0.56, caps: false });
    // power + cooling container
    g.box(0, 0, -1.3, 3.2, 1.2, 1.0, mix(m, l, 0.25), { nb: true, ct: GREY_D }); g.cells(0, 0.15, -0.795, 3.0, 0.9, 10, 1, DSTEEL, { gap: 0.45 });
    for (const x of [-0.9, 0.9]) g.ring(x, 1.23, -1.3, 0.06, 0.34, BLACK, 8);
    g.box(1.63, 0.4, -1.3, 0.04, 0.4, 0.6, CYAN, { g: 2 }); g.box(-1.63, 0.4, -1.3, 0.04, 0.4, 0.6, CYAN, { g: 2 });
    g.tube([-0.7, 0.3, -0.8], [-0.5, 0.3, 0.0], 0.07, BLACK, { n: 4 }); g.tube([0.7, 0.3, -0.8], [0.5, 0.3, 0.0], 0.07, YELLOW, { n: 4 });
    for (const [x, z] of [[-1.7, 1.7], [1.7, 1.7]]) { g.box(x, 0, z, 0.14, 0.5, 0.14, GREY_D); g.box(x, 0.5, z, 0.16, 0.08, 0.16, CYAN, { g: 2.5 }); }
    for (let i = 0; i < 8; i++) g.flat(-1.75 + i * 0.5, 0.03, 1.85, 0.25, 0.14, YELLOW);
    sandbags(g, -1.6, 0, 0.6, 2.0, Math.PI / 2, 3); sandbags(g, 1.6, 0, 0.9, 1.5, Math.PI / 2, 2); crate(g, 1.5, 0, -0.1, 0.5, mix(m, d, 0.3)); antenna(g, 1.4, 1.2, -1.6, 1.5, CYAN);
    for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + Math.PI / 8; g.box(Math.cos(an) * 0.98, 0.1, 0.4 + Math.sin(an) * 0.98, 0.16, 0.3, 0.1, i % 2 ? YELLOW : DSTEEL, { r: [0, -an + Math.PI / 2, 0] }); }
    for (const x of [-1.2, -0.4, 0.4, 1.2]) g.tube([x, 1.2, -1.5], [x, 1.2, -1.1], 0.06, STEEL, { n: 5 });
    g.box(0, 1.2, -1.75, 2.6, 0.2, 0.2, GREY_M); fence(g, -1.85, -1.9, 1.85, -1.9, 0, 0.9, 5); g.box(-0.9, 0.6, -0.78, 0.4, 0.3, 0.03, GREEN, { g: 1.8 });
    g.ring(0, 0.03, 0.4, 1.25, 1.4, YELLOW, 12);
  });
  t.tube([0, 0, 0], [0, 0.16, 0], 0.5, d, { n: 8 });
  for (const s of [-1, 1]) t.box(s * 0.62, 0.1, 0, 0.16, 0.95, 0.6, mix(m, d, 0.25), { t: [1, 0.7] });
  t.box(0, 0.4, -0.3, 1.1, 0.75, 1.3, m, { t: [0.9, 0.95], ct: mix(m, l, 0.5) });
  t.tube([0, 0.78, 0.3], [0, 0.78, 1.25], 0.42, mix(m, l, 0.3), { n: 10, r2: 0.46 }); t.tube([0, 0.78, 1.25], [0, 0.78, 1.32], 0.46, d, { n: 10, r2: 0.4, c1: CYAN, g1: 2.6 });
  t.tube([0.42, 1.2, 0.0], [0.42, 1.2, 0.9], 0.11, d, { n: 6, c1: RED, g1: 2 });
  for (let i = 0; i < 4; i++) t.box(0, 0.5 + i * 0.16, -0.97, 1.0, 0.06, 0.1, GREY_D);
  t.box(0, 1.16, -0.4, 0.7, 0.03, 0.5, a);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 1.3, 0.4], t]], muzzle: [0, 0.78, 1.32], height: 3.0 };
};

D.tower = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  const conc = mix(CONC, l, 0.3);
  base(g, 4, 4, mix(CONC, DIRT, 0.3));
  g.at([0, T, 0], [0, 0, 0], () => {
    g.tube([0, 0, 0], [0, 2.7, 0], 1.15, conc, { n: 8, r2: 0.9 }); g.tube([0, 2.15, 0], [0, 2.4, 0], 0.98, a, { n: 8, r2: 0.955, caps: false });
    g.tube([0, 2.7, 0], [0, 2.95, 0], 1.0, CONC_D, { n: 8, r2: 1.35 }); g.tube([0, 2.95, 0], [0, 3.35, 0], 1.35, conc, { n: 8, c1: CONC_D });
    g.cells(0, 3.05, 1.255, 0.8, 0.14, 1, 1, BLACK); g.at([0, 0, 0], [0, Math.PI / 2, 0], () => g.cells(0, 3.05, 1.255, 0.8, 0.14, 1, 1, BLACK)); g.at([0, 0, 0], [0, -Math.PI / 2, 0], () => g.cells(0, 3.05, 1.255, 0.8, 0.14, 1, 1, BLACK));
    door(g, 0, 0, 1.05, 0.7, 1.2, d); g.box(0, 1.25, 1.1, 0.9, 0.08, 0.3, CONC_D); g.box(0, 1.6, 0.97, 0.3, 0.2, 0.06, GLASS, { g: 0.6 });
    for (let i = 0; i < 7; i++) g.box(-1.1 + i * 0.01, 0.3 + i * 0.36, -0.2, 0.06, 0.04, 0.4, GREY_D, { r: [0, 0, 0] });
    g.box(0.9, 2.5, 0.75, 0.24, 0.16, 0.2, LAMP, { g: 2.5 }); g.box(-0.9, 2.5, 0.75, 0.24, 0.16, 0.2, LAMP, { g: 2.5 });
    sandbags(g, 0, 0, 1.75, 3.0, 0, 3); sandbags(g, -1.75, 0, 0.3, 2.5, Math.PI / 2, 2); sandbags(g, 1.75, 0, 0.3, 2.5, Math.PI / 2, 2);
    crate(g, 1.4, 0, -1.4, 0.6, mix(m, d, 0.3)); barrel(g, -1.4, 0, -1.4, mix(d, 0x3c5a34, 0.5)); antenna(g, -0.8, 3.35, -0.8, 1.6, RED);
    g.box(0.7, 3.35, -0.7, 0.4, 0.3, 0.4, GREY_D);
  });
  t.tube([0, 0, 0], [0, 0.3, 0], 0.4, d, { n: 8, r2: 0.3 });
  t.box(0, 0.3, 0.05, 0.5, 0.5, 0.8, m, { t: [0.85, 0.9], ct: mix(m, l, 0.5) });
  t.box(0.4, 0.4, 0.2, 0.3, 0.34, 0.5, mix(m, d, 0.4)); t.box(0.4, 0.5, 0.46, 0.2, 0.16, 0.03, CYAN, { g: 2 });
  t.box(-0.42, 0.36, 0.0, 0.3, 0.3, 0.5, mix(d, 0x3c4a34, 0.4));
  t.tube([0, 0.58, 0.4], [0, 0.58, 1.1], 0.07, d, { n: 6 }); t.tube([0, 0.58, 1.1], [0, 0.58, 1.9], 0.04, BLACK, { n: 6 }); t.tube([0, 0.58, 1.8], [0, 0.58, 1.95], 0.06, DSTEEL, { n: 6 });
  t.box(0, 0.805, -0.1, 0.36, 0.03, 0.4, a);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 3.35, 0], t]], muzzle: [0, 0.58, 1.95], height: 4.7 };
};

// ───────────────────────────── enemy buildings ─────────────────────────────
function tent(g, x, y, z, w, d, h, ry, col, a) {
  g.at([x, y, z], [0, ry, 0], () => {
    g.profz([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.1, h * 0.45], [0, h], [-w / 2 + 0.1, h * 0.45]], -d / 2, d / 2, col, { c1: sh(col, 0.85) });
    g.profz([[-w * 0.2, 0], [w * 0.2, 0], [0, h * 0.75]], d / 2, d / 2 + 0.03, 0x1e1c18, { n0: true });
    g.box(0, h - 0.02, 0, 0.1, 0.06, d + 0.3, sh(col, 0.7));
    if (a) g.box(0, h * 0.5, -d * 0.2, w * 0.92, 0.04, 0.3, a, { r: [0, 0, 0] });
    for (const s of [-1, 1]) for (const q of [-1, 1]) g.tube([s * w * 0.42, h * 0.45, q * d * 0.4], [s * (w / 2 + 0.3), 0, q * d * 0.45], 0.012, BLACK, { n: 3, caps: false });
  });
}
function rocks(g, list, col, seed) {
  const R = rng(seed);
  for (const [x, y, z, rx, ry, rz] of list) {
    const c = mix(col, R() > 0.5 ? 0x9c917c : 0x6f6657, R() * 0.5);
    g.sph(x, y, z, rx, ry, rz, c, { hemi: true, n: 7, m: 3, j: R, ja: 0.22, tw: R() * 6 });
  }
}
function miniPickup(g, x, y, z, ry, col, a) {
  g.at([x, y, z], [0, ry, 0], () => {
    wheels(g, 0.6, [0.95, -0.95], 0.3, 0.22, GREY_L);
    g.prof([[-1.6, 0.35], [1.55, 0.35], [1.6, 0.75], [0.7, 0.82], [-1.6, 0.8]], -0.72, 0.72, col);
    g.prof([[-0.3, 0.8], [0.7, 0.8], [0.4, 1.3], [-0.26, 1.32]], -0.68, 0.68, col); g.quad([-0.6, 0.86, 0.69], [0.6, 0.86, 0.69], [0.6, 1.26, 0.45], [-0.6, 1.26, 0.45], GLASS, 0.5);
    for (const s of [-1, 1]) g.box(s * 0.69, 0.88, 0.1, 0.04, 0.32, 0.5, GLASS, { g: 0.5 });
    g.box(0, 0.81, -0.95, 1.2, 0.03, 1.2, BLACK); if (a) g.box(0, 1.33, 0.07, 0.9, 0.04, 0.5, a);
  });
}

D.ehq = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, SANDST, 0.45), w2 = mix(m, SANDST, 0.3), wd = mix(m, d, 0.35);
  base(g, 12, 12, mix(DIRT, SANDST, 0.35));
  g.at([0, T, 0], [0, 0, 0], () => {
    // perimeter wall with gate at +Z
    const W = 5.6, th = 0.4, hh = 1.6;
    g.box(0, 0, -W, 11.9, hh, th, w2, { nb: true }); g.box(-W, 0, 0, th, hh, 11.1, w2, { nb: true }); g.box(W, 0, 0, th, hh, 11.1, w2, { nb: true });
    for (const s of [-1, 1]) { g.box(s * 3.85, 0, W, 4.2, hh, th, w2, { nb: true }); g.box(s * 1.75, 0, W, 0.6, 2.3, 0.6, wall, { nb: true }); g.box(s * 1.75, 2.3, W, 0.75, 0.14, 0.75, wd); g.box(s * 1.75, 2.44, W, 0.2, 0.16, 0.2, LAMP, { g: 2.2 }); }
    for (let i = 0; i < 11; i++) { g.box(-5.4 + i * 1.08, hh, -W, 0.5, 0.25, th, w2, { nb: true }); if (i < 10) { g.box(-W, hh, -4.9 + i * 1.08, th, 0.25, 0.5, w2, { nb: true }); g.box(W, hh, -4.9 + i * 1.08, th, 0.25, 0.5, w2, { nb: true }); } }
    g.box(0, 2.0, W, 3.0, 0.2, 0.3, wd); g.box(0, 1.5, W + 0.16, 1.6, 0.46, 0.04, a);
    g.tube([-1.35, 0.9, W - 0.5], [1.2, 1.0, W - 0.5], 0.05, WHITE, { n: 4 }); g.box(-1.4, 0, W - 0.5, 0.2, 1.0, 0.2, wd); for (let i = 0; i < 3; i++) g.box(-0.6 + i * 0.7, 0.9 + i * 0.027, W - 0.5, 0.25, 0.12, 0.12, a);
    // guard towers at the front corners
    for (const s of [-1, 1]) {
      g.box(s * 4.95, 0, 4.9, 1.7, 2.9, 1.7, wall, { nb: true, t: 0.9 }); g.box(s * 4.95, 2.9 , 4.9, 1.9, 0.14, 1.9, wd); parapet(g, s * 4.95, 3.04 , 4.9, 1.9, 1.9, 0.5, w2, 0.16);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([s * 4.95 + sx * 0.8, 3.5, 4.9 + sz * 0.8], [s * 4.95 + sx * 0.8, 4.3, 4.9 + sz * 0.8], 0.04, WOOD, { n: 4 });
      g.box(s * 4.95, 4.3, 4.9, 2.0, 0.1, 2.1, mix(d, 0x6a5a48, 0.5), { t: 0.8 }); g.box(s * 4.95, 2.0, 5.72, 0.4, 0.3, 0.05, BLACK); g.box(s * 4.95, 3.6, 5.4, 0.16, 0.12, 0.3, LAMP, { g: 2.2 });
    }
    // main building
    bldg(g, -1.0, 0, -2.6, 6.4, 2.6, 4.6, wall, { roof: sh(C(wall), 0.75), par: 0.3, band: a });
    bldg(g, -2.2, 2.6, -3.2, 3.2, 1.6, 3.0, mix(wall, w2, 0.5), { roof: sh(C(wall), 0.7), par: 0.25 });
    g.sph(-2.2, 4.2, -3.2, 1.0, 0.8, 1.0, mix(wall, WHITE, 0.3), { hemi: true, n: 8, m: 3 });
    door(g, -1.0, 0, -0.28, 1.2, 1.6, 0x241e18); g.box(-1.0, 1.6, -0.27, 1.5, 0.25, 0.08, wd); for (const s of [-1, 1]) g.box(-1.0 + s * 0.75, 0, -0.2, 0.2, 1.85, 0.2, w2);
    wins(g, 'z', -0.28, 1.0, -4.0, -2.0, 2, 0.4, 0.7, 0x241e18, 0); wins(g, 'z', -0.28, 1.0, 0.0, 2.0, 2, 0.4, 0.7, WARM, 1.0);
    wins(g, 'x', 2.22, 1.0, -4.6, -0.8, 3, 0.4, 0.7, 0x241e18, 0); wins(g, 'z', -1.68, 3.2, -3.5, -0.9, 3, 0.4, 0.6, WARM, 1.0);
    g.box(0.8, 2.6, -1.0, 2.4, 0.08, 1.2, wd); for (const x of [-0.3, 1.9]) g.tube([x, 0, -0.5], [x, 2.6, -0.5], 0.06, WOOD, { n: 4 });
    barrel(g, 1.4, 2.9, -4.2, BLACK, 0.4, 0.8); barrel(g, 0.4, 2.9, -4.3, 0x2c3a52, 0.32, 0.7); dish(g, 1.5, 2.9, -2.8, 0.55, 0.8); mast(g, -3.4, 4.5, -4.3, 2.6, { r: 0.2 }); antenna(g, 0.2, 2.9, -1.2, 1.8);
    flag(g, -0.6, 4.5, -2.0, 2.2, a); flag(g, 1.75, 2.44, W, 1.6, a);
    // yard
    sandbags(g, -2.6, 0, 3.6, 2.5, 0.3, 3); sandbags(g, 2.6, 0, 3.6, 2.5, -0.3, 3);
    net(g, 4.0, 2.0, -2.6, 2.8, 4.6, mix(m, 0x6a6a3a, 0.5), wd, 7, 0);
    crate(g, 3.6, 0, -3.6, 0.8, mix(wd, 0x4a5038, 0.5)); crate(g, 4.5, 0, -3.5, 0.7, WOOD, 0.3); crate(g, 3.7, 0.8, -3.6, 0.6, WOOD, 0.5); crate(g, 4.3, 0, -1.6, 0.8, mix(wd, 0x4a5038, 0.5), 0.2);
    for (let i = 0; i < 4; i++) g.tube([3.4 + i * 0.22, 0.12, -2.9], [3.4 + i * 0.22, 0.12, -1.9], 0.09, mix(m, 0x4a5038, 0.6), { n: 6, c1: a });
    barrel(g, -4.8, 0, -0.5, 0x3a4a5a); barrel(g, -4.8, 0, -1.0, a); barrel(g, -4.4, 0, -0.8, 0x4a4a3a);
    miniPickup(g, 3.9, 0, 1.6, 2.8, mix(l, WHITE, 0.5), a);
    g.flat(0, 0.03, 3.0, 2.4, 5.4, mix(DIRT, d, 0.25));
    lamp(g, -5.3, 0, -5.2, 2.8, 0.4, 0.3);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 7.4 };
};

D.ecamp = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const tc = mix(m, 0x8a8660, 0.4), wd = mix(m, d, 0.4);
  base(g, 10, 8, mix(DIRT, SANDST, 0.25));
  g.at([0, T, 0], [0, 0, 0], () => {
    tent(g, -3.2, 0, -1.9, 2.6, 3.4, 1.7, 0.08, tc, a); tent(g, -0.2, 0, -2.2, 2.6, 3.4, 1.7, -0.06, mix(tc, l, 0.3), a); tent(g, -3.3, 0, 2.2, 2.2, 2.6, 1.4, Math.PI / 2 + 0.1, mix(tc, d, 0.25));
    // shack
    g.box(3.3, 0, -2.5, 2.8, 1.7, 2.4, mix(l, SANDST, 0.4), { nb: true }); g.box(3.3, 1.7, -2.5, 3.2, 0.1, 2.9, mix(GREY_M, 0x8a6a4a, 0.4), { r: [0.12, 0, 0] });
    door(g, 3.0, 0, -1.28, 0.7, 1.2, 0x241e18); g.box(4.0, 0.8, -1.29, 0.5, 0.4, 0.05, WARM, { g: 1.0 });
    for (let i = 0; i < 6; i++) g.box(1.95 + i * 0.54, 1.75 + 0.0, -2.5, 0.06, 0.05, 2.9, GREY_D, { r: [0.12, 0, 0] });
    barrel(g, 4.4, 1.86, -3.2, BLACK, 0.3, 0.6);
    // campfire
    g.ring(0.6, 0.03, 1.4, 0.0, 0.7, 0x3a3028, 8);
    for (let i = 0; i < 6; i++) { const an = i * 1.047; g.box(0.6 + Math.cos(an) * 0.5, 0, 1.4 + Math.sin(an) * 0.5, 0.2, 0.14, 0.2, ROCK); }
    for (let i = 0; i < 3; i++) g.tube([0.6 + Math.cos(i * 2.1) * 0.3, 0.05, 1.4 + Math.sin(i * 2.1) * 0.3], [0.6 - Math.cos(i * 2.1) * 0.1, 0.4, 1.4 - Math.sin(i * 2.1) * 0.1], 0.05, 0x3a2a1c, { n: 4 });
    g.tube([0.6, 0.08, 1.4], [0.6, 0.6, 1.4], 0.2, FIRE, { n: 5, r2: 0.02, g: 2.5 }); g.tube([0.6, 0.08, 1.4], [0.6, 0.36, 1.4], 0.28, 0xffc44a, { n: 5, r2: 0.1, g: 3 });
    g.tube([-0.5, 0.14, 2.3], [0.8, 0.14, 2.6], 0.14, WOOD, { n: 6 }); g.tube([1.7, 0.14, 0.6], [1.9, 0.14, 1.9], 0.14, WOOD, { n: 6 });
    // training frame
    for (const z of [0.4, 2.6]) for (const s of [-1, 1]) g.tube([3.6 + s * 0.5, 0, z], [3.6 + s * 0.5, 1.7, z], 0.05, WOOD, { n: 4 });
    for (let i = 0; i < 6; i++) g.tube([3.1, 1.7, 0.4 + i * 0.44], [4.1, 1.7, 0.4 + i * 0.44], 0.03, GREY_D, { n: 3, caps: false });
    for (const s of [-1, 1]) g.tube([3.6 + s * 0.5, 1.7, 0.4], [3.6 + s * 0.5, 1.7, 2.6], 0.04, WOOD, { n: 4 });
    for (const x of [2.4, 4.6]) { g.tube([x, 0, 3.5], [x, 1.2, 3.5], 0.04, WOOD, { n: 4 }); g.box(x, 0.5, 3.52, 0.6, 0.8, 0.05, 0xd8d2bc); g.box(x, 0.75, 3.55, 0.25, 0.25, 0.03, a); }
    crate(g, 1.6, 0, -3.0, 0.7, mix(wd, 0x4a5038, 0.5)); crate(g, 1.5, 0, -2.2, 0.6, WOOD, 0.3); crate(g, 1.6, 0.7, -3.0, 0.5, WOOD, 0.6);
    for (let i = 0; i < 3; i++) g.box(1.3 + i * 0.12, 0.0, -0.9, 0.06, 0.9, 0.08, BLACK, { r: [0.2, 0, 0] });
    g.tube([1.1, 0.75, -0.72], [1.8, 0.75, -0.72], 0.03, WOOD, { n: 3 }); for (const x of [1.1, 1.8]) g.tube([x, 0, -0.72], [x, 0.75, -0.72], 0.03, WOOD, { n: 3 });
    flag(g, -1.6, 0, 0.6, 3.4, a);
    sandbags(g, -1.5, 0, 3.6, 3.0, 0, 3); sandbags(g, 1.4, 0, 3.7, 1.5, 0, 2); sandbags(g, -4.7, 0, 0.3, 2.0, Math.PI / 2, 2);
    g.tube([-4.6, 0, -3.7], [-4.6, 1.5, -3.7], 0.04, WOOD, { n: 4 }); g.tube([-1.7, 0, -3.8], [-1.7, 1.5, -3.8], 0.04, WOOD, { n: 4 }); g.tube([-4.6, 1.45, -3.7], [-1.7, 1.45, -3.8], 0.012, BLACK, { n: 3, caps: false });
    for (let i = 0; i < 4; i++) g.box(-4.2 + i * 0.6, 1.0, -3.72, 0.4, 0.44, 0.03, [0xd8d2bc, a, 0x6a7a8a, 0xd8d2bc][i]);
    barrel(g, 4.6, 0, -0.6, 0x3a4a5a); barrel(g, 4.6, 0, -0.1, wd); lamp(g, 1.9, 0, -3.8, 2.4, 0.3, 0.3);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.7 };
};

D.eworkshop = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wall = mix(l, SANDST, 0.4), tin = mix(GREY_M, 0x8a6a4a, 0.35), wd = mix(m, d, 0.4);
  base(g, 12, 10, mix(DIRT, CONC, 0.4));
  g.at([0, T, 0], [0, 0, 0], () => {
    // open shed
    g.box(-2.0, 0, -4.5, 7.6, 2.3, 0.3, wall, { nb: true }); g.box(-5.65, 0, -2.0, 0.3, 2.5, 5.2, wall, { nb: true, t: [1, 1] });
    for (const x of [-5.6, -2.0, 1.6]) g.box(x, 0, 0.5, 0.22, 2.9, 0.22, wd, { nb: true });
    g.at([-2.0, 2.25, -2.0], [0.13, 0, 0], () => { g.box(0, 0, 0, 8.0, 0.1, 5.6, tin); for (let i = 0; i < 12; i++) g.box(-3.7 + i * 0.67, 0.1, 0, 0.08, 0.05, 5.6, sh(tin, 0.8)); g.box(1.5, 0.105, 0.6, 1.4, 0.03, 1.2, 0x7a5a40); g.box(-2.5, 0.105, -1.2, 1.2, 0.03, 1.6, sh(tin, 1.15)); });
    g.box(-2.0, 2.85, 0.5, 7.6, 0.16, 0.16, wd); g.box(-2.0, 2.4, 0.6, 2.2, 0.4, 0.05, a);
    g.flat(-2.0, 0.03, -2.0, 7.0, 4.6, 0x4a4640);
    // vehicle on stands
    g.box(-3.6, 0.5, -2.0, 1.5, 0.3, 3.4, wd); g.box(-3.6, 0.8, -1.0, 1.5, 0.75, 1.2, m, { t: [0.9, 0.8] }); g.box(-3.6, 0.8, -2.9, 1.5, 0.3, 1.5, mix(m, d, 0.2));
    for (const s of [-1, 1]) for (const z of [-3.2, -0.8]) g.box(-3.6 + s * 0.6, 0, z, 0.3, 0.5, 0.3, 0x5a3a2a);
    g.tube([-4.6, 0.3, -3.0], [-4.35, 0.3, -3.0], 0.36, RUBBER, { n: 8 }); g.tube([-2.2, 0.14, -0.4], [-2.2, 0.38, -0.4], 0.36, RUBBER, { n: 8 });
    g.box(-2.9, 0.82, -0.3, 0.1, 0.1, 0.1, 0xbfe6ff, { g: 3 }); g.box(-2.85, 0.75, -0.25, 0.2, 0.06, 0.2, FIRE, { g: 2.5 });
    // workbench + rocket rack
    g.box(0.3, 0, -3.9, 2.4, 0.8, 0.7, WOOD, { nb: true }); g.box(0.3, 0.8, -3.9, 2.5, 0.06, 0.8, sh(WOOD, 1.2)); g.box(-0.3, 0.86, -3.9, 0.4, 0.26, 0.3, 0xb03a2e); g.box(0.9, 0.86, -3.9, 0.5, 0.16, 0.4, DSTEEL);
    for (let i = 0; i < 4; i++) g.tube([-0.6 + i * 0.26, 0.2 + (i % 2) * 0.04, -2.6], [-0.6 + i * 0.26, 0.2 + (i % 2) * 0.04, -0.6], 0.1, mix(m, 0x4a5038, 0.6), { n: 6, c1: a });
    g.box(-0.2, 0, -1.6, 1.3, 0.1, 0.2, WOOD); g.box(-0.2, 0, -2.3, 1.3, 0.1, 0.2, WOOD);
    // brick annex
    bldg(g, 3.9, 0, -2.9, 3.4, 2.2, 3.4, mix(wall, 0xa8765a, 0.35), { par: 0.2, roof: sh(C(wall), 0.7) });
    door(g, 3.4, 0, -1.18, 0.8, 1.3, 0x241e18); g.box(4.6, 0.9, -1.19, 0.6, 0.5, 0.05, WARM, { g: 1.0 }); acUnit(g, 4.6, 0, -0.9, 0); barrel(g, 4.6, 2.2, -3.8, BLACK, 0.4, 0.8); g.tube([3.2, 2.2, -3.6], [3.2, 3.6, -3.6], 0.1, GREY_D, { n: 6 });
    // yard: tyres, scrap, hoist, barrels
    for (let i = 0; i < 4; i++) g.tube([4.9, i * 0.2, 1.4], [4.9, i * 0.2 + 0.18, 1.4], 0.36, RUBBER, { n: 8 }); for (let i = 0; i < 2; i++) g.tube([4.2, i * 0.2, 1.9], [4.2, i * 0.2 + 0.18, 1.9], 0.36, RUBBER, { n: 8 });
    const R = rng(11);
    for (let i = 0; i < 9; i++) g.box(3.9 + R() * 1.4, R() * 0.4, 3.4 + R() * 0.9, 0.3 + R() * 0.7, 0.1 + R() * 0.3, 0.3 + R() * 0.6, [0x6a5a4a, 0x7a4a36, DSTEEL, m][i % 4], { r: [R() - 0.5, R() * 3, R() - 0.5] });
    for (const s of [-1, 1]) g.tube([1.2 + s * 0.6, 0, 2.6], [1.2, 2.3, 2.6], 0.05, YELLOW, { n: 4 }); g.tube([1.2, 2.3, 2.6], [1.2, 2.5, 3.6], 0.05, YELLOW, { n: 4 }); g.tube([1.2, 0, 3.4], [1.2, 2.3, 2.6], 0.05, YELLOW, { n: 4 });
    g.tube([1.2, 2.48, 3.5], [1.2, 1.2, 3.5], 0.012, BLACK, { n: 3, caps: false }); g.box(1.2, 0.7, 3.5, 0.5, 0.5, 0.6, DSTEEL);
    barrel(g, -5.2, 0, 2.0, a); barrel(g, -4.7, 0, 2.1, 0x3a4a5a); barrel(g, -5.0, 0, 2.6, 0x4a4a3a); barrel(g, -5.3, 0, 3.4, 0x4a4a3a, 0.2, 0.25);
    miniPickup(g, -1.6, 0, 3.0, 1.4, mix(l, 0xc8c2b0, 0.5), a);
    crate(g, -4.2, 0, 4.2, 0.7, WOOD, 0.3); lamp(g, 2.3, 0, 0.9, 2.8, 0.2, 0.4); g.flat(-1.6, 0.031, 3.0, 2.2, 1.6, 0x4a4238);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9 };
};

D.tunnel = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, SANDST, 0.3);
  base(g, 4, 4, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    rocks(g, [[0, 0, -0.75, 1.9, 1.5, 1.2], [-1.3, 0, -0.2, 0.7, 0.6, 0.9], [1.3, 0, -0.3, 0.7, 0.7, 0.8]], dirt, 5);
    // concrete-framed sloping shaft facing +Z
    g.prof([[-0.9, 0], [0.9, 0], [0.9, 1.25], [-0.9, 1.75]], -0.95, -0.7, CONC); g.prof([[-0.9, 0], [0.9, 0], [0.9, 1.25], [-0.9, 1.75]], 0.7, 0.95, CONC);
    g.prof([[-0.9, 1.75], [0.9, 1.25], [1.0, 1.45], [-0.9, 1.98]], -1.0, 1.0, CONC_D);
    g.quad([-0.7, 0.02, 0.9], [0.7, 0.02, 0.9], [0.7, 1.24, 0.88], [-0.7, 1.24, 0.88], 0x0e0d0c);
    for (let i = 0; i < 3; i++) g.box(0, 0, 1.0 + i * 0.22, 1.4, 0.14 - i * 0.04, 0.22, CONC_D);
    g.box(0, 0.95, 0.91, 0.14, 0.1, 0.03, WARM, { g: 1.8 }); g.box(0.825, 0.6, 0.92, 0.2, 0.3, 0.03, a);
    net(g, 0, 2.5, 0.3, 3.7, 3.3, mix(m, 0x6a6a3a, 0.5), mix(wd, 0x4a4a2a, 0.4), 3, 0);
    sandbags(g, -1.2, 0, 1.6, 1.0, 0.5, 2); sandbags(g, 1.3, 0, 1.6, 1.0, -0.5, 2);
    crate(g, 1.4, 0, 0.7, 0.5, mix(wd, 0x4a5038, 0.5), 0.2); barrel(g, -1.5, 0, 0.8, 0x4a4a3a, 0.17, 0.5);
    for (let i = 0; i < 3; i++) g.tube([1.25 + i * 0.16, 0.6, 0.55], [1.25 + i * 0.16, 0.6, 1.15], 0.06, mix(m, 0x4a5038, 0.6), { n: 5, c1: a });
    g.tube([-1.6, 0.05, 1.6], [-0.3, 0.05, 1.75], 0.03, BLACK, { n: 3 });
    sandbags(g, -1.75, 0, -0.2, 2.0, Math.PI / 2, 2); sandbags(g, 1.75, 0, -0.4, 1.5, Math.PI / 2, 2); sandbags(g, 0, 1.98, 0.75, 1.5, 0, 1);
    rocks(g, [[-1.5, 0, -1.5, 0.45, 0.4, 0.45], [1.55, 0, -1.5, 0.4, 0.5, 0.4], [0.2, 0, -1.7, 0.5, 0.35, 0.3]], ROCK, 8);
    for (let i = 0; i < 4; i++) g.box(-1.45 + (i % 2) * 0.24, 0, 1.0 + Math.floor(i / 2) * 0.3, 0.18, 0.4, 0.26, i % 2 ? 0x4a5038 : 0x8a3a2e, { t: [1, 0.85] });
    crate(g, 1.45, 0.5, 0.7, 0.4, WOOD, 0.6); g.box(-0.82, 0.02, 0.9, 0.06, 1.2, 0.06, WOOD); g.box(-0.82, 1.3, 0.93, 0.3, 0.2, 0.03, a);
    g.flat(0, 0.03, 1.7, 1.2, 0.6, sh(C(dirt), 0.75)); lamp(g, 1.7, 0, 1.75, 1.6, -0.25, -0.1);
    for (const s of [-1, 1]) g.tube([s * 0.6, 0.1, 0.95], [s * 0.6, 1.1, 0.93], 0.025, GREY_D, { n: 3 });
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 1], height: 3.0 };
};

D.erocket = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, SANDST, 0.3), tc = mix(m, 0x4a5038, 0.5);
  base(g, 6, 6, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    const R = rng(21);
    for (let i = 0; i < 9; i++) { const an = Math.PI * 0.75 + i * Math.PI * 1.5 / 8; g.sph(Math.cos(an) * 2.3, 0, Math.sin(an) * 2.3 * -1, 0.75, 0.5 + R() * 0.25, 0.75, mix(dirt, 0x6f6657, R() * 0.4), { hemi: true, n: 6, m: 2, j: R, ja: 0.2 }); }
    g.ring(0, 0.03, 0, 0, 1.5, 0x3a352e, 10);
    g.box(0, 0, 0, 1.6, 0.2, 2.0, DSTEEL); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([sx * 0.6, 0.15, sz * 0.8], [sx * 1.2, 0, sz * 1.3], 0.05, wd, { n: 4 });
    g.tube([0, 0.2, 0], [0, 0.5, 0], 0.4, wd, { n: 8 });
    for (let i = 0; i < 5; i++) g.tube([-1.9 + (i % 3) * 0.2, 0.1 + (i > 2 ? 0.18 : 0), 2.0], [-0.5 + (i % 3) * 0.2, 0.1 + (i > 2 ? 0.18 : 0), 2.5], 0.09, tc, { n: 6, c1: a });
    crate(g, 1.6, 0, 2.2, 0.7, mix(wd, 0x4a5038, 0.5), 0.3); crate(g, 2.2, 0, 1.4, 0.5, WOOD, 0.1);
    net(g, -1.7, 1.7, -1.4, 2.0, 2.0, mix(m, 0x6a6a3a, 0.5), wd, 9, 0); barrel(g, -1.9, 0, -1.4, 0x4a4a3a); crate(g, -1.4, 0, -1.8, 0.6, WOOD);
    flag(g, 2.0, 0, -2.6, 2.6, a); sandbags(g, 0, 0, 2.75, 2.0, 0, 2);
  });
  for (const s of [-1, 1]) t.box(s * 0.72, 0, 0, 0.1, 0.8, 0.8, wd, { t: [1, 0.5] });
  t.at([0, 0.6, 0], [-0.6, 0, 0], () => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) t.tube([-0.45 + i * 0.3, -0.22 + j * 0.3, -1.1], [-0.45 + i * 0.3, -0.22 + j * 0.3, 1.5], 0.13, j === 1 ? mix(tc, l, 0.2) : tc, { n: 6, c1: BLACK, c0: BLACK });
    for (const z of [-0.8, 0.3, 1.3]) t.box(0, -0.42, z, 1.34, 1.0, 0.08, wd);
    t.box(0, 0.6, 0.0, 0.8, 0.03, 0.5, a);
  });
  t.tube([0, 0.05, 0.3], [0, 0.5, 0.9], 0.05, STEEL, { n: 6 });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 0.5, 0], t]], muzzle: [0, 0.6 + 1.5 * Math.sin(0.6), 1.5 * Math.cos(0.6)], height: 2.6 };
};

D.edrone = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, SANDST, 0.3), dc = mix(l, 0xd8d2bc, 0.5);
  base(g, 8, 8, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    for (const x of [-2.4, 0.1]) {                                                   // launch rails
      g.at([x, 0.25, 0.3], [-0.32, 0, 0], () => {
        for (const s of [-1, 1]) g.box(s * 0.3, 0.5, 0, 0.09, 0.12, 5.4, DSTEEL);
        for (let i = 0; i < 7; i++) g.box(0, 0.46, -2.5 + i * 0.83, 0.66, 0.06, 0.08, GREY_D);
        for (let i = 0; i < 6; i++) g.tube([-0.3, 0.5, -2.5 + i * 0.83], [0.3, 0.5, -1.67 + i * 0.83], 0.02, GREY_D, { n: 3, caps: false });
        g.box(0, 0.62, -1.0, 0.5, 0.14, 0.7, wd);
        miniDrone(g, 0, 0.78, -0.9, 0, dc, a);
      });
      for (const s of [-1, 1]) { g.tube([x + s * 0.3, 0, 2.2], [x + s * 0.3, 1.45, 2.2], 0.05, DSTEEL, { n: 4 }); g.tube([x + s * 0.7, 0, 1.2], [x + s * 0.3, 1.0, 1.2], 0.04, DSTEEL, { n: 3 }); g.tube([x + s * 0.3, 0, -1.8], [x + s * 0.3, 0.3, -1.8], 0.05, DSTEEL, { n: 4 }); }
      g.box(x, 0, -2.2, 1.1, 0.3, 0.9, wd); wheels2(g, x, 0.55, [-2.2], 0.25, 0.16);
      g.flat(x, 0.03, -3.2, 1.4, 1.0, 0x2e2a26);
    }
    // stacked spare drones on a rack
    for (let i = 0; i < 3; i++) g.at([2.6, 0.2 + i * 0.34, 2.4], [0, 0.2, 0], () => miniDrone(g, 0, 0, 0, 0, dc, a));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([2.6 + sx * 0.6, 0, 2.4 + sz * 0.5], [2.6 + sx * 0.6, 1.2, 2.4 + sz * 0.5], 0.035, GREY_D, { n: 3 });
    // control tent under a net + antenna
    tent(g, 2.45, 0, -1.9, 2.4, 2.8, 1.5, 0, mix(m, 0x8a8660, 0.4), a);
    net(g, 2.5, 2.2, -1.8, 3.0, 3.6, mix(m, 0x6a6a3a, 0.5), wd, 13, 0);
    g.box(2.6, 0, 0.1, 0.9, 0.7, 0.5, WOOD, { nb: true }); g.box(2.6, 0.7, 0.1, 0.5, 0.3, 0.06, 0x1c1e22); g.box(2.6, 0.74, 0.14, 0.42, 0.22, 0.02, CYAN, { g: 1.8 });
    mast(g, 3.5, 0, 3.5, 3.4, { r: 0.22 }); flag(g, -3.6, 0, 3.6, 2.8, a);
    barrel(g, -3.5, 0, -3.3, a); barrel(g, -3.0, 0, -3.5, 0x4a4a3a); barrel(g, -3.5, 0, -2.7, 0x3a4a5a); crate(g, 1.3, 0, 3.4, 0.7, mix(wd, 0x4a5038, 0.5), 0.2); crate(g, -1.1, 0, 3.5, 0.6, WOOD, 0.4);
    sandbags(g, -1.2, 0, -3.75, 3.0, 0, 2); sandbags(g, -3.75, 0, 0.8, 2.5, Math.PI / 2, 2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 2], height: 4.2 };
};

D.eballistic = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, CONC, 0.35), mc = mix(l, 0xd6d2c4, 0.5);
  base(g, 8, 8, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    const X = -1.3;
    g.flat(X, 0.03, -2.6, 3.4, 2.6, 0x2a2622); g.ring(X, 0.035, -2.6, 0.9, 1.6, 0x1e1b18, 10);
    // TEL truck
    g.at([X, 0, 0], [0, 0, 0], () => {
      wheels(g, 0.92, [3.0, 1.9, 0.2, -0.9, -2.0], 0.5, 0.36, d);
      g.box(0, 0.5, 0.3, 1.5, 0.4, 7.2, DSTEEL); g.box(0, 0.9, -0.4, 2.2, 0.3, 5.6, mix(m, d, 0.25));
      truckCab(g, 2.5, 3.85, 2.2, 0.85, 1.15, m, { slope: 0.5, belt: 0.5 });
      for (const s of [-1, 1]) { g.box(s * 0.8, 1.2, 1.4, 0.5, 0.7, 1.6, mix(m, d, 0.15)); g.tube([s * 1.0, 0.9, -3.0], [s * 1.3, 0, -3.0], 0.09, STEEL, { n: 6 }); g.box(s * 1.3, 0, -3.0, 0.4, 0.1, 0.4, DSTEEL); }
      g.box(0, 2.0, 3.1, 1.2, 0.05, 0.6, a);
      // erector arm + launch table
      g.box(0, 1.2, -3.05, 1.5, 0.3, 1.3, DSTEEL); g.box(0, 1.2, -2.2, 0.5, 5.3, 0.3, wd); g.box(0, 1.2, -2.0, 1.3, 0.25, 0.6, wd);
      for (const y of [2.6, 4.4, 5.9]) g.box(0, y, -2.55, 1.0, 0.12, 0.6, DSTEEL);
      for (const s of [-1, 1]) g.tube([s * 0.5, 1.2, -0.2], [s * 0.2, 3.6, -2.1], 0.09, STEEL, { n: 6 });
      // raised missile
      g.tube([0, 1.5, -2.95], [0, 5.6, -2.95], 0.46, mc, { n: 10 }); g.tube([0, 5.6, -2.95], [0, 7.3, -2.95], 0.46, mix(m, d, 0.5), { n: 10, r2: 0.04 });
      g.tube([0, 5.2, -2.95], [0, 5.6, -2.95], 0.475, a, { n: 10, caps: false }); g.tube([0, 3.3, -2.95], [0, 3.5, -2.95], 0.475, d, { n: 10, caps: false }); g.tube([0, 1.9, -2.95], [0, 2.1, -2.95], 0.475, d, { n: 10, caps: false });
      for (let i = 0; i < 4; i++) g.at([0, 1.5, -2.95], [0, i * Math.PI / 2 + Math.PI / 4, 0], () => g.prof([[0.4, 0], [0.95, 0], [0.95, 0.3], [0.4, 1.1]], -0.03, 0.03, mix(m, d, 0.5)));
      g.tube([0, 1.3, -2.95], [0, 1.5, -2.95], 0.3, 0x2c2e32, { n: 8, r2: 0.4 });
    });
    // support: fuel bowser, generator, berm
    tank(g, 2.5, 0.2, -1.6, 0.6, 2.6, 'z', mix(m, GREY_L, 0.4), a); g.box(2.5, 0.15, -1.6, 1.3, 0.2, 3.0, DSTEEL); wheels2(g, 2.5, 0.6, [-2.4, -0.8], 0.28, 0.2);
    g.tube([1.9, 0.5, -1.6], [0.2, 0.3, -2.2], 0.05, BLACK, { n: 4 });
    g.box(2.6, 0, 1.4, 1.3, 0.9, 1.0, GREY_D, { nb: true }); g.cells(2.6, 0.15, 1.905, 1.1, 0.6, 5, 1, BLACK, { gap: 0.4 }); g.box(2.2, 0.9, 1.4, 0.1, 0.5, 0.1, DSTEEL);
    const R = rng(31);
    for (let i = 0; i < 6; i++) g.sph(3.3, 0, -2.9 + i * 0.5 + 3.0 * (i > 2 ? 1 : 0), 0.55, 0.5 + R() * 0.3, 0.7, mix(dirt, 0x6f6657, R() * 0.4), { hemi: true, n: 6, m: 2, j: R, ja: 0.2 });
    sandbags(g, 1.0, 0, 3.7, 3.0, 0, 2); crate(g, 2.2, 0, 2.9, 0.7, mix(wd, 0x4a5038, 0.5), 0.2); barrel(g, 3.2, 0, 2.6, a); barrel(g, 3.5, 0, 3.1, 0x4a4a3a);
    lamp(g, -3.7, 0, 3.6, 2.8, 0.4, -0.3); flag(g, 3.0, 0, -3.75, 3.0, a);
    net(g, 2.6, 2.1, 1.5, 2.6, 2.4, mix(m, 0x6a6a3a, 0.5), wd, 17, 0);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-1.3, T + 7.3, -2.95], height: 7.7 };
};

D.esam = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G(), r = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, SANDST, 0.3), mc = mix(l, 0xd6d2c4, 0.5);
  base(g, 6, 6, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    g.box(-0.9, 0.2, 0.4, 1.8, 0.3, 2.6, wd); g.tube([-0.9, 0.5, 0.4], [-0.9, 0.9, 0.4], 0.55, mix(m, d, 0.2), { n: 8, r2: 0.45 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.tube([-0.9 + sx * 0.8, 0.35, 0.4 + sz * 1.1], [-0.9 + sx * 1.4, 0.12, 0.4 + sz * 1.6], 0.06, wd, { n: 4 }); g.box(-0.9 + sx * 1.4, 0, 0.4 + sz * 1.6, 0.3, 0.12, 0.3, DSTEEL); }
    // radar cabin
    g.box(1.8, 0.3, -1.6, 1.6, 1.3, 2.0, mix(m, l, 0.15), { nb: true }); wheels2(g, 1.8, 0.75, [-2.2, -1.0], 0.3, 0.2); g.box(1.8, 1.4, -1.6, 1.64, 0.14, 2.04, a, { nb: true }); g.box(1.8, 1.6, -1.6, 1.66, 0.06, 2.06, wd);
    door(g, 1.8, 0.4, -0.58, 0.5, 0.9, d); g.box(0.98, 0.9, -1.6, 0.05, 0.3, 0.6, GLASS, { g: 0.5 }); g.tube([1.8, 1.68, -1.6], [1.8, 2.4, -1.6], 0.1, DSTEEL, { n: 6 });
    g.tube([0.0, 0.04, -0.3], [1.1, 0.04, -1.0], 0.04, BLACK, { n: 3 });
    sandbags(g, -0.9, 0, 2.7, 3.5, 0, 3); sandbags(g, -2.75, 0, 0.8, 3.0, Math.PI / 2, 2); sandbags(g, 1.3, 0, 2.0, 1.5, -0.8, 2);
    for (let i = 0; i < 2; i++) g.tube([1.5 + i * 0.3, 0.14, 0.4], [1.5 + i * 0.3, 0.14, 2.2], 0.12, mc, { n: 6, r2: 0.12, c1: a });
    crate(g, 2.4, 0, 0.7, 0.6, mix(wd, 0x4a5038, 0.5), 0.2); barrel(g, -2.4, 0, -2.4, 0x4a4a3a); flag(g, -2.6, 0, -1.6, 2.6, a);
  });
  t.tube([0, 0, 0], [0, 0.16, 0], 0.45, d, { n: 8 });
  t.box(0, 0.1, 0, 0.6, 0.7, 0.8, m, { t: [0.8, 0.8] });
  t.at([0, 0.7, 0], [-0.5, 0, 0], () => {
    t.box(0, -0.06, 0.1, 1.9, 0.12, 0.3, wd);
    for (const x of [-0.8, 0, 0.8]) {
      t.box(x, -0.1, 0.2, 0.12, 0.1, 2.4, DSTEEL);
      t.tube([x, 0.14, -1.2], [x, 0.14, 1.3], 0.13, mc, { n: 6, c0: 0x2c2e32 }); t.tube([x, 0.14, 1.3], [x, 0.14, 1.9], 0.13, a, { n: 6, r2: 0.02 });
      for (let i = 0; i < 4; i++) t.at([x, 0.14, -1.0], [0, 0, i * Math.PI / 2 + Math.PI / 4], () => t.box(0, 0.1, 0, 0.03, 0.22, 0.4, wd));
      for (let i = 0; i < 4; i++) t.at([x, 0.14, 0.4], [0, 0, i * Math.PI / 2 + Math.PI / 4], () => t.box(0, 0.1, 0, 0.03, 0.14, 0.3, wd));
    }
  });
  r.tube([0, 0, 0], [0, 0.3, 0], 0.12, DSTEEL, { n: 6 });
  r.at([0, 0.9, 0], [-0.25, 0, 0], () => {
    for (let i = -2; i <= 2; i++) r.box(i * 0.42, -0.55, -0.1 + Math.abs(i) * 0.1, 0.4, 1.1, 0.06, i % 2 ? GREY_M : GREY_L, { r: [0, i * 0.22, 0] });
    r.tube([0, 0, 0], [0, -0.1, 0.7], 0.03, DSTEEL, { n: 3 }); r.box(0, -0.16, 0.7, 0.14, 0.14, 0.14, d);
  });
  r.box(0, 0.3, -0.25, 0.3, 0.5, 0.3, wd);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, T + 0.9, 0.4], t], ['radar', [1.8, T + 2.4, -1.6], r]], muzzle: [0, 0.7 + 0.14 * Math.cos(0.5) + 1.9 * Math.sin(0.5), 1.9 * Math.cos(0.5)], height: 4.2 };
};

D.etower = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G(), t = new G();
  const wd = mix(m, d, 0.4), dirt = mix(DIRT, SANDST, 0.3);
  base(g, 4, 4, dirt);
  g.at([0, T, 0], [0, 0, 0], () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.tube([sx * 1.15, 0, sz * 1.15], [sx * 1.0, 2.4, sz * 1.0], 0.09, WOOD, { n: 4 }); g.tube([sx * 1.0, 3.2, sz * 1.0], [sx * 1.0, 4.1, sz * 1.0], 0.05, WOOD, { n: 4 }); }
    for (const s of [-1, 1]) { g.tube([s * 1.12, 0.3, -1.12], [s * 1.02, 2.1, 1.02], 0.04, WOOD, { n: 4 }); g.tube([-1.12, 0.3, s * 1.12], [1.02, 2.1, s * 1.02], 0.04, WOOD, { n: 4 }); }
    g.box(0, 2.4, 0, 2.5, 0.14, 2.5, sh(WOOD, 0.85));
    for (const [x, z, ry] of [[0, 1.05, 0], [0, -1.05, 0], [1.05, 0, Math.PI / 2], [-1.05, 0, Math.PI / 2]]) sandbags(g, x, 2.54, z, 2.0, ry, z > 0 ? 2 : 3);
    g.at([0, 4.1, 0], [0.1, 0, 0], () => { g.box(0, 0, 0, 2.8, 0.08, 2.8, mix(GREY_M, 0x8a6a4a, 0.4)); for (let i = 0; i < 6; i++) g.box(-1.2 + i * 0.48, 0.08, 0, 0.07, 0.04, 2.8, GREY_D); g.box(0.5, 0.085, 0.3, 1.2, 0.03, 1.0, mix(m, 0x6a6a3a, 0.5)); });
    for (let i = 0; i < 7; i++) g.box(0.5, 0.25 + i * 0.33, -1.3 - 0.02 * (7 - i), 0.5, 0.05, 0.06, WOOD); for (const s of [-1, 1]) g.tube([0.5 + s * 0.26, 0, -1.45], [0.5 + s * 0.26, 2.6, -1.28], 0.03, WOOD, { n: 4 });
    sandbags(g, 0, 0, 1.75, 3.0, 0, 3); sandbags(g, -1.75, 0, 0.4, 2.0, Math.PI / 2, 2); sandbags(g, 1.75, 0, 0.4, 2.0, Math.PI / 2, 2);
    crate(g, -0.5, 0, 0.2, 0.6, mix(wd, 0x4a5038, 0.5), 0.3); barrel(g, 0.5, 0, 0.3, 0x4a4a3a); flag(g, -1.0, 4.1, -1.0, 1.4, a); g.box(0.9, 3.9, 0.9, 0.16, 0.12, 0.16, LAMP, { g: 2.2 });
  });
  t.tube([0, 0, 0], [0, 0.5, 0], 0.04, DSTEEL, { n: 4 }); for (let i = 0; i < 3; i++) t.tube([0, 0.4, 0], [Math.cos(i * 2.094 + 0.5) * 0.4, 0, Math.sin(i * 2.094 + 0.5) * 0.4], 0.025, DSTEEL, { n: 3 });
  t.box(0, 0.45, 0.1, 0.14, 0.16, 0.8, BLACK); t.tube([0, 0.55, 0.5], [0, 0.55, 1.5], 0.035, BLACK, { n: 5 }); t.tube([0, 0.55, 1.4], [0, 0.55, 1.56], 0.055, DSTEEL, { n: 5 });
  t.box(0, 0.3, 0.42, 0.7, 0.55, 0.04, wd, { t: [0.8, 1] }); t.box(0.18, 0.4, 0.1, 0.2, 0.18, 0.26, mix(d, 0x3c4a34, 0.5));
  t.box(0, -0.1, -0.5, 0.4, 0.6, 0.26, d); t.box(0, 0.5, -0.5, 0.24, 0.24, 0.24, SKIN); t.box(0, 0.66, -0.5, 0.28, 0.12, 0.28, a);
  for (const s of [-1, 1]) t.tube([s * 0.2, 0.42, -0.45], [s * 0.08, 0.52, -0.25], 0.055, d);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 2.54, 0.2], t]], muzzle: [0, 0.55, 1.56], height: 4.7 };
};

D.ebunker = p => {
  const { main: m, dark: d, light: l, accent: a } = p, g = new G();
  const wd = mix(m, d, 0.4), rock = mix(ROCK, m, 0.25), conc = mix(CONC, l, 0.2);
  base(g, 14, 14, mix(DIRT, ROCK, 0.4));
  g.at([0, T, 0], [0, 0, 0], () => {
    rocks(g, [[0, 0, -3.2, 5.4, 5.4, 3.0], [-3.9, 0, -2.6, 2.5, 3.6, 3.3], [3.9, 0, -2.8, 2.5, 4.0, 3.3], [-5.2, 0, 0.6, 1.4, 1.9, 2.4], [5.2, 0, 0.4, 1.4, 2.2, 2.6], [0, 0, -0.6, 4.2, 4.0, 2.2], [-2.2, 0, -5.0, 2.6, 2.6, 1.5], [2.6, 0, -5.2, 2.4, 2.2, 1.4]], rock, 41);
    rocks(g, [[-6.0, 0, 3.4, 0.7, 0.6, 0.8], [5.9, 0, 3.6, 0.8, 0.7, 0.8], [5.4, 0, 5.8, 0.5, 0.4, 0.5]], rock, 43);
    // concrete portal
    g.box(0, 0, 1.2, 6.6, 3.9, 2.2, conc, { nb: true, t: [0.94, 1] }); g.box(0, 3.9, 1.2, 6.5, 0.3, 2.5, CONC_D);
    g.box(0, 0, 2.34, 4.6, 3.1, 0.06, 0x16171a); g.box(0, 0, 2.2, 4.2, 2.9, 0.3, DSTEEL, { nb: true });                // recess + blast door
    g.cells(0, 0.1, 2.36, 4.0, 2.7, 2, 3, mix(DSTEEL, GREY_M, 0.4), { gap: 0.06 }); g.box(0, 0, 2.38, 0.08, 2.9, 0.04, BLACK);
    g.cells(0, 0.0, 2.365, 4.2, 0.3, 14, 1, YELLOW, { gap: 0, cf: i => i % 2 ? BLACK : YELLOW }); g.cells(0, 2.9, 2.38, 4.6, 0.2, 14, 1, YELLOW, { gap: 0, cf: i => i % 2 ? BLACK : YELLOW });
    g.box(0, 3.3, 2.32, 2.4, 0.4, 0.05, a);
    for (const s of [-1, 1]) {
      g.box(s * 2.75, 2.5, 2.33, 0.3, 0.2, 0.08, LAMP, { g: 2.5 }); g.box(s * 1.2, 3.95, 2.3, 0.2, 0.16, 0.2, RED, { g: 2.5 });
      g.prof([[2.3, 0], [6.2, 0], [6.2, 0.7], [2.3, 3.4]], s * 3.3 - 0.25, s * 3.3 + 0.25, conc);                        // wing walls
      g.box(s * 4.6, 0, 1.3, 2.0, 2.0, 1.6, conc, { nb: true, t: [0.9, 0.9] });
    }
    door(g, 4.6, 0, 2.1, 0.7, 1.3, DSTEEL); g.box(4.6, 1.4, 2.12, 0.2, 0.12, 0.05, WARM, { g: 2 }); g.box(-4.6, 1.0, 2.1, 1.0, 0.25, 0.05, BLACK);
    // ramp road
    g.flat(0, 0.03, 4.7, 5.6, 4.6, ASPH); for (let i = 0; i < 4; i++) g.flat(0, 0.06, 3.0 + i * 1.15, 0.14, 0.6, WHITE); for (const s of [-1, 1]) g.flat(s * 2.6, 0.06, 4.7, 0.12, 4.4, YELLOW);
    jersey(g, -3.6, 0, 6.3, 1.4, 0.2); jersey(g, 3.7, 0, 6.3, 1.4, -0.2); jersey(g, -1.0, 0, 6.5, 1.3, Math.PI / 2);
    // guard post
    g.box(-5.3, 0, 5.2, 1.6, 1.5, 1.6, conc, { nb: true, t: 0.9 }); g.box(-5.3, 1.5, 5.2, 1.8, 0.14, 1.8, CONC_D); g.box(-5.3, 0.95, 5.98, 1.0, 0.18, 0.05, BLACK); sandbags(g, -5.3, 1.64, 5.9, 1.5, 0, 1);
    sandbags(g, 5.3, 0, 5.3, 2.0, 0.6, 3); flag(g, -4.4, 1.64, 4.5, 2.0, a);
    // vents, antennas, net on the rock
    g.box(-2.6, 4.3, -3.0, 0.9, 1.0, 0.9, conc); g.cells(-2.6, 4.7, -2.54, 0.7, 0.4, 4, 1, BLACK, { gap: 0.3 }); g.box(-2.6, 5.3, -3.0, 1.1, 0.12, 1.1, CONC_D);
    g.box(2.4, 4.4, -3.4, 0.8, 0.9, 0.8, conc); g.box(2.4, 5.3, -3.4, 1.0, 0.12, 1.0, CONC_D); g.tube([3.6, 3.4, -1.6], [3.6, 4.6, -1.6], 0.2, GREY_D, { n: 6 }); g.tube([3.6, 4.6, -1.6], [3.6, 4.7, -1.6], 0.32, GREY_D, { n: 6 });
    mast(g, 0.3, 5.2, -3.4, 2.8, { r: 0.3, arms: true }); dish(g, -0.9, 5.1, -2.6, 0.6, 0.4);
    net(g, 4.9, 1.9, -0.9, 2.4, 2.4, mix(m, 0x6a6a3a, 0.5), wd, 23, 0);
    crate(g, 4.4, 0, 3.4, 0.7, mix(wd, 0x4a5038, 0.5)); crate(g, 5.1, 0, 3.5, 0.6, WOOD, 0.3); barrel(g, -4.0, 0, 3.5, a); barrel(g, -4.4, 0, 3.8, 0x4a4a3a);
    lamp(g, -3.0, 0, 6.7, 2.8, 0.4, -0.2); lamp(g, 3.0, 0, 6.7, 2.8, -0.4, -0.2);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 2], height: 8.8 };
};

// ───────────────────────────── neutral buildings ─────────────────────────────
function solarBoiler(g, x, y, z, ry = 0) {
  g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0, 0.15, 0.8, 0.05, 1.0, 0x1e2c4a, { r: [0.5, 0, 0] }); g.tube([-0.4, 0.62, -0.35], [0.4, 0.62, -0.35], 0.2, WHITE, { n: 8 });
    for (const s of [-1, 1]) g.tube([s * 0.3, 0, -0.35], [s * 0.3, 0.45, -0.35], 0.025, GREY_D, { n: 3 });
  });
}
function hedge(g, x, y, z, w, d, h = 0.5) { g.box(x, y, z, w, h, d, 0x4b7a35, { nb: true, t: 0.9, ct: 0x5c8c40 }); }
function houseBase(g, paving = 0xbdb6a4) { base(g, 6, 6, paving); }
function picket(g, x0, z0, x1, z1, n, col = 0xe6e2d6) {
  for (let i = 0; i <= n; i++) { const t = i / n; g.box(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0.08, 0.55, 0.08, col, { nb: true }); }
  for (const y of [0.18, 0.4]) g.tube([x0, y, z0], [x1, y, z1], 0.03, col, { n: 4, caps: false });
}
function patio(g, x, z, ry = 0) {                              // table, chairs, parasol
  g.at([x, 0, z], [0, ry, 0], () => {
    g.box(0, 0.32, 0, 0.7, 0.05, 0.7, 0xd8d2bc); g.tube([0, 0, 0], [0, 1.35, 0], 0.03, GREY_D, { n: 4 });
    g.tube([0, 1.2, 0], [0, 1.5, 0], 0.75, 0xd9644a, { n: 6, r2: 0.03, cf: 0 });
    for (const [cx, cz] of [[0.6, 0], [-0.6, 0], [0, 0.6]]) { g.box(cx, 0, cz, 0.28, 0.22, 0.28, 0x8a6a4a, { nb: true }); g.box(cx * 1.2, 0.22, cz * 1.2, cx ? 0.05 : 0.28, 0.26, cz ? 0.05 : 0.28, 0x8a6a4a); }
  });
}
function gardenTree(g, x, z, seed) {
  const R = rng(seed);
  g.tube([x, 0, z], [x, 0.8, z], 0.09, 0x6a5238, { n: 5, r2: 0.06 });
  g.sph(x, 1.25, z, 0.6, 0.55, 0.6, mix(0x4f7a3a, 0x6f9a4a, R()), { n: 6, m: 3, j: R, ja: 0.18 });
}
function flowerBed(g, x, z, w, d) {
  g.box(x, 0, z, w, 0.14, d, 0x7a5a40, { nb: true, ct: 0x4a3a2a });
  const n = Math.max(2, Math.round(Math.max(w, d) / 0.35));
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; g.box(x + (w > d ? t * w : 0), 0.14, z + (w > d ? 0 : t * d), 0.2, 0.16, 0.2, [0xd94a6a, 0xe8c83a, 0xe8e6dc, 0x9a5ad0][i % 4], { t: 0.6, nb: true }); }
}
function bins(g, x, z) { g.box(x, 0, z, 0.3, 0.5, 0.3, 0x3a6a4a, { t: 1.1, nb: true }); g.box(x + 0.36, 0, z, 0.3, 0.5, 0.3, 0x3a4a7a, { t: 1.1, nb: true }); }
function pots(g, list) { for (const [x, y, z, r] of list) { g.tube([x, y, z], [x, y + r * 1.6, z], r * 0.7, 0xa8623c, { n: 6, r2: r }); g.sph(x, y + r * 2.0, z, r, r * 0.9, r, 0x5a8a40, { n: 5, m: 2, hemi: true }); } }
function powerPole(g, x, z, h = 3.4) { g.tube([x, 0, z], [x, h, z], 0.06, 0x6a5238, { n: 5 }); g.box(x, h - 0.4, z, 1.0, 0.07, 0.07, 0x6a5238); for (const s of [-1, 1]) g.box(x + s * 0.4, h - 0.33, z, 0.06, 0.1, 0.06, GREY_L); g.box(x, h - 1.0, z + 0.08, 0.26, 0.34, 0.14, GREY_M); }
function blocks(g, x, z, ry = 0) { g.at([x, 0, z], [0, ry, 0], () => { for (let i = 0; i < 5; i++) g.box((i % 3) * 0.42 - 0.42 + (i > 2 ? 0.2 : 0), i > 2 ? 0.2 : 0, 0, 0.4, 0.2, 0.22, i % 2 ? CONC : CONC_D, { nb: true }); }); }
function house(variant) {
  return () => {
    const g = new G(), W = WHITE, W2 = 0xdcd6c6, roofT = TILE;
    houseBase(g);
    let h = 3;
    g.at([0, T, 0], [0, 0, 0], () => {
      g.flat(0, 0.03, 0, 5.7, 5.7, 0x6e9448);
      if (variant === 0) {            // two storey, hipped tile roof
        g.box(-0.4, 0, -0.5, 4.0, 2.7, 3.8, W, { nb: true }); g.box(-0.4, 0, -0.5, 4.08, 0.2, 3.88, 0xa9a496, { nb: true }); g.box(-0.4, 1.3, -0.5, 4.06, 0.08, 3.86, W2, { nb: true });
        g.box(-0.4, 2.7, -0.5, 4.5, 1.2, 4.3, roofT, { t: [0.3, 0.05] }); g.box(-0.4, 2.66, -0.5, 4.52, 0.06, 4.32, sh(roofT, 0.75));
        door(g, -1.2, 0, 1.4, 0.7, 1.15, 0x5a3a26); g.box(-1.2, 1.2, 1.7, 1.2, 0.06, 0.7, roofT, { r: [0.25, 0, 0] });
        wins(g, 'z', 1.41, 0.5, 0, 1.4, 1, 0.9, 0.6); wins(g, 'z', 1.41, 1.7, -2.0, 1.2, 3, 0.6, 0.6, WARM, 0.8); wins(g, 'x', 1.61, 0.5, -1.8, 0.8, 2, 0.6, 0.6); wins(g, 'x', 1.61, 1.7, -1.8, 0.8, 2, 0.6, 0.6);
        g.box(1.0, 1.3, 1.8, 1.4, 0.08, 0.8, W2); parapet(g, 1.0, 1.38, 1.8, 1.4, 0.8, 0.4, GREY_L, 0.04);
        g.box(0.6, 3.2, -1.0, 0.4, 0.9, 0.4, W2); solarBoiler(g, -1.4, 3.42, -0.3, 0);
        hedge(g, 0, 0, 2.7, 5.4, 0.3); hedge(g, -2.7, 0, 0.2, 0.3, 4.6); g.flat(-1.2, 0.06, 2.2, 0.8, 1.4, 0xc9c2b0);
        g.box(2.3, 0, -1.6, 0.9, 0.06, 1.8, 0xc9c2b0); gardenTree(g, 2.3, 1.5, 3); patio(g, 2.1, -1.6, 0.3); picket(g, 2.85, -2.85, 2.85, 2.5, 7); picket(g, -2.85, -2.85, 2.85, -2.85, 7);
        flowerBed(g, 0.9, 2.2, 1.8, 0.35); bins(g, -2.2, -2.5); dish(g, 0.9, 3.3, 0.3, 0.3, 0.4); for (const x of [-2.0, -0.4, 1.2]) g.box(x, 1.62, 1.44, 0.7, 0.06, 0.1, 0xa9a496);
        h = 4.2;
      } else if (variant === 1) {     // L-shaped bungalow, gabled roofs, pergola + car
        g.box(-0.7, 0, -1.2, 4.2, 1.5, 2.8, W, { nb: true }); g.box(-1.6, 0, 1.0, 2.4, 1.5, 1.8, W, { nb: true });
        g.prof([[-2.75, 1.45], [0.35, 1.45], [-1.2, 2.5]], -2.95, 1.55, roofT, { c0: W, c1: W });
        g.profz([[-2.95, 1.45], [-0.25, 1.45], [-1.6, 2.35]], -1.0, 2.1, roofT, { c0: W, c1: W });
        door(g, -0.42, 0, 1.2, 0.7, 1.15, 0x5a3a26, 'x'); wins(g, 'z', 1.91, 0.5, -2.5, -0.7, 1, 1.0, 0.6, WARM, 0.8); wins(g, 'z', 0.21, 0.5, 0.0, 1.3, 1, 0.8, 0.6); wins(g, 'x', 1.41, 0.5, -2.2, -0.2, 2, 0.6, 0.6);
        for (const x of [0.3, 2.3]) for (const z of [0.6, 2.2]) g.tube([x, 0, z], [x, 1.5, z], 0.05, WOOD, { n: 4 });
        for (let i = 0; i < 6; i++) g.box(0.2 + i * 0.44, 1.5, 1.4, 0.08, 0.08, 2.0, WOOD);
        g.box(1.3, 0.14, 1.5, 0.9, 0.36, 1.9, 0x3a6ea5, { t: [0.95, 1] }); g.box(1.3, 0.5, 1.4, 0.8, 0.3, 1.0, 0x24303c, { t: [0.85, 0.7], g: 0 }); wheels2(g, 1.3, 0.42, [0.9, 2.1], 0.17, 0.12);
        g.box(0.9, 1.9, -1.6, 0.35, 0.8, 0.35, W2); solarBoiler(g, -1.6, 1.98, -1.9, Math.PI);
        hedge(g, 0, 0, -2.75, 5.4, 0.3); hedge(g, 2.75, 0, -0.9, 0.3, 3.4); g.sph(-2.2, 0.45, 2.5, 0.4, 0.45, 0.4, 0x4f7a3a, { n: 6, m: 3 });
        g.flat(1.3, 0.06, 1.5, 1.6, 2.6, 0xc9c2b0); gardenTree(g, 2.1, -2.0, 5); picket(g, -2.85, -2.3, -2.85, 2.85, 6); picket(g, -2.85, 2.85, -0.2, 2.85, 4); flowerBed(g, -1.6, 2.3, 1.8, 0.35);
        bins(g, 2.2, 2.6); acUnit(g, 1.75, 0, -0.9, Math.PI / 2); g.box(-0.7, 2.46, -1.2, 4.5, 0.1, 0.1, sh(TILE, 0.75)); patio(g, -2.0, -2.2 + 4.2 * 0, 0);
        h = 2.9;
      } else if (variant === 2) {     // modern flat roof cube with solar boiler
        g.box(-0.6, 0, -0.6, 3.6, 1.5, 3.6, W, { nb: true }); g.box(0.2, 1.5, -0.9, 3.8, 1.4, 3.0, W2, { nb: true, ct: 0xb0ab9c });
        parapet(g, 0.2, 2.9, -0.9, 3.86, 3.06, 0.2, W); g.box(-0.6, 0, -0.6, 3.68, 0.18, 3.68, 0xa9a496, { nb: true });
        g.box(0.2, 1.7, 0.61, 2.8, 0.9, 0.06, GLASS, { g: 0.7 }); g.box(-1.4, 1.5, 0.9, 2.0, 0.06, 0.6, W2); g.box(-1.4, 1.56, 1.17, 2.0, 0.4, 0.04, GLASS, { g: 0.4 });
        door(g, -1.6, 0, 1.2, 0.7, 1.15, 0x3a3a3c); wins(g, 'z', 1.21, 0.45, -0.8, 1.0, 1, 1.2, 0.7); wins(g, 'x', 1.21, 0.5, -2.0, 0.6, 2, 0.6, 0.6); wins(g, 'x', 2.11, 2.0, -2.0, 0.2, 2, 0.6, 0.6, WARM, 0.8);
        solarBoiler(g, 1.0, 2.9, -1.4, 0); solarBoiler(g, -0.6, 2.9, -1.4, 0); acUnit(g, 1.3, 2.9, -0.1); g.box(-1.1, 2.9, -1.9, 0.9, 0.9, 0.9, W); dish(g, 0.3, 2.9, -0.1, 0.3, 0.6);
        g.box(1.9, 0, 1.9, 1.6, 0.06, 1.4, 0xc9c2b0); g.box(2.2, 0.06, 2.1, 0.5, 0.36, 0.5, 0xd8d2bc); g.sph(2.2, 0.62, 2.1, 0.3, 0.3, 0.3, 0x4f7a3a, { n: 6, m: 3 });
        hedge(g, -2.75, 0, 0, 0.3, 5.4); hedge(g, 0.4, 0, 2.75, 3.0, 0.3, 0.4); picket(g, 2.85, -2.85, 2.85, 1.0, 5, 0x8d9399); picket(g, -2.4, -2.85, 2.85, -2.85, 6, 0x8d9399);
        patio(g, 2.1, -0.2, 0.5); gardenTree(g, -2.0, 2.2, 9); flowerBed(g, 0.2, 1.5, 2.6, 0.3); bins(g, 2.0, -2.4); g.box(-2.3, 0, 1.3, 0.1, 0.6, 0.1, GREY_D); g.box(-2.3, 0.6, 1.3, 0.14, 0.08, 0.14, LAMP, { g: 2 });
        for (const z of [-1.9, -0.3]) g.box(2.14, 1.93, z, 0.1, 0.06, 0.7, 0xa9a496);
        h = 3.9;
      } else {                        // three storey flats with balconies and roof clutter
        g.box(-0.3, 0, -0.6, 4.4, 4.0, 3.8, W2, { nb: true, ct: 0xb0ab9c }); g.box(-0.3, 0, -0.6, 4.48, 0.2, 3.88, 0xa9a496, { nb: true });
        parapet(g, -0.3, 4.0, -0.6, 4.46, 3.86, 0.25, W);
        for (let f = 0; f < 3; f++) {
          const y = 0.35 + f * 1.3;
          g.box(-0.3, y + 0.95, -0.6, 4.44, 0.07, 3.84, W, { nb: true });
          g.box(0.9, y - 0.05, 1.6, 1.8, 0.08, 0.7, W); g.box(0.9, y + 0.03, 1.93, 1.8, 0.4, 0.05, f === 1 ? 0xc9c2b0 : W); g.box(0.9, y, 1.31, 1.0, 0.75, 0.05, GLASS, { g: 0.6 });
          wins(g, 'z', 1.31, y + 0.1, -2.3, -0.5, 2, 0.5, 0.55, f === 2 ? WARM : GLASS, f === 2 ? 0.8 : 0.5); wins(g, 'x', 1.91, y + 0.1, -2.2, 1.0, 3, 0.5, 0.55); wins(g, 'x', -2.51, y + 0.1, -2.2, 1.0, 2, 0.5, 0.55, f ? GLASS : WARM, 0.6);
        }
        door(g, -1.6, 0, 1.31, 0.7, 1.1, 0x3a3a3c);
        solarBoiler(g, -1.6, 4.0, -1.5, 0); solarBoiler(g, -0.4, 4.0, -1.5, 0); solarBoiler(g, 0.8, 4.0, -1.5, 0);
        g.box(1.2, 4.0, 0.4, 1.0, 1.0, 1.2, W); acUnit(g, -1.5, 4.0, 0.5); dish(g, -0.2, 4.0, 0.7, 0.3, 0.3); antenna(g, 1.2, 5.0, 0.4, 1.0);
        g.flat(1.9, 0.06, 2.4, 1.6, 0.9, 0x4a4d52); hedge(g, -2.0, 0, 2.7, 1.4, 0.3, 0.4); picket(g, -2.85, -2.85, -2.85, 2.2, 6); picket(g, 2.85, -2.85, 2.85, 1.6, 5); gardenTree(g, 2.4, -2.2, 12); bins(g, 0.2, 2.4);
        g.box(1.9, 0.1, 2.4, 0.7, 0.3, 1.4, 0xb0b4b8, { r: [0, Math.PI / 2, 0] }); g.box(1.9, 0.4, 2.4, 0.6, 0.24, 0.8, 0x26303c, { t: [0.85, 0.7], r: [0, Math.PI / 2, 0] }); flowerBed(g, -0.6, 1.6, 1.0, 0.3); g.sph(-2.5, 0.5, 2.0, 0.4, 0.5, 0.4, 0x4f7a3a, { n: 6, m: 3 });
        h = 5.3;
      }
    });
    return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: h };
  };
}
for (let i = 0; i < 4; i++) D['house' + i] = house(i);

function vill(variant) {
  return () => {
    const g = new G(), S = SANDST, S2 = 0xbfa678, S3 = 0xd9c7a0, DK = 0x2a221a;
    base(g, 6, 6, 0xb39e78);
    let h = 3;
    g.at([0, T, 0], [0, 0, 0], () => {
      const tankB = (x, y, z) => { barrel(g, x, y + 0.25, z, 0x1c1c1e, 0.32, 0.7); for (const s of [-1, 1]) g.box(x + s * 0.2, y, z, 0.08, 0.25, 0.5, GREY_D); };
      const arch = (x, z, face = 'z') => { door(g, x, 0, z, 0.7, 1.1, DK, face); face === 'z' ? g.box(x, 1.1, z, 0.5, 0.18, 0.08, DK) : g.box(x, 1.1, z, 0.08, 0.18, 0.5, DK); };
      if (variant === 0) {
        bldg(g, -0.4, 0, -0.6, 4.2, 2.1, 3.6, S, { par: 0.3, roof: S2, trim: S2 });
        arch(-1.2, 1.2); wins(g, 'z', 1.22, 0.8, 0.0, 1.4, 1, 0.5, 0.6, DK, 0); wins(g, 'x', 1.72, 0.8, -2.0, 0.8, 2, 0.4, 0.6, DK, 0);
        for (let i = 0; i < 6; i++) g.box(2.15, 0, 1.0 - i * 0.42, 0.8, 0.35 * (i + 1), 0.42, S2, { nb: true });   // outside stair
        tankB(-1.4, 2.1, -1.6); tankB(-0.5, 2.1, -1.7); dish(g, 0.8, 2.1, -1.4, 0.35, 0.7); g.box(0.6, 2.1, 0.2, 1.2, 0.05, 0.9, 0x8a3a2e);
        for (const x of [-2.2, 1.4]) g.tube([x, 2.1, 0.9], [x, 3.0, 0.9], 0.03, GREY_D, { n: 3 }); g.tube([-2.2, 2.95, 0.9], [1.4, 2.95, 0.9], 0.012, BLACK, { n: 3, caps: false });
        for (let i = 0; i < 4; i++) g.box(-1.7 + i * 0.8, 2.5, 0.9, 0.5, 0.44, 0.03, [WHITE, 0x6a8ab0, 0xb04a3a, WHITE][i]);
        g.box(0, 0, 2.75, 5.6, 0.8, 0.25, S2, { nb: true }); g.box(-2.75, 0, 0.9, 0.25, 0.8, 3.6, S2, { nb: true });
        barrel(g, 1.2, 0, 2.2, 0x3a5a7a); gardenTree(g, -2.1, 2.1, 4); pots(g, [[-0.5, 0, 1.4, 0.14], [-1.9, 0, 1.4, 0.12], [0.3, 2.1, 0.9, 0.12], [1.9, 0.35, 1.0, 0.1]]); powerPole(g, 2.4, -2.6); blocks(g, 0.6, 2.3, 0.2);
        g.box(-0.4, 0, 2.0, 1.2, 0.03, 0.8, 0x9a3a2e); acUnit(g, -2.55, 0, -1.2, -Math.PI / 2); g.box(1.0, 0, 1.45, 1.0, 0.3, 0.3, S2); sandbags(g, 2.3, 0, -1.2, 1.0, Math.PI / 2, 2, 0xc8b890);
        h = 3.3;
      } else if (variant === 1) {
        bldg(g, 0, 0, -0.4, 4.8, 1.9, 4.2, S, { par: 0.3, roof: S2, trim: S2 });
        bldg(g, -0.9, 1.9, -1.1, 2.6, 1.6, 2.4, S3, { par: 0.2, roof: S2 });
        g.sph(-0.9, 3.5, -1.1, 0.9, 0.7, 0.9, WHITE, { hemi: true, n: 8, m: 3 });
        arch(0.6, 1.72); wins(g, 'z', 1.72, 0.7, -2.0, -0.4, 2, 0.4, 0.6, DK, 0); wins(g, 'z', 0.12, 2.5, -1.8, 0.0, 2, 0.4, 0.6, WARM, 0.9); wins(g, 'x', 2.42, 0.7, -2.0, 1.2, 3, 0.4, 0.6, DK, 0);
        tankB(1.5, 1.9, -1.6); tankB(1.6, 1.9, -0.6); dish(g, 1.4, 1.9, 0.9, 0.4, 0.5);
        g.box(-1.2, 1.9, 0.9, 2.0, 0.05, 1.2, 0x7a4a3a); for (const x of [-2.1, -0.3]) for (const z of [0.4, 1.4]) g.tube([x, 1.9, z], [x, 3.0, z], 0.035, WOOD, { n: 4 }); g.box(-1.2, 3.0, 0.9, 2.1, 0.05, 1.3, 0xc8b890);
        g.box(0, 0, 2.8, 5.6, 0.6, 0.2, S2, { nb: true }); gardenTree(g, 2.5, 2.2, 6); pots(g, [[0.0, 0, 1.95, 0.13], [1.2, 0, 1.95, 0.13], [-1.9, 1.9, 1.3, 0.1], [2.0, 1.9, 1.3, 0.12]]); powerPole(g, -2.4, 2.3); blocks(g, -1.6, 2.3, -0.2);
        g.box(-2.0, 0, 2.0, 0.9, 0.3, 0.3, S2); barrel(g, -2.75, 0, -2.2, 0x3a5a7a); barrel(g, -2.75, 0, -1.7, 0x8a3a2e); for (let i = 0; i < 4; i++) g.box(2.62, 0.2 + i * 0.36, -0.2 - i * 0.3, 0.4, 0.06, 0.3, S2);
        g.box(0.6, 1.72, 1.9, 1.1, 0.05, 0.6, 0x9a3a2e, { r: [0.25, 0, 0] });
        h = 4.3;
      } else {
        bldg(g, -1.2, 0, -1.0, 3.2, 2.0, 3.6, S, { par: 0.3, roof: S2, trim: S2 }); bldg(g, 1.5, 0, -1.9, 2.2, 1.6, 1.8, S3, { par: 0.25, roof: S2, trim: S2 });
        arch(-1.2, 0.82); wins(g, 'z', 0.82, 0.8, -2.5, 0.2, 2, 0.4, 0.6, DK, 0); wins(g, 'x', 0.42, 0.9, -0.6, 0.6, 1, 0.5, 0.6, WARM, 0.9); arch(1.5, -0.98);
        for (const [x, z] of [[-2.5, -2.5], [0.1, -2.5], [-2.5, 0.5], [0.1, 0.5]]) { g.box(x, 2.0, z, 0.28, 0.9, 0.28, CONC); for (const q of [-0.07, 0.07]) g.tube([x + q, 2.9, z + q], [x + q, 3.4, z + q], 0.012, 0x6a3a2a, { n: 3, caps: false }); }
        tankB(-1.2, 2.0, -1.8); tankB(1.6, 1.6, -2.0); dish(g, -0.8, 2.0, -0.4, 0.35, 0.3);
        // courtyard wall with gate
        g.box(2.8, 0, 0.6, 0.24, 1.2, 4.4, S2, { nb: true }); g.box(-0.9, 0, 2.8, 3.8, 1.2, 0.24, S2, { nb: true }); g.box(2.3, 0, 2.8, 0.8, 1.2, 0.24, S2, { nb: true }); g.box(-2.8, 0, 1.8, 0.24, 1.2, 2.0, S2, { nb: true });
        g.box(1.45, 1.2, 2.8, 1.2, 0.25, 0.3, S3); door(g, 1.45, 0, 2.8, 0.9, 1.2, 0x3a5a4a);
        g.tube([1.6, 0, 1.2], [1.7, 0.9, 1.3], 0.1, 0x6a5238, { n: 5 }); g.sph(1.7, 1.4, 1.3, 0.8, 0.6, 0.8, 0x6f8050, { n: 6, m: 3 });
        barrel(g, -2.2, 0, 2.2, 0x3a5a7a); crate(g, 0.2, 0, 1.5, 0.5, WOOD, 0.3); pots(g, [[-0.5, 0, 1.0, 0.13], [-1.9, 0, 1.0, 0.11], [2.3, 0, -0.6, 0.12], [0.9, 1.6, -1.3, 0.1]]); powerPole(g, -2.4, -2.7); blocks(g, -1.4, 2.2, 0.1);
        g.box(-0.9, 0, 1.9, 1.4, 0.03, 0.9, 0x9a3a2e); g.box(2.2, 0, 1.9, 0.9, 0.3, 0.3, S3); acUnit(g, 2.3, 1.6, -2.3);
        for (const x of [0.6, 2.4]) g.tube([x, 0, 0.3], [x, 1.5, 0.3], 0.03, WOOD, { n: 3 }); g.tube([0.6, 1.45, 0.3], [2.4, 1.45, 0.3], 0.012, BLACK, { n: 3, caps: false }); for (let i = 0; i < 3; i++) g.box(0.95 + i * 0.5, 1.0, 0.3, 0.36, 0.44, 0.03, [WHITE, 0x6a8ab0, 0xb04a3a][i]);
        h = 3.6;
      }
    });
    return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: h };
  };
}
for (let i = 0; i < 3; i++) D['vill' + i] = vill(i);

D.pile = p => {
  const g = new G(), ol = 0x5d6650, tan = 0xb09a6c;
  base(g, 5, 5, 0x9c8a66);
  g.at([0, T, 0], [0, 0, 0], () => {
    for (const [x, z] of [[-1.2, -1.0], [0.9, -1.2], [-0.8, 1.2], [1.3, 1.0]]) { g.box(x, 0, z, 1.5, 0.06, 1.5, WOOD); for (const q of [-0.5, 0, 0.5]) g.box(x + q, 0.06, z, 0.2, 0.08, 1.5, sh(WOOD, 0.8)); }
    crate(g, -1.5, 0.14, -1.3, 0.75, ol); crate(g, -0.75, 0.14, -1.2, 0.7, WOOD, 0.1); crate(g, -1.2, 0.86, -1.25, 0.7, WOOD, 0.3); crate(g, -1.3, 0.14, -0.5, 0.6, ol, 0.1);
    crate(g, 0.6, 0.14, -1.4, 0.8, WOOD); crate(g, 1.4, 0.14, -1.3, 0.7, ol, 0.2); crate(g, 0.95, 0.94, -1.35, 0.7, ol, 0.4); crate(g, 1.0, 1.64, -1.35, 0.5, WOOD, 0.7);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) barrel(g, -1.25 + i * 0.45, 0.14, 0.95 + j * 0.45, (i + j) % 2 ? 0x3a5a7a : 0x8a3a2e, 0.2, 0.6);
    barrel(g, -1.0, 0.74, 1.15, 0x4a4a3a, 0.2, 0.6);
    // tarp covered stack
    g.loft([r6(0.6, 1.3, 0.14, 1.34, 0.8, 0.9, 1.15), r6(2.0, 1.3, 0.14, 1.34, 0.8, 0.9, 1.15)].map(r => r.map(q => [q[0] + 1.3, q[1], q[2] - 0.3])), 0x4f7a6a, { cf: f => f === 3 ? 0x5c8c7a : null });
    g.box(1.3, 0.5, 1.0, 1.42, 0.05, 0.06, tan); g.box(1.3, 0.5, 0.4, 1.42, 0.05, 0.06, tan);
    // sacks + jerrycans + marker
    for (let i = 0; i < 4; i++) g.box(0.1 + (i % 2) * 0.5, Math.floor(i / 2) * 0.2, 0.3 + (i % 2) * 0.1, 0.5, 0.22, 0.8, i % 2 ? tan : sh(tan, 0.88), { t: 0.85, nb: true });
    for (let i = 0; i < 4; i++) g.box(-0.2 + i * 0.26, 0, 2.0, 0.2, 0.42, 0.32, i % 2 ? ol : 0x8a3a2e, { t: [1, 0.85] });
    g.tube([0, 0, 0], [0, 2.3, 0], 0.035, GREY_L, { n: 4 }); g.box(0, 2.3, 0, 0.14, 0.14, 0.14, 0xffe07a, { g: 2.5 }); g.box(0.3, 1.8, 0, 0.6, 0.4, 0.03, YELLOW);
    g.box(-1.9, 0, 1.9, 0.5, 0.3, 0.5, ol); crate(g, 1.9, 0, 2.0, 0.5, WOOD, 0.5);
  });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 2.7 };
};

// ───────────────────────────── scenery ─────────────────────────────
const DGEO = { ao: 0.7, aoMin: 0.6 };
const DECOR = {
  pine(seed) {
    const R = rng(seed), g = new G(), h = 2.8 + R() * 1.0, c = mix(0x3f7340, 0x5a8a48, R());
    g.tube([0, 0, 0], [0, h * 0.4, 0], 0.13, 0x5a4530, { n: 5, r2: 0.08 });
    for (let i = 0; i < 4; i++) { const y = h * (0.22 + i * 0.19), r = (1.05 - i * 0.22) * (0.9 + R() * 0.2); g.tube([0, y, 0], [0, y + h * 0.3, 0], r, sh(c, 0.85 + i * 0.07), { n: 7, r2: 0.05, roll: R() * 3 }); }
    return g.geo(DGEO);
  },
  cypress(seed) {
    const R = rng(seed), g = new G(), h = 3.2 + R() * 0.9, c = mix(0x33663a, 0x44783f, R()), ro = R();
    g.tube([0, 0, 0], [0, 0.5, 0], 0.09, 0x4a3a28, { n: 5 });
    g.tube([0, 0.3, 0], [0, h * 0.35, 0], 0.22, sh(c, 0.85), { n: 7, r2: 0.46, roll: ro }); g.tube([0, h * 0.35, 0], [0, h * 0.7, 0], 0.46, c, { n: 7, r2: 0.34, roll: ro, caps: false }); g.tube([0, h * 0.7, 0], [0, h, 0], 0.34, sh(c, 1.1), { n: 7, r2: 0.03, roll: ro, caps: false });
    return g.geo(DGEO);
  },
  olive(seed) {
    const R = rng(seed), g = new G(), tr = 0x6a5a44;
    const lx = (R() - 0.5) * 0.5, lz = (R() - 0.5) * 0.5;
    g.tube([0, 0, 0], [lx, 0.8, lz], 0.2, tr, { n: 5, r2: 0.14 }); g.tube([lx, 0.8, lz], [lx + 0.5, 1.4, lz + 0.2], 0.12, tr, { n: 4, r2: 0.06 }); g.tube([lx, 0.8, lz], [lx - 0.5, 1.5, lz - 0.2], 0.12, tr, { n: 4, r2: 0.06 });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); g.sph(lx + Math.cos(a) * 0.6, 1.6 + R() * 0.3, lz + Math.sin(a) * 0.6, 0.75 + R() * 0.2, 0.55, 0.75 + R() * 0.2, mix(0x6f8050, 0x8a9a68, R()), { n: 6, m: 3, j: R, ja: 0.18 }); }
    g.sph(lx, 2.1, lz, 0.8, 0.5, 0.8, 0x8a9a68, { n: 6, m: 3, j: R, ja: 0.18 });
    return g.geo(DGEO);
  },
  palm(seed) {
    const R = rng(seed), g = new G(), h = 3.0 + R() * 0.9, bx = (R() - 0.5) * 0.9, bz = (R() - 0.5) * 0.9;
    let p = [0, 0, 0];
    for (let i = 0; i < 4; i++) { const t = (i + 1) / 4, q = [bx * t * t, h * t, bz * t * t]; g.tube(p, q, 0.17 - i * 0.02, i % 2 ? 0x7a6444 : 0x8a7350, { n: 5, r2: 0.15 - i * 0.02, caps: i === 0 }); p = q; }
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n + R() * 0.3, c = mix(0x3f7a34, 0x5c9440, R()), dx = Math.cos(a), dz = Math.sin(a), px = -dz * 0.22, pz = dx * 0.22;
      const A = [p[0], p[1] + 0.1, p[2]], B = [p[0] + dx * 0.9, p[1] + 0.45, p[2] + dz * 0.9], Cc = [p[0] + dx * 1.7, p[1] - 0.25 - R() * 0.3, p[2] + dz * 1.7];
      const L = v => [v[0] + px, v[1] - 0.06, v[2] + pz], Rr = v => [v[0] - px, v[1] - 0.06, v[2] - pz];
      g.tri(A, L(B), B, c); g.tri(A, B, Rr(B), c); g.tri(B, L(B), Cc, c); g.tri(B, Cc, Rr(B), c);
      g.tri(A, B, L(B), sh(c, 0.6)); g.tri(A, Rr(B), B, sh(c, 0.6)); g.tri(B, Cc, L(B), sh(c, 0.6)); g.tri(B, Rr(B), Cc, sh(c, 0.6));
    }
    g.sph(p[0], p[1], p[2], 0.2, 0.2, 0.2, 0x6a5238, { n: 5, m: 2 });
    return g.geo(DGEO);
  },
  bush(seed) {
    const R = rng(seed), g = new G();
    for (let i = 0; i < 3; i++) g.sph((R() - 0.5) * 0.9, 0.05, (R() - 0.5) * 0.9, 0.5 + R() * 0.3, 0.45 + R() * 0.35, 0.5 + R() * 0.3, mix(0x4f7038, 0x7a8a4a, R()), { hemi: true, n: 6, m: 2, j: R, ja: 0.22, tw: R() * 3 });
    return g.geo(DGEO);
  },
  rock(seed) {
    const R = rng(seed), g = new G(), n = 1 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) g.sph(i ? (R() - 0.5) * 1.8 : 0, -0.05, i ? (R() - 0.5) * 1.8 : 0, (i ? 0.45 : 0.9) + R() * 0.5, (i ? 0.35 : 0.6) + R() * 0.5, (i ? 0.45 : 0.8) + R() * 0.4, mix(0x8a8070, 0xa59a84, R()), { hemi: true, n: 6, m: 3, j: R, ja: 0.28, tw: R() * 6 });
    return g.geo(DGEO);
  },
};

// ───────────────────────────── legacy API ─────────────────────────────
export const LEGACY_KEYS = Object.keys(D);
export const LEGACY_DECOR = DECOR;
const FALLBACK_PAL = { main: 0x8a8a68, dark: 0x4c4f3c, light: 0xb9b48f, accent: 0x3f78c9 };
export function legacyBuild(key, pal) {
  const f = D[key];
  if (!f) throw new Error('models: unknown key ' + key);
  const m = f(pal || FALLBACK_PAL);
  const out = {
    nodes: m.nodes.map(([name, pos, g, o]) => ({ name, pos, geo: g.geo({ y: pos[1], ...(o || {}) }) })),
    muzzle: m.muzzle, height: m.height,
  };
  if (m.walk) out.walk = m.walk;
  return out;
}
