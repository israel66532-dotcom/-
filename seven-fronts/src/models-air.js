// Seven Fronts — models v2: aircraft (lofted fuselages, airfoil-section wings, blended canopies).
import { G, M, C, mix, sh, S, glow, rng, fbm3, V, ell, sup, spline, smoothPath, fillet } from './models-core.js';

export const AIR = {};
const BAKE = { ground: null, dust: null, ao: 1.0 };
const BLK = M(0x151617, 0), TYRE = M(0x1b1b1c, 4), STRUT = M(0x9a9da0, 1), DKM = M(0x2b2d30, 1), HOT = glow(M(0xff8a3a, 1), 1.3);
const NAVR = glow(M(0xff3020, 3), 1.0), NAVG = glow(M(0x30ff60, 3), 1.0), NAVW = glow(M(0xfff4d0, 3), 0.9);

// fuselage section: width w, bottom yb, top yt, widest at ym. n points from the bottom centre, counter-clockwise seen from +Z.
// eb / et = [ax, ay] shape exponents of the lower / upper half: [1,1] ellipse, [0.6,0.6] boxy, [1,1.8] sharp chine at the sides
const fsec = (z, w, yb, yt, ym = (yb + yt) / 2, eb = [0.8, 0.8], et = [0.85, 0.85], n = 16, cx = 0) => {
  const r = [];
  for (let i = 0; i < n; i++) {
    const t = -Math.PI / 2 + i * 2 * Math.PI / n, c = Math.cos(t), s = Math.sin(t), e = s > 0 ? et : eb;
    r.push([cx + Math.sign(c) * Math.pow(Math.abs(c), e[0]) * w / 2, ym + (s > 0 ? yt - ym : ym - yb) * Math.sign(s) * Math.pow(Math.abs(s), e[1]), z]);
  }
  return r;
};
// airfoil ring, leading edge at p, chord along cd (default -Z), thickness along up. 12 points: TE, 5 upper, LE, 5 lower
const FU = [0.72, 0.45, 0.22, 0.08, 0.02];
function foil(p, ch, th, o = {}) {
  const up = o.up || [0, 1, 0], cd = o.cd || [0, 0, -1], cam = o.cam ?? 0, r = [];
  const yt = u => 5 * th * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u);
  const P = (u, s) => { const h = (cam * 4 * u * (1 - u) + s * yt(u)) * ch; return [p[0] + cd[0] * u * ch + up[0] * h, p[1] + cd[1] * u * ch + up[1] * h, p[2] + cd[2] * u * ch + up[2] * h]; };
  r.push(P(1, 0));
  for (const u of FU) r.push(P(u, 1));
  r.push(P(0, 0));
  for (let i = FU.length - 1; i >= 0; i--) r.push(P(FU[i], -1));
  return r;
}
// lofted wing through stations [{ p:[x,y,zLE], c: chord, t: thickness ratio, up, cd, cam }]
// o.cf(seg, face): faces 0..5 upper surface (trailing -> leading edge), 6..11 lower (leading -> trailing)
function wing(g, st, mat, o = {}) {
  if (o.sub) {
    const out = [];
    for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < o.sub; k++) { const a = st[i], b = st[i + 1], t = k / o.sub; out.push({ ...a, p: V.lerp(a.p, b.p, t), c: a.c + (b.c - a.c) * t, t: (a.t ?? 0.07) + ((b.t ?? 0.07) - (a.t ?? 0.07)) * t }); }
    out.push(st[st.length - 1]); st = out;
  }
  const rings = st.map(s => foil(s.p, s.c, s.t ?? 0.07, s));
  g.loft(rings, mat, { crease: o.crease ?? 58, cf: o.cf && ((i, j) => o.cf(i, j, rings)), cap0: o.cap0 ?? false, cap1: o.cap1 ?? true, c0: o.c0, c1: o.c1, vm: o.vm && ((i, j) => o.vm(i, j, rings)) });
  return rings;
}
// simple landing gear leg: strut from (x, yTop, z) down to an axle with one or two wheels of radius r
function gear(g, x, yTop, z, r, o = {}) {
  const w = o.w ?? r * 0.55, tw = o.twin ? r * 0.75 : 0;
  g.tube([x, yTop, z + (o.rake ?? 0)], [x, r, z], o.sr ?? r * 0.26, STRUT, { n: 5, caps: false });
  if (o.door) g.box(x + o.door * r * 1.5, yTop - r * 1.6, z, 0.02, r * 1.7, r * 2.6, o.dm || DKM, { b: 0 });
  for (const s of o.twin ? [-1, 1] : [0]) {
    g.lathe([[0, -w / 2], [r * 0.72, -w / 2], [r, -w * 0.25], [r, w * 0.25], [r * 0.72, w / 2], [0, w / 2]], TYRE, { at: [x + s * tw, r, z], ax: 'x', n: o.n || 8, cs: [STRUT, TYRE, TYRE, TYRE, STRUT] });
  }
  return g;
}
// convergent exhaust nozzle along -Z from (x,y,z): outer radius r, length L, petals
function nozzle(g, x, y, z, r, L, m, o = {}) {
  const n = o.n || 12, md = sh(m, 0.72);
  g.lathe([[r, 0], [r * 1.02, L * 0.35], [r * 0.84, L], [r * 0.74, L], [r * 0.8, L * 0.3], [0, L * 0.3]], m, { at: [x, y, z], ax: [0, 0, -1], n, crease: 40,
    cf: (i, j) => (i === 4 ? (o.hot === false ? BLK : HOT) : i >= 2 ? BLK : (j % 2 ? md : m)) });
  return g;
}

