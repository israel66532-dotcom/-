// The war at sea: attacks on gas platforms and merchant ships, the player's ships that guard them, and what a hit costs.
// Rules only, no graphics (effects go through sim.fx). Uses the sim's own random generator, so battles stay repeatable.
import { INCOME } from './losses.js';
import { UNITS } from './data.js';
import { curve, at } from './econ.js';
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, angd = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// one attack after another; from the fourth on they are mixed, and a missile ship may come with them
const ORDER = ['boats', 'missiles', 'drones', 'air', 'ship', 'boats', 'drones'];
const NAME = { boats: 'סירות תקיפה', missiles: 'טילי חוף-ים', drones: 'סירות נפץ ללא צוות', air: 'כטב"מים', ship: 'ספינת טילים' };
const CRUISE = { cls: 'cruise', n: 1, dmg: 440, splash: 4, speed: 24, scatter: 0, model: 'missile' }, DRONE = { cls: 'drone', n: 1, dmg: 300, splash: 4, speed: 12, scatter: 0, model: 'shahed' };
const HULL = { boat: [3.4, 1.3], dboat: [3.4, 1.3], patrol: [4.3, 1.3], saar: [9.8, 2.2], mship: [9.8, 2.2] };   // half the length and half the width as drawn
export const LOST = .32;            // below this share of its strength a ship is disabled and nobody shoots at it any more
const WARN = 40, CUT = 120;         // seconds of warning; seconds the insurers keep traffic low after a merchant ship was hit

export class Sea {
  constructor(sim) {
    const m = sim.m, v = this.v = m.naval; this.s = sim; this.n = 0; this.now = null; this.acc = 0; this.fxT = 0; this.ships = []; this.cut = 0; this.wins = 0; this.lost = 0; this.next = v.first * sim.D.wave; this.calm = 0; this.big = 0;
    // small theatres have no economy (sim.econ): their platform and passing merchant ships are kept here
    this.rigs = sim.econ ? sim.econ.sites.filter(q => q.k === 'crig').map(q => ({ e: q.e, n: q.n })) : (v.rigs || []).map(([x, z, n]) => { const e = sim.addT('crig', x, z, 0, 0); e.name = n; return { e, n, own: 1, state: 'open' }; });
    this.lanes = sim.econ ? [] : (v.lanes || []).map((p, i) => ({ c: curve(p), next: 8 + i * 45, n: i }));
  }
  // ---------- which civil thing is where ----------
  civil() { return (this.s.econ ? this.s.econ.ships.filter(q => !q.fish && q.state !== 'leave') : this.ships).map(q => q.e); }
  fair(e) { const S = this.s.size; return e && !e.dead && !e.lame && e.k !== 'tferry' && e.hp > e.mhp * LOST && (e.isB ? !this.s.econ?.rigOff : e.x > 12 && e.z > 12 && e.x < S - 12 && e.z < S - 12 && !this.docked(e)); }
  docked(e) { const q = this.s.econ?.ships.find(q => q.e === e); return !!q && (q.state === 'dock' || q.lane?.astern || q.on.len - q.d < 60); }
  aimAt(kind) {
    const s = this.s, R = this.rigs.map(r => r.e).filter(e => this.fair(e)), C = this.civil().filter(e => this.fair(e)), ship = this.n % 2 === 1; if (!R.length && !C.length) return null;
    if ((ship || !R.length) && C.length) { let b = null, bs = -1e9; for (const e of C) { const v = Math.min(this.left(e), 200) + s.rnd() * 40; if (v > bs) { bs = v; b = e; } } return b; } return R.length ? s.pick(R) : null;
  }
  left(e) { const q = this.s.econ?.ships.find(q => q.e === e); return q ? q.on.len - q.d : e.way ? e.way.len - e.wd : 0; }
  nameOf(e) { return e.name || e.def.n; }

