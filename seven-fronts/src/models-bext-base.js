// Seven Fronts — the buildings of the first minutes: logistics centre, power station, infantry quarters, vehicle factory. One familiar body each,
// one landmark, one thing that moves, two or three items in the yard. Bodies are library parts (credits in public/CREDITS.txt).
import { G, M, sh, rng, glow } from './models-core.js';
import { T, bpal, slab, stripe, dashes, flag, rail, pipeRun, vent, bollards, jersey } from './models-bkit.js';
import { sideMat } from './models-bext-paint.js';
import { band, fin, wallLamp, roofRail, louvre, cowl, wheel } from './models-bext-hqkit.js';
import { BX } from './models-bext.js';

const HP = Math.PI / 2, BAKE = { dust: { a: 0.22, h: 0.7 } };
const kit = p => { const B = bpal(p); return { B, side: sideMat(p), conc: M(0xb3afa2, 2), concS: M(0x938f84, 2), metal: M(0x6f7779, 0), metalD: M(0x4a5254, 0), roof: M(0x4c4a45, 6), dirt: M(0x55514a, 6) }; };
const spin = (n, t) => { if (n.fan) n.fan.rotation.y = t * 5 % 6.283; };                                        // roof extractor
const base = (g, q, w, d) => slab(g, w, d, { top: q.B.slab, panel: 3.4, var: 0.06, stain: 0.34 });
const foot = (g, q, x, z, w, d) => { g.box(x, T - 0.1, z, w + 1.0, 0.115, d + 1.0, q.dirt, { b: 0, nb: true }); };

// ── logistics centre (16 x 16): three gabled warehouse bays with a loading dock, a gantry crane over the container stack ──
BX.supply = p => {
  const q = kit(p), { B, side, conc, concS, metal, metalD } = q, g = new G(), cart = new G();
  base(g, q, 16, 16);
  const x = -1.0, z = -3.4, w = 13, d = 8.2, fz = z + d / 2;
  foot(g, q, x, z, w, d); g.part('q_whs', [x, T, z]);
  g.box(x - w / 2 + 0.12, T, z, 0.35, 3.7, d - 0.2, conc, { b: 0.04 });                                        // fire wall that closes the last bay
  for (let i = 0; i < 4; i++) { const u = x - w / 2 + 0.25 + i * (w - 0.5) / 3; fin(g, u, fz - 0.22, 0, T, 3.5, conc, 0.5, 0.42); }
  g.keep(() => g.box(x, T + 3.05, fz - 0.02, w - 0.2, 0.2, 0.12, side, { b: 0.015 })); g.keep(() => g.box(x + w / 2 - 0.02, T + 3.05, z, 0.12, 0.2, d - 0.2, side, { b: 0.015 }));
  g.box(x, T, fz + 0.75, w - 0.6, 0.72, 1.5, conc, { b: 0.05 });                                               // loading dock with rubber edges
  g.keep(() => { for (let i = 0; i < 9; i++) g.box(x - 5.6 + i * 1.4, T + 0.3, fz + 1.53, 0.35, 0.36, 0.1, B.black, { b: 0 }); g.box(x, T + 0.66, fz + 1.49, w - 0.62, 0.07, 0.05, B.lineY, { b: 0 }); });
  for (let i = 0; i < 3; i++) { const u = x - w / 2 + 0.25 + (i + 0.5) * (w - 0.5) / 3;                          // a canopy over each door
    g.box(u, T + 2.72, fz + 0.75, 3.1, 0.12, 1.5, metal, { b: 0.03, r: [0.09, 0, 0] }); wallLamp(g, B, u, T + 2.62, fz + 0.15, 0); g.thin(() => { for (const s of [-1, 1]) g.tube([u + s * 1.4, T + 3.4, fz], [u + s * 1.4, T + 2.75, fz + 1.35], 0.03, B.steel, { n: 4 }); }); }
  g.prof([[fz + 0.1, T], [fz + 3.9, T], [fz + 0.1, T + 0.72]].map(([a, b]) => [a, b]), x + w / 2 - 0.3, x + w / 2 + 1.3, concS, { b: 0 });          // ramp beside the dock
  // crane over the container stack
  const cx = 1.4, cz = 5.0; for (const s of [-1, 1]) { g.box(cx + s * 4.35, T, cz, 0.7, 0.1, 5.2, concS, { b: 0.02 }); g.box(cx + s * 4.35, T + 0.1, cz, 0.1, 0.1, 5.2, B.steelD, { b: 0 }); }
  g.part('q_crane', [cx, T + 0.18, cz], null, 1, { ao: 0.2 });
  cart.part('q_cart', [0, 0, 0], null, 1, { ao: 0.2 }); cart.thin(() => { for (const u of [-0.3, 0.3]) for (const v of [-0.22, 0.22]) cart.tube([u, 5.6, v], [u, 6.8, v], 0.025, B.black, { n: 4, caps: false }); });
  const C = [[0.62, 0.72, 0.56], [0.95, 0.62, 0.36], [1, 1, 1], [0.95, 0.92, 0.8]];
  g.part('container', [cx - 1.2, T, cz - 0.6], null, 1, { tint: C[0], paint: false }); g.part('container', [cx - 1.0, T + 2.0, cz - 0.6], [0, 0.03, 0], 1, { tint: C[3], paint: false }); g.part('container', [cx - 1.2, T, cz + 1.95], [0, -0.03, 0], 1, { tint: C[1], paint: false });
  g.part('crates', [cx + 2.7, T, cz + 0.6], [0, 0.1, 0], 0.8);
  g.part('forklift', [-5.4, T, 3.4], [0, 2.2, 0], 1.0);
  flag(g, B, 7.4, T, 1.2, 5.2, side, { ry: 0.6, w: 2.0, h: 1.2, crest: true });
  dashes(g, -7.0, 6.9, -3.6, 6.9, 0.1, B.lineW, 3, 0.7);
  const cy = T + 0.18, anim = (n, t) => { if (n.cart) n.cart.position.x = cx + Math.sin(t * 0.32) * 2.7; };
  return { nodes: [['hull', [0, 0, 0], g], ['cart', [cx, cy, cz], cart]], muzzle: [0, 3, 0], height: 7.6, bake: BAKE, anim, mass: [[x, z, w, d, 4.9]] };
};

