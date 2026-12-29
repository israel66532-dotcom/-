// Seven Fronts — models v2: Israeli base buildings (modern prefab / concrete, light plaster, team-colour trims).
import { G, M, C, mix, sh, S, glow, rng, fillet } from './models-core.js';
import { T, bpal, slab, stripe, dashes, wins, wall, block, gable, acUnit, vent, pipeRun, tank, hTank, dish, mast, lampPost, flood, tWalls, hesco, sandbags, crate, drum, pallet, container,
  camoNet, stairs, rail, flag, solar, radome, generator, jersey, bollards, canopy } from './models-bkit.js';

export const BLD = {};
const BAKE = { dust: { h: 0.7, a: 0.22, top: 0.03 } };
// plinth band + team stripe under the parapet
const bands = (B, h, o = {}) => [{ v0: 0, v1: o.pl ?? 0.42, m: o.plm || B.concD }, ...(o.stripe === false ? [] : [{ v0: h - 0.62, v1: h - 0.5, m: B.cladD }])];
const tintR = (R, m, a = 0.05) => sh(m, 1 + (R() - 0.5) * 2 * a);

// small static forklift
function forklift(g, B, x, y, z, ry, m) {
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, 0.2, -0.1, 0.9, 0.5, 1.3, m, { b: 0.05 });
    g.box(0, 0.7, -0.5, 0.86, 0.3, 0.5, B.steelD, { b: 0.04 });
    g.box(0, 0.7, 0.0, 0.5, 0.12, 0.4, B.black, { b: 0 });
    g.thin(() => { g.sym(() => { g.tube([0.4, 0.7, -0.7], [0.4, 1.78, -0.6], 0.03, B.steelD, { n: 4, caps: false }); g.tube([0.4, 0.7, 0.5], [0.4, 1.78, 0.32], 0.03, B.steelD, { n: 4, caps: false }); }); });
    g.box(0, 1.76, -0.14, 0.9, 0.05, 1.0, B.steelD);
    g.sym(() => { g.box(0.3, 0.1, 0.64, 0.07, 1.95, 0.1, B.steelD); g.box(0.22, 0.12, 1.15, 0.1, 0.04, 0.95, B.steel); });
    g.box(0, 0.16, 0.7, 0.84, 0.5, 0.05, B.steelD);
    g.sym(() => { g.tube([0.36, 0.22, 0.38], [0.5, 0.22, 0.38], 0.22, B.rubber, { n: 8 }); g.tube([0.36, 0.18, -0.52], [0.5, 0.18, -0.52], 0.18, B.rubber, { n: 8 }); });
  });
}
// stack of crates on a pallet
function stack(g, B, R, x, y, z, ry, o = {}) {
  return pallet(g, B, x, y, z, ry, { load: h0 => {
    const m = o.m || B.wood, n = o.n ?? 2;
    for (let i = 0; i < n; i++) crate(g, B, (R() - 0.5) * 0.06, h0 + i * 0.52, (R() - 0.5) * 0.06, 1.05 - i * 0.12, 0.5, 0.86 - i * 0.1, (R() - 0.5) * 0.2, tintR(R, m, 0.08));
    if (o.tarp) g.box(0, h0 + n * 0.52, 0, 1.0, 0.07, 0.8, o.tarp, { b: 0.03 });
  } });
}

// rotating search radar of the command post: parabolic-cylinder reflector with a feed horn on a boom (node pivot at its base)
export function hqRadar(B) {
  const rdr = new G();
  rdr.lathe([[0.22, 0], [0.22, 0.18], [0.12, 0.24], [0.12, 0.5]], B.steelD, { n: 8 });
  rdr.box(0, 0.42, -0.1, 0.56, 0.26, 0.4, B.cladD, { b: 0.04 });
  const RW = 2.6, rows = [], back = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6 - 0.5, c = u * u * 0.55, row = [], rb = [];
    for (let j = 0; j <= 3; j++) { const v = j / 3, zz = -0.16 - c + (v - 0.35) * (v - 0.35) * 0.55; row.push([u * RW, 0.56 + v * 0.84, zz]); rb.push([u * RW, 0.56 + v * 0.84, zz - 0.04]); }
    rows.push(row); back.push(rb);
  }
  rdr.surface(rows, B.white, { crease: 70, flip: true, cf: (i, j) => ((i + j) % 2 ? B.white : sh(B.white, 0.88)) });
  rdr.surface(back, B.steel, { crease: 70 });
  rdr.thin(() => {
    for (const s of [-1, 1]) { rdr.tube([s * 1.0, 0.62, -0.36], [0, 0.56, -0.2], 0.025, B.steelD, { n: 3, caps: false }); rdr.tube([s * 1.0, 1.36, -0.36], [0, 0.66, -0.26], 0.025, B.steelD, { n: 3, caps: false }); rdr.tube([s * 0.3, 0.6, -0.14], [s * 0.08, 0.5, 0.72], 0.022, B.steelD, { n: 3, caps: false }); }
    rdr.tube([-1.3, 1.42, -0.3], [1.3, 1.42, -0.3], 0.03, B.steelD, { n: 4 });
  });
  rdr.box(0, 0.44, 0.72, 0.5, 0.14, 0.12, B.steelD, { b: 0.02 });
  return rdr;
}

