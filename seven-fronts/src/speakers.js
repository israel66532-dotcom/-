// The speakers: now and then a small broadcast window at the side shows a person talking about what just happened.
// All people, names and voices are fictional. Clips: assets/speakers/*.webm, copied to dist/speakers (how they are made: tools/speakers/PROGRESS.md).
//   const spk = new Speakers(ui, { volume: .8, enabled: true, onDuck: on => ..., gap: 100, base: 'speakers/' });
//   spk.say('front', { f: 'leb' });   spk.pause(true);   spk.stop();   spk.enabled = false;   spk.dispose();
import M from '../assets/speakers/manifest.json';
import { ico } from './news.js'; import { list } from './myclips.js';

// 5 breaks in at once; 4 does not wait for the gap; 3 waits its turn for a while; 1 and 2 are dropped when it is not the moment
const PRIO = { victory: 5, defeat: 5, start: 4, front_first: 4, front: 4, base_attack: 4, ceasefire: 4, op_launcher: 4, op_jet_lost: 4, op_home_low: 4, op_pilot_saved: 3, op_b2_ready: 3, op_site_down: 3, aid_approved: 3, aid_arrived: 3, aid_delayed: 3, news_war: 4, news_sea: 4, news_town: 4, news_front: 3, news_econ: 2, home_hit: 3, city_low: 3, barrage_first: 3, demo: 3, barrage_heavy: 3, big_attack: 3, warn_iran: 3, address_war: 3, address_reserve: 2, enemy_threat: 2, news_ar: 2, rank: 2, economy_hurt: 2, economy_ok: 2, barrage_clean: 1, barrage_over: 1 };
const WAIT = 30, BREATH = 12, AGAIN = 720;      // seconds: a line waits this long for its turn; quiet after any clip; before the same clip may come back
export const SPEAKER_EVENTS = Object.keys(PRIO);

