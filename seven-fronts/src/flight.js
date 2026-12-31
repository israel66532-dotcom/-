// How a missile is seen at the two ends of its flight. The rules (src/sim.js) let it start in the middle of its launcher and burn all
// the way; the picture lets it leave the mouth of one tube, in the direction the tube points, and swing onto the path of the rules within
// a second, gathering speed like a real one: the eye has time to catch it. When the motor has burnt out the smoke ends and only a glowing point with a short tail goes on. Nothing here changes a hit.

// the mouths of the tubes in the axes of the building model (times def.sc): [middle of the turntable | null], mouths, pitch of the tubes,
// size of the blast, name of its look in src/fx-library.js. They follow models-bext-il2.js and models-bext-foe.js.
const row = (x, y, z, w) => [[x - w / 2, y, z], [x + w / 2, y, z]];
const TUBES = {
  irondome: { turn: [-.9, 1.63, .9], at: [...row(0, 3.01, 2.24, 1.39), ...row(0, 3.59, 1.16, 1.39)], pitch: 1.08, s: 1, look: 'dome' },
  sling: { at: [...row(-1.4, 7.3, 1.46, 1.52), ...row(-1.4, 7.03, -.4, 1.52)], pitch: 1.4, s: 1.4, look: 'sling' },
  arrow: { at: [...row(-2.4, 8.93, -.05, 1.74), ...row(-2.4, 8.8, -1.91, 1.74)], pitch: 1.5, s: 1.85, look: 'arrow' },
  esam: { turn: [-.8, 1.65, .8], at: [[0, 2.6, 2.5]], pitch: .8, s: 1.1, look: 'sam' },
  beam: { turn: [0, 2.55, -.1], at: [[0, 1.19, 2]], pitch: 0, s: 1 },
};
/** Mouth of the next tube of battery e that turns to the angle a: place, direction, blast. Null: this one has no tubes of its own. */
export function mouth(e, a, n = e.ammo | 0) {
  const T = e.isB && TUBES[e.k]; if (!T) return null;
  const sc = e.def.sc || 1, h = e.h || 0, q = T.at[(n % T.at.length + T.at.length) % T.at.length], yaw = T.turn ? a : h, S = Math.sin(yaw), K = Math.cos(yaw);
  let x = q[0] * K + q[2] * S, y = q[1], z = q[2] * K - q[0] * S; if (T.turn) { const t = T.turn, s = Math.sin(h), k = Math.cos(h); x += t[0] * k + t[2] * s; y += t[1]; z += t[2] * k - t[0] * s; }
  const c = Math.cos(T.pitch); return { x: e.x + x * sc, y: e.y + y * sc, z: e.z + z * sc, yaw, pitch: T.pitch, dx: S * c, dy: Math.sin(T.pitch), dz: K * c, s: T.s, look: T.look };
}

const F = new WeakMap();   // missile -> where it is seen; not part of a saved battle: a loaded missile is simply on the path of the rules
let last = -9, nth = 0;   // when the latest missile was seen to leave, in seconds of the battle
/** Missile p leaves the mouth m at the time now; it has eta seconds to its target. Batteries that fire at one instant are seen to fire one
    after the other, .1 to .22 s apart: go() draws the launch when its turn has come, until then the missile waits in its tube. */
export function leave(p, m, eta, now, go) {
  if (now < last - 2) last = -9; const w = eta < .8 ? 0 : Math.min(.45, eta * .3, Math.max(0, last + .1 + .12 * (nth++ * .618 % 1) - now)); last = Math.max(last, now + w);
  F.set(p, { m, w, go: w ? go : null, T: Math.min(1, Math.max(.35, eta * .7)), v: p.sp || 46, x: m.x - m.dx * 3 * !!w, y: m.y - m.dy * 3 * !!w, z: m.z - m.dz * 3 * !!w, vx: m.dx, vy: m.dy, vz: m.dz }); if (!w) go();
}
/** Where p is seen (x, y, z, vx, vy, vz). */
export const seenAt = p => F.get(p) || p;

// part of the flight during which the motor burns
const BURN = { rocket: .34, ballistic: .3 };
/** Called after every step of a flying missile: moves its picture and draws its trail. */
export function trace(p, dt) {
  const f = F.get(p); let q = p;
  if (f) { const t = p.t - f.w, u = t / f.T; if (t < 0) return; if (f.go) { f.go(); f.go = null; f.x = f.m.x; f.y = f.m.y; f.z = f.m.z; } if (u >= 1) F.delete(p); else {
    const k = u * u * (3 - 2 * u), d = f.v * t * (.35 + .65 * u), m = f.m, x = m.x + m.dx * d, y = m.y + m.dy * d, z = m.z + m.dz * d, X = x + (p.x - x) * k, Y = y + (p.y - y) * k, Z = z + (p.z - z) * k;
    f.vx = (X - f.x) / dt; f.vy = (Y - f.y) / dt; f.vz = (Z - f.z) / dt; f.x = X; f.y = Y; f.z = Z; q = f; } }
  else if (p.off && p.t < .6) { const k = 1 - p.t / .6; q = { x: p.x + p.off[0] * k, y: p.y + p.off[1] * k, z: p.z + p.off[2] * k }; }      // fired from the shoulder: from the barrel over to the path of the rules
  if (!p.tr || p.lit) return; if (p.trT && p.t > p.trT) { p.tr.end(); p.tr = null; return; } if (p.t < p.trA) return; const m = p.mz; if (m) { if (!p.mo) { p.mo = [m[0] - p.x, m[1] - p.y, m[2] - p.z]; if (p.mo[0] ** 2 + p.mo[2] ** 2 > 4) { p.tr.add(...m); p.mo[0] = p.mo[2] = 0; } } const k = Math.max(0, 1 - (p.t - p.trA) / .16); if (k) q = { x: p.x + p.mo[0] * k, y: p.y + p.mo[1] * k, z: p.z + p.mo[2] * k }; }      // the line starts at the muzzle, not under the barrel; trT: a howitzer's shell is seen only while it leaves
  const b = p.type === 'arc' && BURN[p.cls]; if (b && p.t > b * p.T) p.tr.coast?.(); p.tr.add(q.x - (p.bx || 0), q.y + (p.by || 0), q.z - (p.bz || 0));      // bx, by, bz: a rocket leaves its own rack, not the middle of the site (sim.barrage)
}
