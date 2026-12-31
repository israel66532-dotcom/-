// The buildings that come down in pieces (src/breakup-cut.js): every model of the game can be cut, nothing of it is lost, and every piece is known.
import { plan, cut, MAXP } from '../src/breakup-cut.js';
import { buildModel, buildCity } from '../src/models.js';
import { BLDS, PALS } from '../src/data.js';
let bad = 0; const no = (c, t) => { if (!c) { bad++; console.log('FAIL ' + t); } };
for (const k of new Set(Object.values(BLDS).map(b => b.model))) {
  const cg = /^(house|vill|c[a-z])/.test(k) && buildCity(k, false), nodes = cg ? [{ name: 'hull', pos: [0, 0, 0], geo: cg }] : buildModel(k, PALS.il).nodes;
  const pl = plan(nodes, 3), g = cut(nodes, pl), P = g.attributes.position, A = g.attributes.aPart.array; no(pl.parts.length <= MAXP, `${k}: ${pl.parts.length} pieces, the texture holds ${MAXP}`); no(pl.parts.length >= 5, `${k}: only ${pl.parts.length} pieces`);
  no(A.every(v => v >= 0 && v < pl.parts.length && [0, .25, .5].includes(v % 1)), `${k}: a triangle belongs to no piece`); no(P.array.every(Number.isFinite), `${k}: a corner lies nowhere`); for (let i = 0; i < A.length; i += 3) if (A[i] !== A[i + 1] || A[i] !== A[i + 2]) { no(false, `${k}: a triangle hangs on two pieces`); break; }
  // as it stands it must look like before: the same outline, nothing sticks out
  const b = g.boundingBox, o = { x0: 1e9, x1: -1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; for (const n of nodes) { n.geo.computeBoundingBox(); const q = n.geo.boundingBox; o.x0 = Math.min(o.x0, q.min.x + n.pos[0]); o.x1 = Math.max(o.x1, q.max.x + n.pos[0]); o.y1 = Math.max(o.y1, q.max.y + n.pos[1]); o.z0 = Math.min(o.z0, q.min.z + n.pos[2]); o.z1 = Math.max(o.z1, q.max.z + n.pos[2]); }
  no(Math.abs(b.min.x - o.x0) < .7 && Math.abs(b.max.x - o.x1) < .7 && Math.abs(b.max.y - o.y1) < .7 && Math.abs(b.min.z - o.z0) < .7 && Math.abs(b.max.z - o.z1) < .7, `${k}: standing it has another outline`);
  for (const p of pl.parts) no(p.piv.every(Number.isFinite) && (p.own === undefined || p.own < pl.parts.length), `${k}: piece ${p.i} hangs on nothing`);
}
console.log(bad ? bad + ' failures' : 'breakup ok'); process.exit(bad ? 1 : 0);
