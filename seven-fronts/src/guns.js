// The heavy vehicles as a picture: how far a gun runs back into its turret and how slowly it comes forward again, the engine's breath when they start,
// what a blow on the armour does, and how each kind ends. The rules know nothing of it, and nothing here draws random numbers from the battle.
import * as THREE from 'three';
const R = Math.random, P = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** tr: how fast the turret turns, radians a second;
 *  run: how far the barrel runs back (about twice the true way, or nobody would see it), T: seconds until it is forward again, up: its angle in the model;
 *  pipe: where the engine breathes out [left, up, forward] and which way (x, z), dark: how sooty, size;
 *  end: chances of [turret thrown at once, burns first and then throws it]; otherwise the turret stays and the ammunition burns out through the roof at vent.
 *  Eastern tanks keep their ammunition under the crew, so their turrets fly; western ones let it out (an Abrams always). station: only a small weapon on the roof */
const GUN = { run: .6, T: .45, up: 0 }, RWS = { run: .14, T: .09, up: 0 };
export const HEAVY = {
  merkava: { ...GUN, tr: 1.3, pipe: [1.55, 1.45, 1.5, 1, 0], dark: .12, size: 1, end: [.1, .15], vent: [0, 1.7, -2.7] },
  abrams: { ...GUN, tr: 1.4, pipe: [0, 1.1, -3.8, 0, -1], dark: .08, size: 1.1, end: [0, 0], vent: [0, 2.5, -2.3] },
  t72: { ...GUN, tr: 1.2, pipe: [1.6, 1.1, -1.7, 1, -.3], dark: .5, size: 1.1, end: [.45, .4], vent: [0, 1.9, 0] },
  t62: { ...GUN, tr: 1.1, run: .55, T: .55, pipe: [1.6, 1.1, -1.6, 1, -.3], dark: .55, size: 1.1, end: [.45, .4], vent: [0, 1.9, 0] },
  bmp: { ...GUN, tr: 1.6, run: .35, T: .3, pipe: [-1.25, 1.6, .7, -1, 0], dark: .55, size: .9, end: [.25, .25], vent: [0, 1.7, -.4] },
  roem: { ...GUN, tr: 0.9, run: .95, T: .8, up: .42, pipe: [1.3, 1.5, 1, 1, 0], dark: .15, size: 1, end: [0, 0], vent: [0, 2.8, -1.6] },
  shilka: { ...RWS, tr: 2.2, pipe: [1.2, 1.4, -2.6, 1, -.3], dark: .55, size: .9, end: [0, 0], vent: [0, 2.4, -.3] },
  namer: { ...RWS, tr: 2.2, pipe: [1.55, 1.45, 1.5, 1, 0], dark: .12, size: 1, end: [0, 0], vent: [0, 2.2, -.6], station: 1 },
  puma: { ...RWS, tr: 2.2, pipe: [1.55, 1.45, 1.5, 1, 0], dark: .12, size: 1, end: [0, 0], vent: [0, 2.2, -.6], station: 1 },
  d9: { ...RWS, pipe: [0, 3.1, 1.1, 0, -.4], dark: .4, size: 1, end: [0, 0], vent: [0, 2.2, 1] },
};
/** how far back the gun is, q seconds after the shot: back in a twentieth of a second, then slower and slower into battery */
const back = (q, g) => q < 0 ? 0 : q < .05 ? q / .05 * g.run : q > .05 + g.T ? 0 : g.run * (1 - (q - .05) / g.T) ** 2;
const ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** One step of a heavy turret towards angle `to`: it takes time to get going and brakes so that it stops on the target, never past it. o.th angle, o.tv speed */
export function swing(o, to, dt, tr, hurry = 1) {
  const d = ang(o.th, to), h = hurry ** 1.5, v = Math.sign(d) * Math.min(tr * hurry, Math.sqrt(12 * h * Math.abs(d)), Math.abs(d) / dt), u = o.tv || 0, q = (v * u >= 0 && Math.abs(v) > Math.abs(u) ? 7 : 14) * h * dt; o.tv = v * u > 0 && Math.abs(v) < Math.abs(u) ? v : u + clamp(v - u, -q, q); o.th += o.tv * dt;
}
/** The angle the turret is drawn at. The rules turn every turret alike and quickly (e.th), and the balance rests on that; the picture knows when the gun
 *  may fire next, and turns heavily, just fast enough to be on the target by then. false: not a heavy one */
