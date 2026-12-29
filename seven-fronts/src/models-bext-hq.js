// Seven Fronts — the command building (20 x 20). One stepped concrete mass: a two-storey staff block, a set-back third storey with a glazed
// observation cab, a gate wing with a ramp towards the front, and a tall lattice mast with a turning dish. Bodies, mast, dish and roof plant are
// library parts (credits in public/CREDITS.txt); this file places them and adds the structure between them.
import { G, M, mix, sh, rng } from './models-core.js';
import { T, bpal, slab, stripe, flag, rail, pipeRun, vent, bollards, jersey } from './models-bkit.js';
import { sideMat } from './models-bext-paint.js';
import { band, fin, wallLamp, roofRail } from './models-bext-hqkit.js';
import { BX } from './models-bext.js';

const HP = Math.PI / 2;

BX.hq = p => {
  const B = bpal(p), g = new G(), rdr = new G(), R = rng(101), side = sideMat(p);
  let RP;
  const conc = M(0xb3afa2, 2), concS = sh(conc, 0.82), metal = M(0x6f7779, 0), metalD = M(0x4a5254, 0);
  slab(g, 20, 20, { top: B.slab, panel: 3.4, var: 0.06, stain: 0.34 });
  const K = 20 / 21; g.at([0, T * (1 - K), 0], null, () => {                                                 // laid out on a 21 x 21 plan

  // ── staff block: two storeys, x -8.9..5.7, z -8.3..1.3 ──
  const mx = -1.6, mz = -3.5, mw = 14.6, md = 9.6, mh = 5.8, top = T + mh, fz = mz + md / 2 - 0.16, rx = mx + mw / 2 - 0.16;
  g.part('q_main', [mx, T, mz]);
  g.box(mx, T, mz, mw + 0.46, 0.42, md + 0.46, concS, { b: 0.06, t: 0.985 });                                // plinth
  band(g, mx, mz, mw - 0.02, md - 0.02, top - 0.4, side);
  const wA = -3.0, wB = 2.55, wC = -5.55, wD = -1.65;                                                        // window bands of the source: x on the front, z on the right
  for (const x of [wA - 0.42, wB + 0.42, 5.3]) fin(g, x, fz, 0, T, mh - 0.62, conc);
  for (const z of [0.95, wD + 0.42, wC - 0.42, -8.0]) fin(g, rx, z, HP, T, mh - 0.62, conc);
  const shade = (y, y1) => {                                                                                // sun blades over the bands, sills, posts between the panes
    g.box((wA + wB) / 2, y1 + 0.12, fz + 0.16, wB - wA + 0.3, 0.1, 0.62, conc, { b: 0.02 }); g.box((wA + wB) / 2, y - 0.12, fz + 0.1, wB - wA + 0.3, 0.1, 0.3, conc, { b: 0.02 });
    g.box(rx + 0.16, y1 + 0.12, (wC + wD) / 2, 0.62, 0.1, wD - wC + 0.3, conc, { b: 0.02 }); g.box(rx + 0.1, y - 0.12, (wC + wD) / 2, 0.3, 0.1, wD - wC + 0.3, conc, { b: 0.02 });
    for (let i = 1; i < 6; i++) g.box(wA + (wB - wA) * i / 6, y, fz - 0.06, 0.09, y1 - y, 0.12, metalD, { b: 0 });
    for (let i = 1; i < 4; i++) g.box(rx - 0.06, y, wC + (wD - wC) * i / 4, 0.12, y1 - y, 0.09, metalD, { b: 0 });
  };
  const wy = v => T + (v + 4.4) / 8.71 * mh; shade(wy(-3.35), wy(-1.45)); shade(wy(0.95), wy(2.85));
  roofRail(g, B, mx, mz, mw, md, top, 0.16);
  for (let i = 0; i < 4; i++) g.box(-7.2 + i * 3.6, top - 0.36, mz, 0.05, 0.04, md - 1.0, M(0x34332f, 6), { b: 0, nb: true });   // lapped roof sheets

  for (let i = 0; i < 6; i++) g.box(mx, top - 0.36, -7.4 + i * 1.6, mw - 1.0, 0.03, 0.05, M(0x3d3c38, 6), { b: 0, nb: true });
  const dirt = M(0x55514a, 6);                                                                               // drained gravel strip along the foot
  g.box(mx, T - 0.1, mz, mw + 1.5, 0.115, md + 1.5, dirt, { b: 0, nb: true });
  const jt = sh(conc, 0.5), jy = T + mh * 0.5;                                                                // construction joints of the shuttering
  g.box(mx, jy, mz, mw - 0.42, 0.06, md - 0.42, jt, { b: 0, nb: true });

  for (const x of [-7.6, -5.9, 4.15]) g.box(x, T + 0.5, mz, 0.05, mh - 1.0, md - 0.42, jt, { b: 0, nb: true });
  g.at([4.15, T + 3.55, fz + 0.03], () => { g.box(0, 0, 0, 1.0, 1.15, 0.1, metalD, { b: 0.02 }); for (let i = 0; i < 6; i++) g.box(0, 0.1 + i * 0.17, 0.06, 0.86, 0.05, 0.07, metal, { b: 0 }); });   // louvre

  // ── third storey, set back, with the glazed cab on it ──
  const ux = -3.6, uz = -4.9, uh = 2.6, ut = top - 0.25 + uh;
  g.part('q_post', [ux, top - 0.25, uz], null, [0.9, uh / 3.4, 1.0]);
  band(g, ux, uz, 9 * 0.9 - 0.03, 5.8 - 0.03, ut - 0.32, side, 0.16, 0.05);
  g.box(ux + 1.6, ut - 0.15, uz + 0.2, 3.5, 0.45, 3.5, conc, { b: 0.05 });
  g.part('q_cab', [ux + 1.6, ut + 0.25, uz + 0.2], null, [0.9, 0.86, 0.9]);
  g.thin(() => { const x = ux + 4.05, z = uz - 1.9; for (const q of [-0.24, 0.24]) g.tube([x, top - 0.2, z + q], [x, ut + 0.7, z + q], 0.035, B.steel, { n: 4 }); for (let i = 0; i < 9; i++) g.tube([x, top + i * 0.32, z - 0.24], [x, top + i * 0.32, z + 0.24], 0.022, B.steel, { n: 4, caps: false }); });
  const ct = ut + 0.25 + 2.15;
  g.keep(() => g.box(ux + 1.6, ct - 0.16, uz + 0.2, 3.84, 0.1, 3.84, side, { b: 0 }));
  g.box(ux + 1.6, ct, uz + 0.2, 1.1, 0.3, 1.1, metal, { b: 0.04 }); g.part('ac', [ux + 0.7, ct, uz - 0.7], null, 0.8);
  g.thin(() => { for (const [x, z, h] of [[ux + 0.3, uz + 1.6, 1.9], [ux + 2.9, uz + 1.6, 1.4], [ux + 2.9, uz - 1.1, 2.4]]) g.tube([x, ct - 0.05, z], [x, ct + h, z], 0.035, B.steel, { n: 4, r2: 0.012 }); });
  g.part('dish_r', [ux - 2.9, ut - 0.2, uz + 1.6], [0, 0.6, 0], 1.25); g.part('q_ac', [ux - 2.6, ut - 0.25, uz - 1.0], null, 0.75, { ao: 0.15 });

  // ── gate wing in front of the left half: a deep portal, a roller door, a ramp ──
  const wx = -4.3, wz = 4.0, ww = 9.0, wd = 6.6, wt = T + 3.7;
  g.part('q_post', [wx, T, wz], null, [ww / 9, 3.7 / 3.4, wd / 5.8]);
  band(g, wx, wz, ww - 0.03, wd - 0.03, wt - 0.36, side, 0.18, 0.05);
  g.box(wx, T - 0.1, wz, ww + 1.3, 0.115, wd + 1.3, dirt, { b: 0, nb: true });
  const px = wx - 0.6, pz = wz + wd / 2, F = 0.34;                                                          // portal: two cheeks, a lintel, a floor one step up
  for (const s of [-1, 1]) g.box(px + s * 2.6, T, pz + 0.45, 0.85, 3.6, 1.5, conc, { b: 0.06, t: [1, 0.9] });
  g.box(px, T + 3.2, pz + 0.45, 6.05, 0.95, 1.5, conc, { b: 0.07 });
  g.box(px, T, pz + 0.45, 4.4, F, 1.5, concS, { b: 0.03 });
  g.keep(() => { for (const s of [-1, 1]) g.box(px + s * 2.09, T + F, pz + 1.17, 0.17, 2.86, 0.1, side, { b: 0.02 }); g.box(px, T + 3.1, pz + 1.17, 4.35, 0.17, 0.1, side, { b: 0.02 }); });
  g.quad([px - 2.2, T + 0.01, pz + 0.06], [px + 2.2, T + 0.01, pz + 0.06], [px + 2.2, T + 3.3, pz + 0.06], [px - 2.2, T + 3.3, pz + 0.06], B.dark0);
  for (let i = 0; i < 9; i++) g.box(px, T + 1.1 + i * 0.24, pz + 0.12, 4.3, 0.21, 0.08, i % 2 ? metal : sh(metal, 0.88), { b: 0.02 });   // roller door, half raised
  for (const s of [-1, 0, 1]) wallLamp(g, B, px + s * 2.45, T + 3.72, pz + 1.18, 0);
  const r0 = pz + 1.18, r1 = 10.45;
  g.prof([[r0, T - 0.02], [r1, T - 0.02], [r1, T + 0.03], [r0, T + F]], px - 2.05, px + 2.05, B.concD, { b: 0 });                          // ramp with raised kerbs
  for (const s of [-1, 1]) g.prof([[r0, T], [r1, T], [r1, T + 0.2], [r0, T + F + 0.2]], px + s * 2.2 - 0.14, px + s * 2.2 + 0.14, conc, { b: 0.03 });
  g.keep(() => { for (let i = 0; i < 6; i++) { const u = i / 6, z = r0 + (r1 - r0) * (u + 0.05), y = T + F + (0.03 - F) * (u + 0.05) + 0.012; g.box(px, y, z, 3.6, 0.012, 0.09, sh(B.concD, 0.6), { b: 0 }); } });
  bollards(g, B, [[px - 2.75, pz + 1.7], [px + 2.75, pz + 1.7]]);

  // ── entrance for people: steps, canopy, lit door ──
  const ex = 2.9, ez = mz + md / 2;
  g.box(ex, T, ez + 0.95, 3.0, 0.18, 2.0, concS, { b: 0.03 }); g.box(ex, T + 0.18, ez + 0.7, 2.5, 0.18, 1.5, conc, { b: 0.03 });
  g.box(ex, T + 2.65, ez + 0.85, 3.4, 0.22, 1.9, conc, { b: 0.05 }); g.keep(() => g.box(ex, T + 2.69, ez + 1.83, 3.44, 0.14, 0.06, side, { b: 0 }));
  g.thin(() => { for (const s of [-1, 1]) g.tube([ex + s * 1.45, T, ez + 1.6], [ex + s * 1.45, T + 2.65, ez + 1.6], 0.08, B.steel, { n: 6 }); });
  g.box(ex, T + 0.36, ez + 0.1, 1.9, 2.2, 0.2, metalD, { b: 0.03 }); g.keep(() => { g.box(ex, T + 0.4, ez + 0.21, 0.05, 2.1, 0.01, B.dark0, { b: 0 }); g.box(ex, T + 1.5, ez + 0.21, 1.4, 0.8, 0.01, B.lit, { b: 0 }); });

  // ── roof plant, pipes, hatch, cables ──
  for (const z of [-6.6, -4.4]) g.part('q_ac', [3.3, top - 0.3, z], [0, 0, 0], 1.15, { ao: 0.15 });
  pipeRun(g, [[4.4, top - 0.1, -6.6], [5.0, top - 0.1, -6.6], [5.0, top - 0.1, -1.2], [4.3, top - 0.1, -1.2]], 0.1, B.alu); pipeRun(g, [[2.0, top - 0.1, -4.4], [1.2, top - 0.1, -4.4]], 0.14, B.alu, { n: 8 });
  g.box(3.5, top - 0.35, -0.9, 1.7, 0.75, 1.2, metal, { b: 0.04 }); for (let i = 0; i < 5; i++) g.box(3.5, top - 0.2 + i * 0.12, -0.29, 1.4, 0.05, 0.05, metalD, { b: 0 });
  for (const [x, z] of [[-7.4, -0.4], [-0.4, -0.6], [0.7, -0.6]]) vent(g, B, x, top - 0.3, z, 0.22, 0.7);
  g.part('q_ac', [wx - 2.8, wt - 0.25, wz - 1.0], [0, HP, 0], 0.95, { ao: 0.15 }); vent(g, B, wx + 1.6, wt - 0.25, wz - 1.6, 0.24, 0.65); vent(g, B, wx + 2.9, wt - 0.25, wz - 1.6, 0.24, 0.65);
  g.box(wx + 1.9, wt - 0.25, wz + 0.7, 2.6, 0.35, 1.5, conc, { b: 0.03 }); g.box(wx + 1.9, wt + 0.1, wz + 0.7, 2.4, 0.06, 1.3, B.glassL, { b: 0.02 }); for (const s of [-0.6, 0, 0.6]) g.box(wx + 1.9 + s, wt + 0.12, wz + 0.7, 0.06, 0.08, 1.3, metalD, { b: 0 });   // skylight
  const wl = mx + mw / 2 + 0.02;                                                                             // right wall: exhaust duct with its fan box, cable tray
  pipeRun(g, [[wl + 0.22, T + 0.9, -0.15], [wl + 0.22, top + 0.5, -0.15], [wl - 0.6, top + 0.5, -0.15]], 0.19, B.alu, { n: 8 }); g.box(wl + 0.25, T + 0.25, -0.15, 0.6, 1.1, 1.0, metalD, { b: 0.04 });
  for (const y of [1.6, 3.2, 4.6]) g.box(wl + 0.2, T + y, -0.15, 0.46, 0.06, 0.46, B.steelD, { b: 0 });
  g.box(wl + 0.08, T + 0.5, -6.9, 0.16, top - 0.6, 0.35, B.steel, { b: 0 }); g.box(wl + 0.16, T + 1.0, -7.3, 0.3, 1.2, 0.7, metal, { b: 0.03 });

  // ── mast with the dish ──
  const tx = 8.4, tz = -7.2, my = T + 0.4;
  g.box(tx, T, tz, 3.9, 0.4, 3.9, concS, { b: 0.08 });
  g.part('q_mast', [tx, my, tz], null, 1, { ao: 0.2 });
  rdr.part('q_dish', [0, 0, 0], null, K, { ao: 0.2 });
  g.thin(() => { for (const y of [0, 0.25]) g.pipe([[rx, top - 0.3 + y, tz + 1.0], [6.7, top - 0.75 + y, tz + 1.0], [tx - 1.2, top - 0.1 + y, tz + 1.0]], 0.035, B.black, { n: 4, caps: false }); });

  // ── yard: a generator, a line of barriers, the flag ──
  g.part('genset_m', [8.7, T, -2.6], [0, HP, 0], 1.2, { paint: false });
  pipeRun(g, [[7.6, T + 0.08, -3.4], [wl + 0.3, T + 0.08, -3.4], [wl + 0.3, T + 0.6, -3.4]], 0.05, B.black);
  jersey(g, B, 6.9, 9.55, 0, 4, { m: conc }); jersey(g, B, 9.55, 6.2, HP, 3, { m: conc });
  flag(g, B, 9.5, T, 4.6, 5.2, side, { ry: 0.6, w: 2.5, h: 1.5, crest: true });
  for (let i = 0; i < 4; i++) stripe(g, 2.6 + i * 1.7, 4.4, 2.6 + i * 1.7, 8.2, 0.09, B.lineW);
  RP = [tx * K, (my + 7.75) * K + T * (1 - K), tz * K];
  }, K);
  return { nodes: [['hull', [0, 0, 0], g], ['radar', RP, rdr]], muzzle: [0, 3, 0], height: 14, bake: { dust: { a: 0.22, h: 0.7 } }, mass: [[-1.6, -3.5, 14.6, 9.6, 5.8], [-4.3, 4.0, 9.0, 6.6, 3.7], [-3.6, -4.9, 8.1, 5.8, 10.6]].map(q => q.map(v => v * K)) };
};
