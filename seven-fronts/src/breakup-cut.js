// Seven Fronts — a building cut into the pieces it breaks into. Runs in plain node (geometry only), once per model, ahead of time.
//   plan(nodes)       reads the shape from above: the blocks a building consists of, what stands on their roofs, masts in the yard; says where the cuts go
//   cut(nodes, plan)  one geometry with everything, every triangle marked with the number of its piece (attribute aPart); walls and slabs get a back of concrete
// The pieces themselves are moved by breakup.js through a texture of matrices, so a whole falling house is one draw call.
// Piece 0 never moves: the yard, the slab, the burnt floor and the jagged feet of the walls, which stay where the walls stood.
import * as THREE from 'three';

const D = .5, N = 96, BASE = .32, STRIDE = 13;                                       // grid of the view from above; numbers per corner: position 3, normal 3, colour 3, glow, surf, uv 2
const PALE = [.47, .445, .4], CONC = [.36, .345, .315], DARK = [.022, .02, .019], CHAR = [.085, .078, .07], RUST = [.11, .06, .035];
const PAINT = [[.42, .41, .36], [.3, .38, .38], [.42, .36, .26], [.38, .35, .33], [.34, .39, .31]];   // the rooms behind the walls were painted
export const SIDES4 = [[0, 1], [1, 0], [0, -1], [-1, 0]];                            // outward normals (x, z) of the four walls: front, right, back, left
export const MAXP = 64;
// A piece number with a fraction is something that nobody sees while the building is whole: + HID until the piece itself has moved (backs of walls, bars of steel,
// the burnt floor), + GAP: part of the hole that piece leaves behind; it stays with the wall and shows once the piece is gone, until the wall falls
const HID = .25, GAP = .5, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** own random numbers: the same model is always cut the same way */
export function rng(seed) { let s = (seed * 2654435761 >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// the highest surface over every cell of the ground
function above(nodes) {
  const H = new Float32Array(N * N).fill(-9);
  for (const nd of nodes) {
    const P = nd.geo.attributes.position, A = P.array, ix = nd.geo.index?.array, n = ix ? ix.length : P.count, [ox, oy, oz] = nd.pos;
    for (let i = 0; i < n; i += 3) {
      const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3;
      const ax = (A[a] + ox) / D + N / 2, az = (A[a + 2] + oz) / D + N / 2, bx = (A[b] + ox) / D + N / 2, bz = (A[b + 2] + oz) / D + N / 2, cx = (A[c] + ox) / D + N / 2, cz = (A[c + 2] + oz) / D + N / 2, S = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(S) < 1e-6) continue;
      const z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)), z1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz) - .5)), x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) - .5));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const u = ((x + .5 - ax) * (cz - az) - (cx - ax) * (z + .5 - az)) / S, v = ((bx - ax) * (z + .5 - az) - (x + .5 - ax) * (bz - az)) / S; if (u < 0 || v < 0 || u + v > 1) continue;
        const y = oy + A[a + 1] + u * (A[b + 1] - A[a + 1]) + v * (A[c + 1] - A[a + 1]), j = z * N + x; if (y > H[j]) H[j] = y;
      }
    }
  }
  return H;
}

// what one sees when one looks straight at a wall: how far out its surface lies, per field of D x D. A hole may only be drawn where there is a flat piece of wall
function skin(g, o, b, s) {
  const [nx, nz] = SIDES4[s], al = nx ? 2 : 0, A = g.attributes.position.array, Nn = g.attributes.normal.array, ix = g.index?.array, n = ix ? ix.length : A.length / 3, a0 = nx ? b.z0 : b.x0, w = Math.ceil(((nx ? b.z1 : b.x1) - a0) / D), h = Math.ceil((b.h - b.y0) / D), S = new Float32Array(w * h).fill(-99), face = nx > 0 ? b.x1 : nx < 0 ? -b.x0 : nz > 0 ? b.z1 : -b.z0;
  for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(j => (ix ? ix[i + j] : i + j) * 3); if (Nn[t[0]] * nx + Nn[t[0] + 2] * nz < .75) continue; const p = t.map(k => [(A[k + al] + o[al] - a0) / D, (A[k + 1] + o[1] - b.y0) / D, (A[k] + o[0]) * nx + (A[k + 2] + o[2]) * nz]); if (Math.max(p[0][2], p[1][2], p[2][2]) < face - 1.6 || Math.min(p[0][2], p[1][2], p[2][2]) > face + 1) continue;
    const K = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (Math.abs(K) < 1e-6) continue; const lo = k => Math.max(0, Math.ceil(Math.min(p[0][k], p[1][k], p[2][k]) - .5)), hi = (k, m) => Math.min(m - 1, Math.floor(Math.max(p[0][k], p[1][k], p[2][k]) - .5));
    for (let y = lo(1); y <= hi(1, h); y++) for (let x = lo(0); x <= hi(0, w); x++) { const u = ((x + .5 - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (y + .5 - p[0][1])) / K, v = ((p[1][0] - p[0][0]) * (y + .5 - p[0][1]) - (x + .5 - p[0][0]) * (p[1][1] - p[0][1])) / K; if (u < 0 || v < 0 || u + v > 1) continue; const d = p[0][2] + u * (p[1][2] - p[0][2]) + v * (p[2][2] - p[0][2]); if (d > S[y * w + x] && d < face + 1) S[y * w + x] = d; } }
  return { S, w, h, a0 };
}
/** the nearest flat piece of wall to the point (a along the wall, y): [a, y, distance of the surface], or null */
export function flat(b, s, a, y, reach = 2.6) {
  const { S, w, h, a0 } = b.skin[s]; let best = null, bd = reach; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const A = a0 + (i + .5) * D, Y = b.y0 + (j + .5) * D, d = Math.hypot(A - a, Y - y); if (d >= bd) continue; const q = S[j * w + i]; if (q < -50) continue; let ok = true; for (const k of [-1, 1, -w, w]) if (Math.abs(S[j * w + i + k] - q) > .16) ok = false; if (ok) { bd = d; best = [A, Y, q]; } } return best;
}

