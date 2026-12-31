// How each front fights. Every enemy has a way of his own, told to the player before the battle, and every way has an answer:
// Gaza comes up out of the ground, Lebanon shoots from far and slips away, Syria sends an armoured column behind shell fire,
// Iraq comes fast and from two sides, Yemen strikes the air defence first and comes over the sea at the same time.
// Only the simulation's own random numbers are used. No civilian is ever a target here.
import { zoneGap } from './cities.js';
const hyp = Math.hypot, TAU = Math.PI * 2;

export const FRONTS = {
  gaza: { n: 'מתחת לאדמה', t: 'פירים נפתחים בהפתעה ליד מבני הצבא, ומהם יוצאות חוליות. השאר חיילים בבסיס, והרוס את הפיר מהר. מעבר לגדר יש מטעני דרך: שלח הנדסה לפני הטנקים.', raid: { first: 330, every: 210 } },
  leb: { n: 'ירי ונסיגה', t: 'צוותי נ"ט יורים מרחוק ונסוגים. מטוסים, מסוקים ותותחים ישיגו אותם טוב יותר מטנקים. מעבר לגבול יש מטעני דרך: שלח הנדסה לפני הטור.', slip: 1 },
  syr: { n: 'טור שריון', t: 'הפגזה, ואחריה טור טנקים. ספייק, מטוסים ותותחים עוצרים אותו לפני הבסיס.', prep: 1, column: 1 },
  irq: { n: 'מהר ומשני צדדים', t: 'טנדרים מהירים מגיעים בו זמנית משני כיוונים. הגן גם על הצד השני של הבסיס.', pincer: 1 },
  yem: { n: 'מהאוויר ומהים', t: 'כטב"מים פותחים את הדרך, ואז מגיעים כוחות מהיבשה ומהים. שמור על סוללות ההגנה ועל הספינות.', cover: 1 },
};
FRONTS.cells = null;

export class Tactics {
  constructor(sim) { this.s = sim; this.next = {}; this.slipT = 0; this.shafts = []; }
  of(front) { const m = this.s.m; return this.s.op || m.survive ? null : FRONTS[front || m.pal]; }

  /** a wave has just been sent: land units, their target, the front they come from */
  wave(land, T, front, big) {
    const s = this.s, F = this.of(front); if (!F || !land.length) return;
    const u0 = land[0];
    // shells first, and the column holds until they have fallen; tanks lead, soldiers follow
    if (F.prep) { s.barrage('rocket', 3 + Math.min(5, s.ai.wave >> 1), u0.x, u0.z, u0.y + 3, u0.pal); s.on('tactic', 'prep', T); }
    if (F.column) { const soft = land.filter(u => u.kind === 'inf'); if (soft.length < land.length) for (const u of soft) { const o = [T.x, T.z]; u.o = 'hold'; u.path = null; s.later(7, () => { if (!u.dead && u.o === 'hold') s.go(u, o[0], o[1], 'amove'); }); } }
    if (F.cover && s.ents.some(e => e.team === 1 && e.k === 'edrone' && !e.dead && e.built >= 1)) { s.barrage('drone', 2 + (s.ai.wave >> 2), u0.x, u0.z, u0.y + 3, u0.pal); s.on('tactic', 'cover', T); }
    // half of them goes round and falls on the other side; the large attacks do so anyway
    if (F.pincer && !big && land.length > 3) {
      const a = Math.atan2(T.x - u0.x, T.z - u0.z), half = land.filter((u, i) => i % 2), side = s.rnd() < .5 ? 1 : -1;
      for (const k of [side, -side]) { const q = this.free(T.x + Math.cos(a) * 46 * k + Math.sin(a) * 8, T.z - Math.sin(a) * 46 * k + Math.cos(a) * 8, u0); if (!q) continue; s.move(half, q[0], q[1], 'move'); for (const u of half) u.arr = 1; s.on('tactic', 'pincer', T); break; }
    }
  }
  free(x, z, u) { const s = this.s; if (x < 6 || z < 6 || x > s.size - 6 || z > s.size - 6) return null; const q = s.nav.near(x, z, u?.lay || 'land'); if (!q || hyp(q[0] - x, q[1] - z) > 12) return null; if (s.fence && u && s.fence.at(q[0], q[1]) !== s.fence.at(x, z)) return null; return u ? s.nav.joined(q[0], q[1], [u.x, u.z]) : q; }

  step(dt) {
    const s = this.s; if (s.op) return;
    if ((this.slipT -= dt) > 0) return; const D = .5; this.slipT = D;
    for (const h of this.shafts) this.shaft(h); this.shafts = this.shafts.filter(h => !h.done);
    const fronts = s.m.mixBy ? Object.keys(s.m.mixBy) : [s.m.pal]; for (const f of fronts) { const F = this.of(f); if (F?.raid) this.raid(f, F.raid); }
    for (const u of s.ents) if (u.team === 1 && !u.dead && u.kind === 'inf' && u.def.w?.type === 'missile') this.slip(u);
  }

