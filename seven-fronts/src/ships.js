// How ships move, burn and go down on the screen. Only pictures: the rules (sim.js, sea.js, econ.js) know nothing of it, chance here is Math.random.
// Signs with rotation order YXZ, +Z ahead, +X to port: rotation.x > 0 puts the bow down, rotation.z > 0 leans to starboard, the heading grows in a turn to port.
import * as THREE from 'three';
import { HULLS } from './data.js';
export const hullOf = e => HULLS[e.k] || [(e.def.len || e.r * 2.4) / 2, -(e.def.len || e.r * 2.4) / 2, e.r * .5];
const FAST = new Set(['patrol', 'boat', 'dboat']), V = new THREE.Vector3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = k => k * k * (3 - 2 * k);
// lean per rad/s of turn (below 0: into the turn), its limit, trim at full speed, then the swell: roll, pitch, heave and their periods in seconds
const RIDE = { fast: [-.32, .24, -.075, .045, .05, .12, 2.1, 1.6, 1.9], fishing: [0, 0, -.02, .07, .04, .1, 3.2, 2.7, 3], war: [.16, .12, -.012, .022, .012, .05, 6, 5, 5.5], trade: [.1, .04, 0, .01, .005, 0, 9, 9, 9] };
const rideOf = e => FAST.has(e.k) ? RIDE.fast : e.k === 'tfishing' ? RIDE.fishing : e.def.trade ? RIDE.trade : RIDE.war;

/** Places the hull of a ship: small boats lift their bows and bank into a turn, a corvette leans out of it, a tanker hardly moves. */
export function ride(o, e, dt, t, fx, init) {
  const g = o.g, R = rideOf(e), fast = R === RIDE.fast; let q = o.sail;
  if (!q || init) q = o.sail = { h: e.h, w: 0, v: 0, push: 0, sp: e.sp, slap: 0, next: 1, low: 0, ph: e.id * 1.7, f: 0 };
  if (dt > 0 && !init) {
    const w = clamp(Math.atan2(Math.sin(e.h - q.h), Math.cos(e.h - q.h)) / dt, -2, 2), v = Math.min(1.1, e.sp / e.def.sp); q.h = e.h; q.w += (w - q.w) * Math.min(1, dt / (fast ? .5 : 1)); q.v += (v - q.v) * Math.min(1, dt / .6);
    const up = clamp((e.sp - q.sp) / dt / e.def.sp, 0, 1); q.sp = e.sp; q.push += ((up > .35 ? 1 : 0) - q.push) * Math.min(1, dt / .4); q.slap *= Math.exp(-dt * 9);
    if (fast && q.v > .8 && (q.next -= dt) < 0) { q.next = 1.4 + Math.random(); q.slap = 1; if (fx) for (const m of [-1, 1]) bow(e, fx, m, .8); }
    q.low += ((e.def.trade && e.hp < e.mhp * .45 ? 1 : 0) - q.low) * Math.min(1, dt / 3);        // a ship on fire lies down by the stern; it comes up again when it is repaired
    if (fx && e.sp > 1) spray(q, e, dt, fx, fast);
  }
  const c = e.def.trade && e.sp < .3 ? .33 : 1, s = (p, k) => Math.sin(t * 6.283 / p + q.ph * k), low = ease(clamp(q.low, 0, 1));
  g.position.set(e.x, e.y + c * R[5] * s(R[8], 1.3) + (fast ? .18 * q.v : 0) - low * .25, e.z);
  g.rotation.set(R[2] * q.v + (fast ? -.07 * q.push + .045 * q.slap : 0) + c * R[4] * s(R[7], 1) - low * .045, e.h, clamp(q.w * R[0], -R[1], R[1]) + c * R[3] * s(R[6], .7) + low * .06 * (e.id & 1 ? 1 : -1));
}
function bow(e, fx, m, s, at = .35, out = 2.5) { const H = hullOf(e), S = Math.sin(e.h), C = Math.cos(e.h), f = H[0] * at, w = H[2] * (at > .7 ? .35 : .95) * m; fx.spray(e.x + S * f + C * w, e.z + C * f - S * w, C * m * out + S * e.sp * .35, -S * m * out + C * e.sp * .35, s, .5, 1.8); }
function spray(q, e, dt, fx, fast) {
  if (e.def.trade || q.v < .55 || (q.f -= dt) > 0) return; q.f = fast ? .12 : .35; for (const m of [-1, 1]) bow(e, fx, m, fast ? .55 : .95, fast ? .35 : .93, fast ? 2.5 : 1.8);
}