// What the view from above is too coarse for: the flags (cloth has no area from above; it bears the surface numbers 30 and 31, models-bkit.js) and thin
// things that stand high: antennas, lamps, the sign at the gate. They fall too. at(x, z): the block there; got: boxes that are pieces already
function thin(nd, at, got) {
  const g = nd.geo.attributes, A = g.position.array, F = g.surf?.array, U = g.uv?.array, ix = nd.geo.index?.array, n = ix ? ix.length : g.position.count, [ox, oy, oz] = nd.pos, flags = [], cells = new Map(), P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const read = i => { for (let j = 0; j < 3; j++) { const k = (ix ? ix[i + j] : i + j) * 3; P[j][0] = A[k] + ox; P[j][1] = A[k + 1] + oy; P[j][2] = A[k + 2] + oz; } }, cloth = i => { const k = ix ? ix[i] : i; return F && U && (F[k] === 30 || F[k] === 31) && U[k * 2] > 3.9; };
  for (let i = 0; i < n; i += 3) { if (!cloth(i)) continue; read(i); for (let j = 0; j < 3; j++) { const u = U[(ix ? ix[i + j] : i + j) * 2] % 4; if (u > .01) continue; const [x, y, z] = P[j]; let f = flags.find(q => Math.hypot(q.x - x, q.z - z) < .3); if (!f) flags.push(f = { x, z, top: y, y0: y, e: [0, 0, 0] }); f.top = Math.max(f.top, y); } }
  for (let i = 0; i < n; i += 3) { read(i); const m = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3), f = flagAt(flags, P, cloth(i)); if (f) { if (cloth(i)) { f.e[0] += m[0] - f.x; f.e[2] += m[2] - f.z; } else f.y0 = Math.min(f.y0, P[0][1], P[1][1], P[2][1]); continue; }
    const b = at(m[0], m[2]), hi = Math.max(P[0][1], P[1][1], P[2][1]); if (hi < (b ? b.h + 1.1 : 1.9)) continue; if (got.some(q => m[0] > q.x0 - .3 && m[0] < q.x1 + .3 && m[2] > q.z0 - .3 && m[2] < q.z1 + .3)) continue;
    const L = Math.min(24, 1 + Math.ceil(Math.max(Math.hypot(P[0][0] - P[1][0], P[0][2] - P[1][2]), Math.hypot(P[2][0] - P[1][0], P[2][2] - P[1][2]), Math.hypot(P[0][0] - P[2][0], P[0][2] - P[2][2])) / D)); for (let j = 0; j < 3; j++) for (let k = 0; k < L; k++) { const a = P[j], c = P[(j + 1) % 3], x = Math.floor((a[0] + (c[0] - a[0]) * k / L) / D), z = Math.floor((a[2] + (c[2] - a[2]) * k / L) / D), key = (x + 200) * 1000 + z + 200, q = cells.get(key); if (!q) cells.set(key, { x, z, hi, b }); else if (hi > q.hi) q.hi = hi; } }
  const L = []; for (const [key, c] of cells) { if (c.done) continue; c.done = 1; const S = [key], q = { x0: c.x, x1: c.x, z0: c.z, z1: c.z, h: c.hi, on: c.b }; while (S.length) { const k = S.pop(), e = cells.get(k); q.x0 = Math.min(q.x0, e.x); q.x1 = Math.max(q.x1, e.x); q.z0 = Math.min(q.z0, e.z); q.z1 = Math.max(q.z1, e.z); q.h = Math.max(q.h, e.hi); for (const i of [-1001, -1000, -999, -1, 1, 999, 1000, 1001]) { const o = cells.get(k + i); if (o && !o.done && o.b === q.on) { o.done = 1; S.push(k + i); } } }
    q.x0 *= D; q.z0 *= D; q.x1 = (q.x1 + 1) * D; q.z1 = (q.z1 + 1) * D; if (q.x1 - q.x0 <= 3.6 && q.z1 - q.z0 <= 3.6) L.push(q); }
  return { flags, things: L.sort((a, b) => b.h - a.h) };
}
// whose cloth or pole is this triangle?
function flagAt(flags, P, cloth) { if (!flags.length) return null; const x = (P[0][0] + P[1][0] + P[2][0]) / 3, z = (P[0][2] + P[1][2] + P[2][2]) / 3; let f = null, d = cloth ? 9 : .1; for (const q of flags) { const e = Math.hypot(q.x - x, q.z - z); if (e < d) { d = e; f = q; } } return f && (cloth || P.every(p => Math.hypot(p[0] - f.x, p[2] - f.z) < .13)) ? f : null; }