// ═════════════════════════════ F-35 style stealth fighter ═════════════════════════════
AIR.f35 = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0);
  const c = M(0x71787f, 0), cd = M(0x596067, 0), cl = M(0x848b91, 0), rad = M(0x5b6066, 0), glass = M(0x54431f, 3), duct = M(0x1c1d20, 0);
  const CH = [1, 1.75], RT = [0.95, 0.9];
  const K = [
    fsec(3.3, 0.05, 0.72, 0.77, 0.745, CH, [1, 1.3]),
    fsec(3.05, 0.34, 0.61, 0.87, 0.725, CH, [1, 1.2]),
    fsec(2.6, 0.66, 0.5, 0.99, 0.705, CH, [1, 1.1]),
    fsec(2.0, 0.92, 0.44, 1.06, 0.7, CH, RT),
    fsec(1.45, 1.08, 0.42, 1.13, 0.72, [0.9, 1.5], RT),
    fsec(0.7, 1.66, 0.37, 1.21, 0.77, [0.7, 0.8], [0.8, 0.9]),
    fsec(-0.4, 1.78, 0.36, 1.2, 0.78, [0.65, 0.75], [0.75, 0.9]),
    fsec(-1.4, 1.66, 0.4, 1.12, 0.78, [0.65, 0.8], [0.7, 1.0]),
    fsec(-2.1, 1.5, 0.48, 1.03, 0.77, [0.6, 0.9], [0.6, 1.2]),
    fsec(-2.6, 1.3, 0.58, 0.93, 0.76, [0.5, 1.0], [0.5, 1.3]),
  ];
  const R = spline(K, 3);
  g.loft(R, c, { crease: 40, c1: duct, cf: (i, j) => { const z = (R[i][0][2] + R[i + 1][0][2]) / 2; return z > 2.66 ? rad : (j === 7 || j === 8) && z < 1.2 && z > -1.9 ? cd : null; } });
  // intake trunks with raked, forward-swept lips
  g.sym(() => {
    const q = (z, xi, xo, yb, yt, rk = 0) => [[xi, yb + 0.02, z - rk * 0.25], [xo, yb + 0.06, z + rk * 0.3], [xo - 0.05, yt - 0.06, z - rk * 0.05], [xi - 0.02, yt, z - rk * 0.45]];
    g.loft([q(1.48, 0.47, 0.93, 0.44, 1.06, 1), q(1.05, 0.44, 0.97, 0.42, 1.12), q(0.5, 0.4, 0.84, 0.42, 1.14)], c, { crease: 30, eb0: 0.035, c0: duct, cap1: false });
  });
  // canopy: one-piece bubble with a bow frame
  const CK = [ell(2.56, 0.05, 0.03, 0.99, 10), ell(2.38, 0.2, 0.17, 1.02, 10), ell(2.08, 0.29, 0.31, 1.07, 10), ell(1.78, 0.31, 0.35, 1.1, 10), ell(1.5, 0.27, 0.29, 1.12, 10), ell(1.28, 0.12, 0.12, 1.14, 10)];
  g.loft(spline(CK, 2), glass, { crease: 80 });
  g.thin(() => g.pipe([[-0.3, 1.1, 1.98], [-0.25, 1.3, 1.98], [-0.1, 1.42, 1.98], [0.1, 1.42, 1.98], [0.25, 1.3, 1.98], [0.3, 1.1, 1.98]], 0.022, cd, { n: 4, caps: false }));
  // wings: mid-set trapezoid, leading edge swept back, trailing edge swept forward
  const wcf = (i, j) => (j === 0 ? cd : j === 4 || j === 5 ? cl : null);
  g.sym(() => {
    wing(g, [{ p: [0.62, 0.8, 0.95], c: 2.3, t: 0.055 }, { p: [1.5, 0.79, 0.33], c: 1.42, t: 0.05 }, { p: [2.42, 0.78, -0.3], c: 0.62, t: 0.045 }], c, { cf: wcf });
    // horizontal tail
    wing(g, [{ p: [0.6, 0.78, -1.7], c: 1.25, t: 0.05 }, { p: [1.62, 0.77, -2.42], c: 0.62, t: 0.045 }], c, { cf: (i, j) => (j === 0 ? cd : null) });
    // canted vertical tail
    const up = V.norm([0.42, 0.9, 0]), th = [0.9, -0.42, 0];
    const F = k => [0.6 + up[0] * k, 1.02 + up[1] * k, 0];
    wing(g, [{ p: [F(-0.06)[0], F(-0.06)[1], -0.95], c: 1.55, t: 0.05, up: th }, { p: [F(0.5)[0], F(0.5)[1], -1.5], c: 1.05, t: 0.045, up: th }, { p: [F(1.0)[0], F(1.0)[1], -2.06], c: 0.52, t: 0.04, up: th }], c,
      { cf: (i, j) => (i === 1 && (j === 1 || j === 2 || j === 9 || j === 10) ? acc : j === 0 || j === 11 ? cd : null) });
    // formation strips and wing tip light
    g.keep(() => { g.quad([1.25, 0.835, -0.25], [1.25, 0.835, -0.6], [1.85, 0.826, -0.6], [1.85, 0.826, -0.25], acc); });
    g.box(2.43, 0.765, -0.55, 0.03, 0.03, 0.12, NAVW, { b: 0 });
    // main gear
    gear(g, 0.72, 0.5, -0.5, 0.15);
  });
  gear(g, 0, 0.55, 1.95, 0.12, { rake: 0.12 });
  nozzle(g, 0, 0.745, -2.58, 0.33, 0.5, M(0x3d4044, 1), { n: 14 });
  // spine antennas and sensor windows
  g.box(0, 1.16, 0.2, 0.03, 0.1, 0.22, cd, { b: 0 });
  g.keep(() => { g.box(0, 0.6, 2.72, 0.16, 0.06, 0.2, M(0x2a3440, 3), { b: 0.02 }); });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.3, 2], height: 1.95, bake: BAKE };
};

