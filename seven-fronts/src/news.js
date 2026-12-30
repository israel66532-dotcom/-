// Red alert panel, breaking news and ticker. The channel "מגדלור" and all of its graphics are fictional.
// Icons: Tabler Icons (MIT), outline set, path data only.
const ICO = {
  menu: 'M4 6l16 0M4 12l16 0M4 18l16 0',
  hammer: 'M11.414 10l-7.383 7.418a2.091 2.091 0 0 0 0 2.967a2.11 2.11 0 0 0 2.976 0l7.407 -7.385M18.121 15.293l2.586 -2.586a1 1 0 0 0 0 -1.414l-7.586 -7.586a1 1 0 0 0 -1.414 0l-2.586 2.586a1 1 0 0 0 0 1.414l7.586 7.586a1 1 0 0 0 1.414 0',
  fast: 'M3 5v14l8 -7l-8 -7M14 5v14l8 -7l-8 -7',
  star: 'M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245',
  swords: 'M21 3v5l-11 9l-4 4l-3 -3l4 -4l9 -11l5 0M5 13l6 6M14.32 17.32l3.68 3.68l3 -3l-3.365 -3.365M10 5.5l-2 -2.5h-5v5l3 2.5',
  hand: 'M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5M14 5.5a1.5 1.5 0 0 1 3 0v6.5M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47',
  shield: 'M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3',
  home: 'M5 12l-2 0l9 -9l9 9l-2 0M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6',
  cash: 'M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0M3 8a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2l0 -8M18 12h.01M6 12h.01',
  dozer: 'M2 17a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M12 17a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M19 13v4a2 2 0 0 0 2 2h1M14 19h-10M4 15h10M9 11v-5h2a3 3 0 0 1 3 3v6M5 15v-3a1 1 0 0 1 1 -1h8M19 17h-3',
  tank: 'M2 15a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3M6 12l1 -5h5l3 5M21 9l-7.8 0',
  target: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0',
  city: 'M8 9l5 5v7h-5v-4m0 4h-5v-7l5 -5m1 1v-6a1 1 0 0 1 1 -1h10a1 1 0 0 1 1 1v17h-8M13 7l0 .01M17 7l0 .01M17 11l0 .01M17 15l0 .01',
  lighthouse: 'M12 3l2 3l2 15h-8l2 -15l2 -3M8 9l8 0M3 11l2 -2l-2 -2M21 11l-2 -2l2 -2',
  warn: 'M12 9v4M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0M12 16h.01',
  urgent: 'M8 16v-4a4 4 0 0 1 8 0v4M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7M6 17a1 1 0 0 1 1 -1h10a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1l0 -2',
  clear: 'M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06M15 19l2 2l4 -4',
  shelter: 'M5 12h-2l9 -9l7.636 7.636M5 12v7a2 2 0 0 0 2 2h5M9 21v-6a2 2 0 0 1 2 -2h1.5M22 16c0 4 -2.5 6 -3.5 6s-3.5 -2 -3.5 -6c1 0 2.5 -.5 3.5 -1.5c1 1 2.5 1.5 3.5 1.5',
  ship: 'M2 20a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1M4 18l-1 -5h18l-2 4M5 13v-6h8l4 6M7 7v-4h-1',
  anchor: 'M12 9v12m-8 -8a8 8 0 0 0 16 0m1 0h-2m-14 0h-2M9 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  plane: 'M16 10h4a2 2 0 0 1 0 4h-4l-4 7h-3l2 -7h-4l-2 2h-3l2 -4l-2 -4h3l2 2h4l-2 -7h3l4 7',
  factory: 'M3 21h18M5 21v-12l5 4v-4l5 4h4M19 21v-8l-1.436 -9.574a.5 .5 0 0 0 -.495 -.426h-1.145a.5 .5 0 0 0 -.494 .418l-1.43 8.582M9 17h1M14 17h1',
  farm: 'M3 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M7 15l0 .01M17 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M10.5 17l6.5 0M20 15.2v-4.2a1 1 0 0 0 -1 -1h-6l-2 -5h-6v6.5M18 5h-1a1 1 0 0 0 -1 1v4',
  store: 'M3 21l18 0M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4M5 21l0 -10.15M19 21l0 -10.15M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4',
  chip: 'M5 6a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -12M9 9h6v6h-6l0 -6M3 10h2M3 14h2M10 3v2M14 3v2M21 10h-2M21 14h-2M14 21v-2M10 21v-2',
  bolt: 'M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11',
  drop: 'M7.502 19.423c2.602 2.105 6.395 2.105 8.996 0c2.602 -2.105 3.262 -5.708 1.566 -8.546l-4.89 -7.26c-.42 -.625 -1.287 -.803 -1.936 -.397a1.376 1.376 0 0 0 -.41 .397l-4.893 7.26c-1.695 2.838 -1.035 6.441 1.567 8.546',
  flame: 'M12 10.941c2.333 -3.308 .167 -7.823 -1 -8.941c0 3.395 -2.235 5.299 -3.667 6.706c-1.43 1.408 -2.333 3.294 -2.333 5.588c0 3.704 3.134 6.706 7 6.706c3.866 0 7 -3.002 7 -6.706c0 -1.712 -1.232 -4.403 -2.333 -5.588c-2.084 3.353 -3.257 3.353 -4.667 2.235',
  mine: 'M3 20h18l-6.921 -14.612a2.3 2.3 0 0 0 -4.158 0l-6.921 14.612M7.5 11l2 2.5l2.5 -2.5l2 3l2.5 -2',
  coins: 'M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598M3 6v10c0 .888 .772 1.45 2 2M3 11c0 .888 .772 1.45 2 2',
  x: 'M18 6l-12 12M6 6l12 12',
  lock: 'M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0M8 11v-4a4 4 0 1 1 8 0v4',
  ban: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M5.7 5.7l12.6 12.6',
  tool: 'M7 10h3v-3l-3.5 -3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1 -3 3l-6 -6a6 6 0 0 1 -8 -8l3.5 3.5',
  door: 'M13 12v.01M3 21h18M5 21v-16a2 2 0 0 1 2 -2h6m4 10.5v7.5M21 7h-7m3 -3l-3 3l3 3',
  clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0M12 7v5l3 3',
  fish: 'M16 9v6a5 5 0 0 1 -10 0v-4l3 3M14 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16 5v-2',
  check: 'M5 12l5 5l10 -10',
  boat: 'M2 20a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1M4 18l-1 -3h18l-1 3M11 12h7l-7 -9v9M8 7l-2 5',
  go: 'M15 6l-6 6l6 6',
};
export const ico = (k, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k] || ICO.warn}"/></svg>`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const node = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);

