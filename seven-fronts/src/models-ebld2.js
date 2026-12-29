// Seven Fronts — models v2: enemy structures, part 2 — launch sites, air defence and the underground facility.
import { G, M, C, mix, sh, S, glow, rng, fbm3, V, fillet, smoothPath } from './models-core.js';
import { T, block, pipeRun, tank, hTank, dish, mast, lampPost, flood, tWalls, sandbags, crate, drum, container, camoNet, rail, flag, generator, jersey } from './models-bkit.js';
import { pal, tyre, cannon, mgun, antenna, lamp, jerry } from './models-kit.js';
import { running, tubePack } from './models-wveh.js';
import { AIR } from './models-air.js';
import { BAKE, EARTH, epb, ground, berm, tyres, tintR, sheets, missile, mound } from './models-ebld.js';

export const EBLD2 = {};
const TAU = Math.PI * 2;
const pad = (g, B, x, y, z, r = 0.15) => g.lathe([[r, 0], [r, 0.04], [r * 0.3, 0.07]], B.iron, { at: [x, y, z], n: 6 });

// ═════════════════════════════ EROCKET — dug-in multiple rocket launcher ═════════════════════════════
EBLD2.erocket = p => {
  const B = epb(p), g = new G(), t = new G(), R = rng(106), P = pal(p);
  ground(g, B, 6, 6, 36);
  berm(g, B, [[-2.3, -2.6], [-2.42, -0.8], [-2.3, 1.2], [-1.3, 2.28], [1.3, 2.28], [2.3, 1.2], [2.42, -0.8], [2.3, -2.6]], 0.85, 1.1, { seed: 6 });
  g.keep(() => { g.ring(0, T + 0.008, -1.2, 0, 1.2, M(0x6d6050, EARTH), 10); g.ring(0.05, T + 0.012, -1.05, 0, 0.62, M(0x40382e, EARTH), 9); });
  // firing base: steel cross on jack pads, pivot column
  for (const a of [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]) g.at([0, T, 0], [0, a, 0], () => { g.box(0, 0.14, 0.62, 0.14, 0.12, 1.2, B.oliveD, { b: 0.012 }); g.tube([0, 0.2, 1.15], [0, 0.03, 1.15], 0.035, B.iron, { n: 5 }); pad(g, B, 0, 0, 1.15); });
  g.lathe([[0.36, 0.08], [0.36, 0.3], [0.24, 0.36], [0.24, 0.46], [0.32, 0.5]], B.oliveD, { at: [0, T, 0], n: 10 });
  // ── launcher (turret node) ──
  const MZ = [0, 1.446963710092553, 1.2380034223645175], EL = 36 * Math.PI / 180, L = 1.9, pt = 0.16, nx = 5, ny = 3, hw = nx * pt / 2, hh = ny * pt / 2;
  const dir = [0, Math.sin(EL), Math.cos(EL)], dn = [0, -Math.cos(EL), Math.sin(EL)], S0 = V.sub(MZ, V.mul(dir, L)), capM = M(0x4c4f45, 0);
  t.lathe([[0.42, 0], [0.42, 0.055], [0.3, 0.08], [0, 0.08]], B.oliveP, { n: 10 });
  t.sym(() => { t.prof([[-0.5, 0.06], [0.4, 0.06], [0.34, 0.42], [0.16, 0.62], [-0.1, 0.62], [-0.42, 0.3]], hw + 0.03, hw + 0.09, B.oliveP, { b: 0.012 }); t.tube([hw - 0.02, 0.5, 0.06], [hw + 0.14, 0.5, 0.06], 0.06, B.iron, { n: 7 }); });
  t.box(0, 0.06, -0.05, hw * 2 + 0.12, 0.06, 0.8, B.oliveD, { b: 0.01 });
  t.at(S0, [-EL, 0, 0], () => {
    tubePack(t, nx, ny, pt, L, B.oliveP, { rim: B.oliveD, caps: (i, j) => ((i * 7 + j * 5) % 6 < 4 ? capM : null) });
    for (const z of [0.26, L * 0.52, L - 0.26]) t.box(0, -hh - 0.035, z, hw * 2 + 0.07, hh * 2 + 0.07, 0.06, B.oliveD, { b: 0, nb: true });
    t.sym(() => t.box(hw * 0.55, -hh - 0.12, L * 0.42, 0.07, 0.09, L * 0.72, B.oliveD, { b: 0, nb: true }));
    t.box(hw + 0.1, hh * 0.1, L * 0.36, 0.1, 0.16, 0.24, B.iron, { b: 0.02 });
    t.thin(() => t.tube([hw + 0.1, hh * 0.1 + 0.16, L * 0.36], [hw + 0.1, hh * 0.1 + 0.3, L * 0.42], 0.022, P.lens, { n: 5 }));
  });
  const rp = V.add(V.add(S0, V.mul(dir, 1.3)), V.mul(dn, hh + 0.14)), rb = [0, 0.1, 0.3], rm = V.lerp(rb, rp, 0.55);
  t.tube(rb, rm, 0.05, B.oliveD, { n: 6 }); t.tube(rm, rp, 0.028, P.chrome, { n: 5 });
  // reload rockets on a timber rack under a net, long crates, firing point with its cable
  const rkt = () => missile(g, 1.6, 0.07, B.oliveP, { n: 6, tip: capM, fins: [[0.02, 0.2, 0.06, 0.03]] });
  g.at([1.45, T, 0.1], [0, 0.1, 0], () => {
    for (const z of [-0.45, 0.45]) g.box(0, 0, z, 1.0, 0.12, 0.12, B.timberD, { b: 0, nb: true });
    for (let i = 0; i < 4; i++) g.at([-0.33 + i * 0.22, 0.19, -0.8], null, rkt);
    for (let i = 0; i < 2; i++) g.at([-0.11 + i * 0.22, 0.34, -0.8], null, rkt);
  });
  camoNet(g, B, [[0.75, -0.95], [2.05, -0.95], [2.05, 1.1], [0.75, 1.1]], T, 1.5, { seed: 4, sag: 0.22, n: 4 });
  crate(g, B, -1.5, T, 0.75, 0.5, 0.34, 1.8, 0.08, B.oliveP); crate(g, B, -1.45, T + 0.34, 0.7, 0.5, 0.34, 1.8, -0.06, B.oliveD); crate(g, B, -1.5, T, -0.55, 0.6, 0.4, 0.6, 0.4);
  sandbags(g, B, -1.35, T, -2.0, 0.5, 1.4, 3, { m: B.burlap, seed: 3, curve: 1.1 });
  g.box(-1.3, T, -2.3, 0.4, 0.3, 0.3, B.timber, { b: 0.01 }); g.box(-1.3, T + 0.3, -2.3, 0.24, 0.1, 0.18, B.iron, { b: 0.01 });
  g.thin(() => g.pipe([[-0.2, T + 0.2, -0.3], [-0.5, T + 0.03, -0.7], [-0.9, T + 0.03, -1.6], [-1.3, T + 0.3, -2.2]], 0.012, B.black, { n: 3, caps: false }));
  for (const [x, z] of [[1.9, -1.7], [1.5, -2.2]]) drum(g, B, x, T, z, R() < 0.5 ? B.oliveD : B.rust);
  flag(g, B, 2.1, T, -2.2, 2.35, P.acc, { ry: 2.5, w: 0.7, h: 0.45 });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 0.7, 0], t]], muzzle: MZ, height: 2.6, bake: BAKE };
};

