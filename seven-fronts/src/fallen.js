// Soldiers who are hit do not vanish: a man falls down at once, lies there, takes on the colour of the dust and sinks slowly into the ground.
// Only a picture (the rules know nothing of it): no blood, no wounds, no bones. The oldest go first when there are many.
import * as THREE from 'three';
import { keepsake, limp } from './men.js';
const FALL = .62, BODY = 7, SINK = 6, END = BODY + SINK, MAX = { low: 24, med: 48, high: 90, ultra: 140 };
let MIX;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), K = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RX = new THREE.Vector3(1, 0, 0), DUST = new THREE.Color(.42, .38, .32), C = new THREE.Color();
export class Fallen {
  constructor(view, mix) { MIX = mix; this.v = view; this.list = []; this.max = MAX[view.world.quality] || 90; }
  /** one man of the squad picture o goes down. src: from where he was hit (or null) */
  man(o, e, m, src) {
    const P = o.rm.pose; if (!P?.rig || m.set < 0) return; const a = src ? Math.atan2(m.x - src.x, m.z - src.z) : m.h + Math.PI, back = Math.cos(a - m.h) < 0, seed = m.seed * 9 + this.v.time % 1;
    const s = keepsake(P, m), B = e.blast && this.v.sim.t - e.blast[2] < .3 ? e.blast : null; s.seed = seed; const f = { rm: o.rm, s, x: m.x, z: m.z, h: m.h + ((seed * 13.7) % 1 - .5) * .7, back, vx: m.vx * .35, vz: m.vz * .35, t: 0, k: m.s, tint: o.rm.tint, i: m.i, e: e.id, v: .85 + (seed * 3.1 % 1) * .3, T: 0 }; f.T = FALL * f.v; this.list.push(f);
    // a shell bursting beside him throws him: up at a steep angle, away from it
    if (B) { const r = Math.atan2(m.x - B[0], m.z - B[1]) + (seed * 7.3 % 1 - .5), up = 5 + (seed * 5.9 % 1) * 2.6, out = up * (.42 + (seed * 2.3 % 1) * .25); f.up = up; f.T = up / 7.5; f.vx = Math.sin(r) * out; f.vz = Math.cos(r) * out; }
    if (this.list.length > this.max) { const w = this.list.find(q => q.t < BODY); if (w) w.t = BODY; } if (this.list.length > this.max * 1.3) this.list.shift();
  }
  /** a man of squad e is well again: he gets up where he lay. Returns that place, or null when he has been gone too long */
  rise(e) { const n = this.list.findIndex(f => f.e === e.id && f.t > f.T && f.t < BODY); return n < 0 ? null : this.list.splice(n, 1)[0]; }
  /** once a frame, before the men are drawn: who is missing in a squad that lives on? */
  watch(o, e) { const n = Math.max(1, Math.ceil(e.hp / e.mhp * o.men.length)); if (o.alive !== undefined && n < o.alive && !(e.drop > 0)) for (const m of o.men) if (m.i >= n && m.i < o.alive) this.man(o, e, m, e.hitBy); o.alive = n; }
  all(o, e, src) { if (!(e.drop > 0)) for (const m of o.men) if (m.i < (o.alive ?? 3)) this.man(o, e, m, src); }
  draw(dt) {
    const v = this.v, w = v.world, L = this.list; for (let i = L.length - 1; i >= 0; i--) if (L[i].t > END) L.splice(i, 1);
    for (const f of L) {
      f.t += dt; const down = Math.min(1, f.t / f.T); if (down < 1) { f.x += f.vx * dt; f.z += f.vz * dt; } const y = w.heightAt(f.x, f.z), sees = v.sim.see(f.x, f.z);
      if (!sees || !v.inView(V.set(f.x, y, f.z), 3)) continue; const D = v.cp.distanceTo(V), rad = f.rm.radius; if (v.K && rad * v.K < v.minPx * D) continue;
      const big = f.k * v.grow(V, 1), lod = v.lodOf(f.rm, V, f.lod ?? 1); f.lod = lod;
      // he falls like a felled tree, faster and faster, with a small rebound; then he lies on the slope of the ground
      const g = f.up ? Math.min(1, down * 1.6) : down * down * (3 - 2 * down) * .35 + down * down * down * .65, bump = down < 1 ? 0 : Math.max(0, .06 * Math.sin(Math.min(1, (f.t - f.T) / .22) * Math.PI)), lean = (Math.PI / 2 - .04) * (g - bump);
      const fly = f.up && down < 1 ? f.up * f.t - 7.5 * f.t * f.t : 0; const sx = Math.sin(f.h), sz = Math.cos(f.h), sg = f.back ? -1 : 1, yh = w.heightAt(f.x + sx * sg * 2.4, f.z + sz * sg * 2.4), slope = Math.atan2(yh - y, 2.4) * g;
      {
        const q = Math.max(0, (f.t - BODY) / SINK), old = Math.min(1, f.t / BODY), low = q * q * 1.5 * big; Q.setFromAxisAngle(UP, f.h); Q2.setFromAxisAngle(RX, sg * lean - sg * slope); Q.multiply(Q2); const s = big; K.setScalar(s); M.compose(V.set(f.x, y + .26 * g + fly - low, f.z), Q, K);
        C.copy(f.tint).lerp(DUST, .3 * old + .4 * q); const mix = f.rm.pose.mix ? MIX[f.i] : MIX[0], P = f.rm.pose, G = P.nodes[f.s.set].lods, geo = G[lod] || G[2] || G[1] || G[0]; const n = limp(v.bones, P, f.s, down, P.names, f.back);
        if (geo) { v.bat.push(v.batch(geo, f.rm.mat), M, C.r * mix[0], C.g * mix[1], C.b * mix[2], f.rm.paint, n); v.uTri += geo.index.count / 3; } if (v.casts(M.elements, rad)) v.cast(G, f.rm, M, 4, n);
      }
    }
  }
}
