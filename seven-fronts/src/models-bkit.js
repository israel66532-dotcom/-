// Seven Fronts — models v2 building kit: slabs with joints and stains, walls with punched openings and reveals,
// roofs with depth, and the props that dress a base (blast walls, sandbags, tanks, masts, lamps, crates ...).
import { G, M, C, mix, sh, S, glow, rng, fbm3, V, fillet } from './models-core.js';

export const T = 0.2;                                   // slab top
const tintR = (R, m, a = 0.05) => sh(m, 1 + (R() - 0.5) * 2 * a);

// building materials derived from a faction palette
export function bpal(p) {
  const main = M(p.main, 0), dark = M(p.dark, 0), light = M(p.light, 0), acc = M(C(p.accent).map(v => v * (p.accent === 0x1e6bff ? 0.6 : p.accent === 0x7b3fe0 ? 0.55 : 1)), 0);   // full colour of the side
  return {
    main, dark, light, acc, mid: mix(main, dark, 0.35), deep: mix(main, dark, 0.7),
    conc: M(0xa7a393, 2), concD: M(0x86837a, 2), concL: M(0xc2bead, 2), plaster: M(mix(C(p.light), C(0xd8d2c0), 0.55), 12), plasterD: M(mix(C(p.light), C(0x9d9884), 0.6), 12),
    clad: M(mix(C(p.main), C(0x8d9086), 0.25), 0), cladD: M(mix(C(p.main), C(p.dark), 0.5), 0), cladL: M(mix(C(p.main), C(p.light), 0.6), 0),
    roof: M(0x5b5d57, 15), roofL: M(0x8b8c84, 15), gravel: M(0x77746a, 6), metalRoof: M(0x7d858a, 13), rustRoof: M(0x7a5238, 13),
    asphalt: M(0x48484a, 6), slab: M(0x8e8b80, 6), slabD: M(0x6f6d66, 6), earth: M(0x95866f, 20), lineW: M(0xd6d2c2, 0), lineY: M(0xc9a42e, 0),
    glass: M(0x1b2e39, 3), glassL: M(0x2a4656, 3), lit: glow(M(0xcfa468, 3), 0.5), dark0: M(0x0d0e0f, 0), shadow: M(0x1a1b1c, 2),
    steel: M(0x6d7175, 1), steelD: M(0x3d4043, 1), iron: M(0x2c2e30, 1), chrome: M(0xb9bcc0, 1), rust: M(0x7b4b2f, 16), alu: M(0x9aa0a4, 1),
    door: M(mix(C(p.accent), C(0x474d50), 0.8), 0), shutter: M(mix(C(p.main), C(0x7c8078), 0.5), 0), white: M(0xd9d6cb, 0), red: M(0xa83226, 0), yellow: M(0xc9a227, 0), black: M(0x161718, 0),
    sand: M(0xab9c74, 17), hesco: M(0x938a68, 17), canvas: M(mix(C(p.dark), C(0x6f6a50), 0.55), 5), tarp: M(mix(C(p.main), C(0x5c6046), 0.5), 5), net: M(mix(C(p.dark), C(0x5b6138), 0.5), 19),
    wood: M(0x80653f, 8), woodD: M(0x5d4a30, 8), rubber: M(0x1b1b1c, 4),
    lampW: glow(M(0xfff1cc, 3), 0.9), lampR: glow(M(0xff3b28, 3), 0.8), lampG: glow(M(0x58ff86, 3), 0.7), lampA: glow(M(0xffa41e, 3), 0.8), lampB: glow(M(0x6ab8ff, 3), 0.8),
    accG: glow(M(mix(C(p.accent), C(0x6b6a60), 0.15), 5), 0.1),
  };
}

// ───────────────────────────── ground slab ─────────────────────────────
// footprint W x D, top at T, foundation down to -1.5. o: { top, side, panel, gap, b, seed, joint }
export function slab(g, W, D, o = {}) {
  g.slabW = W; g.slabD = D; const top = o.top, side = o.side || M(0x8b887d, 2), b = o.b ?? 0.07, a = W / 2, c = D / 2, R = rng(o.seed ?? Math.round(W * 13 + D * 7));
  const ring = (y, i) => [[-a + i, y, -c + i], [a - i, y, -c + i], [a - i, y, c - i], [-a + i, y, c - i]];
  g.loft([ring(-1.5, 0), ring(T - b, 0), ring(T, b)], side, { caps: false, crease: 50 });
  const gap = o.gap ?? 0.05, ps = o.panel ?? 3, nx = Math.max(1, Math.round((W - 2 * b) / ps)), nz = Math.max(1, Math.round((D - 2 * b) / ps));
  const jm = o.joint || sh(top, 0.55), x0 = -a + b, z0 = -c + b, pw = (W - 2 * b) / nx, pd = (D - 2 * b) / nz, sd = R() * 50;
  if (gap) g.quad([x0, T - 0.006, z0], [x0, T - 0.006, -z0], [-x0, T - 0.006, -z0], [-x0, T - 0.006, z0], jm);
  const stain = o.stain ?? 0.26;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const xa = x0 + i * pw + (i ? gap / 2 : 0), xb = x0 + (i + 1) * pw - (i < nx - 1 ? gap / 2 : 0), za = z0 + j * pd + (j ? gap / 2 : 0), zb = z0 + (j + 1) * pd - (j < nz - 1 ? gap / 2 : 0);
    const m = tintR(R, top, o.var ?? 0.05), rows = [0, 0.5, 1].map(u => [0, 0.5, 1].map(v => [xa + (xb - xa) * u, T, za + (zb - za) * v]));
    g.surface(rows, m, { vm: (ii, jj) => { const q = rows[ii][jj]; return 1 - stain * Math.max(0, fbm3(q[0] * 0.42 + sd, 1.7, q[2] * 0.42) - 0.42) * 2.2; } });
  }
  return g;
}
// painted line / patch on the slab between two points (plan), width wd
export function stripe(g, x0, z0, x1, z1, wd, m, y = T + 0.006) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, px = -dz / l * wd / 2, pz = dx / l * wd / 2;
  return g.keep(() => g.quad([x0 - px, y, z0 - pz], [x0 + px, y, z0 + pz], [x1 + px, y, z1 + pz], [x1 - px, y, z1 - pz], m));
}
export function dashes(g, x0, z0, x1, z1, wd, m, n, duty = 0.55, y) {
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + duty) / n; stripe(g, x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b, wd, m, y); }
}

