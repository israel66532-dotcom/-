// People in the street: a few words at the beach, in the market and between the houses, hurried steps and calls when an alert comes, a sigh of relief
// after it, and the crowd of the demonstration in Kaplan street. Heard only from a low camera and seldom; each line has a small caption at its place.
//   const st = createStreet(game, spk);   st.update(dt) every frame, dt 0 while paused;   st.dispose();
// Places come from game.life.spots = [{ k: 'beach' | 'market' | 'street' | 'shelter' | 'demo', x, z }]; without them from the middles of our towns.
// Volume and switch are those of the speakers. All voices are machine made, nobody real is imitated (tools/speakers, public/CREDITS.txt).
import * as audio from './audio.js';
import DATA from '../assets/speakers/street.bin';
import BANK from '../assets/speakers/street.json';

const HOME = ['gaza', 'leb', 'syr', 'home', 'isr'], hyp = Math.hypot, R = Math.random;      // theatres with towns of ours
const CSS = `.stv{position:absolute;left:0;top:0;z-index:1;pointer-events:none!important;direction:rtl;max-width:260px;padding:4px 11px 5px;background:#10150fd9;color:#fff;font:500 14.5px/1.3 Rubik,Arial,sans-serif;border-radius:3px;box-shadow:0 0 0 1px #d9c79c66,0 3px 10px #0007;opacity:0;transition:opacity .25s;text-align:center;text-wrap:balance;will-change:transform}
.stv::after{content:'';position:absolute;left:50%;bottom:-7px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top:7px solid #10150fd9}.stv.on{opacity:1}`;

export function createStreet(game, spk) {
  const s = game.sim, c = game.c, id = s.m.id, root = spk.el.parentNode, css = document.createElement('style'), caps = new Set(); css.textContent = CSS; document.head.append(css);
  const mine = HOME.includes(id), towns = (s.m.cities || (s.m.towns || []).map(([x, z]) => ({ x, z }))).map(q => ({ k: 'street', x: q.x, z: q.z })), heard = {}, seen = new Map(), later = [];
  let t = 0, acc = 0, next = 14 + R() * 14, crowd = null, chant = -1, gap = 0;
  const spots = k => { const L = (game.life?.spots || []).filter(q => q.k === k); return L.length ? L : k === 'street' || k === 'shelter' ? towns : []; };
  const near = (L, x, z, r) => { let b = null, bd = r; for (const q of L) { const d = hyp(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; };
  /** a caption over a place of the map */
  function caption(text, x, z, dur, lift = 3.2) { const e = document.createElement('div'); e.className = 'stv'; e.textContent = text; root.append(e); const o = { e, x, z, y: game.world.heightAt(x, z) + lift, end: t + dur }; caps.add(o); put(o); void e.offsetWidth; e.classList.add('on'); }
  function put(o) { const z = +root.style.zoom || 1, p = game.proj(o.x, o.y, o.z), low = (innerHeight / z) - (parseFloat(getComputedStyle(root).getPropertyValue('--hh')) || 262) - 16; o.e.style.visibility = p ? '' : 'hidden'; if (p) o.e.style.transform = `translate(${(p[0] / z).toFixed(1)}px,${Math.min(p[1] / z - 9, low).toFixed(1)}px) translate(-50%,-100%)`; }
  /** one line of a kind, the one heard longest ago; false when nothing could be heard there */
  function line(kind, at) {
    if (gap > t) return false; const L = Object.entries(BANK.lines).filter(([, l]) => l.k === kind).sort((a, b) => (heard[a[0]] ?? -R()) - (heard[b[0]] ?? -R())), [name, l] = L[0] || []; if (!name || heard[name] > t - 150) return false;
    const a = R() * 6.28, x = at.x + Math.cos(a) * 1.5, z = at.z + Math.sin(a) * 1.5, v = audio.talk(name, x, z, { gain: kind === 'alert' ? 1 : .85 }); if (!v) return false; heard[name] = t; gap = t + v.dur + .4; caption(l.t, x, z, v.dur + .5); return true;
  }
  function think() {
    const live = spk.enabled && !spk.muted, talks = !!spk.playing; audio.talkVolume(live ? spk.volume * (talks ? .3 : 1) : 0); if (live) audio.talkLoad(BANK.at, DATA);
    const D = s.econ?.demo, A = s.alerts || [];
    // the demonstration: people leave when an alert comes to their city. The recorded chant belongs to Kaplan alone
    const calm = D && (D.city ?? 2) === 2 && !A.some(a => hyp(a.x - D.x, a.z - D.z) < 60) && hyp(c.x - D.x, c.z - D.z) < 170 && live;
    if (calm && !crowd) crowd = audio.talk('demo', D.x, D.z, { loop: true, reach: 2.6, gain: .9, fade: .8 }); else if (!calm && crowd) { crowd.stop(D ? .8 : 2.5); crowd = null; chant = -1; }
    if (crowd) { crowd.move(); const p = crowd.pos, i = BANK.chant.findIndex(([a, b]) => p >= a && p < b); if (i !== chant && i >= 0 && c.d < 95 && audio.talkAt(D.x, D.z, 2.6).g > .2) caption('מרי אזרחי!', D.x, D.z, BANK.chant[i][1] - p, 5); chant = i; }
    if (!mine) return;
    // an alert near the camera: steps, a call, another one; after it the first words outside again
    for (const a of A) if (!seen.has(a)) { seen.set(a, 1); if (hyp(a.x - c.x, a.z - c.z) > 75 || c.d > 85 || (heard['run' + a.id] ?? -99) > t - 40) continue; const p = near(spots('shelter'), c.x, c.z, 60); if (!p) continue; heard['run' + a.id] = t; seen.set(a, p);
      audio.talk(R() < .5 ? 'run_1' : 'run_2', p.x, p.z, { gain: .8 }); later.push([t + .7, 'alert', p], [t + 4.2 + R() * 1.5, 'alert', near(spots('shelter').filter(q => q !== p), c.x, c.z, 60) || p]); }
    for (const [a, p] of seen) if (!A.includes(a)) { seen.delete(a); if (p !== 1) { later.push([t + 3 + R() * 2, 'safe', p]); if (R() < .6) later.push([t + 9 + R() * 3, 'safe', p]); next = Math.max(next, t + 30); } }
    for (let i = later.length - 1; i >= 0; i--) { const [w, k, p] = later[i]; if (t < w) continue; if (t > w + 6 || (k === 'safe' && A.some(a => hyp(a.x - p.x, a.z - p.z) < 70)) || talks && k === 'safe' || line(k, p)) later.splice(i, 1); }
    // everyday words
    if (t < next || talks || A.length || crowd || later.length) return; next = t + 5; if (c.d > 62 || s.heat > .55) return;
    const L = ['beach', 'market', 'street'].map(k => [k, near(spots(k), c.x, c.z, 34)]).filter(q => q[1]); if (!L.length) return;
    const [k, p] = L[R() * L.length | 0]; if (line(k, p)) next = t + 38 + R() * 45;
  }
  return {
    update(dt) { if (dt > 0) { t += dt; if ((acc += dt) > .2) { acc = 0; think(); } } for (const o of caps) { if (t > o.end + .3) { o.e.remove(); caps.delete(o); } else { if (t > o.end) o.e.classList.remove('on'); put(o); } } },
    dispose() { crowd?.stop(.2); audio.talkVolume(0); for (const o of caps) o.e.remove(); caps.clear(); css.remove(); },
  };
}
