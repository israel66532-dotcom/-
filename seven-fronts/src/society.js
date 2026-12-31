// The country behind the army as decisions: now and then a card with one question and two or three answers. Rules only, no graphics.
// Silence means "postponed": a battle in which nobody answers is step for step the battle without cards. So nothing here may call sim.rnd()
// before an answer (the cards have a row of random numbers of their own), and every factor stands at exactly 1 until then.
// Everything that runs is kept as an end time in one plain object, econ.soc, never as sim.later: an open job would block saving.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TIME = 40, WAIT = 120, GAP = 360, FIRST = 240, REST = 60;   // seconds a card is open; may wait folded; between two cards; before the first; where the meter rests
const NORTH = 0, HAIFA = 1, TELAVIV = 2, JERUSALEM = 3, ASHKELON = 4;
/** where demonstrations take place: in the news, and the city of the map */
export const PLACE = { [TELAVIV]: 'במרכז תל אביב', [JERUSALEM]: 'בכניסה לירושלים', [HAIFA]: 'במרכז חיפה' };

// A card: n title, q the question, i icon, when(econ, soc) its moment, at(econ, soc) the place on the map, o the answers.
// An answer: t text of the button, cost money, c chips [icon, text, 1 gain | -1 price | 0 plain], d the full rule, r points of the meter, say the line in the news, go(econ, soc) what happens.
export const CARDS = {
  vol: {
    n: 'גל התנדבות', q: 'אלפי מתנדבים מתייצבים. לאן לכוון אותם?', i: 'hand', when: () => true, at: E => farm(E),
    o: [
      { t: 'לעבודה במשקים ובמפעלים', c: [['coins', '+15% להכנסת העובדים', 1], ['clock', '4 דק׳', 0]], d: 'במשך ארבע דקות ההכנסה שתלויה בעובדים גבוהה ב־15%.', say: 'מתנדבים יצאו לשדות ולמפעלים', go: (E, S) => { S.workT = E.s.t + 240; scene(E, 'help', farm(E), 120); } },
      { t: 'לשיקום בתים ואתרים שנפגעו', c: [['tool', 'תיקון מהיר פי 4', 1], ['clock', '2:30 דק׳', 0]], d: 'במשך שתי דקות וחצי בתים ואתרים שנפגעו מתוקנים מעצמם פי ארבעה מהר יותר.', say: 'מתנדבים יצאו לשקם בתים שנפגעו', go: (E, S) => { S.healT = E.s.t + 150; scene(E, 'help', hurt(E), 120); } },
    ],
  },
  reserve: {
    n: 'המילואים', q: 'המילואים מתארכים. במקומות העבודה חסרות ידיים.', i: 'clock', when: (E, S) => S.calls % 2 === 1 && S.said !== S.calls && E.s.t - S.callT >= 45 && E.reserveT - E.s.t >= 110, at: E => gate(E), twice: 1,
    o: [
      { t: 'מענק למשפחות, לעצמאים ולמעסיקים', cost: 250, r: 5, c: [['coins', 'ירידה בהכנסה: 10% במקום 25%', 1]], d: 'עד סוף הגיוס ההכנסה מהעובדים יורדת בעשירית במקום ברבע.', say: 'אושר מענק למשרתי המילואים, למשפחות ולמעסיקים', go: (E, S) => { S.part = .9; scene(E, 'stay', gate(E), 90); } },
      { t: 'רוטציה: חלק מהאנשים חוזרים הביתה', c: [['coins', 'ההכנסה חוזרת עכשיו', 1], ['clock', 'הגיוס הבא דקה מאוחר יותר', -1]], d: 'חלק מאנשי המילואים חוזרים לעבודה וההכנסה מתאוששת מיד. הכוחות שהתייצבו נשארים. הגיוס הבא אפשרי דקה מאוחר יותר.', say: 'רוטציה במילואים: ראשונים חוזרים הביתה', go: (E, S) => { E.reserveT = E.s.t; E.ready.reserve += 60; scene(E, 'home', gate(E), 90); } },
      { t: 'הארכת השירות בשתי דקות', r: -5, c: [['swords', '+3 כוחות חי"ר עכשיו', 1], ['coins', 'ההכנסה נמוכה 2 דק׳ נוספות', -1]], d: 'שתי כיתות רובאים וחוליית ספייק מתייצבות עכשיו במפקדה. ההכנסה נמוכה שתי דקות נוספות.', say: 'שירות המילואים הוארך, כוחות נוספים מתייצבים', go: (E, S) => { E.reserveT += 120; S.due.push({ t: E.s.t, u: ['rifle', 'rifle', 'spike'] }); scene(E, 'come', gate(E), 90); } },
    ],
  },
  draft: {
    n: 'מי מתגייס', q: 'לצבא חסרים לוחמים. איך מרחיבים את השורות?', i: 'shield', when: (E, S) => E.s.t >= 600 && (S.calls > 0 || E.s.t >= 900), at: E => gate(E),
    o: [
      { t: 'מסלולים ייעודיים לחרדים, בהסכמה ובהדרגה', cost: 600, r: 3, c: [['swords', '+6 כיתות חי"ר, בהדרגה', 1], ['clock', 'הראשונה בעוד 4 דק׳', -1]], d: 'מסלולי שירות ששומרים על אורח החיים, למי שבוחר בהם. בעוד ארבע דקות מצטרפת כיתת רובאים ראשונה, ואחריה עוד חמש, אחת בכל שתי דקות.', say: 'נפתחו מסלולי שירות ייעודיים', go: (E, S) => { for (let i = 0; i < 6; i++) S.due.push({ t: E.s.t + 240 + i * 120, u: ['rifle'], say: !i }); scene(E, 'intake', gate(E), 150); } },
      { t: 'חובת גיוס שווה לכולם, כבר עכשיו', r: -8, c: [['swords', '+5 כוחות חי"ר בקרוב', 1], ['coins', '−8% להכנסת העובדים, 5 דק׳', -1]], d: 'בעוד דקה וחצי מצטרפות שתי כיתות רובאים וחוליית ספייק, ואחריהן עוד שתי כיתות. במשך חמש דקות ההכנסה מהעובדים נמוכה ב־8%, וצפויה הפגנה בכניסה לירושלים.', say: 'צווי גיוס נשלחים לכל בני הגיל', go: (E, S) => { S.draftT = E.s.t + 300; S.due.push({ t: E.s.t + 90, u: ['rifle', 'rifle', 'spike'], say: true }, { t: E.s.t + 210, u: ['rifle'] }, { t: E.s.t + 300, u: ['rifle'] }); S.call = { c: JERUSALEM, t: E.s.t + 40, till: E.s.t + 420 }; scene(E, 'intake', gate(E), 150); } },
      { t: 'ההסדר הקיים נשאר, ומחזקים את המילואים', cost: 600, c: [['clock', 'הגיוס הבא דקה מוקדם יותר', 1], ['coins', 'ירידה בהכנסה: 18% במקום 25%', 1]], d: 'שירות המילואים מקבל תנאים טובים יותר: הגיוס הבא אפשרי דקה מוקדם יותר, ועד סוף הקרב כל גיוס מוריד את ההכנסה מהעובדים ב־18% במקום ב־25%. אין כיתות חדשות.', say: 'שירות המילואים חוזק בתנאים ובציוד', go: (E, S) => { S.base = .82; S.part = Math.max(S.part, .82); E.ready.reserve = Math.max(E.s.t, E.ready.reserve - 60); scene(E, 'come', gate(E), 90); } },
    ],
  },
  demo: {
    n: 'הפגנה גדולה', q: E => `אלפים מפגינים ${PLACE[E.demo?.city ?? TELAVIV]}. איך נערכים?`, i: 'city', when: E => !!E.demo && !!E.rally && E.rally.until - E.s.t > 48, at: E => E.demo && { x: E.demo.x, z: E.demo.z },
    o: [
      { t: 'דרכי מעקף וסדרנים, ההפגנה נמשכת', cost: 60, r: 2, c: [['coins', 'ירידה של 2% במקום 6%', 1]], d: 'סדרנים מכוונים את התנועה לרחובות הסמוכים. עד סוף ההפגנה ההכנסה מהעובדים יורדת ב־2% במקום ב־6%.', say: 'נפתחו דרכי מעקף סביב ההפגנה', go: (E, S) => { S.away = .98; if (E.demo) E.demo.guide = 1; } },
      { t: 'נציגי ציבור נפגשים עם המפגינים', cost: 200, r: 6, c: [['clock', 'נמשכת עוד חצי דקה', -1]], d: 'נציגי ציבור עולים לבמה קטנה ומקשיבים. ההפגנה נמשכת חצי דקה יותר, והחוסן בעורף עולה.', say: 'נציגי ציבור נפגשים עם המפגינים', go: E => { if (E.rally) E.rally.until += 30; if (E.demo) { E.demo.until += 30; E.demo.stage = 1; } } },
    ],
  },
  town: {
    n: 'יישוב תחת אש', q: (E, S) => `תושבי ${E.s.m.cities[S.hitC].n} שואלים: להישאר או לצאת?`, i: 'home', when: (E, S) => S.hitC >= 0 && E.s.t - S.hitT < 420, at: (E, S) => city(E, S.hitC),
    o: [
      { t: 'פינוי זמני למלונות, על חשבון המדינה', cost: 600, c: [['shelter', '65% פחות נזק לבתים, 6 דק׳', 1], ['coins', 'העיר בלי הכנסה', -1]], d: 'במשך שש דקות התושבים במלונות: כל פגיעה בבתי העיר גורמת 65% פחות נזק, והעיר אינה מכניסה דבר. אחר כך חוזרים הביתה.', say: 'התושבים יוצאים לפינוי זמני, למלונות', go: (E, S) => { S.outC = S.hitC; S.outT = E.s.t + 360; scene(E, 'leave', city(E, S.hitC), 360); } },
      { t: 'נשארים, ומוסיפים מיגון ליד הבתים', cost: 600, c: [['shelter', '25% פחות נזק לבתים, עד הסוף', 1]], d: 'מרחבים מוגנים נוספים מוצבים ליד הבתים: עד סוף הקרב כל פגיעה בבתי העיר גורמת 25% פחות נזק, והעבודה נמשכת.', say: 'מיגון נוסף מוצב ליד הבתים', go: (E, S) => { S.forts.push(S.hitC); scene(E, 'forts', city(E, S.hitC), 1e5); } },
    ],
  },
  sea: {
    n: 'הסחר בים סוף', q: 'המעבר בים סוף מסוכן. מה עושים עם הסחר?', i: 'ship', when: (E, S) => S.yem >= 2 && !!south(E), at: E => { const e = south(E).site.e; return { x: e.x, z: e.z }; },
    o: [
      { t: 'מצטרפים לליווי בין־לאומי של אוניות', cost: 400, c: [['ship', '+80% אוניות לאילת, 8 דק׳', 1], ['check', 'הנתיב לא נסגר', 1]], d: 'במשך שמונה דקות ירי מתימן אינו סוגר את הנתיב לאילת, ואוניות מגיעות אליה ב־80% יותר.', say: 'ליווי בין־לאומי לאוניות בדרך לאילת', go: (E, S) => { S.escortT = E.s.t + 480; } },
      { t: 'מפנים את המטענים לאשדוד ולחיפה', c: [['ship', '+30% אוניות לאשדוד ולחיפה', 1], ['lock', 'אין אוניות לאילת, 8 דק׳', -1]], d: 'במשך שמונה דקות לא יוצאות אוניות חדשות לאילת, ולחיפה ולאשדוד מגיעות 30% יותר. עכשיו חשוב לשמור על הנתיבים האלה.', say: 'מטענים מופנים מאילת לנמלי הים התיכון', go: (E, S) => { S.divertT = E.s.t + 480; } },
    ],
  },
};
const ORDER = ['demo', 'reserve', 'draft', 'town', 'sea'];

