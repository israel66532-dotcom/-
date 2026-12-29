// Seven Fronts — models v2: enemy structures. Improvised and rough: rendered block, raw concrete, rusted sheet,
// packed earth, timber, burlap and netting — no clean slabs, no cladding.
import { G, M, C, mix, sh, S, glow, rng, fbm3, V, fillet, smoothPath } from './models-core.js';
import { T, bpal, slab, wins, wall, block, gable, vent, pipeRun, tank, hTank, dish, mast, lampPost, tWalls, sandbags, crate, drum, pallet, container, camoNet, stairs, rail, flag, generator, canopy } from './models-bkit.js';
import { pal, tyre, cannon, mgun, antenna, tankGun } from './models-kit.js';

export const EBLD = {};
export const EARTH = 20;                                  // surface id of bare earth / compacted soil
export const BAKE = { dust: { h: 0.9, a: 0.3, top: 0.05 } };
const TAU = Math.PI * 2;

export function epb(p) {
  const B = bpal(p);
  B.render = M(mix(C(p.light), C(0xb3a78b), 0.65), 12); B.renderD = sh(B.render, 0.8); B.renderL = sh(B.render, 1.1);
  B.blockM = M(0x8d897f, 18); B.blockD = M(0x736f67, 18); B.raw = M(0x9a968a, 2); B.mud = M(0x9a8260, 12);
  B.earthM = M(0x95866f, EARTH); B.earthD = M(0x7b6e5a, EARTH); B.earthL = M(0xa6987f, EARTH);
  B.sheet = M(0x7e817c, 13); B.sheetR = M(0x76533b, 13); B.sheetD = M(0x5d4433, 13);
  B.burlap = M(0x8f7f5a, 17); B.oliveP = M(0x55583f, 0); B.oliveD = M(0x3e4230, 0); B.tyre = M(0x1c1c1d, 4); B.tankB = M(0x1d1e20, 0);
  B.door = M(0x4a5045, 0); B.timber = M(0x6f5a3c, 8); B.timberD = M(0x55442e, 8);
  return B;
}
// packed-earth pad (same footprint and foundation as the slabs, no joints)
export const ground = (g, B, W, D, seed, o = {}) => slab(g, W, D, { top: o.top || B.earthM, side: B.earthD, panel: 3.4, gap: 0, b: 0.14, seed, stain: 0.55, var: 0.08 });
// earth bank along a polyline [[x,z]..]: h high, w wide at the base, uneven crest, tapering at both ends
export function berm(g, B, pts, h, w, o = {}) {
  const P = smoothPath(pts.map(q => [q[0], 0, q[1]]), 3), n = P.length - 1, sd = (o.seed ?? 3) * 7.7, rows = [], S = [0];
  for (let i = 1; i <= n; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
  const tp = o.taper ?? Math.min(0.9, S[n] * 0.3), y0 = T - 0.03;
  for (let i = 0; i <= n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, q = P[i];
    let e = Math.min(1, Math.min(S[i], S[n] - S[i]) / tp); e = e * e * (3 - 2 * e);
    const k1 = fbm3(q[0] * 0.9 + sd, 0.3, q[2] * 0.9), k2 = fbm3(q[0] * 1.3 + sd, 4.1, q[2] * 1.3), hh = h * e * (0.78 + 0.44 * k1), sh2 = (k2 - 0.5) * w * 0.16, ww = w * (0.55 + 0.45 * e);
    const at = (d, yy) => [q[0] + nx * d, y0 + yy, q[2] + nz * d];
    rows.push([at(-ww / 2, 0), at(-ww * 0.2 + sh2, hh * 0.82), at(sh2 + ww * 0.02, hh), at(ww * 0.23 + sh2, hh * 0.78), at(ww / 2, 0)]);
  }
  g.surface(rows, o.m || B.earthM, { crease: o.crease ?? 58, flip: true, vm: (i, j) => (j === 2 ? 1.1 : j === 0 || j === 4 ? 0.9 : 1) * (0.9 + 0.2 * fbm3(i * 0.7 + sd, j, 2.2)) });
  return g;
}
// stack of tyres
export function tyres(g, B, x, y, z, n, o = {}) {
  const r = o.r ?? 0.36, R = rng(o.seed ?? 5);
  for (let i = 0; i < n; i++) g.lathe([[r * 0.55, 0], [r * 0.9, 0], [r, 0.06], [r, 0.16], [r * 0.9, 0.22], [r * 0.55, 0.22]], B.tyre, { at: [x + (R() - 0.5) * 0.06, y + i * 0.22, z + (R() - 0.5) * 0.06], n: 8, crease: 50 });
  return g;
}
// unfinished column with reinforcing bars
function stub(g, B, x, y, z, h = 0.7) {
  g.box(x, y, z, 0.3, h, 0.3, B.raw, { b: 0.02, nb: true });
  g.thin(() => { for (const [a, b] of [[-0.09, -0.09], [0.09, -0.09], [0.09, 0.09], [-0.09, 0.09]]) g.tube([x + a, y + h, z + b], [x + a * 1.5, y + h + 0.5, z + b * 1.3], 0.014, B.rust, { n: 3, caps: false }); });
}
// free-standing block wall from (x0,z0) to (x1,z1) built of segments of slightly different heights
function yardWall(g, B, x0, z0, x1, z1, h, R, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.3)), ry = Math.atan2(-(z1 - z0), x1 - x0), th = o.th ?? 0.24;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, hh = o.broken === i ? h * 0.5 : h + (R() - 0.5) * 0.16, m = R() < 0.4 ? B.blockM : sh(B.render, 0.9 + R() * 0.16);
    g.box(x0 + (x1 - x0) * t, T, z0 + (z1 - z0) * t, L / n - 0.02, hh, th, m, { b: 0.025, nb: true, r: [0, ry, 0], ct: B.blockD });
  }
}
// ridge tent along local X
function tent(g, B, x, z, ry, L, w, h, m) {
  return g.at([x, T, z], [0, ry, 0], () => {
    const a = w / 2;
    g.prof([[-a, 0], [a, 0], [a + 0.05, 0.6], [0, h], [-a - 0.05, 0.6]], -L / 2, L / 2, m, { b: 0, n0: true, crease: 20, cf: i => (i === 2 || i === 3 ? sh(m, 1.08) : null) });
    g.keep(() => g.quad([L / 2 + 0.006, 0, 0.3], [L / 2 + 0.006, 0, -0.3], [L / 2 + 0.006, h * 0.72, -0.05], [L / 2 + 0.006, h * 0.72, 0.05], M(0x1b1a16, 5)));
    g.tube([-L / 2 - 0.02, h + 0.02, 0], [L / 2 + 0.02, h + 0.02, 0], 0.035, sh(m, 0.8), { n: 4 });
    g.thin(() => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.tube([sx * L * 0.42, 0.6, sz * (a + 0.05)], [sx * L * 0.46, 0, sz * (a + 0.7)], 0.01, B.timberD, { n: 3, caps: false }); });
  });
}