// ═════════════════════════════ EDRONE — attack-drone launch site: catapult rail, crated airframes, control hut ═════════════════════════════
EBLD2.edrone = p => {
  const B = epb(p), g = new G(), R = rng(107), P = pal(p);
  ground(g, B, 8, 8, 37);
  const dr = AIR.shahed(p).nodes[0][2], frame = M(0x5f6649, 0);
  // ── launch rail on a towed carriage ──
  const A0 = [0, 0.55, -2.9], E0 = [0, 1.72, 2.25], LR = Math.hypot(E0[1] - A0[1], E0[2] - A0[2]), EL = Math.atan2(E0[1] - A0[1], E0[2] - A0[2]);
  const rp = s => [0, A0[1] + Math.sin(EL) * s, A0[2] + Math.cos(EL) * s];
  g.at(A0, [-EL, 0, 0], () => {
    g.sym(() => {
      g.box(0.27, 0, LR / 2, 0.09, 0.13, LR, frame, { b: 0.015 });
      g.thin(() => {
        g.pipe([[0.27, 0, 0.25], [0.27, -0.5, LR * 0.28], [0.27, -0.5, LR * 0.72], [0.27, 0, LR - 0.25]], 0.032, frame, { n: 4, caps: false });
        for (let k = 0; k < 5; k++) { const z0 = LR * (0.28 + k * 0.11), z1 = LR * (0.28 + (k + 1) * 0.11); if (k < 4) g.tube([0.27, k % 2 ? 0 : -0.5, z0], [0.27, k % 2 ? -0.5 : 0, z1], 0.02, frame, { n: 3, caps: false }); g.tube([0.27, 0, z0], [0.27, -0.5, z0], 0.02, frame, { n: 3, caps: false }); }
      });
    });
    for (let i = 0; i <= 8; i++) g.box(0, 0.02, 0.2 + i * (LR - 0.4) / 8, 0.54, 0.06, 0.08, frame, { b: 0, nb: true });
    for (const z of [LR * 0.28, LR * 0.72]) g.box(0, -0.53, z, 0.6, 0.06, 0.08, frame, { b: 0, nb: true });
    g.box(0, 0.13, 1.3, 0.62, 0.07, 1.0, B.iron, { b: 0.012 });
    g.sym(() => g.box(0.17, 0.2, 1.3, 0.05, 0.1, 0.6, B.iron, { b: 0, nb: true }));
    g.put(dr, [0, 0.26, 1.5], null, 0.85);
    g.tube([0, 0.22, 0.35], [0, 0.34, 0.9], 0.065, M(0x6c7064, 0), { n: 6 });
    g.box(0, 0, LR - 0.04, 0.66, 0.22, 0.08, frame, { b: 0 });
  });
  const f = rp(LR - 0.5), m0 = rp(LR * 0.42), ty = tyre(0.36, 0.22, P, { n: 10 });
  g.sym(() => { g.tube([0.27, f[1], f[2]], [0.95, T, f[2] + 0.25], 0.045, frame, { n: 5 }); g.tube([0.27, f[1] - 0.04, f[2] - 0.1], [0.75, T, f[2] - 1.05], 0.035, frame, { n: 4 }); g.tube([0.27, A0[1], A0[2] + 0.2], [0.66, T, A0[2] - 0.15], 0.035, frame, { n: 4 }); });
  g.sym(() => { pad(g, B, 0.95, T, f[2] + 0.25); pad(g, B, 0.75, T, f[2] - 1.05); pad(g, B, 0.66, T, A0[2] - 0.15); g.put(ty, [0.84, T + 0.36, m0[2]]); g.tube([0.27, m0[1] - 0.45, m0[2]], [0.66, T + 0.4, m0[2]], 0.04, frame, { n: 4 }); });
  g.tube([-0.7, T + 0.36, m0[2]], [0.7, T + 0.36, m0[2]], 0.04, B.iron, { n: 5, caps: false });
  g.thin(() => { g.tube(A0, [0, T + 0.3, -3.65], 0.035, frame, { n: 4 }); g.tube([0, T + 0.3, -3.65], [0, T + 0.02, -3.65], 0.03, B.iron, { n: 4 }); });
  g.lathe([[0.05, -0.03], [0.09, -0.03], [0.09, 0.03], [0.05, 0.03]], B.iron, { at: [0, T + 0.32, -3.78], n: 6 });
  // ── control hut with a mast ──
  const rH = block(g, B, -2.55, -2.45, 2.5, 2.1, T, 2.1, B.render, { cb: 0.03, bands: [{ v0: 0, v1: 0.4, m: B.renderD }], F: [{ c: 0.65, v: 0, w: 0.85, h: 1.85, t: 'door' }, { c: -0.45, v: 1.0, w: 0.8, h: 0.6, t: 'win', mull: 1, fm: B.woodD, lit: true }], R: [{ c: 0, v: 1.0, w: 0.8, h: 0.6, t: 'win', fm: B.woodD }], roof: { t: 'none' } });
  sheets(g, B, [-3.95, rH.top + 0.02, -1.2], [-1.15, rH.top + 0.02, -1.2], [-1.15, rH.top + 0.3, -3.7], [-3.95, rH.top + 0.3, -3.7], 3, 2, R);
  tyres(g, B, -2.0, rH.top + 0.2, -2.9, 1, { r: 0.3 });
  dish(g, B, -3.2, rH.top + 0.24, -3.0, 0.36, 0.3, 0.6, { m: B.renderL });
  mast(g, B, -3.45, T, -0.65, 3.45, { w: 0.42, whip: 0.5, m: B.steelD, light: false });
  g.thin(() => {
    g.tube([-3.45, T + 3.0, -0.65], [-3.45, T + 3.0, 0.5], 0.016, B.alu, { n: 3 }); for (let i = 0; i < 5; i++) g.tube([-3.45 - 0.24 + i * 0.02, T + 3.0, -0.3 + i * 0.19], [-3.45 + 0.24 - i * 0.02, T + 3.0, -0.3 + i * 0.19], 0.009, B.alu, { n: 3, caps: false });
    for (const [x, z] of [[-3.8, 0.9], [-2.3, -0.2], [-3.9, -1.2]]) g.tube([-3.45, T + 2.6, -0.65], [x, T, z], 0.007, B.iron, { n: 3, caps: false });
  });
  g.box(-1.75, T + 0.72, -1.0, 1.2, 0.06, 0.6, B.timber, { b: 0 }); for (const x of [-2.25, -1.25]) g.box(x, T, -1.0, 0.06, 0.72, 0.5, B.timberD, { b: 0, nb: true });
  g.box(-1.9, T + 0.78, -1.0, 0.34, 0.22, 0.26, B.iron, { b: 0.02 }); g.keep(() => g.quad([-2.04, T + 0.83, -0.868], [-1.76, T + 0.83, -0.868], [-1.76, T + 0.97, -0.868], [-2.04, T + 0.97, -0.868], B.lampG));
  generator(g, B, -3.3, T, 2.6, 0.2, B.oliveP);
  g.thin(() => g.pipe([[-3.1, T + 0.03, 1.6], [-2.6, T + 0.03, 0.4], [-2.0, T + 0.03, -0.6], [-1.9, T + 0.4, -1.2]], 0.014, B.black, { n: 3, caps: false }));
  // ── second airframe on a dolly under a net, crated airframes, fuel point, wind sock ──
  g.at([2.45, T, -1.95], [0, -0.55, 0], () => {
    g.box(0, 0.26, 0, 0.8, 0.06, 1.5, B.iron, { b: 0 });
    g.sym(() => { for (const z of [-0.55, 0.55]) g.lathe([[0, -0.04], [0.13, -0.04], [0.13, 0.04], [0, 0.04]], B.tyre, { at: [0.44, 0.13, z], ax: 'x', n: 7 }); });
    g.put(dr, [0, 0.32, 0.1], null, 0.8);
  });
  camoNet(g, B, [[1.0, -3.55], [3.65, -3.55], [3.65, -0.5], [1.0, -0.5]], T, 2.1, { seed: 5, sag: 0.4, guy: 0.3 });
  crate(g, B, 2.85, T, 1.35, 0.95, 0.7, 2.6, 0.12, B.oliveP); crate(g, B, 1.8, T, 1.5, 0.95, 0.7, 2.6, 0.05, B.oliveD); g.box(1.25, T + 0.02, 1.4, 0.06, 0.95, 2.6, B.timber, { b: 0, r: [0, 0.05, 0.42] });
  for (const [x, z, m] of [[1.3, 3.3, B.oliveD], [1.9, 3.4, B.rust], [1.6, 2.85, B.oliveP]]) drum(g, B, x, T, z, m);
  for (let i = 0; i < 3; i++) jerry(g, 2.5 + i * 0.22, T, 3.3, 0.2 * i, B.oliveD, P);
  g.thin(() => { g.tube([1.3, T + 0.85, 3.3], [1.3, T + 1.25, 3.3], 0.02, B.iron, { n: 4 }); g.pipe([[1.3, T + 1.22, 3.3], [1.5, T + 1.3, 3.3], [1.55, T + 1.0, 3.25]], 0.015, B.black, { n: 3, caps: false }); });
  g.tube([3.5, T, 3.45], [3.5, T + 2.7, 3.45], 0.03, B.steelD, { n: 4 });
  g.at([3.5, T + 2.62, 3.45], [0.12, -2.2, 0], () => g.thin(() => { g.lathe([[0.13, 0], [0.11, 0.3], [0.06, 0.75]], M(0xa5683a, 5), { ax: 'z', n: 6 }); g.lathe([[0.058, 0.75], [0.108, 0.3], [0.128, 0]], M(0x7c4f2e, 5), { ax: 'z', n: 6 }); }));
  berm(g, B, [[3.52, -0.2], [3.55, 1.4], [3.5, 3.0]], 0.65, 0.85, { seed: 2 });
  berm(g, B, [[-3.6, -3.58], [-1.6, -3.6], [0.6, -3.58]], 0.55, 0.75, { seed: 7 });
  sandbags(g, B, -1.5, T, 3.5, 0, 2.2, 2, { m: B.burlap, seed: 4 });
  flag(g, B, -0.9, T, -3.3, 3.0, P.acc, { ry: 0.5, w: 0.9, h: 0.55 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 2], height: 4.2, bake: BAKE };
};

