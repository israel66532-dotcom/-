// Seven Fronts — air-defence sites and the operations centre, composed from library parts (credited in public/CREDITS.txt).
// The army look: olive and sand paint, concrete walls and gabions round a gravel pad, floodlights, a team mark on the roof.
// Every weapon stands large on a solid base; one thing turns on each site.
import { G, M, mix, glow } from './models-core.js';
import { T, bpal, slab, stripe, dashes, flag, jersey, pipeRun } from './models-bkit.js';
import { sideMat } from './models-bext-paint.js';
import { band, wallLamp } from './models-bext-hqkit.js';
import { BX } from './models-bext.js';

const BAKE = { dust: { a: 0.22, h: 0.7 } }, HP = Math.PI / 2;
const GT = { tint: [0.6, 0.66, 0.9], paint: false };   // yellow canopy to army green
const COOL = glow(M(0xe6efff, 3), 0.92);
// light mast with its lamps lit at night
export const mast = (g, x, z, ry = 0, s = 0.85) => { g.part('flood', [x, T, z], [0, ry, 0], s); g.at([x, T, z], [0, ry, 0], () => { for (const [y, z] of [[3.55, 0.24], [3.55, -0.24], [4.16, 0.81], [4.16, -0.81]]) g.box(-0.09 * s, (y - 0.1) * s, z * s, 0.07 * s, 0.2 * s, 0.3 * s, COOL, { nb: true, b: 0 }); }); };
// run of blast wall segments
export const walls = (g, x0, z0, x1, z1, h = 0.75, id = 'twall') => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.27)), ry = -Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part(id, [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [L / n / 1.25, h, 0.8], { tint: [0.74, 0.72, 0.64] }); } };
// block of nx x ny canister packs, mouths centred on m, raised by the angle a; pack = [width, height, length]
const packs = (g, m, a, nx, ny, w, h, len) => { const s = Math.sin(a), c = Math.cos(a);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (i - (nx - 1) / 2) * w, u = (j - ny / 2) * h; g.part('m_pack', [m[0] + x, m[1] + u * c - len / 2 * s, m[2] - u * s - len / 2 * c], [-a, 0, 0], [w * 0.98, h * 0.98, len / 3]); } };

const kit = p => { const B = bpal(p); return { B, side: sideMat(p), conc: M(0xb3afa2, 2), concS: M(0x938f84, 2), metal: M(0x6f7779, 0), metalD: M(0x4a5254, 0), roof: M(0x4c4a45, 6), dirt: M(0x55514a, 6) }; };
const base = (g, q, w, d) => slab(g, w, d, { top: q.B.slab, panel: 3.4, var: 0.06, stain: 0.34 });
const OLV = { tint: [0.78, 0.8, 0.64], paint: false }, W2 = { tint: [0.8, 0.78, 0.7] };
const bank = (g, x0, z0, x1, z1, h = 1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.9)), ry = -Math.atan2(z1 - z0, x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part('twall', [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [L / n / 1.25, h, 1.0], { tint: [0.95, 0.93, 0.86] }); } };
// launcher plinth: two steps of concrete
const plinth = (g, q, x, z, w, d, h = 0.6) => { g.box(x, T, z, w + 0.7, h * 0.5, d + 0.7, q.concS, { b: 0.05 }); g.box(x, T + h * 0.5, z, w, h * 0.5, d, q.conc, { b: 0.05 }); };
const flagAt = (g, q, x, z, h, s = 1) => flag(g, q.B, x, T, z, h, q.side, { ry: 0.6, w: 2 * s, h: 1.2 * s, crest: true });

