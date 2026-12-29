// Seven Fronts — air-defence sites and the operations centre, composed from library parts (credited in public/CREDITS.txt).
// The army look: olive and sand paint, concrete walls and gabions round a gravel pad, floodlights, a team mark on the roof.
// Footprints, turret pivots, muzzles and heights are those of the procedural models.
import { G, M, mix, glow } from './models-core.js';
import { T, bpal, slab, stripe, dashes } from './models-bkit.js';
import { BX } from './models-bext.js';

const BAKE = { dust: { a: 0.22, h: 0.7 } }, HP = Math.PI / 2;
const pad = (g, B, w, d, top = B.gravel) => slab(g, w, d, { top, panel: Math.max(w, d), gap: 0, var: 0.03, stain: 0.3 });
const GT = { tint: [0.55, 0.6, 0.85] };   // yellow canopy to army green
const COOL = glow(M(0xe6efff, 3), 0.92);
// light mast with its lamps lit at night
export const mast = (g, x, z, ry = 0, s = 0.85) => { g.part('flood', [x, T, z], [0, ry, 0], s); g.at([x, T, z], [0, ry, 0], () => { for (const [y, z] of [[3.55, 0.24], [3.55, -0.24], [4.16, 0.81], [4.16, -0.81]]) g.box(-0.09 * s, (y - 0.1) * s, z * s, 0.07 * s, 0.2 * s, 0.3 * s, COOL, { nb: true, b: 0 }); }); };
// painted team field on a flat roof
export const mark = (g, B, x, y, z, w, d) => { g.box(x, y, z, w, 0.03, d, mix(B.acc, M(0x565c60, 0), 0.3), { nb: true, b: 0 }); g.box(x, y + 0.01, z, w * 0.24, 0.03, d, B.white, { nb: true, b: 0 }); };
// run of blast wall segments
export const walls = (g, x0, z0, x1, z1, h = 0.75, id = 'twall') => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.27)), ry = -Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part(id, [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [L / n / 1.25, h, 0.8], { tint: [0.74, 0.72, 0.64] }); } };
// block of nx x ny canister packs, mouths centred on m, raised by the angle a; pack = [width, height, length]
const packs = (g, m, a, nx, ny, w, h, len) => { const s = Math.sin(a), c = Math.cos(a);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (i - (nx - 1) / 2) * w, u = (j - ny / 2) * h; g.part('m_pack', [m[0] + x, m[1] + u * c - len / 2 * s, m[2] - u * s - len / 2 * c], [-a, 0, 0], [w * 0.98, h * 0.98, len / 3]); } };

// short range: turning launcher with sixteen cells on its trailer, search radar, generator, gabions
BX.irondome = p => { const B = bpal(p), g = new G(), t = new G();
  pad(g, B, 6, 6);
  g.part('m_rbase', [-0.9, T, 0.3], [0, 0, 0], 0.8);
  packs(t, [0, 2.11, 0.68], 1.08, 2, 2, 0.82, 0.72, 2.5);
  g.part('m_sradar', [1.75, T, -1.35], [0, -0.35, 0]);
  g.part('genset', [2.2, T, 1.35], [0, 0, 0], 0.9, GT);
  walls(g, -2.75, -2.75, 0.4, -2.75); for (let i = 0; i < 2; i++) g.part('hesco', [-2.35 + i * 1.3, T, 2.4], [0, i * HP, 0], [0.9, 0.75, 0.75]);
  g.part('crates', [0.75, T, 2.35], [0, HP, 0], 0.55); mark(g, B, 2.2, T + 1.6, 1.35, 0.8, 1.3); mast(g, -2.2, -2.0, 0.8, 0.65);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, 0.9, 0.3], t]], muzzle: [0, 2.1120232560346617, 0.6795494219276101], height: 3.6, bake: BAKE }; };

// medium range: canisters raised nearly upright, radar, stores container behind blast walls
BX.sling = p => { const B = bpal(p), g = new G();
  pad(g, B, 6, 6);
  g.part('m_rdeck', [-0.9, T, 0.1], [0, 0, 0], 0.85);
  packs(g, [-0.9, 4.45, 0.6], 1.4, 2, 1, 0.98, 1.0, 3.9); packs(g, [-0.9, 4.28, -0.4], 1.4, 2, 1, 0.98, 1.0, 3.9);
  g.part('m_sradar', [1.7, T, 1.45], [0, 0.3, 0]);
  g.part('container', [1.55, T, -1.9], [0, 0, 0], [0.5, 0.8, 0.62]); mark(g, B, 1.55, T + 1.6, -1.9, 1.5, 0.9);
  walls(g, -2.78, -2.75, 0.1, -2.75); walls(g, -2.78, -2.5, -2.78, 1.3); g.part('hesco', [-2.35, T, 2.4], [0, 0, 0], [0.9, 0.75, 0.75]);
  mast(g, 2.6, -0.4, -0.7, 0.7);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-0.9, 4.5, 0.6], height: 4.6, bake: BAKE }; };