// ═════════════════════════════ EBALLISTIC — transporter-erector-launcher with the missile raised ═════════════════════════════
EBLD2.eballistic = p => {
  const B = epb(p), g = new G(), R = rng(108), P = pal(p);
  ground(g, B, 8, 8, 38);
  const body = P.main, bodyD = P.mid, dark = P.deep, ms = M(mix(C(p.main), C(0x6d705f), 0.55), 0), msD = sh(ms, 0.72), noseM = M(0x565a50, 0);
  g.keep(() => g.ring(-1.3, T + 0.008, -2.95, 0, 1.0, M(0x6d6050, EARTH), 10));
  g.at([-1.3, T, 0], null, () => {
    // ── eight-wheel carrier ──
    running(g, P, { ax: [2.2, 0.95, -0.95, -2.2], x: 0.84, R: 0.5, w: 0.34, fy: 0.95, fw: 0.36, z0: -3.0, z1: 3.0, n: 12 });
    g.box(0, 0.5, 0.1, 0.9, 0.48, 5.6, dark, { b: 0.03 });
    g.box(0, 0.96, -0.8, 0.82, 0.08, 4.3, dark, { b: 0 });
    g.sym(() => {
      g.box(0.72, 1.04, -0.78, 0.62, 0.3, 4.3, body, { b: 0.03 });
      g.keep(() => g.at([1.033, 1.07, -0.78], [0, Math.PI / 2, 0], () => g.cells(0, 0, 0, 4.1, 0.24, 6, 1, sh(body, 0.86), { gap: 0.08, gapy: 0 })));
      for (const z of [-2.2, -0.6, 0.9]) g.box(0.72, 1.34, z, 0.4, 0.035, 0.5, bodyD, { b: 0.008 });
      // cab: raked screen, side glass, roof hatch
      g.prof([[1.45, 1.04], [3.02, 1.04], [3.02, 1.5], [2.76, 1.98], [1.45, 1.98]], 0.38, 1.03, body, { b: 0.03 });
      g.keep(() => { g.quad([0.44, 1.56, 3.004], [0.97, 1.56, 3.004], [0.97, 1.93, 2.804], [0.44, 1.93, 2.804], P.glass); g.quad([1.036, 1.56, 2.62], [1.036, 1.56, 1.85], [1.036, 1.9, 1.85], [1.036, 1.9, 2.62], P.glass); });
      g.lathe([[0.2, 0], [0.2, 0.04], [0.14, 0.06], [0, 0.06]], bodyD, { at: [0.7, 1.98, 2.1], n: 8 });
      g.box(1.04, 1.08, 2.2, 0.02, 0.44, 0.6, bodyD, { b: 0 });
      lamp(g, 0.74, 0.86, 3.03, 0.075, dark, P.lampW, { d: 0.05 });
      g.box(0.92, 0.42, 2.9, 0.2, 0.05, 0.3, dark, { b: 0 }); g.box(0.92, 0.66, 2.9, 0.2, 0.05, 0.3, dark, { b: 0 });
      g.box(0.99, 0.34, 0.05, 0.14, 0.42, 0.75, dark, { b: 0.03 });
      // rear stabiliser jack
      g.tube([0.92, 0.9, -2.95], [0.92, 0.05, -2.95], 0.055, dark, { n: 6 }); pad(g, B, 0.92, 0, -2.95, 0.17);
      // erector frame raised beside the missile, hydraulic rams
      g.box(0.3, 1.0, -2.5, 0.11, 4.9, 0.15, bodyD, { b: 0.012 });
      g.box(0.3, 0.9, -2.5, 0.2, 0.36, 0.3, dark, { b: 0.02 });
      g.tube([0.3, 1.1, -1.0], [0.3, 2.3, -1.9], 0.06, dark, { n: 6 }); g.tube([0.3, 2.3, -1.9], [0.3, 3.1, -2.44], 0.035, P.chrome, { n: 5 });
    });
    for (let i = 0; i < 6; i++) g.box(0, 1.5 + i * 0.8, -2.5, 0.6, 0.06, 0.09, bodyD, { b: 0, nb: true });
    for (const y of [2.3, 4.7]) { g.box(0, y, -2.62, 0.56, 0.1, 0.2, dark, { b: 0.01 }); g.lathe([[0.345, -0.05], [0.37, -0.05], [0.37, 0.05], [0.345, 0.05]], dark, { at: [0, y + 0.05, -2.95], n: 12 }); }
    g.box(0, 1.04, 2.0, 0.72, 0.5, 1.1, bodyD, { b: 0.03 });
    g.keep(() => g.at([0, 1.545, 1.6], [-Math.PI / 2, 0, 0], () => g.cells(0, 0, 0, 0.56, 0.8, 1, 6, M(0x141414, 0), { gap: 0, gapy: 0.4 })));
    g.box(0, 0.62, 2.82, 0.74, 0.72, 0.42, body, { b: 0.03 });
    g.keep(() => g.at([0, 0.72, 3.032], null, () => g.cells(0, 0, 0, 0.6, 0.5, 1, 6, M(0x141414, 0), { gap: 0, gapy: 0.4 })));
    g.box(0, 0.44, 3.1, 2.04, 0.2, 0.12, dark, { b: 0.02 });
    for (const z of [-2.0, -0.2, 1.0]) g.sym(() => g.box(0.2, 1.04, z, 0.18, 0.13, 0.22, dark, { b: 0.02, r: [0, 0, 0.5] }));
    g.pipe([[-0.5, 1.5, 1.6], [-0.5, 2.2, 1.6], [-0.5, 2.3, 1.45]], 0.05, dark, { n: 5 });
    // launch table with blast deflector on four jacks
    g.lathe([[0.2, 0.52], [0.46, 0.52], [0.52, 0.58], [0.52, 0.74], [0.44, 0.78], [0.2, 0.78]], dark, { at: [0, 0, -2.95], n: 12 });
    g.lathe([[0.05, 0.52], [0.3, 0.14], [0.36, 0.14], [0.36, 0.1], [0, 0.1]], M(0x2c2a27, 1), { at: [0, 0, -2.95], n: 10 });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.tube([Math.cos(a) * 0.46, 0.55, -2.95 + Math.sin(a) * 0.46], [Math.cos(a) * 0.6, 0.04, -2.95 + Math.sin(a) * 0.6], 0.04, dark, { n: 5 }); pad(g, B, Math.cos(a) * 0.6, 0, -2.95 + Math.sin(a) * 0.6, 0.12); }
    // ── the missile ──
    g.lathe([[0.2, 0.78], [0.31, 0.84], [0.33, 0.95], [0.33, 4.25], [0.33, 5.35], [0.3, 5.95], [0.235, 6.5], [0.14, 6.95], [0.06, 7.22], [0, 7.3]], ms, { at: [0, 0, -2.95], n: 14, cs: [msD, msD, ms, sh(ms, 1.06), noseM, noseM, noseM, noseM, noseM] });
    g.keep(() => { g.lathe([[0.334, 4.2], [0.334, 4.3]], msD, { at: [0, 0, -2.95], n: 14 }); g.lathe([[0.334, 5.28], [0.334, 5.34]], P.acc, { at: [0, 0, -2.95], n: 14 }); g.lathe([[0.334, 2.3], [0.334, 2.36]], msD, { at: [0, 0, -2.95], n: 14 }); });
    for (let k = 0; k < 4; k++) g.at([0, 0, -2.95], [0, k * Math.PI / 2 + Math.PI / 4, 0], () => { g.thin(() => g.quad2([0, 0.9, 0.31], [0, 1.75, 0.31], [0, 1.45, 0.62], [0, 0.9, 0.66], msD)); g.box(0, 2.4, 0.335, 0.05, 1.7, 0.025, msD, { b: 0 }); });
  });
  // ── support: command shelter under a net, propellant bowser, generator, survey tripod, cables ──
  g.at([2.5, T, -1.75], [0, 0.06, 0], () => {
    for (const z of [-1.2, 1.2]) g.box(0, 0, z, 1.7, 0.3, 0.25, B.timberD, { b: 0, nb: true });
    container(g, B, 0, 0.3, 0, 0, B.oliveP, { L: 3.3, w: 1.85, h: 1.8, seed: 3 });
    g.box(-0.96, 0.3, 0.6, 0.04, 1.7, 0.8, B.oliveD, { b: 0 }); g.box(-1.15, 0, 0.6, 0.4, 0.14, 0.8, B.timber, { b: 0, nb: true }); g.box(-1.02, 0.14, 0.6, 0.2, 0.14, 0.8, B.timber, { b: 0, nb: true });
    g.box(0.3, 2.1, -1.0, 0.7, 0.3, 0.6, B.steelD, { b: 0.03 });
    antenna(g, -0.7, 2.1, 1.4, 1.5, P); antenna(g, 0.7, 2.1, 1.4, 1.2, P);
  });
  camoNet(g, B, [[1.2, -3.6], [3.65, -3.6], [3.65, 0.2], [1.2, 0.2]], T, 2.95, { seed: 8, sag: 0.45, guy: 0.3 });
  g.at([2.5, T, 1.8], [0, 0.15, 0], () => {
    const ty = tyre(0.36, 0.24, P, { n: 10 });
    g.sym(() => { for (const z of [-0.5, 0.3]) g.put(ty, [0.72, 0.36, z]); });
    g.box(0, 0.5, 0, 1.1, 0.12, 2.9, P.under, { b: 0.01 });
    g.lathe([[0, -1.3], [0.3, -1.28], [0.5, -1.15], [0.55, -0.95], [0.55, 0.95], [0.5, 1.15], [0.3, 1.28], [0, 1.3]], B.oliveP, { at: [0, 1.2, 0], ax: 'z', n: 12 });
    g.lathe([[0.12, 0], [0.12, 0.1], [0, 0.1]], B.steelD, { at: [0, 1.74, 0.3], n: 6 });
    g.thin(() => { g.tube([0, 0.5, 1.45], [0, 0.4, 2.0], 0.03, P.under, { n: 4 }); g.tube([0, 0.4, 1.95], [0, 0.0, 1.95], 0.025, B.iron, { n: 4 }); });
    g.box(0, 0.62, -1.42, 0.6, 0.4, 0.2, B.steelD, { b: 0.02 });
  });
  g.thin(() => { g.pipe([[2.45, T + 0.7, 0.75], [1.8, T + 0.05, 0.4], [0.6, T + 0.05, -1.2], [-0.45, T + 0.05, -2.4], [-0.8, T + 0.5, -2.8]], 0.035, B.black, { n: 4, caps: false }); g.pipe([[1.55, T + 0.5, -1.2], [0.9, T + 0.03, -1.0], [-0.3, T + 0.03, 0.2]], 0.014, B.black, { n: 3, caps: false }); });
  generator(g, B, 0.75, T, 3.1, Math.PI / 2, B.oliveP);
  g.thin(() => { for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; g.tube([0.45 + Math.cos(a) * 0.4, T, -0.2 + Math.sin(a) * 0.4], [0.45, T + 1.15, -0.2], 0.016, B.timber, { n: 3, caps: false }); } });
  g.box(0.45, T + 1.13, -0.2, 0.12, 0.14, 0.2, B.iron, { b: 0.02 });
  berm(g, B, [[3.55, 0.7], [3.56, 2.2], [3.25, 3.3], [1.9, 3.55]], 0.75, 0.8, { seed: 4 });
  berm(g, B, [[-3.56, -3.2], [-3.58, -0.5], [-3.55, 2.5]], 0.7, 0.8, { seed: 9 });
  sandbags(g, B, -2.9, T, 3.45, 0.1, 1.8, 3, { m: B.burlap, seed: 6 });
  lampPost(g, B, 0.25, T, -3.6, 3.6, 0.3);
  for (const [x, z] of [[0.5, 2.0], [-0.1, 2.3]]) drum(g, B, x, T, z, R() < 0.5 ? B.oliveD : B.rust);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-1.3, 7.5, -2.95], height: 7.7, bake: BAKE };
};

