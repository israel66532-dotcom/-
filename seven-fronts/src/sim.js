// Game rules. No three.js in here: visuals go through this.fx / this.snd / events, so it also runs headless in node.
import { mouth, leave, trace } from './flight.js';
import { places, pace, there, coast, roomy, aside, steer } from './march.js';
import { hull, meet, OUT } from './hull.js';
import { CREW, onHull, UNITS, BLDS, VS, UPGRADES, POWERS, RANKS, DIFF } from './data.js';
import { Nav, CELL } from './nav.js';
import { cityPlans, cityZones, homeKind, houseTargets, inZone, zoneGap } from './cities.js';
import { Econ, Alerts } from './econ.js';
import { Op } from './op.js';
import { borders } from './borders.js';
import { Fence } from './fence.js';
import { Losses, INCOME } from './losses.js';
import { Sea } from './sea.js';
import * as FLY from './flight.js'; import { Tactics } from './tactics.js'; import { Charges } from './charges.js'; import { transport, fly, ARRIVE } from './transport.js';
import { sightOf, notice } from './sight.js'; import { FoeWorks } from './foe-works.js';

const TAU = Math.PI * 2, hyp = Math.hypot;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angd = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const turn = (a, b, m) => { const d = angd(a, b); return Math.abs(d) <= m ? b : a + Math.sign(d) * m; };
const HC = 10;   // hash cell
const LIFT = 2.6, copter = u => u.kind === 'heli' && !u.def.swarm;      // seconds from the ground to its height; a real helicopter, not a swarm of drones
const nullFx = new Proxy({}, { get: (_, k) => k === 'trail' ? () => ({ add() {}, end() {} }) : () => 0 });
const LAUNCH_CRUISE = { cls: 'cruise', n: 1, dmg: 420, splash: 5, speed: 24, scatter: 1, model: 'tomahawk', look: 'he', boom: 5.2 };

// every field an entity may get later, so that all of them have the same shape (much faster to read)
const CAPTURE = new Set(['ehq', 'ecamp', 'eworkshop', 'erocket', 'edrone', 'eballistic']);
const MARCH = new Set(['boat', 'grad', 'bomber', 'carbomb', 'moto']);      // never guards of a site
const AHEAD = Array.from({ length: 8 }, () => ({ o: null, x: 0, z: 0, O: null, on: false }));
const TR = { k: 1, side: 0 };      // the answer of traffic(), one for all: nothing is made anew a hundred times a frame
const BLANK = Object.fromEntries('rope fv lift fly b2 hitBy blast wait by byL byT gvT dead th burst bt bTgt ammo rl gap built q prog jets rally front city turned fw fd o path pi sp tgt stuck lay load ht aps jobs home res arr want pend dest sub wq rp was pd pc px pz rz drop chute tries near0 skip acqT oa oc jt mt bt2 idleT src dep fireT next spot rep call raid aim2 wrk shut city2 st base pad arm am loit bank bgap jt0 lt dw y0 ctl hid sus hot mark look eye job lift left gt gtT guard post duty lame told flee way wd tgtE blow extra sb leg wt cv fT pace room nrT nrFor nrD nrS up run ln tb pv br wall fin gs gT vy upT pitch bk sqT gw clT esc esT'.split(' ').map(k => [k, undefined]));

export class Sim {
  constructor({ mission, diff = 'normal', world, fx = nullFx, snd = () => {}, on = () => {}, seed = 1 }) {
    if (mission.by?.[diff]) mission = { ...mission, ...mission.by[diff] };   // map values of one level only
    Object.assign(this, { m: mission, world, fx, snd, on, D: { ...DIFF[diff], ...mission.lv?.[diff] }, diff });
    this.rs = seed * 7919 + mission.seed; this.size = mission.size || 240; this.nav = new Nav(world.land, world.sea, this.size); const N = this.nav.N; this.HN = Math.ceil(this.size / HC);
    this.t = 0; this.id = 1; this.ents = []; this.byId = new Map(); this.proj = []; this.flys = []; this.scans = []; this.aims = []; this.zones = []; this.jobs = [];
    this.hash = Array.from({ length: this.HN * this.HN }, () => []); this.uhash = this.hash.map(() => []); this.pathQ = [];
    this.money = Math.round(mission.money * this.D.money); this.pwUse = 0; this.pwGen = 0; this.lowPower = false; const B = borders(mission); this.fence = B && new Fence(B, this.nav);   // null on maps without a border
    this.up = {}; this.xp = 0; this.rank = 1; this.pcd = {}; this.heat = 0; this.fogT = 0; this.goalT = 0;
    this.vis = new Uint8Array(N * N); this.seen = new Uint8Array(N * N);
    this.stats = { kills: 0, lost: 0, inter: 0, leaked: 0, civ: 0, earned: 0, built: 0, crushed: 0 };
    this.lvl = mission.lvl ?? mission.n; this.ai = { pts: 300, wave: 0, next: mission.wave[0] * this.D.wave, bar: 0 }; this.ended = null; this.danger = 0;
    this.truce = mission.truce || (this.D.truce && !mission.survive ? { t: this.D.truce, share: .55 } : null); this.setup();
  }
  rnd() { let t = this.rs += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  pick(a) { return a[this.rnd() * a.length | 0]; }
  H(x, z) { return this.world.heightAt(clamp(x, 0, this.size), clamp(z, 0, this.size)); }
  see(x, z) { return this.vis[this.nav.cell(x, z)] === 2; }
  // do we know of him? A hidden sniper is noticed from close by, by scouts (def.spy) from further away, and for a while after each shot
  sees(e) { return this.see(e.x, e.z) && !(e.team === 1 && e.def.stealth && !(e.knT > this.t)); }
  hide(u) {
    if (this.t - (u.fireT ?? -9) < 2.5) { u.knT = this.t + 1; return; } if (u.hdT > this.t) return; u.hdT = this.t + .4;
    let k = false; this.near(u.x, u.z, 14, (e, d) => { if (e.team === 0 && !e.isB && d < (e.def.spy || 9)) k = true; }); if (k || this.scans.some(q => hyp(q.x - u.x, q.z - u.z) < q.r)) u.knT = this.t + 3;
  }
  later(dt, f) { this.jobs.push({ t: this.t + dt, f }); }

  // ---------- setup ----------
  setup() {
    const m = this.m, [px, pz] = m.player; this.loss = new Losses(this); if (m.op) return void new Op(this);
    this.nav.batch = true; const hq = this.addB('hq', px, pz, 0); this.hq = hq; if (this.D.hq && !m.grand) hq.hp = hq.mhp = Math.round(hq.mhp * this.D.hq);
    for (const [x, z] of m.piles) this.addB('pile', x, z, 2).amount = m.pile || 14000;
    this.econ = m.econ ? new Econ(this) : null; this.alert = new Alerts(this); this.alerts = this.alert.list;
    this.sea = m.naval ? new Sea(this) : null;  this.tac = new Tactics(this);
    if (m.cities) cityPlans(m).forEach((c, i) => { for (const l of c.lots) this.addT(l.k, l.x, l.z, l.rot, 0).city = i; });
    let hi = 0;
    // houses stay off the reserved airfields (m.fields, 34x24 each): slide outwards round the town until clear
    const onField = (x, z) => (m.fields || []).some(f => Math.abs(x - f[0]) < 21 && Math.abs(z - f[1]) < 16);
    const house = (k, x, z, a, r, team) => { for (let j = 0; j < 24; j++) { const b = a + Math.ceil(j / 2) * (j % 2 ? .3 : -.3), hx = x + Math.cos(b) * r, hz = z + Math.sin(b) * r; if (!onField(hx, hz)) return this.addB(k, hx, hz, team, 1, true); } };
    for (const [x, z, n] of m.towns) for (let i = 0; i < n; i++) { const a = i / n * TAU + x, r = 11 + (i % 2) * 3; house(homeKind(m, x, z, i), x, z, a, r, 0); }
    for (const [x, z, n] of m.vill) for (let i = 0; i < n; i++) { const a = i / n * TAU + z, r = 9 + (i % 2) * 3; house('vill' + hi++ % 3, x, z, a, r, 2); }
    // the second row outside the ring road. The town as a whole does not get harder to hurt: its homes share the strength of the first row
    if (!m.grand) { const T = houseTargets(m); for (const [x, z, v, cx, cz, row] of T) if (row) this.addB(v ? 'vill' + hi++ % 3 : homeKind(m, cx, cz, hi++), x, z, v ? 2 : 0, 1, true); const n = T.filter(h => !h[2]), q = n.length && n.filter(h => !h[5]).length / n.length; for (const e of this.ents) if (e.def.civ && e.team === 0) e.hp = e.mhp = Math.round(e.mhp * q); }
    // the home front: closed to ground units of both sides and to army buildings
    this.zones = cityZones(m); if (m.airport) { const [a, b, c, d] = m.airport; this.zones = [...this.zones, { n: 'שדה התעופה', air: 1, poly: [[a, c], [b, c], [b, d], [a, d]] }]; } for (const q of this.zones) { const X = q.poly.map(p => p[0]), Z = q.poly.map(p => p[1]); this.nav.forbid(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), (x, z) => !!inZone([q], x, z)); q.poly.forEach((p, i) => { const b = q.poly[(i + 1) % q.poly.length], n = Math.ceil(hyp(b[0] - p[0], b[1] - p[1]) / .4) || 1; for (let k = 0; k < n; k++) { const x = p[0] + (b[0] - p[0]) * k / n, z = p[1] + (b[1] - p[1]) * k / n; this.nav.forbid(x, z, x, z, () => true); } }); }
    this.townMax = this.ents.filter(e => e.def.civ).reduce((s, e) => s + e.mhp, 0); this.town = 1; this.homes = this.ents.filter(e => e.def.civ).length;
    for (const f of m.foes) {
      this.side = f.f || null; const b = this.addB(f.k, f.x, f.z, 1), l = b.def.launch; if (f.f === 'cells') b.name = b.id % 2 ? 'מחסן אמל"ח' : 'מעבדת מטענים';   // side: the front that new enemies belong to
      if (l) b.next = this.nextFire(b, l);
      if (b.def.e) b.hp = b.mhp = Math.round(b.def.hp * (m.bhp || (m.grand ? 4 : 1.85 + this.lvl * .1)) * (this.diff === 'easy' ? .85 : 1));
      const guard = { ehq: ['militant', 'kornet', 'militant', 'technical'], ebunker: ['kornet', 'militant', 'technical', 'militant'], erocket: ['militant'], eballistic: ['militant', 'technical'], eworkshop: ['militant'], esam: ['militant'], edrone: ['militant'] }[f.k] || [];
      if (f.f === 'cells') guard.push('militant', 'rpg'); else for (let i = 0; i < (m.guard || Math.min(8, 3 + this.lvl)); i++) if (!f.k.startsWith('etower')) { const L = Object.keys(m.mixBy?.[f.f] || m.mix).filter(k => !MARCH.has(k)); guard.push(L[(i * 3 + b.id) % L.length]); }
      guard.forEach((k, i) => { let a = i * 1.7 + 1; const r = b.def.r + 4; for (let j = 0; j < 12 && zoneGap(this.zones, f.x + Math.cos(a) * r, f.z + Math.sin(a) * r) < 8; j++) a += .5; const u = this.addU(k, f.x + Math.cos(a) * r, f.z + Math.sin(a) * r, 1); u.home = [u.x, u.z]; });
    }
    this.side = null;
    this.nav.batch = false; this.nav.recost(0, 0, this.nav.N - 1, this.nav.N - 1);
    const st = (k, dx, dz) => this.addU(k, px + dx, pz + dz, 0);
    st('d9', -15, 6); st('d9', -15, 12); st('rifle', 8, 16); st('rifle', 13, 15); st('rifle', 18, 14); st('merkava', 15, 6); if (this.lvl > 1) st('spike', 13, 20); if (this.lvl > 2) st('merkava', 20.5, 5); if (this.lvl > 3) st('namer', 26, 4);
    for (const [k, x, z] of m.start || []) BLDS[k] ? this.addB(k, x, z, 0, 1, true) : this.addU(k, x, z, 0);
    for (const [x, z] of m.ships || []) this.addU('saar', x, z, 0);
    this.chg = new Charges(this); this.works = new FoeWorks(this); this.fog(); this.goals();
  }
  addE(def, x, z, team) {
    const e = { id: this.id++, def, k: def.k, team, x, z, y: this.H(x, z), h: 0, hp: def.hp, mhp: def.hp, ar: def.ar, r: def.r, isB: !!def.isB, kind: def.kind || 'bld', cd: this.rnd(), born: this.t, off: 0, vet: 0, exp: 0, acq: this.rnd() * .4, pal: team === 1 ? this.side || this.m.pal : team === 2 || def.civ || def.econ || def.trade ? 'civ' : def.pal || 'il', hitT: -99, ...BLANK }; if (team === 1 && this.side) e.front = this.side;
    if (def.w) { e.th = 0; e.burst = 0; e.bt = 0; }
    const ad = def.ad; if (ad) { e.ammo = ad.cap; e.rl = 0; e.gap = 0; }
    this.ents.push(e); this.byId.set(e.id, e); return e;
  }
  snap(k, x, z) { const [w, d] = BLDS[k].s, f = (v, s) => clamp(Math.round((v - s / 2) / CELL) * CELL + s / 2, s / 2 + 2, this.size - s / 2 - 2); return [f(x, w), f(z, d)]; }
  addB(k, x, z, team, built = 1, fit = false) {
    [x, z] = this.snap(k, x, z); const def = BLDS[k];
    if (fit) for (let r = 0; r < 14 && !this.fits(k, x, z); r++) { const a = r * 2.4, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, s = this.snap(k, X, Z); if (this.fits(k, ...s)) { [x, z] = s; break; } }
    const e = this.addE(def, x, z, team); e.built = built; if (built < 1) e.hp = def.hp * .1;
    e.q = []; e.prog = 0; if (def.civ || def.neutral) e.h = Math.floor(this.rnd() * 4) * Math.PI / 2; else if (team === 1 && !def.w) e.h = 0;
    if (def.pads) e.jets = [null, null, null, null];
    if (team === 0 && def.prod) e.rally = null;
    this.nav.block(x, z, def.s[0], def.s[1], true); this.world.clearDecor?.(x, z, def.r + 2.5, e); if (def.pads) FLY.lane(this.world, e); this.on('add', e); return e;
  }
  // a building of a city or of the economy: stands exactly at x, z, turned by h
  addT(k, x, z, h, team) {
    const def = BLDS[k], [w, d] = def.s, c = Math.abs(Math.cos(h)), s = Math.abs(Math.sin(h)), e = this.addE(def, x, z, team); e.built = 1; e.q = []; e.prog = 0; e.h = h; e.turned = 1; e.fw = w * c + d * s; e.fd = w * s + d * c; if (def.sea) e.y = this.world.waterY; if (def.prod) e.rally = null;
    this.nav.blockTurned(x, z, w, d, h, true); this.world.clearDecor?.(x, z, def.r + 2.5, e); this.on('add', e); return e;
  }
  // point of a building's outline nearest to x, z
  edge(b, x, z) { const [w, d] = b.def.s; if (!b.turned) return [clamp(x, b.x - w / 2, b.x + w / 2), clamp(z, b.z - d / 2, b.z + d / 2)]; const c = Math.cos(b.h), s = Math.sin(b.h), X = x - b.x, Z = z - b.z, u = clamp(X * c - Z * s, -w / 2, w / 2), v = clamp(X * s + Z * c, -d / 2, d / 2); return [b.x + u * c + v * s, b.z - u * s + v * c]; }
  addU(k, x, z, team) {
    const def = UNITS[k], lay = def.sea ? 'sea' : 'land', air = def.alt; if (!air) { const p = this.nav.near(x, z, lay); if (p) [x, z] = this.nav.free(x, z, lay) ? [x, z] : p; }
    const e = this.addE(def, x, z, team); e.o = 'idle'; e.path = null; e.pi = 0; e.sp = 0; e.tgt = null; e.stuck = 0; e.lay = lay; e.y = air ? this.H(x, z) + air : lay === 'sea' ? this.world.waterY : this.H(x, z);
    if (def.role === 'truck') { e.o = 'harvest'; e.load = 0; e.ht = 0; }
    if (def.aps) e.aps = 0; if (def.role === 'builder') e.jobs = [];
    this.on('add', e); return e;
  }

