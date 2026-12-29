import { ISRAEL, BIG } from './israel.js';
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

// w: type bullet|shell|missile|rocket|sam ; cd seconds ; air/gnd: can hit
const W = {
  rifle:   { type: 'bullet', vs: 'mg', dmg: 12, cd: .55, burst: 3, range: 17, gnd: 1, air: 1, snd: 'rifle' },
  sniper:  { type: 'bullet', vs: 'mg', dmg: 95, cd: 2, range: 28, gnd: 1, snd: 'rifle' },
  spike:   { type: 'missile', vs: 'atgm', dmg: 170, cd: 5.5, range: 30, gnd: 1, speed: 26, model: 'missile', snd: 'missile' },
  auto30:  { type: 'bullet', vs: 'auto', dmg: 17, cd: .5, burst: 2, range: 20, gnd: 1, air: 1, snd: 'autocannon', heavy: 1 },
  c120:    { type: 'shell', vs: 'ap', dmg: 115, cd: 2.8, range: 25, gnd: 1, speed: 85, splash: 2, snd: 'cannon' },
  c120us:  { type: 'shell', vs: 'ap', dmg: 118, cd: 2.7, range: 25, gnd: 1, speed: 85, splash: 2, snd: 'cannon' },
  h155:    { type: 'shell', vs: 'he', dmg: 130, cd: 4.6, range: 62, min: 14, gnd: 1, speed: 34, arc: .28, splash: 5, scatter: 2, snd: 'artillery', arty: 1 },
  mlrs:    { type: 'rocket', vs: 'he', dmg: 85, cd: 13, burst: 6, bgap: .28, range: 78, min: 20, gnd: 1, speed: 38, arc: .3, splash: 4.5, scatter: 5, model: 'rocket', snd: 'rocket', arty: 1 },
  hellfire:{ type: 'missile', vs: 'atgm', dmg: 125, cd: 3.4, burst: 2, bgap: .35, range: 28, gnd: 1, speed: 34, model: 'missile', snd: 'missile' },
  uavmsl:  { type: 'missile', vs: 'atgm', dmg: 120, cd: 5, range: 28, gnd: 1, speed: 32, model: 'missile', snd: 'missile' },
  swarm:   { type: 'bullet', vs: 'mg', dmg: 10, cd: .3, range: 11, gnd: 1, air: 1, snd: 'rifle' },
  gbu:     { type: 'bomb', vs: 'bomb', dmg: 330, splash: 5, n: 2 },
  gbuBig:  { type: 'bomb', vs: 'bomb', dmg: 240, splash: 6.5, n: 5 },
  navgun:  { type: 'shell', vs: 'he', dmg: 90, cd: 1.6, range: 44, gnd: 1, speed: 70, splash: 3, snd: 'cannon' },
  nav25:   { type: 'bullet', vs: 'auto', dmg: 22, cd: .45, burst: 3, range: 30, gnd: 1, air: 1, snd: 'autocannon', heavy: 1 },
  // enemy
  ak:      { type: 'bullet', vs: 'mg', dmg: 9, cd: .6, burst: 3, range: 15, gnd: 1, air: 1, snd: 'rifle' },
  kornet:  { type: 'missile', vs: 'atgm', dmg: 150, cd: 6.5, range: 29, gnd: 1, speed: 24, model: 'missile', snd: 'missile' },
  hmg:     { type: 'bullet', vs: 'auto', dmg: 11, cd: .4, burst: 2, range: 18, gnd: 1, air: 1, snd: 'mg' },
  c73:     { type: 'shell', vs: 'ap', dmg: 48, cd: 2.4, range: 20, gnd: 1, speed: 70, splash: 1.5, snd: 'cannon' },
  c125:    { type: 'shell', vs: 'ap', dmg: 80, cd: 3.4, range: 22, gnd: 1, speed: 80, splash: 2, snd: 'cannon' },
  grad:    { type: 'rocket', vs: 'he', dmg: 55, cd: 16, burst: 8, bgap: .22, range: 70, min: 18, gnd: 1, speed: 34, arc: .32, splash: 4, scatter: 7, model: 'rocket', snd: 'rocket', arty: 1, threat: 'rocket' },
  boatrkt: { type: 'rocket', vs: 'he', dmg: 45, cd: 4, burst: 2, bgap: .2, range: 26, gnd: 1, speed: 40, arc: .06, splash: 2.5, scatter: 2, model: 'rocket', snd: 'rocket' },
  sa:      { type: 'sam', vs: 'sam', dmg: 150, cd: 4.5, range: 52, air: 1, speed: 46, model: 'interceptor', snd: 'missile' },
};

