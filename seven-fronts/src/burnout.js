// How light vehicles end: no turret flies, that is the sign of a tank. The hull jumps once and stands; it burns from the cab and the bed, the tyres give
// way one after the other until it stands on its rims, and a thin black column stays. Only a picture: for the rules it is dead already.
import * as THREE from 'three';
import { RIDE } from './drive.js';
import { muster, drill } from './men.js';
// what happens after the first crack: [seconds, size of the burst (0: only sparks), look of the burst, black smoke, pieces]. Only a lorry with a full tank or with rockets makes a ball of
// fire; an armoured car smothers its own, a wagon full of radios spits sparks, a belt of rounds goes off one by one
const LAST = {
  jeep: [[.08, 0, '', 2.1, 0], [.4, 1.3, 'fuel', 2.4, 4], [.7, 0, '', 1.8, 0]], truck: [[.3, 2.8, 'fuel', 2.6, 8], [.45, 0, '', 2.4, 0]], ew: [[.05, 0, '', 0, 3], [.3, 0, '', 0, 0], [.55, 0, '', 1.2, 0], [.8, 1.2, 'fuel', 1.6, 3]],
  technical: [[.14, 2, 'fuel', 1.7, 9], [.5, 0, '', 0, 0], [.63, 0, '', 0, 0], [.85, 0, '', 1.4, 0], [1.05, 0, '', 0, 0], [1.6, 0, '', 0, 0]], carbomb: [], grad: [[.22, 3.4, 'fuel', 2.4, 7]], lahak: [[.35, 1.8, 'ammo', 2, 4], [.75, 3.2, 'ammo', 2.6, 8]],
};
export const FRAIL = { jeep: 1, truck: 1, ew: 1, technical: 1, carbomb: 1, grad: 1, lahak: 1 };
const Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler(), R = Math.random, FLAT = .2;
/** the state of such an end (view.ending), o: its picture */
export function burnout(e, o) {
  const n = o.n || {}, tubes = e.k === 'grad' || e.k === 'lahak', quiet = !!e.def.suicide, loaded = tubes && (e.burst > 0 || !(e.cd > 4)); let t = 1 + R() * .4;
  const T = [0, 1, 2, 3].sort(() => R() - .5).map(i => ({ i, t: t += .55 + R() * .6 }));
  return { light: 1, last: LAST[e.k].map(([a, ...q]) => [a * (.8 + R() * .5), ...q]), T, drop: [0, 0, 0, 0], now: [0, 0, 0, 0], side: e.k === 'truck' && R() < .25 ? (R() < .5 ? -1 : 1) : 0, over: 0, y: 0, vy: quiet ? null : 2.4, start: quiet, gun: tubes ? null : n.turret, tubes: tubes ? n.turret : null, pops: loaded ? [.5, .8, 1.15, 1.35, 1.9].map(q => q + R() * .2) : [], q: null, f: 0, n: 0, r: RIDE[e.k] || RIDE.jeep };
}
export function burn(v, w, dt) {
  const S = w.end, g = w.g, p = g.position, fx = v.fx, r = S.r, t = w.t; S.q ||= g.quaternion.clone();
  if (!S.start) { S.start = true; fx.scrap(p.x, p.y + 1, p.z, 5, 9); if (S.gun) { S.gun.scale.setScalar(1e-3); w.o.n.barrel?.scale.setScalar(1e-3); } if (S.tubes) S.tubes.rotation.x += .16; }
  if (S.vy !== null) { S.y += S.vy * dt; S.vy -= 14 * dt; if (S.y <= 0 && S.vy < 0) { S.y = 0; S.vy = S.vy < -1.6 ? S.vy * -.3 : null; } }
  while (S.last.length && t > S.last[0][0]) {
    const [, boom, look, smoke, bits] = S.last.shift(); P.set((R() - .5) * 1.2, 1.3, (boom ? -.22 : .18) * r.len).applyQuaternion(g.quaternion).add(p);
    if (boom) fx.explosion(P.x, P.y, P.z, boom, 'ground', 'metal', look); else for (let i = 0; i < 2; i++) fx.impact(P.x + (R() - .5) * 1.4, P.y + .3, P.z + (R() - .5) * 1.4, 'metal'); if (bits) fx.scrap(P.x, P.y, P.z, bits, 7 + boom * 1.5);
    for (let i = 0; smoke && i < 3; i++) fx.smokePuff(P.x + (R() - .5) * smoke, P.y + .5 + i * .8, P.z + (R() - .5) * smoke, smoke * (.7 + R() * .4), .86, 2.2, 2.6);
  }
  if (S.side) S.over = Math.min(1, S.over + dt / .75);
  // a tyre gives way: a spark, a small dark puff, and that corner goes down
  while (S.T.length && t > S.T[0].t) { const i = S.T.shift().i; S.drop[i] = FLAT; P.set((i & 1 ? 1 : -1) * r.hw, .4, (i < 2 ? .3 : -.3) * r.len).applyQuaternion(g.quaternion).add(p); fx.impact(P.x, P.y, P.z, 'metal'); fx.smokePuff(P.x, P.y, P.z, .7, .85, 1.2, .8); }
  const N = S.now, k = Math.min(1, dt * 9); for (let i = 0; i < 4; i++) N[i] += (S.drop[i] - N[i]) * k;
  const front = (N[0] + N[1]) / 2, back = (N[2] + N[3]) / 2, minus = (N[0] + N[2]) / 2, plus = (N[1] + N[3]) / 2, o2 = S.over * S.over;
  E.set((front - back) / (r.len * .6), 0, (minus - plus) / (2 * r.hw) + S.side * 1.5 * o2, 'XYZ'); g.quaternion.copy(S.q).multiply(Q.setFromEuler(E));
  p.y = w.y0 + S.y - (front + back) / 2 + o2 * r.hw * .95 - Math.max(0, t - 13) * .4;
  if (fx.cookoff) S.pops.length = 0; while (S.pops.length && t > S.pops[0]) { S.pops.shift(); P.set((R() - .5) * 1.4, 2.2, -1.5 - R()).applyQuaternion(g.quaternion).add(p); fx.explosion(P.x, P.y, P.z, .9, 'ground', 'metal'); }      // what was left in the tubes
  if ((S.f -= dt) < 0) {
    S.f = .13; S.n ^= 1; const h = Math.max(0, 1 - t / 9); P.set((R() - .5) * .7, S.over > .9 ? .6 : 1.5, (S.n ? .24 : -.22) * r.len).applyQuaternion(g.quaternion).add(p);
    if (h > 0) fx.fire(P.x, P.y, P.z, .45 + h * .6); if (t < 12) fx.smokePuff(P.x, P.y + .6, P.z, .7 + .6 * h, .88, 2.8, 2.3);
  }
  if (t > 18) w.done = true;
}
/** a motorcycle: the machine is gone in a cloud of dust, its two men fall like any soldier. The model has the riders on it, so there is no wreck and no fire */
export function unseat(v, e) {
  const s = Math.sin(e.h), c = Math.cos(e.h), fx = v.fx; fx.dust(e.x, e.y, e.z, 2.6); fx.scrap(e.x, e.y + .6, e.z, 5, 6); fx.smokePuff(e.x, e.y + .8, e.z, .9, .35, 1.6, 1);
  const rm = v.rmodel('militant', e.pal); if (!rm.pose) return; const q = muster(e, rm.pose); drill(q, e, rm.pose, .001, v.ground, 1);
  const men = q.men.slice(0, 2); men.forEach((m, i) => { const f = i ? -.9 : .5, a = i ? .7 : -.6; m.x = e.x + s * f + c * a; m.z = e.z + c * f - s * a; m.h = e.h; m.vx = s * e.sp; m.vz = c * e.sp; }); v.fallen.all({ rm, men, alive: 9 }, e, e.hitBy);
}
