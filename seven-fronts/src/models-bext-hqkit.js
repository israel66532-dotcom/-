// Seven Fronts — structure shared by the army buildings: painted bands, pilasters, wall lamps, flights, roof rails, louvres, roof fans.
import { rail } from './models-bkit.js';
import { M } from './models-core.js';

// painted band under the eaves of a box mass, two visible sides carry it round the corner
export function band(g, x, z, w, d, y, m, h = 0.2, t = 0.07) {
  g.keep(() => {
    g.box(x, y, z + d / 2, w + t * 2, h, t * 2, m, { b: 0.015 }); g.box(x + w / 2, y, z, t * 2, h, d, m, { b: 0.015 });
    g.box(x, y, z - d / 2, w + t * 2, h, t * 2, m, { b: 0 }); g.box(x - w / 2, y, z, t * 2, h, d, m, { b: 0 });
  });
}
// pilaster with a foot and a sloped head, standing in front of a wall; ry = 0 looks to +z
export function fin(g, x, z, ry, y0, h, m, w = 0.5, d = 0.34) {
  g.at([x, y0, z], [0, ry, 0], () => { g.prof([[-0.04, 0], [d + 0.1, 0], [d + 0.1, 0.5], [d, 0.62], [d, h - 0.5], [-0.04, h]], -w / 2, w / 2, m, { b: 0, crease: 30 }); });
}
// wall lamp: bracket, hood, lit face downwards
export function wallLamp(g, B, x, y, z, ry) {
  g.at([x, y, z], [0, ry, 0], () => { g.keep(() => { g.box(0, 0, 0.12, 0.34, 0.12, 0.3, B.steelD, { b: 0.02 }); g.box(0, -0.07, 0.15, 0.27, 0.07, 0.22, B.lampW, { b: 0 }); }); });
}
// steel flight with stringers and rails against a wall
export function flight(g, B, x, y, z, ry, w, rise, run, n) {
  g.at([x, y, z], [0, ry, 0], () => {
    for (let i = 0; i < n; i++) g.box(0, rise * (i + 1) / n - 0.05, -run / 2 + run * (i + 0.5) / n, w, 0.05, run / n * 0.92, B.steelD, { b: 0, nb: true });
    for (const s of [-1, 1]) { g.tube([s * w / 2, 0, -run / 2], [s * w / 2, rise, run / 2], 0.055, B.steel, { n: 4 }); rail(g, B, [0, 0.5, 1].map(u => [s * w / 2, rise * u, -run / 2 + run * u]), 0.95, B.steel); }
  });
}
export const roofRail = (g, B, x, z, w, d, y, i = 0.2) => { const a = w / 2 - i, b = d / 2 - i, P = [], n = Math.round(w / 1.7), k = Math.round(d / 1.7);
  for (let q = 0; q <= n; q++) P.push([x - a + 2 * a * q / n, y, z + b]); for (let q = 1; q <= k; q++) P.push([x + a, y, z + b - 2 * b * q / k]); rail(g, B, P, 0.75, B.steel); };

// louvred opening in a wall, ry = 0 looks to +z
export function louvre(g, B, x, y, z, ry, w, h) {
  g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, w, h, 0.1, B.steelD, { b: 0.02 }); const n = Math.max(3, Math.round(h / 0.2)); for (let i = 0; i < n; i++) g.box(0, 0.08 + i * (h - 0.12) / n, 0.07, w - 0.14, 0.06, 0.08, B.steel, { b: 0 }); });
}
// curb with a round cowl for a roof extractor; its wheel is a node of its own
export function cowl(g, B, x, y, z, r) {
  g.box(x, y - 0.1, z, r * 2.3, 0.3, r * 2.3, B.steel, { b: 0.03 }); g.lathe([[r * 1.06, 0.18], [r * 1.06, 0.55], [r * 0.98, 0.55], [r * 0.98, 0.2]], B.steelD, { at: [x, y, z], n: 18 }); g.box(x, y + 0.2, z, r * 1.8, 0.02, r * 1.8, B.dark0, { b: 0 });
}
export function wheel(g, B, r) { g.lathe([[0.01, 0.14], [r * 0.2, 0.12], [r * 0.2, -0.06]], B.steelD, { n: 10 }); g.keep(() => { for (let i = 0; i < 6; i++) g.at([0, 0, 0], [0, i * Math.PI / 3, 0], () => g.box(r * 0.56, 0, 0, r * 0.74, 0.025, r * 0.34, M(0xb9bcb6, 0), { b: 0, r: [0.35, 0, 0] })); }); }
