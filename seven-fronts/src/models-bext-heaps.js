// Stores beside a building site, large enough to be read from the height of play: a heap of sand, building blocks on pallets, steel. src/site-stores.js
// draws them for the sites of both sides and lets them shrink as the walls grow.
import { G, M } from './models-core.js';
import { BX } from './models-bext.js';

const SAND = M(0xcfae74, 16), WET = M(0xa98a58, 16), BLOCKS = [M(0xc2bcae, 4), M(0xb2ab9b, 4), M(0xcac5b8, 4)], RUST = M(0x9a5230, 3), BEAM = M(0x7d4634, 1), WOOD = M(0x7a6142, 10);
const out = (g, height) => ({ nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height, bake: { ao: 0, refine: false } });

// tipped from a lorry: one steep cone and a lower one that ran into it
BX.hsand = () => {
  const g = new G(), hill = (x, z, R, H, x0, z0) => { const d = Math.hypot(x - x0, z - z0) / R; return H * Math.max(0, 1 - d) ** 1.12 + H * .1 * Math.max(0, 1 - d * d); }, y = (x, z) => Math.max(hill(x, z, 2, 1.75, -.25, 0), hill(x, z, 1.5, 1.15, 1.15, .45));
  const N = 20, K = 7, P = (i, k) => { const a = i / N * Math.PI * 2, r = (k / K) * (2.25 + .22 * Math.sin(a * 3 + 1) + .14 * Math.sin(a * 5)), x = Math.cos(a) * r + .15, z = Math.sin(a) * r + .1; return [x, k === K ? -.12 : y(x, z) + .03 * Math.sin(x * 9 + z * 7), z]; }, n = ([x, , z]) => { const e = .12, a = (y(x - e, z) - y(x + e, z)) / (2 * e), b = (y(x, z - e) - y(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; };
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1), m = k > K - 2 ? WET : SAND; g.triN(a, c, d, n(a), n(c), n(d), m); if (k) g.triN(a, b, c, n(a), n(b), n(c), m); }
  return out(g, 1.9);
};
// two full pallets and a started one, joints between the rows
BX.hblock = () => {
  const g = new G(); for (const [x, z, rows, a] of [[-.95, -.2, 4, 0], [.75, -.1, 3, 1], [.1, 1.45, 2, 2]]) { g.box(x, 0, z, 1.45, .16, 1.35, WOOD, { b: 0 }); for (let r = 0; r < rows; r++) for (const s of [-1, 1]) { const o = r % 2 ? .02 : 0; g.box(x + s * .35 + o, .17 + r * .42, z, .66, .39, 1.26 - o, BLOCKS[(r + a + (s > 0 ? 1 : 0)) % 3], { b: .02 }); } }
  return out(g, 1.9);
};
// bars in bundles and a few beams across two sleepers
BX.hsteel = () => {
  const g = new G(); for (const x of [-1.3, 1.3]) g.box(x, 0, 0, .3, .22, 2.3, WOOD, { b: 0 });
  for (const [z, y] of [[-.75, .36], [-.42, .36], [-.09, .36], [-.58, .63], [-.25, .63], [-.42, .9]]) g.tube([-2.1, y, z], [2.05 + z * .3, y, z], .16, RUST, { n: 6 });
  for (const [z, y] of [[.45, .22], [.86, .22], [.66, .56]]) { g.box(-.1, y, z, 3.7, .06, .3, BEAM, { b: 0 }); g.box(-.1, y + .05, z, 3.7, .24, .06, BEAM, { b: 0 }); g.box(-.1, y + .27, z, 3.7, .06, .3, BEAM, { b: 0 }); }
  return out(g, 1.1);
};
