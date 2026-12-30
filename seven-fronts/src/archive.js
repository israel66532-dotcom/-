// The archive: authentic recordings of public figures, only here in the menu and never inside a battle. The words are as they were spoken;
// a clip is one uninterrupted stretch of the original, the picture is only framed closer on the speaker. The list is data in archive-clips.js.
import { CLIPS, EVENTS } from './archive-clips.js';
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dur = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
/** archive(root, { volume, onOpen, onEnd, click }) puts the window over the menu. */
export function archive(root, { volume = .8, onOpen, onEnd, click } = {}) {
  const box = document.createElement('div'), who = [...new Set(CLIPS.map(c => c.who))]; let at = -1; box.className = 'veil arc-v';
  box.innerHTML = `<div class="dlg arc"><div><h2>ארכיון</h2><p class="arc-n">הקלטות אמיתיות, בקול ובתמונה המקוריים. הן אינן חלק מהעלילה: המשחק בדיוני, ומי שנראה כאן לא קשור אליו ולא תומך בו.</p>
    <div class="arc-g"><div class="arc-l">${who.map(w => `<h3>${esc(w)}</h3>${CLIPS.map((c, i) => c.who === w ? `<button type="button" data-i="${i}"><b>${esc(c.n)}</b><small>${esc(EVENTS[c.ev].date)} · <bdi dir="ltr">${dur(c.len)}</bdi></small></button>` : '').join('')}`).join('')}</div>
    <div class="arc-p"><div class="arc-s"><video playsinline preload="none" disablepictureinpicture></video><p class="arc-c" aria-live="polite"></p></div><div class="arc-i"></div></div></div><button class="btn" data-x="ok" type="button">סגור</button></div></div>`;
  const q = s => box.querySelector(s), v = q('video'), cap = q('.arc-c'), info = q('.arc-i'); v.volume = Math.min(1, Math.max(0, volume));
  const play = i => {
    const c = CLIPS[i], e = EVENTS[c.ev]; at = i; box.querySelectorAll('[data-i]').forEach(b => b.classList.toggle('on', +b.dataset.i === i)); cap.textContent = ''; v.src = 'film/' + c.f + '.webm'; v.play().catch(() => {});
    info.innerHTML = `<b>${esc(c.who)}, ${esc(e.role[c.who])}</b><span>${esc(e.n)}, ${esc(e.date)}</span><span>מקור: ${esc(e.src)}. ${c.near ? 'התמונה קורבה אל הדובר. ' : ''}הדברים לא נחתכו. תרגום: המשחק.</span>`;
  };
  v.ontimeupdate = () => { const c = CLIPS[at], l = c?.t.findLast(x => x[0] <= v.currentTime + .05); const t = l ? l[1] : ''; if (cap.textContent !== t) cap.textContent = t; };
  v.onclick = () => (v.paused ? v.play() : v.pause()); v.onerror = () => { if (at >= 0) cap.textContent = 'הקטע לא נמצא. עדכון של המשחק יוריד אותו.'; };
  const close = () => { v.pause(); v.onerror = null; v.removeAttribute('src'); v.load(); box.remove(); onEnd?.(); };
  box.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { click?.(); play(+b.dataset.i); } else if (e.target.closest('[data-x]')) { click?.(); close(); } };
  root.append(box); onOpen?.(); q('[data-i]').focus(); return { close };
}
