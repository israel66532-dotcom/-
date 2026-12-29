// Seven Fronts — enemy sites, composed from library parts (credited in public/CREDITS.txt).
// Their own look against the army and the towns: dark dusty walls, earth mounds, sandbags, nets, bare packed ground, dim amber
// lamps and the enemy colour on flags. Footprints, pivots, muzzles and heights are those of the procedural models.
import { G, M, mix, glow } from './models-core.js';
import { T, bpal, slab, flag } from './models-bkit.js';
import { BX } from './models-bext.js';

const HP = Math.PI / 2, BAKE = { dust: { a: 0.3, h: 0.9 } }, DIRT = M(0x74664c, 20), AMB = glow(M(0xffb45a, 3), 0.88);
const ground = (g, w, d) => slab(g, w, d, { top: DIRT, side: M(0x5c5140, 20), panel: Math.max(w, d), gap: 0, var: 0.05, stain: 0.45 });
const lamp = (g, x, y, z) => g.box(x, y, z, 0.14, 0.09, 0.07, AMB, { nb: true, b: 0 });
const bags = (g, x, z, ry = 0, s = [0.5, 0.9, 0.7]) => g.part('sandbags', [x, T, z], [0, ry, 0], s, { lod: 1, tint: [0.8, 0.75, 0.62] });
const net = { lod: 1, tint: [0.8, 0.75, 0.6] }, rust = { lod: 1, tint: [0.75, 0.62, 0.48] };

BX.ehq = p => { const B = bpal(p), g = new G();
  ground(g, 12, 12);
  g.part('e_hq', [-0.7, T, -2.6]); g.part('rmast', [-3.6, T, 0.9], null, [0.9, 0.85, 0.9]); g.part('dish_r', [3.4, T, -5.2], [0, 0.5, 0], 1.6);
  g.part('e_kung', [3.6, T, 3.1], [0, 0.0, 0], 0.95); g.part('e_kpp', [-4.6, T, 4.7], null, 0.9);
  for (const x of [-2.6, 1.0]) bags(g, x, 0.75, 0, [0.42, 1, 0.6]); bags(g, -2.4, 5.4, 0); bags(g, -0.0, 5.4, 0); bags(g, -5.6, 1.6, HP);
  g.part('genset_m', [-5.0, T, 2.9], [0, HP, 0], 0.75, rust); g.part('barrels', [0.9, T, 3.6], null, 0.8); g.part('e_stack', [-1.4, T, 2.9], null, 0.55);
  flag(g, B, 1.9, T, 1.3, 5.2, B.acc, { ry: 0.4 }); for (const x of [-4.9, -0.7, 3.6]) lamp(g, x, T + 1.55, 0.02);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 7.4, bake: BAKE }; };

BX.ecamp = p => { const B = bpal(p), g = new G();
  ground(g, 10, 8);
  g.part('e_guard', [-1.8, T, -2.2]); g.part('tent_a', [3.0, T, -1.6], null, [0.75, 0.85, 0.95], net); g.part('tent_a', [3.0, T, 2.5], [0, HP, 0], [0.55, 0.8, 0.75], net);
  g.part('m_wt', [-3.9, T, 2.3], [0, 0.3, 0], [0.6, 0.62, 0.6], net); g.part('tyres', [-1.2, T, 1.3]); g.part('tyres', [0.1, T, 2.0], [0, 1, 0], 0.8);
  bags(g, -1.6, 3.5); bags(g, 0.8, 3.5); bags(g, -4.45, -0.6, HP); g.part('crates', [0.9, T, -3.0], null, 0.5, rust);
  flag(g, B, 0.9, T, 0.6, 3.4, B.acc, { ry: 0.4 }); lamp(g, -1.8, T + 1.5, -0.6);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.7, bake: BAKE }; };

