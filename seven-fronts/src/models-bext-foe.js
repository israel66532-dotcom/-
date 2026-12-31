// Seven Fronts — sites of the other side, composed from library parts (credited in public/CREDITS.txt).
// Another architecture than ours: raw concrete frames filled with brick, tin roofs, tarpaulins and nets, sandbags, rubble, packed earth.
// Dark red only as thin bands and plain flags. Walls stand on bare ground, lamps are dim and amber.
import { G, M, sh, glow } from './models-core.js';
import { T, bpal, slab, flag, pipeRun } from './models-bkit.js';
import { sideMat } from './models-bext-paint.js';
import { band } from './models-bext-hqkit.js';
import { heap as heap0 } from './models-bext-ruin.js';
import { BX } from './models-bext.js';

const HP = Math.PI / 2, BAKE = { dust: { a: 0.3, h: 0.9 } }, DIRT = M(0x74664c, 20), AMB = glow(M(0xffb45a, 3), 0.88);
const TIN = [M(0x8a7a66, 0), M(0x7a5c45, 0), M(0x86857d, 0)], BLOCK = M(0x8f897c, 2), WOOD = M(0x6d563a, 12);
const ground = (g, w, d) => slab(g, w, d, { top: DIRT, side: M(0x5c5140, 20), panel: Math.max(w, d), gap: 0, var: 0.05, stain: 0.45 });
const lamp = (g, x, y, z) => g.box(x, y, z, 0.14, 0.09, 0.07, AMB, { nb: true, b: 0 });
const bags = (g, x, z, ry = 0, s = [0.6, 1.1, 0.8], y = T) => g.part('sandbags', [x, y, z], [0, ry, 0], s, { tint: [0.8, 0.74, 0.6] });
const net = { lod: 1, tint: [0.8, 0.75, 0.6] }, rust = { lod: 1, tint: [0.78, 0.6, 0.46], paint: false };
const LT = { tint: [1.75, 1.6, 1.42] };
const tarp = (g, x, z, ry = 0, s = 1) => g.part('x_tarp', [x, T, z], [0, ry, 0], s);
// lapped tin sheets as a lean-to or roof patch: centre, size, slope; weighed down with tyres
const tin = (g, x, y, z, w, d, tilt = 0.1, seed = 0) => g.at([x, y, z], [tilt, 0, 0], () => { const n = Math.max(2, Math.round(w / 1.15)); for (let i = 0; i < n; i++) { const c = TIN[(i * 7 + seed) % 3]; g.box(-w / 2 + (i + 0.5) * w / n, (i % 2) * 0.03, ((i * 5 + seed) % 3 - 1) * 0.12, w / n + 0.12, 0.05, d, c, { b: 0 }); for (let k = 0; k < 3; k++) g.box(-w / 2 + (i + 0.2 + k * 0.3) * w / n, (i % 2) * 0.03 + 0.045, ((i * 5 + seed) % 3 - 1) * 0.12, 0.05, 0.035, d, sh(c, 0.82), { b: 0, nb: true }); } });
// net on poles over a place of w x d
const cover = (g, x, y, z, w, d, ry = 0) => g.at([x, 0, z], [0, ry, 0], () => { g.part('x_net', [0, y - 0.75, 0], [0.04, 0, 0.03], [w / 6, 1, d / 6]); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.tube([a * w * 0.47, T, b * d * 0.47], [a * w * 0.45, y, b * d * 0.45], 0.06, WOOD, { n: 5 }); });
const heap = (g, x, z, w, d, h, a = 0) => heap0(g, x, z, w, d, h, a, { tint: [0.66, 0.57, 0.46] });
const flags = (g, p, x, z, h, s = 1) => flag(g, bpal(p), x, T, z, h, sideMat(p), { ry: 0.6, w: 1.9 * s, h: 1.15 * s });

