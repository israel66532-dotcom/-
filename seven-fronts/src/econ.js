// The living country behind the army: people go to work, ships trade, sirens stop it all. Also the list of areas under alert (every theatre).
// Rules only, no graphics. Uses the sim's own random generator, so battles stay repeatable.
import { UNITS } from './data.js';
import { cityPlan } from './cities.js';
import { INCOME } from './losses.js'; import * as soc from './society.js';
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, angd = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const DAY = 720, START_HOUR = 6.5;   // seconds of a day and night, hour at which the battle begins
const DAWN = 5.5, EVE = 19.5, LIGHT = 540;   // nine minutes of daylight, then three of night: the clock runs faster while it is dark
/** The hour of the clock after t seconds. */
export const hourAt = t => { const d = LIGHT / (EVE - DAWN), n = (DAY - LIGHT) / (24 - EVE + DAWN), s = (t + (START_HOUR - DAWN) * d) % DAY; return s < LIGHT ? DAWN + s / d : (EVE + (s - LIGHT) / n) % 24; };

// rate: money per minute of one site with everybody at work. from, to: working hours. night: share outside them. auto: runs by itself, shelters do not stop it
const WORK = {
  crig: { n: 'גז מהים', rate: 260, from: 0, to: 24, night: 1, auto: 1 },
  cpower: { n: 'חשמל', rate: 130, from: 5, to: 23, night: .6, auto: 1 },
  cdesal: { n: 'מים', rate: 80, from: 0, to: 24, night: 1, auto: 1 },
  chitech: { n: 'היי-טק', rate: 480, from: 8, to: 18.5, night: .2 },
  cindustry: { n: 'תעשייה', rate: 130, from: 6, to: 22, night: .4 },
  cfarm: { n: 'חקלאות', rate: 85, from: 5.5, to: 15.5, night: .05 },
  cmarket: { n: 'מסחר בשוק', rate: 150, from: 7.5, to: 17.5, night: .05 },
  cminerals: { n: 'מחצבים', rate: 160, from: 6, to: 18, night: .5 },
  cairport: { n: 'תעופה ותיירות', rate: 210, from: 5, to: 23, night: .4 },
  cities: { n: 'עבודה ומסחר בערים', rate: 65, from: 7.5, to: 17.5, night: .35 },
  cport: { n: 'סחר ימי', rate: 0, from: 0, to: 24, night: 1 },
  fishing: { n: 'דיג', rate: 0, from: 0, to: 24, night: 1 },
};
const share = (w, h) => { if (w.to - w.from >= 24) return 1; const up = clamp((h - w.from) / 1.2, 0, 1), dn = clamp((w.to + 1.2 - h) / 1.2, 0, 1); return w.night + (1 - w.night) * Math.min(up, dn); };
// ships of each lane: kinds that call there, and seconds between two calls
const CALLS = [{ ks: ['tcontainer', 'ttanker', 'tcargo'], every: 140 }, { ks: ['tcontainer', 'tcargo', 'tferry'], every: 135 }, { ks: ['tcargo'], every: 230 }];
const LEVEL = { easy: 1.18, normal: .905, hard: .77 };   // (the day has more working hours than the night)
const CMD = {
  // one American package at a time: the two choices share their waiting time
  aid: { n: 'סיוע מארה"ב: תקציב', d: '4,000 לתקציב. או תקציב או מיירטים: הבקשה הבאה בעוד 12 דקות.', cost: 0, cd: 720, first: 300 },
  aidm: { n: 'סיוע מארה"ב: מיירטים', d: 'שלושה מטוסי תובלה נוחתים בנגב בזה אחר זה. כל מטוס שפורק ממלא מיירטים בסוללות ובמלאי, והטעינה מהירה פי שניים במשך שתי דקות. או מיירטים או תקציב: הבקשה הבאה בעוד 12 דקות.', cost: 0, cd: 720, first: 300 },
  reserve: { n: 'גיוס מילואים', d: 'כוח מילואים מתייצב מיד במפקדה: טנקים, נגמ"ש וחי"ר. בארבע הדקות הבאות חסרים עובדים וההכנסה יורדת ברבע.', cost: 0, cd: 480, first: 60 },
  bond: { n: 'מלווה מלחמה', d: '5,000 לתקציב מיד. מוחזרים 6,000 בתשלומים במשך חמש דקות.', cost: 0, cd: 420, first: 0 },
  repair: { n: 'תיקון דחוף', d: 'צוותים נשלחים לאתר הפגוע ביותר, או לאתר שבחרת, ומתקנים אותו במהירות.', cost: 600, cd: 25, first: 0 },
  rig: { n: 'השבתת אסדה', d: 'אסדה מושבתת כמעט אינה נפגעת, אבל אינה מכניסה דבר. אסדה פועלת היא יעד מועדף לאויב.', cost: 0, cd: 20, first: 0 },
};
// how much of the country is open, by the player's order. work: share of the income that needs people at their place; safe: damage to homes and sites
export const LEVELS = [
  { n: 'מלאה', work: 1, safe: 1, d: 'הכול פתוח. ההכנסה מלאה, וכל פגיעה כואבת.' }, { n: 'חלקית', work: .87, safe: .84, d: 'לימודים ועבודה רק ליד מרחב מוגן. קצת פחות הכנסה, קצת פחות נזק.' },
  { n: 'מצומצמת', work: .7, safe: .66, d: 'בלי לימודים ובלי התקהלות, העבודה בחלקה מהבית.' }, { n: 'הכרחית', work: .45, safe: .45, d: 'רק מפעלים חיוניים פועלים. פחות ממחצית ההכנסה, והרבה פחות נזק.' },
];
// national stock of the two dear interceptors: at the start, most, seconds in which industry delivers one more
const STOCK = { arrow: { n: 6, max: 16, every: 80 }, sling: { n: 10, max: 24, every: 45 } };
const PRICE = { arrow: 200, sling: 90, irondome: 12 };   // of one interceptor; the laser costs nothing