  // ---------- attacks ----------
  // a front sends boats only while it still fights; where the attack starts, in open water
  sources() { const s = this.s; return (this.v.from || []).filter(r => s.ents.some(e => e.team === 1 && e.isB && !e.dead && (!r.f || e.front === r.f) && !e.k.startsWith('etower'))); }
  // the largest ground attack and an attack at sea never come together: none starts from three minutes before to a minute after it
  ground() { const s = this.s, A = s.ai, W = s.m.wave; if (A.big) this.big = 1; else if (this.big) { this.big = 0; this.calm = s.t + 60; } return !!A.big || s.t < this.calm || A.preT > s.t || !s.m.survive && !!W[2] && (A.wave + 1) % 3 === 0 && A.next > 600 && A.next - s.t < 190; }
  // the lane to a port that is nearest to where the attack starts, while its port is open
  near(f) { const L = this.s.econ.lanes.filter(l => !l.astern && !l.off && !l.bad).map(l => { const p = at(l.in, l.in.len / 2); return [hyp(p[0] - f.x, p[1] - f.z), l]; }).sort((a, b) => a[0] - b[0]); return L[0]?.[1]; }
  plan() {
    const s = this.s, R = this.sources(); if (!R.length || this.ground()) { this.next = s.t + 12; return; } const kind = ORDER[this.n % ORDER.length], from = R[this.n % R.length], own = this.lanes[0], ln = own || s.econ && this.n % 2 && this.near(from), lane = ln && (ln.c || ln.in), t = lane ? { x: lane.p[lane.p.length >> 1][0], z: lane.p[lane.p.length >> 1][1], name: own ? 'נתיב השיט' : 'נתיב השיט אל ' + ln.site.n } : this.aimAt(kind); if (!t) { this.next = s.t + 10; return; }
    const hard = { easy: .7, normal: 1, hard: 1.3 }[s.diff] || 1, k = this.v.k || 1, n = Math.max(1, Math.round((({ boats: 3, missiles: 3, drones: 2, air: 3, ship: 1 })[kind] + this.n * .45) * hard * k)), A = this.now = { n: kind === 'ship' ? 1 : Math.min(n, 8), kind, name: NAME[kind], e: t, tn: this.nameOf(t), x: t.x, z: t.z, from: { x: from.x, z: from.z }, f: from.f || null, eta: WARN, at: s.t + WARN, units: [], left: 0, hurt: 0, go: 0, hits: new Set() };
    if (this.n >= 4 && kind !== 'boats') A.extra = Math.min(4, 1 + ((this.n - 4) / 3 | 0)); if (kind === 'ship') A.left = 3 + Math.round(this.n / 3); this.n++;
    // passing ships cross a small map in a minute and a half: a convoy is on its way when the attack begins
    if (lane) { A.e = null; if (own) this.lanes.forEach((l, i) => { l.next = i ? WARN - 14 : 4; }); else { const k = ['tcontainer', 'tcargo', 'ttanker'][this.n % 3]; s.later(WARN - 14, () => { if (!ln.off) s.econ.sail(ln, k); }); } this.cut = 0; }
    s.on('seawarn', A); s.on('news', { key: 'sea_warn', kind: 'sea', title: `${A.name} בדרך אל ${A.tn}`, text: 'חיל הים נערך להגנה', x: t.x, z: t.z, prio: 3 });
  }
  spawn(k, i, A) { const s = this.s; s.side = A.f; const u = s.addU(k, A.from.x + (i % 3) * 7 - 7, A.from.z + (i / 3 | 0) * 9, 1); s.side = null; u.raid = 1; u.arr = 0; u.oa = i * 2.4; A.units.push(u); return u; }
  start(A) {
    const s = this.s; A.go = 1; A.t0 = s.t; if (!this.fair(A.e)) this.retarget(A, 1); if (!A.e) { this.now = null; this.next = s.t + 45; return; }
    if (A.kind === 'boats') for (let i = 0; i < A.n; i++) this.spawn('boat', i, A); if (A.kind === 'drones') for (let i = 0; i < A.n; i++) this.spawn('dboat', i, A); if (A.kind === 'ship') this.spawn('mship', 0, A); for (let i = 0; i < (A.extra || 0); i++) this.spawn('boat', i + 3, A);
    if (A.kind === 'missiles' || A.kind === 'air') { A.left = A.n; A.gap = 3; } s.on('seago', A);
  }
  // at the start: the ship with the longest way before it, away from the attackers. Later only something close by: a ship that reached its port is saved
  retarget(A, first) { let b = null, bd = first ? 1e9 : 110; const x = A.x, z = A.z, S = this.s.econ ? 1 : 0; for (const e of [...this.rigs.map(r => r.e), ...this.civil()]) if (this.fair(e)) { const d = first ? 500 - this.left(e) - Math.min(120, hyp(e.x - A.from.x, e.z - A.from.z)) + (e.isB ? 400 : S * hyp(e.x - x, e.z - z)) : hyp(e.x - x, e.z - z); if (d < bd) { bd = d; b = e; } } A.e = b; if (b) { A.x = b.x; A.z = b.z; A.tn = this.nameOf(b); } return b; }
  // from a site of the enemy nearest to the target, or from the missile ship
  shoot(A) {
    const s = this.s, t = A.e, c = A.kind === 'air' ? DRONE : CRUISE; let o = null, bd = 1e9; if (A.kind === 'ship') { o = A.units.find(u => u.k === 'mship' && !u.dead); if (!o) A.left = 0; if (!o || hyp(o.x - t.x, o.z - t.z) > 130) return false; } else for (const e of s.ents) if (e.team === 1 && e.isB && !e.dead && !(e.off > s.t) && (!A.f || e.front === A.f)) { const d = hyp(e.x - t.x, e.z - t.z); if (d < bd) { bd = d; o = e; } } if (!o) { A.left = 0; return false; }
    const p = s.launch(c, o.x, o.y + 3, o.z, t.x, t.z, o.pal); p.tgtE = t; p.hitE = t; p.boom = 3.4; if (c.cls === 'cruise') { p.hp = 42; p.low = 1; p.alt = 4; } o.fireT = s.t; s.fx.smokePuff(o.x, o.y + 2, o.z, 3, .3, 2.6, 1.6); s.fx.muzzle(o.x, o.y + 3, o.z, p.h, 2.4); s.snd('missile', o.x, o.z); s.scans.push({ x: o.x, z: o.z, r: 6, until: s.t + 4 }); s.fogT = 0; return true;
  }
  run(A, dt) {
    const s = this.s; if (!A.go) { if (A.e && this.fair(A.e)) { A.x = A.e.x; A.z = A.e.z; } if (s.t >= A.at) this.start(A); return; }
    const flying = s.proj.some(p => p.tgtE && !p.dead), fight = A.units.filter(u => !u.dead);
    if (!A.off && A.e && !this.fair(A.e) && !(A.e.isB ? A.e.hp <= A.e.mhp * LOST : A.e.lame) && !this.retarget(A)) A.off = 1; if (A.e) { A.x = A.e.x; A.z = A.e.z; }
    if (!A.off && A.e && (A.e.lame || A.e.hp <= A.e.mhp * LOST)) A.off = 1; if (s.t - A.t0 > 150) A.off = 1;
    if (A.left > 0 && !A.off && (A.gap = (A.gap || 0) - dt) <= 0) { A.gap = 1; if (this.shoot(A)) { A.left--; A.gap = A.kind === 'air' ? 2 : A.kind === 'ship' ? 9 : 4.5; } }
    if (A.kind === 'ship' && A.left <= 0 && !flying) A.off = 1; if (A.off) A.left = 0;
    for (const u of fight) this.enemy(u, A, dt);
    if (!fight.length && !flying && A.left <= 0) this.finish(A);
  }
  // boats keep moving round their target while they fire; a boat without crew runs straight at it; the missile ship stays far out
  enemy(u, A, dt) {
    const s = this.s, t = A.e; if (A.off) { if (!u.flee) { u.flee = s.t; const p = s.nav.near(A.from.x, A.from.z, 'sea') || [A.from.x, A.from.z]; s.go(u, p[0], p[1], 'move'); } if (hyp(u.x - A.from.x, u.z - A.from.z) < 14 || s.t - u.flee > 70) { s.remove(u); s.on('gone', u); } return; }
    const d = hyp(t.x - u.x, t.z - u.z), a = Math.atan2(u.x - t.x, u.z - t.z);
    if (u.k === 'dboat') { const R = (t.isB ? t.r + 3 : 5.5) + u.r; if (d < R || this.along(t, u) < 3.4) { this.blast(u, t); return; } if (!(u.aim2 > s.t)) { u.aim2 = s.t + 1.2; s.go(u, t.x, t.z, 'move'); } return; }
    if (u.aim2 > s.t) return; u.aim2 = s.t + 2.2; const far = u.k === 'mship' ? 92 : 17 + (t.def.len || t.r * 2) * .25; if (u.k === 'mship' && Math.abs(d - far) < 16) { if (u.o !== 'idle') s.stop([u]); return; }
    const b = a + (d < far + 9 && u.k !== 'mship' ? .75 * (u.id % 2 ? 1 : -1) : 0), p = s.nav.near(t.x + Math.sin(b) * far, t.z + Math.cos(b) * far, 'sea'); if (p) s.go(u, p[0], p[1], 'move');
  }
  blast(u, t) { const s = this.s; s.remove(u); s.on('die', u); s.fx.explosion(u.x, s.world.waterY + .6, u.z, 5.5, 'ground', 'metal'); s.snd('explosion_l', u.x, u.z); s.dmg(t, 360 * s.D.dmg, 'he', u); s.near(u.x, u.z, 6, e => { if (e !== t && e.team === 0 && !e.def.alt) s.dmg(e, 170 * s.D.dmg, 'he', u); }); }
  // how far a point is from the hull of a long ship
  along(t, u) { if (t.isB) return Math.max(Math.abs(u.x - t.x), Math.abs(u.z - t.z)) - t.def.s[0] / 2; const S = Math.sin(t.h), C = Math.cos(t.h), L = (t.def.len || t.r * 2) / 2 - 1.5, f = clamp((u.x - t.x) * S + (u.z - t.z) * C, -L, L); return hyp(u.x - t.x - S * f, u.z - t.z - C * f) - 1.6; }
  finish(A) {
    const s = this.s, win = A.hurt < .22 && ![...A.hits].length, bonus = win ? Math.round((150 + 40 * this.n) / 10) * 10 : 0; this.now = null; this.next = s.t + (this.v.every || 270) * s.D.wave * (.9 + s.rnd() * .25); if (win) { this.wins++; s.money += bonus; s.stats.earned += bonus; s.econ?.note('הגנה על הים', bonus); } else this.lost++;
    const o = { win, bonus, name: A.tn, x: A.x, z: A.z, kind: A.kind }; s.on('seaend', o); s.on('news', { key: win ? 'sea_won' : 'sea_lost', kind: 'sea', title: win ? `התקיפה בים נהדפה: ${A.tn} ללא פגיעה קשה` : `${A.tn}: הצוותים חולצו, מתקנים את הנזק`, text: win ? 'חיל הים שומר על הנתיבים' : 'ההכנסה מהים יורדת עד סוף התיקון', x: A.x, z: A.z, prio: 2 });
  }

