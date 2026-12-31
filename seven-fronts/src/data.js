import { ISRAEL } from './israel.js';
// All balance numbers and Hebrew texts. No rendering code here.

// damage multiplier per warhead against each armour class
export const VS = {
  mg:   { inf: 1, light: .5, heavy: .08, air: .6, bld: .15 },
  auto: { inf: 1, light: 1, heavy: .35, air: .8, bld: .45 },
  ap:   { inf: .45, light: 1.1, heavy: 1, air: 0, bld: .85 },
  atgm: { inf: .3, light: 1.2, heavy: 1.25, air: .5, bld: .8 },
  he:   { inf: 1.2, light: .95, heavy: .55, air: 0, bld: 1.2 },
  bomb: { inf: 1, light: 1.2, heavy: 1.2, air: 0, bld: 1.5 },
  sam:  { inf: 0, light: 0, heavy: 0, air: 1, bld: 0 },
};

// one: a single aimed round (sniper) ; tube: a mortar ; bgap: seconds between two rounds of a burst
// w: type bullet|shell|missile|rocket|sam ; cd seconds ; air/gnd: can hit ; look, boom: what the hit looks like (src/fx-blasts.js) and how large, picture only
const W = {
  rifle:   { type: 'bullet', vs: 'mg', dmg: 12, cd: .55, burst: 3, range: 17, gnd: 1, air: 1, snd: 'rifle' },
  sniper:  { type: 'bullet', one: 1, vs: 'mg', dmg: 95, cd: 2, range: 28, gnd: 1, snd: 'sniper' },
  engr:    { type: 'bullet', vs: 'mg', dmg: 12, cd: .6, burst: 2, range: 15, gnd: 1, air: 1, snd: 'rifle' },
  matador: { type: 'rocket', look: 'heat', boom: 2.4, vs: 'he', dmg: 150, cd: 5.5, range: 17, gnd: 1, speed: 34, splash: 2, model: 'rocket', snd: 'rocket', arm: 'רקטת פריצה' },
  spike:   { type: 'missile', look: 'heat', boom: 2, vs: 'atgm', dmg: 170, cd: 5.5, range: 30, gnd: 1, speed: 26, model: 'missile', snd: 'missile' },
  auto30:  { type: 'bullet', look: 'small', boom: .9, vs: 'auto', dmg: 17, cd: .5, burst: 2, range: 20, gnd: 1, air: 1, snd: 'autocannon', heavy: 1 },
  negev:   { type: 'bullet', vs: 'mg', dmg: 9, cd: 1.06, burst: 10, bgap: .065, range: 20, gnd: 1, air: 1, snd: 'mg', setup: 1.2, slow: .3 },
  hmgil:   { type: 'bullet', vs: 'auto', dmg: 9, cd: .4, burst: 2, range: 18, gnd: 1, air: 1, snd: 'hmg' },
  c120:    { cal: 1, type: 'shell', look: 'ap', boom: 2.2, vs: 'ap', dmg: 115, cd: 2.8, range: 25, gnd: 1, speed: 85, splash: 2, snd: 'cannon' },
  c120us:  { type: 'shell', look: 'ap', boom: 2.2, vs: 'ap', dmg: 118, cd: 2.7, range: 25, gnd: 1, speed: 85, splash: 2, snd: 'cannon' },
  h155:    { cal: 1.15, type: 'shell', look: 'he', boom: 3.3, vs: 'he', dmg: 130, cd: 4.6, range: 66, min: 14, gnd: 1, speed: 34, arc: .28, splash: 5, scatter: 2, snd: 'artillery', arty: 1 },
  mlrs:    { type: 'rocket', look: 'he', boom: 3.6, vs: 'he', dmg: 130, cd: 13, burst: 6, bgap: .28, range: 78, min: 20, gnd: 1, speed: 38, arc: .3, splash: 4.5, scatter: 3.5, model: 'rocket', snd: 'salvo', arty: 1 },
  hellfire:{ type: 'missile', look: 'heat', boom: 2.1, vs: 'atgm', dmg: 125, cd: 3.4, burst: 2, bgap: .35, range: 31, gnd: 1, speed: 34, model: 'missile', snd: 'missile' },
  chain30: { type: 'bullet', vs: 'auto', dmg: 8.8, cd: 3.4, burst: 10, bgap: .096, range: 28, gnd: 1, snd: 'autocannon', heavy: 1, strafe: 5, mz: [3.3, .5] },   // against men only, as strong as the two missiles are against them; strafe: length of the line its rounds draw on the ground
  uavmsl:  { type: 'missile', look: 'heat', boom: 2.1, vs: 'atgm', dmg: 120, cd: 5, range: 31, gnd: 1, speed: 32, model: 'missile', snd: 'missile' },
  swarm:   { type: 'bullet', vs: 'mg', dmg: 15, cd: .3, range: 16, gnd: 1, air: 1, snd: 'rifle' },
  gbu:     { type: 'bomb', look: 'he', boom: 6.2, vs: 'bomb', dmg: 330, splash: 5, n: 2 },
  gbuBig:  { type: 'bomb', look: 'he', boom: 5, vs: 'bomb', dmg: 240, splash: 6.5, n: 5 },
  navgun:  { type: 'shell', look: 'he', boom: 2.3, vs: 'he', dmg: 90, cd: 4.8, burst: 3, bgap: .5, range: 44, gnd: 1, speed: 70, splash: 3, snd: 'navgun' },
  nav25:   { type: 'bullet', look: 'small', boom: .9, vs: 'auto', dmg: 22, cd: .45, burst: 3, range: 30, gnd: 1, air: 1, snd: 'autocannon', heavy: 1 },
  // enemy
  ak:      { type: 'bullet', vs: 'mg', dmg: 9, cd: .6, burst: 3, range: 15, gnd: 1, air: 1, snd: 'rifle' },
  rpg:     { type: 'missile', look: 'heat', boom: 1.6, vs: 'atgm', dmg: 120, cd: 5, range: 14, gnd: 1, speed: 40, model: 'rocket', snd: 'rocket', arm: 'רקטת נ"ט' },
  kornet:  { type: 'missile', look: 'heat', boom: 2.1, vs: 'atgm', dmg: 150, cd: 6.5, range: 29, gnd: 1, speed: 24, model: 'missile', snd: 'missile' },
  hmg:     { type: 'bullet', vs: 'auto', dmg: 11, cd: .4, burst: 2, range: 18, gnd: 1, air: 1, snd: 'hmg' },
  c73:     { cal: .64, look: 'heat', boom: 1.5, type: 'shell', vs: 'ap', dmg: 48, cd: 2.4, range: 20, gnd: 1, speed: 70, splash: 1.5, snd: 'cannon' },
  c125:    { type: 'shell', look: 'ap', boom: 2, vs: 'ap', dmg: 80, cd: 3.4, range: 22, gnd: 1, speed: 80, splash: 2, snd: 'cannon' },
  grad:    { type: 'rocket', look: 'he', boom: 2.7, vs: 'he', dmg: 55, cd: 16, burst: 8, bgap: .22, range: 66, min: 18, gnd: 1, speed: 34, arc: .32, splash: 4, scatter: 7, model: 'rocket', snd: 'salvo', arty: 1, threat: 'rocket' },
  boatrkt: { type: 'rocket', look: 'he', boom: 2, vs: 'he', dmg: 45, cd: 4, burst: 2, bgap: .2, range: 26, gnd: 1, speed: 40, arc: .06, splash: 2.5, scatter: 2, model: 'rocket', snd: 'rocket' },
  pkm:     { type: 'bullet', vs: 'mg', dmg: 8, cd: 1.09, burst: 9, bgap: .075, range: 19, gnd: 1, air: 1, snd: 'mg' },
  svd:     { type: 'bullet', one: 1, vs: 'mg', dmg: 80, cd: 2.6, range: 26, gnd: 1, snd: 'sniper' },
  motorpg: { type: 'missile', look: 'heat', boom: 1.6, vs: 'atgm', dmg: 110, cd: 6, range: 13, gnd: 1, speed: 40, model: 'rocket', snd: 'rocket' },
  mortar:  { type: 'shell', look: 'mortar', boom: 1.9, tube: 1, vs: 'he', dmg: 45, cd: 4, range: 40, min: 10, gnd: 1, speed: 26, arc: .45, splash: 3.5, scatter: 3, snd: 'mortar', arty: 1 },
  fpv:     { type: 'drone', look: 'heat', boom: 1.6, vs: 'atgm', dmg: 130, cd: 11, range: 45, min: 12, gnd: 1, speed: 14, hp: 22, model: 'quad', snd: 'drone' },
  zsu:     { type: 'bullet', look: 'small', boom: .8, vs: 'auto', dmg: 10, cd: .4, burst: 3, range: 26, gnd: 1, air: 1, snd: 'autocannon', heavy: 1 },
  c115:    { cal: .93, look: 'ap', boom: 2, type: 'shell', vs: 'ap', dmg: 66, cd: 3.8, range: 20, gnd: 1, speed: 78, splash: 2, snd: 'cannon' },
  sa:      { type: 'sam', vs: 'sam', dmg: 220, cd: 4.5, range: 52, air: 1, speed: 46, model: 'interceptor', snd: 'missile' },
};