BX.eworkshop = p => { const B = bpal(p), g = new G();
  ground(g, 12, 10);
  g.part('e_shop', [-0.6, T, -1.9]); g.part('e_store', [-3.2, T, 3.4], null, 0.8); g.part('tyres', [0.2, T, 2.2]); g.part('tyres', [1.0, T, 2.7], [0, 1, 0], 0.8);
  g.part('container', [4.4, T, 3.0], [0, 0.12, 0], [0.55, 0.9, 0.75], rust); g.part('barrels', [2.2, T, 4.1], null, 0.9, rust); g.part('forklift', [2.3, T, 1.9], [0, 0.7, 0], 0.9, rust);
  bags(g, -5.4, 1.6, HP); g.part('genset_m', [4.9, T, -3.9], null, 0.7, rust); flag(g, B, 4.6, T, 1.1, 3.7, B.acc, { ry: 0.4 }); lamp(g, -2.4, T + 1.9, 1.05); lamp(g, 1.8, T + 1.9, 1.05);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9, bake: BAKE }; };

BX.tunnel = p => { const B = bpal(p), g = new G();
  ground(g, 4, 4);
  g.part('e_bunk', [0, T - 0.05, -0.7], null, [0.3, 0.55, 0.2]); g.part('e_adit', [0, T, 0.3], null, [0.95, 0.95, 1]);
  bags(g, -1.45, 1.5, HP, [0.3, 0.9, 0.6]); bags(g, 1.45, 1.5, HP, [0.3, 0.9, 0.6]); g.part('barrels', [1.45, T, -1.4], null, 0.7, rust); lamp(g, 0, T + 1.35, 0.55);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 1], height: 3, bake: BAKE }; };

BX.erocket = p => { const B = bpal(p), g = new G(), t = new G();
  ground(g, 6, 6);
  g.part('e_t63b', [0, T, -0.55]); t.part('e_t63', [0, -0.05, 0.62], [-0.72, 0, 0], 1.0);
  g.part('e_stack', [-1.4, T, -2.1], null, [0.55, 0.8, 0.5]); g.part('e_kung', [1.75, T, -1.35], null, [0.62, 0.95, 0.75]); g.part('crates', [2.2, T, 1.7], null, 0.55, rust);
  bags(g, -1.4, 2.5); bags(g, 1.2, 2.5); bags(g, -2.6, 0.6, HP); flag(g, B, -2.6, T, -1.0, 2.5, B.acc, { ry: 0.4 });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 0.7, 0], t]], muzzle: [0, 1.446963710092553, 1.2380034223645175], height: 2.6, bake: BAKE }; };

BX.edrone = p => { const B = bpal(p), g = new G();
  ground(g, 8, 8);
  g.part('e_shel', [0, T, -2.4], null, [1.0, 1.0, 0.95]); g.part('e_uav', [-2.1, T + 0.35, -2.2], null, 0.95); g.part('pallet', [-2.1, T, -2.2], null, [1, 1.9, 1.3]);
  for (const x of [-2.4, 0, 2.4]) { g.part('m_rdeck', [x, T, 1.5], null, [0.55, 0.75, 0.8], rust); g.part('e_uav', [x, T + 0.75, 1.5], [-0.42, 0, 0], 1.15); }
  g.part('crates', [3.1, T, -0.3], [0, HP, 0], 0.45, rust); g.part('genset_m', [-3.4, T, -0.2], null, 0.65, rust); bags(g, -1.6, 3.4); bags(g, 1.6, 3.4);
  flag(g, B, 2.8, T, 3.2, 3.9, B.acc, { ry: 0.4 }); lamp(g, 0, T + 1.95, -0.95);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 2], height: 4.2, bake: BAKE }; };

BX.eballistic = p => { const B = bpal(p), g = new G();
  ground(g, 8, 8);
  g.part('e_scud', [-1.3, T, 0.35]); g.part('e_boom', [-1.3, 7.5 - 3.085, -2.55], [-HP, 0, 0]);
  g.part('e_kung', [2.3, T, -1.7], null, 0.9); g.part('e_stack', [2.3, T, 2.0], [0, HP, 0], [0.6, 0.9, 0.6]); g.part('genset_m', [0.85, T, 3.2], [0, HP, 0], 0.6, rust);
  bags(g, -3.45, 0, HP); bags(g, -3.45, 2.4, HP); bags(g, 2.6, 3.4); flag(g, B, 2.8, T, 0.5, 3.6, B.acc, { ry: 0.4 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-1.3, 7.5, -2.95], height: 7.7, bake: BAKE }; };

