// The opening film: a full-screen video over the title menu, and the attract mode that plays it again when nobody touches the title screen.
// It can never hold the player up: a film that is missing, does not start or gets stuck ends by itself and the menu is there.

const FADE = 450, START = 6000, STUCK = 5000;     // ms: fade in and out; the longest wait for the first picture; the longest standstill
let showing = null;

/**
 * film(root, { src, volume, onEnd }) -> { stop(), get on() }
 * root: where the layer is put (document.body). src: address of the video. volume 0..1. onEnd(skipped) is called exactly once, when the fade out begins.
 */
export function film(root, { src = 'film.webm', volume = 0.8, onEnd } = {}) {
  if (showing) showing.stop();
  const box = document.createElement('div'), v = document.createElement('video'), hint = document.createElement('p'), born = performance.now(), un = [];
  box.dir = 'rtl'; box.style.cssText = `position:fixed;inset:0;z-index:900;background:#000;cursor:none;opacity:0;transition:opacity ${FADE}ms`;
  v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;pointer-events:none'; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
  hint.textContent = 'לחיצה או מקש כלשהו לדילוג'; hint.style.cssText = 'position:absolute;inset-inline:0;bottom:3.2vh;margin:0;text-align:center;font:500 max(13px,1.7vh) Rubik,Arial,sans-serif;color:#d9c79c;opacity:0;transition:opacity .8s;pointer-events:none';
  box.append(v, hint);
  let over = false, last = 0, moved = born, begun = false;
  const on = (t, e, f, o) => { t.addEventListener(e, f, o); un.push(() => t.removeEventListener(e, f, o)); };
  const end = skipped => {
    if (over) return; over = true; if (showing === self) showing = null; clearInterval(watch); un.forEach(f => f()); box.style.pointerEvents = 'none'; box.style.opacity = 0;
    // the sound goes down with the picture, then the video is let go of completely
    const t0 = performance.now(), v0 = v.volume, down = () => { const k = Math.min(1, (performance.now() - t0) / FADE); try { v.volume = v0 * (1 - k); } catch { /* gone */ } if (k < 1) setTimeout(down, 30); else { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* gone */ } box.remove(); } }; down();
    try { onEnd?.(!!skipped); } catch (e) { console.error('film', e); }
  };
  const self = { stop: () => end(true), get on() { return !over; } }; showing = self;
  const skip = e => { if (e.type === 'keydown') { if (e.repeat || /^(F\d+|Control|Shift|Alt|Meta|AudioVolume.*|Media.*)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); } if (performance.now() - born > 350) end(true); };
  on(window, 'keydown', skip, true); on(box, 'pointerdown', skip); on(box, 'contextmenu', e => e.preventDefault());
  on(v, 'ended', () => end(false)); on(v, 'error', () => end(false));
  on(v, 'playing', () => { if (begun) return; begun = true; box.style.opacity = 1; setTimeout(() => { if (!over) hint.style.opacity = .8; }, 1600); setTimeout(() => { hint.style.opacity = 0; }, 6500); });
  on(box, 'pointermove', () => { if (begun && performance.now() - born > 6500) { hint.style.opacity = .8; clearTimeout(self.h); self.h = setTimeout(() => { hint.style.opacity = 0; }, 1500); } });
  on(document, 'visibilitychange', () => { if (document.hidden) v.pause(); else { moved = performance.now(); v.play().catch(() => end(false)); } });
  const watch = setInterval(() => { const n = performance.now(); if (document.hidden) { moved = n; return; } if (v.currentTime !== last) { last = v.currentTime; moved = n; } if (n - moved > (begun ? STUCK : START)) end(false); }, 500);
  root.append(box); v.volume = Math.min(1, Math.max(0, +volume || 0)); v.src = src;
  // a browser that allows no sound before the first click shows the film silently; Electron plays it with sound
  v.play().catch(() => { if (over) return; v.muted = true; v.play().catch(() => end(false)); });
  return self;
}

/**
 * Attract mode. attract({ ready, play, after }) -> { dispose() }: when ready() has held for `after` seconds without any input, play() is called;
 * the next count starts when ready() holds again (ready must be false while the film runs).
 */
export function attract({ ready, play, after = 90 }) {
  let t = performance.now(); const touch = () => { t = performance.now(); }, E = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']; E.forEach(e => window.addEventListener(e, touch, { passive: true, capture: true }));
  const k = setInterval(() => { if (document.hidden || !document.hasFocus() || !ready()) return touch(); if (performance.now() - t > after * 1000) { touch(); play(); } }, 1000);
  return { dispose() { clearInterval(k); E.forEach(e => window.removeEventListener(e, touch, { capture: true })); } };
}