// ---------------- Hebrew helpers ----------------
const NUM = { m: ['', 'אחד', 'שני', 'שלושה', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'שמונה', 'תשעה', 'עשרה'], f: ['', 'אחת', 'שתי', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר'] };
/** "יירוט אחד", "שני יירוטים", "שלושה יירוטים", "17 יירוטים" */
export const count = (n, one, many, g = 'm') => n === 1 ? `${one} ${NUM[g][1]}` : `${n <= 10 ? NUM[g][n] : n.toLocaleString('he')} ${many}`;
// names that carry the definite article lose it after a prefix ("המפקדה" -> "במפקדה"); city names do not ("הרצליה" -> "בהרצליה")
const ARTICLE = /^ה(מפקדה|נמל|גליל|גולן|בסיס|שפלה|שרון|דרום|צפון|מרכז|עוטף|אסדה|שוק|שדה|שדות|פארק|כרמל|נגב|ערבה|תחנה|מפעל|מתקן|עמק|חוף)/;
export const pre = (p, n) => p + (ARTICLE.test(n) ? n.slice(1) : n);
const SITE_G = { cport: 'm', crig: 'f', cpower: 'f', cdesal: 'm', chitech: 'm', cindustry: 'm', cfarm: 'p', cmarket: 'm', cminerals: 'p', cairport: 'm' };
const WORD_G = { נמל: 'm', אסדת: 'f', אסדה: 'f', תחנת: 'f', מתקן: 'm', פארק: 'm', אזור: 'm', שדה: 'm', שדות: 'p', מטעי: 'p', כרמי: 'p', שוק: 'm', מפעלי: 'p', מפעל: 'm', חוות: 'f', חקלאות: 'f', קריית: 'f', משק: 'm', משקי: 'p', מרכז: 'm', הייטק: 'm', תעשיית: 'f', בריכות: 'f' };
/** picks the verb form that agrees with the site: [masculine, feminine, plural] */
const agree = (n, k, f) => f[{ m: 0, f: 1, p: 2 }[WORD_G[String(n).replace(/^ה/, '').split(' ')[0]] || SITE_G[k] || 'm']];

// ---------------- places ----------------
const TOWNS = { gaza: [['שדרות', 'עוטף עזה'], ['אופקים', 'עוטף עזה']], leb: [['שלומי', 'קו העימות'], ['מטולה', 'קו העימות']], syr: [['קצרין', 'רמת הגולן'], ['חיספין', 'רמת הגולן']], home: [['הרצליה', 'השרון'], ['ראשון לציון', 'השפלה'], ['כפר סבא', 'השרון'], ['מודיעין', 'השפלה']] };
const HILLS = 'ירושלים ויו"ש', AREA = { 'קריית שמונה': 'צפון', חיפה: 'צפון', 'תל אביב': 'מרכז', ירושלים: HILLS, אריאל: HILLS, 'קריית ארבע': HILLS, אשקלון: 'דרום', 'באר שבע': 'דרום', אילת: 'דרום' };
for (const k in TOWNS) for (const [n, a] of TOWNS[k]) AREA[n] ||= a;
/** Seconds from the siren to the shelter, by place. None is given where no source was found. */
export const SHELTER = { 'קריית שמונה': 15, אשקלון: 30, 'באר שבע': 60, חיפה: 90, 'תל אביב': 90, ירושלים: 90, אריאל: 90, אילת: 90, שדרות: 15, מטולה: 15, שלומי: 15, אופקים: 45, קצרין: 45, הרצליה: 90, 'כפר סבא': 90, מודיעין: 90, 'ראשון לציון': 90 };
const PRE = { irn: 'מאיראן', irq: 'מעיראק', yem: 'מתימן' };
const FRONT = { leb: 'לבנון', syr: 'סוריה', gaza: 'עזה' };
const band = z => z < 104 ? 'צפון' : z < 142 ? 'מרכז' : 'דרום';
function placesOf(m) {
  const S = 240 / (m.size || 240);
  const L = (m.labels || []).map(([n, x, z]) => ({ n, x, z, area: AREA[n] || band(z * S), city: 1 }));
  if (!L.length) (m.towns || []).forEach((t, i) => { const n = TOWNS[m.id]?.[i]; if (n) L.push({ n: n[0], area: n[1], x: t[0], z: t[1], city: 1 }); });
  L.push({ n: 'המפקדה', area: 'בסיסים', x: m.player[0], z: m.player[1] });
  for (const b of m.geo?.bases || []) if (b[0] !== 'המפקדה') L.push({ n: b[0], area: 'בסיסים', x: b[1], z: b[2] });
  return L;
}
const near = (P, x, z, max = 1e9) => { let b = null, bd = max; for (const p of P) { const d = dist(p, x, z); if (d < bd) { bd = d; b = p; } } return b; };

/** Without sim.alerts the same list is worked out from the threats in the air. */
function trackThreats(sim, P, old) {
  for (const p of sim.proj) {
    if (!p.cls || !p.danger || p.dead || p.team !== 1 || p.tx === undefined) continue;
    const at = near(P, p.tx, p.tz, sim.size > 240 ? 60 : 34); if (!at) continue;
    const eta = p.type === 'arc' ? p.T - p.t : Math.hypot(p.tx - p.x, p.tz - p.z) / p.sp; if (p.cls === 'drone' && eta > 14) continue;
    let a = old.get(at.n); if (!a) old.set(at.n, a = { id: at.n, area: at.n, x: at.x, z: at.z });
    if (a.seen !== sim.t) { a.eta = eta; a.seen = sim.t; a.cls = p.cls; } else { a.eta = Math.min(a.eta, eta); if (p.cls !== 'drone') a.cls = p.cls; } a.until = sim.t + 5;
  }
  for (const [k, a] of old) { if (a.seen !== sim.t) a.eta = 0; if (a.until < sim.t) old.delete(k); }
  return [...old.values()];
}

// ---------------- the red alert panel ----------------
const HEAD = 89, HEAD_S = 69, FOOT = 24, GROUP = 28, ROW = 38, LINE = 34;
class AlertPanel {
  constructor(root, game, places) {
    this.g = game; this.P = places; this.on = false; this.sig = ''; this.known = new Set(); this.level = 0; this.cells = []; this.quiet = 0; this.top = 0; this.end = 0;
    this.el = node(`<section class="al" hidden aria-label="התרעות"><header><span class="al-i">${ico('urgent')}</span><div role="status"><h2></h2><p></p></div><output><b></b><small>שניות</small></output></header><div class="al-b"></div><footer>${ico('shelter')}<span>התרעת משחק · שבע חזיתות</span></footer></section>`);
    const q = s => this.el.querySelector(s); this.h = q('h2'); this.sub = q('p'); this.out = q('output'); this.num = q('output b'); this.unit = q('output small'); this.body = q('.al-b'); this.icon = q('.al-i'); root.append(this.el);
    const go = e => { const b = e.target.closest('[data-x]'); if (!b) return; game.look(+b.dataset.x, +b.dataset.z); game.audio?.sfx?.('click'); };
    this.body.onpointerdown = e => { if (e.button === 0) { e.preventDefault(); go(e); } }; this.body.onclick = e => { if (!e.detail) go(e); }; this.el.oncontextmenu = e => e.preventDefault();   // detail 0 = keyboard
    const goals = root.querySelector('.goals'); if (goals) { this.ro = new ResizeObserver(() => { this.top = goals.offsetTop + goals.offsetHeight + 12; this.el.style.top = this.top + 'px'; }); this.ro.observe(goals); }
  }
  text(e, v) { if (e._v !== v) e.textContent = e._v = v; }
  /** older theatres number their towns; here they have names */
  nameOf(a) { return /^יישוב \d/.test(a.area) && near(this.P, a.x, a.z, 40)?.n || a.area; }
  areaOf(a) { const n = this.nameOf(a); return a.region || AREA[n] || this.P.find(p => p.n === n)?.area || (this.g.sim.m.geo ? band(a.z * 240 / (this.g.S || 240)) : this.g.sim.m.place); }
  room() { return innerHeight / (this.g.uiZ || 1) - (this.top || 240) - (this.g.hud?.rise?.() || 300); }
  update(list, dt, pre) {
    const c = this.g.cfg || {}, op = c.alertA ?? .92; if (this._op !== op) this.el.style.setProperty('--al-a', this._op = op); const low = !!c.alertSmall || innerHeight <= 760; if (this._sm !== low) this.el.classList.toggle('low', this._sm = low); if (this._nr !== !!c.alertSmall) this.el.classList.toggle('small', this._nr = !!c.alertSmall);
    if (pre && !list.length) {   // yellow: a salvo is on its long way, no siren yet
      this.quiet = 0; if (this.early) return; if (!this.on) this.show(); this.early = true; this.el.classList.add('early'); this.el.classList.remove('air'); this._air = false; this.text(this.h, 'הנחיה מקדימה'); this.text(this.sub, 'זוהה שיגור ' + (PRE[pre.from] || 'מרחוק')); this.icon.innerHTML = ico('warn'); this.out.hidden = true; this.cells = [];
      this.body.innerHTML = '<p>בדקות הקרובות צפויות להתקבל התרעות באזורך</p><p><b>שהו בקרבת מרחב מוגן</b></p>'; return;
    }
    if (this.early && list.length) { this.early = false; this.el.classList.remove('early'); this.icon.innerHTML = ico('urgent'); this.sig = ''; }
    if (!list.length) { if (this.on && (this.quiet += dt) > .8) this.over(); else if (this.end && (this.end -= dt) <= 0) this.hide(); return; }
    this.quiet = 0; if (!this.on) this.show();
    const G = new Map(); let min = 1e9; for (const a of list) { const k = this.areaOf(a); let g = G.get(k); if (!g) G.set(k, g = { n: k, list: [], min: 1e9 }); g.list.push(a); if (a.eta > 0) { g.min = Math.min(g.min, a.eta); min = Math.min(min, a.eta); } }
    // three densities; during one event the panel only gets denser, so that rows do not jump back and forth
    const room = this.room() - (low ? HEAD_S : HEAD) - FOOT, n = list.length; let mid = 0; for (const g of G.values()) mid += GROUP + Math.ceil(g.list.length / 2) * LINE;
    this.level = Math.max(this.level, !c.alertSmall && n <= 8 && n * ROW + G.size * GROUP <= room ? 0 : n <= 14 && mid <= room ? 1 : G.size * ROW <= room ? 2 : 3);
    let sig = this.level + ''; for (const g of G.values()) { sig += '|' + g.n; for (const a of g.list) sig += ',' + a.id; } if (sig !== this.sig) { this.sig = sig; this.build(G); }
    const air = list.every(a => a.cls === 'drone'), s = min < 1e9 ? Math.ceil(min) : 0; this.text(this.h, air ? 'חדירת כלי טיס עוין' : 'צבע אדום'); if (this._air !== air) this.el.classList.toggle('air', this._air = air);
    if (this.out.hidden !== !s) this.out.hidden = !s; if (s) { this.text(this.num, String(s)); this.text(this.unit, s === 1 ? 'שנייה' : 'שניות'); } this.text(this.sub, s ? 'היכנסו למרחב המוגן' : 'הישארו במרחב המוגן');
    for (const q of this.cells) { const eta = q.g ? G.get(q.g)?.min : list.find(a => String(a.id) === q.id)?.eta, t = eta > 0 && eta < 1e9 ? String(Math.ceil(eta)) : ''; if (q.t !== t) { q.t = t; if (t && q.n) q.n.textContent = t; else { q.el.innerHTML = t ? `<b>${t}</b><small>שנ׳</small>` : ico('shelter'); q.n = q.el.querySelector('b'); q.el.title = t ? '' : 'במרחב המוגן'; } } }
  }
  build(G) {
    const seen = this.known, now = new Set(), cls = a => { now.add(a.id); return seen.has(a.id) ? '' : ' new'; }, at = a => `data-x="${+a.x}" data-z="${+a.z}"`; let h = '';
    for (const g of G.values()) {
      if (this.level >= 2) { const a = g.list.reduce((p, q) => q.eta > 0 && !(p.eta > 0 && p.eta <= q.eta) ? q : p); h += `<button type="button" class="al-r${g.list.map(cls).some(Boolean) ? ' new' : ''}" ${at(a)}><span>${esc(g.n)}<em>${count(g.list.length, 'מוקד', 'מוקדים')}</em></span><i data-g="${esc(g.n)}"></i></button>`; continue; }
      h += `<h3>${esc(g.n)}${this.level ? `<i data-g="${esc(g.n)}"></i>` : ''}</h3>`;
      h += this.level ? `<div class="al-c">${g.list.map(a => `<button type="button" class="${cls(a)}" ${at(a)}>${esc(this.nameOf(a))}</button>`).join('')}</div>` : g.list.map(a => `<button type="button" class="al-r${cls(a)}" ${at(a)}><span>${esc(this.nameOf(a))}${SHELTER[this.nameOf(a)] ? `<em>${SHELTER[this.nameOf(a)]} שנ׳ למיגון</em>` : ''}</span><i data-id="${esc(a.id)}"></i></button>`).join('');
    }
    if (this.level === 3) h = `<div class="al-c">${h}</div>`;
    this.body.innerHTML = h; this.known = now; this.cells = [...this.body.querySelectorAll('i')].map(el => ({ el, g: el.dataset.g, id: el.dataset.id, t: null, n: null }));
  }
  show() { this.on = true; this.end = 0; this.level = 0; this.sig = ''; this.known = new Set(); clearTimeout(this.to); this.el.hidden = false; this.el.classList.remove('over'); this.icon.innerHTML = ico('urgent'); void this.el.offsetWidth; this.el.classList.add('in'); }
  over() { this.on = this.early = false; this.end = 3.6; this.el.classList.remove('early'); this.el.classList.add('over'); this.text(this.h, 'האירוע הסתיים'); this.text(this.sub, 'ניתן לצאת מהמרחב המוגן'); this.icon.innerHTML = ico('clear'); this.out.hidden = true; this.body.innerHTML = ''; this.cells = []; }
  hide() { this.end = 0; this.el.classList.remove('in'); this.to = setTimeout(() => { if (!this.on) this.el.hidden = true; }, 420); }
  dispose() { clearTimeout(this.to); this.ro?.disconnect(); this.el.remove(); }
}

// ---------------- the news desk ----------------
// Every entry: prio (3 = breaking), gap = seconds before the same kind may appear again, lines = several wordings, sub = second line of the strap.
// Wordings are plain strings with {fields}, or functions of the data when the grammar depends on it.
const D = {
  front: { prio: 3, gap: 0, lines: ['הוכרעה חזית {f}', 'חזית {f}: הלחימה הסתיימה', 'הכוחות השלימו את המשימה בחזית {f}'], sub: ['המשגרים בגזרה הושבתו', 'הכוחות נערכים להגנה בגזרה', 'תושבי האזור ממתינים להנחיות'] },
  cells: { prio: 3, gap: 0, lines: ['נוטרלו התאים החמושים ביהודה ושומרון', 'הושלמה הפעילות ביהודה ושומרון'], sub: ['הכבישים באזור ייפתחו בהדרגה'] },
  goal: { prio: 3, gap: 0, lines: ['{n} הושבתו', 'הושלמה משימה מרכזית: {n} הושבתו', 'דיווח מהזירה: {n} הושבתו'], sub: ['הלחימה בזירה נמשכת', 'הכוחות נערכים לשלב הבא'] },
  base: { prio: 3, gap: 0, lines: ['{b} נפתח והחל לפעול', '{b} מצטרף להגנת הארץ', 'כוחות ראשונים התייצבו: {b} פעיל'], sub: ['סוללת הגנה אווירית נפרסה במקום', 'כוחות ראשונים כבר בשטח'] },
  from: { prio: 3, gap: 50, lines: ['זוהה שיגור {f}', 'מערכות הגילוי: שיגור {f} לעבר ישראל', 'שיגור {f}, ההגנה האווירית בכוננות'], sub: ['הציבור מתבקש להישמע להנחיות', 'ההתרעות יופיעו על המסך'] },
  home: { prio: 3, gap: 45, lines: ['פגיעה בבניין {at}', 'דיווח על פגיעה ישירה {at}', 'בניין נפגע {at}, צוותי הצלה בדרך'], sub: ['כוחות ההצלה פועלים במקום', 'הציבור מתבקש להתרחק מהאזור', 'הפרטים בבדיקה'] },
  save: { prio: 2, gap: 40, lines: [d => `${d.n === 1 ? 'איום אחד יורט' : count(d.n, '', 'איומים') + ' יורטו'} במטח האחרון`, d => `ההגנה האווירית: ${count(d.n, 'יירוט', 'יירוטים')} בדקות האחרונות`, d => `המטח הסתיים, ${d.n === 1 ? 'יירוט אחד דווח' : count(d.n, '', 'יירוטים') + ' דווחו'}`] },
  clean: { prio: 2, gap: 70, lines: ['המטח הסתיים ללא פגיעות ביישובים', 'כל האיומים במטח האחרון יורטו או נפלו בשטח פתוח', 'אין דיווח על פגיעות במטח האחרון'] },
  tally: { prio: 2, gap: 200, lines: [d => `מתחילת ה${d.night ? 'לילה' : 'יום'}: ${count(d.n, 'יירוט', 'יירוטים')}`, d => `סיכום ביניים: ${count(d.n, 'יירוט', 'יירוטים')} ${d.night ? 'הלילה' : 'היום'}`, d => `ההגנה האווירית מסכמת: ${count(d.n, 'יירוט', 'יירוטים')} ${d.night ? 'הלילה' : 'היום'}`] },
  wave: { prio: 2, gap: 90, lines: ['תנועת כוחות אויב זוהתה {w}', 'כוחות בכוננות: תנועה חריגה {w}', 'דיווח מהשטח: טור אויב מתקדם {w}'] },
  launcher: { prio: 2, gap: 60, lines: ['אתר שיגור הושמד {w}', 'אתר שיגור {w} יצא מכלל פעולה', 'הכוחות השמידו אתר שיגור {w}'] },
  lost: { prio: 2, gap: 80, lines: ['נגרם נזק כבד למבנה צבאי', 'מבנה צבאי יצא מכלל שימוש אחרי פגיעה'] },
  dome: { prio: 1, gap: 120, lines: ['סוללת הגנה אווירית נוספת נפרסה', 'ההגנה האווירית תוגברה בסוללה נוספת'] },
  field: { prio: 1, gap: 120, lines: ['מסלול חדש לחיל האוויר החל לפעול', 'חיל האוויר פתח מסלול נוסף'] },
  ally: { prio: 3, gap: 60, lines: ['תגבורת אמריקאית הגיעה לארץ', 'כוח שריון אמריקאי נחת והצטרף לכוחות'], sub: ['הכוח יוצב לצד המפקדה'] },
  power: { prio: 2, gap: 150, lines: ['עומס ברשת החשמל: צפויות הפסקות יזומות', 'רשת החשמל בעומס, הציבור מתבקש לחסוך'] },
  // the home front economy
  shipin: { prio: 1, gap: 45, lines: [d => `${d.ship} עגנה ${d.at}`, d => `${d.ship} פורקת מטען ${d.at}`, d => `נכנסה לנמל: ${d.ship}`] },
  ferry: { prio: 1, gap: 90, lines: ['מעבורת נוסעים עגנה {at}', 'נוסעי המעבורת ירדו לחוף {at}'] },
  fish: { prio: 1, gap: 90, lines: ['סירות הדיג חזרו לחוף עם שלל נאה', 'הדייגים מרוצים: הסירות חזרו מלאות', 'דגים טריים בשווקים אחרי יום טוב בים'] },
  sitehit: { prio: 3, gap: 25, lines: ['פגיעה {at}', 'דיווח על פגיעה {at}', '{n}: פגיעה במתקן, צוותי חירום במקום'], sub: ['צוותי חירום פועלים במקום', 'היקף הנזק בבדיקה', 'הפעילות במקום הופסקה'] },
  siteopen: { prio: 3, gap: 25, lines: [d => `${d.n} ${agree(d.n, d.k, ['חזר', 'חזרה', 'חזרו'])} לפעול`, d => `השיקום הושלם: ${d.n} ${agree(d.n, d.k, ['נפתח', 'נפתחה', 'נפתחו'])} מחדש`, d => `${d.n} ${agree(d.n, d.k, ['שב', 'שבה', 'שבו'])} לשגרה`], sub: ['העובדים חזרו למשמרת', 'הפעילות תחודש בהדרגה'] },
  sitework: { prio: 1, gap: 50, lines: [d => `חוזרים לעבודה: ${d.n} ${agree(d.n, d.k, ['פעיל', 'פעילה', 'פעילים'])} שוב`, d => `אחרי ההתרעה: ${d.n} ${agree(d.n, d.k, ['חזר', 'חזרה', 'חזרו'])} לשגרה`] },
  blocked: { prio: 3, gap: 60, lines: ['נתיב השיט {to} חסום', 'אוניות ממתינות בים: הדרך {to} חסומה', 'התנועה הימית {to} נעצרה'], sub: ['האוניות ממתינות במים פתוחים', 'חיל הים נערך לפתיחת הנתיב'] },
  siteclosed: { prio: 2, gap: 40, lines: [d => `${d.n} ${agree(d.n, d.k, ['נסגר', 'נסגרה', 'נסגרו'])} עד להודעה חדשה`, d => `הפעילות ${d.at} הופסקה`] },
  sea_attack: { prio: 3, gap: 60, lines: ['אוניית סחר הותקפה בים', 'דיווח על תקיפת אוניית סחר', 'תקיפה בנתיב השיט: אוניית סחר דיווחה על ירי'], sub: ['{text}', 'חיל הים בדרך למקום'] },
  reserve: { prio: 3, gap: 0, lines: ['גיוס מילואים נרחב יצא לדרך', 'אלפי אנשי מילואים מתייצבים ביחידות', 'צו 8: היחידות מתמלאות'], sub: ['במקומות העבודה נערכים למחסור בידיים', 'מעסיקים מתבקשים לגלות התחשבות'] },
  aid: { prio: 3, gap: 0, lines: ['חבילת סיוע אמריקאית אושרה', 'סיוע כספי אמריקאי לישראל אושר'], sub: ['התקציב הועבר לקופת המלחמה'] },
  aidm: { prio: 3, gap: 0, lines: ['חבילת סיוע אמריקאית אושרה', 'רכבת אווירית בדרך: מיירטים אמריקאיים לישראל', 'שלושה מטוסי תובלה עם מיירטים בדרך לישראל'], sub: ['שלושה מטוסי תובלה בדרך לנגב', 'המיירטים יחולקו לסוללות עם פריקתם'] },
  airlift: { prio: 2, gap: 60, lines: ['הרכבת האווירית: המטוס הראשון נחת ופורק', 'מטוסי הסיוע נוחתים בנגב, המיירטים בדרך לסוללות'] },
  prealert: { prio: 2, gap: 60, lines: ['הנחיה מקדימה: שהו בקרבת מרחב מוגן', 'התרעות צפויות בדקות הקרובות, הישארו ליד מרחב מוגן'] },
  stricter: { prio: 2, gap: 0, lines: ['הנחיה חדשה: התקהלות מותרת רק סמוך למרחב מוגן', 'הלימודים היום בזום, הגנים פתוחים רק ליד מרחב מוגן'] },
  eased: { prio: 2, gap: 0, lines: ['ההגבלות הוקלו, החנויות נפתחות בהדרגה', 'הקלה בהנחיות: חוזרים לשגרה בהדרגה'] },
  rigstop: { prio: 2, gap: 0, lines: ['אסדת הגז הושבתה כאמצעי זהירות, אספקת החשמל נמשכת'] },
  rigstart: { prio: 2, gap: 0, lines: ['אסדת הגז חזרה להפיק'] },
  raid: { prio: 2, gap: 60, lines: ['סירות תקיפה יצאו {w} לעבר נתיבי השיט', 'חיל הים בכוננות: סירות תקיפה {w}'] },
  assault: { prio: 3, gap: 0, lines: ['המודיעין: מתקפה גדולה צפויה בדקה הקרובה', 'אזהרת מודיעין: כוחות אויב מתרכזים למתקפה משני כיוונים'], sub: ['הכוחות נערכים להגנה סביב הבסיסים'] },
  act: { prio: 3, gap: 0, lines: ['{t}'], sub: ['{x}'] },
  bond: { prio: 2, gap: 0, lines: ['המדינה הנפיקה מלווה מלחמה', 'מלווה המלחמה יצא לדרך, הציבור נענה', 'האוצר מגייס כסף מהציבור במלווה מיוחד'] },
  repair: { prio: 1, gap: 30, lines: ['צוותי תיקון יצאו {to}', 'עבודות דחופות {at}', 'צוותים עובדים {at} להחזרת הפעילות'] },
};
const COLOUR = ['עומס תנועה בכביש החוף לכיוון צפון', 'התחזית: מעונן חלקית, הים נוח לשיט', 'עלייה במספר הנרשמים לקורסי עזרה ראשונה', 'כדורגל: דרבי הדרום הסתיים בתיקו 1:1', 'כדורסל: ניצחון חוץ לקבוצת הצפון, 84:79', 'להקת דולפינים נצפתה מול חופי הרצליה', 'רצפת פסיפס עתיקה נחשפה בחפירה ליד אשקלון', 'מחיר העגבניות ירד השבוע בשווקים', 'מתנדבים ארזו חבילות לחיילים בכל רחבי הארץ', 'התיאטראות: ההצגות יתקיימו באולמות מוגנים', 'נפתחה ההרשמה למרוץ ההתנדבות השנתי', 'תלמידי תיכון בנו רובוט שמחלק ארוחות', 'חוקרים פיתחו זן חיטה שעמיד ליובש', 'קו האוטובוס החדש לבאר שבע יוצא כל עשר דקות', 'הספריות העירוניות יישארו פתוחות עד מאוחר', 'הזמר המסתורי מהמקלט: הסרטון כבש את הרשת', 'טיפ לבית: בדקו שהפנס והמים במרחב המוגן במקום', 'מוזיאון המדע מציע סיורים מקוונים לילדים', 'כבאים חילצו חתול מצמרת עץ בחיפה', 'מאפיית שכונה מחלקת חלות למשפחות המילואימניקים', 'רוח ערה בערבה: רוכבי האופניים מתבקשים להיזהר', 'שיא של צוללנים בשונית באילת', 'הרכבת: תדירות מוגברת בקו החוף', 'יום התרמת דם: התורים ארוכים ומצב הרוח טוב', 'בית קפה בירושלים פתח ספריית השאלה'],
  SEASONS = [   // one season per battle
    ['עונת המסיק: בתי הבד בגליל פתוחים למבקרים', 'אלפי עגורים נחתו בעמק החולה', 'גן החיות: פילון חדש למשפחה'],
    ['מפלס הכינרת עלה בסנטימטר אחד', 'פריחה מוקדמת: הנרקיסים הקדימו השנה', 'ילדי הגן שתלו חורשה חדשה ליד מודיעין'],
    ['מכירת הדובדבנים בגולן נפתחה מוקדם מהצפוי', 'שחייני מים פתוחים חצו את הכינרת', 'חידון התנ"ך: הגמר ישודר ביום חמישי', 'הדבוראים מדווחים על יבול דבש גדול', 'שבוע הספר יתקיים השנה גם במקלטים']];

// Small news of the home front. Each comes at most once in a battle, and only while its moment is there.
// c: reserve, night, after = seconds since the last sirens, level of the restrictions, hurt = homes were hit, north = quiet in Lebanon, calm = seconds without sirens, shut = sites that stand still
const WAR = [
  [c => c.reserve, 'צו 8: אלפי משרתי מילואים בדרך ליחידות'], [c => c.reserve, 'מעסיקים נערכים: חלק גדול מהצוות במילואים'], [c => c.reserve, 'בעלי מוסכים מתקנים בחינם רכבים של משרתי מילואים'], [c => c.reserve, 'מתנדבים יצאו לקטיף: "העגבניות לא מחכות"'], [c => c.reserve || c.level > 1, 'מחסור בידיים עובדות: אתרי בנייה עומדים'],
  [c => c.far, 'שדה התעופה נסגר זמנית, הנחיתות נדחות'], [c => c.far && c.after > 30, 'טיסות חילוץ: ההרשמה לשבים מחו"ל נפתחה'], [c => c.far, 'עלייה במכירת מים, סוללות ומטענים ניידים'], [c => c.yem, 'אוניות שהיו בדרך לאילת הופנו לנמלי הים התיכון'],
  [c => c.after < 90 || c.level > 0, 'הרכבת פועלת בתדירות מצומצמת, בדקו לפני היציאה'], [c => c.night && c.after < 300, 'התחנות התת־קרקעיות פתוחות הלילה ללינה'], [c => c.port || c.level > 2, 'הנמל עובד במתכונת חירום, המזון והדלק בעדיפות ראשונה'], [c => c.level > 0, 'האוצר: כל שבוע של הגבלות עולה למשק מיליארדים'],
  [c => c.hurt, 'בתי המלון פותחים חדרים למפונים מהצפון ומהדרום'], [c => c.hurt || c.far, 'בתי חולים העבירו מחלקות לחניונים ממוגנים'], [c => c.after < 60, 'שברי יירוט אותרו בשטח פתוח. לא להתקרב, לדווח למשטרה'], [c => c.after < 90 && !c.night, 'קריסת מיירט גרמה לשרפת קוצים, הכבאים השתלטו עליה'],
  [c => c.night && c.after < 400, 'חתונה עברה לחניון תת־קרקעי, והאורחים רקדו עד הבוקר'], [c => c.after < 200, 'תינוקת נולדה בין שתי אזעקות, האם והבת בטוב'], [c => c.after < 120, 'שכנים בחדר המדרגות: ועד הבית ארגן קפה ועוגה'], [c => c.north, 'ההגבלות בצפון הוקלו, החנויות נפתחות בהדרגה'], [c => c.night && c.calm > 240, 'לילה שקט ראשון זה שבוע: בתי הקפה מלאים'],
];
const SPEED = 74, GAP = 46, KEEP = 14;   // ticker: pixels a second, space between items, headlines remembered against repeats
class Newsroom {
  constructor(root, game) {
    this.g = game; this.q = []; this.st = []; this.last = {}; this.recent = []; this.bags = {}; this.live = []; this.t = 0; this.next = 2; this.showT = 0; this.quietT = 0; this.calm = calm(); this.colour = [...COLOUR, ...SEASONS[Math.random() * SEASONS.length | 0]];
    this.el = node(`<section class="nw" aria-label="חדשות"><div class="nw-s" role="status"><span class="nw-t">${ico('warn')}<b>מבזק</b></span><button type="button"><strong></strong><span></span></button></div><div class="nw-b"><span class="nw-c">${ico('lighthouse')}<b>מגדלור</b><small>חדשות</small></span><div class="nw-r"></div><time hidden></time></div></section>`);
    const q = s => this.el.querySelector(s); this.strap = q('.nw-s'); this.line = q('.nw-s button'); this.head = q('.nw-s strong'); this.sub = q('.nw-s button span'); this.run = q('.nw-r'); this.time = q('time'); root.append(this.el);
    this.w = 0; this.ro = new ResizeObserver(e => { this.w = e[0].contentRect.width; }); this.ro.observe(this.run); this.at = new WeakMap();
    this.el.onclick = e => { const p = this.at.get(e.target.closest('button')); if (p) { game.look(p[0], p[1]); game.audio?.sfx?.('click'); } }; this.el.oncontextmenu = e => e.preventDefault();
  }
  /** picks a wording that was not used lately; null when everything was */
  word(key, lines, d) {
    let bag = this.bags[key]; if (!bag?.length) { bag = this.bags[key] = lines.map((_, i) => i); for (let i = bag.length; i > 1;) { const j = Math.random() * i-- | 0;[bag[i], bag[j]] = [bag[j], bag[i]]; } }
    for (let n = bag.length; n--;) { const i = bag.shift(), L = lines[i], t = (typeof L === 'function' ? L(d) : L.replace(/\{(\w+)\}/g, (_, k) => d[k] ?? '')).replace(/ {2,}/g, ' ').trim(); if (!this.recent.includes(t)) return t; bag.push(i); }
    return null;
  }
  say(key, d = {}, at = null, sure = false) {
    const k = D[key]; if (!k) return; if (!sure && this.t - (this.last[key] ?? -1e9) < k.gap) return; const t = this.word(key, k.lines, d); if (!t) return; this.last[key] = this.t; this.put({ t, sub: k.sub ? this.word(key + ':', k.sub, d) || '' : '', prio: k.prio, at });
  }
  put(o) {
    if (this.recent.includes(o.t)) return; this.recent.push(o.t); if (this.recent.length > KEEP) this.recent.shift(); o.born = this.t; if (o.prio >= 2) this.quietT = this.t + 14;
    if (o.prio >= 3) { this.st.push(o); if (this.st.length > 3) this.st.shift(); } this.q.push(o); this.q.sort((a, b) => b.prio - a.prio || a.born - b.born); if (this.q.length > 7) this.q.pop();
  }
  update(dt, tense) {
    const paused = dt <= 0; if (this.paused !== paused) { this.paused = paused; for (const a of this.live) paused ? a.pause() : a.play(); } if (paused) return; this.t += dt;
    if (tense) this.quietT = Math.max(this.quietT, this.t + 10);
    // breaking news strap
    if (this.showT > 0) { if ((this.showT -= dt) <= 0) { this.strap.classList.remove('in'); this.rest = .5; } } else if (!(this.rest > 0 && (this.rest -= dt) > 0)) { let o; while ((o = this.st.shift()) && this.t - o.born > 25); if (o) { this.head.textContent = o.t; this.sub.textContent = o.sub || ''; o.at ? this.at.set(this.line, o.at) : this.at.delete(this.line); this.line.disabled = !o.at; this.strap.classList.add('in'); this.showT = this.st.length ? 5.5 : 7.5; this.g.audio?.sfx?.('hover'); } }
    // ticker: every headline is its own compositor animation; layout is read once per headline
    const L = this.live[this.live.length - 1]; if (L && L.currentTime * SPEED < (L.w + GAP) * 1000) this.next = Math.max(this.next, dt + .05);   // the last one is not clear yet
    if ((this.next -= dt) <= 0) { let o; while ((o = this.q.shift()) && this.t - o.born > 80); if (!o && this.t > this.quietT) { const t = this.word('colour', this.colour, {}); if (t) { this.recent.push(t); if (this.recent.length > KEEP) this.recent.shift(); o = { t, prio: 0 }; } } if (o && this.w) this.crawl(o); else this.next = 1; }
    const E = this.g.sim.econ, h = E && isFinite(E.hour) ? Math.floor(E.hour * 6) * 10 : -1; if (this._h !== h) { this._h = h; this.time.hidden = h < 0; if (h >= 0) this.time.textContent = `${String(h / 60 % 24 | 0).padStart(2, '0')}:${String(h % 60).padStart(2, '0')}`; }
  }
  crawl(o) {
    const b = node(`<button type="button" class="p${o.prio}" ${o.at ? '' : 'disabled'}><i></i>${esc(o.t)}</button>`); if (o.at) this.at.set(b, o.at);
    if (this.calm) { this.run.replaceChildren(b); b.classList.add('still'); this.next = 7; return; }
    this.run.append(b); const w = b.offsetWidth, a = b.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${this.w + w}px,0,0)` }], { duration: (this.w + w) / SPEED * 1000, easing: 'linear' }); a.w = w; this.live.push(a); this.next = (w + GAP) / SPEED;
    a.onfinish = a.oncancel = () => { b.remove(); this.live = this.live.filter(x => x !== a); };
  }
  show(on) { if (this.el.hidden === !on) return; this.el.hidden = !on; if (!on) { for (const a of [...this.live]) a.cancel(); this.q.length = this.st.length = 0; this.showT = 0; this.strap.classList.remove('in'); } else this.next = 1; }
  dispose() { for (const a of [...this.live]) a.cancel(); this.ro.disconnect(); this.el.remove(); }
}

// ---------------- the public part ----------------
const GOAL = { erocket: 'מערכי הרקטות', tunnel: 'פירי המנהרות', ehq: 'מפקדות האויב', eworkshop: 'סדנאות השריון', edrone: 'אתרי הכטב"מים', eballistic: 'המשגרים הבליסטיים', ebunker: 'המתקנים התת־קרקעיים' };
const FROM_N = { irq: 'מעיראק', yem: 'מתימן', irn: 'מאיראן' }, LAUNCHERS = ['erocket', 'edrone', 'eballistic'];
export function createNews(root, game) {
  const sim = game.sim, P = placesOf(sim.m), panel = new AlertPanel(root, game, P), desk = new Newsroom(root, game), old = new Map(); let acc = 0, slow = 0, was = null, inter = sim.stats?.inter || 0, leak = sim.stats?.leaked || 0, busy = false, tally = 0, list = [], fake = null, warT = 40, sirens = 0, farT = -1e9, farF = ''; const war = [...WAR];
  const place = e => { const p = near(P, e.x, e.z, game.S > 240 ? 62 : 40); return p ? pre('ב', p.n) : 'בשטח פתוח'; }, xz = e => e && isFinite(e.x) ? [e.x, e.z] : null, night = () => { const h = sim.econ?.hour; return h === undefined ? sim.m.time === 'night' : h < 6 || h >= 19; };
  const where = f => f === 'cells' ? 'ביהודה ושומרון' : FRONT[f] ? 'בגזרת ' + FRONT[f] : 'בזירה', siteAt = s => sim.econ?.sites?.find(q => q.n === s || q.e === s) || null;
  const site = (s, st) => { if (!s?.n) return; const d = { n: s.n, k: s.k, at: pre('ב', s.n), to: pre('ל', s.n) }, at = xz(s.e || s), prev = seen.get(s.n); seen.set(s.n, st); if (st === 'hit') desk.say('sitehit', d, at); else if (st === 'blocked') desk.say('blocked', d, at); else if (st === 'closed') desk.say('siteclosed', d, at); else if (st === 'open') { if (prev === 'shelter') desk.say('sitework', d, at); else if (prev && prev !== 'open') desk.say('siteopen', d, at); } }, seen = new Map();
  const on = {
    outpost: o => desk.say('base', { b: near((sim.m.geo?.bases || []).map(b => ({ n: b[0], x: b[1], z: b[2] })), o.x, o.z, 30)?.n || String(o.n || 'בסיס חדש').replace(/ הצטרף.*/, '') }, xz(o)),
    prealert: f => { farT = sim.t; farF = f; desk.say('prealert'); },
    from: f => FROM_N[f] && desk.say('from', { f: FROM_N[f] }),
    wave: (n, size, f) => desk.say('wave', { w: where(f) }),
    raid: r => desk.say('raid', { w: where(r.f) }, xz(r)), assault: () => desk.say('assault'), act: (a, F) => desk.say('act', { t: a.title, x: a.text }, xz(F[0])),
    die: e => { if (!e?.isB) return; if (e.def.civ && !e.def.econ && !e.def.trade) desk.say('home', { at: place(e) }, xz(e)); else if (LAUNCHERS.includes(e.k)) desk.say('launcher', { w: where(e.front) }, xz(e)); else if (e.team === 0 && !e.def.econ) desk.say('lost', {}, xz(e)); },
    built: e => { if (e.def.ad) desk.say('dome', {}, xz(e)); else if (e.k === 'airbase') desk.say('field', {}, xz(e)); },
    power: k => k === 'abrams' && desk.say('ally', {}, xz(sim.hq)),
    trade: (s, amt) => { if (s?.k === 'tfishing') return desk.say('fish', {}, xz(s)); const to = sim.econ?.ships?.find(q => q.e === s)?.to; if (s?.k === 'tferry') return desk.say('ferry', { at: to ? pre('ב', to) : 'בנמל' }, xz(s)); if (s) desk.say('shipin', { ship: s.def?.n || 'אוניית סחר', at: to ? pre('ב', to) : 'בנמל' }, xz(s)); },
    site,
    // facts with their own text from the sim: known keys get the newsroom's wordings, anything else is read out as written
    news: o => { if (!o) return; const s = o.site && siteAt(o.site), at = xz(o); if (D[o.key]) return desk.say(o.key, { text: o.text || '', at: o.site ? pre('ב', o.site) : 'בשטח', to: o.site ? pre('ל', o.site) : 'לשטח' }, at); if (s && seen.has(s.n) && desk.recent.some(t => t.includes(s.n))) return; const t = o.title || o.text; if (t) desk.put({ t, sub: o.title ? o.text : '', prio: o.prio || 1, at }); },
  };
  const watch = () => {   // once a second: goals, end of a barrage, power
    if (list.length) sirens = sim.t; const E = sim.econ; if (E && !list.length && (warT -= 1) <= 0 && desk.q.length < 2) {
      const c = { reserve: E.reserveT > sim.t, night: night(), after: sirens ? sim.t - sirens : 1e9, calm: sim.t - sirens, level: E.level, hurt: sim.town < .97, north: !sim.ents.some(e => e.front === 'leb' && e.isB && !e.dead), far: sim.t - farT < 260, yem: farF === 'yem' && sim.t - farT < 260, port: E.sites.some(q => q.k === 'cport' && q.state !== 'open') };
      const L = war.filter(w => w[0](c)), w = L[Math.random() * L.length | 0]; if (w) { war.splice(war.indexOf(w), 1); warT = 34; desk.put({ t: w[1], sub: '', prio: 1, at: null }); } else warT = 6;
    }
    const G = sim.gs || [], g = sim.m.goals || []; if (was) G.forEach((q, i) => { if (q.ok && !was[i] && !q.keep) { const f = g[i]?.t === 'front' && g[i].f; if (f === 'cells') desk.say('cells'); else if (f) desk.say('front', { f: FRONT[f] || '' }); else if (GOAL[g[i]?.k]) desk.say('goal', { n: GOAL[g[i].k] }); } }); if (G.length) was = G.map(q => q.ok || q.keep);
    const S = sim.stats || {}; if (busy && !list.length) { const n = S.inter - inter; if (n > 0) desk.say('save', { n }); if (n > 0 && S.leaked === leak) desk.say('clean'); busy = false; } if (list.length && !busy) { busy = true; inter = S.inter; leak = S.leaked; }
    if (!list.length && S.inter >= tally + 25) { tally = S.inter; desk.say('tally', { n: S.inter, night: night() }); } if (sim.lowPower) desk.say('power');
  };
  return {
    event(n, ...a) { if (game.cfg?.news === false) return; on[n]?.(...a); },
    update(dt) {
      if ((acc += dt) < .1 && dt > 0) return; const d = dt > 0 ? acc : 0; acc = 0; if (d > 0) { list = fake || sim.alerts || trackThreats(sim, P, old); panel.update(list, d, sim.pre); if ((slow += d) >= 1) { slow = 0; watch(); } }
      const show = game.cfg?.news !== false; desk.show(show); if (show) desk.update(d, list.length > 0);
    },
    /** screen rectangle of the open alert panel [x0, y0, x1, y1], without touching layout */
    box() { const z = game.uiZ || 1; return panel.on || panel.end ? [innerWidth - 312 * z, panel.top * z, innerWidth, z * panel.top + z * Math.min(panel.room(), HEAD + FOOT + (panel.level >= 2 ? 4 * ROW : list.length * ROW + 2 * GROUP))] : null; },
    /** for design pages and tests */
    test: { say: (...a) => desk.say(...a), put: o => desk.put(o), alerts: l => { fake = l; }, desk, panel, keys: Object.keys(D), D, COLOUR },
    dispose() { panel.dispose(); desk.dispose(); },
  };
}
