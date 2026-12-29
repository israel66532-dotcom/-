// Seven Fronts — models v2: wheeled vehicles (gun truck, rocket trucks, supply truck, wheeled howitzer, EW truck).
import { G, M, C, mix, sh, S, glow, rng, V, ell, sup, sec, rr, r6, chamf, spline, fillet } from './models-core.js';
import { pal, tint, tyre, cannon, mgun, antenna, hatch, scope, lamp, smokeBank, stowBox, jerry, roll, grille, grab } from './models-kit.js';

export const WVEH = {};
const DEG = Math.PI / 180;
const hexS = (s, b = 0.03) => chamf(r6(s[0], s[1], s[2], s[3], s[4], s[5], s[6]), b);

// ───────────────────────────── wheeled kit ─────────────────────────────
// frame rails, axles with differentials and leaf springs, tyres.
// o: { ax:[z..], x (wheel centre), R, w, dual:[axle index..], fy (frame top), fw (rail offset), z0, z1, c (rim colour), n }
export function running(g, P, o) {
  const R = o.R, w = o.w, x = o.x, ty = tyre(R, w, P, { n: o.n || 12, c: o.c || P.mid, rim: o.rim ?? 0.58 });
  const fy = o.fy ?? R + 0.2, fw = o.fw ?? 0.33, dx = o.dx ?? 0.1;
  g.sym(() => g.box(fw, fy - 0.17, (o.z0 + o.z1) / 2, 0.07, 0.17, o.z1 - o.z0, P.under, { b: 0 }));
  for (let z = o.z0 + 0.2; z < o.z1; z += 1.0) g.box(0, fy - 0.14, z, fw * 2, 0.1, 0.07, P.under, { b: 0 });
  o.ax.forEach((z, i) => {
    const dual = o.dual && o.dual.includes(i);
    g.sym(() => {
      g.put(ty, [x, R, z]); if (dual) g.put(ty, [x - w * 1.05, R, z]);
      g.box(fw, R + 0.07, z, 0.06, 0.05, Math.min(R * 2.1, 0.9), P.iron, { b: 0 });
    });
    g.tube([-x + w * 0.4, R, z], [x - w * 0.4, R, z], 0.055, P.under, { n: 6, caps: false });
    g.sph(dx, R, z, 0.14, 0.15, 0.17, P.under, { n: 7, m: 4 });
  });
  g.thin(() => g.tube([dx, R + 0.03, o.ax[0]], [dx, R + 0.03, o.ax[o.ax.length - 1]], 0.032, P.iron, { n: 5, caps: false }));
  return { fy, ty };
}
// mudguard arch over a wheel centre (x, y, z): band of half width hw, radius r, from angle a0 to a1 (degrees, 0 = +Z, 90 = up)
function arch(g, x, y, z, r, hw, m, o = {}) {
  const a0 = (o.a0 ?? -12) * DEG, a1 = (o.a1 ?? 192) * DEG, n = o.n || 8, th = o.th ?? 0.03, mi = o.mi || sh(m, 0.45);
  const P = (i, rad, xx) => { const a = a0 + (a1 - a0) * i / n; return [xx, y + Math.sin(a) * rad, z + Math.cos(a) * rad]; };
  const N = i => { const a = a0 + (a1 - a0) * i / n; return [0, Math.sin(a), Math.cos(a)]; };
  for (let i = 0; i < n; i++) {
    const n0 = N(i), n1 = N(i + 1), m0 = V.mul(n0, -1), m1 = V.mul(n1, -1);
    g.quadN(P(i, r, x - hw), P(i, r, x + hw), P(i + 1, r, x + hw), P(i + 1, r, x - hw), n0, n0, n1, n1, m);
    g.quadN(P(i, r - th, x + hw), P(i, r - th, x - hw), P(i + 1, r - th, x - hw), P(i + 1, r - th, x + hw), m0, m0, m1, m1, mi);
    g.quad(P(i, r - th, x + hw), P(i + 1, r - th, x + hw), P(i + 1, r, x + hw), P(i, r, x + hw), m);
  }
  return g;
}
// dark wheel-well disc on a body side with a flared lip: xs(y) -> body side x at height y
function wheelWell(g, xs, y, z, r, m, o = {}) {
  const n = o.n || 9, a0 = (o.a0 ?? -8) * DEG, a1 = (o.a1 ?? 188) * DEG, pts = [], lip = [], dk = o.dk || M(0x0d0d0d, 0);
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, py = y + Math.sin(a) * r, pz = z + Math.cos(a) * r; pts.push([xs(py) + 0.004, py, pz]); lip.push([xs(py) + 0.012, py, pz]); }
  g.keep(() => g.cap(pts, dk));
  g.pipe(lip, o.lr ?? 0.028, m, { n: 5, caps: true });
  return g;
}
// glass (or panel) inset in the quad a,b,c,d (counter-clockwise seen from outside); u along a→b, v along a→d; o.n panes side by side
function pane(g, a, b, c, d, mat, o = {}) {
  const u0 = o.u0 ?? 0.08, u1 = o.u1 ?? 0.92, v0 = o.v0 ?? 0.12, v1 = o.v1 ?? 0.88, e = o.e ?? 0.008, n = o.n || 1, gap = o.gap ?? 0.04;
  const nm = V.norm(V.cross(V.sub(c, a), V.sub(d, b)));
  const Pt = (u, v) => V.add(V.lerp(V.lerp(a, b, u), V.lerp(d, c, u), v), V.mul(nm, e));
  for (let i = 0; i < n; i++) {
    const s = (u1 - u0 + gap) / n, ua = u0 + i * s, ub = ua + s - gap;
    g.quad(Pt(ua, v0), Pt(ub, v0), Pt(ub, v1), Pt(ua, v1), mat);
  }
  return g;
}
// half pipe strip (tube pack shells): angles in radians, counter-clockwise in the XY plane
function halfTube(g, cx, cy, r, z0, z1, a0, a1, k, mat) {
  for (let i = 0; i < k; i++) {
    const a = a0 + (a1 - a0) * i / k, b = a0 + (a1 - a0) * (i + 1) / k, na = [Math.cos(a), Math.sin(a), 0], nb = [Math.cos(b), Math.sin(b), 0];
    g.quadN([cx + na[0] * r, cy + na[1] * r, z0], [cx + nb[0] * r, cy + nb[1] * r, z0], [cx + nb[0] * r, cy + nb[1] * r, z1], [cx + na[0] * r, cy + na[1] * r, z1], na, nb, nb, na, mat);
  }
}
// tube bundle (nx × ny launch tubes along +Z from z = 0 to L, centred on x/y): corrugated shell + ringed tube mouths
export function tubePack(g, nx, ny, pitch, L, m, o = {}) {
  const r = pitch * 0.47, w = nx * pitch, h = ny * pitch, bore = o.bore || M(0x121212, 0), rim = o.rim || sh(m, 0.82), k = o.k || 3, rn = o.rn || 6;
  const cx = i => -w / 2 + pitch * (i + 0.5), cy = j => -h / 2 + pitch * (j + 0.5);
  for (let i = 0; i < nx; i++) {
    halfTube(g, cx(i), cy(ny - 1), r, 0, L, 0, Math.PI, k, m);
    halfTube(g, cx(i), cy(0), r, 0, L, Math.PI, 2 * Math.PI, k, sh(m, 0.8));
  }
  for (let j = 0; j < ny; j++) {
    halfTube(g, cx(nx - 1), cy(j), r, 0, L, -Math.PI / 2, Math.PI / 2, k, sh(m, 0.92));
    halfTube(g, cx(0), cy(j), r, 0, L, Math.PI / 2, Math.PI * 1.5, k, sh(m, 0.92));
  }
  g.keep(() => {
    g.quad([-w / 2, -h / 2, L - 0.01], [w / 2, -h / 2, L - 0.01], [w / 2, h / 2, L - 0.01], [-w / 2, h / 2, L - 0.01], bore);
    g.quad([w / 2, -h / 2, 0.01], [-w / 2, -h / 2, 0.01], [-w / 2, h / 2, 0.01], [w / 2, h / 2, 0.01], bore);
  });
  const ends = o.ends || [1, 1];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const X = cx(i), Y = cy(j), cap = o.caps && o.caps(i, j);
    for (let q = 0; q < rn; q++) {
      const a = q * 2 * Math.PI / rn, b = (q + 1) * 2 * Math.PI / rn, pa = [Math.cos(a), Math.sin(a)], pb = [Math.cos(b), Math.sin(b)], ri = cap ? 0 : r * 0.68;
      if (ends[1]) { if (cap) g.tri([X, Y, L], [X + pa[0] * r, Y + pa[1] * r, L], [X + pb[0] * r, Y + pb[1] * r, L], cap); else g.quad([X + pa[0] * ri, Y + pa[1] * ri, L], [X + pa[0] * r, Y + pa[1] * r, L], [X + pb[0] * r, Y + pb[1] * r, L], [X + pb[0] * ri, Y + pb[1] * ri, L], rim); }
      if (ends[0]) g.quad([X + pb[0] * r * 0.68, Y + pb[1] * r * 0.68, 0], [X + pb[0] * r, Y + pb[1] * r, 0], [X + pa[0] * r, Y + pa[1] * r, 0], [X + pa[0] * r * 0.68, Y + pa[1] * r * 0.68, 0], rim);
    }
  }
  return { w, h };
}
// side mirror on a stalk (inside sym)
function mirror(g, x, y, z, P, o = {}) {
  const h = o.h ?? 0.2;
  g.thin(() => g.pipe([[x, y, z], [x + 0.14, y + 0.02, z + 0.06], [x + 0.14, y + h * 0.5, z + 0.06]], 0.012, P.gun, { n: 4, caps: false }));
  g.box(x + 0.14, y - h * 0.3, z + 0.06, 0.035, h, 0.1, P.black, { b: 0 });
  return g;
}

