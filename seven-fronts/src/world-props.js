// Scenery props: a tiny procedural modelling kit and the library of original prop models used to dress the theatres.
// Geometry carries the same attributes as the unit models: position, normal, color (linear), glow, surf.
//   glow > 0  always-on emitter          glow < 0  light that is on only at dusk / night
//   surf 10   open flame (flicker)       surf 11  rotor (spins around the hub at y = ROTOR_HUB, axis z)
import * as THREE from 'three';

export { PSTRIDE } from './world-features.js';   // x, y, z, yaw, sx, sy, sz, pitch (rise for spans), r, g, b, rank, block radius
export const ROTOR_HUB = 9.0;
const _c = new THREE.Color();

class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; this.G = []; this.S = []; this.st = []; this.m = null; }
  push(x, y, z, ry = 0) {
    this.st.push(this.m); const c = Math.cos(ry), s = Math.sin(ry), p = this.m;
    this.m = p ? { x: p.x + x * p.c + z * p.s, y: p.y + y, z: p.z - x * p.s + z * p.c, c: p.c * c - p.s * s, s: p.s * c + p.c * s } : { x, y, z, c, s };
    return this;
  }
  pop() { this.m = this.st.pop(); return this; }
  _v(p, n, col, surf, glow) {
    const m = this.m; let x = p[0], y = p[1], z = p[2], nx = n[0], ny = n[1], nz = n[2];
    if (m) { const X = x * m.c + z * m.s, Z = -x * m.s + z * m.c; x = X + m.x; y += m.y; z = Z + m.z; const NX = nx * m.c + nz * m.s, NZ = -nx * m.s + nz * m.c; nx = NX; nz = NZ; }
    this.P.push(x, y, z); this.N.push(nx, ny, nz); this.C.push(col[0], col[1], col[2]); this.G.push(glow); this.S.push(surf);
  }
  _col(hex) { if (Array.isArray(hex)) return hex; _c.setHex(hex); return [_c.r, _c.g, _c.b]; }
  tri(a, b, c, col, surf = 0, glow = 0, na, nb, nc) {
    col = this._col(col);
    if (!na) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; na = nb = nc = [nx / l, ny / l, nz / l]; }
    this._v(a, na, col, surf, glow); this._v(b, nb, col, surf, glow); this._v(c, nc, col, surf, glow);
  }
  quad(a, b, c, d, col, surf = 0, glow = 0) { this.tri(a, b, c, col, surf, glow); this.tri(a, c, d, col, surf, glow); }
  // box standing on (x, y, z): w along x, h up, d along z; the top face is scaled by `taper`
  box(x, y, z, w, h, d, col, surf = 0, glow = 0, ry = 0, taper = 1) {
    this.push(x, y, z, ry); const a = w / 2, b = d / 2, ta = a * taper, tb = b * taper;
    const v = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-ta, h, -tb], [ta, h, -tb], [ta, h, tb], [-ta, h, tb]];
    this.quad(v[4], v[7], v[6], v[5], col, surf, glow); this.quad(v[0], v[1], v[2], v[3], col, surf, glow);
    this.quad(v[3], v[2], v[6], v[7], col, surf, glow); this.quad(v[1], v[0], v[4], v[5], col, surf, glow);
    this.quad(v[2], v[1], v[5], v[6], col, surf, glow); this.quad(v[0], v[3], v[7], v[4], col, surf, glow);
    return this.pop();
  }
  // cylinder / cone from (x, y, z) along an axis (0 x, 1 y, 2 z); r0 at the start, r1 at the end; smooth sides
  cyl(x, y, z, r0, r1, h, col, surf = 0, glow = 0, seg = 8, axis = 1, caps = true) {
    col = this._col(col);
    const M = (u, v, w) => axis === 1 ? [x + u, y + w, z + v] : axis === 0 ? [x + w, y + u, z + v] : [x + u, y + v, z + w];
    const Nn = (u, v, w) => axis === 1 ? [u, w, v] : axis === 0 ? [w, u, v] : [u, v, w];
    const sl = (r0 - r1) / (h || 1);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const n0 = Nn(c0, s0, sl), n1 = Nn(c1, s1, sl);
      const A = M(c0 * r0, s0 * r0, 0), B = M(c1 * r0, s1 * r0, 0), Cc = M(c1 * r1, s1 * r1, h), D = M(c0 * r1, s0 * r1, h);
      const flip = axis === 1;      // keep the winding outward for every axis
      if (flip) { this.tri(A, D, Cc, col, surf, glow, n0, n0, n1); this.tri(A, Cc, B, col, surf, glow, n0, n1, n1); }
      else { this.tri(A, Cc, D, col, surf, glow, n0, n1, n0); this.tri(A, B, Cc, col, surf, glow, n0, n1, n1); }
      if (caps) {
        const up = Nn(0, 0, 1), dn = Nn(0, 0, -1), T0 = M(0, 0, h), B0 = M(0, 0, 0);
        if (r1 > 1e-3) { if (flip) this.tri(T0, Cc, D, col, surf, glow, up, up, up); else this.tri(T0, D, Cc, col, surf, glow, up, up, up); }
        if (r0 > 1e-3) { if (flip) this.tri(B0, A, B, col, surf, glow, dn, dn, dn); else this.tri(B0, B, A, col, surf, glow, dn, dn, dn); }
      }
    }
    return this;
  }
  // gable roof on (x, y, z), ridge along z
  roof(x, y, z, w, h, d, col, surf = 0, ry = 0) {
    this.push(x, y, z, ry); const a = w / 2, b = d / 2;
    this.quad([-a, 0, b], [a, 0, b], [0, h, b], [0, h, b], col, surf); this.tri([a, 0, -b], [-a, 0, -b], [0, h, -b], col, surf);
    this.quad([-a, 0, -b], [-a, 0, b], [0, h, b], [0, h, -b], col, surf); this.quad([a, 0, b], [a, 0, -b], [0, h, -b], [0, h, b], col, surf);
    return this.pop();
  }
  // half-pipe shell along z (greenhouse tunnels, hangars), closed ends
  arch(x, y, z, w, h, d, col, surf = 0, glow = 0, seg = 7, endCol) {
    col = this._col(col); const a = w / 2, b = d / 2; this.push(x, y, z);
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg * Math.PI, t1 = (i + 1) / seg * Math.PI, x0 = -Math.cos(t0) * a, y0 = Math.sin(t0) * h, x1 = -Math.cos(t1) * a, y1 = Math.sin(t1) * h;
      const n0 = [-Math.cos(t0) * h, Math.sin(t0) * a, 0], n1 = [-Math.cos(t1) * h, Math.sin(t1) * a, 0], l0 = Math.hypot(n0[0], n0[1]), l1 = Math.hypot(n1[0], n1[1]);
      n0[0] /= l0; n0[1] /= l0; n1[0] /= l1; n1[1] /= l1;
      this.tri([x0, y0, -b], [x0, y0, b], [x1, y1, b], col, surf, glow, n0, n0, n1); this.tri([x0, y0, -b], [x1, y1, b], [x1, y1, -b], col, surf, glow, n0, n1, n1);
      const ec = endCol !== undefined ? endCol : col;
      this.tri([0, 0, b], [x1, y1, b], [x0, y0, b], ec, surf, glow); this.tri([0, 0, -b], [x0, y0, -b], [x1, y1, -b], ec, surf, glow);
    }
    return this.pop();
  }
  // irregular lump (rubble, stones, flames): a jittered octahedron-ish solid
  blob(x, y, z, rx, ry, rz, col, surf = 2, glow = 0, seed = 1) {
    let s = (seed * 2654435761) >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const top = [x + (R() - 0.5) * rx * 0.5, y + ry, z + (R() - 0.5) * rz * 0.5], bot = [x, y - ry * 0.3, z], ring = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + R() * 0.5, k = 0.75 + R() * 0.5; ring.push([x + Math.cos(a) * rx * k, y + ry * (0.15 + R() * 0.35), z + Math.sin(a) * rz * k]); }
    for (let i = 0; i < 5; i++) { const a = ring[i], b = ring[(i + 1) % 5]; this.tri(top, b, a, col, surf, glow); this.tri(bot, a, b, col, surf, glow); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(this.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(this.N), 3));
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(this.C), 3)); g.setAttribute('glow', new THREE.BufferAttribute(Float32Array.from(this.G), 1));
    g.setAttribute('surf', new THREE.BufferAttribute(Float32Array.from(this.S), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const rnd = (seed) => { let s = (seed * 2654435761 + 12345) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
// palette (sRGB hex, converted to linear by the kit)
const CONC = 0xa9a59c, CONC_D = 0x77746e, STEEL = 0x8f959b, RUST = 0x7a4a2e, WOOD = 0x6b5237, DARK = 0x2a2c2f, WHITE = 0xe8e6df, TYRE = 0x1b1b1c, GLASS = 0x5d7183;
const LAMP_WARM = 0xffc070, LAMP_COOL = 0xd6e6ff, RED_L = 0xff3b28;

// Every entry: (seed) => geometry. `META[name]`: hug (follow the ground), shadow, variants, wind.
export const PROPS = {
  // ---- utilities along roads
  pole(seed) {            // wooden power pole with crossarm and insulators
    const k = new Kit(); k.cyl(0, 0, 0, 0.075, 0.055, 3.5, WOOD, 8, 0, 6); k.box(0, 3.1, 0, 1.3, 0.07, 0.07, WOOD, 8);
    for (const x of [-0.55, 0.55]) k.cyl(x, 3.17, 0, 0.035, 0.03, 0.1, 0x6f8f8a, 3, 0, 5);
    if (seed % 3 === 0) k.box(0.1, 2.3, 0, 0.16, 0.3, 0.14, STEEL, 1);          // transformer can
    return k.build();
  },
  wire() {                // unit span along +x: stretched by sx, pitched to the next pole; slight sag built in
    const k = new Kit(), n = 4, y0 = 3.2;
    for (const z of [-0.55, 0.55]) for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, s0 = -0.28 * 4 * t0 * (1 - t0), s1 = -0.28 * 4 * t1 * (1 - t1); const w = 0.02;
      k.quad([t0, y0 + s0 + w, z], [t0, y0 + s0 - w, z], [t1, y0 + s1 - w, z], [t1, y0 + s1 + w, z], DARK, 1); k.quad([t1, y0 + s1 + w, z], [t1, y0 + s1 - w, z], [t0, y0 + s0 - w, z], [t0, y0 + s0 + w, z], DARK, 1);
      k.quad([t0, y0 + s0, z - w], [t0, y0 + s0, z + w], [t1, y0 + s1, z + w], [t1, y0 + s1, z - w], DARK, 1); }
    return k.build();
  },
  lamp() {                // street lamp: tapered mast, arm, glowing head (night only)
    const k = new Kit(); k.cyl(0, 0, 0, 0.07, 0.04, 2.7, STEEL, 0, 0, 6); k.box(0.3, 2.66, 0, 0.66, 0.045, 0.05, STEEL, 0);
    k.box(0.58, 2.58, 0, 0.3, 0.07, 0.13, DARK, 0); k.box(0.58, 2.555, 0, 0.24, 0.025, 0.1, LAMP_WARM, 3, -2.6);
    k.cyl(0, 0, 0, 0.11, 0.09, 0.18, CONC_D, 2, 0, 6);
    return k.build();
  },
  flood() {               // floodlight mast for compounds (cool white, night only)
    const k = new Kit(); k.cyl(0, 0, 0, 0.1, 0.06, 4.6, STEEL, 0, 0, 6); k.box(0, 4.5, 0, 0.9, 0.06, 0.1, STEEL, 0);
    for (const x of [-0.3, 0, 0.3]) { k.box(x, 4.56, 0.06, 0.22, 0.2, 0.1, DARK, 0); k.box(x, 4.58, 0.115, 0.18, 0.16, 0.02, LAMP_COOL, 3, -3.2); }
    k.box(0, 0, 0, 0.36, 0.2, 0.36, CONC_D, 2);
    return k.build();
  },
  sign(seed) {            // road sign: pole and a blank coloured plate (no text)
    const k = new Kit(), r = rnd(seed), cols = [0x3f6591, 0xbfa24a, 0x3f7a5a, 0xc4c4be]; k.cyl(0, 0, 0, 0.035, 0.035, 1.5, STEEL, 1, 0, 5);
    const c = cols[(r() * 4) | 0]; if (seed % 2) k.box(0, 1.1, 0.04, 0.6, 0.42, 0.03, c, 0); else k.cyl(0, 1.3, 0.03, 0.24, 0.24, 0.03, c, 0, 0, 3, 2);
    k.box(0, 1.14, 0.057, 0.5, 0.06, 0.01, WHITE, 0);
    return k.build();
  },
  board(seed) {           // roadside billboard: abstract colour blocks only
    const k = new Kit(), r = rnd(seed), pal = [0xa85a48, 0x44688f, 0xc2a556, 0x56876a, 0xdedcd3, 0x3a444f];
    for (const x of [-1.0, 1.0]) k.cyl(x, 0, 0, 0.07, 0.06, 2.2, STEEL, 0, 0, 5);
    k.box(0, 2.0, 0, 3.0, 1.35, 0.1, 0x3a3d40, 0); const bg = pal[(r() * 6) | 0]; k.box(0, 2.07, 0.055, 2.86, 1.21, 0.012, bg, 0);
    for (let i = 0; i < 3; i++) { const w = 0.5 + r() * 0.9, h = 0.25 + r() * 0.6; k.box(-1.1 + r() * 2.2, 2.2 + r() * 0.5, 0.064, w, h, 0.01, pal[(r() * 6) | 0], 0); }
    k.box(0, 3.36, 0.2, 2.4, 0.04, 0.05, STEEL, 0); for (const x of [-0.9, 0, 0.9]) k.box(x, 3.33, 0.21, 0.12, 0.06, 0.1, LAMP_COOL, 3, -1.6);
    return k.build();
  },
  // ---- vehicles and clutter
  car(seed) {             // parked car (colour comes from the instance tint)
    const k = new Kit(), van = seed % 3 === 2, L = van ? 1.7 : 1.5, W = 0.62, hb = van ? 0.5 : 0.3;
    k.box(0, 0.13, 0, W, hb, L, 0xd8d8d8, 0); if (!van) k.box(0, 0.43, -0.06, W * 0.92, 0.24, L * 0.52, 0xd8d8d8, 0, 0, 0, 0.82);
    k.box(0, van ? 0.42 : 0.45, van ? 0.5 : 0.36, W * 0.84, van ? 0.16 : 0.17, 0.02, GLASS, 3); k.box(0, van ? 0.42 : 0.46, van ? -0.86 : -0.47, W * 0.84, 0.15, 0.02, GLASS, 3);
    if (!van) for (const x of [-1, 1]) k.box(x * W * 0.445, 0.47, -0.06, 0.02, 0.15, L * 0.42, GLASS, 3);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(x * W * 0.5 - (x > 0 ? 0.1 : 0), 0.13, z * L * 0.32, 0.13, 0.13, 0.1, TYRE, 4, 0, 7, 0);
    k.box(0, 0.26, L / 2, W * 0.8, 0.06, 0.02, 0xfff2c8, 3, 0.25); k.box(0, 0.26, -L / 2, W * 0.8, 0.05, 0.02, 0xa22a20, 3, 0.2);
    return k.build();
  },
  wreck(seed) {           // burnt-out vehicle hulk
    const k = new Kit(), r = rnd(seed); k.box(0, 0.08, 0, 0.7, 0.3, 1.7, 0x3a2f28, 1, 0, 0, 0.94); k.box(0.03, 0.36, -0.15, 0.6, 0.2, 0.8, 0x2c2622, 1, 0, 0.08, 0.8);
    for (let i = 0; i < 3; i++) k.blob((r() - 0.5) * 1.4, 0.02, (r() - 0.5) * 2.2, 0.16, 0.1, 0.16, 0x25211f, 1, 0, seed + i);
    k.cyl(-0.42, 0.1, 0.6, 0.12, 0.12, 0.09, 0x1c1a19, 4, 0, 6, 0);
    return k.build();
  },
  crate(seed) {           // crates and pallets
    const k = new Kit(), r = rnd(seed), n = 2 + (seed % 3);
    for (let i = 0; i < n; i++) { const s = 0.34 + r() * 0.2, x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9; k.box(x, i === n - 1 && n > 2 ? 0.38 : 0, z, s, s * 0.85, s, i % 2 ? 0x7a6a4a : 0x5d6b4b, 8, 0, r() * 1.5); }
    k.box(0.55, 0, 0.5, 0.5, 0.06, 0.5, WOOD, 8, 0, 0.3);
    return k.build();
  },
  barrel(seed) {          // fuel drums
    const k = new Kit(), r = rnd(seed), cols = [0x3d5a80, 0x9a3b2e, 0x5a6b3a, 0x8a8f94];
    for (let i = 0; i < 3 + (seed % 3); i++) { const x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9; if (i === 0 && seed % 2) k.cyl(x - 0.2, 0.14, z, 0.14, 0.14, 0.42, cols[(r() * 4) | 0], 0, 0, 7, 0); else k.cyl(x, 0, z, 0.14, 0.14, 0.42, cols[(r() * 4) | 0], 0, 0, 7); }
    return k.build();
  },
  sandbag(seed) {         // curved sandbag emplacement
    const k = new Kit(), r = rnd(seed);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7 - row; i++) { const a = -1.0 + (i + row * 0.5) * 0.33, R = 1.25; k.box(Math.sin(a) * R, row * 0.17, Math.cos(a) * R - 0.9, 0.4, 0.17, 0.22, row % 2 ? 0x9a8b68 : 0x8b7d5c, 5, 0, a + (r() - 0.5) * 0.1, 0.9); }
    return k.build();
  },
  tank(seed) {            // water tank on a stand
    const k = new Kit(); const black = seed % 2 === 0;
    for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) k.box(x, 0, z, 0.05, 1.1, 0.05, STEEL, 1);
    k.box(0, 1.1, 0, 0.78, 0.05, 0.78, STEEL, 1);
    if (black) { k.cyl(0, 1.15, 0, 0.36, 0.36, 0.62, 0x1e2022, 0, 0, 8); k.cyl(0, 1.77, 0, 0.36, 0.12, 0.1, 0x1e2022, 0, 0, 8); }
    else { k.cyl(-0.42, 1.5, 0, 0.3, 0.3, 0.84, 0xc9ccce, 1, 0, 8, 0); }
    k.cyl(0.3, 0, 0.3, 0.025, 0.025, 1.2, 0x6a6f74, 1, 0, 4);
    return k.build();
  },
  wtower() {              // town water tower
    const k = new Kit(); k.cyl(0, 0, 0, 0.55, 0.4, 4.2, CONC, 2, 0, 8); k.cyl(0, 4.2, 0, 0.4, 1.5, 0.9, CONC, 2, 0, 10); k.cyl(0, 5.1, 0, 1.5, 1.5, 0.9, 0xd9d6cc, 2, 0, 10);
    k.cyl(0, 6.0, 0, 1.5, 0.3, 0.3, CONC_D, 2, 0, 10); k.cyl(0, 6.3, 0, 0.03, 0.03, 0.7, STEEL, 1, 0, 4); k.box(0, 6.95, 0, 0.08, 0.08, 0.08, RED_L, 3, -3);
    k.box(0, 5.35, 1.5, 0.9, 0.32, 0.02, 0x3d78b8, 0);
    return k.build();
  },
  // ---- walls and fences (4 u segments along x, the shader bends them over the ground)
  wall(seed) {            // dry-stone field wall
    const k = new Kit(), r = rnd(seed);
    for (let i = 0; i < 8; i++) { const x = -1.75 + i * 0.5, h = 0.3 + r() * 0.16; k.box(x, 0, (r() - 0.5) * 0.06, 0.52, h, 0.3 + r() * 0.08, r() > 0.5 ? 0x8e887c : 0x7b766b, 2, 0, (r() - 0.5) * 0.14, 0.8); }
    if (seed % 4 === 0) k.blob(0.6, 0, 0.35, 0.22, 0.14, 0.2, 0x8a8478, 2, 0, seed);
    return k.build();
  },
  fence(seed) {           // light chain-link fence
    const k = new Kit();
    for (let i = 0; i <= 2; i++) k.cyl(-2 + i * 2, 0, 0, 0.03, 0.03, 0.95, STEEL, 1, 0, 4);
    for (const y of [0.9, 0.5, 0.12]) k.box(0, y, 0, 4, 0.016, 0.016, 0x9aa0a4, 1);
    for (let i = 0; i < 16; i++) { const x = -1.9 + i * 0.25; k.box(x, 0.1, 0, 0.012, 0.8, 0.012, 0x9aa0a4, 1, 0, 0); }
    if (seed % 5 === 0) k.box(0.9, 0.5, 0.02, 0.26, 0.26, 0.01, 0xd9b22e, 0);       // blank warning plate
    return k.build();
  },
  bfence() {              // tall security fence with outriggers and coiled wire
    const k = new Kit();
    for (let i = 0; i <= 2; i++) { const x = -2 + i * 2; k.cyl(x, 0, 0, 0.045, 0.04, 2.0, STEEL, 1, 0, 5); k.box(x, 1.96, 0.1, 0.04, 0.04, 0.26, STEEL, 1); }
    for (const y of [1.9, 1.3, 0.7, 0.1]) k.box(0, y, 0, 4, 0.02, 0.02, 0x8d9398, 1);
    for (let i = 0; i < 20; i++) k.box(-1.9 + i * 0.2, 0.1, 0, 0.012, 1.8, 0.012, 0x8d9398, 1);
    for (let i = 0; i < 16; i++) { const x = -2 + i * 0.25, a = i * 1.57; k.box(x + 0.06, 2.0 + Math.sin(a) * 0.09, 0.2 + Math.cos(a) * 0.09, 0.2, 0.014, 0.014, 0xb4b8ba, 1, 0, 0.5); }
    k.box(0, 0, 0, 4, 0.12, 0.16, CONC_D, 2);
    return k.build();
  },
  border() {              // the border fence: a low concrete wall, close steel mesh above it, leaning top with coiled wire
    const k = new Kit(); k.box(0, 0, 0, 4, 0.55, 0.3, 0xa39e92, 2, 0, 0, 1); k.box(0, 0.55, 0, 4, 0.05, 0.36, 0xb9b4a7, 2);
    for (const x of [-2, 0, 2]) { k.cyl(x, 0.5, 0, 0.07, 0.06, 2.15, 0x5a6066, 1, 0, 5); k.box(x, 2.6, 0.13, 0.05, 0.05, 0.34, 0x5a6066, 1); }
    for (const y of [0.75, 1.35, 1.95, 2.55]) k.box(0, y, 0, 4, 0.035, 0.035, 0x7f868c, 1);
    for (let i = 0; i < 16; i++) k.box(-1.875 + i * 0.25, 0.6, 0, 0.02, 1.95, 0.02, 0x7f868c, 1);
    for (let i = 0; i < 12; i++) { const a = i * 1.57; k.box(-1.83 + i / 3, 2.66 + Math.sin(a) * 0.12, 0.2 + Math.cos(a) * 0.12, 0.34, 0.022, 0.022, 0xc2c6c8, 1, 0, 0.5); }
    return k.build();
  },
  bgate() {               // gate in the border fence, opening 10 wide: two towers, a beam with the word 'gate' on both sides, barrier arms standing open, lights
    const k = new Kit(), RED = 0xb23a2c, WHT = 0xd8d6cf, BLUE = 0x1f4f9c;
    for (const s of [-1, 1]) {
      k.box(s * 5.45, 0, 0, 1.0, 4.0, 1.5, 0xa8a397, 2, 0, 0, 0.94); k.box(s * 5.45, 4.0, 0, 1.25, 0.16, 1.75, CONC_D, 2);
      for (let i = 0; i < 4; i++) k.box(s * 4.93, 0.15 + i * 0.32, 0, 0.04, 0.32, 1.52, i % 2 ? 0x24262a : 0xd9a916, 2);
      k.box(s * 5.45, 4.16, 0, 0.16, 0.5, 0.16, STEEL, 1); for (const z of [-1, 1]) k.box(s * 5.2, 4.55, z * 0.35, 0.7, 0.26, 0.12, LAMP_COOL, 3, -4);
      for (let i = 0; i < 9; i++) k.box(s * 4.7 - s * i * 0.085, 1.0 + i * 0.42, s * 1.35, 0.14, 0.43, 0.09, i % 2 ? RED : WHT, 1);      // the arm, up
      k.box(s * 4.72, 0, s * 1.35, 0.42, 1.05, 0.42, 0xc9a227, 1); k.box(s * 4.72, 1.05, s * 1.35, 0.16, 0.14, 0.16, RED_L, 3, 2);
    }
    k.box(0, 3.72, 0, 10, 0.28, 0.42, 0x6d737a, 1); k.box(0, 3.46, 0, 3.4, 1.16, 0.3, BLUE, 1); for (const z of [-1, 1]) for (const y of [3.5, 4.52]) k.box(0, y, z * 0.16, 3.2, 0.05, 0.03, WHT, 0);
    for (const z of [-1, 1]) {      // the letters, read from right to left on either side
      const b = (u, y, w, h) => k.box(z * u, y, z * 0.175, w, h, 0.04, 0xf2f1ec, 0, -0.6);
      b(0.95, 3.66, 0.62, 0.12); b(1.2, 3.7, 0.12, 0.6); b(0.95, 3.7, 0.12, 0.6); b(0.7, 3.7, 0.12, 0.6);                                 // shin
      b(0.24, 3.82, 0.12, 0.48); b(-0.16, 3.98, 0.12, 0.32); b(-0.1, 3.82, 0.12, 0.2); b(0.02, 3.72, 0.14, 0.18); b(0.18, 3.66, 0.3, 0.12);      // ayin
      b(-0.86, 4.18, 0.56, 0.12); b(-0.64, 3.66, 0.12, 0.6);                                                                                 // resh
    }
    return k.build();
  },
  twall() {               // precast concrete blast-wall panels
    const k = new Kit();
    for (let i = 0; i < 4; i++) { const x = -1.5 + i; k.box(x, 0, 0, 0.96, 1.5, 0.14, i % 2 ? CONC : 0x9f9b92, 2); k.box(x, 0, 0, 0.96, 0.12, 0.5, CONC_D, 2); }
    return k.build();
  },
  hesco(seed) {           // earth-filled barrier baskets
    const k = new Kit(), r = rnd(seed);
    for (let i = 0; i < 3; i++) { k.box(-1.1 + i * 1.1, 0, 0, 1.05, 0.95, 0.9, 0x8a7a58, 5); k.box(-1.1 + i * 1.1, 0.95, 0, 0.98, 0.06 + r() * 0.06, 0.84, 0x7a6848, 2, 0, 0, 0.8); }
    return k.build();
  },
  guard() {               // concrete guard post with a lamp
    const k = new Kit(); k.box(0, 0, 0, 1.3, 2.4, 1.3, CONC, 2, 0, 0, 0.9); k.box(0, 2.4, 0, 1.6, 0.14, 1.6, CONC_D, 2); k.box(0, 2.54, 0, 1.4, 0.7, 1.4, 0x8a8f86, 0);
    for (let i = 0; i < 4; i++) k.box(Math.sin(i * 1.5708) * 0.705, 2.72, Math.cos(i * 1.5708) * 0.705, 1.0, 0.3, 0.02, GLASS, 3, 0, i * 1.5708);
    k.box(0, 3.24, 0, 1.7, 0.1, 1.7, CONC_D, 2); k.cyl(0.5, 3.34, 0.5, 0.02, 0.02, 0.8, STEEL, 1, 0, 4); k.box(0.5, 4.1, 0.5, 0.1, 0.1, 0.1, LAMP_COOL, 3, -3);
    return k.build();
  },
  // ---- ruins and rubble
  rubble(seed) {
    const k = new Kit(), r = rnd(seed);
    for (let i = 0; i < 9; i++) { const d = r() * 1.3, a = r() * 6.28, s = 0.14 + r() * 0.3; if (i % 3 === 0) k.box(Math.cos(a) * d, 0, Math.sin(a) * d, s * 2.2, s * 0.5, s * 1.4, r() > 0.5 ? CONC : CONC_D, 2, 0, r() * 3, 0.9); else k.blob(Math.cos(a) * d, 0.02, Math.sin(a) * d, s, s * 0.7, s, r() > 0.4 ? 0x8f8b83 : 0x6d6962, 2, 0, seed * 7 + i); }
    for (let i = 0; i < 3; i++) k.box((r() - 0.5) * 1.6, 0.1, (r() - 0.5) * 1.6, 0.02, 0.5 + r() * 0.5, 0.02, RUST, 1, 0, r() * 3, 1);
    return k.build();
  },
  ruin(seed) {            // shell of a small house: broken walls, no roof
    const k = new Kit(), r = rnd(seed), W = 3.4, D = 2.8, col = seed % 2 ? 0xb5aa93 : 0x9f9a8e;
    const wallRun = (x0, z0, x1, z1) => { const n = 5, ry = Math.atan2(-(z1 - z0), x1 - x0), L = Math.hypot(x1 - x0, z1 - z0) / n; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, h = 0.5 + r() * 1.5; if (r() < 0.18) continue; k.box(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, L * 1.02, h, 0.2, col, 2, 0, ry); } };
    wallRun(-W / 2, -D / 2, W / 2, -D / 2); wallRun(W / 2, -D / 2, W / 2, D / 2); wallRun(W / 2, D / 2, -W / 2, D / 2); wallRun(-W / 2, D / 2, -W / 2, -D / 2);
    k.box(0, 0, 0, W, 0.06, D, CONC_D, 6);
    for (let i = 0; i < 5; i++) k.blob((r() - 0.5) * W, 0.05, (r() - 0.5) * D, 0.25 + r() * 0.2, 0.16, 0.25, 0x8a857c, 2, 0, seed + i * 3);
    k.box(-0.4, 0.06, 0.2, 1.6, 0.08, 1.2, 0x6f6a62, 2, 0, 0.5);
    return k.build();
  },
  // ---- agriculture
  ghouse() {              // plastic growing tunnel, 4 u module along z
    const k = new Kit(); k.arch(0, 0, 0, 2.7, 1.05, 4.0, 0xdfe6e2, 3, 0, 7, 0xcfd8d4);
    for (const z of [-1.9, -0.65, 0.65, 1.9]) k.arch(0, 0, z, 2.76, 1.08, 0.05, 0xa9b0b2, 1, 0, 7);
    k.box(0, 0, 2.02, 0.7, 0.8, 0.03, 0x8f9a9c, 1);
    return k.build();
  },
  shed(seed) {            // farm / storage shed with a pitched sheet roof
    const k = new Kit(), c = [0x8b9aa5, 0xa29a86, 0x7d8a6f][seed % 3]; k.box(0, 0, 0, 3.4, 1.5, 5.0, c, 0); k.roof(0, 1.5, 0, 3.7, 0.7, 5.2, 0x6c7479, 1);
    k.box(0, 0, 2.51, 1.6, 1.2, 0.03, 0x4c5358, 1); k.box(1.71, 0.7, -0.8, 0.02, 0.4, 0.8, GLASS, 3);
    return k.build();
  },
  umbrella(seed) {        // beach umbrella with a lounger
    const k = new Kit(), cols = [0xb5564a, 0x4a7396, 0xcdb36a, 0x5c8f78, 0xe6e2d6]; k.cyl(0, 0, 0, 0.02, 0.02, 0.8, WHITE, 1, 0, 4); k.cyl(0, 0.72, 0, 0.62, 0.03, 0.2, cols[seed % 5], 5, 0, 8);
    k.box(0.5, 0.08, 0.1, 0.24, 0.05, 0.66, WHITE, 5, 0, 0.3);
    return k.build();
  },
  goal() {                // football goal + floodlit pitch furniture is drawn on the ground
    const k = new Kit(); for (const x of [-0.6, 0.6]) k.cyl(x, 0, 0, 0.02, 0.02, 0.42, WHITE, 0, 0, 4); k.box(0, 0.42, 0, 1.24, 0.03, 0.03, WHITE, 0);
    k.quad([-0.6, 0.42, 0], [-0.6, 0, -0.3], [0.6, 0, -0.3], [0.6, 0.42, 0], 0xd0d0d0, 5); k.quad([0.6, 0.42, 0], [0.6, 0, -0.3], [-0.6, 0, -0.3], [-0.6, 0.42, 0], 0xd0d0d0, 5);
    return k.build();
  },
  // ---- small places: the playground in the middle, the hall of the community (no signs on it), the green gate at the entrance, wide open
  playground() {
    const k = new Kit(), RED = 0xa84a3a, BLUE = 0x4f7396, SUN = 0xc9a04a; k.box(0, 0, 0, 4.4, 0.04, 3.4, 0xa88a5c, 2);
    k.box(-1.2, 0.85, -0.4, 0.7, 0.06, 0.7, BLUE, 1); for (const u of [-1.5, -0.9]) for (const v of [-0.7, -0.1]) k.cyl(u, 0, v, 0.04, 0.04, 1.45, SUN, 1, 0, 5); k.box(-1.2, 1.45, -0.4, 0.9, 0.05, 0.9, RED, 1, 0, 0, 0.3);
    k.quad([-1.4, 0.86, -0.05], [-1.4, 0.1, 1.25], [-1.0, 0.1, 1.25], [-1.0, 0.86, -0.05], SUN, 1); for (const u of [-1.42, -0.98]) k.quad([u, 0.98, -0.05], [u, 0.2, 1.25], [u, 0.08, 1.25], [u, 0.84, -0.05], RED, 1), k.quad([u, 0.84, -0.05], [u, 0.08, 1.25], [u, 0.2, 1.25], [u, 0.98, -0.05], RED, 1);
    for (const u of [0.3, 1.8]) for (const v of [-0.45, 0.45]) { const n = 5; for (let i = 0; i < n; i++) k.box(u, i * 0.29, v * (1 - i / n) , 0.06, 0.31, 0.07, BLUE, 1); } k.box(1.05, 1.42, 0, 1.6, 0.06, 0.06, BLUE, 1);
    for (const u of [0.7, 1.4]) { for (const o of [-0.16, 0.16]) k.box(u + o, 0.4, 0, 0.018, 1.03, 0.018, 0x5a5f63, 1); k.box(u, 0.38, 0, 0.38, 0.04, 0.16, RED, 1); }
    return k.build();
  },
  hall() {
    const k = new Kit(), WALL = 0xddd6c6, TILE = 0x9c5038, GLASS = 0x28343e; k.box(0, -1, 0, 9.4, 1.12, 6.8, 0x9b958a, 2); k.box(0, 0.12, 0, 8.4, 2.9, 5.6, WALL, 2);
    const a = 4.5, b = 3.1, h = 3.0, t = 4.35; k.quad([-a, h, b], [a, h, b], [a, t, 0], [-a, t, 0], TILE, 2); k.quad([a, h, -b], [-a, h, -b], [-a, t, 0], [a, t, 0], TILE, 2); k.tri([4.2, h, 2.8], [4.2, h, -2.8], [4.2, t - 0.1, 0], WALL, 2); k.tri([-4.2, h, -2.8], [-4.2, h, 2.8], [-4.2, t - 0.1, 0], WALL, 2);
    for (const u of [-3.1, -1.9, 1.9, 3.1]) for (const s of [-1, 1]) { k.box(u, 1.0, s * 2.8, 0.66, 1.25, 0.06, GLASS, 3); k.box(u, 0.9, s * 2.84, 0.8, 0.09, 0.12, 0xb5ae9f, 2); } k.box(0, 0.12, 2.82, 1.5, 2.0, 0.08, 0x5a4634, 2); k.box(0, 2.3, 3.2, 2.3, 0.12, 1.1, 0xb5ae9f, 2); for (const u of [-1, 1]) k.cyl(u, 0.12, 3.6, 0.09, 0.09, 2.2, WALL, 2, 0, 6);
    for (const u of [-2.2, 2.4]) k.box(u, 3.35, 1.6, 0.9, 0.35, 0.7, 0xd8d8d4, 1); return k.build();
  },
  vgate() {               // the road runs along z through the middle
    const k = new Kit(), GREEN = 0x3f6b4c, POST = 0xc9c3b4; for (const s of [-1, 1]) { k.box(s * 2.6, -0.4, 0, 0.45, 2.2, 0.45, POST, 2); k.box(s * 2.6, 1.8, 0, 0.56, 0.1, 0.56, 0xa7a194, 2); }
    k.box(4.6, 0.12, -0.32, 3.8, 0.09, 0.07, GREEN, 1); k.box(4.6, 1.35, -0.32, 3.8, 0.09, 0.07, GREEN, 1); for (let i = 0; i <= 12; i++) k.box(2.75 + i * 0.31, 0.15, -0.32, 0.05, 1.25, 0.05, GREEN, 1);
    k.box(-3.9, -0.3, 0.2, 1.5, 2.3, 1.5, 0xddd6c6, 2); k.box(-3.9, 2.0, 0.2, 1.9, 0.12, 1.9, 0x8e8a80, 2); k.box(-3.13, 0.9, 0.2, 0.05, 0.75, 1.0, 0x28343e, 3); k.box(-3.9, 0.9, 0.97, 1.0, 0.75, 0.05, 0x28343e, 3);
    return k.build();
  },
  // ---- oil field
  pumpjack(seed) {
    const k = new Kit(), tilt = [0.22, -0.2, 0.02][seed % 3]; k.box(0, 0, 0, 0.9, 0.12, 2.6, CONC_D, 2);
    k.quad([-0.3, 0.12, 0.2], [0, 1.7, 0.45], [0, 1.7, 0.55], [-0.3, 0.12, 0.8], RUST, 0); k.quad([0.3, 0.12, 0.8], [0, 1.7, 0.55], [0, 1.7, 0.45], [0.3, 0.12, 0.2], RUST, 0);
    for (const x of [-0.3, 0.3]) for (const z of [0.2, 0.8]) k.tri([x, 0.12, z], [x * 0.2, 1.7, 0.5], [x + (x > 0 ? -0.08 : 0.08), 0.12, z], 0x5d3a26, 0);
    const c = Math.cos(tilt), s = Math.sin(tilt), bx = (z) => [0, 1.76 + (z - 0.5) * s, 0.5 + (z - 0.5) * c];
    const a = bx(-0.7), b = bx(1.75);
    k.quad([-0.06, a[1], a[2]], [-0.06, b[1], b[2]], [0.06, b[1], b[2]], [0.06, a[1], a[2]], 0x9a3b2e, 0); k.quad([-0.06, a[1] - 0.14, a[2]], [-0.06, a[1], a[2]], [-0.06, b[1], b[2]], [-0.06, b[1] - 0.14, b[2]], 0x8a3226, 0); k.quad([0.06, b[1] - 0.14, b[2]], [0.06, b[1], b[2]], [0.06, a[1], a[2]], [0.06, a[1] - 0.14, a[2]], 0x8a3226, 0);
    k.cyl(-0.1, b[1] - 0.55, b[2] - 0.05, 0.3, 0.3, 0.2, 0x9a3b2e, 0, 0, 7, 0);                    // horse head
    k.cyl(0, 0.12, b[2] + 0.12, 0.02, 0.02, b[1] - 0.6, STEEL, 1, 0, 4); k.cyl(0, 0.12, b[2] + 0.12, 0.1, 0.1, 0.3, 0x3d5a80, 0, 0, 6);
    k.box(0, 0.12, -0.75, 0.5, 0.5, 0.6, 0x4a5a3a, 0); k.cyl(-0.34, 0.55, a[2] + 0.1, 0.32, 0.32, 0.1, 0x3a3d40, 0, 0, 8, 0); k.cyl(0.24, 0.55, a[2] + 0.1, 0.32, 0.32, 0.1, 0x3a3d40, 0, 0, 8, 0);
    return k.build();
  },
  otank(seed) {           // oil storage tank with stair and rim
    const k = new Kit(), c = seed % 2 ? 0xcfd2d0 : 0xb9b2a0; k.cyl(0, 0, 0, 3.0, 3.0, 2.6, c, 0, 0, 16); k.cyl(0, 2.6, 0, 3.0, 0.4, 0.34, 0xa8aba9, 0, 0, 16);
    k.cyl(0, 2.5, 0, 3.05, 3.05, 0.1, 0x7d8286, 1, 0, 16, 1, false);
    for (let i = 0; i < 10; i++) { const a = 0.3 + i * 0.13; k.box(Math.cos(a) * 3.12, i * 0.26, Math.sin(a) * 3.12, 0.3, 0.04, 0.2, STEEL, 1, 0, -a); }
    k.box(0, 0.6, 3.02, 1.2, 0.5, 0.02, seed % 2 ? 0x9a3b2e : 0x3d5a80, 0);
    return k.build();
  },
  pipe() {                // pipeline on sleepers, 4 u along x
    const k = new Kit(); k.cyl(-2, 0.34, 0, 0.15, 0.15, 4, 0xb8b4a6, 1, 0, 7, 0, false); k.cyl(-2, 0.34, 0.36, 0.09, 0.09, 4, 0x9a3b2e, 0, 0, 6, 0, false);
    for (const x of [-1.3, 1.3]) { k.box(x, 0, 0.1, 0.22, 0.2, 0.9, CONC_D, 2); k.box(x, 0.2, 0, 0.16, 0.03, 0.36, STEEL, 1); }
    k.cyl(0, 0.3, 0, 0.19, 0.19, 0.08, 0x7d8286, 1, 0, 7, 0);
    return k.build();
  },
  flare() {               // flare stack with a living flame
    const k = new Kit(); k.cyl(0, 0, 0, 0.22, 0.12, 6.4, 0x8a8f94, 0, 0, 7); k.cyl(0, 6.4, 0, 0.2, 0.2, 0.3, 0x3a3432, 1, 0, 7);
    for (const a of [0, 2.1, 4.2]) k.box(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0.05, 3.4, 0.05, STEEL, 1, 0, 0);
    k.cyl(0, 6.6, 0, 0.26, 0.42, 0.7, 0xff7a1a, 10, 7, 6, 1, false); k.cyl(0, 7.3, 0, 0.42, 0.0, 1.5, 0xffc23a, 10, 9, 6, 1, false);
    k.box(0, 0, 0, 1.1, 0.16, 1.1, CONC_D, 2);
    return k.build();
  },
  // ---- port
  crane(seed) {           // harbour gantry crane
    const k = new Kit(), c = seed % 2 ? 0xd9a02b : 0x3f77a8;
    for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) k.box(x, 0, z, 0.22, 6.4, 0.22, c, 0);
    for (const z of [-1.2, 1.2]) k.box(0, 6.2, z, 3.5, 0.3, 0.26, c, 0); for (const x of [-1.6, 1.6]) k.box(x, 3.2, 0, 0.14, 0.14, 2.4, c, 0);
    k.box(-2.2, 6.5, 0, 10.5, 0.34, 0.5, c, 0); k.box(0.4, 6.84, 0, 1.3, 0.8, 1.0, 0xe8e6df, 0); k.box(0.4, 7.0, 0.51, 1.0, 0.4, 0.02, GLASS, 3);
    k.box(-5.0, 5.9, 0, 0.5, 0.6, 0.5, DARK, 0); for (const z of [-0.12, 0.12]) k.box(-5.0, 2.6, z, 0.02, 3.3, 0.02, DARK, 1);
    k.box(-5.0, 2.3, 0, 1.3, 0.3, 0.7, 0x9a3b2e, 0); k.box(1.6, 7.64, 0, 0.1, 0.1, 0.1, RED_L, 3, -3);
    return k.build();
  },
  cont(seed) {            // shipping containers, stacked
    const k = new Kit(), r = rnd(seed), cols = [0x8a4536, 0x3d6088, 0x4c7a5c, 0xa8904e, 0x868b8f, 0x6d5466];
    const n = 2 + (seed % 3);
    for (let i = 0; i < n; i++) { const lv = i >= 2 ? 1 : 0, z = (i % 2 ? 0.45 : -0.45) + (lv ? (r() - 0.5) * 0.3 : 0); k.box((r() - 0.5) * 0.2, lv * 0.86, z, 4.0, 0.85, 0.8, cols[(r() * 6) | 0], 0); }
    return k.build();
  },
  whouse(seed) {          // port / industrial warehouse
    const k = new Kit(), c = seed % 2 ? 0xb9b2a0 : 0x8d99a3; k.box(0, 0, 0, 6.0, 2.2, 8.0, c, 0); k.roof(0, 2.2, 0, 6.3, 0.8, 8.2, 0x6c7479, 1);
    for (const x of [-1.7, 1.7]) k.box(x, 0, 4.01, 1.7, 1.7, 0.03, 0x4c5358, 1); k.box(0, 1.9, 4.02, 5.4, 0.14, 0.02, 0xd9d6cc, 0); k.box(3.01, 1.5, 0, 0.02, 0.3, 6.5, GLASS, 3);
    k.box(-2.6, 2.6, 2.6, 0.3, 0.5, 0.3, STEEL, 1);
    return k.build();
  },
  boat(seed) {            // moored working boat
    const k = new Kit(), c = [0xe8e6df, 0x2f6fb5, 0xb8502e][seed % 3];
    k.quad([-0.5, 0.35, -1.3], [0.5, 0.35, -1.3], [0.5, 0.35, 0.9], [-0.5, 0.35, 0.9], WOOD, 8); k.tri([-0.5, 0.35, 0.9], [0.5, 0.35, 0.9], [0, 0.45, 1.9], WOOD, 8);
    k.quad([-0.5, 0.35, -1.3], [-0.5, 0.35, 0.9], [-0.3, -0.2, 0.8], [-0.3, -0.2, -1.2], c, 0); k.quad([0.5, 0.35, 0.9], [0.5, 0.35, -1.3], [0.3, -0.2, -1.2], [0.3, -0.2, 0.8], c, 0);
    k.tri([-0.5, 0.35, 0.9], [0, 0.45, 1.9], [-0.3, -0.2, 0.8], c, 0); k.tri([0, 0.45, 1.9], [0.5, 0.35, 0.9], [0.3, -0.2, 0.8], c, 0); k.tri([0, 0.45, 1.9], [0.3, -0.2, 0.8], [-0.3, -0.2, 0.8], c, 0);
    k.quad([0.5, 0.35, -1.3], [-0.5, 0.35, -1.3], [-0.3, -0.2, -1.2], [0.3, -0.2, -1.2], c, 0);
    k.box(0, 0.35, -0.5, 0.6, 0.5, 0.8, 0xe8e6df, 0); k.box(0, 0.62, -0.09, 0.5, 0.18, 0.02, GLASS, 3); k.cyl(0, 0.85, -0.6, 0.015, 0.015, 0.9, STEEL, 1, 0, 4); k.box(0, 1.72, -0.6, 0.05, 0.05, 0.05, LAMP_WARM, 3, -2.5);
    return k.build();
  },
  lhouse() {              // lighthouse on a stone base
    const k = new Kit(); k.cyl(0, 0, 0, 1.3, 1.1, 0.8, 0x9a958a, 2, 0, 10);
    for (let i = 0; i < 4; i++) k.cyl(0, 0.8 + i * 1.5, 0, 0.8 - i * 0.1, 0.7 - i * 0.1, 1.5, i % 2 ? 0xc9483a : 0xeeeae0, 2, 0, 10, 1, false);
    k.cyl(0, 6.8, 0, 0.62, 0.62, 0.12, DARK, 0, 0, 10); k.cyl(0, 6.92, 0, 0.34, 0.34, 0.6, 0xfff1c4, 3, 4.5, 8, 1, false); k.cyl(0, 7.52, 0, 0.5, 0.05, 0.42, 0x3a3d40, 0, 0, 8);
    return k.build();
  },
  // ---- hardened site, energy
  portal() {              // tunnel portal: concrete frame, wing walls, blast door (set into a slope, faces +z)
    const k = new Kit(); k.box(0, 0, 0, 5.4, 3.3, 1.6, CONC, 2); k.box(0, 3.3, 0.1, 5.8, 0.4, 1.9, CONC_D, 2);
    for (const x of [-1, 1]) k.box(x * 3.7, 0, 0.9, 2.2, 2.2, 0.4, CONC, 2, 0, x * -0.45, 0.85);
    k.box(0, 0, 0.78, 3.6, 2.7, 0.1, 0x2a2e31, 0); for (const x of [-0.92, 0.92]) k.box(x, 0, 0.84, 1.7, 2.55, 0.1, 0x59636a, 1);
    for (const y of [0.6, 1.3, 2.0]) k.box(0, y, 0.9, 3.5, 0.08, 0.03, 0xc7a52b, 0);
    k.box(0, 2.84, 0.86, 0.5, 0.14, 0.06, LAMP_COOL, 3, -3.4); k.box(0, 0, 3.2, 4.4, 0.05, 4.0, CONC_D, 6);
    return k.build();
  },
  vent() {                // armoured ventilation shaft
    const k = new Kit(); k.box(0, 0, 0, 1.2, 0.5, 1.2, CONC, 2); k.cyl(0, 0.5, 0, 0.36, 0.36, 0.9, 0x7d8286, 1, 0, 8); k.cyl(0, 1.4, 0, 0.6, 0.5, 0.2, 0x6a6f74, 0, 0, 8);
    return k.build();
  },
  pylon() {               // lattice transmission tower
    const k = new Kit(), H = 9.5, c = 0x9aa1a6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.quad([sx * 1.0, 0, sz * 1.0], [sx * 1.08, 0, sz * 1.0], [sx * 0.2, H, sz * 0.16], [sx * 0.14, H, sz * 0.16], c, 1); k.quad([sx * 0.14, H, sz * 0.16], [sx * 0.2, H, sz * 0.16], [sx * 1.08, 0, sz * 1.0], [sx * 1.0, 0, sz * 1.0], c, 1); k.quad([sx * 1.0, 0, sz * 1.0], [sx * 1.0, 0, sz * 1.08], [sx * 0.16, H, sz * 0.2], [sx * 0.16, H, sz * 0.14], c, 1); k.quad([sx * 0.16, H, sz * 0.14], [sx * 0.16, H, sz * 0.2], [sx * 1.0, 0, sz * 1.08], [sx * 1.0, 0, sz * 1.0], c, 1); }
    for (let i = 1; i < 6; i++) { const y = i * 1.5, w = 1.0 - (y / H) * 0.84; for (let s = 0; s < 4; s++) k.box(Math.sin(s * 1.5708) * w, y, Math.cos(s * 1.5708) * w, w * 2, 0.045, 0.045, c, 1, 0, s * 1.5708); }
    for (const y of [7.0, 8.6]) { k.box(0, y, 0, 0.1, 0.08, 5.0 - (y - 7) * 0.9, c, 1); for (const z of [-1, 1]) k.cyl(0, y - 0.3, z * (2.4 - (y - 7) * 0.45), 0.035, 0.035, 0.3, 0x6f8f8a, 3, 0, 4); }
    k.box(0, H, 0, 0.08, 0.08, 0.08, RED_L, 3, -3);
    return k.build();
  },
  hwire() {               // high-tension conductors: unit span along +x at pylon height
    const k = new Kit(), n = 6;
    for (const [y0, z] of [[6.25, -1.75], [6.25, 1.75], [7.65, -1.75], [7.65, 1.75], [9.1, -1.75], [9.1, 1.75]]) for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, s0 = -1.1 * 4 * t0 * (1 - t0), s1 = -1.1 * 4 * t1 * (1 - t1), w = 0.025;
      k.quad([t0, y0 + s0 + w, z], [t0, y0 + s0 - w, z], [t1, y0 + s1 - w, z], [t1, y0 + s1 + w, z], DARK, 1); k.quad([t1, y0 + s1 + w, z], [t1, y0 + s1 - w, z], [t0, y0 + s0 - w, z], [t0, y0 + s0 + w, z], DARK, 1);
      k.quad([t0, y0 + s0, z - w], [t0, y0 + s0, z + w], [t1, y0 + s1, z + w], [t1, y0 + s1, z - w], DARK, 1); }
    return k.build();
  },
  mast() {                // relay mast with dishes and a beacon
    const k = new Kit(); k.box(0, 0, 0, 1.0, 0.3, 1.0, CONC_D, 2);
    for (let s = 0; s < 3; s++) { const a = s * 2.094; k.quad([Math.cos(a) * 0.42, 0.3, Math.sin(a) * 0.42], [Math.cos(a) * 0.46, 0.3, Math.sin(a) * 0.46], [Math.cos(a) * 0.1, 7.6, Math.sin(a) * 0.1], [Math.cos(a) * 0.06, 7.6, Math.sin(a) * 0.06], 0xc94a3a, 1); k.quad([Math.cos(a) * 0.06, 7.6, Math.sin(a) * 0.06], [Math.cos(a) * 0.1, 7.6, Math.sin(a) * 0.1], [Math.cos(a) * 0.46, 0.3, Math.sin(a) * 0.46], [Math.cos(a) * 0.42, 0.3, Math.sin(a) * 0.42], 0xc94a3a, 1); }
    for (let i = 1; i < 7; i++) { const y = 0.3 + i * 1.04, w = 0.44 - (y / 7.6) * 0.34; for (let s = 0; s < 3; s++) { const a = s * 2.094 + 1.047; k.box(Math.cos(a) * w * 0.5, y, Math.sin(a) * w * 0.5, w * 1.7, 0.03, 0.03, i % 2 ? 0xe8e6df : 0xc94a3a, 1, 0, -a + 1.5708); } }
    k.cyl(0.2, 5.6, 0, 0.3, 0.3, 0.1, 0xe8e6df, 0, 0, 8, 0); k.cyl(-0.18, 4.6, 0.1, 0.24, 0.24, 0.08, 0xe8e6df, 0, 0, 8, 2);
    k.cyl(0, 7.6, 0, 0.02, 0.02, 0.9, STEEL, 1, 0, 4); k.box(0, 8.5, 0, 0.09, 0.09, 0.09, RED_L, 3, -3.2);
    k.box(0.8, 0, 0.4, 0.8, 0.7, 0.6, 0x8a8f86, 0);
    return k.build();
  },
  turbine() {             // wind turbine: the rotor (surf 11) spins around the hub
    const k = new Kit(), H = ROTOR_HUB; k.cyl(0, 0, 0, 0.3, 0.16, H, 0xe6e6e2, 0, 0, 8); k.box(0, H - 0.2, -0.1, 0.4, 0.4, 1.1, 0xdedfdc, 0); k.cyl(0, 0, 0, 0.5, 0.42, 0.25, CONC_D, 2, 0, 8);
    k.cyl(0, H, 0.5, 0.2, 0.05, 0.3, 0xdedfdc, 11, 0, 6, 2);
    for (let b = 0; b < 3; b++) { const a = b * 2.0944, c = Math.cos(a), s = Math.sin(a), P = (r, w) => [c * r - s * w, H + s * r + c * w, 0.52];
      k.quad(P(0.15, -0.14), P(4.2, -0.04), P(4.2, 0.05), P(0.15, 0.2), 0xf0f0ec, 11); k.quad(P(0.15, 0.2), P(4.2, 0.05), P(4.2, -0.04), P(0.15, -0.14), 0xf0f0ec, 11); }
    return k.build();
  },
  // ---- vegetation extras (not in the unit models)
  tuft(seed) {            // grass tuft: a fan of blades
    const k = new Kit(), r = rnd(seed), n = 7;
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + r(), d = 0.05 + r() * 0.14, h = 0.24 + r() * 0.3, w = 0.045 + r() * 0.03, lx = Math.cos(a), lz = Math.sin(a), bx = lx * d, bz = lz * d, tx = bx + lx * h * 0.55, tz = bz + lz * h * 0.55;
      const px = -lz * w, pz = lx * w, lo = [0.24, 0.3, 0.1], hi = [0.5, 0.56, 0.2], up = [lx * 0.5, 0.86, lz * 0.5];
      k._v([bx - px, 0, bz - pz], up, lo, 7, 0); k._v([bx + px, 0, bz + pz], up, lo, 7, 0); k._v([tx, h, tz], up, hi, 7, 0);
      k._v([bx + px, 0, bz + pz], up, lo, 7, 0); k._v([bx - px, 0, bz - pz], up, lo, 7, 0); k._v([tx, h, tz], up, hi, 7, 0); }
    return k.build();
  },
  reed(seed) {            // reed clump for canal banks and wadis
    const k = new Kit(), r = rnd(seed), n = 9;
    for (let i = 0; i < n; i++) { const a = r() * 6.2832, d = r() * 0.3, h = 0.7 + r() * 0.6, w = 0.03, lx = Math.cos(a), lz = Math.sin(a), bx = lx * d, bz = lz * d, tx = bx + lx * 0.16, tz = bz + lz * 0.16, px = -lz * w, pz = lx * w, lo = [0.2, 0.28, 0.08], hi = [0.46, 0.5, 0.2], up = [lx * 0.6, 0.8, lz * 0.6];
      k._v([bx - px, 0, bz - pz], up, lo, 7, 0); k._v([bx + px, 0, bz + pz], up, lo, 7, 0); k._v([tx, h, tz], up, hi, 7, 0);
      k._v([bx + px, 0, bz + pz], up, lo, 7, 0); k._v([bx - px, 0, bz - pz], up, lo, 7, 0); k._v([tx, h, tz], up, hi, 7, 0); }
    return k.build();
  },
  // ---- town and country buildings of the country map (scenery; generic, no real landmarks)
  block(seed) {           // apartment block: plaster walls, window rows, balconies, flat roof with tanks and solar collectors
    const k = new Kit(), r = rnd(seed), st = 2 + (seed % 4), W = 5.0, D = 3.8, H = st + 0.25;
    const walls = [0xd8d2c4, 0xcfc8b8, 0xdcd8cf, 0xc9c2b2, 0xd4cdbb, 0xbfbab0][seed % 6], trim = 0xa8a294;
    k.box(0, 0, 0, W, H, D, walls, 2); k.box(0, 0, 0, W + 0.06, 0.28, D + 0.06, trim, 2); k.box(0, H, 0, W + 0.12, 0.14, D + 0.12, 0xb9b3a5, 2);
    const win = (x, y, z, w, ry) => { const lit = r() < 0.3; k.push(x, y, z, ry); k.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0.5, 0], [-w / 2, 0.5, 0], lit ? 0xffd9a0 : 0x3b4650, 3, lit ? -1.6 : 0); k.pop(); };
    for (let q = 0; q < st; q++) {
      const y = 0.45 + q;
      for (let i = 0; i < 4; i++) { const x = -W / 2 + 0.65 + i * (W - 1.3) / 3; win(x, y, D / 2 + 0.006, 0.5, 0); win(x, y, -D / 2 - 0.006, 0.5, Math.PI); }
      for (let i = 0; i < 2; i++) { const z = -D / 2 + 0.9 + i * (D - 1.8); win(W / 2 + 0.006, y, z, 0.45, Math.PI / 2); win(-W / 2 - 0.006, y, z, 0.45, -Math.PI / 2); }
      if (q > 0) for (const x of [-W / 4, W / 4]) { k.box(x, y - 0.3, D / 2 + 0.28, 1.1, 0.07, 0.56, trim, 2); k.box(x, y - 0.23, D / 2 + 0.54, 1.1, 0.34, 0.04, 0xc4bdad, 2); }
    }
    k.box(-W / 4, 0, D / 2 + 0.01, 0.5, 0.8, 0.03, 0x4a4036, 8);
    k.box(W / 2 - 0.9, H + 0.14, -D / 2 + 0.8, 1.2, 0.7, 1.1, walls, 2);       // stair bulkhead, then tanks and collectors
    for (let i = 0; i < 2 + (seed % 2); i++) { const x = -W / 2 + 0.7 + i * 1.05, z = -0.5 + (i % 2) * 0.9; k.cyl(x, H + 0.3, z, 0.2, 0.2, 0.5, 0xe9e7e1, 0, 0, 6); k.box(x, H + 0.14, z, 0.3, 0.16, 0.3, STEEL, 1);
      k.quad([x - 0.4, H + 0.2, z + 0.75], [x + 0.4, H + 0.2, z + 0.75], [x + 0.4, H + 0.5, z + 0.35], [x - 0.4, H + 0.5, z + 0.35], 0x1c2733, 3); k.quad([x - 0.4, H + 0.5, z + 0.35], [x + 0.4, H + 0.5, z + 0.35], [x + 0.4, H + 0.2, z + 0.75], [x - 0.4, H + 0.2, z + 0.75], 0x6f7478, 1); }
    return k.build();
  },
  tower(seed) {           // taller seafront block: glazed bands, podium, service core on the roof
    const k = new Kit(), r = rnd(seed), st = 7 + (seed % 3) * 2, W = 3.6, H = st * 0.95, walls = [0xd9d6cf, 0xc8cdd0, 0xd3cbbb][seed % 3];
    k.box(0, 0, 0, W + 1.2, 0.9, W + 1.2, 0xb4afa3, 2); k.box(0, 0.9, 0, W, H, W, walls, 2);
    for (let q = 0; q < st; q++) for (let f = 0; f < 4; f++) { const lit = r() < 0.35, a = W / 2 - 0.25, z = W / 2 + 0.008; k.push(0, 1.15 + q * 0.95, 0, f * Math.PI / 2); k.quad([-a, 0, z], [a, 0, z], [a, 0.5, z], [-a, 0.5, z], lit ? 0xffe0b0 : 0x34424e, 3, lit ? -1.2 : 0); k.pop(); }
    k.box(0, 0.9 + H, 0, W + 0.1, 0.16, W + 0.1, 0xaaa69b, 2); k.box(0.5, 1.06 + H, -0.4, 1.4, 0.8, 1.3, walls, 2); k.cyl(-0.9, 1.06 + H, 0.8, 0.03, 0.03, 1.6, STEEL, 1, 0, 4); k.box(-0.9, 2.62 + H, 0.8, 0.09, 0.09, 0.09, RED_L, 3, -3);
    return k.build();
  },
  villa(seed) {           // small house with a tiled roof and a solar tank
    const k = new Kit(), W = 3.0, D = 2.6, walls = [0xe2dccd, 0xd9cfba, 0xe6e2d8, 0xd2c8b4][seed % 4], roofC = [0x9c4a34, 0x8e4633, 0xa3553a, 0x7d4a3c][seed % 4];
    k.box(0, 0, 0, W, 1.15, D, walls, 2); k.roof(0, 1.15, 0, W + 0.4, 0.75, D + 0.4, roofC, 2);
    for (const sg of [1, -1]) { k.push(0, 0, 0, sg > 0 ? Math.PI / 2 : -Math.PI / 2); for (const x of [-0.6, 0.6]) k.quad([x - 0.22, 0.45, W / 2 + 0.006], [x + 0.22, 0.45, W / 2 + 0.006], [x + 0.22, 0.9, W / 2 + 0.006], [x - 0.22, 0.9, W / 2 + 0.006], seed % 3 === 0 && x > 0 ? 0xffd9a0 : 0x3b4650, 3, seed % 3 === 0 && x > 0 ? -1.5 : 0); k.pop(); }
    k.box(0.5, 0, D / 2 + 0.01, 0.42, 0.8, 0.03, 0x54483a, 8); k.box(-0.6, 0, D / 2 + 0.5, 1.5, 0.06, 1.0, CONC, 2);
    k.cyl(-0.5, 1.62, 0.1, 0.13, 0.13, 0.5, 0xe9e7e1, 0, 0, 6, 0); k.quad([0.1, 1.38, 0.95], [0.9, 1.38, 0.95], [0.9, 1.7, 0.42], [0.1, 1.7, 0.42], 0x1c2733, 3);
    return k.build();
  },
  rail() {                // steel guardrail on posts (4 u along x)
    const k = new Kit(); for (let i = 0; i < 5; i++) k.box(-2 + i, 0, 0, 0.06, 0.34, 0.06, STEEL, 1); k.box(0, 0.2, 0.04, 4, 0.14, 0.03, 0xb9bdc0, 1);
    return k.build();
  },
  solar() {               // row of photovoltaic panels on a steel frame (4 u along x, faces +z)
    const k = new Kit(); for (const x of [-1.5, 0, 1.5]) { k.box(x, 0, -0.3, 0.05, 0.75, 0.05, STEEL, 1); k.box(x, 0, 0.35, 0.05, 0.3, 0.05, STEEL, 1); }
    k.quad([-1.95, 0.28, 0.5], [1.95, 0.28, 0.5], [1.95, 0.82, -0.45], [-1.95, 0.82, -0.45], 0x18222e, 3); k.quad([-1.95, 0.82, -0.45], [1.95, 0.82, -0.45], [1.95, 0.28, 0.5], [-1.95, 0.28, 0.5], 0x6f7478, 1);
    for (let i = 1; i < 4; i++) { const x = -1.95 + i * 0.975; k.quad([x - 0.012, 0.284, 0.5], [x + 0.012, 0.284, 0.5], [x + 0.012, 0.824, -0.45], [x - 0.012, 0.824, -0.45], 0x9aa2a8, 1); }
    return k.build();
  },
  fmark(seed) {           // airfield edge marker: a low striped board on two stakes, every other one with a blue taxi light
    const k = new Kit(); for (const x of [-0.42, 0.42]) k.cyl(x, 0, 0, 0.025, 0.025, 0.5, STEEL, 1, 0, 4);
    for (let i = 0; i < 4; i++) k.box(-0.375 + i * 0.25, 0.2, 0, 0.25, 0.3, 0.03, i % 2 ? 0xd6d3c8 : 0xb4472f, 0);
    if (seed % 2 === 0) { k.cyl(0.72, 0, 0.12, 0.028, 0.028, 0.2, STEEL, 1, 0, 4); k.box(0.72, 0.2, 0.12, 0.09, 0.08, 0.09, 0x4f7fd6, 3, -1.4); }
    return k.build();
  },
  sock() {                // windsock: a mast on a concrete foot, the striped sock hangs out along +x
    const k = new Kit(); k.box(0, 0, 0, 0.5, 0.08, 0.5, CONC, 2); k.cyl(0, 0, 0, 0.05, 0.035, 3.4, STEEL, 1, 0, 6); k.cyl(0.03, 3.3, 0, 0.26, 0.26, 0.03, STEEL, 1, 0, 8, 0, false);
    let r = 0.25, x = 0.06; for (let i = 0; i < 5; i++) { const r1 = r - 0.034; k.cyl(x, 3.3 - i * 0.04, 0, r, r1, 0.34, i % 2 ? 0xd6d3c8 : 0xc25c2c, 5, 0, 8, 0, false); x += 0.34; r = r1; }
    return k.build();
  },
  radome() {              // radar dome on a concrete plinth with a service hut
    const k = new Kit(), R = 1.35, ys = [-0.55, -0.1, 0.4, 0.85, 1.15, 1.33]; k.box(0, 0, 0, 2.2, 1.6, 2.2, CONC, 2, 0, 0, 0.92);
    for (let i = 0; i + 1 < ys.length; i++) k.cyl(0, 2.15 + ys[i], 0, Math.sqrt(R * R - ys[i] * ys[i]), Math.sqrt(Math.max(0.01, R * R - ys[i + 1] * ys[i + 1])), ys[i + 1] - ys[i], 0xe6e4dc, 0, 0, 10, 1, i === ys.length - 2);
    k.box(1.9, 0, 0.4, 1.4, 0.9, 1.1, 0xb8b4a8, 2); k.cyl(-1.3, 0, -1.2, 0.03, 0.03, 3.2, STEEL, 1, 0, 4); k.box(-1.3, 3.2, -1.2, 0.08, 0.08, 0.08, RED_L, 3, -3);
    return k.build();
  },
};

