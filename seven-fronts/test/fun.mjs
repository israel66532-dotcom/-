// Rules that keep a battle interesting: waves, large attacks, second act, jets, depots, aid.   node test/fun.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); }, peace = { foes: [], barrage: null, raids: [], outposts: [], wave: [1e9, 1e9, 0], inc: 0, survive: 1e9, goals: [{ t: 'survive', n: '' }] };
const mk = (id, over = {}, diff = 'normal') => { const ev = [], m = { ...MISSIONS.find(m => m.id === id), ...over }, s = new Sim({ mission: m, diff, world: flatWorld(m), seed: 3, on: (...a) => ev.push(a) }); s.ev = ev; return s; }, run = (s, t) => { const e = s.t + t; while (s.t < e - 1e-6) s.step(.05); }, E = (s, k) => s.ev.filter(e => e[0] === k);
{ // guards at their posts do not stop the waves
  const s = mk('leb'); run(s, 200); const w = E(s, 'wave')[0]; ok(w && w[2] > 2, 'a ground wave comes on the Lebanon map', w?.[2]); ok(Number.isFinite(w?.[4]?.x) && w[4].to?.isB, 'it says from where and where to'); }
{ // a large attack is announced a minute ahead
  const s = mk('leb'); s.goals = () => {}; s.t = 610; s.ai.wave = 2; s.ai.next = 655; run(s, 55); ok(E(s, 'assault').length === 1 && !E(s, 'wave').length, 'warning first'); run(s, 8); ok(E(s, 'wave')[0]?.[4].big, 'then the large attack', E(s, 'wave')[0]?.[2]); ok(s.ai.next - s.t > 130, 'and a longer calm', s.ai.next - s.t | 0); }
{ // an F-15 drops everything in one pass and comes home
  const s = mk('gaza', peace), [x, z] = s.m.player, A = s.addB('airbase', x + 30, z, 0, 1, true), T = s.addB('ehq', 60, 120, 1); s.finish(A, { k: 'f15' }); const j = s.ents.at(-1); s.step(.05); s.attack([j], T); run(s, 25); ok(j.st === 'park' && T.hp < T.mhp - 600, 'five bombs, one pass', (T.mhp - T.hp | 0) + ' damage, ' + j.st); ok(j.arm > 0, 'it is being armed again', j.arm | 0); }
{ // Gaza: the second act
  const s = mk('gaza'), kill = k => { for (const e of [...s.ents]) if (e.team === 1 && e.k === k) s.kill(e); }; kill('erocket'); kill('tunnel'); run(s, 2); ok(!s.ended && s.ents.filter(e => e.team === 1 && e.k === 'tunnel').length === 2, 'two new shafts open'); ok(E(s, 'act').length === 1 && s.gs.length === 4, 'a new goal is added'); kill('tunnel'); kill('ehq'); run(s, 2); ok(s.ended?.win, 'then the battle is won', s.ended?.why); }
{ // depots fill again, emergency money comes when nothing can be earned
  const s = mk('gaza', peace); for (const e of s.ents) if (e.def.pile) e.amount = 0; run(s, 60); ok(s.ents.filter(e => e.def.pile).every(e => e.amount > 200 && e.amount < 260), 'an empty depot fills again');
  const g = mk('gaza', { ...peace, survive: 0, foes: [{ k: 'ehq', x: 56, z: 122 }], goals: [{ t: 'kill', k: 'ehq', n: '' }] }); emergency(g); }
function emergency(s) { const c = s.addB('supply', 150, 128, 0, 1, true); run(s, 1); s.addU('truck', 160, 140, 0); run(s, 1); s.money = 100; s.kill(c); for (const e of [...s.ents]) if (e.k === 'truck') s.kill(e); run(s, 1); ok(s.money === 2600, 'emergency money', s.money); run(s, 5); ok(s.money === 2600, 'only once'); }
{ // American aid: money or interceptors
  const s = mk('isr', peace); run(s, 301); const D = s.ents.find(e => e.k === 'irondome' && e.team === 0), m = s.money; D.ammo = 0; ok(s.econCmd('aid') === null && s.money === m + 5000 && D.ammo === 0, 'money, no interceptors'); ok(typeof s.econCmd('aidm') === 'string', 'the other one waits too'); run(s, 720.5); D.ammo = 0; const n = s.money; ok(s.econCmd('aidm') === null && D.ammo === D.def.ad.cap && s.money === n, 'interceptors, no money'); D.ammo = 0; run(s, 6.6); ok(D.ammo >= 9, 'they load twice as fast', D.ammo); }
{ // a captured launcher gives one air strike, whatever the rank
  const s = mk('gaza'), b = s.ents.find(e => e.k === 'erocket'); ok(s.powerState('strike') === -1, 'no strike at the first rank'); s.taken(b); ok(s.powerState('strike') === 0 && s.power('strike', 60, 120) === null && s.powerState('strike') === -1, 'one strike after a capture'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