// ── power station (14 x 14): turbine hall, two tall chimneys on the boiler block, transformers and the outgoing line ──
BX.power = p => {
  const q = kit(p), { B, side, conc, concS, metal, metalD, roof } = q, g = new G(), fan = new G();
  base(g, q, 14, 14);
  const x = 0.3, z = -3.6, w = 12.4, d = 5.0, h = 5.6, fz = z + d / 2;
  foot(g, q, x, z, w, d); g.part('q_ind', [x, T, z]);
  g.box(x, T, z, w + 0.24, 0.5, d + 0.24, concS, { b: 0.05 });
  g.box(x, T + h - 0.02, z, w + 0.5, 0.3, d + 0.5, conc, { b: 0.05 }); g.box(x, T + h + 0.24, z, w - 0.1, 0.07, d - 0.1, roof, { b: 0, nb: true });
  band(g, x, z, w + 0.44, d + 0.44, T + h + 0.03, side, 0.18, 0.05);
  for (let i = 0; i < 4; i++) fin(g, x - w / 2 + 0.3 + i * (w - 0.6) / 3, fz - 0.05, 0, T, h, conc, 0.5, 0.34); for (const v of [-0.9, 0.9]) fin(g, x + w / 2 - 0.05, z + v * (d / 2 - 0.3), HP, T, h, conc, 0.5, 0.34);
  g.box(x, T + h + 0.28, z, 9.4, 0.85, 1.7, metal, { b: 0.04, t: [1, 0.72] }); g.box(x, T + h + 1.12, z, 9.6, 0.1, 1.4, metalD, { b: 0.03 });                                // ventilation ridge
  for (let i = 0; i < 12; i++) g.box(x - 4.3 + i * 0.78, T + h + 0.42, z + 0.78, 0.6, 0.5, 0.05, i % 2 ? metalD : B.glass, { b: 0, r: [-0.26, 0, 0] });
  // boiler block with the chimneys
  const bx = -3.6, bz = 1.3; foot(g, q, bx, bz, 5.6, 4.0);
  g.box(bx, T, bz, 5.6, 3.9, 4.0, metal, { b: 0.06 }); g.box(bx, T, bz, 5.75, 0.6, 4.15, concS, { b: 0.05 }); for (let i = 0; i < 9; i++) { g.box(bx - 2.5 + i * 0.625, T + 0.6, bz + 2.02, 0.09, 3.2, 0.06, metalD, { b: 0 }); } for (let i = 0; i < 6; i++) g.box(bx + 2.82, T + 0.6, bz - 1.6 + i * 0.64, 0.06, 3.2, 0.09, metalD, { b: 0 });
  band(g, bx, bz, 5.62, 4.02, T + 3.55, side, 0.18, 0.05); g.box(bx, T + 3.88, bz, 5.4, 0.06, 3.8, roof, { b: 0, nb: true }); roofRail(g, B, bx, bz, 5.6, 4.0, T + 3.9, 0.08);
  louvre(g, B, bx - 1.2, T + 1.2, bz + 2.06, 0, 1.6, 1.5); g.box(bx + 1.4, T + 0.6, bz + 2.05, 1.5, 2.3, 0.1, metalD, { b: 0.03 }); wallLamp(g, B, bx + 1.4, T + 3.15, bz + 2.05, 0);
  for (const s of [-1, 1]) { g.lathe([[1.15, 0], [1.15, 0.5], [0.95, 0.75]], conc, { at: [bx + s * 1.45, T + 3.85, bz - 0.3], n: 14 }); g.part('q_stack', [bx + s * 1.45, T + 4.3, bz - 0.3], [0, s, 0], [1, 0.86, 1], { ao: 0.2 });
    pipeRun(g, [[bx + s * 1.45, T + 6.2, bz - 0.9], [bx + s * 1.45, T + 6.2, bz - 2.6], [bx + s * 1.45, T + h, bz - 3.4]], 0.42, B.alu, { n: 10 });
    for (const [y, r] of [[9.0, 0.68], [12.4, 0.58]]) { g.keep(() => g.lathe([[r, 0], [r - 0.02, 0.4]], side, { at: [bx + s * 1.45, T + y, bz - 0.3], n: 14 })); } g.keep(() => g.sph(bx + s * 1.45 + 0.6, T + 13.9, bz - 0.3, 0.1, 0.1, 0.1, B.lampR, { n: 5, m: 3 })); }
  // transformers in a bund, line pylon
  g.box(3.4, T, 1.9, 5.6, 0.25, 3.0, concS, { b: 0.04 });
  for (const u of [2.0, 4.7]) { g.part('transformer', [u, T + 0.25, 1.9], [0, 0, 0], 1.05, { paint: false, tint: [1.05, 1.0, 0.78] }); g.box(u + 1.35, T + 0.2, 1.9, 0.14, 1.9, 2.8, conc, { b: 0.03 }); }
  g.part('pylon', [5.6, T, 4.9], [0, 0.0, 0], [0.8, 1.25, 1]); g.thin(() => { for (const s of [-1, 0, 1]) g.pipe([[5.6 + s * 1.3, T + 6.0, 4.9], [4.4 + s * 0.7, T + 3.6, 3.4], [4.6 + s * 0.4, T + 2.0, 2.1]], 0.025, B.black, { n: 4, caps: false }); });
  cowl(g, B, 5.0, T + h + 0.35, z + 1.65, 0.62); cowl(g, B, 3.2, T + h + 0.35, z + 1.65, 0.62); wheel(fan, B, 0.6);
  g.part('tank_r', [-5.4, T, 5.2], null, 0.9); jersey(g, B, -1.2, 6.3, 0, 3, { m: conc });
  flag(g, B, 0.9, T, 5.3, 5.2, side, { ry: 0.6, w: 1.9, h: 1.15, crest: true });
  const v = [1, -1].map(s => [bx + s * 1.45, T + 14.1, bz - 0.3, 1.5]);
  return { nodes: [['hull', [0, 0, 0], g], ['fan', [5.0, T + h + 0.8, z + 1.65], fan]], muzzle: [0, 3, 0], height: 14.4, bake: BAKE, anim: spin, vents: v, mass: [[x, z, w, d, 6.6], [bx, bz, 5.6, 4.0, 4.4], ...[-1, 1].map(s => [bx + s * 1.45, bz - 0.3, 1.8, 1.8, 14.2])] };
};