/** nodes: [{ name, pos, geo }] of the finished model; more nodes than the first one are moving parts (radar, turret) and become pieces of their own */
export function plan(nodes, seed = 7) {
  const R = rng(seed + 11), H = above(nodes.slice(0, 1)), of = new Int32Array(N * N).fill(-1), L = [], stack = [];
  // plateaus: neighbouring cells of nearly the same height
  for (let i = 0; i < N * N; i++) {
    if (H[i] < 1.5 || of[i] >= 0) continue; const id = L.length, q = { n: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, hs: [], top: 0 }; L.push(q); stack.push(i); of[i] = id;
    while (stack.length) { const j = stack.pop(), x = j % N, z = j / N | 0, h = H[j]; q.n++; q.hs.push(h); q.top = Math.max(q.top, h); q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, x); q.z0 = Math.min(q.z0, z); q.z1 = Math.max(q.z1, z);
      for (const k of [x > 0 ? j - 1 : -1, x < N - 1 ? j + 1 : -1, z > 0 ? j - N : -1, z < N - 1 ? j + N : -1]) if (k >= 0 && of[k] < 0 && H[k] >= 1.5 && Math.abs(H[k] - h) <= .62) { of[k] = id; stack.push(k); } }
  }
  const box = q => ({ x0: (q.x0 - N / 2) * D, x1: (q.x1 + 1 - N / 2) * D, z0: (q.z0 - N / 2) * D, z1: (q.z1 + 1 - N / 2) * D }), area = b => (b.x1 - b.x0) * (b.z1 - b.z0), inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
  const blocks = [], tips = [], poles = [];
  for (const q of L) { q.b = box(q); q.a = q.n * D * D; q.hs.sort((a, b) => a - b); q.h = q.hs[q.hs.length >> 1]; }
  L.sort((a, b) => b.a - a.a); const whole = L.reduce((s, q) => s + q.a, 0);
  for (const q of L) {
    const b = q.b, w = b.x1 - b.x0, d = b.z1 - b.z0; let on = null; for (const k of blocks) if (inter(b, k) > area(b) * .55 && (!on || k.h > on.h)) on = k;
    if (q.a >= Math.max(5, whole * .035) && Math.min(w, d) >= 1.9 && q.a > area(b) * .42) {
      if (on && q.h < on.h + .7) continue;                                             // a balcony or a lower ledge of the same body
      if (on && (q.a < area(on) * .3 || on.h - on.y0 > 6.2)) {                          // a tank, a stair house; on a tower everything on the roof comes down as one piece
        if (tips.length < 5) tips.push({ ...b, h: q.top, y: on.h, on }); continue; }
      const h = q.h, y0 = on ? on.h : BASE; blocks.push({ ...b, h, y0, w, d, on, peak: q.top });
    } else if (on && q.top > on.h + .8 && q.a >= .5) { if (tips.length < 5) tips.push({ ...b, h: q.top, y: on.h, on }); }
    else if (!on && q.top > 2.6 && q.a < 5 && poles.length < 4) poles.push({ ...b, h: q.top, y: BASE });
  }
  if (!blocks.length) { let b = null; for (const q of L) if (!b || q.a > b.a) b = q; if (!b) return null; const k = b.b; blocks.push({ ...k, h: b.h, y0: BASE, w: k.x1 - k.x0, d: k.z1 - k.z0, on: null, peak: b.top }); }
  if (blocks.length > 4) { blocks.length = 4; }
  for (const t of [...tips]) if (!blocks.includes(t.on)) tips.splice(tips.indexOf(t), 1);
  for (const b of blocks) if (b.on && !blocks.includes(b.on)) { b.on = null; b.y0 = BASE; }

  const atop = (x, z) => { let b = null; for (const q of blocks) if (x > q.x0 - .3 && x < q.x1 + .3 && z > q.z0 - .3 && z < q.z1 + .3 && (!b || q.h > b.h)) b = q; return b; }, fine = thin(nodes[0], atop, [...tips, ...poles]);
  for (const q of fine.things) if (q.on) { if (tips.length < 9) tips.push({ ...q, y: q.on.h }); } else if (poles.length < 8) poles.push({ ...q, y: BASE });
  const parts = [{ kind: 'still', piv: [0, 0, 0] }], add = p => { p.i = parts.length; parts.push(p); return p.i; }, room = () => MAXP - parts.length;
  const chunkMax = Math.max(2, Math.round(9 / blocks.length));
  blocks.forEach((b, bi) => {
    b.skin = [0, 1, 2, 3].map(s => skin(nodes[0].geo, nodes[0].pos, b, s));
    b.i = bi; b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2; const rise = b.h - b.y0, ns = Math.max(1, Math.round(rise / 3)); b.rise = rise; b.tall = rise > 6.2; b.floors = b.tall ? clamp(Math.round(rise / 2.2), 3, 7) : ns;
    b.core = 0; b.walls = []; b.roof = []; b.storeys = []; b.chunks = [];
    if (b.tall) {
      // floor upon floor: every storey is one ring of walls with its slab, large ones in two halves
      const n = b.floors, sh = rise / n, halves = Math.max(b.w, b.d) > 6.5 && room() > n * 2 + 8 + (blocks.length - bi - 1) * 13 ? 2 : 1, ax = b.w >= b.d ? 0 : 1; b.sh = sh; b.halves = halves;
      b.split = [ax ? .16 : 1, ax ? 1 : .16].map((v, i) => (R() < .5 && (i ? !ax : ax) ? -v : v)); b.splitC = b.cx * b.split[0] + b.cz * b.split[1] + (R() - .5) * .8;
      for (let k = 0; k < n; k++) for (let s = 0; s < halves; s++) { const off = halves > 1 ? (s ? 1 : -1) * (ax ? b.d : b.w) / 4 : 0; b.storeys.push(add({ kind: 'storey', b: bi, k, s, piv: [b.cx + (ax ? 0 : off), b.y0 + k * sh, b.cz + (ax ? off : 0)], sh })); }
      const l = ax ? 1 : 0, c = [l ? 1 : (R() - .5) * .5, l ? (R() - .5) * .5 : 1]; b.cuts = halves > 1 ? [[...b.split, b.splitC], [...c, b.cx * c[0] + b.cz * c[1] + (R() - .5)]] : [[...c, b.cx * c[0] + b.cz * c[1] + (R() - .5)]]; b.roofOf = new Map();
    } else {
      b.core = add({ kind: 'core', b: bi, piv: [b.cx, b.y0, b.cz] });
      // the roof breaks along two or three crooked lines
      const long = Math.max(b.w, b.d), ax = b.w >= b.d ? 0 : 1, C = []; const line = (nx, nz, at) => { const l = Math.hypot(nx, nz); nx /= l; nz /= l; C.push([nx, nz, b.cx * nx + b.cz * nz + at]); }, j = () => (R() - .5) * .5;
      if (long > 1.7 * Math.min(b.w, b.d)) { for (const o of [-1, 1]) line(ax ? j() : 1, ax ? 1 : j(), o * long * .17 + j()); } else if (b.w * b.d < 14) line(1, j() * 2, j()); else { line(1, j(), j()); line(j(), 1, j() * 2); }
      b.cuts = C; b.roofOf = new Map();
    }
    // walls: every side in lengths of three or four units, each with a jagged foot that stays
    for (let s = 0; s < 4; s++) {
      const [nx, nz] = SIDES4[s], len = nx ? b.d : b.w, n = b.tall ? 1 : clamp(Math.round(len / 3.7), 1, blocks.length > 2 ? 2 : 4), a0 = nx ? b.z0 : b.x0, W = { s, a0, a1: a0 + len, len, off: nx > 0 ? b.x1 : nx < 0 ? -b.x0 : nz > 0 ? b.z1 : -b.z0, segs: [] }; b.walls.push(W); let at = a0;
      for (let i = 0; i < n; i++) { const e = i === n - 1 ? a0 + len : a0 + (i + 1) * len / n + (R() - .5) * .7, foot = Math.min(rise * .42, .35 + R() * 1.15), m = at + (e - at) * (.35 + .3 * R()); const g = { a0: at, a1: e, m, y: [foot + R() * .5, foot * .45, foot + R() * .4].map(v => b.y0 + clamp(v, .22, rise * .5)), part: 0 };
        if (!b.tall) { const c = (at + e) / 2; g.foot = Math.min(...g.y); g.part = add({ kind: 'wall', b: bi, side: s, len: e - at, high: b.h - g.foot, piv: nx ? [W.off * nx, g.foot, c] : [c, g.foot, W.off * nz] }); } W.segs.push(g); at = e; }
    }
    // pieces that a hit knocks off: bites out of the edge of the roof with the parapet, and bays of the wall below it
    const order = [0, 1, 0, 3, 2, 1, 0, 3, 2, 1, 2, 3], used = [0, 0, 0, 0];
    for (const s of order) {
      if (b.chunks.length >= chunkMax || room() < 6 + (blocks.length - bi - 1) * 14) break; const W = b.walls[s], [nx, nz] = SIDES4[s], slot = used[s]++; if ((slot + 1) * 2.4 > W.len + .3) continue;
      const w0 = Math.min(W.len * .42, 1.5 + R() * 1.1), tall = Math.min(rise * .45, 1.0 + R() * .8), low = b.tall && slot % 2 === 1, yc = low ? b.y0 + (1 + (R() * (b.floors - 2) | 0)) * b.sh + .35 : b.h - tall, y1 = low ? yc + Math.min(b.sh - .6, 2) : b.peak + .5, c0 = clamp(W.a0 + W.len * (slot === 0 ? .06 + .3 * R() : slot === 1 ? .94 - .3 * R() : .5), W.a0 + w0 / 2 + .02, W.a1 - w0 / 2 - .02), deep = low ? .75 : .95;
      // the bite stays within its length of wall and takes the rest of it along when that would only be a post
      const g = b.tall ? { a0: W.a0, a1: W.a1 } : W.segs.find(q => c0 < q.a1) || W.segs[W.segs.length - 1]; let c1 = Math.max(g.a0 + .01, c0 - w0 / 2), c2 = Math.min(g.a1 - .01, c0 + w0 / 2); if (c1 - g.a0 < .75) c1 = g.a0 - (g.a0 === W.a0 ? .6 : 0); if (g.a1 - c2 < .75) c2 = g.a1 + (g.a1 === W.a1 ? .6 : 0); if (c2 - c1 < .9) continue; const w = c2 - c1, c = (c1 + c2) / 2;
      const lo = W.off - deep, hi = W.off + 1.1, bx = nx ? (nx > 0 ? [lo, hi] : [-hi, -lo]) : [c1, c2], bz = nz ? (nz > 0 ? [lo, hi] : [-hi, -lo]) : [c1, c2], h = Math.min(y1, b.h) - yc;
      if (b.chunks.some(q => q.x0 < bx[1] && q.x1 > bx[0] && q.z0 < bz[1] && q.z1 > bz[0] && q.y0 < y1 && q.y1 > yc)) continue;
      if (![-.3, 0, .3].every(f => [.55, 1.15].every(t => topAt(H, nx ? (W.off - t) * nx : c + f * w, nx ? c + f * w : (W.off - t) * nz) > b.h - .8))) continue;   // a terrace or a stair, no wall
      const q = { x0: bx[0], x1: bx[1], z0: bz[0], z1: bz[1], y0: yc, y1, w, h, side: s, c, low, deep }; const own = b.tall ? b.storeys[clamp(Math.floor((yc + h / 2 - b.y0) / b.sh), 0, b.floors - 1) * b.halves + (b.halves > 1 && ((q.x0 + q.x1) / 2 * b.split[0] + (q.z0 + q.z1) / 2 * b.split[1]) > b.splitC ? 1 : 0)] : W.segs.find(g => c < g.a1 || g === W.segs[W.segs.length - 1]).part;
      q.part = add({ kind: 'chunk', b: bi, side: s, w, h, own, low, piv: nx ? [(W.off - .15) * nx, yc + h / 2, c] : [c, yc + h / 2, (W.off - .15) * nz] }); b.chunks.push(q);
    }
  });
  for (const b of blocks) { const n = b.cuts.length, near = !b.tall && n === 2 && Math.abs(b.cuts[0][0] * b.cuts[1][0] + b.cuts[0][1] * b.cuts[1][1]) > .7;
    for (let m = 0; m < 1 << n; m++) { if (near && m === 2) continue; const P = roofPiece(b, m); if (P.length < 3) continue; let x = 0, z = 0; for (const p of P) { x += p[0] / P.length; z += p[1] / P.length; } if (room() < 6) { b.roofOf.set(m, b.roof[0]); continue; } const i = add({ kind: 'roof', b: b.i, piv: [x, b.h - .2, z], poly: P, own: b.tall ? b.storeys[(b.floors - 1) * b.halves + (b.halves > 1 ? m & 1 : 0)] : undefined }); b.roofOf.set(m, i); b.roof.push(i); } }
  for (const t of tips) { if (room() < 4) break; const b = t.on, x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2; let own = 0; if (b.tall) own = b.storeys[(b.floors - 1) * b.halves + (b.halves > 1 && x * b.split[0] + z * b.split[1] > b.splitC ? 1 : 0)]; else own = b.roofOf.get(maskOf(b, x, z)) ?? b.roof[0]; t.part = add({ kind: 'tip', b: b.i, own, high: t.h - t.y, w: Math.max(t.x1 - t.x0, t.z1 - t.z0), piv: [x, t.y, z] }); }
  for (const t of poles) { if (room() < 3) break; t.part = add({ kind: 'pole', high: t.h - BASE, piv: [(t.x0 + t.x1) / 2, BASE + .1, (t.z0 + t.z1) / 2] }); }
  for (const f of fine.flags) { if (room() < 2) break; const b = atop(f.x, f.z), on = b && f.y0 > b.h - .9 ? b : null, l = Math.hypot(f.e[0], f.e[2]) || 1; let own = 0; if (on) own = on.tall ? on.storeys[(on.floors - 1) * on.halves + (on.halves > 1 && f.x * on.split[0] + f.z * on.split[1] > on.splitC ? 1 : 0)] : on.roofOf.get(maskOf(on, f.x, f.z)) ?? on.roof[0]; f.part = add({ kind: 'flag', b: on ? on.i : -1, own, high: f.top - f.y0, w: .6, cloth: [f.e[0] / l, f.e[2] / l], piv: [f.x, f.y0, f.z] }); }
  const moving = nodes.slice(1).map((nd, i) => { if (room() < 1) return 0; let on = null; for (const b of blocks) if (nd.pos[0] > b.x0 - .3 && nd.pos[0] < b.x1 + .3 && nd.pos[2] > b.z0 - .3 && nd.pos[2] < b.z1 + .3 && nd.pos[1] > b.y0 + .8 && (!on || b.h > on.h)) on = b; let own = 0; if (on) own = on.tall ? on.storeys[on.storeys.length - 1] : on.roofOf.get(maskOf(on, nd.pos[0], nd.pos[2])) ?? on.roof[0]; if (!nd.geo.boundingBox) nd.geo.computeBoundingBox(); const bb = nd.geo.boundingBox; return add({ kind: 'node', node: i + 1, b: on ? on.i : -1, own, high: Math.max(.6, bb.max.y), w: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), piv: [...nd.pos] }); });
  let r = 0, top = 0; for (const b of blocks) { r = Math.max(r, Math.hypot(Math.max(Math.abs(b.x0), Math.abs(b.x1)), Math.max(Math.abs(b.z0), Math.abs(b.z1)))); top = Math.max(top, b.h); }
  return { H, blocks, tips: tips.filter(t => t.part), poles: poles.filter(t => t.part), flags: fine.flags.filter(f => f.part), parts, moving, r, top };
}
const maskOf = (b, x, z) => { let m = 0; b.cuts.forEach(([nx, nz, c], i) => { if (x * nx + z * nz > c) m |= 1 << i; }); return m; };
// outline of one piece of the roof: the rectangle of the block between the lines
function roofPiece(b, m) {
  let P = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
  b.cuts.forEach(([nx, nz, c], i) => { const s = m >> i & 1 ? 1 : -1, O = []; for (let k = 0; k < P.length; k++) { const a = P[k], e = P[(k + 1) % P.length], da = (a[0] * nx + a[1] * nz - c) * s, de = (e[0] * nx + e[1] * nz - c) * s; if (da >= 0) O.push(a); if (da * de < 0) { const f = da / (da - de); O.push([a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f]); } } P = O; });
  return P;
}