// ---------- units ----------
// kind: inf|veh|heli|uav|jet|ship ; armor class ; r radius ; sapper: takes sites faster, fills tunnel shafts, blows up positions, mends army buildings
// raider: shoots once, drives away and comes back, looks for supply trucks ; spy: uncovers hidden enemies (stealth) within this distance ; medic: health a second for soldiers beside him ; fix: part of their health a second for vehicles beside him, while he stands
// mzp: angle of a raised barrel ; w.cal: calibre of a gun against 120 mm, for its picture
// w.setup: seconds he has to stand before he fires ; w.slow: soldiers who are hit are slowed by this part for a second and a half ; w.type drone: a flying charge that can be shot down or jammed
// suicide without alt: walks or drives into army units and army buildings only (sim.charge). max at once, gap seconds between two, from: earliest second
// mz: height of the muzzle and its way in front of the pivot; pv: the pivot of the gun, before (+) or behind (-) the middle of the vehicle; tubes: [angle they stand at,
// their length, thickness of the fire behind them]. Only for the picture: where the flash and the smoke are.
// bang: size of the first crack when it is destroyed; how it goes on burning is told by its kind (burnout.js)
// Where the hulls of the models end, measured from their middle: bow, stern, half the beam. Only for pictures (wakes, spray, lamps, fires); what ships
// bump into is HULL in sea.js.
export const HULLS = { saar: [10, -10.6, 1.8], mship: [10, -10.6, 1.8], patrol: [4, -3.6, 1.3], boat: [3.25, -3.6, 1.3], dboat: [2.55, -2.6, .95], tcontainer: [12, -12, 1.8], ttanker: [11, -11, 1.55], tcargo: [8.3, -8.5, 1.6], tferry: [8.2, -8.2, 1.8], tfishing: [2.7, -2.7, 1] };
/** Where something coming from (x, z) meets the hull of ship e; deck: it falls from above and may land inboard. */
export function onHull(e, x, z, deck) {
  const L = (e.def.len || e.r * 2.4) / 2, H = HULLS[e.k] || [L, -L, e.r * .5], S = Math.sin(e.h), C = Math.cos(e.h), dx = x - e.x, dz = z - e.z, f = Math.max(H[1] * .85, Math.min(H[0] * .8, dx * S + dz * C)), w = H[2] * (f > H[0] * .5 ? 1.7 - 1.4 * f / H[0] : .95), u = dx * C - dz * S, a = deck ? Math.max(-w, Math.min(w, u)) : u < 0 ? -w : w;
  return [e.x + S * f + C * a, e.z + C * f - S * a, C * Math.sign(a || 1), -S * Math.sign(a || 1)];
}
export const UNITS = {
  d9:      { n: 'דחפור D9', d: 'דחפור משוריין. מקים את כל המבנים ומתקן אותם.', kind: 'veh', role: 'builder', finds: 10, cost: 700, t: 12, hp: 620, ar: 'heavy', sp: 6.5, sight: 26, r: 2.3, from: 'hq' },
  truck:   { bang: 1.2, n: 'משאית אספקה', d: 'אוספת ציוד ממחסני השטח ומחזירה תקציב. עובדת לבד.', kind: 'veh', role: 'truck', cost: 450, t: 9, hp: 260, ar: 'light', sp: 10, sight: 18, r: 1.9, from: 'supply' },
  rifle:   { n: 'לוחמי חי"ר', d: 'חוליית חי"ר זולה ויעילה נגד חי"ר אויב. נחותה מול שריון.', kind: 'inf', cost: 220, t: 5, hp: 190, ar: 'inf', sp: 5.6, sight: 26, r: 1.7, w: W.rifle, from: 'barracks' },
  spike:   { n: 'צוות ספייק', d: 'טיל נ"ט מונחה מדגם ספייק. קוטל טנקים מרחוק.', kind: 'inf', cost: 380, t: 8, hp: 150, ar: 'inf', sp: 5.2, sight: 30, r: 1.7, w: W.spike, from: 'barracks' },
  commando:{ n: 'יחידה מיוחדת', d: 'צלפים לטווח ארוך. האויב מבחין בהם רק מקרוב.', kind: 'inf', finds: 14, cost: 650, t: 13, hp: 210, ar: 'inf', sp: 6.6, sight: 36, r: 1.7, w: W.sniper, stealth: .45, from: 'barracks', req: 'tech' },
  engineer:{ n: 'הנדסה קרבית', d: 'סותמת פיר מנהרה ב-10 שניות, מגלה ומפנה מטעני דרך, מפוצצת עמדות ובונקרים מקרוב, משתלטת על אתרים פי שניים מהר, ומתקנת מבני צבא שהיא עומדת לידם. חלשה מול מקלע, צלף ומרגמה.', kind: 'inf', sapper: 1, finds: 16, clears: [10, 3], cost: 420, t: 9, hp: 180, ar: 'inf', sp: 5.4, sight: 26, r: 1.7, w: W.engr, from: 'barracks' },
  matador: { n: 'צוות מטאדור', d: 'רקטת פריצה לטווח קצר. חזק נגד עמדות, מבנים וחי"ר. חלש מול שריון כבד ומול כל מי שיורה מרחוק.', kind: 'inf', cost: 300, t: 6, hp: 150, ar: 'inf', sp: 5.4, sight: 26, r: 1.7, w: W.matador, from: 'barracks' },
  negev:   { n: 'צוות מקלע נגב', d: 'מקלע כבד. עוצר חי"ר ומתאבדים, ומאט את מי שנפגע. יורה רק אחרי שהתייצב במקום. חלש מול שריון, צלף ומרגמה.', kind: 'inf', cost: 300, t: 6, hp: 170, ar: 'inf', sp: 4.8, sight: 26, r: 1.7, w: W.negev, from: 'barracks' },
  medic:   { n: 'צוות חובשים', d: 'מטפל בחי"ר שלידו, מהר יותר מהנמ"ר. בלי נשק, צריך ליווי.', kind: 'inf', cost: 260, t: 6, hp: 130, ar: 'inf', sp: 6, sight: 24, r: 1.7, medic: 9, from: 'barracks' },
  namer:   { mz: [1.85, 3.74], n: 'נגמ"ש נמ"ר', d: 'נגמ"ש כבד על בסיס המרכבה, עם תותח 30 מ"מ. מטפל בחי"ר שלידו, ודורס חי"ר אויב בנסיעה.', kind: 'veh', cost: 800, t: 11, hp: 850, ar: 'heavy', sp: 8.5, sight: 26, r: 2.4, w: W.auto30, medic: 7, from: 'factory' },
  merkava: { n: 'מרכבה סימן 4', d: 'טנק המערכה של צה"ל. "מעיל רוח" מיירט טילי נ"ט שנורים אליו. דורס חי"ר אויב בנסיעה.', kind: 'veh', cost: 1200, t: 16, hp: 1000, ar: 'heavy', sp: 7.6, sight: 27, r: 2.65, w: W.c120, aps: 7, from: 'factory' },
  roem:    { mzp: .42, mz: [6.78, 4.83], n: 'תומ"ת רועם', d: 'תותח 155 מ"מ מתנייע. טווח ארוך, פגיע מקרוב.', kind: 'veh', cost: 1100, t: 16, hp: 340, ar: 'light', sp: 7, sight: 22, r: 2.55, w: W.h155, from: 'factory' },
  lahak:   { bang: 1.4, cook: .5, mz: [0.95, 3.33], pv: -1.14, tubes: [.4, 4, 1.3], n: 'משגר רקטות "להב"', d: 'מטח של 6 רקטות לטווח ארוך מאוד. טעינה איטית.', kind: 'veh', cost: 1500, t: 20, hp: 500, ar: 'light', sp: 6.6, sight: 22, r: 2.4, w: W.mlrs, from: 'factory', req: 'tech' },
  puma:    { mz: [1.85, 3.74], n: 'פומ"ה, הנדסה וחילוץ', d: 'רכב הנדסה כבד עם מחרשה. מפנה מטעני דרך בנסיעה. כשהוא עומד הוא מתקן רכבי צבא סביבו. חלש מול קורנט, רחפן נפץ וטנקים.', kind: 'veh', finds: 14, clears: [12, 1.2], cost: 850, t: 13, hp: 900, ar: 'heavy', sp: 7, sight: 24, r: 2.6, fix: .025, w: W.engr, from: 'factory' },
  jeep:    { bang: 1.1, mz: [1.77, 3.17], pv: .33, n: 'ג\'יפ סיור ממוגן', d: 'סיור מהיר שרואה רחוק ומגלה אויב מסתתר מקרוב. חזק נגד אופנועים וחי"ר. חלש מול RPG, נגמ"שים וטנקים.', kind: 'veh', cost: 350, t: 7, hp: 260, ar: 'light', sp: 12.5, sight: 36, r: 1.9, spy: 14, finds: 14, w: W.hmgil, from: 'factory' },
  ew:      { bang: 0.9, n: 'רכב לוחמה אלקטרונית', d: 'משבש ומפיל רחפנים וכטב"מים עוינים סביבו.', kind: 'veh', cost: 900, t: 14, hp: 320, ar: 'light', sp: 8, sight: 32, r: 2.15, jam: 24, from: 'factory' },
  apache:  { mz: [2.06, 0.82, 1.1], n: 'מסוק אפאצ\'י', d: 'מסוק קרב. טילי נ"ט נגד שריון ומבנים, תותח 30 מ"מ נגד חי"ר. מהיר.', kind: 'heli', cost: 1600, t: 18, hp: 460, ar: 'air', sp: 16, sight: 34, r: 2.4, alt: 9, w: W.hellfire, w2: W.chain30, from: 'airbase' },
  f35:     { n: 'F-35I אדיר', d: 'מטוס חמקן. סוללות נ"מ מגלות אותו רק מקרוב. שתי פצצות מדויקות בגיחה.', kind: 'jet', cost: 2600, t: 26, hp: 380, ar: 'air', sp: 46, sight: 42, r: 2.6, alt: 24, w: W.gbu, stealth: .45, from: 'airbase', req: 'tech' },
  f15:     { n: 'F-15I רעם', d: 'מטוס תקיפה כבד. חמש פצצות בגיחה, חשוף לנ"מ.', kind: 'jet', cost: 2000, t: 22, hp: 480, ar: 'air', sp: 42, sight: 36, r: 2.8, alt: 21, w: W.gbuBig, from: 'airbase' },
  quad:    { mz: [0.9, 0.43], n: 'נחיל רחפנים', d: 'נחיל רחפני תקיפה אוטונומיים. מצוין לסיור ונגד חי"ר.', kind: 'heli', swarm: 7, cost: 350, t: 8, hp: 300, ar: 'air', sp: 13, sight: 34, r: 1.6, alt: 5.5, w: W.swarm, from: 'dronebase' },
  hermes:  { n: 'כטב"ם "כוכב" (הרמס 900)', d: 'חג מעל אזור, מגלה למרחקים ויורה טילים.', kind: 'uav', finds: 26, cost: 1000, t: 15, hp: 230, ar: 'air', sp: 13, sight: 52, r: 2.4, alt: 17, w: W.uavmsl, stealth: .75, from: 'dronebase' },
  harop:   { n: 'חימוש משוטט הארופ', d: 'משייט מעל השטח עד שתבחר לו מטרה, ואז צולל עליה. חד-פעמי.', kind: 'uav', cost: 420, t: 7, hp: 80, ar: 'air', sp: 15, sight: 34, r: 1.3, alt: 13, suicide: { dmg: 420, vs: 'atgm', splash: 3, look: 'heat', boom: 2.6 }, stealth: .6, from: 'dronebase' },
  saar:    { mz: [8.24, 2.33], gun: 7.08, n: 'סער 6', d: 'ספינת מגן: תותח 76 מ"מ, ו"כיפת ברזל ימית" שמיירטת טילים, רקטות וכטב"מים. לחיצה ימנית על אוניית סוחר או על אסדת גז: ליווי ושמירה.', kind: 'ship', cost: 3000, t: 35, hp: 2000, ar: 'heavy', sp: 7, sight: 46, r: 4.9, w: W.navgun, ad: { cls: ['rocket', 'drone', 'cruise'], range: 66, cap: 10, reload: 2, gap: .3, speed: 60 }, from: 'hq', sea: 1 },
  abrams:  { n: 'טנק אברמס (ארה"ב)', d: 'טנק אמריקאי שמגיע כתגבורת. דורס חי"ר אויב בנסיעה.', kind: 'veh', cost: 1200, t: 16, hp: 980, ar: 'heavy', sp: 7.8, sight: 27, r: 2.65, w: W.c120us, pal: 'us' },

  patrol:  { mz: [4.6, 1.15], gun: 2.15, n: 'סירת סיור', d: 'סירה מהירה וזולה עם תותח 25 מ"מ. מכריעה סירות תקיפה וסירות נפץ, ומפילה גם טילי חוף-ים וכטב"מים. לחיצה ימנית על אוניית סוחר או על אסדת גז: ליווי ושמירה.', kind: 'ship', cost: 900, t: 14, hp: 620, ar: 'light', sp: 11, sight: 36, r: 2.6, w: W.nav25, from: 'cport', sea: 1, model: 'patrol', icon: 'boat' },

  dboat:   { n: 'סירת נפץ ללא צוות', kind: 'ship', cost: 250, hp: 150, ar: 'light', sp: 11, sight: 20, r: 2, e: 1, sea: 1 },
  mship:   { mz: [8.24, 2.33], gun: 7.08, n: 'ספינת טילים', kind: 'ship', cost: 1400, hp: 1300, ar: 'light', sp: 7, sight: 60, r: 4.9, w: W.c73, e: 1, sea: 1, model: 'saar', icon: 'saar' },

  // merchant shipping (src/econ.js): sails its lane by itself, cannot be given orders, is never lost with its crew
  tcontainer: { n: 'אוניית מכולות', kind: 'ship', trade: 1, cost: 0, hp: 1800, ar: 'light', sp: 5.6, sight: 30, r: 5, len: 24, pay: 800 },
  ttanker: { n: 'מכלית', kind: 'ship', trade: 1, cost: 0, hp: 1600, ar: 'light', sp: 5.2, sight: 30, r: 5, len: 22, pay: 720 },
  tcargo: { n: 'אוניית מטען', kind: 'ship', trade: 1, cost: 0, hp: 1400, ar: 'light', sp: 6, sight: 30, r: 4, len: 17, pay: 560 },
  tferry: { n: 'מעבורת נוסעים', kind: 'ship', trade: 1, cost: 0, hp: 1200, ar: 'light', sp: 7.5, sight: 30, r: 4, len: 16, pay: 220 },
  tfishing: { n: 'סירת דיג', kind: 'ship', trade: 1, cost: 0, hp: 300, ar: 'light', sp: 6, sight: 14, r: 1.6, len: 5, pay: 50 },

  militant:{ n: 'חוליית חמושים', kind: 'inf', cost: 160, hp: 140, ar: 'inf', sp: 5.4, sight: 24, r: 1.7, w: W.ak, e: 1, from: 'ecamp' },
  rpg:     { n: 'חוליית RPG', kind: 'inf', cost: 200, hp: 130, ar: 'inf', sp: 5.4, sight: 24, r: 1.7, w: W.rpg, e: 1, from: 'ecamp' },
  bomber:  { n: 'מתאבד', kind: 'inf', men: 1, cost: 120, hp: 90, ar: 'inf', sp: 7.2, sight: 24, r: 1.7, suicide: { dmg: 260, vs: 'bomb', splash: 3.5, max: 2, gap: 90, from: 300, boom: 2.6, look: 'mortar', say: 'מתאבד מתקרב' }, e: 1, from: 'ecamp' },
  kornet:  { n: 'חוליית קורנט', kind: 'inf', cost: 320, hp: 120, ar: 'inf', sp: 4.8, sight: 30, r: 1.7, w: W.kornet, e: 1, from: 'ecamp' },
  pkm:     { n: 'חוליית מקלע', kind: 'inf', cost: 270, hp: 130, ar: 'inf', sp: 4.8, sight: 26, r: 1.7, w: W.pkm, e: 1, from: 'ecamp' },
  esniper: { n: 'צלף', kind: 'inf', men: 1, cost: 340, hp: 90, ar: 'inf', sp: 5, sight: 34, r: 1.7, w: W.svd, stealth: .45, e: 1, from: 'ecamp' },
  mortar:  { n: 'צוות מרגמה', kind: 'inf', cost: 370, hp: 110, ar: 'inf', sp: 4.2, sight: 22, r: 1.7, w: W.mortar, e: 1, from: 'ecamp' },
  fpvteam: { n: 'צוות רחפן נפץ', kind: 'inf', cost: 380, hp: 110, ar: 'inf', sp: 5, sight: 30, r: 1.7, w: W.fpv, e: 1, from: 'ecamp' },
  moto:    { bang: 1.6, mz: [1.3, 2.5], n: 'צוות אופנוע', kind: 'veh', cost: 270, hp: 90, ar: 'light', sp: 14, sight: 26, r: 1.5, w: W.motorpg, raider: 1, e: 1, from: 'ecamp' },
  technical:{ bang: 1.3, mz: [1.35, 2.73], pv: -1.53, n: 'טנדר חמוש', kind: 'veh', cost: 300, hp: 230, ar: 'light', sp: 11, sight: 26, r: 1.9, w: W.hmg, e: 1, from: 'eworkshop' },
  bmp:     { mz: [3.72, 1.69], n: 'נגמ"ש BMP', kind: 'veh', cost: 550, hp: 430, ar: 'light', sp: 8, sight: 25, r: 2.3, w: W.c73, e: 1, from: 'eworkshop' },
  t72:     { mz: [6.25, 1.52], n: 'טנק T-72', kind: 'veh', cost: 900, hp: 720, ar: 'heavy', sp: 6.8, sight: 25, r: 2.5, w: W.c125, e: 1, from: 'eworkshop' },
  t62:     { mz: [5.28, 1.47], n: 'טנק T-62', kind: 'veh', cost: 650, hp: 560, ar: 'heavy', sp: 6.2, sight: 24, r: 2.5, w: W.c115, e: 1, from: 'eworkshop' },
  shilka:  { twin: 1, mz: [3.23, 2], n: 'נ"מ נייד זחלי', kind: 'veh', cost: 700, hp: 380, ar: 'light', sp: 7.5, sight: 30, r: 2.4, w: W.zsu, e: 1, from: 'eworkshop' },
  carbomb: { n: 'מכונית נפץ', kind: 'veh', cost: 350, hp: 200, ar: 'light', sp: 10, sight: 22, r: 1.9, suicide: { dmg: 413, vs: 'bomb', splash: 6, max: 1, gap: 150, from: 480, boom: 5, look: 'fuel', say: 'רכב נפץ מתקרב' }, e: 1, from: 'eworkshop' },
  grad:    { bang: 1.4, cook: .5, mz: [-0.09, 3.21], pv: -2.07, tubes: [.45, 3.5, 1], n: 'משגר גראד', kind: 'veh', cost: 800, hp: 250, ar: 'light', sp: 7.5, sight: 22, r: 2.4, w: W.grad, e: 1, from: 'eworkshop' },
  // the engineers of the other side (src/foe-works.js): no weapon, never part of an attack
  edozer:  { n: 'דחפור הנדסה', kind: 'veh', cost: 350, hp: 420, ar: 'light', sp: 6, sight: 24, r: 2.3, e: 1, works: 1, model: 'd9', icon: 'd9' },
  eflat:   { n: 'משאית הנדסה', kind: 'veh', cost: 180, hp: 220, ar: 'light', sp: 8.5, sight: 20, r: 1.9, e: 1, works: 1, model: 'truck', icon: 'truck' },
  ework:   { n: 'חיילי הנדסה', kind: 'inf', cost: 120, hp: 120, ar: 'inf', sp: 4.6, sight: 22, r: 1.7, e: 1, works: 1, model: 'engineer', icon: 'engineer' },
  boat:    { mz: [0.6, 1.96], gun: -.45, n: 'סירת תקיפה מהירה', kind: 'ship', cost: 450, hp: 260, ar: 'light', sp: 12, sight: 30, r: 2.3, w: W.boatrkt, e: 1, sea: 1 },
};
for (const k in UNITS) { UNITS[k].k = k; UNITS[k].model ||= k; }