  // ---------- what a hit does ----------
  // damage to a platform or merchant ship (called by Econ.hit too). Nothing here is ever lost for good, and all crews are rescued
  struck(e, a) { const A = this.now; if (A?.go && e === A.e) A.hurt += a / e.mhp; if (e.k === 'crig' && e.hp < e.mhp * .6) this.tell(e, 'crig'); }
  tell(e, k) {
    const s = this.s; if (e.told > s.t) return; e.told = s.t + 90; this.now?.hits.add(e); const E = s.econ, per = k === 'crig' ? E ? E.sectors.find(q => q.k === 'crig')?.full || 0 : this.v.pay || 0 : E ? Math.round((E.sectors.find(q => q.k === 'cport')?.full || 0) * .5) : Math.round(e.def.pay * .4 * 60 / 90), o = { k, n: this.nameOf(e), name: this.nameOf(e), x: e.x, z: e.z, perMin: Math.round(per), amount: Math.round(per), until: s.t + (k === 'crig' ? 140 : CUT) };
    s.on('econhit', o); if (!E) s.loss.extra.push({ k: 'sea', name: o.n, amount: o.amount, until: o.until }); s.on('msg', k === 'crig' ? `${o.n} בוערת. ההכנסה מהגז נעצרת עד סוף התיקון` : `${o.n} נפגעה. הצוות חולץ, והאונייה נגררת לאט`, 'bad', e);
  }
  /** A merchant ship is disabled: it goes on slowly under tow, and other ships stay away for a while. */
  lame(e) { if (e.lame || e.k === 'tfishing') return; e.lame = 1; this.cut = this.s.t + CUT; this.tell(e, 'ship'); }
  hit(e, a) { const s = this.s; e.hp = Math.max(e.mhp * (e.isB ? .02 : .08), e.hp - a); e.hitT = s.t; this.struck(e, a); if (!e.isB && e.hp <= e.mhp * LOST) this.lame(e); }

