// Bulldozers and lorries get to their work on the real ground of the maps, between our own buildings and parked tanks (the same way of building as
// test/smoke.cjs, without a browser):  node test/bulldozers.mjs [maps] [seed]
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { realWorld } from './terrain.mjs';
let bad = 0; const ids = (process.argv[2] || 'gaza,home').split(',');
for (const id of ids) {
  const m = MISSIONS.find(q => q.id === id), s = new Sim({ mission: m, diff: 'normal', world: realWorld(id)(), seed: +(process.argv[3] || 1) }), P = s.m.player, F = s.m.fields?.[0], miss = [], at = new Map(); s.money = 60000; let longest = 0, who = '';
  // nobody with a way before him stands for long: seconds on one spot while he is meant to drive
  const watch = () => { for (const e of s.ents) if (e.team === 0 && !e.dead && (e.jobs || e.def.role === 'truck')) { const q = at.get(e); if (!q || !e.path || Math.hypot(q[0] - e.x, q[1] - e.z) > 1.5) at.set(e, [e.x, e.z, s.t]); else if (s.t - q[2] > longest) { longest = s.t - q[2]; who = `${e.k} ${e.o} @${e.x.toFixed(0)},${e.z.toFixed(0)}`; } } };
  const run = n => { for (let i = 0; i < n && !s.ended; i++) { s.step(.04); if (i % 5 === 0) watch(); } }, free = k => { for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 15 + i * .6, x = P[0] + Math.cos(a) * d, z = P[1] + Math.sin(a) * d; if (F && k !== 'airbase' && Math.abs(x - F[0]) < 19 && Math.abs(z - F[1]) < 15) continue; if (!s.place(k, x, z)) return true; } return false; }, put = k => { if (F && k === 'airbase' && !s.place(k, F[0], F[1])) return; if (!free(k)) miss.push(k); };
  for (const st of [['power'], ['supply', 'barracks', 'irondome'], ['factory', 'tower', 'power']]) { st.forEach(put); run(900); }
  if (F || process.env.OUTER) put('airbase'); else { let b = null, far = -1; for (let x = P[0] - 60; x <= P[0] + 60; x += 4) for (let z = P[1] - 60; z <= P[1] + 60; z += 4) { const q = s.snap('airbase', x, z); if (s.canPlace('airbase', q[0], q[1])) continue; let d = 999; for (const e of s.ents) if (e.team === 1) d = Math.min(d, Math.hypot(e.x - q[0], e.z - q[1])); if (d > far) { far = d; b = q; } } if (!b) miss.push('room for an airbase'); else if (s.place('airbase', ...b)) miss.push('airbase'); }
  put('irondome'); const t0 = s.t; let raze = 0; while (!s.mine('airbase').length && s.t < t0 + 145 && !s.ended) { run(25); if (!s.ents.some(e => e.k === 'airbase' && !e.dead)) { raze++; put('airbase'); if (raze > 3) break; } }
  const done = s.mine('airbase').length > 0, left = s.ents.filter(e => e.team === 0 && e.isB && !e.dead && e.built < 1).map(e => `${e.k} ${e.built.toFixed(2)} @${e.x},${e.z}`); const ok = done && !miss.length && longest < 12; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', id, 'airbase', done ? 'after ' + (s.t - t0).toFixed(0) + ' s' : 'not built', 'missing', miss.join(' ') || '-', '| open', left.join(' ') || '-', '| longest stop', longest.toFixed(0), who, '| t', s.t.toFixed(0), s.ended ? 'ended ' + s.ended.win : '');
}
process.exit(bad ? 1 : 0);