// ---------- buildings ---------- s: footprint [x,z]
export const BLDS = {
  hq:       { n: 'מפקדה', d: 'לב הבסיס. מייצרת דחפורי D9.', s: [26, 26], sc: 1.3, cost: 3000, t: 45, hp: 3360, pw: 0, sight: 34, prod: 1 },
  power:    { n: 'תחנת כוח', d: 'מספקת חשמל. בלי חשמל הייצור וההגנה האווירית מאטים.', s: [18, 18], sc: 1.286, cost: 600, t: 12, hp: 800, pw: 10, sight: 16 },
  supply:   { cook: .6, n: 'מרכז לוגיסטי', d: 'משאיות מביאות אליו אספקה. מגיע עם משאית אחת.', s: [20, 20], sc: 1.25, cost: 1200, t: 18, hp: 1200, pw: -1, sight: 20, req: 'power', prod: 1 },
  barracks: { n: 'מחנה חי"ר', d: 'מאמן לוחמים ומרפא חי"ר שבקרבתו.', s: [20, 16], sc: 1.25, cost: 550, t: 12, hp: 1040, pw: -1, sight: 20, req: 'power', prod: 1, heal: 'inf' },
  factory:  { n: 'מפעל רק"מ', d: 'מייצר טנקים, נגמ"שים וארטילריה, ומתקן כלים שבקרבתו.', s: [26, 22], sc: 1.3, cost: 1600, t: 22, hp: 1600, pw: -2, sight: 20, req: 'supply', prod: 1, heal: 'veh' },
  dronebase:{ n: 'יחידת כטמ"ם', d: 'רחפנים, כטב"מים וחימוש משוטט.', s: [20, 16], sc: 1.25, cost: 1000, t: 16, hp: 960, pw: -2, sight: 22, req: 'barracks', prod: 1 },
  airbase:  { n: 'בסיס חיל האוויר', d: 'ארבע עמדות חניה למטוסים, ומסוקי קרב.', s: [40, 28], sc: 1.25, cost: 2000, t: 28, hp: 1920, pw: -3, sight: 26, req: 'factory', prod: 1, pads: [[-15.0, 5.0], [-5.0, 5.0], [5.0, 5.0], [15.0, 5.0]] },
  tech:     { n: 'מרכז סייבר ומודיעין', d: 'פותח נשק מתקדם ושדרוגים, ומכניס תקציב מיצוא ביטחוני.', s: [20, 20], sc: 1.25, cost: 2200, t: 28, hp: 1200, pw: -3, sight: 28, req: 'factory', prod: 1, income: 9 },
  tower:    { n: 'עמדת "רואה יורה"', d: 'עמדת ירי אוטומטית נגד חי"ר, רכבים ורחפנים.', s: [8, 8], sc: 1.33, cost: 500, t: 9, hp: 640, pw: -1, sight: 27, req: 'barracks', def: 1, w: { type: 'bullet', vs: 'auto', dmg: 21, cd: .4, burst: 2, range: 25, gnd: 1, air: 1, snd: 'mg', heavy: 1 } },
  irondome: { n: 'כיפת ברזל', d: 'מיירטת רקטות וכטב"מים. מתעלמת מרקטות שייפלו בשטח פתוח. 20 מיירטים, ואז טעינה. לפעמים מפספסת.', s: [12, 12], sc: 1.2, cost: 1200, t: 15, hp: 640, pw: -2, sight: 24, req: 'power', def: 1, ad: { cls: ['rocket', 'drone'], range: 80, cap: 20, reload: 1.3, gap: .22, speed: 62 } },
  beam:     { n: 'לייזר אור איתן', d: 'קרן לייזר: כל יירוט כמעט חינם, בטווח בינוני ובזלילת חשמל. נחלש בגשם ובאבק.', s: [8, 8], sc: 1.33, cost: 1500, t: 18, hp: 520, pw: -5, sight: 24, req: 'tech', def: 1, laser: { cls: ['rocket', 'drone', 'cruise'], range: 54, dwell: .55 } },
  sling:    { n: 'קלע דוד', d: 'מיירטת טילי שיוט, כטב"מים וטילים בליסטיים בטווח בינוני.', s: [12, 12], sc: 1.2, cost: 2000, t: 20, hp: 720, pw: -3, sight: 26, req: 'factory', def: 1, ad: { cls: ['ballistic', 'cruise', 'drone'], range: 108, cap: 8, reload: 3.5, gap: .7, speed: 72 } },
  arrow:    { n: 'חץ 3', d: 'מיירט טילים בליסטיים גבוה מאוד, הרבה לפני שהם מגיעים.', s: [14, 14], sc: 1.167, cost: 2800, t: 26, hp: 800, pw: -4, sight: 28, req: 'tech', def: 1, ad: { cls: ['ballistic'], range: 170, cap: 6, reload: 6, gap: .8, speed: 95, minAlt: 18 } },

  ehq:      { n: 'מפקדת אויב', s: [26, 26], sc: 1.3, hp: 4000, sight: 34, e: 1, val: 1500 },
  ecamp:    { n: 'מחנה אימונים', s: [20, 16], sc: 1.25, hp: 1300, sight: 24, e: 1, val: 500, heal: 'inf' },
  eworkshop:{ n: 'סדנת רכב ושריון', s: [24, 18], sc: 1.29, hp: 1700, sight: 24, e: 1, val: 700, heal: 'veh' },
  tunnel:   { n: 'פיר מנהרה', s: [8, 8], sc: 1.25, hp: 700, sight: 20, e: 1, val: 400 },
  erocket:  { cook: 1, n: 'מערך רקטות', s: [12, 12], sc: 1.2, hp: 900, sight: 22, e: 1, val: 600, launch: { cls: 'rocket', look: 'he', boom: 3.4, n: 7, every: 34, gap: .4, dmg: 150, splash: 5, speed: 27, arc: .2, scatter: 9, model: 'rocket' } },
  edrone:   { cook: 1, n: 'אתר שיגור כטב"מים', s: [14, 14], sc: 1.167, hp: 1000, sight: 24, e: 1, val: 700, launch: { cls: 'drone', look: 'fuel', boom: 3.6, n: 3, every: 42, gap: 1.6, dmg: 330, splash: 4, speed: 12, scatter: 1, model: 'shahed' } },
  eballistic:{ cook: 1, n: 'משגר בליסטי', s: [14, 14], sc: 1.167, hp: 1300, sight: 24, e: 1, val: 900, launch: { cls: 'ballistic', look: 'heavy', boom: 9, n: 1, every: 48, gap: 1, dmg: 620, splash: 9, speed: 30, arc: .32, scatter: 5, model: 'ballistic' } },
  esam:     { cook: .6, n: 'סוללת נ"מ', s: [12, 12], sc: 1.2, hp: 800, sight: 40, e: 1, val: 600, w: W.sa },
  etower:   { n: 'עמדת מקלע מבוצרת', s: [8, 8], sc: 1.33, hp: 750, sight: 26, e: 1, val: 250, w: { ...W.hmg, dmg: 14, range: 22 } },
  ebunker:  { n: 'מתקן תת־קרקעי', s: [26, 26], sc: 1.18, hp: 7000, sight: 30, e: 1, val: 2500, hard: .45 },
  house0: { n: 'בית ביישוב', s: [6, 6], hp: 560, sight: 14, civ: 1 }, house1: { n: 'בית ביישוב', s: [6, 6], hp: 560, sight: 14, civ: 1 },
  house2: { n: 'בית ביישוב', s: [6, 6], hp: 560, sight: 14, civ: 1 }, house3: { n: 'בית ביישוב', s: [6, 6], hp: 560, sight: 14, civ: 1 },
  // city buildings (src/cities.js)
  cstone: { n: 'בית אבן', s: [6, 6], hp: 560, sight: 14, civ: 1 }, capt0: { n: 'בניין דירות', s: [7, 7], hp: 800, sight: 14, civ: 1 }, capt1: { n: 'בניין דירות', s: [8, 7], hp: 800, sight: 14, civ: 1 },
  capt2: { n: 'בניין דירות גבוה', s: [8, 8], hp: 960, sight: 14, civ: 1 }, cshop: { n: 'חנויות ודירות', s: [8, 6], hp: 640, sight: 14, civ: 1 }, cschool: { n: 'בית ספר', s: [10, 8], hp: 800, sight: 14, civ: 1 },
  capt3: { n: 'בניין דירות ארוך', s: [10, 8], hp: 1040, sight: 14, civ: 1 }, ctower: { n: 'מגדל', s: [10, 10], hp: 1280, sight: 14, civ: 1 },
  // the skyline: high-rises of different designs. Heights stand in TALL (src/cities.js)
  ctowerr: { n: 'מגדל עגול', s: [10, 10], hp: 1520, sight: 14, civ: 1 }, ctowerg: { n: 'מגדל זכוכית', s: [10, 8], hp: 1520, sight: 14, civ: 1 }, ctowert: { n: 'מגדל משרדים', s: [10, 10], hp: 1520, sight: 14, civ: 1 }, ctowerb: { n: 'מגדל מגורים', s: [12, 8], hp: 1440, sight: 14, civ: 1 }, ctowerh: { n: 'מלון על החוף', s: [12, 8], hp: 1360, sight: 14, civ: 1 }, ctowerk: { n: 'מגדל זכוכית בהיר', s: [10, 10], hp: 1520, sight: 14, civ: 1 },
  cmall: { n: 'מרכז מסחרי', s: [12, 10], hp: 1200, sight: 14, civ: 1 },
  coffice: { n: 'בניין משרדים', s: [8, 8], hp: 960, sight: 14, civ: 1 }, cwork: { n: 'בית מלאכה', s: [8, 6], hp: 560, sight: 14, civ: 1 },
  // the economy (src/econ.js): sites of the civil economy, team 0. Never sold, never lost for good: they close when hit and are repaired
  cport: { n: 'נמל ימי', d: 'אוניות סוחר פורקות כאן ומכניסות תקציב. המספנה שבנמל בונה ספינות מגן.', s: [16, 12], hp: 2600, sight: 26, econ: 1, prod: 1, cost: 2400 },
  crig: { n: 'אסדת גז', d: 'מפיקה גז מהים, יום ולילה. האויב תוקף אותה מהים: הצב לידה סירות סיור.', s: [8, 8], hp: 3200, sight: 44, econ: 1, cost: 2000, sea: 1 },
  cpower: { n: 'תחנת כוח חופית', d: 'מספקת חשמל לערים, וגם 10 יחידות חשמל לצבא.', s: [14, 10], hp: 1800, sight: 16, econ: 1, cost: 1800, pw: 10 },
  cdesal: { n: 'מתקן התפלה', d: 'הופך מי ים למי שתייה.', s: [12, 8], hp: 1300, sight: 16, econ: 1, cost: 1400 },
  chitech: { n: 'קריית היי-טק', d: 'הענף שמכניס הכי הרבה, כל עוד העובדים מגיעים לעבודה.', s: [10, 10], hp: 1400, sight: 16, econ: 1, cost: 1800 },
  cindustry: { n: 'אזור תעשייה', d: 'מפעלים שעובדים בשתי משמרות.', s: [14, 10], hp: 1600, sight: 16, econ: 1, cost: 1600 },
  cfarm: { n: 'משק חקלאי', d: 'שדות וחממות. עובדים מהזריחה.', s: [14, 12], hp: 1000, sight: 16, econ: 1, cost: 800 },
  cmarket: { n: 'שוק', d: 'מסחר של יום, שמתרוקן בכל אזעקה.', s: [8, 8], hp: 900, sight: 14, econ: 1, cost: 700 },
  cminerals: { n: 'מפעלי מחצבים', d: 'מחצבים מים המלח, ליצוא.', s: [16, 10], hp: 1500, sight: 16, econ: 1, cost: 1600 },
  cairport: { n: 'שדה תעופה אזרחי', d: 'מטענים ותיירות. השמיים נסגרים בזמן אזעקה.', s: [24, 16], hp: 2000, sight: 22, econ: 1, cost: 2200 },
  vill0: { n: 'בית אזרחי', s: [6, 6], hp: 400, neutral: 1 }, vill1: { n: 'בית אזרחי', s: [6, 6], hp: 400, neutral: 1 }, vill2: { n: 'בית אזרחי', s: [6, 6], hp: 400, neutral: 1 },
  pile: { n: 'מחסן אספקה', s: [6, 6], hp: 1e9, neutral: 1, pile: 1 },
};
for (const k in BLDS) { const b = BLDS[k]; b.k = k; b.model ||= k; b.isB = 1; b.ar = 'bld'; b.r = Math.max(...b.s) / 2; b.cost ||= b.val || 0; }