// headquarters (20 x 20): a frame block left half finished, brick between the columns, an annex under tin, a net over the vehicles
BX.ehq = p => { const B = bpal(p), side = sideMat(p), g = new G(), r = new G();
  ground(g, 20, 20);
  const x = -1.6, z = -4.4, w = 12.6, d = 7.6;
  g.part('x_frame', [x, T, z]); band(g, x, z, w - 0.5, d - 0.5, T + 4.05, side, 0.24, 0.12);
  for (const u of [-6.2, -3.4, 0.4, 3.2]) bags(g, u, z + d / 2 + 0.55);
  bags(g, x + w / 2 + 0.6, -5.8, HP); bags(g, x + w / 2 + 0.6, -3.2, HP);
  for (const u of [-5.4, -1.8]) bags(g, u, z + d / 2 - 0.7, 0, [0.5, 1, 0.6], T + 7.6); bags(g, x + w / 2 - 0.8, z + 1.4, HP, [0.5, 1, 0.6], T + 7.6);   // parapet of bags on the roof
  g.part('rmast', [-5.6, T + 7.5, z - 1.6], null, [0.9, 0.6, 0.9]); r.part('dish_r', [0, 0, 0], null, 2.6, rust); g.box(1.6, T + 7.5, z - 1.4, 0.9, 0.5, 0.9, BLOCK, { b: 0.03 });
  g.part('x_pill', [7.6, T, 6.4], [0, HP, 0], [0.8, 0.95, 0.7]);
  g.part('x_hut', [-6.6, T, 3.8], null, [1.2, 0.9, 0.9], LT); g.part('x_net', [-3.6, T + 1.9, 3.4], [0, 0, -0.05], [0.36, 0.5, 0.6]); g.part('tyres', [-7.4, T + 2.8, 3.0], null, 0.6); lamp(g, -6.0, T + 2.25, 6.3);
  g.part('e_kung', [1.6, T, 3.6], [0, 0.1, 0], 1.25); cover(g, 1.7, 3.6, 3.8, 6.2, 5.6); g.part('e_kpp', [-2.8, T, 8.4], null, 1.05);
  heap(g, 8.2, -8.2, 3.2, 3.0, 1.3, 0.6); heap(g, 8.0, -0.6, 2.6, 2.4, 0.8, 1.9); tarp(g, 5.9, 0.9, 0.2, 1.1); g.part('genset_m', [-8.7, T, -0.6], [0, HP, 0], 1.0, rust); g.part('barrels', [5.6, T, 8.6], null, 1);
  bags(g, -7.4, 9.0); bags(g, 1.4, 9.0); flags(g, p, 4.2, 7.0, 6.0, 1.3); for (const u of [-5.4, -0.6, 3.4]) lamp(g, u, T + 2.5, z + d / 2 + 0.12);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [1.6, T + 8.0, z - 1.4], r]], muzzle: [0, 3, 0], height: 11.4, bake: BAKE, mass: [[x, z, w, d, 8.6]] }; };

// camp (16 x 12): a brick house of two parts, tents under a net, a lookout
BX.ecamp = p => { const B = bpal(p), side = sideMat(p), g = new G(), f = new G();
  ground(g, 16, 12);
  const x = -1.2, z = -2.6;
  g.part('x_brick', [x, T, z]); tin(g, 1.9, T + 5.45, z - 0.2, 6.4, 5.6, 0.06, 2); tin(g, -4.6, T + 2.85, z - 0.2, 6.2, 4.2, 0.07, 0); g.part('tyres', [2.6, T + 5.5, z - 0.8], null, 0.6); g.part('tyres', [0.6, T + 5.5, z + 1.0], [0, 1, 0], 0.55); g.part('tyres', [-4.6, T + 2.9, z + 0.2], [0, 2, 0], 0.55);
  g.part('tent_a', [-5.4, T, 3.4], [0, HP, 0], [1.0, 1.05, 1.0], { ...net, paint: false }); g.part('tent_a', [0.2, T, 3.6], [0, HP, 0], [1.0, 1.05, 1.0], { ...net, paint: false }); cover(g, -2.6, 3.7, 3.5, 5.6, 4.6);
  g.part('m_wt', [6.0, T, -3.6], [0, 0.3, 0], [0.8, 1.0, 0.8], net); tarp(g, 4.6, 3.6, 0.3); bags(g, -4.4, 5.6); bags(g, 1.8, 5.6); bags(g, 7.4, 2.0, HP); heap(g, 6.6, 0.2, 2.2, 2.0, 0.7, 0.8);
  g.part('barrels', [4.0, T, 0.9], null, 0.95, rust); flags(g, p, 6.6, 4.8, 5.4, 1.1); lamp(g, -4.6, T + 2.4, z + 2.3); lamp(g, 1.6, T + 2.4, z + 3.0);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 6.6, bake: BAKE, vents: [[-1.9, T + 1.0, 5.0, 0.45]], mass: [[x, z, 12.2, 6, 5.4]] }; };

