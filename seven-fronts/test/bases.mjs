// Buildings at work: a salvo is seen at the site that fires it, a works says what it has just finished. node test/bases.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
const M = MISSIONS.find(m => m.id === 'gaza'), log = [], fx = new Proxy({}, { get: (_, k) => k === 'trail' ? () => ({ add() {}, end() {} }) : (...a) => { log.push([k, ...a]); } });
const s = new Sim({ mission: M, world: flatWorld(M), seed: 3, fx, on() {} }), hq = s.hq; s.enemy = () => {};
const go = n => { for (let i = 0; i < n * 20; i++) s.step(.05); };
for (const [k, c, n, most] of [['erocket', 'rocket', 9, 3], ['edrone', 'drone', 4, 4], ['eballistic', 'ballistic', 1, 1]]) {
  const b = s.addB(k, hq.x + 60, hq.z + 60, 1, 1, true), at = l => Math.hypot(l[1] - b.x, l[3] - b.z); log.length = 0; s.defend = () => {}; s.barrage(c, n, b.x, b.z, b.y + 3, b.pal, b); go(n * 1.7 + 1);
  const L = log.filter(l => l[0] === 'blast'); ok(L.length === most, k + ': launches seen', L.length); ok(L.every(l => at(l) < 7), k + ': at the launcher'); ok(Number.isFinite(b.th), k + ': it points at its target', b.th); s.remove(b);
}
log.length = 0; s.barrage('rocket', 6); go(4); ok(!log.some(l => l[0] === 'blast'), 'nothing is drawn at the edge of the map');
{ const f = s.addB('factory', hq.x - 40, hq.z, 0, 1, true); s.money = 9e4; s.addB('power', hq.x - 40, hq.z + 30, 0, 1, true); s.finish(f, { k: 'merkava' }); const u = s.byId.get(f.outU); ok(u?.k === 'merkava' && f.outT === s.t, 'the works knows its last vehicle'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