// ───────────────────────────── walls with openings ─────────────────────────────
// opening: { c: centre along the wall (0 = wall centre), v: sill height, w, h, t: 'win'|'door'|'roll'|'bay'|'vent'|'dark'|'glass', ... }
export const wins = (n, c0, c1, v, w, h, o = {}) => Array.from({ length: n }, (_, i) => ({ c: n === 1 ? (c0 + c1) / 2 : c0 + (c1 - c0) * i / (n - 1), v, w, h, ...(typeof o === 'function' ? o(i) : o) }));
function opening(g, P, q, wallMat, o, B) {
  const { u0, u1, v0, v1 } = q, t = q.t || 'win';
  const rd = q.rd ?? (t === 'bay' ? (q.depth ?? 1.6) : t === 'vent' ? 0.05 : o.rd ?? 0.14);
  const rev = q.rev || (t === 'bay' ? sh(wallMat, 0.42) : o.rev || sh(wallMat, 0.8));
  g.quad(P(u0, v0), P(u1, v0), P(u1, v0, -rd), P(u0, v0, -rd), t === 'bay' ? (q.floor || sh(wallMat, 0.5)) : rev);
  g.quad(P(u0, v1), P(u0, v1, -rd), P(u1, v1, -rd), P(u1, v1), rev);
  g.quad(P(u0, v0), P(u0, v0, -rd), P(u0, v1, -rd), P(u0, v1), rev);
  g.quad(P(u1, v0), P(u1, v1), P(u1, v1, -rd), P(u1, v0, -rd), rev);
  const back = (m, a = u0, b = u1, c = v0, d = v1, dn = -rd) => g.quad(P(a, c, dn), P(b, c, dn), P(b, d, dn), P(a, d, dn), m);
  const strips = (ma, mb, n, dn = -rd) => { for (let i = 0; i < n; i++) back(i % 2 ? mb : ma, u0, u1, v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n, dn); };
  const fr = q.fm || B.white, f = -rd + 0.012;
  if (t === 'win') {
    back(q.lit ? B.lit : q.m || B.glass);
    if (q.mull) { const um = (u0 + u1) / 2, fw = 0.035; g.keep(() => { back(fr, um - fw, um + fw, v0, v1, f); if (q.mull > 1) back(fr, u0, u1, v0 + (v1 - v0) * 0.6 - fw, v0 + (v1 - v0) * 0.6 + fw, f); }); }
    if (q.shade) back(q.shade, u0, u1, v1 - (v1 - v0) * 0.38, v1, f);
  } else if (t === 'door') {
    const dm = q.m || B.door;
    back(dm);
    g.keep(() => {
      if (q.dbl) back(sh(dm, 0.6), (u0 + u1) / 2 - 0.015, (u0 + u1) / 2 + 0.015, v0, v1, f);
      if (q.glass) back(B.glass, u0 + (u1 - u0) * 0.2, u1 - (u1 - u0) * 0.2, v0 + (v1 - v0) * 0.55, v1 - (v1 - v0) * 0.1, f);
      back(B.iron, u1 - 0.16, u1 - 0.1, v0 + 0.95, v0 + 1.1, f + 0.004);
    });
  } else if (t === 'roll') {
    const dm = q.m || B.shutter;
    strips(dm, sh(dm, 0.86), Math.max(3, Math.round((v1 - v0) / (q.rib ?? 0.3))));
    if (q.open) back(B.dark0, u0, u1, v0, v0 + (v1 - v0) * q.open, -rd - 0.02);
  } else if (t === 'bay') back(q.m || B.dark0);
  else if (t === 'vent') strips(q.m || B.steelD, sh(q.m || B.steelD, 0.5), Math.max(3, Math.round((v1 - v0) / 0.12)));
  else if (t === 'dark') back(q.m || B.dark0);
  else if (t === 'glass') {
    back(q.lit ? B.lit : q.m || B.glass);
    const nx = q.nx ?? Math.max(1, Math.round((u1 - u0) / 0.9)), ny = q.ny ?? Math.max(1, Math.round((v1 - v0) / 1.0)), fw = 0.035;
    g.keep(() => { for (let i = 1; i < nx; i++) { const u = u0 + (u1 - u0) * i / nx; back(fr, u - fw, u + fw, v0, v1, f); } for (let j = 1; j < ny; j++) { const v = v0 + (v1 - v0) * j / ny; back(fr, u0, u1, v - fw, v + fw, f); } });
  }
}
// wall starting at (ox, oz) running along (dx, dz) for length L; outward = right-hand side (dir x up)
export function wall(g, B, ox, oz, dx, dz, L, y0, H, mat, ops, o = {}) {
  const nx = -dz, nz = dx;
  const P = (u, v, dn = 0) => [ox + dx * u + nx * dn, y0 + v, oz + dz * u + nz * dn];
  const O = (ops || []).map(q => ({ ...q, u0: L / 2 + q.c - q.w / 2, u1: L / 2 + q.c + q.w / 2, v0: q.v ?? 0, v1: (q.v ?? 0) + q.h }));
  const bands = o.bands || [], us = [0, L], vs = [0, H];
  for (const q of O) { us.push(q.u0, q.u1); vs.push(q.v0, q.v1); }
  for (const b of bands) vs.push(b.v0, b.v1);
  const uniq = (a, mx) => a.filter(v => v >= -1e-6 && v <= mx + 1e-6).sort((p, q) => p - q).filter((v, i, s) => i === 0 || v - s[i - 1] > 1e-5);
  const U = uniq(us, L), Vv = uniq(vs, H);
  const matAt = v => { for (const b of bands) if (v > b.v0 && v < b.v1) return b.m; return mat; };
  for (let i = 0; i < U.length - 1; i++) {
    const ua = U[i], ub = U[i + 1], um = (ua + ub) / 2;
    let run = null;
    const flush = () => { if (run) { g.quad(P(ua, run[0]), P(ub, run[0]), P(ub, run[1]), P(ua, run[1]), run[2]); run = null; } };
    for (let j = 0; j < Vv.length - 1; j++) {
      const va = Vv[j], vb = Vv[j + 1], vm = (va + vb) / 2;
      if (O.some(q => um > q.u0 && um < q.u1 && vm > q.v0 && vm < q.v1)) { flush(); continue; }
      const m = matAt(vm);
      if (run && run[2] === m) run[1] = vb; else { flush(); run = [va, vb, m]; }
    }
    flush();
  }
  for (const q of O) opening(g, P, q, mat, o, B);
  return g;
}
// box mass with four facades: F (+Z), R (+X), B (-Z), L (-X) opening lists; chamfered corners; roof
// roof: { t: 'parapet', ph, pt, m, cop } | { t: 'slab', over, th, m } | { t: 'none' } (default parapet)
export function block(g, B, x, z, w, d, y0, h, mat, o = {}) {
  const cb = o.cb ?? 0.05, a = w / 2, b = d / 2, wo = { rd: o.rd, rev: o.rev, bands: o.bands };
  wall(g, B, x - a + cb, z + b, 1, 0, w - 2 * cb, y0, h, o.mF || mat, o.F, wo);
  wall(g, B, x + a, z + b - cb, 0, -1, d - 2 * cb, y0, h, o.mR || mat, o.R, wo);
  wall(g, B, x + a - cb, z - b, -1, 0, w - 2 * cb, y0, h, o.mB || mat, o.B, wo);
  wall(g, B, x - a, z - b + cb, 0, 1, d - 2 * cb, y0, h, o.mL || mat, o.L, wo);
  if (cb) {
    const cs = [[[x + a - cb, z + b], [x + a, z + b - cb], [0, 0, 1], [1, 0, 0]], [[x + a, z - b + cb], [x + a - cb, z - b], [1, 0, 0], [0, 0, -1]],
      [[x - a + cb, z - b], [x - a, z - b + cb], [0, 0, -1], [-1, 0, 0]], [[x - a, z + b - cb], [x - a + cb, z + b], [-1, 0, 0], [0, 0, 1]]];
    const vs = [0, h]; for (const bd of o.bands || []) vs.push(bd.v0, bd.v1);
    const Vv = vs.filter(v => v >= 0 && v <= h).sort((p, q) => p - q).filter((v, i, s) => i === 0 || v - s[i - 1] > 1e-5);
    for (const [p, q, n1, n2] of cs) for (let j = 0; j < Vv.length - 1; j++) {
      const va = y0 + Vv[j], vb = y0 + Vv[j + 1], vm = (Vv[j] + Vv[j + 1]) / 2;
      let m = mat; for (const bd of o.bands || []) if (vm > bd.v0 && vm < bd.v1) m = bd.m;
      g.quadN([p[0], va, p[1]], [q[0], va, q[1]], [q[0], vb, q[1]], [p[0], vb, p[1]], n1, n2, n2, n1, m);
    }
  }
  const rf = o.roof || { t: 'parapet' }, top = y0 + h;
  if (rf.t === 'parapet') {
    const ph = rf.ph ?? 0.35, pt = rf.pt ?? 0.16, yd = top - ph, rm = rf.m || B.roof, cop = rf.cop || sh(mat, 1.08), inn = sh(mat, 0.78);
    const xi = a - pt, zi = b - pt;
    g.quad([x - xi, yd, z - zi], [x - xi, yd, z + zi], [x + xi, yd, z + zi], [x + xi, yd, z - zi], rm);
    const o4 = [[x - a, z - b], [x - a, z + b], [x + a, z + b], [x + a, z - b]], i4 = [[x - xi, z - zi], [x - xi, z + zi], [x + xi, z + zi], [x + xi, z - zi]];
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      g.quad([o4[k][0], top, o4[k][1]], [o4[k1][0], top, o4[k1][1]], [i4[k1][0], top, i4[k1][1]], [i4[k][0], top, i4[k][1]], cop);
      g.quad([i4[k][0], top, i4[k][1]], [i4[k1][0], top, i4[k1][1]], [i4[k1][0], yd, i4[k1][1]], [i4[k][0], yd, i4[k][1]], inn);
    }
    return { top, deck: yd, x, z, w, d };
  }
  if (rf.t === 'slab') { const ov = rf.over ?? 0.2, th = rf.th ?? 0.14; g.box(x, top, z, w + ov * 2, th, d + ov * 2, rf.m || B.roof, { b: 0.035, ct: rf.ct }); return { top: top + th, deck: top + th, x, z, w, d }; }
  if (rf.t === 'flat') g.quad([x - a, top, z - b], [x - a, top, z + b], [x + a, top, z + b], [x + a, top, z - b], rf.m || B.roof);
  return { top, deck: top, x, z, w, d };
}
// pitched roof over a rectangle: ridge along 'x' or 'z'. o: { rise, over, th, m, courses, ridge }
export function gable(g, B, x, z, w, d, y, o = {}) {
  const ax = o.ax || 'x', rise = o.rise ?? 1, ov = o.over ?? 0.25, th = o.th ?? 0.1, m = o.m || B.rustRoof;
  const span = (ax === 'x' ? d : w) / 2, len = (ax === 'x' ? w : d) / 2 + (o.overEnd ?? ov), n = o.courses ?? 5;
  const sl = rise / span, e = span + ov, ye = y - sl * ov, R = rng(o.seed ?? 5);
  const put = fn => (ax === 'x' ? g.at([x, 0, z], fn) : g.at([x, 0, z], [0, -Math.PI / 2, 0], fn));
  put(() => {
    for (const s of [1, -1]) g.xf([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, s, 0], () => {
      // stepped courses from the eave up to the ridge (local: slope toward +z)
      for (let i = 0; i < n; i++) {
        const za = e - (e * i) / n, zb = e - (e * (i + 1)) / n, ya = ye + (y + rise - ye) * i / n, yb = ye + (y + rise - ye) * (i + 1) / n, st = o.step ?? 0.03;
        const mm = tintR(R, m, o.var ?? 0.07);
        g.quad([-len, ya + st, za], [len, ya + st, za], [len, yb, zb], [-len, yb, zb], mm);
        g.quad([-len, ya, za], [len, ya, za], [len, ya + st, za], [-len, ya + st, za], sh(mm, 0.7));
      }
      g.quad([-len, ye - th, e], [-len, ye, e], [-len, y + rise, 0], [-len, y + rise - th, 0], sh(m, 0.8));
      g.quad([len, ye, e], [len, ye - th, e], [len, y + rise - th, 0], [len, y + rise, 0], sh(m, 0.8));
      g.quad([len, ye - th, e], [-len, ye - th, e], [-len, y + rise - th, 0], [len, y + rise - th, 0], sh(m, 0.55));
      g.quad([-len, ye - th, e], [len, ye - th, e], [len, ye, e], [-len, ye, e], sh(m, 0.75));
    });
    if (o.ridge !== false) g.tube([-len - 0.02, y + rise + 0.03, 0], [len + 0.02, y + rise + 0.03, 0], 0.06, sh(m, 0.85), { n: 5 });
    // gable end walls
    if (o.wall) for (const s of [1, -1]) { const X = s * ((ax === 'x' ? w : d) / 2); g.tri([X, y, s * span], [X, y, -s * span], [X, y + rise, 0], o.wall); }
  });
  return g;
}

