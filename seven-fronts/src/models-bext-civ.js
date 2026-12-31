// Seven Fronts — civil houses composed from library parts: town houses (house0-3) and village houses (vill0-2).
// Bodies are baked library houses (weathered plaster, muted tile, flat roofs); roofs carry what roofs here carry:
// solar water heaters, water tanks, dishes. Yards are our own layout. Everything stays inside the 6 x 6 footprint.
import { G, M, glow } from './models-core.js';
import { T, slab } from './models-bkit.js';
import { flatOf, BX } from './models-bext.js';

const BAKE = { dust: { a: 0.2, h: 0.6 } };
const HP = Math.PI / 2;
const STONE = M(0x9a8f7b, 18), PAVE = M(0x98938a, 2), EARTH = M(0x93856f, 20);   // scanned surfaces of the plot

// garden wall between two points of the plan from library pieces (2 long each), a pillar at the ends that ask for one
function gwall(g, x0, z0, x1, z1, p0 = 1, p1 = 1) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)), ry = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part('gwall', [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [0.75, 0.85, L / n / 2]); }
  if (p0) g.part('gpost', [x0, T, z0], [0, ry, 0], 0.88); if (p1) g.part('gpost', [x1, T, z1], [0, ry, 0], 0.88);
}
// light bodies for the far level of the city buildings (buildCity)
export const FAR_PARTS = ['h_cy_f', 'h_lui_f', 'h_mac_f', 'h_vil_f', 'c_stone_f', 'c_blk_f', 'c_bal_f', 'c_bal2_f', 'c_gr_f', 'c_off_f', 'c_clin_f', 'c_work_f', 'c_long_f', 'c_tower_f', 'c_mall_f', 't_taper_f', 't_curve_f', 't_glass_f'];
// lamp over a door, lit at night (bodies whose source has no panes)
const PORCH = glow(M(0xffcf8a, 3), 0.9), porch = (g, x, y, z) => g.box(x, y, z, 0.2, 0.12, 0.1, PORCH, { nb: true, b: 0 });
const yard = (g, top, o = {}) => slab(g, 6, 6, Object.assign({ top, panel: 1.5, gap: 0.03, stain: 0.34, var: 0.07 }, o));
const out = (g, h) => ({ nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: h, bake: BAKE });

// ───────────────────────────── town houses ─────────────────────────────
// two-storey villa from a drone scan: tiled roof beside a flat one with the heater, cooling units on the rear wall
// Four of them, as in a village where every family laid its roof in another year: other red, other hand (mirrored), a sun heater or none (src/view.js FACES picks one)
const tiled = (key, c, flip, sun) => { BX[key] = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_cy', [0, T - 0.03, 0], null, flip ? [-1, 1, 1] : 1, { tint: [1.18, 1.16, 1.12], tiles: { y: 2.3, c } });      // (the walls of the scan are a little dull)
  const f = sun && flatOf('h_cy'); if (f) sun1(g, (flip ? -1 : 1) * f[0], T - 0.03 + f[1], f[2], sun);
  return out(g, 4.2); }; };
tiled('house0', [1.0, 0.56, 0.42], false, 0.9); tiled('house0b', [0.74, 0.4, 0.31], true, 0); tiled('house0c', [1.06, 0.74, 0.56], false, 0); tiled('house0d', [0.86, 0.38, 0.28], true, 0.9);
// white two-storey house with its own heater, roof tanks and walled front yard
BX.house1 = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_lui', [0, T, 0], [0, HP, 0]); { const f = flatOf('h_lui'); if (f) sun1(g, f[2] - 0.6, T + f[1], -f[0] + 0.7, 0.85); }
  return out(g, 4.5); };
// three storeys of sandstone flats on pillars, lawn round the house: heaters on the flat roof
BX.house2 = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_mac', [0, T - 0.04, 0]);
  heaters(g, T + 5.24, 0.1, -0.7, 0.8, 2); g.part('wt_a', [-0.6, T + 5.24, -1.3], [0, 0.4, 0], 0.7); g.part('ac', [0.8, T + 5.24, -1.3], null, 0.9);
  return out(g, 5.5); };