// ═════════════════════════════ HQ — command centre (12 x 12) ═════════════════════════════
BLD.hq = p => {
  const B = bpal(p), g = new G(), rdr = hqRadar(B), R = rng(101);
  const lit = (q = 0.16) => i => ({ lit: R() < q });
  slab(g, 12, 12, { top: B.slab, panel: 3 });
  // parking bays and the entrance path
  for (let i = 0; i < 4; i++) stripe(g, -5.3 + i * 1.25, 2.5, -5.3 + i * 1.25, 4.9, 0.07, B.lineW);
  stripe(g, -5.3, 2.5, -1.55, 2.5, 0.07, B.lineW);
  stripe(g, -1.6, 3.9, -1.6, 5.9, 1.5, sh(B.slabD, 0.92));
  // A — operations wing, two storeys
  const hA = 4.5, A = block(g, B, -2.3, -2.7, 6.0, 5.4, T, hA, B.plaster, { bands: bands(B, hA),
    F: [...wins(2, -2.2, -1.0, 0.85, 0.85, 0.95, lit()), ...wins(2, -2.2, -1.0, 3.0, 0.85, 0.95, lit()), ...wins(1, 2.0, 2.0, 3.0, 0.85, 0.95, lit())],
    L: [...wins(4, -2.0, 2.0, 0.85, 0.85, 0.95, lit()), ...wins(4, -2.0, 2.0, 3.0, 0.85, 0.95, lit())],
    B: [...wins(4, -2.1, 2.1, 0.85, 0.85, 0.95, lit(0.15)), ...wins(4, -2.1, 2.1, 3.0, 0.85, 0.95, lit(0.15))] });
  // T — command tower with a glazed top floor
  const hT = 6.4;
  block(g, B, 2.0, -3.2, 3.4, 3.8, T, hT, B.plaster, { bands: bands(B, hT),
    F: [{ c: 0, v: 4.35, w: 2.9, h: 1.25, t: 'glass', ny: 1 }, ...wins(2, -0.75, 0.75, 2.1, 0.8, 0.95, lit())],
    R: [{ c: 0, v: 4.35, w: 3.3, h: 1.25, t: 'glass', ny: 1 }], L: [{ c: -0.6, v: 4.35, w: 2.0, h: 1.25, t: 'glass', ny: 1 }],
    B: [{ c: 0, v: 4.35, w: 2.9, h: 1.25, t: 'glass', ny: 1 }, ...wins(2, -0.75, 0.75, 2.1, 0.8, 0.95, lit(0.1)), ...wins(2, -0.75, 0.75, 0.9, 0.8, 0.95, lit(0.1))] });
  g.box(2.0, T + 4.14, -3.2, 3.62, 0.12, 4.02, B.concL, { b: 0.03 });          // sun ledge under the glazing
  // C — annex carrying the search radar
  const hC = 3.3;
  block(g, B, 4.55, -3.9, 2.5, 3.0, T, hC, B.plaster, { bands: bands(B, hC),
    F: [{ c: 0.2, v: 0, w: 0.95, h: 1.9, t: 'door' }, { c: -0.75, v: 1.0, w: 0.6, h: 0.8, lit: true }], R: wins(2, -0.7, 0.7, 1.0, 0.8, 0.9, lit()), B: [{ c: 0, v: 0.5, w: 1.3, h: 1.1, t: 'vent' }] });
  g.lathe([[0.42, 0], [0.42, 0.3], [0.3, 0.38], [0.22, 0.42]], B.concD, { at: [4.3, T + hC - 0.35, -4.2], n: 8 });
  // E — entrance lobby with canopy and steps
  const hE = 2.8;
  block(g, B, -1.6, 0.9, 3.6, 1.8, T, hE, B.concL, { bands: [{ v0: 0, v1: 0.3, m: B.concD }], roof: { t: 'slab', over: 0.25, th: 0.16, m: B.concD },
    F: [{ c: 0, v: 0, w: 1.5, h: 2.0, t: 'door', dbl: true, glass: true, m: B.door }, { c: -1.2, v: 0.5, w: 0.7, h: 1.7, t: 'glass', nx: 1, ny: 2, lit: true }, { c: 1.2, v: 0.5, w: 0.7, h: 1.7, t: 'glass', nx: 1, ny: 2 }],
    L: [{ c: 0, v: 0.5, w: 1.1, h: 1.7, t: 'glass', nx: 1, ny: 2 }], R: [{ c: 0, v: 0.5, w: 1.1, h: 1.7, t: 'glass', nx: 1, ny: 2, lit: true }] });
  canopy(g, B, -1.6, T + 2.32, 1.8, 0, 2.6, 1.5, B.cladD, { h: 2.32 });
  g.keep(() => g.box(-1.6, T + 2.96, 1.82, 1.5, 0.34, 0.05, B.acc, { b: 0 }));
  g.box(-1.6, T, 2.2, 2.2, 0.08, 0.8, B.concD, { b: 0.02, nb: true });
  // roofs: plant, dishes, solar, access hut
  const yA = T + hA - 0.35, yT = T + hT - 0.35;
  acUnit(g, B, -4.3, yA, -4.2, 0.1); acUnit(g, B, -3.1, yA, -4.25, 0); acUnit(g, B, -4.2, yA, -0.9, Math.PI / 2, 0.9);
  vent(g, B, -2.4, yA, -1.0); vent(g, B, -1.7, yA, -1.0, 0.13, 0.34);
  dish(g, B, -0.4, yA, -4.4, 0.62, 2.5, 0.75); dish(g, B, -1.9, yA, -4.5, 0.42, 3.4, 0.7);
  solar(g, B, -2.6, yA, -2.2, 0, 3, 1, { pw: 0.8, pd: 1.3 });
  block(g, B, -0.3, -1.1, 1.4, 1.5, yA, 1.9, B.concL, { cb: 0.03, roof: { t: 'slab', over: 0.1, th: 0.08, m: B.concD }, L: [{ c: 0, v: 0, w: 0.8, h: 1.6, t: 'door' }] });
  pipeRun(g, [[-4.9, yA + 0.12, -3.4], [-4.9, yA + 0.12, -1.8], [-3.6, yA + 0.12, -1.8]], 0.06, B.alu);
  radome(g, B, 2.6, yT, -3.9, 0.78);
  mast(g, B, 1.2, yT, -2.2, 1.75, { w: 0.42, panels: 3, drum: true, whip: 0.55 });
  g.thin(() => g.tube([3.3, yT, -1.7], [3.36, yT + 1.5, -1.7], 0.022, B.iron, { n: 4, r2: 0.012 }));
  flood(g, B, 0.4, yT + 0.4, -1.3, 0, 0.6); flood(g, B, 3.6, T + hC + 0.1, -2.42, 0, 0.7);
  // forecourt: flag, guard post with boom gate, blast walls, lamps, sandbagged corner
  flag(g, B, 1.3, T, 2.9, 4.6, B.acc, { ry: 0.35, w: 1.25, h: 0.8, cf: (i, j) => (i === 1 || i === 2 ? B.white : B.acc) });
  block(g, B, 4.7, 4.3, 1.4, 1.4, T, 2.3, B.concL, { cb: 0.03, roof: { t: 'slab', over: 0.18, th: 0.1, m: B.concD }, bands: [{ v0: 0, v1: 0.9, m: B.concD }],
    F: [{ c: 0, v: 1.0, w: 0.9, h: 0.9 }], L: [{ c: 0.15, v: 1.0, w: 0.8, h: 0.9 }, ], B: [{ c: 0, v: 0, w: 0.7, h: 1.85, t: 'door' }] });
  g.box(3.85, T, 5.3, 0.18, 1.0, 0.18, B.steelD);
  g.at([3.85, T + 0.95, 5.3], [0, 0, 0.12], () => { for (let i = 0; i < 6; i++) g.box(-0.3 - i * 0.5, 0, 0, 0.5, 0.09, 0.07, i % 2 ? B.white : B.red, { b: 0 }); g.box(0.3, -0.03, 0, 0.36, 0.16, 0.16, B.steelD); });
  tWalls(g, B, -4.05, 5.55, 0, 4, { h: 2.3, seed: 5 });
  tWalls(g, B, 5.55, 0.9, Math.PI / 2, 4, { h: 2.3, seed: 6 });
  lampPost(g, B, -5.55, T, 2.0, 3.6, Math.PI / 2); lampPost(g, B, 0.2, T, 5.6, 3.6, Math.PI);
  sandbags(g, B, 2.4, T, 5.4, 0.0, 1.6, 3, { seed: 21 }); sandbags(g, B, 1.7, T, 4.8, Math.PI / 2, 1.1, 3, { seed: 22 });
  generator(g, B, 5.1, T, -1.5, 0, B.cladD);
  bollards(g, B, [[-0.5, 3.0], [-2.7, 3.0]]);
  // planters by the entrance
  for (const x of [-3.0, -0.2]) { g.box(x, T, 2.25, 0.5, 0.4, 0.5, B.concD, { b: 0.03, nb: true }); g.blob(x, T + 0.55, 2.25, 0.26, 0.24, 0.26, M(0x4d6a34, 7), { lv: 1 }); }
  return { nodes: [['hull', [0, 0, 0], g], ['radar', [4.3, 3.54, -4.2], rdr]], muzzle: [0, 3, 0], height: 8.2, bake: BAKE };
};

