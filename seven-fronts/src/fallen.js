// Soldiers who are hit do not vanish: a man falls down at once, lies there, and slowly nothing but his bones is left, which sink into the ground.
// Only a picture (the rules know nothing of it): no blood, no wounds. The oldest go first when there are many.
import * as THREE from 'three';
import { keepsake, limp } from './men.js';
const FALL = .62, BODY = 16, FADE = 5, BONES = 14, SINK = 5, END = BODY + FADE + BONES + SINK, MAX = { low: 24, med: 48, high: 90, ultra: 140 };
let MIX;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), K = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RX = new THREE.Vector3(1, 0, 0), DUST = new THREE.Color(.42, .38, .32), C = new THREE.Color(), PALE = new THREE.Color(1.75, 1.66, 1.45);
export class Fallen {
  constructor(view, mix) { MIX = mix; this.v = view; this.list = []; this.max = MAX[view.world.quality] || 90; }
  /** one man of the squad picture o goes down. src: from where he was hit (or null) */
  man(o, e, m, src) {
    const P = o.rm.pose; if (!P?.rig || m.set < 0) return; const a = src ? Math.atan2(m.x - src.x, m.z - src.z) : m.h + Math.PI, back = Math.cos(a - m.h) < 0, seed = m.seed * 9 + this.v.time % 1;
    const s = keepsake(P, m); s.seed = seed; this.list.push({ rm: o.rm, s, x: m.x, z: m.z, h: m.h + ((seed * 13.7) % 1 - .5) * .7, back, vx: m.vx * .35, vz: m.vz * .35, t: 0, k: m.s, tint: o.rm.tint, i: m.i, v: .85 + (seed * 3.1 % 1) * .3 });
    if (this.list.length > this.max) { const w = this.list.find(q => q.t < BODY + FADE + BONES); if (w) w.t = BODY + FADE + BONES; } if (this.list.length > this.max * 1.3) this.list.shift();
  }
  /** once a frame, before the men are drawn: who is missing in a squad that lives on? */
  watch(o, e) { const n = Math.max(1, Math.ceil(e.hp / e.mhp * 3)); if (o.alive !== undefined && n < o.alive && !(e.drop > 0)) for (const m of o.men) if (m.i >= n && m.i < o.alive) this.man(o, e, m, e.hitBy); o.alive = n; }
  all(o, e, src) { if (!(e.drop > 0)) for (const m of o.men) if (m.i < (o.alive ?? 3)) this.man(o, e, m, src); }
  draw(dt) {
    const v = this.v, w = v.world, L = this.list; let bones; for (let i = L.length - 1; i >= 0; i--) if (L[i].t > END) L.splice(i, 1);
    for (const f of L) {
      f.t += dt; const down = Math.min(1, f.t / (FALL * f.v)); if (down < 1) { f.x += f.vx * dt; f.z += f.vz * dt; } const y = w.heightAt(f.x, f.z), sees = v.sim.see(f.x, f.z);
      if (!sees || !v.inView(V.set(f.x, y, f.z), 3)) continue; const D = v.cp.distanceTo(V), rad = f.rm.radius; if (v.K && rad * v.K < v.minPx * D) continue;
      const big = f.k * v.grow(V, 1), lod = v.lodOf(f.rm, V, f.lod ?? 1); f.lod = lod;
      // he falls like a felled tree, faster and faster, with a small rebound; then he lies on the slope of the ground
      const g = down * down * (3 - 2 * down) * .35 + down * down * down * .65, bump = down < 1 ? 0 : Math.max(0, .06 * Math.sin(Math.min(1, (f.t - FALL * f.v) / .22) * Math.PI)), lean = (Math.PI / 2 - .04) * (g - bump), h = f.back ? f.h : f.h + Math.PI;
      const sx = Math.sin(f.h), sz = Math.cos(f.h), sg = f.back ? -1 : 1, yh = w.heightAt(f.x + sx * sg * 2.4, f.z + sz * sg * 2.4), slope = Math.atan2(yh - y, 2.4) * g;
      if (f.t < BODY + FADE) {
        const q = Math.max(0, (f.t - BODY) / FADE), old = Math.min(1, f.t / BODY), low = q * .5; Q.setFromAxisAngle(UP, f.h); Q2.setFromAxisAngle(RX, sg * lean - sg * slope); Q.multiply(Q2); const s = big; K.set(s, s, s * (1 - .45 * q)); M.compose(V.set(f.x, y + .26 * g - low, f.z), Q, K);
        C.copy(f.tint).lerp(DUST, .15 * old + .6 * q); const mix = f.rm.pose.mix ? MIX[f.i] : MIX[0], P = f.rm.pose, G = P.nodes[f.s.set].lods, geo = G[lod] || G[2] || G[1] || G[0]; const n = limp(v.bones, P, f.s, down, P.names);
        if (geo) { v.bat.push(v.batch(geo, f.rm.mat), M, C.r * mix[0], C.g * mix[1], C.b * mix[2], f.rm.paint, n); v.uTri += geo.index.count / 3; } if (v.casts(M.elements, rad)) v.cast(G, f.rm, M, 4, n);
      }
      if (f.t > BODY) {
        bones ??= v.rmodel('skeleton', 'civ'); if (!bones.ext) continue; const sink = Math.max(0, (f.t - BODY - FADE - BONES) / SINK), rise = Math.min(1, (f.t - BODY) / FADE * 1.6); Q.setFromAxisAngle(UP, h); Q2.setFromAxisAngle(RX, slope); Q.multiply(Q2); K.setScalar(big); M.compose(V.set(f.x, y + .03 - .12 * (1 - rise) - .62 * sink, f.z), Q, K);
        const L0 = bones.nodes[0].lods, geo = L0[Math.min(2, Math.max(0, lod - 1))] || L0[2]; C.copy(PALE).lerp(DUST, .3 * sink); v.bat.push(v.batch(geo, bones.mat), M, C.r, C.g, C.b, null); if (v.casts(M.elements, 2)) v.cast(L0, bones, M, 2);
      }
    }
  }
}
