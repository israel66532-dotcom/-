// People of the towns: walkers, groups in squares and on the beach, drivers, the demonstration; and where all of them go when the siren sounds.
// Every house has an entrance with a sign, streets and beaches have small public shelters. On alert people run to a door they can reach in time and are gone
// inside; whoever is too far away lies down with his hands over his head. After the all-clear they come out again and go back to what they did.
// Only a picture: the rules know nothing of it (the demonstration is announced by sim.econ.demo, this file only shows it).
import * as THREE from 'three';
import { PSTRIDE as STRIDE } from './world-features.js';
import { createFolk, merge, cyl, box, dress } from './life-folk.js'; import { createScenes } from './life-scenes.js';

const hyp = Math.hypot, PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random, SIZE = 1.12, RUN = 5.6;
const rng = s => () => { let t = s = s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const turnTo = (a, b, m) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + clamp(d, -m, m); };
/** most people alive round the camera, groups in a square, groups on one beach, demonstrators */
export const CROWD = { low: { folk: 250, groups: 14, beach: 14, demo: 64 }, med: { folk: 520, groups: 26, beach: 30, demo: 165 }, high: { folk: 760, groups: 34, beach: 40, demo: 225 }, ultra: { folk: 1000, groups: 42, beach: 50, demo: 300 } };

// ---------- things ----------
const SIGN = 6, WALL = 0xcfc8b8, TEAL = 0x0c7d6a, SOBER = 0x4f7f74, DARK = 0x0d0f12;
const shade = (a, b) => { const L = [[cyl(.05, .05, 2.3, 0, 0, 0, 5), 0xe8e4da, 1]], P = i => [Math.cos(i * PI / 4) * 1.55, Math.sin(i * PI / 4) * 1.55]; for (let i = 0; i < 8; i++) { const p = P(i), q = P(i + 1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.62, 0, q[0], 2.08, q[1], p[0], 2.08, p[1], 0, 2.6, 0, p[0], 2.06, p[1], q[0], 2.06, q[1]], 3)); g.computeVertexNormals(); L.push([g, i & 1 ? a : b, 5]); } return merge(L); };
const GEO = {
  shelter: () => merge([[box(3.4, 2.35, 2.5, 0, 0, 0), WALL, 2], [box(3.7, .28, 2.9, 0, 2.35, .05), 0xb9b2a2, 2], [box(3.44, .14, 2.54, 0, 1.0, 0), SOBER, 0], [box(1.25, 1.95, .1, .75, 0, 1.23), DARK, 2], [box(.16, 2.1, .5, .05, 0, 1.45), WALL, 2], [box(.16, 2.1, .5, 1.45, 0, 1.45), WALL, 2], [box(.34, .2, .12, .75, 2.02, 1.32), 0xffd890, 3, .9]]),
  portal: () => merge([[box(.24, 2.35, .8, -.86, 0, 0), WALL, 2], [box(.24, 2.35, .8, .86, 0, 0), WALL, 2], [box(2.1, .24, 1.05, 0, 2.35, .06), TEAL, 0], [box(1.5, 2.35, .3, 0, 0, -.2), DARK, 2], [box(.4, .1, .16, 0, 2.22, .1), 0xffd890, 3, .9]]),
  shade0: () => shade(0xe03428, 0xfaf7ee), shade1: () => shade(0x1f6fd2, 0xfaf7ee), shade2: () => shade(0xf6b91e, 0xfaf7ee),
  towel: () => merge([[box(.95, .05, 2, 0, 0, 0), 0xffffff, 5], [box(.97, .06, .22, 0, 0, .6), 0x9a9a9a, 5], [box(.97, .06, .22, 0, 0, -.6), 0x9a9a9a, 5]]),
  ball: () => merge([[new THREE.IcosahedronGeometry(.26, 1), 0xffffff, 0]]),
  drum: () => merge([[cyl(.34, .34, .46, 0, .98, .46, 9), 0xd42a22, 0], [cyl(.36, .36, .06, 0, 1.4, .46, 9), 0xf6f2e6, 5], [cyl(.36, .36, .06, 0, .97, .46, 9), 0xf6f2e6, 5]]),
  pole: () => merge([[cyl(.03, .03, 1, 0, 0, 0, 5), 0xe9e4d6, 1]]),
  bar: () => { const L = [[box(2.3, .08, .08, 0, 1.1, 0), 0xe8ecef, 0], [box(2.3, .06, .06, 0, .25, 0), 0xe8ecef, 0], [box(2.2, .3, .04, 0, .62, 0), 0x1d52a8, 0]]; for (let i = 0; i < 9; i++) L.push([box(.045, .85, .045, -1.12 + i * .28, .27, 0), 0xe8ecef, 0]); for (const x of [-.9, .9]) L.push([box(.08, .06, .9, x, 0, 0), 0x80868c, 1], [box(.08, .3, .08, x, 0, 0), 0x80868c, 1]); return merge(L); },
  kiosk: () => { const L = [[box(3.8, 1.05, 2.5, 0, 0, 0), 0xf7f1e2, 12], [box(4, .1, .7, 0, 1.05, 1.3), 0x9c6a3a, 8], [box(3.6, 1.3, .15, 0, 1.05, -1.1), 0xf7f1e2, 12], [box(.15, 1.4, 2.3, -1.78, 1.05, 0), 0xf7f1e2, 12], [box(.15, 1.4, 2.3, 1.78, 1.05, 0), 0xf7f1e2, 12], [box(4.1, .2, 2.8, 0, 2.45, 0), 0xf26a1b, 0], [box(.5, .5, .4, -1, 1.12, .3), 0xc42a24, 0], [box(.7, .8, .4, 1, 1.1, -.7), 0xe8f2f6, 0]]; for (let i = 0; i < 8; i++) L.push([box(.5, .05, 1.25, -1.75 + i * .5, 2.3, 1.75, 0, .38), i & 1 ? 0xfaf7ee : 0xf26a1b, 5]); return merge(L); },
  bench: () => merge([[box(1.9, .1, .5, 0, .48, 0), 0xa8703c, 8], [box(1.9, .5, .08, 0, .62, -.26, 0, -.15), 0xa8703c, 8], [box(.1, .5, .45, -.8, 0, 0), 0x3a3d40, 1], [box(.1, .5, .45, .8, 0, 0), 0x3a3d40, 1]]),
  // for the scenes of src/life-scenes.js: bags, crates, a booth with a dark doorway, a small stage
  bag: () => merge([[box(.36, .46, .2, 0, 1.0, -.24), 0x4a5a72, 5], [box(.3, .16, .06, 0, 1.04, -.36), 0x38465a, 5]]),
  crate: () => merge([[box(.62, .4, .46, 0, 0, 0), 0xb98a4c, 8], [box(.5, .12, .36, 0, .36, 0), 0xe0522c, 0]]), crate2: () => merge([[box(.62, .4, .46, 0, 0, 0), 0x4f86b8, 0], [box(.5, .12, .36, 0, .36, 0), 0x6fae3c, 0]]),
  kippa: () => merge([[cyl(.05, .1, .035, 0, 1.815, -.04, 8), 0x23365c, 5]]),
  booth: () => merge([[box(4.6, 2.7, 3, 0, 0, 0), 0xb9ae8c, 2], [box(5, .16, 3.5, 0, 2.7, .1), 0x6e7550, 1], [box(1.25, 2.05, .08, 0, 0, 1.5), DARK, 2], [box(.9, .7, .06, -1.5, 1.2, 1.51), 0x24303a, 1], [box(.9, .7, .06, 1.5, 1.2, 1.51), 0x24303a, 1]]),
  // a small warship without any flag, bow to +z; and the white water behind it
  escort: () => { const S = new THREE.Shape(); S.moveTo(-1.25, -8); S.lineTo(1.25, -8); S.lineTo(1.5, 2); S.quadraticCurveTo(1.3, 6, 0, 9); S.quadraticCurveTo(-1.3, 6, -1.5, 2); S.lineTo(-1.25, -8); const hull = new THREE.ExtrudeGeometry(S, { depth: 1.9, bevelEnabled: false, curveSegments: 5 }).rotateX(PI / 2).translate(0, 1.35, 0).toNonIndexed(), G = 0x8e979c, D = 0x6f787d;
    return merge([[hull, G, 1], [box(2.1, 1.3, 5.2, 0, 1.35, -.6), G, 1], [box(1.7, 1.1, 2.4, 0, 2.6, .6), 0x9aa3a8, 1], [box(1.75, .32, .1, 0, 3.05, 1.8), 0x1a2228, 0], [box(.9, 1.0, 1.3, 0, 2.6, -2), D, 1], [cyl(.1, .16, 3.4, 0, 3.6, -.2, 6), D, 1], [box(1.5, .12, .3, 0, 5.5, -.2), D, 1], [box(.8, .55, 1.1, 0, 1.35, 4.2), D, 1], [cyl(.07, .07, 1.7, 0, 0, 0, 6).rotateX(PI / 2).translate(0, 1.72, 4.6), 0x3a4046, 1], [box(1.9, .06, 2.4, 0, 1.36, -6.2), 0x5c666b, 2]]); },
  foam: () => merge([[box(1.7, .04, 7, 0, 0, -1), 0xeaf4f6, 5]]),
  gantry: () => merge([[box(.22, 5.9, .22, -3.5, 0, 0), 0x3c4433, 1], [box(.22, 5.9, .22, 3.5, 0, 0), 0x3c4433, 1], [box(7.4, 2.4, .12, 0, 3.55, -.02), 0x3c4433, 1]]),
  // a crowd barrier of steel tube, as at the gate of the real reception base
  rail: () => merge([[box(2.1, .06, .06, 0, 1.02, 0), 0xb9c1c6, 1], [box(2.1, .05, .05, 0, .22, 0), 0xb9c1c6, 1], [box(.05, 1.0, .05, -1.02, .04, 0), 0xb9c1c6, 1], [box(.05, 1.0, .05, 1.02, .04, 0), 0xb9c1c6, 1], ...[-.7, -.35, 0, .35, .7].map(X => [box(.03, .8, .03, X, .24, 0), 0xa9b2b8, 1]), [box(.08, .04, .6, -.8, 0, 0), 0x8d969b, 1], [box(.08, .04, .6, .8, 0, 0), 0x8d969b, 1]]),
  marquee: () => merge([...[-3.9, 3.9].flatMap(X => [-1.9, 1.9].map(Z => [box(.1, 2.5, .1, X, 0, Z), 0xd8dcd8, 1])), [new THREE.CylinderGeometry(.9, 6.1, 1.25, 4, 1).rotateY(PI / 4).scale(.98, 1, .52).translate(0, 3.1, 0), 0xf4f1e6, 5], [box(8.2, .34, .05, 0, 2.2, 2.1), 0x2f79c4, 5], [box(8.2, .34, .05, 0, 2.2, -2.1), 0x2f79c4, 5], [box(.05, .34, 4.2, 4.1, 2.2, 0), 0x2f79c4, 5], [box(.05, .34, 4.2, -4.1, 2.2, 0), 0x2f79c4, 5]]),
  // suitcases on wheels, standing
  ...Object.fromEntries([0x7a2430, 0x23406e, 0x3c3f42].map((c, i) => ['case' + i, () => merge([[box(.5, .74 + i * .05, .28, 0, .06, 0), c, 0], [box(.05, .3, .05, -.15, .8, 0), 0xb0b5b8, 1], [box(.05, .3, .05, .15, .8, 0), 0xb0b5b8, 1], [box(.36, .05, .05, 0, 1.1, 0), 0x26282a, 4]])])),
  desk: () => merge([[box(2.4, .08, .8, 0, .86, 0), 0x9c6a3a, 8], [box(2.3, .8, .05, 0, .06, .34), 0x5f6a3c, 5], [box(.4, .05, .3, -.6, .94, 0), 0xf6f5f0, 5], [box(.4, .05, .3, .5, .94, .05), 0xf6f5f0, 5]]),
  brim: () => merge([[cyl(.2, .2, .03, 0, 1.79, 0, 12), 0x141518, 5], [cyl(.115, .14, .15, 0, 1.8, 0, 10), 0x141518, 5]]),
  stage: () => { const L = [[box(5.2, .75, 2.4, 0, 0, 0), 0x3a3f46, 2], [box(5.3, .08, 2.5, 0, .75, 0), 0x9c6a3a, 8], [cyl(.03, .03, 1.2, 0, .8, -.75, 5), 0x24262c, 1], [box(.1, .1, .16, 0, 2.0, -.78), 0x24262c, 1]]; for (const x of [-2.3, 2.3]) L.push([box(.7, 1.3, .6, x, .8, .5), 0x1d2024, 0]); return merge(L); },
  lamp: () => merge([[box(.9, .16, .3, 0, 0, 0), 0x2f6dff, 3, 1.5]]),
};
const TOWEL = [[.9, .16, .12], [.1, .35, .85], [.95, .7, .1], [.1, .65, .55], [.9, .3, .55], [1, 1, .95]], ONE = [1, 1, 1];
// joints of the poses
const J = [0, 0, 0, 0], set = (a, b, c, d) => { J[0] = a; J[1] = b; J[2] = c; J[3] = d; return J; };

