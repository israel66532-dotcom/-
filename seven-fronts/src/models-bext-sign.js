// Seven Fronts — what a building is for, as one plain mark: white on the side's colour, on the flag and on the sign at the gate.
// The sign stands from the first moment of the building site. Shapes are polygons in a square from -1 to 1, y up; every polygon is convex.
import { M } from './models-core.js';
import { T } from './models-bkit.js';

const bar = (x0, y0, x1, y1, w, v = w) => { const l = Math.hypot(x1 - x0, y1 - y0), a = -(y1 - y0) / l / 2, b = (x1 - x0) / l / 2; return [[x0 - a * w, y0 - b * w], [x1 - a * v, y1 - b * v], [x1 + a * v, y1 + b * v], [x0 + a * w, y0 + b * w]]; };
const disc = (x, y, r, n = 14) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r]);
const arc = (x, y, r, w, a0, a1, n = 7) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, p = (k, q) => [x + Math.cos(k) * q, y + Math.sin(k) * q]; return [p(a, r - w / 2), p(a, r + w / 2), p(b, r + w / 2), p(b, r - w / 2)]; });
const RIFLES = [1, -1].flatMap(s => [bar(-.78 * s, -.72, .72 * s, .66, .15, .1), bar(-.86 * s, -.8, -.46 * s, -.42, .36, .2), bar(-.06 * s, -.06, .1 * s, -.36, .15), bar(.7 * s, .64, .9 * s, .83, .06)]);
const TANK = [[[-.98, -.42], [-.72, -.72], [.72, -.72], [.98, -.42], [.9, -.2], [-.9, -.2]], [[-.9, -.14], [.9, -.14], [.66, .08], [-.72, .08]], [[-.5, .13], [.42, .13], [.26, .46], [-.36, .46]], bar(.3, .3, 1, .37, .13, .1), bar(-.2, .46, -.02, .46, .26)];
const ROCKET = (x = 0, k = 1) => [[[x - .15 * k, -.5 * k], [x + .15 * k, -.5 * k], [x + .15 * k, .42 * k], [x, .92 * k], [x - .15 * k, .42 * k]], [[x - .15 * k, -.14 * k], [x - .15 * k, -.5 * k], [x - .42 * k, -.72 * k]], [[x + .42 * k, -.72 * k], [x + .15 * k, -.5 * k], [x + .15 * k, -.14 * k]], [[x - .09 * k, -.92 * k], [x + .09 * k, -.92 * k], [x + .09 * k, -.6 * k], [x - .09 * k, -.6 * k]]];
const SKY = [...ROCKET(0, .8).map(q => q.map(([x, y]) => [x, y - .2])), ...arc(0, -.62, 1.36, .15, .7, 2.44, 9)];
const JET = [[[-.1, -.62], [.1, -.62], [.13, .4], [0, .96], [-.13, .4]], [[.1, .3], [.1, -.3], [.92, -.42], [.92, -.26]], [[-.92, -.26], [-.92, -.42], [-.1, -.3], [-.1, .3]], [[.08, -.44], [.08, -.7], [.44, -.86], [.44, -.74]], [[-.44, -.74], [-.44, -.86], [-.08, -.7], [-.08, -.44]]];
const DELTA = [[[0, .82], [-.96, -.5], [-.16, -.28]], [[0, .82], [-.16, -.28], [.16, -.28]], [[0, .82], [.16, -.28], [.96, -.5]], bar(-.3, -.66, .3, -.66, .13)];
const BOLT = [[[.24, .96], [-.6, -.1], [-.02, -.1]], [[-.02, -.1], [.32, .1], [.24, .96]], [[-.24, -.96], [.6, .1], [.02, .1]], [[.02, .1], [-.32, -.1], [-.24, -.96]]];
const CRATE = [[[-.84, .1], [-.84, .44], [0, .84], [0, .5]], [[0, .84], [.84, .44], [.84, .1], [0, .5]].reverse(), [[-.84, -.02], [-.07, .37], [-.07, -.86], [-.84, -.48]].reverse(), [[.07, .37], [.84, -.02], [.84, -.48], [.07, -.86]].reverse()];
const EYE = [disc(0, -.36, .2), ...[.56, .92, 1.26].flatMap(r => arc(0, -.36, r, .17, .72, 2.42, 7)), bar(-.5, -.8, .5, -.8, .15)];
const BEAM = [disc(-.5, -.5, .34), bar(-.3, -.3, .92, .92, .17, .1), ...[0, 1.57].map(a => bar(.3 + Math.cos(a) * .3, .3 - Math.sin(a) * .3, .3 + Math.cos(a) * .72, .3 - Math.sin(a) * .72, .1))];
const POST = [...arc(0, 0, .62, .15, 0, 6.2832, 18), ...[0, 1, 2, 3].map(i => bar(Math.cos(i * 1.5708) * .4, Math.sin(i * 1.5708) * .4, Math.cos(i * 1.5708) * .98, Math.sin(i * 1.5708) * .98, .15)), disc(0, 0, .12)];
export const MARK = { barracks: RIFLES, ecamp: RIFLES, factory: TANK, eworkshop: TANK, power: BOLT, supply: CRATE, airbase: JET, dronebase: DELTA, edrone: DELTA, tech: EYE, irondome: SKY, sling: SKY, arrow: SKY, esam: SKY, beam: BEAM, tower: POST, etower: POST,
  erocket: [-.62, 0, .62].flatMap(x => ROCKET(x, .82)), eballistic: ROCKET() };

/** where the sign stands: [x, z] as shares of half the slab, and its size. The gate side is +z, the side the camera sees first */
const AT = { barracks: [.0, .86], factory: [-.62, .9], supply: [-.62, .9], power: [.12, .9], dronebase: [.1, .86], airbase: [-.81, -.2], tech: [.5, .9], ecamp: [0, .88], eworkshop: [-.6, .9], edrone: [.5, .9], eballistic: [.55, .9] };
/** the mark in a plane: at(x, y) gives the place of a point of the square */
export function drawMark(g, key, at, m) { const S = MARK[key]; if (!S) return false; for (const p of S) { const q = p.map(at); for (let i = 1; i + 1 < q.length; i++) g.quad(q[0], q[i], q[i + 1], q[i + 1], m); } return true; }

/** a low sign of concrete and enamelled steel, tilted to the sky so that it is read from above */
export function gateSign(g, key, side, W, D) {
  if (!MARK[key] || !AT[key]) return; const [u, v] = AT[key], s = Math.min(1.35, Math.max(.95, W / 15)), x = u * W / 2, z = v * D / 2 - .5 * s, w = 2.5 * s, h = 2.0 * s, CONC = M(0xa9a598, 2), FRAME = M(0xd8d5ca, 0), WHITE = M(0xf4f1e6, 0);
  g.box(x, T, z - .15 * s, w + .5, .42 * s, 1.5 * s, CONC, { b: .05 });
  g.at([x, T + .36 * s, z + .42 * s], [-.62, 0, 0], () => {
    g.box(0, 0, -.1, w + .16, h + .16, .1, FRAME, { b: .02 });
    g.keep(() => { g.quad([-w / 2, .08, .012], [w / 2, .08, .012], [w / 2, h + .08, .012], [-w / 2, h + .08, .012], side); const k = h * .43; drawMark(g, key, ([a, b]) => [a * k, h / 2 + .08 + b * k, .03], WHITE); });
  });
}