// villa in a garden: flat roofs, terraces, low planting
BX.house3 = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_vil', [0, T - 0.1, 0]);
  return out(g, 3.9); };

// ───────────────────────────── city buildings ─────────────────────────────
// `lot` = plan of the plot (default 6 x 6); the front (+z) faces the street
const plot = (g, w, d, top = PAVE, o = {}) => slab(g, w, d, Object.assign({ top, panel: 1.5, gap: 0.03, stain: 0.34, var: 0.07 }, o));
const city = (g, h, lot) => Object.assign(out(g, h), { lot });
// row of roof heaters along x
// The sight of every roof here: a white tank lying above a dark tilted panel. g.sun keeps the places, so that the far body shows them too (buildCity)
const TANK = M(0xf4f3ee, 0), PANEL = M(0x131c2c, 3), LEG = M(0x8d9294, 1);
const sun1 = (g, x, y, z, s) => { g.tube([x - 0.5 * s, y + 0.78 * s, z - 0.45 * s], [x + 0.5 * s, y + 0.78 * s, z - 0.45 * s], 0.235 * s, TANK, { n: 7 }); g.box(x, y + 0.12 * s, z + 0.2 * s, 0.95 * s, 0.07 * s, 1.15 * s, PANEL, { b: 0, r: [0.62, 0, 0] }); for (const q of [-0.36, 0.36]) g.box(x + q * s, y, z - 0.45 * s, 0.05 * s, 0.6 * s, 0.05 * s, LEG, { b: 0, nb: true }); };
const heaters = (g, y, z, x0, x1, n, s = 1.05) => { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (n > 1 ? i / (n - 1) : 0.5); sun1(g, x, y, z, s); (g.sun ||= []).push([x, y, z, s]); } g.sunFar = sunFar; };
/** the same, eight times lighter */
export const sunFar = (g, L) => { for (const [x, y, z, s] of L || []) { g.box(x, y + 0.55 * s, z - 0.45 * s, 1.05 * s, 0.42 * s, 0.42 * s, TANK, { b: 0, nb: true }); g.box(x, y + 0.12 * s, z + 0.2 * s, 0.95 * s, 0.07 * s, 1.15 * s, PANEL, { b: 0, nb: true, r: [0.62, 0, 0] }); } };
const hedge = (g, x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.9)), ry = -Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part('hedge', [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [L / n / 2, 0.85, 0.8]); } };

// stone house with a tiled roof and balconies
BX.cstone = () => { const g = new G();
  plot(g, 6, 6);
  g.part('c_stone', [0, T, -0.1]);
  return city(g, 4.7, [6, 6]); };
// apartment block with balcony bands, shops at street level
BX.capt0 = () => { const g = new G();
  plot(g, 7, 7);
  g.part('c_bal', [0, T, -0.35]); heaters(g, T + 7.4, -0.2, -2.4, 2.4, 4);
  hedge(g, -3.2, 3.15, -0.9, 3.15); hedge(g, 0.9, 3.15, 3.2, 3.15);
  return city(g, 9, [7, 7]); };
// five storeys, windows on both fronts: heaters and tanks in a row on the roof
BX.capt1 = () => { const g = new G(), y = T + 7.2;
  plot(g, 8, 7);
  g.part('c_blk', [0, T, -0.4]);
  heaters(g, y, 0.3, -2.8, 2.8, 4); g.part('wt_a', [-2.6, y, -1.7], [0, 0.4, 0], 0.8); g.part('wt_a', [-1.7, y, -1.7], [0, 1.5, 0], 0.8);
  hedge(g, -3.7, 3.1, -1, 3.1); hedge(g, 1, 3.1, 3.7, 3.1);
  return city(g, 9, [8, 7]); };
// tall block
BX.capt2 = () => { const g = new G();
  plot(g, 8, 8);
  g.part('c_bal2', [0, T, -0.4]);
  heaters(g, T + 9.4, 1.3, -3, 3, 5); hedge(g, -3.7, 3.6, -1, 3.6); hedge(g, 1, 3.6, 3.7, 3.6);
  return city(g, 11, [8, 8]); };