// centre of a loft quad (segment i, face j)
const qmid = (R, i, j) => { const a = R[i][j], b = R[i + 1][(j + 1) % R[i].length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
// static propeller: hub + blades in the plane normal to Z at (x,y,z)
function prop(g, x, y, z, r, n, m, o = {}) {
  const hub = o.hub ?? r * 0.16, dir = o.dir ?? 1;
  g.lathe([[0, -hub * 0.3], [hub, -hub * 0.3], [hub, hub * 0.6], [hub * 0.55, hub * 1.6], [0, hub * 2.1]], o.hm || m, { at: [x, y, z], ax: [0, 0, dir], n: 7 });
  for (let i = 0; i < n; i++) g.at([x, y, z + dir * hub * 0.4], [0, 0, i * 2 * Math.PI / n + (o.ph ?? 0.4)], () => {
    const w = r * (o.bw ?? 0.11), pt = o.pitch ?? 0.5, sx = Math.cos(pt) * w, sz = Math.sin(pt) * w * dir;
    const pts = [[0.12, 1], [0.5, 1.25], [0.85, 1.05], [1, 0.55]].map(([t, k]) => [t * r, sx * k, sz * k]);
    for (let k = 0; k < pts.length - 1; k++) { const A = pts[k], B = pts[k + 1]; g.quad2([-A[1], A[0], -A[2]], [A[1], A[0], A[2]], [B[1], B[0], B[2]], [-B[1], B[0], -B[2]], k === pts.length - 2 && o.tip ? o.tip : m); }
  });
  return g;
}

// ═════════════════════════════ F-15 style twin-tail strike fighter (desert camouflage) ═════════════════════════════
AIR.f15 = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0);
  const tan = M(mix(C(p.light), C(0xc8b98c), 0.5), 0), grn = M(mix(C(p.main), C(0x6f7a52), 0.5), 0), brn = M(0x8a6a48, 0), belly = M(0xaeb3b6, 0), rad = M(0x7d8187, 0), duct = M(0x1c1d20, 0), glass = M(0x2c4654, 3);
  const camo = (q, sx = 1) => { const k = fbm3(q[0] * sx * 0.62 + 7.3, 3.3, q[2] * 0.62 + 1.7); return k < 0.44 ? grn : k > 0.56 ? brn : tan; };
  const rat = m => [m.c[0] / tan.c[0], m.c[1] / tan.c[1], m.c[2] / tan.c[2]], KB = rat(belly), KR = rat(rad), KM = new Map([[tan, 1], [grn, rat(grn)], [brn, rat(brn)]]);
  const ck = (q, sx = 1) => KM.get(camo(q, sx));
  const fvm = R => (i, j) => (j < 3 || j > 13 ? KB : ck(R[i][j]));
  // nose and cockpit section
  const RN = spline([fsec(3.95, 0.04, 0.88, 0.92), fsec(3.5, 0.3, 0.77, 1.07), fsec(2.9, 0.56, 0.66, 1.2), fsec(2.3, 0.7, 0.58, 1.26), fsec(1.5, 0.78, 0.54, 1.3), fsec(0.5, 0.8, 0.52, 1.3)], 3);
  g.loft(RN, tan, { crease: 40, cap1: false, vm: (i, j) => (RN[i][0][2] > 3.02 ? KR : fvm(RN)(i, j)) });
  // centre body between the engines
  const BX = [0.55, 0.6], RB = spline([fsec(1.3, 1.5, 0.58, 1.22, 0.9, BX, BX), fsec(0.5, 1.96, 0.5, 1.27, 0.9, BX, BX), fsec(-1.5, 1.96, 0.5, 1.23, 0.88, BX, BX), fsec(-2.65, 1.84, 0.56, 1.16, 0.86, BX, BX)], 2);
  g.loft(RB, tan, { crease: 40, vm: fvm(RB), c1: duct });
  // dorsal spine / air brake fairing behind the canopy
  const RS = [fsec(1.1, 0.5, 1.2, 1.42, 1.25, [1, 1], [0.8, 0.8], 8), fsec(0.1, 0.46, 1.2, 1.36, 1.24, [1, 1], [0.8, 0.8], 8), fsec(-1.1, 0.3, 1.18, 1.26, 1.2, [1, 1], [0.8, 0.8], 8)];
  g.loft(RS, tan, { crease: 50, vm: (i, j) => ck(RS[i][j]) });
  g.sym(s => {
    // raked box intakes
    const q = (z, xi, xo, yb, yt, rk = 0) => [[xi, yb, z - rk * 0.42], [xo, yb, z - rk * 0.42], [xo, yt, z], [xi, yt, z]];
    const RI = [q(1.78, 0.43, 0.97, 0.6, 1.25, 1), q(1.2, 0.42, 0.98, 0.54, 1.27), q(0.5, 0.42, 0.96, 0.52, 1.27)];
    g.loft(RI, tan, { crease: 30, eb0: 0.035, c0: duct, cap1: false, cf: (i, j) => (j === 0 ? belly : camo(qmid(RI, Math.min(i, 1), j), s)) });
    // conformal tanks hugging the sides
    g.sph(1.0, 0.84, -0.5, 0.2, 0.3, 1.7, belly, { n: 8, m: 6, cf: (i, j) => (i < 3 ? tan : belly) });
    // shoulder wing with a raked tip
    const wvm = (i, j, R) => (j > 6 ? KB : ck(R[i][j], s));
    wing(g, [{ p: [0.9, 1.13, 0.98], c: 2.62, t: 0.045 }, { p: [2.86, 1.09, -1.06], c: 0.86, t: 0.04 }, { p: [3.02, 1.09, -1.42], c: 0.42, t: 0.035 }], tan, { vm: wvm, sub: 5 });
    g.keep(() => { g.quad([1.0, 1.165, -1.2], [1.0, 1.165, -1.55], [1.9, 1.14, -1.62], [1.9, 1.14, -1.32], sh(tan, 0.8)); g.quad([2.0, 1.135, -1.34], [2.0, 1.135, -1.62], [2.75, 1.115, -1.72], [2.75, 1.115, -1.5], sh(grn, 0.85)); });
    // tail boom, stabilator with dog-tooth, vertical fin with tip pod
    g.box(1.0, 0.74, -2.75, 0.22, 0.36, 1.3, tan, { b: 0.05, cu: belly });
    wing(g, [{ p: [1.02, 0.93, -2.2], c: 1.25, t: 0.045 }, { p: [1.25, 0.93, -2.52], c: 1.02, t: 0.045 }, { p: [1.27, 0.93, -2.36], c: 1.16, t: 0.045 }, { p: [2.02, 0.92, -2.94], c: 0.56, t: 0.04 }], tan, { vm: wvm });
    wing(g, [{ p: [1.0, 1.08, -1.5], c: 1.5, t: 0.045, up: [1, 0, 0] }, { p: [1.0, 1.75, -2.02], c: 1.02, t: 0.04, up: [1, 0, 0] }, { p: [1.0, 2.26, -2.42], c: 0.64, t: 0.035, up: [1, 0, 0] }], tan,
      { sub: 2, cf: (i, j) => (i === 3 && (j === 2 || j === 9) ? acc : null), vm: (i, j, R) => ck([R[i][j][1] * 2.3 + 4, 0, R[i][j][2]], s) });
    g.tube([1.0, 2.27, -2.5], [1.0, 2.27, -3.02], 0.035, rad, { n: 5 });
    // engine fairing and nozzle
    g.lathe([[0.4, 0], [0.42, 0.3], [0.385, 0.62]], tan, { at: [0.45, 0.86, -2.1], ax: [0, 0, -1], n: 12, cs: [sh(tan, 0.9), M(0x6c6e70, 1)] });
    nozzle(g, 0.45, 0.86, -2.68, 0.37, 0.56, M(0x4a4c4f, 1), { n: 12 });
    g.box(2.95, 1.075, -1.6, 0.03, 0.03, 0.12, s > 0 ? NAVR : NAVG, { b: 0 });
    gear(g, 0.78, 0.56, -0.45, 0.17);
    // wing pylon with a drop tank
    g.box(1.55, 0.86, -0.35, 0.05, 0.24, 0.7, belly, { b: 0 });
    g.lathe([[0, -0.9], [0.1, -0.7], [0.15, -0.3], [0.15, 0.3], [0.1, 0.7], [0, 0.9]], belly, { at: [1.55, 0.72, -0.3], ax: 'z', n: 8 });
  });
  // two-seat bubble canopy with bows
  const CK = [ell(2.86, 0.04, 0.03, 1.17, 10), ell(2.62, 0.2, 0.2, 1.2, 10), ell(2.2, 0.3, 0.37, 1.26, 10), ell(1.7, 0.31, 0.37, 1.3, 10), ell(1.3, 0.26, 0.27, 1.32, 10), ell(1.04, 0.1, 0.08, 1.33, 10)];
  g.loft(spline(CK, 2), glass, { crease: 80 });
  g.thin(() => { for (const [z, w, h] of [[2.42, 0.27, 1.56], [1.82, 0.3, 1.66]]) g.pipe([[-w, 1.28, z], [-w * 0.86, h - 0.12, z], [-w * 0.4, h, z], [w * 0.4, h, z], [w * 0.86, h - 0.12, z], [w, 1.28, z]], 0.022, tan, { n: 4, caps: false }); });
  gear(g, 0, 0.6, 2.45, 0.13, { rake: 0.1 });
  // gun fairing, antennas, formation light strips
  g.box(0, 1.33, 0.2, 0.03, 0.1, 0.2, rad, { b: 0 });
  g.box(0, 0.47, 1.9, 0.03, 0.09, 0.16, rad, { b: 0 });
  g.keep(() => g.sym(() => g.quad([0.405, 0.95, 2.5], [0.405, 0.95, 2.1], [0.405, 1.0, 2.1], [0.405, 1.0, 2.5], glow(M(0xc8d86a, 0), 0.5))));
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.4, 2.5], height: 2.3, bake: BAKE };
};

