// The Iran mission: an operation run from a headquarters in Israel. No base, no armour. Covert teams mark targets, jets, missiles and a
// refuelling aircraft come from the western edge, air defence covers the sites, and mobile launchers fire at the home front.
// Everything here is active only for a mission with an `op` block (src/data.js); sim.js calls it through a few hooks. No three.js, no DOM.
import { mouth, leave } from './flight.js';
import { UNITS, BLDS } from './data.js'; import { PLANE, leanOf } from './planes.js';
const TAU = Math.PI * 2, hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const turn = (a, b, m) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d) <= m ? b : a + Math.sign(d) * m; };
const off = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

// ---------- what flies, walks and drives only here ----------
const OWN = {
  mossad: { n: 'צוות מוסד', d: 'לחיצה ימנית על אתר מסמנת אותו לתקיפה, ועל מחסן רחפנים פותחת אותו. ירי חושף את הצוות.', kind: 'inf', model: 'commando', cost: 600, hp: 760, ar: 'inf', sp: 6.4, sight: 19, r: 1.7, w: { type: 'bullet', vs: 'mg', dmg: 23, cd: .55, burst: 3, range: 19, gnd: 1, snd: 'rifle' } },
  pilot: { n: 'טייס שנטש', d: 'שלח אליו צוות לפני שהאויב ימצא אותו.', kind: 'inf', model: 'commando', cost: 0, hp: 90, ar: 'inf', sp: 0, sight: 6, r: 1.2 },
  cache: { n: 'מחסן רחפנים', d: 'משאית תמימה למראה. צוות מוסד שמגיע אליה משגר ממנה נחיל אל סוללות הנ"מ הקרובות.', kind: 'veh', model: 'truck', cost: 400, hp: 160, ar: 'light', sp: 0, sight: 7, r: 1.9 },
  of35: { ...UNITS.f35, sp: 35, hp: 300, sight: 15, req: null, from: null, n: 'F-35I אדיר' },
  of15: { ...UNITS.f15, sp: 31, hp: 400, sight: 15, from: null, n: 'F-15I רעם' },
  ob2: { n: 'מפציץ B-2', kind: 'jet', model: 'b2', pal: 'us', cost: 9000, hp: 620, ar: 'air', sp: 27, sight: 14, r: 5, alt: 31, stealth: .36, w: UNITS.f35.w },
  oherm: { ...UNITS.hermes, kind: 'jet', sp: 15, hp: 200, sight: 24, w: UNITS.f35.w, from: null, d: 'חג מעל האזור, מגלה כוחות ומשגרים, ומסמן לבדו את המטרה הקרובה.' },
  tanker: { n: 'מתדלק', d: 'כל עוד הוא באוויר, המטוסים שוהים זמן כפול ויותר וחוזרים מהר לגיחה הבאה.', kind: 'jet', model: 'c130', cost: 3000, hp: 520, ar: 'air', sp: 16, sight: 10, r: 5, alt: 29, w: UNITS.f35.w },
  efight: { ...UNITS.f15, n: 'מיירט אויב', d: 'בדרך אל המתדלק.', sp: 27, hp: 260, sight: 20, from: null, e: 1, pal: undefined },
  tel: { n: 'משגר בליסטי נייד', d: 'יוצא מהמנהרה, משגר לעבר ישראל ונעלם. אפשר לפגוע בו רק כשהוא בחוץ.', kind: 'veh', model: 'grad', cost: 900, val: 900, hp: 430, ar: 'light', sp: 6, sight: 16, r: 2.8, e: 1, tel: 1 },
};
for (const k in OWN) UNITS[k] = { model: k, op: 1, ...OWN[k], k };

// ---------- the packages of the command panel ----------
// cost in operation points; cd seconds before the next one; aim: what the click needs. The order is the order on the panel
export const PACK = {
  f35: { n: 'זוג F-35', d: 'מתביית לבדו על סוללות נ"מ, גם בלי סימון. סוללה מבחינה בו רק מקרוב. לחיצה על שטח פתוח: פטרול שצד משגרים ומיירטים.', cost: 3, icon: 'f35', aim: 'any' },
  f15: { n: 'זוג F-15', d: 'שמונה פצצות כבדות. חשוף לכל סוללה בטווח, ולכן קודם פותחים מסדרון.', cost: 4, icon: 'f15', aim: 'site', need: s => s.dead.esam ? null : 'נפתח אחרי השמדת סוללת הנ"מ הראשונה' },
  lrm: { n: 'טילים ארוכי טווח', d: 'ארבעה טילים מישראל, בלי לסכן מטוס. כל סוללה בדרך מיירטת חלק מהם. מדויקים רק על מטרה מסומנת.', cost: 3, icon: 'tomahawk', aim: 'site', cd: 9 },
  b2: { n: 'מפציץ B-2', d: 'סיוע אמריקאי: שתי פצצות חודרות. על מתקן תת־קרקעי מסומן הן מכריעות. סוללה קרובה תפיל אותו.', cost: 0, icon: 'b2', aim: 'bunker', need: s => s.b2 ? null : `האישור האמריקאי מגיע אחרי ${s.b2need} סוללות מושמדות` },
  tanker: { n: 'מתדלק', d: 'חג בקצה המערבי. כל עוד הוא באוויר, המטוסים שוהים יותר וחוזרים מהר. לחיצה נוספת מסיגה אותו, או מחזירה.', cost: 4, icon: 'c130', cd: 60 },
  hermes: { n: 'כטב"ם סיור', d: 'חג 70 שניות, מגלה כוחות ומסמן לבדו את המטרה הקרובה. לא שורד מול סוללה.', cost: 2, icon: 'hermes', aim: 'any', cd: 30 },
  team: { n: 'צוות מוסד', d: 'צונח בלילה בנקודה שתבחר, רחוק משומרים. מגיע תוך 12 שניות.', cost: 5, icon: 'commando', aim: 'ground', cd: 25, need: s => s.spare > 0 ? null : 'אין עוד צוותים' },
  cache: { n: 'מחסן רחפנים', d: 'משאית מוברחת אל נקודה שתבחר. צוות שפותח אותה משגר נחיל על סוללות נ"מ בטווח.', cost: 4, icon: 'quad', aim: 'ground', cd: 25 },
  charge: { n: 'מטען חבלה', d: 'הצוות הקרוב מתגנב לאתר, מטמין מטען ובורח. מפיל כל אתר, ופוצע קשה מתקן תת־קרקעי.', cost: 2, icon: 'bomb', aim: 'site', cd: 6, need: s => s.crew().length ? null : 'אין צוות בשטח' },
  cyber: { n: 'מתקפת סייבר', d: 'סוללות, עמדות ומשגרים באזור משותקים ל-22 שניות.', cost: 4, icon: 'ew', aim: 'any', cd: 55, r: 32 },
  sat: { n: 'לוויין אופק', d: 'חושף סיורים ומשגרים באזור גדול ל-25 שניות.', cost: 1, icon: 'tech', aim: 'any', cd: 25, r: 42 },
  shield: { n: 'תגבור חץ', d: 'מיירטים נוספים בישראל: פחות טילים פוגעים בעורף, למשך דקה וחצי.', cost: 3, icon: 'arrow', cd: 60 },
};
export const HOVER = 26;   // from here a team marks a target
const HP = { esam: 1500, tunnel: 5000, ebunker: 9600, etower: 520, ehq: 3200, ecamp: 1300 }, PRIZE = { esam: 2, tunnel: 3, ebunker: 4, tel: 2, efight: 1, etower: 1 };
// per: points a minute; icept: share of the missiles shot down over Israel; hurt: per cent of the home front lost by one hit; n0, grow: missiles in a barrage at the start and more per minute;
// every: seconds between two launches of one complex; up: seconds a launcher stands before it fires; eye: how far guards notice a team; pk: battery against our missiles
const LV = {
  easy: { per: 9, pts: 10, icept: .8, hurt: 2.4, n0: 2, grow: .16, every: 84, up: 21, eye: .85, pk: .42, guard: 2 },
  normal: { per: 8, pts: 8, icept: .72, hurt: 3.3, n0: 2, grow: .37, every: 68, up: 16, eye: 1, pk: .52, guard: 3 },
  hard: { per: 7.4, pts: 7, icept: .72, hurt: 3.1, n0: 3, grow: .42, every: 66, up: 14, eye: 1.1, pk: .57, guard: 4 },
};
const CITY = [['תל אביב', 'מרכז'], ['חיפה', 'צפון'], ['באר שבע', 'דרום'], ['ירושלים', 'ירושלים'], ['אשקלון', 'דרום'], ['קריית שמונה', 'צפון'], ['ראשון לציון', 'מרכז']];
const count = (n, one, many) => n === 1 ? one : `${n} ${many}`;