// ── infantry quarters (16 x 12): the long two-storey block with its stair tower, a parade yard and a sandbagged post at the gate ──
BX.barracks = p => {
  const q = kit(p), { B, side, conc, concS, metal, metalD } = q, g = new G(), fan = new G();
  base(g, q, 16, 12);
  const x = 0, z = -1.9, w = 14.4, d = 6.3;
  const h = 5.0, fz = z + d / 2, rx = x + w / 2;
  foot(g, q, x, z, w, d); g.part('q_dorm', [x, T, z]);
  g.box(x, T, z, w + 0.2, 0.4, d + 0.2, concS, { b: 0.05 });
  // canopy and door of the stair hall, lit
  const ex = 0.6; g.box(ex, T, fz + 0.75, 3.0, 0.18, 1.5, concS, { b: 0.03 }); g.box(ex, T + 2.35, fz + 0.75, 3.2, 0.2, 1.7, conc, { b: 0.05 }); g.keep(() => g.box(ex, T + 2.39, fz + 1.61, 3.24, 0.13, 0.05, side, { b: 0 }));
  g.box(ex, T + 0.18, fz + 0.06, 1.8, 2.05, 0.16, metalD, { b: 0.03 }); g.keep(() => g.box(ex, T + 1.2, fz + 0.15, 1.3, 0.75, 0.01, B.lit, { b: 0 })); g.thin(() => { for (const s of [-1, 1]) g.tube([ex + s * 1.4, T, fz + 1.4], [ex + s * 1.4, T + 2.35, fz + 1.4], 0.07, B.steel, { n: 6 }); });
  // roof: cooling units, one extractor, water tanks
  const ry = T + h - 0.35; for (const u of [-3.4, -0.8, 1.8]) g.part('q_ac', [u, ry, z - 1.0], null, 0.95, { ao: 0.15 }); cowl(g, B, 4.6, ry + 0.15, z + 0.9, 0.6); wheel(fan, B, 0.58);
  for (const u of [4.4, 5.8]) g.lathe([[0, 0], [0.55, 0], [0.55, 1.2], [0.4, 1.36], [0, 1.4]], M(0xd6d4cc, 0), { at: [u, ry + 0.1, z - 1.9], n: 14 });
  pipeRun(g, [[-4.2, ry + 0.2, z + 0.6], [2.6, ry + 0.2, z + 0.6], [2.6, ry + 0.2, z - 0.4]], 0.09, B.alu);
  // yard: post behind sandbags, kit, the flag
  g.part('sandbags', [4.4, T, 4.4], null, [0.9, 1.15, 0.9]); g.part('sandbags', [6.3, T, 3.4], [0, HP, 0], [0.6, 1.15, 0.9]); g.part('crates', [2.6, T, 3.1], [0, HP, 0], 0.5);
  g.part('tent_a', [-5.6, T, 3.75], [0, HP, 0], 0.82); g.part('tent_a', [-2.0, T, 3.9], [0, HP, 0], 0.72);
  flag(g, B, 7.2, T, 5.2, 5.6, side, { ry: 0.6, w: 2.1, h: 1.25, crest: true });
  return { nodes: [['hull', [0, 0, 0], g], ['fan', [4.6, ry + 0.6, z + 0.9], fan]], muzzle: [0, 2, 0], height: 6.4, bake: BAKE, anim: spin, mass: [[x, z, w, 7.4, 5.4]] };
};