// ═════════════════════════════ Apache style attack helicopter (rotor, trotor nodes) ═════════════════════════════
AIR.apache = p => {
  const g = new G(), rot = new G(), tr = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), r6 = (z, wb, y0, wm, ym, wt, y1) => [[-wb / 2, y0, z], [wb / 2, y0, z], [wm / 2, ym, z], [wt / 2, y1, z], [-wt / 2, y1, z], [-wm / 2, ym, z]];
  const body = M(mix(C(p.main), C(0x5a5f48), 0.6), 0), bd = sh(body, 0.76), bl = sh(body, 1.1), glass = M(0x1f2c33, 3), blade = M(0x2c2e31, 0), gun = M(0x27292c, 1), lens = M(0x10161c, 3);
  const BX = [0.5, 0.62];
  // fuselage and tail boom
  const RF = spline([fsec(3.02, 0.3, 0.86, 1.14, 1.0, BX, BX), fsec(2.7, 0.62, 0.72, 1.3, 1.0, BX, BX), fsec(2.0, 0.82, 0.62, 1.38, 1.0, BX, BX), fsec(1.1, 0.9, 0.58, 1.5, 1.0, BX, BX), fsec(0.2, 0.92, 0.6, 1.88, 1.1, BX, BX),
    fsec(-0.7, 0.8, 0.72, 1.8, 1.2, BX, BX), fsec(-1.25, 0.5, 0.96, 1.62, 1.3, BX, [0.8, 0.8]), fsec(-2.4, 0.34, 1.04, 1.42, 1.24, [0.9, 0.9], [0.9, 0.9]), fsec(-3.35, 0.24, 1.0, 1.26, 1.13, [0.9, 0.9], [0.9, 0.9])], 2);
  g.loft(RF, body, { crease: 42, cf: (i, j) => (j < 2 || j > 13 ? bd : null) });
  // flat-plate tandem canopy
  const RC = [r6(2.62, 0.5, 1.24, 0.46, 1.3, 0.2, 1.34), r6(2.2, 0.7, 1.3, 0.66, 1.52, 0.36, 1.74), r6(1.62, 0.74, 1.36, 0.7, 1.6, 0.4, 1.8), r6(1.42, 0.74, 1.4, 0.7, 1.72, 0.42, 2.0), r6(0.85, 0.74, 1.46, 0.7, 1.78, 0.44, 2.04), r6(0.62, 0.7, 1.5, 0.66, 1.78, 0.44, 1.98)];
  g.loft(RC, glass, { crease: 18, cf: (i, j) => (i === 2 || i === 4 || j === 0 ? body : j === 3 && i > 0 ? bd : null) });
  g.thin(() => {
    const e = (a, b) => g.tube(a, b, 0.018, body, { n: 3, caps: false });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { if (i === 2) continue; e([s * RC[i][2][0], RC[i][2][1], RC[i][2][2]], [s * RC[i + 1][2][0], RC[i + 1][2][1], RC[i + 1][2][2]]); e([s * RC[i][3][0], RC[i][3][1], RC[i][3][2]], [s * RC[i + 1][3][0], RC[i + 1][3][1], RC[i + 1][3][2]]); }
    for (const i of [1, 2, 3, 4]) { e(RC[i][1], RC[i][2]); e(RC[i][2], RC[i][3]); e(RC[i][5], RC[i][4]); e(RC[i][0], RC[i][5]); }
  });
  // nose sensor turret: day/night drum below, pilot night sight above
  g.lathe([[0, -0.27], [0.17, -0.27], [0.2, -0.2], [0.2, 0.2], [0.17, 0.27], [0, 0.27]], bd, { at: [0, 0.92, 3.12], ax: 'x', n: 10 });
  g.keep(() => { g.quad([-0.17, 0.82, 3.325], [-0.02, 0.82, 3.325], [-0.02, 1.02, 3.325], [-0.17, 1.02, 3.325], lens); g.quad([0.05, 0.84, 3.325], [0.17, 0.84, 3.325], [0.17, 1.0, 3.325], [0.05, 1.0, 3.325], lens); });
  g.lathe([[0.12, 0], [0.12, 0.14], [0.08, 0.2], [0, 0.2]], bd, { at: [0, 1.16, 3.02], n: 8 });
  g.box(0, 1.2, 3.1, 0.14, 0.11, 0.12, bd, { b: 0.02, cf: lens });
  g.sym(s => {
    // avionics cheeks
    g.box(0.52, 0.62, 1.45, 0.28, 0.44, 2.2, body, { b: 0.07, cu: bd });
    // engine nacelle with intake and upturned exhaust
    const RE = [fsec(1.0, 0.36, 1.46, 1.8, 1.63, [0.8, 0.8], [0.8, 0.8], 10, 0.66), fsec(0.75, 0.48, 1.38, 1.88, 1.63, [0.7, 0.7], [0.7, 0.7], 10, 0.66), fsec(-0.45, 0.5, 1.36, 1.88, 1.62, [0.7, 0.7], [0.7, 0.7], 10, 0.66), fsec(-0.85, 0.4, 1.42, 1.82, 1.62, [0.7, 0.7], [0.7, 0.7], 10, 0.68)];
    g.loft(RE, body, { crease: 45, eb0: 0.03, c0: M(0x18191b, 0), c1: bd });
    g.box(0.8, 1.52, -0.62, 0.2, 0.3, 0.5, M(0x242527, 1), { b: 0.04, r: [0, 0.5, 0] });
    // stub wing, pylons, rocket pod and missile rack
    wing(g, [{ p: [0.4, 1.1, 0.66], c: 0.66, t: 0.13 }, { p: [1.36, 1.04, 0.6], c: 0.46, t: 0.12 }], body, {});
    for (const x of [0.8, 1.24]) g.box(x, 0.9, 0.36, 0.05, 0.17, 0.34, bd, { b: 0 });
    g.lathe([[0, 0.02], [0.13, 0], [0.15, 0.1], [0.15, 0.7], [0.08, 0.86], [0, 0.86]], bd, { at: [0.8, 0.76, -0.1], ax: 'z', n: 9, cs: [bd, bd, bd, M(0x15161a, 0), M(0x15161a, 0)] });
    g.box(1.24, 0.82, 0.36, 0.3, 0.06, 0.42, bd, { b: 0 });
    for (const [dx, dy] of [[-0.09, 0.74], [0.09, 0.74], [-0.09, 0.6], [0.09, 0.6]]) g.lathe([[0, -0.36], [0.05, -0.34], [0.05, 0.26], [0.03, 0.36], [0, 0.38]], M(0x4a4d42, 0), { at: [1.24 + dx, dy, 0.36], ax: 'z', n: 5, cs: [bd, M(0x4a4d42, 0), M(0x4a4d42, 0), lens] });
    // main gear on trailing arms
    g.thin(() => { g.tube([0.4, 0.86, 1.62], [0.72, 0.22, 1.28], 0.045, bd, { n: 5, caps: false }); g.tube([0.42, 1.02, 1.22], [0.7, 0.3, 1.26], 0.03, STRUT, { n: 4, caps: false }); });
    g.lathe([[0, -0.08], [0.14, -0.08], [0.2, -0.04], [0.2, 0.04], [0.14, 0.08], [0, 0.08]], TYRE, { at: [0.8, 0.2, 1.28], ax: 'x', n: 9, cs: [bd, TYRE, TYRE, TYRE, bd] });
    // stabilator
    wing(g, [{ p: [0, 1.08, -3.02], c: 0.52, t: 0.09 }, { p: [0.86, 1.08, -3.08], c: 0.4, t: 0.08 }], body, {});
    g.box(0.47, 1.2, 1.9, 0.02, 0.12, 0.3, s > 0 ? acc : acc, { b: 0 });
  });
  // rotor pylon and mast
  g.box(0, 1.84, 0.12, 0.46, 0.2, 1.3, body, { b: 0.07, t: [0.8, 0.8] });
  g.lathe([[0.11, 0], [0.11, 0.12], [0.07, 0.16], [0.07, 0.36]], gun, { at: [0, 1.98, 0.15], n: 8 });
  // tail fin, tail rotor gearbox, tail wheel
  wing(g, [{ p: [0, 1.16, -2.66], c: 0.84, t: 0.1, up: [1, 0, 0] }, { p: [0, 2.0, -3.02], c: 0.6, t: 0.09, up: [1, 0, 0] }, { p: [0, 2.62, -3.28], c: 0.44, t: 0.08, up: [1, 0, 0] }], body, { cf: (i, j) => (i === 1 && (j === 1 || j === 10) ? acc : null) });
  g.lathe([[0, 0], [0.09, 0], [0.09, 0.1], [0.05, 0.14], [0, 0.14]], gun, { at: [0.04, 2.15, -3.05], ax: [-1, 0, 0], n: 7 });
  g.tube([0, 1.06, -2.9], [0, 0.16, -3.4], 0.04, bd, { n: 5, caps: false });
  g.thin(() => g.tube([0, 1.04, -3.3], [0, 0.5, -3.2], 0.022, STRUT, { n: 4, caps: false }));
  g.lathe([[0, -0.05], [0.09, -0.05], [0.12, 0], [0.09, 0.05], [0, 0.05]], TYRE, { at: [0, 0.12, -3.42], ax: 'x', n: 8 });
  // chain gun under the nose
  g.box(0, 0.44, 1.78, 0.2, 0.2, 0.46, gun, { b: 0.04 });
  g.tube([0, 0.42, 1.95], [0, 0.4, 2.72], 0.035, gun, { n: 6 }); g.tube([0, 0.4, 2.72], [0, 0.4, 2.86], 0.05, gun, { n: 6 });
  // antennas and wire cutters
  g.thin(() => { g.tube([0, 1.5, -1.9], [0, 1.78, -2.0], 0.015, gun, { n: 3 }); g.tube([0, 2.02, 0.75], [0, 2.3, 1.0], 0.02, gun, { n: 3 }); g.tube([0, 0.6, 2.3], [0, 0.36, 2.52], 0.02, gun, { n: 3 }); });
  g.keep(() => { g.quad([-0.19, 1.16, -1.9], [-0.185, 1.14, -2.3], [-0.18, 1.36, -2.3], [-0.185, 1.4, -1.9], acc); g.quad([0.185, 1.14, -2.3], [0.19, 1.16, -1.9], [0.185, 1.4, -1.9], [0.18, 1.36, -2.3], acc); });
  g.box(0, 1.27, -3.36, 0.04, 0.04, 0.06, NAVW, { b: 0 });
  // ── main rotor: hub, four blades with swept tips, mast-mounted radar dome ──
  rot.lathe([[0.1, -0.02], [0.17, 0], [0.17, 0.1], [0.1, 0.13], [0.1, 0.16], [0.36, 0.22], [0.42, 0.32], [0.36, 0.43], [0.14, 0.5], [0, 0.5]], gun, { n: 10, cs: [gun, gun, gun, gun, bd, bd, bd, bd, bd] });
  for (let k = 0; k < 4; k++) rot.at([0, 0, 0], [0, k * Math.PI / 2 + 0.3, 0], () => {
    rot.box(0.26, 0.02, 0, 0.3, 0.06, 0.1, gun, { b: 0.015 });
    wing(rot, [{ p: [0.4, 0.05, 0.1], c: 0.21, t: 0.1 }, { p: [2.72, 0.09, 0.1], c: 0.21, t: 0.09 }, { p: [2.98, 0.1, 0.0], c: 0.13, t: 0.08 }], blade, { cap0: true, cf: (i, j) => (i === 1 ? M(0xb9a23a, 0) : null) });
  });
  // ── tail rotor: two pairs of blades, scissor layout ──
  tr.lathe([[0, 0], [0.07, 0], [0.07, 0.08], [0, 0.1]], gun, { at: [0, 0, 0], ax: [-1, 0, 0], n: 6 });
  for (const a of [0.6, 0.6 + Math.PI, 2.2, 2.2 + Math.PI]) tr.at([-0.06, 0, 0], [a, 0, 0], () => tr.box(0, 0.05, 0, 0.02, 0.63, 0.11, blade, { b: 0, t: [1, 0.7] }));
  return { nodes: [['hull', [0, 0, 0], g], ['rotor', [0, 2.3, 0.15], rot], ['trotor', [-0.08, 2.15, -3.05], tr]], muzzle: [0, 0.24, 2.85], height: 3.2, bake: BAKE };
};