export class Op {
  constructor(s) {
    const m = s.m, o = this.o = m.op, L = this.L = { ...LV[s.diff], ...m.op.lv?.[s.diff] }; this.s = s; s.op = this; this.t0 = {};
    Object.assign(s, { truce: null, zones: [], econ: null, town: 1, townMax: 0, homes: 0, money: 0, alert: { list: [], step() {} } }); s.alerts = s.alert.list;
    s.hq = { x: m.player[0], z: m.player[1], y: 0, r: 4, dead: false, hp: 1, mhp: 1, k: 'hq', def: BLDS.hq, off: 0 };   // the headquarters is in Israel: only a point of reference for the camera
    this.pts = L.pts; this.home = 100; this.ready = {}; this.dead = {}; this.spare = 3; this.b2 = 0; this.b2need = m.op.b2need || 4; this.b2got = 0; this.volley = []; this.shieldT = 0; this.siren = 0; this.inter = this.leaked = this.lostJets = 0; this.nextFight = 170; this.qrf = 0; this.said = {}; this.fresh = 240; this.hint = ''; this.hintT = 0; this.fired = 0;
    this.sq = { f35: { all: 4, back: [] }, f15: { all: 4, back: [] } }; this.sites = []; this.pads = []; this.patrols = []; this.late = m.foes.filter(f => f.late).map(f => ({ ...f }));
    s.nav.batch = true; for (const f of m.foes) if (!f.late) this.site(f); s.nav.batch = false; this.shun();
    this.pads.sort((a, b) => a.o - b.o).forEach((c, i) => { c.next = o.first[i % o.first.length]; });
    for (const p of o.patrols) { const us = (this.patrols.length % 2 ? ['militant', 'technical', 'militant'] : ['militant', 'militant', 'militant']).slice(0, L.guard > 3 ? 3 : 2).map((k, i) => { const u = s.addU(k, p[0][0] + i * 3, p[0][1], 1); u.pat = 1; return u; }); this.patrols.push({ us, pts: p, i: 0, wait: 0 }); }
    for (const [x, z] of o.teams) this.addTeam(x, z); for (const [x, z] of o.caches) this.addCache(x, z);
    s.seen.fill(1); s.fog(); for (const e of s.ents) if (e.isB && e.team === 1) e.spot = true; s.goals();
  }
  // teams walk round guarded places by themselves when there is a way
  shun() {
    const n = this.s.nav, N = n.N, R = 18; n.recost(0, 0, N - 1, N - 1); const V = n.avoid = new Uint8Array(N * N); for (const b of this.sites) if (!b.dead) { const X = b.x / 2, Z = b.z / 2, r = (b.r + R) / 2; for (let j = Math.max(0, Z - r | 0); j <= Math.min(N - 1, Z + r); j++) for (let i = Math.max(0, X - r | 0); i <= Math.min(N - 1, X + r); i++) { const d = hyp(i + .5 - X, j + .5 - Z); if (d < r) V[j * N + i] = 1, n.cost[j * N + i] = Math.max(n.cost[j * N + i], 1.5 + 4 * (1 - d / r)); } }
  }
  site(f) {
    const s = this.s, b = s.addB(f.k, f.x, f.z, 1); if (HP[f.k]) b.hp = b.mhp = Math.round(HP[f.k] * (s.diff === 'easy' ? .85 : 1)); b.spot = true; this.sites.push(b);
    if (f.k === 'tunnel' || f.k === 'ebunker') { const o = f.k === 'tunnel' ? 0 : 8.5, a = f.a || 0; this.pads.push({ b, o, tel: null, st: 'in', next: 60, dir: a }); s.world.clearDecor?.(b.x + Math.sin(a) * (11 + o), b.z + Math.cos(a) * (11 + o), 5); }
    const n = f.k === 'etower' ? 0 : f.k === 'esam' ? this.L.guard - 1 : this.L.guard; for (let i = 0; i < n; i++) { const a = i * TAU / n + b.id, r = b.def.r + 3.5; const u = s.addU(i === 2 ? 'kornet' : 'militant', b.x + Math.cos(a) * r, b.z + Math.sin(a) * r, 1); u.home = [u.x, u.z]; }
    return b;
  }
  addTeam(x, z) { const u = this.s.addU('mossad', x, z, 0); u.hid = 1; u.sus = 0; u.hot = 0; u.o = 'idle'; const L = this.crew(); for (u.num = 1; L.some(o => o !== u && o.num === u.num);) u.num++; return u; }
  addCache(x, z) { const u = this.s.addU('cache', x, z, 0); u.hid = 1; u.sus = 0; u.h = x * 3 + z; u.hot = 0; u.ctl = 'still'; u.pal = 'civ'; return u; }
  crew() { return this.s.ents.filter(e => e.k === 'mossad' && !e.dead); }
  // the ones worth walking to: with a battery in reach of the swarm
  caches() { return this.s.ents.filter(e => e.k === 'cache' && !e.dead && !e.used && this.swarmTgt(e.x, e.z, 85)); }
  tanker() { return this.s.ents.find(e => e.k === 'tanker' && !e.dead) || null; }
  fuel() { const t = this.tanker(); return t && t.x > -40 && !t.job.away ? 1 : 0; }
  sams(x, z, r) { return this.s.ents.filter(e => e.k === 'esam' && !e.dead && !(e.off > this.s.t) && (x === undefined || hyp(e.x - x, e.z - z) < r)); }
  marked(e) { return !!e && e.mark > this.s.t; }
  say(t, c = '', at) { this.s.on('msg', t, c, at); }
  once(k, t, c, at) { if (this.said[k]) return; this.said[k] = 1; this.say(t, c, at); }
  /** A moment worth a word from the operations room: `opcue` (name, where). Which of them get a voice is decided outside. */
  cue(k, at) { this.s.on('opcue', k, at); }
  gain(n, at) { this.pts = Math.min(40, this.pts + n); this.s.on('opgain', n, at); }

