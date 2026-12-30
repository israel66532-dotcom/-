// The music: recorded orchestral pieces (assets/music, credits in public/CREDITS.txt [Music]) that stream from files beside the game.
// Plain audio elements, not WebAudio: from a file:// page the audio graph would only get silence out of them.
//
// play('menu' | 'game' | 'victory' | 'defeat' | null)   what the player should hear. In 'game' the mood follows the fighting.
// update(volume 0..1, heat 0..1, paused)                about 16 times a second (audio.js); heat = sim.heat
// pause(on)                                             at once.  state(): for tests
//
// A piece that was cut off by a change of mood goes on from there when its turn comes again, so long battles hear all of it.
// No piece follows itself. A file that cannot be played is left out; without any file there is silence.

const DIR = 'music/', EXT = '.webm';
const POOL = { calm: ['calm_1', 'calm_2', 'calm_3'], tense: ['tense_1', 'tense_2'], battle: ['battle_1', 'battle_2', 'battle_3'] };
const MOODS = ['calm', 'tense', 'battle'];
const UP = [[.2, 1.5], [.6, 9]];        // to tense, to battle: heat above this for so many seconds
const DOWN = [[.08, 14], [.35, 10]];     // back to calm, back to tense: heat below this for so many seconds
const HOLD = 15;                         // a mood lasts at least this long before the music calms down
const REST = [2, 80];                    // after so many battle pieces in a row a tense one gives the ear a rest, for so many seconds
const FADE = { up: 2.2, down: 6, menu: 3, cue: .05, off: 1.2, next: 4, resume: 2 };

let want = null, mood = 0, since = 0, over = 0, under = 0;
let cur = null, last = '', fights = 0, resting = 0, theme = false, cued = '', old = [], out = 0, retry = 0, clock = 0, halted = false;
const bad = new Set(), at = Object.create(null), turn = Object.create(null), log = [];
const now = () => performance.now() / 1000;

export function play(mode) {
  const w = ['menu', 'game', 'victory', 'defeat'].includes(mode) ? mode : null;
  if (w === want) return;
  want = w; cued = '';
  if (w === 'game') { mood = 0; since = over = under = fights = 0; }
  if (w === 'menu') theme = true;       // the theme first, then a quiet piece in turn with it
}

function follow(heat, dt) {
  since += dt;
  over = mood < 2 && heat > UP[mood][0] ? over + dt : 0;
  under = mood > 0 && heat < DOWN[mood - 1][0] ? under + dt : 0;
  if (over && over >= UP[mood][1]) { mood++; since = over = under = 0; } else if (under >= (mood ? DOWN[mood - 1][1] : 1e9) && since > HOLD) { mood--; since = over = under = fights = 0; }
}