export const BUILD_MENU = ['power', 'supply', 'barracks', 'factory', 'tower', 'irondome', 'dronebase', 'airbase', 'sling', 'tech', 'beam', 'arrow'];

export const UPGRADES = {
  aps:   { n: 'מעיל רוח לנמ"ר', d: 'מתקין הגנה אקטיבית גם על הנמ"רים, ומקצר את הטעינה במרכבות.', cost: 1500, t: 30, icon: 'namer' },
  ammo:  { n: 'תחמושת מדויקת', d: '25% יותר נזק לכל הכוחות.', cost: 2000, t: 40, icon: 'bomb' },
  armor: { n: 'מיגון משופר', d: '20% פחות נזק לכל הכלים והמבנים.', cost: 2000, t: 40, icon: 'merkava' },
  adai:  { n: 'רשת הגנה חכמה', d: 'טעינת מיירטים מהירה ב-60% בכל שכבות ההגנה.', cost: 1800, t: 35, icon: 'interceptor' },
};

// commander powers. rank: unlocked at that commander rank
export const CREW = 1.7;      // one bulldozer to a site (they no longer gather there by themselves), so he works faster than def.t says
export const POWERS = {
  sat:    { n: 'לוויין אופק', d: 'חושף אזור גדול ל-20 שניות.', rank: 1, cd: 70, r: 34, icon: 'tech' },
  para:   { n: 'הנחתת חי"ר', d: 'שני מסוקי סער מורידים בחבלים ארבע חוליות בנקודה שתבחר.', rank: 1, cd: 150, r: 9, icon: 'uh60' },
  strike: { n: 'גיחת חיל האוויר', d: 'שלושה מטוסים מפציצים בקו.', rank: 2, cd: 130, r: 13, icon: 'f15' },
  cyber:  { n: 'מתקפת סייבר', d: 'משתקת מבני אויב ומשגרים ל-30 שניות.', rank: 2, cd: 140, r: 24, icon: 'ew' },
  tlam:   { n: 'טומהוק (ארה"ב)', d: 'שמונה טילי שיוט מספינות הצי האמריקאי.', rank: 3, cd: 190, r: 14, icon: 'tomahawk' },
  abrams: { n: 'תגבורת (ארה"ב)', d: 'שלושה טנקי אברמס מגיעים למפקדה.', rank: 3, cd: 220, icon: 'abrams', instant: 1 },
  b2:     { n: 'מפציץ B-2 (ארה"ב)', d: 'פצצה חודרת בונקרים. היחידה שפוגעת במלוא העוצמה במתקן תת־קרקעי.', rank: 4, cd: 300, r: 13, icon: 'b2' },
};
export const RANKS = [0, 0, 1600, 4500, 8500, 14000];
export const RANK_NAMES = ['', 'סגן-אלוף', 'אלוף-משנה', 'תת-אלוף', 'אלוף', 'רב-אלוף'];

