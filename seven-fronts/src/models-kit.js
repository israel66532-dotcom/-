// Seven Fronts — models v2 kit: palette materials and shared vehicle parts (running gear, guns, fittings).
import { G, M, C, mix, sh, S, glow } from './models-core.js';

// ───────────────────────────── palette materials ─────────────────────────────
export function pal(p) {
  const main = M(p.main, 0), dark = M(p.dark, 0), light = M(p.light, 0), acc = M(mix(C(p.accent), C(0x6b6a60), 0.22), 0);
  return {
    main, dark, light, acc,
    mid: mix(main, dark, 0.3), deep: mix(main, dark, 0.68), hi: mix(main, light, 0.45),
    under: sh(mix(main, dark, 0.8), 0.62),                 // chassis / recess colour
    steel: M(0x54585c, 1), gun: M(0x2a2c2f, 1), iron: M(0x3c3a37, 1), worn: M(0x8a8d90, 1), chrome: M(0xb4b8bc, 1),
    track: M(0x4b463f, 4), pad: M(0x242425, 4), rubber: M(0x1a1a1b, 4), tyre: M(0x202021, 4),
    glass: M(0x15252e, 3), lens: M(0x0c161d, 3), win: M(0x223642, 3),
    canvas: M(mix(C(p.dark), C(0x6e654a), 0.55), 5), tarp: M(mix(C(p.main), C(0x55583f), 0.6), 5), strap: M(0x3a3528, 5), sand: M(0xa8966c, 5),
    wood: M(0x6a5236, 8), black: M(0x121314, 0), white: M(0xd8d6cc, 0), red: M(0xa02a22, 0), yellow: M(0xc9a227, 0),
    lampW: glow(M(0xfff2cf, 3), 0.9), lampR: glow(M(0xff3a26, 3), 0.75), lampA: glow(M(0xffa01e, 3), 0.75), lampG: glow(M(0x4dff7a, 3), 0.7),
    accG: glow(M(mix(C(p.accent), C(0x6b6a60), 0.15), 5), 0.1),
  };
}
export const tint = (R, m, a = 0.06) => sh(m, 1 + (R() - 0.5) * 2 * a);