  // ---------- queries ----------
  // two grids over the map: everything, and movable units only (crowding looks at those alone)
  rehash() { const HN = this.HN, h = this.hash, u = this.uhash; for (let i = 0; i < h.length; i++) { h[i].length = 0; u[i].length = 0; } for (const e of this.ents) if (!e.dead) { const i = clamp(e.z / HC | 0, 0, HN - 1) * HN + clamp(e.x / HC | 0, 0, HN - 1); h[i].push(e); if (!e.isB) u[i].push(e); } }
  near(x, z, r, f, hash = this.hash) {
    const HN = this.HN, R = r + (hash === this.uhash ? 3 : 12), a0 = clamp((x - R) / HC | 0, 0, HN - 1), a1 = clamp((x + R) / HC | 0, 0, HN - 1), b0 = clamp((z - R) / HC | 0, 0, HN - 1), b1 = clamp((z + R) / HC | 0, 0, HN - 1);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const c = hash[b * HN + a]; for (let i = 0; i < c.length; i++) { const e = c[i]; if (e.dead) continue; const d = hyp(e.x - x, e.z - z) - (e.isB ? e.r * .8 : e.r * .5); if (d <= r) f(e, d); } }
  }
  mine(k) { return this.ents.filter(e => e.team === 0 && !e.dead && e.k === k && (!e.isB || e.built >= 1)); }
  has(k) { return !k || this.ents.some(e => e.team === 0 && !e.dead && e.k === k && e.built >= 1); }
  aim(e) { return e.isP ? e.y : e.y + (e.isB ? 2.2 : e.def.alt ? 0 : e.kind === 'inf' ? .8 : 1.1); }
  hostile(a, b) { return b.team !== a.team && b.team !== 2; }
  canHit(w, t) { const air = t.isP || t.ar === 'air' && !(t.kind === 'jet' && t.st !== 'out' && t.st !== 'rtb'); return air ? !!w.air : !!w.gnd; }

  // ---------- orders ----------
  /** Ships stay with a merchant ship or beside a platform (src/sea.js). */
  escort(us, t) { return this.sea?.canGuard(us, t) ? this.sea.guard(us, t) : []; }
  slots(us, x, z) {
    const n = us.length; if (n === 1) return [[x, z]];
    let ax = 0, az = 0, rm = 0, lm = 0; for (const u of us) { ax += u.x / n; az += u.z / n; rm = Math.max(rm, u.r); if (u.kind === 'veh') { const h = hull(u.def); lm = Math.max(lm, h.nose + h.b + .5); } }
    const dir = Math.atan2(x - ax, z - az), s = rm * 2 + 1.1, S = Math.max(s, lm), cols = Math.ceil(Math.sqrt(n * (lm ? 2 : 1.6))), out = [];      // vehicles one behind the other: as far apart as they are long, gun included
    for (let i = 0; i < n; i++) { const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), lx = (i % cols - (inRow - 1) / 2) * s, lz = -(row - (Math.ceil(n / cols) - 1) / 2) * S; out.push([x + Math.cos(dir) * lx + Math.sin(dir) * lz, z - Math.sin(dir) * lx + Math.cos(dir) * lz]); }
    return out;
  }
  zoneAt(x, z) { return this.zones.length ? inZone(this.zones, x, z) : null; }
  // the place just outside a zone that is nearest to x, z (a little off the edge, so that a group has room)
  outside(x, z, gap = 0) { if (!this.zoneAt(x, z)) return [x, z]; const p = this.nav.near(x, z); if (!p) return [x, z]; const d = hyp(p[0] - x, p[1] - z) || 1, X = p[0] + (p[0] - x) / d * gap, Z = p[1] + (p[1] - z) / d * gap; return this.nav.free(X, Z) ? [X, Z] : p; }
  move(us, x, z, o = 'move', add = false) {
    us = us.filter(u => !u.dead && !u.isB && !u.def.trade); if (!us.length) return; this.sea?.free(us);
    if (us.some(u => !u.def.alt && u.lay === 'land')) [x, z] = this.outside(x, z, Math.min(8, Math.sqrt(us.length) * 1.6)); const s = places(us, this.slots(us, x, z), x, z), room = Math.max(9, 3 * Math.sqrt(us.length)); pace(us, o);
    const took = []; us.forEach((u, i) => { u.room = room; let p = [clamp(s[i][0], 2, this.size - 2), clamp(s[i][1], 2, this.size - 2)]; if (this.fence && !u.def.alt && u.lay === 'land') p = this.beside(x, z, p); if (u.kind === 'veh' && u.lay === 'land') { p = roomy(this, p, took); took.push(p); } if (add && u.o !== 'idle' && u.o !== 'hold') (u.wq ||= []).push([o, ...p]); else { u.wq = null; this.go(u, p[0], p[1], o); } });
  }
  // a place of a formation: on the same side of the fence as the point of the order, and not in the lane of a gate
  beside(x, z, p) { const F = this.fence; let q = F.same(x, z, ...p) || [x, z]; const g = F.gateAt(...q, 2); if (!g) return q; const s = F.at(x, z) ? -1 : 1, k = 11 + Math.abs((q[0] - g.x) * g.nx + (q[1] - g.z) * g.nz) * .5; return F.same(x, z, q[0] + g.nx * s * k, q[1] + g.nz * s * k) || q; }
  go(u, x, z, o) {
    u.back = null; u.auto = 0;
    if (u.jobs) u.jobs.length = 0;
    if (!u.def.alt && u.lay === 'land') [x, z] = this.outside(x, z); u.o = o; u.tgt = null; u.dest = [x, z]; u.sub = null; u.stuck = 0;
    if (u.kind === 'jet') { if (u.st === 'park' && u.arm > 0) { u.o = 'idle'; return; } u.st = u.st === 'park' ? 'out' : 'out'; u.loit = 24; return; }
    if (u.def.alt) { u.path = [[x, z]]; u.pi = 0; return; }
    this.ask(u, x, z);
  }
  ask(u, x, z) { u.want = [x, z]; if (!u.pend) { u.pend = true; this.pathQ.push(u); } }
  attack(us, t, add) { this.sea?.free(us); for (const u of us) { if (u.dead || u.isB || u.def.trade || !(u.def.w || u.def.suicide)) continue; if (u.def.w && u.def.w.type !== 'bomb' && !this.canHit(u.def.w, t)) continue; if (u.jobs) u.jobs.length = 0; u.wq = null; u.back = null; u.auto = 0; u.o = 'attack'; u.tgt = t; u.path = null; u.rp = 0; u.stuck = 0; if (u.kind === 'jet' && !(u.st === 'park' && u.arm > 0)) u.st = 'out'; } }
  stop(us, hold) { this.sea?.free(us); for (const u of us) if (!u.isB && !u.dead && !u.def.trade) { u.o = hold ? 'hold' : 'idle'; u.back = null; u.auto = 0; u.path = null; u.tgt = null; u.wq = null; u.want = null; if (u.jobs) u.jobs.length = 0; if (u.kind === 'jet' && u.st === 'out') u.st = 'rtb'; } }
  harvest(us) { for (const u of us) if (u.def.role === 'truck') { u.o = 'harvest'; u.path = null; u.src = null; } }
  assist(us, b) { if (this.selfHeals(b)) { this.on('msg', 'מתקנים כאן צוותים אזרחיים, לא דחפור צבאי', 'bad', b); return; } for (const u of us) if (u.jobs) { u.o = 'build'; u.jobs = [b]; u.path = null; u.want = null; } }

  // ---------- capturing an enemy site ----------
  // infantry only; weapons, bunkers and tunnel shafts cannot be taken, they are destroyed
  // engineers (def.sapper) take a site twice as fast, fill a tunnel shaft in ten seconds and lay charges at whatever cannot be taken
  canCapture(us, b) { return !!b && b.isB && b.team === 1 && !b.dead && b.built >= 1 && us.some(u => u.kind === 'inf' && !u.dead && u.team === 0 && this.enters(u, b)); }
  enters(u, b) { return CAPTURE.has(b.k) || !!u.def.sapper; }
  capture(us, b) { if (!this.canCapture(us, b)) return 'אי אפשר להשתלט על המקום הזה'; const in_ = u => u.kind === 'inf' && u.team === 0 && this.enters(u, b), men = us.filter(in_), rest = us.filter(u => !in_(u)); if (rest.length) { const a = Math.atan2(rest[0].x - b.x, rest[0].z - b.z), d = b.r + 9; this.move(rest, b.x + Math.sin(a) * d, b.z + Math.cos(a) * d, 'amove'); } for (const u of men) { u.wq = null; u.back = null; u.auto = 0; u.o = 'capture'; u.goal = b; u.tgt = null; u.path = null; u.want = null; u.tries = 0; u.near0 = undefined; } }
  capturing(u, dt) {
    const b = u.goal; if (!b || b.dead || b.team !== 1) { u.o = 'idle'; u.goal = null; u.path = null; return; }
    const [ex, ez] = this.edge(b, u.x, u.z), d = hyp(ex - u.x, ez - u.z);
    if (d > 4.5) { if (!u.path && !u.pend) { if (u.near0 !== undefined && d > u.near0 - 1.5) { if (++u.tries > 3) { u.o = 'idle'; u.goal = null; return; } } else { u.near0 = d; u.tries = 0; } const a = Math.atan2(u.x - ex, u.z - ez); this.ask(u, ex + Math.sin(a) * 2, ez + Math.cos(a) * 2); } this.follow(u, dt); return; }
    u.path = null; u.sp = 0; if (u.tgt) this.engage(u, u.tgt, dt); else u.h = turn(u.h, Math.atan2(b.x - u.x, b.z - u.z), 4 * dt);
    const c = b.cap ||= { team: 0, k: 0, n: 0, t: 0 }; if (c.t !== this.t) { c.t = this.t; c.n = 0; } if (++c.n > 3) return;   // up to three squads help each other
    if (!CAPTURE.has(b.k)) return this.sap(u, b, c, dt);
    c.k += dt / (b.k === 'ehq' ? 26 : 13) * [1, .6, .4][c.n - 1] * (u.def.sapper ? 2 : 1); if (c.k >= 1) this.taken(b);
  }
  // engineers at work: a shaft is filled and gone, a position or bunker gets one charge after the other
  sap(u, b, c, dt) {
    c.k += dt / (b.k === 'tunnel' ? 10 : 8) * [1, .6, .4][c.n - 1]; if (this.rnd() < dt * 3) this.fx.dust(b.x + (this.rnd() - .5) * b.def.s[0], b.y, b.z + (this.rnd() - .5) * b.def.s[1], 1.4);
    if (c.k < 1) return; c.k = 0; if (b.k === 'tunnel') { this.on('msg', 'פיר המנהרה נסתם', 'good', b); this.kill(b, u); return; }
    const [x, z] = this.edge(b, u.x, u.z); this.fx.explosion(x, this.H(x, z) + .5, z, 3.2, 'ground', 'concrete', 'he'); this.snd('explosion_m', x, z); this.dmg(b, 420 * this.mult(u), 'bomb', u);
  }
  // engineers standing beside a damaged building of the army mend it slowly (a bulldozer does it more than twice as fast)
  mend(u) {
    u.mt = this.t + 1; let b = null, bd = 9; this.near(u.x, u.z, 9 + 8, e => { if (e.team === 0 && e.isB && !e.def.civ && !e.def.econ && e.built >= 1 && e.hp < e.mhp) { const [x, z] = this.edge(e, u.x, u.z), d = hyp(x - u.x, z - u.z); if (d < bd) { bd = d; b = e; } } }); if (!b) return;
    const k = Math.min(b.mhp - b.hp, b.mhp * .018), c = k / b.mhp * (b.def.cost || 0) * .3; if (this.money < c) return; this.money -= c; b.hp += k; if (this.rnd() < .5) this.fx.dust(b.x + (this.rnd() - .5) * b.def.s[0], b.y, b.z + (this.rnd() - .5) * b.def.s[1], 1.2);
  }
  taken(b) {
    const cash = Math.round((b.def.val || 500) * .5 / 50) * 50; b.sold = true; this.remove(b); this.on('gone', b); const e = this.addB(b.k, b.x, b.z, 0); e.hp = Math.max(e.mhp * .25, Math.min(e.mhp, e.mhp * b.hp / b.mhp)); e.took = 1;
    this.money += cash; this.stats.earned += cash; this.stats.taken = (this.stats.taken || 0) + 1; if (b.def.launch) this.gift = (this.gift || 0) + 1; this.fogT = 0; this.on('taken', e, cash); this.on('msg', 'האתר בידינו: ' + b.def.n + ', שלל בשווי ' + cash + (b.def.launch ? '. נתוני השיגור העניקו גיחת תקיפה נוספת' : b.def.heal === 'inf' ? '. לוחמים מחלימים לידו' : b.def.heal ? '. כלים מתוקנים לידו' : ''), 'good', e); this.snd('ready', e.x, e.z);
  }
  // ---------- building & production ----------
  fits(k, x, z) { const [w, d] = BLDS[k].s, L = this.nav.land; for (let b = z - d / 2 + 1; b < z + d / 2; b += CELL) for (let a = x - w / 2 + 1; a < x + w / 2; a += CELL) if (a < 2 || b < 2 || a > this.size - 2 || b > this.size - 2 || !L[this.nav.cell(a, b)]) return false; return true; }
  canPlace(k, x, z) {
    const [w, d] = BLDS[k].s; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const q = this.zoneAt(x + a * w / 2, z + b * d / 2); if (q) return q.air ? 'שדה תעופה אזרחי: אין בנייה צבאית' : 'אזור מגורים: אין בנייה צבאית'; }
    const no = this.fence?.hits(x, z, w, d); if (no) return no === 'gate' ? 'המעבר בשער חייב להישאר פתוח' : 'אין בנייה על גדר הגבול'; if (!this.fits(k, x, z)) return 'שטח חסום או תלול';
    let lo = 1e9, hi = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const h = this.H(x + a * w / 2, z + b * d / 2); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 2.6) return 'השטח תלול מדי';
    if (!this.seen[this.nav.cell(x, z)]) return 'השטח עוד לא נחשף';
    let ok = false; for (const e of this.ents) if (!e.dead && e.isB && e.team === 0 && !e.def.sea && hyp(e.x - x, e.z - z) < 40 + e.r) ok = true;
    if (!ok) return 'רחוק מדי מהבסיס';
    for (const e of this.ents) if (e.def.pile && hyp(e.x - x, e.z - z) < 6 + BLDS[k].r) return 'קרוב מדי למחסן אספקה';
    if (this.shutsIn(x, z, w, d)) return 'הבנייה כאן תחסום את הדרך';
    return null;
  }
  // would a building here shut in units, the way out of a building, a depot, or cut the land in two?
  shutsIn(x, z, w, d) {
    const cut = this.nav.cutOff(x, z, w, d, [this.hq.x, this.hq.z + 13]); if (!cut.length) return false; if (cut.some(c => c.length > 60)) return true;
    const S = new Set(cut.flat()), N = this.nav; for (const e of this.ents) { if (e.dead || e.def.alt) continue; if (!e.isB) { if (e.lay === 'land' && S.has(N.cell(e.x, e.z))) return true; } else if (e.def.prod || e.def.pile) { const p = e.def.pile ? N.near(e.x, e.z) : this.exitOf(e); if (p && S.has(N.cell(p[0], p[1]))) return true; } }
    return false;
  }
  locked(k) { const d = BLDS[k] || UNITS[k]; if (this.m.ban.includes(k)) return 'לא זמין בזירה הזו'; if (d.sea && !this.m.ships && !this.m.lanes && !(k === 'patrol' && this.m.naval)) return 'אין ים בזירה הזו'; if (d.req && !this.has(d.req)) return 'דורש: ' + BLDS[d.req].n; return null; }
  place(k, x, z) {
    [x, z] = this.snap(k, x, z); const err = this.locked(k) || this.canPlace(k, x, z); if (err) return err;
    if (this.money < BLDS[k].cost) return 'אין מספיק תקציב';
    const ds = this.ents.filter(e => !e.dead && e.jobs && e.team === 0); if (!ds.length) return 'אין דחפור D9 פנוי. ייצר אחד במפקדה';
    this.money -= BLDS[k].cost; const b = this.addB(k, x, z, 0, 0);
    const open = u => u.jobs.filter(j => j.built < 1).length; ds.sort((p, q) => open(p) * 60 + hyp(p.x - x, p.z - z) - (open(q) * 60 + hyp(q.x - x, q.z - z)));   // repairs wait for new sites
    const u = ds[0], n = open(u); u.jobs = [...u.jobs.filter(j => j.built < 1), b, ...u.jobs.filter(j => j.built >= 1)]; u.o = 'build'; if (!n) { u.path = null; u.want = null; u.tries = 0; u.near0 = undefined; }
    this.snd('place', x, z); return null;
  }
  // units this building can produce here
  makes(b) { return b.team || !b.isB ? [] : Object.keys(UNITS).filter(k => { const d = UNITS[k]; return !d.e && !d.trade && (d.sea && this.m.lanes ? b.k === 'cport' : k === 'patrol' && this.m.naval ? b.k === 'hq' : d.from === b.k && (!d.sea || this.m.ships)); }); }
  enqueue(b, k) {
    const up = UPGRADES[k], d = up || UNITS[k]; if (!d || b.dead || b.built < 1) return 'לא זמין';
    if (up && (this.up[k] || this.ents.some(e => e.q?.some(q => q.k === k)))) return 'כבר נחקר';
    if (!up) { const l = this.locked(k); if (l) return l; }
    if (b.q.length >= 9) return 'התור מלא';
    if (d.kind === 'jet' && this.padsFree(b) < 1) return 'כל עמדות החניה תפוסות';
    if (this.money < d.cost) return 'אין מספיק תקציב';
    this.money -= d.cost; b.q.push({ k, t: d.t, T: d.t }); return null;
  }
  cancel(b, i) { const q = b.q[i]; if (!q) return; b.q.splice(i, 1); this.money += (UPGRADES[q.k] || UNITS[q.k]).cost; }
  // stands of an airbase that are neither taken nor promised to a jet in the works
  padsFree(b) { return b.def.pads.length - b.jets.filter(j => j && !j.dead).length - b.q.filter(q => UNITS[q.k]?.kind === 'jet').length; }
  // a site that is not finished gives back what has not been built yet, a finished building half its price; whatever is in its queue is paid back
  sell(b) {
    if (b.team || !b.isB || b.dead || b.def.civ || b.def.econ || b.took) return; if (b.jets?.some(j => j && !j.dead && j.st === 'park')) { const no = 'מטוסים חונים בבסיס: אי אפשר למכור אותו עכשיו'; this.on('msg', no, 'bad', b); return no; }
    while (b.q.length) this.cancel(b, 0); this.money += Math.round(b.def.cost * (b.built < 1 ? 1 - b.built : .5 * (b.hp / b.mhp))); b.sold = true; this.remove(b); this.on('sold', b); this.snd('cash', b.x, b.z); }
  exitOf(b) { const s = b.def.s; return this.nav.near(b.x, b.z + s[1] / 2 + 2.5) || [b.x, b.z]; }
  finish(b, q) {
    if (UPGRADES[q.k]) { this.up[q.k] = true; this.on('msg', 'שדרוג הושלם: ' + UPGRADES[q.k].n, 'good', b); this.snd('ready'); return; }
    const d = UNITS[q.k]; let u;
    if (d.kind === 'jet') { const i = b.jets.findIndex(j => !j || j.dead); if (i < 0) { this.money += d.cost; this.on('msg', 'אין עמדת חניה פנויה, התקציב הוחזר: ' + d.n, 'bad', b); return; } const p = b.def.pads[i]; u = this.addU(q.k, b.x + p[0], b.z + p[1], 0); b.jets[i] = u; u.base = b; u.pad = i; u.st = 'park'; u.arm = 0; u.am = d.w.n; u.y = this.H(b.x, b.z) + .3; }
    else if (d.sea && this.econ) { const p = this.econ.berth(b); u = this.addU(q.k, p[0], p[1], 0); u.h = p[2]; const r = b.rally; if (r) this.go(u, r[0], r[1], 'amove'); }
    else if (d.sea) { const s = this.m.naval?.home || this.pick(this.m.ships); u = this.addU(q.k, s[0] + 4, s[1] + this.rnd() * 6, 0); }
    else { const e = this.exitOf(b); u = this.addU(q.k, ...e, 0); if (copter(u)) { u.lift = LIFT; u.y = Math.max(this.H(u.x, u.z), this.world.waterY) + .05; } const r = b.rally; if (r) { if (r.pile && d.role === 'truck') u.src = r.pile; else if (d.role !== 'truck') this.go(u, r[0], r[1], 'amove'); } else if (d.role !== 'truck') this.go(u, e[0] + (this.rnd() - .5) * 10, e[1] + 5 + this.rnd() * 4, 'move'); }
    b.outT = this.t; b.outU = u.id; this.stats.built++; this.on('ready', u); this.snd('ready', b.x, b.z, .7);
  }

  // ---------- combat ----------
  mult(e) { return (1 + e.vet * .13) * (e.team === 0 ? (this.up.ammo ? 1.25 : 1) : this.D.dmg); }
  dmg(t, amt, vs, src) {
    if (t.dead || t.def?.pile) return;
    if (t.isP) { t.hp -= amt * VS[vs].air; if (t.hp <= 0) this.popThreat(t, false); return; }
    let a = amt * VS[vs][t.ar === 'air' && t.kind === 'jet' && t.st === 'park' ? 'light' : t.ar];
    if (t.team === 0 && this.up.armor) a *= .8; if (t.team === 0 && this.econ && (t.def.civ || t.def.econ)) a *= this.econ.soft(t); if (t.def.hard && vs !== 'bomb') a *= t.def.hard; if (t.vet) a *= 1 - t.vet * .06;
    if (a <= 0) return; if (t.def.econ || t.def.trade) { (this.econ || this.sea).hit(t, a, src); return; } t.hp -= a; if (src && t.kind === 'inf') t.hitBy = src; if (src && t.kind === 'veh' && a > t.mhp * .04 && t.hp > 0) { const L = hyp(t.x - src.x, t.z - src.z) || 1; t.blow = [(t.x - src.x) / L, (t.z - src.z) / L, this.t, vs === 'ap']; } if (t.team === 0 && t.isB) { if (!this.econ) this.loss?.home(t, a, src); else if (t.def.civ) this.econ.homeHit(t, a); } const first = this.t - t.hitT > 12; t.hitT = this.t; this.heat = Math.min(1, this.heat + (t.team === 1 ? .012 : .02));
    if (t.team === 0 && first) this.on('hit', t);
    if (t.team === 0 && src && src.team === 1 && !src.dead) this.answer(t, src);
    if (t.team === 1 && src && !src.dead && !t.isB && t.def.w && src.team === 0) this.rouse(t, src);
    if (t.hp <= 0) this.kill(t, src);
  }
  // enemy units that are hit, also from far beyond their own range, go for whoever shot, together with those near them; a column on its way goes on to its goal afterwards.
  // This is the one reason for them to come through a gate by themselves: what they only see beyond the fence they leave alone
  rouse(t, src) {
    if (src.def.alt || this.t - (t.rz ?? -9) < 3) return; t.rz = this.t;
    this.near(t.x, t.z, 26, u => {
      if (u.team !== 1 || u.isB || u.dead || !u.def.w || u.def.alt || u.kind === 'ship' || u.o !== 'idle' && u.o !== 'hold' && !(u.o === 'amove' && !u.tgt) || u !== t && this.t - (u.rz ?? -9) < 3 || !this.canHit(u.def.w, src)) return;
      const d = this.dist(u, src); if (d <= u.def.w.range || d > 105 || u.def.w.min && d < u.def.w.min || this.fence && this.fence.detour(u.x, u.z, src.x, src.z) > 130) return;
      const on = u.o === 'amove' && u.dest ? [['amove', ...u.dest], ...(u.wq || [])] : null; u.rz = this.t; this.go(u, src.x, src.z, 'amove'); u.wq = on;
    });
  }
  // on the two sides of the fence, and far from any gate: nobody runs after the other of his own accord
  apart(a, b) { return !!this.fence && this.fence.detour(a.x, a.z, b.x, b.z) > 22; }
  // whoever hits us shows himself for a few seconds, and soldiers and vehicles that stand idle nearby go for him, not far, and come back afterwards
  answer(t, src) {
    if (!src.def.launch && this.t - (src.shown ?? -9) > 1.2) { src.shown = this.t; this.scans.push({ x: src.x, z: src.z, r: src.r + 5, until: this.t + 5 }); this.fogT = 0; }
    if (src.def.alt || this.t - (t.rz ?? -9) < 2) return; t.rz = this.t;
    this.near(t.x, t.z, 14, u => {
      if (u.team || u.isB || u.dead || u.o !== 'idle' || u.tgt || u.def.alt || u.kind === 'ship' || !u.def.w || u.def.stealth || !this.canHit(u.def.w, src)) return;
      const d = this.dist(u, src); if (d <= u.def.w.range || d > u.def.w.range + 26 || u.def.w.min || this.apart(u, src)) return;
      u.back ||= [u.x, u.z]; u.o = 'attack'; u.tgt = src; u.path = null; u.rp = 0; u.stuck = 0; u.auto = 1;
    });
  }
  splash(x, z, r, amt, vs, team, src) { const hit = []; this.near(x, z, r, (e, d) => { if (e.def.alt && !(e.kind === 'jet' && e.st === 'park')) return; if (e.team !== team || e.team === 2) hit.push([e, d]); }); for (const [e, d] of hit) if (e.team !== team) { if (e.kind === 'inf') e.blast = [x, z, this.t]; this.dmg(e, amt * (1 - .6 * Math.max(0, d) / r), vs, src); } }
  // a vehicle that drives over an enemy soldier kills him. Own soldiers and civilians are never run over. Soldiers without an order step aside a little
  crush(u) {
    if (u.kind !== 'veh' || u.sp < 1.2 || u.team > 1) return; const fx = Math.sin(u.h), fz = Math.cos(u.h); let hit = null;
    this.near(u.x, u.z, 7.5, t => {
      if (t.kind !== 'inf' || t.dead || t.team > 1 || t.team === u.team || t.drop > 0) return; const dx = t.x - u.x, dz = t.z - u.z, f = dx * fx + dz * fz, s = dx * fz - dz * fx;
      if (Math.abs(f) < u.r && Math.abs(s) < u.r * .6 + .3) { (hit ||= []).push(t); return; }
      if (f > 0 && f < 7 && Math.abs(s) < u.r + .8 && (t.team === 1 || (t.o === 'idle' || t.o === 'amove') && !t.path)) { const k = (s < 0 ? -1 : 1) * 1.5 * this.dt, x = t.x + fz * k, z = t.z - fx * k; if (this.layerOk(t, x, z)) { t.x = x; t.z = z; } }
    }, this.uhash);
    if (hit) for (const t of hit) { this.stats.crushed += u.team === 0; this.on('crush', t, u); this.kill(t, u, true); }
  }
  kill(t, src, over) {
    if (t.dead) return; this.remove(t); const big = t.isB ? 5 + t.r * .7 : t.kind === 'inf' || t.def.suicide && !t.def.alt ? 0 : t.kind === 'ship' ? t.r < 3 ? 3.2 : 6 : t.def.bang ?? 3.6;
    if (this.see(t.x, t.z) || t.team === 0) { if (t.k === 'tunnel') this.fx.shaft?.(t.x, t.y, t.z); else if (big) { this.fx.explosion(t.x, t.y + (t.def.alt ? 0 : 1), t.z, big, t.def.alt ? 'air' : 'ground', t.isB ? 'concrete' : 'metal', t.def.cook ? 'ammo' : t.isB && t.k !== 'power' && t.k !== 'cpower' ? 'house' : 'fuel'); if (t.def.cook) this.fx.cookoff?.(t.x, t.y, t.z, t.r, t.def.cook); this.fx.debris(t.x, t.y + 1, t.z, t.isB ? 26 : 9, t.isB ? 0x8a8478 : 0x3a3a32, t.isB ? 11 : 9); } else { this.fx.dust(t.x, t.y, t.z, t.kind === 'veh' ? 3 : 1.4); if (t.kind === 'veh') this.fx.smokePuff(t.x, t.y + 1, t.z, 2, .5, 3, 1.5); } this.snd(over || t.kind === 'veh' && !big ? 'crush' : t.isB ? 'collapse' : big ? 'explosion_m' : 'explosion_s', t.x, t.z, big ? 1 : over ? .8 : .25); }
    this.on('die', t, src); this.op?.killed(t, src);
    if (t.team === 1) { this.stats.kills++; this.gain(t.def.val || t.def.cost); if (src && src.team === 0 && !src.isB && src.vet !== undefined) { src.exp += t.def.cost || t.def.val; const v = Math.min(3, Math.floor(Math.sqrt(src.exp / Math.max(300, src.def.cost)) * .9)); if (v > src.vet) { src.vet = v; src.hp = Math.min(src.mhp, src.hp + src.mhp * .3); this.on('vet', src); } } }
    else if (t.team === 0) { if (!t.def.civ) this.stats.lost++; else this.stats.civ++; if (t.def.civ) { const c = Math.min(250, Math.max(0, Math.floor(this.money))); this.money -= c; this.on('msg', c ? `בית נהרס. פינוי ושיקום: ‎-${c}` : 'בית נהרס', 'bad', t); } else if (t.isB) this.on('msg', 'איבדנו מבנה: ' + t.def.n, 'bad', t); }
    else if (t.def.neutral) { this.stats.civ++; if (src?.team === 0) { this.money = Math.max(0, this.money - 1000); for (const k of ['tlam', 'abrams', 'b2']) this.pcd[k] = Math.max(this.pcd[k] || 0, this.t) + 90; this.on('msg', 'הרסת בית אזרחי: קנס 1,000, והסיוע האמריקאי מתעכב', 'bad', t); } }
  }
  gain(v) { if (this.op) return; this.xp += v * (this.m.xp || 1); while (this.rank < 5 && this.xp >= RANKS[this.rank + 1]) { this.rank++; this.on('rank', this.rank); } }
  remove(t) { t.dead = true; this.byId.delete(t.id); if (t.isB) { if (t.turned) this.nav.blockTurned(t.x, t.z, t.def.s[0], t.def.s[1], t.h, false); else this.nav.block(t.x, t.z, t.def.s[0], t.def.s[1], false); } if (t.jets) for (const j of t.jets) if (j && !j.dead && j.st === 'park') this.kill(j); }

  acquire(e, w, extra = 0) {
    if (e.hid) return null; let best = null, bs = 0; const R = w.range + extra, team = e.team;
    this.near(e.x, e.z, R, (t, d) => {
      if (t.team === team || t.team === 2 || !this.canHit(w, t) || w.min && d < w.min) return;
      if (team === 0 ? !this.sees(t) : t.hid || (t.def.stealth && d > R * t.def.stealth) || (t.kind === 'jet' && t.st !== 'out' && t.st !== 'rtb' && w.air && !w.gnd)) return;
      if (team === 0 && t.isB && (t.cap && this.t - t.cap.t < 3 || e.o === 'capture')) return;   // nobody shoots at a site our men are entering
      if (t.def.civ || (t.def.econ || t.def.trade) && !(e.kind === 'ship' && t === this.sea?.now?.e && t.hp >= t.mhp * .32)) return; let s = VS[w.vs][t.ar] * (t.isB ? t.def.w ? .8 : t.def.civ ? .12 : .3 : t.def.suicide && !t.def.alt ? 3 : e.def.raider && t.def.role === 'truck' ? 5 : t.def.w || t.def.ad ? 1.4 : .8) / (12 + d); if (e.tgt === t) s *= 1.25;
      if (s > bs) { bs = s; best = t; }
    });
    if (w.air && w.gnd) for (const p of this.proj) if ((p.cls === 'drone' || p.low && e.kind === 'ship') && p.team !== team && !p.dead) { const d = hyp(p.x - e.x, p.z - e.z); if (d < R && 1.1 / (10 + d) > bs) { bs = 1.1 / (10 + d); best = p; } }
    return best;
  }
  okTgt(e, t) { return t && !t.dead && !(t.hid && e.team === 1) && this.canHit(e.def.w, t) && (t.isP || this.hostile(e, t)) && (e.team === 1 || t.isP || t.isB && this.seen[this.nav.cell(t.x, t.z)] || this.sees(t)); }
  dist(e, t) { return hyp(t.x - e.x, t.z - e.z) - (t.isB ? t.r * .8 : (t.r || 1) * .5); }
  // returns true if the target is within reach
  engage(e, t, dt, w = e.def.w) {
    if (e.def.w2 && t.ar === 'inf') w = e.def.w2;      // a second weapon, against men only: the gun under the nose of a helicopter
    const d = this.dist(e, t), a = Math.atan2(t.x - e.x, t.z - e.z); if (d > w.range || w.min && d < w.min) return false;
    const rate = (e.isB ? 3.2 : e.kind === 'inf' || e.def.swarm ? 8 : 2.6) * dt;
    const tur = e.isB || ['veh', 'ship'].includes(e.kind) && e.k !== 'x';
    if (tur) e.th = turn(e.th, a, rate); else { if (e.sp < .5 || e.kind !== 'inf') e.h = turn(e.h, a, e.kind === 'heli' ? 3 * dt : e.kind === 'uav' ? 0 : rate); e.th = a; }
    if (w.setup && this.t - (e.mvT ?? -9) < w.setup) return true;      // not in position yet
    const face = tur ? Math.abs(angd(e.th, a)) < .09 : e.kind === 'uav' || Math.abs(angd(e.h, a)) < .35;
    if (face && e.cd <= 0 && !e.burst) { e.burst = w.burst || 1; e.bt = 0; e.cd = w.cd * (.92 + this.rnd() * .16); e.bTgt = t; if (e.def.w2) e.b2 = w === e.def.w2; }
    return true;
  }
  gun(e, dt) {
    const w = e.b2 && e.def.w2 || e.def.w; if (!w || w.type === 'bomb') return; if (e.cd > 0) e.cd -= dt;
    if (e.burst > 0 && (e.bt -= dt) <= 0) { const t = e.bTgt; if (!t || t.dead) { e.burst = 0; if (w.burst > 5 && w.type === 'bullet') e.cd = Math.min(e.cd, .25); return; } if (w.burst > 5 && e.kind === 'inf' && e.sp > .5 && e.path) { e.burst = 0; return; }      // a long burst: the rest of it is saved for the next target, and nobody fires it while he runs
      e.burst--; e.bt = w.bgap || .09; this.shoot(e, w, t); }
  }
  shoot(e, w, t) {
    const tur = e.isB || e.kind === 'veh' || e.kind === 'ship', a = tur ? e.th : Math.atan2(t.x - e.x, t.z - e.z), L = e.kind === 'inf' ? .9 : e.isB ? 2 : e.kind === 'ship' ? 6 : e.def.alt ? 1 : 3.2;
    const mx = e.x + Math.sin(a) * L, mz = e.z + Math.cos(a) * L, my = e.y + (e.isB ? 3.4 : e.def.alt ? -.4 : e.kind === 'inf' ? 1.05 : 1.75), ty = this.aim(t), m = this.mult(e), vis = this.see(e.x, e.z) || this.see(t.x, t.z);
    // guns ordered to fire together: flash, smoke and thunder follow one another by a tenth of a second or two, never all at once. The shell itself is on its way (nothing in the rules waits)
    const late = w.type === 'shell' && !w.tube && vis && (!w.arty || e.def.mzp) ? this.stagger(e, hyp(t.x - e.x, t.z - e.z) / w.speed) : 0;
    if (!late && (w.type !== 'bullet' || e.burst === (w.burst || 1) - 1)) this.snd(w.snd, e.x, e.z, vis ? 1 : .4); this.heat = Math.min(1, this.heat + .004);
    if (!late) e.fireT = this.t; if (e.def.raider) this.away(e, t);
    // where the flash is drawn: the end of the barrel of the enlarged models (def.mz: [forward, up, side], measured from the model). The shot itself still starts at mx/mz, so ranges and hits stay as they were
    const mz0 = w.mz || e.def.mz, F = mz0 ? mz0[0] : Math.min(Math.max(L, hyp(t.x - e.x, t.z - e.z) - 1), e.kind === 'inf' ? 1.35 : e.kind === 'veh' ? w.arty ? 7.6 : w.type === 'shell' ? 6.2 : 3.4 : L), fy = mz0 ? e.y + mz0[1] : my + (e.kind === 'inf' ? .45 : e.kind === 'veh' ? .35 : 0), o = mz0?.[2] ? mz0[2] * ((e.pod = !e.pod) ? 1 : -1) : 0, pv = e.def.pv || e.def.gun || 0, fx = e.x + Math.sin(e.h) * pv + Math.sin(a) * (F - pv) + Math.cos(a) * o, fz = e.z + Math.cos(e.h) * pv + Math.cos(a) * (F - pv) - Math.sin(a) * o; /* pv: so far in front of the middle of the vehicle the gun turns */ // a third number: pods left and right, in turn
    if (w.type === 'bullet') {
      const hit = this.rnd() < (t.isP ? .4 : t.ar === 'air' ? .6 : .85), j = hit ? .5 : 2.4, bx = t.x + (this.rnd() - .5) * j, bz = t.z + (this.rnd() - .5) * j;
      if (vis && w.strafe) {      // the gun of a helicopter: a string of rounds that walks along the ground through the target. A picture only, hit or miss was decided above
        const n = w.burst, i = n - 1 - e.burst, k = (i / (n - 1) - .55) * w.strafe, q = Math.sin(e.id * 7.3 + i * 12.9) * .7, X = t.x + Math.sin(a) * k + Math.cos(a) * q, Z = t.z + Math.cos(a) * k - Math.sin(a) * q, Y = Math.max(this.H(X, Z), this.world.waterY);
        this.fx.tracer(fx, fy, fz, X, Y, Z, e.team === 1 ? 0x9dffa0 : 0xffc070, true); this.fx.chain?.(fx, fy, fz, a, i, X, Y, Z, e.fv);
      } else if (vis) {
        // a squad fires from all its men: each round leaves another one's rifle, and a second man joins in (only a picture, the hit stays one)
        const col = e.team === 1 ? 0x9dffa0 : 0xffc070, long = w.burst > 5, first = e.burst === (w.burst || 1) - 1, g = e.kind === 'inf' ? this.fx.from?.(e, (e.gun = ((e.gun || 0) + (long ? first ? 1 : 0 : 1)) % 6), a) : null, k = w.one ? 1.4 : 1, back = this.rnd() < .5;
        if (g) {      // the view knows where the men stand: the shot leaves the barrel of one of them, a second one joins in unless it is a burst or a single aimed round
          const X = (hit ? bx : bx + Math.sin(a) * ((bx + bz) * 7 % 1 - .3) * 2.6), Z = (hit ? bz : bz + Math.cos(a) * ((bx + bz) * 7 % 1 - .3) * 2.6), low = !hit && t.kind !== 'ship' && !t.def?.alt && !t.isP, Y = low ? this.H(X, Z) + .1 : ty;
          for (let i = 0; i < (long || w.one || g.of < 2 ? 1 : 2); i++) { const q = i ? this.fx.from(e, e.gun + 1, a) : g, o = i ? 1.1 : 0, U = X + Math.cos(a) * o, V = Z - Math.sin(a) * o; this.fx.tracer(q.x, q.y, q.z, U, Y, V, col, !!w.one); w.look && t.ar !== 'air' ? this.fx.explosion(bx, hit && t.ar !== 'inf' ? ty : this.H(bx, bz) + .1, bz, w.boom, 'ground', !hit || t.ar === 'inf' ? undefined : t.isB ? 'concrete' : 'metal', w.look) : this.fx.muzzle(q.x, q.y, q.z, Math.atan2(U - q.x, V - q.z), w.one ? 1.05 : long ? 1.05 : .82); q.m.kick = w.one ? .07 : long ? .022 : .035; if (!i && (long || w.one)) this.fx.under(q.x, q.y, q.z, a, first, k); }
          if (back || low) !hit && t.kind === 'ship' ? this.fx.impact(bx, this.world.waterY, bz, 'water', .6) : this.fx.impact(X, Y, Z, t.ar === 'inf' || !hit ? 'dirt' : 'metal');
        } else { const men = e.kind === 'inf' ? 2 : 1; for (let i = 0; i < men; i++) { e.gun = ((e.gun || 0) + 1) % 3; const q = men > 1 ? (e.gun - 1) * 1.25 : 0, X = fx + Math.cos(a) * q, Z = fz - Math.sin(a) * q, k = i ? 1.6 : 0; this.fx.tracer(X, fy, Z, bx + Math.cos(a) * (q * .5 + k), ty, bz - Math.sin(a) * (q * .5 + k), col, !!w.heavy); this.fx.muzzle(X, fy, Z, a, w.heavy ? 1.1 : .55); } if (back) !hit && t.kind === 'ship' ? this.fx.impact(bx, this.world.waterY, bz, 'water', .6) : this.fx.impact(bx, ty, bz, t.ar === 'inf' || !hit ? 'dirt' : 'metal'); } }
      if (vis && e.def.twin) {      // four barrels: a second line beside the first; in the sky every other shell ends in a dark puff (pictures only)
        const q = (e.gun & 1 ? 1 : -1) * .26, X = Math.sin(a), Z = Math.cos(a); this.fx.tracer(fx + Z * q + X * 2, fy, fz - X * q + Z * 2, bx + Z * q * 2, ty, bz - X * q * 2, 0x9dffa0, true); if (t.ar === 'air' && !t.isP && e.gun & 1) this.fx.flak(bx + Z * q * 9, ty + q * 5, bz - X * q * 9);
      }
      if (hit) { if (w.slow && t.kind === 'inf') { t.slT = this.t + 1.5; t.slK = 1 - w.slow; } this.dmg(t, w.dmg * m, w.vs, e); } return;
    }
    const g = e.kind === 'inf' ? this.fx.from?.(e, e.gun = ((e.gun || 0) + 1) % 6, a) : null;
    if (vis && copter(e)) this.fx.hellfire(fx, fy, fz, a, e.fv?.[0], e.fv?.[1]); else if (vis && e.def.tubes) this.fx.ripple(fx, fy, fz, a, ...e.def.tubes); else if (vis && !late) { if (w.type === 'drone') this.fx.dust(g ? g.x : fx, this.H(e.x, e.z), g ? g.z : fz, 1.2); else if (w.tube) this.fx.mortar(g ? g.x : fx, g ? g.y : e.y + 1.9, g ? g.z : fz, a); else if (g && g.kind) this.fx.backblast(g, a, g.kind); else if (w.type !== 'sam') this.fx.muzzle(fx, fy, fz, a, w.type === 'shell' ? w.arty ? 3.4 : 2.6 : 1.2, e.def.mzp, w.cal); if (g) g.m.kick = w.tube ? -.16 : w.type === 'drone' ? 0 : .08; }
    const p = { team: e.team, pal: e.pal, src: e, x: mx, y: my, z: mz, dmg: w.dmg * m, vs: w.vs, splash: w.splash || 0, model: w.model || null, look: w.look, boom: w.boom, t: 0 }; if (g) { p.off = [g.x - mx, g.y - my, g.z - mz]; p.lit = g.kind === 'spike' ? .18 : g.kind === 'rpg' ? .13 : 0; }      // only for the picture: off, from the barrel over to the way the rules know; lit, when the motor of the missile lights and its trail begins
    if (w.type === 'drone') {      // no goal for the air defence and no alarm: it is shot at by whoever is near, or jammed
      Object.assign(p, { type: 'homing', tgt: t, sp: w.speed, vx: Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: 9, cls: 'drone', isP: true, r: 1, ar: 'air', def: {}, locks: 0, slip: true, hp: w.hp, danger: false, long: 1, tr: this.fx.trail('drone', e.team) }); this.proj.push(p); return; }
    if (w.type === 'missile' || w.type === 'sam') { p.type = 'homing'; p.tgt = t; p.sp = w.speed; const up = w.type === 'sam' ? .9 : .25; p.vx = Math.sin(a) * p.sp * .6; p.vz = Math.cos(a) * p.sp * .6; p.vy = p.sp * up; p.tr = this.fx.trail(w.type === 'sam' ? 'interceptor' : 'missile', e.team); p.sam = w.type === 'sam'; const m = p.sam && mouth(e, a, 0); if (m) { leave(p, m, hyp(t.x - e.x, t.z - e.z) / p.sp, this.t, () => this.fx.launch(m.x, m.y, m.z, a, m.pitch, m.s, p.tr, m)); }
      e.fan = e.fan > 0 ? -1 : 1; const f = e.fan * p.sp * (e.kind === 'inf' ? .12 : .34); p.vx += Math.cos(a) * f; p.vz -= Math.sin(a) * f;
      if (w.type === 'missile' && e.def.alt) this.rail(p, t, a, fx, fy, fz, e.fan);
    }      // one to the left, one to the right: a salvo fans out and closes on the target
    else { const s = (w.scatter || 0), q = this.rnd() * TAU, r = Math.sqrt(this.rnd()) * s; this.arc(p, t.x + Math.cos(q) * r + (w.arty ? 0 : 0), ty - .6, t.z + Math.sin(q) * r, w.speed, w.arc || .012); if (!s) p.hitE = t; if (w.type === 'rocket') { p.tr = this.fx.trail('rocket', e.team); if (e.def.tubes) { p.y0 = fy + (L - F) * .5; if (vis) p.tr?.add?.(fx, fy, fz); } } else if (w.type === 'shell' && vis && (!w.arty || w.tube || e.def.mzp)) { if (w.tube) p.tr = this.fx.trail('shell', e.team); else { if (w.arty) p.trT = .8; p.mz = [fx, fy, fz]; p.trA = Math.max(0, F - L) / w.speed; if (late) p.late = [this.t + late, a, w.arty ? 3.4 : 2.6, e.def.mzp, w.cal, w.snd]; else p.tr = this.fx.trail('shell', e.team); } } if (w.threat) this.threat(p, w.threat); }
    if (e.team === 1 && w.type === 'missile') { e.shots = (e.shots || 0) + 1; e.shotT = this.t; e.shotAt = [t.x, t.z]; }
    this.proj.push(p);
  }
  // how long the picture of this shot waits for that of its neighbour (seconds; at most a good part of the shell's flight)
  stagger(e, fly) {
    const v = this.volley ||= [], q = v[e.team] ||= { t: -9, n: 0, x: 0, z: 0 }; if (this.t > q.t + .05 || hyp(e.x - q.x, e.z - q.z) > 34) { q.n = 0; q.t = this.t; } else q.n++;
    q.x = e.x; q.z = e.z; if (!q.n) return 0; const cap = Math.min(.32, fly * .85), d = q.n * Math.min(.1, cap / 3.1); return d < cap ? d : cap * (.3 + .7 * (q.n * .618 % 1));
  }
  // from an aircraft it leaves the rail it hangs on, level and slowly, then the motor pushes it straight away: two missiles draw two lines side by side
  rail(p, t, a, x, y, z, side) {
    const v = p.sp * .42, f = side * p.sp * (hyp(t.x - x, t.z - z) < 8 ? .12 : .03); p.x = x; p.y = y; p.z = z; p.vx = Math.sin(a) * v + Math.cos(a) * f; p.vz = Math.cos(a) * v - Math.sin(a) * f; p.vy = p.sp * .03;
  }
  // one shot, then away from the enemy; he comes back when he has loaded
  away(e, t) {
    const a = Math.atan2(e.x - t.x, e.z - t.z) + (this.rnd() - .5) * 1.2; for (const [r, q] of [[30, 0], [24, .7], [24, -.7], [14, 0]]) { const x = e.x + Math.sin(a + q) * r, z = e.z + Math.cos(a + q) * r; if (!this.nav.free(x, z) || this.fence && !this.fence.same(e.x, e.z, x, z) || this.zoneAt(x, z)) continue; this.go(e, x, z, 'move'); e.tgt = null; e.burst = 0; return; }
  }
  arc(p, tx, ty, tz, speed, arc) { p.type = 'arc'; p.x0 = p.x; p.y0 = p.y; p.z0 = p.z; p.tx = tx; p.ty = ty; p.tz = tz; const d = hyp(tx - p.x, tz - p.z); p.T = Math.max(.12, d / speed); p.arc = d * arc; }
  threat(p, cls) { p.cls = cls; p.isP = true; p.r = 1; p.ar = 'air'; p.def = {}; p.locks = 0; p.slip = this.rnd() < (cls === 'ballistic' ? .14 : .08); p.hp = cls === 'drone' ? 55 : 1e9; p.danger = cls === 'drone' || cls === 'cruise' || this.lands(p.tx, p.tz, p.splash + 4); return p; }
  lands(x, z, r) { let y = false; this.near(x, z, r, e => { if (e.team === 0) y = true; }); return y; }
  // enemy (or edge) launch at the home front
  launch(l, x, y, z, tx, tz, pal) {
    const q = this.rnd() * TAU, r = Math.sqrt(this.rnd()) * l.scatter, p = { team: 1, pal: pal || this.m.pal, x, y, z, dmg: l.dmg * this.D.dmg, vs: 'he', splash: l.splash, model: l.model, look: l.look, boom: l.boom, t: 0, src: null }; tx += Math.cos(q) * r; tz += Math.sin(q) * r;
    if (l.cls === 'drone' || l.cls === 'cruise') { p.type = 'cruise'; p.tx = tx; p.tz = tz; p.sp = l.speed; p.alt = l.cls === 'drone' ? 9 : 7; p.h = Math.atan2(tx - x, tz - z); p.vy = 0; p.wob = this.rnd() * 9; p.cls = l.cls; FLY.railed(this, p); }
    else { this.arc(p, tx, this.H(tx, tz), tz, l.speed * (.94 + this.rnd() * .12), l.arc); p.tr = this.fx.trail(l.cls, 1); }
    this.threat(p, l.cls); this.proj.push(p); if (p.danger) this.danger = this.t + 3; return p;
  }
  homeTarget(x, z, from) { if (this.econ) return this.econ.target(x, z, from); const c = this.ents.filter(e => e.team === 0 && e.isB && e.def.civ), b = this.ents.filter(e => e.team === 0 && e.isB && !e.def.civ && !e.def.econ && (e.k !== 'hq' || this.rnd() < .35)); return this.pick(c.length && this.rnd() < .6 ? c : b.length ? b : this.ents.filter(e => e.team === 0)); }
  // b: the site that fires, when there is one on the map. Its launcher turns to the target and the launch is seen there; only every third rocket of a volley raises the whole bank of dust
  barrage(cls, n, x, z, y, pal, b) {
    const src = { rocket: BLDS.erocket, drone: BLDS.edrone, ballistic: BLDS.eballistic }[cls].launch; const from = this.econ && y === undefined ? this.ai.from : null; let t = this.homeTarget(x, z, from); if (!t) return;
    for (let i = 0; i < n; i++) this.later(i * (src.gap * (y === undefined ? .55 : 1)), () => {
      if (this.rnd() < .5) t = this.homeTarget(x, z, from) || t; let l = src; if (cls === 'drone' && this.lvl >= 4 && this.rnd() < .3) l = LAUNCH_CRUISE;
      let X = x, Z = z; if (X === undefined) { const a = this.rnd(); const S = this.size; X = a < .6 ? S - 2 : (this.rnd() * 170 + 60) / 240 * S; Z = a < .6 ? this.rnd() * (S - 4) + 2 : a < .8 ? 2 : S - 2; }
      const p = this.launch(l, X, y ?? this.H(X, Z) + 14, Z, t.x, t.z, pal || from); this.snd(cls === 'drone' ? 'drone' : 'salvo', X, Z, .8); if (!b || b.dead) return;
      // all that follows is only the picture: the battle goes on from the middle of the site, it is drawn from the rack it stood on
      const k = b.def.sc || 1, S = Math.sin(b.h || 0) * k, K = Math.cos(b.h || 0) * k, [u, v] = cls === 'drone' ? [(i % 3 - 1) * 3.4, 1.9] : cls === 'ballistic' ? [-1.6, -2.97] : [.4, .6], a = Math.atan2(p.tx - X, p.tz - Z);
      b.th = a; p.site = b.id; p.rx = u * K + v * S; p.rz = v * K - u * S; p.bx = -p.rx; p.bz = -p.rz; p.up = cls === 'ballistic' ? 1 : 0; p.rise = p.up ? Math.min(2.4, p.T * .6) : 2; X += p.rx; Z += p.rz;
      if (cls === 'rocket' && i % 3) this.fx.muzzle(X, y, Z, a, 1.7, .68); else this.fx.blast?.(X, y - 1, Z, Math.sin(a), Math.cos(a), cls === 'rocket' ? 1 : cls === 'drone' ? .6 : 2.2);
    });
    this.on('launch', cls, n);
  }
  popThreat(p, inter = true, beam) {
    if (p.dead) return; p.dead = true; p.tr?.end(); if (inter) this.stats.inter++;
    if (beam) this.fx.burnt(p.x, p.y, p.z, p.vx || 0, p.vy || 0, p.vz || 0, p.cls); else if (p.y > 6 || inter) this.fx.intercept(p.x, p.y, p.z); else this.fx.explosion(p.x, p.y, p.z, 2, 'air'); this.snd('intercept', p.x, p.z); this.heat = Math.min(1, this.heat + .05);
  }
  // what a hit looks like: whose shell it was, what it struck, which way it came. A flat shot meets the near wall of a building, not its middle
  strike(p, on, y, s) {
    const h = hyp(p.vx || 0, p.vz || 0), flat = h > 1 && Math.abs(p.vy || 0) < h * .7, dx = flat ? p.vx / h : 0, dz = flat ? p.vz / h : 0, wall = on?.isB; let x = p.x, z = p.z;
    if (wall) { if (flat) { [x, z] = this.edge(on, x - dx * 40, z - dz * 40); x -= dx * .4; z -= dz * .4; } y = on.y + (flat ? 2.2 : 3.4); } else if (on && on.ar !== 'inf') { x -= dx * on.r * .6; z -= dz * on.r * .6; y = Math.max(y, on.y + 1.3); }
    this.fx.explosion(x, y, z, s, 'ground', wall ? 'concrete' : on && on.ar !== 'inf' ? 'metal' : undefined, p.look, dx, dz);
  }
  boom(p, e) {
    p.dead = true; p.tr?.end?.(); const g = this.H(p.x, p.z), w = this.world.waterY, wet = g < w, vis = this.see(p.x, p.z) || p.cls, s = p.boom || (p.splash >= 8 ? 8 : p.splash >= 4 ? 3.6 : p.splash > 1.8 ? 2.4 : 1.8);
    const on = e || (p.hitE && hyp(p.hitE.x - p.x, p.hitE.z - p.z) < p.hitE.r + 2 ? p.hitE : null); // what was struck: metal, concrete or earth flies
    if (vis) { if (wet && !on) this.fx.impact(p.x, w, p.z, 'water', p.cls === 'cruise' || p.cls === 'ballistic' ? 4.5 : p.splash >= 3 ? 2.6 : 1.7); else if (on?.kind === 'ship' && on.r >= 3) { const q = onHull(on, p.x, p.z, 1), y = Math.max(w + 1, Math.min(p.y, w + 2.4)); this.fx.explosion(q[0], y, q[1], s, 'ground', 'metal'); this.on('scar', { e: on, x: q[0], y, z: q[1], r: Math.min(2.8, .75 + s * .45) }); } else this.strike(p, on, Math.max(g, w) + .4, s); this.snd(p.type === 'bomb' && s <= 7 ? 'bomb' : s > 7 ? 'explosion_l' : s > 3 || p.splash >= 4 ? 'explosion_m' : 'explosion_s', p.x, p.z); }
    if (p.hitE && !p.hitE.dead && hyp(p.hitE.x - p.x, p.hitE.z - p.z) < p.hitE.r + 2) { this.dmg(p.hitE, p.dmg, p.vs, p.src); if (p.splash) { const h = p.hitE; this.near(p.x, p.z, p.splash, o => { if (o !== h && o.team !== p.team && o.team !== 2 && !o.def.alt) (p.sp2 ||= []).push(o); }); for (const o of p.sp2 || []) this.dmg(o, p.dmg * .3, p.vs, p.src); } }
    else if (p.splash) this.splash(p.x, p.z, p.splash, p.dmg, p.vs, p.team, p.src);
    if (p.cls && p.danger) this.stats.leaked++;
  }
  stepProj(p, dt) {
    p.t += dt; const ox = p.x, oy = p.y, oz = p.z;
    if (p.type === 'arc') { const k = Math.min(1, p.t / p.T); p.x = p.x0 + (p.tx - p.x0) * k; p.z = p.z0 + (p.tz - p.z0) * k; p.y = p.y0 + (p.ty - p.y0) * k + p.arc * 4 * k * (1 - k); p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt; p.vz = (p.z - oz) / dt; if (k >= 1) this.boom(p); }
    else if (p.type === 'cruise') {
      const d = hyp(p.tx - p.x, p.tz - p.z), g = Math.max(this.H(p.x, p.z), this.world.waterY); p.h = turn(p.h, Math.atan2(p.tx - p.x, p.tz - p.z) + (d > 25 && !(p.boost > 0) ? Math.sin(p.t * .7 + p.wob) * .25 : 0), 1.4 * dt);
      const vy = FLY.cruise(this, p, d, g, dt); p.vx = Math.sin(p.h) * p.sp; p.vz = Math.cos(p.h) * p.sp; p.vy = vy; p.x += p.vx * dt; p.y += vy * dt; p.z += p.vz * dt; if (d < 1.6 || p.y < g + .3 || p.t > 60) this.boom(p);
    }
    else if (p.type === 'bomb') { p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y <= this.H(p.x, p.z) + .4) this.boom(p); }
    else { // homing & interceptors
      const t = p.tgt; if (!t || t.dead) { if (p.type === 'int') { p.dead = true; p.tr?.end(); return; } p.lost = (p.lost || 0) + dt; if (p.lost > .6 || p.y < this.H(p.x, p.z) + .5) { p.dead = true; p.tr?.end?.(); return; } }
      else if (p.over) FLY.overTop(p, t, dt);
      else {
        const ty = this.aim(t); let dx = t.x - p.x, dy = ty - p.y, dz = t.z - p.z; const d = Math.hypot(dx, dy, dz), eta = d / p.sp; if (t.vx !== undefined) { dx += t.vx * eta; dy += t.vy * eta; dz += t.vz * eta; }
        const L = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, (p.type === 'int' ? 2.2 + p.t * 5 : 3 + p.t * 5) * dt); p.vx += (dx / L * p.sp - p.vx) * k; p.vy += (dy / L * p.sp - p.vy) * k; p.vz += (dz / L * p.sp - p.vz) * k;
        const step = Math.hypot(p.vx, p.vy, p.vz) * dt;
        if (p.type === 'int') { if (d < step + 1.8 || p.t > 7) { p.dead = true; p.tr?.end(); if (p.t <= 7 && !t.slip && this.rnd() < p.pk) this.popThreat(t); else { if (t.slip) this.missed(t); else t.locks--; this.fx.explosion(p.x, p.y, p.z, 1.4, 'air'); } return; } }
        else {
          // the launcher fires at 8 units, so that missile and tank are two things in the picture; what is stopped is decided at 5.5
          if ((t.aps !== undefined || t.k === 'namer' && this.up.aps) && !p.sam && d < 8 && !p.shot && (t.aps || 0) <= 0 && !(t.apsT > this.t)) { p.shot = 1; t.apsT = this.t + .4; p.tr?.end?.(); p.tr = null; p.model = null; this.fx.aps(t.x, t.y, t.z, p.x, p.y, p.z, p.vx, p.vz); this.fx.ring(t.x, t.y + .3, t.z, 4, 0x9fd8ff, .5); this.snd('intercept', p.x, p.z, .6); }
          if (t.aps !== undefined || t.k === 'namer' && this.up.aps) if (!p.sam && d < 5.5 && (t.aps || 0) <= 0) { t.aps = (t.def.aps || 9) * (this.up.aps ? .6 : 1); p.dead = true; p.tr?.end?.(); if (!p.shot) { this.fx.aps(t.x, t.y, t.z, p.x, p.y, p.z, p.vx, p.vz); this.fx.ring(t.x, t.y + .3, t.z, 4, 0x9fd8ff, .5); this.snd('intercept', p.x, p.z, .6); } if (t.team === 0) this.stats.inter++; return; }
          if (d < step + .9) { p.x = t.x; p.z = t.z; p.dead = true; p.tr?.end?.(); if (this.see(p.x, p.z)) { if (t.ar === 'air') this.fx.explosion(p.x, ty, p.z, p.sam ? 2.4 : 1.8, 'air'); else this.strike(p, t, ty, p.boom || (p.sam ? 2.4 : 1.8)); this.snd('explosion_s', p.x, p.z); } this.dmg(t, p.dmg, p.vs, p.src); return; }
        }
        if (p.t > 12 && !(p.long && p.t < 30)) { p.dead = true; p.tr?.end?.(); return; }
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.type === 'homing' && p.y < this.H(p.x, p.z) + .4) p.y = this.H(p.x, p.z) + .4;
    }
    // drawn beside its place (bx, by, bz; lx, lz its speed there) for the first seconds: it leaves its own rack, and a ballistic missile rises straight before it leans over
    if (p.rise) { const f = Math.min(1, p.t / p.rise), w = 1 - f * f * (3 - 2 * f), a = p.bx, c = p.bz, U = p.up; p.bx = ((p.x - p.x0) * U || 0) * w - p.rx * w; p.bz = ((p.z - p.z0) * U || 0) * w - p.rz * w; p.by = 3.4 * U * w; p.lx = (p.x - p.bx - ox + a) / dt; p.lz = (p.z - p.bz - oz + c) / dt; if (f === 1) p.rise = p.bx = p.by = p.bz = 0; }
    if (p.late && (this.t >= p.late[0] || p.dead)) { const [, a, k, up, cal, snd] = p.late, m = p.mz; p.late = null; if (p.src) p.src.fireT = this.t; this.snd(snd, m[0], m[2]); this.fx.muzzle(...m, a, k, up, cal); p.tr = this.fx.trail('shell', p.team); if (p.dead) { p.tr.add(...m); p.tr.add(p.x - (p.bx || 0), p.y + (p.by || 0), p.z - (p.bz || 0)); p.tr.end(); p.tr = null; } }
    if (p.lit && p.t >= p.lit) { p.lit = 0; const o = p.off, k = 1 - p.t / .6; const n = .8 / (Math.hypot(p.vx, p.vy, p.vz) || 1); this.fx.ignite(p.x + o[0] * k - p.vx * n, p.y + o[1] * k - p.vy * n, p.z + o[2] * k - p.vz * n); }
    if (!p.dead) trace(p, dt);
  }
  /** Now and then a threat gets through whatever is fired at it. No second interceptor goes after it. */
  missed(p) { p.locks = 9; if (!(this.missT > this.t)) { this.missT = this.t + 60; this.on('msg', 'המיירט החטיא, הטיל ממשיך', 'bad', { x: p.tx ?? p.x, z: p.tz ?? p.z }); } }
  // air-defence battery (also ships): pick the most urgent dangerous threat
  defend(e, ad, dt) {
    const slow = e.team === 0 && this.lowPower && e.isB ? .4 : 1; if (e.ammo < ad.cap) { e.rl += dt * slow * (this.up.adai ? 1.6 : 1) * (e.team === 0 && this.fastAd > this.t ? 2 : 1); if (e.rl >= ad.reload) if (e.team || !e.isB || !this.econ || this.econ.load(e)) { e.rl = 0; e.ammo++; } else e.rl = ad.reload; }
    if ((e.gap -= dt * slow) > 0 || e.ammo < 1) return; let best = null, bt = 1e9;
    for (const p of this.proj) {
      if (!p.cls || p.dead || p.team === e.team || !ad.cls.includes(p.cls) || p.locks >= (p.cls === 'ballistic' ? 2 : 1) || !p.danger) continue; if (ad.minAlt && p.y < ad.minAlt && p.t < p.T * .5) continue;
      const d = hyp(p.x - e.x, p.z - e.z); if (d > ad.range * (e.isB ? this.m.reach || 1 : 1)) continue; const left = p.type === 'arc' ? p.T - p.t : hyp(p.tx - p.x, p.tz - p.z) / p.sp; if (left < .7) continue; if (p.type === 'arc' && p.t < Math.min(1, p.T * .25)) continue; if (left < bt) { bt = left; best = p; }
    }
    if (!best) return; e.ammo--; if (!e.team) this.econ?.fired(e); e.gap = ad.gap; best.locks++; const a = Math.atan2(best.x - e.x, best.z - e.z); if (e.kind !== 'ship') { e.th = a; e.fireT = this.t; }   // the gun of a ship stays on its own target
    const v = ad.minAlt ? 1 : .8, h = Math.sqrt(1 - v * v), tr = this.fx.trail('interceptor', e.team), m = mouth(e, a), p = { type: 'int', team: e.team, pal: e.pal, tgt: best, x: e.x + Math.sin(a), y: e.y + 3.5, z: e.z + Math.cos(a), vx: Math.sin(a) * h * ad.speed * .7, vy: v * ad.speed * .7, vz: Math.cos(a) * h * ad.speed * .7, sp: ad.speed, pk: best.cls === 'ballistic' ? .8 : .93, model: 'interceptor', t: 0, tr }; this.proj.push(p);
    if (m) { leave(p, m, Math.hypot(best.x - e.x, best.y - e.y, best.z - e.z) / ad.speed, this.t, () => this.fx.launch(m.x, m.y, m.z, m.yaw, m.pitch, m.s, tr, m)); } else this.fx.launch(e.x, e.y + 3, e.z, a, Math.asin(v), .8, tr); this.snd('interceptor', e.x, e.z); this.heat = Math.min(1, this.heat + .04);
  }
  laser(e, L, dt) {
    if (this.lowPower) { e.lt = null; return; } const wet = this.m.weather ? .65 : 1, R = L.range * wet * (this.m.reach || 1); let p = e.lt;   // rain, cloud and dust weaken the beam
    if (!p || p.dead || hyp(p.x - e.x, p.z - e.z) > R + 4) { p = e.lt = null; e.dw = 0; if ((e.gap = (e.gap || 0) - dt) > 0) return; let bd = R; for (const q of this.proj) if (q.cls && !q.dead && q.team === 1 && L.cls.includes(q.cls) && q.danger && !q.lz && !q.slip) { const d = hyp(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; p = q; } } if (!p) return; e.lt = p; p.lz = 1; this.snd('laser', e.x, e.z); }
    const a = Math.atan2(p.x - e.x, p.z - e.z); e.th = a; e.dw += dt; const m = mouth(e, a) || { x: e.x, y: e.y + 3.6, z: e.z }; this.fx.laser(m.x, m.y, m.z, p.x, p.y, p.z);
    if (e.dw * wet > L.dwell * (p.cls === 'cruise' ? 1.8 : 1)) { this.popThreat(p, true, true); e.lt = null; e.gap = .35; }
  }

  // ---------- movement ----------
  layerOk(u, x, z) { return this.nav.free(x, z, u.lay); }
  // the fence: also closed to a unit that is just being freed from a closed cell
  walled(u, x, z) { return !!this.fence && u.lay === 'land' && !!this.fence.wall[this.nav.cell(x, z)]; }
  /** A helicopter has weight: its speed (fv) is pushed towards the one it wants, so it gathers way, leans through a turn and brakes before it gets there.
   *  d: how far it still has to go along the direction a; nothing given: it comes to a stop. */
  glide(u, dt, a, d) {
    const v = u.fv ||= [0, 0], sp = d === undefined ? 0 : Math.min(u.def.sp * (u.slT > this.t ? u.slK : 1), Math.sqrt(26 * d)), dx = sp && Math.sin(a) * sp - v[0], dz = sp && Math.cos(a) * sp - v[1], X = sp ? dx : -v[0], Z = sp ? dz : -v[1], L = hyp(X, Z), k = L > 20 * dt ? 20 * dt / L : 1;
    v[0] += X * k; v[1] += Z * k; u.sp = hyp(v[0], v[1]); if (u.sp < .02) u.sp = v[0] = v[1] = 0; u.x += v[0] * dt; u.z += v[1] * dt; u.fly = this.t;
  }
  fly(u, dt) {
    const p = u.path[u.pi] || u.path[u.path.length - 1], dx = p[0] - u.x, dz = p[1] - u.z, d = hyp(dx, dz), a = Math.atan2(dx, dz), t = u.tgt; if (d < .3 && u.sp < 3) { u.path = null; return true; }
    let left = d; if (t && !t.dead && (u.o === 'attack' || u.o === 'amove')) left = Math.min(d, Math.max(.6, this.dist(u, t) - (u.def.w2 && t.ar === 'inf' ? u.def.w2 : u.def.w).range + 1.5));      // it stops where it can shoot, not above him
    if (d > .8) u.h = turn(u.h, a, 2.4 * dt); this.glide(u, dt, a, left); return false;
  }
  follow(u, dt) {
    if (u.path && copter(u)) return this.fly(u, dt); if (!u.path) { u.sp *= .8; return u.pend ? false : true; } if (u.bk > this.t) return this.back(u, dt); const p = u.path[u.pi]; if (!p) { u.path = null; u.sp = 0; return true; }
    const dx = p[0] - u.x, dz = p[1] - u.z, d = hyp(dx, dz), last = u.pi === u.path.length - 1, a = Math.atan2(dx, dz);
    const n = last ? null : u.path[u.pi + 1];   // a corner counts as passed also a little beside it: in a column not everybody can drive over the same point
    if (last && u.kind !== 'uav' && there(this, u, p, d)) { u.path = null; return this.rest(u); }
    if (d < (u.kind === 'uav' ? 2.5 : last ? .5 + u.sp * dt : p[2] || 1.4) || n && u.kind === 'veh' && d < 7 && (n[0] - p[0]) * dx + (n[1] - p[1]) * dz < 0 && this.clear(u, n[0], n[1])) { u.pi++; if (last) { u.path = null; return u.kind === 'uav' || this.rest(u); } return false; }
    const inf = u.kind === 'inf', rate = inf ? 9 : u.kind === 'ship' ? .8 : u.kind === 'uav' ? 1.5 : u.def.alt ? 2.4 : 2.9; const veh = u.kind === 'veh', w = veh ? this.traffic(u, a, d, last) : null; if (veh && this.fence) { const k = this.fence.hold(u, this.t); if (k < 1) { w.k = Math.min(w.k, k); w.gate = 1; if (k < .5) u.wait = 1; } } u.h = turn(u.h, w ? a + w.side : a, rate * dt);
    const al = Math.max(0, Math.cos(angd(u.h, w ? a + w.side : a))), max = (w ? w.k : 1) * (u.esc && this.nav.steep[this.nav.cell(u.x, u.z)] ? .5 : 1) * (u.slT > this.t ? u.slK : 1) * u.def.sp * (u.o === 'amove' && u.pace || 1) * (last && d < 4 && !inf && u.kind !== 'uav' ? .45 + d * .14 : 1) * (inf || u.def.alt ? 1 : al * al), acc = u.def.sp * (inf ? 6 : u.def.alt ? 1.5 : 1.8) * dt; u.sp += clamp(max - u.sp, -acc * 2, acc);
    const dir = u.kind === 'uav' ? d > 16 ? u.h : u.h + angd(u.h, a) * (1 - d / 16) : inf || u.def.alt ? a : u.h, st = Math.min(u.sp * dt, d), ox = u.x, oz = u.z, nx = u.x + Math.sin(dir) * st, nz = u.z + Math.cos(dir) * st;
    if (u.def.alt || this.layerOk(u, nx, nz) || (!this.layerOk(u, u.x, u.z) || u.esc && this.nav.steep[this.nav.cell(nx, nz)]) && (u.lay !== 'land' || !this.walled(u, nx, nz) && (!this.zoneAt(nx, nz) || this.zoneAt(u.x, u.z)))) { u.x = nx; u.z = nz; } else if (this.layerOk(u, nx, u.z)) u.x = nx; else if (this.layerOk(u, u.x, nz)) u.z = nz; else u.stuck += dt * 2;
    u.cv = Math.min(u.sp, hyp(u.x - ox, u.z - oz) / dt); u.fT = this.t; u.pd = (u.pd ?? d); u.pc = (u.pc || 0) + dt; if (u.pc > (veh ? .7 : 1.2)) { const moved = hyp(u.x - (u.px ?? -99), u.z - (u.pz ?? -99)); u.px = u.x; u.pz = u.z; u.pc = 0; if (moved < u.def.sp * (veh ? .09 : .15)) { u.stuck += veh ? w.gate ? .05 : .6 : u.wait ? .2 : 1; if (veh && u.stuck > 1.1 && !w.gate && !u.esc) this.loosen(u); const e = u.path[u.path.length - 1]; if (u.stuck > 1 && hyp(e[0] - u.x, e[1] - u.z) < 7 || u.stuck > (this.fence && u.gt && this.fence.at(u.x, u.z) !== this.fence.at(e[0], e[1]) ? 60 : u.kind === 'veh' ? 16 : 10)) { u.path = null; u.sp = 0; u.stuck = 0; return true; } if (u.stuck > 1) this.ask(u, ...e); } else u.stuck = 0; }
    return false;
  }
  /** Cut off by a brink from where he was sent: down or up the slope where it is shortest, slowly, but at most sixteen units of it. */
  descend(u, X) {
    const N = this.nav; if (!N.steep) { const n = N.N, S = N.steep = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) { const x = (i % n + .5) * CELL, z = ((i / n | 0) + .5) * CELL; if (!N.base.land[i] && !N.base.sea[i] && !(this.fence && this.fence.wall[i]) && !this.zoneAt(x, z) && this.H(x, z) > this.world.waterY + .3) S[i] = 1; } }
    N.rough = N.steep; const p = this.fence ? this.fence.path(u, X[0], X[1], this.t) : N.path(u.x, u.z, X[0], X[1], u.lay); N.rough = null; if (!p || p.partial) return;
    let c = 0; for (const q of p) if (N.steep[N.cell(q[0], q[1])]) c++; if (c < 9) { u.path = p; u.esc = 1; }
  }
  /** Ordered and not getting on for almost two seconds: a little back, then round the other side. The next time it squeezes past whoever will not move:
   *  a bulldozer or a lorry never waits for good behind a parked tank. */
  loosen(u) { if (u.bk > this.t - 8 && !(u.sqT > this.t)) u.sqT = this.t + 5; else if (!(u.bk > this.t - 2)) { u.bk = this.t + .8; u.byL = !u.byL; u.byT = this.t + 3; } }
  squeeze(u) { return u.sqT > this.t && !!u.path && this.t - u.fT < .2; }      // only while he drives: whoever stops to fight stands clear of the others again
  back(u, dt) { const v = Math.min(3, u.def.sp * .4), x = u.x - Math.sin(u.h) * v * dt, z = u.z - Math.cos(u.h) * v * dt; if (this.layerOk(u, x, z) && !(this.fence && this.fence.at(x, z) !== this.fence.at(u.x, u.z))) { u.x = x; u.z = z; u.sp = -v; } else { u.bk = 0; u.sp = 0; } u.cv = 0; u.fT = this.t; return false; }
  // the way is at its end: on land the rest of the speed rolls out (coast), all others stand
  rest(u) { if (u.lay !== 'land' || u.def.alt) u.sp = 0; return true; }
  clear(u, x, z) { const n = Math.ceil(hyp(x - u.x, z - u.z) / 1.2); for (let i = 1; i <= n; i++) if (!this.layerOk(u, u.x + (x - u.x) * i / n, u.z + (z - u.z) * i / n)) return false; return true; }
  /** What a vehicle does about the others in front of it, by their drawn hulls: k, how much of its speed it keeps, and side, how far it turns out. Behind whoever
   *  goes its way it drives on; round everybody else it takes the nearest open way (steer), and an idle comrade is asked to clear the lane. */
  traffic(u, a, d, last) {
    const fx = Math.sin(u.h), fz = Math.cos(u.h), ax = Math.sin(a), az = Math.cos(a), U = hull(u.def), sq = u.sqT > this.t; let k = 1, n = 0, near = 9; TR.k = 1; TR.side = 0; TR.gate = 0; u.wait = 0;
    this.near(u.x, u.z, u.r + 11, o => {
      if (o === u || o.isB || o.dead || o.def.alt || o.kind !== 'veh' || o.lay !== u.lay) return; const dx = o.x - u.x, dz = o.z - u.z, O = hull(o.def), c = Math.cos(o.h - u.h), on = Math.abs(o.sp) > .4 && !!o.path;
      if (on && c > .35) {      // somebody going our way: behind him, not through him
        const f = dx * fx + dz * fz, e = Math.abs(Math.sin(o.h - u.h)); if (f <= 0) return; const gap = f - U.nose - O.l * c - O.w * e; if (Math.abs(dx * fz - dz * fx) > U.w + O.w * c + O.l * e + .2 || last && d < gap + 2) return;
        const q = clamp((o.sp * c + Math.max(0, gap - .4) * 1.6) / u.def.sp, 0, 1); if (q < k) { k = q; if (q < .5) u.wait = 1; } return; }
      if (sq || n > 7) return; const p = AHEAD[n++]; p.o = o; p.x = dx; p.z = dz; p.O = O; p.on = on;
      const C = Math.abs(Math.cos(o.h - a)), E = Math.abs(Math.sin(o.h - a)), f = dx * ax + dz * az, gap = f - U.f - O.l * C - O.w * E; if (f <= 0 || Math.abs(dx * az - dz * ax) > U.w + O.w * C + O.l * E + .15 || gap > d) return;
      if (gap < near) near = gap; if (!on && gap < 4 && o.team === u.team && o.o === 'idle' && !o.path && !o.pend && !o.tgt && !(o.gvT > this.t)) this.giveWay(o, u);
    }, this.uhash);
    if (near < 9) { const q = steer(this, u, a, Math.min(9, d), AHEAD, n, U); TR.side = q.side; k = Math.min(k, clamp(.3 + q.free * .25, .3, 1)); if (q.free < 1) u.wait = 1; } else if (!(u.byT > this.t)) u.byL = undefined;
    TR.k = k; return TR;
  }
  // a vehicle without an order that stands in the way of one of ours clears the lane: the nearest place beside the way he takes
  giveWay(o, u) { o.gvT = this.t + 1.6; const p = aside(this, o, u, hull(u.def).w + hull(o.def).l + .4); if (p) this.go(o, p[0], p[1], 'move'); }
  // everybody has a place of his own. Vehicles never stand or drive in one another: what is too close is moved apart at once, whoever has no way to go makes room for the one who has
  separate(u, dt) {
    let px = 0, pz = 0, hx = 0, hz = 0; const V = u.kind === 'veh', U = V ? hull(u.def) : null; this.near(u.x, u.z, V ? 10 : u.kind === 'inf' ? u.r + 4 : u.r + 1, o => {
      if (o === u || o.isB || !!o.def.alt !== !!u.def.alt || o.kind === 'jet' || o.lay !== u.lay || o.team !== u.team && o.team + u.team === 1 && (o.kind === 'veh' && u.kind === 'inf' && o.sp > 1 || V && o.kind === 'inf' && u.sp > 1)) return; let dx = u.x - o.x, dz = u.z - o.z, d = hyp(dx, dz); const both = V && o.kind === 'veh'; let m = (u.r + o.r) * .92;
      if (both) { const O = hull(o.def); if (d >= U.R + O.R || !meet(u, o, U, O)) return; m = hyp(OUT[0], OUT[1]); if (this.squeeze(u) || this.squeeze(o)) return; dx = OUT[0]; dz = OUT[1]; d = m || 1; m *= 2; }      /* as drawn: box against box. Whoever has been locked in for seconds squeezes past */
      else if (u.kind === 'inf' && o.kind === 'veh') { const O = hull(o.def), S = Math.sin(o.h), C = Math.cos(o.h), f = dx * S + dz * C - O.m, l = dx * C - dz * S, e = Math.max(0, Math.abs(f) - O.l) * Math.sign(f), g = Math.max(0, Math.abs(l) - O.w) * Math.sign(l); if (e || g) { dx = S * e + C * g; dz = C * e - S * g; d = hyp(dx, dz); } else { const q = l < 0 ? -1 : 1; dx = C * q; dz = -S * q; d = .3; dx *= d; dz *= d; } m = u.r * .55; if (d >= m) return; }
      else if (d >= m) return; if (d < .01) { dx = u.id < o.id ? .5 : -.5; dz = this.rnd() - .5; d = hyp(dx, dz); }
      if (o.kind === 'veh' && o.team === u.team && !(u.path && u.sp > .3) && u.o === 'idle' && !u.tgt && o.path && o.sp > .3) { const sx = Math.cos(o.h), sz = -Math.sin(o.h), k = (dx * sx + dz * sz < 0 ? -1 : 1) * 3.2 * dt; hx += sx * k; hz += sz * k; }      // standing in somebody's way: a step to the side
      if (u.kind === 'inf' && o.kind === 'veh' && o.team === u.team) { const q = (m - d) / d; hx += dx * q; hz += dz * q; if (u.path && u.sp > .5) { const k = (dz * Math.sin(u.h) - dx * Math.cos(u.h) > 0 ? 1 : -1) * u.sp * dt * .8 / d; hx += dz * k; hz -= dx * k; } return; } if (V && o.kind === 'inf' && o.team === u.team) return;      // soldiers go round our vehicles, never through them
      if (both) { const um = u.path && u.sp > .3, om = o.path && o.sp > .3, busy = u.o === 'attack' || u.tgt || u.o === 'build', w = um === om ? .5 : um ? (o.o === 'idle' && !o.tgt ? .3 : .75) : busy ? .25 : .7, q = (m - d) * w; hx += dx / d * q; hz += dz / d * q; if (um && om && Math.cos(u.h - o.h) < 0) { hx -= Math.cos(u.h) * .04; hz += Math.sin(u.h) * .04; } return; }
      const f = (m - d) / m * (o.sp < .3 && u.sp > .5 ? .6 : 1) * (o.r > u.r * 1.4 ? 1.5 : 1) * (V ? .35 : 1); px += dx / d * f; pz += dz / d * f; }, this.uhash);
    if (V && u.lay === 'land') { this.edges(u, U, dt); hx += OUT[0]; hz += OUT[1]; }
    if (px || pz) { const k = Math.min(7 * dt, .9 / hyp(px, pz)); hx += px * k; hz += pz * k; }
    if (hx || hz) { const l = hyp(hx, hz), top = V || u.kind === 'inf' ? 9 * dt : 1, k = l > top ? top / l : 1, nx = u.x + hx * k, nz = u.z + hz * k; if (this.fence && !u.def.alt && this.fence.at(nx, nz) !== this.fence.at(u.x, u.z) && !this.fence.gateAt(nx, nz)) return; if (u.def.alt || this.layerOk(u, nx, nz)) { u.x = nx; u.z = nz; } else if (V && this.layerOk(u, nx, u.z)) u.x = nx; else if (V && this.layerOk(u, u.x, nz)) u.z = nz; }
  }
  // the hull keeps off walls, rocks and the brink, not only its middle: the sides always, bow and stern when it stands (whoever builds, loads or storms has to be close)
  edges(u, U, dt) {
    const N = this.nav, s = Math.sin(u.h), c = Math.cos(u.h); let a = 0, b = 0; OUT[0] = OUT[1] = 0; if (!N.free(u.x, u.z)) return;
    if (!N.free(u.x + c * U.w, u.z - s * U.w)) a--; if (!N.free(u.x - c * U.w, u.z + s * U.w)) a++;
    if (Math.abs(u.sp) < .3 && (u.o === 'idle' || u.o === 'hold' || u.o === 'amove' || u.o === 'move' || u.o === 'attack' && u.def.w)) { if (!N.free(u.x + s * U.f * .85, u.z + c * U.f * .85)) b--; if (!N.free(u.x - s * U.b * .85, u.z - c * U.b * .85)) b++; }
    if (a || b) { a *= (u.sp > 1 ? 1.6 : .8) * dt; b *= 1.4 * dt; OUT[0] = c * a + s * b; OUT[1] = c * b - s * a; }
  }
  // places where nobody stops to fight, he shoots on the move: a gate with others behind him, and the steep part of a slope
  passing(u) { return !!this.fence && this.fence.pass(u) || !!u.esc && this.nav.steep[this.nav.cell(u.x, u.z)] === 1; }
  // an idle vehicle does not stay in the lane of a gate or where a building is going up
  footing(u) {
    if (u.clT > this.t) return false; u.clT = this.t + .9; let p = null; if (!this.layerOk(u, u.x, u.z)) { const q = this.nav.near(u.x, u.z); if (q) p = roomy(this, q, [], 14); } else if (this.fence && this.fence.gateAt(u.x, u.z, 2)) { p = this.beside(u.x, u.z, [u.x, u.z]); if (p) p = roomy(this, p, []); }
    if (!p || hyp(p[0] - u.x, p[1] - u.z) < 1) return false; this.go(u, p[0], p[1], 'move'); return true;
  }
  unit(u, dt) {
    const H = copter(u); if (H && u.lift > 0) { u.lift -= dt; const k = clamp(1 - u.lift / (LIFT - .8), 0, 1), g = Math.max(this.H(u.x, u.z), this.world.waterY); u.y = g + .05 + (u.def.alt - .05) * k * k * (3 - 2 * k); if (u.lift > .5) return; }      // off the ground: the rotor first, then straight up, then away
    if (u.ctl) return this.op.unit(u, dt); const d = u.def, w = d.w; if (u.aps > 0) u.aps -= dt; if (u.drop > 0) { u.drop -= dt * 6; u.y = this.H(u.x, u.z) + Math.max(0, u.drop); if (u.rope && u.drop <= 0) u.rope = null; return; }
    if (u.vet === 3 && u.hp < u.mhp) u.hp = Math.min(u.mhp, u.hp + u.mhp * .008 * dt);
    if (u.kind === 'jet') return this.jet(u, dt);
    if (w?.setup && u.sp > .5) u.mvT = this.t; if (d.stealth && u.team === 1) this.hide(u);
    this.gun(u, dt);
    if (w && (u.acq -= dt) <= 0 && u.o !== 'attack') { u.acq = .35 + this.rnd() * .2; u.tgt = this.acquire(u, w, notice(u.k, d, u.team, u.o)); }
    if (u.tgt && w && u.o !== 'attack' && !this.okTgt(u, u.tgt)) u.tgt = null;
    let mv = false; const h0 = u.h;
    switch (u.o) {
      case 'idle': case 'hold': if (u.o === 'idle' && u.kind === 'veh' && u.lay === 'land' && !u.path && !u.pend && this.footing(u)) break; if (u.back && !u.tgt && u.o === 'idle' && this.t - u.hitT > 4) { const b = u.back; u.back = null; u.auto = 0; if (hyp(u.x - b[0], u.z - b[1]) > 5) { this.go(u, b[0], b[1], 'move'); break; } } if (u.home && (this.m.grand || u.rz) && !u.tgt && hyp(u.x - u.home[0], u.z - u.home[1]) > 12) { this.go(u, u.home[0], u.home[1], 'move'); break; } if (u.tgt) { if (!this.engage(u, u.tgt, dt) && u.o === 'idle' && u.team === 1 && !u.path && !u.tgt.isP && !this.apart(u, u.tgt)) this.go(u, u.tgt.x, u.tgt.z, 'amove'); else if (u.team === 0 && u.o === 'idle' && u.tgt && !u.tgt.isP && !d.alt && !w.min && !u.path && this.dist(u, u.tgt) > w.range && (u.kind === 'inf' || u.kind === 'veh')) { if (this.apart(u, u.tgt)) u.tgt = null; else { u.back ||= [u.x, u.z]; u.o = 'attack'; u.path = null; u.rp = 0; u.stuck = 0; u.auto = 1; } } } if (d.role === 'builder') this.idleBuilder(u); if (d.role === 'truck' && this.t - (u.idleT ||= this.t) > 6) { u.idleT = 0; u.o = 'harvest'; } break;
      case 'move': if (u.tgt && w && !['inf'].includes(u.kind)) this.engage(u, u.tgt, dt); mv = true; break;
      case 'amove': if (d.medic && !w && this.behind(u)) { u.sp *= .7; u.stuck = 0; break; } if (u.tgt) { if (this.engage(u, u.tgt, dt) && !(!d.alt && u.path && this.passing(u))) { if (!H) u.sp *= .7; u.stuck = 0; break; } if (d.alt || w.min && this.dist(u, u.tgt) < w.min) { mv = true; break; } } mv = true; break;
      case 'attack': {
        const t = u.tgt; if (u.auto && u.back && hyp(u.x - u.back[0], u.z - u.back[1]) > 34) { u.tgt = null; u.o = 'idle'; u.path = null; u.hitT = -9; break; } if (d.suicide && !d.alt) { if (this.charge(u, t, dt)) return; break; } if (d.suicide && t && !t.dead) { this.harop(u, t); return; } if (!this.okTgt(u, t)) { u.tgt = null; u.o = u.dest && u.was === 'amove' ? 'amove' : 'idle'; u.path = null; break; }
        if (this.engage(u, t, dt) && !(u.kind === 'veh' && !d.alt && u.path && this.passing(u))) { u.path = null; if (!H) u.sp *= .7; u.stuck = 0; } else { if ((u.rp -= dt) <= 0) { u.rp = 1.3; if (w.min && this.dist(u, t) < w.min) { const a = Math.atan2(u.x - t.x, u.z - t.z); this.route(u, u.x + Math.sin(a) * 10, u.z + Math.cos(a) * 10); } else this.route(u, t.x, t.z); } this.follow(u, dt); } break;
      }
      case 'works': this.works.drive(u, dt); break;
      case 'build': this.building(u, dt); break;
      case 'capture': this.capturing(u, dt); break;
      case 'harvest': this.truck(u, dt); break;
    }
    if (mv && this.follow(u, dt) && !u.pend) { const n = u.wq?.shift(); if (n) { const q = u.wq; this.go(u, n[1], n[2], n[0]); u.wq = q; } else { u.o = 'idle'; if (u.team === 1 && !u.raid) u.arr = 1; } }
    if (d.suicide && !d.alt) this.lurk(u); else if (d.suicide && (u.o === 'idle' || u.o === 'amove') && (u.acq -= dt) <= 0) { u.acq = .5; if (u.o === 'amove') { const t = this.acquire(u, { range: 22, gnd: 1, vs: 'atgm' }); if (t) { u.o = 'attack'; u.tgt = t; } } }
    if (u.kind === 'uav') FLY.drift(this, u, dt);
    if (w && !u.tgt && u.th !== undefined) u.th = turn(u.th, u.h, 1.4 * dt);
    if (u.cv > 0 && u.sp > 0 && u.fT !== this.t && u.lay === 'land' && !d.alt) coast(this, u, dt);
    this.separate(u, dt); if (u.kind === 'veh' && !this.op) this.crush(u); if (!d.alt) { u.x = clamp(u.x, 1, this.size - 1); u.z = clamp(u.z, 1, this.size - 1); }
    if (u.kind === 'uav') FLY.hang(this, u, d.alt, h0, dt); else if (H) {
      if (u.fly !== this.t && u.sp > 0) this.glide(u, dt); if (!(u.lift > 0)) { const v = u.fv, g = Math.max(this.H(u.x, u.z), this.world.waterY, v ? this.H(u.x + v[0] * .6, u.z + v[1] * .6) : -99); u.y += clamp((g + d.alt - u.y) * 1.6, -4.5, 9) * dt; }
    } else if (d.alt) { const g = Math.max(this.H(u.x, u.z), this.world.waterY); u.y += (g + d.alt - u.y) * Math.min(1, dt * 1.5); } else if (u.lay === 'sea') u.y = this.world.waterY; else u.y = this.H(u.x, u.z);
    if (d.jam && !(u.jt > this.t)) { u.jt = this.t + .4; let n = 0; for (const p of this.proj) if (p.cls === 'drone' && p.team !== u.team && !p.dead && hyp(p.x - u.x, p.z - u.z) < d.jam) { p.hp -= 14; n++; if (p.hp <= 0) this.popThreat(p); } if (n) this.fx.ring(u.x, u.y + .5, u.z, d.jam * .5, 0x7fd0ff, .9); }
    if (d.sapper && u.sp < .3 && !(u.mt > this.t)) this.mend(u);
    if (d.fix && u.sp < .3 && !(u.mt > this.t)) { u.mt = this.t + 1; this.near(u.x, u.z, 10, o => { if (o === u || o.team !== u.team || o.kind !== 'veh' || o.def.trade || o.hp >= o.mhp || o.mdT > this.t) return; o.mdT = this.t + .95; o.hp = Math.min(o.mhp, o.hp + o.mhp * d.fix); if (this.rnd() < .4) this.fx.ring(o.x, o.y + .3, o.z, o.r + .6, 0x9fe8b0, .8); }); }
    // carriers and medics: two beside each other do not heal twice as fast, the better one counts
    if (d.medic && !(u.mt > this.t)) { u.mt = this.t + 1; this.near(u.x, u.z, w ? 10 : 9, o => { if (o.team !== u.team || o.kind !== 'inf' || o === u && !w || o.hp >= o.mhp) return; const got = o.mdT > this.t ? o.mdV : 0; if (got >= d.medic) return; o.mdT = this.t + .95; o.mdV = d.medic; o.hp = Math.min(o.mhp, o.hp + d.medic - got); }); }
  }
  // men without a weapon stay behind those who are fighting
  behind(u) { if (!(u.bhT > this.t)) { u.bhT = this.t + .5; u.bh = false; this.near(u.x, u.z, 16, e => { if (e.team === u.team && !e.isB && e.def.w && e.tgt && !e.tgt.dead) u.bh = true; }); } return u.bh; }
  route(u, x, z) { if (u.def.alt) { u.path = [[x, z]]; u.pi = 0; } else this.ask(u, x, z); }
  harop(u, t) { const s = u.def.suicide; this.remove(u); this.on('gone', u); const p = { type: 'homing', team: u.team, pal: u.pal, src: u, tgt: t, x: u.x, y: u.y, z: u.z, vx: Math.sin(u.h) * 12, vy: 0, vz: Math.cos(u.h) * 12, sp: 30, dmg: s.dmg * this.mult(u), vs: s.vs, splash: s.splash, look: s.look, boom: s.boom, model: 'harop', t: 0, sam: true, over: 1, tr: this.fx.trail('drone', u.team) }; this.proj.push(p); this.snd('drone', u.x, u.z); }
  // ---------- attackers with a charge: against the army only ----------
  // never a home, a site of the economy, a merchant ship, an aircraft or anything inside a residential zone
  prey(t) { return !!t && !t.dead && t.team === 0 && !t.def.civ && !t.def.econ && !t.def.trade && !t.def.neutral && !t.def.alt && t.kind !== 'jet' && t.kind !== 'ship' && !t.def.sea && !t.hid && !this.zoneAt(t.x, t.z); }
  gapTo(u, t) { if (!t.isB) return hyp(t.x - u.x, t.z - u.z) - t.r; const [x, z] = this.edge(t, u.x, u.z); return hyp(x - u.x, z - u.z); }
  // looks round for the nearest goal, and is announced once when our side sees him come
  lurk(u) {
    if (!u.told && u.team === 1 && !u.res && this.see(u.x, u.z)) { u.told = 1; this.on('msg', u.def.suicide.say, 'bad', u); }
    if ((u.acq -= this.dt) > 0 || u.o === 'attack' && u.tgt && this.gapTo(u, u.tgt) < 9) return; u.acq = .5; let b = null, bd = 1e9;
    this.near(u.x, u.z, 22, t => { if (t === u.skip || !this.prey(t) || this.apart(u, t)) return; const d = this.gapTo(u, t) * (t.isB ? 1.5 : 1); if (d < bd) { bd = d; b = t; } });
    if (b && b !== u.tgt) { u.o = 'attack'; u.tgt = b; u.path = null; u.rp = 0; u.stuck = 0; u.tries = 0; u.res = 0; }
  }
  // up to the edge of the goal. True: he is gone
  charge(u, t, dt) {
    if (!this.prey(t)) { u.tgt = null; u.path = null; u.o = 'idle'; u.arr = 1; u.res = 0; return false; }
    if (this.gapTo(u, t) <= (t.kind === 'veh' ? 3.3 : 2.2)) { this.detonate(u, t); return true; }
    if ((u.rp = (u.rp || 0) - dt) <= 0 && !u.pend) { u.rp = t.isB ? 2.5 : .7; if (!u.path && (u.tries = (u.tries || 0) + 1) > 4) { u.skip = t; u.tgt = null; u.o = 'idle'; u.arr = 1; return false; } if (!u.path || !t.isB) { const [x, z] = t.isB ? this.edge(t, u.x, u.z) : [t.x, t.z], a = Math.atan2(u.x - x, u.z - z); this.ask(u, x + Math.sin(a) * (t.isB ? 1 : 0), z + Math.cos(a) * (t.isB ? 1 : 0)); } }
    this.follow(u, dt); return false;
  }
  // flash, dust and smoke. Only the army is hurt: homes, the economy, merchant ships and neutral villages never
  detonate(u, t) {
    const s = u.def.suicide, m = s.dmg * this.mult(u), hit = []; this.remove(u); this.on('gone', u);
    this.near(u.x, u.z, s.splash, (e, d) => { if (e !== t && e.team === 0 && !e.def.civ && !e.def.econ && !e.def.trade && !e.def.neutral && !(e.def.alt && !(e.kind === 'jet' && e.st === 'park'))) hit.push([e, d]); });
    this.fx.explosion(u.x, u.y + .6, u.z, s.boom, 'ground', undefined, s.look); this.fx.dust(u.x, u.y, u.z, s.boom); this.fx.smokePuff(u.x, u.y + 1, u.z, s.boom, .3, 3.5, 1.2); this.snd(s.splash > 5 ? 'explosion_l' : 'explosion_m', u.x, u.z);
    if (t.kind === 'inf') t.blast = [u.x, u.z, this.t]; this.dmg(t, m, s.vs, u); for (const [e, d] of hit) { if (e.kind === 'inf') e.blast = [u.x, u.z, this.t]; this.dmg(e, m * (1 - .6 * Math.max(0, d) / s.splash), s.vs, u); }
  }
  // may the enemy send one now? Few at once, with time between them, not in the first minutes
  mayCharge(k) { const s = UNITS[k].suicide, L = this.ai.sent ||= {}; return this.t >= s.from && !(this.t < (L[k] ?? -1e9) + s.gap) && this.ents.reduce((n, e) => n + (e.k === k && !e.dead), 0) < s.max; }
  jet(u, dt) {
    const d = u.def, b = u.base; if (!b || b.dead) { const nb = this.ents.find(e => !e.dead && e.jets && e.team === u.team && e.built >= 1 && this.padsFree(e) > 0); if (nb) { u.base = nb; u.pad = nb.jets.findIndex(j => !j || j.dead); nb.jets[u.pad] = u; } else if (u.st === 'rtb') { u.hp -= 14 * dt; if (u.hp <= 0) return this.kill(u); } }
    const pad = u.base && !u.base.dead ? [u.base.x + u.base.def.pads[u.pad][0], u.base.z + u.base.def.pads[u.pad][1]] : [u.x + 40, u.z];
    if (u.st === 'park') { u.x = pad[0]; u.z = pad[1]; u.h = FLY.swing(u.h, 0, dt); u.sp = 0; u.y = this.H(...pad) + .3; if (u.arm > 0) { u.arm -= dt; if (u.arm <= 0) u.am = d.w.n; } u.hp = Math.min(u.mhp, u.hp + 14 * dt); if (u.o === 'attack' && u.arm <= 0 && u.tgt && !u.tgt.dead) u.st = 'out'; return; }
    let tx, tz, way = null, cruise = d.sp; if (u.st === 'out' && u.jt0 === undefined) { u.jt0 = this.t; this.snd('jet', u.x, u.z); }
    if (u.fin > 2) u.st = 'rtb'; else if (u.st === 'out') { u.fin = u.gs = u.gT = undefined; if (u.up) u.ln = undefined; }      // on the ground a landing is finished first; before that a new order means going round
    if (u.st === 'rtb' && !u.up && !(u.sp > 0) && u.y < this.H(u.x, u.z) + 1) { FLY.landed(u); u.st = 'park'; u.o = 'idle'; u.jt0 = undefined; return; }      // called off before it has rolled
    if (FLY.climbOut(this, u, dt)) return;
    if (u.st === 'out') {
      let t = u.tgt; if (u.o === 'attack' && (!t || t.dead)) { t = u.tgt = null; this.near(u.x, u.z, 30, e => { if (!t && e.team === 1 && e.isB && this.see(e.x, e.z)) t = e; }); if (t) u.tgt = t; else u.st = 'rtb'; }
      if (u.o === 'amove' && !t) { let bd = 28; this.near(u.dest[0], u.dest[1], 28, (e, D) => { if (this.hostile(u, e) && !e.def.alt && this.see(e.x, e.z) && D < bd) { bd = D; t = e; } }); if (t) u.tgt = t; }
      if (t && !t.dead) { tx = t.x; tz = t.z; const D = hyp(tx - u.x, tz - u.z), a = Math.atan2(tx - u.x, tz - u.z), lead = u.sp * Math.sqrt(2 * Math.max(2, u.y - t.y) / 22); const go = u.am > 0 && (u.am < d.w.n && this.t - u.bgap < .3 || D - lead < (d.w.n - 1) * .065 * u.sp + u.sp * dt && D - lead > -4 && Math.abs(angd(u.h, a)) < .22); if (go && !(u.bgap > this.t)) { u.bgap = this.t + .13; u.am--; const s = (this.rnd() - .5) * 2; this.proj.push({ type: 'bomb', team: u.team, src: u, x: u.x, y: u.y - .8, z: u.z, vx: Math.sin(u.h) * u.sp + s, vy: 0, vz: Math.cos(u.h) * u.sp + s, dmg: d.w.dmg * this.mult(u), vs: 'bomb', splash: d.w.splash, boom: d.w.boom, look: d.w.look, model: 'bomb', t: 0, tr: this.fx.trail('bomb', u.team) }); }
        const off = Math.abs(angd(u.h, a)); if (u.am > 0 && off > .3 && D < Math.max(30, 1.35 * u.sp * (off < 1.57 ? Math.sin(off) : 1))) { tx = u.x + Math.sin(u.h) * 40; tz = u.z + Math.cos(u.h) * 40; } else if (off > .5 && D < 125) cruise *= .7;      // inside its own turning circle: straight on first, or it circles round the target for ever; a hard turn costs speed
        if (u.am <= 0) { u.st = 'rtb'; u.o = 'idle'; u.tgt = null; } }
      else if (u.dest) { [tx, tz] = u.dest; const D = hyp(tx - u.x, tz - u.z); if (D < 90) cruise *= .78 + .22 * clamp((D - 40) / 50, 0, 1); if (D < FLY.near) { u.loit -= dt; [tx, tz] = FLY.patrol(u, tx, tz); } if (u.loit < 0) u.st = 'rtb'; }
    }
    let alt = d.alt + (u.pad || 0) * 1.4 - 2; if (u.st === 'rtb') {      // each at its own height
      if (!u.base || u.base.dead) { [tx, tz] = pad; alt = Math.min(d.alt, 15); }
      else { way = FLY.comeHome(this, u, pad, dt); if (way === 1) return; if (way === 2) { const T = Math.max(0, this.t - (u.gT ?? this.t)); FLY.landed(u); u.st = 'park'; u.arm = u.am < d.w.n ? Math.max(6, 25 - T) : 0; u.o = 'idle'; u.jt0 = undefined; return; } tx = way.x; tz = way.z; alt = Math.min(d.alt, way.alt); cruise = Math.min(d.sp, way.sp); }      // the time of the landing counts as rearming: no fewer sorties than before
    }
    if (tx === undefined) { tx = u.x + Math.sin(u.h) * 9; tz = u.z + Math.cos(u.h) * 9; }
    const a = Math.atan2(tx - u.x, tz - u.z), da = angd(u.h, a), D = hyp(tx - u.x, tz - u.z), h0 = u.h, up = u.upT = Math.min(1, (u.upT ?? 1) + dt / .8), rate = way ? way.rate || 1.5 : .4 + 1.1 * up; u.h = turn(u.h, a, rate * dt); const w = -angd(h0, u.h) / (dt || 1) / rate, B = -da * 1.4 * up; u.bank = (u.bank || 0) + (clamp(Math.abs(B) > Math.abs(w) ? B : w, -1, 1) - (u.bank || 0)) * Math.min(1, dt * 3);
    if (u.st === 'out' && D > 75 && this.t - u.jt0 < 13 && Math.abs(da) < .5) cruise *= 1.3;      // on the burner it makes good what the take-off took
    u.sp += clamp(cruise - u.sp, -(way ? 22 : 40) * dt, 26 * dt); u.x += Math.sin(u.h) * u.sp * dt; u.z += Math.cos(u.h) * u.sp * dt; FLY.level(this, u, alt, dt);
  }
  // homes and sites inside a town are mended by its own people (src/econ.js); the army's bulldozer cannot get there
  selfHeals(b) { return !!b.def.sea || !!(b.def.civ || b.def.econ) && !!this.zoneAt(b.x, b.z); }
  idleBuilder(u) {
    if (!(u.bt2 > this.t)) { u.bt2 = this.t + 1; let b = null, bd = 1e9; const crew = this.ents.filter(o => o !== u && o.jobs && !o.dead && o.team === 0), at = e => crew.some(o => o.jobs[0] === e);      // one bulldozer to a place: a free one takes only what nobody works on
      for (const e of this.ents) if (!e.dead && e.isB && e.team === 0 && e.built < 1 && !(e.skip > this.t) && !at(e)) { const d = hyp(e.x - u.x, e.z - u.z); if (d < bd) { bd = d; b = e; } } if (!b) this.near(u.x, u.z, 24, e => { if (e.team === 0 && e.isB && (!e.def.civ || this.econ) && e.hp < e.mhp * .98 && !(e.skip > this.t) && !this.selfHeals(e) && !at(e)) b = e; }); if (b) { for (const o of crew) { const i = o.jobs.indexOf(b); if (i > 0) o.jobs.splice(i, 1); } u.jobs = [b]; u.o = 'build'; u.tries = 0; u.near0 = undefined; } }
  }
  building(u, dt) {
    const b = u.jobs[0]; if (!b || b.dead || b.built >= 1 && b.hp >= b.mhp) { u.jobs.shift(); if (!u.jobs.length) u.o = 'idle'; u.path = null; u.tries = 0; u.near0 = undefined; return; }
    const [ex, ez] = this.edge(b, u.x, u.z);
    if (hyp(ex - u.x, ez - u.z) > 4.5) { if (!u.path && !u.pend) {
        // several ways that all ended without coming nearer: out of reach, leave it for a while
        const d = hyp(ex - u.x, ez - u.z); if (u.near0 !== undefined && d > u.near0 - 2) { if ((u.tries = (u.tries || 0) + 1) > 3) { b.skip = this.t + 40; u.jobs.shift(); u.tries = 0; u.near0 = undefined; if (!u.jobs.length) u.o = 'idle'; return; } } else { u.near0 = d; u.tries = 0; } const a = Math.atan2(u.x - ex, u.z - ez); this.ask(u, ex + Math.sin(a) * 2.5, ez + Math.cos(a) * 2.5); } this.follow(u, dt); return; }
    u.path = null; u.sp = 0; u.h = turn(u.h, Math.atan2(b.x - u.x, b.z - u.z), 2.5 * dt); if (this.rnd() < dt * 5) { this.fx.dust(b.x + (this.rnd() - .5) * b.def.s[0], b.y, b.z + (this.rnd() - .5) * b.def.s[1], 1.6); if (this.rnd() < .12) this.snd('build', b.x, b.z); }
    if (b.built < 1) { const k = dt * CREW / b.def.t; b.built += k; b.hp = Math.min(b.mhp, b.hp + b.mhp * .9 * k); if (b.built >= 1) { b.built = 1; this.stats.built++; this.on('built', b); this.snd('ready', b.x, b.z); if (b.k === 'supply') this.addU('truck', ...this.exitOf(b), 0); } }
    else { const k = Math.min(b.mhp - b.hp, b.mhp * .035 * CREW * dt), c = k / b.mhp * b.def.cost * .3; if (this.money >= c) { this.money -= c; b.hp += k; } }
  }
  truck(u, dt) {
    if (u.ht > 0) { u.ht -= dt; if (u.ht <= 0) { if (u.load) { const v = Math.round(this.loss.pay(u.load)); this.money += v; this.stats.earned += v; this.on('cash', u, v); this.snd('cash', u.x, u.z, .5); u.load = 0; } else { const s = u.src; const max = Math.round((this.m.load || 240) * INCOME); if (s && !s.dead && s.amount >= (this.econ ? 1 : max / 2)) { u.load = Math.min(max, s.amount); s.amount -= u.load; if (this.econ && s.amount <= 0) { s.dead = false; this.remove(s); this.on('gone', s); } } else u.src = null; } } return; }
    let t; if (u.load) { t = u.dep; if (!t || t.dead) { t = null; let bd = 1e9; for (const e of this.ents) if (!e.dead && e.team === 0 && (e.k === 'supply' || e.k === 'hq') && e.built >= 1) { const d = hyp(e.x - u.x, e.z - u.z) + (e.k === 'hq' ? 15 : 0); if (d < bd) { bd = d; t = e; } } u.dep = t; } }
    else { t = u.src; if (!t || t.dead) { t = null; let bd = 1e9; const c = this.ents.find(e => e.k === 'supply' && !e.dead && e.team === 0) || u; for (const e of this.ents) if (!e.dead && e.def.pile && e.amount > 0) { const d = hyp(e.x - c.x, e.z - c.z) + (this.econ || e.amount >= (this.m.load || 240) / 2 ? 0 : 1e4 - e.amount); if (d < bd) { bd = d; t = e; } } u.src = t; } }
    if (!t) { u.path = null; return; } const s = t.def.s, dx = Math.max(0, Math.abs(t.x - u.x) - s[0] / 2), dz = Math.max(0, Math.abs(t.z - u.z) - s[1] / 2);
    if (hyp(dx, dz) < 3.4) { u.path = null; u.sp = 0; u.ht = u.load ? 1.4 : 2.6; if (u.load) u.dep = null; return; }
    if (!u.path && !u.pend) this.ask(u, t.x, t.z); this.follow(u, dt);
  }

  // ---------- commander powers ----------
  powerState(k) { const p = POWERS[k]; if (k === 'strike' && this.gift) return 0; if (this.rank < p.rank) return -1; return Math.max(0, (this.pcd[k] || 0) - this.t); }
  power(k, x, z) {
    const L0 = 190;
    if (this.powerState(k) !== 0) return 'עוד לא זמין'; const p = POWERS[k]; if (k === 'strike' && this.gift) this.gift--; else this.pcd[k] = this.t + p.cd; const [bx, bz] = this.m.player, a = Math.atan2(x - bx, z - bz), fly = (model, sp, alt, off, drops, pal, away) => { const s = Math.sin(a), c = Math.cos(a), L = 190; this.flys.push({ model, pal: pal || 'il', away, bank: 0, pitch: 0, brk: false, x: x - s * L + c * off, z: z - c * L - s * off, h: a, sp, alt, t: 0, T: L * 2 / sp + 1, L, drops, y: alt + this.H(x, z), tr: model === 'f15' ? this.fx.trail('jet') : null }); this.later(L / sp - 2.2, () => this.snd('jet', x, z, 1, { pass: 2.2, vx: s * sp, vz: c * sp, burner: model === 'f15' })); };
    const bomb = (dmg, spl, boom, pal = 'il') => (f) => { const v = f.sp; this.proj.push({ type: 'bomb', team: 0, pal, src: null, x: f.x, y: f.y - 1, z: f.z, vx: Math.sin(f.h) * v, vy: 0, vz: Math.cos(f.h) * v, dmg: dmg * (this.up.ammo ? 1.25 : 1), vs: 'bomb', splash: spl, boom, look: boom > 12 ? 'deep' : 'he', model: 'bomb', t: 0, tr: this.fx.trail('bomb', 0) }); };
    const lead = (v, alt) => v * Math.sqrt(2 * alt / 22);
    if (k === 'sat') { this.scans.push({ x, z, r: p.r, until: this.t + 20 }); this.fx.ring(x, this.H(x, z) + .5, z, p.r, 0x9fe0ff, 1.6); }
    if (k === 'strike') for (let i = -1; i <= 1; i++) { const d = []; for (let j = 0; j < 4; j++) d.push([190 - lead(60, 26) + (j - 1.5) * 6 + i * 2 + (j * 5 + i * 3 + 6) % 4 * .5, bomb(260, 6, 4.8 + (j * 3 + i + 5) % 4 * .28)]); fly('f15', 60, 26, i * 8, d, 'il', { at: -4, side: i, rate: 1.3, bank: 1.15, time: 1.2, climb: i ? 3 : 6 }); }
    if (k === 'para') { const c = Math.cos(a), S = Math.sin(a), set = n => (X, Z) => { const p = this.nav.joined(X, Z, [this.hq.x, this.hq.z + 13]); return this.addU(n, p[0], p[1], 0); }; for (const i of [1, -1]) transport(this, x + c * 7 * i - S * (i < 0 ? 5 : 0), z - S * 7 * i - c * (i < 0 ? 5 : 0), a, i < 0 ? .3 : 0, [set('rifle'), set('spike')]); }
    if (k === 'cyber') { this.fx.ring(x, this.H(x, z) + .5, z, p.r, 0x58ffc8, 1.6); this.near(x, z, p.r, e => { if (e.team === 1 && (e.isB || e.kind === 'veh')) { e.off = this.t + 30; this.fx.ring(e.x, e.y + 1, e.z, e.r + 1, 0x58ffc8, 1.2); } }); for (const q of this.proj) if (q.cls === 'drone' && hyp(q.x - x, q.z - z) < p.r) this.popThreat(q); }
    if (k === 'tlam') for (let i = 0; i < 8; i++) this.later(i * .35, () => { const q = i / 8 * TAU, r = i ? 5 + (i % 3) * 3 : 0, X = this.m.sea ? 1 : clamp(bx - Math.sin(a) * 200, 1, this.size - 1), Z = clamp(bz + (i - 4) * 7, 1, this.size - 1), s = { type: 'cruise', team: 0, pal: 'us', src: null, x: X, y: this.H(X, Z) + 16, z: Z, tx: x + Math.cos(q) * r, tz: z + Math.sin(q) * r, sp: 46, alt: 15, h: Math.atan2(x - X, z - Z), wob: i, dmg: 430, vs: 'bomb', splash: 6, boom: 5.2, look: 'he', model: 'tomahawk', t: 0, tr: this.fx.trail('cruise', 0) }; this.proj.push(s); if (!(i % 3)) this.snd('rocket', x, z, .5); });
    if (k === 'b2') fly('b2', 44, 32, 0, [[190 - lead(44, 32), bomb(4600, 13, 14, 'us')]], 'us', { at: 6, side: 1, rate: .3, bank: .5, time: 3.2, climb: 0 });
    if (k === 'abrams') { const e = this.exitOf(this.hq.dead ? this.ents.find(q => q.team === 0) : this.hq); for (let i = 0; i < 3; i++) { const u = this.addU('abrams', e[0] + i * 5 - 5, e[1] + 6, 0); this.fx.dust(u.x, u.y, u.z, 4); } }
    const eta = { strike: L0 / 60 + .4, para: ARRIVE, b2: L0 / 44 + .6, tlam: hyp(x - bx, z - bz) / 46 + 5 }[k]; if (eta) this.aims.push({ k, x, z, r: p.r || (k === 'b2' ? 13 : 12), t0: this.t, until: this.t + eta });
    this.on('power', k, x, z); return null;
  }

  /** A transport lands along heading h at x, z, stands while it is unloaded, and leaves again. */
  landing(model, x, z, h, i, done) { this.flys.push({ model, pal: 'il', land: { x, z, i, done }, s: -230, pitch: 0, bank: 0, v: 0, down: 0, out: 0, wait: 8, x: x - Math.sin(h) * 230, z: z - Math.cos(h) * 230, y: 30 + this.H(x, z), h, L: 1, drops: [] }); }
  lander(f, dt) {
    const l = f.land, k = Math.abs(f.s);
    if (f.s < 0) { f.s = Math.min(0, f.s + Math.max(1.5, Math.min(30, Math.sqrt(26 * k))) * dt); if (f.s >= -20 && !f.down) { f.down = 1; this.snd('jet', f.x, f.z, .5); } }
    else if (f.wait > 0) { f.wait -= dt; if (f.wait < 4.5 && !f.out) { f.out = 1; for (let n = 0; n < 4; n++) (this.pallets ||= []).push({ x: l.x - 7 - n * 2.2, z: l.z + 2.5 + l.i * 2.3, until: this.t + 90 }); l.done(); } }
    else { f.v = Math.min(34, (f.v || 0) + 7 * dt); f.s += f.v * dt; if (f.s > 230) f.dead = true; }
    f.x = l.x + Math.sin(f.h) * f.s; f.z = l.z + Math.cos(f.h) * f.s; const g = this.H(clamp(f.x, 1, this.size - 1), clamp(f.z, 1, this.size - 1)); const up = FLY.strip(f, dt); f.y = f.s < 0 ? Math.max(g, (Math.min(1, k / 20) * (this.H(l.x, l.z) - g)) + g + up) : g + up;
  }

  // ---------- enemy ----------
  // buildings of a base that joins: the first four round the middle, more of them in rings further out; never in a zone, on a
  // road of the army, on an airfield or where they would shut somebody in
  outpost(o) {
    const at = [[0, 0], [20, 2], [-20, 4], [2, 19]]; for (let r = 18; r <= 44; r += 3) for (let q = 0; q < 16; q++) at.push([Math.sin(q * 2.4) * r, -Math.cos(q * 2.4) * r]);
    const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hyp(x - a[0] - dx * t, z - a[1] - dz * t); };
    const road = (x, z, r) => (this.m.armyRoads || []).some(q => q.pts.some((p, i) => i && seg(x, z, q.pts[i - 1], p) < q.w / 2 + r)), field = (x, z, w, d) => (this.m.fields || []).some(f => Math.abs(x - f[0]) < 21.5 + w / 2 && Math.abs(z - f[1]) < 15.5 + d / 2);
    for (const k of o.b) { const [w, d] = BLDS[k].s, ok = strict => at.find(p => { const [x, z] = this.snap(k, o.x + p[0], o.z + p[1]); return this.fits(k, x, z) && !this.fence?.hits(x, z, w, d) && !field(x, z, w, d) && zoneGap(this.zones, x, z) > hyp(w, d) / 2 + 6 && ![-1, 0, 1].some(a => [-1, 0, 1].some(b => this.zoneAt(x + a * w / 2, z + b * d / 2))) && (!strict || !road(x, z, Math.max(w, d) / 2 + .5) && !this.near2(x, z, Math.max(w, d) / 2 + 3) && !this.shutsIn(x, z, w, d)); }), p = ok(true) || ok(false); if (!p) continue; at.splice(at.indexOf(p), 1); this.addB(k, o.x + p[0], o.z + p[1], 0); }
    o.u.forEach((k, i) => this.addU(k, o.x + i % 6 * 4 - 10, o.z - 12 - (i / 6 | 0) * 4, 0)); this.fog(); this.on('outpost', o);
  }
  // does another building stand closer than r to its edge?
  near2(x, z, r) { return this.ents.some(e => { if (!e.isB || e.dead) return false; const [w, d] = e.def.s; return Math.abs(e.x - x) < w / 2 + r && Math.abs(e.z - z) < d / 2 + r; }); }
  // large map: an attacked front calls its reserves (its engineers mend the buildings, src/foe-works.js)
  fronts(dt) {
    const us = this.ents.filter(e => e.team === 1 && !e.dead && !e.isB && e.res && e.front);
    for (const b of this.ents) { if (b.team !== 1 || !b.isB || b.dead || !b.front) continue; const q = this.t - b.hitT; if (!this.works && q > 40 && b.hp < b.mhp) b.hp = Math.min(b.mhp, b.hp + b.mhp * .004 * dt); if (q > 6 || b.call > this.t) continue; b.call = this.t + 25; for (const u of us) if (u.front === b.front && (u.o === 'idle' || u.o === 'move') && hyp(u.x - b.x, u.z - b.z) > 14) this.go(u, b.x + (this.rnd() - .5) * 16, b.z + (this.rnd() - .5) * 16, 'amove'); }
  }
  // seconds to a launcher's next salvo. All launchers of the enemy fire together in one barrage, and it is quiet in between: every five minutes, on the big map every ten to eleven
  nextFire(b, l) { const P = this.m.period || 300, off = P > 400 ? { gaza: .375, leb: .39, syr: .405 }[b.front] ?? .38 : l.cls === 'ballistic' ? .5 : .45; let n = P - (this.t / P - off - Math.floor(this.t / P - off)) * P; if (n < P * .3) n += P; return n + this.rnd() * 5; }
  enemy(dt) {
    let m = this.m; const A = this.ai; A.pts = Math.max(A.pts, Math.min(A.pts + m.inc * this.D.inc * (1 + this.t / 1100) * dt, 5000));   // no endless savings: a broken front must not refill at once
    for (const b of this.ents) { const l = b.def.launch; if (!l || b.dead || b.team !== 1 || b.built < 1 || b.off > this.t) continue; if ((b.next -= dt) <= 0) { b.next = this.nextFire(b, l); b.fireT = this.t; this.barrage(l.cls, Math.round(l.n * (m.salvo || 1.5) * (b.extra ? .5 : 1)) + (l.n > 1 ? this.D.salvo || 0 : 0), b.x, b.z, b.y + 3, b.pal, b); } }
    // a salvo from far away is seen long before it arrives: first a warning, the sirens later
    if (this.econ && A.bar < m.barrage?.length && m.barrage[A.bar][3] && !(A.preT > this.t) && this.t >= m.barrage[A.bar][0] - 22) { A.preT = this.t + 90; this.pre = { from: m.barrage[A.bar][3], until: m.barrage[A.bar][0] + 24 }; this.on('prealert', this.pre.from); }
    if (m.barrage) while (A.bar < m.barrage.length && this.t >= m.barrage[A.bar][0]) { const [, c, n, f] = m.barrage[A.bar++], o = f && m.geo.offmap[f]; if (f) { this.on('from', f, c); this.ai.from = f; this.econ?.from(f); } this.barrage(c, Math.max(1, Math.round(n * (this.D.bar || 1))), o?.[0], o?.[1]); if (m.repeat && A.bar === m.barrage.length) { A.bar -= 3; const q = this.t + m.repeat - m.barrage[A.bar][0]; m = this.m = { ...m, barrage: m.barrage.map((e, i) => i < A.bar ? e : [e[0] + q, e[1], e[2] + 1, e[3]]) }; } }
    while (m.outposts && (A.post || 0) < m.outposts.length && this.t >= m.outposts[A.post || 0].t) { this.outpost(m.outposts[A.post || 0]); A.post = (A.post || 0) + 1; }
    if ((A.tick = (A.tick || 0) - dt) > 0) return; A.tick = m.tick || 2.2; if (m.cap) this.fronts(A.tick);
    const us = this.ents.filter(e => e.team === 1 && !e.dead && !e.isB), src = m.mixBy && this.ents.filter(e => e.isB && !e.dead && e.team === 1 && e.built >= 1 && e.off <= this.t && m.mixBy[e.front] && /^(ecamp|eworkshop|tunnel)$/.test(e.k));
    if (src && !A.want) A.wf = src.length ? this.pick(src).front : null; const mixed = m.mixBy?.[A.wf] || m.mix, mix = Object.keys(mixed);
    if (us.reduce((n, u) => n + !u.home, 0) < (m.cap || this.D.field || 14) * (A.big ? 2 : 1)) {   // guards at their posts do not count
      let s = 0; for (const k of mix) s += mixed[k]; let r = this.rnd() * s, k = mix[0]; for (const q of mix) if ((r -= mixed[q]) <= 0) { k = q; break; } k = A.want || k; if (UNITS[k].suicide && !this.mayCharge(k)) { k = 'militant'; A.want = null; } const d = UNITS[k];
      if (A.pts >= d.cost) { let p = null; if (d.sea) p = m.boats; else if (m.edge) p = this.pick(m.edge); else { let o; const S = this.ents.filter(e => !e.dead && e.team === 1 && e.built >= 1 && e.off <= this.t && (!src || e.front === A.wf) && !e.shaft && (e.k === d.from || e.k === 'tunnel' && d.kind === 'inf' && this.rnd() < .5)); if (S.length) { p = this.exitOf(o = this.pick(S)); A.pal = o.front; } } A.want = null; if (p) { A.pts -= d.cost; this.side = A.pal || null; const u = this.addU(k, p[0] + (this.rnd() - .5) * 5, p[1] + (this.rnd() - .5) * 5, 1); this.side = null; u.res = 1; if (d.suicide) A.sent[k] = this.t; if (m.edge) u.arr = 1; } } else A.want = k; }
    // after ten minutes every third wave is a large attack from two sides: announced a minute before, and followed by a longer calm
    if (!A.big && this.t > 600 && !m.survive && m.wave[2] && (A.wave + 1) % 3 === 0 && A.next - this.t < 60) { A.big = 1; A.next = this.t + 60; A.pts += m.inc * this.D.inc * 150; this.on('assault', 60); }
    if (this.t >= A.next) { const big = A.big; A.big = 0; A.wave++; A.next = this.t + m.wave[1] * this.D.wave * (.9 + this.rnd() * .3) * (big ? 1.5 : 1); const size = Math.round((m.wave[2] + A.wave * 1.1) * (this.diff === 'easy' ? .75 : 1) * (big ? 2 : 1)), ready = us.filter(u => u.res), fr = m.grand && ready.length ? this.pick(ready).front : null, pool = ready.filter(u => big || !fr || u.front === fr).sort((a, b) => big ? a.z - b.z : 0).slice(0, size); if (pool.length > 1) { const T = this.waveTarget(pool.find(u => !u.def.raider) || pool[0]); if (T) { for (const u of pool) u.res = 0; const land = pool.filter(u => u.lay === 'land'), sea = pool.filter(u => u.lay === 'sea'), half = big ? land.splice(land.length >> 1) : [], T2 = half.length && this.waveTarget(half[half.length - 1]);
      if (this.fence && half.length && T2) { const g = this.through(land, T); this.through(half, T2, g); } else this.through(land, T); this.move(land, T.x, T.z, 'amove'); this.tac.wave(land, T, fr, big); if (T2) this.move(half, T2.x, T2.z, 'amove'); if (sea.length) { const s = this.ents.find(e => e.team === 0 && e.kind === 'ship' && !e.dead); this.move(sea, s ? s.x : 40, s ? s.z : m.player[1], 'amove'); } this.on('wave', A.wave, pool.length, big ? null : fr, { x: pool[0].x, z: pool[0].z, to: T, big }); } } }
    for (const u of us) if (!u.res && !u.home && u.o === 'idle' && u.arr && !u.tgt) { u.arr = 0; const T = this.waveTarget(u); if (T) this.go(u, T.x + (this.rnd() - .5) * 8, T.z + (this.rnd() - .5) * 8, 'amove'); }
  }
  // ground attacks go for bases and outposts; air defence that stands alone beside a town is no goal of theirs
  // a wave comes through one gate, not always the same: any that is not much longer (not: the gate the other half takes)
  through(us, T, not) {
    const F = this.fence; if (!F || !us.length) return null; const u = us[0], r = F.at(u.x, u.z); if (!r || r === F.at(T.x, T.z)) return null; let L = F.ways(r, u.x, u.z, T.x, T.z); L = L.filter(q => q[1] < L[0][1] * 1.35 + 30); const M = L.filter(q => q[0] !== not), g = this.pick(M.length ? M : L)[0];
    for (const e of us) if (F.at(e.x, e.z) === r) { e.gt = g; e.gtT = this.t + 240; } return g;
  }
  waveTarget(u) { let b = null, bs = 1e9; if (u.def.raider) { for (const e of this.ents) if (e.team === 0 && !e.dead && e.def.role === 'truck' && !this.zoneAt(e.x, e.z)) { const s = hyp(e.x - u.x, e.z - u.z); if (s < bs) { bs = s; b = e; } } if (b) return b; } const lone = e => e.def.ad && !this.ents.some(o => o.team === 0 && o.isB && !o.dead && !o.def.ad && !o.def.civ && !o.def.econ && hyp(o.x - e.x, o.z - e.z) < 30); for (const e of this.ents) if (e.team === 0 && e.isB && !e.dead && !e.def.civ && !e.def.econ && !lone(e)) { const s = hyp(e.x - u.x, e.z - u.z) * (this.m.cap ? .85 + this.rnd() * .3 : .6 + this.rnd() * .8) * (e.def.civ ? 1.25 : 1); if (s < bs) { bs = s; b = e; } } return b || this.ents.find(e => e.team === 0 && !e.dead && !e.def.trade && !e.def.civ && !e.def.econ); }

  // ---------- fog & goals ----------
  // what the houses of the cities see hardly ever changes: worked out again only when one of them falls
  fogCity() {
    if (!this.m.cities) return; const V = this.vis, N = this.nav.N, n = this.ents.reduce((a, e) => a + (e.city !== undefined && !e.dead ? 1 : 0), 0);
    if (n !== this.cityN) { this.cityN = n; const L = {}; for (const e of this.ents) if (e.city !== undefined && !e.dead) { const r = 7, X = e.x / CELL, Z = e.z / CELL; for (let b = Math.max(0, Math.ceil(Z - 7.5)); b <= Math.min(N - 1, Z + 6.5); b++) for (let a = Math.max(0, Math.ceil(X - 7.5)); a <= Math.min(N - 1, X + 6.5); a++) if ((a + .5 - X) ** 2 + (b + .5 - Z) ** 2 <= r * r && L[b * N + a] !== 1) L[b * N + a] = 1; } this.cityL = Object.keys(L).map(Number); for (const i of this.cityL) this.seen[i] = 1; }
    for (let k = 0, L = this.cityL; k < L.length; k++) V[L[k]] = 2;
  }
  fog() {
    const V = this.vis, N = this.nav.N, seen = this.seen; V.set(seen); this.fogCity(); const sand = this.m.weather === 'sand' ? .85 : 1;
    const disc = (x, z, r) => { r /= CELL; const X = x / CELL, Z = z / CELL, z0 = Math.max(0, Math.ceil(Z - r - .5)), z1 = Math.min(N - 1, Math.floor(Z + r - .5)); for (let b = z0; b <= z1; b++) { const w = Math.sqrt(Math.max(0, r * r - (b + .5 - Z) ** 2)), a0 = Math.max(0, Math.ceil(X - w - .5)), a1 = Math.min(N - 1, Math.floor(X + w - .5)); if (a1 >= a0) { V.fill(2, b * N + a0, b * N + a1 + 1); seen.fill(1, b * N + a0, b * N + a1 + 1); } } };
    for (const e of this.ents) if (e.team === 0 && !e.dead && e.city === undefined) disc(e.x, e.z, e.built < 1 ? 8 : sightOf(e.k, e.def) * sand); this.scans = this.scans.filter(q => q.until > this.t); for (const q of this.scans) disc(q.x, q.z, q.r);
    for (const e of this.ents) if (e.isB && (!e.spot || e.team === 1 && e.sb !== e.built) && V[this.nav.cell(e.x, e.z)] === 2) { e.spot = true; e.sb = e.built; }
  }
  goals() {
    if (this.op) return this.op.goals();
    this.act2(); this.relief(); const G = this.m.goals; let all = true, tot = 0, cur = 0; for (const e of this.ents) if (e.def.civ && !e.dead) cur += e.hp; this.town = this.townMax ? cur / this.townMax : 1;
    this.gs = (this.truce && !this.m.truce ? [...G, { t: 'truce', n: 'הכרע לפני הפסקת האש' }] : G).map(g => { let ok = false, s = ''; if (g.t === 'kill') { tot = this.m.foes.filter(f => f.k === g.k).length; const n = this.ents.filter(e => !e.dead && e.team === 1 && e.k === g.k && !e.shaft && !e.extra).length; ok = n === 0; s = `${tot - n}/${tot}`; if (!ok) all = false; } else if (g.t === 'front') { tot = this.m.foes.filter(f => f.f === g.f && !f.k.startsWith('etower')).length; const n = this.ents.filter(e => !e.dead && e.isB && e.front === g.f && !e.shaft && !e.extra && !e.k.startsWith('etower')).length; ok = n === 0; s = `${tot - n}/${tot}`; if (!ok) all = false; } else if (g.t === 'survive') { const l = Math.max(0, this.m.survive - this.t); ok = l <= 0; s = `${l / 60 | 0}:${String(l % 60 | 0).padStart(2, '0')}`; if (!ok) all = false; } else if (g.t === 'town') s = Math.round(this.town * 100) + '%'; else if (g.t === 'truce') { const l = Math.max(0, this.truce.t - this.t); s = `${l / 60 | 0}:${String(l % 60 | 0).padStart(2, '0')}`; } return { n: g.n, ok, s, keep: g.t === 'town' || g.t === 'base' || g.t === 'truce' }; });
    if (this.ended) return; if (this.truce) this.course(); if (this.ended) return; const alive = this.ents.some(e => e.team === 0 && !e.dead && (e.k === 'hq' || e.k === 'd9' || e.isB && e.def.prod && !e.def.econ)); let why = null;
    if (this.townMax && this.town < .3) why = 'היישובים נפגעו קשה מדי'; else if (!alive) why = 'הבסיס אבד'; else if (G.some(g => g.t === 'base') && this.hq.dead) why = 'המפקדה נפלה';
    if (why) this.finishGame(false, why); else if (all) this.finishGame(true, 'כל היעדים הושגו');
  }
  // long war: help comes when a base falls or the HQ is in danger, and a cease-fire ends it at a set time
  course() {
    const m = this.m, W = this.war ||= { up: {}, help: 0, said: 0 }, c = m.comeback, holds = ([, x, z]) => this.ents.some(e => e.team === 0 && e.isB && !e.dead && !e.def.civ && !e.def.econ && hyp(e.x - x, e.z - z) < 50), B = c ? m.geo.bases : [], news = (key, title, text, at, prio) => this.on('news', { key, kind: 'home', title, text, x: at?.[1], z: at?.[2], prio });
    const help = () => { if (W.help >= c.max) return; W.help++; this.money += c.cash; this.stats.earned += c.cash; const to = B.filter(holds).sort((a, b) => (W.up[b[0]] === 'hit') - (W.up[a[0]] === 'hit') || hyp(a[1] - m.player[0], a[2] - m.player[1]) - hyp(b[1] - m.player[0], b[2] - m.player[1]))[0]; if (!to) return; const p = this.nav.near(to[1], to[2] + 16) || [to[1], to[2]]; c.units.forEach((u, i) => this.addU(u, p[0] + (i % 4) * 4 - 6, p[1] + (i / 4 | 0) * 5, 0)); news('comeback', 'תגבורת חירום הגיעה ל' + (to[0] === 'המפקדה' ? 'מפקדה' : to[0]), 'כוחות רעננים ותקציב חירום הועברו לבלימה', to, 3); };
    for (const b of B) { const h = holds(b); if (h) { if (!W.up[b[0]]) W.up[b[0]] = 'up'; } else if (W.up[b[0]] && W.up[b[0]] !== 'down') { W.up[b[0]] = 'down'; this.on('basefall', { n: b[0], x: b[1], z: b[2] }); news('basefall', b[0] + (b[0] === 'המפקדה' ? ' נפלה' : ' נפל'), 'תגבורת חירום בדרך', b, 3); help(); } }
    if (c && !this.hq.dead && this.hq.hp < this.hq.mhp * .5 && !W.hq) { W.hq = 1; help(); }
    const left = this.truce.t - this.t; if (left < 300 && !W.said) { W.said = 1; news('truce_soon', 'הפסקת אש תיכנס לתוקף בעוד חמש דקות', 'ההישגים בשטח יקבעו את תוצאת המערכה', null, 3); }
    if (left > 0) return; const F = m.foes.filter(f => !f.k.startsWith('etower')).length, n = this.ents.filter(e => !e.dead && e.isB && e.team === 1 && !e.extra && !e.k.startsWith('etower')).length, won = !this.hq.dead && 1 - n / F >= this.truce.share;
    this.finishGame(won, won ? 'הפסקת אש: רוב יעדי האויב הוכרעו' : this.hq.dead ? 'הפסקת אש: המפקדה לא שרדה' : 'הפסקת אש: רוב יעדי האויב עוד עומדים', 1);
  }
  // small maps: with no way left to earn and no money to restore it nothing could happen any more, so twice in a battle emergency money comes
  relief() {
    if (this.econ || this.m.survive || this.ended || this.hq.dead) return; const own = this.ents.filter(e => e.team === 0 && !e.dead), C = own.filter(e => e.k === 'supply');
    if (C.length && (own.some(e => e.k === 'truck') || C.some(e => e.built < 1 || e.q.length))) { this.earns = 1; return; }
    if (!this.earns || this.money >= (C.length ? UNITS.truck : BLDS.supply).cost || (this.reliefN || 0) >= 2) return; this.reliefN = (this.reliefN || 0) + 1; this.earns = 0; this.money += 2500; this.stats.earned += 2500; this.on('msg', 'תקציב חירום: 2,500 לשיקום האספקה', 'good', this.hq);
  }
  // a second act (mission.act2): when the last site of the kind `after` has fallen, new sites open and new goals are added
  act2() {
    const m = this.m, a = m.act2; if (!a || !m.foes.some(f => f.k === a.after) || this.ents.some(e => e.team === 1 && !e.dead && !e.extra && e.k === a.after)) return;
    // a site never opens inside the player's base: then the next place of its list is taken
    const F = a.foes.map(L => { const [x, z] = L.at.find(p => !this.ents.some(e => e.team === 0 && !e.dead && e.isB && hyp(e.x - p[0], e.z - p[1]) < 32)) || L.at[L.at.length - 1]; return { k: L.k, x, z }; });
    this.m = { ...m, act2: null, foes: [...m.foes, ...F], goals: [...m.goals, ...a.goals] };
    for (const f of F) { const b = this.addB(f.k, f.x, f.z, 1, 1, true); b.hp = b.mhp = Math.round(b.def.hp * (m.bhp || 1.85 + this.lvl * .1) * (this.diff === 'easy' ? .85 : 1)); for (let i = 0; i < 4; i++) { const u = this.addU(['militant', 'kornet'][i % 2], b.x + Math.cos(i * 1.7) * (b.r + 4), b.z + Math.sin(i * 1.7) * (b.r + 4), 1); u.home = [u.x, u.z]; } this.scans.push({ x: b.x, z: b.z, r: 14, until: this.t + 8 }); }
    this.on('act', a, F);
  }
  econCmd(k, arg) { return this.econ ? this.econ.cmd(k, arg) : 'לא זמין בזירה הזו'; }
  finishGame(win, why, most = 3) { const s = win ? Math.min(most, 1 + ((this.townMax ? this.town > .75 : !this.hq.dead && this.hq.hp > this.hq.mhp * .6) ? 1 : 0) + (this.stats.civ <= Math.max(1, Math.round(this.homes * .2)) && this.stats.lost <= (25 + this.lvl * 3) * (this.m.grand ? 3 : 1) ? 1 : 0)) : 0; this.ended = { win, why, stars: s, time: this.t }; this.on('end', this.ended); }

  // ---------- main step ----------
  step(dt) {
    if (this.ended && this.t - this.ended.time > 6) return; this.t += dt; this.dt = dt; if (this.fence && !(this.gateT > this.t)) { this.gateT = this.t + 1; this.fence.count(this.ents); } if (this.fence) this.fence.line(this.ents); this.heat = Math.max(0, this.heat - dt * .045); this.rehash();
    for (let i = 0; i < this.jobs.length; i++) if (this.jobs[i].t <= this.t) { const j = this.jobs[i]; this.jobs.splice(i--, 1); j.f(); }
    let gen = 4, use = 0; for (const e of this.ents) if (e.isB && e.team === 0 && !e.dead && e.built >= 1) { const p = e.def.econ && e.shut ? 0 : e.def.pw || 0; if (p > 0) gen += p; else use -= p; } this.pwGen = gen; this.pwUse = use; const low = use > gen; if (low && !this.lowPower) this.on('msg', 'מחסור בחשמל: בנה תחנת כוח', 'bad'); this.lowPower = low;
    for (let n = 0; n < 5 && this.pathQ.length; n++) { const u = this.pathQ.shift(); u.pend = false; if (u.dead || !u.want) continue; const p = this.fence && u.lay === 'land' ? this.fence.path(u, u.want[0], u.want[1], this.t) : this.nav.path(u.x, u.z, u.want[0], u.want[1], u.lay); const X = u.want; u.want = null; u.path = p; u.pi = 0; const E = u.esc; u.esc = 0; if (p?.partial && u.team === 0 && u.lay === 'land' && !u.def.alt && (E || !(u.esT > this.t))) { u.esT = this.t + 6; this.descend(u, X); } }
    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i]; if (e.dead) continue; if (!e.isB) { if (e.def.trade) continue; if (e.off > this.t) { e.sp = 0; continue; } this.unit(e, dt); continue; }
      if (e.cap && this.t - e.cap.t > .5 && (e.cap.k -= dt * .05) <= 0) e.cap = null;
      if (e.def.pile && !this.econ && e.amount < 5000) e.amount += 4 * dt;   // small maps: an empty depot slowly fills again
      if (e.built < 1 || e.def.neutral) continue; const d = e.def;
      if (e.off <= this.t) {
        if (d.w && !(e.team === 0 && this.lowPower && this.rnd() < .5)) { this.gun(e, dt); if ((e.acq -= dt) <= 0) { e.acq = .4; e.tgt = this.acquire(e, d.w); } if (e.tgt) { if (this.okTgt(e, e.tgt)) this.engage(e, e.tgt, dt); else e.tgt = null; } }
        if (d.ad) this.defend(e, d.ad, dt); if (d.laser) this.laser(e, d.laser, dt);
      }
      if (e.team) continue; if (d.income) { const v = d.income * INCOME * (1 - this.loss.now) * dt; this.money += v; this.stats.earned += v; }
      if (e.q.length) { const q = e.q[0]; q.t -= dt * (this.lowPower ? .5 : 1); if (q.t <= 0) { e.q.shift(); this.finish(e, q); } }
      if (d.heal && !(e.mt > this.t)) { e.mt = this.t + 1; this.near(e.x, e.z, d.r + 9, o => { if (o.team === 0 && o.kind === d.heal && o.hp < o.mhp) o.hp = Math.min(o.mhp, o.hp + o.mhp * .035); }); }
      if (e.rep && e.hp < e.mhp) { const c = d.cost * .006 * dt * 3; if (this.money > c) { this.money -= c; e.hp = Math.min(e.mhp, e.hp + e.mhp * .03 * dt); } } else e.rep = false;
    }
    for (const e of this.ents) if (!e.dead && !e.isB && e.def.ad) this.defend(e, e.def.ad, dt);
    for (let i = 0; i < this.proj.length; i++) if (!this.proj[i].dead) this.stepProj(this.proj[i], dt);
    let j = 0; for (const p of this.proj) if (!p.dead) this.proj[j++] = p; this.proj.length = j; j = 0; for (const e of this.ents) if (!e.dead) this.ents[j++] = e; this.ents.length = j;
    for (const f of this.flys) { if (f.land) { this.lander(f, dt); continue; } if (f.rope) { fly(f, dt, this); continue; } f.t += dt; FLY.pass(f, dt); while (f.drops.length && f.t * f.sp >= f.drops[0][0]) f.drops.shift()[1](f); if (f.t > f.T) { f.dead = true; f.tr?.end(); } } this.flys = this.flys.filter(f => !f.dead); if (this.pallets?.length && this.pallets[0].until < this.t) this.pallets.shift();
    if (!this.ended) { if (this.op) this.op.step(dt); else { this.enemy(dt); this.tac.step(dt); this.chg?.step(dt); this.works?.step(dt); } this.econ ? this.econ.step(dt) : this.loss?.step(dt); this.sea?.step(dt); } this.alert.step(dt); this.siren = this.proj.some(p => p.cls && p.danger && p.team === 1 && (p.cls !== 'drone' || p.t < 10)) && this.danger > this.t - 6 || !!this.op && this.op.siren > this.t;
    if ((this.fogT -= dt) <= 0) { this.fogT = .25; this.fog(); this.on('fog'); } if ((this.goalT -= dt) <= 0) { this.goalT = .5; this.goals(); }
  }
}