// ---------- units ----------
// kind: inf|veh|heli|uav|jet|ship ; armor class ; r radius
export const UNITS = {
  d9:      { n: 'דחפור D9', d: 'דחפור משוריין. מקים את כל המבנים ומתקן אותם.', kind: 'veh', role: 'builder', cost: 700, t: 12, hp: 620, ar: 'heavy', sp: 6.5, sight: 26, r: 1.9, from: 'hq' },
  truck:   { n: 'משאית אספקה', d: 'אוספת ציוד ממחסני השטח ומחזירה תקציב. עובדת לבד.', kind: 'veh', role: 'truck', cost: 450, t: 9, hp: 260, ar: 'light', sp: 10, sight: 18, r: 1.6, from: 'supply' },
  rifle:   { n: 'לוחמי חי"ר', d: 'חוליית חי"ר זולה ויעילה נגד חי"ר אויב. נחותה מול שריון.', kind: 'inf', cost: 220, t: 5, hp: 190, ar: 'inf', sp: 5.6, sight: 26, r: 1.1, w: W.rifle, from: 'barracks' },
  spike:   { n: 'צוות ספייק', d: 'טיל נ"ט מונחה מדגם ספייק. קוטל טנקים מרחוק.', kind: 'inf', cost: 380, t: 8, hp: 150, ar: 'inf', sp: 5.2, sight: 30, r: 1.1, w: W.spike, from: 'barracks' },
  commando:{ n: 'יחידה מיוחדת', d: 'צלפים לטווח ארוך. האויב מבחין בהם רק מקרוב.', kind: 'inf', cost: 650, t: 13, hp: 210, ar: 'inf', sp: 6.6, sight: 36, r: 1.1, w: W.sniper, stealth: .45, from: 'barracks', req: 'tech' },
  namer:   { n: 'נגמ"ש נמ"ר', d: 'נגמ"ש כבד על בסיס המרכבה, עם תותח 30 מ"מ. מטפל בחי"ר שלידו.', kind: 'veh', cost: 800, t: 11, hp: 850, ar: 'heavy', sp: 8.5, sight: 26, r: 2, w: W.auto30, medic: 1, from: 'factory' },
  merkava: { n: 'מרכבה סימן 4', d: 'טנק המערכה של צה"ל. "מעיל רוח" מיירט טילי נ"ט שנורים אליו.', kind: 'veh', cost: 1200, t: 16, hp: 1000, ar: 'heavy', sp: 7.6, sight: 27, r: 2.2, w: W.c120, aps: 7, from: 'factory' },
  roem:    { n: 'תומ"ת רועם', d: 'תותח 155 מ"מ מתנייע. טווח ארוך, פגיע מקרוב.', kind: 'veh', cost: 1100, t: 16, hp: 340, ar: 'light', sp: 7, sight: 22, r: 2.1, w: W.h155, from: 'factory' },
  lahak:   { n: 'משגר רקטות (מנתץ)', d: 'מטח של 6 רקטות לטווח ארוך מאוד. טעינה איטית.', kind: 'veh', cost: 1500, t: 20, hp: 380, ar: 'light', sp: 6.6, sight: 22, r: 2, w: W.mlrs, from: 'factory', req: 'tech' },
  ew:      { n: 'רכב לוחמה אלקטרונית', d: 'משבש ומפיל רחפנים וכטב"מים עוינים סביבו.', kind: 'veh', cost: 900, t: 14, hp: 320, ar: 'light', sp: 8, sight: 32, r: 1.8, jam: 24, from: 'factory' },
  apache:  { n: 'מסוק אפאצ\'י', d: 'מסוק קרב עם טילי נ"ט. מהיר וקטלני נגד שריון.', kind: 'heli', cost: 1600, t: 18, hp: 460, ar: 'air', sp: 16, sight: 34, r: 2.4, alt: 9, w: W.hellfire, from: 'airbase' },
  f35:     { n: 'F-35I אדיר', d: 'מטוס חמקן. סוללות נ"מ מגלות אותו רק מקרוב. שתי פצצות מדויקות בגיחה.', kind: 'jet', cost: 2600, t: 26, hp: 380, ar: 'air', sp: 46, sight: 42, r: 2.6, alt: 24, w: W.gbu, stealth: .45, from: 'airbase', req: 'tech' },
  f15:     { n: 'F-15I רעם', d: 'מטוס תקיפה כבד. חמש פצצות בגיחה, חשוף לנ"מ.', kind: 'jet', cost: 2000, t: 22, hp: 480, ar: 'air', sp: 42, sight: 36, r: 2.8, alt: 21, w: W.gbuBig, from: 'airbase' },
  quad:    { n: 'נחיל רחפנים', d: 'נחיל רחפני תקיפה אוטונומיים. מצוין לסיור ונגד חי"ר.', kind: 'heli', swarm: 7, cost: 500, t: 8, hp: 170, ar: 'air', sp: 13, sight: 34, r: 1.6, alt: 5.5, w: W.swarm, from: 'dronebase' },
  hermes:  { n: 'כטב"ם הרמס 900', d: 'חג מעל אזור, מגלה למרחקים ויורה טילים.', kind: 'uav', cost: 1000, t: 15, hp: 230, ar: 'air', sp: 13, sight: 52, r: 2.4, alt: 17, w: W.uavmsl, stealth: .75, from: 'dronebase' },
  harop:   { n: 'חימוש משוטט הארופ', d: 'משייט מעל השטח עד שתבחר לו מטרה, ואז צולל עליה. חד-פעמי.', kind: 'uav', cost: 420, t: 7, hp: 80, ar: 'air', sp: 15, sight: 34, r: 1.3, alt: 13, suicide: { dmg: 420, vs: 'atgm', splash: 3 }, stealth: .6, from: 'dronebase' },
  saar:    { n: 'סער 6', d: 'ספינת מגן: תותח 76 מ"מ, ו"כיפת ברזל ימית" שמיירטת רקטות וכטב"מים.', kind: 'ship', cost: 3000, t: 35, hp: 2000, ar: 'heavy', sp: 7, sight: 46, r: 4.5, w: W.navgun, ad: { cls: ['rocket', 'drone', 'cruise'], range: 48, cap: 10, reload: 2, gap: .3, speed: 60 }, from: 'hq', sea: 1 },
  abrams:  { n: 'טנק אברמס (ארה"ב)', d: 'טנק אמריקאי שמגיע כתגבורת.', kind: 'veh', cost: 1200, t: 16, hp: 980, ar: 'heavy', sp: 7.8, sight: 27, r: 2.2, w: W.c120us, pal: 'us' },

  patrol:  { n: 'סירת סיור', d: 'סירה מהירה וזולה עם תותח 25 מ"מ. טובה מול סירות תקיפה, ומלווה אוניות סוחר.', kind: 'ship', cost: 900, t: 14, hp: 620, ar: 'light', sp: 11, sight: 36, r: 2.2, w: W.nav25, from: 'cport', sea: 1, model: 'boat', icon: 'boat' },

  // merchant shipping (src/econ.js): sails its lane by itself, cannot be given orders, is never lost with its crew
  tcontainer: { n: 'אוניית מכולות', kind: 'ship', trade: 1, cost: 0, hp: 1800, ar: 'light', sp: 5.6, sight: 16, r: 5, len: 24, pay: 1000, model: 'saar' },
  ttanker: { n: 'מכלית', kind: 'ship', trade: 1, cost: 0, hp: 1600, ar: 'light', sp: 5.2, sight: 16, r: 5, len: 22, pay: 900, model: 'saar' },
  tcargo: { n: 'אוניית מטען', kind: 'ship', trade: 1, cost: 0, hp: 1400, ar: 'light', sp: 6, sight: 16, r: 4, len: 17, pay: 650, model: 'saar' },
  tferry: { n: 'מעבורת נוסעים', kind: 'ship', trade: 1, cost: 0, hp: 1200, ar: 'light', sp: 7.5, sight: 16, r: 4, len: 16, pay: 220, model: 'saar' },
  tfishing: { n: 'סירת דיג', kind: 'ship', trade: 1, cost: 0, hp: 300, ar: 'light', sp: 6, sight: 14, r: 1.6, len: 5, pay: 70, model: 'boat' },

  militant:{ n: 'חוליית חמושים', kind: 'inf', cost: 160, hp: 140, ar: 'inf', sp: 5.4, sight: 24, r: 1.1, w: W.ak, e: 1, from: 'ecamp' },
  kornet:  { n: 'חוליית קורנט', kind: 'inf', cost: 320, hp: 120, ar: 'inf', sp: 4.8, sight: 30, r: 1.1, w: W.kornet, e: 1, from: 'ecamp' },
  technical:{ n: 'טנדר חמוש', kind: 'veh', cost: 300, hp: 230, ar: 'light', sp: 11, sight: 26, r: 1.6, w: W.hmg, e: 1, from: 'eworkshop' },
  bmp:     { n: 'נגמ"ש BMP', kind: 'veh', cost: 550, hp: 430, ar: 'light', sp: 8, sight: 25, r: 1.9, w: W.c73, e: 1, from: 'eworkshop' },
  t72:     { n: 'טנק T-72', kind: 'veh', cost: 900, hp: 720, ar: 'heavy', sp: 6.8, sight: 25, r: 2.1, w: W.c125, e: 1, from: 'eworkshop' },
  grad:    { n: 'משגר גראד', kind: 'veh', cost: 800, hp: 250, ar: 'light', sp: 7.5, sight: 22, r: 2, w: W.grad, e: 1, from: 'eworkshop' },
  boat:    { n: 'סירת תקיפה מהירה', kind: 'ship', cost: 450, hp: 260, ar: 'light', sp: 12, sight: 30, r: 1.9, w: W.boatrkt, e: 1, sea: 1 },
};
for (const k in UNITS) { UNITS[k].k = k; UNITS[k].model ||= k; }