  // ---------- orders ----------
  /** Why a package cannot be sent now, or null. */
  err(k) {
    const P = PACK[k], q = this.sq[k]; if (this.s.ended) return 'המבצע הסתיים'; if (k === 'tanker' && this.tanker()) return null; if (P.need) { const r = P.need(this); if (r) return r; }
    if (q) { if (!q.all) return 'לא נותרו מטוסים'; if (!this.free(k)) return `המטוסים בטיפול, עוד ${Math.ceil(this.wait(k))} שניות`; } const c = this.cool(k); if (c > 0) return `מוכן בעוד ${Math.ceil(c)} שניות`; return null;
  }
  cool(k) { return Math.max(0, (this.ready[k] || 0) - this.s.t); }
  out(k) { return this.s.ents.filter(e => e.k === 'o' + k && !e.dead).length + (this.t0[k] || 0); }
  free(k) { const q = this.sq[k]; return q.all - this.out(k) - q.back.length; }
  wait(k) { const q = this.sq[k]; return q.back.length ? Math.min(...q.back) / (this.fuel() ? 2.4 : 1) : 20; }
  /** The site or launcher a click means. */
  aimAt(k, x, z) {
    let b = null, bd = 10; const P = PACK[k]; for (const e of this.s.ents) { if (e.team !== 1 || e.dead || !(e.isB || e.k === 'tel' || k === 'f35' && e.k === 'efight')) continue; if (!e.isB && !this.s.see(e.x, e.z)) continue; if (P.aim === 'bunker' && e.k !== 'ebunker') continue; const d = hyp(e.x - x, e.z - z) - e.r * .8 - (e.k === 'tel' ? 2 : 0); if (d < bd) { bd = d; b = e; } }
    return b;
  }
  /** What a click at x, z would mean for a package, for the label at the pointer: [text, good]. */
  forecast(k, x, z) {
    const P = PACK[k], s = this.s; if (P.aim === 'ground') { const e = this.place(x, z); return e ? [e, 0] : ['אפשר כאן', 1]; } const T = this.aimAt(k, x, z);
    if (k === 'cyber') { const n = s.ents.filter(e => e.team === 1 && e.isB && !e.dead && hyp(e.x - x, e.z - z) < P.r + e.r * .8).length; return n ? [count(n, 'אתר אחד', 'אתרים') + ' באזור', 1] : ['אין אתרים באזור', 0]; } if (k === 'sat') return null; if (k === 'hermes') { const n = this.sams(x, z, 46).length; return n ? ['סוללת נ"מ בטווח: הכטב"ם יופל', 0] : ['אפשר כאן', 1]; }
    if (!T) return k === 'f35' ? ['פטרול: ' + (this.fuel() ? 'שהייה ארוכה עם המתדלק' : 'שהייה קצרה, אין מתדלק'), this.fuel()] : [k === 'b2' ? 'בחר מתקן תת־קרקעי' : 'בחר אתר או משגר', 0]; if (k === 'charge') return [T.def.n + ': הצוות הקרוב יצא', T.isB];
    const sure = this.marked(T) || k === 'f35' && (T.k === 'esam' || !T.isB), n = this.cover(k, T); return [(sure ? 'פגיעה מדויקת' : 'לא מסומן: פגיעה גסה') + (n ? ', ' + count(n, 'סוללה אחת מאיימת', 'סוללות מאיימות') : ', הדרך פתוחה'), sure && !n];
  }
  /** Batteries that can fire at a package on its way from the west to a target. */
  cover(k, T) { const r = k === 'lrm' ? 38 : k === 'f35' ? 23 : k === 'b2' ? 19 : 50, x1 = T.x - (k === 'f35' ? 27 : 0); return this.sams().filter(b => { const x = clamp(b.x, -60, x1), z = this.lane(T.z) + (T.z - this.lane(T.z)) * (x + 70) / (x1 + 70); return hyp(b.x - x, b.z - z) < r && !(b === T && k === 'f35'); }).length; }
  lane(z) { return z * .6 + this.s.size / 2 * .4; }
  /** May a team or a cache come down here? */
  place(x, z) { const s = this.s; if (x < 4 || z < 4 || x > s.size - 4 || z > s.size - 4 || !s.nav.near(x, z) || hyp(s.nav.near(x, z)[0] - x, s.nav.near(x, z)[1] - z) > 5) return 'שטח לא עביר'; if (s.ents.some(e => e.team === 1 && !e.dead && (e.isB || s.see(e.x, e.z)) && e.k !== 'tel' && hyp(e.x - x, e.z - z) < 25 + e.r)) return 'קרוב מדי לשומרים'; return null; }
  /** Sends a package. Returns a reason when it cannot. T: the site, if the caller knows it. */
  send(k, x, z, T) {
    const P = PACK[k], s = this.s, no = this.err(k); if (no) return no; if (k === 'tanker' && this.tanker()) { const t = this.tanker(); t.job.away = !t.job.away; this.say(t.job.away ? 'המתדלק נסוג מערבה' : 'המתדלק חוזר לעמדה', '', t); return null; }
    if (this.pts < P.cost) return `חסרות ${Math.ceil(P.cost - this.pts)} נקודות מבצע`; T ||= P.aim === 'site' || P.aim === 'bunker' || k === 'f35' ? this.aimAt(k, x, z) : null;
    if (P.aim === 'bunker' && T?.k !== 'ebunker') return 'ה-B-2 מיועד למתקן תת־קרקעי'; if (P.aim === 'site' && !T) return 'בחר אתר או משגר של האויב'; if (P.aim === 'ground') { const e = this.place(x, z); if (e) return e; } if (k === 'charge' && !T.isB) return 'מטען מטמינים רק באתר קבוע';
    if (T) { x = T.x; z = T.z; } this.pts -= P.cost; if (P.cd) this.ready[k] = s.t + P.cd; this.used = { ...this.used, [k]: 1 };
    if (this.sq[k]) { const n = Math.min(2, this.free(k)); for (let i = 0; i < n; i++) this.takeoff(k, x, z, T, i, n); }
    if (k === 'b2') { this.b2--; this.takeoff('b2', x, z, T, 0, 1); }
    if (k === 'hermes') this.takeoff('herm', x, z, null, 0, 1); if (k === 'tanker') this.takeoff('tanker', 15, this.s.size * .49, null, 0, 1);
    if (k === 'lrm') this.missiles(x, z, T);
    if (k === 'team') { this.spare--; this.drop(x, z, () => { const u = this.addTeam(x, z); u.drop = 26; u.chute = 1; this.say('הצוות נחת', 'good', u); }); }
    if (k === 'cache') s.later(12, () => { const u = this.addCache(x, z); s.fx.dust(u.x, u.y, u.z, 4); this.say('מחסן הרחפנים במקום. שלח אליו צוות', 'good', u); });
    if (k === 'charge') { const u = this.crew().filter(e => !(e.drop > 0)).sort((a, b) => hyp(a.x - x, a.z - z) + (a.o === 'charge' ? 500 : 0) - hyp(b.x - x, b.z - z) - (b.o === 'charge' ? 500 : 0))[0]; if (u) this.job(u, 'charge', T); }
    if (k === 'cyber') { s.fx.ring(x, s.H(x, z) + .5, z, P.r, 0x58ffc8, 1.6); s.near(x, z, P.r, e => { if (e.team === 1 && (e.isB || e.kind === 'veh')) { e.off = s.t + 22; s.fx.ring(e.x, e.y + 1, e.z, e.r + 1, 0x58ffc8, 1.2); } }); s.snd('laser', x, z); }
    if (k === 'sat') { s.scans.push({ x, z, r: P.r, until: s.t + 25 }); s.fogT = 0; s.fx.ring(x, s.H(x, z) + .5, z, P.r, 0x9fe0ff, 1.6); }
    if (k === 'shield') { this.shieldT = s.t + 90; this.say('תגבור חץ פעיל לדקה וחצי', 'good'); } if (k === 'tanker') this.say('המתדלק בדרך לעמדה במערב', 'good'); if (T) this.sent = { T, until: s.t + (k === 'charge' ? 4 : 13) }; this.hintT = 0;
    s.on('opsend', k, x, z); return null;
  }
  /** Order for one team: mark, open or charge. */
  job(u, o, T) { u.back = null; u.wq = null; u.o = o; u.goal = T; u.path = null; u.want = null; u.tgt = null; u.work = 0; u.stuck = 0; u.near0 = 0; }
  /** Right click of a player with teams selected. Returns what it became. */
  order(us, x, z, t, more) {
    const s = this.s; us = us.filter(u => u.k === 'mossad' && !u.dead); if (!us.length) return null; this.sent = { T: s.ents.find(e => e.k === 'pilot' && !e.dead && hyp(e.x - x, e.z - z) < 8), u: us[0], until: s.t + 12 }; this.hintT = .6; for (const u of us) { u.brave = u.ctl ? s.t + 6 : 0; u.ctl = undefined; }
    if (t?.k === 'cache' && !t.used) { const u = [...us].sort((a, b) => hyp(a.x - t.x, a.z - t.z) - hyp(b.x - t.x, b.z - t.z))[0]; this.job(u, 'open', t); return 'open'; }
    if (t && t.team === 1) { if (t.isB || t.k === 'tel') { const free = us.filter(u => u.hid && !(u.drop > 0)), u = (free.length ? free : us).sort((a, b) => hyp(a.x - t.x, a.z - t.z) - hyp(b.x - t.x, b.z - t.z))[0]; this.job(u, 'mark', t); u.last = t; return 'mark'; } s.attack(us, t); return 'attack'; }
    s.move(us, x, z, 'move', more); return 'move';
  }

