// The other side builds too. Every front has one crew of army engineers: a bulldozer, a lorry and a squad of soldiers in work clothes. They finish positions
// of the map that are not ready at the start, later raise a few more (never more than CAP at a time, with pauses), and mend what was hit. Everything is paid from
// the points that also pay for the attacks. Whoever hits the crew drives it home for a while, a dead crew has to be replaced, a site without a crew stands still.
// Extra positions (e.extra) count for no goal and no cease-fire. All state is plain data, so a saved battle keeps it.
import { BLDS, UNITS } from './data.js';
import { zoneGap } from './cities.js';
const hyp = Math.hypot, TAU = Math.PI * 2;
/** how each front fights decides what it builds, in turn */
export const PLANS = { gaza: ['etower', 'erocket', 'etower'], leb: ['erocket', 'etower', 'erocket'], syr: ['etower', 'esam', 'etower'], irq: ['etower', 'erocket', 'esam'], yem: ['etower', 'esam', 'etower'], irn: ['esam', 'etower', 'esam'] };
// cost: points of the enemy; T: seconds with the whole crew; hp: share of the table value
export const WORKS = { cost: { etower: 360, erocket: 600, esam: 560 }, T: { etower: 75, erocket: 110, esam: 110 }, cap: 2, most: 3, first: 170, gap: 140, crew: 100, hp: 1, flee: 25 };
const CREW = ['edozer', 'eflat', 'ework'], BASE = /^(ehq|ecamp|eworkshop)$/, EARLY = ['etower', 'erocket', 'edrone', 'esam'];
/** how far a building is finished as far as the player knows: under the fog the last state he saw stays */
export const known = e => e.team === 1 && e.sb !== undefined ? e.sb : e.built;