/** a place on the wide street at the edge of a city, where the road from the coast comes in */
const square = p => { const L = [...p.streets].filter(q => q.w > 6).flatMap(q => [[q.pts[1], q.pts[0]], [q.pts.at(-2), q.pts.at(-1)]]), b = L.sort((a, b) => a[1][0] - b[1][0])[0][0]; return { x: b[0], z: b[1] }; };

export class Econ {
  constructor(sim) {
    const m = sim.m; this.s = sim; this.soc = soc.fresh(sim); this.rally = null; this.k = (LEVEL[sim.diff] || 1) * INCOME; this.hour = START_HOUR; this.perMin = 0; this.work = 0; this.sheltered = 0; this.ledger = []; this.ships = []; this.loss = this.view({ siren: 0, damage: 0, sea: 0, reserve: 0 });
    this.quiet = 0; this.reserveT = 0; this.debt = 0; this.ready = {}; this.by = {}; this.acc = 0; this.sea = []; this.tick = 0; this.fishT = 30; this.demo = null; this.demoT = 200 + sim.rnd() * 150; this.level = 0; this.levelT = 0; this.rigOff = false; this.shots = 0; this.stock = {}; for (const k in STOCK) this.stock[k] = { n: STOCK[k].n, max: STOCK[k].max, t: STOCK[k].every, low: 0 };
    this.sites = m.econ.map(q => { const e = sim.addT(q.k, q.x, q.z, q.h || 0, 0); e.name = q.n; e.wrk = 1; return { e, k: q.k, n: q.n, share: 0, state: 'open', fix: 0 }; });
    this.lanes = (m.lanes || []).map((l, i) => ({ i, site: this.sites[l.to], in: curve(l.pts), out: l.out ? curve(l.out) : null, astern: l.astern, next: 12 + i * 34, n: i, danger: -99, busy: null }));
    // the harbour part of a lane is for one ship at a time; the others wait before it
    for (const l of this.lanes) { l.hold = Math.max(8, l.in.len - 85); l.hs = l.in.len; }
    this.sectors = Object.keys(WORK).filter(k => k === 'cities' ? m.cities : k === 'fishing' ? m.fishing : this.sites.some(q => q.k === k)).map(k => ({ k, n: WORK[k].n, perMin: 0, full: 0, state: 'open' }));
    this.choices = Object.entries(CMD).filter(([k]) => k !== 'rig' || this.sites.some(q => q.k === 'crig')).map(([k, c]) => { this.ready[k] = c.first; return { k, n: c.n, d: c.d, on: false, cost: c.cost, err: null, cd: c.first }; });
  }
  // the losses by reason, and beside them (not counted by those who add the reasons up) `now` and `items` of src/losses.js
  view(o) { const X = this.s.loss; return Object.defineProperties(o, { now: { get: () => X.now }, items: { get: () => X.items } }); }
  /** a home of a city was hit: the whole city works less for a while */
  homeHit(e, a) { const i = e.city, c = this.s.m.cities?.[i]; soc.told.home(this, this.soc, i); if (c) this.s.loss.hit('c' + i, c.n, e, clamp(a / e.mhp, .02, .5) * .3, .6, WORK.cities.rate * this.k * share(WORK.cities, this.hour)); }
  earn(k, v) { const s = this.s; s.money += v; s.stats.earned += v; this.by[k] = (this.by[k] || 0) + v; }
  note(n, amt) { this.ledger.push({ t: this.s.t, n, amt: Math.round(amt) }); if (this.ledger.length > 40) this.ledger.shift(); }
  news(key, kind, title, text, at, prio = 1, site) { this.s.on('news', { key, kind, title, text, x: at?.x, z: at?.z, prio, site: site?.n }); }
  /** What a hit on a home or on a site does: less while the country is partly closed, and a platform that was shut down has nothing to burn. */
  soft(e) { return LEVELS[this.level].safe * (e.def.civ ? soc.soft(this.soc, this.s.t, e.city) : 1) * (e.k === 'crig' ? this.rigOff ? .15 : 1.35 : 1); }
  // interceptors: every shot is paid for, and the dear ones come from a small national stock
  fired(e) { const p = e.isB && PRICE[e.k] || 0; this.s.money = Math.max(0, this.s.money - p); this.shots += p; }
  load(e) {
    const q = this.stock[e.k]; if (!q) return true; if (q.n < 1) return false; q.n--;
    if (q.n <= 2 && !(q.low > this.s.t)) { q.low = this.s.t + 150; this.s.on('msg', (e.k === 'arrow' ? 'מלאי מיירטי החץ' : 'מלאי מיירטי קלע דוד') + ' מתדלדל', 'bad'); } return true;
  }
  /** Three transports land at the airport one after another; what each of them brings is in the batteries once it is unloaded. */
  airlift() {
    const s = this.s, a = this.sites.find(q => q.k === 'cairport')?.e, f = (s.m.fields || []).filter(f => a && Math.hypot(f[0] - a.x, f[1] - a.z) < 90 && !s.ents.some(e => e.isB && !e.dead && Math.abs(e.x - f[0]) < 24 && Math.abs(e.z - f[1]) < 16))[0], at = f ? [f[0], f[1]] : a ? [a.x + 2, a.z + 18] : [s.hq.x, s.hq.z + 24];   // the army airstrip of the south while it is free
    for (let i = 0; i < 3; i++) s.later(2 + i * 15, () => s.landing('c130', at[0], at[1], Math.PI / 2, i, () => {
      for (const e of s.ents) if (e.team === 0 && !e.dead && e.def.ad) e.ammo = Math.min(e.def.ad.cap, e.ammo + Math.ceil(e.def.ad.cap / 3)); this.stock.arrow.n = Math.min(this.stock.arrow.max, this.stock.arrow.n + 3); this.stock.sling.n = Math.min(this.stock.sling.max, this.stock.sling.n + 5);
      s.on('msg', ['המטוס הראשון', 'המטוס השני', 'המטוס השלישי'][i] + ' פרק מיירטים', 'good'); if (!i) this.news('airlift', 'econ', 'הרכבת האווירית נחתה', '', { x: at[0], z: at[1] }, 2);
    }));
  }
  siteOf(e) { return this.sites.find(q => q.e === e); }