  // ---------- the player's ships ----------
  /** Order: go with this merchant ship, or stay beside this platform or port. */
  canGuard(us, t) { return !!t && t.team === 0 && !t.dead && (t.def.trade || t.k === 'crig' || t.k === 'cport') && us.some(u => u.kind === 'ship' && u.team === 0 && u.def.w); }
  guard(us, t) { const L = us.filter(u => u.kind === 'ship' && u.team === 0 && u.def.w && !u.dead); for (const u of L) { u.wq = null; u.guard = t; u.post = null; u.duty = 1; u.tgt = null; u.o = 'idle'; u.path = null; u.aim2 = 0; } return L; }
  free(us) { for (const u of us) if (u.guard || u.post || u.duty) { u.guard = null; u.post = null; u.duty = 0; } }
  // the i-th nearest enemy: ships that guard together do not all fire at the same one
  threat(x, z, r, i = 0) { const L = this.foes.map(e => [hyp(e.x - x, e.z - z), e]).filter(q => q[0] < r).sort((a, b) => a[0] - b[0]); return L.length ? L[Math.min(i, 2) % L.length][1] : null; }
  own(u, i) {
    const s = this.s; if (u.o === 'hold' || u.wq?.length) return; if ((u.o === 'attack' || u.o === 'move' || u.o === 'amove') && !u.duty) { u.post = null; return; }
    let g = u.guard; if (g && (g.dead || g.gone)) { g = u.guard = this.civil().filter(e => !this.docked(e)).sort((a, b) => hyp(a.x - u.x, a.z - u.z) - hyp(b.x - u.x, b.z - u.z))[0] || null; if (!g) u.post = [u.x, u.z]; } if (!g && !u.post) u.post = [u.x, u.z];
    const X = g ? g.x : u.post[0], Z = g ? g.z : u.post[1], T = this.threat(X, Z, u.k === 'saar' ? 105 : 76, i) || this.threat(u.x, u.z, 40);
    if (T) { u.duty = 1; if (u.aim2 > s.t) return; u.aim2 = s.t + 1.6; const R = u.def.w.range, d = hyp(T.x - u.x, T.z - u.z); if (T.k === 'dboat' || d > R * .8 || u.k === 'saar') { u.o = 'attack'; u.tgt = T; u.path = null; u.rp = 0; } else { const a = Math.atan2(u.x - T.x, u.z - T.z) + (u.id % 2 ? .6 : -.6), p = s.nav.near(T.x + Math.sin(a) * R * .65, T.z + Math.cos(a) * R * .65, 'sea'); if (p) s.go(u, p[0], p[1], 'move'); u.duty = 1; } return; }
    if (u.o === 'attack' && u.duty) { u.o = 'idle'; u.tgt = null; u.path = null; }
    if (!u.duty && !g || u.aim2 > s.t) return; u.aim2 = s.t + 1.5; let p;
    if (!g) p = u.post; else if (g.isB) { const A = this.now, out = A?.e === g && !A.off, a = out ? Math.atan2(A.from.x - g.x, A.from.z - g.z) + (i % 2 ? -1 : 1) * (i + 1 >> 1) * .5 : i * 2.2 + g.id, R = g.r + (g.k === 'cport' ? 22 : out ? 20 : 11); p = [g.x + Math.sin(a) * R, g.z + Math.cos(a) * R]; } else { const w = (i % 2 ? 1 : -1) * (9 + u.r), f = 6 - (i >> 1) * 13 + g.sp * 1.6, S = Math.sin(g.h), C = Math.cos(g.h); p = [g.x + S * f + C * w, g.z + C * f - S * w]; }
    const q = s.nav.near(clamp(p[0], 3, s.size - 3), clamp(p[1], 3, s.size - 3), 'sea'), d = q ? hyp(q[0] - u.x, q[1] - u.z) : 0; if (d > (g ? 5 : 8)) { s.go(u, q[0], q[1], 'move'); u.duty = 1; } else if (!g) u.duty = 0;
  }
  // hulls keep clear of the shore and of the long civil ships
  keepOff(u, dt) {
    const s = this.s, N = s.nav, R = u.r * .95 + 1.6; let px = 0, pz = 0; for (let i = 0; i < 8; i++) { const a = i * .785, x = u.x + Math.sin(a) * R, z = u.z + Math.cos(a) * R; if (x > 0 && z > 0 && x < s.size && z < s.size && !N.free(x, z, 'sea')) { px -= Math.sin(a); pz -= Math.cos(a); } }
    { const L = (u.def.len || u.r * 2) * .42 + .7, S = Math.sin(u.h) * L, C = Math.cos(u.h) * L, W = s.world.land, dry = (x, z) => x > 0 && z > 0 && x < s.size && z < s.size && W[N.cell(x, z)], a = dry(u.x + S, u.z + C), b = dry(u.x - S, u.z - C); if (a !== b) { const q = a ? -2 : 2; px += S * q; pz += C * q; } }      // a turn must not swing the stern over the quay
    // bow, middle and stern of this hull against the civil ships and the other warships: nobody lies in another one
    const [L, B] = HULL[u.k] || [u.r, 1.4], su = Math.sin(u.h), cu = Math.cos(u.h);
    for (const q of [-.85, 0, .85]) {
      const x = u.x + su * L * q, z = u.z + cu * L * q;
      if (u.k !== 'dboat') for (const t of this.hulls) { const S = Math.sin(t.h), C = Math.cos(t.h), X = x - t.x, Z = z - t.z, f = X * S + Z * C, w = X * C - Z * S, W = 2.4 + B; if (Math.abs(f) < t.def.len / 2 + B && Math.abs(w) < W) { const g = (w < 0 ? -1 : 1) * 1.6; px += C * g; pz -= S * g; } }
      for (const G of [this.fleet, this.foes]) for (const o of G) if (o !== u && hyp(o.x - u.x, o.z - u.z) < 22) { const [M, D] = HULL[o.k] || [o.r, 1.4], S = Math.sin(o.h), C = Math.cos(o.h), f = clamp((x - o.x) * S + (z - o.z) * C, -M, M); let X = x - o.x - S * f, Z = z - o.z - C * f, d = hyp(X, Z); const W = B + D + .5; if (d < W) { if (d < .1) { X = u.id < o.id ? C : -C; Z = u.id < o.id ? -S : S; d = 1; } px += X / d * (W - d); pz += Z / d * (W - d); } }
    }
    if (!px && !pz) return; const k = 9 * dt / Math.max(1, hyp(px, pz)), x = u.x + px * k, z = u.z + pz * k; if (N.free(x, z, 'sea') || !N.free(u.x, u.z, 'sea')) { u.x = x; u.z = z; }
  }

