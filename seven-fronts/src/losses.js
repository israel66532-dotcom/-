// What an attack on the home front costs: places that were hit work less for one to three minutes, alarmed places not at all. Rules only.
// Shown as { now: share of the income lost 0..1, items: [{ k, name, amount (money a minute), until (sim time) | null }] } in sim.loss (every map)
// and sim.econ.loss (country map, the same two fields). Each new loss raises the event 'econhit' { x, z, amount, name, k }.
export const INCOME = .8;   // of everything that is earned, on every map
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Losses {
  constructor(sim) {
    const m = sim.m; this.s = sim; this.hits = new Map(); this.told = new Map(); this.now = 0; this.items = []; this.t = 0; this.rate = 0; this.extra = [];   // extra: losses told by others (src/sea.js on maps without a civil economy)
    // without a civil economy the money comes by truck: the towns and the base stand behind it
    this.places = m.econ || m.op ? null : [...m.towns.map((t, i) => ({ n: m.towns.length > 1 ? 'יישוב ' + (i + 1) : 'היישוב', x: t[0], z: t[1], r: 34, wrk: 1 })), { n: 'הבסיס', x: m.player[0], z: m.player[1], r: 40, wrk: 1 }];
    this.w = this.places?.length > 1 ? .5 / this.places.length : .35; this.log = [];   // w: share of the income behind one place
  }
  /** Something of the place `key` was hit: it works less by `add` (0..1), at most `max`, and recovers within one to three minutes. */
  hit(key, name, at, add, max, rate) {
    const t = this.s.t, v = Math.min(max, this.at(key) + add), o = { name, v, t0: t, until: t + 60 + 120 * v / max }; this.hits.set(key, o); if (!(this.s.sea && at.k === 'crig')) this.tell(key, 'hit', name, at, rate * v, 20, o.until);
  }
  /** the share of its work a place misses now: full for a third of the time, then less and less */
  at(key) { const o = this.hits.get(key), t = this.s.t; if (!o || t >= o.until) return 0; return o.v * Math.min(1, (o.until - t) / (o.until - o.t0) * 1.5); }
  until(key) { return this.hits.get(key)?.until ?? null; }
  tell(key, k, name, at, amount, gap = 40, until = this.s.t + 45) { const t = this.s.t, q = k + key; if (amount < 5 || this.told.get(q) > t) return; this.told.set(q, t + gap); this.s.on('econhit', { x: at.x, z: at.z, amount: Math.round(amount), perMin: Math.round(amount), name, n: name, k, until }); }
  set(lost, full, items) { this.now = full > 0 ? clamp(lost / full, 0, 1) : 0; this.items = items.filter(q => q.amount >= 5).map(q => ({ ...q, amount: Math.round(q.amount) })).sort((a, b) => b.amount - a.amount); }

  // ---------- maps without a civil economy ----------
  /** money that arrives is reduced by what is lost at the moment */
  pay(v) { if (!this.places) return v; this.log.push([this.s.t, v]); return v * (1 - this.now); }
  home(e, a, src) {   // a hit on a building of ours. At the base only long-range fire counts, not the ground battle
    if (!this.places || e.def.pile) return; const i = this.places.reduce((b, p, j) => hyp(p.x - e.x, p.z - e.z) < hyp(this.places[b].x - e.x, this.places[b].z - e.z) ? j : b, 0), p = this.places[i], civ = e.def.civ; if (!civ && (src && !src.def?.launch || !['supply', 'power', 'hq'].includes(e.k))) return;
    this.hit(i, p.n, e, clamp(a / e.mhp, .01, .25) * (civ ? .8 : .5), .8, this.rate * this.w);
  }
  step(dt) {
    if (!this.places || (this.t -= dt) > 0) return; this.t = .25; const s = this.s, items = []; while (this.log.length && this.log[0][0] < s.t - 60) this.log.shift(); this.rate = Math.max(this.log.reduce((a, q) => a + q[1], 0) / Math.min(1, Math.max(.4, s.t / 60)), 0); let lost = 0;
    this.places.forEach((p, i) => {
      let under = s.alerts.some(a => hyp(a.x - p.x, a.z - p.z) < p.r);
      if (under && s.t > (p.free || 0)) { p.stop = s.t + 30; p.free = s.t + 150; } under &&= s.t < p.stop;   // under steady fire people go back to work after half a minute
      if (under && p.wrk > .95) this.tell(i, 'siren', p.n, p, this.rate * this.w); p.wrk = clamp(p.wrk + (under ? -.25 / 3 : .25 / 40), 0, 1);
      const a = this.w * (1 - p.wrk), h = this.w * p.wrk * this.at(i); lost += a + h; items.push({ k: 'siren', name: p.n, amount: this.rate * a, until: s.t + (1 - p.wrk) * 40 + (under ? 8 : 0) }, { k: 'hit', name: p.n, amount: this.rate * h, until: this.until(i) });
    });
    this.extra = this.extra.filter(q => q.until > s.t);
    const c = lost > .4 ? .4 / lost : 1; for (const q of items) q.amount *= c; items.push(...this.extra); this.set(Math.min(.4, lost), 1, items);
  }
}