export const tintR = (R, m, a = 0.06) => sh(m, 1 + (R() - 0.5) * 2 * a);
// patchwork of corrugated sheets over the quad a,b,c,d (counter-clockwise seen from above; a→b along the eave, a→d up the slope)
export function sheets(g, B, a, b, c, d, nu, nv, R, o = {}) {
  const mats = o.mats || [B.sheetR, B.sheetR, B.sheetD, B.sheet], th = o.th ?? 0.05, va = o.var ?? 0.1;
  const nm = V.norm(V.cross(V.sub(c, a), V.sub(d, b)));
  const Pt = (u, v, e) => V.add(V.lerp(V.lerp(a, b, u), V.lerp(d, c, u), v), V.mul(nm, e));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const m = tintR(R, mats[Math.floor(R() * mats.length)], va), e = j * 0.014 + R() * 0.006, v0 = j / nv - (j ? 0.04 : 0), v1 = (j + 1) / nv;
    g.quad(Pt(i / nu, v0, e), Pt((i + 1) / nu, v0, e), Pt((i + 1) / nu, v1, e), Pt(i / nu, v1, e), m);
  }
  const ed = sh(mats[0], 0.7);
  g.quad(Pt(0, 0, -th), Pt(0, 1, -th), Pt(1, 1, -th), Pt(1, 0, -th), sh(mats[0], 0.5));
  g.quad(Pt(0, 0, -th), Pt(1, 0, -th), Pt(1, 0, 0), Pt(0, 0, 0), ed);
  g.quad(Pt(0, 1, -th), Pt(0, 0, -th), Pt(0, 0, 0), Pt(0, 1, 0), ed);
  g.quad(Pt(1, 0, -th), Pt(1, 1, -th), Pt(1, 1, 0), Pt(1, 0, 0), ed);
  if (o.top !== false) g.quad(Pt(1, 1, -th), Pt(0, 1, -th), Pt(0, 1, 0), Pt(1, 1, 0), ed);
  return g;
}
// sheet gable roof, ridge along X
export function sheetGable(g, B, x, z, w, d, y, R, o = {}) {
  const rise = o.rise ?? 0.8, ov = o.over ?? 0.25, hw = w / 2 + ov, sl = rise / (d / 2), ye = y - sl * ov, nu = o.nu || Math.round((w + ov * 2) / 0.95);
  sheets(g, B, [x - hw, ye, z + d / 2 + ov], [x + hw, ye, z + d / 2 + ov], [x + hw, y + rise, z], [x - hw, y + rise, z], nu, 2, R, { ...o, top: false });
  sheets(g, B, [x + hw, ye, z - d / 2 - ov], [x - hw, ye, z - d / 2 - ov], [x - hw, y + rise, z], [x + hw, y + rise, z], nu, 2, R, { ...o, top: false });
  g.tube([x - hw - 0.02, y + rise + 0.02, z], [x + hw + 0.02, y + rise + 0.02, z], 0.05, B.sheetD, { n: 4 });
  if (o.wall) for (const s of [1, -1]) g.tri([x + s * w / 2, y, z + s * d / 2], [x + s * w / 2, y, z - s * d / 2], [x + s * w / 2, y + rise, z], o.wall);
  return g;
}
// rocket / missile along local +Z with the tail at z = 0; o.fins: [[z0, z1, span, sweep, roll]..] cruciform sets
export function missile(g, L, r, m, o = {}) {
  const nl = o.nose ?? r * 5, n = o.n || 8, tip = o.tip || m;
  g.lathe([[0, 0], [r * 0.8, 0], [r, r * 0.5], [r, L - nl], [r * 0.86, L - nl * 0.62], [r * 0.56, L - nl * 0.28], [r * 0.2, L - nl * 0.04], [0, L]], m, { ax: 'z', n, cs: [o.tail || sh(m, 0.55), m, o.body || m, tip, tip, tip, tip] });
  if (o.band) g.keep(() => g.lathe([[r * 1.012, o.band[0]], [r * 1.012, o.band[1]]], o.band[2], { ax: 'z', n }));
  for (const f of o.fins || []) for (let k = 0; k < 4; k++) g.at([0, 0, 0], [0, 0, (f[4] ?? Math.PI / 4) + k * Math.PI / 2], () => g.thin(() => g.quad2([0, r * 0.9, f[0]], [0, r * 0.9, f[1]], [0, r + f[2], f[1] - (f[3] ?? 0) * 0.3], [0, r + f[2], f[0] + (f[3] ?? 0)], o.fm || sh(m, 0.85))));
  return g;
}
// heightfield patch: X from x0..x1, Z from zr(x) = [za, zb]; h(x, z) = height above the pad
export function mound(g, B, x0, x1, zr, nx, nz, h, o = {}) {
  const rows = [], sd = o.seed ?? 1;
  for (let i = 0; i <= nz; i++) { const row = []; for (let j = 0; j <= nx; j++) { const x = x0 + (x1 - x0) * j / nx, [za, zb] = zr(x), z = za + (zb - za) * i / nz; row.push([x, T - 0.03 + h(x, z), z]); } rows.push(row); }
  g.surface(rows, o.m || B.earthM, { crease: o.crease ?? 66, flip: true, vm: (i, j) => 0.8 + 0.4 * fbm3(i * 0.6 + sd, j * 0.6, sd * 1.7), cf: o.cf ? (i, j) => o.cf(i, j, rows) : null });
  return rows;
}
// precast arch portal along Z (opening faces +Z): inner radius ri, outer ro, straight legs of height leg
export function archPortal(g, cx, y, z0, z1, ri, ro, leg, m, o = {}) {
  const n = o.n || 8, mi = o.mi || sh(m, 0.6);
  const P = (i, r, z) => { const a = Math.PI * i / n; return [cx + Math.cos(a) * r, y + leg + Math.sin(a) * r, z]; };
  const N = (i, s) => { const a = Math.PI * i / n; return [Math.cos(a) * s, Math.sin(a) * s, 0]; };
  for (let i = 0; i < n; i++) {
    g.quadN(P(i, ro, z1), P(i, ro, z0), P(i + 1, ro, z0), P(i + 1, ro, z1), N(i, 1), N(i, 1), N(i + 1, 1), N(i + 1, 1), m);
    g.quadN(P(i, ri, z0), P(i, ri, z1), P(i + 1, ri, z1), P(i + 1, ri, z0), N(i, -1), N(i, -1), N(i + 1, -1), N(i + 1, -1), mi);
    g.quad(P(i, ri, z1), P(i, ro, z1), P(i + 1, ro, z1), P(i + 1, ri, z1), m);
  }
  for (const s of [1, -1]) g.box(cx + s * (ri + ro) / 2, y, (z0 + z1) / 2, ro - ri, leg, z1 - z0, m, { b: 0, nb: true, cf: null });
  const pts = [[cx - ri, y - (o.drop ?? 0), o.zb ?? z0 + 0.05], [cx + ri, y - (o.drop ?? 0), o.zb ?? z0 + 0.05]];
  for (let i = 0; i <= n; i++) { const q = P(i, ri, o.zb ?? z0 + 0.05); pts.push(q); }
  g.keep(() => g.cap(pts, o.dark || M(0x050505, 0)));
  return g;
}