// shops with two floors of flats above
BX.cshop = () => { const g = new G(), y = T + 4.95;
  plot(g, 8, 6);
  g.part('c_gr', [0, T, -0.25]);
  heaters(g, y, 0.7, -2.4, 2.4, 3); g.part('wt_a', [2.5, y, -1.6], [0, 0.4, 0], 0.8); g.part('wt_a', [1.6, y, -1.7], [0, 1.7, 0], 0.8); g.part('ac', [-0.6, y, -1.8]);
  return city(g, 6, [8, 6]); };
// school or clinic
BX.cschool = () => { const g = new G();
  plot(g, 10, 8);
  g.part('c_clin', [0, T, -0.7]); heaters(g, T + 3.5, -0.4, 1.2, 3.2, 2);
  hedge(g, -4.7, 3.6, -1.2, 3.6); hedge(g, 1.2, 3.6, 4.7, 3.6);
  return city(g, 5, [10, 8]); };
// office block
BX.coffice = () => { const g = new G();
  plot(g, 8, 8);
  g.part('c_off', [0, T, 0]);
  return city(g, 11, [8, 8]); };
// workshop with sheet doors
BX.cwork = () => { const g = new G();
  plot(g, 8, 6);
  g.part('c_work', [0, T, -0.2]); porch(g, -1.6, T + 2.1, 2.4); porch(g, 0.6, T + 2.1, 2.4);
  g.part('dump', [3.4, T, 2.5], [0, 0.1, 0], 0.6);
  return city(g, 3.8, [8, 6]); };

// long apartment block
BX.capt3 = () => { const g = new G(), y = T + 11.0;
  plot(g, 10, 8);
  g.part('c_long', [0, T, -0.9]);
  heaters(g, T + 11.29, -0.1, -3.7, -1.3, 3); heaters(g, T + 11.29, -0.1, 1.3, 3.7, 3); g.part('wt_a', [-0.9, T + 11.29, -1.9], [0, 0.4, 0], 0.8); g.part('wt_a', [0.1, T + 11.29, -2.0], [0, 1.6, 0], 0.8); g.part('ac', [2.2, T + 11.29, -2.0]); g.part('ac', [-2.6, T + 11.29, -1.9], [0, HP, 0]); g.part('dish_r', [3.7, T + 11.29, -1.9], [0, 0.5, 0], 0.8);
  hedge(g, -4.7, 2.3, -1, 2.3); hedge(g, 1, 2.3, 4.7, 2.3);
  g.part('car_a', [-3.2, T, 3.25], [0, HP, 0], 0.9); g.part('car_b', [2.6, T, 3.25], [0, -HP, 0], 0.95);
  return city(g, 13, [10, 8]); };
// tall block, balconies on every side
BX.ctower = () => { const g = new G();
  plot(g, 10, 10);
  g.part('c_tower', [0, T, -0.4]); heaters(g, T + 13.5, 1.2, -2.6, 2.6, 5);
  hedge(g, -4.6, 4.6, -1.2, 4.6); hedge(g, 1.2, 4.6, 4.6, 4.6); hedge(g, -4.65, 4.2, -4.65, -4.4); hedge(g, 4.65, 4.2, 4.65, -4.4);
  return city(g, 15.2, [10, 10]); };
// shopping centre with its car park in front
BX.cmall = () => { const g = new G();
  plot(g, 12, 10, M(0x3d3d3b, 6), { panel: 6 });
  g.part('c_mall', [0, T, -1.9]);
  g.part('car_a', [-4.6, T, 3.1], [0, 0, 0], 0.9); g.part('car_b', [-2.8, T, 3.2], [0, Math.PI, 0]); g.part('car_c', [0.8, T, 3.1], [0, 0, 0]); g.part('car_a', [4.4, T, 3.0], [0, Math.PI, 0], 0.9);
  hedge(g, -5.8, 4.75, -1.4, 4.75); hedge(g, 1.4, 4.75, 5.8, 4.75);
  return city(g, 5.6, [12, 10]); };

// ───────────────────────────── high-rise district ─────────────────────────────
// podium planting along the street, entrance left open
const street = (g, w, z) => { hedge(g, -w, z, -1.4, z); hedge(g, 1.4, z, w, z); };
// round pale tower
BX.ctowerr = () => { const g = new G(); plot(g, 10, 10);
  g.part('t_round', [0, T, 0]); g.part('ac', [2.4, T + 28.9, 0.9], null, 1.2); g.part('ac', [-2.6, T + 28.9, 0.8], [0, HP, 0], 1.2);
  return city(g, 30.2, [10, 10]); };