export const PALS = {
  il: { main: 0x8b8a63, dark: 0x4b4f3a, light: 0xbdb78f, accent: 0x3f7fd0 },
  us: { main: 0xb29a72, dark: 0x5a5140, light: 0xd2bf97, accent: 0x2f4f8f },
  gaza: { main: 0x7d7a58, dark: 0x3f3f30, light: 0xa79f78, accent: 0x2f8f4a },
  leb: { main: 0x747a52, dark: 0x3b4130, light: 0xa09c6c, accent: 0xe0b52a },
  syr: { main: 0x8f7a52, dark: 0x4a4233, light: 0xb8a274, accent: 0xc0392b },
  irq: { main: 0xa08a5e, dark: 0x51462f, light: 0xc9b17f, accent: 0xb5651d },
  yem: { main: 0x967452, dark: 0x4b3a2b, light: 0xc09a70, accent: 0xb3362b },
  cells: { main: 0x77755f, dark: 0x3c3b33, light: 0xa39d84, accent: 0x8c8c84 },
  irn: { main: 0x9a8a66, dark: 0x484436, light: 0xc4b48b, accent: 0x2a9d74 },
};

// colours of the sides, one table for paint, marks, bars and names: n name, c full colour, c2 second colour, hex / hex2 the same as numbers.
// Every entity and projectile carries its key in .pal ('civ': civil, never painted in a side's colour)
export const SIDES = Object.fromEntries([
  ['il', 'ישראל', '#1e6bff', '#ffffff'], ['us', 'ארה"ב', '#dfe8ff', '#1b2f6b'], ['gaza', 'עזה', '#18a83f', '#0d5a22'], ['leb', 'לבנון', '#f5c400', '#7a6200'],
  ['syr', 'סוריה', '#d9232e', '#6e1017'], ['cells', 'תאים בהרים', '#ff7a1a', '#85400d'], ['irq', 'עיראק', '#c03bb0', '#5f1d57'], ['yem', 'תימן', '#a6dc00', '#4d6600'],
  ['irn', 'איראן', '#7b3fe0', '#3a1a75'], ['civ', 'אזרחי', '#d8d2bc', '#8f8a78'],
].map(([k, n, c, c2]) => [k, { n, c, c2, hex: parseInt(c.slice(1), 16), hex2: parseInt(c2.slice(1), 16) }]));
for (const k in PALS) PALS[k].accent = k === 'us' ? SIDES.us.hex2 : SIDES[k].hex;