/** Fires in a row along the deck of a merchant ship that was hit: one, three, five of them, each with its own thin column. */
const DECK = [0, -.55, .5, -.3, .25];
export function burning(o, e, dt, fx, sim, night, few) {
  const f = e.hp / e.mhp; if (!(f < .62) || !dt) return; const n = f < .32 ? few ? 3 : 5 : f < .45 ? 3 : 1, H = hullOf(e), top = e.k === 'ttanker' ? 1.35 : e.def.len > 14 ? 2.6 : e.def.len > 6 ? 2 : 1.1, T = o.burn ||= DECK.map(() => [Math.random() * .3, Math.random() * .45]), hot = sim.t - e.hitT < 70 || f < .45;
  for (let i = 0; i < n; i++) {
    const k = T[i]; k[0] -= dt; k[1] -= dt; if (k[0] > 0 && k[1] > 0) continue; const small = e.def.len < 8 ? .6 : 1; V.set((i % 2 - .5) * H[2] * .5, top, H[0] * DECK[i]).applyEuler(o.g.rotation).add(o.g.position); if (!i && o.scar) V.set(o.scar[0] * .85, o.scar[1] + .5, o.scar[2]).applyMatrix4(o.g.matrixWorld);          // the first fire burns where it was hit
    if (k[0] <= 0) { k[0] = .28 + Math.random() * .06; if (hot) { fx.fire(V.x, V.y, V.z, (.95 + .35 * (1 - f)) * small); if (night > .3 && !i) fx.path(e.x, e.z, 6, .22 * night); } }
    if (k[1] <= 0) { k[1] = (few ? .4 : .27) + Math.random() * .06; const aft = i === 1; fx.smokePuff(V.x, V.y + .35, V.z, 1.05 * small, aft ? .4 : .88, 2.8, 2.3); }
  }
}
/** A damaged warship or boat trails its smoke from the engines: small puffs close together, so that they stay one plume that begins on the deck; near the end a flame. */
export function smoking(o, e, dt, fx) {
  const f = e.hp / e.mhp; if (!(f < .45) || !dt || (o.smT = (o.smT || 0) - dt) > 0) return; const H = hullOf(e), big = H[0] > 5, s = big ? 1.15 : .62; o.smT = big ? .2 : Math.min(.16, .75 / Math.max(3, e.sp));
  V.set(0, big ? 2.6 : 1.1, H[1] * (big ? .3 : .55)).applyEuler(o.g.rotation).add(o.g.position); const lead = e.sp * .1; fx.smokePuff(V.x + Math.sin(e.h) * lead, V.y, V.z + Math.cos(e.h) * lead, s, .8, big ? 2.4 : 1.15, big ? 2.2 : 1.5);
  o.smN = (o.smN | 0) + 1; if (f < .3 && o.smN % (big ? 2 : 3) === 0) fx.fire(V.x + Math.sin(e.h) * lead, V.y - .1, V.z + Math.cos(e.h) * lead, big ? .9 : .5);
}
/** The gas platform: a clean flame at the tip of the boom while gas flows, a roaring one when the system lets its gas out, none when it stands still. */
export const BOOM = [-7.1, 10.6, 5.9];
export function platform(o, e, dt, fx, sim, night) {
  if ((o.flT = (o.flT || 0) - dt) > 0 || e.built < 1) return; o.flT = .26; const f = e.hp / e.mhp, off = e.off > sim.t || sim.econ?.rigOff, S = Math.sin(e.h || 0), C = Math.cos(e.h || 0), k = o.k || 1, x = e.x + (BOOM[0] * C + BOOM[2] * S) * k, z = e.z + (BOOM[2] * C - BOOM[0] * S) * k, y = e.y + BOOM[1] * k;
  if (!off && f > .32) { const big = f < .6; fx.fire(x, y, z, big ? 1.55 : .8); if (night > .3) fx.path(x, z, big ? 9 : 4.5, (big ? .3 : .16) * night); }
  else if (night > .3 && f < .45) fx.path(e.x, e.z, 8, .25 * night);
  if (f < .62 && (o.smN = (o.smN | 0) + 1) % 2) { const q = (o.smN % 3 - 1) * 2; fx.smokePuff(e.x + q, e.y + 8, e.z + q * .6, 2.2 + (1 - f) * 2.4, .85, 4.4, 3.2); if (f < .45 && sim.t - e.hitT < 70) fx.fire(e.x + q, e.y + 7, e.z + q * .6, 1.3 + (1 - f)); }
}