export function aimed(o, e, t) {
  const g = HEAVY[e.k]; if (!g?.tr || e.th === undefined) return false; if (o.th === undefined || t - o.thT > .6 || t < o.thT) { o.th = o.thR = e.th; o.tv = 0; o.goT = -9; }
  if (e.th !== o.thR) { o.thR = e.th; o.goT = t; } const step = Math.min(.1, t - o.thT || 0); o.thT = t; if (step <= 0) return true;
  const on = e.tgt && e.tgt.hp > 0, to = t - o.goT > .12 ? e.th : on ? Math.atan2(e.tgt.x - e.x, e.tgt.z - e.z) : e.h, left = on ? Math.max(e.cd || 0, Math.abs(ang(e.th, to)) / 2.6) - .12 : 9, need = Math.abs(ang(o.th, to)) / Math.max(.08, left);
  o.hur = Math.max(clamp(need / g.tr, 1, 4.2 / g.tr), 1 + ((o.hur || 1) - 1) * (1 - step * 6)); for (let i = 0; i < 2; i++) swing(o, to, step / 2, g.tr, o.hur); return true;
}
/** barrel and turret after a shot; t: time of the battle. Returns false for vehicles this file does not know */
export function recoil(o, e, t) {
  const g = HEAVY[e.k], n = o.n; if (!g || !n.turret) return false; const k = e.fireT === undefined ? 0 : back(t - e.fireT, g), p = n.turret.userData.p, a = n.turret.rotation.y, big = g.run > .3;
  if (n.barrel) { const b = n.barrel.userData.p; n.barrel.position.set(b[0], b[1] - k * Math.sin(g.up), b[2] - k * Math.cos(g.up)); }
  const j = k * (n.barrel ? big ? .1 : .3 : 1); n.turret.position.set(p[0] - Math.sin(a) * j, p[1], p[2] - Math.cos(a) * j); return true;
}
/** everything else that shows on a living one: exhaust when it sets off, a puff at an automatic cannon, blows that did not kill. v: the view */
export function alive(v, o, e, dt) {
  const g = HEAVY[e.k]; if (!g) return; const fx = v.fx, s = Math.sin(e.h), c = Math.cos(e.h), t = v.sim.t, sp = e.sp || 0;
  if (e.blow && e.blow[2] !== o.blow) {
    o.blow = e.blow[2]; const [ux, uz, , ap] = e.blow; if (t - e.blow[2] < .2) { fx.jolt?.(e.x, e.y, e.z, e.r, ux, uz, ap); v.drive?.kick?.(o, Math.atan2(ux, uz), .024); }
  }
  if (dt > 0) {      // full throttle: from standing, and as long as it still gathers speed
    const up = (sp - (o.sp0 ?? sp)) / dt, go = sp > .15 && up > e.def.sp * .35; o.sp0 = sp; if (go && !(o.pufT > t)) { if (!(o.pufE > t - 1.5)) o.pufN = 0; o.pufE = t; if (o.pufN < 4) { o.pufN++; o.pufT = t + .17; const [x, y, z, X, Z] = g.pipe; fx.exhaust?.(e.x + x * c + z * s, e.y + y, e.z - x * s + z * c, X * c + Z * s, -X * s + Z * c, g.dark, g.size); } }
  }
  if (g.run < .3 && e.fireT && e.fireT !== o.ft2) { const first = !(e.fireT - (o.ft2 ?? -9) < .2); o.ft2 = e.fireT; const mz = e.def.mz; if (first && mz) { const a = e.th, X = Math.sin(a), Z = Math.cos(a), F = mz[0] + .5; fx.exhaust?.(e.x + X * F, e.y + mz[1], e.z + Z * F, X, Z, .12, .8); } }
}

