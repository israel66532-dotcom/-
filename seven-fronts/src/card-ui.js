// The card with a question from the country behind the army (rules: src/society.js). A narrow plate at the right edge, where the alert panel stands at other times:
// it never stops the battle, has no key and no voice, and folds to a small tab as long as there is something more urgent to look at.
import { CARDS, TIME, ask, word, meter } from './society.js';
import { ico } from './news.js';
const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }, num = v => Math.round(v).toLocaleString('he');
/** numbers keep their sign on the left, also between Hebrew words */
const chip = ([i, t, g]) => `<span class="${g > 0 ? 'up' : g < 0 ? 'dn' : ''}">${ico(i)}${t.replace(/[+−]?\d+(:\d+)?%?/g, '<bdi dir="ltr">$&</bdi>')}</span>`;
const chips = o => (o.cost ? [['coins', '−' + num(o.cost).replace(/,/g, ''), -1]] : []).concat(o.c, o.r ? [['home', `חוסן ${o.r > 0 ? '+' : '−'}${Math.abs(o.r)}`, o.r]] : []);

export class CardPlate {
  constructor(hud) { this.h = hud; this.g = hud.g; this.el = null; this.id = 0; }
  /** Every frame. Order: alert, power banner, speaker, card. A film stops the whole battle, and the card with it. */
  update() {
    const G = this.g, E = G.sim.econ, S = E?.soc; if (!S) return; S.hold = !!this.h.off?.el || !!G.spk?.playing; const c = G.sim.ended ? null : S.card;
    if (!c) { if (this.el) this.close(); return; } if (this.id !== c.id) this.open(c);
    const w = this.el, al = this.h.root.querySelector('.al'), under = !!al && !al.hidden && al.classList.contains('in'); if (this._f !== c.fold) { this._f = c.fold; w.classList.toggle('fold', c.fold); this.fit(); if (c.fold) this.h.tip(); }
    if (this._u !== under) { this._u = under; w.classList.toggle('side', under); this.fit(); }
    const p = Math.round(c.left / TIME * 200) / 200; if (this._p !== p) this.bar.style.transform = `scaleX(${this._p = p})`;
    this.btns.forEach((b, i) => { const off = (CARDS[c.k].o[i].cost || 0) > G.sim.money; if (b._off !== off) { b._off = off; b.classList.toggle('off', off); b.setAttribute('aria-disabled', off); } });
  }
  open(c) {
    this.el?.remove(); const G = this.g, C = CARDS[c.k]; this.id = c.id; this._f = this._p = this._u = null;
    const w = this.el = el(`<section class="cplate" aria-label="החלטה בעורף"><button type="button" class="cp-h" title="הצגת המקום על המפה"><i>${ico(C.i)}</i><span><b>${C.n}</b><em>${ask(G.sim.econ, c.k)}</em></span></button><div class="cp-o">${C.o.map((o, i) => `<button type="button" data-i="${i}"><b>${o.t}</b><small>${chips(o).map(chip).join('')}</small></button>`).join('')}</div><p>בלי תשובה הנושא נדחה, ואין לכך השפעה</p><u></u></section>`);
    this.bar = w.querySelector('u'); this.btns = [...w.querySelectorAll('.cp-o button')]; w.oncontextmenu = e => e.preventDefault(); w.onpointerdown = e => e.stopPropagation();
    w.querySelector('.cp-h').onclick = () => { G.look(c.x, c.z); G.audio.sfx('click'); };
    const box = w.querySelector('.cp-o'), at = e => { const b = e.target.closest('button'); return b && [b, C.o[b.dataset.i]]; };
    box.onclick = e => { const q = at(e); if (!q) return; const no = G.sim.econCmd('card', [c.k, +q[0].dataset.i]); if (no) { this.h.msg(no, 'bad'); G.audio.sfx('error'); } else G.audio.sfx('click'); };
    box.onpointermove = e => { const q = at(e); q && !this._f ? this.h.tip(q[0], { n: C.n, rows: q[1].cost ? [['coins', num(q[1].cost)]] : null, d: q[1].d + (q[1].r ? ` חוסן העורף ${q[1].r > 0 ? 'עולה' : 'יורד'} ב־${Math.abs(q[1].r)} נקודות.` : ''), e: q[0]._off ? 'אין מספיק תקציב' : '' }) : this.h.tip(); }; box.onpointerleave = () => this.h.tip();
    this.h.root.append(w); this.fit(); G.audio.sfx('ready');
  }
  close() { this.h.root.classList.remove('cp-side'); const w = this.el; this.el = null; this.id = 0; this.h.tip(); w.classList.add('out'); setTimeout(() => w.remove(), 350); }
  /** Under the goals; where the room down to the console is too small, beside them. */
  fit() {
    const w = this.el, g = this.h.root.querySelector('.goals'); if (!w || !g) return; const H = innerHeight / (this.g.uiZ || 1), top = g.offsetTop + g.offsetHeight + 10, side = !this._f && top + w.offsetHeight > H - this.h.rise();
    this.h.root.classList.toggle('cp-side', side || !!this._u); w.style.top = (side ? g.offsetTop : top) + 'px'; w.style.right = (side || this._u ? g.offsetWidth + 22 : 12) + 'px';
  }
  dispose() { this.el?.remove(); this.el = null; }
}

/** the line of the meter in the economy panel */
export function mood(E) { const S = E.soc; if (!S) return ''; const r = Math.round(S.r), p = Math.round((meter(S) - 1) * 100); return `<span class="ecp-r" title="משנה מעט את ההכנסה שתלויה בעובדים. חוזר לאט ל־60, וזז רק בעקבות החלטות">${ico('home')}חוסן העורף: ${word(S.r)} <bdi dir="ltr">${r}</bdi>${p ? ` · הכנסת עובדים <bdi dir="ltr">${p > 0 ? '+' : '−'}${Math.abs(p)}%</bdi>` : ''}${S.why && r !== 60 ? ` · אחרי: ${S.why}` : ''}</span>`; }