// dark glass slab
BX.ctowerg = () => { const g = new G(), y = T + 29.5; plot(g, 10, 8);
  g.part('t_slab', [0, T, 0], [0, HP, 0]); for (let i = 0; i < 4; i++) for (const z of [-0.7, 0.7]) g.part('ac', [-2.4 + i * 0.95, y, z], null, 0.9); g.part('wt_a', [2.6, y, 0.6], null, 1.1); g.part('wt_a', [2.6, y, -0.8], null, 1.1);
  street(g, 4.7, 3.75);
  return city(g, 30.4, [10, 8]); };
// tapering tower, every floor turned a little against the one below
BX.ctowert = () => { const g = new G(); plot(g, 10, 10);
  g.part('t_taper', [0, T, 0]);
  return city(g, 28.3, [10, 10]); };
// flats with rounded balconies above a podium with a pool
BX.ctowerb = () => { const g = new G(); plot(g, 12, 8);
  g.part('t_curve', [0, T, 0]); street(g, 5.7, 3.8);
  return city(g, 25.3, [12, 8]); };
// second glass tower, blue, with a pale blade wall
BX.ctowerk = () => { const g = new G(); plot(g, 10, 10);
  g.part('t_glass', [0, T, 0]);
  return city(g, 26.3, [10, 10]); };
// hotel, pool deck beside it
BX.ctowerh = () => { const g = new G(); plot(g, 12, 8);
  g.part('t_hotel', [0, T, 0]); street(g, 5.7, 3.8);
  return city(g, 19.8, [12, 8]); };

// ───────────────────────────── village houses ─────────────────────────────
// parapet house with the arched door: black tanks and a dish on the roof, stone wall before the yard
BX.vill0 = () => { const g = new G(), y = T + 2.6;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_ar4', [-0.45, T, -0.65]); porch(g, 0.2, T + 2.05, 1.5);
  g.part('wt_b', [0.55, y, -1.9], [0, 0.3, 0], 0.85); g.part('wt_b', [-0.45, y, -2.0], [0, 1.9, 0], 0.75); g.part('dish_r', [-1.9, y, -1.6], [0, -0.5, 0], 0.8);
  gwall(g, -2.75, 2.7, -1.2, 2.7); gwall(g, 0.2, 2.7, 2.7, 2.7, 1, 0); gwall(g, 2.72, 2.7, 2.72, -1.2);
  return out(g, 3.3); };
// bare block house with a brick upper course: tanks, heater and dish on the roof
BX.vill1 = () => { const g = new G(), y = T + 3.66;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_ar1', [0, T, -0.5], [0, HP, 0]); porch(g, 0, T + 2.2, 1.95);
  g.part('wt_b', [1.1, y, -2.0], [0, 0.7, 0], 0.9); g.part('wt_b', [0.1, y, -2.1], [0, 2.2, 0], 0.8);
  g.part('heater', [-0.9, y, 0.1], [0, 0, 0], 0.95); g.part('dish_r', [1.5, y, 0.4], [0, 0.5, 0], 0.8);
  gwall(g, -2.75, 2.7, -0.7, 2.7); gwall(g, 0.6, 2.7, 2.72, 2.7);
  return out(g, 4.3); };
// two levels round an outside stair, roof terrace under an awning: tank and dish on the upper roof
BX.vill2 = () => { const g = new G(), y = T + 3.3;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_des', [0, T, -0.75], null, 1, { tint: [1.75, 1.7, 1.6] });      // (its scan is so dark that a whole house looked burnt) porch(g, 0.4, T + 1.9, 1.45);
  g.part('wt_b', [-1.1, y, -2.0], [0, 0.5, 0], 0.85); g.part('dish_r', [0.2, y, -1.8], [0, 0.4, 0], 0.75);
  gwall(g, -2.75, 2.7, -0.4, 2.7); gwall(g, 1.1, 2.7, 2.72, 2.7);
  return out(g, 3.6); };
