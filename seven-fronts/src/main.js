import * as THREE from 'three';
import { Governor } from './governor.js';
import credits from '../public/CREDITS.txt';
import { FRONTS } from './tactics.js';
import { SAVE, pack, unpack, quiet, drawer } from './save.js';
import { MISSIONS, UNITS, BLDS, POWERS, UPGRADES, DIFF, RANK_NAMES, FROM } from './data.js';
import { Sim } from './sim.js'; import { running } from './engines.js'; import { View, renderIcons } from './view.js'; import { createWorld } from './world.js'; import { loadAssets } from './assets.js'; import { createFx } from './fx.js'; import { createGlobe } from './globe.js'; import * as audio from './audio.js'; import { Hud, $, el, kindOf, kindName, sideOf } from './ui.js'; import { createNews, ico, SHELTER } from './news.js'; import { archive } from './archive.js'; import { photoSet } from './ui-set.js'; import { drawMarks, repairs, noPower, hitBox } from './ui-marks.js'; import { opMarks, opOverlay, opRows, opHelp, opTips } from './op-ui.js'; import { PACK } from './op.js'; import { Speakers } from './speakers.js'; import { createCues } from './cues.js'; import { film, attract } from './film.js'; import { Cine } from './cine.js';
let createLife = null; try { ({ createLife } = require('./life.js')); } catch {}   // optional part

const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem('sf-' + k) || '{}') }; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sf-' + k, JSON.stringify(v)); } catch {} } };
const cfg = store.get('cfg', { q: 'ultra', master: .8, sfx: .8, music: .55, siren: .4, scroll: 1, edge: true, shake: true, voice: true, flip: false, news: true, speakers: true, speech: .9, alertA: .92, alertSmall: false, cine: 'full' }), prog = store.get('prog', { stars: {}, diff: 'normal' });
const canvas = $('#gl'), ov = $('#ov'), octx = ov.getContext('2d'), ui = $('#ui'), globeEl = $('#globe');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let icons = null, globe = null, game = null, screen = 'boot', W = 0, H = 0, free = false;
cfg.auto ??= true; const gov = new Governor();
// The first time a graphics chip is seen, start on the quality it can carry. The player's own later choice stays.
if (!window.__dev) {
  let chip = ''; try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); chip = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch { /* unknown chip */ }
  if (cfg.v !== 98) { cfg.v = 98; cfg.q = 'ultra'; store.set('cfg', cfg); }      // since 0.9.8 everyone starts on the best picture; the governor takes back what a chip cannot carry
  if (cfg.chip !== chip) { cfg.chip = chip; if (/swiftshader|llvmpipe|basic render/i.test(chip)) cfg.q = 'low'; store.set('cfg', cfg); }
}
const Q = { low: .75, med: 1, high: 1.25, ultra: 2 };
// on tall screens (1440p, 4K without system scaling) the whole interface grows, in quarter steps, so that it stays readable
let Z = 1;
function resize() { W = innerWidth; H = innerHeight; Z = Math.max(1, Math.min(2, Math.round(H / 1080 * 4) / 4)); ui.style.zoom = Z; ui.style.setProperty('--z', Z); for (const [n, on] of [['wide', W / Z >= 1560], ['low', H / Z <= 820], ['narrow', W / Z < 1400]]) ui.classList.toggle(n, on); const fine = cfg.q === 'ultra' ? Math.max(devicePixelRatio, 1.25) : devicePixelRatio, full = Math.min(fine, Math.max(1, Q[cfg.q])); gov.over = full / Math.min(full, devicePixelRatio); renderer.setPixelRatio(full); renderer.setSize(W, H, false); const r = Math.min(devicePixelRatio, 2); ov.width = W * r; ov.height = H * r; octx.setTransform(r, 0, 0, r, 0, 0); globe?.resize(W, H); if (game) { game.cam.aspect = W / H; game.cam.updateProjectionMatrix(); game.world.ease(Math.min(1, Q[cfg.q] / full) * (cfg.auto !== false ? gov.scale : 1), cfg.auto !== false ? gov.lean : 0); game.world.resize(W, H); } }
addEventListener('resize', resize);
let duck = false, hush = 1;      // somebody speaks: everything else steps back; a film inside the battle turns the whole sound down
const vol = () => { const k = duck ? .45 : 1; audio.setVolumes({ master: cfg.master * hush, sfx: cfg.sfx * k, music: cfg.music * k * .8, siren: cfg.siren * k }); const S = game?.spk; if (S) { S.volume = cfg.master * cfg.speech; S.muted = !cfg.speech; S.enabled = cfg.speakers; } };
let heVoice = null; const findVoice = () => { heVoice = window.speechSynthesis?.getVoices().find(v => v.lang?.startsWith('he')) || null; }; findVoice(); window.speechSynthesis?.addEventListener?.('voiceschanged', findVoice);
let spoke = 0; function say(t) { if (!cfg.voice || !heVoice || performance.now() - spoke < 2500) return; spoke = performance.now(); const u = new SpeechSynthesisUtterance(t); u.voice = heVoice; u.lang = 'he-IL'; u.rate = 1.12; u.volume = cfg.master * cfg.sfx; speechSynthesis.speak(u); }

