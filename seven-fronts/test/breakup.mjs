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
// a flag beside a house and one on its roof: cloth has no area from above, still each must be a piece of its own that falls, with its pole; so must a thin lamp
{ const { BufferGeometry, BufferAttribute } = await import('three'), p = [], n = [], sf = [], uv = [], quad = (Q, N, f, u = [0, 0, 0, 0], v = [0, 0, 0, 0]) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...Q[i]); n.push(...N); sf.push(f); uv.push(u[i], v[i]); } };
  const box = (x0, x1, y0, y1, z0, z1) => { quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], 2); quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], 2); quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], 2); quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], 2); quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], 2); };
  const flag = (x, y, z, h) => { box(x - .03, x + .03, y, y + h, z - .03, z + .03); quad([[x, y + h - 1, z], [x + 2, y + h - 1, z], [x + 2, y + h, z], [x, y + h, z]], [0, 0, 1], 31, [128, 129, 129, 128], [1, 1, 0, 0]); };
  box(-3, 3, 0, 4, -3, 3); flag(5, 0, 5, 5); flag(1, 4, 1, 3); box(-6, -5.9, 0, 5, 4, 4.1); const f = (a, k) => new BufferAttribute(new Float32Array(a), k), g = new BufferGeometry(); g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('color', f(p.map(() => .5), 3)); g.setAttribute('glow', f(sf.map(() => 0), 1)); g.setAttribute('surf', f(sf, 1)); g.setAttribute('uv', f(uv, 2));
  const nodes = [{ name: 'hull', pos: [0, 0, 0], geo: g }], pl = plan(nodes, 3), c = cut(nodes, pl), A = c.attributes.aPart.array, F = c.attributes.surf.array, P = c.attributes.position.array, L = pl.parts.filter(q => q.kind === 'flag'); no(L.length === 2 && L.some(q => !q.own) && L.some(q => q.own), 'one flag in the yard and one on the roof, each a piece');
  for (let i = 0; i < A.length; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (F[i] === 31 || y > 1 && Math.hypot(x - 5, z - 5) < .1) { if (pl.parts[A[i] | 0].kind !== 'flag') { no(false, 'a flag or its pole stays in the air'); break; } } else if (x < -5 && y > 1 && !(A[i] | 0)) { no(false, 'a lamp stays standing'); break; } } }
console.log(bad ? bad + ' failures' : 'breakup ok'); process.exit(bad ? 1 : 0);