/** What floats up when a ship dies: crates, drums, plates, a mast and a raft. They fly off the deck, float for half a minute, two of them burn. Two draw calls for all. */
const PART = { crate: [0, .62, .55, .62, 0x745839], plate: [0, 1.5, .07, .95, 0x6d7478], hatch: [0, .85, .1, .85, 0x9aa0a0], mast: [0, .11, .11, 3, 0xb9bdbd], drum: [1, .5, .8, .5, 0x3f6278], raft: [1, 1.5, .34, 1.5, 0xc8602a] };
const LOT = [['plate', 'crate', 'drum'], ['mast', 'crate', 'raft'], ['hatch', 'plate', 'drum']], M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), SC = new THREE.Vector3(), CO = new THREE.Color();
export class Flotsam {
  constructor(scene, world) {
    this.scene = scene; this.y = world.waterY; this.L = []; this.m = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(.5, .5, 1, 8)].map(g => {
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); const m = new THREE.InstancedMesh(g, world.unitMat, 32); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(96), 3); m.count = 0; m.visible = false; m.frustumCulled = false; m.name = 'flotsam'; scene.add(m); return m; });
  }
  /** Three parts leave the deck at p; (S, C) is where the ship points, k how strong the blast was. */
  add(p, S, C, act, k) {
    LOT[act].forEach((id, i) => {
      if (this.L.length > 47) this.L.shift(); const m = (act + i) % 2 ? 1 : -1, out = (2.2 + 2.6 * Math.random()) * k, al = (Math.random() - .5) * 4 * k, r = () => Math.random() * 6.28;
      this.L.push({ p: PART[id], x: p.x, y: p.y + .4, z: p.z, vx: C * m * out + S * al, vz: -S * m * out + C * al, vy: (6 + 3.5 * Math.random()) * k, a: [r(), r(), r()], w: [3 - r(), 2 - r() * .5, 3 - r()], t: 0, wet: 0, T: 24 + 10 * Math.random(), hot: i === 0 && act !== 1 ? 9 + 5 * Math.random() : 0, f: 0 });
    });
  }
  update(dt, t, fx, night = 0) {
    const dim = 1 - .55 * Math.min(1, night), L = this.L, n = [0, 0]; if (!L.length && !this.m[0].visible && !this.m[1].visible) return;
    for (let i = L.length; i--;) {
      const q = L[i]; if (dt) {
        q.t += dt; const fl = this.y + q.p[2] * .18;
        if (!q.wet) { q.vy -= 15 * dt; q.y += q.vy * dt; q.x += q.vx * dt; q.z += q.vz * dt; for (let j = 0; j < 3; j++) q.a[j] += q.w[j] * dt; if (q.y < fl && q.vy < 0) { q.wet = q.t; fx.splash(q.x, q.z, .6); fx.foam(q.x, q.z, .4, 1.5, 3, .6); } }
        else { const k = Math.exp(-1.6 * dt), e = Math.exp(-2.5 * dt); q.vx = .22 + (q.vx - .22) * k; q.vz = .09 + (q.vz - .09) * k; q.vy *= Math.exp(-3 * dt); q.x += q.vx * dt; q.z += q.vz * dt; q.y += q.vy * dt + (fl - (q.t > q.T ? (q.t - q.T) * .5 : 0) - q.y) * Math.min(1, dt * 5); q.a[0] = Math.atan2(Math.sin(q.a[0]), Math.cos(q.a[0])) * e; q.a[2] = Math.atan2(Math.sin(q.a[2]), Math.cos(q.a[2])) * e; q.a[1] += .12 * dt; }
        if (q.t > q.T + 2.4) { L.splice(i, 1); continue; }
        if (q.hot > q.t && (q.f -= dt) < 0) { q.f = .3; fx.fire(q.x, Math.max(q.y, this.y) + .12, q.z, .55); if (q.wet) fx.smokePuff(q.x, q.y + .5, q.z, .5, .85, 1.7, 1.6); }
      }
      const b = q.wet ? .07 : 0, P = q.p, m = this.m[P[0]], j = n[P[0]]; if (j > 31) continue; n[P[0]]++;
      EU.set(q.a[0] + b * Math.sin(t * 2.3 + q.T), q.a[1], q.a[2] + b * Math.sin(t * 1.9 + q.T * 3)); M4.compose(V.set(q.x, q.y + b * .6 * Math.sin(t * 2 + q.T), q.z), QT.setFromEuler(EU), SC.set(P[1], P[2], P[3])); m.setMatrixAt(j, M4); m.setColorAt(j, CO.setHex(P[4]).multiplyScalar(dim));
    }
    this.m.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; if (n[i]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
  }
  dispose() { for (const m of this.m) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); } }
}

