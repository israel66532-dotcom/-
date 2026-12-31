// Seven Fronts — sites of the civil economy composed from library parts (see models-bext.js; sources in public/CREDITS.txt).
// Plain working places: no team colour, no military props. Quays face -X, the evaporation ponds lie towards +X, terminals look to +Z.
// ECON: plain stand-ins (key -> pal => model) for the case that the part data is missing.
import { G, M, C, mix, sh, rng } from './models-core.js';
import { T, bpal, slab, stripe, dashes, lampPost, pipeRun, bollards } from './models-bkit.js';
import { BX } from './models-bext.js';

const HP = Math.PI / 2, PI = Math.PI, BAKE = { dust: { a: 0.2, h: 0.7 } };
const CIV = { main: 0xb9b2a0, dark: 0x5d5a52, light: 0xd8d2c2, accent: 0x7d8488 };            // neutral, the same for every side
const B = bpal(CIV), EARTH = M(0x93805f, 20), SOIL = M(0x6d5236, 20), WATER = M(0x2f6d78, 3), BRINE = M(0x74b7b4, 3), SALT = M(0xe6e2d6, 2), PAVE = M(0x9c978c, 2), LAWN = M(0x5f7040, 7), WHITE = M(0xd9d6cc, 0);
const BOX = [[0.62, 0.3, 0.22], [0.3, 0.44, 0.6], [0.72, 0.7, 0.66], [0.36, 0.5, 0.4], [0.78, 0.56, 0.26], [0.45, 0.47, 0.5], [0.58, 0.34, 0.3], [0.26, 0.36, 0.5]].map(c => c.map(v => v * 1.35));
const out = (g, height, extra = {}) => ({ nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height, bake: BAKE, ...extra });
const box = (g, R, x, y, z, ry = 0, s = 0.8) => g.part('container', [x, y, z], [0, ry, 0], s, { lod: 1, tint: BOX[R() * BOX.length | 0] });

// ── sea port (16 x 12): quay on -X with two portal cranes, container stacks behind, transit shed at the back ──
BX.cport = () => { const g = new G(), R = rng(901), H = 2.07 * 0.8;
  slab(g, 16, 12, { top: B.slab, panel: 4, stain: 0.35 });
  g.box(-7.75, T, 0, 0.5, 0.16, 12, B.concL, { b: 0.03, nb: true });                         // quay edge, crane rails
  for (const x of [-6.6, -4.0]) stripe(g, x, -5.8, x, 5.8, 0.1, B.steelD);
  bollards(g, B, [[-7.3, -4.6], [-7.3, -1.6], [-7.3, 1.6], [-7.3, 4.6]]);
  const J = new G(), b = new G(), L = -2.8, up = q => ({ cut: [3.7, q] }), px = -3.9 - L;   // the crane in front turns on its legs (alive.js): it is cut at the slewing ring
  g.part('e_crane', [-3.9, T, -3.1], [0, PI, 0], 1, up(-1)); J.part('e_crane', [L, 0, 0], [0, PI, 0], 1, up(1)); b.part('container', [L - 4.35, 0.15, 0], [0, 0, 0], 0.7, { lod: 1, tint: BOX[1] });
  const R0 = new G(), hk = new G(); for (const s of [-1, 1]) R0.box(L - 4.35 + s * 0.16, -1, 0, 0.055, 1, 0.055, B.steelD, { b: 0, nb: true }); hk.box(L - 4.35, 1.6, 0, 3.1, 0.14, 1.5, M(0xd9a520, 0), { b: 0.02, nb: true });   // rope (one unit long, alive.js pays it out) and the yellow spreader that grips the box
  g.part('e_crane', [px - 2.45, T, 3.3 + 1.37], [0, PI + 0.51, 0], 0.97);
  for (let c = 0; c < 2; c++) for (let r = 0; r < 5; r++) { const n = [3, 2, 3, 1, 2, 2, 3, 2, 3, 1][c * 5 + r]; for (let k = 0; k < n; k++) box(g, R, 0.55 + c * 4.35, T + k * H, -4.7 + r * 1.85, 0); }
  g.part('e_hall', [6.0, T, 4.35], [0, HP, 0], [0.8, 1.5, 0.56], { tint: [1.5, 1.7, 1.9] });
  dashes(g, -1.9, -5.6, -1.9, 5.6, 0.1, B.lineY, 9);
  lampPost(g, B, -2.3, T, -5.5, 5.4, HP); lampPost(g, B, -2.3, T, 5.5, 5.4, HP);
  return { ...out(g, 12), nodes: [['hull', [0, 0, 0], g], ['jib', [px, T, -3.1], J], ['box', [px, T, -3.1], b], ['rope', [px, T + 9.6, -3.1], R0], ['hook', [px, T, -3.1], hk]] }; };