// ═════════════════════════════ EHQ — walled compound around a three-storey command building ═════════════════════════════
EBLD.ehq = p => {
  const B = epb(p), g = new G(), R = rng(101), P = pal(p);
  ground(g, B, 12, 12, 31);
  const win = q => () => ({ mull: 1, lit: R() < q, fm: B.woodD });
  const A = { x: -2.3, z: -2.9, w: 6.2, d: 4.8, h: 5.0 };
  const rA = block(g, B, A.x, A.z, A.w, A.d, T, A.h, B.render, { cb: 0.04, bands: [{ v0: 0, v1: 0.5, m: B.renderD }, { v0: 2.62, v1: 2.8, m: B.renderD }],
    F: [...wins(3, -2.1, 2.1, 3.4, 0.9, 1.1, win(0.2)), { c: -2.0, v: 0, w: 1.1, h: 2.0, t: 'door', dbl: true }, ...wins(2, 0.3, 2.2, 1.0, 0.9, 1.1, win(0.2))],
    R: [...wins(2, -1.2, 1.2, 3.4, 0.8, 1.1, win(0.15)), ...wins(2, -1.2, 1.2, 1.0, 0.8, 1.1, win(0.15))],
    B: [...wins(3, -2, 2, 3.4, 0.8, 1.0, win(0.1)), ...wins(3, -2, 2, 1.0, 0.8, 1.0, win(0.1))],
    L: [...wins(2, -1.2, 1.2, 3.4, 0.8, 1.1, win(0.15)), ...wins(2, -1.2, 1.2, 1.0, 0.8, 1.1, win(0.15))],
    roof: { t: 'parapet', ph: 0.5, pt: 0.2, m: B.roof, cop: B.renderD } });
  // command room on the roof with a wide observation band, rusted sheet canopy
  const C3 = { x: -3.7, z: -3.1, w: 3.0, d: 3.6, h: 2.05 }, yd = rA.deck;
  const rC = block(g, B, C3.x, C3.z, C3.w, C3.d, yd, C3.h, B.renderL, { cb: 0.04, F: [{ c: 0, v: 0.95, w: 2.2, h: 0.8, t: 'glass', nx: 3, ny: 1, fm: B.woodD }], R: [{ c: 0.4, v: 0.95, w: 1.8, h: 0.8, t: 'glass', nx: 2, ny: 1, fm: B.woodD }, { c: -1.2, v: 0, w: 0.8, h: 1.9, t: 'door' }],
    L: [{ c: 0, v: 0.95, w: 2.0, h: 0.8, t: 'glass', nx: 2, ny: 1, fm: B.woodD }], roof: { t: 'slab', over: 0.3, th: 0.1, m: B.sheetR } });
  mast(g, B, C3.x - 0.9, rC.top, C3.z - 1.2, 0.4, { w: 0.24, whip: 0.3, m: B.steelD });
  dish(g, B, C3.x + 0.8, rC.top, C3.z + 0.9, 0.42, 0.6, 0.7, { m: B.renderL });
  antenna(g, C3.x + 1.1, rC.top, C3.z - 1.4, 0.6, P);
  // unfinished half of the roof: column stubs, water tanks, sandbagged gun nest
  for (const [x, z] of [[0.55, -0.75], [0.55, -5.05], [-1.9, -0.75]]) stub(g, B, x, yd, z, 0.8);
  tank(g, B, -0.4, yd, -4.3, 0.42, 0.95, B.tankB, { legs: 0.35, n: 10 });
  tank(g, B, -0.5, yd, -3.2, 0.36, 0.8, B.tankB, { legs: 0.2, n: 10 });
  sandbags(g, B, -0.5, yd, -1.05, 0, 2.0, 3, { m: B.burlap, seed: 2 });
  sandbags(g, B, 0.42, yd, -1.7, Math.PI / 2, 1.4, 3, { m: B.burlap, seed: 3 });
  mgun(g, -0.5, yd + 0.78, -1.2, P, { L: 0.6, r: [0, 0, 0] });
  g.tube([-0.5, yd, -1.45], [-0.5, yd + 0.74, -1.3], 0.03, B.iron, { n: 4 });
  pipeRun(g, [[-0.4, yd + 0.4, -4.75], [-0.4, yd + 0.15, -5.2], [-0.4, T + 0.3, -5.36]], 0.04, B.steelD, { n: 5 });
  // balcony over the entrance
  g.box(-0.3, T + 2.64, A.z + A.d / 2 + 0.5, 3.0, 0.12, 1.0, B.raw, { b: 0.02 });
  rail(g, B, [[-1.78, T + 2.76, -0.52], [-1.78, T + 2.76, 0.46], [1.18, T + 2.76, 0.46], [1.18, T + 2.76, -0.52]], 0.85, B.iron);
  for (const x of [-1.7, 1.1]) g.box(x, T, 0.36, 0.2, 2.64, 0.2, B.raw, { b: 0.02, nb: true });
  g.keep(() => g.box(-0.3, T + 3.05, 0.475, 1.0, 0.4, 0.02, P.acc, { b: 0 }));
  // garage annex: bare block, sheet roof, half-open shutter
  const rB = block(g, B, 3.6, -3.5, 3.6, 3.6, T, 2.9, B.blockM, { cb: 0.03, F: [{ c: 0, v: 0, w: 2.5, h: 2.3, t: 'roll', open: 0.45, m: B.sheetD, rib: 0.22 }], R: [{ c: 0, v: 1.5, w: 0.9, h: 0.6, t: 'vent' }], roof: { t: 'none' } });
  sheets(g, B, [1.6, rB.top + 0.02, -1.5], [5.6, rB.top + 0.02, -1.5], [5.6, rB.top + 0.3, -5.5], [1.6, rB.top + 0.3, -5.5], 5, 2, R, { mats: [B.sheet, B.sheet, B.sheetR, B.sheetD] });
  tyres(g, B, 5.0, rB.top + 0.22, -4.4, 1); for (const [x, z] of [[2.3, -2.4], [4.4, -3.0], [3.3, -4.9]]) g.blob(x, rB.top + 0.14 + (-1.5 - z) * 0.07, z, 0.2, 0.1, 0.16, B.blockD, { lv: 0 });
  // compound wall with a gate, gate posts with lamps
  yardWall(g, B, -5.75, -5.75, 5.75, -5.75, 2.2, R);
  yardWall(g, B, -5.75, 5.75, -5.75, -5.75, 2.2, R, { broken: 1 });
  yardWall(g, B, 5.75, -5.75, 5.75, 5.75, 2.2, R);
  yardWall(g, B, -5.75, 5.75, -1.7, 5.75, 2.2, R); yardWall(g, B, 2.1, 5.75, 5.75, 5.75, 2.2, R);
  for (const x of [-1.5, 1.9]) { g.box(x, T, 5.75, 0.44, 2.7, 0.44, B.raw, { b: 0.04, nb: true }); g.lathe([[0.1, 0], [0.12, 0.1], [0, 0.16]], B.lampW, { at: [x, T + 2.7, 5.75], n: 6 }); }
  g.box(-1.5, T + 0.05, 4.86, 0.07, 2.0, 1.7, B.door, { b: 0, r: [0, 0.18, 0] });
  g.box(1.9, T + 0.05, 4.9, 0.07, 2.0, 1.7, B.door, { b: 0, r: [0, -0.3, 0] });
  for (const z of [-5.0, 4.6]) g.blob(-5.5, T, z > 0 ? 1.9 : 1.9, 0.5, 0.22, 0.6, B.blockD, { lv: 0 });
  // courtyard: flag, guard post of barrels and bags, netted stores, generator, drums
  flag(g, B, 4.3, T, 4.2, 4.4, P.acc, { ry: 2.4, w: 1.3, h: 0.8 });
  sandbags(g, B, -2.9, T, 4.3, 0.2, 1.8, 3, { m: B.burlap, seed: 5 });
  for (const [x, z] of [[-3.9, 4.9], [-3.3, 5.05]]) drum(g, B, x, T, z, B.oliveP);
  camoNet(g, B, [[2.3, 0.4], [5.3, 0.4], [5.3, 3.4], [2.3, 3.4]], T, 2.3, { seed: 7, sag: 0.4, n: 5 });
  crate(g, B, 3.2, T, 1.2, 1.5, 0.5, 0.6, 0.1, B.oliveP); crate(g, B, 3.3, T + 0.5, 1.2, 1.4, 0.4, 0.55, 0.16, B.oliveD); crate(g, B, 4.6, T, 2.3, 0.9, 0.7, 0.9, 0.5);
  for (const [x, z] of [[4.7, 1.0], [4.1, 0.9], [4.45, 1.5]]) drum(g, B, x, T, z, R() < 0.5 ? B.rust : B.oliveD);
  generator(g, B, 1.2, T, -4.6, Math.PI / 2, B.oliveP);
  tyres(g, B, -4.9, T, 0.6, 3, { seed: 4 }); tyres(g, B, -4.2, T, 0.4, 2, { seed: 6 });
  lampPost(g, B, -5.3, T, -0.6, 3.6, Math.PI / 2);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 3, 0], height: 7.4, bake: BAKE };
};

