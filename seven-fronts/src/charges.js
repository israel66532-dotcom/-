// Road charges: a few lie hidden on the ways into Gaza and Lebanon. Only vehicles of our army set them off; never civil traffic, never near homes, plants,
// neutral villages or a gate, and never on our side of the fence. Whoever has def.finds sees them in time: a known charge is marked, drivers go round it,
// and engineers or the engineer vehicle (def.clears: [radius, seconds]) take it away. All state is plain data, so a saved battle keeps it.
import { zoneGap } from './cities.js';
import { CELL } from './nav.js';
const hyp = Math.hypot;
export const CHARGE = { dmg: 270, hit: 2.6, round: 4.6, apart: 34, n: { easy: 2, normal: 4, hard: 6 }, fronts: ['gaza', 'leb'] };

export class Charges {
  constructor(sim) { this.s = sim; this.list = []; this.t = 0; this.seed = sim.rs; const m = sim.m; if (m.op || m.survive || !sim.fence) return; this.lay(); }
  // its own numbers: the course of the rest of the battle does not depend on where the charges lie
  rnd() { this.seed = Math.imul(this.seed ^ this.seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((this.seed ^ this.seed >>> 13) >>> 0) / 4294967296; }
  lay() {
    const s = this.s, m = s.m, per = {}, C = []; let roads = null;
    for (const f of m.foes) { const k = f.f || m.pal; if (CHARGE.fronts.includes(k)) (per[k] ||= []).push(f); }
    const near = (x, z) => { let b = null, bd = 5; if (!roads) { roads = []; for (const r of s.world.roads || []) if (r.kind !== 'street') for (const p of r.pts) roads.push(p); } for (const p of roads) { const d = hyp(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = p; } } return b; };
    const names = Object.keys(per);
    for (const k of names) {
      const at = [], N = Math.max(1, Math.round(CHARGE.n[s.diff] * (names.length > 1 ? .7 : 1)));
      // the ways our vehicles will take: from the nearest gates to the places of the enemy
      for (const f of per[k]) { const r = s.fence.at(f.x, f.z); if (!r) continue; for (const [g] of s.fence.ways(r, f.x, f.z, f.x, f.z).slice(0, 2)) { const p = s.nav.path(g.x - g.nx * 9, g.z - g.nz * 9, f.x, f.z, 'land', r, r); if (!p) continue; let [x, z] = [g.x, g.z]; for (const q of p) { const d = hyp(q[0] - x, q[1] - z); for (let i = 5; i < d; i += 5) at.push([x + (q[0] - x) * i / d, z + (q[1] - z) * i / d]); [x, z] = q; } } }
      for (let i = 0, n = 0; i < 400 && n < N && at.length; i++) { let [x, z] = at.splice(this.rnd() * at.length | 0, 1)[0]; const q = near(x, z); if (q) [x, z] = q; else if (roads.length && i < 200) continue; if (!this.fits(x, z)) continue; this.list.push({ id: this.list.length + 1, x, z, known: false, k: 0, front: k }); n++; }
    }
  }
  fits(x, z) {
    const s = this.s; if (!s.nav.free(x, z) || !s.fence.at(x, z) || s.zoneAt(x, z) || s.zones.length && zoneGap(s.zones, x, z) < 14) return false; if (this.list.some(c => hyp(c.x - x, c.z - z) < CHARGE.apart) || s.fence.gates.some(g => hyp(g.x - x, g.z - z) < 17)) return false;
    let ok = true; for (const e of s.ents) if (e.isB && !e.dead) { const d = hyp(e.x - x, e.z - z) - e.r; if (d < (e.def.civ || e.def.econ || e.def.neutral ? 16 : 7)) { ok = false; break; } } return ok;
  }
  step(dt) {
    if (!this.list.length) return; const s = this.s, look = (this.t -= dt) <= 0; if (look) this.t = .25;
    for (const c of this.list) {
      let boom = null, men = 0, T = 3;
      s.near(c.x, c.z, 28, u => {
        if (u.team !== 0 || u.isB || c.gone) return; const d = hyp(u.x - c.x, u.z - c.z), f = u.def;
        if (look && !c.known && f.finds && d <= f.finds) this.find(c);
        if (f.clears && c.known && d <= f.clears[0]) { men++; T = Math.min(T, f.clears[1]); }
        if (u.kind === 'veh' && !f.trade && d < CHARGE.hit + u.r * .4) boom = u;
      });
      if (boom) this.blast(c, boom); else if (men) { c.k += dt / T; if (c.k >= 1) this.clear(c); } else if (c.k > 0) c.k = Math.max(0, c.k - dt * .3);
    }
    if (this.list.some(c => c.gone)) this.list = this.list.filter(c => !c.gone);
  }
  // seen: marked for the drivers, and whoever is on his way past it looks for another way
  find(c) {
    const s = this.s; c.known = true; this.round(c, 1); s.on('charge', 'found', c);
    for (const u of s.ents) if (u.team === 0 && u.kind === 'veh' && !u.dead && u.path && hyp(u.x - c.x, u.z - c.z) < 90) { const e = u.path[u.path.length - 1]; s.ask(u, e[0], e[1]); }
  }
  round(c, on) { const n = this.s.nav, R = n.risk ||= new Uint8Array(n.N * n.N), r = CHARGE.round, a = (c.x - r) / CELL | 0, b = (c.z - r) / CELL | 0, w = Math.ceil(2 * r / CELL) + 1; for (let j = b; j <= b + w; j++) for (let i = a; i <= a + w; i++) if (i >= 0 && j >= 0 && i < n.N && j < n.N && hyp((i + .5) * CELL - c.x, (j + .5) * CELL - c.z) < r) R[j * n.N + i] = on; n.recost(a - 1, b - 1, a + w + 1, b + w + 1); }
  gone(c) { c.gone = 1; if (c.known) this.round(c, 0); }
  clear(c) { const s = this.s, y = s.H(c.x, c.z); this.gone(c); s.fx.explosion(c.x, y + .3, c.z, 1.7, 'ground', undefined, 'he'); s.fx.dust(c.x, y, c.z, 3); s.snd('explosion_s', c.x, c.z); s.on('charge', 'cleared', c); }
  blast(c, u) { const s = this.s, y = s.H(c.x, c.z), seen = c.known; this.gone(c); s.fx.explosion(c.x, y + .4, c.z, 4.2, 'ground', undefined, 'he'); s.fx.dust(c.x, y, c.z, 6); s.fx.smokePuff(c.x, y + 1, c.z, 3, .3, 3.5, 1.2); s.snd('explosion_l', c.x, c.z); s.dmg(u, CHARGE.dmg, 'bomb', null); s.on('charge', 'blast', c, u, seen); }
}
