import { UNITS, BLDS, BUILD_MENU, UPGRADES, POWERS, RANK_NAMES, RANKS } from './data.js';
export const $ = (s, r = document) => r.querySelector(s);
export const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH'];
const SYM = {
  amove: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11"/><path d="M20 3v10M20 27v10M3 20h10M27 20h10"/></svg>', stop: '<svg viewBox="0 0 40 40"><path d="M13 5h14l8 8v14l-8 8H13l-8-8V13z"/><path d="M13 20h14"/></svg>',
  hold: '<svg viewBox="0 0 40 40"><path d="M20 4l14 5v10c0 9-6 14-14 17C12 33 6 28 6 19V9z"/></svg>', home: '<svg viewBox="0 0 40 40"><path d="M5 20L20 7l15 13M10 17v16h20V17"/></svg>', sell: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15"/><path d="M14 27V13h7a5 5 0 015 5v5M26 27V13"/></svg>', rep: '<svg viewBox="0 0 40 40"><path d="M7 33l15-15M26 6a9 9 0 00-6 12l-3 3 3 3 3-3a9 9 0 0011-12l-5 5-5-2-1-4z"/></svg>', back: '<svg viewBox="0 0 40 40"><path d="M15 9L5 20l10 11M6 20h29"/></svg>', d9: '<svg viewBox="0 0 40 40"><path d="M5 34h30M9 34V19h9v15M22 34V9h9v25M9 19l4-6h5"/></svg>',
};
export class Hud {
  constructor(root, game, icons) {
    this.g = game; this.ic = icons; this.root = root; this.cards = []; this.sig = ''; this.ssig = ''; this.msgsList = [];
    root.innerHTML = `<div class="eco"><div class="mny"><span>תקציב</span><b></b></div><div class="pwr"><span>חשמל</span><b></b><i><u></u></i></div></div><div class="top"><div class="tme"><span>זמן</span><b></b></div><div class="rnk"><span></span><b></b></div></div>
      <button class="menu" type="button">תפריט</button><button class="spd" type="button" title="מהירות משחק">מהירות ×1</button><div class="goals"></div><div class="msgs"></div><div class="red" hidden>צבע אדום</div>
      <div class="pow"></div><div class="hint" hidden></div>
      <div class="bar"><div class="map"><canvas width="240" height="240"></canvas></div><div class="sel"></div><div class="cards"></div></div><div class="ttip" hidden></div>`;
    this.q = s => $(s, root); this.mini = this.q('.map canvas'); const G = game;
    this.q('.menu').onclick = () => G.pause(); this.q('.spd').onclick = () => { G.speed = G.speed >= 2 ? .5 : G.speed === .5 ? 1 : 2; this.q('.spd').textContent = 'מהירות ×' + (G.speed === .5 ? '½' : G.speed); };
    const cd = this.q('.cards'); cd.onpointerdown = e => { const b = e.target.closest('button'); if (b && e.button !== 1) { e.preventDefault(); this.press(+b.dataset.i, e.button === 2 || e.ctrlKey, e.shiftKey); } }; cd.oncontextmenu = e => e.preventDefault();
    const hov = (box, get) => { box.onpointermove = e => { const b = e.target.closest('button'), t = b && get(b); t ? this.tip(b, t) : this.tip(); }; box.onpointerleave = () => this.tip(); }; hov(cd, b => this.cards[b.dataset.i]?.tip);
    const pw = this.q('.pow'); pw.innerHTML = '<small></small>' + Object.entries(POWERS).map(([k, p]) => `<button type="button" data-k="${k}"><img src="${icons[p.icon]}" alt="${p.n}"><i class="cd"></i><b></b></button>`).join('');
    pw.onpointerdown = e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); G.armPower(b.dataset.k); } }; hov(pw, b => { const p = POWERS[b.dataset.k]; return { n: p.n, d: p.d, m: `זמן טעינה ${p.cd} שניות`, e: G.sim.rank < p.rank ? 'נפתח בדרגת ' + RANK_NAMES[p.rank] : '' }; });
    this.pw = [...pw.querySelectorAll('button')];
    const sl = this.q('.sel'); sl.onpointerdown = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.q !== undefined) { G.sim.cancel(G.sel[0], +b.dataset.q); G.audio.sfx('click'); } else if (b.dataset.k) { G.sel = e.ctrlKey || e.shiftKey ? G.sel.filter(u => u.k !== b.dataset.k) : G.sel.filter(u => u.k === b.dataset.k); } };
    const mm = this.mini; const at = e => { const r = mm.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 240, (e.clientY - r.top) / r.height * 240]; }; let drag = false;
    mm.onpointerdown = e => { e.preventDefault(); const p = at(e); if (e.button === 2) G.order(p[0], p[1], null, e); else if (G.mode) G.modeClick(p[0], p[1], e); else { drag = true; mm.setPointerCapture(e.pointerId); G.look(...p); } }; mm.onpointermove = e => { if (drag) G.look(...at(e)); }; mm.onpointerup = () => { drag = false; }; mm.oncontextmenu = e => e.preventDefault();
    this.fogC = document.createElement('canvas'); this.fogC.width = this.fogC.height = 120; this.fogD = new ImageData(120, 120); this.mapT = 0;
  }
  tip(b, t) { const T = this.q('.ttip'); if (!b) { T.hidden = true; return; } T.hidden = false; const h = `<h3>${esc(t.n)}</h3>${t.m ? `<p class="m">${esc(t.m)}</p>` : ''}<p>${esc(t.d || '')}</p>${t.e ? `<p class="e">${esc(t.e)}</p>` : ''}`; if (T._h !== h) T.innerHTML = T._h = h; const r = b.getBoundingClientRect(), w = 290, H = T.offsetHeight; let x = r.left < 200 && r.top < innerHeight - 220 ? r.right + 8 : Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)), y = r.left < 200 && r.top < innerHeight - 220 ? r.top : r.top - H - 10; T.style.left = x + 'px'; T.style.top = Math.max(8, y) + 'px'; }
  msg(t, c = '') { const last = this.msgsList[this.msgsList.length - 1]; if (last && last.t === t && performance.now() - last.at < 2500) return; const p = el(`<p class="${c}">${esc(t)}</p>`), o = { t, at: performance.now() }; this.msgsList.push(o); const m = this.q('.msgs'); m.append(p); while (m.children.length > 4) m.firstChild.remove(); setTimeout(() => p.remove(), 5200); }
  hint(t) { const h = this.q('.hint'); h.hidden = !t; if (t) h.textContent = t; }
  press(i, alt, shift) { const c = this.cards[i]; if (!c) return; if (c.off) { this.msg(c.tip.e || c.off, 'bad'); this.g.audio.sfx('error'); return; } this.g.audio.sfx('click'); if (alt && c.alt) c.alt(); else for (let n = shift && c.multi ? 5 : 1; n--;) { const e = c.fn(); if (typeof e === 'string') { this.msg(e, 'bad'); this.g.audio.sfx('error'); break; } } this.refresh(true); }
  key(code, e) { const i = KEYS.indexOf(code); if (i >= 0 && this.cards[i]) { this.press(i, false, e.shiftKey); return true; } return false; }
  menu() {
    const G = this.g, s = G.sim, sel = G.sel, A = []; const first = sel[0];
    const card = (k, d, fn, o = {}) => { const e = o.err ?? s.locked(k), poor = s.money < d.cost; return { icon: this.ic[d.icon || k], n: d.n, c: d.cost, off: e, poor, fn, tip: { n: d.n, d: d.d, m: `עלות ${d.cost} · ${d.t} שניות` + (d.pw ? ` · חשמל ${d.pw > 0 ? '+' : ''}${d.pw}` : ''), e: e || (poor ? 'אין מספיק תקציב' : '') }, ...o }; };
    const act = (sym, n, d, fn, on) => ({ sym: SYM[sym], n, fn, on, tip: { n, d } });
    if (!first || first.def.role === 'builder' || G.tab === 'build') { for (const k of BUILD_MENU) A.push(card(k, BLDS[k], () => { if (s.money < BLDS[k].cost) return 'אין מספיק תקציב'; G.setMode({ t: 'place', k }); }, { on: G.mode?.k === k })); return A; }
    if (first.isB) {
      if (first.team || first.def.civ) return A; if (first.built < 1) return [act('sell', 'בטל בנייה', 'מבטל את הבנייה ומחזיר חלק מהתקציב.', () => s.sell(first))];
      for (const k in UNITS) { const d = UNITS[k]; if (d.from !== first.k || d.e) continue; const same = sel.filter(b => b.k === first.k && b.isB); const q = same.reduce((a, b) => a + b.q.filter(x => x.k === k).length, 0); A.push(card(k, d, () => { const b = same.reduce((p, c) => c.q.length < p.q.length ? c : p); return s.enqueue(b, k) || undefined; }, { q, multi: true, alt: () => { for (const b of same) { const i = b.q.findLastIndex(x => x.k === k); if (i >= 0) { s.cancel(b, i); break; } } } })); }
      if (first.k === 'tech') for (const k in UPGRADES) if (!s.up[k]) A.push(card(k, UPGRADES[k], () => s.enqueue(first, k) || undefined, { err: first.q.some(q => q.k === k) ? 'במחקר' : null }));
      while (A.length < 10) A.push(null); A.push(act('rep', first.rep ? 'עצור תיקון' : 'תקן', 'מתקן את המבנה תמורת תקציב.', () => { const on = !first.rep; for (const b of sel) if (b.isB) b.rep = on; }, first.rep), act('sell', 'מכור', 'מוכר את המבנה בחצי מחיר.', () => { for (const b of [...sel]) if (b.isB && b.k !== 'hq') s.sell(b); if (first.k === 'hq') return 'אי אפשר למכור את המפקדה'; })); return A;
    }
    if (first.team) return A;
    A.push(act('amove', 'תקיפה בתנועה', 'נעים ליעד ותוקפים כל אויב בדרך. אפשר גם Ctrl + לחיצה ימנית.', () => { G.setMode({ t: 'amove' }); }, G.mode?.t === 'amove'), act('stop', 'עצור', 'עוצר ומבטל פקודות.', () => { s.stop(sel); }), act('hold', 'החזק עמדה', 'נשארים במקום ויורים בטווח בלבד.', () => { s.stop(sel, true); }), act('home', 'חזרה לבסיס', 'חוזרים למפקדה.', () => { const h = s.hq; s.move(sel, h.x + 10, h.z + 12); }));
    A.push(null, null, act('d9', 'תפריט בנייה', 'פותח את תפריט הבנייה (B).', () => { G.sel = []; }));
    return A;
  }
  refresh(force) {
    const G = this.g, s = G.sim, set = (q, v) => { const e = this.q(q); if (e._v !== v) e.textContent = e._v = v; };
    set('.mny b', Math.floor(s.money).toLocaleString('he')); set('.pwr b', `${s.pwUse}/${s.pwGen}`); this.q('.pwr').classList.toggle('low', s.lowPower); this.q('.pwr u').style.width = Math.min(100, s.pwUse / Math.max(1, s.pwGen) * 100) + '%'; document.body.classList.toggle('flip', !!G.cfg.flip); set('.tme b', `${s.t / 60 | 0}:${String(s.t % 60 | 0).padStart(2, '0')}`); set('.rnk span', RANK_NAMES[s.rank]); const n = RANKS[s.rank + 1]; set('.rnk b', n ? Math.floor((s.xp - RANKS[s.rank]) / (n - RANKS[s.rank]) * 100) + '%' : 'מקס\''); this.q('.red').hidden = !s.siren;
    const gh = `<h3>${esc(s.m.name)}</h3>` + (s.gs || []).map(g => `<div class="${g.ok ? 'ok' : ''}"><span>${esc(g.n)}</span><b>${g.ok ? '✓' : g.s}</b></div>`).join('') + (G.tut ? `<span class="tip">${esc(G.tut)}</span>` : ''), go = this.q('.goals'); if (go._h !== gh) go.innerHTML = go._h = gh;
    set('.pow small', 'כוחות'); for (const b of this.pw) { const k = b.dataset.k, st = s.powerState(k), p = POWERS[k]; b.classList.toggle('lock', st < 0); b.classList.toggle('rdy', st === 0); b.classList.toggle('on', G.mode?.p === k); b.children[1].style.height = st > 0 ? st / p.cd * 100 + '%' : 0; const t = st < 0 ? 'נעול' : st > 0 ? Math.ceil(st) : ''; if (b._t !== t) b.children[2].textContent = b._t = t; }
    this.cards = this.menu(); const c = this.cards.map((c, i) => c ? `<button type="button" data-i="${i}" class="${c.off ? 'off ' : ''}${c.poor ? 'poor ' : ''}${c.on ? 'on' : ''}" aria-label="${esc(c.n)}">${c.icon ? `<img src="${c.icon}" alt="">` : `<span class="sym">${c.sym}</span>`}${c.c ? `<span class="c">${c.c}</span>` : ''}<span class="h">${KEYS[i][3]}</span>${c.q ? `<span class="q">${c.q}</span>` : ''}<span class="n">${esc(c.n)}</span></button>` : '<span></span>').join(''); if (this.sig !== c) { this.sig = c; this.q('.cards').innerHTML = c; }
    const S = G.sel; let h = ''; if (S.length === 1 || S.length && S.every(e => e.isB)) { const e = S[0], d = e.def, f = Math.max(0, e.hp / e.mhp); h = `<img src="${this.ic[d.model]}" alt=""><div><h3>${esc(d.n)}${e.vet ? ' ' + '★'.repeat(e.vet) : ''}</h3>` + (d.pile ? `<p>נותרו ${Math.round(e.amount)}</p>` : `<div class="hp"><i style="width:${f * 100 | 0}%"></i></div><p>${Math.ceil(e.hp)} / ${e.mhp}${e.built < 1 ? ` · בבנייה ${e.built * 100 | 0}%` : ''}${d.ad && e.team === 0 ? ` · מיירטים ${e.ammo}/${d.ad.cap}` : ''}${e.kind === 'jet' ? ` · ${e.st === 'park' ? e.arm > 0 ? 'מתחמש ' + Math.ceil(e.arm) : 'מוכן, פצצות ' + e.am : 'באוויר, פצצות ' + e.am}` : ''}${e.kills ? '' : ''}</p>`) + (e.q?.length ? `<div class="queue">${e.q.map((q, i) => `<button type="button" data-q="${i}" title="לחץ לביטול"><img src="${this.ic[UPGRADES[q.k]?.icon || q.k]}" alt="">${i ? '' : `<i style="width:${(1 - q.t / q.T) * 100 | 0}%"></i>`}</button>`).join('')}</div>` : `<p>${esc(d.d || '')}</p>`) + '</div>'; }
    else if (S.length) { const m = {}; for (const u of S) m[u.k] = (m[u.k] || 0) + 1; h = `<div class="many">${Object.entries(m).map(([k, n]) => `<button type="button" data-k="${k}" title="${esc((UNITS[k] || BLDS[k]).n)}"><img src="${this.ic[k]}" alt=""><b>${n}</b></button>`).join('')}</div>`; }
    else h = `<div><h3>בנייה</h3><p>בחר מבנה מהתפריט ולחץ על השטח. דחפור D9 פנוי יגיע ויבנה אותו.</p></div>`;
    if (this.ssig !== h) { this.ssig = h; this.q('.sel').innerHTML = h; }
  }
  minimap(corners) {
    const s = this.g.sim, c = this.mini.getContext('2d'), D = this.fogD.data, V = s.vis; for (let i = 0; i < V.length; i++) { D[i * 4] = 8; D[i * 4 + 1] = 10; D[i * 4 + 2] = 7; D[i * 4 + 3] = V[i] === 2 ? 0 : V[i] ? 105 : 225; } this.fogC.getContext('2d').putImageData(this.fogD, 0, 0);
    c.drawImage(this.g.world.minimap, 0, 0, 240, 240); c.imageSmoothingEnabled = true; c.drawImage(this.fogC, 0, 0, 240, 240);
    for (const e of s.ents) { if (e.team !== 0 && !this.g.view.visible(e)) continue; c.fillStyle = e.def.pile ? '#ffd54a' : e.team === 0 ? e.def.civ ? '#dfe9f2' : '#58b7ff' : e.team === 1 ? '#ff4a38' : '#a9a28a'; const r = e.isB ? e.r * .8 : 1.9; c.fillRect(e.x - r, e.z - r, r * 2, r * 2); }
    for (const p of s.proj) if (p.cls && !p.dead) { c.fillStyle = (s.t * 4 | 0) % 2 ? '#fff' : '#ff7a2f'; c.fillRect(p.x - 1.6, p.z - 1.6, 3.2, 3.2); }
    for (const a of this.g.pings) { const k = (performance.now() - a.at) / 2500; if (k < 1) { c.strokeStyle = '#ff5a45'; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.z, 3 + (k * 3 % 1) * 14, 0, 7); c.stroke(); } }
    if (corners) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); corners.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); }
  }
}
