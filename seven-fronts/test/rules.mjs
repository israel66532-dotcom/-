// Small rules that once went wrong: node test/rules.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS, BLDS, UNITS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
const quiet = id => { const M = MISSIONS.find(m => m.id === id), ev = [], s = new Sim({ mission: { ...M, foes: [], barrage: null, raids: [], outposts: [], wave: [1e9, 1e9, 0], inc: 0, survive: 1e9, goals: [{ t: 'survive', n: '' }] }, world: flatWorld(M), on: (k, ...a) => ev.push([k, ...a]) }); s.ev = ev; s.seen.fill(1); s.money = 1e5; return s; };
const run = (s, t, f) => { const e = s.t + t; while (s.t < e - 1e-6) { s.step(.05); f?.(); } }, spot = (s, k, x, z) => { for (let r = 0; r < 60; r++) { const X = x + Math.cos(r * 2.4) * r * .8, Z = z + Math.sin(r * 2.4) * r * .8; if (!s.canPlace(k, X, Z)) return [X, Z]; } };
const jet = Object.keys(UNITS).find(k => UNITS[k].kind === 'jet' && !UNITS[k].e), live = b => b.jets.filter(j => j && !j.dead).length;
{ // 1: jets without a base
  for (const how of ['sell', 'kill']) { const s = quiet('gaza'), [x, z] = s.m.player, A = s.addB('airbase', x + 30, z, 0, 1, true), B = s.addB('airbase', x, z - 40, 0, 1, true), J = [0, 1, 2].map(() => { s.finish(A, { k: jet }); return s.ents.at(-1); });
    s.finish(B, { k: jet }); s.finish(B, { k: jet }); s.enqueue(B, jet); for (const j of J) { j.st = 'out'; j.o = 'move'; j.dest = [x, z - 60]; j.loit = 5; j.y += 12; } run(s, 1); if (how === 'sell') s.sell(A); else s.kill(A); let e = ''; try { run(s, 90); } catch (q) { e = q.message; }
    ok(!e && live(B) === 4 && B.jets.every(j => !j || j.dead || B.jets.filter(o => o === j).length === 1), how + ': flying jets take only stands nobody waits for', e || live(B) + ' jets'); }
  const s = quiet('gaza'), [x, z] = s.m.player, A = s.addB('airbase', x + 30, z, 0, 1, true); for (let i = 0; i < 4; i++) s.finish(A, { k: jet }); const m = s.money, n = s.ents.length; s.finish(A, { k: jet }); ok(s.money === m + UNITS[jet].cost && s.ents.length === n, 'no stand left: the money comes back');
  const r = s.sell(A); ok(typeof r === 'string' && !A.dead && s.ev.some(e => e[0] === 'msg' && e[1] === r), 'an airbase with parked jets is not sold', r);
}
{ // 2: bulldozers
  const s = quiet('isr'), d = s.ents.find(e => e.jobs && !e.dead), home = s.ents.filter(e => e.def.civ).sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z))[0];
  for (const e of s.ents) if (e.def.civ && Math.hypot(e.x - home.x, e.z - home.z) < 40) e.hp *= .5; const p = s.nav.near(home.x, home.z); d.x = p[0]; d.z = p[1]; run(s, 10); ok(!d.jobs.length, 'a bulldozer leaves the homes of a town to its people', d.jobs.length);
  s.assist([d], home); ok(!d.jobs.length, 'also when it is sent there'); const h0 = home.hp; run(s, 40); ok(home.hp > h0, 'they mend them themselves');
  for (const q of s.econ.sites) if (s.zoneAt(q.e.x, q.e.z)) { q.e.hp = q.e.mhp * .4; q.e.hitT = -99; } run(s, 60); ok(s.econ.sites.filter(q => s.zoneAt(q.e.x, q.e.z)).every(q => q.e.hp > q.e.mhp * .5), 'and the works inside the towns', s.econ.sites.filter(q => s.zoneAt(q.e.x, q.e.z)).length + ' sites');
}
{ const s = quiet('isr'), hq = s.hq, d = s.ents.find(e => e.jobs && !e.dead); for (const e of s.ents) if (e.jobs && e !== d) s.remove(e); const w = s.ents.find(e => e.k === 'power' && e.team === 0); w.hp = w.mhp * .1; s.assist([d], w); run(s, 1); const p = spot(s, 'power', d.x + 6, d.z + 6), e0 = s.place('power', ...p), t0 = s.t, T = s.ents.at(-1); while (T.built < 1 && s.t < t0 + 120) s.step(.05); ok(!e0 && s.t - t0 < BLDS.power.t + 14, 'a new site goes before a repair', (s.t - t0).toFixed(1) + ' s, building takes ' + BLDS.power.t); run(s, 90); ok(w.hp > w.mhp * .5, 'the repair goes on afterwards', (w.hp / w.mhp).toFixed(2)); }
{ // out of reach: a wall of closed ground round a site
  const s = quiet('isr'), d = s.ents.find(e => e.jobs && !e.dead); for (const e of s.ents) if (e.jobs && e !== d) s.remove(e); const x = d.x + 60, p = spot(s, 'tower', 300, 420) , T = s.addB('tower', ...p, 0, .5); s.nav.forbid(T.x - 16, T.z - 16, T.x + 16, T.z + 16, (a, b) => Math.max(Math.abs(a - T.x), Math.abs(b - T.z)) > 9); d.jobs.push(T); d.o = 'build'; run(s, 70); ok(!d.jobs.length || d.jobs[0] !== T || T.skip > 0, 'a job out of reach is dropped', 'skip ' + (T.skip || 0).toFixed(0)); }
{ // one bulldozer to a site: the nearest; the others stay where they are, and take over only when he is lost
  const s = quiet('gaza'), [x, z] = s.m.player; while (s.ents.filter(e => e.jobs && !e.dead).length < 4) s.addU('d9', x - 30, z + 6 * s.ents.filter(e => e.jobs).length, 0); run(s, 2); const D = s.ents.filter(e => e.jobs && !e.dead), p = spot(s, 'power', x + 24, z); s.money = 9e4;
  const near = [...D].sort((a, b) => Math.hypot(a.x - p[0], a.z - p[1]) - Math.hypot(b.x - p[0], b.z - p[1]))[0], er = s.place('power', ...p), F = s.ents.at(-1); let most = 0; run(s, 6, () => { most = Math.max(most, D.filter(d => d.jobs.length).length); }); ok(!er && most === 1 && near.jobs[0] === F, 'one bulldozer goes to a site, the nearest', most + ' of ' + D.length);
  const e2 = s.place('power', ...spot(s, 'power', x - 24, z)); run(s, 2); ok(!e2 && D.filter(d => d.jobs.length).length === 2, 'a second site gets a second one', e2 || ''); s.kill(near); run(s, 60); ok(F.built >= 1, 'another takes over when he is lost', F.built);
}
{ // 3, 4: money back
  const s = quiet('gaza'), [x, z] = s.m.player, m0 = s.money, p = spot(s, 'power', x + 24, z), er = s.place('power', ...p), F = s.ents.at(-1); s.sell(F); ok(!er && s.money === m0, 'a site cancelled before work starts costs nothing', er || m0 - s.money);
  s.place('power', ...spot(s, 'power', x + 24, z)); const P = s.ents.at(-1), m1 = s.money; P.built = .4; P.hp = P.mhp * .4; s.sell(P); ok(s.money === m1 + Math.round(BLDS.power.cost * .6), 'a half finished one gives back the rest', s.money - m1);
  const B = s.addB('barracks', x - 30, z, 0, 1, true), m2 = s.money; for (let i = 0; i < 3; i++) s.enqueue(B, 'rifle'); s.sell(B); ok(s.money === m2 + BLDS.barracks.cost / 2, 'a sold building pays back its queue', s.money - m2); }
{ // 5: homes count
  const s = quiet('isr'), h = s.ents.filter(e => e.def.civ && e.team === 0); for (let i = 0; i < 3; i++) s.kill(h[i]); ok(s.stats.civ === 3 && s.stats.lost === 0, 'our own homes count as civil damage', s.stats.civ); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