// ---------- buildings ---------- s: footprint [x,z]
export const BLDS = {
  hq:       { n: 'מפקדה', d: 'לב הבסיס. מייצרת דחפורי D9.', s: [12, 12], cost: 3000, t: 45, hp: 4200, pw: 0, sight: 34, prod: 1 },
  power:    { n: 'תחנת כוח', d: 'מספקת חשמל. בלי חשמל הייצור וההגנה האווירית מאטים.', s: [8, 8], cost: 600, t: 12, hp: 1000, pw: 10, sight: 16 },
  supply:   { n: 'מרכז לוגיסטי', d: 'משאיות מביאות אליו אספקה. מגיע עם משאית אחת.', s: [10, 10], cost: 1200, t: 18, hp: 1500, pw: -1, sight: 20, req: 'power', prod: 1 },
  barracks: { n: 'מחנה חי"ר', d: 'מאמן לוחמים ומרפא חי"ר שבקרבתו.', s: [10, 8], cost: 550, t: 12, hp: 1300, pw: -1, sight: 20, req: 'power', prod: 1, heal: 'inf' },
  factory:  { n: 'מפעל רק"מ', d: 'מייצר טנקים, נגמ"שים וארטילריה, ומתקן כלים שבקרבתו.', s: [12, 10], cost: 1600, t: 22, hp: 2000, pw: -2, sight: 20, req: 'supply', prod: 1, heal: 'veh' },
  dronebase:{ n: 'יחידת כטמ"ם', d: 'רחפנים, כטב"מים וחימוש משוטט.', s: [10, 8], cost: 1000, t: 16, hp: 1200, pw: -2, sight: 22, req: 'barracks', prod: 1 },
  airbase:  { n: 'בסיס חיל האוויר', d: 'ארבע עמדות חניה למטוסים, ומסוקי קרב.', s: [24, 16], cost: 2000, t: 28, hp: 2400, pw: -3, sight: 26, req: 'factory', prod: 1, pads: [[-9, 3], [-3, 3], [3, 3], [9, 3]] },
  tech:     { n: 'מרכז סייבר ומודיעין', d: 'פותח נשק מתקדם ושדרוגים, ומכניס תקציב מיצוא ביטחוני.', s: [10, 10], cost: 2200, t: 28, hp: 1500, pw: -3, sight: 28, req: 'factory', prod: 1, income: 9 },
  tower:    { n: 'עמדת "רואה יורה"', d: 'עמדת ירי אוטומטית נגד חי"ר, רכבים ורחפנים.', s: [4, 4], cost: 500, t: 9, hp: 800, pw: -1, sight: 27, req: 'barracks', def: 1, w: { type: 'bullet', vs: 'auto', dmg: 21, cd: .4, burst: 2, range: 25, gnd: 1, air: 1, snd: 'mg', heavy: 1 } },
  irondome: { n: 'כיפת ברזל', d: 'מיירטת רקטות וכטב"מים. מתעלמת מרקטות שייפלו בשטח פתוח. 20 מיירטים, ואז טעינה.', s: [6, 6], cost: 1200, t: 15, hp: 800, pw: -2, sight: 24, req: 'power', def: 1, ad: { cls: ['rocket', 'drone'], range: 58, cap: 20, reload: 1.3, gap: .22, speed: 62 } },
  beam:     { n: 'לייזר אור איתן', d: 'קרן לייזר: כל יירוט כמעט חינם, אבל בטווח קצר ובזלילת חשמל.', s: [4, 4], cost: 1500, t: 18, hp: 650, pw: -5, sight: 24, req: 'tech', def: 1, laser: { cls: ['rocket', 'drone', 'cruise'], range: 36, dwell: .55 } },
  sling:    { n: 'קלע דוד', d: 'מיירטת טילי שיוט, רקטות כבדות וטילים בליסטיים בטווח בינוני.', s: [6, 6], cost: 2000, t: 20, hp: 900, pw: -3, sight: 26, req: 'factory', def: 1, ad: { cls: ['ballistic', 'cruise', 'drone'], range: 78, cap: 8, reload: 3.5, gap: .7, speed: 72 } },
  arrow:    { n: 'חץ 3', d: 'מיירט טילים בליסטיים גבוה מאוד, הרבה לפני שהם מגיעים.', s: [8, 8], cost: 2800, t: 26, hp: 1000, pw: -4, sight: 28, req: 'tech', def: 1, ad: { cls: ['ballistic'], range: 170, cap: 6, reload: 6, gap: .8, speed: 95, minAlt: 18 } },

  ehq:      { n: 'מפקדת אויב', s: [12, 12], hp: 4000, sight: 34, e: 1, val: 1500 },
  ecamp:    { n: 'מחנה אימונים', s: [10, 8], hp: 1300, sight: 24, e: 1, val: 500 },
  eworkshop:{ n: 'סדנת רכב ושריון', s: [12, 10], hp: 1700, sight: 24, e: 1, val: 700 },
  tunnel:   { n: 'פיר מנהרה', s: [4, 4], hp: 700, sight: 20, e: 1, val: 400 },
  erocket:  { n: 'מערך רקטות', s: [6, 6], hp: 900, sight: 22, e: 1, val: 600, launch: { cls: 'rocket', n: 7, every: 34, gap: .4, dmg: 150, splash: 5, speed: 27, arc: .2, scatter: 9, model: 'rocket' } },
  edrone:   { n: 'אתר שיגור כטב"מים', s: [8, 8], hp: 1000, sight: 24, e: 1, val: 700, launch: { cls: 'drone', n: 3, every: 42, gap: 1.6, dmg: 330, splash: 4, speed: 12, scatter: 1, model: 'shahed' } },
  eballistic:{ n: 'משגר בליסטי', s: [8, 8], hp: 1300, sight: 24, e: 1, val: 900, launch: { cls: 'ballistic', n: 1, every: 48, gap: 1, dmg: 620, splash: 9, speed: 30, arc: .32, scatter: 5, model: 'ballistic' } },
  esam:     { n: 'סוללת נ"מ', s: [6, 6], hp: 800, sight: 40, e: 1, val: 600, w: W.sa },
  etower:   { n: 'עמדת מקלע מבוצרת', s: [4, 4], hp: 750, sight: 26, e: 1, val: 250, w: { ...W.hmg, dmg: 14, range: 22 } },
  ebunker:  { n: 'מתקן תת-קרקעי', s: [14, 14], hp: 7000, sight: 30, e: 1, val: 2500, hard: .45 },
  house0: { n: 'בית ביישוב', s: [6, 6], hp: 700, sight: 14, civ: 1 }, house1: { n: 'בית ביישוב', s: [6, 6], hp: 700, sight: 14, civ: 1 },
  house2: { n: 'בית ביישוב', s: [6, 6], hp: 700, sight: 14, civ: 1 }, house3: { n: 'בית ביישוב', s: [6, 6], hp: 700, sight: 14, civ: 1 },
  // city buildings (src/cities.js); `model` is a stand-in until the model of that name exists
  cstone: { n: 'בית אבן', s: [6, 6], hp: 700, sight: 14, civ: 1, model: 'house1' }, capt0: { n: 'בניין דירות', s: [7, 7], hp: 1000, sight: 14, civ: 1, model: 'house2' }, capt1: { n: 'בניין דירות', s: [8, 7], hp: 1000, sight: 14, civ: 1, model: 'house2' },
  capt2: { n: 'בניין דירות גבוה', s: [8, 8], hp: 1200, sight: 14, civ: 1, model: 'house2' }, cshop: { n: 'חנויות ודירות', s: [8, 6], hp: 800, sight: 14, civ: 1, model: 'house2' }, cschool: { n: 'בית ספר', s: [10, 8], hp: 1000, sight: 14, civ: 1, model: 'house3' },
  coffice: { n: 'בניין משרדים', s: [8, 8], hp: 1200, sight: 14, civ: 1, model: 'house2' }, cwork: { n: 'בית מלאכה', s: [8, 6], hp: 700, sight: 14, civ: 1, model: 'house3' },
  // the economy (src/econ.js): sites of the civil economy, team 0. Never sold, never lost for good: they close when hit and are repaired
  cport: { n: 'נמל ימי', d: 'אוניות סוחר פורקות כאן ומכניסות תקציב. המספנה שבנמל בונה ספינות מגן.', s: [16, 12], hp: 2600, sight: 26, econ: 1, prod: 1, cost: 2400, model: 'supply', icon: 'supply' },
  crig: { n: 'אסדת גז', d: 'מפיקה גז מהים, יום ולילה.', s: [8, 8], hp: 1600, sight: 24, econ: 1, cost: 2000, sea: 1, model: 'power' },
  cpower: { n: 'תחנת כוח חופית', d: 'מספקת חשמל לערים, וגם 10 יחידות חשמל לצבא.', s: [14, 10], hp: 1800, sight: 16, econ: 1, cost: 1800, pw: 10, model: 'power' },
  cdesal: { n: 'מתקן התפלה', d: 'הופך מי ים למי שתייה.', s: [12, 8], hp: 1300, sight: 16, econ: 1, cost: 1400, model: 'supply' },
  chitech: { n: 'קריית היי-טק', d: 'הענף שמכניס הכי הרבה, כל עוד העובדים מגיעים לעבודה.', s: [10, 10], hp: 1400, sight: 16, econ: 1, cost: 1800, model: 'tech' },
  cindustry: { n: 'אזור תעשייה', d: 'מפעלים שעובדים בשתי משמרות.', s: [14, 10], hp: 1600, sight: 16, econ: 1, cost: 1600, model: 'factory' },
  cfarm: { n: 'משק חקלאי', d: 'שדות וחממות. עובדים מהזריחה.', s: [14, 12], hp: 1000, sight: 16, econ: 1, cost: 800, model: 'pile' },
  cmarket: { n: 'שוק', d: 'מסחר של יום, שמתרוקן בכל אזעקה.', s: [8, 8], hp: 900, sight: 14, econ: 1, cost: 700, model: 'house3' },
  cminerals: { n: 'מפעלי מחצבים', d: 'מחצבים מים המלח, ליצוא.', s: [16, 10], hp: 1500, sight: 16, econ: 1, cost: 1600, model: 'factory' },
  cairport: { n: 'שדה תעופה אזרחי', d: 'מטענים ותיירות. השמיים נסגרים בזמן אזעקה.', s: [24, 16], hp: 2000, sight: 22, econ: 1, cost: 2200, model: 'airbase' },
  vill0: { n: 'בית אזרחי', s: [6, 6], hp: 500, neutral: 1 }, vill1: { n: 'בית אזרחי', s: [6, 6], hp: 500, neutral: 1 }, vill2: { n: 'בית אזרחי', s: [6, 6], hp: 500, neutral: 1 },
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
export const POWERS = {
  sat:    { n: 'לוויין אופק', d: 'חושף אזור גדול ל-20 שניות.', rank: 1, cd: 70, r: 34, icon: 'tech' },
  para:   { n: 'הצנחת חי"ר', d: 'ארבע חוליות צונחות בנקודה שתבחר.', rank: 1, cd: 150, r: 9, icon: 'c130' },
  strike: { n: 'גיחת חיל האוויר', d: 'שלושה מטוסים מפציצים בקו.', rank: 2, cd: 130, r: 13, icon: 'f15' },
  cyber:  { n: 'מתקפת סייבר', d: 'משתקת מבני אויב ומשגרים ל-30 שניות.', rank: 2, cd: 140, r: 24, icon: 'ew' },
  tlam:   { n: 'טומהוק (ארה"ב)', d: 'שמונה טילי שיוט מספינות הצי האמריקאי.', rank: 3, cd: 190, r: 14, icon: 'tomahawk' },
  abrams: { n: 'תגבורת (ארה"ב)', d: 'שלושה טנקי אברמס מגיעים למפקדה.', rank: 3, cd: 220, icon: 'abrams', instant: 1 },
  b2:     { n: 'מפציץ B-2 (ארה"ב)', d: 'פצצה חודרת בונקרים. היחידה שפוגעת במלוא העוצמה במתקן תת-קרקעי.', rank: 4, cd: 300, r: 13, icon: 'b2' },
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

const E = (k, x, z, f) => ({ k, x, z, f });
const G = ISRAEL, at = l => l.map(([, x, z]) => [x, z]), hub = (n, i) => G.bases.find(b => b[0] === n)[i];
const ISR240 = { id: 'isr', n: 8, lvl: 3, grand: true, geo: G, name: 'ארץ ישראל', place: 'שבע חזיתות בבת אחת', lat: 31.8, lon: 35.0, foe: 'כל החזיתות', pal: 'leb', biome: 'israel', seed: 88, hills: 10, time: 'day', money: 12000,
    player: [hub('המפקדה', 1), hub('המפקדה', 2)], towns: [...at(G.cities).map(p => [...p, 4]), ...at(G.yosh.towns).map(p => [...p, 3])], vill: G.yosh.villages.map(p => [...p, 3]), labels: [...G.cities, ...G.yosh.towns],
    piles: [[128, 112], [92, 142], [120, 94], [134, 72], [150, 66], [96, 200], [118, 176]],
    foes: [E('ehq', 150, 16, 'leb'), E('erocket', 172, 20, 'leb'), E('erocket', 132, 34, 'leb'), E('edrone', 194, 12, 'leb'), E('ecamp', 160, 30, 'leb'), E('esam', 176, 8, 'leb'), E('etower', 146, 36, 'leb'), E('etower', 178, 34, 'leb'),
      E('eworkshop', 224, 44, 'syr'), E('ecamp', 222, 70, 'syr'), E('esam', 226, 22, 'syr'), E('ehq', 226, 58, 'syr'), E('eworkshop', 208, 30, 'syr'), E('etower', 208, 56, 'syr'), E('etower', 212, 74, 'syr'),
      E('erocket', 38, 158, 'gaza'), E('tunnel', 50, 152, 'gaza'), E('ecamp', 28, 164, 'gaza'),
      ...G.yosh.cells.map(([x, z]) => E('tunnel', x, z, 'cells'))],
    fields: G.airfields, start: [['power', 92, 132], ['irondome', 112, 104], ['irondome', 126, 60], ['irondome', 88, 150], ['rifle', 154, 64], ['spike', 158, 66], ['rifle', 90, 150], ['rifle', 124, 122], ['rifle', 118, 146]],
    mix: { militant: 6, kornet: 3, technical: 3, t72: 2, bmp: 2, grad: 1 }, inc: 15, wave: [270, 105, 6], ban: [],
    outposts: [{ t: 150, x: hub('בסיס הצפון', 1), z: hub('בסיס הצפון', 2), b: ['power', 'irondome', 'barracks'], u: ['d9', 'merkava', 'rifle', 'rifle'], n: 'בסיס הצפון הצטרף ללחימה' }, { t: 330, x: hub('בסיס הדרום', 1), z: hub('בסיס הדרום', 2), b: ['power', 'irondome', 'barracks'], u: ['d9', 'merkava', 'spike', 'rifle'], n: 'בסיס הדרום הצטרף ללחימה' }],
    barrage: [[240, 'drone', 3, 'irq'], [360, 'ballistic', 1, 'yem'], [480, 'drone', 5, 'irq'], [600, 'ballistic', 3, 'irn'], [720, 'ballistic', 2, 'yem'], [840, 'drone', 8, 'irn'], [960, 'ballistic', 5, 'irn'], [1140, 'drone', 8, 'irq'], [1260, 'ballistic', 4, 'yem'], [1440, 'ballistic', 8, 'irn']], repeat: 300,
    brief: 'כל הארץ היא שדה הקרב. לבנון וסוריה בצפון, עזה בדרום, תאים חמושים בהרי יהודה ושומרון, וטילים מעיראק, מתימן ומאיראן. הגן על הערים, פתח את בסיסי הצפון והדרום, והכרע חזית אחר חזית.',
    goals: [{ t: 'front', f: 'leb', n: 'הכרע את חזית לבנון' }, { t: 'front', f: 'syr', n: 'הכרע את חזית סוריה' }, { t: 'front', f: 'gaza', n: 'הכרע את חזית עזה' }, { t: 'front', f: 'cells', n: 'נטרל את התאים ביהודה ושומרון' }, { t: 'town', n: 'שמור על הערים' }] };
// the country at 720 x 720 (src/israel.js, src/cities.js, src/econ.js)
const TOWN = { 'קריית שמונה': [80, 36, 24], 'חיפה': [-8, 48, 18], 'תל אביב': [-28, 46, 17], 'ירושלים': [12, 40, 24], 'אשקלון': [-48, 40, 18], 'באר שבע': [82, 40, 24], 'אילת': [78, 40, 18], 'אריאל': [95, 40, 17], 'קריית ארבע': [100, 40, 18] };   // main avenue: degrees from south towards east, half length, distance of the side streets
const ISR720 = !BIG ? null : { ...ISR240, size: 720, pile: 6000, cap: 60, pause: 2.6, salvo: 1.6, tick: 1.1, inc: 40, wave: [240, 95, 8], bhp: 6, xp: .4, guard: 7,   // pile: money in each depot; cap: enemy field army at a time; pause, salvo: launchers fire less often, in bigger salvos
  player: [hub('המפקדה', 1), hub('המפקדה', 2)], labels: [...G.cities, ...G.yosh.towns],
  cities: [...G.cities, ...G.yosh.towns].map(([n, x, z]) => ({ n, x, z, axis: TOWN[n][0], len: TOWN[n][1], deep: TOWN[n][2], lots: ['חיפה', 'תל אביב', 'ירושלים', 'באר שבע'].includes(n) ? 30 : 25 })),
  towns: [...G.cities, ...G.yosh.towns].map(c => [c[1], c[2], 0]), vill: G.yosh.villages.map(p => [...p, 3]), areas: G.areas,
  piles: [[314, 412], [384, 350], [350, 446], [292, 456], [388, 214], [484, 212], [362, 280], [308, 594], [398, 540]],
  econ: [
    { k: 'cport', n: 'נמל חיפה', x: 363.4, z: 155.4, h: -.2 }, { k: 'cport', n: 'נמל אשדוד', x: 222, z: 396.4, h: -.67 }, { k: 'cport', n: 'נמל אילת', x: 310, z: 690, h: Math.PI / 2 },
    { k: 'crig', n: 'אסדת הגז', x: 190, z: 250 }, { k: 'cpower', n: 'תחנת הכוח בשרון', x: 299, z: 278 }, { k: 'cdesal', n: 'מתקן ההתפלה', x: 252, z: 312 },
    { k: 'chitech', n: 'קריית ההיי-טק', x: 356, z: 300 }, { k: 'cindustry', n: 'אזור התעשייה במפרץ', x: 401, z: 164 }, { k: 'cindustry', n: 'אזור התעשייה בדרום', x: 298, z: 482 },
    { k: 'cfarm', n: 'משקי העמק', x: 486, z: 244 }, { k: 'cfarm', n: 'משקי הנגב המערבי', x: 186, z: 522 }, { k: 'cmarket', n: 'השוק בירושלים', x: 477, z: 371 },
    { k: 'cminerals', n: 'מפעלי ים המלח', x: 450, z: 534 }, { k: 'cairport', n: 'שדה התעופה בנגב', x: 262, z: 602 },
  ],
  // pts: from the edge of the map to the quay, water all the way; out: the way back. `astern`: too narrow to turn, ships back out along pts
  lanes: [{ to: 0, pts: [[-14, 90], [180, 100], [290, 106], [336, 116], [351, 134], [348.2, 152.3]], out: [[343, 166], [330, 176], [312, 170], [290, 146], [180, 122], [-14, 112]] }, { to: 1, pts: [[-14, 296], [90, 304], [180, 322], [216, 340], [224, 360], [209.9, 386.7]], out: [[200, 399], [184, 402], [166, 392], [140, 360], [80, 330], [-14, 322]] }, { to: 2, pts: [[322, 790], [314, 746], [310, 712]], astern: 1 }],
  fishing: [[270, 160], [140, 380]],
  raids: [{ f: 'leb', x: 360, z: 20 }, { f: 'gaza', x: 60, z: 440 }],
  foes: [E('ehq', 470, 44, 'leb'), E('eworkshop', 438, 42, 'leb'), E('erocket', 512, 62, 'leb'), E('erocket', 412, 92, 'leb'), E('edrone', 560, 40, 'leb'), E('ecamp', 482, 78, 'leb'), E('esam', 526, 30, 'leb'), E('etower', 440, 94, 'leb'), E('etower', 510, 94, 'leb'),
    E('eworkshop', 672, 132, 'syr'), E('ecamp', 664, 210, 'syr'), E('esam', 678, 66, 'syr'), E('ehq', 676, 172, 'syr'), E('eworkshop', 624, 92, 'syr'), E('etower', 622, 168, 'syr'), E('etower', 634, 222, 'syr'),
    E('ehq', 78, 500, 'gaza'), E('erocket', 122, 468, 'gaza'), E('erocket', 106, 504, 'gaza'), E('tunnel', 150, 462, 'gaza'), E('tunnel', 146, 490, 'gaza'), E('ecamp', 98, 482, 'gaza'), E('etower', 162, 478, 'gaza'),
    ...G.yosh.cells.map(([x, z]) => E('tunnel', x, z, 'cells'))],
  fields: G.airfields,
  start: [['power', 334, 372], ['irondome', 340, 334], ['irondome', 390, 196], ['irondome', 274, 456], ['irondome', 390, 362], ['rifle', 440, 196], ['spike', 448, 196], ['rifle', 268, 466], ['rifle', 398, 366], ['rifle', 340, 434], ['patrol', 322, 150], ['patrol', 176, 372]],
  outposts: ISR240.outposts.map((o, i) => ({ ...o, x: hub(i ? 'בסיס הדרום' : 'בסיס הצפון', 1), z: hub(i ? 'בסיס הדרום' : 'בסיס הצפון', 2) })),
};
const ISR = ISR720 || ISR240;
// ---------- the seven theatres ---------- map is 240x240, x east, z south
export const MISSIONS = [
  { id: 'gaza', n: 1, name: 'עוטף עזה', place: 'גבול הרצועה', lat: 31.4, lon: 34.45, foe: 'חמאס', pal: 'gaza', biome: 'steppe', seed: 11, hills: 3.2, sea: { side: 'w', w: 30 }, time: 'day', money: 5000,
    player: [186, 128], towns: [[206, 62, 6], [208, 194, 6]], vill: [[92, 126, 5]], piles: [[164, 158], [160, 92], [214, 128]],
    foes: [E('ehq', 56, 122), E('erocket', 66, 60), E('erocket', 62, 186), E('ecamp', 88, 82), E('ecamp', 80, 160), E('tunnel', 122, 72), E('tunnel', 124, 178), E('tunnel', 112, 108), E('etower', 100, 92), E('etower', 98, 152), E('etower', 74, 112)],
    mix: { militant: 5, kornet: 2, technical: 2 }, inc: 9, wave: [130, 80, 5], ban: ['arrow', 'sling'],
    brief: 'רקטות נורות על יישובי העוטף, ופירי מנהרות נפתחים מול הגדר. בנה בסיס, פרוס כיפת ברזל ליד היישובים, ואז השמד את מערכי הרקטות ואת הפירים.',
    goals: [{ t: 'kill', k: 'erocket', n: 'השמד את מערכי הרקטות' }, { t: 'kill', k: 'tunnel', n: 'השמד את פירי המנהרות' }, { t: 'town', n: 'שמור על היישובים' }] },
  { id: 'leb', n: 2, name: 'דרום לבנון', place: 'מצפון לגבול', lat: 33.25, lon: 35.4, foe: 'חיזבאללה', pal: 'leb', biome: 'green', seed: 27, hills: 11, sea: { side: 'w', w: 26 }, time: 'dusk', money: 6000,
    player: [126, 196], towns: [[66, 212, 5], [196, 208, 6]], vill: [[92, 92, 4], [176, 110, 5]], piles: [[92, 184], [162, 178], [126, 140]],
    foes: [E('ehq', 132, 40), E('erocket', 70, 62), E('erocket', 194, 58), E('erocket', 160, 86), E('edrone', 100, 40), E('ecamp', 104, 74), E('ecamp', 190, 92), E('eworkshop', 164, 36), E('esam', 122, 62), E('etower', 120, 100), E('etower', 88, 112), E('etower', 172, 130), E('tunnel', 144, 112)],
    mix: { militant: 4, kornet: 5, technical: 2, grad: 1 }, inc: 11, wave: [140, 80, 6], ban: ['arrow'],
    brief: 'כוחות מיומנים מתבצרים ברכסים, חמושים בטילי נ"ט, רקטות וכטב"מים. סוללת נ"מ מאיימת על המטוסים. נקה את המשגרים והפל את המפקדה.',
    goals: [{ t: 'kill', k: 'erocket', n: 'השמד את מערכי הרקטות' }, { t: 'kill', k: 'ehq', n: 'הפל את המפקדה' }, { t: 'town', n: 'שמור על יישובי הצפון' }] },
  { id: 'syr', n: 3, name: 'רמת הגולן', place: 'חזית סוריה', lat: 33.0, lon: 36.1, foe: 'מיליציות בסוריה', pal: 'syr', biome: 'basalt', seed: 35, hills: 7, time: 'day', weather: 'rain', money: 7000,
    player: [42, 124], towns: [[30, 60, 5], [34, 196, 5]], vill: [[140, 168, 4]], piles: [[70, 92], [72, 156], [104, 122]],
    foes: [E('ehq', 202, 120), E('eworkshop', 186, 70), E('eworkshop', 188, 170), E('ecamp', 166, 98), E('ecamp', 168, 144), E('erocket', 210, 56), E('esam', 184, 118), E('etower', 146, 82), E('etower', 150, 124), E('etower', 144, 146)],
    mix: { t72: 5, bmp: 4, militant: 3, kornet: 2, grad: 1 }, inc: 17, wave: [160, 85, 6], ban: ['arrow'],
    brief: 'טורי שריון מתרכזים ממזרח. זו חזית של טנקים: בנה מרכבות וצוותי ספייק, עצור את הגלים, ואז השמד את סדנאות השריון.',
    goals: [{ t: 'kill', k: 'eworkshop', n: 'השמד את סדנאות השריון' }, { t: 'kill', k: 'ehq', n: 'הפל את המפקדה' }, { t: 'town', n: 'שמור על יישובי הגולן' }] },
  { id: 'irq', n: 4, name: 'מערב עיראק', place: 'המדבר המערבי', lat: 33.3, lon: 41.5, foe: 'מיליציות בעיראק', pal: 'irq', biome: 'desert', seed: 48, hills: 6, time: 'day', weather: 'sand', money: 7500,
    player: [48, 196], towns: [], vill: [[134, 142, 4]], piles: [[84, 208], [44, 154], [104, 160], [150, 200]],
    foes: [E('ehq', 196, 44), E('edrone', 120, 40), E('edrone', 206, 112), E('edrone', 158, 72), E('ecamp', 142, 48), E('ecamp', 196, 82), E('eworkshop', 166, 36), E('esam', 172, 62), E('esam', 110, 60), E('etower', 126, 78), E('etower', 172, 112), E('eballistic', 214, 30)],
    mix: { technical: 5, militant: 4, kornet: 2, bmp: 2, grad: 1 }, inc: 16, wave: [150, 75, 7], ban: [],
    brief: 'כוח משימה קדמי במדבר. אתרי כטב"מים משגרים מכל עבר, וסופות חול מקשות על הראייה. מצא את האתרים והשמד אותם.',
    goals: [{ t: 'kill', k: 'edrone', n: 'השמד את אתרי הכטב"מים' }, { t: 'kill', k: 'eballistic', n: 'השמד את המשגר הבליסטי' }, { t: 'base', n: 'שמור על המפקדה' }] },
  { id: 'yem', n: 5, name: 'ים סוף', place: 'חוף תימן', lat: 14.8, lon: 42.9, foe: 'החות\'ים', pal: 'yem', biome: 'redsand', seed: 52, hills: 13, sea: { side: 'w', w: 58 }, time: 'dusk', money: 8000,
    player: [92, 190], towns: [], vill: [[132, 120, 4]], piles: [[122, 206], [92, 150], [140, 172]], ships: [[34, 180], [30, 150]],
    foes: [E('ehq', 196, 50), E('eballistic', 206, 96), E('eballistic', 158, 40), E('eballistic', 210, 150), E('edrone', 122, 44), E('ecamp', 160, 74), E('ecamp', 190, 124), E('eworkshop', 184, 84), E('esam', 176, 56), E('esam', 186, 146), E('etower', 134, 78), E('etower', 164, 128), E('etower', 98, 84)],
    mix: { technical: 4, militant: 5, kornet: 3, boat: 3 }, inc: 16, wave: [150, 75, 7], ban: [], boats: [40, 20],
    brief: 'נתיב השיט מותקף. הקם ראש גשר על החוף, השתמש בספינות סער 6, ופגע במשגרים הבליסטיים שבהרים. הצי האמריקאי בסביבה.',
    goals: [{ t: 'kill', k: 'eballistic', n: 'השמד את המשגרים הבליסטיים' }, { t: 'kill', k: 'edrone', n: 'השמד את אתר הכטב"מים' }, { t: 'base', n: 'שמור על המפקדה' }] },
  { id: 'home', n: 6, name: 'ליל הטילים', place: 'הגנת העורף', lat: 32.05, lon: 34.85, foe: 'מתקפה משולבת', pal: 'irn', biome: 'coast', seed: 66, hills: 3, sea: { side: 'w', w: 40 }, time: 'night', money: 11000,
    player: [122, 122], towns: [[84, 66, 7], [82, 180, 7], [182, 88, 6], [180, 172, 6]], vill: [], piles: [[150, 128], [118, 158], [122, 86], [96, 118]],
    foes: [], mix: { militant: 3, technical: 2 }, inc: 5, wave: [200, 110, 3], edge: [[232, 126], [226, 30]], ban: [], survive: 600,
    barrage: [[25, 'rocket', 8], [75, 'drone', 4], [115, 'rocket', 14], [150, 'ballistic', 2], [200, 'drone', 7], [240, 'rocket', 18], [270, 'ballistic', 3], [320, 'drone', 9], [355, 'ballistic', 5], [390, 'rocket', 22], [430, 'drone', 12], [465, 'ballistic', 7], [510, 'rocket', 28], [535, 'drone', 14], [560, 'ballistic', 10]],
    brief: 'מטחים מכל הכיוונים בו-זמנית: רקטות, כטב"מים וטילים בליסטיים. החזק מעמד עשר דקות. שלב בין השכבות: כיפת ברזל, קלע דוד, חץ ולייזר.',
    goals: [{ t: 'survive', n: 'החזק מעמד 10 דקות' }, { t: 'town', n: 'שמור על הערים' }] },
  { id: 'irn', n: 7, name: 'איראן', place: 'הקו השלישי', lat: 33.7, lon: 51.7, foe: 'משמרות המהפכה', pal: 'irn', biome: 'mount', seed: 73, hills: 15, time: 'night', money: 10000,
    player: [44, 198], towns: [], vill: [[122, 176, 4]], piles: [[80, 210], [40, 156], [94, 168], [150, 206]],
    foes: [E('ebunker', 200, 40), E('ebunker', 208, 130), E('ehq', 170, 70), E('eballistic', 128, 36), E('eballistic', 214, 84), E('eballistic', 160, 128), E('edrone', 98, 50), E('edrone', 206, 176), E('ecamp', 140, 74), E('ecamp', 180, 150), E('eworkshop', 172, 100), E('esam', 182, 52), E('esam', 190, 116), E('esam', 132, 100), E('etower', 118, 88), E('etower', 144, 146), E('etower', 182, 182)],
    mix: { t72: 4, bmp: 3, militant: 4, kornet: 3, grad: 2 }, inc: 21, wave: [170, 80, 8], ban: [],
    brief: 'המערכה האחרונה. שני מתקנים תת-קרקעיים בלב ההרים, מוגנים בנ"מ ובמשגרים בליסטיים. דכא את ההגנה האווירית, והשתמש בפצצות כבדות או במפציץ B-2.',
    goals: [{ t: 'kill', k: 'ebunker', n: 'השמד את המתקנים התת-קרקעיים' }, { t: 'kill', k: 'eballistic', n: 'השמד את המשגרים הבליסטיים' }, { t: 'base', n: 'שמור על המפקדה' }] },
  ISR,
];

export const DIFF = {
  easy: { n: 'קל', dmg: .7, inc: .65, wave: 1.35, money: 1.5 },
  normal: { n: 'רגיל', dmg: 1, inc: 1, wave: 1, money: 1 },
  hard: { n: 'קשה', dmg: 1.2, inc: 1.45, wave: .8, money: .85 },
};
export const FROM = { irq: 'שיגור מעיראק', yem: 'שיגור מתימן', irn: 'שיגור מאיראן' };