// hug: vertices follow the terrain; shadow: casts into the sun shadow map; v: geometry variants; wind: sways; tint: instance colour is free
export const PROP_META = {
  pole: { v: 3, shadow: 1 }, wire: { v: 1, span: 1, minTier: 0.4 }, lamp: { v: 1, shadow: 1 }, flood: { v: 1, shadow: 1 }, sign: { v: 4 }, board: { v: 4, shadow: 1 },
  car: { v: 6, shadow: 1, tint: 1 }, wreck: { v: 3, shadow: 1 }, crate: { v: 4, shadow: 1 }, barrel: { v: 4 }, sandbag: { v: 2, shadow: 1, hug: 1 }, tank: { v: 2, shadow: 1 }, wtower: { v: 1, shadow: 1 },
  wall: { v: 4, hug: 1, shadow: 1 }, fence: { v: 5, hug: 1 }, bfence: { v: 1, hug: 1, shadow: 1 }, border: { v: 1, hug: 1 }, bgate: { v: 1, shadow: 1 }, twall: { v: 1, hug: 1, shadow: 1 }, hesco: { v: 2, hug: 1, shadow: 1 }, guard: { v: 1, shadow: 1 },
  rubble: { v: 4, hug: 1 }, ruin: { v: 4, shadow: 1 }, ghouse: { v: 1, shadow: 1 }, shed: { v: 3, shadow: 1 }, umbrella: { v: 5 }, goal: { v: 1 }, playground: { v: 1, shadow: 1 }, hall: { v: 1, shadow: 1 }, vgate: { v: 1, shadow: 1 },
  pumpjack: { v: 3, shadow: 1 }, otank: { v: 2, shadow: 1 }, pipe: { v: 1, hug: 1, shadow: 1 }, flare: { v: 1, shadow: 1 },
  crane: { v: 2, shadow: 1 }, cont: { v: 6, shadow: 1 }, whouse: { v: 2, shadow: 1 }, boat: { v: 3, shadow: 1 }, lhouse: { v: 1, shadow: 1 },
  portal: { v: 1, shadow: 1 }, vent: { v: 1, shadow: 1 }, pylon: { v: 1, shadow: 1 }, hwire: { v: 1, span: 1, minTier: 0.4 }, mast: { v: 1, shadow: 1 }, turbine: { v: 1, shadow: 1 },
  tuft: { v: 4, wind: 1, minTier: 0.5 }, reed: { v: 3, wind: 1 },
  block: { v: 6, shadow: 1 }, tower: { v: 3, shadow: 1 }, villa: { v: 4, shadow: 1 }, rail: { v: 1, hug: 1 }, solar: { v: 1, shadow: 1 }, radome: { v: 1, shadow: 1 },
  fmark: { v: 2 }, sock: { v: 1, shadow: 1 },
};
export const PROP_NAMES = Object.keys(PROP_META);