// short range (10 x 10): the turning launcher large on its plinth, search radar turning on a hut, blast walls behind
BX.irondome = p => { const q = kit(p), g = new G(), t = new G(), r = new G(), K = 1.7;
  base(g, q, 10, 10); plinth(g, q, -0.9, 0.9, 4.6, 5.2, 0.5);
  g.part('m_rbase', [-0.9, T + 0.45, 0.9], null, 0.8 * K, OLV); packs(t, [0, 2.11 * K, 0.68 * K], 1.08, 2, 2, 0.82 * K, 0.72 * K, 2.5 * K);
  g.part('q_post', [3.1, T, -2.9], null, [0.32, 0.75, 0.5]); band(g, 3.1, -2.9, 2.86, 2.88, T + 2.2, q.side, 0.15, 0.04); r.part('m_rhead', [0, 0, 0], null, 1.55, OLV);
  bank(g, -4.6, -4.4, 1.4, -4.4, 1.1); bank(g, -4.6, -4.0, -4.6, 1.6, 1.1); g.part('genset', [3.6, T, 1.2], null, 1.25, GT); g.part('crates', [3.4, T, 3.6], [0, HP, 0], 0.7); flagAt(g, q, 4.5, -4.5, 6.2);
  pipeRun(g, [[3.4, T + 0.08, 0.2], [3.4, T + 0.08, -0.8], [1.8, T + 0.08, -0.8], [1.8, T + 0.08, 0.6]], 0.05, q.B.black);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, 0.9 * K + 0.1, 0.9], t], ['radar', [3.1, T + 2.55, -2.9], r]], muzzle: [0, 2.11 * K, 0.68 * K], height: 6, bake: BAKE }; };

// medium range (10 x 10): four canisters raised nearly upright on a plinth, radar, control container
BX.sling = p => { const q = kit(p), g = new G(), r = new G(), K = 1.55;
  base(g, q, 10, 10); plinth(g, q, -1.4, 0.4, 4.4, 5.4, 0.5);
  g.part('m_rdeck', [-1.4, T + 0.45, 0.5], null, 0.85 * K, OLV); for (const [y, z] of [[4.45, 0.75], [4.28, -0.45]]) packs(g, [-1.4, y * K + 0.4, z * K + 0.3], 1.4, 2, 1, 0.98 * K, 1.0 * K, 3.9 * K);
  g.part('container', [2.6, T, -3.2], [0, 0, 0], [0.78, 1.15, 0.95], OLV); r.part('m_rhead', [0, 0, 0], null, 1.6, OLV); g.box(2.6, T + 2.2, -3.2, 0.9, 0.5, 0.9, q.metalD, { b: 0.04 });
  bank(g, -4.6, -4.5, 0.3, -4.5, 1.15); bank(g, -4.6, -4.1, -4.6, 1.8, 1.15); g.part('genset', [3.3, T, 0.6], null, 1.25, GT); g.part('crates', [2.0, T, 3.9], [0, HP, 0], 0.65); flagAt(g, q, 4.5, -4.6, 6.4);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [2.6, T + 2.7, -3.2], r]], muzzle: [-1.4, 4.5 * K + 0.4, 0.6 * K + 0.3], height: 7.6, bake: BAKE }; };

// long range (12 x 12): upright canister groups on a plinth, the loading truck, radar panel, blast walls
BX.arrow = p => { const q = kit(p), g = new G(), r = new G(), K = 1.55;
  base(g, q, 12, 12); plinth(g, q, -2.4, -1.0, 4.8, 5.8, 0.6);
  g.part('m_rdeck', [-2.4, T + 0.55, -0.9], null, 1.0 * K, OLV); for (const [y, z] of [[5.5, 0.55], [5.42, -0.65]]) packs(g, [-2.4, y * K + 0.4, z * K - 0.9], 1.5, 2, 1, 1.12 * K, 1.12 * K, 4.9 * K);
  g.part('m_truck', [3.0, T, 1.4], null, 1.25, OLV); g.part('container', [3.4, T, -4.2], null, [0.85, 1.2, 1], OLV); g.box(3.4, T + 2.35, -4.2, 1.0, 0.5, 1.0, q.metalD, { b: 0.04 }); r.part('m_rhead', [0, 0, 0], null, 1.9, OLV);
  bank(g, -5.6, -5.5, 1.0, -5.5, 1.25); bank(g, -5.6, -5.1, -5.6, 2.0, 1.25); g.part('genset', [-3.6, T, 4.2], [0, HP, 0], 1.3, GT); g.part('crates', [0.2, T, 4.8], [0, HP, 0], 0.7); flagAt(g, q, 5.5, -5.5, 7.0, 1.1);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [3.4, T + 2.85, -4.2], r]], muzzle: [-2.4, 5.5 * K + 0.4, -0.95], height: 9.2, bake: BAKE }; };

