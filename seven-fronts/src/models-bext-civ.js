// Seven Fronts — civil houses composed from library parts: town houses (house0-3) and village houses (vill0-2).
// Bodies are baked library houses (weathered plaster, muted tile, flat roofs); roofs carry what roofs here carry:
// solar water heaters, water tanks, dishes. Yards are our own layout. Everything stays inside the 6 x 6 footprint.
import { G, M } from './models-core.js';
import { T, slab } from './models-bkit.js';
import { BX } from './models-bext.js';

const BAKE = { dust: { a: 0.2, h: 0.6 } };
const HP = Math.PI / 2;
const STONE = M(0x9a8f7b, 18), PAVE = M(0x98938a, 2), EARTH = M(0x93856f, 20);   // scanned surfaces of the plot

// garden wall between two points of the plan from library pieces (2 long each), a pillar at the ends that ask for one
function gwall(g, x0, z0, x1, z1, p0 = 1, p1 = 1) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)), ry = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.part('gwall', [x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t], [0, ry, 0], [0.75, 0.85, L / n / 2]); }
  if (p0) g.part('gpost', [x0, T, z0], [0, ry, 0], 0.88); if (p1) g.part('gpost', [x1, T, z1], [0, ry, 0], 0.88);
}
const yard = (g, top, o = {}) => slab(g, 6, 6, Object.assign({ top, panel: 1.5, gap: 0.03, stain: 0.34, var: 0.07 }, o));
const out = (g, h) => ({ nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: h, bake: BAKE });

// ───────────────────────────── town houses ─────────────────────────────
// two-storey villa from a drone scan: tiled roof beside a flat one with the heater, cooling units on the rear wall
BX.house0 = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_cy', [0, T - 0.03, 0]);
  return out(g, 4.2); };
// old town house on three levels: washing before the windows, roof terrace, heater and tanks
BX.house1 = () => { const g = new G();
  yard(g, PAVE);
  g.part('h_med', [0, T, -0.55]);
  g.part('heater', [-1.35, T + 4.32, -0.75], [0, 0.1, 0], 0.9);
  g.part('wt_b', [2.45, T, -2.2], [0, 0.4, 0], 0.95); g.part('wt_b', [2.45, T, -1.2], [0, 1.9, 0], 0.85); g.part('ac', [-1.0, T, 1.35 - 3.0 - 1.0], [0, Math.PI, 0]);
  gwall(g, -2.75, 2.7, -0.3, 2.7); gwall(g, 1.1, 2.7, 2.72, 2.7);
  return out(g, 6.2); };
// town block: shops at street level, two floors of balconies with awnings, heaters and tanks in a row on the roof
BX.house2 = () => { const g = new G(), y = T + 5.52;
  yard(g, PAVE);
  g.part('h_gr', [0, T, -0.1]);
  g.part('heater', [-1.5, y, 0.75]); g.part('heater', [0, y, 0.75], [0, 0.05, 0]); g.part('heater', [1.5, y, 0.75]);
  g.part('wt_a', [1.7, y, -1.6], [0, 0.4, 0], 0.8); g.part('wt_a', [0.8, y, -1.75], [0, 1.7, 0], 0.8); g.part('ac', [-0.6, y, -1.9]); g.part('dish_r', [-1.9, y, -1.7], [0, 0.5, 0], 0.9);
  return out(g, 6.6); };
// two storeys with a balcony: heaters and tank on the flat roof
BX.house3 = () => { const g = new G(), y = T + 4.68;
  yard(g, PAVE);
  g.part('h_cas', [0, T, -0.55]);
  g.part('heater', [-1.2, y, 0.0], [0, 0, 0], 0.95); g.part('heater', [0.05, y, 0.0], [0, 0, 0], 0.95);
  g.part('wt_a', [-1.3, y, -1.75], [0, 1.1, 0], 0.9);
  gwall(g, -2.75, 2.7, -1.7, 2.7); gwall(g, -0.3, 2.7, 2.72, 2.7, 1, 0); gwall(g, 2.72, 2.7, 2.72, -2.7); g.part('dump', [2.0, T, 1.5], [0, HP, 0], 0.7);
  return out(g, 5.3); };

// ───────────────────────────── village houses ─────────────────────────────
// parapet house with the arched door: black tanks and a dish on the roof, stone wall before the yard
BX.vill0 = () => { const g = new G(), y = T + 2.6;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_ar4', [-0.45, T, -0.65]);
  g.part('wt_b', [0.55, y, -1.9], [0, 0.3, 0], 0.85); g.part('wt_b', [-0.45, y, -2.0], [0, 1.9, 0], 0.75); g.part('dish_r', [-1.9, y, -1.6], [0, -0.5, 0], 0.8);
  gwall(g, -2.75, 2.7, -1.2, 2.7); gwall(g, 0.2, 2.7, 2.7, 2.7, 1, 0); gwall(g, 2.72, 2.7, 2.72, -1.2);
  return out(g, 3.3); };
// bare block house with a brick upper course: tanks, heater and dish on the roof
BX.vill1 = () => { const g = new G(), y = T + 3.66;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_ar1', [0, T, -0.5], [0, HP, 0]);
  g.part('wt_b', [1.1, y, -2.0], [0, 0.7, 0], 0.9); g.part('wt_b', [0.1, y, -2.1], [0, 2.2, 0], 0.8);
  g.part('heater', [-0.9, y, 0.1], [0, 0, 0], 0.95); g.part('dish_r', [1.5, y, 0.4], [0, 0.5, 0], 0.8);
  gwall(g, -2.75, 2.7, -0.7, 2.7); gwall(g, 0.6, 2.7, 2.72, 2.7);
  return out(g, 4.3); };
// two levels round an outside stair, roof terrace under an awning: tank and dish on the upper roof
BX.vill2 = () => { const g = new G(), y = T + 3.3;
  yard(g, EARTH, { gap: 0, panel: 6, stain: 0.45, side: STONE });
  g.part('h_des', [0, T, -0.75]);
  g.part('wt_b', [-1.1, y, -2.0], [0, 0.5, 0], 0.85); g.part('dish_r', [0.2, y, -1.8], [0, 0.4, 0], 0.75);
  gwall(g, -2.75, 2.7, -0.4, 2.7); gwall(g, 1.1, 2.7, 2.72, 2.7);
  return out(g, 3.6); };
