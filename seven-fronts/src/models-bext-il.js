// Seven Fronts — base buildings composed from library parts (see models-bext.js). Layouts are our own; every part is
// credited in public/CREDITS.txt. Each entry keeps the footprint, node names, pivots, muzzle and height of the procedural model.
import { G, M, C, mix, sh, rng } from './models-core.js';
import { T, bpal, slab, stripe, dashes, flag, lampPost, rail, acUnit, dish, pipeRun, vent, flood } from './models-bkit.js';
import { BX } from './models-bext.js';
import { hqRadar } from './models-bld.js';

const BAKE = { dust: { a: 0.22, h: 0.7 } };

// ── barracks (10 x 8): two frame tents on a gravel pad, gabion wall on the flanks, kit and a flag in the yard ──
BX.barracks = p => {
  const B = bpal(p), g = new G(), R = rng(303);
  slab(g, 10, 8, { top: B.gravel, panel: 5, gap: 0, var: 0.03, stain: 0.3 });
  stripe(g, 0, 0.9, 0, 3.9, 1.0, sh(B.slabD, 1.05));
  // tents, doors to the front
  g.part('tent_a', [-2.3, T, -1.55]);
  g.part('tent_a', [2.3, T, -1.55], null, 1, { tint: [0.93, 0.97, 0.9] });
  // gabion wall on both flanks of the yard, open to the front
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) g.part('hesco', [sx * 4.27, T, 1.55 + i * 1.44], [0, (i + (sx > 0 ? 1 : 0)) % 2 * Math.PI / 2, 0], [1, 1 + (R() - 0.5) * 0.08, 1]);
  // yard: sandbag position by the gate, stores under a tarp
  g.part('sandbags', [1.9, T, 3.05], [0, Math.PI, 0], [0.62, 0.9, 0.9]);
  g.part('crates', [-2.6, T, 2.35], [0, Math.PI / 2, 0], 0.8);
  flag(g, B, 3.3, T, 1.25, 4.1, B.acc, { ry: 0.5, cf: (i, j) => (i === 1 || i === 2 ? B.white : B.acc) });
  lampPost(g, B, -3.4, T, 1.0, 3.4, Math.PI / 2);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9, bake: BAKE };
};

const HP = Math.PI / 2;
// open steel stair: treads between two stringers, top tread level with (x, y1, z0), running down toward +Z
function steelStair(g, B, x, y0, y1, z0, w, n) {
  const rise = (y1 - y0) / n, run = 0.3;
  for (let i = 0; i < n; i++) g.box(x, y1 - rise * i - 0.04, z0 + run * (i + 0.5), w, 0.04, run * 0.86, B.steelD, { b: 0, nb: true });
  g.thin(() => { for (const s of [-1, 1]) g.tube([x + s * w / 2, y1 - 0.06, z0], [x + s * w / 2, y0 + 0.02, z0 + run * n], 0.035, B.steelD, { n: 4, caps: false }); });
  return z0 + run * n;
}
// boom gate: post at (x, z), boom toward -X
function boomGate(g, B, x, z, n = 6) {
  g.box(x, T, z, 0.18, 1.0, 0.18, B.steelD);
  g.at([x, T + 0.95, z], [0, 0, 0.1], () => { for (let i = 0; i < n; i++) g.box(-0.3 - i * 0.5, 0, 0, 0.5, 0.09, 0.07, i % 2 ? B.white : B.red, { b: 0 }); g.box(0.3, -0.03, 0, 0.36, 0.16, 0.16, B.steelD); });
}

