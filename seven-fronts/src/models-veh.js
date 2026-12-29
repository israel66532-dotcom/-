// Seven Fronts — models v2: Israeli / US ground vehicles.
import { G, M, C, mix, sh, S, glow, rng, ell, sup, sec, rr, r6, chamf, spline, smoothPath, fillet } from './models-core.js';
import { pal, tint, trackRun, roadWheel, steelWheel, sprocket, tyre, tankGun, cannon, mgun, antenna, hatch, scope, lamp, smokeBank, stowBox, jerry, roll, grille, grab } from './models-kit.js';

export const VEH = {};
const hexS = (s, b = 0.035) => chamf(r6(s[0], s[1], s[2], s[3], s[4], s[5], s[6]), b);

// heavy tank chassis shared by the main battle tank and the heavy APC (front engine, rear door)
function heavyChassis(g, P, R, o = {}) {
  const k = o.k ?? 1, kx = o.kx ?? 1;
  const WR = o.wr ?? 0.35, TH = 0.05, PAD = 0.035, yW = WR + TH + PAD, XC = 1.12 * kx, TW = 0.5;
  const road = [-1.8, -1.13, -0.46, 0.21, 0.88, 1.55].map(z => [z * k, yW, WR]);
  const wheels = [[2.2 * k, 0.56, 0.26], ...road, [-2.28 * k, 0.56, 0.27]];
  const rw = roadWheel(WR, 0.2, P, { c: P.mid, arc: o.arc ?? 224, n: o.arc === 0 ? 10 : 7 }), sp = sprocket(0.26, 0.2, P), idl = steelWheel(0.27, 0.2, P, { c: P.deep, rim: P.iron });
  g.sym(() => {
    trackRun(g, wheels, { x: XC, w: TW, pitch: 0.265, th: TH, pad: PAD, m: P.track, mp: P.pad, skip: (z, y) => y > 0.66 && z > -2.02 * k && z < 1.95 * k });
    g.quad([XC - TW / 2, PAD + TH, -1.9 * k], [XC - TW / 2, PAD + TH, 1.7 * k], [XC + TW / 2, PAD + TH, 1.7 * k], [XC + TW / 2, PAD + TH, -1.9 * k], sh(P.track, 0.7));
    for (const [z, y] of road) g.put(rw, [XC - 0.07, y, z]);
    g.put(sp, [XC - 0.07, 0.56, 2.2 * k]); g.put(idl, [XC - 0.07, 0.56, -2.28 * k]);
    // hull side wall behind the wheels
    g.box(0.84 * kx, 0.3, -0.1 * k, 0.06, 0.62, 4.5 * k, P.under, { b: 0 });
  });
  // lower tub between the tracks with the pointed lower nose
  g.prof([[-2.62, 0.56], [-2.48, 0.36], [2.08, 0.36], [2.7, 0.7], [2.7, 0.78], [-2.62, 0.95]].map(q => [q[0] * k, q[1]]), -0.87 * kx, 0.87 * kx, P.under, { b: 0.03, cf: i => (i === 2 || i === 3 ? P.mid : i === 5 ? P.main : null) });
  return { XC, TW, road, yW };
}
// side skirts: separate plates with a scalloped lower edge (call inside sym)
function skirts(g, P, R, o) {
  const { x, z0, z1, n, yT, yB } = o, st = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const a = z0 + i * st + 0.012, b = a + st - 0.024, m = tint(R, o.m || P.main, 0.07), d = o.drop ? o.drop(i) : 0, yb = yB + d;
    g.prof([[a, yT], [b, yT], [b, yb + 0.09], [b - 0.07, yb], [a + 0.07, yb], [a, yb + 0.09]], x, x + 0.05, m, { b: 0.014, n0: true, crease: 20 });
  }
}

// headlight clusters with guards, tow shackles, mud flaps (inside sym); gy(z) = glacis height, GA = glacis pitch
function noseFittings(g, P, gy, GA) {
  g.at([1.02, gy(2.42), 2.42], [GA, 0, 0], () => {
    g.box(0, 0, 0, 0.3, 0.1, 0.16, P.deep, { nb: true });
    lamp(g, -0.06, 0.055, 0.07, 0.04, P.gun, P.lampW, { d: 0.03 }); lamp(g, 0.07, 0.055, 0.07, 0.03, P.gun, P.lampA, { d: 0.03 });
    grab(g, [-0.16, 0, 0.1], [0.16, 0, 0.1], 0.14, P, { r: 0.012 });
  });
  g.box(0.5, 0.56, 2.66, 0.09, 0.14, 0.12, P.gun);
  g.box(1.13, 0.5, 2.7, 0.5, 0.26, 0.03, P.rubber, { b: 0 });
}