/** x: what life.js lends: { scene, world, sim, quality, plans, towns, live, C, seen, alert, war, put, stand, bat, cars, mob(), wide } */
export function createTown(x) {
  const { scene, world, sim, quality, live, C, seen, alert, war, bat, cars, inBase } = x, Q = CROWD[quality] || CROWD.high, H = world.heightAt, S = world.size, wy = world.waterY, r = rng((sim.m.seed || 7) * 17 + 3);
  const folk = createFolk(scene, world, Q.folk + 40, quality === 'high' || quality === 'ultra'), geo = {}, lots = {}, things = (k, M, c = ONE) => bat.push(lots[k] ||= bat.make(geo[k] ||= GEO[k](), world.unitMat, 8), M, c[0], c[1], c[2]);

  // ---------- what stands where: houses in a coarse grid, streets, doors ----------
  const CELL = 14, grid = new Map(), cellOf = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); let count = -1, doors = [];
  const gates = [], shelters = [], parked = [], face = a => Math.sin(a) + Math.cos(a), QUARTER = [0, PI, PI / 2, -PI / 2], sides = e => e.turned ? QUARTER : [...QUARTER].sort((a, b) => face((e.h || 0) + b) - face((e.h || 0) + a));   // village houses are not laid out along a street: the entrance is on a side that the usual view shows
  function houses() {
    let n = 0; for (const e of sim.ents) if (e.isB && !e.dead && e.def.s) n += e.id; if (n === count) return; count = n; grid.clear(); doors = [];
    for (const e of sim.ents) if (e.isB && !e.dead && e.def.s && !e.def.sea) { const b = { e, x: e.x, z: e.z, c: Math.cos(e.h || 0), s: Math.sin(e.h || 0), w: e.def.s[0] / 2, d: e.def.s[1] / 2 }, R0 = hyp(b.w, b.d); for (let i = Math.floor((e.x - R0) / CELL); i <= Math.floor((e.x + R0) / CELL); i++) for (let j = Math.floor((e.z - R0) / CELL); j <= Math.floor((e.z + R0) / CELL); j++) { const k = i * 4096 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); } }
    for (const e of sim.ents) if (e.isB && !e.dead && e.def.s && (e.def.civ || /^vill|^cmarket$|^chitech$|^cairport$/.test(e.k))) for (const a of sides(e)) {      // the front, or the first side that is free
      const h = (e.h || 0) + a, o = (a === 0 || a === PI ? e.def.s[1] : e.def.s[0]) / 2, dx = Math.sin(h), dz = Math.cos(h), X = e.x + dx * (o + 1.1), Z = e.z + dz * (o + 1.1); if (hit(X, Z, .3) || H(X, Z) < wy + .3) continue; doors.push({ x: X, z: Z, ix: e.x + dx * (o - .1), iz: e.z + dz * (o - .1), px: e.x + dx * (o + .12), pz: e.z + dz * (o + .12), h, e }); break; }
    for (const s of shelters) doors.push(s.door); doors.push(...gates);
  }
  // the houses of others show only where the player has been (src/view.js visible): so do their people, or they would stand round nothing
  const strange = sim.m.vill || [], known = (X, Z) => !strange.some(v => hyp(v[0] - X, v[1] - Z) < 34) || !!sim.seen[sim.nav.cell(X, Z)];
  function hit(x, z, m = 0) { const l = grid.get(cellOf(x, z)); if (l) for (const b of l) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c - dz * b.s) < b.w + m && Math.abs(dx * b.s + dz * b.c) < b.d + m) return b; } for (const s of shelters) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < 9 && Math.abs(dx * s.c - dz * s.s) < 1.8 + m && Math.abs(dx * s.s + dz * s.c) < 1.35 + m) return s; } return null; }
  const clear = (x0, z0, x1, z1) => { const d = hyp(x1 - x0, z1 - z0), n = Math.ceil(d / 1.1); for (let i = 1; i < n; i++) if (hit(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, .15)) return false; return true; };
  const roads = (world.roads || []).filter(q => q.pts.length > 1), onRoad = (x, z, m) => { for (const e of live) { if (hyp(e.x - x, e.z - z) > e.len / 2 + e.w + m) continue; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1); if (hyp(x - a[0] - dx * t, z - a[1] - dz * t) < e.w / 2 + m) return true; } } return false; };
  const wayTo = (e, x, z) => { let m = 1e9; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, hyp(a[0] + dx * k - x, a[1] + dz * k - z)); } return m; };
  const dry = (x, z) => x > 3 && z > 3 && x < S - 3 && z < S - 3 && H(x, z) > wy + .28, flat = (x, z, q) => { const a = H(x + q, z), b = H(x - q, z), c = H(x, z + q), d = H(x, z - q); return Math.abs(a - b) < q * .5 && Math.abs(c - d) < q * .5; };
  const free = (x, z, m = .6) => dry(x, z) && !inBase(x, z, m + 2) && !hit(x, z, m) && !onRoad(x, z, m);
  const shelterAt = (X, Z, h) => { const s = { x: X, z: Z, h, c: Math.cos(h), s: Math.sin(h) }, at = (a, b) => [X + a * s.c + b * s.s, Z - a * s.s + b * s.c], o = at(.75, 2.4), i = at(.75, 1.0); s.door = { x: o[0], z: o[1], ix: i[0], iz: i[1], h, shelter: s }; shelters.push(s); world.clearDecor?.(X, Z, 2.6); count = -1; };
  houses();

  // ---------- towns: shelters, parked cars, groups ----------
  const groups = [], group = (k, X, Z, o) => { const g = { k, x: X, z: Z, list: null, defs: [], ...o }; groups.push(g); return g; }, who = (g, dx, dz, h, pose, kind = 'town', o) => { g.defs.push({ x: g.x + dx, z: g.z + dz, h, pose, look: dress(r, kind), ph: r() * 9, ...o }); };
  const chat = (X, Z, n, kind) => { const g = group(kind === 'beach' ? 'beach' : 'talk', X, Z), a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + (r() - .5) * .4, q = .75 + r() * .25; who(g, Math.cos(a) * q, Math.sin(a) * q, Math.atan2(-Math.cos(a), -Math.sin(a)), 'talk', kind); } return g; };
  const play = (X, Z, n, kind, q = 3.2) => { const g = group(kind === 'beach' ? 'beach' : 'play', X, Z, { ball: { i: 0, j: 1, t: 0, c: TOWEL[r() * 6 | 0] } }), a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; who(g, Math.cos(a) * q, Math.sin(a) * q, Math.atan2(-Math.cos(a), -Math.sin(a)), 'ball', i < 2 || r() < .4 ? kind : 'kid'); } return g; };
  const family = (X, Z, kind) => { const g = group(kind === 'beach' ? 'beach' : 'play', X, Z); who(g, 0, 0, r() * TAU, 'talk', kind); if (r() < .6) who(g, .9, .3, r() * TAU, 'talk', kind); for (let i = 1 + (r() * 2 | 0); i >= 0; i--) who(g, 0, 0, 0, 'round', 'kid', { rad: 1.7 + r() }); return g; };
  const family2 = g => { who(g, 0, 0, r() * TAU, 'talk'); who(g, .8, .2, r() * TAU, 'talk'); who(g, .4, -.7, 0, 'talk', 'kid'); };
  for (const t of x.towns) {
    const [X, Z] = t, ct = x.squares.find(c => hyp(c.plan.x - X, c.plan.z - Z) < 4), plan = x.plans.find(p => p.x === X && p.z === Z), sq = plan || ct?.plan, rad = plan ? plan.r : 25, near = live.filter(e => hyp(e.x - X, e.z - Z) < rad + e.len / 2), st = near.filter(e => e.k === 'street');
    // shelters: beside the kerb, the door to the street, one for every stretch of street; without streets round the middle of the village
    const vill = (sim.m.vill || []).includes(t), few = plan ? .4 : vill ? .25 : .28; let left = plan ? 3 : vill ? 0 : 2; const put = (px, pz, h) => { if (left && !(sq?.open || []).some(o => hyp(o.x - px, o.z - pz) < o.r + 1) && free(px, pz, 2.3) && flat(px, pz, 1.8) && !shelters.some(s => hyp(s.x - px, s.z - pz) < 17)) { shelterAt(px, pz, h); left--; } };
    for (let q = 0; q < 160 && st.length && left; q++) { const e = st[r() * st.length | 0], i = 1 + (r() * (e.pts.length - 1) | 0), a = e.pts[i - 1], b = e.pts[i], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, sd = r() < .5 ? 1 : -1, o = Math.max(e.hs, e.w / 2) + 1.7, k = r(), px = a[0] + dx * l * k - dz * o * sd, pz = a[1] + dz * l * k + dx * o * sd; put(px, pz, Math.atan2(dz * sd, -dx * sd)); }
    for (let q = 0; q < 200 && left > (plan ? 1 : 0); q++) { const a = r() * TAU, d = 4 + r() * (rad - 3), px = X + Math.cos(a) * d, pz = Z + Math.sin(a) * d; put(px, pz, Math.round(Math.atan2(X - px, Z - pz) / PI * 4) * PI / 4); }
    houses();
    const spots = (ct?.drives || []).map(d => [d.x, d.z, 2]), room = (px, pz, m) => free(px, pz, m) && flat(px, pz, m) && !spots.some(s => hyp(s[0] - px, s[1] - pz) < m + s[2] + 2.6) && (spots.push([px, pz, m]), true);
    for (const o of sq?.open || []) { const g = sq.small && !vill ? family(o.x + 2.2, o.z + 1.4, 'town') : play(o.x, o.z, vill ? 3 : 5, 'town', 2.8); spots.push([o.x, o.z, 4]); for (let i = 0; i < 2; i++) { const a = r() * TAU, px = o.x + Math.cos(a) * 5.4, pz = o.z + Math.sin(a) * 5.4; if (room(px, pz, 1)) chat(px, pz, 2 + (r() * 3 | 0), 'town'); } }
    // in front of the entrances and shops, and in the gardens of the plots
    let e0 = 0; for (const d of doors.filter(d => d.e && hyp(d.x - X, d.z - Z) < rad + 14).sort(() => r() - .5)) { if (e0 >= Q.groups * .45 * few) break; const s = Math.sin(d.h), c = Math.cos(d.h), o = r() < .5 ? 2.6 : -2.6, px = d.x + s * .9 + c * o, pz = d.z + c * .9 - s * o; if (room(px, pz, 1.1)) { r() < .3 ? family(px, pz, 'town') : chat(px, pz, 2 + (r() * 3 | 0), 'town'); e0++; } }
    e0 = 0; for (const l of (sq?.lots || []).slice().sort(() => r() - .5)) { if (e0 >= Q.groups * .3 * few) break; for (let q = 0; q < 6; q++) { const px = l.x + (r() - .5) * 9, pz = l.z + (r() - .5) * 9, v = r(); if (!room(px, pz, v < .3 ? 2.6 : 1.6)) continue; v < .3 ? play(px, pz, 4, 'town', 1.8) : v < .75 ? family(px, pz, 'town') : chat(px, pz, 3, 'town'); e0++; break; } }
    for (const o of sq?.open || []) for (let i = 0, m = Math.round(Q.groups * .5 * few); i < m; i++) { const a = r() * TAU, d = 3.8 + r() * Math.max(2, o.r - 2), px = o.x + Math.cos(a) * d, pz = o.z + Math.sin(a) * d; if (room(px, pz, 1.1)) r() < .3 ? family(px, pz, 'town') : chat(px, pz, 2 + (r() * 3 | 0), 'town'); }
    let n = 0; for (let q = 0; q < 700 && n < Q.groups * few * .8; q++) {
      let px, pz; if (st.length) { const e = st[r() * st.length | 0], i = 1 + (r() * (e.pts.length - 1) | 0), a = e.pts[i - 1], b = e.pts[i], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, sd = r() < .5 ? 1 : -1, o = e.hs - .2 + r() * 2.8; px = b[0] - (b[1] - a[1]) / l * o * sd; pz = b[1] + (b[0] - a[0]) / l * o * sd; } else { const a = r() * TAU, d = Math.sqrt(r()) * (rad - 4); px = X + Math.cos(a) * d; pz = Z + Math.sin(a) * d; }
      const v = r(); if (v < .24 ? room(px, pz, 3.4) && play(px, pz, 3 + (r() * 3 | 0), 'town', 2.2) : v < .5 ? room(px, pz, 1.9) && family(px, pz, 'town') : room(px, pz, 1.2) && chat(px, pz, 2 + (r() * 3 | 0), 'town')) n++; }
    for (const [px, pz, h] of ct?.stand || []) { const [k, c] = x.car(); parked.push({ x: px, z: pz, h, k, c }); }      // (a village shows its cars with its houses, not before)
    // no car stands at the kerb: they are in the car parks and beside the houses (src/world-features.js, world-border.js), the streets stay readable
  }

  // ---------- beaches: where the land of a town meets the sea ----------
  const beaches = []; {
    const wetNear = (px, pz) => { for (let a = 0; a < 8; a++) if (H(px + Math.cos(a * PI / 4) * 4.5, pz + Math.sin(a * PI / 4) * 4.5) < wy - .1) return true; return false; };
    for (const t of x.beach) {
      const [X, Z] = t, L = []; for (let q = 0; q < 5200; q++) { const a = r() * TAU, d = r() * t[2], px = X + Math.cos(a) * d, pz = Z + Math.sin(a) * d, h = H(px, pz) - wy; if (px < 4 || pz < 4 || px > S - 4 || pz > S - 4 || h < .3 || h > 1.5 || inBase(px, pz, 6) || !flat(px, pz, 1.5) || !x.home(px, pz)) continue; let w = 0, wx = 0, wz = 0; for (let b = 0; b < 12; b++) for (const q of [5, 9]) if (H(px + Math.cos(b * PI / 6) * q, pz + Math.sin(b * PI / 6) * q) < wy - .12) { w++; wx += Math.cos(b * PI / 6); wz += Math.sin(b * PI / 6); } if (w < 3 || hyp(wx, wz) < 1.5 || hit(px, pz, 1.5) || onRoad(px, pz, 1.2)) continue; const l = hyp(wx, wz); L.push([px, pz, wx / l, wz / l, h]); }
      if (L.length < 12) continue; const B = { x: 0, z: 0, spots: [] }, used = [], take = (px, pz, m) => !used.some(u => hyp(u[0] - px, u[1] - pz) < m + u[2]) && !beaches.some(b => b.spots.some(u => hyp(u[0] - px, u[1] - pz) < 6)) && (used.push([px, pz, m]), true);
      // the kiosk and a shelter behind the sand, then families under sunshades, ball players, people at the water's edge
      const back = (px, pz, sx, sz, d) => { for (let o = d; o < d + 8; o += 1) { const X = px - sx * o, Z = pz - sz * o; if (free(X, Z, 2.4) && flat(X, Z, 2)) return [X, Z]; } return null; }; let n = 0, sh = 0, near = L[0]; for (const q of L) if (hyp(q[0] - X, q[1] - Z) < hyp(near[0] - X, near[1] - Z)) near = q;
      const heart = L.filter(q => hyp(q[0] - near[0], q[1] - near[1]) < 46); { const p = back(near[0], near[1], near[2], near[3], 1); if (p) { let h = Math.atan2(near[2], near[3]); if (face(h) < -.2) h += PI / 2 * (face(h + PI / 2) > face(h - PI / 2) ? 1 : -1); near = [near[0], near[1], Math.sin(h), Math.cos(h)]; B.kiosk = { x: p[0], z: p[1], h }; used.push([p[0], p[1], 3.2]); world.clearDecor?.(p[0], p[1], 3); const g = group('beach', p[0] + near[2] * 2.7, p[1] + near[3] * 2.7); for (let i = 0; i < 4; i++) who(g, near[2] * (i * 1.0) + near[3] * .3 * (i % 2), near[3] * (i * 1.0) - near[2] * .3 * (i % 2), h + PI, 'talk', 'beach'); used.push([g.x + near[2] * 2, g.z + near[3] * 2, 2]); } }
      for (const q of heart) { if (sh >= 3) break; if (shelters.some(s => hyp(s.x - q[0], s.z - q[1]) < 22)) continue; const p = back(q[0], q[1], q[2], q[3], 2); if (p && take(p[0], p[1], 2.6)) { shelterAt(p[0], p[1], Math.atan2(-q[2], -q[3])); sh++; } }
      for (const q of heart) { if (n >= Q.beach) break; const [px, pz, sx, sz, h] = q, v = r(), sea = Math.atan2(sx, sz);
        if (v < .55) { if (!take(px, pz, 2.1)) continue; world.clearDecor?.(px, pz, 1.8); const g = group('beach', px, pz, { shade: 'shade' + (r() * 3 | 0), towels: [] }), m = 2 + (r() * 2 | 0); for (let i = 0; i < m; i++) { const o = (i - (m - 1) / 2) * 1.25, X = -sz * o + sx * .5, Z = sx * o + sz * .5; g.towels.push([px + X, pz + Z, sea + (r() - .5) * .2, TOWEL[r() * 6 | 0]]); who(g, X - sx * .5, Z - sz * .5, sea, r() < .7 ? 'sit' : 'sun', 'beach'); } if (r() < .5) who(g, sx * 2.2, sz * 2.2, 0, 'round', 'kid', { rad: 1.1 + r() * .5 }); }
        else if (v < .72) { if (!take(px, pz, 3.6)) continue; world.clearDecor?.(px, pz, 3.4); play(px, pz, 4 + (r() * 3 | 0), 'beach', 2.7); }
        else if (v < .84) { if (take(px, pz, 2.2)) family(px, pz, 'beach'); else continue; }
        else { let o = 0; while (o < 14 && H(px + sx * o, pz + sz * o) > wy - .22) o += .4; const X = px + sx * o, Z = pz + sz * o; if (o >= 14 || !take(X, Z, 2.4)) continue; const g = group('beach', X, Z); for (let i = 2 + (r() * 3 | 0); i > 0; i--) { const a = r() * TAU, d = r() * 1.6; who(g, Math.cos(a) * d, Math.sin(a) * d, sea + (r() - .5) * 2, 'wade', r() < .35 ? 'kid' : 'beach', { ax: -sz, az: sx }); } }
        n++; B.spots.push([px, pz]); B.x += px; B.z += pz; }
      // under the sunshades that already stand in rows on the sand: couples and families, nearest to the kiosk first
      { const a = world._debug?.T?.props?.umbrella, U = []; if (a) for (let o = 0; o < a.length; o += STRIDE) { const X = a[o], Z = a[o + 2], q = hyp(X - near[0], Z - near[1]); if (q < 52 && !beaches.some(b => b.spots.some(u => hyp(u[0] - X, u[1] - Z) < 3))) U.push([q + r() * 22, X, Z]); }
        U.sort((p, q) => p[0] - q[0]); let m = 0; for (const [, X, Z] of U) { if (m >= Q.beach) break; if (!take(X, Z, 1.5)) continue; const w = Math.atan2(near[2], near[3]) + (r() - .5) * .5, s = Math.sin(w), c = Math.cos(w), g = group('beach', X, Z, { towels: [] }), k = 2 + (r() < .35); for (let i = 0; i < k; i++) { const o = (i - (k - 1) / 2) * 1.35, dx = -c * o + s * .9, dz = s * o + c * .9; g.towels.push([X + dx, Z + dz, w, TOWEL[r() * 6 | 0]]); who(g, dx - s * .4, dz - c * .4, w, r() < .65 ? 'sit' : 'sun', i === 2 ? 'kid' : 'beach'); } if (r() < .3) who(g, s * 2.4, c * 2.4, w + PI, 'talk', 'beach'); m++; } }
      if (n) { B.x /= n; B.z /= n; beaches.push(B); }
    }
    houses();
  }

  // ---------- the airport (life-air.js): passengers on the apron, buses and vans, shelter in the hall ----------
  if (x.air) {
    const A = x.air.A; for (const o of [-13, -5, 5, 13]) gates.push({ x: A.hall[0] + o, z: A.hall[1] - 2.8, ix: A.hall[0] + o, iz: A.hall[1] - 1.2, h: PI });
    for (const X of [270.5, 323]) shelterAt(X, 419, PI); A.stands.forEach((X, i) => { const g = group('talk', X + 3.4, 414.4); for (let k = 0; k < 5; k++) who(g, k * .75, (k % 2) * .4, -PI / 2, 'talk'); if (i < 4) { const q = group('play', X + 6.5, 415.2); family2(q); for (const o of q.defs) o.look.s *= .84; } for (const o of g.defs) o.look.s *= .84; });
    for (const [k, X, Z, h] of [['bus', 281.5, 408.6, PI / 2], ['van', 307.5, 410.5, 0], ['bus', 310, 416.3, PI / 2], ['van', 320.6, 409, .3]]) parked.push({ x: X, z: Z, h, k, c: k === 'bus' ? ONE : [.95, .95, .92], w: null }); houses();
  }

  // ---------- a person: ok (busy at his place) -> run -> in (inside) or lie -> back -> ok ----------
  const all = []; let walkers = 0;
  const born = (d, g) => { const f = { x: d.x, z: d.z, h: d.h, hx: d.x, hz: d.z, hh: d.h, pose: d.pose, look: d.look, ph: d.ph, g, d, st: 'ok', wait: 0, leg: 0, sp: 0, v0: RUN * (d.look.kind === 'kid' ? .88 : .92 + R() * .2) }; all.push(f); return f; };
  function doorFor(f, time) {   // the nearest door with a free way that he reaches before the time is up
    const L = []; for (const d of doors) { if (d.e?.dead) continue; const q = hyp(d.x - f.x, d.z - f.z); if (q < f.v0 * time) L.push([q, d]); } L.sort((a, b) => a[0] - b[0]); for (let i = 0; i < L.length && i < 9; i++) if (clear(f.x, f.z, L[i][1].x, L[i][1].z)) return L[i][1]; return null;
  }
  const eta = (X, Z) => { let t = 14; for (const a of sim.alerts || []) if (hyp(a.x - X, a.z - Z) < 62) t = Math.min(t, a.eta); return t; };
  const danger = f => alert(f.x, f.z) || war(f.x, f.z);
  function flee(f) { const near = f.g?.list, L = near && f.look.kind === 'kid' && near.find(o => o.look.kind !== 'kid' && o.door); f.door = L ? L.door : doorFor(f, Math.max(eta(f.x, f.z), 4.5) + 1.5); f.bx = f.x; f.bz = f.z; f.st = f.door ? 'run' : 'lie'; f.leg = 0; f.t = 0; if (f.door) f.door.busy = 6; }
  function go(f, X, Z, v, dt) { const dx = X - f.x, dz = Z - f.z, d = hyp(dx, dz), s = Math.min(d, v * dt); if (d > .02) { f.x += dx / d * s; f.z += dz / d * s; f.h = turnTo(f.h, Math.atan2(dx, dz), 9 * dt); } f.sp = v; f.ph += s * 2.15 / (f.look.s * SIZE); return d - s; }
  function step(f, dt) {
    f.t = (f.t || 0) + dt; const bad = danger(f);
    if (f.st === 'ok' || f.st === 'back' || f.st === 'come' || f.st === 'leave') { if (bad) { if ((f.wait += dt) > (f.nerve ??= .15 + R() * .9)) { f.wait = 0; f.nerve = null; flee(f); } } else f.wait = 0; }
    if (f.st === 'run') {
      const d = f.door; if (f.leg === 0 ? go(f, d.x, d.z, f.v0, dt) < .5 && (f.leg = 1) : go(f, d.ix, d.iz, f.v0 * .8, dt) < .1) if (f.leg === 1 && hyp(f.x - d.ix, f.z - d.iz) < .2) { f.st = 'in'; f.wait = 0; d.busy = 6; return; }
      if (f.leg === 0 && bad && f.t > 3 && eta(f.x, f.z) < .3 && hyp(d.x - f.x, d.z - f.z) > 5) f.st = 'lie'; return;
    }
    if (f.st === 'in' || f.st === 'lie') { if (bad) { f.wait = 0; return; } if ((f.wait += dt) < (f.nerve ??= f.st === 'in' ? .8 + R() * 6 : .6 + R() * 1.6)) return; f.nerve = null; f.wait = 0; if (f.st === 'in' && f.gone) { f.off = true; return; } f.leg = f.st === 'in' ? 0 : 1; f.st = 'back'; return; }
    if (f.st === 'back') { const d = f.door; if (f.leg === 0 && d) { if (go(f, d.x, d.z, 1.9, dt) < .3) f.leg = 1; } else if (go(f, f.bx, f.bz, f.look.kind === 'kid' ? 3 : 2.3, dt) < .3) { if (f.g && hyp(f.x - f.hx, f.z - f.hz) > .5 && !f.pose.startsWith('ro') && f.pose !== 'wade') { f.bx = f.hx; f.bz = f.hz; } else { f.st = 'ok'; f.door = null; } } return; }
    if (f.st === 'come') { if (go(f, f.hx, f.hz, 2.3 + f.ph % .6, dt) < .2) { f.st = 'ok'; } return; }
    if (f.st === 'leave') { const d = f.door ||= doorFor(f, 14) || { x: f.x + 30, z: f.z, ix: f.x + 30, iz: f.z }; if (f.leg !== 1) { if (go(f, d.x, d.z, 2.2, dt) < .4) f.leg = 1; } else if (go(f, d.ix, d.iz, 1.6, dt) < .15 || f.t > 30) f.off = true; return; }
    // busy at his place
    if (f.pose === 'walk') return void stroll(f, dt); if (f.pose === 'stream') return void scenes.stream(f, dt, go); f.sp = 0; f.ph += dt;
    if (f.pose === 'round') { const c = f.d, w = 1.9 / c.rad, a = f.a = (f.a ?? c.ph) + w * dt * (c.ph % 2 < 1 ? 1 : -1); go(f, f.g.x + Math.cos(a) * c.rad, f.g.z + Math.sin(a) * c.rad, 2.6, dt); }
    else if (f.pose === 'wade') { const u = Math.sin(f.ph * .22 + f.d.ph * 3) * 2.2, X = f.hx + f.d.ax * u, Z = f.hz + f.d.az * u; if (Math.sin(f.ph * .9 + f.d.ph) > -.3) go(f, X, Z, .55, dt); else f.h = turnTo(f.h, f.hh, dt); }
    else if (f.pose === 'ball') f.h = turnTo(f.h, f.g.ball ? Math.atan2(f.g.bx - f.x, f.g.bz - f.z) : f.hh, 4 * dt);
    else f.h = turnTo(f.h, f.hh + (f.pose === 'talk' ? Math.sin(f.ph * .4 + f.d.ph * 5) * .35 : 0), 2 * dt);
  }
  // walkers: along the pavement, or round the market and the houses of a village
  let kerbs = [];
  const walkAt = f => { const e = f.e; if (e.loop) { f.o = f.side; return; } const mid = e.hr + (e.hs - e.hr) * (.35 + .45 * f.side); f.o = mid; if (e.pk?.length) { const s = f.f ? f.s : e.len - f.s, sd = f.f ? 1 : -1; for (const p of e.pk) if (p[1] === sd && Math.abs(p[0] - s) < 2.5) { f.o = e.hr - (e.hr < 2 ? .35 : .95); break; } } };      // round a car that stands on the pavement
  const place = f => { const e = f.e; let s = clamp(f.f ? f.s : e.len - f.s, 0, e.len), a = 0, b = e.D.length - 1; while (b - a > 1) { const m = a + b >> 1; if (e.D[m] <= s) a = m; else b = m; } const p = e.pts[a], q = e.pts[b], l = e.D[b] - e.D[a] || 1, k = (s - e.D[a]) / l, dx = (q[0] - p[0]) / l * (f.f ? 1 : -1), dz = (q[1] - p[1]) / l * (f.f ? 1 : -1); f.tx = p[0] + (q[0] - p[0]) * k - dz * f.o; f.tz = p[1] + (q[1] - p[1]) * k + dx * f.o; };
  function stroll(f, dt) {
    const v = f.v; f.s += v * dt; if (f.s >= f.e.len) { if (f.e.loop) f.s = 0; else { const N = f.f ? f.e.b : f.e.a, L = x.nodes[N].out.filter(e => e !== f.e && (e.k === 'street' || e.foot) && !e.dead && !e.yard); if (L.length) { f.e = L[R() * L.length | 0]; f.f = f.e.a === N; } else f.f = !f.f; f.s = 0; walkAt(f); } } walkAt(f); place(f);
    if (hyp(f.tx - f.x, f.tz - f.z) > 2.2) f.s -= v * dt; const nx = f.x, nz = f.z; go(f, f.tx, f.tz, v * 1.25, dt); f.sp = v;
    for (const c of cars) if (c.on && c.v > .6) { const ax = c.x - f.x, az = c.z - f.z; if (ax * ax + az * az > 26) continue; const s = Math.sin(c.h), t = Math.cos(c.h), al = -(ax * s + az * t), si = -(ax * t - az * s); if (al > 0 && Math.abs(si) > c.wide + .4 && Math.abs(si) < 3 && (ax * (f.tx - f.x) + az * (f.tz - f.z)) > 0) { f.x = nx; f.z = nz; f.sp = 0; f.s = Math.max(0, f.s - v * dt); break; } }
    if (hit(f.x, f.z, .2)) { const b = hit(f.x, f.z, .2), dx = f.x - b.x, dz = f.z - b.z, l = hyp(dx, dz) || 1; f.x += dx / l * 3 * dt; f.z += dz / l * 3 * dt; }
  }

  // ---------- the demonstration in the avenue of Tel Aviv ----------
  let demo = null;
  // several views on one square; the call that the crowd of Kaplan is heard to shout (src/street.js) is written only there
  const SLOGAN = ['s1', 's2', 's3', 's4', 's5', 's6'], KAPLAN = ['s0', 's1', 's2', 's0', 's3', 's4', 's5', 's6'], PLATE = { 1: 'haifa', 3: 'jeru' };
  // how much of a place is hidden behind houses when one looks from the usual side of the map (0..1): the crowd should be seen
  const hidden = (X, Z) => { let n = 0; for (const [a, b] of [[0, 0], [7, -7], [-7, 7]]) for (let q = 3; q < 46; q += 2.5) { const e = hit(X + a + q * .707, Z + b + q * .707)?.e; if (e && (e.vh || (/tower|capt|coffice/.test(e.k) ? 16 : 5)) > q * .92) { n++; break; } } return n / 3; };
  function rally(d) {
    let b = null, bv = 1e9, mid = 0; const on = (e, q) => { let i = 1; while (i < e.D.length - 1 && e.D[i] < q) i++; const A = e.pts[i - 1], B = e.pts[i], k = (q - e.D[i - 1]) / (e.D[i] - e.D[i - 1] || 1); return [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]; };
    for (const e of live) { if (e.k !== 'street' || e.len < 20) continue; const m = Math.min(e.len / 2, 17); for (let q = m; q <= e.len - m + .1; q += 4) { const p = on(e, q); let v = hyp(p[0] - d.x, p[1] - d.z); if (v > 80 || v > bv) continue; v += (e.w < 6 ? 14 : 0) + (e.len < 34 ? 16 : 0); for (const o of [-9, 0, 9]) v += hidden(...on(e, clamp(q + o, 0, e.len))) * 26; if (v < bv) { bv = v; b = e; mid = q; } } } if (!b) return null;
    const at = (s, o) => { s = clamp(s, 0, b.len); let i = 1; while (i < b.D.length - 1 && b.D[i] < s) i++; const p = b.pts[i - 1], q = b.pts[i], l = b.D[i] - b.D[i - 1] || 1, k = (s - b.D[i - 1]) / l, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; return [p[0] + (q[0] - p[0]) * k - dz * o, p[1] + (q[1] - p[1]) * k + dx * o, Math.atan2(dx, dz)]; };
    const half = Math.min(13, b.len / 2 - 6), W = b.w / 2 + .9, slots = [], r = rng(77), rows = Math.round(half * 2 / 1.02), D = { d, e: b, at, a: mid - half, b: mid + half, props: [], g: null }; b.block = [mid - half - 1.5, mid + half + 8.5];
    for (let i = 0; i < rows; i++) for (let o = -W; o <= W; o += .9) { const p = at(mid + half - i * 1.02 + (r() - .5) * .4, o + (r() - .5) * .35); if (!hit(p[0], p[1], .3)) slots.push([p, i, o]); }
    const g = D.g = group('demo', ...at(mid, 0), { live: true, keep: true }); while (slots.length > Q.demo) slots.splice(slots.length * (.2 + r() * .8) | 0, 1);
    slots.forEach(([p, row], n) => { const v = r(), carry = !row ? 'front' : v < .25 ? 'flag' : v < .43 ? 'sign' : v < .47 && row < 6 ? 'drum' : ''; who(g, p[0] - g.x, p[1] - g.z, p[2] + (r() - .5) * .3, 'demo', r() < .1 ? 'kid' : 'crowd', { carry, slogan: (d.city ?? 2) === 2 ? KAPLAN[n * 7 % 8] : SLOGAN[n * 7 % 6] }); });
    const front = b.len - 0; for (let i = -2; i <= 2; i++) { const p = at(D.b + 6.3, i * W / 2.2), q = at(D.b + 4.6, i * 2.35 * (W / 5.2)); who(g, p[0] - g.x, p[1] - g.z, p[2] + PI, 'guard', 'police'); D.props.push(['bar', q[0], q[1], q[2]]); }
    const v = at(D.b + 10, .3), z = at(D.b + 1.5, W + .4), y = at(D.a - 3.2, 0); D.van = v; D.plate = hit(z[0], z[1], .2) ? at(D.b + 1.5, -W - .4) : z; D.tail = y; D.big = at(D.b + 1.1, 0); D.W = W; D.stage = at(D.b + 3.4, 0); D.edges = [at(D.a - 4.6, W * .7), at(D.a - 4.6, -W * .7), at(D.b + 8, W + .9), at(D.b + 8, -W - .9)]; world.clearDecor?.(D.plate[0], D.plate[1], .8); return D;
  }
  function demos() {
    const d = sim.econ?.demo || sim.demo || null;
    if (d && !demo) { demo = rally(d); if (!demo) demo = { d }; if (demo.g) { demo.d = d; for (const p of parked) if (demo.g && p.w === demo.e) p.hide = hyp(p.x - demo.g.x, p.z - demo.g.z) < 24; wake(demo.g); const far = !seen(demo.g.x, demo.g.z, 26) || (sim.t - (d.t0 ?? sim.t)) > 12; if (!far) for (const f of demo.g.list) if (f.pose === 'demo') { const p = demo.at(demo.a - 6 - R() * 22, (R() - .5) * demo.W * 1.8); f.x = p[0]; f.z = p[1]; f.st = 'come'; f.t = 0; f.wait = 0; } } }
    else if (d && demo?.g) { // the answers to the card: stewards who show the traffic a way round, or a small stage where people are heard
      const D = demo, add = L => { for (const f of L.map(q => { who(D.g, q[0] - D.g.x, q[1] - D.g.z, q[2], q[3], q[4], q[5]); return born(D.g.defs.at(-1), D.g); })) { D.g.list?.push(f); } };
      if (d.guide && !D.guide) { D.guide = 1; add(D.edges.map((p, i) => [p[0], p[1], p[2] + (i < 2 ? PI : 0), 'steer', 'vest'])); }
      if (d.stage && !D.up) { D.up = 1; const p = D.stage, s = Math.sin(p[2]), c = Math.cos(p[2]); D.props = D.props.filter(q => q[0] !== 'bar'); D.props.push(['stage', p[0], p[1], p[2]]); add([-1.3, 0, 1.2].map((o, i) => [p[0] + c * o + s * .1, p[1] - s * o + c * .1, p[2] + PI, 'talk', 'town', { up: .82 }])); }
    }
    else if (!d && demo) { if (demo.g) { demo.e.block = null; for (const p of parked) p.hide = false; for (const f of demo.g.list || []) { if (f.st === 'in') f.gone = true; else if (f.st !== 'run' && f.st !== 'lie') { f.st = 'leave'; f.door = null; f.leg = 0; f.t = 0; } else f.gone = true; } demo.g.defs = []; groups.splice(groups.indexOf(demo.g), 1); } demo = null; }
  }

  const scenes = createScenes({ sim, live, group, groups, who, free, hit, H, shelters, shelterAt, folk, wy, things: (...a) => things(...a), at: (...a) => at(...a), bus: p => x.car2(p), clearDecor: world.clearDecor });

  // ---------- who is there: groups near the camera are alive, the others are remembered as definitions ----------
  function wake(g) { g.list = g.defs.map(d => born(d, g)); if (alert(g.x, g.z)) for (const f of g.list) { f.st = 'in'; f.bx = f.hx; f.bz = f.hz; f.door = doorFor(f, 14); } }
  function sleep(g) { for (const f of g.list) f.off = true; g.list = null; }
  let tick = 0, busy = 0;
  const FK = { on: false };
  function update(dt, kerb, warm, share) {
    if ((tick -= dt) <= 0 || warm < 3) {
      tick = .4; houses(); demos(); scenes.look(); kerbs = kerb; const order = groups.map(g => { g.q = hyp(g.x - C.x, g.z - C.z); return g; }).sort((a, b) => !!b.keep - !!a.keep || a.q - b.q), reach = C.h > 190 ? 0 : clamp(C.r, 60, 115); let n = 0;
      const night = share < .5, room = Q.folk - (kerbs.length ? Math.min(Q.folk * .42, kerbs.length * 11) : 0); for (const g of order) { const m = g.defs.length, want = g.q < reach && n + m <= room && !g.shut && !(!g.keep && scenes.away(g.x, g.z)) && !(night && !g.keep && !(g.x * 7 % 1 < (g.k === 'beach' ? share * .7 : share + .15))); if (want) n += m; if (want && !g.list) { if (warm < 3 || g.keep || !seen(g.x, g.z, 4)) wake(g); else { wake(g); for (const f of g.list) { const d = doorFor(f, 8); if (d) { f.door = d; f.st = 'in'; f.bx = f.hx; f.bz = f.hz; f.x = d.ix; f.z = d.iz; f.wait = 0; } } } } else if (!want && g.list && (g.q > reach * 1.15 || !seen(g.x, g.z, 6)) && g.k !== 'demo') sleep(g); }
      walkers = Math.min(Q.folk - n, Math.round(kerbs.reduce((a, e) => a + (e.one ? 2 : e.loop ? 6 : Math.min(14, 1 + e.len / 4.6)), 0) * (.25 + .75 * share)));
      const L = out.spots; L.length = 0; for (const g of groups) if (g.list && !alert(g.x, g.z)) L.push({ k: g.k === 'beach' ? 'beach' : g.k === 'demo' ? 'demo' : 'street', x: g.x, z: g.z }); for (const d of doors) if ((d.busy -= .4) > 0) L.push({ k: 'shelter', x: d.x, z: d.z });
    }
    let n = 0; for (const f of all) if (f.pose === 'walk' && !f.off) { n++; if (n > walkers + 6 && !seen(f.x, f.z, 2) || hyp(f.x - C.x, f.z - C.z) > C.fr * 1.5 && !seen(f.x, f.z, 2)) f.off = true; }
    for (let q = 0; n < walkers && q < (warm < 3 ? 260 : 5) && kerbs.length; q++) { const e = kerbs[R() * kerbs.length | 0]; if (e.hot || e.calm || scenes.away(e.x, e.z)) continue; const f = { pose: 'walk', e, f: R() < .5, s: R() * e.len, side: e.loop ? .3 + R() * .8 : R(), look: dress(R, 'town'), ph: R() * 9, h: 0, st: 'ok', wait: 0, v: 1.35 + R() * .5, d: {}, hx: 0, hz: 0 }; f.v0 = RUN * (.92 + R() * .2); walkAt(f); place(f); if (!dry(f.tx, f.tz) || inBase(f.tx, f.tz, 1) || hyp(f.tx - C.x, f.tz - C.z) > C.fr * 1.3 || hit(f.tx, f.tz, .1)) continue; f.x = f.tx; f.z = f.tz; if (warm >= 3 && seen(f.x, f.z, 2)) { const d = doorFor(f, 3); if (!d) continue; f.door = d; f.bx = f.x; f.bz = f.z; f.x = d.ix; f.z = d.iz; f.st = 'back'; f.leg = 0; } all.push(f); n++; }
    // drivers leave the cars that stand at the kerb
    for (const c of cars) if (c.on && c.stop > .9 && c.v < .2 && c.e.calm && !c.man && !c.big && seen(c.x, c.z, 4) && all.length < Q.folk + 20) { const X = c.x + Math.cos(c.h) * -1.4, Z = c.z + Math.sin(c.h) * 1.4, f = { pose: 'drive', x: X, z: Z, hx: X, hz: Z, hh: c.h, h: c.h, st: 'ok', wait: 9, look: dress(R, 'town'), ph: R() * 9, d: {}, v0: RUN, car: c }; c.man = f; all.push(f); }
    const M = x.mob(); busy = 0;
    for (const f of all) { if (f.off) continue; if (f.hid && f.st !== 'ok') f.hid = false; step(f, dt); if (f.car && (f.st === 'ok' && !danger(f) || !f.car.on)) { f.off = true; f.car.man = null; continue; } if (f.st === 'run') busy++; if (f.st !== 'in') for (const u of M) { const dx = f.x - u.x, dz = f.z - u.z, m = (u.def.r || 1.4) + .8, q = dx * dx + dz * dz; if (q < m * m) { const d = Math.sqrt(q) || 1; f.x += dx / d * (m - d); f.z += dz / d * (m - d); } } }
    for (let i = all.length - 1; i >= 0; i--) if (all[i].off) { if (all[i].car) all[i].car.man = null; all[i] = all[all.length - 1]; all.pop(); }
    for (const g of groups) if (g.ball && g.list) { const b = g.ball, L = g.list; b.on = L.every(f => f.st === 'ok'); if (!b.on) continue; if ((b.t += dt * .75) >= 1) { b.t = 0; b.i = b.j; b.j = (b.j + 1 + (R() * (L.length - 1) | 0)) % L.length; if (b.j === b.i) b.j = (b.i + 1) % L.length; } const p = L[b.i], q = L[b.j]; g.bx = p.x + (q.x - p.x) * b.t; g.bz = p.z + (q.z - p.z) * b.t; g.by = .9 + Math.sin(b.t * PI) * 1.7; }
    C.run = busy; C.folk = all.length;
  }

  // ---------- drawing ----------
  const O = new THREE.Object3D(); O.rotation.order = 'YXZ'; const at = (X, y, Z, h, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => { O.position.set(X, y, Z); O.rotation.set(rx, h, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); return O.matrix; };
  const flag = (f, k, w, hgt, lift, y, t, wave) => { const s = Math.sin(f.h), c = Math.cos(f.h), X = f.x + s * .32 - c * .3, Z = f.z + c * .32 + s * .3; things('pole', at(X, y + lift - 1.2, Z, f.h, 1, hgt + 1.2, 1)); const side = wave ? w / 2 : 0; folk.board(at(X + c * side, y + lift + hgt - (wave ? .4 : .1), Z - s * side, f.h, w, w * (wave ? .66 : .53), 1), k, wave ? .22 : 0, t * 5 + f.ph); };
  function draw(t) {
    folk.begin(); const d = C.h; if (d > 230) { folk.end(); return; }
    const dt = clamp(t - (draw.t ?? t), 0, .1); draw.t = t; for (const p of parked) if (!p.hide && seen(p.x, p.z, 3) && known(p.x, p.z)) x.car2(p);
    for (const s of shelters) if (seen(s.x, s.z, 4)) { const y = H(s.x, s.z); things('shelter', at(s.x, y - .1, s.z, s.h)); if (d < 90 || alert(s.x, s.z)) folk.board(at(s.x + s.s * 1.62, y + 2.98, s.z + s.c * 1.62, s.h, 2.9, .97, 1), 'shelter'); }
    // the entrance of a protected space stands out only while it is needed: it rises with the siren and is gone some seconds after the all-clear. A
    // quiet town keeps its own colours, and the green means something when it appears. Not in the villages of others: they have no such signs
    if (d < 150) for (const q of doors) { if (!q.e || q.e.def.neutral) continue; q.on = alert(q.px, q.pz) ? SIGN : Math.max(0, (q.on || 0) - dt); q.up = clamp((q.up || 0) + (q.on > 0 ? dt : -dt) / .3, 0, 1); if (!q.up || !seen(q.px, q.pz, 3)) continue; const y = H(q.x, q.z), s = Math.sin(q.h), c = Math.cos(q.h), u = q.up * (2 - q.up); things('portal', at(q.px, y - .05, q.pz, q.h, .86, .86 * u, .86)); folk.board(at(q.px + s * .55, y + 2.52 * u, q.pz + c * .55, q.h, 1.95, .65 * u, 1), 'shelter'); }
    for (const b of beaches) if (b.kiosk && seen(b.kiosk.x, b.kiosk.z, 4)) { const k = b.kiosk, y = H(k.x, k.z); things('kiosk', at(k.x, y, k.z, k.h)); folk.board(at(k.x + Math.sin(k.h) * 1.3, y + 3.05, k.z + Math.cos(k.h) * 1.3, k.h, 3.4, .85, 1), 'kiosk'); }
    for (const g of groups) if (g.towels && g.q < 200 && seen(g.x, g.z, 4)) { const y = H(g.x, g.z); if (g.shade) things(g.shade, at(g.x, y - .1, g.z, g.x % 3, 1.08, 1.08, 1.08, .07, .05)); for (const [X, Z, h, c] of g.towels) things('towel', at(X, H(X, Z) + .02, Z, h), c); }
    for (const g of groups) if (g.ball?.on && g.list && g.bx !== undefined && seen(g.bx, g.bz, 2)) things('ball', at(g.bx, H(g.bx, g.bz) + g.by, g.bz, t * 3, 1.25), g.ball.c);
    if (demo?.g && seen(demo.g.x, demo.g.z, 30)) {
      const D = demo, on = D.g.list.some(f => f.carry !== 0 && f.d.carry === 'front' && f.st === 'ok'); for (const [k, X, Z, h] of D.props) things(k, at(X, H(X, Z), Z, h));
      { const [X, Z, h] = D.van; x.put('van', x.stand(X, Z, h + PI / 2, .85, 1.6), [.32, .5, 1.1]); const on = t * 2.4 % 1 < .5; things('lamp', at(X, H(X, Z) + 2.0, Z, h + PI / 2, 1, on ? 1 : .5, 1)); folk.board(at(X - Math.sin(h) * .98, H(X, Z) + 1.05, Z - Math.cos(h) * .98, h, 1.5, .47, 1), 'police'); }
      { const [X, Z, h] = D.plate, y = H(X, Z); things('pole', at(X, y, Z, h, 2, 3.4, 2)); const n = PLATE[D.d.city] || 'kaplan', w = n === 'kaplan' ? 2.9 : 3.4, v = n === 'kaplan' ? .73 : .7; folk.board(at(X, y + 3.3, Z, h + PI / 2, w, v, 1), n); folk.board(at(X, y + 3.3, Z, h, w, v, 1), n); }
      { const [X, Z, h] = D.tail, y = H(X, Z); for (const o of [-1.25, 1.25]) things('bar', at(X + Math.cos(h) * o, y, Z - Math.sin(h) * o, h)); folk.board(at(X - Math.sin(h) * .1, y + 1.65, Z - Math.cos(h) * .1, h + PI, 2.4, .75, 1), 'closed'); }
      if (on) { const [X, Z, h] = D.big, y = H(X, Z); folk.board(at(X, y + 1.35, Z, h, D.W * 2 - .4, 1.15, 1), (D.d.city ?? 2) === 2 ? 'big' : 'big2', .05, t * 2); }
    }
    scenes.draw(t, seen);
    for (const f of all) {
      if (f.hid) continue; if (f.st === 'in' || !seen(f.x, f.z, 2) || !known(f.x, f.z)) { if (f.d.carry === 'sign' && f.st === 'in' && f.g?.live) lay(f); continue; }
      const k = f.look.s * SIZE, g = H(f.x, f.z), y = Math.max(g, wy - .75) + (f.st === 'ok' && f.d.up || 0), p = f.ph; let lean = 0, sink = 0, rx = 0, up = 0; const moving = f.st === 'run' || f.st === 'back' || f.st === 'come' || f.st === 'leave' || (f.pose === 'walk' || f.pose === 'stream') && f.sp > .1 || f.pose === 'round', arm = f.d.carry && f.st !== 'run' && f.st !== 'lie' ? f.d.carry : '';
      if (f.st === 'lie') { set(.05, -.05, -2.75, -2.75); rx = PI / 2; up = .17; }
      else if (f.st === 'run') { const s = Math.sin(p * 1.05); set(s * .95, -s * .95, -s * 1.15 - .45, s * 1.15 - .45); lean = .24; up = Math.abs(Math.cos(p * 1.05)) * .1; }
      else if (moving) { const s = Math.sin(p * 1.5); set(s * .52, -s * .52, -s * .45, s * .45); }
      else if (f.pose === 'sit') { set(-1.42, -1.5, -.35 + Math.sin(p * .7) * .25, .55); sink = .8; lean = -.18; } else if (f.pose === 'sun') { set(-.04, -.12, -.1, -2.6); rx = -PI / 2; up = .16; }
      else if (f.pose === 'wade') { const s = Math.sin(p * 1.6); set(s * .3, -s * .3, -.5 - Math.max(0, Math.sin(p * 1.1)) * 1.6, -.4 + s * .4); }
      else if (f.pose === 'ball') { const b = f.g.ball, L = f.g.list, me = L[b.j] === f && b.t > .5 || L[b.i] === f && b.t < .3; set(.08, -.12, me ? -2.4 : -.5, me ? -2.4 : -.5); up = me ? .14 : Math.abs(Math.sin(p * 3)) * .04; }
      else if (f.pose === 'demo') { const q = Math.sin(t * 5.6 + (p | 0) * .7); up = Math.max(0, q) * .1; set(.05, -.05, f.d.carry ? -.8 : -2.2 + q * .5, f.d.carry ? -.8 : (f.d.ph * 7 % 1 < .5 ? -2.2 - q * .5 : -.2)); if (f.d.carry === 'front') set(.05, -.05, -1.25, -1.25); if (f.d.carry === 'drum') set(0, 0, -.9 + Math.sin(t * 13 + p) * .4, -.9 - Math.sin(t * 13 + p) * .4); }
      else if (f.pose === 'work') { const q = Math.sin(t * 2.2 + p); set(.25, -.2, -.9 + q * .5, -.9 - q * .4); lean = .5 + q * .12; } else if (f.pose === 'steer') set(.05, -.05, -1.5 + Math.sin(t * 3 + f.d.ph) * .7, -.15);
      else if (f.pose === 'guard') set(.1, -.1, .25, .25); else set(.04, -.04, -.35 - Math.max(0, Math.sin(p * 1.7 + f.ph)) * .8, -.15);
      const M = rx > 0 ? at(f.x, y + up, f.z, f.h, k, k, k, rx) : at(f.x, y + up + .02, f.z, f.h, k, k, k, rx); const load = f.st === 'lie' || f.st === 'run' ? '' : f.d.load, held = load && load !== 'bag' && f.full !== false; if (held) { J[2] = J[3] = -1.15; } folk.person(M, f.look, J, lean, sink);
      if (load === 'bag') things('bag', at(f.x, y + up, f.z, f.h, k)); else if (held) things(load, at(f.x + Math.sin(f.h) * .5, y + up + .95 * k, f.z + Math.cos(f.h) * .5, f.h, k)); if (f.look.head && f.st !== 'lie' && f.st !== 'run') things(f.look.head, at(f.x, y + up, f.z, f.h, k));
      if (arm === 'flag') flag(f, 'flag', 1.75, 2.5, 1.5, y + up, t, true); else if (arm === 'sign') flag(f, f.d.slogan, 1.7, 1.75, 1.5, y + up, t, false); else if (arm === 'drum' && !moving) things('drum', at(f.x, y + up, f.z, f.h, k)); if (f.d.carry === 'sign' && f.st === 'run' && f.g?.live) lay(f);
    }
    x.air?.draw(t); const e = folk.end(); C.fcalls = e.calls; C.ftris = e.tris; C.people = e.n;
  }
  const lay = f => { if (seen(f.hx, f.hz, 2)) folk.board(at(f.hx, H(f.hx, f.hz) + .1 + f.d.ph * .006, f.hz, f.d.ph, 1.7, .9, 1, -PI / 2), f.d.slogan); };   // signs stay on the road while their owners are in the shelter
  const out = { all, hit, groups, scenes, board: folk.board, doors: () => doors, shelters, parked, beaches, spots: [], update, draw, demo: () => demo, dispose() { folk.dispose(); for (const k in geo) geo[k].dispose(); } };
  return out;
}