// ═════════════════════════════ FACTORY — vehicle assembly hall (12 x 10), doors at +Z ═════════════════════════════
BLD.factory = p => {
  const B = bpal(p), g = new G(), R = rng(202);
  slab(g, 12, 10, { top: B.slab, panel: 3 });
  // apron: hazard hatching in front of the doors, guide lines
  for (const cx of [-3.55, 0.55]) { for (let i = 0; i < 6; i++) stripe(g, cx - 1.4 + i * 0.56, 2.3, cx - 1.1 + i * 0.56, 2.75, 0.14, B.lineY); stripe(g, cx - 1.6, 2.9, cx - 1.6, 4.9, 0.07, B.lineY); stripe(g, cx + 1.6, 2.9, cx + 1.6, 4.9, 0.07, B.lineY); }
  // main hall: concrete base course, cladding above
  const hH = 3.9, hall = { x: -1.5, z: -1.2, w: 8.2, d: 6.8 };
  block(g, B, hall.x, hall.z, hall.w, hall.d, T, hH, B.clad, { bands: [{ v0: 0, v1: 1.0, m: B.conc }, { v0: hH - 0.3, v1: hH - 0.18, m: B.cladD }], roof: { t: 'flat', m: B.roof },
    F: [{ c: -2.05, v: 0, w: 3.2, h: 3.1, t: 'roll', m: B.shutter, rd: 0.2 }, { c: 2.05, v: 0, w: 3.2, h: 3.1, t: 'bay', depth: 2.6, floor: B.slabD }],
    L: [{ c: -1.6, v: 1.5, w: 1.6, h: 1.3, t: 'vent' }, { c: 1.6, v: 1.5, w: 1.6, h: 1.3, t: 'vent' }, { c: 0, v: 0, w: 0.9, h: 1.9, t: 'door' }],
    B: [...wins(4, -3.0, 3.0, 2.2, 1.1, 0.8, i => ({ lit: R() < 0.3 }))] });
  g.box(hall.x + 2.05, T + 3.1, 2.24, 3.3, 0.5, 0.1, B.cladD, { b: 0.02 });             // rolled-up door housing
  // sawtooth north-light roof: three bays, glazing toward -X
  const y0 = T + hH, tw = hall.w / 3;
  for (let i = 0; i < 3; i++) {
    const xa = hall.x - hall.w / 2 + i * tw, xb = xa + tw;
    g.profz([[xa, y0 - 0.01], [xb, y0 - 0.01], [xa + 0.12, y0 + 1.45]], hall.z - hall.d / 2, hall.z + hall.d / 2, B.metalRoof, { b: 0.03, c0: B.cladD, c1: B.cladD, cf: k => (k === 2 ? B.glassL : k === 1 ? tintR(R, B.metalRoof, 0.05) : null) });
    g.keep(() => { for (let k = 1; k < 5; k++) g.box(xa + 0.1, y0 + 0.1, hall.z - hall.d / 2 + k * hall.d / 5, 0.04, 1.2, 0.07, B.white, { b: 0 }); });
  }
  // exhaust stacks and roof ducting
  for (const [x, z, h] of [[-4.9, -4.1, 2.1], [-4.1, -4.1, 1.7]]) g.lathe([[0.2, 0], [0.2, h * 0.5], [0.27, h * 0.54], [0.27, h * 0.8], [0.2, h * 0.84], [0.2, h], [0.15, h], [0.15, h - 0.2], [0, h - 0.2]], B.steel, { at: [x, y0 - 0.3, z], n: 8, cs: [B.steel, B.steel, B.steelD, B.steelD, B.steel, B.iron, B.dark0, B.dark0] });
  pipeRun(g, [[-5.72, T + 0.3, 1.2], [-5.72, T + 2.9, 1.2], [-5.72, T + 2.9, -3.2], [-5.72, T + 3.6, -3.2]], 0.11, B.alu, { rad: 0.3 });
  // overhead crane beam through the open door
  g.box(0.55, T + 2.72, 2.4, 0.16, 0.26, 2.3, B.yellow, { b: 0.02 });
  g.thin(() => g.tube([0.55, T + 2.72, 3.2], [0.55, T + 2.0, 3.2], 0.02, B.iron, { n: 3, caps: false }));
  g.box(0.55, T + 1.82, 3.2, 0.14, 0.2, 0.12, B.yellow);
  // office / workshop annex
  const hN = 2.9;
  block(g, B, 4.1, -2.0, 3.0, 5.2, T, hN, B.plaster, { bands: bands(B, hN),
    F: [{ c: -0.6, v: 0, w: 0.95, h: 1.9, t: 'door' }, { c: 0.7, v: 0.9, w: 0.85, h: 0.95, lit: true }], R: wins(4, -1.9, 1.9, 0.9, 0.85, 0.95, i => ({ lit: R() < 0.3 })), B: wins(2, -0.7, 0.7, 0.9, 0.85, 0.95) });
  const yN = T + hN - 0.35;
  acUnit(g, B, 4.5, yN, -3.6, 0); acUnit(g, B, 4.6, yN, -2.2, Math.PI / 2, 0.9); vent(g, B, 3.5, yN, -0.4); tank(g, B, 4.7, yN, -0.5, 0.36, 0.8, B.white, { legs: 0.25 });
  canopy(g, B, 3.5, T + 2.15, 0.6, 0, 1.4, 0.9, B.cladD, { posts: false });
  // yard: parts and stores
  stack(g, B, R, -5.2, T, 3.6, 0.1, { n: 2 }); stack(g, B, R, -5.15, T, 4.6, -0.05, { n: 1, tarp: B.tarp });
  for (const [x, z] of [[2.9, 1.2], [3.5, 1.25], [3.2, 1.75]]) drum(g, B, x, T, z, tintR(R, B.mid, 0.1));
  drum(g, B, 3.9, T, 1.6, B.red); drum(g, B, 2.95, T, 2.4, B.steelD, { lying: true, ry: 0.5 });
  // spare road wheels and a track length
  for (let i = 0; i < 3; i++) g.lathe([[0.15, 0], [0.36, 0], [0.36, 0.2], [0.15, 0.2]], i === 1 ? B.mid : B.rubber, { at: [2.7 + (R() - 0.5) * 0.06, T + i * 0.2, 3.9 + (R() - 0.5) * 0.06], n: 9 });
  g.box(2.2, T, 4.3, 0.5, 0.07, 1.0, M(0x4b463f, 4), { r: [0, 0.3, 0] });
  hTank(g, B, 4.7, T, 3.9, 0, 0.5, 2.0, B.white, { band: B.acc });
  for (const [x, z, w, d] of [[4.7, 5.0 - 0.14, 1.7, 0.12], [4.7, 2.72, 1.7, 0.12], [3.82, 3.86, 0.12, 2.3], [5.58, 3.86, 0.12, 2.3]]) g.box(x, T, z, w, 0.3, d, B.concD, { nb: true });
  forklift(g, B, -1.3, T, 3.25, 0.6, B.yellow);
  lampPost(g, B, -5.7, T, 2.5, 3.8, Math.PI / 2); flood(g, B, -1.5, T + 3.6, 2.26, 0, 0.7, 1.2);
  g.keep(() => g.box(hall.x - 2.05, T + 3.35, 2.215, 1.2, 0.36, 0.03, B.acc, { b: 0 }));
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 6, bake: BAKE };
};

