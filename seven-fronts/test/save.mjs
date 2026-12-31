// A saved battle goes on exactly like the one it was taken from. node test/save.mjs [missions]
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { pack, unpack, quiet } from '../src/save.js'; import { flatWorld, bot } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
const key = s => [s.rs, s.t.toFixed(3), s.money.toFixed(3), s.ents.length, s.proj.length, ...s.ents.map(e => (e.x + e.z * 3 + e.hp).toFixed(4))].join();
for (const id of (process.argv[2] || 'gaza,leb,syr,irq,yem,home,isr,irn').split(',')) {
  const M = MISSIONS.find(m => m.id === id), make = () => new Sim({ mission: M, world: flatWorld(M), seed: 3, on() {} }), a = make(), b = bot(a); const at = M.op ? 200 : 300;      /* this quick player decides the operation, Iraq and Yemen after five or six minutes */ while (a.t < at && !a.ended) { a.step(.05); b(); } let w = 0; while (!quiet(a) && w++ < 4000) a.step(.05);
  if (!quiet(a)) { ok(false, id + ': a quiet moment', a.jobs.length); continue; } const t0 = performance.now(), P = pack(a), t1 = performance.now(), D = structuredClone(P), c = unpack(make(), D), t2 = performance.now();
  ok(!P.odd, id + ': everything is known', P.odd || ''); ok(key(a) === key(c), id + ': the same at once', `${P.nodes.length} parts, ${t1 - t0 | 0} + ${t2 - t1 | 0} ms, waited ${(w * .05).toFixed(1)} s`);
  let k = 0; for (; k < 1800; k++) { a.step(.05); c.step(.05); if (k % 100 === 0 && key(a) !== key(c)) break; } ok(k === 1800 && key(a) === key(c), id + ': the same 90 seconds later', k === 1800 ? '' : 'differs after ' + (k * .05).toFixed(0) + ' s');
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
