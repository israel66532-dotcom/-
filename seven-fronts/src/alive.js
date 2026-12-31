// Buildings as working machines: what turns, opens, smokes, blinks and runs down. Only a picture: everything is read from the state of the battle
// (queue, power, seconds to the next salvo, time of the last shot), nothing is written into it. The view calls step() once a frame for every building
// it draws, then smoke(), lit() and night().
import { known } from './foe-works.js';
import * as THREE from 'three';
import { noPower, repairs } from './ui-marks.js';
import { SeaLights } from './sealights.js';
import { UNITS } from './data.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = k => (k = clamp(k, 0, 1), k * k * (3 - 2 * k)), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// radar in radians a second: what searches the sky turns fast (real ones up to 30 a minute, that would only flicker from high above), large dishes hardly move
const SPIN = { irondome: 1.9, sling: 1.9, arrow: 1.5, esam: 1.9, airbase: 1.3, hq: .35, tech: .35, ehq: .35, ebunker: .35 };
// red lamps on what stands high, in the model's own units
const TIPS = { power: [[-4.45, 14.6, 1], [-1.55, 14.6, 1]], hq: [[8, 14.6, -6.9]], airbase: [[-13, 16.4, -7.6]], cpower: [[-4.5, 6.6, -3.05], [4.6, 6.6, -3.05]], cport: [[-1.4, 11.4, -3.1], [-1.4, 11.4, 3.3]], cairport: [[-10.4, 9.6, -5.6]] };
// steam of the coast's plants [x, y, z, size]; pale, because dark smoke on a civil place means it was hit
const STEAM = { cpower: [[-4.5, 6.2, -3.05, 1], [-1.5, 6.2, -3.05, 1], [1.5, 6.2, -3.05, 1], [4.6, 6.2, -3.05, 1]], cindustry: [[-3.6, 3.4, 2.9, .8], [-1.9, 3.4, -2.45, .8]] };
const BACK = [40, 55, 70];                                          // seconds after a salvo at which the drones stand on their racks again
const GATE = [2.4, .2, 5.9];                                       // where the hull stands in front of the gate of the vehicle works (models-bext-base.js)

export class Alive {
  constructor(view) { this.v = view; this.fix = new Set(); this.fixT = 0; this.gates = []; }
  /** once a frame, before the buildings */
  begin(dt) { const s = this.v.sim; this.dt = dt; this.t = this.v.time; if ((this.fixT -= dt) <= 0) { this.fixT = .5; this.fix = repairs(s); } this.gates = this.gates.filter(q => s.t - q.t < 2); }
  // a point of the model in the world
  at(e, o, p) { const k = o.k || 1, S = Math.sin(e.h || 0) * k, K = Math.cos(e.h || 0) * k; return [e.x + p[0] * K + p[2] * S, e.y + p[1] * k, e.z - p[0] * S + p[2] * K]; }