// ---- the knife
class Out {
  constructor(n) { this.a = new Float32Array(n * STRIDE); this.p = new Float32Array(n); this.n = 0; }
  room(k) { if ((this.n + k) * STRIDE <= this.a.length) return; const a = new Float32Array(Math.max(this.a.length * 1.6 | 0, (this.n + k) * STRIDE)), p = new Float32Array(a.length / STRIDE | 0); a.set(this.a.subarray(0, this.n * STRIDE)); p.set(this.p.subarray(0, this.n)); this.a = a; this.p = p; }
  poly(P, part) { this.room(P.length * 3); for (let k = 1; k + 1 < P.length; k++) for (const v of [P[0], P[k], P[k + 1]]) { this.a.set(v, this.n * STRIDE); this.p[this.n++] = part; } }
}
// a polygon cut by a plane: [what lies on the + side, the rest]; whole polygons are passed on as they are
function split(P, d) {
  let lo = 1e9, hi = -1e9; const E = []; for (const v of P) { const e = d(v); E.push(e); if (e < lo) lo = e; if (e > hi) hi = e; } if (lo >= -1e-4) return [P, null]; if (hi <= 1e-4) return [null, P]; const A = [], B = [];
  for (let k = 0; k < P.length; k++) { const j = (k + 1) % P.length, a = E[k], b = E[j]; if (a >= 0) A.push(P[k]); if (a <= 0) B.push(P[k]); if (a * b < 0) { const f = a / (a - b), u = P[k], w = P[j], m = new Float32Array(STRIDE); for (let i = 0; i < STRIDE; i++) m[i] = u[i] + (w[i] - u[i]) * f; m[10] = u[10]; A.push(m); B.push(m); } }
  return [A.length > 2 ? A : null, B.length > 2 ? B : null];
}
const topAt = (H, x, z) => { const i = Math.floor(x / D + N / 2), j = Math.floor(z / D + N / 2); return i < 0 || j < 0 || i >= N || j >= N ? -9 : H[j * N + i]; };
// a plate over all cells of the grid for which has(x, z) is true: large rectangles, a rim only where the plate really ends. Its stepped edge reads as a broken one
function plate(out, b, y, t, part, has, top, rim, under) {
  const i0 = Math.floor(b.x0 / D), i1 = Math.ceil(b.x1 / D), j0 = Math.floor(b.z0 / D), j1 = Math.ceil(b.z1 / D), w = i1 - i0, h = j1 - j0, on = new Uint8Array(w * h); let any = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (has((i + i0 + .5) * D, (j + j0 + .5) * D)) { on[j * w + i] = 1; any++; } if (!any) return 0;
  const X = i => clamp((i + i0) * D, b.x0 + .03, b.x1 - .03), Z = j => clamp((j + j0) * D, b.z0 + .03, b.z1 - .03), q = (P, nx, ny, nz, c) => { const L = P.map(p => { const v = new Float32Array(STRIDE); v[0] = p[0]; v[1] = p[1]; v[2] = p[2]; v[3] = nx; v[4] = ny; v[5] = nz; v[6] = c[0]; v[7] = c[1]; v[8] = c[2]; v[10] = 2; return v; }); const a = P[0], e = P[1], f = P[2], u = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], g = [f[0] - a[0], f[1] - a[1], f[2] - a[2]], s = (u[1] * g[2] - u[2] * g[1]) * nx + (u[2] * g[0] - u[0] * g[2]) * ny + (u[0] * g[1] - u[1] * g[0]) * nz; out.poly(s < 0 ? L.reverse() : L, part); };
  const used = on.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (!used[j * w + i]) continue; let a = i; while (a < w && used[j * w + a]) a++; let e = j + 1; full: while (e < h) { for (let k = i; k < a; k++) if (!used[e * w + k]) break full; e++; } for (let m = j; m < e; m++) used.fill(0, m * w + i, m * w + a); const x0 = X(i), x1 = X(a), z0 = Z(j), z1 = Z(e); q([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], 0, 1, 0, top); if (under) q([[x0, y + t, z0], [x1, y + t, z0], [x1, y + t, z1], [x0, y + t, z1]], 0, -1, 0, under); }
  const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && on[j * w + i]; for (let j = 0; j <= h; j++) for (const s of [-1, 1]) for (let i = 0; i < w; i++) if (at(i, s > 0 ? j - 1 : j) && !at(i, s > 0 ? j : j - 1)) { let a = i; while (a < w && at(a, s > 0 ? j - 1 : j) && !at(a, s > 0 ? j : j - 1)) a++; const z = Z(j), x0 = X(i), x1 = X(a); q([[x0, y, z], [x1, y, z], [x1, y + t, z], [x0, y + t, z]], 0, 0, s, rim); i = a; }
  for (let i = 0; i <= w; i++) for (const s of [-1, 1]) for (let j = 0; j < h; j++) if (at(s > 0 ? i - 1 : i, j) && !at(s > 0 ? i : i - 1, j)) { let a = j; while (a < h && at(s > 0 ? i - 1 : i, a) && !at(s > 0 ? i : i - 1, a)) a++; const x = X(i), z0 = Z(j), z1 = Z(a); q([[x, y, z0], [x, y, z1], [x, y + t, z1], [x, y + t, z0]], s, 0, 0, rim); j = a; }
  return any;
}
// how high the roof is over these cells: nearly the lowest of it, so that a plate put there does not come through the roofing
function deckOf(H, b, has, h) { const L = []; for (let z = Math.floor(b.z0 / D) * D + D / 2; z < b.z1; z += D) for (let x = Math.floor(b.x0 / D) * D + D / 2; x < b.x1; x += D) if (has(x, z)) L.push(topAt(H, x, z)); if (!L.length) return h; L.sort((p, q) => p - q); return Math.min(h, L[L.length * .12 | 0]); }
const mid = (P, i) => { let s = 0; for (const v of P) s += v[i]; return s / P.length; };