// ───────────────────────────── tracks ─────────────────────────────
// closed track path around wheels [[z, y, r], ...] (side view), resampled to links
export function trackPath(wheels, pitch, th = 0) {
  const pts = [];
  for (const [z, y, r] of wheels) for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14; pts.push([z + Math.cos(a) * (r + th), y + Math.sin(a) * (r + th)]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
  for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  const hull = lo.concat(up), n = hull.length, seg = [];
  let L = 0;
  for (let i = 0; i < n; i++) { const a = hull[i], b = hull[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(d); L += d; }
  const N = Math.max(8, Math.round(L / pitch)), p = L / N, out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < N; k++) {
    const s = k * p;
    while (i < n - 1 && acc + seg[i] < s) { acc += seg[i]; i++; }
    const t = (s - acc) / seg[i], a = hull[i], b = hull[(i + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { pts: out, pitch: p };
}
// one track shoe: X across, Z along the run, +Y outward. Body y in [-th, 0], grouser pad on top.
export function shoe(w, p, th, pad, m, mp, o = {}) {
  const g = new G(), a = w / 2, L = p / 2 + 0.012;
  g.quad([-a, 0, -L], [-a, 0, L], [a, 0, L], [a, 0, -L], m);
  if (o.inner) g.quad([-a, -th, -L], [a, -th, -L], [a, -th, L], [-a, -th, L], sh(m, 0.8));
  g.quad([a, -th, -L], [a, 0, -L], [a, 0, L], [a, -th, L], m);            // outer edge only: the inboard edge is never seen
  if (o.both) g.quad([-a, -th, L], [-a, 0, L], [-a, 0, -L], [-a, -th, -L], m);
  const pl = o.padLen ?? 0.62, pw = o.padW ?? (w - 0.05);
  if (o.split) {                 // two pads with a centre gap (rubber block tracks)
    const hw = (pw - o.split) / 2;
    for (const s of [-1, 1]) g.box(s * (o.split / 2 + hw / 2), 0, 0, hw, pad, p * pl, mp, { b: 0, nb: true, t: [0.94, 0.7] });
  } else g.box(0, 0, 0, pw, pad, p * pl, mp, { b: 0, nb: true, t: [0.97, o.padTop ?? 0.6] });
  return g;
}
// track on one side (call inside g.sym). o: { x, w, pitch, th, pad, m, mp, skip(z, y), shoe:{...} }
export function trackRun(g, wheels, o) {
  const th = o.th ?? 0.05, pad = o.pad ?? 0.035, tp = trackPath(wheels, o.pitch ?? 0.25, th);
  const pf = shoe(o.w, tp.pitch, th, pad, o.m, o.mp, o.shoe), P = tp.pts, n = P.length;
  for (let k = 0; k < n; k++) {
    const q = P[k];
    if (o.skip && o.skip(q[0], q[1])) continue;
    const a = P[(k + n - 1) % n], b = P[(k + 1) % n], tz = b[0] - a[0], ty = b[1] - a[1];
    g.put(pf, [o.x, q[1], q[0]], [Math.atan2(ty, -tz), 0, 0]);
  }
  return tp;
}

// ───────────────────────────── wheels (axis X, inner plane at x = 0, outer face toward +X) ─────────────────────────────
// rubber-tyred road wheel with dished steel centre and hub
// o.arc: degrees of the wheel that can be seen below a skirt (lower part only)
export function roadWheel(R, w, P, o = {}) {
  const g = new G(), n = o.n || 10, c = o.c || P.mid, hub = o.hub ?? 0.3;
  const arc = o.arc ? [Math.PI - o.arc * Math.PI / 360, Math.PI + o.arc * Math.PI / 360] : null;
  g.lathe([[R, 0], [R, w * 0.84], [R * 0.8, w], [R * 0.72, w * 0.72], [R * hub * 1.25, w * 0.72], [R * hub, w * 1.1], [0, w * 1.1]], c,
    { ax: 'x', n, arc, cs: [P.tyre, P.tyre, c, sh(c, 0.84), c, sh(c, 1.08)], crease: 40 });
  return g;
}
// all-steel wheel (idlers, dozer rollers): rim, recessed web, hub
export function steelWheel(R, w, P, o = {}) {
  const g = new G(), n = o.n || 10, c = o.c || P.iron;
  g.lathe([[R, 0], [R, w], [R * 0.82, w], [R * 0.76, w * 0.6], [R * 0.4, w * 0.6], [R * 0.34, w * 1.1], [0, w * 1.1]], c,
    { ax: 'x', n, cs: [o.rim || P.worn, c, sh(c, 0.8), sh(c, 0.9), c, sh(c, 1.1)], crease: 40 });
  return g;
}
// toothed drive sprocket
export function sprocket(R, w, P, o = {}) {
  const g = new G(), n = o.teeth || 11, c = o.c || P.iron, pts = [];
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? R * 0.86 : R * 1.04; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  g.prof(pts, w * 0.55, w * 0.85, P.worn, { b: 0, n0: true, c1: sh(c, 0.9) });
  g.lathe([[R * 0.7, 0], [R * 0.7, w * 0.7], [R * 0.62, w], [R * 0.36, w], [R * 0.3, w * 1.2], [0, w * 1.2]], c, { ax: 'x', n: 10, cs: [c, c, sh(c, 0.85), c, sh(c, 1.1)] });
  return g;
}
// pneumatic tyre + rim for trucks and pickups (axis X, centred on x = 0 so both sidewalls show)
export function tyre(R, w, P, o = {}) {
  const g = new G(), n = o.n || 12, c = o.c || P.mid, a = w / 2, rr = R * (o.rim ?? 0.56);
  g.lathe([[rr * 0.9, -a], [R * 0.9, -a], [R, -a * 0.62], [R, a * 0.62], [R * 0.9, a], [rr, a], [rr * 0.94, a * 0.45], [rr * 0.4, a * 0.45], [rr * 0.34, a * 1.05], [0, a * 1.05]], P.tyre,
    { ax: 'x', n, cs: [P.tyre, P.tyre, sh(P.tyre, 1.25), P.tyre, P.tyre, c, sh(c, 0.8), c, sh(c, 1.1)], crease: 40 });
  return g;
}

// ───────────────────────────── guns ─────────────────────────────
// tank gun along +Z from (x, y, z0): thermal sleeve sections, fume extractor, muzzle collar, dark bore
export function tankGun(g, x, y, z0, L, r, m, P, o = {}) {
  const fe = o.fume ?? 0.52, n = o.n || 10, bore = sh(P.gun, 0.45), band = sh(m, 0.8);
  const prof = [[r * 1.3, 0], [r * 1.3, L * 0.05], [r * 1.1, L * 0.07], [r * 1.1, L * 0.275], [r * 1.18, L * 0.28], [r * 1.18, L * 0.3], [r * 1.04, L * 0.305], [r * 1.04, L * (fe - 0.075)]];
  const cs = [m, m, m, band, band, band, m];
  if (o.fume !== 0) { prof.push([r * 1.54, L * (fe - 0.055)], [r * 1.54, L * (fe + 0.06)], [r * 1.0, L * (fe + 0.08)]); cs.push(m, sh(m, 1.06), m); }
  prof.push([r * 0.96, L * 0.91], [r * 1.16, L * 0.915], [r * 1.16, L * 0.94], [r * 0.95, L * 0.945], [r * 0.98, L], [r * 0.66, L], [r * 0.66, L - r * 1.4], [0, L - r * 1.4]);
  cs.push(m, band, band, band, m, P.gun, bore, bore);
  g.lathe(prof, m, { at: [x, y, z0], ax: 'z', n, cs, crease: 38 });
  return g;
}
// autocannon / heavy barrel along +Z: plain tube with muzzle brake. o.brake length, o.rb brake radius factor
export function cannon(g, x, y, z0, L, r, m, P, o = {}) {
  const b = o.brake ?? 0.16, rb = o.rb ?? 1.6, n = o.n || 8, bore = sh(P.gun, 0.45);
  const prof = [[r * 1.5, 0], [r * 1.5, L * 0.12], [r * 1.1, L * 0.14], [r, L - b - 0.02], [r * rb, L - b], [r * rb, L], [r * 0.6, L], [r * 0.6, L - r * 1.5], [0, L - r * 1.5]];
  g.lathe(prof, m, { at: [x, y, z0], ax: 'z', n, cs: [sh(m, 0.9), m, m, m, P.gun, P.gun, bore, bore], crease: 38 });
  return g;
}
// machine gun pointing +Z with its receiver centred on the origin point (x, y, z). L barrel length
export function mgun(g, x, y, z, P, o = {}) {
  const L = o.L ?? 0.62, s = o.s ?? 1;
  g.at([x, y, z], o.r || null, () => {
    g.box(0, -0.045 * s, -0.08 * s, 0.075 * s, 0.1 * s, 0.34 * s, P.gun, { b: 0 });
    g.tube([0, 0.005 * s, 0.08 * s], [0, 0.005 * s, 0.1 * s + L], 0.02 * s, P.gun, { n: 5, cap0: false });
    g.tube([0, 0.005 * s, 0.06 * s + L * 0.3], [0, 0.005 * s, 0.06 * s + L * 0.62], 0.032 * s, P.iron, { n: 5 });
    if (o.box !== false) g.box(-0.09 * s, -0.07 * s, -0.02 * s, 0.1 * s, 0.13 * s, 0.17 * s, o.boxM || P.deep, { b: 0 });
    if (o.grips) { g.box(0, -0.02 * s, -0.24 * s, 0.14 * s, 0.03 * s, 0.03 * s, P.gun, { b: 0 }); }
  });
  return g;
}
// whip antenna on a spring base
export function antenna(g, x, y, z, h, P, o = {}) {
  g.lathe([[0.042, 0], [0.042, 0.05], [0.028, 0.07], [0.028, 0.16]], P.gun, { at: [x, y, z], n: 5 });
  const lean = o.lean || [0, 0];
  g.thin(() => g.tube([x, y + 0.14, z], [x + lean[0], y + h, z + lean[1]], 0.02, P.gun, { n: 4, r2: 0.011, cap0: false }));
  if (o.flag) g.thin(() => g.quad2([x + lean[0], y + h * 0.86, z + lean[1]], [x + lean[0], y + h * 0.86, z + lean[1] - 0.26], [x + lean[0], y + h * 0.97, z + lean[1] - 0.26], [x + lean[0], y + h * 0.97, z + lean[1]], o.flag));
  return g;
}
// round hatch lid (axis Y) with a hinge block and handle
export function hatch(g, x, y, z, r, m, P, o = {}) {
  const h = o.h ?? 0.05;
  g.lathe([[r, 0], [r, h * 0.6], [r * 0.86, h], [0, h]], m, { at: [x, y, z], n: o.n || 10, cs: [m, m, sh(m, 1.05)] });
  g.box(x, y, z - r * 1.02, r * 0.7, h * 1.2, r * 0.22, P.deep, { b: 0, nb: true });
  g.box(x, y + h, z + r * 0.45, r * 0.5, 0.025, 0.03, P.gun, { b: 0 });
  return g;
}
// periscope / vision block: bevelled housing with a glass face toward yaw `ry`
export function scope(g, x, y, z, ry, P, o = {}) {
  const w = o.w ?? 0.16, h = o.h ?? 0.09, d = o.d ?? 0.1;
  return g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, w, h, d, o.m || P.deep, { b: 0, nb: true, t: [0.92, 0.8] }); g.quad([-w * 0.38, h * 0.2, d / 2 + 0.002], [w * 0.38, h * 0.2, d / 2 + 0.002], [w * 0.38, h * 0.82, d / 2 + 0.002], [-w * 0.38, h * 0.82, d / 2 + 0.002], P.glass); });
}
// lamp: short cylinder facing +Z (or `dir`) with a glowing lens
export function lamp(g, x, y, z, r, m, lens, o = {}) {
  const d = o.d ?? r * 1.2;
  return g.at([x, y, z], o.r || null, () => g.lathe([[r, 0], [r, d], [r * 0.8, d], [0, d * 0.94]], m, { ax: 'z', n: o.n || 6, cs: [m, m, lens] }));
}
// smoke grenade discharger bank: nb tubes fanned around yaw, on a bracket
export function smokeBank(g, x, y, z, ry, P, o = {}) {
  const n = o.n ?? 3, rows = o.rows ?? 2;
  return g.at([x, y, z], [0, ry, 0], () => {
    g.box(0, -0.02, -0.02, 0.09 * n + 0.05, 0.085 * rows + 0.04, 0.1, P.deep, { b: 0 });
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const px = (i - (n - 1) / 2) * 0.09, py = 0.025 + j * 0.085;
      g.tube([px, py, 0], [px + (i - (n - 1) / 2) * 0.03, py + 0.07, 0.2], 0.036, P.gun, { n: 5, c1: sh(P.gun, 0.4), cap0: false });
    }
  });
}
// stowage: strapped box, jerrycan, rolled tarp
export function stowBox(g, x, y, z, w, h, d, m, P, o = {}) {
  g.box(x, y, z, w, h, d, m, { b: Math.min(w, h, d) > 0.13 ? 0.02 : 0, r: o.r });
  g.at([x, y, z], o.r || null, () => { g.box(0, h * 0.72, 0, w + 0.012, h * 0.06, d + 0.012, sh(m, 0.78), { b: 0 }); if (o.latch !== false) for (const s of [-1, 1]) g.box(s * w * 0.28, h * 0.5, d / 2 + 0.008, 0.04, h * 0.22, 0.016, P.gun, { b: 0 }); });
  return g;
}
export function jerry(g, x, y, z, ry, m, P) {
  return g.at([x, y, z], [0, ry, 0], () => { g.box(0, 0, 0, 0.14, 0.34, 0.26, m, { b: 0.03, nb: true }); g.box(0, 0.34, 0.06, 0.06, 0.05, 0.06, P.gun, { b: 0, nb: true }); g.box(0, 0.34, -0.04, 0.03, 0.035, 0.12, m, { b: 0 }); });
}
export function roll(g, a, b, r, m, P, o = {}) {
  g.tube(a, b, r, m, { n: 7, c0: sh(m, 0.7), c1: sh(m, 0.7) });
  const n = o.straps ?? 2;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 0.7 + 0.15, c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], d = [(b[0] - a[0]) * 0.025, (b[1] - a[1]) * 0.025, (b[2] - a[2]) * 0.025]; g.tube([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [c[0] + d[0], c[1] + d[1], c[2] + d[2]], r * 1.06, P.strap, { n: 7, caps: false }); }
  return g;
}
// louvred grille lying on a surface (local XZ plane, slats across X)
export function grille(g, x, y, z, w, d, n, m, P, o = {}) {
  return g.at([x, y, z], o.r || null, () => {
    g.box(0, 0, 0, w, 0.025, d, sh(m, 0.9), { b: 0, nb: true });
    g.flat(0, 0.027, 0, w - 0.05, d - 0.05, sh(P.under, 0.5));
    const st = (d - 0.06) / n;
    for (let i = 0; i < n; i++) { const zz = -d / 2 + 0.03 + st * (i + 0.5); g.quad([-w / 2 + 0.03, 0.03, zz + st * 0.4], [w / 2 - 0.03, 0.03, zz + st * 0.4], [w / 2 - 0.03, 0.055, zz - st * 0.3], [-w / 2 + 0.03, 0.055, zz - st * 0.3], m); }
  });
}
// U handle / grab rail between two points (rises `h` along `up`)
export function grab(g, a, b, h, P, o = {}) {
  const up = o.up || [0, 1, 0], r = o.r ?? 0.014;
  const a1 = [a[0] + up[0] * h, a[1] + up[1] * h, a[2] + up[2] * h], b1 = [b[0] + up[0] * h, b[1] + up[1] * h, b[2] + up[2] * h];
  return g.thin(() => g.pipe([a, a1, b1, b], r, o.m || P.gun, { n: 4, caps: false }));
}