// ── gas platform (8 x 8), stands in the sea: deck about five units above the water ──
BX.crig = () => { const g = new G(); g.part('e_rig', [0, -1.6, 0]); g.part('rmast', [-1.4, 7.9, 0.2], null, [1.5, 0.62, 1.5]);
  // boom of the gas flare, out over the water; its flame is lit in ships.js (BOOM is the tip)
  const a = [-3.3, 6.9, 3.1], t = [-7.0, 10.3, 5.8]; for (const [i, j] of [[-.3, 0], [.3, 0], [0, .5]]) g.tube([a[0] + i, a[1] + j, a[2] + i], [t[0] + i * .3, t[1] + j * .3, t[2] + i * .3], .07, B.steelD, { n: 4 });
  for (let i = 1; i < 6; i++) { const k = i / 6, w = .3 * (1 - .7 * k), p = (x, y) => [a[0] + (t[0] - a[0]) * k + x, a[1] + (t[1] - a[1]) * k + y, a[2] + (t[2] - a[2]) * k + x]; g.tube(p(-w, 0), p(w, 0), .045, B.steelD, { n: 3 }); g.tube(p(-w, 0), p(0, w * 1.6), .045, B.steelD, { n: 3 }); }
  g.tube(t, [-7.1, 10.6, 5.9], .13, B.steelD, { n: 6 }); return { ...out(g, 14), bake: { dust: { a: 0, h: 0.1 } } }; };

// ── coastal power station (14 x 10): turbine hall with four stacks, fuel tanks, transformer yard and the line out ──
BX.cpower = () => { const g = new G();
  slab(g, 14, 10, { top: B.slabD, panel: 3.5 });
  g.part('e_pplant', [0, T, -1.35], [0, -HP, 0]);
  g.part('e_wtank', [-5.3, T, 3.4], [0, 0.4, 0], 0.88); g.part('e_wtank', [-2.4, T, 3.4], [0, 2, 0], 0.88);
  for (const x of [0.6, 3.0]) g.part('transformer', [x, T, 3.5], [0, HP, 0], 0.85);
  g.part('pylon', [5.7, T, 3.5], null, 1.05);
  pipeRun(g, [[-2.4, T + 0.3, 2.3], [-2.4, T + 0.3, 1.8], [-0.4, T + 0.3, 1.8]], 0.12, B.alu);
  return out(g, 6.6); };

// ── desalination plant (12 x 8): settling basins, membrane halls with their pipes, product water tank ──
BX.cdesal = () => { const g = new G();
  slab(g, 12, 8, { top: B.slab, panel: 3 });
  g.part('e_basin', [-0.8, T + 0.1, -1.6], [0, HP, 0]);
  g.part('e_hall', [-2.4, T, 2.3], [0, HP, 0], [0.62, 1.25, 0.95], { tint: [1.35, 1.85, 2.1] });
  g.part('e_wtank', [4.35, T, 2.2], null, 1.0, { tint: [0.92, 1.0, 1.06] }); g.part('e_wtank', [1.75, T, 2.6], [0, 1, 0], 0.72, { tint: [0.92, 1.0, 1.06] });
  for (let i = 0; i < 3; i++) pipeRun(g, [[-5.7, T + 0.18, -3.6 + i * 0.36], [4.9 + i * 0.3, T + 0.18, -3.6 + i * 0.36], [4.9 + i * 0.3, T + 0.18, 1.1]], 0.13, M(0x4f86a3, 0));
  return out(g, 3.4); };