/** A warship goes down: it lists, the stern settles, the bow rises and it slides under in twenty seconds. A small boat rolls over in five. */
export function sinking(e) { return { sea: 1, small: hullOf(e)[0] < 5, s: Math.random() < .5 ? -1 : 1, pops: [.3, .7, 2.1], fo: 0, wet: [0, 0], r: null }; }
export function sink(w, dt, fx, waterY, night, parts) {
  const E = w.end, g = w.g, p = g.position, t = w.t, H = hullOf(w.e), r = E.r ||= { x: g.rotation.x, z: g.rotation.z }, d = Math.exp(-.5 * t), S = Math.sin(g.rotation.y), C = Math.cos(g.rotation.y);
  p.x += w.v[0] * d * dt; p.z += w.v[2] * d * dt; const at = (x, y, z) => V.set(x, y, z).applyEuler(g.rotation).add(p);
  if (E.small) {
    g.rotation.z = r.z + E.s * 1.75 * ease(clamp(t / 1.7, 0, 1)); g.rotation.x = r.x - .22 * ease(clamp(t / 3, 0, 1)); p.y = w.y0 + .25 * Math.sin(Math.min(1, t * 2) * 3.14) - .15 * t - .13 * t * t;
    if (E.pops.length > 2) { E.pops.length = 0; fx.scrap(p.x, waterY + .8, p.z, 4, 8); parts?.add(p, S, C, 0, .9); }
    if ((w.f -= dt) < 0 && t < 3.6) { w.f = .15; fx.smokePuff(p.x, waterY + .8, p.z, 1.15, .86, 2.4, 2.4); if (t < 1.6) fx.fire(p.x, waterY + .5, p.z, .9); }
    if ((E.fo -= dt) < 0) { E.fo = .7; fx.foam(p.x, p.z, 1.2, 3, 3.4, .8); } if (t > 3.2 && !E.last) { E.last = 1; fx.steam(p.x, p.z, 1.2); } if (t > 5.2) w.done = true; return;
  }
  while (E.pops.length && t > E.pops[0]) { const i = E.pops.length; E.pops.shift(); at(0, 2, H[0] * [.45, -.5, .1][i - 1]); if (V.y > waterY) { fx.explosion(V.x, V.y, V.z, 1.7, 'ground', 'metal'); parts?.add(V, S, C, 3 - i, 1); } }
  const a = ease(clamp(t / 12, 0, 1)), b = clamp((t - 11) / 9, 0, 1), c = clamp((t - 11) / 11, 0, 1); g.rotation.z = r.z + E.s * (.3 * a + .15 * b); g.rotation.x = r.x - .14 * a - .62 * ease(b); p.y = w.y0 - 1.3 * a - 16.5 * c * c * (.35 + .65 * c);
  // fire at two places of the deck, as long as they are above the water; steam where the sea reaches them
  if ((w.f -= dt) < 0) { w.f = .15; E.n = (E.n | 0) + 1; for (let i = 0; i < 2; i++) { at(i ? .4 : -.5, 2, H[i ? 0 : 1] * (i ? .3 : .42)); const up = V.y > waterY + .15; if (up) { if (t < 19) { if (E.n % 2 === i) fx.fire(V.x, V.y, V.z, 1.35); if (!i) fx.smokePuff(V.x, V.y + .8, V.z, 1.9, .9, 3.2, 2.8); } } else if (!E.wet[i]) { E.wet[i] = 1; fx.steam(V.x, V.z, 2.4); } } if (night > .3 && t < 16 && E.n % 3 === 0) fx.path(p.x, p.z, 7, .26 * night); }
  if ((E.fo -= dt) < 0 && t < 20.5) { E.fo = t > 11 ? .45 : .5; const k = Math.random() * 2 - 1, L = H[0] * (t > 11 ? .45 : .85) * k, o = t > 11 ? 0 : (E.sd = -(E.sd || 1)) * H[2] * .95; fx.foam(p.x + S * L + C * o, p.z + C * L - S * o, 1.3, t > 11 ? 4.6 : 3, 3.2, .8); if (t > 11) for (const m of [-1, 1]) fx.spray(p.x + S * L, p.z + C * L, C * m * 2, -S * m * 2, 1.1, .8, 2.6); }
  if (t > 20.6 && !E.last) { E.last = 1; for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 2.6; fx.foam(p.x + S * u + C * (i % 2 - .5) * 1.5, p.z + C * u - S * (i % 2 - .5) * 1.5, 2, 4.6 + i % 2, 6, .75); fx.steam(p.x + S * u, p.z + C * u, .8); } }
  if (t > 22) w.done = true;
}
