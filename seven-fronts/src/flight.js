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
// How aircraft move: a take-off and a landing that take their time, patrols on a circle, the break after an air strike, the start and the dive of
// drones. Rules only: no pictures (src/view-air.js), no chance, every number depends on the step alone. s is the Sim; heading h grows to the
// left, bank < 0 is the left wing down, pitch < 0 the nose up.
import { PLANE } from './planes.js';

const PI = Math.PI, TAU = PI * 2, hyp = Math.hypot, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const angd = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const turn = (a, b, m) => { const d = angd(a, b); return Math.abs(d) <= m ? b : a + Math.sign(d) * m; };
const ease = (u, k, to, rate, dt) => { u[k] = (u[k] || 0) + (to - (u[k] || 0)) * Math.min(1, rate * dt); };
const floor = (s, u) => Math.max(s.H(u.x, u.z), s.world.waterY);

// ---------- jets ----------
/** Trees and boxes on the way in front of the stands go when the base is built (and again when a saved battle is opened). */
export function lane(world, e) { for (const [a, b] of e.def.pads || []) for (const d of [13, 20]) world.clearDecor?.(e.x + a, e.z + b + d, 4.6); }
// Take-off: the engines run up on the stand, a straight roll, the nose comes up slowly, the wheels leave the ground, and only well clear of it the first turn.
const RUNUP = .55, ROLL = 11, NOSE = 10, LIFT = 15, CLEAR = 6;
/** One step of the take-off. False once the aircraft flies. */
export function climbOut(s, u, dt) {
  if (u.up) return false; const g = floor(s, u);
  if (u.y > g + CLEAR) { u.up = 1; u.upT = 0; return false; }
  if (!(u.sp > 0) && Math.abs(angd(u.h, 0)) > .02) { u.h = swing(u.h, 0, dt); return true; }      // it is still turning round on its stand
  u.run = (u.run || 0) + dt; if (u.run < RUNUP) return true;
  u.h = turn(u.h, 0, .4 * dt); u.bank = 0; u.sp += ROLL * (u.sp > LIFT ? 1.5 : 1) * dt; u.z += u.sp * dt; ease(u, 'pitch', u.sp > NOSE ? -.21 : 0, u.sp > NOSE ? 2.6 : 5, dt);
  if (u.sp < LIFT) { u.vy = 0; u.y += (s.H(u.x, u.z) + .3 - u.y) * Math.min(1, dt * 8); } else { u.vy = Math.min(11, (u.vy || 0) + 7 * dt); u.y = Math.max(floor(s, u) + .3, u.y + u.vy * dt); }
  return true;
}
/** Turning round on the spot: slow at both ends. */
export function swing(h, to, dt) { return turn(h, to, (.16 + 1.15 * Math.sin(PI * clamp(Math.abs(angd(h, to)) / PI, 0, 1))) * dt); }