// ═════════════════════════════ ESAM — surface-to-air battery: triple launcher and a search radar cabin ═════════════════════════════
EBLD2.esam = p => {
  const B = epb(p), g = new G(), t = new G(), r = new G(), R = rng(109), P = pal(p);
  ground(g, B, 6, 6, 39);
  const mb = M(mix(C(p.light), C(0x8d9186), 0.7), 0), nose = M(0xb9b7ac, 0), dk = M(0x3a3d37, 0);
  // launcher base: cruciform outriggers and a pedestal (the launcher itself is the turret node)
  for (let k = 0; k < 4; k++) g.at([-0.9, T, 0.4], [0, k * Math.PI / 2 + Math.PI / 4, 0], () => { g.box(0, 0.12, 0.72, 0.18, 0.14, 1.4, B.oliveD, { b: 0.015 }); g.tube([0, 0.2, 1.32], [0, 0.03, 1.32], 0.04, B.iron, { n: 5 }); pad(g, B, 0, 0, 1.32, 0.17); });
  g.lathe([[0.5, 0.1], [0.5, 0.34], [0.36, 0.44], [0.3, 0.8], [0.42, 0.86], [0.42, 0.9]], B.oliveD, { at: [-0.9, T, 0.4], n: 10 });
  const MZ = [0, 1.7337700820126378, 1.6674068675917082], EL = Math.PI / 6, LM = 2.95, dir = [0, Math.sin(EL), Math.cos(EL)], T0 = V.sub(MZ, V.mul(dir, LM));
  t.lathe([[0.5, 0], [0.5, 0.07], [0.38, 0.11], [0, 0.11]], B.oliveP, { n: 10 });
  t.sym(() => t.prof([[-0.62, 0.1], [0.2, 0.1], [0.02, 0.5], [-0.2, 0.62], [-0.45, 0.6], [-0.6, 0.4]], 0.2, 0.3, B.oliveP, { b: 0.012 }));
  t.tube([-0.36, 0.44, -0.3], [0.36, 0.44, -0.3], 0.07, B.iron, { n: 7 });
  t.box(-0.62, 0.1, -0.1, 0.34, 0.42, 0.5, B.oliveD, { b: 0.03 });
  t.at(T0, [-EL, 0, 0], () => {
    for (const [x, dy] of [[-0.46, -0.07], [0, 0], [0.46, -0.07]]) {
      t.at([x, dy, 0], null, () => missile(t, LM, 0.1, mb, { n: 8, nose: 0.72, tip: nose, fins: [[0.05, 0.4, 0.2, 0.1], [1.3, 1.85, 0.16, 0.28, 0]], band: [2.12, 2.22, dk] }));
      t.box(x, dy - 0.21, 1.1, 0.09, 0.11, 2.0, B.oliveD, { b: 0.01 });
      for (const z of [0.3, 1.8]) t.box(x, dy - 0.11, z, 0.14, 0.04, 0.12, dk, { b: 0 });
    }
    t.box(0, -0.36, 0.72, 1.2, 0.12, 0.18, B.oliveD, { b: 0.015 }); t.box(0, -0.34, 1.7, 1.2, 0.1, 0.12, B.oliveD, { b: 0.012 });
  });
  { const a = [0, 0.12, 0.3], b = V.add(V.add(T0, V.mul(dir, 1.7)), [0, -0.3, 0.17]), m = V.lerp(a, b, 0.5); t.tube(a, m, 0.055, B.oliveD, { n: 6 }); t.tube(m, b, 0.03, P.chrome, { n: 5 }); }
  // ── radar cabin (hull) and the rotating antenna (radar node) ──
  g.at([1.8, T, -1.6], null, () => {
    const ty = tyre(0.34, 0.22, P, { n: 10 });
    g.sym(() => { for (const z of [-0.6, 0.6]) g.put(ty, [0.8, 0.34, z]); g.tube([0.82, 0.55, -1.05], [0.82, 0.03, -1.05], 0.035, B.iron, { n: 4 }); g.tube([0.82, 0.55, 1.05], [0.82, 0.03, 1.05], 0.035, B.iron, { n: 4 }); });
    g.box(0, 0.48, 0, 1.5, 0.14, 2.3, P.under, { b: 0.01 });
    g.box(0, 0.62, 0, 1.84, 1.72, 2.2, B.oliveP, { b: 0.05 });
    g.keep(() => { g.at([0.3, 0.7, 1.104], null, () => g.box(0, 0, 0, 0.7, 1.45, 0.012, B.oliveD, { b: 0 })); g.at([0.926, 1.5, 0.2], [0, Math.PI / 2, 0], () => g.cells(0, 0, 0, 1.2, 0.5, 2, 5, M(0x161616, 0), { gap: 0.2, gapy: 0.4 })); g.at([-0.926, 1.5, -0.2], [0, -Math.PI / 2, 0], () => g.cells(0, 0, 0, 1.2, 0.5, 2, 5, M(0x161616, 0), { gap: 0.2, gapy: 0.4 })); });
    g.box(0.3, 0.2, 1.3, 0.7, 0.12, 0.3, B.iron, { b: 0 }); g.box(0.3, 0.42, 1.2, 0.7, 0.08, 0.2, B.iron, { b: 0 });
    g.box(-0.5, 1.2, 1.16, 0.5, 0.6, 0.14, B.steelD, { b: 0.02 });
    g.lathe([[0.4, 2.34], [0.4, 2.4], [0.28, 2.4]], B.oliveD, { n: 10 });
    antenna(g, -0.75, 2.34, -0.9, 1.1, P);
    g.thin(() => g.tube([0, 0.5, 1.1], [0, 0.42, 1.9], 0.03, P.under, { n: 4 }));
  });
  const mesh = M(0x4d5247, 0), rib = M(0x3b4037, 0);
  r.lathe([[0.3, 0], [0.3, 0.1], [0.15, 0.16], [0.15, 0.5]], B.oliveD, { n: 8 });
  const W = 1.15, H = 0.52, rows = [];
  const rp = (u, v) => [u * W, 0.95 + v * H * (1 - 0.45 * Math.abs(u) ** 3), -0.14 + 0.4 * u * u + 0.1 * v * v];
  for (let i = 0; i <= 4; i++) { const row = []; for (let j = 0; j <= 8; j++) row.push(rp(j / 4 - 1, i / 2 - 1)); rows.push(row); }
  r.thin(() => { r.surface(rows, mesh, { crease: 80 }); r.surface(rows, sh(mesh, 0.75), { flip: true, crease: 80 }); });
  r.thin(() => {
    for (const v of [-1, 0, 1]) r.pipe(Array.from({ length: 9 }, (_, j) => { const q = rp(j / 4 - 1, v); return [q[0], q[1], q[2] - 0.03]; }), 0.022, rib, { n: 3, caps: false });
    for (const u of [-1, -0.5, 0, 0.5, 1]) r.tube(V.add(rp(u, -1), [0, 0, -0.03]), V.add(rp(u, 1), [0, 0, -0.03]), 0.02, rib, { n: 3, caps: false });
    r.tube([0, 0.5, 0], [0, 0.62, 0.95], 0.03, rib, { n: 4 }); r.sym(() => r.tube([0.5, 0.95, -0.05], [0, 0.62, 0.95], 0.014, rib, { n: 3, caps: false }));
    r.sym(() => r.tube([0.14, 0.45, -0.05], [0.55, 0.9, -0.1], 0.03, rib, { n: 4 }));
  });
  r.box(0, 0.5, -0.32, 0.5, 0.36, 0.34, B.oliveD, { b: 0.03 });
  r.at([0, 0.66, 0.95], [0.5, 0, 0], () => r.lathe([[0.05, 0], [0.13, -0.2], [0.13, -0.22], [0, 0]], rib, { ax: 'z', n: 6 }));
  // reload on a cradle under a net, generator, cables, berm and sandbags
  g.at([1.3, T, 1.55], [0, Math.PI / 2 - 0.12, 0], () => {
    for (const z of [-0.8, 0.8]) { g.box(0, 0, z, 0.9, 0.1, 0.12, B.timberD, { b: 0, nb: true }); g.sym(() => g.box(0.3, 0.1, z, 0.1, 0.34, 0.1, B.timberD, { b: 0, nb: true })); g.box(0, 0.4, z, 0.8, 0.07, 0.12, B.timber, { b: 0 }); }
    g.at([0, 0.57, -1.45], null, () => missile(g, LM, 0.1, mb, { n: 8, nose: 0.72, tip: nose, fins: [[0.05, 0.4, 0.2, 0.1], [1.3, 1.85, 0.16, 0.28, 0]], band: [2.12, 2.22, dk] }));
  });
  camoNet(g, B, [[-0.4, 0.95], [2.7, 0.75], [2.75, 2.35], [-0.3, 2.45]], T, 1.6, { seed: 6, sag: 0.3, guy: 0.2 });
  generator(g, B, -2.0, T, -1.9, 0.3, B.oliveP);
  g.thin(() => { g.pipe([[0.86, T + 0.5, -1.2], [0.3, T + 0.03, -0.9], [-0.5, T + 0.03, -0.2], [-0.8, T + 0.3, 0.2]], 0.014, B.black, { n: 3, caps: false }); g.pipe([[-1.5, T + 0.3, -1.6], [-0.6, T + 0.03, -1.5], [0.9, T + 0.4, -1.9]], 0.014, B.black, { n: 3, caps: false }); });
  berm(g, B, [[-2.48, -1.2], [-2.5, 0.8], [-2.15, 2.1], [-0.9, 2.48]], 0.8, 0.95, { seed: 3 });
  sandbags(g, B, 0.6, T, -2.6, 0, 1.6, 2, { m: B.burlap, seed: 5 });
  for (const [x, z] of [[-2.4, -2.6], [-1.85, -2.65]]) drum(g, B, x, T, z, R() < 0.5 ? B.oliveD : B.rust);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, 1.1, 0.4], t], ['radar', [1.8, 2.6, -1.6], r]], muzzle: MZ, height: 4.2, bake: BAKE };
};