// ═════════════════════════════ MERKAVA — main battle tank ═════════════════════════════
VEH.merkava = p => {
  const P = pal(p), g = new G(), t = new G(), R = rng(11);
  heavyChassis(g, P, R);
  // ── upper hull: deck at 1.18, long shallow glacis down to the nose ──
  const TOP = 1.18, gy = z => (z <= 1.0 ? TOP : TOP - (z - 1.0) * 0.36 / 1.72);        // glacis height
  const GA = Math.atan2(0.36, 1.72);
  g.loft([[-2.7, 2.6, 0.95, 2.72, 1.02, 2.46, 1.12], [-2.52, 2.7, 0.93, 2.78, 1.02, 2.6, TOP], [1.0, 2.7, 0.93, 2.78, 1.02, 2.6, TOP],
    [2.2, 2.7, 0.92, 2.76, 0.94, 2.5, gy(2.2)], [2.56, 2.66, 0.8, 2.7, 0.82, 2.4, gy(2.56)], [2.72, 2.5, 0.72, 2.54, 0.76, 2.3, gy(2.72)]].map(s => hexS(s, 0.03)), P.main, { crease: 34, eb: 0.025 });
  // engine deck hump (right side) with louvres, exhaust outlet on the hull side
  g.at([-0.58, gy(1.75), 1.75], [GA, 0, 0], () => {
    g.box(0, -0.02, 0, 1.2, 0.09, 1.25, tint(R, P.main), { b: 0.03, t: [0.94, 0.92] });
    grille(g, -0.12, 0.07, -0.18, 0.7, 0.5, 6, P.mid, P);
    g.box(0.36, 0.07, 0.3, 0.26, 0.02, 0.3, P.mid, { nb: true });
  });
  g.box(-1.36, 0.99, 1.25, 0.1, 0.16, 0.62, P.deep);
  g.at([-1.415, 1.01, 1.25], [0, -Math.PI / 2, 0], () => g.cells(0, 0, 0, 0.5, 0.12, 5, 1, sh(P.under, 0.5), { gap: 0.3 }));
  // driver's hatch (left) and periscopes
  g.at([0.6, gy(1.5), 1.5], [GA, 0, 0], () => {
    g.box(0, 0, 0, 0.62, 0.05, 0.56, tint(R, P.main), { b: 0.018, nb: true });
    for (const dx of [-0.2, 0, 0.2]) scope(g, dx, 0.02, 0.36, dx * -0.9, P, { w: 0.15, h: 0.08, d: 0.09 });
    grab(g, [-0.18, 0.05, -0.12], [0.18, 0.05, -0.12], 0.04, P);
  });
  // glacis centre splash strip, headlights with guards, tow shackles
  g.at([0, gy(2.05), 2.05], [GA, 0, 0], () => g.box(0, 0, 0, 2.3, 0.03, 0.06, P.mid, { nb: true }));
  g.sym(() => {
    noseFittings(g, P, gy, GA);
    skirts(g, P, R, { x: 1.385, z0: -2.62, z1: 2.3, n: 7, yT: 1.0, yB: 0.47 });
    g.box(1.395, 0.98, -0.16, 0.06, 0.05, 4.92, P.mid);
  });
  // ── rear: door, baskets, lights ──
  g.box(0, 0.5, -2.72, 0.74, 0.56, 0.06, tint(R, P.main), { b: 0.02 });
  g.box(0.22, 0.74, -2.76, 0.12, 0.03, 0.03, P.gun, { b: 0 });
  g.quad([-0.1, 0.86, -2.752], [-0.26, 0.86, -2.752], [-0.26, 0.96, -2.752], [-0.1, 0.96, -2.752], P.glass);
  g.sym(() => {
    g.box(0.86, 0.6, -2.84, 0.62, 0.36, 0.26, P.deep, { b: 0.02 });
    g.at([0.86, 0.6, -2.972], [0, Math.PI, 0], () => { g.cells(0, 0, 0, 0.62, 0.36, 5, 1, P.mid, { gap: 0.82, gapy: 0 }); g.cells(0, 0.16, 0.001, 0.62, 0.04, 1, 1, P.mid, { gap: 0, gapy: 0 }); });
    roll(g, [0.6, 1.02, -2.84], [1.12, 1.02, -2.84], 0.09, P.tarp, P);
    lamp(g, 1.26, 1.04, -2.74, 0.035, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
  });
  g.box(0, 0.4, -2.74, 0.16, 0.1, 0.14, P.gun);
  // tow cable along the left deck edge, tools
  g.thin(() => g.pipe(fillet([[1.18, TOP + 0.03, -2.2], [1.24, TOP + 0.03, -1.4], [1.24, TOP + 0.03, 0.6], [1.12, TOP + 0.02, 0.92]], 0.2, 2), 0.022, P.iron, { n: 4 }));
  g.box(-1.16, TOP, -1.9, 0.1, 0.04, 0.9, P.wood, { nb: true });
  g.box(-1.16, TOP, -1.38, 0.16, 0.05, 0.14, P.gun, { nb: true });
  // turret ring collar
  g.lathe([[1.02, 0], [1.02, 0.05], [0.96, 0.06]], P.deep, { at: [0, TOP - 0.01, -0.45], n: 16 });

  // ── turret: long flat wedge, widest behind the ring ──
  const TS = [
    [-1.88, [[0, 0.3], [0.86, 0.3], [1.06, 0.46], [0.9, 0.7], [0, 0.72]]],
    [-1.45, [[0, 0.22], [1.0, 0.22], [1.24, 0.42], [1.0, 0.76], [0, 0.78]]],
    [-0.95, [[0, 0.04], [1.1, 0.04], [1.33, 0.38], [0.98, 0.78], [0, 0.8]]],
    [-0.2, [[0, 0.04], [1.08, 0.04], [1.34, 0.36], [0.9, 0.76], [0, 0.78]]],
    [0.62, [[0, 0.04], [0.86, 0.04], [1.14, 0.33], [0.66, 0.64], [0, 0.66]]],
    [1.4, [[0, 0.08], [0.52, 0.08], [0.74, 0.29], [0.42, 0.49], [0, 0.5]]],
    [1.96, [[0, 0.15], [0.32, 0.15], [0.42, 0.27], [0.3, 0.385], [0, 0.39]]],
  ];
  const tm = [0, 0, 0, 0, 0, 0].map(() => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].map(() => tint(R, P.main, 0.05)));
  t.loft(TS.map(([z, h]) => chamf(sec(z, h), 0.028)), P.main, { crease: 34, eb: 0.03, cf: (i, j) => tm[i][j >> 1 << 1] });
  // gun cradle shroud + barrel
  t.lathe([[0.2, 0], [0.19, 0.1], [0.15, 0.3], [0.13, 0.32], [0, 0.32]], P.canvas, { at: [0, 0.3, 1.9], ax: 'z', n: 10 });
  tankGun(t, 0, 0.3, 2.14, 2.76, 0.074, P.mid, P);
  // roof: commander's hatch + panoramic sight (right), loader's hatch + MG (left), gunner's sight housing
  hatch(t, -0.5, 0.775, -0.5, 0.3, tint(R, P.main), P);
  hatch(t, 0.46, 0.775, -0.62, 0.26, tint(R, P.main), P);
  t.lathe([[0.13, 0], [0.13, 0.16], [0.1, 0.18]], P.deep, { at: [-0.62, 0.74, 0.1], n: 8 });
  t.box(-0.62, 0.92, 0.1, 0.26, 0.24, 0.24, P.mid, { b: 0.035 });
  t.quad([-0.72, 0.97, 0.222], [-0.52, 0.97, 0.222], [-0.52, 1.12, 0.222], [-0.72, 1.12, 0.222], P.glass);
  t.box(-0.42, 0.66, 0.86, 0.34, 0.2, 0.42, P.mid, { b: 0.03, t: [0.9, 0.8], s: [0, -0.03] });
  t.quad([-0.55, 0.72, 1.062], [-0.29, 0.72, 1.062], [-0.3, 0.83, 1.03], [-0.54, 0.83, 1.03], P.glass);
  for (const a of [-0.5, 0, 0.5]) scope(t, -0.5 + Math.sin(a) * 0.4, 0.765, -0.5 + Math.cos(a) * 0.4, a, P, { w: 0.14, h: 0.07, d: 0.08 });
  t.tube([0.46, 0.8, -0.3], [0.46, 0.98, -0.26], 0.03, P.gun, { n: 5, caps: false });
  mgun(t, 0.46, 1.02, -0.2, P, { L: 0.56 });
  // active protection: flat radar panels on the four corners, launcher boxes on the sides
  t.sym(() => {
    t.at([1.1, 0.42, 0.56], [-0.5, 1.08, 0], () => { t.box(0, -0.15, 0, 0.5, 0.3, 0.05, P.deep); t.box(0, -0.12, 0.028, 0.42, 0.24, 0.02, M(0x6f7466, 0)); });
    t.at([1.26, 0.46, -1.3], [-0.42, 1.9, 0], () => { t.box(0, -0.15, 0, 0.48, 0.3, 0.05, P.deep); t.box(0, -0.12, 0.028, 0.4, 0.24, 0.02, M(0x6f7466, 0)); });
    t.box(1.22, 0.52, -0.42, 0.2, 0.2, 0.46, P.mid, { b: 0.03, r: [0, 0, -0.3] });
    t.tube([1.3, 0.68, -0.52], [1.36, 0.78, -0.3], 0.06, P.gun, { n: 6, c1: sh(P.gun, 0.4), cap0: false });
    smokeBank(t, 0.86, 0.3, 1.02, 0.62, P, { n: 3, rows: 2 });
    antenna(t, 0.86, 0.72, -1.72, 1.25, P, { lean: [0.02, -0.14] });
    // lifting eyes
    t.box(0.74, 0.7, 0.3, 0.05, 0.05, 0.1, P.gun, { nb: true });
  });
  // rear bustle basket with stowage, team panel, chain-and-ball curtain underneath
  t.box(0, 0.3, -2.12, 1.86, 0.34, 0.44, P.deep, { b: 0.03 });
  t.at([0, 0.3, -2.343], [0, Math.PI, 0], () => { t.cells(0, 0, 0, 1.86, 0.34, 9, 1, P.mid, { gap: 0.88, gapy: 0 }); t.cells(0, 0.2, 0.001, 1.86, 0.03, 1, 1, P.mid, { gap: 0, gapy: 0 }); });
  roll(t, [-0.84, 0.72, -1.96], [-0.05, 0.72, -1.96], 0.08, P.tarp, P);
  roll(t, [0.08, 0.7, -2.16], [0.84, 0.7, -2.16], 0.08, P.canvas, P);
  stowBox(t, 0.5, 0.64, -1.98, 0.5, 0.14, 0.2, P.mid, P, { latch: false });
  t.keep(() => { t.box(0, 0.38, -2.356, 0.5, 0.2, 0.012, P.acc, { b: 0 }); t.box(-0.45, 0.642, -2.12, 0.62, 0.012, 0.36, P.acc, { b: 0, nb: true }); });
  t.thin(() => {
    for (let i = 0; i < 15; i++) {
      const x = -0.84 + i * 0.12, l = 0.2 + (i % 2) * 0.03;
      t.tube([x, 0.3, -2.26], [x, 0.3 - l, -2.26], 0.012, P.iron, { n: 3, caps: false });
      t.sph(x, 0.3 - l - 0.03, -2.26, 0.04, 0.04, 0.04, P.iron, { n: 4, m: 2 });
    }
  });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.2, -0.45], t]], muzzle: [0, 0.3, 4.9], height: 2.35 };
};