// ═════════════════════════════ BARRACKS (10 x 8) ═════════════════════════════
BLD.barracks = p => {
  const B = bpal(p), g = new G(), R = rng(303);
  slab(g, 10, 8, { top: B.slab, panel: 2.5 });
  stripe(g, 0, 1.6, 0, 3.95, 1.3, sh(B.slabD, 0.95));
  // dormitory hut with a pitched sheet-metal roof
  const hW = 2.45, hx = 0, hz = -1.5, w = 8.6, d = 3.8;
  block(g, B, hx, hz, w, d, T, hW, B.plaster, { bands: bands(B, hW, { stripe: false }), roof: { t: 'none' },
    F: [{ c: -2.7, v: 0, w: 0.95, h: 1.9, t: 'door' }, { c: 2.7, v: 0, w: 0.95, h: 1.9, t: 'door' }, ...wins(2, -1.0, 1.0, 0.95, 0.9, 0.9, i => ({ lit: i === 0 })), { c: -3.8, v: 0.95, w: 0.6, h: 0.9 }, { c: 3.8, v: 0.95, w: 0.6, h: 0.9, lit: true }],
    B: wins(6, -3.5, 3.5, 0.95, 0.9, 0.9, i => ({ lit: R() < 0.25 })), L: [{ c: 0, v: 0.95, w: 0.9, h: 0.9 }], R: [{ c: 0, v: 0.95, w: 0.9, h: 0.9 }] });
  gable(g, B, hx, hz, w, d, T + hW, { ax: 'x', rise: 1.15, over: 0.32, m: B.metalRoof, courses: 6, wall: B.plaster, var: 0.05, seed: 3 });
  g.keep(() => g.box(hx, T + hW - 0.32, hz + d / 2 + 0.012, w - 0.2, 0.12, 0.02, B.acc, { b: 0 }));
  // roof kit: solar water heater, vents
  g.at([-2.6, T + hW + 0.62, -0.55], [0.5, 0, 0], () => { g.box(0, 0, 0, 0.9, 0.06, 1.1, M(0x15253f, 3), { b: 0 }); g.box(0, -0.03, 0, 0.96, 0.03, 1.16, B.alu, { b: 0 }); });
  g.lathe([[0, -0.55], [0.2, -0.5], [0.22, 0.5], [0, 0.55]], B.white, { at: [-2.6, T + hW + 1.02, -1.05], ax: 'x', n: 8 });
  vent(g, B, 1.2, T + hW + 0.9, -1.2, 0.14, 0.36); vent(g, B, 2.6, T + hW + 0.9, -1.2, 0.14, 0.36);
  // porch: canopies, steps, air conditioners
  for (const x of [-2.7, 2.7]) { canopy(g, B, x, T + 2.12, 0.4, 0, 1.7, 1.0, B.cladD, { h: 2.12 }); g.box(x, T, 0.75, 1.3, 0.1, 0.7, B.concD, { b: 0.02, nb: true }); }
  acUnit(g, B, -1.0, T, -3.72, Math.PI, 0.8); acUnit(g, B, 1.6, T, -3.72, Math.PI, 0.8);
  // blast shelter: precast concrete box with a baffle wall
  block(g, B, 3.4, 2.7, 2.3, 1.7, T, 1.75, B.conc, { cb: 0.06, roof: { t: 'slab', over: 0.06, th: 0.14, m: B.concD }, bands: [{ v0: 1.2, v1: 1.36, m: B.concD }], L: [{ c: 0.25, v: 0, w: 0.8, h: 1.5, t: 'bay', depth: 0.9 }] });
  g.box(1.75, T, 2.45, 0.2, 1.6, 1.3, B.conc, { b: 0.03, nb: true });
  sandbags(g, B, 3.4, T + 1.9, 2.7, 0, 2.0, 1, { seed: 31 }); sandbags(g, B, 3.4, T + 1.9, 2.2, 0, 2.0, 1, { seed: 32 }); sandbags(g, B, 3.4, T + 1.9, 3.2, 0, 2.0, 1, { seed: 33 });
  // yard: flag, benches, pull-up bars, kit bags, lamp
  flag(g, B, -4.3, T, 3.2, 4.1, B.acc, { ry: 0.5, cf: (i, j) => (i === 1 || i === 2 ? B.white : B.acc) });
  g.box(-2.3, T + 0.62, 2.7, 1.5, 0.06, 0.7, B.wood, { b: 0 });
  for (const dz of [-0.6, 0.6]) g.box(-2.3, T + 0.36, 2.7 + dz, 1.5, 0.05, 0.26, B.wood, { b: 0 });
  g.thin(() => { for (const sx of [-0.6, 0.6]) { g.tube([-2.3 + sx, T, 2.1], [-2.3 + sx, T + 0.64, 2.7], 0.03, B.steelD, { n: 4, caps: false }); g.tube([-2.3 + sx, T, 3.3], [-2.3 + sx, T + 0.64, 2.7], 0.03, B.steelD, { n: 4, caps: false }); } });
  g.thin(() => { g.pipe([[-0.45, T, 3.3], [-0.45, T + 2.0, 3.3], [0.75, T + 2.0, 3.3], [0.75, T, 3.3]], 0.035, B.steelD, { n: 4, caps: false }); g.pipe([[0.75, T + 1.5, 3.3], [1.5, T + 1.5, 3.3], [1.5, T, 3.3]], 0.035, B.steelD, { n: 4, caps: false }); });
  for (const [x, z, a] of [[-3.6, 0.8, 0.3], [-3.2, 0.95, 1.2], [-3.5, 1.2, 2.0]]) g.at([x, T + 0.16, z], [0, a, 0], () => g.blob(0, 0, 0, 0.42, 0.18, 0.2, tintR(R, B.canvas, 0.1), { lv: 0, crease: 80 }));
  tWalls(g, B, -4.72, 0.5, Math.PI / 2, 3, { h: 2.2, seed: 9 });
  lampPost(g, B, 4.6, T, 0.9, 3.4, -Math.PI / 2);
  tank(g, B, 4.62, T, -1.5, 0.3, 1.5, B.white, { legs: 0.5, band: B.acc });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9, bake: BAKE };
};

