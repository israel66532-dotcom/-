// Attacks at sea (src/sea.js). node test/sea.mjs [real] [missions]   (real: with the terrain the game uses)
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { flatWorld, bot } from './sim.mjs';
const real = process.argv.includes('real'), ids = (process.argv.find(a => /^(isr|yem|leb|gaza)/.test(a)) || 'gaza,leb,yem,isr').split(','); let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
for (const id of ids) {
  const M = MISSIONS.find(m => m.id === id), W = real ? (await import('./terrain.mjs')).realWorld(id) : () => flatWorld(M), hyp = Math.hypot;
  // how: 'none' the player sells all ships and does nothing, 'guard' two boats per target, sent when the warning comes, 'bot' a whole game
  const play = (how, T, seed = 1) => {
    const ev = [], s = new Sim({ mission: how === 'bot' ? M : { ...M, survive: 1e9, goals: [{ t: 'survive', n: '' }], truce: null }, world: W(), seed, on: (k, ...a) => { if (/^sea|^econhit/.test(k)) ev.push([k, s.t, a[0]]); } }), b = how === 'bot' ? bot(s) : null, r = { ev, s, dry: 0, near: 0, both: 0, lap: 0, civ: s.ents.filter(e => e.def.trade).length }; let N = 0;
    const kill = s.kill.bind(s); r.sunk = 0; s.kill = (e, ...a) => { if (e.k === 'patrol' && !e.dead) r.sunk++; kill(e, ...a); };
    if (how === 'none') for (const e of [...s.ents]) if (e.team === 0 && e.kind === 'ship' && !e.def.trade) s.remove(e);
    while (s.t < T && !s.ended) {
      s.step(.05); b?.(); if (how !== 'bot') for (const e of s.ents) if (e === s.hq || e.def.civ) e.hp = e.mhp;
      if (how === 'guard') { const A = s.sea.now;
        if (A && A !== r.A) { r.A = A; r.go = 0; const h = s.econ ? s.econ.berth(s.econ.sites.find(q => q.n === (A.z > 330 ? 'נמל אשדוד' : 'נמל חיפה')).e) : M.naval.home; r.L = s.ents.filter(u => u.team === 0 && u.k === 'patrol'); while (r.L.length < 3 + (s.sea.n > 5 ? 2 : 0)) r.L.push(s.addU('patrol', h[0], h[1], 0)); if (A.e) s.escort(r.L, A.e); else s.move(r.L, A.x, A.z, 'amove'); }
        if (A?.go && !r.go && A.e) { r.go = 1; s.escort(r.L.filter(u => !u.dead), A.e); } }
      if (N++ % 10) continue; const B = s.ents.filter(e => e.kind === 'ship' && !e.dead); if (s.sea.now?.go && s.ai.big) r.both++;
      for (const e of B) { if (e.x < 2 || e.z < 2 || e.x > s.size - 2 || e.z > s.size - 2) continue; const L = (e.def.len || e.r * 2) * .42; for (const k of [-L, 0, L]) { const x = e.x + Math.sin(e.h) * k, z = e.z + Math.cos(e.h) * k; if (x > 0 && z > 0 && x < s.size && z < s.size && s.world.land[s.nav.cell(x, z)]) { r.dry++; r.at ||= `${e.k} ${e.x | 0},${e.z | 0}`; } } if (!e.def.trade) for (const o of B) if (o.id > e.id && !o.def.trade && [-.7, 0, .7].some(q => { const l = e.k === 'saar' || e.k === 'mship' ? 9.8 : 3.5, m = o.k === 'saar' || o.k === 'mship' ? 9.8 : 3.5, x = e.x + Math.sin(e.h) * l * q - o.x, z = e.z + Math.cos(e.h) * l * q - o.z, S = Math.sin(o.h), C = Math.cos(o.h), f = Math.max(-m, Math.min(m, x * S + z * C)); return hyp(x - S * f, z - C * f) < 1.3; })) r.lap++; }
    }
    r.n = ev.filter(e => e[0] === 'seawarn'); r.end = ev.filter(e => e[0] === 'seaend'); r.hit = ev.filter(e => e[0] === 'econhit' && ['crig', 'ship'].includes(e[2].k)); r.won = r.end.filter(e => e[2].win).length; return r;
  };
  const a = play('none', 1100), g = play('guard', 1100), gap = a.n.map((e, i) => i ? Math.round(e[1] - a.n[i - 1][1]) : 0).slice(1);
  ok(a.n.length >= 2, `${id}: attacks come`, a.n.map(e => `${e[1].toFixed(0)}s ${e[2].kind}x${e[2].units.length || e[2].n} -> ${e[2].tn}`).join(', ')); ok(gap.every(q => q > 170), `${id}: minutes apart`, gap.join(' '));
  ok(a.ev.filter(e => e[0] === 'seago').every((e, i) => e[1] - a.n[i][1] > 35), `${id}: announced early`); ok(!a.both && !g.both, `${id}: never with the largest ground attack`); ok(a.hit.length > 0 && a.hit.every(e => e[2].perMin > 0 && e[2].until > e[1] + 55), `${id}: undefended targets are hit, the loss is told`, a.hit.map(e => `${e[2].n} -${e[2].perMin}/min`).join(', '));
  ok(g.won >= g.end.length * .66 && g.won > 0, `${id}: two or three boats win`, `${g.won}/${g.end.length}, undefended ${a.won}/${a.end.length}, boats lost ${g.sunk}`);
  const f = play('bot', id === 'isr' ? 2100 : 1500), f2 = play('bot', 420), f3 = play('bot', 420); ok(!f.dry && !a.dry && !g.dry, `${id}: no ship on land in a whole game`, `${f.dry} ${a.dry} ${g.dry} ${f.at || a.at || g.at || ''}`); ok(f.lap < 60, `${id}: warships do not lie in each other`, f.lap); console.log('    ', id, 'scripted game', f.s.ended ? (f.s.ended.win ? 'won' : 'lost') + ' at ' + (f.s.t / 60).toFixed(1) : 'runs', `sea ${f.won}/${f.end.length}`);
  const key = s => [s.rs, s.money.toFixed(3), s.ents.length, ...s.ents.map(e => (e.x + e.z * 3 + e.hp).toFixed(3))].join(); ok(key(f2.s) === key(f3.s), `${id}: repeatable`);
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