// ═════════════════════════════ NAMER — heavy APC on the tank chassis ═════════════════════════════
VEH.namer = p => {
  const P = pal(p), g = new G(), t = new G(), R = rng(23);
  const KX = 0.955, KZ = 0.9;
  heavyChassis(g, P, R, { k: KZ, kx: KX, wr: 0.295 });
  const TOP = 1.84, gy = z => (z <= 0.55 ? TOP : z <= 1.25 ? TOP - (z - 0.55) * 0.48 / 0.7 : 1.36 - (z - 1.25) * 0.36 / 1.0);
  const GA = Math.atan2(0.36, 1.0), FA = Math.atan2(0.48, 0.7);
  const hm = [0, 0, 0, 0, 0, 0, 0].map(() => [0, 0, 0, 0, 0, 0].map(() => tint(R, P.main, 0.045)));
  g.at([0, 0, 0], null, () => {
  g.loft([[-2.7, 2.56, 0.95, 2.66, 1.2, 2.42, 1.74], [-2.5, 2.7, 0.93, 2.78, 1.2, 2.56, TOP], [0.55, 2.7, 0.93, 2.78, 1.2, 2.56, TOP], [1.25, 2.7, 0.93, 2.78, 1.1, 2.5, 1.36],
    [2.25, 2.7, 0.92, 2.76, 0.95, 2.48, gy(2.25)], [2.58, 2.66, 0.8, 2.7, 0.83, 2.4, gy(2.58) - 0.02], [2.72, 2.5, 0.72, 2.54, 0.76, 2.3, 0.82]].map(s => hexS(s, 0.035)), P.main, { crease: 34, eb: 0.025, cf: (i, j) => hm[i][j >> 1] });
  g.sym(() => {
    noseFittings(g, P, gy, GA);
    skirts(g, P, R, { x: 1.385, z0: -2.62, z1: 2.3, n: 7, yT: 1.0, yB: 0.47 });
    g.box(1.395, 0.98, -0.16, 0.06, 0.05, 4.92, P.mid);
    // add-on armour modules on the upper sides, leaning with the plate
    for (let i = 0; i < 3; i++) g.at([1.372, 1.24, -1.86 + i * 0.93], [0, 0, 0.171], () => g.box(0.03, 0, 0, 0.07, 0.56, 0.88, tint(R, P.main, 0.07), { b: 0.02 }));
    // active protection radar panels on the corners
    g.at([1.22, 1.5, 0.86], [-0.2, 0.95, 0], () => { g.box(0, 0, 0, 0.44, 0.3, 0.05, P.deep); g.box(0, 0.03, 0.028, 0.37, 0.24, 0.02, M(0x6f7466, 0)); });
    g.at([1.26, 1.42, -2.56], [-0.12, 2.5, 0], () => { g.box(0, 0, 0, 0.44, 0.3, 0.05, P.deep); g.box(0, 0.03, 0.028, 0.37, 0.24, 0.02, M(0x6f7466, 0)); });
    antenna(g, 1.08, TOP, -2.3, 1.2, P, { lean: [0.03, -0.12] });
    lamp(g, 1.2, 1.5, -2.72, 0.035, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
    // rear side stowage lockers
    g.box(0.98, 0.56, -2.8, 0.5, 0.5, 0.16, P.deep, { b: 0.02 });
    g.box(0.98, 0.8, -2.885, 0.3, 0.03, 0.02, P.gun);
    // roof troop hatches
    g.box(0.52, TOP, -1.72, 0.62, 0.045, 0.7, tint(R, P.main), { b: 0.018, nb: true });
    grab(g, [0.4, TOP + 0.045, -1.5], [0.64, TOP + 0.045, -1.5], 0.04, P);
    g.box(0.84, TOP, -1.72, 0.05, 0.06, 0.2, P.deep, { nb: true });
  });
  // engine louvres and exhaust (right side of the front plate), driver's hatch (left)
  g.at([-0.62, gy(1.72), 1.72], [GA, 0, 0], () => { g.box(0, -0.02, 0, 1.1, 0.08, 0.8, tint(R, P.main), { b: 0.03, t: [0.94, 0.9] }); grille(g, 0, 0.06, 0, 0.8, 0.52, 6, P.mid, P); });
  g.box(-1.36, 1.0, 1.3, 0.1, 0.16, 0.6, P.deep);
  g.at([-1.415, 1.02, 1.3], [0, -Math.PI / 2, 0], () => g.cells(0, 0, 0, 0.5, 0.12, 5, 1, sh(P.under, 0.5), { gap: 0.3 }));
  g.at([0.62, gy(0.9), 0.9], [FA, 0, 0], () => {
    g.box(0, 0, 0, 0.6, 0.05, 0.5, tint(R, P.main), { b: 0.018, nb: true });
    for (const dx of [-0.2, 0, 0.2]) scope(g, dx, 0.02, 0.33, dx * -0.9, P, { w: 0.15, h: 0.08, d: 0.09 });
  });
  g.at([0, gy(2.0), 2.0], [GA, 0, 0], () => g.box(0, 0, 0, 2.3, 0.03, 0.06, P.mid, { nb: true }));
  g.box(-0.74, TOP, -1.0, 0.7, 0.2, 0.5, P.mid, { b: 0.03, nb: true });
  grille(g, -0.74, TOP + 0.2, -1.0, 0.5, 0.3, 4, P.deep, P);
  stowBox(g, 0.9, TOP, -0.72, 0.4, 0.16, 0.7, P.mid, P, { latch: false });
  roll(g, [0.86, TOP + 0.24, -1.04], [0.86, TOP + 0.24, -0.4], 0.075, P.tarp, P);
  // rear ramp with door and vision port, tow hitch
  g.box(0, 0.5, -2.73, 1.3, 1.16, 0.07, tint(R, P.main), { b: 0.025 });
  g.box(-0.2, 0.6, -2.775, 0.6, 0.9, 0.03, tint(R, P.main, 0.08), { b: 0.012 });
  g.quad([-0.08, 1.24, -2.792], [-0.32, 1.24, -2.792], [-0.32, 1.36, -2.792], [-0.08, 1.36, -2.792], P.glass);
  g.box(0.02, 1.0, -2.8, 0.03, 0.14, 0.03, P.gun);
  g.box(0, 0.4, -2.74, 0.16, 0.1, 0.14, P.gun);
  g.keep(() => g.box(0.46, 1.3, -2.77, 0.3, 0.2, 0.012, P.acc, { b: 0 }));
  g.keep(() => g.box(-0.2, TOP, -1.86, 0.5, 0.012, 0.36, P.acc, { b: 0, nb: true }));
  }, [KX, 1, KZ]);
  // commander's cupola with vision blocks (right), turret ring
  g.lathe([[0.34, 0], [0.34, 0.1], [0.29, 0.14]], P.mid, { at: [-0.68, TOP, 0.26], n: 10 });
  hatch(g, -0.68, TOP + 0.12, 0.26, 0.26, tint(R, P.main), P, { n: 8 });
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62 - 0.3; scope(g, -0.68 + Math.sin(a) * 0.34, TOP + 0.02, 0.26 + Math.cos(a) * 0.34, a, P, { w: 0.15, h: 0.09, d: 0.08 }); }
  g.lathe([[0.62, 0], [0.62, 0.05], [0.56, 0.06]], P.deep, { at: [0.2, TOP - 0.01, -0.25], n: 14 });

  // ── unmanned turret: low faceted pod with a 30 mm cannon ──
  const TS = [
    [-0.78, [[0, 0.1], [0.44, 0.1], [0.56, 0.3], [0.44, 0.54], [0, 0.56]]],
    [-0.3, [[0, 0.05], [0.52, 0.05], [0.64, 0.3], [0.48, 0.6], [0, 0.62]]],
    [0.3, [[0, 0.05], [0.5, 0.05], [0.6, 0.3], [0.4, 0.58], [0, 0.6]]],
    [0.78, [[0, 0.12], [0.3, 0.12], [0.36, 0.32], [0.26, 0.48], [0, 0.49]]],
  ];
  t.loft(TS.map(([z, h]) => chamf(sec(z, h), 0.025)), P.main, { crease: 34, eb: 0.025, cf: (i, j) => tint(R, P.main, 0.04) });
  t.box(0, 0.26, 0.86, 0.3, 0.24, 0.2, P.mid, { b: 0.03 });
  cannon(t, 0, 0.38, 0.94, 1.56, 0.04, P.gun, P, { brake: 0.2, rb: 1.5 });
  t.lathe([[0.075, 0], [0.075, 0.5], [0.05, 0.52]], P.mid, { at: [0, 0.38, 0.96], ax: 'z', n: 8 });
  mgun(t, 0.3, 0.36, 0.72, P, { L: 0.5, box: false });
  // sight head, ammunition feed box, smoke dischargers, sensor mast
  t.box(-0.3, 0.58, 0.16, 0.26, 0.26, 0.3, P.mid, { b: 0.03, nb: true });
  t.quad([-0.4, 0.64, 0.312], [-0.2, 0.64, 0.312], [-0.2, 0.8, 0.312], [-0.4, 0.8, 0.312], P.glass);
  t.box(0.36, 0.56, -0.2, 0.34, 0.16, 0.56, tint(R, P.main, 0.08), { b: 0.025, nb: true });
  t.sym(() => { smokeBank(t, 0.6, 0.3, 0.34, 0.75, P, { n: 2, rows: 2 }); });
  t.tube([-0.1, 0.6, -0.5], [-0.1, 0.95, -0.5], 0.035, P.deep, { n: 6 });
  t.box(-0.1, 0.95, -0.5, 0.16, 0.12, 0.14, P.mid, { b: 0.02 });
  t.quad([-0.16, 0.98, -0.428], [-0.04, 0.98, -0.428], [-0.04, 1.05, -0.428], [-0.16, 1.05, -0.428], P.glass);
  t.keep(() => t.box(0, 0.34, -0.8, 0.4, 0.14, 0.012, P.acc, { b: 0 }));
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0.2, 1.84, -0.25], t]], muzzle: [0, 0.38, 2.5], height: 2.75 };
};

