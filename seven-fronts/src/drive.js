// How ground vehicles drive, as a picture: the tail follows the nose through a curve, the body leans, squats, dives and shakes on its springs and
// rocks when the gun fires; dust rises behind the rear wheels and marks stay in the ground. All of it by ground, speed and weight. The rules know
// nothing of it: they go on with e.x, e.z and e.h, and nothing here draws random numbers from the battle.
import * as THREE from 'three';
const PI2 = Math.PI * 2, angd = (a, b) => { let d = (b - a) % PI2; if (d > Math.PI) d -= PI2; if (d < -Math.PI) d += PI2; return d; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.random;
const Q = new THREE.Quaternion(), E = new THREE.Euler();
/** One line per vehicle, lengths in world units, angles in radians.
 *  len: length; wheels: 1 when it steers (the tail follows), 0 on tracks (turns on the spot); rear: from the middle back to where the dust rises; r: radius of the wheels;
 *  hw: half the width over wheels or tracks; roll: lean in a sharp curve (outwards; negative: into it); dive, squat: nose down when it brakes, tail down when it starts;
 *  hz, damp: how fast the springs swing and how soon they rest; rock: how far a shot of its own rocks it; bump: shaking on open ground at full speed; sag: tail
 *  down under a load; dust: how much, puff: size of a cloud, twin: one stream from each track; tread: 0 tracks, 1 car, 2 lorry, 3 motorcycle; bite: how clearly the marks show */
const LIGHT = { len: 6.6, wheels: 1, rear: 2.2, r: .5, hw: 1.05, roll: .1, dive: .06, squat: .045, hz: 1.5, damp: .32, rock: .008, bump: .013, sag: 0, dust: 1, puff: 1.25, twin: 0, tread: 1, bite: .5 };
const LORRY = { ...LIGHT, rear: 2.4, r: .515, roll: .12, dive: .055, hz: 1.05, bump: .011, dust: 1.2, puff: 1.45, tread: 2, bite: .6 };
const deg = Math.PI / 180, tank = (hw, rear, hz, up, down, roll, dust, bump, rock, more) => ({ ...LIGHT, len: 7.2, wheels: 0, rear: rear + .4, hw, roll: roll * deg, dive: down * deg, squat: up * deg, hz, damp: .45, rock: rock * deg, bump: bump * deg * .65, dust, puff: 1.3, twin: 1, tread: 0, bite: .8, ...more });
export const RIDE = {
  jeep: { ...LIGHT, len: 6.7, r: .565 }, technical: { ...LIGHT, len: 5.6, rear: 1.9, r: .39, hw: .92, roll: .12, rock: .014 }, carbomb: { ...LIGHT, len: 5.7, rear: 1.9, r: .34, hw: .85, hz: 1.2, sag: .035 },
  moto: { ...LIGHT, len: 4, rear: 1.2, r: .53, hw: .1, roll: -.5, dive: .05, squat: .08, hz: 1.4, damp: .85, bump: .01, dust: .7, puff: .85, tread: 3, bite: .45 },
  truck: LORRY, ew: { ...LORRY, roll: .09 }, lahak: { ...LORRY, rock: .026 }, grad: { ...LORRY, len: 6.9, r: .57, rock: .028 },
  // on tracks: half gauge, rear end, Hz, then degrees: up at the start, down at the brake, roll; dust; degrees again: shaking, a shot of its gun
  merkava: tank(1.4, 3.6, 1.4, 2, 2.8, 1.6, 1, .35, 2.2), namer: tank(1.4, 3.7, 1.4, 1.8, 2.6, 1.8, 1, .35, 0), puma: tank(1.4, 3.7, 1.3, 1.6, 2.4, 1.6, 1, .3, 0), d9: tank(1.6, 2.6, 2, .8, 1, .5, .9, .6, 0, { len: 6.5 }), abrams: tank(1.4, 3.7, 1.5, 2.4, 2.8, 1.5, 1.1, .3, 2.2),
  t72: tank(1.35, 3.1, 1.7, 2.2, 3, 1.8, .8, .45, 2.2), t62: tank(1.35, 2.8, 1.6, 2.2, 3.2, 2, .75, .55, 2.5), bmp: tank(1.2, 3.1, 1.9, 2.6, 3.4, 2.4, .45, .6, 1.6), shilka: tank(1.1, 3.4, 1.8, 2.2, 2.8, 2.4, .5, .55, 0), roem: tank(1.35, 3.4, 1.2, 1.6, 2.4, 2.8, .6, .3, 1),
};
const STEP = { low: 2.4, med: 1.3, high: 1.1, ultra: .9 };      // one puff to so many units of the way
export class Drive {
  constructor(view) { this.v = view; this.fx = view.fx; this.step = STEP[view.world.quality] || 1.5; this.wet = view.sim.m?.weather === 'rain'; this.n = 0; this.many = 0; this.f = -1; }
  of(e) { return RIDE[e.k] || (e.def.ar === 'heavy' ? RIDE.merkava : LIGHT); }
  /** where the body points. A car is pulled by its nose: the rear axle runs after it, so it swings round behind the curve instead of turning on the spot */
  yaw(o, e, dt, init) {
    const r = this.of(e), d = o.ride ||= { yaw: e.h, rx: 0, rz: 0, h: e.h, v: e.sp || 0, ya: 0, ac: 0, lean: 0, r: 0, rv: 0, p: 0, pv: 0, way: 0, puff: 0, side: 1, sx: null, sz: 0, lx: 0, lz: 0, ft: e.fireT, ph: R() * 9, skid: 0, near: 1, nt: 0, soil: 1, kr: 0, krv: 0, kp: 0, kpv: 0, spin: 0, steer: 0, piv: 0, pt: 0, run: null };
    if (!r.wheels) return d.yaw = init ? e.h : e.h + clamp(angd(e.h, d.yaw) * Math.exp(-dt * 9), -.25, .25);      // on tracks the hull swings softly in and out
    const l = r.len * .9, fx = e.x + Math.sin(e.h) * r.len * .45, fz = e.z + Math.cos(e.h) * r.len * .45;
    if (init || Math.abs(fx - d.rx) + Math.abs(fz - d.rz) > l * 2.2) d.yaw = e.h;
    else if (!(e.sp > .4)) d.yaw += clamp(angd(d.yaw, e.h), -2.5 * dt, 2.5 * dt);
    else d.yaw = e.h + clamp(angd(e.h, Math.atan2(fx - d.rx, fz - d.rz)), -.5, .5);
    d.rx = fx - Math.sin(d.yaw) * l; d.rz = fz - Math.cos(d.yaw) * l; return d.yaw;
  }
  /** the body on its springs, turned onto the slope of the ground (g already stands on it) */
  body(o, e, dt, g) {
    const r = this.of(e), d = o.ride; if (dt > 0) {
      const k = Math.min(1, dt * 11), top = e.def.sp || 8, v = e.sp || 0; d.ya += (angd(d.h, e.h) / dt - d.ya) * k; d.ac += ((v - d.v) / dt - d.ac) * k; d.h = e.h; d.v = v; d.way += v * dt;
      d.lean = clamp(d.ya * v / 14, -1, 1); const a = clamp(-d.ac / (top * 1.8), -1, 1.2), tr = d.lean * r.roll, tp = a * (a > 0 ? r.dive : r.squat) - (r.sag || (e.load ? .02 : 0)), w = PI2 * r.hz * (e.load ? .75 : 1), z = r.damp;
      if (e.fireT && e.fireT !== d.ft) { d.ft = e.fireT; if (r.rock) this.kick(o, (e.th ?? e.h) + Math.PI, r.rock); }      // thrown back against the way the gun points
      const T = Math.min(dt, .2), n = Math.ceil(T / .02), h = T / n; for (let i = 0; i < n; i++) { d.rv += (w * w * (tr - d.r) - 2 * z * w * d.rv) * h; d.r += d.rv * h; d.pv += (w * w * (tp - d.p) - 2 * z * w * d.pv) * h; d.p += d.pv * h; d.krv -= (32.85 * d.kr + 4.664 * d.krv) * h; d.kr += d.krv * h; d.kpv -= (32.85 * d.kp + 4.664 * d.kpv) * h; d.kp += d.kpv * h; }
      d.p = clamp(d.p, -.16, .16); if (r.roll > 0) d.r = clamp(d.r, -.2, .2);
    }
    const j = r.bump * Math.min(1, d.v / 9) * (d.soil === 3 ? .2 : 1), s = d.way + d.ph, pitch = d.p + d.kp + j * (Math.sin(s * 1.27) + .6 * Math.sin(s * 2.9)), roll = d.r + d.kr + j * (Math.sin(s * .93 + 1) + .5 * Math.sin(s * 2.3)); g.quaternion.multiply(Q.setFromEuler(E.set(pitch, 0, roll, 'XYZ')));
    // wheels roll and steer and stay on the ground (hubs.js); a motorcycle leans with them; tracks: the hull is lifted by what one side would sink into the ground
    const run = d.run ||= o.body && (o.body.run = [0, 0, 0, 0]); d.spin = (d.spin + (e.sp || 0) * dt / r.r) % PI2; d.steer += (clamp(angd(d.yaw, e.h) * 1.15 + d.ya * .05, -.6, .6) * Math.min(1, d.v) - d.steer) * Math.min(1, dt * 10); if (run) { run[0] = d.spin; run[1] = d.steer; run[2] = r.roll < 0 ? 0 : roll; run[3] = r.roll < 0 ? 0 : pitch; }
    if (!r.wheels) g.position.y += Math.abs(roll) * r.hw * .7 + Math.abs(pitch) * r.len * .2;
  }
  /** a push, by a shot or a hit. o: the picture of the vehicle (view.obs), yaw: where to it is pushed (world, as e.h), rad: how far it tips. At its peak after .22 s, back after .6, then one small swing */
  kick(o, yaw, rad) { const d = o?.ride; if (!d) return; const a = yaw - d.yaw, v = 9.573 * rad; d.kpv += Math.cos(a) * v; d.krv -= Math.sin(a) * v; }
  /** dust and marks behind a vehicle in the picture; every puff belongs to a piece of the way, not to a time, so a fast one leaves a closed trail */
  ground(o, e, dt) {
    const r = this.of(e), d = o.ride, v = e.sp || 0, fx = this.fx, W = this.v.world; if (!d || !(dt > 0) || !fx.plume) return;
    const F = this.v.frame; if (F !== this.f) { this.f = F; this.many = this.n; this.n = 0; } d.skid -= dt; const wet = this.wet, S = Math.sin(d.yaw), C = Math.cos(d.yaw), x = e.x - S * r.rear, z = e.z - C * r.rear, soil = d.soil = W.surfaceAt ? W.surfaceAt(x, z) : 1, hard = soil === 3;
    if (!r.wheels && v < 2.2 && Math.abs(d.ya) > .7) this.pivot(r, d, e, dt, S, C, hard); if (v < .5) return; this.marks(r, d, x, z, hard); if (v < 1.6) return; this.n++;
    const full = Math.min(1.25, r.wheels ? v / 10 : v / e.def.sp), out = d.lean; if ((d.nt -= dt) <= 0) { d.nt = .5; d.near = this.followed(e, S, C) ? .3 : 1; }      // who drives in a column must stay visible
    const k = full * r.dust * d.near * (hard ? wet ? .8 : .14 : soil === 2 ? 1.15 : 1), step = this.step * (hard && !wet ? 2.5 : 1) * (r.puff > 1 ? 1 : .75), twin = r.twin && this.many < 15; d.puff += v * dt;
    for (let n = 0; d.puff >= step && n < 4; n++) {
      d.puff -= step; d.side = -d.side; const b = d.puff;      // one stream from each track; the wheels of a lorry in turn
      for (const m of twin ? [d.side, -d.side] : [d.side]) { const q = m * r.hw, bend = m * out < -.3 && !r.wheels ? 1.6 : 1; fx.plume(x - S * b + C * q, e.y, z - C * b - S * q, -S * v * .14 - C * out * v * .22, -C * v * .14 + S * out * v * .22, r.puff * (.72 + .3 * full), k * bend, wet); }
    }
    if (d.puff > step) d.puff = 0;
    // a hard stop or a sharp bend at speed throws up a fan on the outside; on asphalt it leaves two black lines
    if (wet || !r.wheels || d.skid > 0 || v < 5 || Math.abs(out) < .85 && d.ac > -e.def.sp * 1.5) return; d.skid = 1.8;
    if (hard) for (const q of [-r.hw, r.hw]) fx.scar(x + C * q - S * 1.4, z - S * q - C * 1.4, x + C * q + S * 1.2, z - S * q + C * 1.2, .16, 3, .6, 25, 1);
    else for (let i = 0; i < 3; i++) { const f = -out * (4 + i * 2); fx.plume(x + (R() - .5), e.y, z + (R() - .5), C * f + S * 1.5, -S * f + C * 1.5, r.puff * 1.1, 1.2 * d.near, false); }
  }
  // turning on the spot tears the ground at both ends of both tracks
  pivot(r, d, e, dt, S, C, hard) {
    if (hard) return; d.piv += Math.abs(d.ya) * dt; if ((d.pt -= dt) < 0) { d.pt = .25; const f = R() < .5 ? 1 : -1, q = R() < .5 ? 1 : -1, l = f * (r.rear - .4), w = q * r.hw; this.fx.plume(e.x + S * l + C * w, e.y, e.z + C * l - S * w, C * f * 1.5, -S * f * 1.5, .9, .7 * r.dust, this.wet); }
    if (d.piv > .4) { d.piv = 0; const l = r.rear - .5; this.fx.scar(e.x - S * l, e.z - C * l, e.x + S * l, e.z + C * l, r.hw + .1, 0, r.bite * .55, 1e6, 0); }
  }
  followed(e, s, c) { for (const q of this.v.sim.ents) { if (q === e || q.kind !== 'veh' || q.dead) continue; const dx = e.x - q.x, dz = e.z - q.z, f = dx * s + dz * c; if (f > 2 && f < 18 && Math.abs(dx * c - dz * s) < 3.5) return true; } return false; }
  // a strip of marks is laid when the way bends or after seven units; none on asphalt
  marks(r, d, x, z, hard) {
    if (d.sx === null || hard || Math.abs(x - d.lx) + Math.abs(z - d.lz) > 5) { if (d.sx !== null && hard) this.lay(r, d, d.lx, d.lz); d.sx = hard ? null : x; d.sz = z; d.lx = x; d.lz = z; return; }
    const dx = x - d.sx, dz = z - d.sz, L = Math.hypot(dx, dz), ax = x - d.lx, az = z - d.lz, l = Math.hypot(ax, az); if (l < .12) return;
    if (L > .9 && dx * ax + dz * az < .988 * L * l) { this.lay(r, d, d.lx, d.lz); d.sx = d.lx; d.sz = d.lz; } else if (L > 7) { this.lay(r, d, x, z); d.sx = x; d.sz = z; } d.lx = x; d.lz = z;
  }
  lay(r, d, x, z) { if (Math.hypot(x - d.sx, z - d.sz) > 1) this.fx.scar(d.sx, d.sz, x, z, r.tread === 3 ? .13 : r.hw, r.tread, r.bite, r.tread ? 75 : 1e6, 0); }
}
