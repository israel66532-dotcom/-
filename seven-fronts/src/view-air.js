// Pictures that belong to flying: the burner at the nozzles, vapour off the wing tips in a hard turn, dust and tyre smoke of a take-off and a landing,
// falling flares, small drones that lean into their way under four turning rotors, a stick of parachutes. Nothing here touches the rules.
import * as THREE from 'three';
import { PLANE } from './planes.js';

const PI = Math.PI, TAU = PI * 2, R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const V = new THREE.Vector3(), F = new THREE.Vector3(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), S = new THREE.Vector3(), Q = new THREE.Quaternion(), T = new THREE.Matrix4();
const FULL = 60;                                                                      // trails in the picture above which the finest ones are left out
// places of a swarm: a loose wedge, the leader in front (left +x, ahead +z, height)
const WEDGE = [[0, 1.7, .1], [1.35, .55, -.25], [-1.3, .4, .3], [2.35, -.75, .15], [-2.4, -.95, -.2], [.55, -.9, .5], [-.75, -1.9, .05]];
const HUBS = [[.42, .8, .46], [-.42, .8, .46], [.5, .8, -.62], [-.5, .8, -.62]], DISCS = 48 * 4;

export class AirView {
  constructor(view) {
    this.v = view; this.fl = [];
    // all rotors in the picture are one draw: faint dark discs, with a brighter streak that turns
    const g = new THREE.CircleGeometry(.36, 12); g.rotateX(-PI / 2); this.discs = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x15181b, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide }), DISCS);
    this.discs.count = 0; this.discs.frustumCulled = false; this.discs.renderOrder = 4; this.discs.name = 'rotors'; view.root.add(this.discs); this.nd = 0;
  }
  get fx() { return this.v.fx; }
  /** A place on the aircraft in the world, in V. */
  at(x, y, z) { return V.set(x, y, z).applyMatrix4(M); }
  flame(P, k) { if (!P || !P.jets.length || k < .03) return; const e = M.elements; F.set(e[8], e[9], e[10]).normalize(); for (const j of P.jets) { this.at(...j); this.fx.burner?.(V.x, V.y, V.z, F.x, F.y, F.z, P.flame, k); } }
  /** Two lines off the wing tips while it pulls hard; st keeps them. */
  tips(st, P, on, off) {
    if (st.tip && off) { st.tip[0].end(); st.tip[1].end(); st.tip = null; } if (!P?.flame) return;
    if (!st.tip && on && (this.fx.crowd?.() || 0) < FULL) st.tip = [this.fx.trail('vapour', 0), this.fx.trail('vapour', 0)];
    if (st.tip) for (const i of [0, 1]) { this.at(i ? -P.tip : P.tip, P.ty, P.tz - .4); st.tip[i].add(V.x, V.y, V.z); }
  }
  /** Seen from low, the camera stands at the height of the low passes: a fast aircraft that comes at it is drawn a little higher, over the camera and out at the top of the picture, not through the lens. */
  clear(p) {
    const c = this.v.cam?.position; if (!c) return false; const n = 1 - Math.hypot(p.x - c.x, p.z - c.z) / 19, h = 1 - Math.abs(p.y - c.y) / 16; if (n <= 0 || h <= 0) return false;
    const e = Math.min(1, n * 1.5), f = Math.min(1, h * 1.6); p.y += 13 * e * e * (3 - 2 * e) * f * f * (3 - 2 * f); return true;
  }
  /** A jet that is one of the units: g is placed already. */
  jet(e, o, dt) {
    if (e.k === 'cine') return; const g = o.g, P = PLANE[e.def.model], st = o.air ||= { k: 0, tip: null, tr: null, am: e.am, hot: 0, gust: 0, low: true }, fx = this.fx, flying = e.st !== 'park';
    const y0 = this.v.world.heightAt(e.x, e.z), low = e.y - y0 < .9; const over = flying && !e.fin && this.clear(g.position); if (over) this.lost(o); M.compose(g.position, g.quaternion, ONE);
    if (e.am < st.am) st.hot = 1.5; st.am = e.am; if (st.hot > 0) st.hot -= dt;
    // full burner from the run-up until it has nearly climbed out, and after the last bomb; on the way home only the glow in the nozzle
    const go = e.st === 'out' && e.def.model !== 'b2' && (e.ctl ? st.hot > 0 || e.job?.T?.k === 'efight' || e.k === 'efight' : !e.up ? e.run > .1 && (!(e.sp > 1) || e.sp > 6.8) : e.y - y0 < e.def.alt - 3 || st.hot > 0) || e.st === 'rtb' && !e.fin && st.hot > 0;
    st.k += ((flying ? go ? 1 : e.fin ? .1 : .18 : 0) - st.k) * Math.min(1, dt * (go ? 3 : 2)); this.flame(P, st.k);
    this.tips(st, P, Math.abs(e.bank || 0) > .7 && e.sp > 28 && !low && !over, Math.abs(e.bank || 0) < .5 || low || !flying);
    if (!e.ctl) {      // a jet of the mission from afar draws its own line
      if (!st.tr && flying && !over && e.y - y0 > 5 && !e.fin) st.tr = fx.trail('jet', e.team); if (st.tr) { if (!flying || e.fin > 1) { st.tr.end(); st.tr = null; } else if (P) { this.at(0, .5, P.jets[0]?.[2] ?? -3); st.tr.add(V.x, V.y, V.z); } }
      // dust: the jet blast behind a run-up and a roll, smoke of the tyres when they touch
      if (flying && low && e.st === 'out' && (st.gust -= dt) <= 0) { st.gust = e.sp > 1 ? .24 : .34; this.at((R() - .5) * 1.4, .1, -6.4 - R() * 2); fx.dust(V.x, y0 + .1, V.z, 1.5 + Math.min(1.3, e.sp * .09)); }
      if (st.low !== low) { st.low = low; if (low && e.st === 'rtb' && P?.foot) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { this.at(s * P.foot, .15, -.8 - i * .8); fx.smokePuff(V.x, y0 + .25, V.z, .75 + i * .25, .1, 1.8, .45); } }
    }
  }
  /** An aircraft of the commander's powers; it lives as long as its entry in sim.flys. */
  fly(p, m, dt) {
    if (p.model === 'c130' && p.land) return this.strip(p, m, dt); const g = m.g, P = PLANE[p.model], st = m.air ||= { tip: null, k: .3, id: R() * 9, fl: 0, w: 0 }, t = this.v.time, calm = p.brk ? 0 : 1; st.c = (st.c ?? 1) + (calm - (st.c ?? 1)) * Math.min(1, dt * 4);
    if (P?.flame) { g.rotation.z += .05 * Math.sin(t * 1.3 + st.id) * st.c; g.position.y += .25 * Math.sin(t * 1.1 + st.id * 2) * st.c; }      // a formation is never quite still
    const over = this.clear(g.position); if (over) this.lost(m); g.updateMatrix(); M.copy(g.matrix); if (!P?.flame) return;
    st.k += ((p.brk ? 1 : .3) - st.k) * Math.min(1, dt * 5); this.flame(P, st.k); this.tips(st, P, !over && (Math.abs(p.bank) > .6 || -p.pitch > .18), Math.abs(p.bank) < .3 && -p.pitch < .1);
    if (p.brk && !st.fl) { st.fl = 1; st.n = 4; } if (st.n > 0 && (st.w -= dt) <= 0) { st.w = .2; st.n -= 2; this.drop(p.x, p.y, p.z, p.h, p.sp); }
  }
  /** Out of sight or shot down: its lines end here. */
  lost(o) { const a = o.air; if (a?.tip) { a.tip[0].end(); a.tip[1].end(); a.tip = null; } if (a?.tr) { a.tr.end(); a.tr = null; } }
  gone(m) { this.lost(m); m.air = null; }
  /** A transport on an earth strip: a wall of dust behind the wings, never in front of the aircraft. */
  strip(p, m, dt) {
    const st = m.air ||= { d: 0, w: 0 }, sp = p.s < 0 ? Math.min(30, Math.sqrt(26 * -p.s)) : p.v || 0, down = p.s >= -20 && p.s < 40; if (!down || sp < 5 || p.wait > 0 && p.s === 0) return; const w = this.v.world, c = Math.cos(p.h), s = Math.sin(p.h), dust = (x, z, n) => { const X = p.x + c * x + s * z, Z = p.z - s * x + c * z; this.fx.dust(X, w.heightAt(X, Z) + .1, Z, n); };
    if (!st.d) { st.d = 1; if (p.s < 0) for (let i = 0; i < 6; i++) dust((i % 2 ? 1 : -1) * (1.2 + R()), -2 - i * 1.1, 4); }
    if ((st.w -= dt) <= 0) { st.w = this.v.lean ? .22 : .13; st.o = !st.o; for (const x of st.o ? [-5.6, 2] : [-2, 5.6]) dust(x + (R() - .5) * 2, -3.8 - R() * 2.5, 3.6 + Math.min(2, sp * .08)); }
  }
  /** Things that fly by themselves: roll into the turn, a small drone hangs under its rotors. g is turned along the way already. */
  shot(p, m, dt) {
    const g = m.g;
    if (p.type === 'cruise') { const a = m.air ||= { h: p.h, r: 0 }, w = dt > 0 ? wrap(p.h - a.h) / dt : 0; a.h = p.h; if (dt > 0) a.r += (clamp(-w * .9, -.6, .6) - a.r) * Math.min(1, dt * 3); g.rotateZ(a.r); }
    else if (p.model === 'quad') { const v = Math.hypot(p.vx || 0, p.vy || 0, p.vz || 0) || 1, t = this.v.time; g.rotateX(.45 * clamp(1 + (p.vy || 0) / v * 2, 0, 1) + .05 * Math.sin(t * 9 + p.x * .1)); g.rotateZ(.05 * Math.sin(t * 7.3)); g.updateMatrixWorld(true); this.rotors(g); }
    if (p.type === 'bomb') g.scale.setScalar(p.boom > 10 ? 2.4 : 1.35);      // a little larger than life, or it is lost against the ground; the one against bunkers is a giant
  }
  /** The swarm: everyone keeps a place in a wedge with a will of his own, falls behind when it starts and closes up when it stops, and leans the way it goes. */
  swarm(e, o, dt) {
    const n = o.quads.length, alive = Math.max(1, Math.ceil(e.hp / e.mhp * n)), t = this.v.time, a = o.air ||= { v: e.sp, h: e.h, w: 0, p: 0, r: 0 }, was = a.v;
    if (dt > 0) { a.v += (e.sp - a.v) * Math.min(1, dt * 4); const w = wrap(e.h - a.h) / dt; a.h = e.h; a.w += (clamp(w, -3, 3) - a.w) * Math.min(1, dt * 5); const g = (a.v - was) / dt; a.p += (clamp(a.v * .032 + g * .035, -.3, .55) - a.p) * Math.min(1, dt * 6); a.r += (clamp(-a.w * .14 * Math.min(1, a.v / 6), -.4, .4) - a.r) * Math.min(1, dt * 5); }
    for (let i = 0; i < n; i++) {
      const g = o.quads[i].g, W = WEDGE[i % 7]; if (!(g.visible = i < alive)) continue; const u = g.userData, f = 1.1 + .2 * i, s = Math.max(0, a.v) * (.05 + .035 * (i % 3)), x = W[0] + .35 * Math.sin(t * f + i * 2.4), z = W[1] + .35 * Math.cos(t * f * .83 + i * 1.7) - s, y = W[2] + .25 * Math.sin(t * 1.7 + i * 1.3);
      if (u.x === undefined) { u.x = x; u.y = y; u.z = z; } const k = Math.min(1, dt * 3), ox = u.x, oz = u.z; u.x += (x - u.x) * k; u.y += (y - u.y) * k; u.z += (z - u.z) * k; g.position.set(u.x, u.y, u.z);
      if (dt > 0) { u.lx = (u.lx || 0) + ((u.x - ox) / dt - (u.lx || 0)) * k; u.lz = (u.lz || 0) + ((u.z - oz) / dt - (u.lz || 0)) * k; } g.rotation.set(clamp(a.p + (u.lz || 0) * .12 + .025 * Math.sin(t * 5 + i), -.5, .6), .2 * Math.sin(t * .6 + i * 1.9) * Math.max(0, 1 - a.v / 5), clamp(a.r - (u.lx || 0) * .12, -.5, .5));
    }
    o.g.updateMatrixWorld(true); if (this.v.inView(o.g.position, 5)) for (let i = 0; i < n; i++) if (i < alive) this.rotors(o.quads[i].g);
  }
  rotors(g) {
    if (this.nd + 4 > DISCS || this.v.cp.distanceTo(g.getWorldPosition(V)) > 84) return;
    for (const h of HUBS) { T.makeTranslation(...h).premultiply(g.matrixWorld); this.discs.setMatrixAt(this.nd++, T); }
  }
  /** Parachutes: one after the other out of the door, in a long slanting row that closes up towards the ground; a canopy opens, swings, and sinks down empty.
   *  False when the last one has gone. The men have their places from drill() already; here they are only moved in the picture. */
  stick(e, o, dt) {
    const d = Math.max(0, e.drop || 0), q = Math.min(1, d / 24), t = this.v.time, C = o.ch.children, s = Math.sin(e.h), c = Math.cos(e.h), T1 = (1 - q) * 4; o.chL = d > 0 ? 0 : (o.chL || 0) + dt; const fold = clamp(o.chL / 1.1, 0, 1), soft = fold * (2 - fold);
    for (let i = 0; i < C.length; i++) {
      const m = o.men[i], k = C[i], w = .13 * Math.sin(t * 1.5 + i * 2.1 + e.id) * Math.min(1, q * 6), u = clamp((T1 - .12 - i * .14) / .75, 0, 1), open = u * u * (3 - 2 * u);
      if (d > 0 && m) { const b = -(i - 1) * 1.9 * q, up = i * .75 * q, E = m.matrixWorld.elements; E[12] += s * b + c * w * 1.6; E[13] += up; E[14] += c * b - s * w * 1.6; k.userData.at = [E[12], E[13], E[14]]; }
      const A = k.userData.at; if (!A) continue; const X = A[0] - o.g.position.x, Z = A[2] - o.g.position.z, y = (d > 0 ? A[1] : this.v.world.heightAt(A[0], A[2])) - o.g.position.y;
      k.position.set(c * X - s * Z + soft * 1.1, y + (d > 0 ? 1.15 : 1.15 * (1 - soft)), s * X + c * Z + soft * .8); k.rotation.z = -w - soft * .45; const f = (.14 + .86 * open) * (1 + .15 * soft); k.scale.set(f, (1.35 - .35 * open) * (1 - .93 * soft), f); k.visible = fold < 1;
    }
    return fold < 1;
  }
  // ---------- flares ----------
  /** So near the camera a flare would be a white wall across the picture: none there. */
  face(x, y, z, r) { const c = this.v.cam?.position; return !!c && Math.hypot(x - c.x, y - c.y, z - c.z) < r; }
  /** One pair, to both sides and down: burning points on ropes of white smoke. */
  drop(x, y, z, h, sp) { if (this.face(x, y, z, 20)) return; const s = Math.sin(h), c = Math.cos(h), v = sp * .8; for (const q of [-1, 1]) { const u = 6 * (.8 + .4 * R()); this.fl.push({ x: x + c * q * .8 - s * 2, y: y - .3, z: z - s * q * .8 - c * 2, vx: c * q * u + s * v, vy: -2 - R(), vz: -s * q * u + c * v, t: 0, r: R() * TAU, T: 1.7 + R() * .5, tr: this.fx.trail('flare', 0) }); } }
  flares(dt) {
    const v = this.v, L = this.fl;
    for (const p of v.sim.proj) if (p.sam && !p.dead && p.type === 'homing' && p.tgt?.def?.alt && !p.tgt.dead && !p.tgt.def.suicide && Math.hypot(p.x - p.tgt.x, p.z - p.tgt.z) < 34) { const e = p.tgt; if (!(e.flrT > v.time) && v.visible(e)) { e.flrT = v.time + 5; e.flrN = 10; v.evade(e, p); } }      // an aircraft a missile is after throws them out; the missile decides for itself
    for (const e of v.sim.ents) if (e.flrN > 0 && !e.dead && (e.flrW = (e.flrW || 0) - dt) <= 0) { e.flrW = .2; e.flrN -= 2; this.drop(e.x, e.y, e.z, e.h, e.sp || 0); }
    if (!L.length) return; const k = Math.exp(-1.3 * dt); let j = 0;
    // it tumbles as it burns: the smoke is a loose corkscrew, never a ruled line
    for (const f of L) { f.t += dt; f.vx *= k; f.vz *= k; f.vy = f.vy * k - 9 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const g = v.world.heightAt(f.x, f.z); if (f.t > f.T || f.y < g + 1 || this.face(f.x, f.y, f.z, 14)) { f.tr.end(); continue; } const w = f.r + f.t * (13 + 5 * Math.sin(f.r * 7)), q = .26 * Math.min(1, f.t * 3) * (1 + .5 * Math.sin(f.t * 11 + f.r)); f.tr.add(f.x + Math.cos(w) * q, f.y, f.z + Math.sin(w) * q); this.fx.decoy?.(f.x, f.y, f.z, Math.min(1, (f.T - f.t) * 2)); L[j++] = f; } L.length = j;
  }
  begin() { this.nd = 0; }
  end() { const D = this.discs; D.count = this.nd; if (this.nd) D.instanceMatrix.needsUpdate = true; }
  dispose() { for (const f of this.fl) f.tr.end(); this.discs.geometry.dispose(); this.discs.material.dispose(); this.discs.dispose(); }
}