  // ---------- aircraft ----------
  takeoff(k, x, z, T, i, n) {
    const s = this.s, key = k === 'tanker' ? k : 'o' + k, d = UNITS[key]; this.t0[k] = (this.t0[k] || 0) + 1;
    s.later(3 + i * .5, () => { this.t0[k]--; const z0 = k === 'tanker' ? z : this.lane(z) + (i - (n - 1) / 2) * 7, u = s.addU(key, -70, z0, 0); u.st = 'out'; u.ctl = 'air'; u.h = Math.atan2(x + 70, z - z0); u.sp = d.sp; u.am = { f35: 2, f15: 4, b2: 2 }[k] || 0; u.job = { k, x, z, T, st: 'go', loit: 0, side: i ? 1 : -1, gap: 0, look: 0 }; u.tr = PLANE[d.model]?.jets.length ? s.fx.trail('jet', 0) : null; if (k !== 'herm') s.snd('jet', 0, z); });
  }
  drop(x, z, f) { const s = this.s; s.flys.push({ model: 'c130', pal: 'il', x: -70, z, h: Math.PI / 2, sp: 34, alt: 26, t: 0, T: (x + 200) / 34, L: 1, drops: [[x + 70, f]], y: 26 + s.H(x, z), tr: null }); }
  /** One frame of anything this file moves by itself (sim.unit hands it over). */
  unit(u, dt) {
    const s = this.s; if (u.ctl === 'air') return u.k === 'efight' ? this.foeJet(u, dt) : this.jet(u, dt);
    if (u.drop > 0) { u.drop -= dt * 6; u.y = s.H(u.x, u.z) + Math.max(0, u.drop); return; } u.y = s.H(u.x, u.z);
  }
  steer(u, x, z, dt, rate = 1.5) {
    const s = this.s, d = u.def, a = Math.atan2(x - u.x, z - u.z), h = turn(u.h, a, rate * dt), da = (h - u.h) / (dt || 1) / rate; u.h = h; u.bank = (u.bank || 0) + (-da * leanOf(d.model || u.k.slice(1)) - (u.bank || 0)) * Math.min(1, dt * 3); u.sp = d.sp;
    u.x += Math.sin(u.h) * u.sp * dt; u.z += Math.cos(u.h) * u.sp * dt; const g = s.H(u.x, u.z) + d.alt; if (u.x < 0) u.y = Math.max(u.y, g); const vy = clamp((g - u.y) * 2, -8, 14); u.y += vy * dt; u.pitch = (u.pitch || 0) + (-Math.atan2(vy, d.sp) * .9 - Math.abs(u.bank) * .07 - (u.pitch || 0)) * Math.min(1, dt * 4); if (u.tr) { const b = PLANE[d.model]?.jets[0]?.[2] ?? -2; u.tr.add(u.x + Math.sin(u.h) * b, u.y + .5, u.z + Math.cos(u.h) * b); }
  }
  round(u, x, z, r, dt) { const a = Math.atan2(u.x - x, u.z - z) + (r > 15 ? .7 : 1); this.steer(u, x + Math.sin(a) * r, z + Math.cos(a) * r, dt, 1.9); }
  gone(u) { const s = this.s, k = u.k.slice(1); u.tr?.end(); s.remove(u); s.on('gone', u); if (this.sq[k]) this.sq[k].back.push(k === 'f35' ? 38 : 46); }
  jet(u, dt) {
    const s = this.s, j = u.job;
    if (j.k === 'tanker') { if (j.away) { u.x > -62 ? this.steer(u, -90, u.z, dt) : this.round(u, -80, j.z, 14, dt); } else this.round(u, j.x, j.z, 15, dt); return; }
    if (j.st === 'home') { this.steer(u, -110, this.lane(u.z), dt); if (u.x < -68) this.gone(u); return; }
    if (j.k === 'herm') { const d = hyp(u.x - j.x, u.z - j.z); if (d < 24) { if ((j.loit += dt) > 70) j.st = 'home'; if ((j.look -= dt) <= 0) { j.look = 7; const T = this.pickMark(u.x, u.z, 34); if (T) this.setMark(T, u); } } return d > 22 ? this.steer(u, j.x, j.z, dt) : this.round(u, j.x, j.z, 15, dt); }
    if (j.T && j.T.dead) { j.T = null; if (u.am > 0 && (j.st !== 'go' || this.fuel())) j.T = this.nextFor(u, 48); if (!j.T && !(j.k === 'f35' && u.am && this.fuel())) { j.st = 'home'; return; } if (!j.T) { j.x = u.x; j.z = u.z; j.st = 'loit'; j.loit = 22; } }
    const T = j.T; if (T) {
      const d = hyp(T.x - u.x, T.z - u.z), a = Math.atan2(T.x - u.x, T.z - u.z), R = j.k === 'f35' ? 28 : j.k === 'b2' ? 13 : 15; j.gap -= dt;
      if (T.k === 'efight') { this.steer(u, T.x, T.z, dt, 2); if (d < 42 && off(u.h, a) < .5 && j.gap <= 0 && u.am > 0) { u.am--; j.gap = 2.2; this.airMissile(u, T); } if (u.am <= 0) j.st = 'home'; return; }
      if (d < R && off(u.h, a) < .5 && j.gap <= 0) { u.am--; j.gap = j.k === 'f15' ? .16 : .3; this.bomb(u, T); if (u.am <= 0) { j.st = 'home'; return; } }
      if (d < R * .8 && off(u.h, a) > .9) return this.steer(u, u.x + Math.sin(u.h) * 40, u.z + Math.cos(u.h) * 40, dt); return this.steer(u, T.x, T.z, dt);
    }
    // patrol over an area: watches for launchers and interceptors
    if (j.st === 'go') { if (hyp(u.x - j.x, u.z - j.z) < 20) { j.st = 'loit'; j.loit = this.fuel() ? 48 : 16; } else this.steer(u, j.x, j.z, dt); }
    else { this.round(u, j.x, j.z, 17, dt); if ((j.loit -= dt) <= 0) j.st = 'home'; }
    if ((j.look -= dt) <= 0) { j.look = .5; j.T = this.nextFor(u, 60, 1); }
  }
  /** Next target of a jet that still carries weapons. */
  nextFor(u, r, patrol) {
    const s = this.s, k = u.job.k; let b = null, bd = r; const taken = e => s.ents.some(o => o !== u && o.job?.T === e && !o.dead && o.am > 0);
    for (const e of s.ents) { if (e.team !== 1 || e.dead) continue; const ok = e.k === 'tel' ? s.see(e.x, e.z) : k === 'f35' ? e.k === 'efight' || !patrol && e.k === 'esam' : this.marked(e) && e.k !== 'ebunker'; if (!ok) continue; const d = hyp(e.x - u.x, e.z - u.z) + (taken(e) ? 18 : 0); if (d < bd) { bd = d; b = e; } } return b;
  }
  bomb(u, T) {
    const s = this.s, k = u.job.k, sure = this.marked(T) || k === 'f35' && (T.k === 'esam' || !T.isB), q = s.rnd() * TAU, r = sure ? s.rnd() * 1.6 : 4 + s.rnd() * 7, x = T.x + Math.cos(q) * r + (T.isB || !sure ? 0 : Math.sin(T.h) * T.sp), z = T.z + Math.sin(q) * r, g = s.H(x, z), t = Math.sqrt(2 * Math.max(4, u.y - 1 - g) / 22), D = { f35: 330, f15: 330, b2: 3300 }[k];
    s.proj.push({ type: 'bomb', team: 0, pal: u.pal, src: u, x: u.x, y: u.y - .9, z: u.z, vx: (x - u.x) / t, vy: 0, vz: (z - u.z) / t, dmg: D * (sure ? 1 : .4), vs: 'bomb', splash: k === 'b2' ? 13 : 6, boom: k === 'b2' ? 14 : 5, look: k === 'b2' ? 'deep' : 'he', model: 'bomb', t: 0, tr: s.fx.trail('bomb', 0) });
  }
  airMissile(u, T) { const s = this.s; s.proj.push({ type: 'homing', team: u.team, pal: u.pal, src: u, tgt: T, x: u.x, y: u.y - .6, z: u.z, vx: Math.sin(u.h) * 34, vy: 0, vz: Math.cos(u.h) * 34, sp: 48, dmg: 150, vs: 'sam', splash: 0, model: 'interceptor', sam: true, t: 0, tr: s.fx.trail('interceptor', u.team) }); s.snd('missile', u.x, u.z); }
  // enemy interceptors: from the east to the refuelling aircraft, or to any jet of ours
  foeJet(u, dt) {
    const s = this.s, j = u.job; j.t = (j.t || 0) + dt; j.gap -= dt; if (j.st === 'home') { this.steer(u, 330, u.z, dt); if (u.x > 300) { u.tr?.end(); s.remove(u); s.on('gone', u); } return; }
    if (!j.T || j.T.dead) { const t = this.tanker(); j.T = t && !t.job.away ? t : s.ents.filter(e => e.ctl === 'air' && e.team === 0 && !e.dead && e.x > 10).sort((a, b) => hyp(a.x - u.x, a.z - u.z) - hyp(b.x - u.x, b.z - u.z))[0] || null; }
    if (!j.T || j.t > 55 || j.T.k === 'tanker' && j.T.job.away) { j.st = 'home'; return; } const T = j.T, d = hyp(T.x - u.x, T.z - u.z); if (d < 38 && off(u.h, Math.atan2(T.x - u.x, T.z - u.z)) < .5 && j.gap <= 0) { j.gap = 4.5; this.airMissile(u, T); }
    if (d < 12) this.steer(u, u.x + Math.sin(u.h) * 40, u.z + Math.cos(u.h) * 40 + 20, dt); else this.steer(u, T.x, T.z, dt);
  }
  missiles(x, z, T) {
    const s = this.s, k = T && this.marked(T) || 0; for (let i = 0; i < 4; i++) s.later(3 + i * .45, () => {
      const sure = k || T && this.marked(T), q = s.rnd() * TAU, r = sure ? s.rnd() * 2 : 3 + s.rnd() * 8, z0 = this.lane(z) + (i - 1.5) * 7, ok = T && !T.dead, tx = (ok ? T.x : x) + Math.cos(q) * r, tz = (ok ? T.z : z) + Math.sin(q) * r;
      const p = { type: 'cruise', team: 0, pal: 'il', src: null, x: -60, y: s.H(0, z0) + 17, z: z0, tx, tz, sp: 36, alt: 14, h: Math.atan2(tx + 60, tz - z0), wob: i * 2, dmg: 330 * (sure ? 1 : .45), vs: 'bomb', splash: 6, boom: 5.2, look: 'he', model: 'tomahawk', t: 0, tr: s.fx.trail('cruise', 0) }; s.threat(p, 'cruise'); p.slip = false; s.proj.push(p); if (!i) s.snd('rocket', 4, z0, .7);
    });
  }
  // ---------- air defence against our missiles, evasion of jets ----------
  guard(dt) {
    const s = this.s; for (const b of s.ents) { if (b.k !== 'esam' || b.dead || b.off > s.t) continue; if ((b.adT = (b.adT || 0) - dt) > 0) continue; let q = null, qd = 38; for (const p of s.proj) if (p.team === 0 && p.cls === 'cruise' && !p.dead && !p.locks) { const d = hyp(p.x - b.x, p.z - b.z); if (d < qd) { qd = d; q = p; } } if (!q) continue;
      b.adT = 2.1; q.locks++; const a = Math.atan2(q.x - b.x, q.z - b.z); b.th = a; b.fireT = s.t; const tr = s.fx.trail('interceptor', 1); s.proj.push({ type: 'int', team: 1, pal: b.pal, tgt: q, x: b.x, y: b.y + 3.5, z: b.z, vx: Math.sin(a) * 22, vy: 26, vz: Math.cos(a) * 22, sp: 62, pk: this.L.pk, model: 'interceptor', t: 0, tr }); const m = mouth(b, a, 0); leave(s.proj[s.proj.length - 1], m, qd / 62, s.t, () => s.fx.launch(m.x, m.y, m.z, a, m.pitch, m.s, tr, m)); s.snd('interceptor', b.x, b.z); }
    for (const p of s.proj) { if (p.dead) continue;
      if (p.type === 'homing' && p.tgt?.ctl === 'air' && !p.dg && !p.tgt.dead && Math.hypot(p.x - p.tgt.x, p.y - p.tgt.y, p.z - p.tgt.z) < 9) { p.dg = 1; const T = p.tgt; for (let i = 0; i < 3; i++) s.fx.smokePuff(T.x - Math.sin(T.h) * (2 + i * 2), T.y - 1, T.z - Math.cos(T.h) * (2 + i * 2), .7, .1, .9, 0); if (s.rnd() < ({ of35: .5, ob2: .5, of15: .42, efight: .15 }[T.k] ?? .25)) { p.tgt = { dead: true }; s.fx.explosion(p.x, p.y, p.z, 1.4, 'air'); } }
      if (p.swarm) { if (!p.tgt || p.tgt.dead) p.tgt = this.swarmTgt(p.x, p.z, 40) || p.tgt; } else if (p.away && (p.y > 95 || p.x < -50)) { p.dead = true; p.tr?.end(); } }
  }
  swarmTgt(x, z, r) { let b = null, bd = r; for (const e of this.s.ents) if (e.team === 1 && !e.dead && (e.k === 'esam' || e.k === 'tel' || e.k === 'etower')) { const d = hyp(e.x - x, e.z - z) + (e.k === 'etower' ? 25 : 0); if (d < bd) { bd = d; b = e; } } return b; }