  // ---------- damage: a site closes, it is never lost ----------
  hit(e, a, src) {
    const s = this.s; s.sea?.struck(e, a); if (e.def.trade) { e.hp = Math.max(e.mhp * .08, e.hp - a); e.hitT = s.t; if (e.hp <= e.mhp * .32 && !e.lame) { s.sea?.lame(e); const q = this.ships.find(q => q.e === e); if (q && !q.fish) q.amt = Math.round(q.amt * .3); } return; }
    e.hp = Math.max(e.mhp * .02, e.hp - a); e.hitT = s.t; const q = this.siteOf(e); if (q) { const w = WORK[q.k], l = q.k === 'cport' ? 300 * this.k : w.rate * this.k * share(w, this.hour); s.loss.hit(q.n, q.n, e, clamp(a / e.mhp * 3, .1, .5), .8, l); q.fix = 0; if (!(q.hitN > s.t)) { q.hitN = s.t + 30; s.on('msg', 'פגיעה: ' + q.n, 'bad', e); } }
  }
  set(q, st) { if (q.state === st) return; if (st === 'closed') q.was = 1; q.state = st; q.e.shut = st === 'closed'; this.s.on('site', q, st); if (st === 'open') q.was = 0; }

  // where long-range fire is aimed: cities, the economy and bases, near launchers first
  target(x, z, from) {
    const s = this.s, all = s.ents, r = s.rnd(); let L;
    if (from === 'yem' && r < .6) { const l = this.lanes.find(l => l.astern), sh = l && this.ships.find(q => q.lane === l && q.e.z < s.size - 4); return sh && s.rnd() < .4 ? sh.e : l ? l.site.e : s.hq; }
    if (r < .42) L = all.filter(e => e.def.civ && !e.dead); else if (r < .72) { L = this.sites.filter(q => !(q.k === 'crig' && this.rigOff)).map(q => q.e); if (!this.rigOff) L.push(...this.sites.filter(q => q.k === 'crig').map(q => q.e)); } else L = all.filter(e => e.team === 0 && e.isB && !e.dead && !e.def.civ && !e.def.econ && (e.k !== 'hq' || s.rnd() < .35));
    if (!L.length) L = this.sites.map(q => q.e); if (x === undefined || from) return s.pick(L);
    let b = null, bd = 1e9; for (let i = 0; i < 4; i++) { const e = s.pick(L), d = hyp(e.x - x, e.z - z); if (d < bd) { bd = d; b = e; } } return bd < 260 ? b : L.reduce((p, e) => hyp(e.x - x, e.z - z) < hyp(p.x - x, p.z - z) ? e : p);
  }
  from(f) { if (f !== 'yem') return; soc.told.yemen(this, this.soc); const l = this.lanes.find(l => l.astern); if (l && !(this.soc.escortT > this.s.t) && !this.guard(l.site.e.x, l.site.e.z, 90)) l.danger = this.s.t + 50; }
  guard(x, z, r) { return this.s.ents.some(e => e.team === 0 && !e.dead && e.kind === 'ship' && e.def.w && hyp(e.x - x, e.z - z) < r); }

