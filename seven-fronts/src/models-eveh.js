// Seven Fronts — models v2: enemy ground vehicles and boat (Soviet-pattern armour, improvised gun trucks).
import { G, M, C, mix, sh, S, glow, rng, ell, sup, sec, rr, r6, chamf, spline, fillet } from './models-core.js';
import { pal, tint, trackRun, roadWheel, steelWheel, sprocket, tyre, tankGun, cannon, mgun, antenna, hatch, scope, lamp, smokeBank, stowBox, jerry, roll, grille, grab } from './models-kit.js';

export const EVEH = {};
const hexS = (s, b = 0.03) => chamf(r6(s[0], s[1], s[2], s[3], s[4], s[5], s[6]), b);
// enemy paint: sun-faded faction colour, bare steel tracks, rust
function epal(p) {
  const P = pal(p);
  P.body = M(mix(C(p.main), C(0x6f6a4d), 0.22), 0); P.bodyD = sh(P.body, 0.76); P.bodyL = sh(P.body, 1.13); P.sub = sh(mix(P.body, P.dark, 0.7), 0.6);
  P.rust = M(0x6b4630, 16); P.trackS = M(0x51463c, 4); P.trackP = M(0x3d352e, 4); P.skirt = M(0x2e2f2a, 4); P.irl = M(0x1d0d0d, 3); P.drum = M(mix(C(p.main), C(0x4a4b3a), 0.6), 0);
  return P;
}
// tracked chassis with all-steel tracks. o: { road:[z..], wr, ww, sp:[z,y,r] drive sprocket, id:[z,y,r] idler, ret:[z..], yr, xc, tw, pitch, half (hull half width), nose:[[z,y]..] tub profile, arc }
function sovChassis(g, P, o) {
  const TH = 0.045, PAD = 0.028, yW = o.wr + TH + PAD, ww = o.ww ?? 0.18;
  const road = o.road.map(z => [z, yW, o.wr]), ret = (o.ret || []).map(z => [z, o.yr, 0.09]);
  const wheels = [o.sp, ...road, o.id, ...ret];
  const rw = roadWheel(o.wr, ww, P, { c: P.body, arc: o.arc ?? 250, n: 8, hub: 0.34 }), sp = sprocket(o.sp[2], ww, P, { teeth: 12 }), idl = steelWheel(o.id[2], ww, P, { c: P.bodyD, rim: P.iron, n: 9 });
  const z0 = Math.min(o.sp[0], o.id[0]), z1 = Math.max(o.sp[0], o.id[0]);
  g.sym(() => {
    trackRun(g, wheels, { x: o.xc, w: o.tw, pitch: o.pitch ?? 0.2, th: TH, pad: PAD, m: P.trackS, mp: P.trackP, shoe: { padLen: 0.34, padTop: 0.8 }, skip: o.skip || ((z, y) => y > (o.ySkip ?? 0.74) && z > z0 + 0.1 && z < z1 - 0.1) });
    g.quad([o.xc - o.tw / 2, PAD + TH, z0 + 0.3], [o.xc - o.tw / 2, PAD + TH, z1 - 0.3], [o.xc + o.tw / 2, PAD + TH, z1 - 0.3], [o.xc + o.tw / 2, PAD + TH, z0 + 0.3], sh(P.trackS, 0.6));
    for (const [z, y] of road) g.put(rw, [o.xc - ww * 0.4, y, z]);
    g.put(sp, [o.xc - ww * 0.4, o.sp[1], o.sp[0]]); g.put(idl, [o.xc - ww * 0.4, o.id[1], o.id[0]]);
    g.box(o.half - 0.03, 0.3, (z0 + z1) / 2, 0.06, 0.6, z1 - z0, P.sub, { b: 0 });
  });
  g.prof(o.nose, -o.half, o.half, P.sub, { b: 0.03, cf: o.ncf });
  return { yW };
}