// intelligence centre (16 x 16): a dark glass block, radomes on and beside it, a turning dish, whip antennas
BX.tech = p => { const q = kit(p), { B, side, conc, concS, metal } = q, g = new G(), r = new G();
  base(g, q, 16, 16);
  const x = -1.2, z = -2.8, w = 10.4, d = 8.0, h = 6.2, top = T + h;
  g.box(x, T - 0.1, z, w + 1.2, 0.115, d + 1.2, q.dirt, { b: 0, nb: true }); g.part('q_tech', [x, T + 0.5, z]); g.box(x, T, z, w + 0.4, 0.55, d + 0.4, concS, { b: 0.05 });
  g.keep(() => { const cw = w * 0.085, cd = d * 0.085, y = T + 5.35, L = Math.hypot(cw, cd), A = Math.atan2(cd, cw);       // the block has cut corners: the band follows them
    for (const s of [-1, 1]) { g.box(x, y, z + s * d / 2, w - 2 * cw, 0.2, 0.07, side, { b: 0 }); g.box(x + s * w / 2, y, z, 0.07, 0.2, d - 2 * cd, side, { b: 0 });
      for (const t of [-1, 1]) g.at([x + s * (w - cw) / 2, y, z + t * (d - cd) / 2], [0, s * t * A, 0], () => g.box(0, 0, 0, L, 0.2, 0.07, side, { b: 0 })); } });
  g.part('m_dome2', [x - 2.9, top + 0.3, z - 1.0], null, 0.95); g.part('q_ac', [x + 3.4, top + 0.4, z - 2.6], null, 1.0, { ao: 0.15 }); g.box(x + 1.8, top + 0.35, z + 0.6, 1.8, 0.8, 1.8, metal, { b: 0.05 }); r.part('q_dish', [0, 0, 0], null, 0.62, { ao: 0.2 });
  g.thin(() => { for (const [u, v, l] of [[-0.6, 3.2, 2.6], [0.4, 3.3, 1.9], [4.7, 2.6, 3.0], [4.6, 0.6, 2.2]]) g.tube([x + u, top + 0.3, z + v], [x + u, top + l, z + v], 0.045, B.steel, { n: 4, r2: 0.015 }); });
  g.part('m_dome', [5.2, T, 4.6], [0, 0.4, 0], 0.95); g.box(-1.2, T, z + d / 2 + 0.7, 3.2, 0.2, 1.6, concS, { b: 0.03 }); g.box(-1.2, T + 2.5, z + d / 2 + 0.7, 3.4, 0.2, 1.7, conc, { b: 0.05 }); g.keep(() => { g.box(-1.2, T + 2.54, z + d / 2 + 1.56, 3.44, 0.13, 0.05, side, { b: 0 }); g.box(-1.2, T + 0.5, z + d / 2 + 0.1, 1.8, 1.9, 0.1, B.lit, { b: 0 }); });
  g.thin(() => { for (const s of [-1, 1]) g.tube([-1.2 + s * 1.5, T, z + d / 2 + 1.4], [-1.2 + s * 1.5, T + 2.5, z + d / 2 + 1.4], 0.07, B.steel, { n: 6 }); });
  g.part('m_gen', [-5.4, T, 4.6], [0, HP, 0], 1.1, OLV); jersey(g, B, 0.4, 7.4, 0, 3, { m: conc }); flagAt(g, q, 1.4, 5.0, 5.6, 1.1);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [x + 1.8, top + 1.1, z + 0.6], r]], muzzle: [0, 3, 0], height: 11.5, bake: BAKE, mass: [[x, z, w, d, 6.6]] }; };