// enemy paint
function epal(p) {
  const P = pal(p);
  P.body = M(mix(C(p.main), C(0x6f6a4d), 0.22), 0); P.bodyD = sh(P.body, 0.76); P.bodyL = sh(P.body, 1.13); P.sub = sh(mix(P.body, P.dark, 0.7), 0.6);
  P.rust = M(0x6b4630, 16); P.irl = M(0x1d0d0d, 3);
  return P;
}

// ═════════════════════════════ TECHNICAL — pickup with a twin heavy gun in the bed ═════════════════════════════
WVEH.technical = p => {
  const P = epal(p), g = new G(), t = new G(), R = rng(41);
  const body = M(mix(C(p.light), C(0xd9d4c4), 0.5), 0), bodyD = sh(body, 0.8), trim = M(0x2b2c2d, 0), bedM = M(0x3a3b39, 0);
  const RW = 0.36, WX = 0.8, ZF = 1.3, ZR = -1.2;
  const ty = tyre(RW, 0.25, P, { n: 12, c: M(0x8d8f8c, 1), rim: 0.6 });
  g.sym(() => { g.put(ty, [WX, RW, ZF]); g.put(ty, [WX, RW, ZR]); });
  for (const z of [ZF, ZR]) g.tube([-WX + 0.1, RW, z], [WX - 0.1, RW, z], 0.05, P.under, { n: 5, caps: false });
  g.sph(0.08, RW, ZR, 0.13, 0.14, 0.16, P.under, { n: 7, m: 4 });
  g.box(0, 0.3, 0, 1.2, 0.16, 3.5, P.under, { b: 0 });
  // ── body: bonnet, raked screen, cab ──
  const SEC = [
    [2.0, 1.52, 0.52, 1.62, 0.8, 1.44, 0.97],
    [1.86, 1.7, 0.44, 1.78, 0.82, 1.58, 1.03],
    [0.94, 1.72, 0.42, 1.8, 0.86, 1.62, 1.09],
    [0.42, 1.72, 0.42, 1.8, 0.9, 1.4, 1.6],
    [-0.36, 1.72, 0.42, 1.8, 0.9, 1.4, 1.6],
    [-0.44, 1.7, 0.42, 1.78, 0.9, 1.36, 1.56],
  ];
  const bt = [0, 0, 0, 0, 0].map(() => [0, 0, 0, 0, 0, 0].map(() => tint(R, body, 0.035)));
  g.loft(SEC.map(s => hexS(s, 0.035)), body, { crease: 36, eb: 0.02, cf: (i, j) => (j >> 1 === 0 ? P.under : bt[i][j >> 1]) });
  const xs = y => (y <= 0.86 ? 0.86 + (y - 0.42) * 0.04 / 0.44 : 0.9);
  // glazing
  const S2 = SEC[2], S3 = SEC[3], S4 = SEC[4];
  pane(g, [-S2[5] / 2, S2[6], S2[0]], [S2[5] / 2, S2[6], S2[0]], [S3[5] / 2, S3[6], S3[0]], [-S3[5] / 2, S3[6], S3[0]], P.win, { u0: 0.06, u1: 0.94, v0: 0.1, v1: 0.9 });
  g.sym(() => {
    pane(g, [S3[3] / 2, S3[4], S3[0]], [S4[3] / 2, S4[4], S4[0]], [S4[5] / 2, S4[6], S4[0]], [S3[5] / 2, S3[6], S3[0]], P.win, { u0: 0.1, u1: 0.9, v0: 0.14, v1: 0.86 });
    // door seam, handle, mirror, sill step
    g.box(0.905, 0.5, -0.36, 0.012, 0.42, 0.02, bodyD, { b: 0 });
    g.box(0.905, 0.5, 0.44, 0.012, 0.42, 0.02, bodyD, { b: 0 });
    g.box(0.91, 0.8, -0.2, 0.02, 0.03, 0.12, trim, { b: 0 });
    mirror(g, 0.86, 0.98, 0.62, P, { h: 0.16 });
    g.box(0.86, 0.34, 0.05, 0.14, 0.04, 0.86, trim, { b: 0 });
    // wheel wells and flares
    wheelWell(g, xs, RW, ZF, RW + 0.085, bodyD);
    // headlights, indicators
    g.keep(() => { g.quad([0.42, 0.74, 2.012], [0.72, 0.74, 2.012], [0.7, 0.9, 2.012], [0.42, 0.9, 2.012], P.lampW); g.quad([0.74, 0.74, 2.0], [0.8, 0.74, 1.96], [0.78, 0.88, 1.96], [0.72, 0.88, 2.0], P.lampA); });
  });
  pane(g, [S4[5] / 2, S4[6] - 0.04, -0.452], [-S4[5] / 2, S4[6] - 0.04, -0.452], [-S4[3] / 2 + 0.06, S4[4] + 0.06, -0.452], [S4[3] / 2 - 0.06, S4[4] + 0.06, -0.452], P.win, { u0: 0.06, u1: 0.94, v0: 0.14, v1: 0.9, e: 0.004 });
  // grille, bumper with bull bar, tow hooks
  g.keep(() => g.cells(0, 0.6, 2.012, 0.8, 0.3, 1, 4, M(0x161616, 0), { gap: 0.06, gapy: 0.34 }));
  g.box(0, 0.36, 2.03, 1.74, 0.17, 0.14, trim, { b: 0.035 });
  g.thin(() => { for (const s of [-1, 1]) g.pipe([[s * 0.36, 0.44, 2.1], [s * 0.36, 0.94, 2.12], [s * 0.3, 1.0, 2.1]], 0.024, P.gun, { n: 5 }); g.tube([-0.36, 0.76, 2.115], [0.36, 0.76, 2.115], 0.022, P.gun, { n: 5 }); g.tube([-0.3, 1.0, 2.1], [0.3, 1.0, 2.1], 0.024, P.gun, { n: 5 }); });
  // bonnet scoop, wipers, faction band over the bonnet, roof rack with bedroll
  g.box(0, 1.045, 1.38, 0.5, 0.035, 0.5, tint(R, body, 0.05), { b: 0.012, nb: true });
  g.keep(() => g.box(0.45, 1.062, 1.42, 0.3, 0.01, 0.42, P.acc, { b: 0, nb: true }));
  g.thin(() => { for (const s of [-1, 1]) for (const z of [0.3, -0.25]) g.tube([s * 0.66, 1.6, z], [s * 0.66, 1.68, z], 0.014, P.gun, { n: 3, caps: false }); for (const s of [-1, 1]) g.tube([s * 0.66, 1.68, 0.36], [s * 0.66, 1.68, -0.32], 0.014, P.gun, { n: 4 }); });
  roll(g, [-0.5, 1.74, 0.12], [0.5, 1.74, 0.12], 0.075, P.canvas, P);
  roll(g, [-0.44, 1.73, -0.1], [0.3, 1.73, -0.1], 0.06, P.tarp, P);
  // ── cargo bed: open tub with inner walls, tailgate, wheel boxes ──
  g.sym(() => {
    g.box(0.865, 0.42, -1.26, 0.07, 0.64, 1.56, tint(R, body, 0.04), { b: 0.02 });
    g.box(0.87, 1.04, -1.26, 0.09, 0.035, 1.58, trim, { b: 0 });
    wheelWell(g, y => 0.901, RW, ZR, RW + 0.085, bodyD);
    g.box(0.72, 0.62, ZR, 0.24, 0.2, 0.8, bedM, { b: 0.03 });
    lamp(g, 0.82, 0.78, -2.03, 0.045, trim, P.lampR, { r: [0, Math.PI, 0], d: 0.02, n: 4 });
  });
  g.box(0, 0.56, -1.26, 1.68, 0.06, 1.56, bedM, { b: 0 });
  g.box(0, 0.5, -2.01, 1.72, 0.56, 0.06, tint(R, body, 0.05), { b: 0.02 });
  g.box(0, 0.42, -0.5, 1.72, 0.64, 0.06, body, { b: 0 });
  g.box(0, 0.36, -2.06, 1.7, 0.12, 0.1, trim, { b: 0.025 });
  // roll bar, spare wheel, crates, cans, gun pedestal
  g.thin(() => g.pipe([[-0.8, 1.06, -0.62], [-0.8, 1.56, -0.62], [-0.7, 1.66, -0.62], [0.7, 1.66, -0.62], [0.8, 1.56, -0.62], [0.8, 1.06, -0.62]], 0.03, P.gun, { n: 5 }));
  g.put(ty, [0, 0.62 + RW * 0.86, -0.68], [0, Math.PI / 2, 0.12], 0.86);
  stowBox(g, -0.5, 0.62, -1.82, 0.5, 0.22, 0.3, P.wood, P, { latch: false });
  stowBox(g, 0.42, 0.62, -1.8, 0.62, 0.16, 0.28, M(0x4d5238, 0), P);
  jerry(g, 0.56, 0.82, -0.66, 0, M(0x4d5238, 0), P); jerry(g, 0.72, 0.82, -0.66, 0, P.rust, P);
  g.lathe([[0.3, 0], [0.3, 0.035], [0.1, 0.1], [0.075, 0.82], [0.12, 0.86], [0.12, 0.92]], P.gun, { at: [0, 0.62, -1.05], n: 8, crease: 30 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.thin(() => g.tube([Math.cos(a) * 0.3, 0.64, -1.05 + Math.sin(a) * 0.3], [Math.cos(a) * 0.08, 1.2, -1.05 + Math.sin(a) * 0.08], 0.02, P.gun, { n: 4, caps: false })); }
  antenna(g, -0.7, 1.58, -0.36, 1.25, P, { lean: [-0.02, -0.16], flag: P.accG });

  // ── gun mount (turret node): twin heavy barrels, ammunition boxes, shield, sights ──
  t.lathe([[0.13, -0.08], [0.13, 0], [0.09, 0.03]], P.gun, { n: 8 });
  t.sym(() => {
    t.box(0.2, -0.02, -0.02, 0.035, 0.34, 0.3, P.bodyD, { b: 0, t: [1, 0.6] });
    t.box(0.11, 0.15, -0.08, 0.1, 0.14, 0.6, P.gun, { b: 0.02 });
    cannon(t, 0.11, 0.22, 0.22, 1.38, 0.026, P.gun, P, { brake: 0.16, rb: 2.0, n: 6 });
    t.tube([0.11, 0.22, 0.24], [0.11, 0.22, 0.62], 0.05, P.iron, { n: 6 });
    t.box(0.36, 0.06, -0.04, 0.2, 0.26, 0.4, M(0x4d5238, 0), { b: 0.02 });
    t.box(0.36, 0.33, -0.04, 0.21, 0.02, 0.41, sh(M(0x4d5238, 0), 0.7), { b: 0 });
    t.thin(() => t.pipe([[0.14, 0.2, -0.38], [0.14, 0.2, -0.56], [0.14, 0.06, -0.58]], 0.016, P.gun, { n: 4 }));
  });
  t.box(0, 0.0, -0.06, 0.44, 0.05, 0.26, P.gun, { b: 0 });
  // shield plate with the gun slot and vision slit
  t.at([0, 0.02, 0.36], [0.16, 0, 0], () => {
    t.sym(() => t.box(0.34, 0, 0, 0.36, 0.56, 0.025, P.bodyD, { b: 0, t: [0.82, 1], s: [-0.03, 0] }));
    t.box(0, 0.34, 0, 0.36, 0.2, 0.025, P.bodyD, { b: 0 });
    t.keep(() => t.box(0.34, 0.4, 0.015, 0.16, 0.035, 0.004, P.black, { b: 0 }));
  });
  // ring sight and gunner's seat
  t.thin(() => { t.tube([0, 0.3, 0.0], [0, 0.48, 0.02], 0.012, P.gun, { n: 3, caps: false }); t.lathe([[0.05, -0.005], [0.05, 0.005]], P.gun, { at: [0, 0.53, 0.02], ax: 'z', n: 8 }); t.lathe([[0.045, 0.005], [0.045, -0.005]], P.gun, { at: [0, 0.53, 0.02], ax: 'z', n: 8 }); });
  t.box(0, -0.2, -0.72, 0.3, 0.04, 0.26, P.black, { b: 0 });
  t.thin(() => t.pipe([[0, -0.04, -0.2], [0, -0.2, -0.5], [0, -0.2, -0.7]], 0.022, P.gun, { n: 4, caps: false }));
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.6, -1.05], t]], muzzle: [0, 0.22, 1.6], height: 2.3 };
};