const city = (E, i) => { const c = E.s.m.cities[i]; return { x: c.x ?? c[1], z: c.z ?? c[2], c: i }; };
const farm = E => { const q = E.sites.find(q => q.k === 'cfarm') || E.sites[0]; return { x: q.e.x, z: q.e.z }; };
const gate = E => { const h = E.s.hq; return { x: h.x, z: h.z }; };
const south = E => E.lanes.find(l => l.astern);
/** the home or site that lost the most, else the middle of the first city */
const hurt = E => { let b = null, f = .97; for (const e of E.s.ents) if (!e.dead && (e.def.civ && e.city !== undefined || E.siteOf(e)) && !e.def.sea && e.k !== 'crig' && e.hp / e.mhp < f) { f = e.hp / e.mhp; b = e; } return b ? { x: b.x, z: b.z } : city(E, NORTH); };
/** something to be seen on the map (src/life-town.js); it has no part in the rules */
const scene = (E, k, p, secs) => { E.soc.scenes.push({ id: ++E.soc.ids, k, x: p.x, z: p.z, c: p.c, t0: E.s.t, until: E.s.t + secs }); };

export const fresh = sim => ({
  r: REST, why: '', max: 4, n: 0, last: -1e9, seen: {}, card: null, hold: false, ids: 0, rs: (Math.imul(sim.rs | 0, 0x9E3779B1) ^ 0x51ED270B) | 0, scenes: [], due: [],
  calls: 0, callT: 0, said: 0, base: .75, part: .75, away: .94, workT: 0, draftT: 0, healT: 0, outC: -1, outT: 0, forts: [], hitC: -1, hitT: 0, yem: 0, yemT: -1e9, escortT: 0, divertT: 0, call: null, where: TELAVIV, demos: 0,
});
const rnd = S => { let t = S.rs = S.rs + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- factors that src/econ.js asks for ----------
/** the word for the meter */
export const word = r => r < 40 ? 'מתוח' : r >= 75 ? 'איתן' : 'יציב';
export const meter = S => clamp(1 + (S.r - REST) * .002, .94, 1.06);
/** share of the income that needs people at work */
export const people = (S, t) => (S.workT > t ? 1.15 : 1) * (S.draftT > t ? .92 : 1) * meter(S);
export const empty = (S, t, i) => S.outC === i && S.outT > t;      // everybody of this city is in the hotels
export const heal = (S, t) => S.healT > t ? 4 : 1;
export const soft = (S, t, i) => (empty(S, t, i) ? .35 : 1) * (S.forts.includes(i) ? .75 : 1);
/** how many more ships call on this lane; 0: none sets out */
export const calls = (S, t, l) => S.escortT > t && l.astern ? 1.8 : S.divertT > t ? l.astern ? 0 : 1.3 : 1;
/** the city of the next demonstration: the first is always in Tel Aviv, then never twice in the same place */
export function nextPlace(S) { if (!S.demos++) return S.where = TELAVIV; const L = [TELAVIV, JERUSALEM, HAIFA].filter(c => c !== S.where); return S.where = L[rnd(S) * L.length | 0]; }

// ---------- what happens in the battle ----------
export const told = {
  called(E, S) { S.calls++; S.callT = E.s.t; S.part = S.base; },
  home(E, S, i) { if (i === NORTH || i === ASHKELON) { S.hitC = i; S.hitT = E.s.t; } },
  yemen(E, S) { if (E.s.t - S.yemT > 60) S.yem++; S.yemT = E.s.t; },
};

const alarm = s => s.alerts.length > 0 || !!s.ai?.big || s.ai?.preT > s.t || !!s.pre;
/** may a card come now? */
const calm = (E, S) => { const s = E.s; return !alarm(s) && !S.hold && E.quiet >= 20 && s.t >= FIRST && s.t - S.last >= GAP && !(s.truce && s.truce.t - s.t < 150); };
function choose(E, S) {
  if (!S.seen.vol) return 'vol'; const L = ORDER.filter(k => (!S.seen[k] || CARDS[k].twice && S.seen[k] < 2) && CARDS[k].when(E, S));
  return S.n >= S.max - 1 && !S.seen.draft ? L.find(k => k === 'draft') : L[0];      // the last place is kept for the question of who serves
}
/** the question, in a place that is only known now */
export const ask = (E, k) => typeof CARDS[k].q === 'string' ? CARDS[k].q : CARDS[k].q(E, E.soc);
export function offer(E, k) { const S = E.soc, s = E.s; S.card = { k, left: TIME, wait: 0, fold: false, id: ++S.ids, ...CARDS[k].at(E, S) }; S.seen[k] = (S.seen[k] || 0) + 1; S.n++; S.last = s.t; if (k === 'reserve') S.said = S.calls; s.on('card', 'open', S.card); }
const drop = (E, how) => { const c = E.soc.card; E.soc.card = null; E.s.on('card', how, c); };

/** once every quarter second, from Econ.step */
export function step(E, d) {
  const S = E.soc, s = E.s, t = s.t, c = S.card;
  if (S.r !== REST) S.r = Math.abs(S.r - REST) <= d / 120 ? REST : S.r + (S.r > REST ? -d : d) / 120;
  if (S.max && c) { c.fold = alarm(s) || S.hold; if (c.k === 'demo' && !E.demo) drop(E, 'gone'); else if (c.fold) { if ((c.wait += d) > WAIT) drop(E, 'gone'); } else if ((c.left -= d) <= 0) drop(E, 'gone'); }
  else if (c) drop(E, 'gone');
  else if (S.n < S.max && calm(E, S)) { const k = choose(E, S); if (k) offer(E, k); }
  if (S.due.length) S.due = S.due.filter(q => { if (t < q.t) return true; if (s.hq.dead) return false; const e = s.exitOf(s.hq); q.u.forEach((u, i) => s.addU(u, e[0] + i * 4 - 4, e[1] + 6, 0)); if (q.say) s.on('msg', 'כיתות חדשות סיימו הכשרה והתייצבו במפקדה', 'good', { x: e[0], z: e[1] }); return false; });
  if (S.scenes.length) S.scenes = S.scenes.filter(q => q.until > t);
}
/** null, or why this answer cannot be given */
export function why(E, i) { const S = E.soc, c = S.card, o = c && CARDS[c.k].o[i]; return !o ? 'ההחלטה כבר לא פתוחה' : c.fold ? 'ממתינים לסוף ההתרעה' : (o.cost || 0) > E.s.money ? 'אין מספיק תקציב' : null; }
export function answer(E, k, i) {
  const S = E.soc, s = E.s, c = S.card; if (!c || c.k !== k) return 'ההחלטה כבר לא פתוחה'; const err = why(E, i); if (err) return err; const o = CARDS[k].o[i], at = { x: c.x, z: c.z };
  if (o.cost) { s.money -= o.cost; E.note(CARDS[k].n, -o.cost); } if (o.r) { S.r = clamp(S.r + o.r, 0, 100); S.why = CARDS[k].n; }
  S.log = [...(S.log || []), [k, i]]; o.go(E, S); E.news('card_' + k + i, 'home', o.say, '', at, 2); drop(E, 'done'); return null;
}
