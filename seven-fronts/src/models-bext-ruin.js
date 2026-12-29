// Seven Fronts — what is left of a building: broken walls of library ruins among scanned heaps of rubble (credited in public/CREDITS.txt).
// ruinOf(w, d, side, h, seed) -> { key, sx, sy, sz }: the kind for what stood there and the scale that fills its footprint.
import { G } from './models-core.js';
import { BX } from './models-bext.js';

const PI = Math.PI, DUST = { tint: [1, 0.94, 0.84] }, SOOT = { tint: [0.5, 0.46, 0.42] }, BURN = { tint: [0.62, 0.58, 0.54] };
// heap of rubble: centre, size on the ground, height. The scan is one slope of a heap, its ridge runs through (-0.35, -0.4): two of them back to back
export const heap = (g, x, z, w, d, h, a = 0, o = DUST) => { const S = [w / 3.4, h / 0.95, d / 3.4];
  for (const b of [a, a + PI]) { const cx = -0.35 * S[0], cz = -0.4 * S[2], c = Math.cos(b), n = Math.sin(b), k = b === a ? 1 : 0.94; g.heaps = (g.heaps || 0) + 1;
    g.part('rub_a', [x - (cx * c + cz * n), -0.12, z - (-cx * n + cz * c)], [0, b, 0], [S[0], S[1] * k, S[2]], g.heaps > 1 ? { ...o, lod: 1 } : o); } };
const KINDS = {                                     // side of the square the pieces fill, height, pieces
  // small house: one corner of the walls stands, the roof lies in the yard
  ruin_home: [6, g => { g.part('r_garage', [-0.9, -0.1, -1.2], [0, 0.18, 0.05], [0.68, 0.72, 0.75], BURN); heap(g, 0.9, 1.0, 4.2, 3.6, 1.5, 0.4); heap(g, -1.7, 1.4, 2.6, 2.8, 1.0, 2.2, SOOT); heap(g, 1.9, -1.2, 2.4, 3.2, 1.3, 1.3); }],
  // house of two floors: gable ends left on both sides of a heap
  ruin_city: [8, g => { g.part('r_city', [0, -0.12, -1.7], [0.04, 0.1, 0], [0.86, 0.95, 0.95], BURN); heap(g, 0.2, -1.2, 4.0, 4.4, 2.1, 1.1); heap(g, -1.9, 1.5, 4.0, 3.6, 1.4, 2.6); heap(g, 2.0, 1.7, 3.8, 3.4, 1.2, 0.3, SOOT); }],
  // tall block: a high mound with wall pieces sticking out
  ruin_block: [10, g => { heap(g, -0.6, -0.6, 7.6, 7.0, 3.3, 0.2); heap(g, 1.8, 0.8, 6.0, 6.4, 2.6, 2.0, SOOT); heap(g, -2.4, 2.2, 5.0, 4.6, 1.7, 3.6); heap(g, 2.6, -2.8, 4.4, 4.2, 1.9, 5.1);
    g.part('r_city', [-0.2, 0.5, -2.7], [-0.1, 0.12, 0.09], [0.9, 1.35, 0.8], BURN); g.part('r_garage', [-2.9, 0.1, 0.4], [0.12, 1.75, -0.14], [0.6, 1.1, 0.6], DUST); }],
  // army or enemy building, large: low walls round collapsed slabs
  ruin_box: [10, g => { g.part('r_box', [0.2, -0.1, -2.4], [0, 0.06, 0], [1.0, 1.1, 1.0], BURN); g.part('r_garage', [2.6, -0.1, 1.5], [0.05, 2.7, 0], [0.7, 0.75, 0.75], SOOT); heap(g, -1.9, 0.6, 5.2, 5.0, 1.8, 0.7); heap(g, 0.6, 2.8, 4.6, 3.4, 1.2, 2.3, SOOT); heap(g, 2.2, -1.2, 3.8, 3.6, 1.5, 4.4); }],
  // the large army and enemy halls (16 and more): two wings of broken walls, fallen slabs and heaps between them
  ruin_hall: [18, g => { g.part('r_box', [-3.6, -0.1, -4.6], [0, 0.05, 0], [1.25, 1.5, 1.2], BURN); g.part('r_box', [4.4, -0.1, -2.4], [0, 1.62, 0.02], [1.1, 1.25, 1.1], BURN); g.part('r_garage', [-5.6, -0.1, 3.2], [0.05, 2.5, 0], [0.9, 1.0, 0.9], SOOT); g.part('r_city', [0.4, -0.1, -1.0], [0.05, 0.2, 0], [0.9, 0.9, 0.9], BURN);
    heap(g, -2.4, 0.2, 6.4, 5.6, 2.2, 0.7); heap(g, 3.4, 3.6, 6.2, 5.0, 1.7, 2.3, SOOT); heap(g, -5.4, -1.6, 4.6, 5.0, 1.6, 4.4); heap(g, 5.6, -6.0, 4.8, 4.0, 1.5, 3.1, SOOT); heap(g, -1.4, 5.8, 5.2, 3.8, 1.1, 1.4); }],
  // small army post
  ruin_shed: [6, g => { g.part('r_box', [0, -0.1, -1.5], [0, 0.1, 0], [0.62, 0.85, 0.7], BURN); heap(g, 0.8, 0.7, 4.0, 3.8, 1.3, 1.9, SOOT); heap(g, -1.6, 1.0, 2.8, 3.2, 0.9, 0.2); }],
  // dug-in site
  ruin_mound: [7, g => { g.part('r_mag', [0, -0.05, -0.5], null, [0.9, 1, 0.9], BURN); heap(g, 0.5, 1.6, 4.4, 3.2, 1.2, 0.5, SOOT); heap(g, -1.9, 0.1, 2.6, 2.8, 1.0, 2.8); }],
};
for (const [k, [, make]] of Object.entries(KINDS)) BX[k] = () => { const g = new G(); make(g); return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 2 }; };

export const RUIN_KEYS = Object.keys(KINDS);
export function ruinOf(w, d, side, h, seed = 0) {
  const big = Math.max(w, d), key = side === 'civ' ? (h > 7 ? 'ruin_block' : big > 6.5 || seed & 1 ? 'ruin_city' : 'ruin_home') : big > 13 ? 'ruin_hall' : side === 'il' ? (big > 7 ? 'ruin_box' : 'ruin_shed') : big > 7 ? 'ruin_box' : seed & 1 ? 'ruin_shed' : 'ruin_mound', n = KINDS[key][0];
  return { key, sx: w / n, sy: Math.min(1.25, Math.max(0.6, Math.sqrt(w * d) / n)), sz: d / n };
}