  // ---------- small theatres: a platform that pays, and merchant ships that pass ----------
  trade(dt) {
    const s = this.s, v = this.v; for (const r of this.rigs) { const e = r.e, f = e.hp / e.mhp; if (f < .3) r.down = 1; else if (f > .6) r.down = 0; if (e.hp < e.mhp && s.t - e.hitT > 15) e.hp = Math.min(e.mhp, e.hp + e.mhp * .005 * dt); const st = r.down ? 'closed' : f < .7 ? 'hit' : 'open'; if (st !== r.state) { r.was = r.state === 'closed'; r.state = st; if (st === 'open') s.on('msg', r.n + ': חזרה לפעילות', 'good', e); } if (!r.down) { const p = (v.pay || 0) * INCOME * Math.min(1, f / .8) * dt / 60; s.money += p; s.stats.earned += p; } }
    for (const l of this.lanes) if ((l.next -= dt) <= 0) { l.next = this.cut > s.t ? 170 : 95;  const k = ['tcargo', 'tcontainer', 'ttanker'][l.n++ % 3], p = at(l.c, 0), e = s.addE(UNITS[k], p[0], p[1], 0); Object.assign(e, { o: 'trade', path: null, pi: 0, sp: UNITS[k].sp, tgt: null, stuck: 0, lay: 'sea', y: s.world.waterY, h: p[2], way: l.c, wd: 0 }); this.ships.push({ e }); s.on('add', e); }
    for (const q of this.ships) { const e = q.e, c = e.way; e.sp += clamp(e.def.sp * (e.lame ? .4 : .62) - e.sp, -1.5 * dt, dt); e.wd += e.sp * dt; const p = at(c, e.wd); e.x = p[0]; e.z = p[1]; e.h += clamp(angd(e.h, p[2]), -.3 * dt, .3 * dt); if (e.wd >= c.len - .5) { q.gone = 1; const pay = e.lame ? 0 : Math.round(e.def.pay * (v.toll || .3) * INCOME); if (pay) { s.money += pay; s.stats.earned += pay; s.on('trade', e, pay); } e.dead = e.gone = true; s.byId.delete(e.id); s.on('gone', e); } }
    if (this.ships.some(q => q.gone)) this.ships = this.ships.filter(q => !q.gone);
  }