// ═════════════════════════════ ECAMP — training camp: tents, block hut, obstacle yard ═════════════════════════════
EBLD.ecamp = p => {
  const B = epb(p), g = new G(), R = rng(102), P = pal(p);
  ground(g, B, 10, 8, 32);
  const cv = [B.canvas, M(mix(C(p.dark), C(0x77705a), 0.7), 5), B.tarp];
  tent(g, B, -3.1, -1.95, 0.04, 3.4, 2.5, 1.9, cv[0]);
  tent(g, B, -3.2, 1.1, -0.05, 3.4, 2.5, 1.9, cv[1]);
  tent(g, B, 0.6, -1.95, 0.03, 3.2, 2.4, 1.85, cv[2]);
  // block hut with a rusted mono-pitch roof and a shaded porch
  const rH = block(g, B, 3.3, -2.2, 2.9, 3.0, T, 2.4, B.render, { cb: 0.03, bands: [{ v0: 0, v1: 0.45, m: B.renderD }], F: [{ c: -0.5, v: 0, w: 0.9, h: 1.9, t: 'door' }, { c: 0.75, v: 1.0, w: 0.7, h: 0.8, t: 'win', mull: 1, fm: B.woodD }], L: [{ c: 0, v: 1.0, w: 0.8, h: 0.8, t: 'win', mull: 1, fm: B.woodD }], roof: { t: 'none' } });
  sheets(g, B, [1.6, rH.top + 0.02, -0.3], [5.0, rH.top + 0.02, -0.3], [5.0, rH.top + 0.36, -4.0], [1.6, rH.top + 0.36, -4.0], 4, 2, R);
  canopy(g, B, 3.3, T + 2.1, -0.7, 0, 2.6, 1.3, B.sheetD, { h: 2.1 });
  tank(g, B, 4.3, rH.top + 0.25, -3.1, 0.36, 0.8, B.tankB, { n: 10 });
  antenna(g, 2.2, rH.top + 0.2, -3.4, 1.0, P);
  // parade / obstacle yard at the front: climbing wall, bars, tyre run, crawl wire, targets
  g.box(-0.6, T, 2.2, 1.8, 1.7, 0.16, B.timber, { b: 0.015, nb: true });
  for (let i = 0; i < 4; i++) g.box(-0.6, T + 0.3 + i * 0.4, 2.29, 1.8, 0.05, 0.03, B.timberD, { b: 0 });
  g.thin(() => { for (const x of [1.2, 3.0]) for (const z of [1.5, 2.2]) g.tube([x, T, z], [x, T + 1.9, z], 0.04, B.timber, { n: 4 }); for (const z of [1.5, 2.2]) g.tube([1.2, T + 1.9, z], [3.0, T + 1.9, z], 0.035, B.timber, { n: 4 }); for (let i = 0; i < 6; i++) g.tube([1.35 + i * 0.3, T + 1.9, 1.5], [1.35 + i * 0.3, T + 1.9, 2.2], 0.02, B.iron, { n: 3, caps: false }); });
  for (let i = 0; i < 6; i++) g.at([-0.9 + Math.floor(i / 2) * 0.62, T + 0.02, 2.95 + (i % 2) * 0.62], [Math.PI / 2 * 0, 0, 0], () => g.lathe([[0.2, 0], [0.3, 0], [0.33, 0.05], [0.33, 0.13], [0.3, 0.18], [0.2, 0.18]], B.tyre, { n: 7 }));
  g.thin(() => { for (let i = 0; i < 4; i++) for (const x of [3.6, 4.6]) g.tube([x, T, 0.9 + i * 0.75], [x, T + 0.45, 0.9 + i * 0.75], 0.02, B.timberD, { n: 3, caps: false }); for (let i = 0; i < 4; i++) g.tube([3.6, T + 0.42, 0.9 + i * 0.75], [4.6, T + 0.42, 0.9 + i * 0.75], 0.008, B.iron, { n: 3, caps: false }); });
  for (const x of [-2.4, -1.8]) { g.box(x, T + 0.5, 3.55, 0.42, 0.75, 0.03, B.timberD, { b: 0, r: [-0.08, 0, 0] }); g.box(x, T, 3.56, 0.05, 0.55, 0.05, B.timber, { b: 0, nb: true }); }
  // fire pit, stores, flag, low berm with bags on the flanks
  for (let i = 0; i < 7; i++) { const a = i * TAU / 7; g.blob(0.9 + Math.cos(a) * 0.36, T + 0.03, 0.1 + Math.sin(a) * 0.36, 0.13, 0.09, 0.11, B.blockD, { lv: 0 }); }
  g.keep(() => g.ring(0.9, T + 0.012, 0.1, 0, 0.3, M(0x1a1714, 6), 8));
  g.thin(() => { for (let i = 0; i < 3; i++) { const a = i * 2.094; g.tube([0.9 + Math.cos(a) * 0.4, T, 0.1 + Math.sin(a) * 0.4], [0.9, T + 1.0, 0.1], 0.018, B.iron, { n: 3, caps: false }); } });
  g.lathe([[0.1, 0], [0.16, 0.06], [0.16, 0.22], [0.13, 0.24]], B.iron, { at: [0.9, T + 0.4, 0.1], n: 7 });
  crate(g, B, -1.0, T, -0.2, 1.2, 0.45, 0.5, 0.2, B.oliveP); crate(g, B, -0.9, T, 0.45, 0.8, 0.4, 0.6, -0.1);
  for (const [x, z] of [[1.8, -0.6], [-1.3, -3.5]]) drum(g, B, x, T, z, B.oliveD);
  flag(g, B, -0.5, T, -0.9, 3.5, P.acc, { ry: 0.3, w: 1.1, h: 0.7 });
  berm(g, B, [[-4.5, -3.2], [-4.52, 0], [-4.45, 3.6]], 0.75, 0.9, { seed: 2 });
  berm(g, B, [[-3.9, -3.55], [0, -3.58], [4.5, -3.52]], 0.65, 0.8, { seed: 5 });
  sandbags(g, B, 4.7, T, 2.2, Math.PI / 2, 3.0, 2, { m: B.burlap, seed: 8 });
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.7, bake: BAKE };
};

