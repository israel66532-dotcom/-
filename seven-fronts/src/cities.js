// City layout of the country map: one deterministic function. The sim puts the buildings on the lots, the world paves the same streets
// and the traffic uses them. cityPlan(mission, i) -> { n, x, z, r, streets: [{ pts: [[x, z], ...], w }], lots: [{ k, x, z, rot }], open: [{ x, z, r }] },
// or null when the mission has no planned cities. rot = heading in radians, any angle: the front (+Z) of a building looks at its street.
// A city grows along a bent avenue: two streets follow it at a distance, skewed cross streets tie them together, buildings line the
// streets from the middle outwards. No lot touches a street or another lot, and nothing stands in the sea. `open` are squares kept free.
import { BLDS } from './data.js';
import { borders, toBorder } from './borders.js';
const rng = s => () => { let t = s = s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// what each kind of city is made of (mission.cities[].mix): middle, ring round it, outskirts; max: the most of a kind;
// tall: the skyline, placed first. shore: how far from the coast these may stand (else: only on the southern edge)
const L = s => s.split(' ').map(q => ({ v: 'house0', o: 'house1', b: 'house2', h: 'house3', s: 'cstone', a: 'capt0', w: 'capt1', t: 'capt2', l: 'capt3', T: 'ctower', M: 'cmall', S: 'cshop', O: 'coffice', R: 'ctowerr', G: 'ctowerg', A: 'ctowert', B: 'ctowerb', H: 'ctowerh', K: 'ctowerk' })[q]);
const MIX = {
  metro: { core: L('O l M t O S t'), mid: L('l t S w a O a'), edge: L('a w S a t w'), max: { cmall: 2, coffice: 4 }, tall: L('H R G B K A H G R B A T'), shore: 62 },
  mixed: { core: L('l S t O w t M a'), mid: L('a S w b a h t'), edge: L('v h b o s h'), max: { cmall: 1, capt3: 4 }, tall: L('G t B O K l t') },
  stone: { core: L('a S b w b M s'), mid: L('b a w S b s'), edge: L('b a s b o'), max: { cmall: 1, cstone: 5, capt0: 8, capt1: 6 }, tall: L('T l'), fill: L('b s b') },   // flat roofs, few tiled ones, no glass
  desert: { core: L('l S t O w t M a'), mid: L('a S w a b t'), edge: L('b w a o b'), max: { cmall: 1, capt3: 4 }, tall: L('l T t l t'), fill: L('b o b') },
  small: { core: L('S a b w M S'), mid: L('b o a h s h'), edge: L('v v v o v v'), max: { cmall: 1, capt0: 4, capt1: 2 } },
  resort: { core: L('S a b w M S'), mid: L('b o a h v h'), edge: L('o b o h o b'), max: { cmall: 1, capt0: 4, capt1: 2, capt3: 4 }, tall: L('H l H l'), edgeOnly: 1, fill: L('o b o') },
};
const TALL = { ctower: 15, ctowerr: 32, ctowerg: 30, ctowert: 28, ctowerb: 25, ctowerh: 20, ctowerk: 26, capt3: 13, capt2: 11, coffice: 11 };   // heights of the high buildings
// a mixed skyline: a tower never has its own design as a neighbour, and no neighbourhood holds a rounded, a tapering and a square one together
const FORM = { ctowerr: 1, ctowerb: 1, ctowert: 2, ctower: 4, ctowerk: 4 }, NEXT = 34;
export const skyline = T => T.every((a, i) => { let f = 0; for (const [j, b] of T.entries()) if (Math.hypot(a.x - b.x, a.z - b.z) < NEXT) { if (j !== i && a.k === b.k) return false; f |= FORM[b.k] || 0; } return f !== 7; });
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
  const dry = (X, Z, d) => { if (sea && (inside(sea, X, Z) || g.coast.some((p, k) => k && segD(X, Z, g.coast[k - 1], p) < d))) return false; return !g || ![g.deadSea, g.kinneret, g.redSea].some(w => inside(w, X, Z) || w === g.redSea && w.some((p, k) => k && segD(X, Z, w[k - 1], p) < d)); };
  const S = (m.econ || []).filter(q => hyp(q.x - x, q.z - z) < 90).map(q => { const [w, d] = BLDS[q.k].s; return box(q.x, q.z, w, d, q.h || 0, 2.5); });
  const streets = [], add = (w, q) => { let run = []; const cut = () => { if (run.length > 1) streets.push({ w, pts: run }); run = []; }; for (const p of q) dry(p[0], p[1], 5) && !S.some(c => inside(c, p[0], p[1]) || c.some((v, i) => segD(p[0], p[1], v, c[(i + 1) % 4]) < w / 2)) ? run.push(p) : cut(); cut(); };
  const along = (t0, s0, s1, w, k) => { const q = [], n = Math.ceil((s1 - s0) / 7); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; q.push(P(s, t0 + (k ? Math.sin(s / 21 + k) * 1.6 : 0))); } add(w, q); };
  // cross streets first; the two side streets end at the outermost of them, so every block is closed and only the avenue and one cross street lead out
  const nc = L > 37 ? 4 : 3, step = 2 * (L - 5) / (nc - 1), mid = 1, C = []; for (let c = 0; c < nc; c++) C.push([-L + 5 + c * step + (c && c < nc - 1 ? j(4) : j(1.5)), j(3)]);
  const side = [-V + j(1.2), V + j(1.2)], T = (t0, s, k) => t0 + Math.sin(s / 21 + k) * 1.6, meet = (c, t) => c[0] + c[1] * t / V, exit = 9, W0 = 6.4, W1 = 4.8;
  along(0, meet(C[0], 0) - exit, meet(C[nc - 1], 0) + exit, W0, 0); side.forEach((t, k) => along(t, meet(C[0], t), meet(C[nc - 1], t), W1, k + 1));
  C.forEach((c, q) => { const a = T(side[0], meet(c, side[0]), 1), b = T(side[1], meet(c, side[1]), 2), A = q === mid ? a - exit : a, B = q === mid ? b + exit : b, l = []; for (let i = 0; i <= 8; i++) { const t = A + (B - A) * i / 8; l.push(P(meet(c, t), t)); } add(q === mid ? W0 : W1, l); });
  // the square: a free place beside the avenue near the middle
  const sq = P((C[mid][0] + C[mid + 1][0]) / 2, V > 20 ? 11 : 10), open = [{ x: sq[0], z: sq[1], r: 6 }];
  // walk along both sides (a second time with small houses for the gaps) of every street, avenue first, and set building beside building; the outermost go until the count fits
  const lots = [], done = [], cross = A => streets.some(q => q.pts.some((b, k) => { if (!k) return false; const p = q.pts[k - 1], l = hyp(b[0] - p[0], b[1] - p[1]) || 1; return !apart(A, box((p[0] + b[0]) / 2, (p[1] + b[1]) / 2, q.w, l + .5, Math.atan2(b[0] - p[0], b[1] - p[1]))); }));
  // the army stays outside the zone, so tall buildings may stand anywhere in the town, only not beside a base
  const B0 = MIX[mix], count = {}, coastD = (X, Z) => g ? Math.min(...g.coast.map((p, k) => k ? segD(X, Z, g.coast[k - 1], p) : 1e9)) : 1e9, hides = (k, X, Z) => !!TALL[k] && (m.areas || []).some(a => Math.abs(X - a[1]) < a[3] / 2 + 14 && Math.abs(Z - a[2]) < a[3] / 2 + 16);
  let school = 0, work = 0;
  const tall = [...(B0.tall || [])], pick = (x, z) => { const T = lots.filter(l => l.k.startsWith('ctower')); return tall.find(k => !k.startsWith('ctower') || skyline([...T, { k, x, z }])); };
  for (const fill of [-1, -1, -1, 0, 1, 2, 2, 2]) for (const st of streets) for (const sd of [-1, 1]) {
    if (fill < 0 ? !tall.length : fill && lots.length >= want) break;
    let left = R() * 3, k = null; for (let q = 1; q < st.pts.length; q++) {
      const p = st.pts[q - 1], b = st.pts[q], l = hyp(b[0] - p[0], b[1] - p[1]), dx = (b[0] - p[0]) / l, dz = (b[1] - p[1]) / l, nx = -dz * sd, nz = dx * sd;
      for (; left < l; left += fill > 1 ? .5 : 1) {
        const X0 = p[0] + dx * left, Z0 = p[1] + dz * left, o = hyp(((X0 - x) * ux + (Z0 - z) * uz) * .75, (X0 - x) * uz - (Z0 - z) * ux) / L; if (!k || fill < 0) { const K = fill ? B0.edge : o < .42 ? B0.core : o < .72 ? B0.mid : B0.edge, free = K.filter(q => !(count[q] >= B0.max[q])); k = fill < 0 ? pick(X0 + nx * 8, Z0 + nz * 8) : fill > 1 ? (B0.fill || ['cstone', 'house3', 'house1'])[R() * 3 | 0] : fill ? free[R() * free.length | 0] : !school && o > .3 && R() < .3 ? 'cschool' : work < 2 && o > .6 && R() < .2 ? 'cwork' : free[R() * free.length | 0]; }
        const put = q => { const [w, d] = BLDS[q].s, off = st.w / 2 + d / 2 + .5 + R() * (fill > 1 ? 7 : fill ? 2 : .4), X = r1(X0 + nx * off), Z = r1(Z0 + nz * off), rot = r1(Math.atan2(-nx, -nz)); return { k: q, w, d, X, Z, rot, B: box(X, Z, w, d, rot, .45) }; };
        if (fill < 0 && (!tall.length || o > .95 || B0.shore && coastD(X0, Z0) > B0.shore || B0.edgeOnly && Z0 < z + 12 || !k || R() < .45)) { left += 3; continue; }
        let c0 = put(k); if (fill < 0 && hides(k, c0.X, c0.Z, c0.w, c0.d, c0.rot)) continue; if (hides(k, c0.X, c0.Z, c0.w, c0.d, c0.rot)) c0 = put(k = 'house2'); const { w, d, X, Z, rot, B } = c0;
        if (!dry(X, Z, 6.5) || open.some(c => hyp(c.x - X, c.z - Z) < c.r + hyp(w, d) / 2 - 1) || S.some(c => !apart(B, c)) || done.some(c => !apart(B, c)) || cross(box(X, Z, w, d, rot, .25))) continue;
        if (k === 'cschool') school = 1; if (k === 'cwork') work++; count[k] = (count[k] || 0) + 1; if (fill < 0) { tall.splice(tall.indexOf(k), 1); left += 7; } done.push(B); lots.push({ k, x: X, z: Z, rot, o }); k = null; left += w - 2;
      }
      left -= l;
    }
  }
  while (lots.length > want) { let b = 0; for (let q = 1; q < lots.length; q++) if (lots[q].k !== 'cschool' && !(lots[q].k in TALL) && lots[q].o > lots[b].o) b = q; lots.splice(b, 1); }
  for (const l of lots) delete l.o;
  return { n, x, z, r: L + 8, streets, lots, open };
}