  // ---------- the covert teams ----------
  setMark(T, by, secs = 80) { const s = this.s, was = this.marked(T); T.mark = s.t + secs; if (was) return; this.marks = (this.marks || 0) + 1; s.fx.ring(T.x, T.y + .5, T.z, T.r + 2, 0xff5a45, 1); s.snd('select', T.x, T.z); s.on('opmark', T, by); this.say(T.def.n + ': המטרה מסומנת', 'good', T); }
  pickMark(x, z, r) { let b = null, bd = r; for (const e of this.s.ents) if (e.team === 1 && !e.dead && !this.marked(e) && (e.k === 'tel' || ['tunnel', 'ebunker', 'esam', 'ehq'].includes(e.k))) { const d = hyp(e.x - x, e.z - z) - (e.k === 'tel' ? 30 : 0) - e.r * .8; if (d < bd) { bd = d; b = e; } } return b; }
  watch(u, dt) {
    const s = this.s; if (u.drop > 0) { u.hid = 1; return; } const moving = u.sp > .6, R = u.eye = (moving ? 13 : 6.5) * this.L.eye; let near = null, nd = 1, close = 0, walk = 0;
    s.near(u.x, u.z, 27, (e, d) => { if (e.team !== 1 || e.off > s.t || e.ctl || !(e.kind === 'inf' || e.kind === 'veh' || e.k === 'etower')) return; close = 1; if (e.sp > .6 && d < 25 && (e.x - u.x) * Math.sin(e.h) + (e.z - u.z) * Math.cos(e.h) < 0 && (!walk || d < hyp(walk.x - u.x, walk.z - u.z))) walk = e; const k = d / (e.k === 'etower' ? R * 1.3 : R); if (k < nd) { nd = k; near = e; } });
    if (near) u.sus = Math.min(1, u.sus + dt * (.34 + (1 - nd) * 1.4)); else u.sus = Math.max(0, u.sus - dt * .5); const shot = u.fireT && s.t - u.fireT < .4;
    if (u.sus >= 1 || shot) { if (u.hid) this.exposed(u, shot); u.hot = Math.max(u.hot, s.t + 6); } else if (!u.hid && close) u.hot = Math.max(u.hot, s.t + 2.5); u.hid = s.t >= u.hot ? 1 : 0; if (u.k !== 'mossad') return;
    // a hidden team on its way drops to the ground while a patrol comes closer, unless the player has just told it to go
    if (walk && u.hid && (u.path || u.ctl) && !(u.brave > s.t) && (u.low = (u.low || 0) + dt) < 14) { u.ctl = 'low'; u.sp = 0; return; } if (!walk) u.low = 0; if (walk && u.hid && u.o === 'idle' && !(u.brave > s.t)) { u.brave = s.t + 5; const a = Math.atan2(u.x - walk.x, u.z - walk.z), side = Math.sin(a - walk.h) > 0 ? 1 : -1, b = walk.h + side * 1.3, p = s.nav.near(u.x + Math.sin(b) * 16, u.z + Math.cos(b) * 16); if (p && !s.nav.avoid[s.nav.cell(...p)]) s.go(u, ...p, 'move'); }   // at rest it steps out of the way
    if (u.ctl) u.ctl = undefined;
    if (u.hid && u.hp < u.mhp && s.t - u.hitT > 10) u.hp = Math.min(u.mhp, u.hp + 5 * dt); const T = u.goal;
    if (u.o === 'mark' || u.o === 'open' || u.o === 'charge') {
      if (!T || T.dead || T.used) { u.o = 'idle'; u.goal = null; u.path = null; return; } const d = s.dist(u, T), need = u.o === 'mark' ? HOVER : u.o === 'open' ? 4 : 3.2;
      if (d > need) { if (!u.path && !u.pend) { if (++u.near0 > 6) { u.o = 'idle'; return; } let x = T.x, z = T.z; if (u.o === 'charge') { [x, z] = s.edge(T, u.x, u.z); const a = Math.atan2(u.x - x, u.z - z); x += Math.sin(a) * 2; z += Math.cos(a) * 2; } s.ask(u, x, z); } s.follow(u, dt); return; }
      u.path = null; u.sp = 0; u.h = turn(u.h, Math.atan2(T.x - u.x, T.z - u.z), 5 * dt); u.work += dt / { mark: T.k === 'tel' ? 1.4 : 3, open: 3.5, charge: 5 }[u.o]; if (u.work < 1) return;
      if (u.o === 'mark') this.setMark(T, u); else if (u.o === 'open') this.open(T); else this.plant(T, u); u.o = 'idle'; u.goal = null; u.work = 0; return;
    }
    // a team at rest keeps an eye on what it has marked, and marks a launcher that shows up by itself
    if ((u.o === 'idle' || u.o === 'hold') && u.hid && !(u.look > s.t)) { u.look = s.t + 1; s.near(u.x, u.z, HOVER, e => { if (e.team !== 1 || e.dead) return; if (e.mark > s.t && e.mark < s.t + 50) e.mark = s.t + 50; else if (e.k === 'tel' && !this.marked(e)) this.setMark(e, u); }); }
  }
  exposed(u, shot) { const s = this.s; this.say(u.k === 'cache' ? 'סיור מצא את מחסן הרחפנים' : shot ? 'הירי חשף את הצוות' : 'הצוות נחשף! התרחק מהשומרים', 'bad', u); this.alarm(u.x, u.z, 42); if (u.k === 'mossad') this.cue('exposed', u); if (s.t > this.qrf && u.k === 'mossad') { this.qrf = s.t + 70; const b = this.sites.filter(e => !e.dead && e.k !== 'esam').sort((a, c) => hyp(a.x - u.x, a.z - u.z) - hyp(c.x - u.x, c.z - u.z))[0]; if (b && s.ents.filter(e => e.team === 1 && !e.isB).length < 60) s.later(3, () => { const p = s.exitOf(b); for (const k of this.L.guard > 2 ? ['technical', 'militant', 'militant'] : ['technical']) { const e = s.addU(k, p[0], p[1], 1); e.home = [p[0] + (s.rnd() - .5) * 8, p[1] + (s.rnd() - .5) * 8]; s.go(e, u.x, u.z, 'amove'); } }); } }
  alarm(x, z, r) { const s = this.s; s.near(x, z, r, e => { if (e.team === 1 && !e.isB && !e.ctl && !e.tgt) s.go(e, x + (s.rnd() - .5) * 6, z + (s.rnd() - .5) * 6, 'amove'); }); }
  open(c) {
    const s = this.s, T0 = this.swarmTgt(c.x, c.z, 85); if (!T0) { this.say('אין סוללה בטווח המחסן', 'bad', c); return; } c.used = 1; this.opened = (this.opened || 0) + 1; this.say('נחיל הרחפנים בדרך אל הנ"מ', 'good', c); s.on('opswarm', c); this.cue('swarm', c);
    for (let i = 0; i < 8; i++) s.later(.5 + i * .4, () => { const T = this.swarmTgt(c.x, c.z, 85); if (!T) return; const a = Math.atan2(T.x - c.x, T.z - c.z) + (s.rnd() - .5) * 1.6; s.proj.push({ type: 'homing', swarm: 1, team: 0, pal: 'il', src: null, tgt: T, x: c.x, y: c.y + 2.6, z: c.z, vx: Math.sin(a) * 6, vy: 9, vz: Math.cos(a) * 6, sp: 17 + s.rnd() * 3, dmg: 205, vs: 'atgm', splash: 0, look: 'heat', boom: 1.6, model: 'quad', sam: true, t: 0, tr: s.fx.trail('drone', 0) }); s.snd('drone', c.x, c.z, .7); });
    s.later(16, () => { if (!c.dead) { s.remove(c); s.on('gone', c); } });
  }
  plant(b, u) { const s = this.s; this.say('המטען הוטמן. עשר שניות להתרחק', 'good', b); u.o = 'idle'; s.later(10, () => { if (b.dead) return; s.fx.explosion(b.x, b.y + 1, b.z, 9, 'ground', 'concrete', 'house'); s.snd('explosion_l', b.x, b.z); s.dmg(b, b.k === 'ebunker' ? 1700 : 1500, 'bomb', null); this.alarm(b.x, b.z, 45); }); const a = Math.atan2(u.x - b.x, u.z - b.z); s.move([u], u.x + Math.sin(a) * 24, u.z + Math.cos(a) * 24); }

