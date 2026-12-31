// How a missile is seen (src/flight.js): it leaves the mouth of its tube, joins the path of the rules without a jump, and the rules do not notice.
import { mouth, leave, trace, seenAt } from '../src/flight.js'; import { BLDS } from '../src/data.js';
let bad = 0, now = 0; const ok = (c, s) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', s); };
for (const k of ['irondome', 'sling', 'arrow', 'esam']) for (const a of [.4, 2.9, -1.7]) {
  const e = { k, isB: true, def: BLDS[k], x: 50, y: 1, z: 60, h: 0, ammo: 3 }, m = mouth(e, a), sp = e.def.ad?.speed || 46, dt = 1 / 30, log = []; let coasts = 0;
  const p = { type: 'int', x: 50 + Math.sin(a), y: 4.5, z: 60 + Math.cos(a), vx: Math.sin(a) * sp * .42, vy: sp * .56, vz: Math.cos(a) * sp * .42, sp, t: 0, tr: { add: (...q) => log.push(q), coast: () => coasts++ } }; leave(p, m, 2, (now += 20), () => {});
  let top = 0, prev = [m.x, m.y, m.z]; for (let i = 0; i < 45; i++) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; trace(p, dt); const q = log.at(-1); top = Math.max(top, Math.hypot(...q.map((v, j) => v - prev[j])) / dt); prev = q; }
  ok(m.y > 4.5 && Math.hypot(m.x - 50, m.z - 60) < BLDS[k].s[0] / 2, `${k} ${a}: the mouth is on the launcher`); ok(top < sp * 1.6, `${k} ${a}: no jump on the way (${top.toFixed(0)} of ${sp})`);
  ok(seenAt(p) === p && Math.hypot(...log.at(-1).map((v, j) => v - [p.x, p.y, p.z][j])) < 1e-9 && !coasts, `${k} ${a}: after a second on the path of the rules`);
}
// four batteries fire in the same step: seen one after the other, each once, none late at its target; a single shot does not wait
{ const e = { k: 'irondome', isB: true, def: BLDS.irondome, x: 50, y: 1, z: 60, h: 0, ammo: 3 }, at = [], P = []; now += 20;
  for (let i = 0; i < 4; i++) { const m = mouth(e, i), p = { type: 'int', x: 50, y: 4, z: 60, sp: 46, t: 0, tr: { add() {} } }; P.push(p); leave(p, m, 1.6, now, () => at.push([i, p.t])); }
  ok(at.length === 1 && at[0][1] === 0, 'the first shot of a salvo leaves at once'); let top = 0; for (let j = 0; j < 60; j++) for (const p of P) { const b = seenAt(p), x = b.x, z = b.z, y = b.y, wait = b.go; p.t += 1 / 30; p.x += 1; p.y += .9; trace(p, 1 / 30); const q = seenAt(p); if (!wait) top = Math.max(top, Math.hypot(q.x - x, q.y - y, q.z - z) * 30); }
  ok(at.map(q => q[0]).join('') === '0123' && at.every((q, i) => !i || q[1] - at[i - 1][1] > .05 && q[1] <= .52), 'a salvo leaves one by one: ' + at.map(q => q[1].toFixed(2)).join(' ')); ok(top < 46 * 1.7 && P.every(p => seenAt(p) === p), `and without a jump (${top.toFixed(0)})`); }
{ let out = 0, n = 0; const p = { type: 'arc', cls: 'rocket', T: 6, t: 0, x: 0, y: 0, z: 0, tr: { add: () => n++, coast: () => out ||= p.t } }; for (let i = 0; i < 100; i++) { p.t += .05; trace(p, .05); } ok(out > 1.8 && out < 2.4 && n === 100, 'a rocket burns for the first third of its way'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