  // ---------- ships ----------
  // where a new warship of this port appears: beside the quay, and its heading
  berth(b) { const l = this.lanes.find(l => l.site.e === b); if (!l) return [b.x, b.z, 0]; const p = at(l.in, Math.max(0, l.in.len - 34)); return [p[0], p[1], p[2]]; }
  sail(l, k) {
    const s = this.s, p = at(l.in, 0), e = s.addE(UNITS[k], p[0], p[1], 0); Object.assign(e, { o: 'trade', path: null, pi: 0, sp: UNITS[k].sp, tgt: null, stuck: 0, lay: 'sea', y: s.world.waterY, h: p[2] });
    const q = { e, n: e.def.n, to: l.site.n, eta: 0, amt: Math.round(e.def.pay * this.k), state: 'sail', lane: l, d: 0, on: l.in }; this.ships.push(q); s.on('add', e); return q;
  }
  turnBack(e, hurt) {
    const q = this.ships.find(q => q.e === e); if (!q || q.fish || q.state === 'leave') return; if (q.lane.busy === q) q.lane.busy = null; q.lost = 1; q.state = 'leave';
    // join the way out at the nearest place, or simply reverse along the way in
    if (q.lane.out && q.state !== 'dock') { q.on = q.lane.out; let bd = 1e9; for (let d = 0; d < q.on.len; d += 6) { const p = at(q.on, d), D = hyp(p[0] - e.x, p[1] - e.z); if (D < bd) { bd = D; q.d = d; } } q.d = Math.min(q.on.len, q.d + 14); } else q.back = 1;
    this.news('sea_attack', 'sea', 'אוניית סחר הותקפה בים', hurt ? `${q.n} נפגעה וחזרה לים הפתוח` : `${q.n} שינתה כיוון`, e, 3, q.lane.site);
  }
  sea1(dt) {
    const s = this.s, boats = s.ents.filter(e => e.team === 1 && e.kind === 'ship' && !e.dead);
    for (const l of this.lanes) {
      for (const b of boats) if (dist(l.in, b.x, b.z) < 46 && !this.guard(b.x, b.z, 34)) l.danger = s.t + 14;
      const p = l.site, off = p.state === 'closed', bad = l.danger > s.t; l.bad = bad;
      const more = soc.calls(this.soc, s.t, l); if (more && (l.next -= dt * more) <= 0) { if (this.ships.filter(q => q.lane === l && q.state !== 'leave').length < 3) { const c = CALLS[l.i % CALLS.length]; this.sail(l, c.ks[l.n++ % c.ks.length]); l.next = c.every * (.85 + s.rnd() * .3) * (s.sea?.cut > s.t ? 1.8 : 1); } else l.next = 15; }
      l.off = off;
    }
    for (const q of this.ships) {
      const e = q.e, l = q.lane; if (q.fish) { this.fishing(q, dt); continue; }
      let v = e.def.sp; const flee = boats.some(b => hyp(b.x - e.x, b.z - e.z) < 60);   // under fire a ship runs for the port
      if (q.lost && e.hp < e.mhp && s.t - e.hitT > 30) e.hp += e.mhp * .004 * dt;
      if (q.state === 'dock') { v = 0; q.eta = Math.max(0, q.t); if (l.off || this.shelter(l.site.e)) { /* cranes stand still */ } else if ((q.t -= dt * (1 - s.loss.at(l.site.n))) <= 0) { this.earn('cport', q.amt); this.note(q.n + ' · ' + q.to, q.amt); s.on('trade', e, q.amt); s.on('cash', e, q.amt); q.paid = 1; q.state = 'leave'; if (l.out) { q.on = l.out; q.d = 0; } else q.back = 1; } }
      else if (q.state === 'leave') { if (q.d > 60 && l.busy === q || q.back && q.d < l.hold) l.busy = l.busy === q ? null : l.busy; }
      else {
        const inside = q.d > l.hold, wait = !inside && (l.bad || l.off || l.busy && l.busy !== q) && q.d > l.hold - 12 || !inside && l.bad && q.d > 40;
        for (const o of this.ships) if (o !== q && o.lane === l && o.on === q.on && o.d > q.d && o.d - q.d < 40 && o.state !== 'leave') v = 0;
        if (wait && !flee && !e.lame) v = 0; else if (!inside && q.d > l.hold - 12) l.busy = q;
        q.state = v ? 'sail' : 'wait'; const left = q.on.len - q.d; if (left < 24) v = Math.min(v, .9 + left * .2); q.eta = left / e.def.sp + (left < 24 ? 6 : 3);
        if (left < .4 && q.state !== 'leave') { q.state = 'dock'; q.t = 24; }
      }
      if (e.lame) v *= .5; else if (s.sea?.now?.go && s.sea.now.e === e) v *= .6;   // it zigzags
      e.sp += clamp(v - e.sp, -1.6 * dt, 1.1 * dt); if (e.sp < 0) e.sp = 0; this.steer(q, dt);
    }
    this.ships = this.ships.filter(q => { if (!q.gone) return true; if (q.lane?.busy === q) q.lane.busy = null; const e = q.e; e.dead = e.gone = true; s.byId.delete(e.id); s.on('gone', e); return false; });
  }
  // follows the curve with a limited rate of turn; near the quay the hull settles exactly on it
  steer(q, dt) {
    const e = q.e, c = q.on, st = e.sp * dt; if (q.back) { q.d -= st; const p = at(c, q.d); e.x = p[0]; e.z = p[1]; e.h += clamp(angd(e.h, p[2]), -.3 * dt, .3 * dt); if (q.d <= 0) q.gone = 1; return; }
    q.d = Math.min(c.len, q.d + st); const left = c.len - q.d, p = at(c, q.d), a = at(c, Math.min(c.len, q.d + 9)); if (left <= .01 && q.state === 'leave') { q.gone = 1; return; }
    const want = left < 9 ? c.end : Math.atan2(a[0] - e.x, a[1] - e.z), dh = angd(e.h, want), r = .34 * dt; e.h += clamp(dh, -r, r);
    e.x += Math.sin(e.h) * st; e.z += Math.cos(e.h) * st; const k = Math.min(1, dt * (q.state !== 'leave' && left < 30 ? 1.2 : .25)); e.x += (p[0] - e.x) * k; e.z += (p[1] - e.z) * k;
  }
  // small boats work a fishing ground by day and bring the catch home
  fishing(q, dt) {
    const e = q.e; q.d += dt; const day = this.hour > 5 && this.hour < 18, a = q.a + q.d * .05, x = q.p[0] + Math.cos(a) * (12 + 6 * Math.sin(q.d * .021 + q.a)), z = q.p[1] + Math.sin(a) * 11, bad = this.lanes[q.i]?.bad;
    q.state = bad ? 'wait' : day ? 'sail' : 'leave'; const v = bad ? .3 : 1; if (bad) q.d -= dt * .7; e.h += clamp(angd(e.h, Math.atan2(x - e.x, z - e.z)), -.8 * dt, .8 * dt); e.sp = hyp(x - e.x, z - e.z) * .5; e.x += (x - e.x) * Math.min(1, dt * .5 * v); e.z += (z - e.z) * Math.min(1, dt * .5 * v); if (e.hp < e.mhp) e.hp += e.mhp * .01 * dt;
    if (day && !bad && (q.t -= dt) <= 0) { q.t = 75; this.earn('fishing', q.amt); this.s.on('trade', e, q.amt); } q.eta = Math.max(0, q.t);
  }
  startFishing() { const s = this.s; (s.m.fishing || []).forEach((p, i) => { for (let j = 0; j < 2; j++) { const e = s.addE(UNITS.tfishing, p[0] + j * 12 - 6, p[1], 0); Object.assign(e, { o: 'trade', path: null, pi: 0, tgt: null, stuck: 0, lay: 'sea', y: s.world.waterY, sp: 0 }); this.ships.push({ e, n: e.def.n, to: '', eta: 0, amt: Math.round(e.def.pay * this.k), state: 'sail', fish: 1, p, i, a: j * 3 + i, d: 0, t: 30 + j * 35 + i * 15 }); s.on('add', e); } }); }
  // a demonstration in the middle of Tel Aviv: now and then in working hours, while it is quiet. Some people leave work for it (a small loss);
  // it ends by itself after a minute and a half, or at once when a siren sounds near it or a big attack comes
  // `rally` is its time in the rules, always counted by the sirens of Tel Aviv; `demo` is the crowd that is seen, in one of three cities (src/society.js):
  // it goes home at the sirens of its own city too. So the place changes nothing in the course of a battle.
  protest(hot) {
    const s = this.s, m = s.m.cities?.[2], S = this.soc, war = s.ai?.big || s.ai?.preT > s.t; if (!m) return;
    const R = this.rally, D = this.demo, near = p => hot && s.alerts.some(a => hyp(a.x - p.x, a.z - p.z) < 62), over = al => { const D = this.demo; this.demo = null; s.on('demo', 'end', { x: D.x, z: D.z, until: s.t }); this.news('demoEnd', 'civil', `ההפגנה ${soc.PLACE[D.city ?? 2]} הסתיימה`, al ? 'המפגינים התפזרו למרחבים המוגנים' : 'העובדים חוזרים לעבודה וההכנסה מתאוששת', D, 0); };
    if (R) { const alarm = war || near(R); if (D && !alarm && near(D)) over(true); if (s.t < R.until && !alarm) return; this.rally = null; this.demoT = s.t + 700 + s.rnd() * 400; S.away = .94; if (this.demo) over(alarm); return; }
    const call = S.call && s.t > S.call.t; if (call && s.t > S.call.till) S.call = null;
    if (s.t < this.demoT && !(call && S.call) || hot || war || this.quiet < 25 || !(call && S.call) && (this.hour < 9 || this.hour > 17.5) || (this.cities?.[2]?.wrk ?? 1) < .9) return;
    const c = call && S.call ? S.call.c : soc.nextPlace(S), p = cityPlan(s.m, 2).open[0], o = c === 2 ? p : square(cityPlan(s.m, c)); if (call) { S.call = null; S.where = c; }
    this.rally = { x: p.x, z: p.z, t0: s.t, until: s.t + 70 + s.rnd() * 30 }; this.demo = { x: o.x, z: o.z, t0: s.t, until: this.rally.until, city: c }; s.on('demo', 'start', { x: o.x, z: o.z, until: this.demo.until, city: c }); this.news('demo', 'civil', 'הפגנה ' + soc.PLACE[c], 'אלפים מביעים את דעתם. חלק מהעובדים איתם, וההכנסה יורדת מעט לדקה וחצי', o, 1);
  }