// workshop (18 x 14): long brick shed under a tin roof with three gates, a scrap yard, a smoking stove pipe
BX.eworkshop = p => { const B = bpal(p), side = sideMat(p), g = new G();
  ground(g, 18, 14);
  const x = -0.8, z = -2.4;
  g.part('x_shop', [x, T, z]); g.keep(() => g.box(x, T + 2.6, z + 4.0, 14.0, 0.2, 0.08, side, { b: 0 }));
  tin(g, -3.4, T + 4.8, z + 0.6, 3.6, 2.6, 0.13, 1); for (const [u, v] of [[-5.6, 0.4], [1.6, 1.4], [4.8, -0.4]]) g.part('tyres', [u, T + 4.6 - v * 0.1, z + v], [0, u, 0], 0.55);
  g.part('container', [6.4, T, 4.9], [0, 0.12, 0], [0.85, 1.1, 0.95], rust); g.part('container', [6.5, T + 2.2, 4.8], [0, 0.0, 0], [0.8, 1.05, 0.92], { ...rust, tint: [0.62, 0.68, 0.6] });
  g.part('e_store', [-5.4, T, 5.0], null, 1.1); g.part('tyres', [-0.6, T, 5.2], null, 1.1); g.part('tyres', [0.6, T, 5.9], [0, 1, 0], 1.0); tarp(g, -1.9, 3.7, 0.2); g.part('forklift', [2.4, T, 4.2], [0, 0.7, 0], 1.1, rust); g.part('barrels', [3.6, T, 6.0], null, 1, rust);
  heap(g, 8.0, -5.4, 2.4, 2.6, 1.0, 1.0); bags(g, -8.3, 2.4, HP); bags(g, -7.0, 6.4); pipeRun(g, [[6.2, T + 0.6, -5.4], [6.9, T + 0.6, -5.4], [6.9, T + 6.6, -5.4]], 0.18, TIN[1], { n: 8 });
  flags(g, p, 8.2, 1.4, 5.0, 1.1); for (const u of [-5.4, -1.0, 3.6]) lamp(g, u, T + 2.95, z + 4.12);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 6.2, bake: BAKE, vents: [[6.9, T + 6.7, -5.4, 0.8]], mass: [[x, z, 14.6, 8.6, 5.0]] }; };

// tunnel mouth (6 x 6): portal in a bank of rubble, half hidden under a net
BX.tunnel = p => { const g = new G();
  ground(g, 6, 6);
  g.part('e_bunk', [0, T - 0.05, -1.0], null, [0.42, 0.72, 0.3]); g.part('e_adit', [0, T, 0.6], null, [1.35, 1.3, 1.2]);
  heap(g, -2.0, -1.4, 2.4, 2.6, 1.5, 0.5); heap(g, 2.0, -1.6, 2.4, 2.6, 1.7, 1.6);
  bags(g, -2.0, 1.9, HP, [0.4, 1.1, 0.8]); bags(g, 2.0, 1.9, HP, [0.4, 1.1, 0.8]); g.part('x_net', [0.1, 2.75, 1.0], [0.16, 0.05, 0.03], [0.8, 0.7, 0.4]); for (const s of [-1, 1]) g.tube([s * 2.2, T, 2.1], [s * 2.2, 2.9, 2.1], 0.06, WOOD, { n: 5 });
  tarp(g, 2.2, 0.4, HP, 0.6); flags(g, p, -2.4, 2.4, 3.6, 0.7); lamp(g, 0, T + 2.05, 1.15);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 1], height: 3.6, bake: BAKE }; };