/** The next piece of a mood: each comes once, in mixed order, before any comes again. */
function next(k) {
  const ok = POOL[k].filter(n => !bad.has(n)); let q = (turn[k] || []).filter(n => !bad.has(n));
  if (!q.length) q = ok.map(n => [Math.random(), n]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  let i = q.findIndex(n => n !== last); if (i < 0) { q = [...q, ...ok.filter(n => n !== last)]; i = q.findIndex(n => n !== last); }
  if (i < 0) return ok[0] || null;       // the only one left that can be played
  const n = q.splice(i, 1)[0]; turn[k] = q; return n;
}

function fight() {
  const n = fights >= REST[0] ? next('tense') : null; if (n) { fights = 0; resting = REST[1]; return n; }
  fights++; return next('battle');
}

/** Which pieces fit now, and the one to take when the playing one does not. */
function choose() {
  if (want === 'game') { const k = MOODS[mood]; return { fits: n => POOL[k].includes(n) || cur.rest > 0, pick: () => mood === 2 ? fight() : next(k), k }; }
  if (want === 'menu') return { fits: n => n === 'menu' || POOL.calm.includes(n), pick: () => { const t = theme && last !== 'menu' && !bad.has('menu'); theme = !t; return t ? 'menu' : next('calm'); }, k: 'menu' };
  return { fits: n => n === want || cued === want && POOL.calm.includes(n), pick: () => { if (cued !== want) { cued = want; if (!bad.has(want)) return want; } return next('calm'); }, k: want };   // the cue once, then quiet music under the result
}

function start(name, fade, k) {
  const el = new Audio(), v = { name, el, g: 0, up: Math.max(.05, fade), on: false, rest: resting }; resting = 0;
  el.preload = 'auto'; el.volume = 0;
  el.onplaying = () => { v.on = true; }; el.onerror = () => { bad.add(name); if (cur === v) cur = null; drop(v); };
  el.src = DIR + name + EXT; if (at[name]) { el.currentTime = at[name]; at[name] = 0; }
  cur = v; last = name; log.push([+clock.toFixed(1), k, name]); if (log.length > 200) log.shift();
  go(v);
}
function go(v) { if (halted) return; const p = v.el.play(); if (p) p.catch(e => { if (e.name === 'NotAllowedError') retry = 1; else if (e.name === 'NotSupportedError') v.el.onerror?.(); }); }
function drop(v) { v.el.onerror = v.el.onplaying = null; old = old.filter(o => o !== v); v.el.pause(); v.el.removeAttribute('src'); v.el.load(); }
function leave(fade) {
  const v = cur; if (!v) return; cur = null; const left = v.el.duration - v.el.currentTime;
  at[v.name] = left > 40 && POOL.calm.concat(POOL.tense, POOL.battle).includes(v.name) ? v.el.currentTime : 0;
  v.from = v.g; v.down = Math.max(.05, fade); old.push(v);
}

export function pause(on) {
  if (halted === !!on) return; halted = !!on;
  for (const v of [cur, ...old]) if (v) halted ? v.el.pause() : go(v);
}

let t0 = 0, was = null, wasMood = 0;
export function update(volume, heat, paused) {
  const t = now(), dt = Math.min(1.5, t0 ? t - t0 : 0); t0 = t;
  if (paused !== halted) pause(paused);
  if (halted) return;
  clock += dt; out += (volume - out) * (1 - Math.exp(-dt / .12));
  if (want === 'game') follow(heat, dt); if (cur?.rest) cur.rest = Math.max(0, cur.rest - dt);
  if (retry > 0 && cur && (retry -= dt) <= 0) go(cur);
  if (!want) { if (cur) leave(FADE.off); } else {
    const c = choose(), moved = was !== want || wasMood !== mood;
    if (cur && !c.fits(cur.name)) {
      const f = want === 'game' ? was !== want ? FADE.menu : mood > wasMood ? FADE.up : FADE.down : want === 'menu' ? FADE.menu : FADE.cue;
      leave(want === 'game' || want === 'menu' ? f : 1.5); const n = c.pick(); if (n) start(n, f, c.k);
    } else if (cur && cur.el.duration - cur.el.currentTime < FADE.next + 1) {     // the piece ends (its own fade is in the file): the next one comes in over it
      const n = c.pick(); if (n) { const v = cur; cur = null; at[v.name] = 0; v.from = v.g; v.tail = true; old.push(v); start(n, FADE.next, c.k); } else if (cur.el.ended) { drop(cur); cur = null; }
    } else if (!cur) { const n = c.pick(); if (n) start(n, want === 'victory' || want === 'defeat' ? FADE.cue : moved ? FADE.menu : FADE.resume, c.k); }
  }
  was = want; wasMood = mood;
  if (cur) { if (cur.on) cur.g = Math.min(1, cur.g + dt / cur.up); cur.el.volume = level(cur.g); }
  for (const v of [...old]) { if (!v.tail) v.g = Math.max(0, v.g - dt / v.down * v.from); v.el.volume = level(v.g); if (v.g <= 0 || v.el.ended) drop(v); }
}
const level = g => Math.max(0, Math.min(1, out * Math.sin(g * Math.PI / 2)));

export const state = () => ({ want, mood: MOODS[mood], name: cur?.name || null, time: cur?.el.currentTime || 0, volume: cur?.el.volume || 0, playing: !!cur && !cur.el.paused, fading: old.map(v => v.name), bad: [...bad], log: log.slice(), clock });