  // ---------- once every quarter second ----------
  shelter(e) { return (e.wrk ?? 1) < .5; }
  step(dt) {
    const s = this.s; this.hour = hourAt(s.t); if (!this.fished) { this.fished = 1; this.startFishing(); } this.sea1(dt);
    if ((this.acc += dt) < .25) return; const d = this.acc; this.acc = 0;
    const A = s.alerts, hot = A.length > 0; this.quiet = hot ? 0 : this.quiet + d; const bonus = 1 + .15 * clamp((this.quiet - 150) / 120, 0, 1), res = this.reserveT > s.t ? this.soc.part : 1, pf = soc.people(this.soc, s.t), mend = soc.heal(this.soc, s.t), L = { siren: 0, damage: 0, sea: 0, reserve: 0, limits: 0, home: 0 }, S = {}, h = this.hour, open = LEVELS[this.level].work;
    for (const k in STOCK) { const q = this.stock[k]; if (q.n < q.max && (q.t -= d) <= 0) { q.t = STOCK[k].every; q.n++; } }
    this.protest(hot); const away = this.rally ? this.soc.away : 1; L.demo = 0; let work = 0, wn = 0, shut = 0;
    for (const c of this.sectors) S[c.k] = { v: 0, f: 0, st: 'open', rank: 0 };
    const RANK = { open: 0, stopped: 1, shelter: 1, hit: 2, blocked: 3, closed: 4 }, near = (x, z) => A.some(a => hyp(a.x - x, a.z - z) < 62), ramp = (o, on) => { o.wrk = clamp((o.wrk ?? 1) + (on ? -d / 3 : d / 40), 0, 1); return o.wrk; }, X = s.loss, items = []; let pot = 0, got = 0;   // people run at once and come back slowly
    const add = (k, w, f, people, whole, st, n, idle, key, name, at, under, pf = 1) => { const sk = X.at(key), hurt = whole * (1 - sk); const rate = w.rate * this.k, sh = share(w, h), full = rate * sh, o = idle ? 0 : w.auto ? 1 : open, r = (w.auto ? 1 : res) * o, dm = w.auto ? 1 : away, v = full * people * hurt * r * dm * bonus * pf, c = S[k]; c.v += v; c.f += rate; { const P = full * r * bonus * Math.max(1, pf); pot += P; got += v; if (people < .99) items.push({ k: 'siren', name, amount: P * (1 - people), until: s.t + (1 - people) * 40 + (under ? 8 : 0) }); if (hurt < .97) items.push({ k: 'hit', name, amount: P * people * (1 - hurt), until: X.until(key) > s.t ? X.until(key) : null }); if (under && people > .9) X.tell(key, 'siren', name, at, P * people); } if (RANK[st] > c.rank) { c.rank = RANK[st]; c.st = st; } L.damage += full * (1 - hurt); L.siren += full * hurt * (1 - people); L.reserve += full * hurt * people * (o - r); L.limits += full * hurt * people * (1 - o); L.demo += full * hurt * people * r * (1 - dm); L.home += full * hurt * people * r * dm * Math.max(0, 1 - pf); if (!w.auto) { work += sh * people * r * n; wn += n; shut += (1 - people) * n; } return v; };
    for (const q of this.sites) {
      const e = q.e, w = WORK[q.k], under = near(e.x, e.z), p = ramp(e, under), f = e.hp / e.mhp, hurt = f < .3 ? 0 : clamp((f - .1) / .8, 0, 1), l = this.lanes.find(l => l.site === q); if (f < .3) q.down = 1; else if (f > .55) q.down = 0;
      // repair crews: slowly by themselves once it is quiet, fast when the player sends them
      if (e.hp < e.mhp && s.t - e.hitT > (q.fix ? 4 : 20)) { e.hp = Math.min(e.mhp, e.hp + e.mhp * (q.fix ? .035 : .004 * mend) * d); if (e.hp >= e.mhp) q.fix = 0; }
      const idle = q.k === 'crig' && this.rigOff, st = q.down ? 'closed' : idle ? 'stopped' : l?.bad ? 'blocked' : p < .5 && !w.auto ? 'shelter' : f < .75 ? 'hit' : 'open'; this.set(q, st); q.share = Math.round(share(w, h) * (w.auto ? 1 : p) * (q.down || idle ? 0 : hurt) * 100) / 100;
      const v = add(q.k, w, 1, w.auto ? 1 : p, q.down ? 0 : hurt, st, 1, idle, q.n, q.n, e, under && !w.auto, w.auto ? 1 : pf); if (v) this.earn(q.k, v * d / 60);
    }
    // people at work in the cities: one share for every home that still stands
    if (S.cities) { const C = this.cities ||= s.m.cities.map((c, i) => ({ c, max: s.ents.reduce((a, e) => a + (e.def.civ && e.city === i ? e.mhp : 0), 0), wrk: 1, hp: 0 })); for (const c of C) c.hp = 0;
      for (const e of s.ents) if (e.def.civ && !e.dead && e.city !== undefined) { const c = C[e.city]; c.hp += e.hp; if (e.hp < e.mhp && s.t - e.hitT > 25) e.hp = Math.min(e.mhp, e.hp + e.mhp * .003 * mend * d); }
      for (const c of C) { const i = C.indexOf(c), under = near(c.c.x, c.c.z), p = ramp(c, under), hurt = c.max ? c.hp / c.max : 1, v = add('cities', WORK.cities, 1, p, hurt, p < .5 ? 'shelter' : hurt < .7 ? 'hit' : 'open', 3, false, 'c' + i, c.c.n, c.c, under, soc.empty(this.soc, s.t, i) ? 0 : pf); this.earn('cities', v * d / 60); } }
    // the sea pays when a ship has unloaded; shown as the average of the lanes that are open
    if (S.cport) for (const l of this.lanes) { const c = CALLS[l.i % CALLS.length], f = c.ks.reduce((a, k) => a + UNITS[k].pay, 0) / c.ks.length * 60 / c.every * this.k * soc.calls(this.soc, s.t, l), ok = !l.bad && !l.off, low = s.sea?.cut > s.t ? .5 : 1; S.cport.f += f; pot += f; const sk = X.at(l.site.n), g = ok ? f * low * (1 - sk) : 0; got += g; if (f - g > f * .03) items.push({ k: ok && low === 1 ? 'hit' : 'sea', name: l.site.n, amount: f - g, until: !ok ? null : low < 1 ? s.sea.cut : X.until(l.site.n) }); if (ok) { S.cport.v += f * low; L.sea += f * (1 - low); } else L[l.off ? 'damage' : 'sea'] += f; }
    if (S.fishing) for (const q of this.ships) if (q.fish) { const f = q.amt * 60 / 75; S.fishing.f += f; if (q.state === 'sail') S.fishing.v += f; else if (q.state === 'wait') { L.sea += f; if (S.fishing.rank < 3) { S.fishing.rank = 3; S.fishing.st = 'blocked'; } } }
    let sum = 0; for (const c of this.sectors) { const q = S[c.k]; c.perMin = Math.round(q.v); c.full = Math.round(q.f); c.state = q.st; sum += q.v; } this.perMin = Math.round(sum); this.work = wn ? work / wn : 0; this.sheltered = wn ? shut / wn : 0; for (const k in L) this.loss[k] = Math.round(L[k]); if (this.rally) items.push({ k: 'demo', name: 'הפגנה', amount: L.demo, until: this.rally.until }); if (L.home > 5) items.push({ k: 'home', name: 'עורף', amount: L.home, until: Math.max(this.soc.draftT, this.soc.outT) }); X.set(pot - got, pot, items);
    if (this.debt > 0) { const v = Math.min(this.debt, 20 * d, Math.max(0, s.money)); this.debt -= v; s.money -= v; }
    for (const c of this.choices) { c.cd = Math.max(0, this.ready[c.k] - s.t); c.on = c.k === 'reserve' ? this.reserveT > s.t : c.k === 'bond' ? this.debt > 0 : c.k === 'repair' ? this.sites.some(q => q.fix) : c.k === 'aidm' ? s.fastAd > s.t : c.k === 'rig' ? this.rigOff : false; if (c.k === 'rig') c.n = this.rigOff ? 'הפעלת אסדה' : CMD.rig.n; c.err = this.why(c.k); }
    soc.step(this, d);
  }