// a road charge that has been found: two drums in a freshly dug heap, a tarpaulin half drawn away
BX.charge = () => { const g = new G();
  heap(g, 0, 0, 3.0, 2.6, .5, .4); g.part('barrels', [0.15, 0.16, 0.05], [0, 0.6, 0], 0.72, { tint: [1.0, 0.66, 0.5] }); g.part('x_tarp', [-0.75, 0.1, 0.5], [0, 0.9, 0], 0.42);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 1.4 }; };

// gun post (6 x 6): a pillbox with a storey of blocks on it, bags round the gun
BX.etower = p => { const B = bpal(p), side = sideMat(p), g = new G(), t = new G();
  ground(g, 6, 6);
  g.part('x_hut', [0, T, -0.2], null, [1.02, 1.0, 0.76], LT); g.box(0, T + 3.0, -0.2, 3.9, 0.2, 3.9, BLOCK, { b: 0.04 }); band(g, 0, -0.2, 4.02, 4.04, T + 2.86, side, 0.16, 0.04);
  for (const [u, v, a, l] of [[0, 1.6, 0, 0.72], [0, -2.0, 0, 0.72], [-1.8, -0.2, HP, 0.6], [1.8, -0.2, HP, 0.6]]) bags(g, u, v, a, [l, 1.0, 0.62], T + 3.18);
  t.part('m_crows', [0, 0, 0.3], null, [0.95, 0.95, 1.05], { tint: [0.5, 0.48, 0.42], paint: false });
  bags(g, -1.4, 2.4, 0, [0.42, 1.1, 0.7]); bags(g, 2.5, 0.6, HP, [0.42, 1.1, 0.7]); tarp(g, 2.2, 2.3, 0.4, 0.6); heap(g, -2.3, -1.8, 1.8, 2.0, 0.9, 0.5); flags(g, p, -2.4, 1.2, 5.4, 0.8);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 3.3, -0.1], t]], muzzle: [0, 0.62, 1.8], height: 5.4, bake: BAKE }; };

// rocket pit (10 x 10): launcher in a ring of bags, block shed under tin, stacks under tarpaulins
BX.erocket = p => { const B = bpal(p), g = new G(), t = new G();
  ground(g, 10, 10);
  const K = 1.45; g.part('e_t63b', [0.4, T, 0.6], null, K); t.part('e_t63', [0, -0.05 * K, 0.62 * K], [-0.72, 0, 0], K);
  g.part('x_gar', [-0.6, T, -3.2], null, [0.8, 0.9, 0.72]); g.keep(() => g.box(-0.6, T + 1.85, -1.68, 7.0, 0.16, 0.06, sideMat(p), { b: 0 }));
  for (const [x, z, a] of [[-1.6, 3.6, 0.2], [1.6, 3.9, -0.1], [3.4, 2.4, 1.0], [-2.7, 1.6, HP]]) bags(g, x, z, a, [0.62, 1.2, 0.85]);
  tarp(g, -3.8, -0.6, 0.1); tarp(g, 4.0, -0.9, HP, 0.9); g.part('crates', [3.9, T, 4.1], null, 0.6, rust); heap(g, 4.0, -3.6, 1.8, 2.2, 0.8); flags(g, p, -4.2, 3.6, 4.4, 0.9); lamp(g, -0.6, T + 2.2, -1.6);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0.4, 0.7 * K, 0.6], t]], muzzle: [0, 1.45 * K, 1.24 * K], height: 3.6, bake: BAKE }; };