  // ---------- launchers ----------
  pad(c, dt) {
    const s = this.s, L = this.L; if (c.tel?.dead) { this.rack(c, c.tel); c.tel = null; c.st = 'in'; c.next = L.every * 1.5; } if (c.b.off > s.t || c.tel?.off > s.t) return;
    if (!c.tel) { if (c.b.dead) return; if ((c.next -= dt) > 0) return; const x = c.b.x + Math.sin(c.dir) * (4.5 + c.o), z = c.b.z + Math.cos(c.dir) * (4.5 + c.o), u = s.addE(UNITS.tel, x, z, 1); Object.assign(u, { ctl: 'tel', o: 'hold', h: c.dir, lay: 'land', path: null, tgt: null, sp: 0, lift: 0 }); u.y = s.H(x, z); s.on('add', u); c.tel = u; c.st = 'out'; c.t = 0; c.n = Math.min(9, Math.round(L.n0 + L.grow * s.t / 60)); u.pad = c; this.say('משגר יצא מהמנהרה', 'bad', u); s.on('optel', u); if (!this.said.tel) { this.said.tel = 1; this.cue('launcher', u); } }
    const u = c.tel, d = hyp(u.x - c.b.x, u.z - c.b.z), go = v => { u.x += Math.sin(c.dir) * v * dt; u.z += Math.cos(c.dir) * v * dt; u.y = s.H(u.x, u.z); u.sp = Math.abs(v); }; c.t += dt; u.left = undefined; this.rack(c, u);
    if (!(c.scan > s.t)) { c.scan = s.t + .4; s.scans.push({ x: u.x, z: u.z, r: 9, until: s.t + .9 }); }   // satellites follow it as long as it is out
    if (c.st === 'out') { go(3.6); u.left = L.up + (13 + c.o - d) / 3.6; if (d >= 13 + c.o) { c.st = 'up'; c.t = 0; } }
    else if (c.st === 'up') { u.sp = 0; u.lift = Math.min(1, c.t / (L.up * .75)); u.left = L.up - c.t; if (c.t >= L.up) { c.st = 'fire'; c.t = 0; c.shot = 0; } }
    else if (c.st === 'fire') { u.left = 0; if (c.t >= c.shot * 1.1 && c.shot < c.n) { c.shot++; u.fireT = s.t; const p = { team: 1, pal: s.m.pal, x: u.x, y: u.y + 3, z: u.z, model: 'ballistic', splash: 0, dmg: 0, vs: 'he', away: 1 }; s.arc(p, -190, 0, u.z + (120 - u.z) * .4, 44, .62); p.t = 0; p.tr = s.fx.trail('ballistic', 1); s.proj.push(p); s.fx.launch(u.x, u.y + 3, u.z, Math.atan2(-190 - u.x, (120 - u.z) * .4), 1.2, 1.7, p.tr); s.snd('rocket', u.x, u.z); if (c.shot === 1) this.fire(c.n, u); } if (c.t > c.n * 1.1 + 1.2) c.st = 'back'; }
    else { u.lift = Math.max(0, u.lift - dt * .8); if (u.lift > 0) return; go(-3.2); if (d < 4.6 + c.o || c.b.dead) { s.remove(u); s.on('gone', u); c.tel = null; c.st = 'in'; c.next = L.every * (.9 + s.rnd() * .2); } }
  }
  // the missile on the launcher: lies along it and is raised until it stands
  rack(c, u) {
    const s = this.s, on = (c.st === 'out' || c.st === 'up') && !u.dead; let m = c.mis; if (!on) { if (m) m.T = 0; c.mis = null; return; } if (!m) s.flys.push(m = c.mis = { model: 'ballistic', pal: s.m.pal, x: u.x, y: u.y, z: u.z, h: 0, sp: 0, t: 0, T: 1e9, drops: [], rack: 1 });
    const a = Math.max(.02, u.lift * 1.5), k = Math.cos(a); m.vx = -Math.sin(u.h) * k; m.vz = -Math.cos(u.h) * k; m.vy = Math.sin(a); m.x = u.x - Math.sin(u.h) * (.6 + u.lift * 1.6); m.z = u.z - Math.cos(u.h) * (.6 + u.lift * 1.6); m.y = u.y + 3.1 + Math.sin(a) * 2.4;
  }
  /** A barrage is on its way to Israel: the red alert shows where and when. */
  fire(n, u) {
    const s = this.s, eta = 13; this.fired++; s.on('launch', 'ballistic', n); const A = []; for (let i = 0; i < Math.min(3, 1 + (n / 2 | 0)); i++) { const c = CITY[s.rnd() * CITY.length | 0]; if (!A.includes(c)) A.push(c); } const list = A.map(([a, region]) => ({ id: a + s.t, area: a, region, x: u.x, z: u.z, eta, until: s.t + eta + 5, cls: 'ballistic' })); s.alerts.push(...list); s.on('alert', list[0]);
    this.volley.push({ t: s.t + eta, n, at: A[0][0] });
  }
  land(v) {
    const s = this.s, k = Math.min(.95, this.L.icept + (this.shieldT > s.t ? .13 : 0)); let hit = 0; for (let i = 0; i < v.n; i++) if (s.rnd() > k) hit++; this.inter += v.n - hit; this.leaked += hit; this.siren = 0; if (hit) this.hurt(hit * this.L.hurt);
    this.say(hit ? `${count(hit, 'טיל אחד פגע', 'טילים פגעו')} באזור ${v.at}, ${count(v.n - hit, 'אחד יורט', 'יורטו')}` : `כל הטילים לעבר ${v.at} יורטו`, hit ? 'bad' : 'good'); if (hit) s.snd('explosion_l', s.hq.x, s.hq.z, .35);
  }
  hurt(v) { this.home = Math.max(0, this.home - v); this.hurtAt = this.s.t; if (this.home < 50) { if (!this.said.h50) this.cue('home_low'); this.once('h50', 'העורף סופג. צוד את המשגרים', 'bad'); } if (this.home < 25) this.once('h25', 'העורף על סף קריסה', 'bad'); }