// ═════════════════════════════ long-endurance UAV (Hermes class): bulged nose, long straight wing, V-tail, pusher ═════════════════════════════
AIR.hermes = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0xb6babc, 0), cd = M(0x8e9396, 0), dk = M(0x2a2c2f, 0), lens = M(0x10161c, 3);
  const RF = spline([fsec(2.33, 0.04, 0.62, 0.66), fsec(2.05, 0.36, 0.48, 0.9), fsec(1.45, 0.52, 0.4, 1.03), fsec(0.6, 0.46, 0.42, 0.94), fsec(-0.6, 0.4, 0.46, 0.88), fsec(-1.45, 0.32, 0.5, 0.84), fsec(-1.78, 0.22, 0.56, 0.8)], 3);
  g.loft(RF, c, { crease: 45, c1: dk, cf: (i, j) => (RF[i][0][2] > 2.02 ? cd : null) });
  g.sym(s => {
    wing(g, [{ p: [0.05, 0.9, 0.5], c: 0.6, t: 0.13, cam: 0.03 }, { p: [1.6, 0.95, 0.44], c: 0.46, t: 0.12, cam: 0.03 }, { p: [3.36, 1.03, 0.36], c: 0.3, t: 0.11, cam: 0.03 }, { p: [3.5, 1.04, 0.3], c: 0.16, t: 0.08 }], c,
      { cf: (i, j) => (i === 1 && j === 2 ? acc : j === 0 ? cd : null) });
    // V-tail
    const d = V.norm([0.62, 0.78, 0]), th = [0.78, -0.62, 0];
    wing(g, [{ p: [0.08, 0.78, -1.12], c: 0.46, t: 0.1, up: th }, { p: [0.08 + d[0] * 0.86, 0.78 + d[1] * 0.86, -1.36], c: 0.27, t: 0.09, up: th }], c, { cf: (i, j) => (j === 0 || j === 11 ? cd : null) });
    // main gear leg
    g.thin(() => g.tube([0.16, 0.5, -0.15], [0.46, 0.1, -0.22], 0.025, STRUT, { n: 4, caps: false }));
    g.lathe([[0, -0.03], [0.07, -0.03], [0.1, 0], [0.07, 0.03], [0, 0.03]], TYRE, { at: [0.47, 0.1, -0.22], ax: 'x', n: 7 });
    g.box(3.5, 1.03, 0.2, 0.025, 0.025, 0.08, s > 0 ? NAVR : NAVG, { b: 0 });
  });
  // nose gear, sensor ball, antennas, pusher propeller
  g.thin(() => g.tube([0, 0.48, 1.5], [0, 0.09, 1.56], 0.022, STRUT, { n: 4, caps: false }));
  g.lathe([[0, -0.025], [0.06, -0.025], [0.09, 0], [0.06, 0.025], [0, 0.025]], TYRE, { at: [0, 0.09, 1.56], ax: 'x', n: 7 });
  g.sph(0, 0.36, 1.0, 0.13, 0.13, 0.13, dk, { n: 8, m: 5 });
  g.keep(() => g.sph(0, 0.33, 1.09, 0.06, 0.06, 0.05, lens, { n: 6, m: 3 }));
  g.lathe([[0.1, 0], [0.1, 0.05], [0, 0.05]], dk, { at: [0, 0.5, 0.2], ax: [0, -1, 0], n: 6 });
  g.thin(() => { g.tube([0, 0.98, 1.0], [0, 1.14, 0.94], 0.012, dk, { n: 3 }); g.tube([0, 0.9, -0.5], [0, 1.08, -0.56], 0.012, dk, { n: 3 }); });
  g.lathe([[0.14, 0], [0.15, 0.1], [0.12, 0.18]], dk, { at: [0, 0.68, -1.76], ax: [0, 0, -1], n: 8 });
  prop(g, 0, 0.68, -1.93, 0.36, 3, M(0x2e3033, 0), { dir: -1, hub: 0.05 });
  g.keep(() => g.sym(() => g.quad([0.235, 0.7, 0.9], [0.235, 0.7, 0.3], [0.232, 0.78, 0.3], [0.232, 0.78, 0.9], acc)));
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.3, 1.5], height: 1.5, bake: BAKE };
};