// ── vehicle factory (20 x 16): saw-tooth assembly hall, a wide gate with a hull on the line, exhaust stacks and a spare-parts yard ──
const STEEL = [M(0x7d8385, 0), M(0x757b7d, 0), M(0x858a89, 0)];
BX.factory = p => {
  const q = kit(p), { B, side, conc, concS, metal, metalD } = q, g = new G(), door = new G();
  base(g, q, 20, 16);
  const x = -0.6, z = -1.9, w = 16.6, d = 11.4, fz = z + d / 2;
  foot(g, q, x, z, w, d); g.part('q_saw', [x, T, z]);                       // the glazed faces are the steep ones, the slopes lie under steel sheets
  for (const hx of [-8.2, -3.6, -0.6, 2.35, 5.3]) g.at([x + hx + 1.5, T + 5.18, z], [0, 0, -Math.atan2(2.6, 3.0)], () => { for (let i = 0; i < 8; i++) { const c = STEEL[(i * 5 + Math.round(hx + 9)) % 3]; g.box(0, 0, -5.75 + (i + 0.5) * 11.5 / 8, 4.1, 0.07, 11.5 / 8 + 0.02, c, { b: 0 }); for (const k of [0.25, 0.75]) g.box(0, 0.06, -5.75 + (i + k) * 11.5 / 8, 4.1, 0.05, 0.07, sh(c, 0.85), { b: 0, nb: true }); } g.box(-1.98, 0.02, 0, 0.3, 0.14, 11.6, sh(STEEL[2], 1.1), { b: 0 }); });
  g.box(x, T, z, w + 0.2, 0.5, d + 0.2, concS, { b: 0.05 });
  band(g, x, z, w + 0.02, d + 0.02, T + 3.62, side, 0.2, 0.06);
  // gate: portal, tracks of the sliding leaves, dark hall behind, the hull on the line
  const px = 2.4, W = 5.6, H = 3.9;
  for (const s of [-1, 1]) g.box(px + s * (W / 2 + 0.4), T, fz + 0.5, 0.8, H + 0.1, 1.4, conc, { b: 0.06, t: [1, 0.9] });
  g.box(px, T + H, fz + 0.5, W + 1.7, 0.85, 1.4, conc, { b: 0.06 });
  g.keep(() => { for (const s of [-1, 1]) g.box(px + s * (W / 2 - 0.09), T, fz + 1.18, 0.18, H, 0.1, side, { b: 0.02 }); g.box(px, T + H - 0.14, fz + 1.18, W, 0.18, 0.1, side, { b: 0.02 }); });
  // the hall behind the open gate, painted in depth: seen from above it is mostly its lit floor, with the two lines of the assembly track running into the dark
  const F = [0x8d877a, 0x77726a, 0x5e5b55, 0x45443f, 0x31312f, 0x232425], E = [0, 0.62, 1.2, 1.72, 2.15, 2.5, H], at = (u, y) => [px + u * (W / 2) * (1 - y * 0.1), T + 0.01 + y, fz + 0.06];
  g.quad([px - W / 2, T + 0.01, fz + 0.05], [px + W / 2, T + 0.01, fz + 0.05], [px + W / 2, T + H, fz + 0.05], [px - W / 2, T + H, fz + 0.05], M(0x1d1f20, 0));
  F.forEach((c, i) => g.quad(at(-1, E[i]), at(1, E[i]), at(1, E[i + 1]), at(-1, E[i + 1]), glow(M(c, 6), 0.12 * (1 - i / 6))));
  for (const s of [-1, 1]) g.quad(...[[s * 0.5 - 0.022, 0], [s * 0.5 + 0.022, 0], [s * 0.5 + 0.018, 2.1], [s * 0.5 - 0.018, 2.1]].map(([u, y]) => { const p = at(u, y); p[2] += 0.015; return p; }), B.lineY);
  for (let i = 0; i < 13; i++) door.box(0, -0.3 - i * 0.3, 0, W - 0.1, 0.28, 0.08, i % 2 ? metal : sh(metal, 0.86), { b: 0.02 });   // the shutter, hung from its upper edge
  for (const s of [-1, 0, 1]) wallLamp(g, B, px + s * 2.4, T + H + 0.55, fz + 1.2, 0);
  const load = new G(); load.part('q_tank', [0, 0.05, 0], null, 1, { paint: false });                        // alive.js: shown while the works has an order
  dashes(g, px - 2.4, fz + 1.4, px - 2.4, 7.6, 0.12, B.lineY, 4, 0.7); dashes(g, px + 2.4, fz + 1.4, px + 2.4, 7.6, 0.12, B.lineY, 4, 0.7);
  for (const [u, s] of [[-7.2, 1], [-5.4, 0.9]]) { g.box(u, T, fz + 0.75, 1.5, 0.9, 1.4, metalD, { b: 0.04 }); pipeRun(g, [[u, T + 0.9, fz + 0.75], [u, T + 8.6 * s, fz + 0.75]], 0.42, B.alu, { n: 10 }); g.lathe([[0.62, 0.3], [0.62, 0.4], [0.1, 0.7]], metalD, { at: [u, T + 8.6 * s, fz + 0.75], n: 10 }); g.box(u, T + 4.6, fz + 0.35, 1.1, 0.12, 0.9, B.steelD, { b: 0 }); }
  for (const [u, v] of [[8.3, -5], [8.3, -2.6]]) { g.part('q_ac', [u + 0.55, T, v], [0, HP, 0], 1.05, { ao: 0.2 }); pipeRun(g, [[u, T + 1.2, v - 0.8], [u - 0.6, T + 1.2, v - 0.8], [u - 0.75, T + 2.6, v - 0.8]], 0.12, B.alu); }
  
  g.part('tyres', [-8.6, T, 6.4], null, 1.05); g.part('tyres', [-7.4, T, 6.8], [0, 1, 0], 0.95); g.part('crates', [7.6, T, 5.6], [0, HP, 0], 0.8); g.part('forklift', [-3.2, T, 6.2], [0, 1.2, 0]);
  flag(g, B, 9.3, T, 3.4, 5.4, side, { ry: 0.6, w: 2.1, h: 1.25, crest: true });
  return { nodes: [['hull', [0, 0, 0], g], ['door', [px, T + H, fz + 0.16], door], ['load', [px, T, fz + 2.6], load]], muzzle: [0, 3, 0], height: 9.2, bake: BAKE, mass: [[x, z, w, d, 6.4]], vents: [[-7.2, T + 9.2, fz + 0.75, 1], [-5.4, T + 8.3, fz + 0.75, 0.9]] };
};