  /** One building: power, radar, launchers, gate, crane. */
  step(e, o, dt) {
    const s = this.v.sim, t = this.t, n = o.n, cut = noPower(e, s);
    // a power cut runs through a base house by house, the lamps flicker twice before they go out
    if (o.cut === undefined || t - o.upT > .5) { o.cut = cut; o.cutT = -99; o.pw = cut ? 0 : 1; o.at ??= t; } o.upT = t;   // first seen, or back in the picture: as it is now
    if (o.cut !== cut) { o.cut = cut; o.cutT = t; }
    const wait = (e.id * 7 % 10) * .09, q = t - o.cutT - wait;
    o.lamp = q < 0 ? cut : !cut || q < .41 && !(q < .08 || q > .2 && q < .26);
    if (q > 0) o.pw = clamp(o.pw + (cut ? -dt / 2.5 : dt / 1.5), 0, 1);
    const run = known(e) < 1 ? 0 : o.pw; o.at += dt * run;           // the building's own clock: cranes and fans run down and go on where they stopped
    if (n.radar && run) {
      const spin = SPIN[e.k] || 1.1, y = n.radar.rotation.y;
      // while something comes in, a battery's radar sweeps the sector it comes from
      if (o.aim !== undefined && o.aim !== null) n.radar.rotation.y = y + clamp(turn(y, o.aim - (e.h || 0) + Math.sin(t * 2.2) * 1.05), -dt * 5, dt * 5) * run; else n.radar.rotation.y = y + dt * spin * run;
    }
    if (o.rm.anim && run && o.lod < 2 && this.v.inView(o.g.position, o.rm.radius + 6)) o.rm.anim(n, o.at);
    if (e.def.ad && (o.aimT = (o.aimT || 0) - dt) <= 0) { o.aimT = .4; o.aim = cut || e.built < 1 ? null : this.threat(e); }
    if (e.def.launch) this.loaded(e, o); if (n.door) this.gate(e, o, dt, cut); if (n.bird) n.bird.visible = !(s.t - (e.outT ?? -99) < 8); if (n.jib && e.k === 'cport') this.port(e, o, dt * run);
    if (this.fix.has(e) && known(e) >= 1) this.mend(e, o);
  }
  // direction of the nearest thing in the air that this battery could shoot at
  threat(e) {
    const s = this.v.sim, ad = e.def.ad; let b = null, bd = ad.range * (s.m.reach || 1);
    for (const p of s.proj) if (p.cls && !p.dead && p.team !== e.team && p.danger && ad.cls.includes(p.cls)) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; b = p; } }
    return b ? Math.atan2(b.x - e.x, b.z - e.z) : null;
  }
  /** Where a launcher points: at its shot, then at what comes next; the enemy's turn towards our base a few seconds before their salvo. */
  yaw(e, o) {
    const s = this.v.sim; if (e.def.launch) { const p = s.m.player; return e.next < 12 && !(e.off > s.t) && p ? Math.atan2(p[0] - e.x, p[1] - e.z) : e.th || 0; }
    return o.aim !== undefined && o.aim !== null && !(s.t - (e.fireT ?? -99) < .5) ? o.aim : e.th || 0;
  }
  // what stands on the enemy's launchers: the missile lies on its carrier and is raised before the shot, the drones leave their racks one by one
  loaded(e, o) {
    const n = o.n, f = this.v.sim.t - (e.fireT ?? -1e9);
    if (n.boom) { n.boom.visible = f > 40; n.boom.rotation.x = Math.PI / 2 * (1 - soft((14 - (e.next ?? 99)) / 8)); }
    if (n.d0) { const y = this.yaw(e, o) - (e.h || 0); o.ry = (o.ry ?? 0) + turn(o.ry ?? 0, y) * Math.min(1, this.dt * 2); }     // the racks are turned towards our base
    for (let i = 0; i < 3; i++) if (n['d' + i]) { n['d' + i].visible = f < i * 1.6 || f > BACK[i]; n['d' + i].rotation.y = n['r' + i].rotation.y = o.ry; }
  }
  // the vehicle works: shut while nothing is ordered; at work the gate is open and a hull stands in it under the welders; the finished vehicle drives off from that place
  gate(e, o, dt, cut) {
    const n = o.n, s = this.v.sim, busy = e.built >= 1 && !!e.q?.length, out = s.t - (e.outT ?? -99);
    if (e.outU !== undefined && o.outT !== e.outT) { if (o.outT !== undefined || out < .5) { o.load = 0; if (out < .5) this.gates.push({ e, o, u: e.outU, t: s.t }); } o.outT = e.outT; }
    const load = busy && out > 3.4, L = o.load = clamp((o.load || 0) + (load ? dt / 2.2 : -dt / 1.2), 0, 1), open = busy || out < 4 || L > 0;
    o.door = clamp((o.door || 0) + (open ? dt / 1.1 : -dt / 1.7), 0, 1); n.door.scale.y = 1 - .86 * soft(o.door);
    this.hull(e, o, L);
    if (busy && L > .95 && !cut) this.arc(e, o, () => [GATE[0] + (Math.random() - .5) * 2.1, 1.1 + Math.random() * .7, GATE[2] + (Math.random() - .5) * 2.8]);
  }
  // the very vehicle that is being built, in the size it will have: red-brown primer first, then its own paint, last the colour of the side
  hull(e, o, L) {
    const v = this.v, q = e.q?.[0], d = q && UNITS[q.k]; if (d && d.kind === 'veh' && !d.swarm && o.jobK !== q.k) { o.jobK = q.k; const rm = v.rmodel(d.model, e.pal), h = v.spawn(rm), g = new THREE.Group(); g.add(h.g); o.job = { g, rm, body: h, n: h.n, lod: 1 }; }
    const J = o.job; if (!J || L < .02 || o.door < .6) return; if (q && q.k !== o.jobK) return;
    const p = this.at(e, o, [GATE[0], GATE[1], GATE[2] - 4.6 * (1 - soft(L))]), k = J.k = q ? clamp(1 - q.t / (q.T || q.t0 || d.t || 20), 0, 1) : J.k ?? 1, a = soft((k - .35) / .45), P = J.rm.paint, c = this.col ||= new THREE.Color();
    J.g.position.set(...p); J.g.rotation.y = e.h || 0; J.g.scale.setScalar(v.grow(J.g.position)); c.setRGB(.8 + .2 * a, .5 + .5 * a, .4 + .6 * a).multiply(J.rm.tint); v.draw(J, c, P ? { ...P, k: P.k * soft((k - .72) / .22) } : P);
  }
  /** A vehicle fresh from the works is drawn on its way from the gate to where the battle has it. */
  roll(e, g, dt) {
    for (const q of this.gates) if (q.u === e.id) {
      const f = (this.v.sim.t - q.t) / 1.8; if (f >= 1) return; const p = this.at(q.e, q.o, GATE); q.dx ??= p[0] - e.x; q.dz ??= p[2] - e.z; if (Math.hypot(q.dx, q.dz) > 12) return;
      const k = 1 - soft(f); g.position.x += q.dx * k; g.position.z += q.dz * k; g.position.y = Math.max(g.position.y, q.e.y + .2 * (q.o.k || 1) * (k > .3 ? 1 : k / .3)); g.quaternion.premultiply((this.quat ||= new THREE.Quaternion()).setFromAxisAngle(UP, turn(e.h, q.e.h || 0) * k));      // it turns on its way
     
      if ((q.d = (q.d || 0) - dt) <= 0) { q.d = .2; this.v.fx.dust(g.position.x, g.position.y, g.position.z - 2.4, 1.3); }
    }
  }
  /** The motor of what a site on the map has fired: flame and smoke for the first seconds. P: where it is drawn. */
  motor(p, P) {
    const c = p.cls, T = c === 'ballistic' ? 3.4 : c === 'rocket' ? 1.1 : c === 'drone' ? 2 : 0; if (!(p.t < T) || !this.dt) return;
    const vx = p.rise ? p.lx || 0 : p.vx || 0, vz = p.rise ? p.lz || 0 : p.vz || 0, vy = p.vy || 0, L = Math.hypot(vx, vy, vz) || 1, up = c === 'drone' || !(vx || vy || vz), dx = up && c === 'drone' ? Math.sin(p.h) * .97 : vx / L, dy = up ? (c === 'drone' ? .25 : 1) : vy / L, dz = up && c === 'drone' ? Math.cos(p.h) * .97 : vz / L;
    const [s, l, gap] = c === 'ballistic' ? [2.6, 3.4, 1.1] : c === 'rocket' ? [1.1, 1, 1.1] : [.8, 1.4, .7], k = 1 - p.t / T, x = P.x - dx * l, y = P.y - dy * l, z = P.z - dz * l; if (y < (p.y0 ?? 0) - 3) return;
    this.v.fx.burn?.(x, y, z, dx, dy, dz, s, k, this.dt); const q = p.wk ||= [x, y, z]; let d = Math.hypot(x - q[0], y - q[1], z - q[2]), n = 0;
    while (d >= gap && n++ < 14) { const f = gap / d; for (let i = 0; i < 3; i++) q[i] += ([x, y, z][i] - q[i]) * f; d -= gap; this.v.fx.tail?.(q[0], q[1], q[2], s * (c === 'drone' ? 1.3 : 1), k); }
  }
  // an arc burns for a second, then a pause
  arc(e, o, at) {
    const t = this.t; if (t > (o.arcE || 0)) { o.arcS = t + .3 + Math.random() * .9; o.arcE = o.arcS + .5 + Math.random() * .9; o.arcP = this.at(e, o, at()); }
    if (t > o.arcS && t > (o.arcN || 0)) { o.arcN = t + .09; this.v.fx.weld?.(...o.arcP); }
  }
  // repair: blue-white sparks on the roof, at the same places that smoke
  mend(e, o) { const P = this.v.roofOf(o.rm); this.arc(e, o, () => { const q = P[Math.random() * P.length | 0]; return [q[0] + Math.random() - .5, q[1] + .3, q[2] + Math.random() - .5]; }); }
  // harbour crane: takes a container from the ship and swings it over the quay, only while a ship is being unloaded
  port(e, o, dt) {
    const s = this.v.sim, E = s.econ, on = !!E && !e.shut && !E.shelter(e) && E.ships.some(q => q.state === 'dock' && q.lane.site.e === e), n = o.n;
    if (on || (o.swing || 0) % 14 > .2) o.swing = (o.swing || 0) + dt;                       // the last swing is finished, then it waits over the ship
    // down to the ship, up, over the quay, down, let go, back
    const c = (o.swing || 0) % 14, k = c < 3 ? 0 : c < 7 ? soft((c - 3) / 4) : c < 9.4 ? 1 : 1 - soft((c - 9.4) / 4), y = c < 1.2 ? 4.2 * (1 - soft(c / 1.2)) : c < 1.5 ? 0 : c < 3.2 ? 4.2 * soft((c - 1.5) / 1.7) : c < 6.6 ? 4.2 : c < 8 ? 4.2 * (1 - soft((c - 6.6) / 1.4)) : c < 8.3 ? 0 : 4.2 * soft((c - 8.3) / 1.1);
    const Y = n.rope.position.y - 9.6, h = Y + y; n.jib.rotation.y = n.box.rotation.y = n.rope.rotation.y = n.hook.rotation.y = k * 1.02; n.box.position.y = n.hook.position.y = h; n.rope.scale.y = 9.6 - y - 1.7; n.box.visible = c > 1.3 && c < 8.15;
  }

  /** Lamps and windows on? */
  lit(e) { const o = this.v.obs.get(e.id); return o && o.lamp !== undefined && this.t - o.upT < .5 ? o.lamp : !noPower(e, this.v.sim); }
  /** Stacks smoke when there is work: thin while a works waits, thick with an order, nothing without power or on a closed site. */
  smoke(e, o) {
    const s = this.v.sim, V = o.rm.vents || STEAM[e.k]; if (!V || o.cut || e.shut) return;
    o.mk ??= (s.makes?.(e) || []).length > 0; const civ = e.def.econ, idle = o.mk && !civ && !e.q?.length, busy = o.mk && !civ && !idle, q = V[(Math.random() * V.length) | 0], p = this.at(e, o, q);
    if (Math.random() < (idle ? .1 : busy ? .55 : civ ? .3 : .45)) this.v.fx.smokePuff(p[0], p[1], p[2], (idle ? .4 : busy ? .82 : .7) * q[3], civ ? .1 : idle ? .15 : e.k === 'power' && s.lowPower ? .45 : .3, 2.2, 1.6);
  }
  /** A new stage of a building site: dust round the whole place. */
  dust(e) { const [w, d] = e.def.s; for (let i = 0; i < 7; i++) { const a = i * .9 + e.id; this.v.fx.dust(e.x + Math.sin(a) * w * .45, e.y + .2, e.z + Math.cos(a) * d * .45, 2); } }

  /** At night: slow red lamps on masts, stacks and cranes, the white-white-green light of the air base, blue points round its pads. One draw call. */
  night(k) { (this.red ||= new LandLights(this.v.scene)).show(this, k); }
  dispose() { this.red?.dispose(); }
}