// ═════════════════════════════ loitering munition (Harop class): canard delta, wing fins, pusher propeller ═════════════════════════════
AIR.harop = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0xc3c6c6, 0), cd = M(0x94989a, 0), dk = M(0x2a2c2f, 0), lens = M(0x10161c, 3);
  const RF = spline([fsec(1.41, 0.03, 0.28, 0.32), fsec(1.26, 0.18, 0.21, 0.39), fsec(0.8, 0.3, 0.15, 0.45), fsec(-0.55, 0.3, 0.15, 0.45), fsec(-0.98, 0.22, 0.19, 0.41)], 3);
  g.loft(RF, c, { crease: 45, c1: dk, cf: (i, j) => (RF[i][0][2] > 1.2 ? lens : null) });
  g.sym(() => {
    wing(g, [{ p: [0.1, 0.3, 0.98], c: 0.24, t: 0.08 }, { p: [0.5, 0.3, 0.9], c: 0.13, t: 0.07 }], c, {});
    wing(g, [{ p: [0.1, 0.3, 0.42], c: 1.36, t: 0.045 }, { p: [0.7, 0.3, -0.24], c: 0.72, t: 0.045 }, { p: [1.2, 0.3, -0.62], c: 0.34, t: 0.04 }], c, { cf: (i, j) => (j === 0 || j === 11 ? cd : i === 1 && j === 2 ? acc : null) });
    wing(g, [{ p: [0.7, 0.03, -0.5], c: 0.34, t: 0.06, up: [1, 0, 0] }, { p: [0.7, 0.3, -0.3], c: 0.56, t: 0.06, up: [1, 0, 0] }, { p: [0.7, 0.6, -0.56], c: 0.3, t: 0.06, up: [1, 0, 0] }], c, { cap0: true, cf: (i, j) => (j === 0 || j === 11 ? cd : null) });
  });
  prop(g, 0, 0.3, -1.03, 0.2, 2, dk, { dir: -1, hub: 0.035 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.27, 1.4], height: 0.65, bake: BAKE };
};

// ═════════════════════════════ enemy one-way attack drone: blended delta, tip fins, rear engine ═════════════════════════════
AIR.shahed = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(mix(C(p.light), C(0xb5b3a8), 0.6), 0), cd = sh(c, 0.78), dk = M(0x2a2b2c, 1), nose = M(mix(C(p.dark), C(0x3a3a38), 0.6), 0);
  const RF = spline([fsec(1.5, 0.03, 0.28, 0.32), fsec(1.22, 0.2, 0.2, 0.4), fsec(0.6, 0.34, 0.13, 0.47), fsec(-0.6, 0.36, 0.13, 0.48), fsec(-1.08, 0.26, 0.18, 0.43)], 3);
  g.loft(RF, c, { crease: 45, c1: dk, cf: (i, j) => (RF[i][0][2] > 1.1 ? nose : null) });
  g.sym(() => {
    wing(g, [{ p: [0.1, 0.3, 0.98], c: 2.06, t: 0.05 }, { p: [0.7, 0.3, 0.1], c: 1.2, t: 0.05 }, { p: [1.27, 0.3, -0.72], c: 0.42, t: 0.05 }], c, { cf: (i, j) => (j === 0 || j === 11 ? cd : i === 1 && j === 2 ? acc : null) });
    wing(g, [{ p: [1.28, -0.0, -0.86], c: 0.26, t: 0.07, up: [1, 0, 0] }, { p: [1.28, 0.3, -0.7], c: 0.44, t: 0.07, up: [1, 0, 0] }, { p: [1.28, 0.62, -0.88], c: 0.24, t: 0.07, up: [1, 0, 0] }], c, { cap0: true, cf: (i, j) => (j === 0 || j === 11 ? cd : null) });
  });
  // exposed two-stroke engine and wooden propeller
  g.box(0, 0.22, -1.17, 0.22, 0.16, 0.16, dk, { b: 0.02 });
  g.sym(() => g.lathe([[0.045, 0], [0.045, 0.12], [0, 0.12]], dk, { at: [0.1, 0.3, -1.17], ax: 'x', n: 5 }));
  prop(g, 0, 0.3, -1.3, 0.27, 2, M(0x7a5a36, 8), { dir: -1, hub: 0.03, hm: dk });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.3, 1.5], height: 0.9, bake: BAKE };
};