  // ---------- main step ----------
  killed(t, src) {
    const s = this.s, k = t.k; t.tr?.end(); if (t.team === 1) { this.dead[k] = (this.dead[k] || 0) + 1; if (t.isB) this.shun(); const v = PRIZE[k]; if (v) this.gain(v, t);
      if (k === 'esam' && this.b2got < 1 && this.dead.esam >= this.b2need) this.grant(); if (k === 'ebunker' && this.b2got < 2) this.grant(); if (k === 'esam' && this.dead.esam === 1) this.say('הסוללה הראשונה נפלה. מטוסי F-15 זמינים', 'good', t), this.cue('first_sam', t); if (k === 'tunnel') this.say('מתחם השיגור נחסם', 'good', t); if (k === 'ebunker') { this.say('המתקן התת־קרקעי הושמד', 'good', t); this.cue('site_down', t); } return; }
    if (k === 'mossad') { this.say('איבדנו קשר עם צוות מוסד', 'bad', t); this.cue('team_lost', t); this.hurt(2); }
    if (k === 'pilot') { this.say('הטייס נפל בשבי', 'bad', t); this.hurt(5); }
    if (k === 'tanker') { this.say('המתדלק הופל', 'bad', t); this.hurt(4); this.ready.tanker = s.t + 60; }
    const q = this.sq[k.slice(1)]; if (q || k === 'ob2') { if (q) q.all--; this.lostJets++; this.hurt(3); const x = clamp(t.x, 6, s.size - 6), z = clamp(t.z, 6, s.size - 6); if (t.x > -4) s.later(1, () => { const u = s.addU('pilot', x, z, 0); u.hp = u.mhp / 3; u.ctl = 'still'; u.hid = 1; u.sus = 0; u.drop = 22; u.chute = 1; u.until = s.t + 95; this.say('מטוס הופל, הטייס נטש. שלח צוות לחלץ אותו', 'bad', u); this.cue('jet_lost', u); s.later(14, () => { if (!u.dead) this.alarm(u.x, u.z, 46); }); }); }
    if (k === 'oherm') this.say('הכטב"ם הופל', 'bad', t);
  }
  grant() { this.b2++; this.b2got++; this.say('וושינגטון אישרה: מפציץ B-2 בדרך לאזור', 'good'); this.cue('b2_ready'); this.s.on('news', { key: 'b2ok', kind: 'home', title: 'סיוע אמריקאי: מפציץ חמקן הועמד לרשות המבצע', text: 'הפגיעה תוכוון מהשטח', prio: 3 }); }
  step(dt) {
    const s = this.s, L = this.L; this.pts = Math.min(40, this.pts + L.per * dt / 60); s.money = Math.floor(this.pts); s.stats.inter = this.inter; s.stats.leaked = this.leaked; const f = this.fuel() ? 2.4 : 1; for (const k in this.sq) { const q = this.sq[k]; q.back = q.back.map(t => t - dt * f).filter(t => t > 0); }
    for (const c of this.pads) this.pad(c, dt); this.guard(dt); for (const e of s.ents) { if (e.dead) continue; if (e.k === 'mossad' || e.k === 'cache') this.watch(e, dt); else if (e.k === 'pilot') this.pilot(e, dt); }
    for (const v of this.volley) if (v.t <= s.t && (v.done = 1)) this.land(v); this.volley = this.volley.filter(v => !v.done); if (this.volley.length) this.siren = s.t + .5; for (const a of s.alerts) a.eta = Math.max(0, a.eta - dt); for (let i = 0; i < s.alerts.length; i++) if (s.alerts[i].until < s.t) s.on('allclear', s.alerts.splice(i--, 1)[0]);
    if ((this.tick = (this.tick || 0) - dt) > 0) return; this.tick = 1; const t = this.tanker();
    for (const p of this.patrols) { p.us = p.us.filter(u => !u.dead); if (!p.us.length || p.us.some(u => u.tgt || u.o !== 'idle')) continue; if (p.wait-- > 0) continue; p.i = (p.i + 1) % p.pts.length; p.wait = 3; s.move(p.us, ...p.pts[p.i], 'amove'); }
    for (const e of s.ents) if (e.home && e.team === 1 && !e.dead && e.o === 'idle' && !e.tgt && hyp(e.x - e.home[0], e.z - e.home[1]) > 9) s.go(e, ...e.home, 'amove');
    for (const q of this.late) if (!q.done && s.t >= q.late * (s.diff === 'easy' ? 1.4 : 1)) { q.done = 1; const b = this.site(q); this.shun(); s.fx.dust(b.x, b.y, b.z, 6); this.say('סוללת נ"מ חדשה נפרסה', 'bad', b); }
    if (t && !t.job.away && t.x > -20 && s.t > this.nextFight) { this.nextFight = s.t + (s.diff === 'hard' ? 115 : 150); for (let i = 0; i < 2; i++) s.later(i * 1.2, () => { const u = s.addU('efight', s.size + 60, s.size * .375 + i * 16, 1); Object.assign(u, { st: 'out', ctl: 'air', h: -Math.PI / 2, sp: 27, job: { st: 'go', T: t, gap: 1 } }); u.tr = s.fx.trail('jet', 1); }); this.say('מיירטי אויב בדרך למתדלק. שלח F-35 או הסג אותו', 'bad', t); this.cue('tanker_threat', t); }
    if (s.t >= this.fresh) { this.fresh += 240; this.spare++; this.once('fresh', 'צוות מוסד נוסף מוכן לצניחה', 'good'); const q = this.sq.f35; if (q.all < 2) { q.all++; this.say('מטוס F-35 נוסף הועבר למבצע', 'good'); } }
    if ((this.hintT -= 1) <= 0) { this.hintT = 2; this.hint = this.next(); }
  }
  pilot(u, dt) { const s = this.s; if (u.drop > 0) return; const c = this.crew().find(e => hyp(e.x - u.x, e.z - u.z) < 6); if (c) { this.gain(4, u); this.home = Math.min(100, this.home + 4); this.rescued = (this.rescued || 0) + 1; this.say('הטייס חולץ', 'good', u); this.cue('pilot_saved', u); s.remove(u); s.on('gone', u); return; } if (s.t > u.until || s.ents.some(e => e.team === 1 && !e.dead && !e.ctl && e.kind === 'inf' && hyp(e.x - u.x, e.z - u.z) < 5)) s.kill(u); }