BX.esam = p => { const B = bpal(p), g = new G(), t = new G(), r = new G();
  ground(g, 6, 6);
  g.part('e_s75b', [-0.9, T, 0.4]); t.part('e_s75t', [0, -0.72, 0.41]);
  g.part('container', [1.8, T, -1.6], null, [0.42, 1.18, 0.62], { tint: [0.6, 0.6, 0.45] }); r.part('m_rhead', [0, 0, 0], null, 1.0, { tint: [0.75, 0.72, 0.6] });
  g.part('genset_m', [2.1, T, 0.8], null, 0.65, rust); bags(g, -1.6, 2.6); bags(g, 0.9, 2.6); bags(g, -2.7, -1.4, HP); g.part('crates', [-1.3, T, -2.4], [0, HP, 0], 0.45, rust);
  flag(g, B, 1.8, T, 2.0, 3.0, B.acc, { ry: 0.4 });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, 1.1, 0.4], t], ['radar', [1.8, 2.6, -1.6], r]], muzzle: [0, 1.7337700820126378, 1.6674068675917082], height: 4.2, bake: BAKE }; };

BX.etower = p => { const B = bpal(p), g = new G(), t = new G(), H = { tint: [0.72, 0.66, 0.54] };
  ground(g, 4, 4);
  for (const x of [-0.65, 0.65]) for (const z of [-0.55, 0.75]) { g.part('hesco', [x, T, z], null, [0.95, 1, 0.95], H); g.part('hesco', [x, T + 1.27, z], null, [0.9, 0.96, 0.9], H); }
  for (const [x, z, a] of [[0, 1.35, 0], [-1.15, 0.2, HP], [1.15, 0.2, HP]]) g.part('sandbags', [x, T + 2.42, z], [0, a, 0], [0.42, 0.72, 0.42], { lod: 1, tint: [0.75, 0.7, 0.58] });
  t.part('m_crows', [0, -0.05, 0.3], null, [0.8, 0.85, 0.9], { tint: [0.5, 0.48, 0.42] });
  bags(g, -1.2, 1.75, 0, [0.28, 0.9, 0.4]); g.part('barrels', [1.4, T, -1.5], null, 0.7, rust); g.part('tyres', [-1.4, T, -1.4], null, 0.8); flag(g, B, 0, T + 2.4, -1.0, 2.9, B.acc, { ry: 0.4 });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 2.74, 0.2], t]], muzzle: [0, 0.55, 1.56], height: 4.7, bake: BAKE }; };

BX.ebunker = p => { const B = bpal(p), g = new G();
  ground(g, 14, 14);
  g.part('e_bunk', [0, T - 0.05, -1.0]); g.part('e_adit', [0, T, 4.1], null, [1.35, 1.3, 1.2]);
  g.part('m_wt', [-5.3, T, 4.9], [0, 0.3, 0], [0.75, 0.85, 0.75], net); g.part('rmast', [2.6, T + 3.0, -2.4], null, [0.8, 0.7, 0.8]); g.part('dish_r', [-2.4, T + 3.6, -2.0], [0, 0.4, 0], 1.7);
  g.part('e_kung', [4.9, T, 4.6], null, 0.85); for (const x of [-2.6, 2.6]) bags(g, x, 6.4); bags(g, -6.6, 1.0, HP); bags(g, 6.6, 1.0, HP); g.part('genset_m', [-5.9, T, -5.9], null, 0.8, rust);
  flag(g, B, 2.9, T, 5.3, 5, B.acc, { ry: 0.4 }); lamp(g, 0, T + 1.95, 4.35); lamp(g, -5.0, T + 3.6, 5.0);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 2], height: 8.8, bake: BAKE }; };