// ---------------- menus ----------------
const opened = m => free || m.grand || m.n === 1 || !!prog.stars[MISSIONS[m.n - 2].id];
const missionList = () => MISSIONS.map(m => ({ ...m, state: prog.stars[m.id] ? 'done' : opened(m) ? 'open' : 'locked', stars: prog.stars[m.id] || 0 }));
let picked = 'isr';
function title() {
  if (!game) resize();
  screen = 'title'; globeEl.hidden = false; globe.setActive(false); globe.setMissions(missionList()); audio.music('menu'); audio.ambient(null); audio.siren(false);
  ui.innerHTML = `<div class="side home"><i class="crest"></i><h1>שבע חזיתות</h1><p class="tag">אסטרטגיה בזמן אמת. ארץ ישראל, שבע חזיתות.</p><button class="btn hot" data-a="cont" hidden></button><button class="btn hot" data-a="camp">מערכה</button><button class="btn" data-a="free">קרב חופשי</button><button class="btn sub" data-a="help">איך משחקים</button><button class="btn sub" data-a="set">הגדרות</button>${HAS_FILM ? '<div class="two"><button class="btn sub" data-a="film">סרט הפתיחה</button><button class="btn sub" data-a="arc">ארכיון</button></div>' : ''}<button class="btn sub" data-a="cred">קרדיטים</button>${window.desktop ? '<button class="btn sub" data-a="quit">יציאה</button>' : ''}<div class="grow"></div><p class="tag">משחק בדיוני. האירועים, הכוחות והתוצאות אינם תיאור של מציאות.</p></div><div class="upd" hidden></div>`;
  ui.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; audio.initAudio(); audio.sfx('click'); if (a === 'camp' || a === 'free') { free = a === 'free'; picked = free ? picked : (!prog.stars.isr ? 'isr' : (MISSIONS.find(m => opened(m) && !prog.stars[m.id]) || MISSIONS[0]).id); campaign(); } if (a === 'help') help(); if (a === 'set') settings(); if (a === 'film') opening(true); if (a === 'arc') archive(ui, { volume: cfg.master, click: () => audio.sfx('click'), onOpen: () => audio.music(null), onEnd: () => { if (screen === 'title') audio.music('menu'); } }); if (a === 'cred') dialog(`<h2>קרדיטים</h2><pre class="cred" dir="auto">${credits.replace(/[&<]/g, c => c === '&' ? '&amp;' : '&lt;')}</pre><button class="btn" data-x="ok">סגור</button>`); if (a === 'quit') window.desktop.quit(); if (a === 'cont') savedBattle().then(q => { if (q) start(q.id, q); else title(); }); if (a === 'upd') update(); if (a === 'look') lookForUpdate(); };
  savedBattle().then(q => { const b = ui.querySelector('[data-a=cont]'); if (!q || !b) return; b.textContent = `המשך קרב: ${MISSIONS.find(m => m.id === q.id).name}, דקה ${Math.max(1, q.t / 60 | 0)}`; b.hidden = false; ui.querySelector('[data-a=camp]')?.classList.remove('hot'); });
  if (window.desktop?.checkUpdate) { window.desktop.version().then(v => { upd.v = v; showUpdate(); }); lookForUpdate(); }
}
// a newer version of the installed game: a notice in the title menu, fetched only when the player asks
const upd = { u: null, st: '', k: 0, v: '', look: '' };
/** Asks on every visit to the title menu, every five minutes while it is open, and when the player asks. */
function lookForUpdate() {
  if (upd.st === 'load' || upd.st === 'done' || upd.look === 'now') return; upd.look = 'now'; showUpdate(); clearTimeout(upd.timer);
  window.desktop.checkUpdate().catch(() => ({ failed: true })).then(u => { upd.look = u?.failed ? 'failed' : 'ok'; if (!u?.failed) upd.u = u; showUpdate(); upd.timer = setTimeout(() => { if (screen === 'title') lookForUpdate(); }, 3e5); });
}
function showUpdate() {
  const box = ui.querySelector('.upd'); if (!box) return; const { u, st } = upd; box.hidden = !window.desktop?.checkUpdate; box.classList.toggle('calm', !u);
  const P = (c, t) => { const p = document.createElement('p'); p.className = c; p.textContent = t; return p; }, B = t => { const b = el('<button class="btn hot" data-a="upd"></button>'); b.textContent = t; return b; };
  if (!u) { const b = el('<button class="btn sub" data-a="look"></button>'); b.textContent = upd.look === 'now' ? 'בודק...' : 'בדוק עדכונים'; b.disabled = upd.look === 'now'; box.replaceChildren(P('note', `גרסה ${upd.v}. ` + (upd.look === 'failed' ? 'אין חיבור לשרת העדכונים.' : upd.look === 'ok' ? 'זו הגרסה החדשה ביותר.' : '')), b); return; }
  box.replaceChildren(P('new', `גרסה ${u.version} מוכנה`)); for (const n of u.notes) box.append(P('note', n));
  if (st === 'load') { const b = el('<div class="bar" role="progressbar"><i></i></div>'); b.firstChild.style.width = upd.k * 100 + '%'; box.append(b, P('note', `מוריד: ${Math.round(upd.k * 100)}% מתוך ${Math.round(u.size / 1e6)} מ"ב. אפשר לשחק בינתיים.`)); }
  else if (st === 'done') box.append(B('הפעל את הגרסה החדשה'));
  else { if (st === 'bad') box.append(P('note', 'ההורדה נקטעה. בדוק את החיבור לאינטרנט ונסה שוב.')); box.append(B(u.full ? 'פתח את דף ההורדה' : 'עדכן עכשיו')); }
}
function update() {
  if (upd.st === 'done') return window.desktop.restart(); if (upd.u?.full) return window.desktop.download(); if (upd.st === 'load') return;
  upd.st = 'load'; upd.k = 0; showUpdate();
  window.desktop.fetchUpdate(k => { upd.k = k; const i = ui.querySelector('.upd .bar i'); if (i) showUpdate(); }).then(ok => { upd.st = ok ? 'done' : 'bad'; showUpdate(); });
}
function campaign() {
  screen = 'camp'; globe.setMissions(missionList()); globe.setActive(true); globe.select(picked); const m = MISSIONS.find(x => x.id === picked), ok = opened(m);
  ui.innerHTML = `<div class="side"><h2>${m.name}</h2><p class="tag">${m.place} · <span class="foe">מול ${m.foe}</span></p><p>${m.brief}</p>${m.grand || m.op || m.survive || !FRONTS[m.pal] ? '' : `<p class="how"><b>איך הם נלחמים: ${FRONTS[m.pal].n}.</b> ${FRONTS[m.pal].t}</p>`}<ul>${m.goals.map(g => `<li>${g.n}</li>`).join('')}</ul><div class="seg">${Object.entries(DIFF).map(([k, d]) => `<button data-d="${k}" class="${prog.diff === k ? 'on' : ''}">${d.n}</button>`).join('')}</div><button class="btn hot" data-a="go" ${ok ? '' : 'disabled'}>${ok ? 'צא לקרב' : 'נעול: נצח קודם בזירה הקודמת'}</button><div class="grow"></div><div class="mini">${[...MISSIONS].sort((a, b) => !!b.grand - !!a.grand).map(x => `<button data-m="${x.id}" class="${x.id === picked ? 'on' : ''}" ${opened(x) ? '' : 'disabled'}>${x.grand ? '' : x.n + '. '}${x.name}<i>${prog.stars[x.id] ? '★'.repeat(prog.stars[x.id]) : x.n === 1 && !x.grand && !Object.keys(prog.stars).length ? 'מומלץ להתחלה' : ''}</i></button>`).join('')}<button data-a="back">חזרה</button></div></div>`;
  ui.onclick = e => { const b = e.target.closest('button'); if (!b) return; audio.sfx('click'); if (b.dataset.m) { picked = b.dataset.m; campaign(); } if (b.dataset.d) { prog.diff = b.dataset.d; store.set('prog', prog); campaign(); } if (b.dataset.a === 'back') title(); if (b.dataset.a === 'go') start(picked); };
}
function dialog(h, on) { const v = el(`<div class="veil"><div class="dlg"><div>${h}</div></div></div>`); v.onclick = e => { const a = e.target.closest('[data-x]')?.dataset.x; if (a) { audio.sfx('click'); on?.(a, v); if (a !== 'stay') v.remove(); } }; ui.append(v); return v; }
function settings() {
  const pc = v => Math.round(v * 100) + '%', r = (k, n) => `<label>${n}<span class="rg"><output>${pc(cfg[k])}</output><input type="range" min="0" max="1" step=".05" data-k="${k}" value="${cfg[k]}"></span></label>`, c = (k, n) => `<label>${n}<input type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}></label>`;
  const v = dialog(`<h2>הגדרות</h2><label>איכות גרפיקה</label><div class="seg">${[['low', 'נמוכה'], ['med', 'בינונית'], ['high', 'גבוהה'], ['ultra', 'אולטרה']].map(([k, n]) => `<button data-q="${k}" class="${cfg.q === k ? 'on' : ''}">${n}</button>`).join('')}</div>${r('master', 'עוצמה כללית')}${r('sfx', 'אפקטים')}${r('music', 'מוזיקה')}${r('siren', 'אזעקות')}${r('speech', 'דוברים')}<label>מהירות גלילה<input type="range" min=".4" max="2" step=".1" data-k="scroll" value="${cfg.scroll}"></label><label>סרטוני מבצע</label><div class="seg">${[['full', 'מלא'], ['short', 'קצר'], ['off', 'כבוי']].map(([k, n]) => `<button data-cine="${k}" class="${cfg.cine === k ? 'on' : ''}">${n}</button>`).join('')}</div><label>אטימות לוח ההתרעות<input type="range" min=".4" max="1" step=".05" data-k="alertA" value="${cfg.alertA}"></label><div class="two">${c('flip', 'מפה בצד ימין')}${c('news', 'חדשות על המסך')}${c('speakers', 'סרטוני דוברים')}${c('alertSmall', 'לוח התרעות מוקטן')}${c('auto', 'התאמת רזולוציה אוטומטית')}${c('fps', 'הצג תמונות לשנייה')}${c('edge', 'גלילה בקצה המסך')}${c('shake', 'רעידת מצלמה')}${c('voice', 'הודעות בקול (דורש קול עברי)')}</div><button class="btn" data-x="ok">סגור</button>`);
  v.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; cfg[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; { const o = e.target.parentNode.querySelector('output'); if (o) o.textContent = pc(cfg[k]); } vol(); store.set('cfg', cfg); if (k === 'auto') resize(); });
  v.addEventListener('click', e => { const f = e.target.dataset.cine; if (f) { cfg.cine = f; store.set('cfg', cfg); v.querySelectorAll('[data-cine]').forEach(b => b.classList.toggle('on', b.dataset.cine === f)); return; } const q = e.target.dataset.q; if (!q) return; cfg.q = q; store.set('cfg', cfg); v.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === q)); resize(); if (game) game.hud.msg('איכות הצללים והאפקטים תתעדכן בקרב הבא'); });
}
function help() { dialog(`<h2>איך משחקים</h2><table>${[['בחירה', 'לחיצה שמאלית, או גרירה לבחירת קבוצה'], ['כל היחידות מאותו סוג', 'לחיצה כפולה'], ['תנועה, תקיפה, איסוף', 'לחיצה ימנית'], ['תקיפה בתנועה', '<kbd>Q</kbd> או <kbd>Ctrl</kbd> + לחיצה ימנית'], ['דריסה', 'פקודת תנועה לרכב דרך חי"ר אויב. כוחותינו והאזרחים לא נדרסים'], ['מעבר גבול', 'רק בשערים. הכוחות מוצאים את השער הקרוב לבד'], ['רצף פקודות', '<kbd>Shift</kbd> + לחיצה ימנית'], ['הזזת המפה', 'חצים, או קצה המסך'], ['סיבוב וזום', 'גרירה בלחצן האמצעי, וגלגלת'], ['קבוצות', '<kbd>Ctrl</kbd> + <kbd dir="ltr">1–9</kbd> לשמירה, <kbd dir="ltr">1–9</kbd> לבחירה'], ['תפריט בנייה', '<kbd>B</kbd>'], ['מעבר בין הבסיסים', '<kbd>V</kbd> או <kbd>Home</kbd>, שוב ושוב'], ['כל הצבא', '<kbd>F2</kbd>'], ['קפיצה להתרעה האחרונה', '<kbd>רווח</kbd>'], ['המשק', '<kbd>M</kbd>, או לחיצה על התקציב'], ['השהיה', '<kbd>P</kbd> או <kbd>Esc</kbd>'], ['מסך מלא', '<kbd>F11</kbd>']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table><p>כסף מגיע ממשאיות האספקה. שמור על חשמל חיובי, הצב כיפת ברזל ליד היישובים, ואל תשלח ארטילריה בלי ליווי.</p>${opHelp}<button class="btn" data-x="ok">הבנתי</button>`); }

/** An optional part of the battle (news, civil life): if it is missing or fails, it is switched off and the game goes on. */
function part(name, make) {
  let o = null; const run = (k, a) => { if (!o) return; try { return o[k]?.(...a); } catch (e) { console.error(name, e); const d = o; o = null; try { d.dispose?.(); } catch {} } };
  try { o = make() || null; } catch (e) { console.error(name, e); }
  return { event: (...a) => run('event', a), update: (...a) => run('update', a), box: () => run('box', []), dispose: () => run('dispose', []), get it() { return o; } };
}