const E = (k, x, z, f) => ({ k, x, z, f });
const G = ISRAEL, at = l => l.map(([, x, z]) => [x, z]), hub = (n, i) => G.bases.find(b => b[0] === n)[i];
// the country at 720 x 720 (src/israel.js, src/cities.js, src/econ.js)
const TOWN = { 'קריית שמונה': [80, 28, 20, 'small'], 'חיפה': [-7, 42, 21, 'mixed'], 'תל אביב': [-28, 42, 20, 'metro'], 'ירושלים': [12, 33, 22, 'stone'], 'אשקלון': [-48, 30, 18, 'small'], 'באר שבע': [82, 34, 19, 'desert'], 'אילת': [76, 33, 20, 'resort'], 'אריאל': [95, 28, 20, 'small'], 'קריית ארבע': [95, 29, 20, 'small'] };   // main avenue: degrees from south towards east, half length, distance of the side streets, kind of city
const ISR = { id: 'isr', n: 8, lvl: 3, grand: true, cycle: true, geo: G, name: 'ארץ ישראל', place: 'שבע חזיתות בבת אחת', lat: 31.8, lon: 35.0, foe: 'כל החזיתות', pal: 'leb', biome: 'israel', seed: 88, hills: 10, time: 'day', money: 10000, size: G.size,
    lv: { normal: { dmg: 1.1, inc: 1.15, money: 0.95 }, hard: { dmg: 1.38, inc: 1.6, wave: 0.88, money: 0.92 } }, by: { easy: { cap: 70, inc: 43, wave: [240, 200, 15], bhp: 5 } },
  pile: 5000, load: 180, cap: 85, period: 640, reach: 1.5, salvo: 1.3, tick: 1.1, inc: 55, wave: [240, 200, 18], bhp: 5, xp: .25, guard: 6,   // pile, load: money in each depot and on each truck; cap: enemy field army at a time; period, salvo: the launchers of a front fire together, seconds between two barrages; reach: air defence covers more on this map
  player: [hub('המפקדה', 1), hub('המפקדה', 2)], labels: [...G.cities, ...G.yosh.towns],
  cities: [...G.cities, ...G.yosh.towns].map(([n, x, z]) => ({ n, x, z, axis: TOWN[n][0], len: TOWN[n][1], deep: TOWN[n][2], mix: TOWN[n][3], lots: ['חיפה', 'תל אביב', 'ירושלים', 'באר שבע'].includes(n) ? 30 : 25 })),
  towns: [...G.cities, ...G.yosh.towns].map(c => [c[1], c[2], 0]), vill: G.yosh.villages.map(p => [...p, 3]), areas: G.areas, armyRoads: G.armyRoads,
  airport: [256, 342, 393, 421],   // x0, x1, z0, z1: civil, closed to the army
  piles: [[358, 420], [366, 442], [270, 516], [366, 332], [516, 126], [566, 206], [447, 225], [226, 523], [366, 544]],
  econ: [
    { k: 'cport', n: 'נמל חיפה', x: 363.4, z: 155.4, h: -.2 }, { k: 'cport', n: 'נמל אשדוד', x: 191, z: 418, h: -.76 }, { k: 'cport', n: 'נמל אילת', x: 310, z: 690, h: Math.PI / 2 },
    { k: 'crig', n: 'אסדת הגז', x: 170, z: 236 }, { k: 'cpower', n: 'תחנת הכוח בשרון', x: 304, z: 274 }, { k: 'cdesal', n: 'מתקן ההתפלה', x: 296, z: 262 },
    { k: 'chitech', n: 'קריית ההיי-טק', x: 356, z: 304 }, { k: 'cindustry', n: 'אזור התעשייה במפרץ', x: 424, z: 226 }, { k: 'cindustry', n: 'אזור התעשייה בדרום', x: 236, z: 500 },
    { k: 'cfarm', n: 'משקי העמק', x: 470, z: 230 }, { k: 'cfarm', n: 'משקי הנגב המערבי', x: 200, z: 508 }, { k: 'cmarket', n: 'השוק בירושלים', x: 470, z: 366 },
    { k: 'cminerals', n: 'מפעלי המחצבים בסדום', x: 464, z: 538 }, { k: 'cairport', n: 'שדה התעופה בנגב', x: 232, z: 624 },
  ],
  // pts: from the edge of the map to the quay, water all the way; out: the way back. `astern`: too narrow to turn, ships back out along pts
  lanes: [{ to: 0, pts: [[-14, 90], [180, 100], [290, 106], [336, 116], [354.5, 134], [352, 153]], out: [[346, 166], [330, 176], [312, 170], [290, 146], [180, 122], [-14, 112]] }, { to: 1, pts: [[-14, 296], [80, 308], [140, 342], [166, 372], [190, 392], [180, 406]], out: [[165, 418], [148, 412], [124, 396], [70, 350], [-14, 322]] }, { to: 2, pts: [[322, 790], [314, 746], [310, 709]], astern: 1 }],
  fishing: [[262, 150], [96, 392]],
  naval: { first: 210, every: 280, from: [{ f: 'leb', x: 340, z: 24 }, { f: 'gaza', x: 50, z: 436 }] },   // attacks at sea: src/sea.js
  foes: [E('ehq', 456, 43, 'leb'), E('eworkshop', 415, 41, 'leb'), E('erocket', 512, 54, 'leb'), E('erocket', 410, 88, 'leb'), E('edrone', 565, 41, 'leb'), E('ecamp', 478, 79, 'leb'), E('esam', 530, 16, 'leb'), E('etower', 441, 95, 'leb'), E('etower', 505, 72, 'leb'), E('erocket', 540, 46, 'leb'), E('ecamp', 603, 65, 'leb'), E('edrone', 487, 16, 'leb'), E('eworkshop', 604, 21, 'leb'), E('etower', 584, 60, 'leb'),
    E('eworkshop', 677, 135, 'syr'), E('ecamp', 675, 216, 'syr'), E('esam', 691, 55, 'syr'), E('ehq', 693, 176, 'syr'), E('eworkshop', 647, 93, 'syr'), E('etower', 625, 161, 'syr'), E('etower', 646, 229, 'syr'), E('edrone', 700, 98, 'syr'), E('ecamp', 647, 49, 'syr'), E('erocket', 650, 180, 'syr'), E('esam', 704, 249, 'syr'), E('etower', 645, 133, 'syr'),
    E('ehq', 58, 500, 'gaza'), E('tunnel', 128, 482, 'gaza'), E('eworkshop', 18, 493, 'gaza'), E('erocket', 67, 469, 'gaza'), E('etower', 129, 515, 'gaza'), E('erocket', 119, 453, 'gaza'), E('erocket', 99, 519, 'gaza'), E('tunnel', 146, 446, 'gaza'), E('tunnel', 149, 499, 'gaza'), E('ecamp', 99, 484, 'gaza'), E('etower', 153, 472, 'gaza'),
    ...G.yosh.cells.map(([x, z]) => E('tunnel', x, z, 'cells'))],
  // truce: the war ends then, won if this share of the enemy sites is gone; comeback: help when a base falls or the HQ is in danger
  truce: { t: 2100, share: .55 }, comeback: { max: 3, cash: 4000, units: ['merkava', 'merkava', 'merkava', 'namer', 'spike', 'spike', 'rifle', 'rifle'] },
  fields: G.airfields,
  start: [['power', 345, 451], ['irondome', 356, 408], ['irondome', 405, 239], ['irondome', 273, 471], ['irondome', 374, 421], ['rifle', 398, 244], ['spike', 402, 246], ['rifle', 280, 474], ['rifle', 368, 424], ['rifle', 344, 426], ['patrol', 322, 140], ['patrol', 130, 372]],
  mix: { militant: 6, kornet: 3, technical: 3, t72: 2, bmp: 2, grad: 1 }, ban: [],
  // every front fights with what it has: tanks only come from Syria
  mixBy: { gaza: { militant: 5, rpg: 3, pkm: 1, kornet: 2, moto: 2, mortar: 1, fpvteam: 1, technical: 1, bomber: 1 }, leb: { militant: 4, kornet: 4, rpg: 2, fpvteam: 2, mortar: 1, esniper: 1, technical: 1, grad: 2 }, syr: { t72: 2, t62: 2, bmp: 2, militant: 3, pkm: 1, shilka: 1, mortar: 1, technical: 2, kornet: 1 }, cells: { militant: 4, rpg: 2, bomber: 1 } },
  outposts: [{ t: 150, x: hub('בסיס הצפון', 1), z: hub('בסיס הצפון', 2), b: ['power', 'irondome', 'barracks', 'tower', 'tower', 'tower'], u: ['d9', 'merkava', 'merkava', 'merkava', 'merkava', 'merkava', 'rifle', 'rifle', 'spike', 'spike', 'spike', 'spike'], n: 'בסיס הצפון הצטרף ללחימה' }, { t: 330, x: hub('בסיס הדרום', 1), z: hub('בסיס הדרום', 2), b: ['power', 'irondome', 'barracks'], u: ['d9', 'merkava', 'spike', 'rifle'], n: 'בסיס הדרום הצטרף ללחימה' }],
  barrage: [[250, 'drone', 4, 'irq'], [260, 'ballistic', 1, 'yem'], [885, 'drone', 6, 'irq'], [890, 'drone', 6, 'irn'], [895, 'ballistic', 3, 'yem'], [900, 'ballistic', 4, 'irn'], [1525, 'drone', 6, 'irq'], [1530, 'drone', 8, 'irn'], [1540, 'ballistic', 6, 'irn']], repeat: 640,
  brief: 'כל הארץ היא שדה הקרב. לבנון וסוריה בצפון, עזה בדרום, תאים חמושים בהרי יהודה ושומרון, וטילים מעיראק, מתימן ומאיראן. הגן על הערים, פתח את בסיסי הצפון והדרום, והכרע חזית אחר חזית.',
  goals: [{ t: 'front', f: 'leb', n: 'הכרע את חזית לבנון' }, { t: 'front', f: 'syr', n: 'הכרע את חזית סוריה' }, { t: 'front', f: 'gaza', n: 'הכרע את חזית עזה' }, { t: 'front', f: 'cells', n: 'נטרל את התאים ביהודה ושומרון' }, { t: 'town', n: 'שמור על הערים' }, { t: 'truce', n: 'הכרע לפני הפסקת האש' }] };