// ═════════════════════════════ EWORKSHOP — armour repair shed with a yard full of parts ═════════════════════════════
EBLD.eworkshop = p => {
  const B = epb(p), g = new G(), R = rng(103), P = pal(p);
  ground(g, B, 12, 10, 33);
  // oil-stained hard standing in front of the bays
  g.keep(() => g.flat(-1.4, T + 0.008, 2.6, 7.6, 3.6, M(0x6a6458, 6), { sub: 1.3 }));
  // main shed: block walls, two open bays, sheet gable roof with a ridge vent
  const S1 = { x: -1.6, z: -1.9, w: 8.0, d: 5.4, h: 3.0 };
  block(g, B, S1.x, S1.z, S1.w, S1.d, T, S1.h, B.blockM, { cb: 0.03, bands: [{ v0: 0, v1: 0.6, m: B.blockD }],
    F: [{ c: -1.95, v: 0, w: 3.3, h: 2.6, t: 'bay', depth: 3.6 }, { c: 1.95, v: 0, w: 3.3, h: 2.6, t: 'bay', depth: 3.6 }],
    L: [{ c: 0, v: 1.4, w: 1.4, h: 0.8, t: 'vent' }], B: wins(3, -2.6, 2.6, 1.6, 1.0, 0.7, { mull: 1, fm: B.iron, m: B.glassL }), roof: { t: 'none' } });
  sheetGable(g, B, S1.x, S1.z, S1.w, S1.d, T + S1.h, R, { rise: 0.9, over: 0.3, wall: B.blockM });
  g.box(S1.x, T + S1.h + 0.9, S1.z, 5.0, 0.16, 0.5, B.sheet, { b: 0.03 });
  // inside the bays: a hull on stands and a pit lamp glow
  g.box(-3.55, T + 0.5, -1.2, 2.0, 0.7, 3.0, P.deep, { b: 0.06 });
  for (const z of [-2.2, -0.2]) g.box(-3.55, T, z, 1.6, 0.5, 0.3, B.timberD, { b: 0, nb: true });
  g.keep(() => g.box(0.35, T + 2.3, -0.4, 0.5, 0.06, 0.12, B.lampA, { b: 0 }));
  // lean-to store on the right with a rusted roof, stack pipe
  const rL = block(g, B, 4.1, -2.6, 3.0, 4.0, T, 2.3, B.render, { cb: 0.03, F: [{ c: 0, v: 0, w: 1.0, h: 1.9, t: 'door' }, { c: 1.0, v: 1.1, w: 0.6, h: 0.6, t: 'win', fm: B.iron }], R: [{ c: 0, v: 1.2, w: 1.0, h: 0.6, t: 'vent' }], roof: { t: 'none' } });
  sheets(g, B, [5.75, rL.top - 0.14, -0.4], [5.75, rL.top - 0.14, -4.8], [2.45, rL.top + 0.2, -4.8], [2.45, rL.top + 0.2, -0.4], 5, 1, R, { mats: [B.sheetD, B.sheetR, B.sheet] });
  g.tube([5.0, T + 2.0, -4.0], [5.0, T + 3.7, -4.0], 0.11, B.rust, { n: 7 }); g.lathe([[0.2, 0], [0.05, 0.14]], B.rust, { at: [5.0, T + 3.72, -4.0], n: 7 });
  // yard: turret on trestles with its gun on a rest, gantry hoist, engine block, tyres, drums, scrap
  g.at([3.1, T, 2.1], [0, -1.45, 0], () => {
    for (const z of [-0.5, 0.5]) { g.box(0, 0, z, 1.9, 0.12, 0.14, B.timber, { b: 0, nb: true }); for (const x of [-0.8, 0.8]) g.box(x, 0, z, 0.14, 0.6, 0.14, B.timber, { b: 0, nb: true }); g.box(0, 0.5, z, 1.9, 0.12, 0.14, B.timber, { b: 0 }); }
    g.at([0, 0.62, 0], null, () => g.lathe([[0.95, 0], [0.95, 0.1], [0.9, 0.24], [0.78, 0.38], [0.56, 0.5], [0.28, 0.56], [0, 0.57]], B.oliveP, { n: 14, crease: 50 }), [1.0, 1, 1.12]);
    g.lathe([[0.26, 0], [0.26, 0.1], [0.2, 0.13], [0, 0.13]], B.oliveD, { at: [-0.36, 1.1, -0.2], n: 8 });
    g.box(0, 0.74, 0.92, 0.5, 0.34, 0.3, B.oliveD, { b: 0.05 });
    g.keep(() => g.ring(0.34, 1.172, -0.1, 0.0, 0.2, M(0x0b0b0b, 0), 8));
    tankGun(g, 0, 0.92, 0.95, 2.6, 0.058, B.oliveP, P, { fume: 0.46 });
    g.box(0, 0, 3.0, 0.3, 0.86, 0.2, B.timber, { b: 0, nb: true });
  });
  g.thin(() => { for (const x of [-0.9, 1.3]) { g.tube([x - 0.45, T, 4.55], [x, T + 2.9, 4.0], 0.05, B.rust, { n: 4 }); g.tube([x + 0.45, T, 3.45], [x, T + 2.9, 4.0], 0.05, B.rust, { n: 4 }); } g.tube([0.2, T + 2.7, 4.0], [0.2, T + 1.5, 4.0], 0.012, B.iron, { n: 3, caps: false }); });
  g.box(0.2, T + 2.86, 4.0, 2.5, 0.14, 0.12, B.rust, { b: 0 });
  g.box(0.2, T + 2.66, 4.0, 0.2, 0.2, 0.2, B.iron, { b: 0.03 });
  g.box(0.2, T + 0.95, 4.0, 0.6, 0.55, 0.8, B.iron, { b: 0.06 });
  g.box(0.2, T + 0.75, 4.0, 0.9, 0.12, 0.5, B.steelD, { b: 0 });
  tyres(g, B, -4.9, T, 3.9, 4, { seed: 2, r: 0.4 }); tyres(g, B, -4.0, T, 4.2, 3, { seed: 3, r: 0.4 }); tyres(g, B, -4.6, T, 3.0, 2, { seed: 4, r: 0.4 });
  for (const [x, z, m] of [[-5.3, 1.2, B.rust], [-5.3, 1.85, B.oliveD], [-4.7, 1.5, B.oliveP], [5.2, 0.6, B.rust]]) drum(g, B, x, T, z, m);
  drum(g, B, 4.4, T, 0.9, B.oliveD, { lying: true, ry: 0.6 });
  for (const x of [3.3, 3.62]) { g.tube([x, T, 0.3], [x, T + 1.2, 0.3], 0.11, M(0x5d6b70, 0), { n: 7 }); g.tube([x, T + 1.2, 0.3], [x, T + 1.36, 0.3], 0.04, B.iron, { n: 5 }); }
  // work bench with vice, parts crates, scrap sheets and track links
  g.box(5.1, T + 0.75, 2.6, 0.8, 0.08, 1.8, B.timber, { b: 0 }); for (const z of [1.85, 3.35]) g.box(5.1, T, z, 0.7, 0.75, 0.08, B.timberD, { b: 0, nb: true });
  g.box(5.1, T + 0.83, 3.1, 0.2, 0.18, 0.26, B.iron, { b: 0.02 });
  crate(g, B, 4.0, T, 4.3, 1.0, 0.5, 0.7, 0.4); crate(g, B, 5.0, T, 4.3, 0.7, 0.4, 0.7, -0.2, B.oliveP);
  for (let i = 0; i < 5; i++) g.box(-2.6 + R() * 1.4, T + 0.02 + i * 0.035, 3.6 + R() * 0.3, 1.3 + R() * 0.6, 0.03, 0.8 + R() * 0.3, i % 2 ? B.sheetR : B.sheet, { b: 0, r: [(R() - 0.5) * 0.1, R() * 3, (R() - 0.5) * 0.1] });
  for (let i = 0; i < 7; i++) g.box(-1.5 + i * 0.27, T, 1.3, 0.24, 0.07, 0.5, P.track || B.iron, { b: 0, nb: true, r: [0, (R() - 0.5) * 0.3, 0] });
  antenna(g, -5.4, T + S1.h, -4.4, 1.2, P);
  lampPost(g, B, 1.9, T, 0.95, 3.3, 0);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 2, 0], height: 3.9, bake: BAKE };
};

