// Seven Fronts — base buildings composed from library parts (see models-bext.js). Layouts are our own; every part is
// credited in public/CREDITS.txt. Each entry keeps the footprint, node names, pivots, muzzle and height of the procedural model.
import { G, M, C, mix, sh, rng } from './models-core.js';
import { T, bpal, slab, stripe, dashes, flag, lampPost, rail, acUnit, dish, pipeRun, vent, flood, bollards, camoNet } from './models-bkit.js';
import { BX } from './models-bext.js';
import { mast } from './models-bext-il2.js';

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
  flag(g, B, 3.3, T, 1.25, 4.1, B.acc, { ry: 0.5, crest: true });
  mast(g, -3.4, 1.0, 0.8, 0.7);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9, bake: BAKE };
};

const HP = Math.PI / 2;
// ── command post (12 x 12): cabin blocks round a walled yard, the taller one two storeys, a signals mast behind and the search radar on a roof ──
BX.hq = p => {
  const B = bpal(p), g = new G(), rdr = new G(), R = rng(101), H = 2.43;
  slab(g, 12, 12, { top: B.slab, panel: 3 });
  for (let i = 0; i < 4; i++) stripe(g, 0.2 + i * 1.3, 1.9, 0.2 + i * 1.3, 4.6, 0.07, B.lineW);
  stripe(g, 0.2, 1.9, 4.1, 1.9, 0.07, B.lineW);
  // left block: two cabins stacked, doors to the yard, a steel stair along the wall
  g.part('cabin', [-3.9, T, -2.4]);
  g.part('cabin', [-3.9, T + H, -2.4], null, 1, { tint: [0.95, 0.97, 0.93] });

  // right block: one cabin, the radar on a pedestal on its roof
  g.part('cabin', [2.6, T, -4.2], [0, -HP, 0], 1, { tint: [1.02, 1.0, 0.97] });
  rdr.part('m_rhead', [0, -0.95, 0]);
  // signals mast between the blocks; roof plant, dish and whips
  g.part('rmast', [-1.35, T, -4.95]);
  g.box(-1.35, T, -4.95, 1.3, 0.14, 1.3, B.concD, { b: 0.03, nb: true });
  g.part('ac', [0.5, T + H, -4.3], [0, HP, 0]); g.part('ac', [-3.9, T + 2 * H, -0.6]); g.part('ac', [1.8, T + H, -4.9], [0, HP, 0]); g.part('dish_r', [-3.4, T + 2 * H, -4.5], [0, 2.4, 0]);
  // yard: blast wall on the right and along the front, gabions and a boom gate at the entrance, generator, light tower, flag
  for (let i = 0; i < 6; i++) g.part('twall', [5.45, T, -1.55 + i * 1.26], [0, HP, 0], [1, 1 + (R() - 0.5) * 0.06, 1], { tint: [1 - R() * 0.07, 1 - R() * 0.07, 1 - R() * 0.07] });
  for (let i = 0; i < 4; i++) g.part('twall', [1.32 + i * 1.26, T, 5.5], null, [1, 1 + (R() - 0.5) * 0.06, 1], { tint: [1 - R() * 0.07, 1 - R() * 0.07, 1 - R() * 0.07] });
  g.part('hesco', [-5.2, T, 5.15]); g.part('hesco', [-3.76, T, 5.15], [0, HP, 0]);
  g.part('cbar_s', [-1.9, T, 5.3], null, 1, { tint: tw(R) });
  g.part('genset_m', [3.9, T, -1.35]);
  pipeRun(g, [[3.3, T + 0.05, -2.0], [3.3, T + 0.05, -2.45], [3.3, T + 0.5, -2.5]], 0.04, B.black);
  g.part('flood', [4.2, T, 3.7], [0, -2.3, 0]);
  flag(g, B, -0.7, T, 3.2, 4.6, B.acc, { ry: 0.35, w: 1.9, h: 1.15, crest: true });
  mast(g, -4.9, 2.6, 0.8, 0.7);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [4.3, 3.54, -4.2], rdr]], muzzle: [0, 3, 0], height: 8.2, bake: BAKE };
};

export const tw = R => [1 - R() * 0.07, 1 - R() * 0.07, 1 - R() * 0.07];
// exhaust stack with a rain cap
export function stack(g, B, x, y0, z, h, r = 0.09) {
  g.tube([x, y0, z], [x, y0 + h, z], r, B.steelD, { n: 7 });
  g.lathe([[r * 1.9, 0], [r * 0.5, r * 1.3], [0, r * 1.4]], B.steelD, { at: [x, y0 + h + r * 0.9, z], n: 7 });
  g.tube([x, y0 + h * 0.55, z], [x, y0 + h * 0.62, z], r * 1.25, B.iron, { n: 7 });
}
// pile of pallets (n high), optionally with a part on top
export function pallets(g, R, x, z, n, ry = 0, top) {
  for (let i = 0; i < n; i++) g.part('pallet', [x + (R() - 0.5) * 0.08, T + i * 0.18, z + (R() - 0.5) * 0.08], [0, ry + (R() - 0.5) * 0.16, 0], 1, { tint: [1 - R() * 0.12, 1 - R() * 0.12, 1 - R() * 0.14] });
  return T + n * 0.18;
}

