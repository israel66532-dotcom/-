// The music director (src/score.js) against real battles of the scripted commander, with a pretended clock and player.
// node test/music.mjs [missions]
import { readdirSync, readFileSync } from 'node:fs';
let clock = 0, live = 0, most = 0, made = 0; const LEN = { menu: 183, calm_1: 141, calm_2: 199, calm_3: 245, tense_1: 237, tense_2: 206, battle_1: 185, battle_2: 197, battle_3: 179, victory: 28, defeat: 46 }, broken = new Set(), all = new Set();
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock * 1000 }, configurable: true });
globalThis.Audio = class {
  constructor() { made++; all.add(this); this.volume = 0; this.pos = 0; this.paused = true; } set src(v) { this.name = v.slice(6, -5); live++; most = Math.max(most, live); } get duration() { return broken.has(this.name) ? NaN : LEN[this.name]; } get currentTime() { return this.pos; } set currentTime(v) { this.pos = v; }
  get ended() { return this.pos >= this.duration; } play() { this.paused = false; if (broken.has(this.name)) queueMicrotask(() => this.onerror?.()); else queueMicrotask(() => this.onplaying?.()); return Promise.resolve(); } pause() { this.paused = true; } removeAttribute() { live--; all.delete(this); } load() {}
  static run(dt) { for (const a of all) if (!a.paused) a.pos = Math.min(a.duration || 0, a.pos + dt); }
};
const score = await import('../src/score.js'), { Sim } = await import('../src/sim.js'), { MISSIONS } = await import('../src/data.js'), { bot, flatWorld } = await import('./sim.mjs');
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
const tick = async (heat = 0, paused = false) => { clock += .05; Audio.run(.05); score.update(.35, heat, paused); await null; }, run = async (s, h, p) => { for (let i = 0; i < s * 20; i++) await tick(h, p); }, S = () => score.state();
const from = n => S().log.slice(n).map(x => x[2]), nolog = () => S().log.length;
ok('every piece has its file', readdirSync('assets/music').sort().join() === Object.keys(LEN).sort().map(n => n + '.webm').join()); ok('and its credit', Object.keys(LEN).every(n => readFileSync('public/CREDITS.txt', 'utf8').includes(`[${n}]`)));
score.play('menu'); await run(900); ok('menu: theme and quiet pieces in turn', from(0).every((n, i) => (n === 'menu') === (i % 2 === 0)), from(0).join(' '));
score.play('game'); await run(20, 0); ok('calm', S().name.startsWith('calm')); await run(3, .3); ok('tension after 1.5 s', S().name.startsWith('tense')); await run(10, .8); ok('battle after 9 s', S().name.startsWith('battle')); await run(4, 1); ok('full volume', Math.abs(S().volume - .35) < .01 && !S().fading.length, S().volume);
let k = nolog(); for (let i = 0; i < 20; i++) { await run(4, .1); await run(2, .7); } ok('two minutes of short lulls do not flip it', nolog() === k); await run(11, 0); ok('then tension', S().name.startsWith('tense')); await run(20, 0); ok('then calm', S().name.startsWith('calm'));
k = nolog(); await run(1200, 1); { const L = S().log.slice(k), t = L.findIndex(x => x[2].startsWith('tense') && x[1] === 'battle'); ok('a rest of 80 s after two battle pieces', t === 3 && Math.abs(L[4][0] - L[3][0] - 80) < 1, L.map(x => x.join(':')).join(' ')); } await run(12, 0); await run(20, 0);
const before = S().name; await run(5, 0, true); ok('pause stops it', !S().playing && S().name === before); await run(1); ok('and it goes on', S().playing && S().name === before);
score.play('victory'); await run(1); ok('victory cue', S().name === 'victory' && S().volume > .3); await run(40); ok('quiet music after it', S().name.startsWith('calm'), S().name); score.play('menu'); score.play('game'); await run(1); score.play('defeat'); await run(1); ok('defeat cue', S().name === 'defeat'); score.play(null); await run(3); ok('null is silence', !S().name && !live); score.play('menu'); await run(5);
for (const m of MISSIONS.filter(m => !process.argv[2] || process.argv[2].includes(m.id))) {
  const s = new Sim({ mission: m, diff: 'normal', world: flatWorld(m), seed: 1 }), b = bot(s), n0 = nolog(), use = { calm: 0, tense: 0, battle: 0 }; let last = '', flips = 0, mood = 'calm'; score.play('menu'); await run(1); score.play('game');
  while (!s.ended && s.t < 1200) { s.step(.05); b(); await tick(s.heat); const q = S().mood; use[q] += .05; if (q !== mood) { flips++; mood = q; } }
  const L = S().log.map(x => x[2]); let rep = 0; for (const x of L) { if (x === last) rep++; last = x; }
  ok(m.id.padEnd(5), !rep && flips / (s.t / 60) < 3, `${(s.t / 60).toFixed(1)} min, calm/tension/battle ${Object.values(use).map(v => Math.round(v / s.t * 100)).join('/')} %, changes of mood per minute ${(flips / s.t * 60).toFixed(1)}, pieces ${S().log.slice(n0).length}`);
}
['battle_1', 'battle_2', 'battle_3', 'tense_1'].forEach(n => broken.add(n)); score.play('menu'); await run(2); score.play('game'); await run(10, 0); await run(230, .4); await run(230, .4); ok('one broken file: the other one plays', S().bad.includes('tense_1') && S().name === 'tense_2' && S().playing, S().bad); broken.add('tense_2'); await run(300, 1); ok('no usable file: silence', !S().name && S().mood === 'battle', S().bad); await run(60, 0); ok('and music again later', S().name?.startsWith('calm'));
ok('never more than 4 players at once', most <= 4, most + ' of ' + made); process.exit(bad ? 1 : 0);