// ---------------- the battle ----------------
const TIPS = ['כיפת ברזל לא מבזבזת מיירטים על רקטות שייפלו בשטח פתוח.', 'רכב לוחמה אלקטרונית ליד הבסיס מפיל כטב"מים בלי לירות.', 'ה-F-35 חומק מסוללות נ"מ. שלח אותו ראשון כדי להשמיד אותן.', 'המרכבה מיירטת טיל נ"ט אחד בכל כמה שניות. מטח גדול יחדור.', 'מתקפת סייבר משתקת גם משגרים, רגע לפני שהם יורים.', 'חץ 3 מיירט רק טילים בליסטיים. לרקטות צריך כיפת ברזל.'];
// the battle that was left in the middle: kept on this computer, offered in the title menu, gone when it is decided
const savedBattle = () => drawer.get('last').then(q => q && q.f === SAVE && q.v === VERSION && MISSIONS.some(m => m.id === q.id) ? q : null).catch(() => null);
function start(id, saved) {
  const m = MISSIONS.find(x => x.id === id); screen = 'load'; globe.setActive(false); ui.onclick = null;
  ui.innerHTML = `<div class="load"><i class="crest"></i><h1>${m.name}</h1><p>${m.brief}</p><p class="hot">${(m.op ? opTips : TIPS)[Math.random() * (m.op ? opTips : TIPS).length | 0]}</p></div>`;
  setTimeout(async () => { try { globe.free(); await loadAssets(renderer, cfg.q); game = new Game(m, saved ? saved.diff : prog.diff, saved); await game.view.ready?.(9000); gov.reset(); resize(); globeEl.hidden = true; screen = 'game'; } catch (e) { console.error(e); game = null; title(); dialog(`<h2>משהו השתבש</h2><p>הזירה לא נטענה. נסה להוריד את איכות הגרפיקה בהגדרות.</p><button class="btn" data-x="ok">סגור</button>`); } }, 60);
}
const CUR = (c, p) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='${p}' stroke='#000' stroke-width='5'/><path d='${p}' stroke='${c}' stroke-width='2.4'/></svg>`)}")`;
const CURS = { n: `${CUR('#f1ead2', 'M5 4l19 9-8 3-3 8z')} 5 4,default`, atk: `${CUR('#ff5a45', 'M16 3v8M16 21v8M3 16h8M21 16h8M16 9a7 7 0 100 14 7 7 0 000-14')} 16 16,crosshair`, tgt: `${CUR('#ff7a2f', 'M4 10V4h6M22 4h6v6M28 22v6h-6M10 28H4v-6M16 13v6M13 16h6')} 16 16,crosshair`, sel: `${CUR('#8fcf7a', 'M4 10V4h6M22 4h6v6M28 22v6h-6M10 28H4v-6')} 16 16,pointer`, cap: `${CUR('#ffd77a', 'M7 29V4M7 5c5-3 9 3 17 0v11c-8 3-12-3-17 0M15 24h13M23 19l5 5-5 5')} 7 29,pointer` };