// ═════════════════════════════ EBUNKER — hardened underground facility: earth-covered massif, blast portal, shafts ═════════════════════════════
EBLD2.ebunker = p => {
  const B = epb(p), g = new G(), R = rng(110), P = pal(p);
  ground(g, B, 14, 14, 40);
  const rock = M(0x857d6e, 18), conc = B.raw, concD = M(0x807c72, 2), door = M(0x4b5148, 0), doorD = sh(door, 0.74), dark0 = M(0x040404, 0), apron = M(0x8a877c, 6);
  // ── massif retained by the head wall ──
  const wallTop = ax => (ax < 2.8 ? 4.9 : ax < 4.8 ? 4.0 : 2.8);
  const zf = x => { const ax = Math.abs(x); return ax < 2.8 ? 2.3 : 2.55 - (ax - 2.8) * 0.324; };
  const hM = (x, z) => {
    const r2 = (x / 6.95) ** 2 + ((z + 1.3) / 5.7) ** 2;
    let h = 5.9 * Math.pow(Math.max(0, 1 - r2), 0.55) * (0.78 + 0.44 * fbm3(x * 0.33 + 3.1, 2.2, z * 0.33));
    h += 1.0 * Math.max(0, fbm3(x * 0.8, 5.5, z * 0.8) - 0.45) * Math.min(1, h * 0.6);
    h -= 0.85 * Math.max(0, 1 - Math.abs(fbm3(x * 0.42 + 9, 1.1, z * 0.42) - 0.5) * 9) * Math.min(1, h * 0.4);
    h *= Math.min(1, Math.max(0, Math.min(6.95 - Math.abs(x), z + 6.95)) / 0.9);
    return Math.min(h, 6.0, wallTop(Math.abs(x)) - 0.4 + Math.max(0, zf(x) - z) * 1.1);
  };
  const gy = (x, z) => T - 0.03 + hM(x, z);
  mound(g, B, -6.95, 6.95, x => [-6.95, zf(x)], 24, 18, hM, { seed: 5, crease: 58, cf: (i, j, rows) => (Math.abs(rows[i + 1][j + 1][1] - rows[i][j][1]) > 0.6 ? rock : null) });
  for (const [x, z, s] of [[-5.3, -1.6, 0.9], [5.5, -2.4, 1.0], [-3.6, -5.2, 0.8], [2.4, -5.6, 0.9], [5.0, 0.2, 0.7], [-5.7, 0.7, 0.7], [0.8, -4.9, 1.0], [-1.8, -3.9, 0.7], [4.2, -4.6, 0.8], [-5.4, -3.6, 0.9], [1.9, -2.6, 0.6], [-0.9, -5.9, 0.7]])
    g.at([x, gy(x, z) - s * 0.25, z], [R() * 0.4, R() * 6, R() * 0.4], () => g.blob(0, 0, 0, s, s * 0.6, s * 0.8, tintR(R, rock, 0.1), { lv: 1, crease: 34, d: (nx, ny, nz) => 0.82 + 0.36 * fbm3(nx * 1.7 + x, ny * 1.7, nz * 1.7 + z) }));
  // ── head wall: portal block, battered wing walls with buttresses ──
  const PW = 1.75, PH = 3.1;
  g.sym(() => g.box(2.28, T, 2.9, 1.06, 4.9, 1.4, conc, { b: 0.05, nb: true }));
  g.box(0, T + PH, 2.9, PW * 2 + 0.02, 4.9 - PH, 1.4, conc, { b: 0.04 });
  g.box(0, T + 4.9, 2.9, 5.9, 0.16, 1.6, concD, { b: 0.03 });
  g.sym(() => g.at([2.8, T, 2.62], [0, 0.314, 0], () => {
    g.prof([[-0.45, 0], [0.5, 0], [0.22, 4.0], [-0.45, 4.0]], 0, 2.05, conc, { b: 0.03 });
    g.prof([[-0.45, 0], [0.45, 0], [0.2, 2.8], [-0.45, 2.8]], 2.05, 3.95, conc, { b: 0.03 });
    g.box(1.0, 4.0, -0.1, 2.15, 0.14, 0.86, concD, { b: 0.02 }); g.box(3.0, 2.8, -0.1, 2.0, 0.14, 0.82, concD, { b: 0.02 });
    for (const [x, h] of [[0.75, 3.1], [2.75, 2.1]]) g.prof([[0.2, 0], [1.3, 0], [1.3, 0.3], [0.3, h]], x - 0.2, x + 0.2, concD, { b: 0.02 });
  }));
  g.keep(() => {
    g.quad([-PW, T, 2.22], [PW, T, 2.22], [PW, T + PH, 2.22], [-PW, T + PH, 2.22], dark0);
    for (const [x, y, s] of [[1.15, 2.55, 0.1], [0.8, 2.3, 0.07], [0.55, 2.12, 0.05]]) g.sym(() => g.quad([x - s, T + y, 2.23], [x + s, T + y, 2.23], [x + s, T + y + s * 0.5, 2.23], [x - s, T + y + s * 0.5, 2.23], B.lampA));
    g.quad([-1.3, T + 4.05, 3.606], [1.3, T + 4.05, 3.606], [1.3, T + 4.32, 3.606], [-1.3, T + 4.32, 3.606], dark0);
  });
  g.box(0, T + 4.36, 3.7, 2.9, 0.1, 0.24, concD, { b: 0.02 });
  // blast doors on an overhead track: one leaf closed, one run back into the wall
  const leaf = (x0, x1) => { const cx = (x0 + x1) / 2, w = x1 - x0; g.box(cx, T + 0.06, 3.15, w, PH - 0.2, 0.26, door, { b: 0.03 }); for (const v of [0.45, 1.4, 2.35]) g.box(cx, T + v, 3.3, w - 0.12, 0.16, 0.07, doorD, { b: 0.015 }); };
  leaf(-PW + 0.02, -0.1); leaf(1.02, PW + 0.4);
  g.box(0, T + PH - 0.14, 3.15, PW * 2, 0.14, 0.36, B.iron, { b: 0 });
  g.keep(() => { g.box(-0.16, T + 0.1, 3.285, 0.1, PH - 0.34, 0.012, M(0x9a8636, 0), { b: 0 }); g.box(1.08, T + 0.1, 3.285, 0.1, PH - 0.34, 0.012, M(0x9a8636, 0), { b: 0 }); });
  g.box(0, T + PH + 0.3, 4.1, 4.5, 0.28, 1.1, concD, { b: 0.04 });
  g.sym(() => g.prof([[3.6, PH + 0.3], [4.5, PH + 0.3], [3.6, PH - 0.5]], 1.85, 2.15, concD, { b: 0.015, tc: [3.6, PH] }));
  g.sym(() => flood(g, B, 2.3, T + 4.7, 3.66, 0.0, 0.55, 1.4));
  rail(g, B, [[-2.85, T + 5.06, 3.55], [-1.0, T + 5.06, 3.55], [1.0, T + 5.06, 3.55], [2.85, T + 5.06, 3.55]], 0.85, B.iron);
  flag(g, B, 2.45, T + 5.06, 2.6, 2.0, P.acc, { ry: 0.4, w: 1.1, h: 0.7 });
  // apron, wheel marks, barriers and a boom gate
  g.box(0, T, 4.62, 5.2, 0.05, 4.6, apron, { b: 0, nb: true });
  g.keep(() => { g.sym(() => g.flat(0.8, T + 0.056, 4.9, 0.34, 3.9, sh(apron, 0.8), { sub: 1.2 })); for (const z of [4.0, 5.5]) g.flat(0, T + 0.054, z, 5.1, 0.04, sh(apron, 0.62)); });
  jersey(g, B, -1.35, 5.7, 0.12, 1); jersey(g, B, 1.45, 4.75, -0.1, 1);
  g.box(2.75, T, 6.35, 0.24, 1.05, 0.24, concD, { b: 0.02, nb: true });
  g.at([2.75, T + 0.95, 6.35], [0, 0, -0.5], () => { g.box(-2.3, -0.04, 0, 5.4, 0.09, 0.09, B.white, { b: 0 }); g.keep(() => { for (let i = 0; i < 4; i++) g.box(-1.0 - i * 1.15, -0.045, 0, 0.5, 0.1, 0.1, M(0x8f4036, 0), { b: 0 }); }); g.box(0.45, -0.12, 0, 0.36, 0.24, 0.2, B.iron, { b: 0.02 }); });
  // personnel adit in the right wing wall
  g.at([2.8, T, 2.62], [0, 0.314, 0], () => { g.box(2.9, 0, 0.42, 1.3, 2.2, 0.5, concD, { b: 0.03, nb: true }); g.box(2.9, 0, 0.68, 0.85, 1.9, 0.03, door, { b: 0 }); g.keep(() => g.box(2.9, 1.98, 0.69, 0.2, 0.08, 0.04, B.lampA, { b: 0 })); });
  // ── on the massif: shafts with cowls, command cupola and mast, exhaust stacks, intake house, gun pit ──
  const shaft = (x, z, r, top) => {
    const y0 = gy(x, z) - 0.6, h = top - y0;
    g.lathe([[r, 0], [r, h - 0.28], [r * 1.12, h - 0.28], [r * 1.12, h], [r * 0.8, h]], conc, { at: [x, y0, z], n: 12 });
    g.keep(() => g.ring(x, top - 0.012, z, 0, r * 0.8, dark0, 12));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6; g.tube([x + Math.cos(a) * r * 0.95, top, z + Math.sin(a) * r * 0.95], [x + Math.cos(a) * r * 0.95, top + 0.42, z + Math.sin(a) * r * 0.95], 0.045, B.iron, { n: 4, caps: false }); }
    g.lathe([[0, 0.4], [r * 1.28, 0.4], [r * 1.28, 0.46], [r * 0.5, 0.74], [0, 0.78]], M(0x565b55, 0), { at: [x, top, z], n: 12 });
  };
  shaft(-3.5, -1.7, 0.8, gy(-3.5, -1.7) + 1.7); shaft(3.2, -3.3, 0.65, gy(3.2, -3.3) + 1.4);
  const cx = 0.5, cz = -0.4, cy = gy(cx, cz) - 0.75;
  g.lathe([[1.5, 0], [1.36, 1.2], [1.42, 1.27], [1.42, 1.45], [1.05, 1.74], [0, 1.8]], conc, { at: [cx, cy, cz], n: 8, crease: 28 });
  g.keep(() => { for (const a of [-67.5, -22.5, 22.5, 67.5, 112.5, -112.5]) g.at([cx, cy + 0.82, cz], [0, a * Math.PI / 180, 0], () => g.quad([-0.36, 0, 1.3], [0.36, 0, 1.3], [0.36, 0.2, 1.3], [-0.36, 0.2, 1.3], dark0)); });
  { const N = 11, a = [4.35, 1.05], b = [2.1, 0.1], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i <= N; i++) { const x = a[0] + (b[0] - a[0]) * i / N, z = a[1] + (b[1] - a[1]) * i / N; g.box(x, gy(x, z) - 0.12, z, 0.85, 0.22, 0.3, concD, { b: 0, nb: true, r: [0, yaw, 0] }); } }
  const ct = cy + 1.8;
  mast(g, B, cx, ct, cz, Math.max(0.9, 8.25 - ct), { w: 0.32, whip: 0.55, m: B.steelD, panels: 3 });
  dish(g, B, cx - 0.75, ct - 0.1, cz + 0.2, 0.36, -0.6, 0.5, { m: B.renderL });
  for (let i = 0; i < 3; i++) { const x = 4.3 + i * 0.36, z = -0.7 - i * 0.14, y = gy(x, z); g.tube([x, y - 0.3, z], [x, y + 1.5 + i * 0.12, z], 0.085, B.rust, { n: 6 }); g.lathe([[0.15, 0], [0.03, 0.1]], B.rust, { at: [x, y + 1.56 + i * 0.12, z], n: 6 }); }
  g.at([-4.7, gy(-4.7, -3.0) - 0.55, -3.0], [0, -1.0, 0], () => {
    g.box(0, 0, 0, 1.7, 1.55, 1.3, conc, { b: 0.04 }); g.box(0, 1.55, 0.06, 1.95, 0.12, 1.5, concD, { b: 0.02 });
    g.keep(() => g.at([0, 0.6, 0.656], null, () => g.cells(0, 0, 0, 1.3, 0.7, 1, 6, M(0x0c0c0c, 0), { gap: 0, gapy: 0.42 })));
  });
  { const x = -2.55, z = 0.55, y = gy(x, z) - 0.25;
    g.lathe([[0, 0.3], [1.15, 0.3], [1.15, 0], [0, 0]].reverse(), concD, { at: [x, y, z], n: 10 });
    sandbags(g, B, x, y + 0.3, z + 0.95, 0, 1.9, 2, { m: B.burlap, seed: 3, curve: 1.5 }); sandbags(g, B, x - 0.95, y + 0.3, z, Math.PI / 2, 1.5, 2, { m: B.burlap, seed: 4 }); sandbags(g, B, x + 0.95, y + 0.3, z, Math.PI / 2, 1.5, 2, { m: B.burlap, seed: 5 });
    g.at([x, y + 0.3, z], [0, 0.35, 0], () => {
      g.thin(() => { for (let k = 0; k < 3; k++) { const a = k * 2.094; g.tube([Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], [0, 0.32, 0], 0.03, B.oliveD, { n: 4 }); } });
      g.lathe([[0.1, 0.28], [0.1, 0.5], [0.18, 0.54], [0.18, 0.6]], B.oliveD, { n: 7 });
      g.at([0, 0.74, 0], [-0.7, 0, 0], () => g.sym(() => { cannon(g, 0.13, 0, 0.1, 1.45, 0.026, P.gun, P, { brake: 0.15, rb: 1.8, n: 6 }); g.box(0.13, -0.08, -0.12, 0.12, 0.16, 0.55, B.oliveP, { b: 0.015 }); g.box(0.31, -0.13, -0.08, 0.18, 0.26, 0.3, B.oliveD, { b: 0.02 }); }));
      g.box(0, 0.42, -0.5, 0.3, 0.05, 0.3, B.iron, { b: 0 });
    });
  }
  // ── yard: transformers, fuel tank and pipe run, guard post, blast walls, lighting ──
  for (const x of [-5.7, -4.5]) g.at([x, T, 4.5], null, () => {
    g.box(0, 0, 0, 1.1, 0.1, 0.9, concD, { b: 0, nb: true }); g.box(0, 0.1, 0, 0.8, 1.0, 0.6, door, { b: 0.04 });
    g.keep(() => g.sym(() => g.at([0.405, 0.2, 0], [0, Math.PI / 2, 0], () => g.cells(0, 0, 0, 0.5, 0.75, 5, 1, doorD, { gap: 0.5, gapy: 0 }))));
    for (const dx of [-0.24, 0, 0.24]) { g.tube([dx, 1.1, 0], [dx, 1.36, 0], 0.035, M(0x8a7b68, 0), { n: 5 }); }
    g.box(0, 1.1, -0.2, 0.3, 0.16, 0.16, B.steelD, { b: 0.02 });
  });
  g.thin(() => { g.tube([-5.7, T + 1.4, 4.5], [-4.5, T + 1.4, 4.5], 0.012, B.black, { n: 3, caps: false }); g.pipe([[-4.5, T + 1.4, 4.5], [-3.9, T + 1.9, 3.9], [-3.6, T + 2.3, 3.0]], 0.012, B.black, { n: 3, caps: false }); });
  hTank(g, B, -4.9, T, 6.0, Math.PI / 2, 0.5, 2.5, M(0x6d7168, 0), { band: P.acc });
  pipeRun(g, [[-3.6, T + 0.45, 6.0], [-3.0, T + 0.45, 6.0], [-3.0, T + 0.45, 4.2], [-3.2, T + 1.0, 3.3]], 0.06, B.steelD);
  g.at([4.9, T, 5.6], [0, -0.25, 0], () => {
    sandbags(g, B, 0, 0, 0.75, 0, 2.2, 3, { m: B.burlap, seed: 7 }); sandbags(g, B, -1.0, 0, 0, Math.PI / 2, 1.3, 3, { m: B.burlap, seed: 8 }); sandbags(g, B, 1.0, 0, 0, Math.PI / 2, 1.3, 3, { m: B.burlap, seed: 9 });
    for (const [x, z] of [[-1.0, -0.7], [1.0, -0.7], [-1.0, 0.8], [1.0, 0.8]]) g.box(x, 0, z, 0.1, 2.0, 0.1, B.timber, { b: 0, nb: true });
    sheets(g, B, [-1.25, 1.98, 1.05], [1.25, 1.98, 1.05], [1.25, 2.2, -0.95], [-1.25, 2.2, -0.95], 3, 2, R);
    mgun(g, 0, 0.78, 0.6, P, { L: 0.6 }); g.tube([0, 0, 0.5], [0, 0.74, 0.62], 0.03, B.iron, { n: 4 });
  });
  tWalls(g, B, 5.2, 6.6, 0, 3, { h: 2.2, sw: 1.05, m: conc, seed: 4 }); tWalls(g, B, -5.2, 6.6, 0, 3, { h: 2.2, sw: 1.05, m: conc, seed: 6 });
  lampPost(g, B, -3.0, T, 6.6, 4.2, 2.6); lampPost(g, B, 3.4, T, 6.6, 4.2, -2.6);
  for (const [x, z] of [[3.3, 4.2], [3.8, 4.4], [6.3, 4.4]]) drum(g, B, x, T, z, R() < 0.5 ? B.oliveD : B.rust);
  crate(g, B, 6.2, T, 5.6, 0.9, 0.6, 0.9, 0.3, B.oliveP);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 2], height: 8.8, bake: BAKE };
};