  // ---------- what comes next ----------
  /** Something is already on its way to this target. */
  aimed(T) { const s = this.s; return s.ents.some(e => !e.dead && e.job?.T === T && (e.am > 0 || e.k === 'of35' && !T.isB)) || s.proj.some(p => p.cls === 'cruise' && hyp(p.tx - T.x, p.tz - T.z) < 12) || !!this.sent && this.sent.T === T && this.sent.until > s.t; }
  can(k, keep = 0) { return !this.err(k) && this.pts >= PACK[k].cost + keep; }
  /** One short sentence: the most useful order that can be given right now. `todo` holds the same as data: package or team order, target (it pulses on the field, the map and the card). */
  next() {
    const s = this.s, say = (t, k, T, u) => { this.todo = k ? { k, T, u } : null; return t; }, all = s.ents.filter(e => !e.dead), foe = k => all.filter(e => e.team === 1 && e.k === k), C = this.crew(), D = (a, b) => hyp(a.x - b.x, a.z - b.z), near = (L, u) => [...L].sort((a, b) => D(a, u) - D(b, u))[0], sams = this.sams();
    const hot = C.find(u => !u.hid && !(u.drop > 0)); if (hot) { const e = near(all.filter(e => e.team === 1 && !e.isB && !e.ctl), hot); return say(`צוות ${hot.num} נחשף. הרחק אותו מהשומרים`, 'away', e, hot); }
    const P = all.find(e => e.k === 'pilot'), pu = P && near(C.filter(u => !(u.drop > 0)), P); if (pu && D(pu, P) < 110 && !(pu.want && pu.goal === undefined && this.sent?.T === P && this.sent.until > s.t)) return say(`טייס מחכה לחילוץ. שלח אליו את צוות ${pu.num}`, 'fetch', P, pu);
    const tel = foe('tel').filter(T => T.left > 7 && !this.aimed(T)).sort((a, b) => a.left - b.left)[0], open = foe('tel').length > 0;
    if (!this.marks && !tel) { const u = C.find(u => !(u.drop > 0)), T = u && near(foe('esam'), u); if (T && u.goal !== T) return say(`בחר את צוות ${u.num} (מקש ${u.num}), ולחץ לחיצה ימנית על סוללת הנ"מ המהבהבת כדי לסמן אותה`, 'mark', T, u); }
    if (tel) { const n = `משגר יורה בעוד ${Math.ceil(tel.left)} שניות. `; if (this.marked(tel) && this.can('lrm')) return say(n + 'שלח אליו טילים (E)', 'lrm', tel); if (this.can('f35')) return say(n + 'שלח אליו F-35 (Q)', 'f35', tel); if (this.can('cyber') && tel.left < 12) return say(n + 'שתק אותו במתקפת סייבר (F)', 'cyber', tel); }
    const F = foe('efight')[0], tank = this.tanker(); if (F && tank && !tank.job.away && !this.aimed(F) && this.can('f35')) return say('מיירטי אויב בדרך למתדלק. שלח אליהם F-35 (Q)', 'f35', F);
    if (this.home < 78 && (open || this.volley.length) && this.shieldT < s.t && this.can('shield', this.home < 45 ? 0 : 2)) return say('העורף סופג. הפעל תגבור חץ (H)', 'shield');
    const keep = open ? 4 : 1; for (const T of all) { if (T.team !== 1 || !this.marked(T) || this.aimed(T)) continue;
      if (T.k === 'ebunker') { if (this.b2 && this.cover('b2', T) < 1) return say('המתקן מסומן והדרך פתוחה. שלח את ה-B-2 (R)', 'b2', T); if (!this.b2 && this.b2got > 1 && this.cover('f15', T) < 1 && this.can('f15', keep)) return say('המתקן מסומן. שלח אליו F-15 (W)', 'f15', T); }
      else if (T.k === 'esam') { if (this.can('f35', keep)) return say('הסוללה מסומנת. שלח אליה F-35 (Q)', 'f35', T); if (this.can('lrm', keep)) return say('הסוללה מסומנת. שלח אליה טילים (E)', 'lrm', T); }
      else if (T.k === 'tunnel') { if (this.can('f15', keep) && this.cover('f15', T) < 1) return say('מתחם השיגור מסומן. שלח אליו F-15 (W)', 'f15', T); if (this.can('lrm', keep) && this.cover('lrm', T) < 2) return say('מתחם השיגור מסומן. שלח אליו טילים (E)', 'lrm', T); } }
    if (this.dead.esam && !tank && this.can('tanker', 1 + keep)) return say('שלח מתדלק (T). המטוסים יחזרו מהר יותר', 'tanker');
    const goals = [...this.caches(), ...foe('esam'), ...foe('tunnel'), ...foe('ebunker')].filter(T => !this.marked(T) && !C.some(u => u.goal === T)), W = T => T.k === 'cache' ? -30 : T.k === 'esam' ? sams.length > 3 ? 0 : 25 : T.k === 'tunnel' ? 6 : this.b2 ? -10 : 60;
    for (const u of C) { if (u.o !== 'idle' || !u.hid || u.drop > 0 || u.path || this.sent?.u === u && this.sent.until > s.t) continue; const g = u.last; if (g && !g.dead && this.marked(g) && g.k !== 'esam') continue; const T = goals.sort((a, b) => D(a, u) + W(a) - D(b, u) - W(b))[0]; if (T) return say(T.k === 'cache' ? `שלח את צוות ${u.num} אל מחסן הרחפנים. הנחיל יפיל סוללת נ"מ` : `צוות ${u.num} פנוי. לחיצה ימנית על ${T.k === 'esam' ? 'סוללת הנ"מ המהבהבת' : T.k === 'tunnel' ? 'מתחם השיגור המהבהב' : 'המתקן התת־קרקעי המהבהב'}`, T.k === 'cache' ? 'open' : 'mark', T, u); }
    if (C.length < 2 && this.can('team', C.length ? keep : 0)) { const T = goals[0]; return say(C.length ? 'הצנח צוות נוסף (A), רחוק מהשומרים' : 'אין צוותים בשטח. הצנח צוות חדש (A)', 'team', T); }
    if (!C.length && !this.spare && this.can('hermes')) { const T = [...foe('tunnel'), ...foe('ebunker')].find(T => !this.sams(T.x, T.z, 46).length); if (T) return say('סמן את המטרה המהבהבת בכטב"ם סיור (Y)', 'hermes', T); }
    const b = sams.filter(b => !this.aimed(b) && this.cover('f35', b) < 1).sort((a, b) => a.x - b.x)[0]; if (b && this.can('f35', 5)) return say('יש די נקודות. שלח F-35 (Q) אל הסוללה המהבהבת', 'f35', b);
    if (this.pts > 14) { const T = foe('tunnel').find(T => this.cover('f15', T) < 1 && !this.aimed(T)) || (this.b2got > 1 || !this.b2 && !sams.length) && foe('ebunker')[0]; if (T && this.can('f15')) return say('הדרך פתוחה. שלח F-15 (W) אל המטרה המהבהבת', 'f15', T); }
    if (this.shieldT < s.t && this.pts > 22 && this.can('shield')) return say('יש עודף נקודות. הפעל תגבור חץ (H)', 'shield');
    return say(this.pts < 4 ? 'הנקודות מצטברות. שמור על הצוותים מוסתרים' : C.some(u => u.o !== 'idle') ? 'הצוותים בעבודה. המתן לסימון המטרה' : 'השמד סוללות נ"מ ממערב למזרח, ופתח דרך למטוסים');
  }
  goals() {
    const s = this.s, n = (k, all) => { const l = s.ents.filter(e => e.k === k && !e.dead && e.team === 1).length; return [all - l, all]; }, all = k => s.m.foes.filter(f => f.k === k).length, [a, A] = n('ebunker', all('ebunker')), [b, B] = n('tunnel', all('tunnel')); const out = this.pads.some(c => c.tel && !c.tel.dead);
    s.gs = [{ n: s.m.goals[0].n, ok: a === A, s: `${a}/${A}` }, { n: s.m.goals[1].n, ok: b === B, s: `${b}/${B}` }, { n: s.m.goals[2].n, ok: false, s: Math.ceil(this.home) + '%', keep: true }]; if (s.ended) return;
    if (this.home <= 0) return this.end(false, 'העורף לא עמד במטחים'); const jets = this.sq.f35.all + this.sq.f15.all; if (!this.crew().length && !this.spare && !jets && !this.b2 && this.pts < 3) return this.end(false, 'הצוותים והמטוסים אבדו');
    if (a === A && b === B && !out) this.end(true, 'המתקנים ומתחמי השיגור הושמדו');
  }
  end(win, why) { const s = this.s; s.ended = { win, why, stars: win ? 1 + (this.home >= 55 ? 1 : 0) + (this.lostJets <= 1 && this.home >= 40 ? 1 : 0) : 0, time: s.t }; s.on('end', s.ended); }
}