// ---------- the seven theatres ---------- written on a grid of 240 x 240 and widened to 360 below, x east, z south
export const MISSIONS = [
  { id: 'gaza', n: 1, name: 'עוטף עזה', place: 'גבול הרצועה', lat: 31.4, lon: 34.45, foe: 'חמאס', pal: 'gaza', biome: 'steppe', seed: 11, hills: 3.2, sea: { side: 'w', w: 30 }, time: 'day', money: 5000,
    lv: { normal: { dmg: 1.22, inc: 1.3, wave: .95, money: .92 }, hard: { dmg: 1.48, inc: 1.88, wave: 0.8, money: 0.85 } },
    player: [186, 128], towns: [[206, 62, 6], [208, 194, 6]], vill: [[92, 126, 5]], piles: [[164, 158], [160, 92], [214, 128]],
    foes: [E('ehq', 50, 122), E('erocket', 63, 57), E('erocket', 61, 190), E('ecamp', 88, 82), E('ecamp', 80, 160), E('tunnel', 124, 71), E('tunnel', 125, 179), E('tunnel', 121, 108), E('etower', 113, 90), E('etower', 109, 153), E('etower', 64, 95)],
    mix: { militant: 4, rpg: 3, pkm: 1, kornet: 1, moto: 2, mortar: 1, fpvteam: 1, technical: 1, bomber: 1 }, inc: 9, load: 160, xp: .3, wave: [190, 130, 7], ban: ['arrow', 'sling'],
    naval: { first: 260, every: 330, k: .7, home: [15, 226], pay: 110, from: [{ x: 10, z: 8 }], rigs: [[12, 208, 'אסדת הגז']] }, start: [['patrol', 16, 222], ['patrol', 8, 222]],
    brief: 'רקטות נורות על יישובי העוטף, ופירי מנהרות נפתחים מול הגדר. בנה בסיס, פרוס כיפת ברזל ליד היישובים, ואז השמד את מערכי הרקטות ואת הפירים.',
    goals: [{ t: 'kill', k: 'erocket', n: 'השמד את מערכי הרקטות' }, { t: 'kill', k: 'tunnel', n: 'השמד את פירי המנהרות' }, { t: 'town', n: 'שמור על היישובים' }],
    act2: { after: 'erocket', foes: [{ k: 'tunnel', at: [[140, 86], [132, 60], [112, 60]] }, { k: 'tunnel', at: [[140, 168], [130, 194], [108, 194]] }], goals: [{ t: 'kill', k: 'ehq', n: 'הפל את המפקדה' }], title: 'הקרב עוד לא נגמר', text: 'שני פירי מנהרות נפתחו ליד הגדר. סגור אותם, ואז הפל את מפקדת האויב' } },
  { id: 'leb', n: 2, name: 'דרום לבנון', place: 'מצפון לגבול', lat: 33.25, lon: 35.4, foe: 'חיזבאללה', pal: 'leb', biome: 'green', seed: 27, hills: 11, sea: { side: 'w', w: 26 }, time: 'dusk', money: 6000,
    lv: { normal: { dmg: 1, inc: 1, money: 1 }, hard: { dmg: 1.45, inc: 1.9, wave: 0.87, money: 0.94 } },
    player: [126, 196], towns: [[66, 212, 5], [196, 208, 6]], vill: [[92, 92, 4], [176, 110, 5]], piles: [[92, 184], [162, 178], [126, 140]],
    foes: [E('ehq', 129, 25), E('erocket', 63, 63), E('erocket', 195, 59), E('erocket', 153, 80), E('edrone', 91, 28), E('ecamp', 102, 57), E('ecamp', 210, 94), E('eworkshop', 166, 35), E('esam', 139, 62), E('etower', 121, 101), E('etower', 89, 124), E('etower', 170, 142), E('tunnel', 145, 113)],
    mix: { militant: 4, kornet: 4, rpg: 2, fpvteam: 1, mortar: 1, esniper: 1, technical: 1, grad: 1 }, inc: 10.5, xp: .4, load: 160, salvo: 1.2, wave: [180, 130, 8], ban: ['arrow'],
    naval: { first: 260, every: 330, k: .7, home: [12, 222], pay: 110, from: [{ x: 9, z: 8 }], rigs: [[11, 194, 'אסדת הגז']] }, start: [['patrol', 14, 208], ['patrol', 7, 208]],
    brief: 'כוחות מיומנים מתבצרים ברכסים, חמושים בטילי נ"ט, רקטות וכטב"מים. סוללת נ"מ מאיימת על המטוסים. נקה את המשגרים והפל את המפקדה.',
    goals: [{ t: 'kill', k: 'erocket', n: 'השמד את מערכי הרקטות' }, { t: 'kill', k: 'ehq', n: 'הפל את המפקדה' }, { t: 'town', n: 'שמור על יישובי הצפון' }] },
  { id: 'syr', n: 3, name: 'רמת הגולן', place: 'חזית סוריה', lat: 33.0, lon: 36.1, foe: 'מיליציות בסוריה', pal: 'syr', biome: 'basalt', seed: 35, hills: 7, time: 'day', weather: 'rain', money: 7000,
    lv: { normal: { dmg: 1.08, inc: 1.22, money: .95 }, hard: { dmg: 1.7, inc: 2.25, wave: 0.76, money: 0.79 } },
    player: [42, 124], towns: [[30, 60, 5], [34, 196, 5]], vill: [[140, 168, 4]], piles: [[70, 80], [72, 168], [104, 122]],
    foes: [E('ehq', 215, 105), E('eworkshop', 180, 68), E('eworkshop', 199, 175), E('ecamp', 166, 103), E('ecamp', 178, 153), E('erocket', 216, 55), E('esam', 190, 133), E('etower', 147, 83), E('etower', 146, 121), E('etower', 149, 137)],
    mix: { t72: 2, t62: 3, bmp: 3, militant: 3, pkm: 1, shilka: 1, mortar: 1, grad: 1 }, inc: 15.5, xp: .4, load: 230, guard: 8, wave: [200, 130, 8], ban: ['arrow'],
    brief: 'טורי שריון מתרכזים ממזרח. זו חזית של טנקים: בנה מרכבות וצוותי ספייק, עצור את הגלים, ואז השמד את סדנאות השריון.',
    goals: [{ t: 'kill', k: 'eworkshop', n: 'השמד את סדנאות השריון' }, { t: 'kill', k: 'ehq', n: 'הפל את המפקדה' }, { t: 'town', n: 'שמור על יישובי הגולן' }] },
  { id: 'irq', n: 4, name: 'מערב עיראק', place: 'המדבר המערבי', lat: 33.3, lon: 41.5, foe: 'מיליציות בעיראק', pal: 'irq', biome: 'desert', seed: 48, hills: 6, time: 'day', weather: 'sand', money: 7500,
    lv: { normal: { dmg: 1.08, inc: 1.18, wave: .93, money: 1 }, hard: { dmg: 1.66, inc: 2.15, wave: 0.74, money: 0.815 } },
    player: [48, 196], towns: [], vill: [[134, 142, 4]], piles: [[84, 208], [44, 154], [104, 160], [150, 200]],
    foes: [E('ehq', 219, 56), E('edrone', 111, 24), E('edrone', 209, 131), E('edrone', 163, 85), E('ecamp', 141, 51), E('ecamp', 202, 91), E('eworkshop', 159, 16), E('esam', 180, 49), E('esam', 103, 63), E('etower', 127, 79), E('etower', 173, 113), E('eballistic', 215, 16)],
    mix: { technical: 4, moto: 2, militant: 3, rpg: 2, fpvteam: 1, carbomb: 1, shilka: 1, grad: 1 }, inc: 16, salvo: 1.2, xp: .35, load: 230, guard: 9, wave: [190, 130, 9], ban: [],
    brief: 'כוח משימה קדמי במדבר. אתרי כטב"מים משגרים מכל עבר, וסופות חול מקשות על הראייה. מצא את האתרים והשמד אותם.',
    goals: [{ t: 'kill', k: 'edrone', n: 'השמד את אתרי הכטב"מים' }, { t: 'kill', k: 'eballistic', n: 'השמד את המשגר הבליסטי' }, { t: 'base', n: 'שמור על המפקדה' }] },
  { id: 'yem', n: 5, name: 'ים סוף', place: 'חוף תימן', lat: 14.8, lon: 42.9, foe: 'החות\'ים', pal: 'yem', biome: 'redsand', seed: 52, hills: 13, sea: { side: 'w', w: 58 }, time: 'dusk', money: 8000,
    lv: { normal: { dmg: 0.99, inc: .85, wave: 1.2, money: 1.2 }, hard: { dmg: 1.93, inc: 2.75, wave: 0.66, money: 0.65 } },
    player: [92, 190], towns: [], vill: [[132, 120, 4]], piles: [[122, 206], [92, 150], [140, 172]], ships: [[34, 180], [30, 150]],
    foes: [E('ehq', 221, 45), E('eballistic', 224, 85), E('eballistic', 152, 21), E('eballistic', 223, 157), E('edrone', 119, 44), E('ecamp', 149, 71), E('ecamp', 206, 121), E('eworkshop', 184, 88), E('esam', 181, 48), E('esam', 183, 153), E('etower', 122, 81), E('etower', 165, 129), E('etower', 97, 85)],
    mix: { technical: 3, militant: 4, rpg: 2, pkm: 1, moto: 1, kornet: 2, boat: 3 }, inc: 14.5, xp: .3, load: 165, guard: 9, wave: [190, 130, 9], ban: [], boats: [40, 20],
    naval: { first: 170, every: 240, k: 1, home: [34, 180], toll: .35, from: [{ x: 44, z: 12 }], lanes: [[[13, -20], [15, 60], [11, 130], [13, 200], [11, 262]], [[25, 262], [24, 200], [27, 130], [27, 60], [25, -20]]] },
    brief: 'נתיב השיט מותקף. הקם ראש גשר על החוף, השתמש בספינות סער 6, ופגע במשגרים הבליסטיים שבהרים. הצי האמריקאי בסביבה.',
    goals: [{ t: 'kill', k: 'eballistic', n: 'השמד את המשגרים הבליסטיים' }, { t: 'kill', k: 'edrone', n: 'השמד את אתר הכטב"מים' }, { t: 'base', n: 'שמור על המפקדה' }] },
  { id: 'home', n: 6, name: 'ליל הטילים', place: 'הגנת העורף', lat: 32.05, lon: 34.85, foe: 'מתקפה משולבת', pal: 'irn', biome: 'coast', seed: 66, hills: 3, sea: { side: 'w', w: 40 }, time: 'night', money: 11000,
    lv: { normal: { dmg: .85, bar: .87 }, hard: { dmg: 1.22, bar: 1.35, salvo: 1 } },
    player: [122, 122], towns: [[84, 66, 7], [82, 180, 7], [182, 88, 6], [180, 172, 6]], vill: [], piles: [[150, 106], [146, 122], [154, 134], [164, 120]],
    foes: [], mix: { militant: 3, technical: 2 }, inc: 5, wave: [200, 110, 3], edge: [[232, 126], [226, 30]], ban: [], survive: 600,
    barrage: [[45, 'rocket', 10], [55, 'drone', 4], [165, 'rocket', 16], [170, 'ballistic', 2], [180, 'drone', 6], [285, 'rocket', 20], [290, 'drone', 8], [300, 'ballistic', 4], [405, 'rocket', 24], [410, 'drone', 10], [420, 'ballistic', 6], [515, 'rocket', 30], [520, 'drone', 14], [535, 'ballistic', 10]],
    brief: 'מטחים מכל הכיוונים בו-זמנית: רקטות, כטב"מים וטילים בליסטיים. החזק מעמד עשר דקות. שלב בין השכבות: כיפת ברזל, קלע דוד, חץ ולייזר.',
    goals: [{ t: 'survive', n: 'החזק מעמד 10 דקות' }, { t: 'town', n: 'שמור על הערים' }] },
  { id: 'irn', n: 7, name: 'איראן', place: 'הקו השלישי', lat: 33.7, lon: 51.7, foe: 'משמרות המהפכה', pal: 'irn', biome: 'mount', seed: 73, hills: 15, time: 'night', money: 10000,
    // an operation from afar, not a ground war: src/op.js. foes `late`: seconds until the site appears, `a`: way out of a tunnel; teams, caches: where they stand at the start
    op: { look: [80, 72], teams: [[62, 116], [56, 52]], caches: [[70, 88], [132, 206]], first: [48, 88, 128, 168, 235, 290],
      patrols: [[[96, 96], [112, 80], [128, 126], [104, 118]], [[150, 60], [186, 52], [180, 96], [152, 90]], [[150, 150], [196, 150], [206, 116], [172, 124]], [[88, 206], [122, 190], [118, 158], [92, 150]]] },
    lv: {}, player: [62, 116], towns: [], vill: [], piles: [],
    foes: [{ ...E('ebunker', 206, 28), a: 0 }, { ...E('ebunker', 218, 144), a: 3.14 }, { ...E('tunnel', 112, 146), a: -1.2 }, { ...E('tunnel', 122, 34), a: -1.4 }, { ...E('tunnel', 164, 170), a: 3 }, { ...E('tunnel', 214, 88), a: -1.6 }, E('esam', 94, 66), E('esam', 100, 176), E('esam', 142, 106), E('esam', 172, 38), E('esam', 192, 124), { ...E('esam', 176, 76), late: 270 }, E('etower', 113, 82), E('etower', 142, 142), E('etower', 183, 183)],
    mix: { militant: 4, technical: 2 }, inc: 0, wave: [9999, 9999, 0], ban: [],
    brief: 'איראן רחוקה, ואין דרך יבשה. מהמטה בישראל תפעיל צוותי מוסד, מטוסים, מתדלק וטילים ארוכי טווח. צוות מסמן, מטוס תוקף. פרוץ מסדרון בהגנה האווירית, צוד את המשגרים, והשמד את שני המתקנים התת־קרקעיים.',
    goals: [{ t: 'kill', k: 'ebunker', n: 'השמד את המתקנים התת־קרקעיים' }, { t: 'kill', k: 'tunnel', n: 'חסום את מתחמי השיגור' }, { t: 'op', n: 'שמור על חוסן העורף' }] },
  ISR,
];

