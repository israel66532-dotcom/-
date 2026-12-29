// Seven Fronts — what is left of a building: library ruins (credited in public/CREDITS.txt) on scorched ground, no foundation slab.
// ruinOf(w, d, side, h, seed) -> { key, sx, sz }: the kind that fits a footprint and the scale that fills it.
import { G } from './models-core.js';
import { BX } from './models-bext.js';

const KINDS = { ruin_home: ['r_house', 6.0], ruin_city: ['r_city', 8.0], ruin_block: ['r_barr', 11.0], ruin_hq: ['r_hq', 10.0], ruin_box: ['r_box', 9.0], ruin_shed: ['r_garage', 6.0], ruin_mound: ['r_mag', 7.0] };
for (const [k, [part]] of Object.entries(KINDS)) BX[k] = () => { const g = new G(); g.part(part, [0, -0.02, 0]); return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 2 }; };

export const RUIN_KEYS = Object.keys(KINDS);
export function ruinOf(w, d, side, h, seed = 0) {
  const big = Math.max(w, d), key = side === 'civ' ? (h > 9 ? 'ruin_block' : big > 9 ? 'ruin_city' : seed & 1 ? 'ruin_shed' : 'ruin_city') : side === 'il' ? (big > 9 ? 'ruin_box' : 'ruin_shed') : big > 11 ? 'ruin_hq' : big > 7 ? (seed & 1 ? 'ruin_box' : 'ruin_city') : 'ruin_mound';
  return { key, s: Math.min(1.5, big / KINDS[key][1]), turn: d > w };
}
