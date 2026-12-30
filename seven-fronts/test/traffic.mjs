// Vehicles keep their places while driving, whoever is hit from afar comes, and nobody runs over the border by himself:  node test/traffic.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); }, M = MISSIONS.find(m => m.id === 'gaza');
const make = () => { const s = new Sim({ mission: { ...M, foes: [], barrage: null, raids: [], outposts: [], wave: [1e9, 1e9, 0], inc: 0, survive: 1e9, goals: [{ t: 'survive', n: '' }] }, world: flatWorld(M), seed: 3 }); for (const e of [...s.ents]) if (!e.isB) s.remove(e); return s; };
const add = (s, k, x, z, t = 0) => { const n = s.ents.length; s.addU(k, x, z, t); return s.ents[n]; }, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const open = (s, foe) => { const F = s.fence; for (let r = 0; r < 150; r += 6) for (let a = 0; a < 6.28; a += .3) { const x = 180 + Math.cos(a) * r, z = 180 + Math.sin(a) * r; let y = true; for (let i = -42; i <= 42 && y; i += 4) for (let j = -14; j <= 14 && y; j += 4) if (!s.nav.free(x + i, z + j) || x + i < 6 || x + i > s.size - 6 || F.at(x + i, z + j) !== F.at(x, z) || !!F.at(x, z) !== foe) y = false; if (y) return [x, z]; } };
{ // two groups through one another
  const s = make(), p = open(s, false), U = []; for (let i = 0; i < 6; i++) { U.push(add(s, i % 2 ? 'namer' : 'merkava', p[0] - 34 + (i / 3 | 0) * 6, p[1] + (i % 3 - 1) * 6)); U.push(add(s, 'merkava', p[0] + 28 + (i / 3 | 0) * 6, p[1] + (i % 3 - 1) * 6)); }
  s.move(U.filter((_, i) => !(i % 2)), p[0] + 30, p[1]); s.move(U.filter((_, i) => i % 2), p[0] - 30, p[1]); let worst = 0; while (s.t < 45) { s.step(.05); if (s.t > 2) for (const a of U) for (const b of U) if (a !== b) worst = Math.max(worst, 1 - dist(a, b) / (a.r + b.r)); }
  ok(worst < .15, 'vehicles never drive in one another', 'closest ' + (worst * 100).toFixed(0) + '%'); ok(U.every(u => !u.path), 'all of them arrive', U.filter(u => u.path).length); }
{ // hit from far beyond their own range
  const s = make(), p = open(s, true), foe = [add(s, 'militant', p[0] - 38, p[1], 1), add(s, 't72', p[0] - 38, p[1] + 6, 1), add(s, 'militant', p[0] - 30, p[1] - 8, 1)], gun = add(s, 'roem', p[0] + 38, p[1]); s.acquire = () => null; run(s, 2); const d0 = dist(foe[0], gun); function run(s, t) { const e = s.t + t; while (s.t < e) s.step(.05); }
  s.rouse(foe[0], gun); run(s, 7); ok(foe.every(f => dist(f, gun) < d0 - 6), 'whoever is hit from afar runs to attack, with those near him', d0.toFixed(0) + ' > ' + foe.map(f => dist(f, gun).toFixed(0))); }
{ // new units see each other over the fence and stay
  const s = make(), g = s.fence.gates[0], A = add(s, 'militant', g.x - g.nx * 14 + g.tx * 40, g.z - g.nz * 14 + g.tz * 40, 1), B = add(s, 'rifle', g.x + g.nx * 14 + g.tx * 40, g.z + g.nz * 14 + g.tz * 40); s.dmg = () => {}; const a = s.fence.at(A.x, A.z), b = s.fence.at(B.x, B.z); while (s.t < 40) s.step(.05);
  ok(s.fence.at(A.x, A.z) === a && s.fence.at(B.x, B.z) === b, 'nobody crosses the border by himself', a + ' ' + b); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