// air base (32 x 22): two arched hangars, the control tower, four stands in front of them and a strip of the runway along the edge
BX.airbase = p => { const q = kit(p), { B, side, conc, concS } = q, g = new G(), r = new G(), Y = M(0xb8983c, 0), W = M(0xc4c1b4, 0);
  slab(g, 32, 22, { top: M(0x4b4a46, 6), panel: 4, gap: 0.035, stain: 0.34, var: 0.08, side: B.concD });
  g.flat(0, T + 0.008, -6.2, 31.6, 9.2, B.slab, { sub: 2 }); g.flat(0, T + 0.008, 9.28, 31.9, 3.3, M(0x222326, 6), { sub: 2 });
  for (const x of [-12, -4, 4, 12]) { stripe(g, x, -1.2, x, 5.2, 0.12, Y); { const e = x < 0 ? 1 : -1, n = 6; for (let i = 0; i < n; i++) { const a = i / n * HP, c = (i + 1) / n * HP; stripe(g, x + e * 4.1 * (1 - Math.cos(a)), 5.2 + 4.1 * Math.sin(a), x + e * 4.1 * (1 - Math.cos(c)), 5.2 + 4.1 * Math.sin(c), 0.12, Y); } } for (const a of [-1, 1]) for (const b of [-1, 1]) { stripe(g, x + a * 3.4, 3 + b * 3.7, x + a * 2.3, 3 + b * 3.7, 0.11, W); stripe(g, x + a * 3.4, 3 + b * 3.7, x + a * 3.4, 3 + b * 2.7, 0.11, W); } }
  const Z = T + 0.02, RW = M(0xdad8cc, 0); dashes(g, -12.4, 9.28, 12.4, 9.28, 0.22, RW, 8, 0.6, Z); for (const z of [7.78, 10.78]) stripe(g, -15.8, z, 15.8, z, 0.15, RW, Z);      // the runway: a threshold at both ends, rubber where the wheels touch, lamps along the edges
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) stripe(g, s * 15.4, 8.1 + i * 0.47, s * 13.4, 8.1 + i * 0.47, 0.24, RW, Z); for (const o of [-0.5, 0.42]) stripe(g, s * 13.1, 9.28 + o, s * 6.4, 9.28 + o * 0.9, 0.24, M(0x121212, 6), T + 0.014); }
  g.keep(() => { for (let i = 0; i < 9; i++) for (const z of [7.6, 10.93]) g.box(-15.6 + i * 3.9, T, z, 0.15, 0.13, 0.13, B.lit, { b: 0 }); });
  for (const x of [-5.2, 5.4]) { g.part('q_hang', [x, T, -6.4]); g.box(x, T, -6.4, 9.5, 0.4, 8.5, concS, { b: 0.04 }); g.quad([x - 3.7, T + 0.02, -2.13], [x + 3.7, T + 0.02, -2.13], [x + 3.7, T + 3.2, -2.13], [x - 3.7, T + 3.2, -2.13], B.dark0); g.keep(() => { g.box(x, T + 3.25, -2.08, 7.9, 0.24, 0.14, side, { b: 0 }); for (const s of [-1, 1]) g.box(x + s * 3.85, T, -2.08, 0.24, 3.4, 0.14, side, { b: 0 }); }); for (const s of [-1, 1]) wallLamp(g, B, x + s * 2.4, T + 3.75, -2.1, 0); }
  g.part('q_atc', [-13.0, T, -7.6]); r.part('m_rhead', [0, 0, 0], null, 1.3, OLV); g.box(-13.0, T, -7.6, 3.6, 0.5, 3.6, concS, { b: 0.05 });
  g.part('tank_r', [13.6, T, -9.0], null, 1.25, W2); g.part('tank_r', [11.0, T, -9.2], null, 1.25, W2); g.part('q_post', [13.0, T, -4.4], null, [0.5, 0.85, 0.7]); band(g, 13.0, -4.4, 4.47, 4.03, T + 2.55, side, 0.16, 0.05);
  g.part('genset_m', [-9.6, T, -2.2], null, 1.2, GT); g.part('barrels', [0.2, T, -3.0], null, 1.0); g.part('crates', [0.2, T, -5.4], [0, HP, 0], 0.7); flagAt(g, q, -14.8, 0.2, 6, 1.2);
  for (const [x, z, a] of [[-15.2, -1.4, 0.8], [15.2, -1.0, -0.8], [0.1, -1.2, 0], [-15.3, 6.5, 2.4], [15.3, 6.5, -2.4]]) mast(g, x, z, a, 1.15);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [-13.0, T + 13.9, -7.6], r]], muzzle: [0, 3, 0], height: 15, bake: { dust: { a: 0.06, h: 0.7 } }, mass: [[-5.2, -6.4, 9.4, 8.4, 5.4], [5.4, -6.4, 9.4, 8.4, 5.4], [-13, -7.6, 3.4, 3.4, 14]] }; };

