// The home front stays out of the ground war, on every map: node test/zones.mjs [real]
import { Sim } from '../src/sim.js'; import { MISSIONS, BLDS, SIDES } from '../src/data.js'; import { inZone, cityPlans } from '../src/cities.js'; import { flatWorld, bot } from './sim.mjs';
const real = process.argv[2] === 'real' ? (await import('./terrain.mjs')).realWorld : null, only = process.argv[3]; let bad = 0;
const ok = (c, n, v = '') => { if (!c) bad++; if (!c || !/^\s/.test(n)) console.log(c ? 'ok  ' : 'FAIL', n, v); }, box = e => { const [w, d] = e.def.s, h = e.turned ? e.h : 0, c = Math.cos(h), s = Math.sin(h); return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => [e.x + a * w / 2 * c + b * d / 2 * s, e.z - a * w / 2 * s + b * d / 2 * c]); };
for (const m of MISSIONS) {
  if (only && only !== m.id) continue; const world = real ? real(m.id)() : flatWorld(m), s = new Sim({ mission: m, world }), Z = s.zones, army = e => !e.def.civ && !e.def.econ && !e.def.trade && e.team !== 2, inn = [];
  if (!m.towns.length && !m.vill?.length && !m.cities) { console.log('--  ', m.id, 'no towns'); continue; }
  for (const e of s.ents) if (e.isB && (army(e) || e.def.pile) && box(e).some(p => inZone(Z, ...p))) inn.push(e.k + ' ' + e.x + ',' + e.z);
  ok(!inn.length, m.id + ': no army building or depot in a zone', inn.join(' | '));
  ok(s.ents.filter(e => e.def.civ).every(e => inZone(Z, e.x, e.z)), m.id + ': every home is in a zone', Z.length + ' zones');
  // orders into a zone end at its edge
  let far = 0; const g = s.ents.filter(e => e.team === 0 && !e.isB && e.kind !== 'jet' && !e.def.alt && e.lay === 'land' && army(e)); for (const q of Z) { const x = q.poly.reduce((a, p) => a + p[0], 0) / q.poly.length, z = q.poly.reduce((a, p) => a + p[1], 0) / q.poly.length; s.move(g, x, z, 'move'); if (g.some(u => inZone(Z, ...u.dest) && !s.nav.near(...u.dest))) far++; }
  ok(!far, m.id + ': orders stop at the edge'); ok(s.canPlace('tower', m.cities ? m.cities[0].x : (m.towns[0] || m.vill[0])[0], m.cities ? m.cities[0].z : (m.towns[0] || m.vill[0])[1]) === 'אזור מגורים: אין בנייה צבאית', m.id + ': no building in a zone');
  // paratroops over a town come down beside it, and ground waves never aim at a town
  { const q = Z[0], x = q.poly.reduce((a, p) => a + p[0], 0) / q.poly.length, z = q.poly.reduce((a, p) => a + p[1], 0) / q.poly.length, n = s.ents.length, id = new Set(s.ents); s.seen.fill(1); s.powerState = () => 0; s.power('para', x, z); for (let i = 0; i < 400; i++) s.step(.05); const p = s.ents.filter(e => !id.has(e) && !e.isB && e.team === 0 && e.kind === 'inf'); ok(p.length && p.every(e => !inZone(Z, e.x, e.z)), m.id + ': paratroops land outside', p.length);
    const T = s.ents.filter(e => e.team === 1 && !e.isB).slice(0, 20).map(u => s.waveTarget(u)).filter(Boolean); ok(T.every(t => !t.def.civ && !t.def.econ && !inZone(Z, t.x, t.z)), m.id + ': ground waves aim at the army', T.length); }
  // a whole game: nobody of either side inside, nobody shut in, right colours
  const f = new Sim({ mission: m, world: real ? real(m.id)() : flatWorld(m), seed: 7 }), b = bot(f); let hits = 0, lost = new Set(), pal = 0; const T = m.size ? 900 : 420; let next = 20;
  while (f.t < T && !f.ended) { f.step(.05); b(); if (f.t < next) continue; next += 10;
    for (const e of f.ents) { if (!SIDES[e.pal]) pal++; if (!e.isB && !e.dead && !e.def.alt && e.kind !== 'jet' && e.lay === 'land' && army(e) && inZone(Z, e.x, e.z) && !(e.drop > 0)) { hits++; if (hits < 4) console.log('     in zone:', e.k, e.team, e.o, e.x.toFixed(1), e.z.toFixed(1), 't', f.t.toFixed(0)); } }
    const N = f.nav, h = N.near(f.hq.x, f.hq.z + 8), seen = new Uint8Array(N.N * N.N), q = [N.cell(...h)]; seen[q[0]] = 1; while (q.length) { const i = q.pop(), a = i % N.N; for (const j of [a ? i - 1 : -1, a < N.N - 1 ? i + 1 : -1, i - N.N, i + N.N]) if (j >= 0 && j < seen.length && !seen[j] && N.land[j]) { seen[j] = 1; q.push(j); } }
    for (const e of f.ents) if (!e.dead && !e.isB && !e.def.alt && e.kind !== 'jet' && e.lay === 'land' && army(e)) { const p = N.near(e.x, e.z); if (!p || !seen[N.cell(...p)]) lost.add(e.k + e.team + '@' + e.x.toFixed(0) + ',' + e.z.toFixed(0)); }
  }
  ok(!hits, m.id + ': nobody entered a zone in a game of ' + (f.t / 60).toFixed(1) + ' min', hits || ''); ok(!lost.size, m.id + ': nobody was shut in', [...lost].slice(0, 5).join(' ')); ok(!pal, m.id + ': everybody has a side\'s colour');
}
{ // bases that join: all their buildings and units stand, in the open, off the roads, apart from each other
  const m = MISSIONS.find(q => q.id === 'isr'), seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const more = m.outposts[0]; for (const o of [...m.outposts, { ...more, b: [...more.b, 'tower', 'tower', 'factory', 'irondome', 'tower'], n: 'eleven buildings' }]) {
    const s = new Sim({ mission: { ...m, foes: [], barrage: null, raids: [], outposts: [] }, world: real ? real('isr')() : flatWorld(m) }), was = new Set(s.ents); s.outpost(o); const N = s.ents.filter(e => !was.has(e)), B = N.filter(e => e.isB), U = N.filter(e => !e.isB); let e1 = '';
    if (B.length !== o.b.length || U.length !== o.u.length) e1 += ` ${B.length}/${o.b.length} buildings ${U.length}/${o.u.length} units`;
    for (const b of B) { const [w, d] = b.def.s, r = Math.min(w, d) / 2; if (box(b).some(p => inZone(s.zones, ...p))) e1 += ` ${b.k} in a zone`; if (m.armyRoads.some(q => q.pts.some((p, i) => i && seg(b.x, b.z, q.pts[i - 1], p) < q.w / 2 + r))) e1 += ` ${b.k} on a road`; if (Math.hypot(b.x - o.x, b.z - o.z) > 50) e1 += ` ${b.k} far away`; for (const c of B) if (c !== b && Math.abs(c.x - b.x) < (w + c.def.s[0]) / 2 && Math.abs(c.z - b.z) < (d + c.def.s[1]) / 2) e1 += ` ${b.k} on ${c.k}`; for (const u of U) if (!u.def.alt && Math.abs(u.x - b.x) < w / 2 && Math.abs(u.z - b.z) < d / 2) e1 += ` ${u.k} under ${b.k}`; }
    ok(!e1, 'base joins: ' + o.n, e1); }
}
{ // a building that would shut the last way is refused
  const m = MISSIONS.find(q => q.id === 'gaza'), w = flatWorld(m), N = m.size / 2; for (let z = 0; z < N; z++) if (z < 60 || z > 61) w.land[z * N + 75] = 0; const s = new Sim({ mission: { ...m, id: 'open', towns: [], vill: [], foes: [] }, world: w }); s.seen.fill(1); s.addB('power', 176, 122, 0); ok(s.canPlace('tower', 155, 122) === 'הבנייה כאן תחסום את הדרך', 'the last passage cannot be closed', s.canPlace('tower', 155, 122)); ok(s.canPlace('tower', 170, 104) === null, 'beside it building is allowed', s.canPlace('tower', 170, 104) || '');
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