  // Lebanon: two volleys, then back out of reach, wait a moment, and on again from there
  slip(u) {
    const s = this.s; if (!this.of(u.front || u.pal)?.slip || u.home) return;
    if (u.slip) { if (s.t < u.slip.until) return; const q = u.slip; u.slip = null; u.shots = 0; if (u.o === 'idle' || u.o === 'move') s.go(u, q.x, q.z, 'amove'); return; }
    if (!(u.shots >= 2) || u.o !== 'amove' && u.o !== 'idle' || s.t - u.shotT > 2) return;
    const t = u.shotAt, a = Math.atan2(u.x - t[0], u.z - t[1]) + (s.rnd() - .5) * .8, q = this.free(u.x + Math.sin(a) * 15, u.z + Math.cos(a) * 15, u); u.shots = 0;
    if (!q || s.fence && s.fence.at(q[0], q[1]) !== s.fence.at(u.x, u.z)) return; const d = u.dest || [t[0], t[1]]; u.slip = { until: s.t + 8, x: d[0], z: d[1] }; s.go(u, q[0], q[1], 'move');
  }

  // Gaza: a shaft opens near an army building. It is open for half a minute, men come out one squad after the other; who destroys it in time stops the rest
  raid(front, R) {
    const s = this.s, N = this.next, k = s.diff === 'easy' ? 1.4 : s.diff === 'hard' ? .75 : 1; N[front] ??= R.first * k; if (s.t < N[front]) return; N[front] = s.t + 20;
    if (!s.ents.some(e => e.team === 1 && e.isB && !e.dead && e.k === 'tunnel' && !e.shaft && (!s.m.mixBy || e.front === front))) return;      // all real tunnels are gone: no more surprises
    const src = s.ents.filter(e => e.team === 1 && e.k === 'tunnel' && !e.dead && !e.shaft), near = b => Math.min(...src.map(e => hyp(e.x - b.x, e.z - b.z)));
    const B = s.ents.filter(e => e.team === 0 && e.isB && !e.dead && e.built >= 1 && !e.def.civ && !e.def.econ && !e.def.neutral && near(e) < 190); if (!B.length) return; const b = s.pick(B);
    for (let i = 0; i < 14; i++) {
      const a = s.rnd() * TAU, r = b.r + 15 + s.rnd() * 9, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (x < 12 || z < 12 || x > s.size - 12 || z > s.size - 12 || !this.clear(x, z)) continue;
      N[front] = s.t + R.every * k * (.85 + s.rnd() * .3); const e = s.addB('tunnel', x, z, 1, 1, false); Object.assign(e, { shaft: 1, hp: 420, mhp: 420, front, spot: true }); if (front) e.pal = front; s.fx.explosion(e.x, e.y + .4, e.z, 2.6, 'ground', undefined, 'he'); s.fx.dust(e.x, e.y, e.z, 7); s.snd('explosion_s', e.x, e.z); s.scans.push({ x: e.x, z: e.z, r: 14, until: s.t + 34 }); s.fogT = 0;
      this.shafts.push({ e, b, t: s.t + 3.5, n: 2 + (s.t > 700 ? 1 : 0), end: s.t + 32 }); s.on('raid', e, b); return;
    }
  }
  clear(x, z) {
    const s = this.s; if (s.zones.length && zoneGap(s.zones, x, z) < 8) return false; if (s.fence && s.fence.at(x, z) !== s.fence.at(...s.m.player)) return false; let ok = true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!s.nav.free(x + a * 5, z + b * 5, 'land')) ok = false; if (!ok) return false;
    s.near(x, z, 13, e => { if (e.isB && !e.dead) ok = false; }); if (ok) s.near(x, z, 24, e => { if (e.isB && (e.def.civ || e.def.econ)) ok = false; }); return ok;
  }
  shaft(h) {
    const s = this.s, e = h.e; if (e.dead) { h.done = 1; return; }
    if (h.n > 0 && s.t >= h.t) { h.n--; h.t = s.t + 5; const p = s.exitOf(e); s.side = e.front || null; const u = s.addU(h.n % 3 === 1 ? 'kornet' : 'militant', p[0], p[1], 1); s.side = null; const T = h.b.dead ? s.waveTarget(u) : h.b; if (T) s.go(u, T.x, T.z, 'amove'); }
    if (s.t >= h.end) { h.done = 1; s.fx.dust(e.x, e.y, e.z, 7); s.fx.debris(e.x, e.y + .5, e.z, 10, 0x9a8a70, 5); s.remove(e); s.on('gone', e); }
  }
}