// ═════════════════════════════ T-72 pattern main battle tank ═════════════════════════════
EVEH.t72 = p => {
  const P = epal(p), g = new G(), t = new G(), R = rng(72);
  sovChassis(g, P, { road: [-1.72, -1.06, -0.4, 0.26, 0.92, 1.58], wr: 0.36, sp: [-2.38, 0.62, 0.29], id: [2.24, 0.6, 0.27], ret: [-1.3, -0.1, 1.1], yr: 0.82, xc: 1.1, tw: 0.46, half: 0.86,
    nose: [[-2.6, 0.6], [-2.45, 0.34], [1.75, 0.34], [2.62, 0.62], [2.62, 0.7], [-2.6, 0.98]], ncf: i => (i === 2 || i === 3 ? P.bodyD : i === 5 ? P.body : null) });
  // upper hull: flat deck, long glacis
  const TOP = 1.06, gy = z => (z <= 1.42 ? TOP : TOP - (z - 1.42) * 0.36 / 1.2), GA = Math.atan2(0.36, 1.2);
  g.loft([[-2.64, 1.98, 0.62, 2.06, 0.82, 1.96, 0.98], [-2.5, 2.0, 0.6, 2.1, 0.82, 2.0, TOP], [1.42, 2.0, 0.6, 2.1, 0.82, 2.0, TOP], [2.62, 1.9, 0.62, 1.92, 0.66, 1.9, 0.7]].map(s => hexS(s, 0.03)), P.body, { crease: 34, eb: 0.02 });
  // V-shaped splash board, driver's hatch and periscope, headlights with guards, tow hooks
  g.at([0, gy(1.95), 1.95], [GA, 0, 0], () => {
    for (const s of [-1, 1]) g.box(s * 0.44, 0, 0.05, 0.92, 0.09, 0.035, P.bodyD, { nb: true, r: [0, -s * 0.32, 0] });
    for (let i = 0; i < 4; i++) g.box(-0.72 + i * 0.48, 0, 0.42, 0.3, 0.035, 0.08, P.bodyD, { nb: true });
  });
  g.at([0, gy(1.5), 1.5], [GA, 0, 0], () => { g.lathe([[0.26, 0], [0.26, 0.04], [0.2, 0.06], [0, 0.06]], tint(R, P.body), { n: 10 }); scope(g, 0, 0.02, 0.33, 0, P, { w: 0.2, h: 0.08, d: 0.09 }); });
  g.sym(s => {
    g.at([0.66, gy(2.3), 2.3], [GA, 0, 0], () => { lamp(g, 0, 0.07, 0, 0.07, P.gun, s > 0 ? P.lampW : P.irl, { d: 0.08 }); grab(g, [-0.13, 0, 0.1], [0.13, 0, 0.1], 0.17, P, { r: 0.012 }); });
    g.box(0.45, 0.6, 2.6, 0.08, 0.12, 0.1, P.gun);
    // fenders with a raised lip, front mud flaps, rubber side skirts
    g.box(1.17, 0.98, -0.08, 0.42, 0.045, 5.0, P.body, { b: 0.012 });
    g.box(1.36, 0.96, -0.08, 0.035, 0.09, 5.0, P.bodyD, { b: 0 });
    g.box(1.17, 0.66, 2.44, 0.42, 0.34, 0.03, P.skirt, { b: 0, r: [0.25, 0, 0] });
    for (let i = 0; i < 5; i++) g.box(1.355, 0.58 + (i % 2) * 0.012, -1.78 + i * 0.86, 0.035, 0.4, 0.84, tint(R, P.skirt, 0.1), { b: 0, nb: true });
    lamp(g, 1.2, 1.03, -2.5, 0.035, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
  });
  // fender stowage: boxes on the right, flat fuel cells on the left
  for (const [z, d] of [[0.9, 0.9], [-0.15, 0.9], [-1.2, 0.85]]) stowBox(g, -1.17, 1.025, z, 0.34, 0.17, d, tint(R, P.body, 0.08), P, { latch: false });
  for (const [z, d] of [[1.0, 0.8], [0.05, 0.9], [-0.95, 0.9]]) { g.box(1.17, 1.025, z, 0.36, 0.15, d, tint(R, P.bodyD, 0.08), { b: 0.04 }); g.lathe([[0.04, 0], [0.04, 0.03], [0, 0.03]], P.gun, { at: [1.17, 1.175, z + d * 0.3], n: 5 }); }
  // exhaust outlet over the left fender, engine deck grilles
  g.box(1.2, 1.025, -1.86, 0.3, 0.16, 0.5, P.rust, { b: 0.03 });
  g.keep(() => g.quad([1.352, 1.05, -1.66], [1.352, 1.05, -2.06], [1.352, 1.16, -2.06], [1.352, 1.16, -1.66], M(0x0c0c0c, 0)));
  grille(g, 0, TOP, -1.55, 1.3, 0.55, 7, P.bodyD, P);
  grille(g, -0.45, TOP, -2.2, 0.75, 0.42, 5, P.bodyD, P);
  g.box(0.5, TOP, -2.2, 0.7, 0.035, 0.45, tint(R, P.body), { nb: true });
  // rear: two fuel drums on brackets, unditching log, tow cable
  for (const s of [-1, 1]) {
    g.lathe([[0, -0.44], [0.26, -0.44], [0.26, -0.16], [0.275, -0.14], [0.26, -0.12], [0.26, 0.12], [0.275, 0.14], [0.26, 0.16], [0.26, 0.44], [0, 0.44]], tint(R, P.drum, 0.1), { at: [s * 0.5, 1.1, -2.86], ax: 'x', n: 10 });
    g.box(s * 0.5, 0.86, -2.78, 0.06, 0.2, 0.2, P.bodyD, { b: 0 });
  }
  g.tube([-0.98, 0.72, -2.74], [0.98, 0.72, -2.74], 0.1, P.wood, { n: 7, c0: sh(P.wood, 1.3), c1: sh(P.wood, 1.3) });
  g.thin(() => g.pipe(fillet([[-0.7, TOP + 0.03, 1.2], [-0.9, TOP + 0.03, 0.9], [-0.9, TOP + 0.03, -0.4]], 0.15, 2), 0.02, P.iron, { n: 4 }));
  g.lathe([[0.98, 0], [0.98, 0.05], [0.92, 0.06]], P.bodyD, { at: [0, TOP - 0.01, 0.25], n: 16 });

  // ── turret: low cast dome, reactive armour bricks on the frontal arc ──
  t.at([0, 0, -0.06], null, () => t.lathe([[1.0, 0], [1.0, 0.1], [0.96, 0.25], [0.85, 0.4], [0.64, 0.52], [0.34, 0.585], [0, 0.6]], P.body, { n: 16, crease: 50 }), [1.04, 1, 1.2]);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 12; i++) {
    const a = (i - 5.5) * 0.235; if (Math.abs(a) < 0.2) continue;
    const rr2 = 1.0 - row * 0.07, x = Math.sin(a) * 1.04 * rr2, z = -0.06 + Math.cos(a) * 1.2 * rr2;
    t.at([x, 0.09 + row * 0.17, z], [-0.32 - row * 0.2, Math.atan2(Math.sin(a) / 1.04, Math.cos(a) / 1.2), 0], () => t.box(0, 0, 0.03, 0.2, 0.14, 0.06, tint(R, P.bodyD, 0.1), { b: 0, nb: true }));
  }
  // mantlet boot and the long 125 mm gun
  t.lathe([[0.19, 0], [0.18, 0.1], [0.13, 0.26], [0, 0.26]], P.canvas, { at: [0, 0.34, 0.92], ax: 'z', n: 9 });
  tankGun(t, 0, 0.34, 1.1, 3.45, 0.062, P.body, P, { fume: 0.46 });
  // infra-red searchlight right of the gun, coaxial MG port
  t.box(-0.46, 0.3, 0.95, 0.1, 0.16, 0.16, P.bodyD, { b: 0 });
  lamp(t, -0.46, 0.46, 1.0, 0.15, P.bodyD, P.irl, { d: 0.14, n: 9 });
  // commander's cupola with AA machine gun, gunner's hatch and sight
  t.lathe([[0.31, 0], [0.31, 0.13], [0.26, 0.17], [0, 0.17]], tint(R, P.body), { at: [-0.42, 0.5, -0.22], n: 10 });
  for (const a of [-0.7, 0, 0.7]) scope(t, -0.42 + Math.sin(a) * 0.27, 0.58, -0.22 + Math.cos(a) * 0.27, a, P, { w: 0.13, h: 0.07, d: 0.07 });
  t.tube([-0.42, 0.66, -0.5], [-0.42, 0.9, -0.44], 0.03, P.gun, { n: 5, caps: false });
  mgun(t, -0.42, 0.94, -0.36, P, { L: 0.72, s: 1.15, r: [-0.12, 0, 0] });
  hatch(t, 0.46, 0.535, -0.26, 0.27, tint(R, P.body), P);
  t.box(0.44, 0.55, 0.3, 0.2, 0.14, 0.22, P.bodyD, { b: 0.025 });
  t.quad([0.36, 0.59, 0.412], [0.52, 0.59, 0.412], [0.52, 0.67, 0.412], [0.36, 0.67, 0.412], P.glass);
  // smoke dischargers, stowage boxes, snorkel tube, antenna, wind sensor
  smokeBank(t, 0.9, 0.34, 0.42, 1.05, P, { n: 4, rows: 1 });
  smokeBank(t, -0.9, 0.34, 0.42, -1.05, P, { n: 4, rows: 1 });
  stowBox(t, 0.5, 0.1, -1.32, 0.6, 0.3, 0.3, tint(R, P.body, 0.08), P, { r: [0, 0.25, 0] });
  stowBox(t, -0.62, 0.1, -1.24, 0.42, 0.26, 0.28, tint(R, P.bodyD, 0.08), P, { r: [0, -0.4, 0] });
  t.tube([-0.3, 0.52, -1.36], [0.78, 0.5, -1.08], 0.1, P.bodyD, { n: 8, c0: P.gun, c1: P.gun });
  antenna(t, 0.7, 0.42, -0.86, 1.25, P, { lean: [0.03, -0.14] });
  t.keep(() => { t.box(0.5, 0.405, -1.32, 0.5, 0.012, 0.24, P.acc, { b: 0, nb: true, r: [0, 0.25, 0] }); });
  t.thin(() => { t.tube([0.1, 0.6, -0.7], [0.1, 0.82, -0.7], 0.014, P.gun, { n: 3 }); });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.1, 0.25], t]], muzzle: [0, 0.34, 4.55], height: 2.1 };
};