// closed block of concrete between two faces: poly A (list of [x, y, z]) and the same shifted by t. The rim is the pale, freshly broken edge
function slab(out, A, t, part, face, rim, back = face) {
  const n = A.length, v = (p, nx, ny, nz, c) => { const q = new Float32Array(STRIDE); q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[3] = nx; q[4] = ny; q[5] = nz; q[6] = c[0]; q[7] = c[1]; q[8] = c[2]; q[10] = 2; return q; };
  const B = A.map(p => [p[0] + t[0], p[1] + t[1], p[2] + t[2]]), l = Math.hypot(...t) || 1, m = t.map(k => k / l);
  let nx = 0, ny = 0, nz = 0; for (let i = 0; i < n; i++) { const a = A[i], b = A[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } const same = nx * t[0] + ny * t[1] + nz * t[2] > 0;   // does A already face the way t points?
  const fa = A.map(p => v(p, -m[0], -m[1], -m[2], face)), fb = B.map(p => v(p, m[0], m[1], m[2], back)); out.poly(same ? fa.reverse() : fa, part); out.poly(same ? fb : fb.reverse(), part);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = A[i], b = A[j], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2]; let x = ey * t[2] - ez * t[1], y = ez * t[0] - ex * t[2], z = ex * t[1] - ey * t[0]; const k = (same ? 1 : -1) / (Math.hypot(x, y, z) || 1); x *= k; y *= k; z *= k; const q = [a, b, B[j], B[i]].map(p => v(p, x, y, z, rim)); out.poly(same ? q : q.reverse(), part); }
}
const boxOf = (out, x0, x1, y0, y1, z0, z1, part, face, rim) => slab(out, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, y1 - y0, 0], part, face, rim);
// a bent bar of steel sticking out of a broken edge
function bar(out, p, d, part, R) {
  part += HID;
  const l = Math.hypot(...d), u = Math.abs(d[1]) < l * .8 ? [0, 1, 0] : [1, 0, 0], x = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], k = .042 / (Math.hypot(...x) || 1), a = x.map(v => v * k), e = p.map((v, i) => v + d[i] * .55), f = e.map((v, i) => v + d[i] * .45 + (R() - .5) * l * .4 - (i === 1 ? l * .14 : 0)), y = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]].map(v => v / l);
  for (const [s, t] of [[p, e], [e, f]]) { const ring = c => [0, 1, 2].map(i => { const g = i * 2.0944; return c.map((v, j) => v + a[j] * Math.cos(g) + y[j] * Math.sin(g)); }), A = ring(s), B = ring(t); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, g = i * 2.0944 + 1.047, n = a.map((v, q) => (v * Math.cos(g) + y[q] * Math.sin(g)) / .042), v = q => { const o = new Float32Array(STRIDE); o.set(q); o.set(n, 3); o.set(RUST, 6); o[10] = 1; return o; }; out.poly([v(A[i]), v(B[i]), v(B[j]), v(A[j])], part); } }
}

