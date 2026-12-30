// The Iran operation played by a scripted commander on the true terrain: one order every few seconds, like a person.
// node test/op.mjs [levels] [seeds, e.g. 1-12] [v or -] [seconds between two orders, 3.6]
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { HOVER } from '../src/op.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function opBot(s, log = () => {}, pace = 3.6) {
  const O = s.op; let next = 3; const did = {}, wait = (k, t) => { if (did[k] > s.t) return false; did[k] = s.t + t; return true; };
  const send = (k, T, x, z) => { if (O.err(k)) return false; const e = O.send(k, x ?? T?.x ?? 0, z ?? T?.z ?? 0, T); if (!e) log(k, T ? T.k : '', x | 0, z | 0); return !e; };
  // the way on foot to a target: is it free of guards that would see us? (a person looks at the circles)
  const aimed = T => s.ents.some(e => e.job?.T === T && e.am > 0) || s.proj.some(p => p.cls === 'cruise' && Math.hypot(p.tx - T.x, p.tz - T.z) < 12) || did['a' + T.id] > s.t;
  return () => {
    if (s.t < next || s.ended) return; next = s.t + pace; const all = s.ents.filter(e => !e.dead), foe = k => all.filter(e => e.team === 1 && e.k === k), teams = O.crew().filter(u => !(u.drop > 0)), sams = O.sams(), pts = O.pts;
    // exposed: away from whoever is near
    for (const u of teams) if (!u.hid && !(u.flee > s.t)) { const e = all.filter(e => e.team === 1 && !e.isB && !e.ctl).sort((a, b) => D(a, u) - D(b, u))[0]; if (e) { const a = Math.atan2(u.x - e.x, u.z - e.z); u.flee = s.t + 4; O.order([u], Math.max(4, Math.min(236, u.x + Math.sin(a) * 28)), Math.max(4, Math.min(236, u.z + Math.cos(a) * 28))); return; } }
    const P = all.find(e => e.k === 'pilot'); if (P && teams.length && wait('p' + P.id, 20)) { const u = [...teams].sort((a, b) => D(a, P) - D(b, P))[0]; if (D(u, P) < 110) { O.order([u], P.x, P.z); u.busy = s.t + D(u, P) / 6; return; } }
    // hunt launchers
    for (const T of foe('tel').sort((a, b) => a.left - b.left)) if (T.left > 9 && !aimed(T)) { if ((O.marked(T) ? send('lrm', T) : 0) || send('f35', T)) { did['a' + T.id] = s.t + 14; return; } }
    const fight = foe('efight')[0], tank = O.tanker(); if (fight && tank && !tank.job.away) { if (!aimed(fight) && send('f35', fight)) { did['a' + fight.id] = s.t + 14; return; } if (wait('retreat', 45)) { send('tanker'); did.back = s.t + 45; return; } }
    if (tank?.job.away && s.t > did.back && !fight) { send('tanker'); return; }
    if (foe('tel').length && O.home < 70 && pts > 6 && send('shield')) return;
    const need = foe('tel').length ? 4 : 1;   // something in hand for the next launcher
    // marked targets
    const cov = (k, T) => O.cover(k, T);
    for (const T of all.filter(e => e.team === 1 && O.marked(e) && !aimed(e))) {
      if (T.k === 'ebunker') { if (O.b2 && cov('b2', T) < 1 && send('b2', T)) { did['a' + T.id] = s.t + 22; return; } if (!O.b2 && O.b2got > 1 && cov('f15', T) < 1 && pts >= 4 + need && send('f15', T)) { did['a' + T.id] = s.t + 9; return; } }
      else if (T.k === 'esam') { if (pts >= 3 + need && (send('f35', T) || send('lrm', T))) { did['a' + T.id] = s.t + 13; return; } }
      else if (T.k === 'tunnel') { if (pts >= 4 + need && (cov('f15', T) < 1 && send('f15', T) || cov('lrm', T) < 2 && send('lrm', T))) { did['a' + T.id] = s.t + 13; return; } }
    }
    if (O.dead.esam && !tank && pts >= 5 + need && send('tanker')) return;
    // the teams: caches first, then the nearest useful target; a charge where a team stands by a tunnel mouth
    const goals = [...O.caches(), ...foe('esam'), ...foe('tunnel'), ...foe('ebunker')].filter(T => !O.marked(T) && !teams.some(u => u.goal === T)), W = T => (T.k === 'cache' ? -30 : T.k === 'esam' ? (sams.length > 3 ? 0 : 25) : T.k === 'tunnel' ? 6 : O.b2 ? -10 : 60);
    for (const u of teams) { if (u.o !== 'idle' || !u.hid || u.busy > s.t) continue; if (O.marked(u.last) && !u.last.dead && u.last.k !== 'esam') continue; const T = goals.sort((a, b) => D(a, u) + W(a) - D(b, u) - W(b))[0]; if (!T) continue; O.order([u], T.x, T.z, T); u.last = T; log('team', T.k, T.x | 0, T.z | 0); return; }
    if (teams.length < 2 && O.spare && pts >= 5 + (teams.length ? need : 0)) { for (const T of goals.length ? goals : [...foe('ebunker'), ...foe('tunnel')]) for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 32 + i * .8, x = T.x + Math.cos(a) * r, z = T.z + Math.sin(a) * r; if (!O.place(x, z)) { if (send('team', null, x, z)) return; break; } } }
    if (!teams.length && !O.spare && pts > 3) { const T = foe('tunnel')[0] || foe('ebunker')[0]; if (T && !sams.some(b => D(b, T) < 46) && send('hermes', null, T.x, T.z)) return; }
    const near = sams.filter(b => !aimed(b)).sort((a, b) => a.x - b.x)[0]; if (near && pts > 8 && cov('f35', near) < 1 && send('f35', near)) { did['a' + near.id] = s.t + 14; return; }
    if (pts > 14) { const T = foe('tunnel').find(T => cov('f15', T) < 1 && !aimed(T)) || (O.b2got > 1 || !O.b2 && sams.length < 1) && foe('ebunker')[0]; if (T && send('f15', T)) did['a' + T.id] = s.t + 13; }
  };
}
if (process.argv[1]?.endsWith('op.mjs')) {
  const { realWorld } = await import('./terrain.mjs'), W = realWorld('irn'), m = MISSIONS.find(q => q.id === 'irn'), [a, b] = (process.argv[3] || '1-12').split('-').map(Number), v = process.argv[4] === 'v', pace = +(process.argv[5] || 3.6); let bad = 0;
  for (const diff of (process.argv[2] || 'easy,normal,hard').split(',')) { let w = 0, n = 0, T = 0, st = 0; for (let seed = a; seed <= (b || a); seed++) {
    const msg = (t, ...x) => v && console.log((s.t / 60 | 0) + ':' + String(s.t % 60 | 0).padStart(2, '0'), t, ...x); let s; s = new Sim({ mission: m, diff, world: W(), seed, on: (n, t, c) => { if (n === 'msg') msg('   ' + t); } }); const step = opBot(s, (...x) => msg('> ' + x.join(' '), 'pts', s.op.pts.toFixed(1), 'home', s.op.home | 0), pace);
    const c = process.cpuUsage(); while (!s.ended && s.t < 1500) { s.step(1 / 20); step(); for (const e of s.ents) if (!(e.x > -500 && e.x < 800) || Number.isNaN(e.hp) || Number.isNaN(e.y)) throw new Error('NaN ' + e.k + ' ' + e.o); }
    const O = s.op; n++; T += s.t; if (s.ended?.win) { w++; st += s.ended.stars; } console.log(diff.padEnd(7), String(seed).padStart(2), s.ended ? s.ended.win ? 'WIN ' + s.ended.stars : 'LOSE ' : 'time ', (s.t / 60).toFixed(1) + 'm', 'home', O.home | 0, 'jets', O.sq.f35.all, O.sq.f15.all, 'teams', O.crew().length, '+' + O.spare, 'fired', O.fired, 'hits', O.leaked, 'dead', JSON.stringify(O.dead), s.gs.map(g => g.s).join(' '), 'pilots', O.rescued || 0, ((process.cpuUsage(c).user / 1000) / (s.t * 20)).toFixed(2) + 'ms', s.ended?.why || ''); }
    console.log(diff, w + '/' + n, 'mean', (T / n / 60).toFixed(1) + 'm', 'stars', (st / (w || 1)).toFixed(1)); if (n >= 8 && (diff !== 'hard' ? w < n * .9 : w < n * .4)) { bad = 1; console.log('TOO HARD', diff); } }
  process.exit(bad);
}