// ── command post (12 x 12): cabin blocks round a walled yard, the taller one two storeys, a signals mast behind and the search radar on a roof ──
BX.hq = p => {
  const B = bpal(p), g = new G(), rdr = hqRadar(B), R = rng(101), H = 2.43;
  slab(g, 12, 12, { top: B.slab, panel: 3 });
  for (let i = 0; i < 4; i++) stripe(g, 0.2 + i * 1.3, 1.9, 0.2 + i * 1.3, 4.6, 0.07, B.lineW);
  stripe(g, 0.2, 1.9, 4.1, 1.9, 0.07, B.lineW);
  // left block: two cabins stacked, doors to the yard, a steel stair along the wall
  g.part('cabin', [-3.9, T, -2.4]);
  g.part('cabin', [-3.9, T + H, -2.4], null, 1, { tint: [0.95, 0.97, 0.93] });
  g.box(-1.84, T + H - 0.07, -2.5, 0.9, 0.07, 2.4, B.steelD, { b: 0, nb: true });
  g.thin(() => { for (const z of [-3.6, -1.4]) g.tube([-1.45, T, z], [-1.45, T + H - 0.07, z], 0.04, B.steelD, { n: 4, caps: false }); });
  const zs = steelStair(g, B, -1.84, T, T + H, -1.3, 0.8, 9);
  rail(g, B, [[-1.42, T + H, -3.68], [-1.42, T + H, -1.3]], 0.9); rail(g, B, [[-2.26, T + H, -3.68], [-1.42, T + H, -3.68]], 0.9);
  rail(g, B, [[-1.42, T + H, -1.3], [-1.42, T + 0.02, zs]], 0.9);
  // right block: one cabin, the radar on a pedestal on its roof
  g.part('cabin', [2.6, T, -4.2], [0, -HP, 0], 1, { tint: [1.02, 1.0, 0.97] });
  g.box(4.3, T + H, -4.2, 1.3, 0.07, 1.3, B.steel, { b: 0.02 });
  g.lathe([[0.36, 0.07], [0.36, 0.2], [0.2, 0.28], [0.2, 0.76], [0.3, 0.84], [0.3, 0.91]], B.steelD, { at: [4.3, T + H, -4.2], n: 8 });
  // signals mast between the blocks; roof plant, dish and whips
  g.part('rmast', [-1.35, T, -4.95]);
  g.box(-1.35, T, -4.95, 1.3, 0.14, 1.3, B.concD, { b: 0.03, nb: true });
  acUnit(g, B, 0.5, T + H, -4.3, HP, 0.9); acUnit(g, B, -3.9, T + 2 * H, -0.4, 0, 0.9);
  dish(g, B, -3.6, T + 2 * H, -4.6, 0.6, 2.4, 0.7); vent(g, B, 1.8, T + H, -3.6);
  g.thin(() => { g.tube([-4.9, T + 2 * H, -2.2], [-4.86, T + 2 * H + 1.9, -2.2], 0.022, B.iron, { n: 4, r2: 0.012 }); g.tube([-3.0, T + 2 * H, -3.2], [-3.0, T + 2 * H + 1.4, -3.2], 0.02, B.iron, { n: 4, r2: 0.012 }); });
  g.keep(() => g.box(2.05, T + 1.35, -2.56, 0.7, 0.42, 0.04, B.acc, { b: 0 }));
  // yard: blast wall on the right and along the front, gabions and a boom gate at the entrance, generator, light tower, flag
  for (let i = 0; i < 6; i++) g.part('twall', [5.45, T, -1.55 + i * 1.26], [0, HP, 0], [1, 1 + (R() - 0.5) * 0.06, 1], { tint: [1 - R() * 0.07, 1 - R() * 0.07, 1 - R() * 0.07] });
  for (let i = 0; i < 4; i++) g.part('twall', [1.32 + i * 1.26, T, 5.5], null, [1, 1 + (R() - 0.5) * 0.06, 1], { tint: [1 - R() * 0.07, 1 - R() * 0.07, 1 - R() * 0.07] });
  g.part('hesco', [-5.2, T, 5.15]); g.part('hesco', [-3.76, T, 5.15], [0, HP, 0]);
  boomGate(g, B, 0.45, 5.3, 6);
  g.part('genset_m', [3.9, T, -1.35]);
  pipeRun(g, [[3.3, T + 0.05, -2.0], [3.3, T + 0.05, -2.45], [3.3, T + 0.5, -2.5]], 0.04, B.black);
  g.part('flood', [4.2, T, 3.7], [0, -2.3, 0]);
  flag(g, B, -0.7, T, 3.2, 4.6, B.acc, { ry: 0.35, w: 1.25, h: 0.8, cf: (i, j) => (i === 1 || i === 2 ? B.white : B.acc) });
  lampPost(g, B, -5.6, T, 2.6, 3.6, HP);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [4.3, 3.54, -4.2], rdr]], muzzle: [0, 3, 0], height: 8.2, bake: BAKE };
};