// ═════════════════════════════ POWER STATION (8 x 8) ═════════════════════════════
BLD.power = p => {
  const B = bpal(p), g = new G(), R = rng(404);
  slab(g, 8, 8, { top: B.slab, panel: 2.6 });
  g.quad([1.0, T + 0.012, -3.8], [1.0, T + 0.012, 0.9], [3.85, T + 0.012, 0.9], [3.85, T + 0.012, -3.8], B.gravel);
  // generator hall
  const hH = 3.1;
  block(g, B, -1.5, -1.6, 4.6, 4.0, T, hH, B.clad, { bands: [{ v0: 0, v1: 0.9, m: B.conc }, { v0: hH - 0.3, v1: hH - 0.18, m: B.cladD }], roof: { t: 'slab', over: 0.15, th: 0.14, m: B.roof },
    F: [{ c: -0.9, v: 0, w: 1.9, h: 2.2, t: 'roll', m: B.shutter }, { c: 1.4, v: 0, w: 0.9, h: 1.9, t: 'door' }],
    L: [{ c: -0.9, v: 1.2, w: 1.4, h: 1.2, t: 'vent' }, { c: 0.9, v: 1.2, w: 1.4, h: 1.2, t: 'vent' }], B: [{ c: 0, v: 1.3, w: 2.6, h: 1.0, t: 'vent' }], R: [{ c: 0.8, v: 1.9, w: 1.2, h: 0.7, lit: true }] });
  const yR = T + hH + 0.14;
  // cooling fans on the roof, twin exhaust stacks with silencers and warning bands
  for (const z of [-0.6, -2.2]) { g.lathe([[0.66, 0], [0.66, 0.3], [0.58, 0.36], [0.5, 0.36], [0.5, 0.22], [0, 0.22]], B.alu, { at: [-0.4, yR, z], n: 12, cs: [B.alu, B.alu, B.alu, B.steelD, B.dark0] }); g.lathe([[0.12, 0], [0.12, 0.1], [0, 0.12]], B.steelD, { at: [-0.4, yR + 0.22, z], n: 6 }); g.keep(() => g.box(-0.4, yR + 0.3, z, 0.98, 0.025, 0.07, B.steelD, { b: 0, r: [0, z, 0] })); }
  for (const [x, hh] of [[-3.1, 2.4], [-2.2, 2.4]]) {
    g.lathe([[0.2, 0], [0.2, hh * 0.25], [0.3, hh * 0.29], [0.3, hh * 0.56], [0.2, hh * 0.6], [0.18, hh * 0.86], [0.18, hh], [0.13, hh], [0.13, hh - 0.25], [0, hh - 0.25]], B.steel,
      { at: [x, yR, -2.7], n: 9, cs: [B.steel, B.steel, B.steelD, B.steel, B.steel, B.red, B.iron, B.dark0, B.dark0] });
    g.keep(() => g.lathe([[0.184, hh * 0.9], [0.184, hh * 0.95]], B.white, { at: [x, yR, -2.7], n: 9 }));
  }
  g.lathe([[0.05, 0], [0.05, 0.08], [0, 0.1]], B.lampR, { at: [-2.65, yR + 2.2, -2.7], n: 5 });
  g.thin(() => g.tube([-3.1, yR + 2.0, -2.7], [-2.2, yR + 2.0, -2.7], 0.03, B.steelD, { n: 4, caps: false }));
  pipeRun(g, [[-3.6, yR + 0.1, -0.2], [-3.0, yR + 0.1, -0.2], [-3.0, yR + 0.1, -1.4], [-1.6, yR + 0.1, -1.4]], 0.08, B.alu);
  // transformers: finned tanks, conservators and porcelain bushings
  const bush = (x, y, z, lx, lz) => g.lathe([[0.05, 0], [0.11, 0.05], [0.05, 0.1], [0.1, 0.16], [0.05, 0.22], [0.09, 0.28], [0.045, 0.34], [0.03, 0.5], [0, 0.5]], M(0x8a5a3c, 2), { at: [x, y, z], ax: [lx, 1, lz], n: 6 });
  for (const z of [-2.75, -0.55]) {
    const x = 2.45, m = tintR(R, B.mid, 0.06);
    g.box(x, T, z, 1.7, 0.12, 1.5, B.concD, { b: 0.02, nb: true });
    g.box(x, T + 0.12, z, 1.15, 1.15, 1.0, m, { b: 0.05 });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.box(x + s * 0.7, T + 0.3, z - 0.36 + i * 0.18, 0.22, 0.85, 0.06, sh(m, 0.9), { b: 0 });
    g.lathe([[0, -0.45], [0.16, -0.42], [0.16, 0.42], [0, 0.45]], m, { at: [x, T + 1.55, z - 0.2], ax: 'x', n: 8 });
    g.box(x, T + 1.27, z - 0.2, 0.1, 0.14, 0.1, B.steelD);
    for (const dx of [-0.35, 0, 0.35]) bush(x + dx, T + 1.25, z + 0.28, dx * 0.5, 0.25);
    g.keep(() => g.box(x, T + 0.75, z + 0.508, 0.3, 0.2, 0.012, B.yellow, { b: 0 }));
  }
  // gantry with insulator strings and conductors, outgoing line pole
  const gy = T + 3.7;
  for (const z of [-3.5, 0.5]) { g.sym; g.thin(() => { g.tube([1.5, T, z], [1.6, gy, z], 0.06, B.steel, { n: 5, caps: false }); g.tube([3.4, T, z], [3.3, gy, z], 0.06, B.steel, { n: 5, caps: false }); g.tube([1.5, T + 1.2, z], [3.3, gy - 0.3, z], 0.03, B.steel, { n: 3, caps: false }); g.tube([3.4, T + 1.2, z], [1.6, gy - 0.3, z], 0.03, B.steel, { n: 3, caps: false }); }); g.box(2.45, gy, z, 2.2, 0.12, 0.14, B.steel, { b: 0 }); }
  g.thin(() => {
    for (const dx of [-0.6, 0, 0.6]) {
      g.tube([2.45 + dx, gy + 0.02, -3.5], [2.45 + dx, gy + 0.02, 0.5], 0.016, B.iron, { n: 3, caps: false });
      for (const z of [-2.47, -0.27]) g.tube([2.45 + dx, gy, z], [2.45 + dx * 0.58 + (dx * 0.5) * 0.25, T + 1.75, z + 0.06], 0.014, B.iron, { n: 3, caps: false });
      g.tube([2.45 + dx, gy + 0.02, 0.5], [3.2 + dx * 0.5, T + 4.35, 3.4], 0.016, B.iron, { n: 3, caps: false });
    }
  });
  for (const dx of [-0.6, 0, 0.6]) for (const z of [-3.5, 0.5]) g.lathe([[0.03, 0], [0.08, 0.04], [0.03, 0.08], [0.08, 0.12], [0.03, 0.16]], M(0x8a5a3c, 2), { at: [2.45 + dx, gy - 0.18, z], n: 5 });
  g.tube([3.2, T, 3.4], [3.2, T + 4.6, 3.4], 0.09, B.woodD, { n: 6, r2: 0.07 });
  g.box(3.2, T + 4.25, 3.4, 1.1, 0.1, 0.1, B.woodD, { b: 0 });
  for (const dx of [-0.3, 0, 0.3]) g.lathe([[0.03, 0], [0.07, 0.04], [0.03, 0.09]], M(0x8a5a3c, 2), { at: [3.2 + dx, T + 4.35, 3.4], n: 5 });
  // yard fence posts with warning rails
  rail(g, B, [[1.0, T, 0.95], [3.85, T, 0.95]], 1.0, B.yellow);
  // fuel tank in a bund, control cabinets with status lamps, cable run
  hTank(g, B, -2.3, T, 2.6, Math.PI / 2, 0.55, 2.5, B.white, { band: B.acc });
  for (const [x, z, w, d] of [[-2.3, 3.5, 3.2, 0.12], [-2.3, 1.7, 3.2, 0.12], [-3.85, 2.6, 0.12, 1.9], [-0.75, 2.6, 0.12, 1.9]]) g.box(x, T, z, w, 0.32, d, B.concD, { nb: true });
  for (let i = 0; i < 3; i++) { const x = 0.25 + i * 0.0, z = 1.0 + i * 0.62; g.box(1.3, T, z, 0.42, 1.25, 0.54, tintR(R, B.cladL, 0.04), { b: 0.02, nb: true }); g.keep(() => g.box(1.3, T + 1.0, z + 0.272, 0.06, 0.06, 0.01, i === 1 ? B.lampA : B.lampG, { b: 0 })); }
  pipeRun(g, [[0.9, T + 0.07, 0.45], [0.9, T + 0.07, 1.4], [1.1, T + 0.07, 1.4]], 0.05, B.iron);
  drum(g, B, -0.2, T, 3.3, B.red); drum(g, B, 0.45, T, 3.45, B.steelD);
  lampPost(g, B, -3.75, T, 0.8, 3.4, Math.PI / 2);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 5.8, bake: BAKE };
};

