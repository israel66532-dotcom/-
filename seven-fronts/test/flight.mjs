// How a missile is seen (src/flight.js): it leaves the mouth of its tube, joins the path of the rules without a jump, and the rules do not notice.
import { mouth, leave, trace, seenAt } from '../src/flight.js'; import { BLDS } from '../src/data.js';
let bad = 0; const ok = (c, s) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', s); };
for (const k of ['irondome', 'sling', 'arrow', 'esam']) for (const a of [.4, 2.9, -1.7]) {
  const e = { k, isB: true, def: BLDS[k], x: 50, y: 1, z: 60, h: 0, ammo: 3 }, m = mouth(e, a), sp = e.def.ad?.speed || 46, dt = 1 / 30, log = []; let coasts = 0;
  const p = { type: 'int', x: 50 + Math.sin(a), y: 4.5, z: 60 + Math.cos(a), vx: Math.sin(a) * sp * .42, vy: sp * .56, vz: Math.cos(a) * sp * .42, sp, t: 0, tr: { add: (...q) => log.push(q), coast: () => coasts++ } }; leave(p, m, 2);
  let top = 0, prev = [m.x, m.y, m.z]; for (let i = 0; i < 45; i++) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; trace(p, dt); const q = log.at(-1); top = Math.max(top, Math.hypot(...q.map((v, j) => v - prev[j])) / dt); prev = q; }
  ok(m.y > 4.5 && Math.hypot(m.x - 50, m.z - 60) < BLDS[k].s[0] / 2, `${k} ${a}: the mouth is on the launcher`); ok(top < sp * 1.6, `${k} ${a}: no jump on the way (${top.toFixed(0)} of ${sp})`);
  ok(seenAt(p) === p && Math.hypot(...log.at(-1).map((v, j) => v - [p.x, p.y, p.z][j])) < 1e-9 && !coasts, `${k} ${a}: after a second on the path of the rules`);
}
{ let out = 0, n = 0; const p = { type: 'arc', cls: 'rocket', T: 6, t: 0, x: 0, y: 0, z: 0, tr: { add: () => n++, coast: () => out ||= p.t } }; for (let i = 0; i < 100; i++) { p.t += .05; trace(p, .05); } ok(out > 1.8 && out < 2.4 && n === 100, 'a rocket burns for the first third of its way'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