class LandLights extends SeaLights {
  show(A, k) {
    this.o.visible = k > .02; if (!this.o.visible) return; const v = A.v, t = A.t, { p, c } = this; let n = 0;
    const put = (e, o, x, y, z, r, g, b) => { if (n >= p.length / 3) return; const q = A.at(e, o, [x, y, z]), i = n++ * 3; p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; c[i] = r * k; c[i + 1] = g * k; c[i + 2] = b * k; };
    for (const e of v.sim.ents) {
      if (!e.isB || e.dead || e.team || e.def.sea) continue; const o = v.obs.get(e.id); if (!o) continue;
      const on = (t + e.id * .37) % 2 < 1;                                                   // thirty times a minute, not all together
      if (e.built < 1) { const j = o.site?.rm.nodes.find(q => q.name === 'jib'); if (j && on) put(e, o, j.pos[0], j.pos[1] + 1.6, j.pos[2], 2.4, .2, .12); continue; }
      if (!A.lit(e) || e.shut) continue; const T = TIPS[e.k]; if (!T) continue;
      if (e.k === 'airbase') { const q = t % 6, w = q < .2 || q > .35 && q < .55, g = q > 3 && q < 3.3; if (w || g) for (let i = 0; i < 2; i++) put(e, o, T[0][0], T[0][1], T[0][2], w ? 2.4 : .2, 2.4, w ? 2.4 : .7); for (const x of [-12, -4, 4, 12]) for (const a of [-1, 1]) for (const b of [-1, 1]) put(e, o, x + a * 3.4, .5, 4 + b * 3.6, .12, .3, 1.1); continue; }
      if (on) for (const q of T) put(e, o, q[0], q[1], q[2], 2.4, .2, .12);
    }
    this.g.setDrawRange(0, n); this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}
