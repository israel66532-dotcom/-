// A group that is sent off: nobody crosses the others, all come to rest soon, nobody stops dead, an attack-move stays together.
// node test/march.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
const M = MISSIONS.find(m => m.id === 'yem'); let bad = 0; const ok = (t, c, v = '') => { console.log(c ? 'ok  ' : 'FAIL', t, v); if (!c) bad++; };
const make = () => { const m = { ...M, foes: [], barrage: null, raids: [], outposts: [], wave: [1e9, 1e9, 0], inc: 0, survive: 1e9, goals: [{ t: 'survive', n: '' }] }, s = new Sim({ mission: m, world: flatWorld(m), seed: 3 }); s.goals = () => {}; for (const e of [...s.ents]) { s.remove(e); s.ents.splice(s.ents.indexOf(e), 1); } return s; };
const add = (s, k, x, z) => { const n = s.ents.length; s.addU(k, x, z, 0); return s.ents[n]; };
const open = s => { for (let x = 50; x < 190; x += 6) for (let z = 50; z < 190; z += 6) { let y = true; for (let i = -45; i <= 45 && y; i += 3) for (let j = -14; j <= 14 && y; j += 3) y = s.nav.free(x + i, z + j, 'land'); if (y) return [x, z]; } };
const K = ['merkava', 'rifle', 'namer', 'rifle', 'merkava', 'roem', 'jeep', 'rifle', 'merkava', 'spike', 'namer', 'rifle'];
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (const mode of ['amove', 'move']) {
  let last = 0, sum = 0, cross = 0, pairs = 0, spread = 0; for (let c = 0; c < 8; c++) {
    const s = make(), p = open(s), n = [12, 20][c % 2], k = Array.from({ length: n }, (_, i) => K[i % 12]).sort(() => rnd() - .5), U = k.map((q, i) => add(s, q, p[0] - 38 + (i / 4 | 0) * 5.5, p[1] - 9 + i % 4 * 6)); for (let i = 0; i < 60; i++) s.step(1 / 60); const z0 = U.map(u => u.z);
    s.move(U, p[0] + 30, p[1], mode); let t = 0, end = 0; while (t < 40) { s.step(1 / 30); t += 1 / 30; if (U.some(u => u.o !== 'idle')) end = t; if (t > 4 && t < 4.04) { const X = U.map(u => u.x); spread = Math.max(spread, Math.max(...X) - Math.min(...X)); } }
    last = Math.max(last, end); sum += end / 8; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { pairs++; if ((z0[i] - z0[j]) * (U[i].z - U[j].z) < -1) cross++; }
  }
  ok(`${mode}: the last one is there soon (mean under 17 s, never over 24)`, sum < 17 && last < 24, `${sum.toFixed(1)} ${last.toFixed(1)}`); ok(`${mode}: they keep their order from left to right (under 10% change it)`, cross / pairs < .1, (cross / pairs * 100).toFixed(1) + '%'); if (mode === 'amove') ok('an attack-move stays together (38 units at most from first to last after 4 s: vehicles stand as far apart as they are long)', spread < 38, spread.toFixed(1));
}
{ const s = make(), p = open(s), u = add(s, 'merkava', p[0] - 20, p[1]); s.move([u], p[0] + 30, p[1]); for (let i = 0; i < 90; i++) s.step(1 / 30); const v0 = u.sp, x0 = u.x; s.stop([u]); let top = 0, v = v0, n = 0; while (u.cv > 0 && n < 60) { s.step(1 / 30); n++; top = Math.max(top, v - u.sp); v = u.sp; } ok('a tank that is halted rolls out: .2 to .5 s, 1 to 2.5 units, no jump', n > 5 && n < 16 && u.x - x0 > .8 && u.x - x0 < 2.5 && top < v0 * .2, `${(n / 30).toFixed(2)} s, ${(u.x - x0).toFixed(2)} units, greatest step ${(top / v0 * 100).toFixed(0)}%`); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