// ═════════════════════════════ BMP pattern infantry fighting vehicle ═════════════════════════════
EVEH.bmp = p => {
  const P = epal(p), g = new G(), t = new G(), R = rng(30);
  sovChassis(g, P, { road: [-1.62, -1.02, -0.42, 0.18, 0.78, 1.38], wr: 0.26, ww: 0.14, sp: [2.02, 0.52, 0.24], id: [-2.1, 0.5, 0.22], ret: [-1.2, 0, 1.0], yr: 0.7, xc: 1.02, tw: 0.3, pitch: 0.17, half: 0.84, ySkip: 0.64,
    nose: [[-2.42, 0.5], [-2.3, 0.3], [1.55, 0.3], [2.47, 0.7], [2.47, 0.74], [-2.42, 0.86]], ncf: i => (i === 2 || i === 3 ? P.bodyD : i === 5 ? P.body : null) });
  // hull: sponsons over the tracks, sloped upper sides, very shallow ribbed glacis running to a sharp prow
  const TOP = 1.14, gy = z => (z <= 0.86 ? TOP : TOP - (z - 0.86) * 0.4 / 1.62), GA = Math.atan2(0.4, 1.62);
  g.loft([[-2.46, 2.3, 0.84, 2.36, 0.92, 1.96, TOP - 0.02], [-2.38, 2.34, 0.82, 2.4, 0.92, 2.0, TOP], [0.86, 2.34, 0.82, 2.4, 0.92, 2.0, TOP], [2.48, 2.0, 0.7, 2.02, 0.72, 1.94, 0.74]].map(s => hexS(s, 0.025)), P.body, { crease: 34, eb: 0.02 });
  g.at([0, gy(1.62), 1.62], [GA, 0, 0], () => {
    for (let i = 0; i < 7; i++) g.box(-0.32, 0, -0.52 + i * 0.17, 1.1, 0.03, 0.045, P.bodyD, { b: 0, nb: true });
    g.box(0.1, 0, 0.72, 1.7, 0.035, 0.3, tint(R, P.body, 0.08), { b: 0.01, nb: true });           // folded trim vane
  });
  // driver (left front), commander behind with searchlight, engine louvres and exhaust on the right
  g.at([0.56, gy(1.05), 1.05], [GA, 0, 0], () => { g.lathe([[0.24, 0], [0.24, 0.035], [0.18, 0.055], [0, 0.055]], tint(R, P.body), { n: 9 }); for (const dx of [-0.16, 0, 0.16]) scope(g, dx, 0.01, 0.3, dx * -1.2, P, { w: 0.12, h: 0.06, d: 0.07 }); });
  g.lathe([[0.25, 0], [0.25, 0.07], [0.2, 0.1], [0, 0.1]], tint(R, P.body), { at: [0.56, TOP, 0.38], n: 9 });
  lamp(g, 0.56, TOP + 0.16, 0.56, 0.08, P.bodyD, P.irl, { d: 0.09 });
  grille(g, -0.5, TOP, 0.4, 0.7, 0.6, 6, P.bodyD, P);
  g.box(-1.14, 0.94, 0.5, 0.12, 0.16, 0.5, P.rust, { b: 0.02 });
  // roof troop hatches, side firing ports and periscopes, skirts, lights
  for (const [x, z] of [[0.42, -1.0], [-0.42, -1.0], [0.42, -1.82], [-0.42, -1.82]]) { g.box(x, TOP, z, 0.62, 0.035, 0.66, tint(R, P.body, 0.07), { b: 0.012, nb: true }); g.box(x, TOP + 0.035, z + 0.2, 0.2, 0.02, 0.03, P.gun, { b: 0 }); }
  g.sym(s => {
    for (let i = 0; i < 4; i++) {
      g.at([1.11, 1.02, -2.0 + i * 0.62], [0, 0, 0.42], () => g.lathe([[0.06, 0], [0.06, 0.02], [0.03, 0.03], [0, 0.03]], P.bodyD, { ax: [1, 0, 0], n: 6, cs: [P.bodyD, P.bodyD, P.gun] }));
      scope(g, 0.92, TOP, -1.86 + i * 0.5, Math.PI / 2, P, { w: 0.14, h: 0.06, d: 0.07 });
    }
    for (let i = 0; i < 6; i++) g.box(1.19, 0.6, -2.02 + i * 0.74 + 0.2, 0.025, 0.24, 0.72, tint(R, P.bodyD, 0.08), { b: 0, nb: true });
    g.box(1.1, 0.83, -0.02, 0.24, 0.03, 4.72, P.body, { b: 0 });
    g.at([0.8, gy(2.1), 2.1], [GA, 0, 0], () => { lamp(g, 0, 0.06, 0, 0.06, P.gun, s > 0 ? P.lampW : P.irl, { d: 0.07 }); grab(g, [-0.11, 0, 0.09], [0.11, 0, 0.09], 0.14, P, { r: 0.011 }); });
    lamp(g, 1.0, 1.0, -2.47, 0.03, P.gun, P.lampR, { r: [0, Math.PI, 0], d: 0.03 });
    // bulged rear door (fuel tank inside) with a vision block
    g.box(0.44, 0.52, -2.5, 0.8, 0.56, 0.12, tint(R, P.body, 0.07), { b: 0.05 });
    g.quad([0.56, 0.9, -2.565], [0.36, 0.9, -2.565], [0.36, 0.98, -2.565], [0.56, 0.98, -2.565], P.glass);
    g.box(0.1, 0.76, -2.57, 0.03, 0.12, 0.03, P.gun, { b: 0 });
  });
  g.box(0, 0.38, -2.46, 0.16, 0.1, 0.12, P.gun);
  stowBox(g, -0.2, TOP, -0.18, 0.5, 0.12, 0.3, P.bodyD, P, { latch: false });
  roll(g, [0.2, TOP + 0.08, -2.36], [0.86, TOP + 0.08, -2.36], 0.075, P.tarp, P);
  g.tube([-0.95, TOP + 0.09, -2.3], [-0.95, TOP + 0.09, -0.6], 0.075, P.wood, { n: 6, c0: sh(P.wood, 1.3), c1: sh(P.wood, 1.3) });
  g.lathe([[0.7, 0], [0.7, 0.04], [0.66, 0.05]], P.bodyD, { at: [0, TOP - 0.01, 0.1 - 0.0], n: 14 });
  g.keep(() => g.box(0, TOP, -1.42, 0.44, 0.012, 0.3, P.acc, { b: 0, nb: true }));

  // ── turret: wide flat cone, long thin autocannon, roof missile launcher ──
  t.lathe([[0.68, 0], [0.67, 0.05], [0.5, 0.3], [0.44, 0.335], [0, 0.34]], P.body, { n: 14, crease: 40 });
  t.box(0, 0.12, 0.5, 0.36, 0.22, 0.26, P.bodyD, { b: 0.04 });
  cannon(t, 0, 0.24, 0.6, 1.8, 0.03, P.gun, P, { brake: 0.12, rb: 1.5, n: 7 });
  t.tube([0.14, 0.22, 0.6], [0.14, 0.22, 1.0], 0.022, P.gun, { n: 4 });
  hatch(t, -0.24, 0.335, -0.16, 0.2, tint(R, P.body), P);
  hatch(t, 0.25, 0.335, -0.2, 0.18, tint(R, P.body), P);
  lamp(t, -0.4, 0.36, 0.22, 0.07, P.bodyD, P.irl, { d: 0.08 });
  t.box(0.3, 0.33, 0.2, 0.16, 0.12, 0.18, P.bodyD, { b: 0.02 }); t.quad([0.24, 0.36, 0.292], [0.36, 0.36, 0.292], [0.36, 0.43, 0.292], [0.24, 0.43, 0.292], P.glass);
  t.tube([0, 0.34, -0.05], [0, 0.52, -0.05], 0.035, P.gun, { n: 5, caps: false });
  t.lathe([[0, -0.36], [0.075, -0.36], [0.075, 0.3], [0.085, 0.3], [0.085, 0.36], [0.06, 0.36], [0.06, 0.3], [0, 0.3]], P.bodyD, { at: [0, 0.58, 0.0], ax: 'z', n: 7, cs: [P.gun, P.bodyD, P.bodyD, P.bodyD, P.bodyD, P.gun, P.gun] });
  smokeBank(t, 0.6, 0.1, 0.22, 1.15, P, { n: 3, rows: 1 });
  smokeBank(t, -0.6, 0.1, 0.22, -1.15, P, { n: 3, rows: 1 });
  antenna(t, 0.42, 0.3, -0.42, 1.1, P, { lean: [0.02, -0.12] });
  t.keep(() => t.box(0, 0.342, -0.42, 0.3, 0.01, 0.16, P.acc, { b: 0, nb: true }));
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.16, 0.1], t]], muzzle: [0, 0.24, 2.4], height: 1.95 };
};