// Landing: past the base on one side if it comes from behind, a turn on to the final, a glide that flattens out, wheels down in front of the apron, a long roll on to the stand.
const GATE = 62, WIDE = 27, DOWN = 13, V1 = 18, V2 = 13.5, BRAKE = V2 * V2 / 2 / DOWN;
const glide = q => q < DOWN ? 0 : .2 * (q - DOWN) ** 2 / (q - DOWN + 15);
/** One step on the way home. Returns 1 while it has moved the aircraft itself, 2 when it stands, or the point to fly to as { x, z, alt, sp }. */
export function comeHome(s, u, pad, dt) {
  const dx = u.x - pad[0], q = u.z - pad[1], D = hyp(dx, q); if (!(u.gT >= 0) && D < 60) u.gT = s.t;
  if (!u.fin) {
    if (u.gs === undefined) u.gs = dx < 0 ? -1 : 1; const ex = pad[0] + u.gs * WIDE, ez = pad[1] + GATE, d = hyp(ex - u.x, ez - u.z);
    if (d < 17 || q > GATE - 6 && Math.abs(dx) < Math.max(12, (q - 44) * .8) && Math.cos(u.h) < .3) u.fin = 1; else return { x: ex, z: ez, alt: glide(GATE) + 2 + Math.max(0, d - 12) * .22, sp: V1 + 3 + Math.max(0, d - 14) * .34, rate: d < 45 ? 2.1 : 1.5 };
  }
  if (u.fin === 1) {
    if (Math.abs(dx) < 6 && Math.abs(angd(u.h, PI)) < .12 + (Math.sin(u.h) * dx < 0 ? Math.abs(dx) * .09 : 0)) u.fin = 2; else if (q < 27) { u.fin = 0; u.gs = dx < 0 ? -1 : 1; return comeHome(s, u, pad, 0); }      // too close and beside the line: once more round
    else return { x: pad[0], z: u.z - 11, alt: glide(q) + .3, sp: V1 + Math.max(0, q - GATE) * .3, rate: 1.7 };
  }
  // the final belongs to the stand: the rest of the error melts away long before the wheels touch
  const was = u.x; if (q < DOWN) u.fin = 3; u.x += (pad[0] - u.x) * Math.min(1, 1.5 * dt); u.h = turn(u.h, Math.atan2((u.x - was) / (dt || 1), -u.sp), 1.8 * dt); ease(u, 'bank', clamp((u.x - was) / (dt || 1) * .12, -.35, .35), 3, dt);
  const v = q > DOWN + 18 ? V1 : q > DOWN ? V2 + (V1 - V2) * (q - DOWN) / 18 : Math.max(.7, Math.sqrt(2 * BRAKE * Math.max(0, q))); u.sp += clamp(v - u.sp, -14 * dt, 10 * dt); if (q < DOWN) u.sp = Math.min(u.sp, v + .4);
  u.z -= u.sp * dt; const y = s.H(u.x, u.z) + .3 + glide(u.z - pad[1]), old = u.y; u.y += (y - u.y) * Math.min(1, (q < DOWN ? 9 : 3.2) * dt); u.vy = (u.y - old) / (dt || 1);
  ease(u, 'pitch', q > DOWN + 20 ? -.06 : q > DOWN ? -.2 : u.sp > 7 ? -.15 : 0, q > DOWN ? 1.8 : 2.4, dt); return q < .3 ? 2 : 1;
}
/** Everything that belongs to one flight only. */
export function landed(u) { u.up = u.run = u.fin = u.gs = u.gT = u.vy = u.upT = undefined; u.pitch = 0; u.bank = 0; u.sp = 0; }

const ROUND = 38;
/** Patrol: the next point on a circle round (x, z), always to the left. */
export function patrol(u, x, z) { const a = Math.atan2(u.x - x, u.z - z) + .6; return [x + Math.sin(a) * ROUND, z + Math.cos(a) * ROUND]; }
export const near = ROUND + 10;

/** Height and nose of a flying jet: no kink in the path, the nose where the way goes, a little higher in a hard turn. */
export function level(s, u, alt, dt) {
  const want = clamp((floor(s, u) + alt - u.y) * 1.5, -13, 13); u.vy = (u.vy || 0) + clamp(want - (u.vy || 0), -24 * dt, 20 * dt); u.y = Math.max(floor(s, u) + .3, u.y + u.vy * dt);
  ease(u, 'pitch', clamp(-Math.atan2(u.vy, Math.max(12, u.sp)) * .9 - Math.abs(u.bank || 0) * .07, -.42, .3), 4, dt);
}

// ---------- unmanned aircraft ----------
const IDLE = 7, RAD = 12;
/** Without an order it circles to the left, in the turn its heading already makes; the bank follows the turn, whoever makes it. */
export function drift(s, u, dt) {
  if (!u.path) { u.oa = u.oa === undefined ? Math.max(3, u.sp) : u.oa + clamp(IDLE - u.oa, -4 * dt, 3 * dt); u.h += u.oa / RAD * dt; u.x += Math.sin(u.h) * u.oa * dt; u.z += Math.cos(u.h) * u.oa * dt; } else u.oa = Math.max(3, u.sp);
}
export function hang(s, u, alt, h0, dt) {
  const w = angd(h0, u.h) / (dt || 1); ease(u, 'bank', clamp(-w * .58, -.42, .42), 2, dt);
  const v = clamp((floor(s, u) + alt - u.y) * 1.5, -5, 5.5); u.vy = (u.vy || 0) + clamp(v - (u.vy || 0), -9 * dt, 7 * dt); u.y += u.vy * dt; ease(u, 'pitch', clamp(-Math.atan2(u.vy, Math.max(8, u.oa || 0)) * .8, -.45, .35), 3, dt);
}