// drone yard (12 x 12): row of brick garages, three rails with their aircraft, a net over the fuel
BX.edrone = p => { const g = new G();
  ground(g, 12, 12);
  g.part('x_gar', [-0.6, T, -3.4], null, [1.05, 1.1, 1.0]); g.keep(() => g.box(-0.6, T + 2.3, -1.18, 9.6, 0.18, 0.06, sideMat(p), { b: 0 }));
  const Q = [0, 1, 2].map(() => { const r = new G(); r.part('m_rdeck', [0, 0, 0], null, [0.78, 1.05, 1.1], rust); return r; }), D = [-3.4, 0, 3.4].map(() => { const d = new G(); d.part('e_uav', [0, 0, 0], [-0.42, 0, 0], 1.75); return d; });
  tarp(g, 5.0, -1.4, HP); g.part('genset_m', [-5.0, T, -0.4], null, 0.95, rust); bags(g, -2.6, 5.2); bags(g, 2.0, 5.2); bags(g, -5.4, 2.6, HP); bags(g, 5.5, 3.2, HP); g.part('barrels', [5.0, T, 0.7], null, 1, rust); heap(g, 5.1, -4.6, 1.6, 2.0, 0.8);
  flags(g, p, 4.9, 5.1, 5.0, 1.0); lamp(g, -0.6, T + 2.6, -1.1);
  return { nodes: [['hull', [0, 0, 0], g], ...D.map((d, i) => ['d' + i, [(i - 1) * 3.4, T + 1.08, 1.9], d]), ...Q.map((d, i) => ['r' + i, [(i - 1) * 3.4, T, 1.9], d])], muzzle: [0, 2.4, 3], height: 4.8, bake: BAKE }; };

// ballistic site (12 x 12): the carrier with its missile raised between walls of bags, control truck under a net
BX.eballistic = p => { const g = new G(), K = 1.3;
  ground(g, 12, 12);
  const Y = 7.5 * K; g.part('e_scud', [-1.6, T, 0.8], null, K); const b = new G(), y0 = Y - 6.17 * K;   // the missile turns about its tail: alive.js lays it down on the carrier between two salvos
  b.part('e_boom', [0, 3.085 * K, 0], [-HP, 0, 0], K); b.keep(() => { b.lathe([[0.47, 0], [0.47, 0.3]], sideMat(p), { at: [0, Y * 0.68 - y0, 0], n: 14 }); });
  g.part('e_kung', [3.6, T, -2.6], null, 1.25); cover(g, 3.6, 3.4, -2.6, 4.2, 5.2); g.part('e_stack', [3.4, T, 3.2], [0, HP, 0], [0.8, 1.1, 0.8]); tarp(g, 1.2, 4.6, 0.2); g.part('genset_m', [-4.7, T, 4.7], [0, HP, 0], 0.9, rust);
  for (const z of [-3.2, -0.6, 2.0]) g.part('hesco', [-4.9, T, z], null, [1.2, 1.5, 1.8], { tint: [0.72, 0.66, 0.54] }); bags(g, -1.6, 5.4); bags(g, 4.6, 5.3); heap(g, 5.0, 0.8, 1.6, 2.0, 0.7); flags(g, p, 5.2, 4.0, 5.4, 1.0);
  return { nodes: [['hull', [0, 0, 0], g], ['boom', [-1.6, y0, 0.8 - 2.9 * K], b]], muzzle: [-1.6, Y, 0.8 - 2.9 * K - 0.4], height: 10, bake: BAKE }; };

