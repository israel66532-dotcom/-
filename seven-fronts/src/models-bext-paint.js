// Seven Fronts — side colours on army and enemy buildings. The roofs of the library parts themselves are painted: their own texture stays,
// its mean colour is moved to the side's colour, so seams, dirt and vents still show. Added to that: a painted kerb round the slab and a flag. Civil buildings never come through here.
import { M, C } from './models-core.js';
import { T, flag } from './models-bkit.js';
import { gateSign } from './models-bext-sign.js';

export const SIDED = new Set(['hq', 'barracks', 'power', 'supply', 'factory', 'irondome', 'sling', 'arrow', 'tech', 'airbase', 'tower', 'beam', 'dronebase',
  'ehq', 'ecamp', 'eworkshop', 'tunnel', 'erocket', 'edrone', 'eballistic', 'esam', 'etower', 'ebunker', 'pile', 'site']);
// strong sunlight pales a paint: blue, navy and purple are mixed deeper than the table, yellow a little brighter
const DEEP = { 0x1e6bff: 0.6, 0x7b3fe0: 0.55, 0x1b2f6b: 1.35, 0xf5c400: 1.12 };
export const sideCol = p => { const k = DEEP[p.accent] || 1; return C(p.accent).map(v => v * k); };
export const sideMat = p => M(sideCol(p), 0);

// part -> n: least upward tilt of a painted roof face, y: height in the part's own units above which it is paint, r: [axis, from, to] = only a
// broad band of a large roof (the rest keeps its sheet metal or canvas), b: stripe on the walls under the eaves [y0, y1]
export const ROOF = {};                        // roofs stay in their own material: the side shows on bands, kerbs and flags
// large painted bands are a little faded, so that the paint sits in the material
export const faded = c => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map(v => (v + (l * 0.6 + 0.12 - v) * 0.16) * 0.95); };

// what the composed model gets on top; runs before the bake. nodes: [[name, pos, g], ...]
export function dress(m, pal, key) {
  const g = m.nodes[0][2], side = sideMat(pal), W = g.slabW, D = g.slabD; if (!W) return;
  gateSign(g, key, side, W, D);
  const big = Math.min(W, D), k = big < 9 ? 0.15 : 0.2;
  // painted corners: a short angle on each corner of the slab and a mark on both sides of the gate, in worn paint; the edge between stays concrete
  const c = sideCol(pal), l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15, kerb = M(c.map(v => (v * 0.62 + l * 0.38) * 0.85), 6), A = W / 2 + 0.02, Z = D / 2 + 0.02, h = T + 0.15, L = Math.min(2.4, big * 0.2), gate = Math.min(1.3, W * 0.14);
  const f = (x0, z0, x1, z1) => g.box((x0 + x1) / 2, -0.12, (z0 + z1) / 2, Math.abs(x1 - x0), h, Math.abs(z1 - z0), kerb, { nb: true, b: 0 });
  for (const u of [-1, 1]) for (const v of [-1, 1]) { f(u * (A - L), v * (Z - k), u * A, v * Z); f(u * (A - k), v * (Z - L), u * A, v * (Z - k)); }
  if (big >= 9) for (const u of [-1, 1]) f(u * gate, Z - k, u * (gate + L * 0.4), Z);
  if (!g.hasFlag) flag(g, { alu: M(0x9aa0a4, 1), chrome: M(0xb9bcc0, 1) }, -W / 2 + 0.3, T, -D / 2 + 0.3, big < 5 ? 3 : 4, side, { ry: 0.4, crest: pal.accent === 0x1e6bff });
}