// long range: upright canister groups, their loading truck, radar and control cabin inside a walled yard
BX.arrow = p => { const B = bpal(p), g = new G();
  pad(g, B, 8, 8);
  g.part('m_rdeck', [-1.9, T, -1.0], [0, 0, 0], 1.0);
  packs(g, [-1.9, 5.5, -0.1], 1.5, 2, 1, 1.12, 1.12, 4.9); packs(g, [-1.9, 5.42, -1.2], 1.5, 2, 1, 1.12, 1.12, 4.9);
  g.part('m_truck', [2.55, T, 0.1], [0, 0, 0]);
  g.part('m_sradar', [-2.3, T, 2.6], [0, 0.5, 0]); g.part('genset', [0.3, T, -2.7], [0, HP, 0], 0.9, GT); mark(g, B, 0.3, T + 1.6, -2.7, 1.3, 0.8);
  walls(g, -3.75, -3.75, 1.3, -3.75, 0.85); walls(g, -3.78, -3.5, -3.78, 1.4, 0.85); g.part('hesco', [0.1, T, 3.2], [0, 0, 0], [0.85, 0.7, 0.85]);
  mast(g, 0.6, -1.4, -0.4, 0.8);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [-1.9, 5.5, -0.65], height: 5.7, bake: BAKE }; };

// operations centre: flat-roofed block, two radomes, generator house, walls all round
BX.tech = p => { const B = bpal(p), g = new G();
  pad(g, B, 10, 10, B.slab);
  g.part('m_house', [-0.5, T, -1.7]); mark(g, B, -1.6, T + 2.4, -1.5, 2.2, 1.5);
  g.part('m_dome', [-3.0, T, 2.6], [0, 0.4, 0], 0.66); g.part('m_dome2', [3.25, T, 2.0], [0, 0, 0], 0.8);
  g.part('m_gen', [0.55, T, 3.4], [0, HP, 0], 0.72); g.part('dish_r', [1.2, T + 2.35, -2.4], [0, 0.6, 0], 1.3); g.part('dish_r', [2.4, T + 2.35, -2.0], [0, -0.3, 0], 1.0);
  walls(g, -4.75, -4.75, 4.75, -4.75, 0.8); walls(g, -4.78, -4.5, -4.78, 0.2, 0.8); walls(g, 4.78, -4.5, 4.78, -0.8, 0.8);
  walls(g, -4.75, 4.7, -0.9, 4.7, 0.95, 'cbar_s'); walls(g, 2.1, 4.7, 4.75, 4.7, 0.95, 'cbar_s'); mast(g, 4.2, 4.0, -2.4, 0.85);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 6, bake: BAKE }; };

// air base: aircraft stands in front, hardened shelters, control tower, fuel and crew quarters behind
BX.airbase = p => { const B = bpal(p), g = new G(), Y = M(0xa98d3c, 0), W = M(0xb4b1a4, 0);
  slab(g, 24, 16, { top: M(0x55544f, 6), panel: 4, gap: 0.035, stain: 0.34, var: 0.08, side: B.concD });
  g.flat(0, T + 0.008, -5.35, 23.7, 5.1, B.slab, { sub: 2 });
  for (const x of [-9, -3, 3, 9]) { stripe(g, x, -2.6, x, 5.6, 0.1, Y); stripe(g, x - 0.8, 5.6, x + 0.8, 5.6, 0.1, Y);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { stripe(g, x + sx * 2.5, 3 + sz * 3.4, x + sx * 1.6, 3 + sz * 3.4, 0.09, W); stripe(g, x + sx * 2.5, 3 + sz * 3.4, x + sx * 2.5, 3 + sz * 2.6, 0.09, W); } }
  dashes(g, -11.6, -2.6, 11.6, -2.6, 0.1, Y, 14, 0.6);
  for (const x of [-5.2, 0.7, 6.6]) { g.part('m_has', [x, T, -5.3]); mark(g, B, x, T + 2.68, -5.3, 1.6, 1.1); }
  g.part('m_atc', [-10.2, T, -6.3]);
  g.part('cabin', [-8.7, T, -3.6], [0, HP, 0], [0.6, 0.86, 0.5], { tint: [0.8, 0.8, 0.68] });
  g.part('tank_r', [10.75, T, -6.9], [0, 0.6, 0], [1.0, 0.9, 1.0], { tint: [0.8, 0.8, 0.68] }); g.part('genset_m', [10.7, T, -4.1], null, 0.9, GT);
  walls(g, 9.7, -5.3, 11.8, -5.3, 0.7); walls(g, -11.8, 7.7, -6.4, 7.7, 0.75, 'cbar_s'); walls(g, 6.4, 7.7, 11.8, 7.7, 0.75, 'cbar_s');
  g.part('barrels', [-6.0, T, -2.9 + 6.6], null, 0.8); g.part('crates', [0, T, 6.7], [0, HP, 0], 0.55);
  for (const [x, z, a] of [[-11.5, -1.7, 0.8], [-2.25, -2.9, 0], [3.65, -2.9, 0], [11.5, -1.7, -0.8], [-11.5, 6.6, 2.4], [11.5, 6.6, -2.4]]) mast(g, x, z, a, 0.85);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 8, bake: BAKE }; };