// ───────────────────────────── props ─────────────────────────────
export function acUnit(g, B, x, y, z, ry = 0, s = 1) {
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0.06 * s, 0, 0.95 * s, 0.6 * s, 0.6 * s, B.alu, { b: 0.03 * s });
    g.sym(() => g.box(0.36 * s, 0, 0, 0.08 * s, 0.06 * s, 0.5 * s, B.steelD));
    g.ring(0, 0.662 * s, 0, 0.06 * s, 0.22 * s, B.dark0, 8);
    g.at([0, 0.14 * s, 0.302 * s], () => g.cells(0, 0, 0, 0.8 * s, 0.42 * s, 1, 5, B.steelD, { gap: 0, gapy: 0.45 }));
  });
}
export function vent(g, B, x, y, z, r = 0.16, h = 0.4) {
  return g.lathe([[r * 0.6, 0], [r * 0.6, h * 0.6], [r, h * 0.64], [r, h * 0.82], [r * 0.5, h], [0, h]], B.alu, { at: [x, y, z], n: 8, cs: [B.alu, B.steelD, B.alu, B.alu, B.alu] });
}
export function pipeRun(g, pts, r, m, o = {}) { return g.pipe(fillet(pts, o.rad ?? r * 2.2, 2), r, m, { n: o.n || 6, caps: o.caps }); }
// vertical tank with a domed top; o: { legs, ladder, band }
export function tank(g, B, x, y, z, r, h, m, o = {}) {
  const lg = o.legs ?? 0, n = o.n || 12;
  if (lg) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.tube([x + Math.cos(a) * r * 0.8, y, z + Math.sin(a) * r * 0.8], [x + Math.cos(a) * r * 0.8, y + lg + 0.1, z + Math.sin(a) * r * 0.8], 0.05, B.steelD, { n: 4, caps: false }); }
  g.lathe([[0, lg], [r * 0.96, lg], [r, lg + 0.06], [r, lg + h * 0.84], [r * 0.86, lg + h * 0.94], [r * 0.45, lg + h], [0, lg + h]], m, { at: [x, y, z], n });
  if (o.band) g.keep(() => g.lathe([[r * 1.012, lg + h * 0.5], [r * 1.012, lg + h * 0.62]], o.band, { at: [x, y, z], n }));
  g.lathe([[0.09, 0], [0.09, 0.07], [0, 0.07]], B.steelD, { at: [x, y + lg + h, z], n: 6 });
  if (o.ladder) g.thin(() => { const a = o.ladder, lx = x + Math.cos(a) * (r + 0.05), lz = z + Math.sin(a) * (r + 0.05), tx = -Math.sin(a) * 0.14, tz = Math.cos(a) * 0.14; g.tube([lx + tx, y, lz + tz], [lx + tx, y + lg + h * 0.9, lz + tz], 0.02, B.steelD, { n: 4, caps: false }); g.tube([lx - tx, y, lz - tz], [lx - tx, y + lg + h * 0.9, lz - tz], 0.02, B.steelD, { n: 4, caps: false }); });
  return g;
}
// horizontal tank on saddles along local Z
export function hTank(g, B, x, y, z, ry, r, L, m, o = {}) {
  return g.at([x, y, z], [0, ry, 0], () => {
    g.lathe([[0, -L / 2], [r * 0.55, -L / 2 + 0.03], [r * 0.9, -L / 2 + r * 0.3], [r, -L / 2 + r * 0.6], [r, L / 2 - r * 0.6], [r * 0.9, L / 2 - r * 0.3], [r * 0.55, L / 2 - 0.03], [0, L / 2]], m, { at: [0, r + 0.22, 0], ax: 'z', n: o.n || 12 });
    for (const s of [-1, 1]) g.box(0, 0, s * L * 0.28, r * 1.5, r * 0.6 + 0.22, 0.16, B.concD, { b: 0.02 });
    if (o.band) g.keep(() => g.lathe([[r * 1.01, -0.12], [r * 1.01, 0.12]], o.band, { at: [0, r + 0.22, 0], ax: 'z', n: o.n || 12 }));
    g.lathe([[0.1, 0], [0.1, 0.1], [0, 0.1]], B.steelD, { at: [0, r * 2 + 0.2, L * 0.2], n: 6 });
  });
}
// parabolic dish on a pedestal, pointing along yaw/pitch
export function dish(g, B, x, y, z, r, yaw = 0, pitch = 0.6, o = {}) {
  const m = o.m || B.white;
  g.tube([x, y, z], [x, y + r * 0.9, z], r * 0.12, B.steelD, { n: 6 });
  return g.at([x, y + r * 0.95, z], [-pitch, yaw, 0], () => {
    g.lathe([[0, 0], [r * 0.3, 0.02 * r], [r * 0.62, 0.1 * r], [r * 0.86, 0.2 * r], [r, 0.3 * r], [r * 0.98, 0.32 * r], [r * 0.6, 0.13 * r], [r * 0.28, 0.05 * r], [0, 0.03 * r]], m, { ax: 'z', n: o.n || 10, cs: [sh(m, 0.8), sh(m, 0.8), sh(m, 0.8), sh(m, 0.8), m, m, m, m], crease: 60 });
    g.thin(() => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.tube([Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0.14 * r], [0, 0, r * 0.62], 0.018, B.steelD, { n: 3, caps: false }); } });
    g.box(0, -0.05, r * 0.6, 0.1, 0.1, 0.12, B.steelD);
  });
}
// lattice mast (square), antennas and a red light on top
export function mast(g, B, x, y, z, h, o = {}) {
  const w = o.w ?? 0.34, wt = o.wt ?? w * 0.45, n = Math.max(2, Math.round(h / 1.1)), m = o.m || B.steel;
  g.thin(() => {
    const leg = (sx, sz, t) => { const k = (w + (wt - w) * t) / 2; return [x + sx * k, y + h * t, z + sz * k]; };
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) g.tube(leg(sx, sz, 0), leg(sx, sz, 1), 0.03, m, { n: 4, caps: false });
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      const a = cs[k], b = cs[(k + 1) % 4], t0 = i / n, t1 = (i + 1) / n;
      g.tube(leg(a[0], a[1], t0), leg(b[0], b[1], t1), 0.018, m, { n: 3, caps: false });
      if (i) g.tube(leg(a[0], a[1], t0), leg(b[0], b[1], t0), 0.016, m, { n: 3, caps: false });
    }
    if (o.whip !== false) g.tube([x, y + h, z], [x, y + h + (o.whip ?? 1.4), z], 0.022, B.iron, { n: 4, r2: 0.012 });
  });
  g.box(x, y + h - 0.02, z, wt + 0.08, 0.05, wt + 0.08, B.steelD);
  if (o.light !== false) g.lathe([[0.05, 0], [0.05, 0.09], [0, 0.11]], B.lampR, { at: [x + wt / 2, y + h + 0.03, z + wt / 2], n: 5 });
  if (o.panels) for (let i = 0; i < o.panels; i++) { const a = i * 2 * Math.PI / o.panels + 0.4; g.at([x + Math.cos(a) * (wt / 2 + 0.1), y + h - 0.75, z + Math.sin(a) * (wt / 2 + 0.1)], [0, Math.PI / 2 - a, 0], () => g.box(0, 0, 0, 0.16, 0.6, 0.07, B.white)); }
  if (o.drum) g.at([x, y + h * 0.72, z + w * 0.4], () => g.lathe([[0, 0], [0.24, 0], [0.24, 0.12], [0, 0.16]], B.white, { ax: 'z', n: 8 }));
  return g;
}
// pole lamp with an arm; glow head
export function lampPost(g, B, x, y, z, h, ry = 0, o = {}) {
  g.tube([x, y, z], [x, y + h, z], 0.045, B.steelD, { n: 5, r2: 0.035 });
  return g.at([x, y + h, z], [0, ry, 0], () => {
    g.thin(() => g.tube([0, -0.05, 0], [0, 0.04, 0.55], 0.028, B.steelD, { n: 4 }));
    g.box(0, 0.0, 0.6, 0.16, 0.06, 0.3, B.steelD);
    g.keep(() => g.quad([-0.06, -0.002, 0.48], [0.06, -0.002, 0.48], [0.06, -0.002, 0.72], [-0.06, -0.002, 0.72], o.m || B.lampW));
  });
}
// flood light on a bracket (wall or mast), aimed by yaw / pitch
export function flood(g, B, x, y, z, yaw = 0, pitch = 0.5, s = 1) {
  return g.at([x, y, z], [pitch, yaw, 0], () => { g.box(0, -0.09 * s, 0, 0.26 * s, 0.18 * s, 0.12 * s, B.steelD); g.keep(() => g.quad([-0.11 * s, -0.07 * s, 0.062 * s], [0.11 * s, -0.07 * s, 0.062 * s], [0.11 * s, 0.07 * s, 0.062 * s], [-0.11 * s, 0.07 * s, 0.062 * s], B.lampW)); });
}
// row of precast concrete blast walls (inverted T), n segments along local X
export function tWalls(g, B, x, z, ry, n, o = {}) {
  const h = o.h ?? 2.4, sw = o.sw ?? 1.0, R = rng(o.seed ?? 3), m = o.m || B.conc;
  return g.at([x, T, z], [0, ry, 0], () => {
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * sw, mm = tintR(R, m, 0.07), hh = h + (o.jit ? (R() - 0.5) * o.jit : 0);
      g.prof([[-0.34, 0], [0.34, 0], [0.34, 0.14], [0.12, 0.34], [0.09, hh], [-0.09, hh], [-0.12, 0.34], [-0.34, 0.14]], cx - sw / 2 + 0.015, cx + sw / 2 - 0.015, mm, { b: 0.02, n0: false, crease: 30 });
      if (o.hook !== false) g.box(cx, hh, 0, 0.1, 0.05, 0.04, B.iron);
    }
  });
}
// earth-filled gabion barriers: n cells along local X
export function hesco(g, B, x, z, ry, n, o = {}) {
  const h = o.h ?? 1.3, cw = o.cw ?? 1.1, d = o.d ?? 1.0, R = rng(o.seed ?? 4), y = o.y ?? T;
  return g.at([x, y, z], [0, ry, 0], () => {
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * cw, m = tintR(R, o.m || B.hesco, 0.06);
      g.box(cx, 0, 0, cw - 0.03, h, d, m, { b: 0.05, nb: true, ct: B.earth });
      g.blob(cx, h - 0.02, 0, cw * 0.42, 0.12, d * 0.42, tintR(R, B.earth, 0.08), { lv: 0, crease: 80 });
      g.keep(() => { const wm = sh(m, 0.62); for (const s of [-1, 1]) for (const e of [-1, 1]) g.quad([cx + s * (cw / 2 - 0.05) - 0.018, 0.02, e * (d / 2 + 0.004)], [cx + s * (cw / 2 - 0.05) + 0.018, 0.02, e * (d / 2 + 0.004)], [cx + s * (cw / 2 - 0.05) + 0.018, h - 0.04, e * (d / 2 + 0.004)], [cx + s * (cw / 2 - 0.05) - 0.018, h - 0.04, e * (d / 2 + 0.004)], wm);
        for (const e of [-1, 1]) g.quad([cx - cw / 2 + 0.04, h * 0.5 - 0.015, e * (d / 2 + 0.004)], [cx + cw / 2 - 0.04, h * 0.5 - 0.015, e * (d / 2 + 0.004)], [cx + cw / 2 - 0.04, h * 0.5 + 0.015, e * (d / 2 + 0.004)], [cx - cw / 2 + 0.04, h * 0.5 + 0.015, e * (d / 2 + 0.004)], wm); });
    }
  });
}
// stacked sandbags: `len` along local X, `rows` high; o.curve bends the wall (radians over its length)
export function sandbags(g, B, x, y, z, ry, len, rows, o = {}) {
  const bw = o.bw ?? 0.52, bh = o.bh ?? 0.2, bd = o.bd ?? 0.3, R = rng(o.seed ?? 9), n = Math.max(1, Math.round(len / bw)), cv = o.curve || 0, m = o.m || B.sand;
  return g.at([x, y, z], [0, ry, 0], () => {
    for (let r = 0; r < rows; r++) {
      const cnt = n - (r % 2 ? 1 : 0) - (o.taper ? Math.floor(r / 2) : 0);
      for (let i = 0; i < cnt; i++) {
        const u = (i - (cnt - 1) / 2) * bw, a = cv * u / (len || 1);
        const px = cv ? Math.sin(a) * len / cv : u, pz = cv ? (1 - Math.cos(a)) * len / cv : 0;
        g.at([px + (R() - 0.5) * 0.03, bh * (r + 0.5), pz + (R() - 0.5) * 0.04], [0, -a + (R() - 0.5) * 0.16, 0], () => g.blob(0, 0, 0, bw * 0.56, bh * 0.62, bd * 0.6, tintR(R, m, 0.09), { lv: 0, crease: 80 }));
      }
    }
  });
}
export function crate(g, B, x, y, z, w, h, d, ry = 0, m) {
  const mm = m || B.wood;
  return g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, w, h, d, mm, { b: 0.02 }); g.box(0, h * 0.2, 0, w + 0.03, h * 0.12, d + 0.03, sh(mm, 0.75), { b: 0 }); g.box(0, h * 0.7, 0, w + 0.03, h * 0.12, d + 0.03, sh(mm, 0.75), { b: 0 }); });
}
export function drum(g, B, x, y, z, m, o = {}) {
  const r = o.r ?? 0.29, h = o.h ?? 0.88, mm = m || B.steelD;
  if (o.lying) return g.at([x, y + r, z], [0, o.ry || 0, 0], () => g.lathe([[0, -h / 2], [r, -h / 2], [r, -h * 0.17], [r * 1.05, -h * 0.15], [r, -h * 0.13], [r, h * 0.13], [r * 1.05, h * 0.15], [r, h * 0.17], [r, h / 2], [0, h / 2]], mm, { ax: 'z', n: 8 }));
  return g.lathe([[r, 0], [r, h * 0.33], [r * 1.05, h * 0.35], [r, h * 0.37], [r, h * 0.63], [r * 1.05, h * 0.65], [r, h * 0.67], [r, h], [r * 0.92, h - 0.02], [0, h - 0.02]], mm, { at: [x, y, z], n: 8, cs: [mm, mm, mm, mm, mm, mm, mm, sh(mm, 1.1), sh(mm, 0.8)] });
}
export function pallet(g, B, x, y, z, ry = 0, o = {}) {
  return g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0.1, 0, 1.2, 0.035, 1.0, B.wood, { b: 0 }); for (const s of [-0.5, 0, 0.5]) g.box(s, 0, 0, 0.12, 0.1, 1.0, B.woodD, { b: 0, nb: true }); if (o.load) o.load(0.135); });
}
// shipping container along local Z; o.L length, o.open
export function container(g, B, x, y, z, ry, m, o = {}) {
  const L = o.L ?? 4.4, w = o.w ?? 1.9, h = o.h ?? 2.0, R = rng(o.seed ?? 6);
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0, 0, w, h, L, m, { b: 0.04 });
    const n = Math.round(L / 0.3), rib = sh(m, 0.84);
    g.keep(() => {
      for (const s of [-1, 1]) g.at([s * (w / 2 + 0.006), 0.12, 0], [0, s * Math.PI / 2, 0], () => g.cells(0, 0, 0, L - 0.3, h - 0.26, n, 1, rib, { gap: 0.5, gapy: 0 }));
      g.at([0, 0.12, -L / 2 - 0.006], [0, Math.PI, 0], () => g.cells(0, 0, 0, w - 0.3, h - 0.26, 6, 1, rib, { gap: 0.5, gapy: 0 }));
      g.at([0, h + 0.006, 0], [-Math.PI / 2, 0, 0], () => g.cells(0, -(L - 0.3) / 2, 0, w - 0.3, L - 0.3, 1, n, rib, { gap: 0, gapy: 0.5 }));
    });
    // doors with lock rods
    g.box(0, 0.1, L / 2 + 0.012, 0.03, h - 0.2, 0.012, sh(m, 0.6), { b: 0 });
    g.thin(() => { for (const dx of [-0.6, -0.24, 0.24, 0.6]) g.tube([dx, 0.12, L / 2 + 0.03], [dx, h - 0.12, L / 2 + 0.03], 0.018, B.steel, { n: 3, caps: false }); });
    for (const dx of [-0.6, -0.24, 0.24, 0.6]) g.box(dx, h * 0.42, L / 2 + 0.03, 0.12, 0.05, 0.03, B.steelD);
    void R;
  });
}
// camouflage net slung between four corner poles; p = [[x,z] x4] in order, h pole height.
// Edges are pulled in and sag between the poles, the cloth is blotched in three tones; o.mid adds a centre pole.
export function camoNet(g, B, p, y, h, o = {}) {
  const n = o.n ?? 6, R = rng(o.seed ?? 12), sd = R() * 30, m = o.m || B.net, sag = o.sag ?? 0.35, sc = o.scallop ?? 0.14;
  const hs = p.map(() => h * (0.93 + R() * 0.14)), s19 = m.s;
  const tones = [m, sh(m, 0.7), M(mix(m.c, C(0x6a5a3e), 0.6), s19), M(mix(m.c, C(0x8d8a62), 0.55), s19)];
  const cxm = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, czm = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const row = [], u = i / n;
    for (let j = 0; j <= n; j++) {
      const v = j / n, wu = Math.pow(Math.abs(u * 2 - 1), 2.5), wv = Math.pow(Math.abs(v * 2 - 1), 2.5);
      const uu = u + sc * Math.sin(Math.PI * v) * wu * (u < 0.5 ? 1 : -1), vv = v + sc * Math.sin(Math.PI * u) * wv * (v < 0.5 ? 1 : -1);
      const ax = p[0][0] + (p[1][0] - p[0][0]) * vv, az = p[0][1] + (p[1][1] - p[0][1]) * vv, bx = p[3][0] + (p[2][0] - p[3][0]) * vv, bz = p[3][1] + (p[2][1] - p[3][1]) * vv;
      const h0 = hs[0] + (hs[1] - hs[0]) * vv, h1 = hs[3] + (hs[2] - hs[3]) * vv, H = h0 + (h1 - h0) * uu;
      const e = Math.min(u, 1 - u, v, 1 - v);
      const dip = sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (o.mid ? -0.7 : 1) + sag * 0.6 * (Math.sin(Math.PI * v) * wu + Math.sin(Math.PI * u) * wv)
        + (fbm3(u * 3.3 + sd, v * 3.3, 1.3) - 0.5) * 0.26 * Math.min(1, e * 6);
      row.push([ax + (bx - ax) * uu, y + H - dip, az + (bz - az) * uu]);
    }
    rows.push(row);
  }
  const cf = (i, j) => { const k = fbm3(i * 0.85 + sd, j * 0.85, 4.4), k2 = fbm3(i * 0.85 + 7.7, j * 0.85 + sd, 9.1); return k > 0.57 ? tones[2] : k2 > 0.58 ? tones[3] : k < 0.41 ? tones[1] : tones[0]; };
  g.thin(() => { g.surface(rows, m, { cf, crease: 80 }); g.surface(rows, sh(m, 0.55), { flip: true, crease: 80 }); });
  p.forEach((q, k) => {
    g.tube([q[0], y, q[1]], [q[0], y + hs[k] + 0.06, q[1]], 0.035, B.woodD, { n: 4 });
    if (o.guys !== false) { const dx = q[0] - cxm, dz = q[1] - czm, l = Math.hypot(dx, dz) || 1, r = o.guy ?? 0.45; g.thin(() => g.tube([q[0], y + hs[k], q[1]], [q[0] + dx / l * r, y, q[1] + dz / l * r], 0.008, B.iron, { n: 3, caps: false })); }
  });
  if (o.mid) g.tube([cxm, y, czm], [cxm, y + h + sag * 0.62, czm], 0.04, B.woodD, { n: 4 });
  return g;
}
export function stairs(g, B, x, y, z, ry, w, n, rise, run, m) {
  return g.at([x, y, z], [0, ry, 0], () => { for (let i = 0; i < n; i++) g.box(0, 0, (n - 1 - i) * run + run / 2 - 0.001 * i, w, rise * (i + 1), run, m || B.conc, { b: 0, nb: true }); });
}
// handrail along a polyline (posts at the points)
export function rail(g, B, pts, h = 0.95, m) {
  const mm = m || B.steelD;
  return g.thin(() => { for (const q of pts) g.tube(q, [q[0], q[1] + h, q[2]], 0.022, mm, { n: 4, caps: false }); for (const k of [1, 0.5]) g.pipe(pts.map(q => [q[0], q[1] + h * k, q[2]]), 0.02, mm, { n: 4, caps: false }); });
}
/** the building being put together: its flag bears the mark of its trade */
export const NOW = { mark: null };
// flag on a pole, waving toward local +X
// cloth that the wind moves: the same colour with the surface number of a flag (31) or of the mark sewn on it (30)
const cloth = (m, s = 31) => { const q = typeof m === 'object' && m.c ? m : M(m, 5); return { ...q, s }; };
export function flag(g, B, x, y, z, h, m, o = {}) {
  g.hasFlag = true; if (NOW.mark && o.mark === undefined) o = { ...o, mark: NOW.mark, w: (o.w ?? 1.7) * 1.25, h: (o.h ?? 1.05) * 1.35 }; const fw = o.w ?? 1.7, fh = o.h ?? 1.05, ry = o.ry ?? 0.5; m = cloth(m); const white = cloth(B.white || M(0xe8e6de, 0), 30);
  (g.flags3 ||= []).push([x, y + h - 0.06, z, ry, fw, fh]);      // where it hangs: models-bext.js writes it into the vertices, the material moves them (surfaces 30, 31)
  g.tube([x, y, z], [x, y + h, z], 0.035, B.alu, { n: 5, r2: 0.025 });
  g.sph(x, y + h + 0.03, z, 0.05, 0.05, 0.05, B.chrome, { n: 5, m: 3 });
  const rows = [];
  for (let i = 0; i <= 4; i++) { const u = i / 4; rows.push([[u * fw, h - 0.06 - u * 0.05, Math.sin(u * 5.5) * 0.09 * u + 0.03 * u], [u * fw, h - 0.06 - fh - u * 0.09, Math.sin(u * 5.5 + 0.6) * 0.1 * u]]); }
  return g.at([x, y, z], [0, ry, 0], () => g.thin(() => g.keep(() => { g.surface(rows, m, { cf: o.cf, crease: 80 }); g.surface(rows, m, { cf: o.cf, flip: true, crease: 80 });
    const S = o.mark; if (S) for (const s of [-1, 1]) for (const p of S) { const k = fh * 0.4, q = p.map(([a, b]) => { const x = fw / 2 + a * k * s, u = x / fw; return [x, h - 0.06 - fh / 2 - u * 0.07 + b * k, Math.sin(u * 5.5 + 0.3) * 0.095 * u + 0.015 * u + s * 0.035]; }); for (let i = 1; i + 1 < q.length; i++) { g.quad(q[0], q[i], q[i + 1], q[i + 1], white); g.quad(q[i + 1], q[i], q[0], q[0], white); } }
    if (o.crest && !S) for (let i = 0; i < 7; i++) {      // our crest: seven darts pointing outwards
      const a = i / 7 * Math.PI * 2 + Math.PI / 2, r = fh * 0.4, at = (d, w) => { const x = fw / 2 + Math.cos(a) * d - Math.sin(a) * w, u = x / fw, v = Math.sin(a) * d + Math.cos(a) * w; return [x, h - 0.06 - fh / 2 - u * 0.07 + v, Math.sin(u * 5.5 + 0.3) * 0.095 * u + 0.015 * u]; };
      for (const s of [-1, 1]) { const z = p => [p[0], p[1], p[2] + s * 0.03], P = [z(at(r * 0.18, 0)), z(at(r * 0.72, 0.055 * fh)), z(at(r, 0)), z(at(r * 0.72, -0.055 * fh))]; g.quad(...(s > 0 ? P.reverse() : P), white); }
    } })));
}
// tilted solar array: nx x nz panels facing local +Z slope
export function solar(g, B, x, y, z, ry, nx, nz, o = {}) {
  const pw = o.pw ?? 1.0, pd = o.pd ?? 1.6, tilt = o.tilt ?? 0.42, w = nx * pw, d = nz * pd;
  return g.at([x, y, z], [0, ry, 0], () => {
    const yb = 0.25, yt = yb + Math.sin(tilt) * d, zt = -Math.cos(tilt) * d;
    g.thin(() => { for (const s of [-1, 1]) { g.tube([s * w * 0.4, 0, -0.1], [s * w * 0.4, yb, -0.1], 0.03, B.steelD, { n: 4, caps: false }); g.tube([s * w * 0.4, 0, zt + 0.1], [s * w * 0.4, yt - 0.04, zt + 0.1], 0.03, B.steelD, { n: 4, caps: false }); } });
    g.at([0, yb, 0], [-(Math.PI / 2 - tilt), 0, 0], () => {
      g.quad([-w / 2, 0, -0.03], [w / 2, 0, -0.03], [w / 2, d, -0.03], [-w / 2, d, -0.03], B.alu);
      g.quad([-w / 2, d, -0.03], [w / 2, d, -0.03], [w / 2, 0, -0.03], [-w / 2, 0, -0.03], B.steelD);
      g.keep(() => g.cells(0, 0, -0.022, w, d, nx, nz, M(0x15253f, 3), { gap: 0.07 }));
    });
  });
}
// white radome on a ring base
export function radome(g, B, x, y, z, r, o = {}) {
  g.lathe([[r * 0.72, 0], [r * 0.72, r * 0.25], [r * 0.6, r * 0.3]], B.concD, { at: [x, y, z], n: 10 });
  return g.sph(x, y + r * 1.0, z, r, r, r, o.m || M(0xe9e7de, 0), { n: o.n || 14, m: 8, crease: o.crease ?? 80 });
}
export function generator(g, B, x, y, z, ry = 0, m) {
  const mm = m || B.cladD;
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0.12, 0, 1.0, 0.95, 1.9, mm, { b: 0.04 });
    g.sym(() => { g.box(0.42, 0, 0, 0.1, 0.12, 1.7, B.steelD, { nb: true }); g.at([0.502, 0.3, 0.3], [0, Math.PI / 2, 0], () => g.cells(0, 0, 0, 0.9, 0.55, 1, 5, B.dark0, { gap: 0, gapy: 0.45 })); });
    g.at([0, 0.3, 0.952], () => g.cells(0, 0, 0, 0.7, 0.6, 1, 6, B.dark0, { gap: 0, gapy: 0.45 }));
    g.pipe([[0.25, 1.05, -0.6], [0.25, 1.45, -0.6], [0.25, 1.5, -0.75]], 0.05, B.iron, { n: 5 });
    g.keep(() => g.box(0, 0.86, 0.955, 0.3, 0.12, 0.01, B.yellow));
  });
}
// low concrete traffic barrier, n segments along local X
export function jersey(g, B, x, z, ry, n, o = {}) {
  const R = rng(o.seed ?? 8), L = o.L ?? 1.6;
  return g.at([x, o.y ?? T, z], [0, ry, 0], () => { for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * (L + 0.04); g.prof([[-0.28, 0], [0.28, 0], [0.28, 0.12], [0.1, 0.4], [0.08, 0.8], [-0.08, 0.8], [-0.1, 0.4], [-0.28, 0.12]], cx - L / 2, cx + L / 2, tintR(R, o.m || B.conc, 0.06), { b: 0.02, crease: 30 }); if (o.stripe) g.keep(() => g.box(cx, 0.5, 0, L * 0.5, 0.16, 0.18, o.stripe, { b: 0 })); } });
}
export function bollards(g, B, pts, o = {}) { for (const [x, z] of pts) { g.tube([x, T, z], [x, T + 0.7, z], 0.07, o.m || B.yellow, { n: 6 }); g.keep(() => g.tube([x, T + 0.45, z], [x, T + 0.58, z], 0.073, B.black, { n: 6, caps: false })); } return g; }
// awning / canopy slab on two posts in front of a wall (local +Z out)
export function canopy(g, B, x, y, z, ry, w, d, m, o = {}) {
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0, d / 2, w, 0.1, d, m, { b: 0.03, r: [o.tilt ?? 0.06, 0, 0] });
    if (o.posts !== false) g.thin(() => g.sym(() => g.tube([w / 2 - 0.1, -(o.h ?? 2.2), d - 0.12], [w / 2 - 0.1, 0, d - 0.12], 0.04, B.steelD, { n: 4, caps: false })));
  });
}