// ---------- home-front zones: a town with its streets, buildings and a green belt. No army, no fighting on the ground in there ----------
export const BELT = 12;
const hull = P => { P = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = Q => { const h = []; for (const p of Q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half(P.reverse())]; };
const grow = (P, r) => hull(P.flatMap(([x, z]) => Array.from({ length: 12 }, (_, k) => [r1(x + Math.cos(k * Math.PI / 6) * r), r1(z + Math.sin(k * Math.PI / 6) * r)])));
/** the second row of a town on the small maps: houses outside the ring road, on the plots the ground lays along it (src/world-towns.js).
 *  inner: [[x, z], ...] the houses of the first row where they really stand. Two on each side of the ring, a village one; the corners fill up what a
 *  fence, a depot, a camp or the coast takes away. Returns [[x, z], ...] on the building grid. */
export function outerHouses(m, cx, cz, vill, inner) {
  if (m.grand || !inner.length) return []; const H = Math.max(...inner.map(h => Math.max(Math.abs(h[0] - cx), Math.abs(h[1] - cz)))) + 6.35, D = Math.max(1.42 * H, Math.max(...inner.map(h => Math.abs(h[0] - cx) + Math.abs(h[1] - cz))) + 11.2), R = H + 2.35 + 3 + 1.3, C = Math.max((D + 11) / 2, R - 7);   // (ring road as in townPlans)
  const S = m.size || 240, B = borders(m), on = v => Math.round((v - 3) / 2) * 2 + 3, o = 5.4, want = vill ? 4 : 8, out = [];
  const far = (l, x, z, d) => (l || []).every(q => Math.hypot(q[0] - x, q[1] - z) > d), foes = [...m.foes, ...(m.act2?.foes || []).flatMap(f => f.at.map(p => ({ x: p[0], z: p[1] })))].map(f => [f.x, f.z]);
  const good = (x, z) => x > 12 && z > 12 && x < S - 12 && z < S - 12 && (!B || toBorder(B, x, z).d > 13) && far(m.piles, x, z, 15) && far(foes, x, z, 25) && far([m.player], x, z, 36) && far((m.start || []).map(q => [q[1], q[2]]), x, z, 18) && !(m.fields || []).some(f => Math.abs(x - f[0]) < 26 && Math.abs(z - f[1]) < 22) && !(m.sea && (m.sea.side === 'w' ? x : m.sea.side === 'e' ? S - x : m.sea.side === 'n' ? z : S - z) < m.sea.w + 14) && far([...inner, ...out], x, z, 8.4);
  const side = vill ? [[R, -o], [o, R], [-R, o], [-o, -R], [R, o], [-o, R], [-R, -o], [o, -R]] : [[R, -o], [R, o], [o, R], [-o, R], [-R, o], [-R, -o], [-o, -R], [o, -R]];
  for (const [a, b] of [...side, [C, C], [-C, -C], [C, -C], [-C, C]]) { const x = on(cx + a), z = on(cz + b); if (out.length < want && good(x, z)) out.push([x, z]); } return out;
}
// One face for every town of the small maps: two houses of three are built alike, as in a place that was planned at one time (tiled roofs in the
// border villages, white walls and flat roofs near the coast, sandstone in the north). All kinds have the same size, strength and sight.
const FACES = { t: 'house0', w: 'house1', s: 'house2', g: 'house3' }, STYLE = { gaza: ['ttwttg', 'twttst'], leb: ['ttsttw', 'wwtwwg'], syr: ['sstssw', 'ttsttw'], home: ['wwgwws', 'sswsst', 'ttwtts', 'wwswwt'] };
export const homeKind = (m, x, z, i) => { const L = STYLE[m.id] || STYLE.home, t = Math.max(0, (m.towns || []).findIndex(q => q[0] === x && q[1] === z)), p = L[t % L.length]; return FACES[p[i % p.length]]; };
// Where the game stands the houses of its towns and villages (src/sim.js setup): a ring round the centre, each house slid
// round the ring off the reserved airfields, then moved to the nearest free footprint if the headquarters, a supply pile or an
// earlier house is in the way (ground itself is taken as free: the generator levels it afterwards).
// Then the second row of the small maps (outerHouses).
// Returns [x, z, 1 for a village, centre x, centre z, 1 for the second row] in the game's order, snapped like its 6 x 6 houses.
export function houseTargets(mission) {
  const out = [], F = mission.fields || [], TAU = Math.PI * 2, SIZE = mission.size || 240, N = SIZE / 2, occ = new Uint8Array(N * N);
  const onField = (x, z) => F.some((f) => Math.abs(x - f[0]) < 17 && Math.abs(z - f[1]) < 13);
  const snap = (v, w) => Math.min(SIZE - w / 2 - 2, Math.max(w / 2 + 2, Math.round((v - w / 2) / 2) * 2 + w / 2));
  const each = (x, z, w, d, cb) => { for (let b = z - d / 2 + 1; b < z + d / 2; b += 2) for (let a = x - w / 2 + 1; a < x + w / 2; a += 2) if (cb(a, b)) return true; return false; };
  const fits = (x, z) => !each(x, z, 6, 6, (a, b) => a < 2 || b < 2 || a > SIZE - 2 || b > SIZE - 2 || occ[(b / 2 | 0) * N + (a / 2 | 0)] === 1);
  const take = (x, z, w, d) => { each(x, z, w, d, (a, b) => { if (a >= 0 && b >= 0 && a < SIZE && b < SIZE) occ[(b / 2 | 0) * N + (a / 2 | 0)] = 1; return false; }); };
  if (mission.player) take(snap(mission.player[0], 12), snap(mission.player[1], 12), 12, 12);
  for (const p of mission.piles || []) take(snap(p[0], 6), snap(p[1], 6), 6, 6);
  const ring = (list, vill) => {
    for (const [cx, cz, n] of list || []) for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (vill ? cz : cx), r = (vill ? 9 : 11) + (i % 2) * 3;
      for (let j = 0; j < 24; j++) {
        const b = a + Math.ceil(j / 2) * (j % 2 ? 0.3 : -0.3), hx = cx + Math.cos(b) * r, hz = cz + Math.sin(b) * r; if (onField(hx, hz)) continue;
        let x = snap(hx, 6), z = snap(hz, 6);
        for (let q = 0; q < 14 && !fits(x, z); q++) { const t = q * 2.4, X = snap(x + Math.cos(t) * q, 6), Z = snap(z + Math.sin(t) * q, 6); if (fits(X, Z)) { x = X; z = Z; break; } }
        take(x, z, 6, 6); out.push([x, z, vill, cx, cz]); break;
      }
    }
  };
  ring(mission.towns, 0); ring(mission.vill, 1); const first = out.slice();
  for (const [list, v] of [[mission.towns, 0], [mission.vill, 1]]) for (const [cx, cz] of list || []) for (const [x, z] of outerHouses(mission, cx, cz, v, first.filter((h) => h[2] === v && h[3] === cx && h[4] === cz))) { take(x, z, 6, 6); out.push([x, z, v, cx, cz, 1]); }
  return out;
}
const zc = new WeakMap();
// [{ n, poly: [[x, z], ...] }]: the cities of the country map; on the other maps the towns and the villages (a ring of houses each)
export function cityZones(m) {
  let l = zc.get(m); if (l) return l;
  if (m.cities) l = cityPlans(m).map(c => ({ n: c.n, poly: grow([...c.streets.flatMap(s => s.pts), ...c.lots.flatMap(q => box(q.x, q.z, ...BLDS[q.k].s, q.rot))], BELT) }));
  else l = [];
  // a village on the country map: room is short, so the belt follows the houses; on the small maps the ring road and every house with its garden
  if (m.cities) for (const [x, z, n] of m.vill || []) l.push({ n: 'כפר', poly: grow(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + z, r = 9 + (i % 2) * 3; return box(x + Math.cos(a) * r, z + Math.sin(a) * r, 7, 7, 0); }).flat(), 5) });
  else { const T = houseTargets(m), own = (x, z, v) => [...grow([[x, z]], v ? 21 : 30), ...grow(T.filter(h => h[5] && h[2] === v && h[3] === x && h[4] === z).flatMap(h => box(h[0], h[1], 6, 6, 0)), 5)];
    (m.towns || []).forEach(([x, z], i) => l.push({ n: m.towns.length > 1 ? 'יישוב ' + (i + 1) : 'היישוב', poly: hull(own(x, z, 0)) })); for (const [x, z] of m.vill || []) l.push({ n: 'כפר', poly: hull(own(x, z, 1)) }); }
  zc.set(m, l); return l;
}
/** how far x, z lies outside the nearest zone (0 inside) */
export const zoneGap = (Z, x, z) => { let m = 1e9; for (const q of Z) { if (inside(q.poly, x, z)) return 0; q.poly.forEach((a, i) => { const b = q.poly[(i + 1) % q.poly.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); }); } return m; };
export const inZone = (Z, x, z) => { for (const q of Z) if (inside(q.poly, x, z)) return q; return null; };