// ---------- the end ----------
/** the state of the end of a heavy vehicle (view.ending) */
export function heavyEnd(e, o) {
  const g = HEAVY[e.k], n = o.n || {}, r = R(), way = r < g.end[0] ? 0 : r < g.end[0] + g.end[1] ? 1 : 2, s = R() < .5 ? -1 : 1;      // 0 thrown at once, 1 burns first, 2 stays
  return { heavy: 1, way, T: way < 2 ? n.turret : null, B: n.barrel, st: g.station ? n.turret : null, g, s, y0: n.turret ? n.turret.position.y : 0, at: way === 1 ? 1.6 + R() * .7 : .05, f: 0, j: 0, vy: 1, y: 0, tilt: [(.5 + .5 * R()) * .055 * (R() < .5 ? -1 : 1), s * (.4 + .6 * R()) * .05], q: null, v: null, b: 0, pops: way ? [] : [.2 + R() * .25, .5 + R() * .3] };
}
export function stepHeavy(v, w, dt) {
  const S = w.end, g = w.g, p = g.position, fx = v.fx, G = S.g, t = w.t, H = (x, z) => Math.max(v.world.heightAt(x, z), v.world.waterY), at = (x, y, z) => P.set(x, y, z).applyQuaternion(g.quaternion).add(p);
  if (!S.q) { S.q = g.quaternion.clone(); if (S.st) { S.st.scale.setScalar(1e-3); if (S.B) S.B.scale.setScalar(1e-3); fx.scrap(p.x, p.y + 2.4, p.z, 3, 8); } }
  while (S.pops.length && t > S.pops[0]) { S.pops.shift(); const a = R() * 6.3; fx.explosion(p.x + Math.cos(a) * 1.6, p.y + 1.1, p.z + Math.sin(a) * 1.6, 1.2, 'ground', 'metal'); }
  // burning ammunition: a hard jet out of the turret ring or the vent in the roof
  const from = S.way === 1 ? .12 : .3, till = S.way === 1 ? S.at : 2.3; if (S.way && t > from && t < till && (S.j -= dt) < 0) { S.j = .055; const k = Math.min(1, (t - from) * 4) * (S.way === 1 ? 1 : Math.min(1, (till - t) / .9)); at(...(S.way === 1 ? [0, G.vent[1] - .2, 0] : G.vent)); fx.roofJet?.(P.x, P.y, P.z, .35 + .65 * k); }
  if (S.at !== null && t >= S.at) {
    if (S.way === 1) { fx.explosion(p.x, p.y + 1, p.z, 4, 'ground', 'metal'); fx.debris(p.x, p.y + 1.4, p.z, 12, 0x26282a, 12); S.vy = 1; }
    fx.scrap(p.x, p.y + 1, p.z, S.way < 2 ? 8 : 5, S.way < 2 ? 11 : 8); S.at = null; S.hit = t;
    if (S.T) { const a = R() * 6.3, q = 1.6 + R() * 2.2; S.v = [Math.sin(a) * q, 13 + R() * 4, Math.cos(a) * q]; S.w = [S.s * (2.2 + R() * 1.8), 1.2 * S.s, 1.2 - R() * 2.4]; }
  }
  // forty tons: the hull starts, drops back on its broken springs and stands a little askew. It never rolls
  if (S.vy !== null && S.hit !== undefined) { S.y += S.vy * dt; S.vy -= 14 * dt; if (S.y <= 0 && S.vy < 0) { S.y = 0; S.vy = S.vy < -.9 ? S.vy * -.25 : null; } }
  const u = S.hit === undefined ? 0 : clamp((t - S.hit) / .3, 0, 1), k = u * u * (3 - 2 * u); g.quaternion.copy(S.q).multiply(Q.setFromEuler(E.set(S.tilt[0] * k, 0, S.tilt[1] * k, 'XYZ'))); p.y = w.y0 + S.y - .1 * k - Math.max(0, t - 12) * .4;
  if (S.B && !S.T) S.B.rotation.x = .1 * k * (G.up ? 1.6 : 1);      // nobody holds the gun any more
  if (S.v) {      // the turret with its gun: up, over, down beside the hull; it bounces, slides and stays
    const T = S.T, q = T.position; S.v[1] -= 15 * dt; q.x += S.v[0] * dt; q.y += S.v[1] * dt; q.z += S.v[2] * dt; T.rotation.x += S.w[0] * dt; T.rotation.y += S.w[1] * dt; T.rotation.z += S.w[2] * dt; at(q.x, q.y, q.z); const x = P.x, y = P.y, z = P.z, gy = H(x, z) - p.y + .45;
    if (S.v[1] > -3 && !S.b && (S.f2 = (S.f2 || 0) - dt) < 0) { S.f2 = .05; fx.smokePuff(x, y, z, .9, .85, 1.7, .5); fx.fire(x, y, z, .7); }
    const over = Math.hypot(q.x, q.z) < 1.9, floor = over ? S.y0 + .1 : gy; if (q.y < floor && S.v[1] < 0) { q.y = floor; S.b++; fx.dust(x, H(x, z) + .1, z, 2.6); if (S.b < 2) fx.debris(x, y, z, 4, 0x34363a, 4); if (S.b > 2 && !over) { S.v = null; S.lie = 1; } else { S.v[1] = Math.max(over ? 3 : 0, -S.v[1] * .3); const f = over ? 1.7 : .5; S.v[0] = (S.v[0] || .5) * f; S.v[2] *= f; for (let i = 0; i < 3; i++) S.w[i] *= .4; } }
  }
  if (S.lie) {      // it comes to rest the way it fell, on its foot or on its roof, within a third of a second
    const r = S.T.rotation, PI = Math.PI, near = (a, b) => b + Math.round((a - b) / (2 * PI)) * 2 * PI; S.r ||= Math.cos(r.x) * Math.cos(r.z) > 0 ? [near(r.x, .12), near(r.z, .16)] : [near(r.x, PI + .12), near(r.z, .16)];
    const f = Math.min(1, dt * 9); r.x += (S.r[0] - r.x) * f; r.z += (S.r[1] - r.z) * f;
  }
  // the fire: bright at first, then a thin black column that shows the place without covering its neighbours
  const secs = 11; if (t < secs && (S.f -= dt) < 0) { S.f = .14; const h = 1 - t / secs; at(G.vent[0], G.vent[1] - .4, G.vent[2] * .6); fx.smokePuff(P.x, P.y + .3, P.z, .85 + .8 * h, .9, 3.4, 2.7); if (h > .3) fx.fire(P.x, P.y - .3, P.z, .7 + h * .6); }
  if (t > 18) w.done = true;
}