// ── power station (8 x 8): two canopy sets on plinths with stacks, transformer in a bund, fuel tank, outgoing line on a lattice pylon ──
BX.power = p => {
  const B = bpal(p), g = new G(), R = rng(202);
  slab(g, 8, 8, { top: B.slab, panel: 2 });
  for (const x of [-2.8, -1.25]) {
    g.box(x, T, -1.95, 1.42, 0.12, 2.62, B.concD, { b: 0.02, nb: true });
    g.part('genset', [x, T + 0.12, -1.95], null, 1, { tint: x < -2 ? [1, 1, 1] : [0.94, 0.95, 0.9] });
    stack(g, B, x + 0.3, T + 1.8, -2.75, 1.5);
  }
  pipeRun(g, [[-2.8, T + 0.06, -0.6], [-2.8, T + 0.06, 0.4], [-2.9, T + 0.06, 1.0]], 0.05, B.black);
  pipeRun(g, [[-1.25, T + 0.06, -0.6], [-1.25, T + 0.06, 0.2], [-2.3, T + 0.06, 0.9]], 0.05, B.black);
  // fuel tank behind a blast wall
  g.part('tank_r', [0.75, T, -2.75], [0, 0.6, 0], [0.92, 0.95, 0.92]);
  g.part('twall', [0.25, T, -0.95], null, 0.82, { tint: tw(R) }); g.part('twall', [1.3, T, -0.95], null, 0.82, { tint: tw(R) });
  // transformer on a plinth, kerb and hazard band round the bund
  g.box(2.85, T, -2.15, 2.2, 0.2, 2.9, B.concD, { b: 0.02, nb: true });
  g.part('transformer', [2.85, T + 0.2, -2.15]);
  for (const [x0, z0, x1, z1] of [[1.75, -0.45, 3.95, -0.45], [1.75, -0.45, 1.75, -3.8]]) dashes(g, x0, z0, x1, z1, 0.14, B.yellow, 9, 0.5);
  // switchgear cabinets with status lamps
  for (let i = 0; i < 3; i++) {
    const x = -3.3 + i * 0.86;
    g.part('m_gen', [x, T, 1.35], [0, HP, 0], 0.55, { tint: i === 1 ? [0.8, 0.84, 0.82] : [0.95, 0.95, 0.9] });
    g.keep(() => g.box(x - 0.2, T + 0.75, 1.92, 0.07, 0.07, 0.02, i === 2 ? B.lampR : B.lampG, { b: 0 }));
  }
  // outgoing line: lattice pylon, conductors down to the bushings
  g.part('pylon', [1.7, T, 2.35]);
  g.box(1.7, T, 2.35, 1.5, 0.1, 1.0, B.concD, { b: 0.02, nb: true });
  g.thin(() => { for (const [x, y] of [[0.05, 3.55], [3.35, 3.55], [0.75, 4.45]]) g.pipe([[x, T + y, 2.35], [x * 0.45 + 1.6, T + y - 1.15, 0.4], [2.6 + (x - 1.7) * 0.18, T + 2.0, -1.6]], 0.016, B.black, { n: 3, caps: false }); });
  // perimeter: barriers at the front, bollards by the gate, yard lamp
  g.part('cbar', [-2.75, T, 3.55], null, 1, { tint: tw(R) }); g.part('cbar_s', [3.3, T, 3.55], null, 1, { tint: tw(R) });
  mast(g, -3.05, 0.1, 0.8, 0.7);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 5.8, bake: BAKE, vents: [[-2.5, T + 3.5, -2.75, 1], [-0.95, T + 3.5, -2.75, 1]] };
};