// ---------- aircraft of the commander's powers ----------
/** One step of a straight pass; f.off = { at, side, rate, bank, time, climb } is how it leaves once it is past the target. */
export function pass(f, dt) {
  const o = f.away; if (o) { const t = (f.t * f.sp - f.L - o.at) / f.sp; if (t > 0) { f.brk = true; const r = Math.min(1, t / .4), e = t < o.time ? r * r * (3 - 2 * r) : Math.max(0, 1 - (t - o.time) / .7); f.h += o.side * o.rate * e * dt; f.bank = -o.side * o.bank * e; f.y += o.climb * e * dt; f.pitch = -(o.side ? .1 : .24) * e; } }
  f.x += Math.sin(f.h) * f.sp * dt; f.z += Math.cos(f.h) * f.sp * dt; if (f.tr) { const b = PLANE[f.model]?.jets[0]?.[2] ?? -3; f.tr.add(f.x + Math.sin(f.h) * b, f.y + .5, f.z + Math.cos(f.h) * b); }
}

// ---------- drones ----------
const BOOST = 1.1, SLOPE = .42, STEEP = 9;
/** Off a rail on the ground, with a rocket that is dropped when it has burnt out. */
export function railed(s, p) { if (p.cls === 'drone' && p.y - floor(s, p) < 9) { p.boost = BOOST; p.sp1 = p.sp; p.sp = 5; p.tr = s.fx.trail('rocket', 1); } else p.tr = s.fx.trail(p.cls, 1); }
/** One step of a drone or a cruise missile on its way. Returns the vertical speed. */
export function cruise(s, p, d, g, dt) {
  if (p.boost > 0) { p.boost -= dt; p.sp = Math.min(p.sp1, p.sp + (p.sp1 - 5) / BOOST * dt); if (p.boost <= 0) { p.sp = p.sp1; p.tr?.end(); p.tr = s.fx.trail('drone', 1); s.fx.debris(p.x, p.y - .3, p.z, 1, 0x2a2a2a, 2); } return p.sp * SLOPE; }
  if (p.cls === 'drone' && d < STEEP) { p.sp += (9 - p.sp) * Math.min(1, 6 * dt); const v = -(p.y - g - .6) / Math.max(d, .6) * p.sp; return p.vy + clamp(v - p.vy, -60 * dt, 60 * dt); }      // nose over, then straight down the line on to the target
  const want = p.cls === 'drone' ? g + p.alt : d < 14 ? g + d * .5 : g + p.alt; return clamp((want - p.y) * 1.6, -p.sp, p.cls === 'drone' ? p.sp * .45 : 9);
}
const LEVEL = 24, OVER = .35, FALL = 34;
/** The loitering munition goes level to a point just before the target, over the top and down. True while it does; then it is an ordinary guided missile. */
export function overTop(p, t, dt) {
  const dx = t.x - p.x, dz = t.z - p.z, d = hyp(dx, dz) || 1;
  if (p.over === 1) { if (d < 5) { p.over = 2; p.ot = 0; p.vh = Math.min(LEVEL, d / OVER * 1.7); } else { const k = Math.min(1, 5 * dt); p.vx += (dx / d * LEVEL - p.vx) * k; p.vz += (dz / d * LEVEL - p.vz) * k; p.vy -= p.vy * k; return true; } }
  p.ot += dt; const k = Math.min(1, p.ot / OVER), v = p.vh * (1 - k); p.vx = dx / d * v; p.vz = dz / d * v; p.vy = -FALL * k; if (k >= 1) { p.over = 0; p.sp = FALL; p.t = Math.max(p.t, 1); } return true;
}

// ---------- a transport on a strip ----------
/** Height above the ground of a transport s units past the point where it stands: it flattens out before the wheels touch (20 before), and leaves in a curve. */
export function strip(f, dt) {
  const s = f.s, k = -s; ease(f, 'pitch', s < 0 ? k > 46 ? .02 : k > 18 ? -.1 : 0 : s > 22 ? -.14 : 0, s < 0 ? 1.6 : 1.3, dt);
  if (s < -20) { const d = k - 20; return .145 * d * d / (d + 16); } return s > 28 ? .22 * (s - 28) ** 2 / (s - 28 + 22) : 0;
}
