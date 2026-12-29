// Seven Fronts — side colours on army and enemy buildings. The roofs of the library parts themselves are painted: their own texture stays,
// its mean colour is moved to the side's colour, so seams, dirt and vents still show. Added to that: a painted kerb round the slab and a flag. Civil buildings never come through here.
import { M, C } from './models-core.js';
import { T, flag } from './models-bkit.js';

export const SIDED = new Set(['hq', 'barracks', 'power', 'supply', 'factory', 'irondome', 'sling', 'arrow', 'tech', 'airbase', 'tower', 'beam', 'dronebase',
  'ehq', 'ecamp', 'eworkshop', 'tunnel', 'erocket', 'edrone', 'eballistic', 'esam', 'etower', 'ebunker', 'pile', 'site']);
// strong sunlight pales a paint: blue, navy and purple are mixed deeper than the table, yellow a little brighter
const DEEP = { 0x1e6bff: 0.6, 0x7b3fe0: 0.55, 0x1b2f6b: 1.35, 0xf5c400: 1.12 };
export const sideCol = p => { const k = DEEP[p.accent] || 1; return C(p.accent).map(v => v * k); };
export const sideMat = p => M(sideCol(p), 0);

// part -> n: least upward tilt of a painted roof face, y: height in the part's own units above which it is paint, r: [axis, from, to] = only a
// broad band of a large roof (the rest keeps its sheet metal or canvas), b: stripe on the walls under the eaves [y0, y1]
export const ROOF = {
  cabin: { n: 0.5, y: 1.2, b: [1.9, 2.25] }, shed: { n: 0.4, y: 1.8, r: [0, -1.25, 1.25], b: [1.42, 1.76] }, hall: { n: 0.4, y: 2.7, r: [2, -1.9, 1.4], b: [2.3, 2.75] },
  tent_a: { n: 0.25, y: 0.9, r: [2, -0.75, 0.75] }, container: { n: 0.6, y: 1.5, b: [1.45, 1.85] }, genset: { n: 0.5, y: 0.9 }, genset_m: { n: 0.5, y: 0.6 }, tank_r: { n: 0.4, y: 1 },
  m_truck: { n: 0.6, y: 1.3 }, m_pack: { n: 0.6, y: 0.5 }, m_house: { n: 0.6, y: 1.8, r: [0, -3.9, 0.2], b: [1.85, 2.25] }, m_gen: { n: 0.5, y: 1.2 }, m_has: { n: 0.3, y: 0.9, r: [2, -0.9, 0.9] },
  m_tent: { n: 0.25, y: 0.9, r: [0, -0.8, 0.8] }, m_atc: { n: 0.5, y: 5, b: [3.0, 3.4] }, m_rdeck: { n: 0.7, y: 0.4 },
  e_hq: { n: 0.6, y: 2.2, r: [0, -4.8, 0.6], b: [2.2, 2.6] }, e_shop: { n: 0.45, y: 2.0, r: [0, -0.9, 0.9], b: [1.85, 2.2] }, e_shel: { n: 0.4, y: 1.2, r: [0, -0.6, 0.6], b: [1.2, 1.5] },
  e_guard: { n: 0.5, y: 1.2, r: [0, -3, 0.4], b: [1.05, 1.35] }, e_kpp: { n: 0.4, y: 1.4 }, e_kung: { n: 0.5, y: 1.0, b: [0.95, 1.25] }, e_store: { n: 0.4, y: 1.0 },
  e_bunk: { n: 0.5, y: 1.2, r: [0, -1.3, 1.3] }, e_adit: { n: 0.4, y: 1.2, b: [1.4, 1.9] },
};
ROOF['e_shop_f'] = ROOF.e_shop;   // own far shell, see assemble()
// large painted bands are a little faded, so that the paint sits in the material
export const faded = c => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map(v => (v + (l * 0.6 + 0.12 - v) * 0.16) * 0.95); };

// what the composed model gets on top; runs before the bake. nodes: [[name, pos, g], ...]
export function dress(m, pal) {
  const g = m.nodes[0][2], side = sideMat(pal), W = g.slabW, D = g.slabD; if (!W) return;
  const big = Math.min(W, D), k = big < 5 ? 0.2 : big < 9 ? 0.28 : 0.34;
  // painted kerb: a frame on top, open at the gate, and the visible edge of the slab
  // (closed boxes: they keep their shape in the lighter levels)
  const kerb = M(sideCol(pal), 6), gate = Math.min(1.3, W * 0.14), A = W / 2 + 0.02, Z = D / 2 + 0.02, h = T + 0.17;
  const f = (x0, z0, x1, z1) => g.box((x0 + x1) / 2, -0.12, (z0 + z1) / 2, x1 - x0, h, z1 - z0, kerb, { nb: true, b: 0 });
  f(-A, -Z, A, -Z + k); f(-A, -Z + k, -A + k, Z - k); f(A - k, -Z + k, A, Z - k); f(-A, Z - k, -gate, Z); f(gate, Z - k, A, Z);
  if (!g.hasFlag) flag(g, { alu: M(0x9aa0a4, 1), chrome: M(0xb9bcc0, 1) }, -W / 2 + 0.3, T, -D / 2 + 0.3, big < 5 ? 3 : 4, side, { ry: 0.4, crest: pal.accent === 0x1e6bff });
}
