// The Iran operation played by somebody who does exactly what the hint says and nothing else: whoever trusts the hints must be able to win.
// node test/op-hint.mjs [levels] [seeds, e.g. 1-8] [seconds between two orders, 5] [v]
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { realWorld } from './terrain.mjs';
const W = realWorld('irn'), m = MISSIONS.find(q => q.id === 'irn'), [a, b] = (process.argv[3] || '1-8').split('-').map(Number), pace = +(process.argv[4] || 5), v = process.argv[5] === 'v'; let bad = 0;
for (const diff of (process.argv[2] || 'easy,normal').split(',')) {
  let w = 0, n = 0; for (let seed = a; seed <= (b || a); seed++) {
    let s, no = 0, idle = 0, max = 0; const why = {}, log = (...x) => v && console.log((s.t / 60 | 0) + ':' + String(s.t % 60 | 0).padStart(2, '0'), ...x); s = new Sim({ mission: m, diff, world: W(), seed, on: (e, t) => { if (e === 'msg') log('   ' + t); } }); const O = s.op; let next = 5;
    while (!s.ended && s.t < 1800) {
      s.step(1 / 20); max = Math.max(max, O.pts); if (s.t < next) continue; next = s.t + pace; const q = O.todo; log('>', O.hint, '| pts', O.pts.toFixed(1), 'home', O.home | 0); if (!q) { idle++; continue; }
      const { k, T, u } = q; if (T?.dead || u?.dead) continue; let e = null;
      if (k === 'away') { const r = T ? Math.atan2(u.x - T.x, u.z - T.z) : 0; O.order([u], Math.max(4, Math.min(236, u.x + Math.sin(r) * 28)), Math.max(4, Math.min(236, u.z + Math.cos(r) * 28))); }
      else if (k === 'fetch') O.order([u], T.x, T.z); else if (k === 'mark' || k === 'open') O.order([u], T.x, T.z, T);
      else if (k === 'team') { e = 'no place'; const g = T || { x: 60, z: 120 }; for (let i = 0; i < 60 && e; i++) { const x = g.x + Math.cos(i * 2.4) * (32 + i), z = g.z + Math.sin(i * 2.4) * (32 + i); if (!O.place(x, z)) e = O.send('team', x, z); } }
      else e = O.send(k, T?.x ?? 0, T?.z ?? 0, k === 'hermes' || k === 'cyber' ? undefined : T); if (e) { no++; why[k + ': ' + e.replace(/\d+/g, 'N')] = 1; log('   REFUSED', k, e); }
    }
    n++; if (s.ended?.win) w++; console.log(diff.padEnd(7), String(seed).padStart(2), s.ended ? s.ended.win ? 'WIN ' + s.ended.stars : 'LOSE ' : 'time ', (s.t / 60).toFixed(1) + 'm', 'home', O.home | 0, 'refused', no, JSON.stringify(Object.keys(why)), 'nothing to do', idle, 'most points', max | 0, JSON.stringify(O.dead), s.gs.map(g => g.s).join(' '));
  }
  console.log(diff, w + '/' + n); if (diff !== 'hard' && w < n * .75) { bad = 1; console.log('THE HINTS LOSE', diff); }
}
process.exit(bad);