// air-defence launcher (10 x 10) in a ring of earth-filled baskets, search radar on a block hut
BX.esam = p => { const g = new G(), t = new G(), r = new G(), K = 1.5, Q = { tint: [0.72, 0.66, 0.54] };
  ground(g, 10, 10);
  g.part('e_s75b', [-0.8, T, 0.8], null, K); t.part('e_s75t', [0, -0.72 * K, 0.41 * K], null, K);
  g.part('x_hut', [3.2, T, -2.6], null, [0.75, 0.8, 0.72], LT); band(g, 3.2, -2.6, 2.96, 3.84, T + 2.2, sideMat(p), 0.15, 0.04); r.part('m_rhead', [0, 0, 0], null, 1.7, { tint: [0.75, 0.72, 0.6], paint: false });
  for (const [x, z] of [[-4.2, -1.4], [-4.2, 0.6], [-4.2, 2.6], [-2.4, -3.9], [-0.4, -3.9]]) g.part('hesco', [x, T, z], null, [1.3, 1.1, 1.4], Q);
  bags(g, -2.2, 4.3); bags(g, 0.9, 4.3); tarp(g, 3.6, 0.6, HP, 0.95); g.part('genset_m', [3.9, T, 3.0], null, 0.95, rust); flags(g, p, 4.2, 4.4, 4.6, 0.9); lamp(g, 3.2, T + 1.9, -0.6);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.8, 1.1 * K, 0.8], t], ['radar', [3.2, T + 2.5, -2.6], r]], muzzle: [0, 1.734 * K, 1.667 * K], height: 5.6, bake: BAKE }; };

// deep bunker (22 x 22): earth-covered hill with two portals, antennas, a ruined frame on its back
BX.ebunker = p => { const B = bpal(p), side = sideMat(p), g = new G(), r = new G();
  ground(g, 22, 22);
  g.part('e_bunk', [-0.6, T - 0.05, -2.6], null, [1.45, 1.5, 1.25]); g.part('e_adit', [-2.6, T, 5.3], null, [1.9, 1.9, 1.6]); g.part('e_adit', [3.6, T, 5.1], null, [1.5, 1.5, 1.5]);
  g.keep(() => { g.box(-2.6, T + 3.75, 6.0, 5.4, 0.22, 0.1, side, { b: 0 }); g.box(3.6, T + 2.95, 5.9, 4.2, 0.2, 0.1, side, { b: 0 }); });
  g.part('x_pill', [8.4, T, 5.4], [0, HP, 0], [0.95, 1.1, 0.75]); g.part('m_wt', [-8.6, T, 7.4], [0, 0.3, 0], [1.0, 1.15, 1.0], net); g.part('rmast', [4.4, T + 4.0, -4.2], null, [1.1, 0.9, 1.1]); r.part('dish_r', [0, 0, 0], null, 3.2, rust); g.box(-3.6, T + 4.2, -3.2, 1.6, 2.0, 1.6, BLOCK, { b: 0.04 });
  g.part('e_kung', [8.0, T, -1.4], null, 1.3); cover(g, 8.0, 3.6, -1.4, 4.8, 5.4); heap(g, -8.6, -2.4, 3.4, 4.0, 1.8, 0.4); heap(g, 8.8, -7.4, 3.0, 3.0, 1.4, 1.2); heap(g, -8.8, -8.0, 3.0, 3.2, 1.2, 2.0);
  tarp(g, 0.6, 7.8, 0.2, 1.1); tarp(g, -6.0, 9.2, 0.9); for (const x of [-4.6, -0.6, 5.4]) bags(g, x, 9.9); bags(g, -10.2, 3.0, HP); bags(g, 10.2, 2.6, HP); g.part('genset_m', [-9.4, T, 0.8], null, 1.1, rust); g.part('barrels', [6.4, T, 8.4], null, 1.1);
  flags(g, p, 8.6, 8.6, 6.4, 1.4); lamp(g, -2.6, T + 3.1, 6.1); lamp(g, 3.6, T + 2.4, 5.98);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [-3.6, T + 6.2, -3.2], r]], muzzle: [0, 3, 2], height: 11, bake: BAKE }; };
