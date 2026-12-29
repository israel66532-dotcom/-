// City layout of the country map: one deterministic function. The sim puts the buildings on the lots, the world paves the same streets
// and the traffic uses them. cityPlan(mission, i) -> { n, x, z, r, streets: [{ pts: [[x, z], ...], w }], lots: [{ k, x, z, rot }], open: [{ x, z, r }] },
// or null when the mission has no planned cities. rot = heading in radians, any angle: the front (+Z) of a building looks at its street.
// A city grows along a bent avenue: two streets follow it at a distance, skewed cross streets tie them together, buildings line the
// streets from the middle outwards. No lot touches a street or another lot, and nothing stands in the sea. `open` are squares kept free.
import { BLDS } from './data.js';
const rng = s => () => { let t = s = s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// what each kind of city is made of (mission.cities[].mix): middle, ring round it, outskirts; max: the most of a kind;
// tall: these are placed first, where they hide no street (shore: only on the southern edge, by the water)
const L = s => s.split(' ').map(q => ({ v: 'house0', o: 'house1', b: 'house2', h: 'house3', s: 'cstone', a: 'capt0', w: 'capt1', t: 'capt2', l: 'capt3', T: 'ctower', M: 'cmall', S: 'cshop', O: 'coffice' })[q]);
const MIX = {
  metro: { core: L('T O l M T t O S'), mid: L('l t S w a O a'), edge: L('a w b S h a'), max: { ctower: 3, cmall: 2 }, tall: L('T O T l O T l t O l') },
  mixed: { core: L('l S t O w T M a'), mid: L('a S w b a h t'), edge: L('v h b o s h'), max: { ctower: 1, cmall: 1, capt3: 4 }, tall: L('T t O l t') },
  stone: { core: L('s a S s w s M'), mid: L('s a s h S s'), edge: L('s s o s h'), max: { cmall: 1, capt0: 5, capt1: 3 } },
  small: { core: L('S a b w M S'), mid: L('b o a h s h'), edge: L('v h v o s v'), max: { cmall: 1, capt0: 4, capt1: 2 } },
  resort: { core: L('S a b w M S'), mid: L('b o a h v h'), edge: L('v h v o v'), max: { cmall: 1, capt0: 4, capt1: 2, capt3: 4 }, tall: L('l l l'), shore: 1 },
};
const TALL = { ctower: 16, capt3: 13, capt2: 11, coffice: 11 };   // height of the buildings that can hide a unit behind them
const cache = new WeakMap(), hyp = Math.hypot, r1 = v => Math.round(v * 100) / 100;
export function cityPlan(mission, i) {
  const c = mission.cities && mission.cities[i]; if (!c) return null;
  let l = cache.get(mission); if (!l) cache.set(mission, l = []); return l[i] ||= plan(mission, c, i);
}
export const cityPlans = m => (m.cities || []).map((_, i) => cityPlan(m, i));
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return hyp(x - a[0] - dx * t, z - a[1] - dz * t); };
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
// corners of a rotated rectangle, and the separating-axis test of two of them
const box = (x, z, w, d, rot, g = 0) => { const c = Math.cos(rot), s = Math.sin(rot), W = w / 2 + g, D = d / 2 + g; return [[-W, -D], [W, -D], [W, D], [-W, D]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); };
const apart = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1][1] - P[i][1], nz = P[i][0] - P[i + 1][0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of A) { const v = q[0] * nx + q[1] * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); } for (const q of B) { const v = q[0] * nx + q[1] * nz; b0 = Math.min(b0, v); b1 = Math.max(b1, v); } if (a1 < b0 || b1 < a0) return true; } return false; };
function plan(m, city, i) {
  const { n, x, z, lots: want = 25, axis = 0, mix = 'small', len: L = 40, deep: V = 24 } = city, R = rng(m.seed * 131 + i * 977 + 5), j = a => (R() - .5) * 2 * a, a = axis * Math.PI / 180, ux = Math.sin(a), uz = Math.cos(a);
  // len: half length of the avenue; deep: distance of the two side streets (17: one row of buildings between them, 24: two)
  // local frame: s along the avenue (axis: degrees from south towards east), t across it; the whole town bends with the avenue
  const bend = (R() < .5 ? -1 : 1) * (3 + R() * 4), wave = j(2.5), curve = s => bend * (1 - (s / L) ** 2 * 1.6) + wave * Math.sin(s / 17), P = (s, t) => [r1(x + ux * s + uz * (t + curve(s))), r1(z + uz * s - ux * (t + curve(s)))];
  const g = m.geo, far = -m.size, sea = g ? [[g.coast[0][0], far], ...g.coast, [far, g.coast[g.coast.length - 1][1]], [far, far]] : null;
  const dry = (X, Z, d) => { if (sea && (inside(sea, X, Z) || g.coast.some((p, k) => k && segD(X, Z, g.coast[k - 1], p) < d))) return false; return !g || ![g.deadSea, g.kinneret, g.redSea].some(w => inside(w, X, Z)); };
  const streets = [], add = (w, q) => { let run = []; const cut = () => { if (run.length > 1) streets.push({ w, pts: run }); run = []; }; for (const p of q) dry(p[0], p[1], 5) ? run.push(p) : cut(); cut(); };
  const along = (t0, s0, s1, w, k) => { const q = [], n = Math.ceil((s1 - s0) / 7); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; q.push(P(s, t0 + (k ? Math.sin(s / 21 + k) * 1.6 : 0))); } add(w, q); };
  // cross streets first; the two side streets end at the outermost of them, so every block is closed and only the avenue and one cross street lead out
  const nc = L > 37 ? 4 : 3, step = 2 * (L - 5) / (nc - 1), mid = 1, C = []; for (let c = 0; c < nc; c++) C.push([-L + 5 + c * step + (c && c < nc - 1 ? j(4) : j(1.5)), j(3)]);
  const side = [-V + j(1.2), V + j(1.2)], T = (t0, s, k) => t0 + Math.sin(s / 21 + k) * 1.6, meet = (c, t) => c[0] + c[1] * t / V, exit = 13;
  along(0, meet(C[0], 0) - exit, meet(C[nc - 1], 0) + exit, 8, 0); side.forEach((t, k) => along(t, meet(C[0], t), meet(C[nc - 1], t), 6, k + 1));
  C.forEach((c, q) => { const a = T(side[0], meet(c, side[0]), 1), b = T(side[1], meet(c, side[1]), 2), A = q === mid ? a - exit : a, B = q === mid ? b + exit : b, l = []; for (let i = 0; i <= 8; i++) { const t = A + (B - A) * i / 8; l.push(P(meet(c, t), t)); } add(q === mid ? 8 : 6, l); });
  const S = (m.econ || []).filter(q => hyp(q.x - x, q.z - z) < 90).map(q => { const [w, d] = BLDS[q.k].s; return box(q.x, q.z, w, d, q.h || 0, 2.5); });
  // the square: a free place beside the avenue near the middle
  const sq = P((C[mid][0] + C[mid + 1][0]) / 2, V > 20 ? 11 : 10), open = [{ x: sq[0], z: sq[1], r: 6 }];
  // walk along both sides (a second time with small houses for the gaps) of every street, avenue first, and set building beside building; the outermost go until the count fits
  const lots = [], done = [], cross = (A, w, min = 0) => streets.some(q => q.w >= min && q.pts.some((b, k) => { if (!k) return false; const p = q.pts[k - 1], l = hyp(b[0] - p[0], b[1] - p[1]) || 1; return !apart(A, box((p[0] + b[0]) / 2, (p[1] + b[1]) / 2, q.w, l + .5, Math.atan2(b[0] - p[0], b[1] - p[1]))); }));
  // the camera looks north: a tall building hides the ground north of it, so it never stands south of a main street or beside a base,
  // and a tower hides no street at all
  const B0 = MIX[mix], count = {}, hides = (k, X, Z, w, d, rot) => { const h = TALL[k]; if (!h) return false; if ((m.areas || []).some(a => Math.abs(X - a[1]) < a[3] / 2 + 14 && Math.abs(Z - a[2]) < a[3] / 2 + 16)) return true; const e = Math.abs(Math.cos(rot)) * d / 2 + Math.abs(Math.sin(rot)) * w / 2, l = h * .7, A = box(X, Z - e - l / 2, w * .8, l, 0); return cross(A, 0, k === 'ctower' ? 6 : 8); };
  let school = 0, work = 0;
  const tall = [...(B0.tall || [])];
  for (const fill of [-1, -1, -1, 0, 1]) for (const st of streets) for (const sd of [-1, 1]) {
    if (fill < 0 ? !tall.length : fill && lots.length >= want) break;
    let left = R() * 3, k = null; for (let q = 1; q < st.pts.length; q++) {
      const p = st.pts[q - 1], b = st.pts[q], l = hyp(b[0] - p[0], b[1] - p[1]), dx = (b[0] - p[0]) / l, dz = (b[1] - p[1]) / l, nx = -dz * sd, nz = dx * sd;
      for (; left < l; left += 1) {
        const X0 = p[0] + dx * left, Z0 = p[1] + dz * left, o = hyp(((X0 - x) * ux + (Z0 - z) * uz) * .75, (X0 - x) * uz - (Z0 - z) * ux) / L; if (!k || fill < 0) { const K = fill ? B0.edge : o < .42 ? B0.core : o < .72 ? B0.mid : B0.edge, free = K.filter(q => !(count[q] >= B0.max[q])); k = fill < 0 ? tall[0] : fill ? free[R() * free.length | 0] : !school && o > .3 && R() < .3 ? 'cschool' : work < 2 && o > .6 && R() < .2 ? 'cwork' : free[R() * free.length | 0]; }
        const put = q => { const [w, d] = BLDS[q].s, off = st.w / 2 + d / 2 + .5 + R() * (fill ? 2 : .4), X = r1(X0 + nx * off), Z = r1(Z0 + nz * off), rot = r1(Math.atan2(-nx, -nz)); return { k: q, w, d, X, Z, rot, B: box(X, Z, w, d, rot, .45) }; };
        if (fill < 0 && (!tall.length || o > .95 || B0.shore && Z0 < z + 15 || R() < .6)) { left += 3; continue; }
        let c0 = put(k); if (fill < 0 && hides(k, c0.X, c0.Z, c0.w, c0.d, c0.rot)) continue; if (hides(k, c0.X, c0.Z, c0.w, c0.d, c0.rot)) c0 = put(k = mix === 'metro' || mix === 'mixed' ? ['capt0', 'capt1', 'cshop'][R() * 3 | 0] : 'house2'); const { w, d, X, Z, rot, B } = c0;
        if (!dry(X, Z, 6.5) || open.some(c => hyp(c.x - X, c.z - Z) < c.r + hyp(w, d) / 2 - 1) || S.some(c => !apart(B, c)) || done.some(c => !apart(B, c)) || cross(box(X, Z, w, d, rot, .25))) continue;
        if (k === 'cschool') school = 1; if (k === 'cwork') work++; count[k] = (count[k] || 0) + 1; if (fill < 0) { tall.shift(); left += 7; } done.push(B); lots.push({ k, x: X, z: Z, rot, o }); k = null; left += w - 2;
      }
      left -= l;
    }
  }
  while (lots.length > want) { let b = 0; for (let q = 1; q < lots.length; q++) if (lots[q].k !== 'cschool' && !(lots[q].k in TALL) && lots[q].o > lots[b].o) b = q; lots.splice(b, 1); }
  for (const l of lots) delete l.o;
  return { n, x, z, r: L + 8, streets, lots, open };
}