// automatic gun post: weapon station on a roof carried by blast walls and gabions
BX.tower = p => { const B = bpal(p), g = new G(), t = new G();
  pad(g, B, 4, 4);
  for (const [x, z, r] of [[0, 1.0, 0], [0, -1.0, Math.PI], [1.0, 0, HP], [-1.0, 0, -HP]]) g.part('twall', [x, T, z], [0, r, 0], [1.6, 1.2, 0.8], { tint: [0.74, 0.72, 0.64] });
  g.box(0, T + 3.12, 0, 2.3, 0.2, 2.3, B.conc, { b: 0.04 }); mark(g, B, 0, T + 3.33, -0.75, 1.6, 0.6);
  t.part('m_crows', [0, 0, 0.55], null, 1.05);
  for (const [x, z] of [[-1.5, 1.5], [1.5, 1.5]]) g.part('hesco', [x, T, z], null, [0.62, 0.7, 0.62]); g.part('genset_m', [1.45, T, -1.4], [0, HP, 0], 0.55, GT);
  mast(g, -1.6, -1.6, 0.8, 0.95); g.part('rmast', [1.6, T, 0.2], null, [0.5, 0.6, 0.5]);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 3.55, 0], t]], muzzle: [0, 0.58, 1.95], height: 4.7, bake: BAKE }; };

// laser: beam director turning on its power container, generator beside it
BX.beam = p => { const B = bpal(p), g = new G(), t = new G();
  pad(g, B, 4, 4);
  g.part('container', [0, T, 0.35], null, [0.56, 0.64, 1.0], { tint: [0.95, 0.9, 0.62] });
  t.part('m_laser', [0, 0.0, 0.1], null, 1.02);
  g.part('genset', [-0.9, T, -1.35], [0, HP, 0], 0.7, GT); g.part('dish_r', [1.35, T, -1.3], [0, -0.5, 0], 1.3); mark(g, B, -0.9, T + 1.24, -1.35, 1.1, 0.6);
  walls(g, -1.9, 1.85, 1.9, 1.85, 0.62, 'cbar_s'); mast(g, 1.7, 0.4, -1.2, 0.75);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 1.5, 0.4], t]], muzzle: [0, 0.78, 1.32], height: 3, bake: BAKE }; };

// drone unit: field shelter with an airframe, one on its launch trailer, control cabin
BX.dronebase = p => { const B = bpal(p), g = new G(), D = { tint: [0.8, 0.8, 0.68] };
  pad(g, B, 10, 8, B.slab);
  g.part('cabin', [-3.55, T, -1.5], null, [0.85, 0.9, 0.7], D); mark(g, B, -3.55, T + 2.24, -1.5, 1.9, 1.3); g.part('dish_r', [-4.2, T + 2.2, -3.1], [0, 0.6, 0], 1.1); g.part('ac', [-3.2, T + 2.2, 0.1], null, 0.9);
  g.part('m_tent', [0.75, T, -2.0]); g.part('m_uav', [0.75, T + 0.35, -1.6], null, 1.15); g.part('pallet', [0.75, T, -1.6], null, [1, 1.9, 1.2]);
  g.part('m_rdeck', [3.6, T, 0.6], null, 0.75); g.part('m_uav', [3.6, T + 0.95, 0.55], [-0.35, 0, 0], 1.0);
  g.part('m_uav', [0.2, T + 0.35, 2.3], [0, 0.5, 0], 1.0); g.part('pallet', [0.2, T, 2.3], [0, 0.5, 0], [1, 1.9, 1.2]);
  g.part('genset_m', [3.8, T, -3.1], null, 0.8, GT); g.part('crates', [-3.2, T, 3.0], [0, HP, 0], [0.6, 0.75, 0.6]);
  walls(g, -4.8, -3.8, -0.9, -3.8, 0.75); walls(g, 2.4, 3.75, 4.8, 3.75, 0.9, 'cbar_s'); g.part('rmast', [-4.4, T, 1.6], null, [0.7, 0.62, 0.7]);
  mast(g, 4.6, -1.4, -0.8, 0.8); mast(g, -4.6, 3.3, 2.2, 0.8);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 5.2, bake: BAKE }; };