  // ---------- the player's choices ----------
  why(k, q) {
    const s = this.s, c = CMD[k]; if (!c) return 'לא זמין'; if (this.ready[k] > s.t) return 'עוד לא זמין'; if (c.cost > s.money) return 'אין מספיק תקציב';
    if (k === 'bond' && this.debt > 0) return 'המלווה הקודם עוד לא הוחזר'; if (k === 'reserve' && s.hq.dead) return 'אין מפקדה שאליה יתייצבו'; if (k === 'repair' && !(q || this.worst())) return 'אין אתר שדורש תיקון'; if (k === 'repair' && q && q.e.hp >= q.e.mhp) return 'האתר תקין'; return null;
  }
  worst() { let b = null, f = .97; for (const q of this.sites) if (!q.fix && q.e.hp / q.e.mhp < f) { f = q.e.hp / q.e.mhp; b = q; } return b; }
  cmd(k, arg) {
    if (k === 'card') return soc.answer(this, arg[0], arg[1]); if (k === 'cards') { this.soc.max = clamp(+arg | 0, 0, 4); return null; }
    if (k === 'level') { const i = clamp(+arg | 0, 0, 3); if (i === this.level) return null; if (this.levelT > this.s.t) return `ההנחיות עודכנו זה עתה. אפשר שוב בעוד ${Math.ceil(this.levelT - this.s.t)} שניות`; this.levelT = this.s.t + 15; const up = i > this.level; this.level = i; this.news(up ? 'stricter' : 'eased', 'home', 'פעילות ' + LEVELS[i].n + ' במשק', LEVELS[i].d, null, 2); return null; }
    const s = this.s, q = k === 'repair' && arg !== undefined && arg !== null ? this.sites.find(q => q.e === arg || q.e.id === arg) : null, err = this.why(k, q); if (err) return err; const c = CMD[k]; this.ready[k] = s.t + c.cd; if (c.cost) { s.money -= c.cost; this.note(c.n, -c.cost); }
    if (k === 'reserve') { this.reserveT = s.t + 240; soc.told.called(this, this.soc); const e = s.exitOf(s.hq); ['merkava', 'merkava', 'namer', 'rifle', 'rifle', 'rifle', 'spike', 'spike'].forEach((u, i) => s.addU(u, e[0] + (i % 4) * 4 - 6, e[1] + 4 + (i / 4 | 0) * 5, 0)); this.news('reserve', 'home', 'גיוס מילואים נרחב', 'אנשי המילואים מתייצבים במפקדה, ובמקומות העבודה מרגישים בחסרונם', s.hq, 2); }
    if (k === 'aid' || k === 'aidm') { this.ready.aid = this.ready.aidm = s.t + c.cd; if (k === 'aid') { this.earn('aid', 4000); this.note(c.n, 4000); } else { s.fastAd = s.t + 120; this.airlift(); } this.news(k, 'econ', 'חבילת סיוע אמריקאית אושרה', k === 'aid' ? 'התקציב הועבר לקופת המלחמה' : 'שלושה מטוסי תובלה עם מיירטים בדרך לנגב', k === 'aidm' && this.sites.find(q => q.k === 'cairport')?.e || s.hq, 2); }
    if (k === 'rig') { this.rigOff = !this.rigOff; this.news(this.rigOff ? 'rigstop' : 'rigstart', 'econ', this.rigOff ? 'אסדת הגז הושבתה' : 'אסדת הגז חזרה להפיק', '', this.sites.find(q => q.k === 'crig').e, 2); }
    if (k === 'bond') { s.money += 5000; this.debt = 6000; this.note(c.n, 5000); this.news('bond', 'econ', 'הונפק מלווה מלחמה', 'הציבור מלווה למדינה, וההחזר מתחיל מיד', null, 1); }
    if (k === 'repair') { const w = q || this.worst(); w.fix = 1; w.e.hitT = Math.min(w.e.hitT, s.t - 5); this.news('repair', 'home', 'צוותי תיקון בדרך', 'עבודות דחופות: ' + w.n, w.e, 1, w); }
    return null;
  }
}