// ═════════════════════════════ TUNNEL — precast arch portal dug into a spoil mound ═════════════════════════════
EBLD.tunnel = p => {
  const B = epb(p), g = new G(), R = rng(104), P = pal(p);
  ground(g, B, 4, 4, 34);
  const hAt = (x, z) => { const dx = (x + 0.15) / 1.82, dz = (z + 0.7) / 1.28, r2 = dx * dx + dz * dz, dx2 = (x - 1.0) / 0.95, dz2 = (z + 0.1) / 0.9, q2 = dx2 * dx2 + dz2 * dz2;
    const h = Math.max(2.3 * Math.pow(Math.max(0, 1 - r2), 0.62) * (0.8 + 0.4 * fbm3(x * 1.2 + 4.2, 1, z * 1.2)), 1.5 * Math.pow(Math.max(0, 1 - q2), 0.7));
    const wh = Math.abs(x) < 1.0 ? 1.95 : 1.95 - (Math.abs(x) - 1.0) * 2.1;
    return Math.min(2.47, Math.abs(x) < 1.32 ? Math.min(h * 1.12, wh - 0.12 + Math.max(0, -0.22 - z) * 1.5) : h); };
  mound(g, B, -1.97, 1.97, x => [-1.98, Math.abs(x) < 1.32 ? -0.22 : 0.8], 11, 10, hAt, { seed: 3 });
  // head wall retaining the spoil; the arch runs out of it
  g.at([0, T, 0], null, () => g.profz([[-1.36, 0], [1.36, 0], [1.36, 1.2], [1.0, 1.95], [-1.0, 1.95], [-1.36, 1.2]], -0.36, -0.05, B.raw, { b: 0.03 }));
  g.at([0, T, 0], null, () => g.sym(() => g.prof([[-0.05, 0], [0.6, 0], [-0.05, 1.15]], 1.12, 1.36, B.raw, { b: 0.02 })));
  // portal: two precast arch rings, the ramp drops away into the dark
  const pz = 1.05;
  archPortal(g, 0, T, -0.1, pz, 0.72, 0.93, 0.8, B.raw, { zb: -0.03, mi: M(0x3f3c36, 2) });
  g.keep(() => { g.flat(0, T + 0.012, 0.75, 1.44, 1.7, M(0x4a4338, EARTH)); g.box(0.3, T + 1.36, 0.5, 0.1, 0.05, 0.2, B.lampA, { b: 0 }); });
  for (const z of [0.12, 0.62]) { g.sym(() => g.box(0.62, T, z, 0.1, 1.25, 0.1, B.timber, { b: 0, nb: true })); g.box(0, T + 1.22, z, 1.34, 0.1, 0.1, B.timberD, { b: 0 }); }
  g.thin(() => { g.sym(() => g.tube([0.28, T + 0.04, pz + 0.75], [0.28, T + 0.04, 0.0], 0.02, B.rust, { n: 3, caps: false })); g.pipe([[0.6, T + 1.3, 0.1], [0.64, T + 1.3, pz], [0.95, T + 0.9, pz + 0.3], [1.5, T + 0.04, 1.4]], 0.014, B.black, { n: 3, caps: false }); });
  for (let i = 0; i < 4; i++) g.box(0, T + 0.01, pz + 0.6 - i * 0.36, 0.76, 0.05, 0.1, B.timberD, { b: 0, nb: true });
  // sandbag wings, spare arch segment, spoil heap with barrow, timber, vent pipe, net
  sandbags(g, B, -1.38, T, 1.45, 0.45, 1.0, 3, { m: B.burlap, seed: 2, taper: true });
  sandbags(g, B, 1.38, T, 1.45, -0.45, 1.0, 3, { m: B.burlap, seed: 3, taper: true });
  g.blob(1.35, T, 0.55, 0.5, 0.3, 0.42, B.earthL, { lv: 1, crease: 70 });
  g.at([-1.3, T, 0.5], [0, 0.5, 0.0], () => { g.box(0, 0.16, 0, 0.5, 0.2, 0.7, B.sheetD, { b: 0.02, t: [1.25, 1.2] }); g.lathe([[0, -0.04], [0.15, -0.04], [0.15, 0.04], [0, 0.04]], B.tyre, { at: [0, 0.15, 0.42], ax: 'x', n: 7 }); g.thin(() => g.sym(() => g.tube([0.2, 0.3, -0.3], [0.24, 0.42, -0.8], 0.016, B.iron, { n: 3, caps: false }))); });
  for (let i = 0; i < 4; i++) g.box(1.0 + (i % 2) * 0.04, T + Math.floor(i / 2) * 0.07, 1.82 - (i % 2) * 0.2, 1.5, 0.06, 0.17, i % 2 ? B.timber : B.timberD, { b: 0, nb: true, r: [0, 0.08 * (i - 1.5), 0] });
  g.pipe([[0.95, T + 1.0, -1.0], [0.95, T + 2.25, -1.0], [0.95, T + 2.38, -0.84]], 0.08, B.sheet, { n: 6 });
  camoNet(g, B, [[-1.55, 1.75], [1.55, 1.75], [1.3, 0.35], [-1.3, 0.35]], T, 2.3, { seed: 9, sag: 0.28, n: 4 });
  antenna(g, -0.9, T + 1.9, -0.9, 0.6, P);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 1], height: 3, bake: BAKE };
};

