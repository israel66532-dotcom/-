// The streets and houses of the small maps' towns and villages: node test/towns.mjs
import { MISSIONS } from '../src/data.js'; import { homeKind, houseTargets } from '../src/cities.js'; import { townPlans } from '../src/world-towns.js'; import { borders, toBorder } from '../src/borders.js'; import { Sim } from '../src/sim.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
const smooth = p => { for (let k = 0; k < 3; k++) { const o = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(p[p.length - 1]); p = o; } return p; };
const shapes = [];
for (const m of MISSIONS) {
  if (m.grand || m.cities || !((m.towns || []).length + (m.vill || []).length)) continue;
  const B = borders(m), edge = (x, z) => B ? toBorder(B, x, z).d < 6.5 : false, T = houseTargets(m), P = townPlans(m, T, edge), n = (m.towns || []).length + (m.vill || []).length;
  ok(P.length === n, m.id + ': every town and village has streets', P.length + '/' + n);
  ok(JSON.stringify(P) === JSON.stringify(townPlans(m, T, edge)), m.id + ': the same streets every time');
  let gap = 99, far = 0, wide = 0, cut = 0; for (const p of P) { const L = p.streets.map(s => ({ w: s.w, pts: smooth(s.pts) })); shapes.push(p.streets.map(s => s.pts.map(q => [Math.round(q[0] - p.x), Math.round(q[1] - p.z)]).join()).join('|'));
    for (const h of p.lots) { let near = 99; for (const s of L) for (let i = 1; i < s.pts.length; i++) for (let k = 0; k <= 4; k++) { const a = s.pts[i - 1], b = s.pts[i], x = a[0] + (b[0] - a[0]) * k / 4, z = a[1] + (b[1] - a[1]) * k / 4, d = Math.hypot(Math.max(Math.abs(x - h.x) - 3, 0), Math.max(Math.abs(z - h.z) - 3, 0)); near = Math.min(near, d); gap = Math.min(gap, d - s.w * .305); } if (near > (p.vill ? 12 : 7)) far++; }
    if (p.vill && p.streets.some(s => s.w > 4.2)) wide++;
    const seen = new Set([0]); for (let r = 0; r < L.length; r++) L.forEach((s, i) => { if (!seen.has(i) && [...seen].some(j => s.pts.some(a => L[j].pts.some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.6)))) seen.add(i); }); if (seen.size < L.length) cut++; }
  ok(gap > 0, m.id + ': no asphalt under a house', 'least gap ' + gap.toFixed(2)); ok(!far, m.id + ': every house has a street near', far || ''); ok(!wide && !cut, m.id + ': villages have lanes, all streets are joined', wide + ' ' + cut);
  const s = new Sim({ mission: m, world: flatWorld(m) }), H = s.ents.filter(e => /^house\d/.test(e.k));
  for (const t of m.towns || []) { const n = {}; let all = 0; for (const e of H) if (Math.hypot(e.x - t[0], e.z - t[1]) < 36) { n[e.k] = (n[e.k] || 0) + 1; all++; } if (all) ok(Math.max(...Object.values(n)) / all > .55 && Object.keys(n).length <= 3, m.id + ': one face for the town at ' + t[0] + ',' + t[1], JSON.stringify(n)); }
  if (m.towns?.length) ok(/^house[0-3]$/.test(homeKind(m, m.towns[0][0], m.towns[0][1], 5)), m.id + ': the kinds of old saves remain');
}
ok(new Set(shapes).size === shapes.length, 'no two places have the same streets', shapes.length + ' places');
process.exit(bad ? 1 : 0);