  // ---------- every step ----------
  step(dt) {
    const s = this.s; if (!s.econ) this.trade(dt);
    this.fleet = []; this.foes = []; this.hulls = []; for (const e of s.ents) if (e.kind === 'ship' && !e.dead) { if (e.def.trade) { if (!e.lame || e.sp > 0) this.hulls.push(e); } else (e.team === 1 ? this.foes : this.fleet).push(e); }
    for (const L of [this.fleet, this.foes]) for (const u of L) this.keepOff(u, dt);
    for (const p of s.proj) if (p.tgtE && !p.dead) { const t = p.tgtE; if (t.dead) p.tgtE = p.hitE = null; else { p.tx = t.x; p.tz = t.z; } }
    if ((this.fxT -= dt) <= 0) { this.fxT = .3; this.smoke(); }
    if ((this.acc += dt) < .25) return; const d = this.acc; this.acc = 0;
    const by = new Map(); for (const u of this.fleet) if (u.def.w) { const g = u.guard, i = by.get(g) || 0; by.set(g, i + 1); this.own(u, i); }
    // ships are repaired beside their port (without one: where new ships arrive) once nobody shoots at them
    const H = s.econ ? s.econ.sites.filter(q => q.k === 'cport' && !q.down).map(q => [q.e.x, q.e.z]) : this.v.home ? [this.v.home] : []; for (const u of this.fleet) if (u.hp < u.mhp && s.t - u.hitT > 8 && H.some(h => hyp(h[0] - u.x, h[1] - u.z) < 52)) u.hp = Math.min(u.mhp, u.hp + u.mhp * .02 * d);
    if (this.now) this.run(this.now, d); else if (s.t >= this.next) this.plan();
  }
  // fire and smoke over what was hit; no random numbers of the sim here
  smoke() { const s = this.s, w = s.world.waterY, i = this.fxI = (this.fxI | 0) + 1; for (const e of [...this.hulls, ...this.rigs.map(r => r.e)]) { const f = e.hp / e.mhp; if (f > .62) continue; const L = e.isB ? 2 : e.def.len * .2, q = (i % 3 - 1) * L, x = e.x + Math.sin(e.h) * q, z = e.z + Math.cos(e.h) * q, y = w + (e.isB ? 7 : 3), k = 1 - f; s.fx.smokePuff(x, y + 1, z, 2.2 + k * 2.6, .85, 4.4, 3.2); if (f < .45 && s.t - e.hitT < 70) s.fx.fire(x, y, z, 1.3 + k); } }
}