// ═════════════════════════════ D9 — armoured bulldozer ═════════════════════════════
VEH.d9 = p => {
  const P = pal(p), g = new G(), R = rng(37);
  const body = mix(P.main, M(0xb39a4a, 0), 0.22), bodyD = sh(body, 0.8);
  // ── high-drive tracks ──
  const IR = 0.38, TH = 0.05, PAD = 0.065, yI = IR + TH + PAD, XC = 0.86, TW = 0.56;
  const wheels = [[1.42, yI, IR], [-1.38, yI, IR], [-0.6, 1.24, 0.33]];
  const idl = steelWheel(IR, 0.24, P, { c: bodyD, rim: P.iron }), sp = sprocket(0.33, 0.22, P, { teeth: 9, c: bodyD });
  g.sym(() => {
    trackRun(g, wheels, { x: XC, w: TW, pitch: 0.245, th: TH, pad: PAD, m: P.track, mp: sh(P.track, 1.25), shoe: { padLen: 0.2, padTop: 0.5, padW: TW } });
    g.put(idl, [XC - 0.1, yI, 1.42]); g.put(idl, [XC - 0.1, yI, -1.38]); g.put(sp, [XC - 0.1, 1.24, -0.6]);
    // roller frame with guard plate, final drive housing
    g.prof([[-1.02, 0.22], [1.06, 0.22], [1.12, 0.46], [0.7, 0.7], [-0.75, 0.7], [-1.06, 0.46]], XC - 0.2, XC + 0.2, bodyD, { b: 0.03 });
    for (let i = 0; i < 6; i++) g.box(XC + 0.21, 0.26, -0.85 + i * 0.36, 0.02, 0.14, 0.2, P.iron);
    g.lathe([[0.2, 0], [0.2, 0.06], [0.12, 0.1], [0, 0.1]], body, { at: [XC + 0.14, 1.24, -0.6], ax: 'x', n: 8 });
    // push arm from the trunnion to the blade, tilt cylinder on top
    g.pipe([[1.22, 0.52, -0.3], [1.22, 0.42, 1.0], [1.22, 0.36, 1.86]], 0.1, body, { n: 4, roll: Math.PI / 4, el: [0.75, 1.1] });
    g.lathe([[0.15, 0], [0.15, 0.1], [0.08, 0.13], [0, 0.13]], bodyD, { at: [1.15, 0.52, -0.3], ax: 'x', n: 8 });
    g.tube([1.22, 0.66, 0.5], [1.22, 0.74, 1.3], 0.055, bodyD, { n: 6 });
    g.tube([1.22, 0.74, 1.3], [1.22, 0.8, 1.9], 0.03, P.chrome, { n: 5, caps: false });
    // fender platform beside the cab
    g.box(0.84, 1.72, -0.62, 0.6, 0.05, 1.56, bodyD, { b: 0.015 });
    g.box(0.9, 1.77, -1.05, 0.4, 0.26, 0.56, body, { b: 0.03, nb: true });
    // lift cylinders from the radiator guard to the blade
    g.tube([0.66, 1.5, 1.3], [0.74, 1.02, 1.72], 0.07, body, { n: 7 });
    g.tube([0.74, 1.02, 1.72], [0.8, 0.72, 1.96], 0.036, P.chrome, { n: 5, caps: false });
    g.box(0.66, 1.42, 1.22, 0.14, 0.2, 0.2, bodyD);
  });
  // ── main frame, engine hood, radiator guard ──
  g.box(0, 0.36, -0.1, 1.2, 0.72, 3.0, P.under, { b: 0.04 });
  g.loft([[0.1, 1.08, 1.0, 1.72], [1.24, 1.08, 1.0, 1.7]].map(([z, w, y0, y1]) => chamf(rr(z, w, y0, y1, w * 0.86), 0.05)), body, { crease: 34, caps: false });
  g.box(0, 0.6, 1.42, 1.3, 1.16, 0.4, body, { b: 0.05 });
  g.at([0, 0.74, 1.622], () => g.cells(0, 0, 0, 0.96, 0.84, 3, 5, sh(P.under, 0.45), { gap: 0.16, gapy: 0.3 }));
  g.sym(() => { g.at([0.552, 1.14, 0.68], [0, Math.PI / 2, 0], () => g.cells(0, 0, 0, 0.8, 0.4, 6, 1, sh(P.under, 0.5), { gap: 0.4, gapy: 0 })); });
  // exhaust stack and air pre-cleaner
  g.pipe(fillet([[0.26, 1.68, 0.78], [0.26, 2.4, 0.78], [0.26, 2.52, 0.62]], 0.1, 3), 0.065, P.iron, { n: 7, c1: sh(P.gun, 0.4) });
  g.lathe([[0.08, 0], [0.08, 0.2], [0.15, 0.22], [0.15, 0.36], [0.1, 0.42], [0, 0.42]], bodyD, { at: [-0.26, 1.7, 0.56], n: 8 });
  // ── armoured cab: narrow base between the sprockets, wider armoured box above ──
  const cab = (y, w, z0, z1) => chamf([[-w, y, z0], [w, y, z0], [w, y, z1], [-w, y, z1]].reverse(), 0.07);
  g.loft([cab(1.1, 0.52, -1.2, 0.12), cab(1.7, 0.52, -1.2, 0.12), cab(1.78, 0.8, -1.3, 0.2), cab(1.94, 0.8, -1.3, 0.2), cab(2.46, 0.68, -1.18, 0.06)], tint(R, body), { crease: 34, eb1: 0.03, cap0: false });
  g.box(0, 2.47, -0.56, 1.5, 0.06, 1.4, bodyD, { b: 0.02 });
  // armoured windows: front pair, sides, rear
  const win = (x, y, z, ry, rx, w, h) => g.at([x, y, z], [rx, ry, 0], () => { g.box(0, -0.03, 0, w + 0.08, h + 0.06, 0.04, bodyD); g.quad([-w / 2, 0, 0.022], [w / 2, 0, 0.022], [w / 2, h, 0.022], [-w / 2, h, 0.022], P.win); });
  win(-0.33, 2.03, 0.19, 0, -0.263, 0.46, 0.32); win(0.33, 2.03, 0.19, 0, -0.263, 0.46, 0.32);
  g.sym(() => { win(0.792, 2.03, -0.2, Math.PI / 2, -0.227, 0.52, 0.32); win(0.792, 2.03, -0.88, Math.PI / 2, -0.227, 0.52, 0.32); });
  win(0, 2.03, -1.292, Math.PI, -0.227, 0.86, 0.3);
  // roof kit: work lights, beacon, air-conditioning box, antenna, machine gun
  g.sym(() => { lamp(g, 0.56, 2.55, 0.1, 0.06, P.gun, P.lampW, { d: 0.07 }); });
  g.box(-0.3, 2.53, -0.86, 0.6, 0.16, 0.5, P.mid, { b: 0.03, nb: true });
  g.lathe([[0.05, 0], [0.05, 0.08], [0, 0.1]], P.lampA, { at: [0.5, 2.53, -1.1], n: 6 });
  antenna(g, -0.62, 2.53, -1.16, 1.0, P, { lean: [0, -0.1] });
  g.tube([0.3, 2.53, -0.3], [0.3, 2.68, -0.3], 0.03, P.gun, { n: 5, caps: false });
  mgun(g, 0.3, 2.72, -0.24, P, { L: 0.5 });
  g.keep(() => { g.sym(() => g.box(0.81, 1.8, -1.0, 0.012, 0.12, 0.4, P.acc, { b: 0 })); g.box(0.36, 2.53, -0.86, 0.44, 0.012, 0.34, P.acc, { b: 0, nb: true }); });
  // ── blade: curved mouldboard with side wings, cutting edge and rear ribs ──
  const bl = x => [[2.16, 0.02, x], [2.04, 0.24, x], [1.98, 0.56, x], [2.0, 0.9, x], [2.1, 1.16, x], [2.2, 1.3, x], [2.12, 1.32, x], [1.98, 1.16, x], [1.9, 0.9, x], [1.9, 0.56, x], [1.96, 0.24, x], [2.08, 0.02, x]].map(([z, y, xx]) => [xx, y, z]);
  const wear = [P.worn, mix(body, P.worn, 0.6), mix(body, P.worn, 0.35), mix(body, P.worn, 0.2), body, body, bodyD, bodyD, bodyD, bodyD, bodyD, P.worn];
  g.loft([-1.4, -0.7, 0, 0.7, 1.4].map(bl), body, { crease: 50, concave: true, cf: (i, j) => wear[j] });
  g.sym(() => {
    g.prof([[1.94, 0.02], [2.34, 0.02], [2.3, 0.5], [2.26, 1.32], [2.06, 1.32]], 1.4, 1.46, bodyD, { b: 0.012 });
    g.box(0.47, 0.3, 1.86, 0.1, 0.8, 0.12, bodyD);
    g.box(1.0, 0.3, 1.86, 0.1, 0.8, 0.12, bodyD);
  });
  g.box(0, 0.5, 1.84, 2.7, 0.12, 0.12, bodyD);
  g.box(0, 1.0, 1.86, 2.7, 0.1, 0.1, bodyD);
  g.box(0, 0.0, 2.13, 2.84, 0.12, 0.05, P.worn, { r: [-0.5, 0, 0] });
  // ── rear: fuel tank and single-shank ripper ──
  g.box(0, 0.86, -1.5, 1.24, 0.84, 0.5, body, { b: 0.05 });
  g.lathe([[0.06, 0], [0.06, 0.04], [0, 0.04]], P.gun, { at: [0.36, 1.7, -1.5], n: 6 });
  g.sym(() => { g.box(0.36, 0.72, -1.86, 0.12, 0.16, 0.5, bodyD, { r: [0.25, 0, 0] }); g.tube([0.36, 1.3, -1.74], [0.36, 0.9, -2.0], 0.05, bodyD, { n: 6 }); });
  g.box(0, 0.62, -2.04, 1.0, 0.26, 0.2, bodyD, { b: 0.03 });
  g.prof([[-2.0, 0.84], [-2.14, 0.84], [-2.2, 0.3], [-2.04, 0.04], [-1.9, 0.0], [-2.0, 0.32]], -0.07, 0.07, P.iron, { b: 0.015 });
  lamp(g, -0.4, 1.76, -1.3, 0.04, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 0.9, 2.3], height: 2.6 };
};