// ═════════════════════════════ SUPPLY DEPOT (10 x 10) ═════════════════════════════
BLD.supply = p => {
  const B = bpal(p), g = new G(), R = rng(505);
  slab(g, 10, 10, { top: B.asphalt, panel: 3.3, gap: 0, var: 0.04, side: B.concD });
  for (const [a, b, c, d] of [[-4.86, -4.86, 4.86, -4.86], [4.86, -4.86, 4.86, 4.86], [4.86, 4.86, -4.86, 4.86], [-4.86, 4.86, -4.86, -4.86]]) stripe(g, a, b, c, d, 0.1, B.lineY);
  for (let i = 0; i < 3; i++) stripe(g, -4.4 + i * 1.5, 1.2, -4.4 + i * 1.5, 4.4, 0.07, B.lineW);
  // open-sided store: steel posts, clad rear wall, shallow pitched roof
  const sx = -1.6, sz = -1.95, sw = 6.2, sd = 4.9, sh0 = 2.7;
  g.sym; for (const x of [sx - sw / 2 + 0.1, sx, sx + sw / 2 - 0.1]) for (const z of [sz - sd / 2 + 0.1, sz + sd / 2 - 0.1]) { g.box(x, T, z, 0.16, sh0, 0.16, B.steelD, { b: 0, nb: true }); g.box(x, T, z, 0.3, 0.08, 0.3, B.concD, { nb: true }); }
  wall(g, B, sx + sw / 2 - 0.1, sz - sd / 2 + 0.06, -1, 0, sw - 0.2, T, sh0, B.clad, null, { bands: [{ v0: 0, v1: 0.6, m: B.conc }] });
  wall(g, B, sx - sw / 2 + 0.1, sz - sd / 2 + 0.07, 1, 0, sw - 0.2, T, sh0, B.cladD, null);
  gable(g, B, sx, sz, sw, sd, T + sh0, { ax: 'x', rise: 0.72, over: 0.3, m: B.metalRoof, courses: 5, seed: 7, th: 0.07 });
  g.thin(() => { for (const x of [sx - sw / 2 + 0.1, sx + sw / 2 - 0.1]) { g.tube([x, T + sh0, sz - sd / 2 + 0.1], [x, T + sh0 + 0.62, sz], 0.035, B.steelD, { n: 3, caps: false }); g.tube([x, T + sh0, sz + sd / 2 - 0.1], [x, T + sh0 + 0.62, sz], 0.035, B.steelD, { n: 3, caps: false }); g.tube([x, T + sh0, sz - sd / 2 + 0.1], [x, T + sh0, sz + sd / 2 - 0.1], 0.035, B.steelD, { n: 3, caps: false }); } });
  // stores under the roof
  stack(g, B, R, -4.0, T, -3.6, 0, { n: 3 }); stack(g, B, R, -2.7, T, -3.6, 0.04, { n: 2, tarp: B.tarp }); stack(g, B, R, -1.4, T, -3.55, -0.03, { n: 3, m: B.cladD }); stack(g, B, R, -0.1, T, -3.6, 0, { n: 2 });
  stack(g, B, R, -4.0, T, -2.2, 0.02, { n: 2, m: B.cladD }); stack(g, B, R, -2.7, T, -2.15, 0, { n: 1 });
  for (let i = 0; i < 6; i++) drum(g, B, -0.9 + (i % 3) * 0.62, T, -1.5 + Math.floor(i / 3) * 0.62, i === 4 ? B.red : tintR(R, B.mid, 0.12));
  g.box(-3.6, T, -0.5, 1.9, 0.95, 1.1, B.tarp, { b: 0.12, nb: true, t: [0.9, 0.86] });
  g.keep(() => { for (const dx of [-0.5, 0.5]) g.box(-3.6 + dx, T, -0.5, 0.06, 0.97, 1.13, B.black, { b: 0, nb: true }); });
  // containers: two on the ground, one in the team colour on top
  container(g, B, 3.8, T, -2.55, 0, tintR(R, B.cladD, 0.05), { seed: 1 });
  container(g, B, 3.74, T + 2.0, -2.5, 0.035, M(0x8a4a2c, 0), { seed: 2 });
  // fuel point: horizontal tank in a bund, jerrycans, bollards
  hTank(g, B, 3.3, T, 3.3, Math.PI / 2, 0.52, 2.3, B.white, { band: B.acc });
  for (const [x, z, w, d] of [[3.3, 4.2, 3.0, 0.12], [3.3, 2.4, 3.0, 0.12], [1.85, 3.3, 0.12, 1.9], [4.75, 3.3, 0.12, 1.9]]) g.box(x, T, z, w, 0.3, d, B.concD, { nb: true });
  bollards(g, B, [[1.5, 2.2], [1.5, 4.4]]);
  for (let i = 0; i < 5; i++) g.box(1.0 + i * 0.2, T, 0.55, 0.15, 0.36, 0.28, i % 2 ? B.mid : B.deep, { b: 0.03, nb: true });
  // open stacks under a camouflage net, forklift at work
  stack(g, B, R, -3.7, T, 2.2, 0.1, { n: 2 }); stack(g, B, R, -2.3, T, 2.3, -0.08, { n: 2, tarp: B.canvas }); stack(g, B, R, -3.6, T, 3.6, 0, { n: 1, m: B.cladD });
  camoNet(g, B, [[-4.6, 1.3], [-1.5, 1.3], [-1.5, 4.4], [-4.6, 4.4]], T, 2.3, { seed: 14, sag: 0.4 });
  forklift(g, B, -0.2, T, 2.7, -1.2, B.yellow);
  pallet(g, B, -0.9, T, 4.1, 0.4);
  lampPost(g, B, 4.7, T, 0.6, 3.4, -Math.PI / 2);
  g.keep(() => g.box(sx, T + sh0 - 0.2, sz + sd / 2 + 0.02, 1.6, 0.3, 0.03, B.acc, { b: 0 }));
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 3.6, bake: BAKE };
};