// ---------- the seven small theatres are written down on a grid of 240 and played on 360 ----------
// Every CENTRE (base, town, camp, depot, coast, lane, patrol) moves away by WIDE; what stands round a centre keeps its size, and so do ranges and
// buildings. src/borders.js does the same with fences, gates and gate roads. Everybody else reads finished numbers from the mission.
export const WIDE = 1.5;
const wide = m => {
  const w = v => Math.round(v * WIDE * 10) / 10, p = q => [w(q[0]), w(q[1]), ...q.slice(2)], L = l => l && l.map(p), xz = o => ({ ...o, x: w(o.x), z: w(o.z) });
  m.size = 240 * WIDE; m.wide = WIDE; m.player = p(m.player); for (const k of ['towns', 'vill', 'piles', 'ships', 'edge']) if (m[k]) m[k] = L(m[k]); if (m.boats) m.boats = p(m.boats); if (m.sea) m.sea = { ...m.sea, w: w(m.sea.w) };
  m.foes = m.foes.map(xz); if (m.act2) m.act2 = { ...m.act2, foes: m.act2.foes.map(f => ({ ...f, at: L(f.at) })) }; if (m.start) m.start = m.start.map(([k, x, z]) => [k, w(x), w(z)]);
  if (m.wave[0] < 9000) m.wave = [m.wave[0] - 10, ...m.wave.slice(1)];   // the way is longer, the first fight is not later
  if (m.op) m.op = { ...m.op, look: p(m.op.look), teams: L(m.op.teams), caches: L(m.op.caches), patrols: m.op.patrols.map(L) };
  if (m.naval) { const n = m.naval; m.naval = { ...n, from: n.from.map(xz), ...(n.home && { home: p(n.home) }), ...(n.rigs && { rigs: L(n.rigs) }), ...(n.lanes && { lanes: n.lanes.map(L) }) }; }
};
for (const m of MISSIONS) if (!m.grand) wide(m);


export const DIFF = {
  easy: { n: 'קל', hq: 2, field: 10, dmg: .7, inc: .65, wave: 1.35, money: 1.5, bar: .7 },
  normal: { n: 'רגיל', hq: 1.8, dmg: 1, inc: 1, wave: 1, money: 1 },
  hard: { n: 'קשה', dmg: 1.1, inc: 1.12, wave: .92, money: .95, salvo: 2, bar: 1.35, truce: 1200 },   // a theatre can set its own values: mission.lv.hard
};
export const FROM = { irq: 'שיגור מעיראק', yem: 'שיגור מתימן', irn: 'שיגור מאיראן' };