// ═════════════════════════════ GRAD — 40-tube rocket launcher on a bonneted 6x6 truck ═════════════════════════════
WVEH.grad = p => {
  const P = epal(p), g = new G(), t = new G(), R = rng(21);
  const RW = 0.43, WX = 0.84, FY = 1.0;
  const { ty } = running(g, P, { ax: [1.95, -0.98, -2.05], x: WX, R: RW, w: 0.3, z0: -2.72, z1: 2.62, fy: FY, c: P.bodyD });
  // ── cab: flat-sided with a slightly raked split screen, rounded roof cap ──
  const CS = [[0.7, 1.8, 0.96, 1.88, 1.42, 1.6, 1.96], [0.78, 1.84, 0.94, 1.92, 1.42, 1.66, 2.0], [1.5, 1.84, 0.94, 1.92, 1.42, 1.66, 2.0], [1.73, 1.84, 0.94, 1.92, 1.42, 1.86, 1.47]];
  const ct = [0, 0, 0].map(() => [0, 0, 0, 0, 0, 0].map(() => tint(R, P.body, 0.04)));
  g.loft(CS.map(s => hexS(s, 0.04)), P.body, { crease: 36, eb: 0.02, cf: (i, j) => ct[i][j >> 1] });
  g.box(0, 1.985, 1.12, 1.5, 0.05, 0.8, P.bodyL, { b: 0.02, nb: true, t: [0.9, 0.86] });
  const A = CS[2], B = CS[3];
  pane(g, [-B[5] / 2, B[6], B[0]], [B[5] / 2, B[6], B[0]], [A[5] / 2, A[6], A[0]], [-A[5] / 2, A[6], A[0]], P.win, { u0: 0.07, u1: 0.93, v0: 0.12, v1: 0.9, n: 2, gap: 0.05 });
  g.sym(() => {
    pane(g, [A[3] / 2, A[4], 1.5], [A[3] / 2, A[4], 0.78], [A[5] / 2, A[6], 0.78], [A[5] / 2, A[6], 1.5], P.win, { u0: 0.08, u1: 0.72, v0: 0.14, v1: 0.84 });
    g.box(0.965, 1.0, 0.86, 0.012, 0.42, 0.02, P.bodyD, { b: 0 }); g.box(0.965, 1.0, 1.52, 0.012, 0.42, 0.02, P.bodyD, { b: 0 });
    g.box(0.97, 1.3, 0.98, 0.02, 0.03, 0.1, P.gun, { b: 0 });
    mirror(g, 0.93, 1.6, 1.62, P, { h: 0.2 });
    // front mudguard flowing into the running board, headlight pod
    arch(g, WX, RW, 1.95, RW + 0.12, 0.2, P.body, { a0: -25, a1: 150, n: 8 });
    g.box(WX, 0.72, 1.2, 0.36, 0.04, 0.5, P.bodyD, { b: 0 });
    g.box(WX, 0.7, 2.44, 0.3, 0.2, 0.14, P.body, { b: 0.04 });
    lamp(g, WX - 0.02, 0.8, 2.5, 0.075, P.bodyD, P.lampW, { d: 0.05, n: 8 });
    // rear bogie: flat fender plate with a turned-down lip
    g.box(WX, 0.98, -1.5, 0.36, 0.03, 2.05, P.body, { b: 0 });
    g.box(WX + 0.17, 0.9, -1.5, 0.02, 0.1, 2.05, P.bodyD, { b: 0 });
    g.box(WX, 0.6, -2.6, 0.34, 0.36, 0.02, P.rubber, { b: 0 });
    lamp(g, 0.7, 0.86, -2.74, 0.04, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
    // outrigger jacks behind the bogie
    g.tube([0.5, 0.92, -2.66], [0.5, 0.3, -2.66], 0.045, P.gun, { n: 6 });
    g.box(0.5, 0.24, -2.66, 0.2, 0.05, 0.2, P.iron, { b: 0 });
  });
  // ── bonnet between the mudguards: tapered, flat slatted radiator face ──
  const BS = [[1.72, 1.06, 0.98, 1.12, 1.4, 0.94, 1.53], [2.5, 0.98, 0.98, 1.04, 1.36, 0.86, 1.48], [2.64, 0.9, 1.0, 0.96, 1.34, 0.8, 1.42]];
  g.loft(BS.map(s => hexS(s, 0.035)), P.body, { crease: 36, eb1: 0.02, cap0: false, cf: (i, j) => (j >> 1 === 3 ? P.bodyL : null) });
  g.keep(() => g.cells(0, 1.04, 2.668, 0.7, 0.32, 7, 1, M(0x15150f, 0), { gap: 0.4, gapy: 0 }));
  for (const s of [-1, 1]) g.box(s * 0.3, 1.5, 2.1, 0.05, 0.02, 0.6, P.bodyD, { b: 0, nb: true });
  g.box(0, 0.6, 2.72, 1.9, 0.16, 0.1, P.gun, { b: 0.03 });
  for (const s of [-1, 1]) g.box(s * 0.5, 0.64, 2.78, 0.07, 0.08, 0.08, P.iron, { b: 0 });
  // fuel tank, air cylinders, spare wheel behind the cab, exhaust
  g.lathe([[0, -0.4], [0.2, -0.4], [0.2, 0.4], [0, 0.4]], P.bodyD, { at: [0.72, 0.78, 0.2], ax: 'z', n: 9 });
  for (const z of [0.0, 0.4]) g.box(0.72, 0.56, z, 0.44, 0.03, 0.05, P.gun, { b: 0 });
  g.box(-0.72, 0.58, 0.2, 0.36, 0.34, 0.56, P.bodyD, { b: 0.03 });
  g.put(ty, [0.1, 1.0 + RW, 0.44], [0, Math.PI / 2, 0]);
  g.box(0.1, 1.0, 0.44, 0.9, 0.06, 0.3, P.gun, { b: 0 });
  g.tube([-0.6, 0.62, 0.9], [-0.98, 0.56, 0.75], 0.04, P.rust, { n: 5 });
  // launcher bed with turntable ring, cable reel, stowage
  g.box(0, FY, -1.3, 1.5, 0.07, 2.84, P.bodyD, { b: 0.02 });
  g.lathe([[0.62, 0], [0.62, 0.05], [0.54, 0.06]], P.gun, { at: [0, FY + 0.06, -1.5], n: 14 });
  stowBox(g, 0.5, FY + 0.07, -0.16, 0.4, 0.22, 0.3, P.body, P);
  g.lathe([[0, -0.1], [0.13, -0.1], [0.13, -0.08], [0.07, -0.08], [0.07, 0.08], [0.13, 0.08], [0.13, 0.1], [0, 0.1]], P.gun, { at: [-0.5, FY + 0.2, -0.16], ax: 'x', n: 8 });
  g.keep(() => g.box(0, 2.036, 1.12, 0.4, 0.01, 0.4, P.acc, { b: 0, nb: true }));
  antenna(g, -0.86, 1.9, 0.74, 1.0, P, { lean: [-0.02, -0.1] });

  // ── launcher (turret node): turntable, cradle cheeks, elevation rams, 4 × 10 tube pack ──
  const EL = Math.atan2(1.2279 - 0.42, 2.38), LP = 2.83, d = [0, Math.sin(EL), Math.cos(EL)], rear = [0, 1.2279 - d[1] * LP, 2.38 - d[2] * LP];
  t.lathe([[0.52, 0], [0.52, 0.07], [0.3, 0.1], [0, 0.1]], P.bodyD, { n: 14 });
  t.sym(() => {
    t.prof([[-0.62, 0.08], [0.5, 0.08], [0.1, 0.34], [-0.36, 0.44], [-0.62, 0.3]], 0.56, 0.61, P.bodyD, { b: 0 });
    t.tube([0.3, 0.12, 0.42], [0.3, rear[1] + d[1] * 1.25 - 0.2, rear[2] + d[2] * 1.25], 0.05, P.gun, { n: 6 });
    t.tube([0.3, 0.12, 0.42], [0.3, 0.32, 0.72], 0.034, P.chrome, { n: 5, caps: false });
  });
  t.box(0, 0.08, -0.06, 1.12, 0.06, 1.1, P.gun, { b: 0 });
  // sight and hand wheels on the left
  t.box(0.7, 0.3, -0.1, 0.12, 0.3, 0.16, P.gun, { b: 0.02 });
  t.lathe([[0.07, -0.01], [0.07, 0.01]], P.iron, { at: [0.78, 0.46, 0.0], ax: 'x', n: 7 });
  t.at(rear, [-EL, 0, 0], () => {
    tubePack(t, 10, 4, 0.104, LP, P.body, { rim: P.bodyD, k: 3, rn: 6 });
    for (const z of [0.36, 1.42, 2.5]) {
      t.box(0, -0.245, z, 1.12, 0.03, 0.1, P.bodyD, { b: 0 }); t.box(0, 0.215, z, 1.12, 0.03, 0.1, P.bodyD, { b: 0 });
      t.sym(() => t.box(0.545, -0.23, z, 0.03, 0.46, 0.1, P.bodyD, { b: 0 }));
    }
    t.sym(() => t.box(0.4, -0.31, 1.3, 0.09, 0.08, 2.5, P.gun, { b: 0 }));
  });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.06, -1.5], t]], muzzle: [0, 1.227900060079468, 2.38], height: 2.9 };
};