// ---------- alerts ----------
// One entry for every city or area with a dangerous threat on its way. eta: seconds until the first one arrives, from its real flight.
// The entry stays until a few seconds after the last threat has landed or been shot down, so nothing flickers.
export class Alerts {
  constructor(sim) {
    const m = sim.m, L = this.places = (m.labels || []).map(([n, x, z]) => ({ n, x, z })); this.s = sim; this.list = []; this.t = 0;
    if (!L.length) (m.towns || []).forEach(([x, z], i) => L.push({ n: m.towns.length > 1 ? 'יישוב ' + (i + 1) : 'היישוב', x, z }));
    for (const b of m.geo?.bases || []) L.push({ n: b[0], x: b[1], z: b[2] }); if (!L.some(p => p.n === 'המפקדה')) L.push({ n: 'המפקדה', x: m.player[0], z: m.player[1] });
    for (const q of m.econ || []) if (!L.some(p => hyp(p.x - q.x, p.z - q.z) < 62)) L.push({ n: q.n, x: q.x, z: q.z });
  }
  step(dt) {
    const s = this.s; for (const a of this.list) a.eta = Math.max(0, a.eta - dt); if ((this.t -= dt) > 0) return; this.t = .2; const P = this.places, now = new Map();
    for (const p of s.proj) {
      if (!p.cls || p.dead || p.team !== 1 || !p.danger || p.tx === undefined) continue; const eta = Math.max(0, p.type === 'arc' ? p.T - p.t : hyp(p.tx - p.x, p.tz - p.z) / p.sp); if (p.type !== 'arc' && eta > 14) continue;
      let b = null, bd = s.m.grand ? 58 : 1e9; for (const q of P) { const d = hyp(q.x - p.tx, q.z - p.tz); if (d < bd) { bd = d; b = q; } } if (!b) continue; const o = now.get(b); if (!o) now.set(b, { eta, cls: p.cls }); else { o.eta = Math.min(o.eta, eta); if (p.cls !== 'drone') o.cls = p.cls; }
    }
    for (const [q, o] of now) { let a = this.list.find(a => a.id === q.n); if (!a) { a = { id: q.n, area: q.n, x: q.x, z: q.z, eta: o.eta, until: 0, cls: o.cls }; this.list.push(a); s.on('alert', a); } a.eta = o.eta; a.cls = o.cls; a.until = s.t + o.eta + 7; a.n = q; }
    if (s.pre && (this.list.length || s.t > s.pre.until)) s.pre = null;
    for (let i = 0; i < this.list.length; i++) { const a = this.list[i]; if (now.has(a.n)) continue; a.eta = 0; a.until = Math.min(a.until, s.t + 7); if (a.until <= s.t) { this.list.splice(i--, 1); s.on('allclear', a); } }
  }
}

// ---------- smooth course through the points of a lane ----------
export function curve(pts) {
  let p = pts; for (let k = 0; k < 3; k++) { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i]; if (i > 1) o.push([a + (c - a) * .25, b + (d - b) * .25]); if (i < p.length - 1) o.push([a + (c - a) * .75, b + (d - b) * .75]); } o.push(p[p.length - 1]); p = o; }
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const n = p.length, q = pts.length; return { p, L, len: L[n - 1], end: Math.atan2(pts[q - 1][0] - pts[q - 2][0], pts[q - 1][1] - pts[q - 2][1]) };
}
export function at(c, d) { d = clamp(d, 0, c.len); let a = 0, b = c.L.length - 1; while (b - a > 1) { const m = a + b >> 1; if (c.L[m] <= d) a = m; else b = m; } const p = c.p[a], q = c.p[b], k = (d - c.L[a]) / (c.L[b] - c.L[a] || 1); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, Math.atan2(q[0] - p[0], q[1] - p[1])]; }
function dist(c, x, z) { let b = 1e9; for (let d = 0; d <= c.len; d += 12) { const p = at(c, d), D = hyp(p[0] - x, p[1] - z); if (D < b) b = D; } return b; }