export class FoeWorks {
  constructor(sim) {
    this.s = sim; this.seed = sim.rs ^ 0x51ed270b; this.crews = []; this.t = 0; const m = sim.m; if (m.op || m.survive || !m.foes.length) return; const [px, pz] = m.player;
    for (const f of new Set(m.foes.map(q => q.f || ''))) { if (f === 'cells' || !PLANS[f || m.pal]) continue; const L = this.own(f); if (!L.some(b => BASE.test(b.k))) continue;
      const C = { f, u: [0, 0, 0], back: [0, 0, 0], site: 0, n: 0, next: WORKS.first * (m.grand ? 1.6 : 1), flee: 0, walk: 20 }; this.crews.push(C); for (let i = 0; i < 3; i++) this.hire(C, i);
      // positions that are not ready yet: those nearest to us, never the only one of their kind
      const near = L.filter(b => EARLY.includes(b.k) && L.filter(q => q.k === b.k).length > 1).sort((a, b) => hyp(a.x - px, a.z - pz) - hyp(b.x - px, b.z - pz)), pick = [near[0], !m.grand && near.find(b => b.k !== near[0].k)].filter(Boolean);
      pick.forEach((b, i) => { b.built = i ? .15 : .4; b.hp = b.mhp * (.1 + .9 * b.built); }); }
  }
  // its own numbers, as the road charges: where the crew drives changes nothing else
  rnd() { this.seed = Math.imul(this.seed ^ this.seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((this.seed ^ this.seed >>> 13) >>> 0) / 4294967296; }
  own(f) { return this.s.ents.filter(e => e.isB && e.team === 1 && !e.dead && !e.shaft && (e.front || '') === f); }
  base(C) { const L = this.own(C.f).filter(b => BASE.test(b.k) && b.built >= 1); return L.find(b => b.k === 'eworkshop') || L[0]; }
  hire(C, i) {
    const s = this.s, b = this.base(C); if (!b) return; const p = s.exitOf(b); s.side = C.f || null; const u = s.addU(CREW[i], p[0] + (i - 1) * 4.5, p[1] + 1, 1); s.side = null; u.o = 'works'; u.home = [u.x, u.z]; C.u[i] = u.id; C.back[i] = 0; if (i === 1) u.leg = 0;
  }
  // ---------- the crew ----------
  send(u, x, z) { const p = this.s.nav.near(x, z); if (!p) return; u.job = p; u.path = null; u.want = null; u.tries = 0; }
  // every step of one of them (from Sim.unit): on his way, or at work with his face to the building
  drive(u, dt) {
    const s = this.s; if (u.job) { if (!u.path && !u.pend) { if (hyp(u.job[0] - u.x, u.job[1] - u.z) < 3 || (u.tries = (u.tries || 0) + 1) > 4) { u.job = null; u.sp = 0; return; } s.ask(u, u.job[0], u.job[1]); } if (s.follow(u, dt) && !u.pend && hyp((u.job?.[0] ?? u.x) - u.x, (u.job?.[1] ?? u.z) - u.z) < 3) u.job = null; return; }
    u.sp = 0; const b = u.look && s.byId.get(u.look); if (b && u.k !== 'eflat') { const a = Math.atan2(b.x - u.x, b.z - u.z); let d = (a - u.h) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; u.h += Math.max(-1.6 * dt, Math.min(1.6 * dt, d)); }
  }
  // a free place beside a building, out of the way of the others
  round(b, gap) { const s = this.s, [w, d] = b.def.s; for (let i = 0; i < 9; i++) { const a = this.rnd() * TAU, c = Math.cos(a), q = Math.sin(a), k = 1 / Math.max(Math.abs(c) / (w / 2 + gap), Math.abs(q) / (d / 2 + gap)), x = b.x + c * k, z = b.z + q * k; if (s.nav.free(x, z) && !s.zoneAt(x, z) && (!s.fence || s.fence.at(x, z) === s.fence.at(b.x, b.z))) return [x, z]; } return null; }
  step(dt) {
    const s = this.s; for (const C of this.crews) { const b = C.site && s.byId.get(C.site); if (b && !b.dead && b.team === 1 && s.t > C.flee) this.work(C, b, dt); }
    if ((this.t -= dt) > 0) return; this.t = .5;
    for (const C of this.crews) this.plan(C);
    for (const b of s.ents) if (b.isB && b.team === 1 && !b.dead && s.see(b.x, b.z)) { if (b.built < 1) { if (!b.told) { b.told = 1; s.on('foeworks', 'site', b); } } else if (b.told === 1) { b.told = 2; s.on('foeworks', 'done', b); } }
  }
  work(C, b, dt) {
    const s = this.s, A = s.ai, U = C.u.map(i => s.byId.get(i)), at = u => u && !u.dead && !(u.off > s.t) && hyp(u.x - b.x, u.z - b.z) < b.r * 1.45 + 7, k = ((at(U[0]) ? .45 : 0) + (at(U[2]) ? .55 : 0)) * (U[1] ? 1 : .6); if (!k) return;
    if (s.see(b.x, b.z)) { if (this.rnd() < dt * 3 * k) s.fx.dust(b.x + (this.rnd() - .5) * b.def.s[0], b.y, b.z + (this.rnd() - .5) * b.def.s[1], 1.5); if (this.rnd() < dt * .35) s.snd('build', b.x, b.z, .6); if (b.built >= 1 && this.rnd() < dt * 1.6) { const p = s.edge(b, U[2]?.x ?? b.x, U[2]?.z ?? b.z); s.fx.weld?.(p[0], b.y + .8 + this.rnd(), p[1]); } }
    if (b.built < 1) { const q = dt * k / (WORKS.T[b.k] || 110); b.built += q; b.hp = Math.min(b.mhp, b.hp + b.mhp * .9 * q); if (b.built >= 1) { b.built = 1; b.acq = 0; if (b.def.launch) b.next = s.nextFire(b, b.def.launch); C.site = 0; C.next = Math.max(C.next, s.t + WORKS.gap * (s.m.grand ? 1.8 : 1)); } return; }
    const h = Math.min(b.mhp - b.hp, b.mhp * (s.m.grand ? .012 : .004) * k * dt), c = h / b.mhp * (b.def.val || 400) * .5; if (A.pts > c) { A.pts -= c; b.hp += h; }
  }
  // twice a second: who is missing, what comes next, where everybody goes
  plan(C) {
    const s = this.s, t = s.t, A = s.ai, U = C.u.map(i => s.byId.get(i)), G = s.m.grand;
    U.forEach((u, i) => { if (u) { if (t - u.hitT < 1 && t > C.flee) { C.flee = t + WORKS.flee; for (const q of U) if (q) { q.look = 0; this.send(q, ...q.home); } } return; } if (!C.back[i]) C.back[i] = t + WORKS.crew * (G ? 1.5 : 1); else if (t > C.back[i] && A.pts >= UNITS[CREW[i]].cost && this.base(C)) { A.pts -= UNITS[CREW[i]].cost; this.hire(C, i); } });
    this.patrol(C); if (t < C.flee || !U.some(Boolean)) return;
    let b = C.site && s.byId.get(C.site); if (b && (b.dead || b.team !== 1 || b.built >= 1 && b.hp >= b.mhp * .98)) { if (b.dead || b.team !== 1) C.next = Math.max(C.next, t + WORKS.gap); b = null; } if (!b && C.site) { if (!s.byId.get(C.site)) C.next = Math.max(C.next, t + WORKS.gap); C.site = 0; }
    if (!b && (U[0] || U[2])) { const L = this.own(C.f), quiet = e => t - e.hitT > 30 && !s.ents.some(o => o.team === 0 && !o.isB && !o.dead && o.def.w && !o.def.alt && hyp(o.x - e.x, o.z - e.z) < 45);
      b = L.find(e => e.built < 1 && !(e.skip > t)) || L.find(e => e.k !== 'tunnel' && e.hp < e.mhp * .75 && quiet(e)) || (t > C.next ? this.found(C, L) : null); if (b) { C.site = b.id; for (const u of U) if (u) { u.look = b.id; u.wt = 0; } } }
    // the bulldozer and the men change their place now and then, the lorry brings load after load
    U.forEach((u, i) => {
      if (!u || u.job || u.wt > t) return;
      if (i === 1) { const to = b && u.leg !== 1 ? b : !b && this.rnd() < .7 ? this.any(C) : this.base(C) || b; u.leg = u.leg === 1 ? 0 : 1; u.wt = t + 9 + this.rnd() * 6; const p = to && this.round(to, 3.4); if (p) this.send(u, ...p); return; }
      if (!b) { if (u.look) { u.look = 0; this.send(u, ...u.home); } u.wt = t + 6; return; }
      const p = this.round(b, i ? 1.7 : 3.2); u.wt = t + (i ? 11 : 5) + this.rnd() * 6; if (p) this.send(u, ...p);
    });
  }
  any(C) { const L = this.own(C.f).filter(b => b.built >= 1); return L[this.rnd() * L.length | 0]; }
  // guards do not stand at one spot for ever: every half minute two of them walk on round the building they guard
  patrol(C) {
    const s = this.s; if (s.t < C.walk) return; C.walk = s.t + 24 + this.rnd() * 14; const L = this.own(C.f), G = s.ents.filter(u => u.team === 1 && !u.isB && u.home && u.def.w && u.kind === 'inf' && u.o === 'idle' && !u.tgt && (u.front || '') === C.f && s.t - u.hitT > 40 && !u.post && hyp(u.x - u.home[0], u.z - u.home[1]) < 14);
    for (let n = 0; n < 2 && G.length; n++) { const u = G.splice(this.rnd() * G.length | 0, 1)[0]; let b = null, bd = 22; for (const e of L) { const d = hyp(e.x - u.home[0], e.z - u.home[1]); if (d < bd) { bd = d; b = e; } } const p = b && this.round(b, 4); if (p && !(s.zones.length && zoneGap(s.zones, ...p) < 8)) { u.home = p; s.go(u, p[0], p[1], 'amove'); } }
  }
  // ---------- one more position ----------
  found(C, L) {
    const s = this.s, m = s.m, A = s.ai, P = PLANS[C.f || m.pal], k = P[C.n % P.length], cost = WORKS.cost[k]; if (C.n >= WORKS.most || L.filter(e => e.extra).length >= WORKS.cap || A.pts < cost) return null; const p = this.spot(C, k, L); if (!p) { C.next = s.t + 60; C.n++; return null; }
    A.pts -= cost; C.n++; s.side = C.f || null; const b = s.addB(k, p[0], p[1], 1, .01); s.side = null; b.extra = 1; b.mhp = Math.round(b.def.hp * WORKS.hp * (m.grand ? 1.8 : 1) * (s.diff === 'easy' ? .85 : 1)); b.hp = b.mhp * .1; return b;
  }
  // near a place of its own that lies towards us: open ground on the same side of the fence, off the roads, away from homes, and where it shuts nobody in
  spot(C, k, L) {
    const s = this.s, m = s.m, [px, pz] = m.player, [w, d] = BLDS[k].s, home = this.base(C); if (!home) return null; const h = s.exitOf(home), side = s.fence?.at(h[0], h[1]);
    const roads = [...(m.armyRoads || []), ...(s.world.roads || []).filter(r => r.kind !== 'street')], seg = (x, z, a, b) => { const X = b[0] - a[0], Z = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * X + (z - a[1]) * Z) / (X * X + Z * Z || 1))); return hyp(x - a[0] - X * q, z - a[1] - Z * q); };
    const ok = (x, z) => {
      if (!s.fits(k, x, z) || s.fence && (s.fence.hits(x, z, w, d) || s.fence.at(x, z) !== side) || s.zones.length && zoneGap(s.zones, x, z) < hyp(w, d) / 2 + 12 || (m.fields || []).some(f => Math.abs(x - f[0]) < 22 + w / 2 && Math.abs(z - f[1]) < 16 + d / 2) || s.near2(x, z, Math.max(w, d) / 2 + 3.5)) return false;
      for (const e of s.ents) { const q = hyp(e.x - x, e.z - z); if (e.team === 0 && q < (e.isB ? 60 : 34) || e.isB && e.team === 2 && q < 17 + e.r) return false; } if (s.chg?.list.some(c => hyp(c.x - x, c.z - z) < 12)) return false;
      let lo = 1e9, hi = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const y = s.H(x + a * w / 2, z + b * d / 2); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > 2.2) return false;
      if (roads.some(r => r.pts.some((p, i) => i && seg(x, z, r.pts[i - 1], p) < Math.max(w, d) / 2 + (r.w || 5) / 2 + 1))) return false;
      if (s.shutsIn(x, z, w, d)) return false; const e = s.nav.near(x, z + d / 2 + 3), q = e && s.nav.path(h[0], h[1], e[0], e[1], 'land', side, side); return !!q && (!q.length || hyp(q[q.length - 1][0] - e[0], q[q.length - 1][1] - e[1]) < 6);
    };
    for (const b of L.filter(e => e.built >= 1).sort((a, c) => hyp(a.x - px, a.z - pz) - hyp(c.x - px, c.z - pz)).slice(0, 5)) { const a0 = Math.atan2(px - b.x, pz - b.z); for (let r = b.r + 12; r < b.r + 30; r += 6) for (let i = 0; i < 9; i++) { const a = a0 + Math.ceil(i / 2) * (i % 2 ? .38 : -.38), [x, z] = s.snap(k, b.x + Math.sin(a) * r, b.z + Math.cos(a) * r); if (ok(x, z)) return [x, z]; } }
    return null;
  }
}