// automatic gun post (6 x 6): the weapon station large on a concrete block house
BX.tower = p => { const q = kit(p), { B, side, conc, concS } = q, g = new G(), t = new G();
  base(g, q, 6, 6);
  g.part('q_post', [0, T, -0.2], null, [0.44, 0.95, 0.66]); g.box(0, T, -0.2, 4.3, 0.45, 4.1, concS, { b: 0.05 }); g.box(0, T + 3.1, -0.2, 4.4, 0.32, 4.2, conc, { b: 0.05 }); band(g, 0, -0.2, 4.36, 4.16, T + 3.16, side, 0.18, 0.04);
  for (const [u, v] of [[-1, 1], [1, 1], [1, -1]]) g.box(u * 1.9, T, -0.2 + v * 1.8, 0.5, 3.15, 0.5, conc, { b: 0.04 });
  g.lathe([[1.0, 0], [1.0, 0.25], [0.7, 0.45], [0, 0.45]], concS, { at: [0, T + 3.4, -0.2], n: 16 }); t.part('m_crows', [0, 0, 0.8], null, 1.6, OLV);
  bank(g, -2.4, 2.6, 0.0, 2.6, 0.55); g.part('genset_m', [2.2, T, 2.2], [0, HP, 0], 0.75, GT); g.part('rmast', [-1.7, T + 3.3, -1.8], null, [0.5, 0.42, 0.5]); wallLamp(g, B, 0, T + 2.75, 1.75, 0); flagAt(g, q, 2.6, -2.5, 6.0, 0.8);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 3.95, -0.2], t]], muzzle: [0, 0.88, 2.95], height: 6.2, bake: BAKE }; };

// laser (6 x 6): the beam director large on its power container
BX.beam = p => { const q = kit(p), g = new G(), t = new G();
  base(g, q, 6, 6); plinth(g, q, 0, -0.1, 4.6, 3.4, 0.45);
  g.part('container', [0, T + 0.42, -0.1], null, [0.84, 0.9, 1.15], { tint: [0.95, 0.95, 0.86] });
  g.lathe([[1.0, 0], [1.0, 0.18], [0, 0.18]], q.metalD, { at: [0, T + 2.2, -0.1], n: 16 }); g.keep(() => g.lathe([[1.13, 0], [1.13, 0.15]], q.side, { at: [0, T + 2.2, -0.1], n: 18 })); t.part('m_laser', [0, 0, 0.15], null, 1.55, OLV);
  g.part('genset', [-1.7, T, 2.3], [0, HP, 0], 0.9, GT); g.part('q_ac', [1.4, T, 2.4], null, 0.9, { ao: 0.15 }); pipeRun(g, [[-0.8, T + 0.1, 2.0], [-0.2, T + 0.1, 2.0], [-0.2, T + 0.1, 1.5]], 0.07, q.B.black); flagAt(g, q, 2.6, -2.5, 5.4, 0.8);
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, T + 2.35, -0.1], t]], muzzle: [0, 1.19, 2.0], height: 5.4, bake: BAKE }; };