const NEAR = 20;                       // closest the camera comes; there it looks along the ground to the horizon
class Game {
  constructor(m, diff, saved) {
    this.audio = audio; this.cfg = cfg; this.renderer = renderer; this.world = createWorld(renderer, m, cfg.q); this.world.hourOf = () => this.sim?.econ?.hour ?? 11; this.fx = createFx(this.world.scene, this.world, cfg.q); this.cam = new THREE.PerspectiveCamera(38, W / H, 1, 2400);
    this.view = null; this.sel = []; this.groups = {}; this.mode = null; this.speed = 1; this.paused = false; this.pings = []; this.keys = {}; this.mouse = { x: W / 2, y: H / 2, in: true }; this.drag = null; this.hover = null; this.tut = ''; this.tt = 0; this.t = 0;
    this.S = m.size || 240; this.big = this.S / 240;   // map size in world units, and how many times larger than a classic theatre
    this.f = new THREE.Vector3(m.player[0], 0, m.player[1]); this.goal = { x: m.player[0], z: m.player[1], d: m.op ? 60 : 46, yaw: Math.PI / 4 }; if (m.op?.look) [this.goal.x, this.goal.z] = m.op.look; this.c = { ...this.goal, d: 66 };
    this.sim = new Sim({ mission: m, diff, world: this.world, fx: this.fx, snd: (n, x, z, g, o) => audio.sfx(n, x, z, g, o), on: (n, ...a) => this.event(n, ...a), seed: this.seed = saved ? saved.seed : Date.now() % 9973 }); this.diff = diff; this.savedAt = 0;
    if (saved) { unpack(this.sim, saved.data); for (const e of this.sim.ents) if (e.isB && !e.dead) this.world.clearDecor?.(e.x, e.z, e.def.r + 2.5, e); Object.assign(this.goal, saved.look); Object.assign(this.c, this.goal); this.savedAt = this.sim.t; this.speed = 1; } this.S = this.sim.size || this.S; this.big = this.S / 240;
    this.view = new View(this.sim, this.world, this.fx); this.hud = new Hud(ui, this, icons); this.world.setFog(this.sim.vis); this.world.resize(W, H); this.bind();
    this.news = part('news', () => createNews(ui, this)); this.cues = part('cues', () => createCues(this, this.spk = new Speakers(ui, { volume: cfg.master * cfg.speech, muted: !cfg.speech, enabled: cfg.speakers, onDuck: on => { duck = on; vol(); }, onMute: q => { cfg.speech = q ? 0 : .9; store.set('cfg', cfg); } }))); this.life = part('life', () => createLife?.(this.world.scene, this.world, this.sim, cfg.q)); this.cine = new Cine(this, { ui, ov, hush: k => { hush = k; vol(); } });
    audio.music('game'); audio.ambient(m.weather === 'rain' ? 'rain' : m.time === 'night' ? 'night' : m.sea && m.id === 'yem' ? 'sea' : m.biome.includes('desert') || m.biome === 'redsand' ? 'desert' : 'day'); this.hud.msg('ברוך הבא, מפקד', 'good'); this.steps = this.tutorial(); if (window.__dev) window.__g = this;
  }
  tutorial() { const s = this.sim; if (s.op) return []; const army = () => s.ents.filter(u => u.team === 0 && !u.isB && !u.dead && u.def.w && u.kind !== 'ship').length, L = [['בנה תחנת כוח', () => s.has('power')], ['בנה מרכז לוגיסטי, כדי שיגיע תקציב', () => s.has('supply')], ...(s.m.towns.length ? [['הצב כיפת ברזל בין הבסיס ליישובים', () => s.has('irondome')]] : []), ['בנה מחנה חי"ר ומפעל רק"מ', () => s.has('barracks') && s.has('factory')], ...(s.m.survive ? [['בנה קלע דוד וחץ נגד טילים בליסטיים', () => s.has('sling') && s.has('arrow')]] : [['אסוף כוח של עשרה כלים', () => army() > 9 || s.stats.kills > 14], ['הכוח מוכן. צא לתקוף את בסיסי האויב', () => s.stats.kills > 14]])]; return L; }
  event(n, a, b, c, d) {
    this.cues?.event(n, a, b, c); this.news?.event(n, a, b, c, d);
    const h = this.hud; if (n === 'die') { if (a.k === 'hq' && a.team === 0 && h) h.msg('המפקדה נפלה. אין דחפורים חדשים, שמור על הקיימים', 'bad'); this.view?.die(a); this.cine?.died(a, b); this.sel = this.sel.filter(e => e !== a); return; } if (n === 'gone' || n === 'sold') { this.sel = this.sel.filter(e => e !== a); return; } if (n === 'fog') { this.world.setFog(this.sim.vis); return; } if (!h) return;
    if (n === 'econhit' && a) (this.blows ||= []).push({ x: a.x, z: a.z, t: this.t, v: Math.round(a.amount ?? a.perMin ?? 0), n: a.n });
    if (n === 'opgain') h.msg(a === 1 ? 'נקודת מבצע אחת נוספה' : `${a} נקודות מבצע נוספו`, 'good'); if (n === 'msg') { h.msg(a, b); if (c) this.ping(c.x, c.z); if (b === 'bad') audio.sfx('alert'); } if (n === 'hit' && !a.def.civ) { this.ping(a.x, a.z, a); if (!(this.hitAt > this.sim.t)) { this.hitAt = this.sim.t + 14; h.msg(a.isB ? 'הבסיס מותקף' : 'הכוחות מותקפים', 'bad'); audio.sfx('alert'); say(a.isB ? 'הבסיס מותקף' : 'הכוחות מותקפים'); } }
    if (n === 'built') { h.msg(a.def.n + ': הבנייה הושלמה', 'good'); say('הבנייה הושלמה'); } if (n === 'ready') h.msg('הושלם הייצור: ' + a.def.n, 'good'); if (n === 'outpost') { h.msg(a.n, 'good'); say(a.n); this.alert = [a.x, a.z]; } if (n === 'from') h.msg(FROM[a], 'bad'); if (n === 'prealert') { h.msg('הנחיה מקדימה: התרעות צפויות בדקות הקרובות', 'bad'); audio.sfx('alert'); say('בדקות הקרובות צפויות התרעות. שהו בקרבת מרחב מוגן'); } if (n === 'site' && b === 'open' && a.was) h.msg(a.n + ': חזרה לפעילות', 'good'); if (n === 'wave') { const t = (d.big ? 'מתקפה גדולה' : 'גל תקיפה') + ' ' + this.from(c, d); h.msg(t, 'bad'); say(d.big ? 'מתקפה גדולה מתקרבת' : 'גל תקיפה מתקרב'); this.ping(d.x, d.z); this.ping(d.to.x, d.to.z); }
    if (n === 'seawarn') { h.msg(`${a.name} ${this.from(a.f, a.from)} בדרך אל ${a.tn}. עוד ${a.eta} שניות`, 'bad', [a.x, a.z]); say('תקיפה בים'); this.ping(a.from.x, a.from.z); this.ping(a.x, a.z); audio.sfx('alert'); } if (n === 'seago') { h.msg(`התקיפה בים החלה: ${a.tn}`, 'bad', [a.x, a.z]); this.ping(a.x, a.z); }
    if (n === 'raid') { h.msg('פיר מנהרה נפתח ליד ' + b.def.n + '. הרוס אותו לפני שיוצאים עוד לוחמים', 'bad', [a.x, a.z]); say('פיר מנהרה נפתח ליד הבסיס'); this.ping(a.x, a.z, b); audio.sfx('alert'); }
    if (n === 'tactic') h.msg({ prep: 'הפגזה פותחת את הדרך לטור השריון', cover: 'כטב"מים באוויר לפני הכוח הקרקעי', pincer: 'הכוח התפצל. חלק ממנו עוקף אל הצד השני' }[a], 'bad', [b.x, b.z]);
    if (n === 'charge') { const p = [b.x, b.z]; if (a === 'found') { h.msg('מטען דרך התגלה. הרכבים יעקפו אותו, וההנדסה יכולה לפנות אותו', 'bad', p); this.ping(b.x, b.z); audio.sfx('alert'); } else if (a === 'cleared') h.msg('מטען הדרך פונה', 'good', p); else { h.msg(d ? 'רכב עלה על מטען דרך מסומן' : 'מטען דרך התפוצץ. שלח הנדסה, פומ"ה או ג\'יפ לפני הטור', 'bad', p); if (!d) say('מטען דרך התפוצץ'); } }
    if (n === 'seaend' && a.win) h.msg(`התקיפה בים נהדפה. מענק: ‎+${a.bonus}`, 'good', [a.x, a.z]); if (n === 'assault') { h.msg('מתקפה גדולה בעוד דקה. היערכו להגנה', 'bad'); say('מתקפה גדולה בעוד דקה'); audio.sfx('alert'); }
    if (n === 'act') { h.msg(a.title + '. ' + a.text, 'bad'); say(a.title); audio.sfx('alert'); for (const f of b) this.ping(f.x, f.z); }
    if (n === 'launch') { h.msg({ rocket: 'שיגור רקטות', drone: 'כטב"מים עוינים בדרך', ballistic: 'שיגור טיל בליסטי' }[a], 'bad'); say({ rocket: 'צבע אדום', drone: 'חדירת כלי טיס עוין', ballistic: 'טיל בליסטי בדרך' }[a]); }
    if (n === 'rank') { h.msg('עלית לדרגת ' + RANK_NAMES[a] + '. נפתחו כוחות חדשים', 'good'); audio.sfx('rank'); } if (n === 'vet') this.fx.ring(a.x, a.y + .3, a.z, 3, 0xffd36a, .8); if (n === 'end' && !this.cine?.finale(a, () => { if (game === this) this.end(a); })) setTimeout(() => this.end(a), 2600);
  }
  /** Where an attack comes from, in words: the front on the big map, else the direction as seen from the headquarters. */
  from(f, p) { const h = this.sim.m.player, x = p.x - h[0], z = p.z - h[1]; return { leb: 'מגזרת לבנון', syr: 'מגזרת סוריה', gaza: 'מגזרת עזה', cells: 'מיהודה ושומרון' }[f] || (Math.abs(x) > Math.abs(z) ? x > 0 ? 'ממזרח' : 'ממערב' : z > 0 ? 'מדרום' : 'מצפון'); }
  ping(x, z, e = null) { this.last = [x, z]; if (this.pings.some(p => performance.now() - p.at < 3600 && Math.hypot(p.x - x, p.z - z) < 14)) return; this.pings.push({ x, z, e, at: performance.now() }); if (this.pings.length > 6) this.pings.shift(); }      // one ring for one place
  look(x, z) { this.goal.x = x; this.goal.z = z; }
  /** Jump to a base. Without an index: headquarters first, the next base on every quick repeat. */
  base(i) {
    if (this.sim.op) { const L = this.sim.op.crew(); if (!L.length) return; const u = L[(L.indexOf(this.sel[0]) + 1) % L.length]; this.sel = [u]; this.look(u.x, u.z); audio.sfx('select'); return; }
    const s = this.sim, B = s.m.geo?.bases, h = s.hq, now = performance.now(), home = B ? B.findIndex(b => b[0] === 'המפקדה') : 0, n = B?.length || 1;
    if (i === undefined) i = now - this.baseAt < 2500 ? (this.baseI + 1) % n : Math.max(0, home); this.baseI = i; this.baseAt = now;
    if (i === home || !B) { if (!h.dead) this.sel = [h]; this.look(h.x, h.z); } else { this.sel = []; this.look(B[i][1], B[i][2]); const o = s.m.outposts?.find(o => o.t > s.t && Math.hypot(o.x - B[i][1], o.z - B[i][2]) < 30); if (o) { const q = Math.ceil(o.t - s.t); this.hud.msg(`${B[i][0]} יצטרף ללחימה בעוד ${q / 60 | 0}:${String(q % 60).padStart(2, '0')} דקות`); } } audio.sfx('click');
  }
  army() { if (this.sim.op) { this.sel = this.sim.op.crew(); if (this.sel[0]) this.look(this.sel[0].x, this.sel[0].z); return; } this.sel = this.sim.ents.filter(u => u.team === 0 && !u.isB && (u.def.w || u.def.suicide) && u.kind !== 'ship'); }
  get uiZ() { return Z; }
  get maxD() { return 104 * (1 + .75 * (this.big - 1)); }
  // --- input ---
  bind() {
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); (this.un ||= []).push(() => t.removeEventListener(e, f, o)); }; const xy = e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; };
    on(canvas, 'contextmenu', e => e.preventDefault()); on(window, 'blur', () => { this.keys = {}; this.drag = this.orb = null; if (game === this && !this.paused && !this.sim.ended) this.pause(); }); on(document, 'pointerleave', () => { this.mouse.in = false; }); on(document, 'pointerenter', () => { this.mouse.in = true; });
    on(canvas, 'pointerdown', e => { if (this.paused) return; xy(e); if (this.hud.closeWindows()) return; canvas.setPointerCapture(e.pointerId); if (e.button === 1) { e.preventDefault(); this.orb = [e.clientX, e.clientY]; return; } const g = this.ground(e.clientX, e.clientY); if (e.button === 2) { if (this.mode) { this.setMode(null); return; } if (g) this.order(g[0], g[1], this.pick(e.clientX, e.clientY), e); return; } if (this.mode) { if (g) this.modeClick(g[0], g[1], e); return; } this.drag = { x: e.clientX, y: e.clientY }; });
    on(window, 'pointermove', e => { xy(e); this.mouse.over = e.target === canvas; if (this.orb) { this.goal.yaw -= (e.clientX - this.orb[0]) * .006; this.orb = [e.clientX, e.clientY]; } });
    on(window, 'pointerup', e => { if (e.button === 1) this.orb = null; if (e.button === 0 && this.drag) { const d = this.drag; this.drag = null; this.select(d, e); } });
    on(canvas, 'wheel', e => { e.preventDefault(); this.goal.d = Math.min(this.maxD, Math.max(NEAR, this.goal.d * Math.exp(Math.sign(e.deltaY) * .11 * (1 + .2 * (this.big - 1))))); }, { passive: false });
    on(window, 'keydown', e => { if (e.target.tagName === 'INPUT' || screen !== 'game') return; const k = e.code; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F2'].includes(k)) e.preventDefault(); if (k === 'KeyM' && !e.repeat && !this.paused) { if (this.sim.econ) this.hud.econ.toggle(); else this.hud.msg(this.sim.op ? 'במבצע הזה אין משק. נקודות מבצע מצטברות עם הזמן ועם כל הצלחה' : 'אין משק בזירה הזו. התקציב מגיע ממשאיות האספקה'); return; } if (k === 'KeyP' || k === 'Escape') { if (!e.repeat) { if (k === 'Escape' && !this.hud.pwin.hidden && !this.paused) this.hud.powers(false); else if (k === 'Escape' && this.hud.econ.open && !this.paused) this.hud.econ.toggle(false); else if (k === 'Escape' && this.mode) this.setMode(null); else if (k === 'Escape' && this.sel.length && !this.paused) this.sel = []; else this.pause(); } return; } if (this.paused) return; this.keys[k] = true; if (e.repeat) return;
      const n = /^Digit([1-9])$/.exec(k)?.[1]; if (n) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { this.groups[n] = [...this.sel]; for (const u of this.sel) u.grp = n; } else { const g = (this.groups[n] || []).filter(u => !u.dead); if (g.length) { if (this.lastG === n && performance.now() - this.lastGt < 400) this.look(g[0].x, g[0].z); this.sel = g; this.lastG = n; this.lastGt = performance.now(); audio.sfx('select'); } } return; }
      if (k === 'Space' && this.last) return this.look(...this.last); if (k === 'KeyB') { this.sel = []; return; } if (k === 'Home' || k === 'KeyV') return this.base(); if (k === 'F2') return this.army(); if (!e.ctrlKey && !e.metaKey) this.hud.key(k, e); });
    on(window, 'keyup', e => { delete this.keys[e.code]; });
  }
  ray(x, y) { const v = new THREE.Vector3(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(); return v; }
  ground(x, y) { const d = this.ray(x, y), o = this.cam.position; if (d.y > -.02) return null; const h = t => { const X = o.x + d.x * t, Z = o.z + d.z * t; return o.y + d.y * t - Math.max(this.world.heightAt(Math.min(this.S, Math.max(0, X)), Math.min(this.S, Math.max(0, Z))), this.world.waterY); }; let a = 0, b = Math.max(0, (o.y - 40) / -d.y); for (let i = 0; i < 220; i++) { if (h(b) < 0) break; a = b; b += 1.5 + i * .04; } for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (h(m) < 0) b = m; else a = m; } const X = o.x + d.x * b, Z = o.z + d.z * b; return [Math.min(this.S - 1, Math.max(1, X)), Math.min(this.S - 1, Math.max(1, Z))]; }
  proj(x, y, z) { const v = (this._v ||= new THREE.Vector3()).set(x, y, z).project(this.cam); return v.z > 1 ? null : [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
  px(e) { return H / (2 * Math.tan(this.cam.fov * Math.PI / 360)) / this.cam.position.distanceTo(this._w ? this._w.set(e.x, e.y, e.z) : (this._w = new THREE.Vector3(e.x, e.y, e.z))); }
  pick(x, y) { let b = null, bd = 1e9; const v = this.ray(x, y), o = this.cam.position; for (const e of this.sim.ents) { if (!this.view.visible(e)) continue; if (e.isB) { const t = e.def.s && hitBox(e, o, v); if (t < Infinity && 2 + t / 1e4 < bd) { bd = 2 + t / 1e4; b = e; } if (t < Infinity || !e.def.pile) continue; } const p = this.proj(e.x, e.y + (e.isB ? 1.6 : .8), e.z); if (!p) continue; const s = this.px(e), r = Math.max(13, e.r * s * (e.isB ? .92 : 1.15)), d = Math.hypot(p[0] - x, p[1] - y); if (d < r) { const k = d / r + (e.isB ? 1 : 0); if (k < bd) { bd = k; b = e; } } } return b; }
  select(d, e) {
    const x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY); let n = [];
    if (x1 - x0 < 6 && y1 - y0 < 6) { const t = this.pick(x0, y0), now = performance.now(); if (t && !t.def.trade) { if (t.team === 0 && !t.def.civ && this.lastC === t.k && now - this.lastCt < 350) n = this.sim.ents.filter(u => u.team === 0 && u.k === t.k && (() => { const p = this.proj(u.x, u.y, u.z); return p && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H; })()); else n = [t]; this.lastC = t.k; this.lastCt = now; } }
    else { n = this.sim.ents.filter(u => { if (u.team || u.isB || u.def.trade) return false; const p = this.proj(u.x, u.y + .8, u.z); return p && p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1; }); if (n.some(u => u.def.w)) n = n.filter(u => u.def.w || u.def.suicide || u.def.jam); }
    if (e.shiftKey) { const s = new Set(this.sel.filter(u => u.team === 0)); for (const u of n) if (u.team === 0) s.has(u) && n.length === 1 ? s.delete(u) : s.add(u); n = [...s]; if (n.some(u => !u.isB)) n = n.filter(u => !u.isB); }
    this.sel = n; if (n.length) audio.sfx('select');
  }
  own() { return this.sel.filter(u => u.team === 0 && !u.isB && !u.dead && !u.def.trade); }
  order(x, z, t, e, take) {
    const s = this.sim; let us = this.own(); const y = this.world.heightAt(x, z) + .3; if (!us.length) { const b = this.sel.filter(b => b.team === 0 && b.def.prod); if (b.length) { for (const q of b) { q.rally = [x, z]; if (t?.def.pile) q.rally.pile = t; } this.fx.ring(x, y, z, 2, 0x8ccbe8, .6); audio.sfx('move'); } return; }
    if (s.op) { const k = s.op.order(us, x, z, t, e?.shiftKey); if (!k) return; const on = k !== 'move'; this.fx.ring(on ? t.x : x, on ? t.y + .4 : y, on ? t.z : z, on ? t.r + 1 : 1.6, k === 'attack' ? 0xff5a45 : on ? 0xffe08a : 0x8fcf7a, .7); audio.sfx(k === 'attack' ? 'attack' : 'move'); return; }
    if (t && (take || us.every(u => u.kind === 'inf')) && s.canCapture(us, t)) { const no = s.capture(us, t); if (typeof no === 'string') { this.hud.msg(no, 'bad'); audio.sfx('error'); return; } this.fx.ring(t.x, t.y + .4, t.z, t.r + 1, 0xffd77a, .7); audio.sfx('move'); return; }
    const sea = t && s.escort?.(us, t); if (sea?.length) { this.fx.ring(t.x, this.world.waterY + .4, t.z, (t.def.len || t.r * 2) / 2 + 2, 0x58c8ff, .9); this.hud.msg((t.def.trade ? 'מלווים: ' : 'שומרים על: ') + (t.name || t.def.n), 'good'); audio.sfx('move'); us = us.filter(u => !sea.includes(u)); if (!us.length) return; }
    if (t && t.team === 1) { const can = us.filter(u => u.def.w || u.def.suicide); s.attack(can, t); this.fx.ring(t.x, t.y + .4, t.z, t.r + 1, 0xff5a45, .7); audio.sfx('attack'); return; }
    if (t?.def.pile) { const tr = us.filter(u => u.def.role === 'truck'); if (tr.length) { s.harvest(tr); for (const u of tr) u.src = t; audio.sfx('move'); us = us.filter(u => !tr.includes(u)); if (!us.length) return; } }
    if (t && t.team === 0 && t.isB && (t.built < 1 || t.hp < t.mhp)) { const b = us.filter(u => u.jobs); if (b.length) { s.assist(b, t); audio.sfx('move'); us = us.filter(u => !b.includes(u)); if (!us.length) return; } }
    s.move(us, x, z, e?.ctrlKey ? 'amove' : 'move', e?.shiftKey); this.fx.ring(x, y, z, 1.6, e?.ctrlKey ? 0xff7a2f : 0x8fcf7a, .55); audio.sfx('move');
  }
  setMode(m) { this.mode = m; this.view.setGhost(null); this.hud.hint(!m ? '' : m.t === 'place' ? 'לחץ על השטח כדי לבנות. לחיצה ימנית לביטול' : m.t === 'amove' ? 'בחר יעד לתקיפה בתנועה' : m.t === 'cap' ? 'בחר אתר להשתלטות' : m.t === 'guard' ? 'בחר אוניית סוחר, אסדת גז או נמל' : m.t === 'op' ? 'בחר יעד: ' + PACK[m.p].n + '. לחיצה ימנית לביטול' : 'בחר יעד: ' + POWERS[m.p].n); }
  armPower(k) { const st = this.sim.powerState(k); if (st) { this.hud.msg(st < 0 ? 'נעול. נפתח בדרגת ' + RANK_NAMES[POWERS[k].rank] : 'עוד לא מוכן', 'bad'); audio.sfx('error'); return; } audio.sfx('click'); if (POWERS[k].instant) { this.sim.power(k, 0, 0); this.hud.msg('התגבורת האמריקאית הגיעה', 'good'); return; } this.setMode({ t: 'power', p: k }); }
  modeClick(x, z, e) { const m = this.mode, s = this.sim; if (m.t === 'op') { const no = s.op.send(m.p, x, z); if (no) { this.hud.msg(no, 'bad'); audio.sfx('error'); return; } audio.sfx('attack'); this.setMode(null); return; } if (m.t === 'cap') { const t = e?.target === canvas && this.pick(e.clientX, e.clientY), us = this.own(); if (!t || !s.capture || !s.canCapture?.(us, t)) { this.hud.msg('אי אפשר להשתלט על המקום הזה', 'bad'); audio.sfx('error'); return; } this.setMode(null); this.order(x, z, t, e, true); return; } if (m.t === 'guard') { const t = e?.target === canvas && this.pick(e.clientX, e.clientY), us = this.own(); if (!t || !s.sea?.canGuard(us, t)) { this.hud.msg('בחר אוניית סוחר, אסדת גז או נמל', 'bad'); audio.sfx('error'); return; } this.setMode(null); this.order(x, z, t, e); return; } if (m.t === 'place') { const r = s.place(m.k, x, z); if (r) { this.hud.msg(r, 'bad'); audio.sfx('error'); return; } if (!e?.shiftKey) this.setMode(null); return; } if (m.t === 'amove') { s.move(this.own(), x, z, 'amove', e?.shiftKey); this.fx.ring(x, this.world.heightAt(x, z) + .3, z, 1.8, 0xff7a2f, .6); audio.sfx('attack'); } if (m.t === 'power') { const r = s.power(m.p, x, z); if (r) this.hud.msg(r, 'bad'); else audio.sfx('attack'); } this.setMode(null); }
  /** Writes the battle down. Only at a moment when nothing is under way that could not be taken up again (a drop, a supply plane); until then the last one stays. */
  save(force) {
    const s = this.sim; if (s.ended || s.t < 20 || !force && s.t - this.savedAt < 90 || !quiet(s)) return; this.savedAt = s.t; const { x, z, d, yaw } = this.goal;
    try { const data = pack(s); if (data.odd) { console.warn('save', data.odd); return; } this.kept = drawer.put('last', { f: SAVE, v: VERSION, id: s.m.id, diff: this.diff, seed: this.seed, t: s.t, look: { x, z, d, yaw }, data }).then(() => { this.hasSave = 1; }).catch(e => console.warn('save', e)); } catch (e) { console.warn('save', e); }
  }
  /** P, Esc and the menu button: pause; pressed again they close the topmost dialog, and the last one resumes the battle. */
  pause() {
    if (this.cine.on) this.cine.stop('stop'); if (this.sim.ended) return; if (this.paused) { const v = [...ui.querySelectorAll('.veil')].pop(); if (v && v !== this.pv) v.remove(); else this.pv?.querySelector('[data-x=res]')?.click(); return; }
    this.paused = true; this.save(true); audio.pauseAudio(true); this.keys = {}; const back = () => { this.paused = false; audio.pauseAudio(false); }; this.pv = dialog(`<h2>הקרב מושהה</h2><button class="btn hot" data-x="res">המשך</button><button class="btn sub" data-x="stay" data-y="set">הגדרות</button><button class="btn sub" data-x="stay" data-y="help">איך משחקים</button><button class="btn sub" data-x="again">התחל מחדש</button><button class="btn sub" data-x="out">שמור וצא</button>`, a => { if (a === 'res') back(); if (a === 'again') { audio.pauseAudio(false); const id = this.sim.m.id; leave(); start(id); } if (a === 'out') { audio.pauseAudio(false); const k = this.kept; leave(); Promise.resolve(k).then(title); } }); this.pv.addEventListener('click', e => { const y = e.target.dataset.y; if (y === 'set') settings(); if (y === 'help') help(); }); }
  end(r) {
    if (game !== this) return; drawer.del('last').catch(() => {}); this.paused = true; audio.siren(false); audio.music(r.win ? 'victory' : 'defeat'); const m = this.sim.m, S = this.sim.stats, first = r.win && !prog.stars[m.id], was = new Set(MISSIONS.filter(q => q.grand || q.n === 1 || prog.stars[MISSIONS[q.n - 2]?.id]).map(q => q.id)); if (r.win) { prog.stars[m.id] = Math.max(prog.stars[m.id] || 0, r.stars); store.set('prog', prog); } const left = MISSIONS.filter(q => !prog.stars[q.id]), all = !left.length, nx = m.grand ? left[0] : MISSIONS[m.n]?.grand ? left[0] : MISSIONS[m.n];
    dialog(`<i class="crest"></i><h2>${r.win ? 'ניצחון' : 'הקרב אבד'}</h2><p>${r.why}</p>${r.win ? `<div class="stars" aria-label="${r.stars} כוכבים">${[1, 2, 3].map(i => ico('star', i <= r.stars ? 'on' : '')).join('')}</div>` : ''}<table>${[['זמן', `${r.time / 60 | 0}:${String(r.time % 60 | 0).padStart(2, '0')}`], ...(this.sim.op ? opRows(this.sim.op) : [['יחידות ומבני אויב שהושמדו', S.kills], ...(S.crushed ? [['לוחמי אויב שנדרסו', S.crushed]] : []), ['אבדות', S.lost], ['יירוטים', S.inter], ['פגיעות שחדרו', S.leaked], ['מבנים אזרחיים שנפגעו', S.civ]])].map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</table>${first && m.grand ? '<p>הגבולות בטוחים והערים עומדות על תילן.</p>' : ''}${first && nx && !m.grand && !was.has(nx.id) ? `<p>נפתחה זירה חדשה: ${nx.name}</p>` : ''}${first && all ? '<p>השלמת את כל שבע החזיתות. כל הכבוד, מפקד.</p>' : ''}<button class="btn hot" data-x="next">${r.win && nx ? 'לזירה הבאה' : 'למפת העולם'}</button><button class="btn sub" data-x="again">שחק שוב</button>${r.win && nx ? '<button class="btn sub" data-x="map">למפת העולם</button>' : ''}`, a => { leave(); if (a === 'again') start(m.id); else { if (a !== 'map' && r.win && nx) picked = nx.id; campaign(); } });
  }
  // --- frame ---
  frame(dt) {
    if (this.cine.on) return this.cine.frame(dt);      // the battle stands still while a raid is shown
    if (!this.paused) { this.cine.tick(dt); if (this.cine.on) return; } const slow = this.cine.rate(), speed = slow ?? this.speed;
    const s = this.sim; this.t += dt; if (!this.paused) { let left = dt * speed; while (left > 1e-4) { const k = Math.min(left, .04); try { s.step(k); } catch (e) { if (!this.broke) { this.broke = true; console.error('sim', e); this.hud.msg('תקלה במשחק. אפשר להתחיל את הקרב מחדש מהתפריט', 'bad'); } break; } left -= k; } this.save(); }
    if (!this.cine.view(dt)) this.camera(dt); this.wakes(); const vdt = this.paused ? 0 : dt * speed; this.view.update(vdt); this.life.update(vdt, this.cam); if (this.cine.closing || this.cine.held) this.view.begin(); else this.marks(); this.view.end(); this.fx.update(vdt, this.cam); this.world.alarm = !!this.sim.alerts?.length; this.world.update(this.paused ? 0 : dt, this.cam, this.f, this.t); audio.setListener(this.c.x, this.c.z, this.c.d); audio.setListenerYaw?.(this.c.yaw); audio.setPace(speed); audio.setIntensity(s.heat); if (!this.paused) this.engines(dt); audio.siren(!!s.siren && !this.paused);
    if (this.world.cycle) { const E = this.world.env, k = E.wet > .4 ? 'rain' : E.veil > .4 ? 'desert' : E.lights > .6 ? 'night' : 'day'; if (k !== (this._amb || 'day')) { this._amb = k; audio.ambient(k); if (k === 'rain') this.hud.msg('גשם יורד על הארץ', 'info'); if (k === 'desert') this.hud.msg('אובך וחול מהמדבר', 'info'); } }
    this.news.update(this.paused ? 0 : dt); this.cues.update(this.paused ? 0 : dt); if (this.spk) this.spk.calm = s.heat < .3 && !s.alerts?.length; this.world.render(this.cam); this.overlay();
    if ((this.tt -= dt) <= 0) { this.tt = .12; const st = !(s.hq?.dead && !s.ents.some(u => u.team === 0 && !u.dead && u.jobs)) && this.steps.find(q => !q[1]()); this.tut = s.op ? s.op.hint : st ? st[0] : ''; this.sel = this.sel.filter(e => !e.dead && this.view.visible(e)); this.hud.refresh(); this.hud.minimap([[0, 0], [W, 0], [W, H - this.hud.deck * Z], [0, H - this.hud.deck * Z]].map(p => this.sight(p[0], p[1]))); this.fix = repairs(s); this.hover = this.mouse.over ? this.pick(this.mouse.x, this.mouse.y) : null; const u = this.own(), hv = this.hover, cap = hv && u.length && (!this.mode || this.mode.t === 'cap') && s.canCapture?.(u, hv); canvas.style.cursor = cap || hv && this.mode?.t === 'guard' ? CURS.cap : this.mode ? this.mode.t === 'place' || this.mode.t === 'cap' ? CURS.n : this.mode.t === 'amove' ? CURS.atk : CURS.tgt : hv ? hv.team === 1 && u.length ? CURS.atk : hv.team === 0 && (kindOf(hv) === 'idf' || s.sea?.canGuard(u, hv)) ? CURS.sel : CURS.n : CURS.n; }
  }
<<<<<<< ours
  /** Engine sounds: the units nearest to the middle of the view, eight times a second (src/engines.js). */
  engines(dt) { if ((this.engT = (this.engT || 0) - dt) > 0) return; this.engT = .12; audio.engines(running(this.sim, this.c, e => this.view.visible(e), this.t)); }
||||||| base
  /** Engine sounds: every 0.6 s the nearest moving unit of each kind that the player can see, within 90 units of the view. */
  engines(dt) {
    if ((this.engT = (this.engT || 0) - dt) > 0) return; this.engT = .6; const near = {}, d2 = {};
    for (const u of this.sim.ents) {
      if (u.isB || u.dead) continue; const k = u.kind, air = k === 'heli' || k === 'uav'; if (!air && k !== 'veh') continue; if (!air && !(u.sp > .4)) continue;   // helicopters and drones run while they hover
      const d = (u.x - this.c.x) ** 2 + (u.z - this.c.z) ** 2, n = u.k === 'd9' ? 'dozer' : k === 'uav' || u.def.swarm ? 'uav' : k === 'heli' ? 'heli' : u.def.ar === 'heavy' ? 'tank' : 'truck';
      if (d < 8100 && !(d >= d2[n]) && this.view.visible(u)) { d2[n] = d; near[n] = u; }
    }
    for (const n in near) audio.sfx(n, near[n].x, near[n].z);
  }
=======
  /** Engine sounds: every 0.6 s the nearest moving unit of each kind that the player can see, within 90 units of the view. */
  engines(dt) {
    if ((this.engT = (this.engT || 0) - dt) > 0) return; this.engT = .6; const near = {}, d2 = {};
    for (const u of this.sim.ents) {
      if (u.isB || u.dead) continue; const k = u.kind, air = k === 'heli' || k === 'uav'; if (!air && k !== 'veh') continue; if (!air && !(u.sp > .4)) continue;   // helicopters and drones run while they hover
      const d = (u.x - this.c.x) ** 2 + (u.z - this.c.z) ** 2, n = u.k === 'd9' ? 'dozer' : k === 'uav' || u.def.swarm ? 'uav' : k === 'heli' ? 'heli' : u.def.ar === 'heavy' ? 'tank' : 'truck';
      if (d < 8100 && !(d >= d2[n]) && this.view.visible(u)) { d2[n] = d; near[n] = u; }
    }
    for (const f of this.sim.flys) if (f.rope && !(f.t < 0)) { const d = (f.x - this.c.x) ** 2 + (f.z - this.c.z) ** 2; if (d < 8100 && !(d >= d2.heli)) { d2.heli = d; near.heli = f; } }
    for (const n in near) audio.sfx(n, near[n].x, near[n].z);
  }
>>>>>>> theirs
  camera(dt) {
    const g = this.goal, c = this.c, k = this.keys; let mx = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0), mz = (k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0); const m = this.mouse;
    if (cfg.edge && m.in && !this.orb && !this.paused && document.hasFocus()) { if (m.x < 4) mx = -1; if (m.x > W - 5) mx = 1; if (m.y < 4) mz = -1; if (m.y > H - 5) mz = 1; } if (this.paused) mx = mz = 0;
    if (mx || mz) { const v = g.d * 1.05 * Math.pow(this.big, .4) * cfg.scroll * dt / Math.hypot(mx, mz), S = Math.sin(g.yaw), C = Math.cos(g.yaw); g.x += (mx * C + mz * S) * v; g.z += (mz * C - mx * S) * v; } g.x = Math.min(this.S - 4, Math.max(4, g.x)); g.z = Math.min(this.S - 2, Math.max(4, g.z)); const e = 1 - Math.exp(-dt * 11); for (const q of ['x', 'z', 'd', 'yaw']) c[q] += (g[q] - c[q]) * e;
    const h = Math.max(this.world.heightAt(c.x, c.z), this.world.waterY); this.hh = (this.hh ?? h) + (h - (this.hh ?? h)) * Math.min(1, dt * 5); const near = 1 - Math.min(1, Math.max(0, (c.d - NEAR) / (39 - NEAR))), low = near * near * (3 - 2 * near), p = this.samplePitch || (.56 + Math.min(1, Math.max(0, c.d - 46) / 58) * .17) * (1 - low) + .31 * low, look = this.samplePitch ? p : p - .1 * low, sh = cfg.shake ? this.fx.shake?.() || 0 : 0, r = () => (Math.random() - .5) * sh; this.f.set(c.x, this.hh, c.z); this.cam.position.set(c.x + Math.sin(c.yaw) * Math.cos(p) * c.d + r(), this.hh + Math.sin(p) * c.d + r(), c.z + Math.cos(c.yaw) * Math.cos(p) * c.d + r()); const gy = this.world.heightAt(Math.min(this.S, Math.max(0, this.cam.position.x)), Math.min(this.S, Math.max(0, this.cam.position.z))) + 4; this.lift = (this.lift || 0) + (this.roof(low) - (this.lift || 0)) * Math.min(1, dt * 6); if (this.cam.position.y < Math.max(gy, this.lift)) this.cam.position.y = Math.max(gy, this.lift);
    // close to the ground the view tilts up past the point it circles, until the horizon stands in the picture
    const P = this.cam.position, a = (this._look ||= new THREE.Vector3()); a.set(P.x - Math.sin(c.yaw) * Math.cos(look) * 40, P.y - Math.sin(look) * 40, P.z - Math.cos(c.yaw) * Math.cos(look) * 40); if (low < .001 || this.samplePitch) a.copy(this.f); this.cam.lookAt(a); this.cam.updateMatrixWorld();
  }
  /** Height the camera must keep above the buildings around it, when it is low. */
  roof(low) { if (low < .05) return 0; let y = 0; const P = this.cam.position; for (const e of this.sim.ents) if (e.isB && !e.dead && Math.abs(e.x - P.x) < e.r + 5 && Math.abs(e.z - P.z) < e.r + 5) y = Math.max(y, e.y + (e.vh || 6) + 3); return y; }
  /** Where the sight line through a point of the screen meets the ground; towards the horizon a point far out on that line. */
  sight(x, y) { const d = this.ray(x, y), o = this.cam.position, far = Math.max(150, o.y * 5), t = d.y < -.02 ? Math.min((o.y - this.hh) / -d.y, far / Math.hypot(d.x, d.z)) : far / Math.hypot(d.x, d.z); return [o.x + d.x * t, o.z + d.z * t]; }
  /** Ships under way and the gas rig: the sea draws their wakes. */
  wakes() { const L = [], c = this.c; for (const e of this.sim.ents) if (!e.dead && (e.kind === 'ship' ? e.sp > .8 && this.view.visible(e) : e.def.sea && e.isB)) L.push([(e.x - c.x) ** 2 + (e.z - c.z) ** 2, e]); L.sort((a, b) => a[0] - b[0]); this.world.setWakes?.(L.slice(0, 8).map(([, e]) => [e.x, e.z, e.h, e.isB ? -e.r : (e.def.len || e.r * 2.4) / 2])); }
  marks() {
    const v = this.view, s = this.sim, C = (this.col ||= { g: new THREE.Color(0x7dff8a), r: new THREE.Color(0xff5040), b: new THREE.Color(0x58c8ff), o: new THREE.Color(0xff8a30), y: new THREE.Color(0xffe08a), w: new THREE.Color(0xffffff) }); v.begin();
    // a strike on its way: its place on the ground pulses, faster and tighter, until it comes down (transport: calm and blue)
    if (s.aims.length) { s.aims = s.aims.filter(q => q.until > s.t); for (const q of s.aims) { const u = (s.t - q.t0) / (q.until - q.t0), c = q.k === 'para' ? C.b : C.o, r = q.r, w = (s.t - q.t0) * (.8 + 1.8 * u) % 1; v.ring(q.x, q.z, r, .4, c, .85, 6); v.ring(q.x, q.z, r * (1 - w * .85), .32, c, .75 * Math.sin(w * Math.PI)); for (let i = 0; i < 4; i++) { const S = Math.sin(i * 1.5708), K = Math.cos(i * 1.5708); v.line(q.x + S * r * .7, q.z + K * r * .7, q.x + S * r * 1.25, q.z + K * r * 1.25, .4, c, .9, 0); } } }
    // a road charge that is known: a red triangle on the ground, and how far the clearing has got
    for (const q of s.chg?.list || []) if (q.known) { const R = 3.5, k = .75 + .25 * Math.sin(this.t * 5), P = [0, 1, 2].map(i => [q.x + Math.sin(i * 2.0944 + 3.1416) * R * 1.25, q.z + Math.cos(i * 2.0944 + 3.1416) * R * 1.25]); for (let i = 0; i < 3; i++) { v.line(...P[i], ...P[(i + 1) % 3], .95, C.w, .5); v.line(...P[i], ...P[(i + 1) % 3], .6, C.d ||= new THREE.Color(0xc80500), k); } if (q.k > 0) for (let i = 0; i < 24 * q.k; i++) { const a = i / 24 * 6.2832, b = (i + 1) / 24 * 6.2832; v.line(q.x + Math.sin(a) * 5, q.z + Math.cos(a) * 5, q.x + Math.sin(b) * 5, q.z + Math.cos(b) * 5, .5, C.g, .95); } }
    if (s.op) opMarks(this, v, C);
    const own = e => kindOf(e) === 'civ' ? C.w : (this.sideCol ||= {})[sideOf(e).c] ||= new THREE.Color(sideOf(e).c);
    const rng = (k, x, z) => { const d = BLDS[k], r = (d.ad?.range || d.laser?.range || 0) * (s.m.reach || 1) || d.w?.range; if (r) v.ring(x, z, r, .5, C.b, .55, 3); };
    for (const e of this.sel) { const c = own(e); if (e.isB) { v.mark(e, c); rng(e.k, e.x, e.z); if (e.rally) { v.line(e.x, e.z, e.rally[0], e.rally[1], .3, C.b, .7, 1); v.ring(e.rally[0], e.rally[1], 1, .35, C.b, .9); } } else v.side(e, .95); }
    if (this.sel.length === 1) { const e = this.sel[0]; if (e.def.w?.range && !e.isB) v.ring(e.x, e.z, e.def.w.range, .35, C.y, .35, 2); if (e.def.jam) v.ring(e.x, e.z, e.def.jam, .35, C.b, .5, 2); }
    if (this.hover && !this.sel.includes(this.hover)) { const e = this.hover, c = own(e); e.isB ? v.mark(e, c, .5) : v.side(e, .5); }
    if (this.mode && this.mouse.over) { const p = this.ground(this.mouse.x, this.mouse.y); if (p) { if (this.mode.t === 'place') { if (s.zones) for (const q of s.zones) q.poly.forEach(([x, z], i) => { const [X, Z] = q.poly[(i + 1) % q.poly.length]; v.line(x, z, X, Z, .5, C.o, .85, 1); }); const k = this.mode.k, [x, z] = s.snap(k, ...p), ok = !s.canPlace(k, x, z); v.setGhost(k, x, z, ok); v.rect(x, z, ...BLDS[k].s, ok ? C.g : C.r); rng(k, x, z); if (BLDS[k].ad) for (const b of s.ents) if (b.team === 0 && b.k === k) rng(k, b.x, b.z); } else if (this.mode.t === 'power') { const r = POWERS[this.mode.p].r; v.ring(...p, r, .6, C.o, .9); v.ring(...p, r * .3, .3, C.o, .6, 2); } } }
  }
  overlay() {
    const c = octx; c.clearRect(0, 0, W, H); if (this.drag) { const d = this.drag, m = this.mouse; c.strokeStyle = '#8fcf7a'; c.fillStyle = '#8fcf7a22'; c.lineWidth = 1.5; c.fillRect(d.x, d.y, m.x - d.x, m.y - d.y); c.strokeRect(d.x, d.y, m.x - d.x, m.y - d.y); }
    this.cityNames(c);
    if (this.mode?.t === 'place' && this.sim.zones && this.mouse.over) { const p = this.ground(this.mouse.x, this.mouse.y); if (p && this.sim.zones.some(q => inPoly(q.poly, p[0], p[1]))) { const t = 'אזור מגורים: אין בנייה צבאית'; c.font = `700 ${17 * Z}px Rubik`; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#0b0d09d0'; c.strokeText(t, this.mouse.x, this.mouse.y - 26 * Z); c.fillStyle = '#ffb27a'; c.fillText(t, this.mouse.x, this.mouse.y - 26 * Z); } }
    this.works(c); this.losses(c); if (this.sim.op) opOverlay(this, c, Z);
    this.nameTag(c);
    if (cfg.fps) { c.font = '700 14px Rubik'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#000a'; c.fillStyle = '#ffe08a'; const f = Math.round(gov.fps) + ' FPS · ' + Math.round(gov.scale * 100) + '%'; c.strokeText(f, W / 2, 62); c.fillText(f, W / 2, 62); }
    const S = new Set(this.sel), t = this.sim.t; for (const e of this.sim.ents) { if (e.def.pile || !this.view.visible(e)) continue; const on = S.has(e) || e === this.hover, hurt = t - e.hitT < 4, bu = e.isB && e.built < 1, ad = e.def.ad && e.team === 0 && e.ammo < e.def.ad.cap, mk = e.isB && (bu || e.cap || this.fix?.has(e) || noPower(e, this.sim)); if (!on && !hurt && !mk && !ad && !e.vet) continue; const p = this.proj(e.x, e.y + (e.vh || 2) + (e.isB ? .6 : .9), e.z); if (!p || p[0] < -40 || p[0] > W + 40 || p[1] < -20 && !mk || p[1] > H) continue; const w = Math.min((e.isB ? 130 : 64) * Z, Math.max(24 * Z, e.r * this.px(e) * (e.isB ? 1.1 : 1.6))), x = Math.round(p[0] - w / 2); let y = Math.round(e.isB && p[1] > -120 * Z ? Math.max(p[1], (mk ? 58 : 16) * Z) : p[1]);
      const bar = (f, col, h = 4) => { c.fillStyle = '#000b'; c.fillRect(x - 1, y - 1, w + 2, h + 2); c.fillStyle = col; c.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h); y -= h + 3; }; const f = e.hp / e.mhp; if (on || hurt) bar(f, f < .3 && t % .6 < .2 ? '#fff' : kindOf(e) === 'civ' ? '#e9d3a0' : sideOf(e).c, 5); if (ad && (on || e.ammo < e.def.ad.cap * .5)) bar(e.ammo / e.def.ad.cap, '#8ccbe8', 3); if (mk) y -= drawMarks(c, p[0], y, e, { s: this.sim, fix: this.fix || new Set(), Z, t: this.t, d: this.c.d, icons, capCol: e.cap && sideOf(e.cap.pal ? e.cap : { team: e.cap.team, pal: e.cap.team ? this.sim.m.pal : 'il' }).c }); if (e.vet || e.grp && on) { c.font = '700 13px Rubik'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#000c'; const q = '★'.repeat(e.vet) + (e.grp && on ? ' ' + e.grp : ''); c.strokeText(q, p[0], y); c.fillStyle = '#ffd36a'; c.fillText(q, p[0], y); } }
  }
  /** What the economy earns, at the place where it is earned: a gold sum above each work site, red with the reason when it stands still. */
  works(c) {
    const E = this.sim.econ; if (!E) return; const by = {}; for (const q of E.sites) (by[q.k] ||= []).push(q); c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4 * Z;
    for (const q of E.sites) {
      const e = q.e, p = this.proj(e.x, e.y + (e.vh || 6) + 2, e.z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; const s = E.sectors.find(x => x.k === q.k), n = by[q.k].reduce((a, x) => a + (x.share || 0), 0), v = s && n ? Math.round(s.perMin * (q.share || 0) / n) : 0, off = q.state === 'closed' ? 'מושבת, אין הכנסה' : q.state === 'blocked' ? 'הנתיב חסום' : q.state === 'shelter' ? 'במרחב המוגן' : v < 1 ? '' : null;
      const t = off ?? `‎+${v} לדקה`; if (!t) continue; c.font = `700 ${13 * Z}px Rubik`; c.strokeStyle = '#0b0d09c0'; c.strokeText(t, ...p); c.fillStyle = off ? '#ff9a86' : q.state === 'hit' ? '#ffc27a' : '#ffe08a'; c.fillText(t, ...p);
    }
  }
  /** Money lost by a hit, rising in red from the place that was hit. */
  losses(c) {
    if (!this.blows?.length) return; this.blows = this.blows.filter(b => this.t - b.t < 5).slice(-6); c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 5 * Z;
    for (const b of this.blows) { const u = this.t - b.t, p = this.proj(b.x, 7 + u * 1.4, b.z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; c.globalAlpha = Math.min(1, u * 6, (5 - u) * 1.2); c.font = `700 ${19 * Z}px Rubik`; const s = b.v ? `\u200e−${b.v.toLocaleString('he')} לדקה` : 'ההכנסה נפגעה'; c.strokeStyle = '#1c0503d0'; c.strokeText(s, ...p); c.fillStyle = '#ff6a52'; c.fillText(s, ...p); }
    c.globalAlpha = 1;
  }
  /** Name and kind of what the pointer rests on, with the same mark as on the minimap. */
  nameTag(c) {
    const e = this.hover; if (e !== this.tagE) { this.tagE = e; this.tagT = this.t + .22; } if (!e || this.t < this.tagT || this.drag || this.mode || e.dead) return;
    const p = this.proj(e.x, e.y, e.z + e.r * .8); if (!p) return; const k = kindOf(e), to = e.def.trade && this.sim.econ?.ships?.find(q => q.e === e)?.to, t = e.def.n + (to ? ' אל ' + to : '') + ' · ' + kindName(e) + (e.lame ? ' · נגררת' : '') + (this.sim.sea?.canGuard(this.own(), e) ? ' · לחיצה ימנית: ' + (e.def.trade ? 'ליווי' : 'שמירה') : ''), h = 26 * Z, r = 5 * Z;
    c.font = `500 ${15 * Z}px Rubik`; c.textAlign = 'right'; c.textBaseline = 'middle'; const w = c.measureText(t).width + 38 * Z, x = Math.max(4, Math.min(W - w - 4, p[0] - w / 2)), y = p[1] + 10 * Z, m = x + w - 15 * Z, n = y + h / 2;
    c.fillStyle = '#12150fe8'; c.fillRect(x, y, w, h); c.fillStyle = c.strokeStyle = k === 'civ' ? '#e9d3a0' : k === 'pile' ? '#ffd54a' : sideOf(e).c; c.fillRect(x, y + h - 2 * Z, w, 2 * Z); c.beginPath();
    if (k === 'idf') c.rect(m - r, n - r, r * 2, r * 2); else if (k === 'foe') { c.moveTo(m, n - r); c.lineTo(m + r, n + r); c.lineTo(m - r, n + r); } else if (k === 'pile') { c.moveTo(m, n - r); c.lineTo(m + r, n); c.lineTo(m, n + r); c.lineTo(m - r, n); } else c.arc(m, n, r * .8, 0, 7);
    if (k === 'civ') { c.lineWidth = 2 * Z; c.stroke(); } else c.fill(); c.fillStyle = '#f1ead2'; c.fillText(t, x + w - 27 * Z, n); c.textBaseline = 'alphabetic';
  }
  /** City names, over the centre of each city. They step aside for the red alert panel and never sit on each other. */
  cityNames(c) {
    const L = this.sim.m.labels; if (!L) return; const px = Math.round(Z * (18 + 4 * Math.min(1, Math.max(0, (this.c.d - 60) / 80)))), A = this.news?.box?.() || null, hot = this.sim.alerts || [], put = []; c.font = `700 ${px}px Rubik`; c.textAlign = 'center'; c.lineJoin = 'round';
    const P = this.cam.position, far = 90 + this.c.d * 2.2;                             // from low down only the near city is named, not the ones beyond the horizon
    for (const [n, x, z] of L) {
      if (Math.hypot(x - P.x, z - P.z) > far) continue;
      const p = this.proj(x, this.world.heightAt(x, z) + 9, z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; const w = ((this.nameW ||= {})[n + px] ||= c.measureText(n).width) / 2 + 6; let X = p[0]; const y = p[1];
      if (A && y > A[1] - px && y < A[3] + px && X + w > A[0]) { if (X > A[0]) continue; X = A[0] - w; } if (put.some(q => Math.abs(q[0] - X) < q[2] + w && Math.abs(q[1] - y) < px * 1.15)) continue; put.push([X, y, w]);
      c.lineWidth = 5; c.strokeStyle = '#0b0d09d0'; c.strokeText(n, X, y); c.fillStyle = '#fff'; c.fillText(n, X, y);
      if (SHELTER[n] && hot.some(a => a.area === n)) { const f = c.font, s = SHELTER[n] + ' שניות למיגון'; c.font = `500 ${Math.round(px * .72)}px Rubik`; c.strokeText(s, X, y + px); c.fillStyle = '#ffb3a8'; c.fillText(s, X, y + px); c.font = f; }
    }
  }
  dispose() { audio.silence(); this.un.forEach(f => f()); canvas.style.cursor = ''; this.cine.dispose(); this.news.dispose(); this.cues.dispose(); this.life.dispose(); this.view.dispose(); this.fx.dispose(); this.world.dispose(); octx.clearRect(0, 0, W, H); }
}
const inPoly = (P, x, z) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
function leave() { game?.dispose(); duck = false; vol(); game = null; globeEl.hidden = false; audio.siren(false); audio.music('menu'); audio.ambient(null); }

// the opening film: on entry, from the title menu, and when nobody touches the title screen for a while
let cinema = null;
function opening(asked) {
  if (!HAS_FILM || window.__dev && !asked || cinema?.on) return; audio.music(null); cinema = film(document.body, { src: 'film/opening.webm', volume: cfg.master, onEnd: () => { if (screen === 'title') audio.music('menu'); } });
}
attract({ ready: () => HAS_FILM && screen === 'title' && !window.__dev && !cinema?.on && !ui.querySelector('.veil') && upd.st !== 'load', play: () => opening(true), after: 90 });

// Esc outside a battle: closes the open window, else goes one screen back
addEventListener('keydown', e => { if (e.code !== 'Escape' || e.repeat || cinema?.on || screen !== 'title' && screen !== 'camp') return; const v = [...ui.querySelectorAll('.veil')].pop(); if (v) { const b = v.querySelector('[data-x]'); b ? b.click() : v.remove(); } else if (screen === 'camp') { audio.sfx('click'); title(); } });

let last = performance.now();
function loop(now) { requestAnimationFrame(loop); const rawDt = (now - last) / 1000, dt = Math.min(.1, rawDt); last = now; if (window.__hold || cinema?.on) return; if (game && screen === 'game') { gov.low = cfg.q === 'low'; if (!window.__dev && gov.tick(rawDt) && cfg.auto !== false) resize(); if (gov.low && gov.fast === 40 && !cfg.tried) { cfg.tried = true; store.set('cfg', cfg); game.hud.msg('המשחק רץ חלק. אפשר לנסות איכות בינונית בהגדרות.'); } if (gov.slow === 4) { gov.slow++; game.hud.msg('המשחק איטי. כדאי לבחור איכות נמוכה יותר בהגדרות', 'bad'); } game.frame(dt); } else if (globe && screen !== 'load') { globe.update(dt); globe.render(); } }
async function boot() {
  resize(); vol(); const set = await photoSet().catch(e => { console.error('photo set', e); });   // without it the pictures have no setting
  const keys = []; for (const k in UNITS) if (!UNITS[k].op) keys.push([k, UNITS[k].e ? 'syr' : UNITS[k].pal || 'il']); for (const k in BLDS) keys.push([k, BLDS[k].e ? 'syr' : 'il']); for (const k of ['c130', 'uh60', 'tomahawk', 'b2', 'bomb', 'interceptor']) keys.push([k, k === 'c130' || k === 'uh60' ? 'il' : 'us']); icons = renderIcons(keys, set); if (window.__dev) window.__icons = icons;
  globe = createGlobe(renderer, globeEl, { onPick: id => { if (screen !== 'camp') return; picked = id; audio.sfx('click'); campaign(); }, onHover: id => { if (id) audio.sfx('hover'); } }); globe.resize(W, H); addEventListener('pointerdown', () => audio.initAudio(), { once: true }); addEventListener('keydown', () => audio.initAudio(), { once: true }); title(); opening(); $('#boot').classList.add('off'); setTimeout(() => $('#boot').remove(), 600); if (window.__dev) window.__start = (id, d) => { prog.diff = d || prog.diff; start(id); }; window.__ready = true; window.desktop?.ready?.(); requestAnimationFrame(loop);
}
(document.fonts?.ready || Promise.resolve()).then(() => setTimeout(boot, 30));