// ── technology park (10 x 10): three glass office blocks round a green ──
BX.chitech = () => { const g = new G();
  slab(g, 10, 10, { top: PAVE, panel: 1.25, stain: 0.15 });
  g.box(1.9, T, 2.3, 3.6, 0.07, 3.4, LAWN, { b: 0.02, nb: true });
  g.part('e_office', [-2.55, T, -2.5], null, [1, 1.75, 1]);
  g.part('e_office', [2.6, T, -2.75], [0, HP, 0], [0.92, 1.15, 0.92], { tint: [1.08, 1.1, 1.15] });
  g.part('e_office', [-2.75, T, 2.75], [0, PI, 0], [0.88, 0.85, 0.82], { tint: [1.12, 1.1, 1.05] });
  for (const [x, z] of [[0.6, 4.4], [4.3, 4.4]]) lampPost(g, B, x, T, z, 2.6, PI);
  return out(g, 8.4); };

// ── industrial area (14 x 10): plant hall, warehouse, silos and tanks ──
BX.cindustry = () => { const g = new G(), R = rng(904);
  slab(g, 14, 10, { top: B.asphalt, panel: 3.5, gap: 0.02 });
  g.part('e_factory', [-1.9, T, -2.45], [0, HP, 0], [0.95, 1.3, 1.0]);
  g.part('e_hall', [-3.6, T, 2.9], [0, HP, 0], [0.8, 1.55, 0.95], { tint: [1.5, 1.6, 1.5] });
  g.part('e_tank', [4.35, T, -1.9], [0, PI, 0], 0.88);
  g.part('e_silo', [1.35, T, 3.3], null, 0.95); g.part('e_silo', [3.1, T, 3.3], [0, 1, 0], 0.95); g.part('e_silo', [4.85, T, 3.3], [0, 2, 0], 0.95);
  for (let i = 0; i < 2; i++) box(g, R, 0.1 - i * 0.2, T, 0.75 + i * 0, 0, 0.55 + i * 0);
  return out(g, 5.4); };

// ── farm (14 x 12): greenhouses, ploughed beds with rows, packing shed ──
BX.cfarm = () => { const g = new G();
  slab(g, 14, 12, { top: EARTH, panel: 14, gap: 0, stain: 0.35 });
  for (const x of [-4.6, 0]) g.part('e_green', [x, T, -2.7], null, [1, 1, 1]);
  g.part('e_hall', [4.9, T, -3.4], null, [0.8, 1.35, 0.72]);
  g.box(-1.6, T, 3.3, 10.4, 0.05, 4.9, SOIL, { b: 0, nb: true });
  for (let r = 0; r < 7; r++) for (let i = 0; i < 17; i++) g.part('e_lettuce', [-6.5 + i * 0.61, T + 0.04, 1.2 + r * 0.7], [0, i * 2.4 + r, 0], 0.9 + (i * 7 + r * 5) % 5 * 0.06, { cast: false, tint: r > 3 ? [1.25, 1.1, 0.7] : [1, 1, 1] });
  g.part('e_wtank', [5.7, T, 0.7], null, 0.42);
  for (let i = 0; i < 6; i++) g.part(i % 2 ? 'e_pear' : 'e_pepper', [4.5 + i % 3 * 0.75, T + (i > 2 ? 0 : 0), 2.6 + (i / 3 | 0) * 0.8], [0, i * 0.1, 0], 1);
  return out(g, 3.2); };