// rotor disc for the small multicopters: two blades + motor can
function miniRotor(g, x, y, z, r, m, bm, ph) {
  g.tube([x, y - 0.035, z], [x, y, z], r * 0.2, m, { n: 5, cap0: false });
  g.at([x, y + 0.006, z], [0, ph, 0], () => g.quad2([-r, 0, -r * 0.12], [-r, 0, r * 0.12], [r, 0, r * 0.12], [r, 0, -r * 0.12], bm));
}
// ═════════════════════════════ small reconnaissance / grenade quadcopter ═════════════════════════════
AIR.quad = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0x4a4d50, 0), cd = M(0x26282a, 0), bm = M(0x1c1d1f, 0), lens = M(0x10161c, 3);
  g.box(0, 0.1, 0, 0.2, 0.09, 0.34, c, { b: 0.025, ct: acc });
  g.box(0, 0.05, -0.02, 0.14, 0.05, 0.2, cd, { b: 0 });
  g.thin(() => {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      g.tube([sx * 0.07, 0.15, sz * 0.1], [sx * 0.33, 0.2, sz * 0.33], 0.018, cd, { n: 3, caps: false });
      g.tube([sx * 0.2, 0.17, sz * 0.22], [sx * 0.24, 0, sz * 0.26], 0.012, cd, { n: 3, caps: false });
    }
  });
  let k = 0;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) miniRotor(g, sx * 0.33, 0.25, sz * 0.33, 0.16, cd, bm, 0.5 + (k++) * 1.1);
  g.sph(0, 0.07, 0.19, 0.045, 0.045, 0.045, cd, { n: 5, m: 3 });
  g.keep(() => g.quad([-0.02, 0.05, 0.236], [0.02, 0.05, 0.236], [0.02, 0.09, 0.236], [-0.02, 0.09, 0.236], lens));
  g.box(0, 0.19, -0.14, 0.03, 0.02, 0.03, NAVR, { b: 0 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.06, 0.26], height: 0.35, bake: { ...BAKE, vs: 0.03 } };
};
// ═════════════════════════════ enemy FPV attack drone with a strapped warhead ═════════════════════════════
AIR.fpv = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0x2c2d2f, 0), bm = M(0x1c1d1f, 0), wh = M(mix(C(p.main), C(0x55583c), 0.6), 0), cu = M(0x8a5a2e, 1);
  g.box(0, 0.1, 0, 0.13, 0.03, 0.4, c, { b: 0 });
  g.box(0, 0.13, -0.05, 0.1, 0.07, 0.2, acc, { b: 0.015 });
  g.thin(() => { for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.tube([sx * 0.04, 0.11, sz * 0.08], [sx * 0.28, 0.12, sz * 0.28], 0.016, c, { n: 3, caps: false }); g.tube([0, 0.2, -0.16], [0, 0.42, -0.22], 0.008, c, { n: 3 }); });
  let k = 0;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) miniRotor(g, sx * 0.28, 0.17, sz * 0.28, 0.14, c, bm, 0.3 + (k++) * 0.9);
  // shaped-charge warhead slung underneath, pointing forward
  g.lathe([[0, -0.2], [0.025, -0.2], [0.025, 0.0], [0.055, 0.04], [0.055, 0.2], [0.02, 0.36], [0, 0.37]], wh, { at: [0, 0.05, 0.07], ax: 'z', n: 7, cs: [wh, sh(wh, 0.7), wh, wh, wh, cu] });
  g.keep(() => { g.box(0, 0.0, 0.12, 0.125, 0.11, 0.02, bm, { b: 0, nb: true }); });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.07, 0.44], height: 0.42, bake: { ...BAKE, vs: 0.03 } };
};

// ═════════════════════════════ four-engine turboprop transport (C-130 class) ═════════════════════════════
AIR.c130 = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0x8a9095, 0), cd = sh(c, 0.8), cl = sh(c, 1.1), rad = M(0x26282b, 0), glass = M(0x1b2830, 3), dk = M(0x2c2e31, 0), yel = M(0xc9a42e, 0);
  const EB = [0.7, 0.75], ET = [0.9, 0.9];
  const RF = spline([fsec(6.2, 0.06, 1.28, 1.36, 1.32, EB, ET), fsec(5.9, 0.52, 1.0, 1.62, 1.3, EB, ET), fsec(5.4, 1.02, 0.72, 1.97, 1.3, EB, ET), fsec(4.7, 1.52, 0.5, 2.3, 1.35, EB, ET), fsec(3.8, 1.82, 0.44, 2.42, 1.4, EB, ET),
    fsec(1.5, 1.88, 0.42, 2.44, 1.4, EB, ET), fsec(-1.0, 1.88, 0.42, 2.44, 1.4, EB, ET), fsec(-2.6, 1.72, 0.78, 2.44, 1.62, EB, ET), fsec(-4.2, 1.2, 1.52, 2.46, 2.0, EB, ET), fsec(-5.4, 0.6, 2.04, 2.5, 2.28, EB, ET), fsec(-6.12, 0.14, 2.3, 2.52, 2.42, EB, ET)], 3);
  g.loft(RF, c, { crease: 42, cf: (i, j) => {
    const z = (RF[i][0][2] + RF[i + 1][0][2]) / 2;
    if (z > 5.55) return rad;
    if (z > 4.8 && z < 5.42 && j >= 5 && j <= 10) return glass;
    if (z < -1.4 && z > -1.75) return acc;
    return j < 3 || j > 12 ? cd : null;
  } });
  // wing centre fairing
  g.box(0, 2.3, 0.62, 1.5, 0.24, 2.7, c, { b: 0.1, t: [0.8, 0.9] });
  g.sym(s => {
    wing(g, [{ p: [0, 2.36, 1.58], c: 1.95, t: 0.15, cam: 0.02 }, { p: [2.6, 2.4, 1.52], c: 1.78, t: 0.15, cam: 0.02 }, { p: [7.84, 2.56, 1.2], c: 0.94, t: 0.12, cam: 0.02 }, { p: [8.0, 2.57, 1.06], c: 0.6, t: 0.08 }], c,
      { sub: 2, cf: (i, j) => (j === 0 ? cd : j === 5 || j === 6 ? dk : null) });
    // engine nacelles, propellers, exhausts
    for (const x of [2.12, 4.28]) {
      g.lathe([[0, 0], [0.2, 0.06], [0.3, 0.5], [0.33, 1.35], [0.3, 1.86], [0.21, 2.02], [0.21, 2.1], [0, 2.1]], c, { at: [x, 2.2, 0.66], ax: 'z', n: 12, cs: [cd, c, c, c, cl, dk, dk] });
      g.box(x, 1.98, 2.52, 0.3, 0.1, 0.24, dk, { b: 0.03 });
      prop(g, x, 2.2, 2.78, 0.84, 4, dk, { hub: 0.1, tip: yel, bw: 0.15, ph: 0.4 + x });
      g.keep(() => g.quad([x - 0.12, 1.93, 0.7], [x + 0.12, 1.93, 0.7], [x + 0.1, 1.9, 1.1], [x - 0.1, 1.9, 1.1], rad));
    }
    // external tank between the engines
    g.box(3.2, 2.0, 1.0, 0.07, 0.3, 0.9, c, { b: 0 });
    g.lathe([[0, -1.0], [0.14, -0.86], [0.24, -0.4], [0.24, 0.5], [0.15, 0.95], [0, 1.1]], cl, { at: [3.2, 1.86, 1.1], ax: 'z', n: 10 });
    // tailplane
    wing(g, [{ p: [0, 2.52, -4.92], c: 1.3, t: 0.11 }, { p: [3.0, 2.58, -5.42], c: 0.66, t: 0.1 }, { p: [3.1, 2.58, -5.5], c: 0.42, t: 0.07 }], c, { cf: (i, j) => (j === 0 ? cd : j === 5 || j === 6 ? dk : null) });
    // main gear sponson with tandem wheels
    g.sph(0.96, 0.64, 0.45, 0.3, 0.36, 1.95, c, { n: 8, m: 7, cf: (i, j) => (i > 4 ? cd : null) });
    for (const z of [0.95, 0.0]) g.lathe([[0, -0.1], [0.17, -0.1], [0.25, -0.04], [0.25, 0.04], [0.17, 0.1], [0, 0.1]], TYRE, { at: [1.0, 0.25, z], ax: 'x', n: 9, cs: [STRUT, TYRE, TYRE, TYRE, STRUT] });
    // cabin portholes and paratroop door
    g.keep(() => { for (const z of [3.2, 2.3, -0.4]) g.at([0.938, 1.62, z], [0, Math.PI / 2, 0], () => g.ring(0, 0, 0, 0, 0, glass, 3)); g.quad([0.94, 1.0, -1.1], [0.94, 1.0, -1.9], [0.93, 1.95, -1.9], [0.93, 1.95, -1.1], cd); });
    for (const z of [3.2, 2.3, -0.2]) g.keep(() => g.quad([0.945, 1.52, z + 0.11], [0.945, 1.52, z - 0.11], [0.94, 1.74, z - 0.11], [0.94, 1.74, z + 0.11], glass));
    g.box(8.0, 2.55, 0.8, 0.03, 0.03, 0.12, s > 0 ? NAVR : NAVG, { b: 0 });
  });
  // fin with dorsal fillet
  wing(g, [{ p: [0, 2.42, -2.7], c: 3.3, t: 0.035, up: [1, 0, 0] }, { p: [0, 2.95, -4.15], c: 2.0, t: 0.07, up: [1, 0, 0] }, { p: [0, 5.26, -5.08], c: 1.06, t: 0.1, up: [1, 0, 0] }], c,
    { sub: 2, cf: (i, j) => (i === 3 && (j === 2 || j === 9 || j === 1 || j === 10) ? acc : j === 0 || j === 11 ? cd : j === 5 || j === 6 ? dk : null) });
  // nose gear, antennas, ramp line
  gear(g, 0, 0.62, 4.6, 0.19, { twin: true });
  g.thin(() => { g.tube([0, 2.44, 3.4], [0, 2.7, 3.3], 0.02, dk, { n: 3 }); g.tube([0, 2.44, -0.9], [0, 2.66, -1.0], 0.02, dk, { n: 3 }); });
  g.box(0, 5.27, -5.7, 0.05, 0.05, 0.08, NAVR, { b: 0 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 6], height: 5.3, bake: BAKE };
};