// drone unit (16 x 12): a low hangar with an aircraft in its gate, the catapult with the next one, control cabin and antenna
BX.dronebase = p => { const q = kit(p), { B, side, conc, concS } = q, g = new G(), r = new G();
  base(g, q, 16, 12);
  g.box(-2.6, T - 0.1, -2.2, 10.0, 0.115, 7.2, q.dirt, { b: 0, nb: true }); g.part('q_canv', [-2.6, T, -2.2]);
  for (const s of [-1, 1]) { g.box(-2.6 + s * 4.15, T, -2.2, 0.35, 0.5, 6.6, concS, { b: 0.04 }); g.keep(() => g.box(-2.6 + s * 4.15, T + 0.5, -2.2, 0.37, 0.12, 6.62, side, { b: 0 })); } g.part('m_uav', [-1.2, T + 0.55, -1.6], [0, -0.1, 0], 1.7); g.part('pallet', [-1.2, T, -1.6], null, [1.6, 3.0, 1.9]); g.part('crates', [-5.2, T, -3.0], null, 0.7);
  g.part('m_uav', [-3.6, T + 0.55, 2.9], [0, 0.15, 0], 1.75); g.part('pallet', [-3.6, T, 2.8], [0, 0.15, 0], [1.6, 3.0, 1.9]);
  const cx = 4.4, cz = 1.6, L = 7.0, a = 0.3;                                                             // catapult: rail truss on a trailer, drone on its cradle
  g.part('m_rdeck', [cx, T, cz], null, [1.0, 1.1, 1.3], OLV); g.at([cx, T + 1.35, cz], [-a, 0, 0], () => { for (const s of [-1, 1]) { g.box(s * 0.32, 0, 0, 0.12, 0.16, L, B.steel, { b: 0 }); g.box(s * 0.32, -0.5, 0, 0.09, 0.1, L * 0.92, B.steelD, { b: 0 }); } g.thin(() => { for (let i = 0; i < 12; i++) for (const s of [-1, 1]) g.tube([s * 0.32, i % 2 ? 0 : -0.45, -L * 0.45 + i * L * 0.075], [s * 0.32, i % 2 ? -0.45 : 0, -L * 0.45 + (i + 1) * L * 0.075], 0.035, B.steelD, { n: 4, caps: false }); }); g.box(0, -0.05, L * 0.44, 0.9, 0.12, 0.3, q.metalD, { b: 0.02 }); g.keep(() => g.box(0, 0.02, L * 0.49, 0.84, 0.18, 0.1, side, { b: 0 })); }); const bird = new G(); bird.part('m_uav', [0, 0, 0], [-a, 0, 0], 1.8);
  g.part('container', [5.4, T, -4.2], null, [0.9, 1.15, 1], OLV); r.part('q_dish', [0, 0, 0], null, 0.42, { ao: 0.2 }); g.box(5.4, T + 2.3, -4.2, 0.9, 0.3, 0.9, q.metalD, { b: 0.03 }); g.part('rmast', [2.9, T, -4.8], null, [0.9, 0.85, 0.9]);
  g.part('genset_m', [-7.0, T, 3.0], null, 1.0, GT); g.part('crates', [0.4, T, 4.6], [0, HP, 0], 0.65); jersey(g, B, -4.6, 5.4, 0, 3, { m: conc }); flagAt(g, q, 7.4, -5.4, 6.2);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [5.4, T + 2.6, -4.2], r], ['bird', [cx, T + 1.35 + 0.3 * Math.cos(a) - 0.6 * Math.sin(a), cz - 0.6 * Math.cos(a) - 0.3 * Math.sin(a)], bird]], muzzle: [0, 2, 0], height: 7, bake: BAKE, mass: [[-2.6, -2.2, 8.8, 6.0, 4.0]] }; };