// ═════════════════════════════ ETOWER — block-built gun tower with a sandbagged fighting deck ═════════════════════════════
EBLD.etower = p => {
  const B = epb(p), g = new G(), t = new G(), R = rng(105), P = pal(p);
  ground(g, B, 4, 4, 35);
  const rb = block(g, B, 0, 0, 2.7, 2.7, T, 2.2, B.render, { cb: 0.05, bands: [{ v0: 0, v1: 0.5, m: B.renderD }],
    F: [{ c: 0, v: 1.15, w: 1.0, h: 0.28, t: 'dark', rd: 0.2 }], R: [{ c: 0, v: 1.15, w: 0.8, h: 0.28, t: 'dark', rd: 0.2 }], L: [{ c: 0, v: 1.15, w: 0.8, h: 0.28, t: 'dark', rd: 0.2 }], B: [{ c: 0.4, v: 0, w: 0.85, h: 1.8, t: 'door' }], roof: { t: 'slab', over: 0.22, th: 0.16, m: B.raw } });
  const yd = rb.top;                    // fighting deck
  // sandbag parapet (gap at the rear for the ladder), corner posts and a rusted sheet roof
  sandbags(g, B, 0, yd, 1.38, 0, 2.9, 3, { m: B.burlap, seed: 1 });
  sandbags(g, B, 1.38, yd, 0, Math.PI / 2, 2.4, 3, { m: B.burlap, seed: 2 });
  sandbags(g, B, -1.38, yd, 0, Math.PI / 2, 2.4, 3, { m: B.burlap, seed: 3 });
  sandbags(g, B, -0.7, yd, -1.38, 0, 1.5, 3, { m: B.burlap, seed: 4 });
  for (const [x, z] of [[1.42, 1.42], [-1.42, 1.42], [1.42, -1.42], [-1.42, -1.42]]) g.box(x, yd, z, 0.13, 1.75, 0.13, B.timber, { b: 0, nb: true });
  sheets(g, B, [-1.7, yd + 1.68, 1.7], [1.7, yd + 1.68, 1.7], [1.7, yd + 1.94, -1.7], [-1.7, yd + 1.94, -1.7], 4, 2, R);
  sandbags(g, B, 0.3, yd + 1.8, 0.5, 0.3, 1.2, 1, { m: B.burlap, seed: 6 }); tyres(g, B, -0.9, yd + 1.88, -0.6, 1, { r: 0.3 });
  // ladder at the rear, stores, antenna, search light, tyres and a barrel at the foot
  g.thin(() => { for (const x of [0.75, 1.15]) g.tube([x, T, -1.62], [x, yd + 0.9, -1.5], 0.025, B.rust, { n: 4, caps: false }); for (let i = 0; i < 8; i++) g.tube([0.75, T + 0.3 + i * 0.33, -1.62 + i * 0.013], [1.15, T + 0.3 + i * 0.33, -1.62 + i * 0.013], 0.018, B.rust, { n: 3, caps: false }); });
  antenna(g, -1.3, yd + 1.9, -1.3, 0.8, P, { flag: P.accG });
  g.at([1.2, yd + 1.55, 1.3], [0.3, 0.5, 0], () => { g.lathe([[0.1, 0], [0.15, 0.14], [0.15, 0.2]], B.iron, { ax: 'z', n: 7 }); g.keep(() => g.lathe([[0.14, 0.18], [0, 0.18]], B.lampW, { ax: 'z', n: 7 })); });
  crate(g, B, -0.8, yd, -0.6, 0.6, 0.3, 0.4, 0.3, B.oliveP);
  tyres(g, B, -1.58, T, 1.5, 2, { seed: 2 }); drum(g, B, 1.65, T, -1.2, B.rust);
  g.keep(() => g.box(0, T + 1.72, 1.356, 0.6, 0.3, 0.012, P.acc, { b: 0 }));
  // ── gun (turret node): twin heavy machine guns on a pedestal with a slotted shield ──
  t.lathe([[0.16, -0.14], [0.16, -0.1], [0.07, -0.06], [0.07, 0.3], [0.1, 0.34]], B.iron, { n: 7 });
  t.sym(() => {
    t.box(0.12, 0.47, 0.02, 0.09, 0.14, 0.5, P.gun, { b: 0.015 });
    cannon(t, 0.12, 0.55, 0.26, 1.3, 0.024, P.gun, P, { brake: 0.14, rb: 1.9, n: 6 });
    t.tube([0.12, 0.55, 0.28], [0.12, 0.55, 0.62], 0.044, B.iron, { n: 6 });
    t.box(0.33, 0.38, 0.02, 0.18, 0.24, 0.34, B.oliveP, { b: 0.02 });
    t.thin(() => t.pipe([[0.13, 0.52, -0.24], [0.13, 0.52, -0.42], [0.13, 0.4, -0.44]], 0.015, P.gun, { n: 4 }));
  });
  t.box(0, 0.34, 0.02, 0.4, 0.05, 0.24, B.iron, { b: 0 });
  t.at([0, 0.3, 0.4], [0.14, 0, 0], () => { t.sym(() => t.box(0.33, 0, 0, 0.34, 0.6, 0.025, B.oliveD, { b: 0, t: [0.85, 1], s: [-0.02, 0] })); t.box(0, 0.4, 0, 0.34, 0.2, 0.025, B.oliveD, { b: 0 }); });
  return { nodes: [['hull', [0, 0, 0], g], ['turret', [0, 2.74, 0.2], t]], muzzle: [0, 0.55, 1.56], height: 4.7, bake: BAKE };
};