// ═════════════════════════════ IRON DOME battery (6 x 6): launcher turret + control shelter ═════════════════════════════
BLD.irondome = p => {
  const B = bpal(p), g = new G(), t = new G(), R = rng(606);
  slab(g, 6, 6, { top: B.slab, panel: 3 });
  // launcher base: skid frame with outriggers
  const px = -0.9, pz = 0.3;
  g.box(px, T + 0.12, pz, 1.5, 0.3, 2.3, B.mid, { b: 0.04 });
  g.sym; for (const [sx, szz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.box(px + sx * 1.0, T + 0.2, pz + szz * 1.0, 0.7, 0.12, 0.14, B.deep, { r: [0, sx * szz * 0.5, 0] }); g.tube([px + sx * 1.25, T, pz + szz * 1.15], [px + sx * 1.25, T + 0.3, pz + szz * 1.15], 0.05, B.steel, { n: 5 }); g.lathe([[0.16, 0], [0.16, 0.04], [0, 0.04]], B.steelD, { at: [px + sx * 1.25, T, pz + szz * 1.15], n: 6 }); }
  g.lathe([[0.62, 0], [0.62, 0.2], [0.52, 0.26]], B.deep, { at: [px, T + 0.42, pz], n: 12 });
  g.box(px + 0.5, T + 0.42, pz - 0.85, 0.4, 0.4, 0.4, B.cladL, { b: 0.03, nb: true });
  // control shelter on a trailer with a flat-panel antenna, generator, cables
  g.at([1.75, T, -1.5], [0, -0.12, 0], () => {
    g.box(0, 0.42, 0, 1.5, 0.14, 2.3, B.deep, { b: 0.02 });
    g.sym(() => { g.tube([0.62, 0.3, -0.5], [0.8, 0.3, -0.5], 0.3, B.rubber, { n: 9 }); g.tube([0.74, 0.3, -0.5], [0.81, 0.3, -0.5], 0.14, B.mid, { n: 6 }); });
    g.tube([0, 0.44, 1.15], [0, 0.34, 1.75], 0.05, B.deep, { n: 4 }); g.tube([0, 0, 1.6], [0, 0.4, 1.6], 0.04, B.steel, { n: 4 });
    block(g, B, 0, 0, 1.46, 2.1, 0.56, 1.45, B.clad, { cb: 0.05, roof: { t: 'slab', over: 0.02, th: 0.06, m: B.cladD }, F: [{ c: 0, v: 0.15, w: 0.62, h: 1.2, t: 'door', m: B.cladD }], R: [{ c: 0.4, v: 0.7, w: 0.5, h: 0.4, t: 'vent' }], L: [{ c: -0.3, v: 0.75, w: 0.5, h: 0.35, lit: true }] });
    acUnit(g, B, 0, 2.07, -0.55, 0, 0.7);
    g.tube([0.4, 2.07, 0.55], [0.4, 2.75, 0.55], 0.05, B.steelD, { n: 5 });
    g.at([0.4, 2.75, 0.55], [-0.25, 0.5, 0], () => { g.box(0, 0, 0, 0.95, 0.7, 0.1, B.white, { b: 0.025 }); g.box(0, 0.06, -0.08, 0.6, 0.5, 0.08, B.steelD); });
    g.thin(() => g.tube([-0.55, 2.07, 0.8], [-0.6, 3.3, 0.8], 0.02, B.iron, { n: 4, r2: 0.011 }));
  });
  generator(g, B, 2.2, T, 1.35, 0.3, B.cladD);
  g.thin(() => { g.pipe(fillet([[1.6, T + 0.03, 0.9], [0.9, T + 0.03, 0.8], [0.3, T + 0.03, 0.4], [-0.3, T + 0.03, 0.2]], 0.3, 3), 0.035, B.black, { n: 4 }); g.pipe(fillet([[1.5, T + 0.03, -0.5], [0.6, T + 0.03, -0.3], [-0.1, T + 0.03, 0.0]], 0.3, 3), 0.03, B.black, { n: 4 }); });
  // revetment: gabions at the back and left, sandbags by the gap
  hesco(g, B, -0.75, -2.45, 0, 4, { h: 1.25, seed: 2 });
  hesco(g, B, -2.45, 0.15, Math.PI / 2, 3, { h: 1.25, seed: 3 });
  sandbags(g, B, -2.3, T, 2.3, 0.5, 1.5, 3, { seed: 41 });
  crate(g, B, 0.9, T, 2.35, 1.3, 0.4, 0.5, 0.2, B.mid); crate(g, B, 0.95, T + 0.4, 2.35, 1.3, 0.4, 0.5, 0.25, B.deep);
  stripe(g, -2.9, 2.93, 2.9, 2.93, 0.08, B.lineY);
  // ── launcher: tilted 20-cell box on a yoke ──
  t.lathe([[0.5, 0], [0.5, 0.1], [0.4, 0.14]], B.mid, { n: 12 });
  t.sym(() => { t.prof([[-0.5, 0.1], [0.5, 0.1], [0.2, 1.15], [-0.1, 1.15]], 0.52, 0.64, B.mid, { b: 0.02 }); t.lathe([[0.12, 0], [0.12, 0.06], [0, 0.06]], B.steelD, { at: [0.64, 1.0, 0.05], ax: 'x', n: 7 }); });
  t.tube([0, 0.2, 0.5], [0, 0.9, 0.95], 0.07, B.steelD, { n: 6 }); t.tube([0, 0.9, 0.95], [0, 1.25, 1.18], 0.04, B.chrome, { n: 5, caps: false });
  const el = 0.96;
  t.at([0, 1.0, 0.05], [-el, 0, 0], () => {
    const m = tintR(R, B.main, 0.03);
    t.box(0, -0.62, 0.1, 1.5, 1.24, 2.5, m, { b: 0.05 });
    t.box(0, -0.66, 0.1, 1.56, 0.08, 2.56, B.deep, { b: 0.02 }); t.box(0, 0.58, 0.1, 1.56, 0.08, 2.56, B.deep, { b: 0.02 });
    for (const zz of [-0.5, 0.7]) t.box(0, -0.62, zz, 1.54, 1.24, 0.1, B.deep, { b: 0 });
    // cell lids on the front face, blast vents at the rear
    t.at([0, -0.54, 1.352], () => t.keep(() => t.cells(0, 0, 0, 1.36, 1.08, 4, 5, M(0x9a9c8c, 0), { gap: 0.16, cf: (i, j) => ((i * 3 + j * 5) % 7 === 0 ? M(0x2a2c2a, 0) : M(0x9a9c8c, 0)) })));
    t.at([0, -0.54, -1.152], [0, Math.PI, 0], () => t.cells(0, 0, 0, 1.36, 1.08, 4, 5, B.dark0, { gap: 0.22 }));
    t.keep(() => t.box(0.762, -0.2, 0.1, 0.012, 0.3, 0.9, B.acc, { b: 0 }));
  });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [-0.9, 0.8999999999999999, 0.3], t]], muzzle: [0, 2.1120232560346617, 0.6795494219276101], height: 3.6, bake: BAKE };
};