// ── supply depot (10 x 10): steel store shed, shipping containers (one stacked), palletised stores, drums, a forklift at work ──
BX.supply = p => {
  const B = bpal(p), g = new G(), R = rng(404), CH = 2.07;
  slab(g, 10, 10, { top: B.slab, panel: 2.5 });
  stripe(g, 0.4, 1.0, 4.7, 1.0, 0.07, B.lineW); stripe(g, 0.4, 1.0, 0.4, 4.7, 0.07, B.lineW);
  g.part('shed', [-1.15, T, -2.1]);
  g.part('container', [3.7, T, -2.2], [0, -HP, 0], 1, { tint: [0.62, 0.68, 0.5], paint: false });
  g.part('container', [3.7, T + CH, -2.35], [0, -HP, 0], 1, { tint: [0.9, 0.82, 0.66], paint: false });
  g.part('container', [-2.3, T, 3.75], [0, Math.PI, 0], 1, { tint: [0.74, 0.5, 0.4], paint: false });
  // palletised stores
  const y1 = pallets(g, R, 1.45, 2.0, 1, 0.05); g.part('crates', [1.45, y1, 2.0], [0, HP, 0], [0.45, 0.8, 0.42]);
  pallets(g, R, 1.5, 3.75, 5, HP);
  const y2 = pallets(g, R, 3.0, 1.95, 2, 0); g.part('barrels', [3.0, y2, 1.9], [0, 0.4, 0], 0.9);
  g.part('barrels', [4.15, T, 4.05], [0, 2.2, 0]); g.part('tyres', [0.75, T, 0.45], [0, 0.3, 0], 0.85);
  g.part('forklift', [3.4, T, 3.4], [0, -2.5, 0]);
  mast(g, -4.05, 1.6, 0.8, 0.7);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 3.6, bake: BAKE };
};

// ── vehicle factory (12 x 10): assembly hall with two bay doors to the front, site office, stacks, yard with spares ──
BX.factory = p => {
  const B = bpal(p), g = new G(), R = rng(505);
  slab(g, 12, 10, { top: B.slab, panel: 3 });
  for (const x of [-3.95, -0.25]) stripe(g, x, 4.5, x, 4.95, 0.08, B.yellow);
  g.part('hall', [-2.1, T, -0.25], [0, Math.PI, 0]);
  stack(g, B, -4.9, T + 3.4, -3.7, 2.2, 0.15); stack(g, B, -4.9, T + 3.4, -2.7, 2.2, 0.15);
  g.part('cabin', [4.05, T, -1.7], null, 1, { tint: [0.97, 0.97, 0.93], paint: false });
  g.part('ac', [4.05, T + 2.43, -3.9]);
  // yard: spare tyres, pallets, drums, generator, forklift
  g.part('tyres', [2.4, T, 2.3]); g.part('tyres', [3.35, T, 2.1], [0, 1.1, 0], [1, 0.76, 1]);
  const y1 = pallets(g, R, 5.0, 2.4, 2, HP); g.part('barrels', [5.0, y1, 2.35], [0, 2.6, 0], 0.9);
  pallets(g, R, 5.05, 4.1, 4, 0);
  g.part('forklift', [3.3, T, 3.9], [0, 2.0, 0]);
  mast(g, 1.4, 4.0, 0.8, 0.7);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 6, bake: BAKE, vents: [[-4.9, T + 5.9, -3.7, 1.3]] };
};

// supply depot in the open: container, tarpaulin stacks, pallets and drums on packed ground
BX.pile = p => { const g = new G(), DRY = { tint: [0.9, 0.84, 0.7] };
  g.part('container', [-0.9, 0, -1.35], [0, 0.05, 0], [0.6, 0.95, 0.8], { tint: [0.62, 0.7, 0.62] }); g.part('container', [-0.7, 1.9, -1.35], [0, -0.04, 0], [0.3, 0.38, 0.7], { tint: [0.8, 0.6, 0.45] });
  g.part('crates', [1.55, 0, -0.9], null, [0.75, 1.0, 0.6], DRY); g.part('crates', [-1.35, 0, 1.1], [0, 1.45, 0], [0.7, 0.9, 0.5], { ...DRY, lod: 1 });
  for (const [x, z, a] of [[0.55, 1.5, 0.1], [1.75, 1.35, -0.2]]) { g.part('pallet', [x, 0, z], [0, a, 0], 0.95); g.part('barrels', [x, 0.16, z], [0, a + 0.6, 0], 0.85); }
  g.part('tyres', [2.1, 0, 0.45], null, 0.75); g.part('hesco', [-2.1, 0, -0.1], null, [0.55, 0.6, 0.55]);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 2.7, bake: { dust: { a: 0.3, h: 0.7 } } }; };

// building site: truss frame over the prepared slab, stores beside it; view.js stretches it to the footprint while something is built
BX.site = p => { const B = bpal(p), g = new G(), R = rng(77);
  slab(g, 10, 10, { top: B.slab, panel: 2.5, stain: 0.4 });
  g.part('scaf', [0, T, 0]);
  pallets(g, R, -3.6, 3.7, 3, 0.1); g.part('crates', [3.4, T, 3.6], [0, HP, 0], 0.5); g.part('cbar_s', [-1.2, T, 4.5]); 
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 5, bake: BAKE }; };
