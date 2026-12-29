// Seven Fronts — models v2: vessels (enemy fast attack boat, missile corvette).
import { G, M, C, mix, sh, S, glow, rng, V, ell, sup, sec, rr, r6, chamf, spline, fillet } from './models-core.js';
import { pal, tint, cannon, mgun, antenna, hatch, lamp, stowBox, roll, grab } from './models-kit.js';

export const SEA = {};
const BAKE = { ground: null, dust: null, ao: 1.05 };

// ═════════════════════════════ BOAT — fast inshore attack craft ═════════════════════════════
SEA.boat = p => {
  const P = pal(p), g = new G(), R = rng(8);
  const hullM = M(mix(C(p.main), C(0x5c6468), 0.45), 0), hullD = sh(hullM, 0.72), anti = M(0x5b2c25, 0), boot = M(0x17181a, 0), deck = M(0x74766f, 0), deckD = sh(deck, 0.8);
  const eng = M(0x1c1d20, 0), engL = M(0x9a9c9a, 1), oran = M(0xc8541c, 5), olive = M(0x4d5238, 0);
  const ST = [
    [-2.45, [[0, -0.2], [0.62, -0.1], [0.86, 0.08], [0.9, 0.62], [0, 0.62]]],
    [-1.0, [[0, -0.25], [0.64, -0.12], [0.9, 0.1], [0.93, 0.64], [0, 0.64]]],
    [0.6, [[0, -0.25], [0.58, -0.1], [0.86, 0.14], [0.9, 0.68], [0, 0.68]]],
    [1.6, [[0, -0.2], [0.36, -0.02], [0.6, 0.24], [0.66, 0.76], [0, 0.76]]],
    [2.25, [[0, -0.05], [0.12, 0.14], [0.24, 0.42], [0.28, 0.84], [0, 0.84]]],
    [2.55, [[0, 0.3], [0.02, 0.4], [0.04, 0.6], [0.05, 0.9], [0, 0.9]]],
  ];
  const rings = spline(ST.map(([z, h]) => sec(z, h)), 3);
  const tn = rings.map(() => tint(R, hullM, 0.04));
  g.loft(rings, hullM, { crease: 40, cf: (i, j) => (j === 0 || j === 7 ? anti : j === 1 || j === 6 ? boot : j === 2 || j === 5 ? tn[i] : deck) });
  // gunwale: rubbing strake and toe rail following the sheer line
  const sheer = rings.map(r => [r[3][0], r[3][1], r[3][2]]);
  g.sym(() => {
    g.pipe(sheer.map(q => [q[0] + 0.01, q[1] - 0.03, q[2]]), 0.035, boot, { n: 5 });
    g.pipe(sheer.filter((q, i) => i < sheer.length - 2).map(q => [q[0] - 0.05, q[1] + 0.03, q[2]]), 0.022, hullD, { n: 4 });
    // spray rail along the chine
    g.pipe(rings.filter((r, i) => i > 2 && i < rings.length - 1).map(r => [r[2][0] + 0.012, r[2][1], r[2][2]]), 0.018, hullD, { n: 4 });
  });
  // deck: anti-slip panel, hatch on the foredeck, cleats
  g.keep(() => { g.flat(0, 0.69, -0.9, 1.3, 2.6, deckD, { sub: 0.7 }); });
  g.box(0, 0.74, 1.55, 0.5, 0.04, 0.44, hullD, { b: 0.012, nb: true });
  g.sym(() => { for (const z of [-2.1, 0.9]) { g.box(0.78, 0.66, z, 0.04, 0.07, 0.16, engL, { b: 0, nb: true }); } });
  // ── centre console with raked screen, wheel, T-top with radar ──
  g.box(0, 0.68, -0.55, 0.78, 0.62, 0.56, hullM, { b: 0.04, t: [0.92, 0.7], s: [0, -0.06] });
  g.at([0, 1.3, -0.44], [-0.42, 0, 0], () => { g.box(0, 0, 0, 0.74, 0.34, 0.025, boot, { b: 0 }); g.keep(() => g.quad([-0.33, 0.04, 0.014], [0.33, 0.04, 0.014], [0.33, 0.3, 0.014], [-0.33, 0.3, 0.014], P.win)); });
  g.at([0.16, 1.26, -0.82], [-0.9, 0, 0], () => g.thin(() => { g.lathe([[0.11, -0.012], [0.11, 0.012]], boot, { n: 8 }); g.lathe([[0.1, 0.012], [0.1, -0.012]], boot, { n: 8 }); g.tube([0, 0, 0], [0, -0.1, 0], 0.015, boot, { n: 3, caps: false }); }));
  g.box(0, 0.68, -1.22, 0.7, 0.42, 0.3, eng, { b: 0.04 });
  g.box(0, 1.1, -1.34, 0.7, 0.34, 0.07, eng, { b: 0.02 });
  g.sym(() => g.thin(() => { g.tube([0.4, 0.68, -0.3], [0.44, 1.92, -0.42], 0.022, engL, { n: 4, caps: false }); g.tube([0.4, 0.68, -1.4], [0.44, 1.92, -1.28], 0.022, engL, { n: 4, caps: false }); g.tube([0.44, 1.4, -0.38], [0.44, 1.4, -1.33], 0.016, engL, { n: 4, caps: false }); }));
  g.box(0, 1.92, -0.85, 1.06, 0.05, 1.16, hullM, { b: 0.02, cu: hullD });
  g.keep(() => g.box(0, 1.972, -0.85, 0.4, 0.008, 0.5, P.acc, { b: 0, nb: true }));
  g.lathe([[0, 0], [0.16, 0], [0.17, 0.05], [0.12, 0.1], [0, 0.11]], M(0xd8d6cc, 0), { at: [0, 1.99, -0.7], n: 10 });
  antenna(g, 0.44, 1.97, -1.3, 0.55, P, { lean: [0.02, -0.08] });
  antenna(g, -0.44, 1.97, -1.3, 0.5, P, { lean: [-0.02, -0.1], flag: P.accG });
  lamp(g, 0, 1.99, -0.32, 0.03, eng, P.lampW, { d: 0.03 });
  // life ring on the console side
  g.at([-0.41, 1.0, -0.55], [0, 0, Math.PI / 2], () => g.pipe([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [Math.cos(i * Math.PI / 4) * 0.13, 0, Math.sin(i * Math.PI / 4) * 0.13]), 0.035, oran, { n: 5, caps: false }));
  // ── rocket launcher on the foredeck (12 tubes) on a pedestal ──
  g.lathe([[0.2, 0], [0.2, 0.04], [0.09, 0.1], [0.09, 0.3]], olive, { at: [0, 0.7, 0.55], n: 8 });
  g.sym(() => g.box(0.27, 0.96, 0.55, 0.03, 0.2, 0.3, olive, { b: 0, t: [1, 0.6] }));
  g.at([0, 1.2, 0.1], [-0.2, 0, 0], () => {
    const mk = sh(olive, 1.1), r = 0.05, pitch = 0.118;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = (i - 1.5) * pitch, y = (j - 1) * pitch;
      g.lathe([[r, 0], [r, 1.0], [r * 0.7, 1.0], [r * 0.7, 0.9], [0, 0.9]], mk, { at: [x, y, 0], ax: 'z', n: 6, cs: [mk, sh(mk, 0.8), boot, boot] });
    }
    for (const z of [0.12, 0.78]) g.box(0, -0.2, z, 0.52, 0.4, 0.04, sh(olive, 0.8), { b: 0 });
  });
  // ── bow machine gun on a pedestal with a small shield ──
  g.lathe([[0.12, 0], [0.12, 0.03], [0.045, 0.08], [0.045, 0.36]], boot, { at: [0, 0.78, 1.72], n: 7 });
  mgun(g, 0, 1.175, 1.7, P, { L: 0.6, grips: true });
  g.sym(() => g.box(0.13, 1.08, 1.84, 0.16, 0.26, 0.018, hullD, { b: 0 }));
  // ── stern: twin outboards, fuel drums, stowage ──
  g.sym(() => {
    g.box(0.34, 0.5, -2.62, 0.3, 0.46, 0.44, eng, { b: 0.08, t: [0.86, 0.8] });
    g.keep(() => g.box(0.34, 0.74, -2.62, 0.305, 0.04, 0.445, engL, { b: 0 }));
    g.box(0.34, -0.18, -2.64, 0.08, 0.7, 0.2, sh(eng, 1.5), { b: 0.02 });
    g.box(0.34, -0.25, -2.62, 0.02, 0.12, 0.3, sh(eng, 1.5), { b: 0, nb: true });
    g.lathe([[0.05, 0], [0.05, 0.12], [0, 0.18]], engL, { at: [0.34, -0.08, -2.74], ax: [0, 0, -1], n: 6 });
    g.box(0.34, 0.4, -2.47, 0.26, 0.24, 0.06, boot, { b: 0 });
    g.lathe([[0, 0], [0.15, 0], [0.15, 0.2], [0.16, 0.21], [0.15, 0.22], [0.15, 0.42], [0, 0.42]], tint(R, anti, 0.2), { at: [0.6, 0.64, -1.9], n: 8 });
  });
  stowBox(g, -0.1, 0.64, -1.98, 0.5, 0.2, 0.3, olive, P);
  roll(g, [-0.28, 0.9, -1.98], [0.1, 0.9, -1.98], 0.06, P.canvas, P);
  // hanging fenders
  g.sym(() => { for (const z of [-1.3, 0.2]) { g.thin(() => g.tube([0.95, 0.62, z], [0.97, 0.5, z], 0.008, boot, { n: 3, caps: false })); g.lathe([[0, 0], [0.05, 0.02], [0.06, 0.16], [0.04, 0.26], [0, 0.28]], M(0xd0d0c8, 4), { at: [0.985, 0.22, z], n: 6 }); } });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1.18, 2.4], height: 1.6, bake: BAKE };
};