// ═════════════════════════════ flying-wing stealth bomber (B-2 class): saw-tooth trailing edge ═════════════════════════════
AIR.b2 = p => {
  const g = new G(), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0), c = M(0x3e4247, 0), cd = M(0x2f3236, 0), cl = M(0x4c5156, 0), duct = M(0x101112, 0), glass = M(0x1a2228, 3);
  const YC = 0.64, le = x => 3.4 - 0.65 * x, TE = [[0, -2.0], [1.6, -0.9], [3.0, -1.86], [4.6, -0.76], [7.2, -2.5], [8.0, -1.82]];
  const te = x => { for (let i = 0; i < TE.length - 1; i++) if (x <= TE[i + 1][0]) { const a = TE[i], b = TE[i + 1]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return TE[TE.length - 1][1]; };
  const thick = x => 0.64 * Math.exp(-x * x / 3.2) + 0.2 * Math.exp(-x * x / 30) + 0.05;
  const st = [0, 0.55, 1.1, 1.6, 2.3, 3.0, 3.8, 4.6, 5.9, 7.2, 7.62, 7.96].map(x => { const ch = le(x) - te(x); return { p: [x, YC, le(x)], c: ch, t: Math.min(0.2, thick(x) / ch) }; });
  g.sym(s => {
    wing(g, st, c, { cf: (i, j) => (j === 5 || j === 6 ? cd : j === 0 ? cl : null) });
    // engine hump with a serrated buried intake and exhaust trough
    const RE = spline([fsec(1.62, 1.25, 0.72, 0.99, 0.76, [1, 1], [0.6, 0.7], 12, 2.0), fsec(0.8, 1.36, 0.66, 1.06, 0.74, [1, 1], [0.7, 0.8], 12, 2.0), fsec(-0.2, 1.2, 0.64, 0.96, 0.72, [1, 1], [0.8, 0.9], 12, 2.0), fsec(-1.0, 0.8, 0.62, 0.78, 0.68, [1, 1], [0.9, 1.0], 12, 2.0)], 2);
    g.loft(RE, c, { crease: 45, eb0: 0.03, c0: duct, cap1: false });
    g.keep(() => { g.quad([1.55, 0.79, -0.95], [1.5, 0.76, -1.6], [2.5, 0.74, -1.6], [2.45, 0.77, -0.95], duct); for (let k = 0; k < 4; k++) g.tri([1.45 + k * 0.28, 0.9, 1.63], [1.73 + k * 0.28, 0.9, 1.63], [1.59 + k * 0.28, 0.8, 1.9], cd); });
    g.box(7.96, YC, -1.9, 0.03, 0.03, 0.1, s > 0 ? NAVR : NAVG, { b: 0 });
  });
  // crew hump with cockpit windows
  const RC = spline([fsec(3.02, 0.3, 0.6, 0.74, 0.64, [1, 1], [0.8, 1.2]), fsec(2.35, 1.1, 0.6, 1.06, 0.7, [1, 1], [0.8, 1.0]), fsec(1.3, 1.5, 0.6, 1.24, 0.72, [1, 1], [0.8, 0.9]), fsec(0.1, 1.4, 0.6, 1.17, 0.7, [1, 1], [0.8, 0.9]), fsec(-1.0, 0.9, 0.6, 0.95, 0.66, [1, 1], [0.8, 0.9]), fsec(-1.9, 0.2, 0.6, 0.7, 0.62, [1, 1], [0.9, 0.9])], 2);
  g.loft(RC, c, { crease: 45, cf: (i, j) => { const z = (RC[i][0][2] + RC[i + 1][0][2]) / 2; return z > 2.05 && z < 2.65 && (j === 5 || j === 6 || j === 9 || j === 10) ? glass : j === 7 || j === 8 ? cd : null; } });
  g.keep(() => g.sym(() => g.quad([0.3, 1.262, 0.9], [0.3, 1.25, 0.3], [0.62, 1.2, 0.3], [0.62, 1.21, 0.9], acc)));
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.3, 0], height: 1.3, bake: BAKE };
};