/** the whole cut at once */
export function cut(nodes, pl, far = false) { const g = cutting(nodes, pl, far); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** the same in short steps (a few hundred triangles each), so that it fits into the idle time between two pictures. far: no bars, seen from high up */
export function* cutting(nodes, pl, far = false) {
  const g0 = nodes[0].geo, uvs = nodes.some(n => n.geo.attributes.uv), cnt = nodes.reduce((s, n) => s + (n.geo.index ? n.geo.index.count : n.geo.attributes.position.count), 0), out = new Out((cnt * 1.5 | 0) + 4000), R = rng(5), B = pl.blocks;
  const T = [0, 1, 2].map(() => new Float32Array(STRIDE)), at = pl.parts;
  const read = (g, i, o, v) => { const a = g.attributes, p = a.position.array, n = a.normal.array, c = a.color.array; v[0] = p[i * 3] + o[0]; v[1] = p[i * 3 + 1] + o[1]; v[2] = p[i * 3 + 2] + o[2]; v[3] = n[i * 3]; v[4] = n[i * 3 + 1]; v[5] = n[i * 3 + 2]; v[6] = c[i * 3]; v[7] = c[i * 3 + 1]; v[8] = c[i * 3 + 2]; v[9] = a.glow ? a.glow.array[i] : 0; v[10] = a.surf ? a.surf.array[i] : 2; if (a.uv) { v[11] = a.uv.array[i * 2]; v[12] = a.uv.array[i * 2 + 1]; } };
  nodes.forEach((nd, k) => { if (!k || !pl.moving[k - 1]) return; const n = nd.geo.index ? nd.geo.index.count : nd.geo.attributes.position.count, ix = nd.geo.index?.array; for (let i = 0; i < n; i += 3) { for (let j = 0; j < 3; j++) read(nd.geo, ix ? ix[i + j] : i + j, nd.pos, T[j]); out.poly(T, pl.moving[k - 1]); } });
  // where the outer face of every wall really is: most of its surface that looks outwards lies there or further out
  const depth = B.map(() => [0, 1, 2, 3].map(() => []));
  const ix = g0.index?.array, n0 = ix ? ix.length : g0.attributes.position.count, o0 = nodes[0].pos;
  const blockAt = (x, y, z) => { let b = null; for (const q of B) if (x > q.x0 - .55 && x < q.x1 + .55 && z > q.z0 - .55 && z < q.z1 + .55 && y > q.y0 - .05 && (!b || q.y0 > b.y0 || (q.y0 === b.y0 && y > b.h && q.h > b.h))) b = q; return b; };
  const small = P => { for (const q of [...pl.tips, ...pl.poles]) { const y = mid(P, 1); if (y < q.y + (q.on ? .06 : .02) || y > q.h + .3) continue; const x = mid(P, 0), z = mid(P, 2); if (x > q.x0 - .3 && x < q.x1 + .3 && z > q.z0 - .3 && z < q.z1 + .3) return q.part; } return 0; };
  const roofing = (b, up) => { let Q = [up]; for (const [nx, nz, c] of b.cuts) { const M = []; for (const p of Q) for (const r of split(p, v => v[0] * nx + v[2] * nz - c)) if (r) M.push(r); Q = M; } for (const p of Q) out.poly(p, b.roofOf.get(maskOf(b, mid(p, 0), mid(p, 2))) ?? b.roof[0]); };
  for (let i = 0; i < n0; i += 3) {
    if (i % 900 === 0) yield;
    for (let j = 0; j < 3; j++) read(g0, ix ? ix[i + j] : i + j, o0, T[j]); const y = mid(T, 1), hi = Math.max(T[0][1], T[1][1], T[2][1]); if (hi < BASE + .02) { out.poly(T, 0); continue; } const fl = flagAt(pl.flags, T, T[0][10] > 29.5 && T[0][10] < 31.5 && T[0][11] > 3.9); if (fl) { out.poly(T, fl.part); continue; }
    const s = small(T); if (s) { out.poly(T, s); continue; } const b = blockAt(mid(T, 0), y, mid(T, 2)); if (!b) { out.poly(T, 0); continue; }
    let L = [T];
    // bites first: what lies inside their box belongs to them
    for (const q of b.chunks) { const M = []; for (const P of L) {
      let I = P; const cutBy = d => { if (!I) return; const [a, r] = split(I, d); if (r) M.push(r); I = a; };
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of P) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]); }
      if (x1 <= q.x0 || x0 >= q.x1 || y1 <= q.y0 || y0 >= q.y1 || z1 <= q.z0 || z0 >= q.z1) { M.push(P); continue; }
      cutBy(v => v[0] - q.x0); cutBy(v => q.x1 - v[0]); cutBy(v => v[2] - q.z0); cutBy(v => q.z1 - v[2]); cutBy(v => v[1] - q.y0); cutBy(v => q.y1 - v[1]); if (I) out.poly(I, q.part);
    } L = M; }
    for (const P0 of L) {
      const x = mid(P0, 0), z = mid(P0, 2), e = [b.z1 - z, b.x1 - x, z - b.z0, x - b.x0]; let side = 0; for (let k = 1; k < 4; k++) if (e[k] < e[side]) side = k; const W = b.walls[side], along = SIDES4[side][0] ? 2 : 0;
      { const [nx, nz] = SIDES4[side], u = T[0][3] * nx + T[0][5] * nz; if (u > .8 && e[side] < 1.4 && y > b.y0 + .5 && y < b.h - .5) { const S = Math.hypot((T[1][1] - T[0][1]) * (T[2][along] - T[0][along]) - (T[2][1] - T[0][1]) * (T[1][along] - T[0][along])); depth[b.i][side].push([e[side], S]); } }
      const foot = (P, low) => {                                                       // the jagged line above which the wall breaks off
        let Q = [P]; for (const g of W.segs.slice(0, -1)) { const M = []; for (const p of Q) for (const r of split(p, v => v[along] - g.a1)) if (r) M.push(r); Q = M; }
        for (const p of Q) { const c = mid(p, along), g = W.segs.find(q => c < q.a1) || W.segs[W.segs.length - 1]; if (Math.min(...p.map(v => v[1])) >= Math.max(...g.y)) { low(p, g.part); continue; }
          for (const r of split(p, v => v[along] - g.m)) { if (!r) continue; const right = mid(r, along) > g.m, [ya, yb, a, w] = right ? [g.y[1], g.y[2], g.m, g.a1 - g.m] : [g.y[0], g.y[1], g.a0, g.m - g.a0], [up, dn] = split(r, v => v[1] - (ya + (yb - ya) * clamp((v[along] - a) / Math.max(.2, w), -.1, 1.1))); if (up) low(up, g.part); if (dn) out.poly(dn, b.on ? g.part : 0); } }
      };
      if (b.tall) {
        const [up, body] = split(P0, v => v[1] - (b.h - .42)); if (up) roofing(b, up); if (!body) continue;
        const store = P => { const k = clamp(Math.floor((mid(P, 1) - b.y0) / b.sh), 0, b.floors - 1); if (b.halves < 2) { out.poly(P, b.storeys[k]); return; } split(P, v => v[0] * b.split[0] + v[2] * b.split[1] - b.splitC).forEach((r, s) => { if (r) out.poly(r, b.storeys[k * 2 + (s ? 0 : 1)]); }); };
        let Q = [body]; for (let k = 1; k < b.floors; k++) { const M = []; for (const p of Q) for (const r of split(p, v => v[1] - b.y0 - k * b.sh)) if (r) M.push(r); Q = M; }
        for (const p of Q) if (!b.on && mid(p, 1) < b.y0 + b.sh) foot(p, r => store(r)); else store(p); continue;
      }
      const [up, wall] = split(P0, v => v[1] - (b.h - .42));
      if (up) roofing(b, up);
      // floors and ceilings of the inside do not hang on a falling wall like a sail: only a hand's breadth of them goes with it
      if (wall) { const [nx, nz] = SIDES4[side], fl = Math.abs(T[0][4]) > .5, [out2, inn2] = split(wall, v => v[0] * nx + v[2] * nz - (W.off - (fl ? .6 : 1.9))); if (inn2) out.poly(inn2, mid(inn2, 1) < b.y0 + .5 ? 0 : b.core); if (out2) foot(out2, (r, part) => out.poly(r, part)); }
    }
  }
  // ---- the inside: backs, slabs, bars, the burnt floor
  const tone = [.4, .385, .35];
  for (const b of B) {
    yield;
    const off = b.walls.map((W, s) => { const L = depth[b.i][s].sort((a, c) => c[0] - a[0]), all = L.reduce((q, v) => q + v[1], 0); let q = 0; for (const [e, S] of L) { q += S; if (q > all * .22) return W.off - Math.min(1.2, e) - .06; } return W.off - .4; }); b.face = off;
    const x0 = -off[3], x1 = off[1], z0 = -off[2], z1 = off[0], th = .24;
    if (!b.on) { boxOf(out, x0 + .02, x1 - .02, BASE - .2, BASE + .03, z0 + .02, z1 - .02, HID, CHAR, CHAR); }
    const pt = (s, a, y, d) => { const [nx, nz] = SIDES4[s]; return nx ? [d * nx, y, a] : [a, y, d * nz]; }, inn = s => { const [nx, nz] = SIDES4[s]; return [-nx * th, 0, -nz * th]; };
    b.walls.forEach((W, s) => { const lo = SIDES4[s][0] ? z0 : x0, hi = SIDES4[s][0] ? z1 : x1;
      // how high the building stands just behind the face: no back where there is a yard, a stair or a terrace
      const back = a => { const p = pt(s, a, 0, off[s] - .55), y = topAt(pl.H, p[0], p[2]); return y > b.h - .7 ? 9 : y; };
      W.segs.forEach((g, gi) => {
        const a0 = Math.max(lo, g.a0), a1 = Math.min(hi, g.a1), m = clamp(g.m, a0 + .05, a1 - .05); if (a1 - a0 < .3) return;
        const yf = a => (a < m ? g.y[0] + (g.y[1] - g.y[0]) * (a - a0) / (m - a0) : g.y[1] + (g.y[2] - g.y[1]) * (a - m) / (a1 - m)), bays = []; for (let a = a0; a < a1 - .02;) { const e = a + D > a1 - .2 ? a1 : a + D, y = Math.min(b.h, back((a + e) / 2) - .12), l = bays[bays.length - 1]; if (l && Math.abs(l[2] - y) < .35) { l[1] = e; l[2] = Math.min(l[2], y); } else bays.push([a, e, y]); a = e; }
        const foot = (p, r) => { const A = [pt(s, p, yf(p), off[s])]; if (m > p + .05 && m < r - .05) A.push(pt(s, m, yf(m), off[s])); A.push(pt(s, r, yf(r), off[s])); return A; };
        if (!b.on) for (const [p, r, y] of bays) { if (y < 1) continue; const A = [pt(s, p, BASE, off[s]), pt(s, r, BASE, off[s]), pt(s, r, Math.min(y, yf(r)), off[s])]; if (m > p + .05 && m < r - .05) A.push(pt(s, m, Math.min(y, yf(m)), off[s])); A.push(pt(s, p, Math.min(y, yf(p)), off[s])); slab(out, A, inn(s), HID, CONC, PALE); }
        if (!b.tall) { const holes = b.chunks.filter(q => q.side === s && q.c > g.a0 && q.c < g.a1), top = b.h - .4;     // the back of the wall leaves the bites open
          let L = bays; for (const q of holes) { const M = []; for (const [p, r, y] of L) { const u = q.c - q.w / 2, w = q.c + q.w / 2; if (w <= p || u >= r) { M.push([p, r, y]); continue; } if (u - p > .08) M.push([p, u, y]); M.push([Math.max(p, u), Math.min(r, w), Math.min(y, q.y0)]); if (r - w > .08) M.push([w, r, y]); } L = M; }
          for (const [p, r, y] of L) { const t = Math.min(y, top); if (t < Math.max(yf(p), yf(r), m > p && m < r ? yf(m) : 0) + .1) continue; const A = foot(p, r); A.push(pt(s, r, t, off[s]), pt(s, p, t, off[s])); slab(out, A, inn(s), g.part + HID, CONC, PALE, PAINT[R() * 5 | 0]);
            // the side of the rooms: windows, the edge of a floor, a stump of an inner wall
            const y0 = Math.max(yf(p), yf(r)), [nx, nz] = SIDES4[s], ins = (a, e, u, w, d, c) => slab(out, [pt(s, a, u, off[s] - th + .01), pt(s, e, u, off[s] - th + .01), pt(s, e, w, off[s] - th + .01), pt(s, a, w, off[s] - th + .01)], [-nx * d, 0, -nz * d], g.part + HID, c, PALE);
            if (far || r - p < 1.5) continue; for (let y = b.y0; y < t - 1.6; y += 2.6) { if (y > y0) ins(p + .1 * R(), r - .5 * R(), y - .12, y + .1, .2 + .2 * R(), PALE); for (let a = p + .45 + .4 * R(); a < r - .9; a += 1.6 + .5 * R()) if (y + .8 > y0 && y + 1.7 < t) ins(a, a + .75, y + .8, y + 1.65, .03, DARK); }
            const f = p + (r - p) * (.3 + .4 * R()); if (t - y0 > 1.2) ins(f, f + .16, y0 + .2, t - .5 * R(), .4 + .5 * R(), CONC); }
          if (!far) for (let i = 0; i < 4; i++) { const a = a0 + (a1 - a0) * (i + .3 + .4 * R()) / 4, d = pt(s, (R() - .5) * .4, -.45 - .3 * R(), .12); if (back(a) > yf(a) + .8) bar(out, pt(s, a, yf(a) + .05, off[s] - .12), d, g.part, R); }
        }
        if (!far && !b.on && (gi & 1) === 0) for (let i = 0; i < 2; i++) { const a = m + (R() - .5) * (a1 - a0) * .6; bar(out, pt(s, a, g.y[1], off[s] - .12), [(R() - .5) * .3, .5 + .4 * R(), (R() - .5) * .3], 0, R); }
      });
      for (const q of b.chunks) if (q.side === s) { const p0 = Math.max(lo + .02, q.c - q.w / 2 + .02), p1 = Math.min(hi - .02, q.c + q.w / 2 - .02), t = q.low ? q.y1 - .02 : b.h - .06, j = () => (R() - .5) * .22;
        // a crooked outline: it broke, nobody sawed it
        slab(out, [pt(s, p0, q.y0 + .16 + j(), off[s]), pt(s, (p0 + p1) / 2 + j(), q.y0 + .02, off[s]), pt(s, p1, q.y0 + .16 + j(), off[s]), pt(s, p1, t, off[s]), pt(s, p0, t, off[s])], inn(s), q.part + HID, CONC, PALE);
        if (!q.low) { const d = off[s] - q.deep + (W.off - off[s]); slab(out, [pt(s, p0, t, off[s] - th), pt(s, p1, t, off[s] - th), pt(s, p1 - .2, t, d), pt(s, p0 + .25, t, d)], [0, -.22, 0], q.part + HID, CONC, PALE); }
        if (!far) for (let i = 0; i < 3; i++) bar(out, pt(s, p0 + (p1 - p0) * (.2 + .3 * i), q.y0 + .08, off[s] - .1), pt(s, j(), -.45 - .3 * R(), .1), q.part, R);
        // what one sees in the hole: a dark niche with a broken, pale border
        const own = q.part + GAP, r = .1; for (const [a, e] of [[q.c - q.w / 2 - r, q.c - q.w / 2], [q.c + q.w / 2, q.c + q.w / 2 + r]]) slab(out, [pt(s, a, q.y0, off[s] + .09), pt(s, e, q.y0 + .1, off[s] + .09), pt(s, e, t, off[s] + .09), pt(s, a, t, off[s] + .09)], inn(s).map(v => v * 1.6), own, PALE, PALE);
        slab(out, [pt(s, q.c - q.w / 2 - r, q.y0 - .06, off[s] + .1), pt(s, q.c + q.w / 2 + r, q.y0 - .02, off[s] + .1), pt(s, q.c + q.w / 2 + r, q.y0 + .06, off[s] + .1), pt(s, q.c - q.w / 2 - r, q.y0 + .04, off[s] + .1)], inn(s).map(v => v * 1.8), own, PALE, PALE);
      }
    });
    if (b.tall) {
      // the slabs between the storeys, a little uneven at the rim, and a dark inside; walls have a back, so that they are walls and not paper
      const half = (x, z) => (b.halves > 1 && x * b.split[0] + z * b.split[1] > b.splitC ? 1 : 0), box = { x0, x1, z0, z1 };
      for (let k = 0; k < b.floors; k++) for (let s = 0; s < b.halves; s++) {
        const part = b.storeys[k * b.halves + s], y = b.y0 + (k + 1) * b.sh, last = k === b.floors - 1, has = (x, z) => half(x, z) === s && topAt(pl.H, x, z) > y - .9, bite = (x, z) => has(x, z) && !(last && b.chunks.some(q => !q.low && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)), yy = last ? deckOf(pl.H, box, has, y) - .08 : y - .02;
        if (last) for (const i of b.roof) plate(out, box, yy, -.3, i, (x, z) => bite(x, z) && (b.roofOf.get(maskOf(b, x, z)) ?? b.roof[0]) === i, tone, PALE, CONC); else plate(out, box, yy, -.3, part, bite, tone, PALE, CONC); const m = last ? 1.25 : .7; plate(out, box, yy - .32, -(b.sh - .42 - (y - .02 - yy)), part, (x, z) => has(x, z) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([i, j]) => topAt(pl.H, x + i, z + j) > y - .9 && x + i > x0 && x + i < x1 && z + j > z0 && z + j < z1), DARK, DARK);
        if (!far) for (let i = 0; i < 5; i++) { const w = i % 4, [nx, nz] = SIDES4[w], a = R(), px = nx ? (nx > 0 ? x1 : x0) - nx * .3 : x0 + (x1 - x0) * a, pz = nz ? (nz > 0 ? z1 : z0) - nz * .3 : z0 + (z1 - z0) * a; if (has(px, pz)) bar(out, [px, yy - .15, pz], [nx * .8 + (R() - .5) * .4, -.15, nz * .8 + (R() - .5) * .4], part, R); }
      }
    } else {
      const m = 1.15; plate(out, { x0, x1, z0, z1 }, b.h - .85, b.y0 - b.h + .85, b.core + HID, (x, z) => x > x0 + m && x < x1 - m && z > z0 + m && z < z1 - m && topAt(pl.H, x, z) > b.h - .9 && topAt(pl.H, x + m, z) > 1 && topAt(pl.H, x - m, z) > 1 && topAt(pl.H, x, z + m) > 1 && topAt(pl.H, x, z - m) > 1, DARK, DARK); if (x1 - x0 > 2.4 && z1 - z0 > 2.4) { const k = .3; for (const q of b.chunks) { const [nx, nz] = SIDES4[q.side], d = off[q.side] - q.deep - .12, lo = nx ? z0 : x0, hi = nx ? z1 : x1, u = [Math.max(lo + .3, q.c - q.w / 2 - k), Math.min(hi - .3, q.c + q.w / 2 + k)]; slab(out, [pt(q.side, u[0], q.y0 - .3, d), pt(q.side, u[1], q.y0 - .3, d), pt(q.side, u[1], b.h - .3, d), pt(q.side, u[0], b.h - .3, d)], [-nx * .1, 0, -nz * .1], q.part + GAP, DARK, DARK); } }
      const box = { x0, x1, z0, z1 }; for (const i of b.roof) {
        const mine = (x, z) => (b.roofOf.get(maskOf(b, x, z)) ?? b.roof[0]) === i && topAt(pl.H, x, z) > b.h - 1.1, y = deckOf(pl.H, box, mine, b.h) - .07;
        plate(out, box, y, -.3, i, (x, z) => mine(x, z) && !b.chunks.some(q => !q.low && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1), [.33, .32, .29], PALE, CONC);
        const P = at[i].poly; if (!far) for (let k = 0; k < P.length; k++) { const a = P[k], e = P[(k + 1) % P.length], dx = e[1] - a[1], dz = a[0] - e[0], l = Math.hypot(dx, dz); if (l < 1.5) continue; for (const f of [.3, .7]) { const px = a[0] + (e[0] - a[0]) * f, pz = a[1] + (e[1] - a[1]) * f, q = Math.sign((px - at[i].piv[0]) * dx + (pz - at[i].piv[2]) * dz) / l; if (mine(px - dx * q * .4, pz - dz * q * .4)) bar(out, [px - dx * q * .25, y - .15, pz - dz * q * .25], [dx * q * .75, -.1, dz * q * .75], i, R); } }
      }
    }
  }
  yield; const n = out.n, g = new THREE.BufferGeometry(), a = out.a;
  for (const [name, o, k] of [['position', 0, 3], ['normal', 3, 3], ['color', 6, 3], ['glow', 9, 1], ['surf', 10, 1], ['uv', 11, 2]]) { if (name === 'uv' && !uvs) continue; const v = new Float32Array(n * k); for (let i = 0, q = o, t = 0; i < n; i++, q += STRIDE) for (let j = 0; j < k; j++) v[t++] = a[q + j]; g.setAttribute(name, new THREE.BufferAttribute(v, k)); yield; }
  g.setAttribute('aPart', new THREE.BufferAttribute(out.p.slice(0, n), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** the outermost corners of every piece, enough to find out how deep it reaches when it lies on its side: a list of points per piece */
export function corners(g, n) {
  const P = g.attributes.position.array, A = g.attributes.aPart.array, F = g.attributes.surf.array, U = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) U.push([x, y, z]);
  const best = new Float32Array(n * U.length).fill(-1e9), at = new Int32Array(n * U.length).fill(-1); for (let i = 0; i < A.length; i++) { const p = A[i] | 0, f = A[i] - p; if (f > .4 || f && F[i] === 1) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let k = 0; k < U.length; k++) { const u = U[k], d = x * u[0] + y * u[1] + z * u[2], j = p * U.length + k; if (d > best[j]) { best[j] = d; at[j] = i; } } }
  return [...Array(n)].map((_, p) => [...new Set(at.subarray(p * U.length, (p + 1) * U.length))].filter(i => i >= 0).map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]));
}