// ── market (8 x 8): rows of stalls under striped awnings, produce boxes between them ──
BX.cmarket = () => { const g = new G(), R = rng(906);
  slab(g, 8, 8, { top: PAVE, panel: 1, stain: 0.3 });
  for (const [z, r, t] of [[-3.05, 0, [1, 1, 1]], [0.35, PI, [0.95, 1, 1]], [3.2, PI, [1, 0.97, 0.9]]]) g.part('e_stall', [0, T, z], [0, r, 0], 1.1, { tint: t });
  // boxes of produce in front of the counters
  for (const [z, d] of [[-1.75, 0.55], [2.05, -0.5]]) for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) if (R() > 0.2) g.part(R() < 0.5 ? 'e_pepper' : 'e_pear', [-3.3 + i * 0.82, T, z + k * d], [0, (R() - 0.5) * 0.3, 0], 1, { cast: false, tint: [[1, 1, 1], [1.2, 1.05, 0.6], [0.75, 1.1, 0.6]][R() * 3 | 0] });
  return out(g, 2.6); };

// ── mineral works on the salt sea (16 x 10): works and conveyor on the land side, evaporation ponds towards +X ──
BX.cminerals = () => { const g = new G(), R = rng(907);
  slab(g, 16, 10, { top: EARTH, panel: 16, gap: 0, stain: 0.3 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = 1.1 + i * 2.65, z = -2.45 + j * 4.9; g.box(x, T, z, 2.5, 0.14, 4.7, SALT, { b: 0.04, nb: true }); g.box(x, T + 0.03, z, 2.2, 0.13, 4.4, (i + j) % 3 === 0 ? WATER : BRINE, { b: 0, nb: true }); }
  g.part('e_factory', [-6.0, T, -0.6], null, [0.72, 1.35, 0.8], { tint: [1.1, 1.08, 1.02] });
  for (const z of [-3.4, -1.6]) g.part('e_silo', [-3.1, T, z], [0, z, 0], 0.85);
  for (let i = 0; i < 2; i++) g.part('e_conv', [-3.0, T + 0.25 + i * 0.9, 1.4 + i * 2.0 - 0.2], [0.3, PI, 0], [0.7, 0.9, 0.62]);
  g.lathe([[1.35, 0], [0.75, 0.62], [0.2, 1.05], [0, 1.1]], SALT, { at: [-2.9, T, 3.9], n: 12 });
  return out(g, 5); };

// ── civil airport (24 x 16): terminal and tower on the -Z side, apron with two airliners, taxi lines ──
BX.cairport = () => { const g = new G();
  slab(g, 24, 16, { top: B.asphalt, panel: 4, gap: 0.03, stain: 0.25 });
  g.box(0, T, -6.0, 24, 0.05, 3.9, PAVE, { b: 0, nb: true });
  g.part('e_terminal', [-1.2, T, -4.8], [0, HP, 0], [0.85, 0.72, 1.28]); g.part('e_hall', [9.3, T, -4.9], null, [1.05, 1.9, 0.82], { tint: [1.5, 1.5, 1.5] });
  g.part('e_ctower', [-10.4, T, -5.6]);
  g.part('e_plane', [-5.8, T, 2.6], [0, PI, 0]); g.part('e_plane', [4.4, T, 2.6], [0, PI, 0]);
  for (const x of [-5.8, 4.4]) { stripe(g, x, -1.6, x, 7.0, 0.09, B.lineY); }
  stripe(g, -11.6, 7.2, 11.6, 7.2, 0.12, B.lineY);
  for (const x of [-0.7, 9.9]) lampPost(g, B, x, T, -2.6, 4.6, 0);
  return out(g, 9.4); };

// stand-ins without part data: a plain hall on a slab
const plain = (w, d, h) => () => { const g = new G(); slab(g, w, d, { top: B.slab }); g.box(0, T, 0, w * 0.6, h, d * 0.6, B.plaster, { b: 0.05 }); return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: h + T }; };
export const ECON = { cport: plain(16, 12, 3), crig: plain(8, 8, 4), cpower: plain(14, 10, 4), cdesal: plain(12, 8, 2.4), chitech: plain(10, 10, 6), cindustry: plain(14, 10, 3), cfarm: plain(14, 12, 1.6), cmarket: plain(8, 8, 1.8), cminerals: plain(16, 10, 2.4), cairport: plain(24, 16, 3.4) };