const CSS = `
.spk{position:absolute;left:0;bottom:calc(var(--hh,262px) + 46px);width:384px;z-index:5;pointer-events:none!important;transform:translateX(-104%);visibility:hidden;transition:transform .46s cubic-bezier(.16,.84,.3,1),visibility 0s .46s;direction:rtl;font-family:Rubik,Arial,sans-serif;color:var(--ink,#f1ead2);--c:var(--sand,#d9c79c)}
.spk.in{transform:none;visibility:visible;transition-delay:0s}
.spk.low{width:324px;bottom:calc(var(--hh,244px) + 40px)}
.spk-v{position:relative;margin:0 8px;aspect-ratio:380/232;background:#0a0d0a;box-shadow:0 8px 26px #000a}
.spk-v::after{content:'';position:absolute;inset:-7px;border:0 solid transparent;border-image:var(--i-thin) 32/16px}
.spk video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .25s}.spk video.on{opacity:1}
.spk-t{position:absolute;top:9px;right:10px;height:23px;display:flex;align-items:center;gap:7px;padding:0 9px;background:#0d110ecc;font-size:13px;font-weight:500;z-index:1}
.spk-t i{width:8px;height:8px;border-radius:50%;background:var(--c);animation:spk-b 1.4s steps(2,jump-none) infinite}@keyframes spk-b{to{opacity:.25}}
.spk-g{position:absolute;left:10px;bottom:28px;font-size:12px;color:#fff;opacity:.72;text-shadow:0 1px 3px #000,0 0 2px #000;z-index:1}
.spk-k{position:absolute;top:8px;left:9px;display:flex;gap:4px;z-index:2}.spk-k button{pointer-events:auto;width:30px;height:26px;display:grid;place-items:center;background:#0d110ecc;color:var(--ink,#f1ead2);font-size:15px}.spk-k button:hover{background:#2b3126;color:#ffe3a0}.spk-k button:focus-visible{outline:2px solid var(--hot,#ff7a2f);outline-offset:1px}.spk-k .off{color:#ff9a8a}
.spk-n{position:relative;z-index:2;margin:-23px 20px 0;height:46px;display:flex;align-items:center;gap:11px;padding:0 15px 1px;border:0 solid transparent;border-image:var(--i-thin) 32 fill/16px;white-space:nowrap}
.spk-n::before{content:'';width:4px;height:25px;background:var(--c);flex:none}.spk-n b{font:700 29px/1 Karantina,Rubik,sans-serif;color:#fff;letter-spacing:.2px}.spk-n span{font-size:14px;color:var(--c);overflow:hidden;text-overflow:ellipsis}
.spk-s{margin:-12px 13px 0;padding:18px 16px 11px;min-height:76px;display:grid;align-items:center;background:#0d110ef0;box-shadow:0 0 0 1.5px #8b9189,0 0 0 2.5px #1b201b,0 8px 20px #0008;font-size:17px;line-height:1.34;font-weight:500;color:#fff;text-align:start;text-wrap:pretty}
.spk-s p{margin:0;animation:spk-s .25s}@keyframes spk-s{from{opacity:0}}
.spk-s small{justify-self:start;margin:-5px 0 1px;font-size:12.5px;line-height:1.2;font-weight:500;color:var(--c)}
.spk-p{height:3px;margin:0 13px;background:#1b201b;overflow:hidden}.spk-p u{display:block;height:100%;background:var(--c);transform-origin:right;transform:scaleX(0)}
.spk.enemy{--c:#ff8a5c}.spk.ops{--c:#8ccbe8}.spk.usa{--c:#a9c8f0}.spk.arab{--c:#7fdcd6}
.spk.mine{--c:#d9c79c}.spk.mine .spk-g,.spk.mine .spk-s{display:none}
.spk.anchor,.spk.man,.spk.field{--c:#ffb648}
.spk.head .spk-g{bottom:58px;left:16px}.spk-h{position:absolute;left:10px;right:10px;bottom:17px;height:36px;display:none;align-items:center;z-index:1;font-size:17px;font-weight:600;color:#2a0e26;background:#faeed6;white-space:nowrap;overflow:hidden}
.spk.head .spk-h{display:flex;opacity:0;transform:translateX(18px)}.spk.head.up .spk-h{opacity:1;transform:none;transition:opacity .3s,transform .4s cubic-bezier(.16,.84,.3,1)}
.spk-h b{align-self:stretch;display:grid;place-items:center;padding:0 12px;margin-left:12px;background:#4a1540;color:#ffb648;font-weight:600}.spk-h span{overflow:hidden;text-overflow:ellipsis}
.spk.low .spk-h{font-size:15.5px;height:31px}
.spk.low .spk-s{font-size:15.5px;min-height:66px}.spk.low .spk-n b{font-size:25px}.spk.low .spk-n span{font-size:13px}
@media(max-height:700px){.spk-s{display:none}}
@media(prefers-reduced-motion:reduce){.spk,.spk.head.up .spk-h{transition:none}.spk-t i,.spk-s p{animation:none}}`;
const SND = ['M15 8a5 5 0 0 1 0 8M17.7 5a9 9 0 0 1 0 14M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.500a.8 .8 0 0 1 1.500 .5v14a.8 .8 0 0 1 -1.500 .5l-3.500 -4.500', 'M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.500a.8 .8 0 0 1 1.500 .5v14a.8 .8 0 0 1 -1.500 .5l-3.500 -4.500M16 10l4 4m0 -4l-4 4'];   // Tabler Icons: volume, volume-off
const svg = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, node = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };

export class Speakers {
  /** root: the interface layer. volume 0..1. onDuck(true|false): lower and restore the other sounds. onMute(bool): the player pressed the sound button. */
  constructor(root, { volume = .8, enabled = true, onDuck = null, onMute = null, gap = 100, base = 'speakers/', muted = false } = {}) {
    Object.assign(this, { gap, base, onDuck, onMute }); this._on = enabled; this._vol = volume; this._mute = muted; this.t = 0; this.last = -1e9; this.at = {}; this.n = {}; this.q = null; this.now = null; this.paused = false; this.duck = false;
    this.css = document.createElement('style'); this.css.textContent = CSS; document.head.append(this.css);
    this.el = node(`<section class="spk" aria-label="דוברים"><div class="spk-v"><video playsinline disablepictureinpicture preload="auto"></video><span class="spk-t"><i></i><em style="font-style:normal"></em></span><span class="spk-g">הדמיה</span><div class="spk-h"><b>מבזק</b><span></span></div><div class="spk-k"><button type="button" data-k="x" title="סגירה" aria-label="סגירת החלון">${ico('x')}</button><button type="button" data-k="m" title="השתקת הדוברים" aria-label="השתקת הדוברים"></button></div></div><div class="spk-n"><b></b><span></span></div><div class="spk-s" aria-live="polite"></div><div class="spk-p"><u></u></div></section>`);
    const q = s => this.el.querySelector(s); this.v = q('video'); this.tag = q('.spk-t em'); this.nm = q('.spk-n b'); this.rl = q('.spk-n span'); this.sb = q('.spk-s'); this.hd = q('.spk-h span'); this.bar = q('.spk-p u'); this.mb = q('[data-k=m]'); root.append(this.el);
    const click = e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.k === 'x') this.close(); else { this.muted = !this._mute; this.onMute?.(this._mute); } };
    this.el.addEventListener('click', click); this.el.addEventListener('pointerdown', e => e.stopPropagation()); this.el.oncontextmenu = e => e.preventDefault();
    this.v.onended = () => this.close(); this.v.onerror = () => { if (this.now && this.v.getAttribute('src')) this.close(); }; this.v.onplaying = () => this.v.classList.add('on');
    this.sound(); this.own = []; this.ownAt = 75; this.calm = true; list().then(L => { this.own = L.sort(() => Math.random() - .5); }); this.clock = performance.now(); this.timer = setInterval(() => this.tick(), 100);
  }
  get enabled() { return this._on; } set enabled(v) { this._on = !!v; if (!v) this.stop(); }
  get volume() { return this._vol; } set volume(v) { this._vol = Math.min(1, Math.max(0, +v || 0)); this.sound(); }
  get muted() { return this._mute; } set muted(v) { this._mute = !!v; this.sound(); this.ducking(); }
  get playing() { return this.now?.id || null; }
  sound() { this.v.volume = this._vol; this.v.muted = this._mute || !this._vol; this.mb.innerHTML = svg(SND[this.v.muted ? 1 : 0]); this.mb.classList.toggle('off', this.v.muted); this.mb.setAttribute('aria-pressed', this.v.muted); }
  ducking() { const on = !!this.now && !this.paused && !this.v.muted; if (on !== this.duck) { this.duck = on; this.onDuck?.(on); } }

  /** picks the least used clip of an event that fits ctx ({ m: theatre id, f: front id }); null when all were heard lately */
  pick(ev, ctx) {
    const L = M.clips.filter(c => c.ev === ev && Object.entries(c.when || {}).every(([k, v]) => k[0] === '!' ? ctx[k.slice(1)] !== v : ctx[k] === v) && !(this.t - (this.at[c.id] ?? -1e9) < AGAIN)); if (!L.length) return null;
    const m = Math.min(...L.map(c => this.n[c.id] || 0)), B = L.filter(c => (this.n[c.id] || 0) === m); return B[Math.random() * B.length | 0];
  }
  /** Returns true when the line is heard now or waits for its turn. force: for tests, plays a clip id at once. */
  say(ev, ctx = {}, force = false) {
    if (force) { const c = M.clips.find(c => c.id === ev) || this.pick(ev, ctx); if (c) this.play(c, 9); return !!c; }
    if (!this._on || !PRIO[ev]) return false; const p = PRIO[ev], c = this.pick(ev, ctx); if (!c) return false;
    if (this.free(p)) { this.play(c, p); return true; }
    if (p < 3 || this.q && this.q.p > p) return false; this.q = { ev, ctx, p, born: this.t }; return true;
  }
  free(p) { return this.now ? p >= 5 && this.now.p < 5 || p >= 3 && !!this.now.own : p >= 5 || this.t - this.last >= (p >= 4 ? BREATH : this.gap); }
  play(c, p) {
    if (this.now) this.close(true); const w = c.own ? { place: 'ארכיון', name: c.n, role: 'מהקטעים שלך' } : M.who[c.who]; this.now = { ...c, p }; this.at[c.id] = this.t; this.n[c.id] = (this.n[c.id] || 0) + 1; this.cue = -1; if (this.q?.ev === c.ev) this.q = null;
    clearTimeout(this.wipe); this.el.className = 'spk ' + (c.own ? 'mine' : c.who) + (innerHeight <= 820 ? ' low' : '') + (c.head ? ' head' : ''); this.hd.textContent = c.head || ''; this.tag.textContent = w.place; this.nm.textContent = w.name; this.rl.textContent = w.role; this.sb.replaceChildren(); this.bar.style.transform = 'scaleX(0)';
    const v = this.v; v.classList.remove('on'); this.free1(); v.src = c.own ? this.url = URL.createObjectURL(c.own.blob) : this.base + c.id + '.webm'; this.sound(); void this.el.offsetWidth; this.el.classList.add('in'); this.started = false;
    clearTimeout(this.go); this.go = setTimeout(() => { this.started = true; if (this.now && !this.paused) this.run(); }, 260);   // speaks once the window has come in
    this.ducking(); this.subs();
  }
  run() { const v = this.v, id = this.now?.id; v.play().catch(e => { if (e.name === 'NotAllowedError' && !v.muted && this.now?.id === id) { v.muted = true; v.play().catch(() => this.close()); } }); }
  free1() { if (this.url) URL.revokeObjectURL(this.url); this.url = null; }
  subs() { const c = this.now; if (!c || c.own) return; const t = this.v.currentTime || 0; let k = 0; while (k + 1 < c.subs.length && t >= c.subs[k + 1][0]) k++; if (k !== this.cue) { this.cue = k; if (c.head && k > 0) this.el.classList.add('up'); const p = document.createElement('p'); p.textContent = c.subs[k][1]; const w = M.who[c.who]; this.sb.replaceChildren(p); if (w.tr) this.sb.prepend(node(`<small>תרגום מ${w.tr}</small>`)); } this.bar.style.transform = `scaleX(${Math.min(1, t / c.dur).toFixed(3)})`; }
  tick() {
    const n = performance.now(), d = Math.min(.5, (n - this.clock) / 1000); this.clock = n; if (this.paused) return; this.t += d;
    if (this.now) { this.subs(); this.now.up = (this.now.up || 0) + d; if (this.now.up > this.now.dur + (this.now.own ? 1 : 8)) this.close(); return; }                    // a clip that never loads does not stay
    if (this.q) { if (this.t - this.q.born > WAIT) this.q = null; else if (this.free(this.q.p)) { const q = this.q, c = this.pick(q.ev, q.ctx); this.q = null; if (c) this.play(c, q.p); } }
    else if (this.own.length && this._on && this.calm && this.t > this.ownAt && this.t - this.last > 45) { const c = this.own.shift(); this.own.push(c); this.ownAt = this.t + 210; this.play({ id: 'own' + c.id, own: c, n: c.n, dur: Math.min(c.len, 45), subs: [] }, 1); }
  }
  /** with the pause of the game */
  pause(on) { on = !!on; if (this.paused === on) return; this.paused = on; this.clock = performance.now(); if (this.now && this.started) on ? this.v.pause() : this.run(); this.ducking(); }
  close(cut) { if (!this.now) return; this.now = null; this.last = this.t; clearTimeout(this.go); this.v.pause(); this.ducking(); if (cut) return; this.el.classList.remove('in'); this.wipe = setTimeout(() => { if (!this.now) { this.v.removeAttribute('src'); this.v.load(); } }, 600); }
  stop() { this.q = null; this.close(); }
  /** a new battle: everything may be heard again, the usage counts stay so that the wordings keep changing */
  reset() { this.stop(); this.at = {}; this.last = -1e9; this.t = 0; this.ownAt = 75; this.paused = false; }
  dispose() { this.stop(); this.free1(); clearInterval(this.timer); clearTimeout(this.wipe); this.v.removeAttribute('src'); this.v.load(); this.el.remove(); this.css.remove(); }
}
