// Headless balance / crash test: a simple scripted commander plays every mission.
// node test/sim.mjs [levels] [seed] [missions] [novice]
import { Sim } from '../src/sim.js'; import { MISSIONS, UNITS, BLDS } from '../src/data.js'; import { opBot } from './op.mjs';
const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [e, f] = P[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; };
export function flatWorld(m) {
  const size = m.size || 240, N = size / 2, land = new Uint8Array(N * N), sea = new Uint8Array(N * N), g = m.geo, c = g?.coast, gulf = g && [...g.redSea, [size * .44, size + 9], [size * .4, size + 9]], S = g && [[-9, -9], ...(c[0][0] > size / 2 ? [[c[0][0], -9]] : []), ...c, [-9, size * .73]];
  for (let i = 0; i < N * N; i++) { const x = (i % N) * 2 + 1, z = (i / N | 0) * 2 + 1; if (g) { if (inP(S, x, z)) sea[i] = 1; else if (!inP(g.kinneret, x, z) && !inP(g.deadSea, x, z) && !(size > 240 && inP(gulf, x, z))) land[i] = 1; else if (size > 240 && inP(gulf, x, z)) sea[i] = 1; } else if (m.sea && x - 1 < m.sea.w - 6) sea[i] = 1; else if (!m.sea || x - 1 > m.sea.w) land[i] = 1; }
  return { land, sea, waterY: -.6, heightAt: g ? () => 0 : x => m.sea && x < m.sea.w - 2 ? -3 : 0 };
}
// who 'novice': a beginner who acts slowly, builds little, never uses commander powers and only the plainest choices of the economy
// like a person: buildings go behind the headquarters, away from the enemy, towers and air defence in front; a lost key building is built again
const spotFor = (s, k, pi, px, pz) => { let ox = px, oz = pz; if (k === 'irondome' && s.m.towns.length) { const t = s.m.towns[pi % s.m.towns.length]; ox = (px + t[0] * 2) / 3; oz = (pz + t[1] * 2) / 3; } const F = s.m.foes.filter(f => Math.hypot(f.x - px, f.z - pz) < 190), fx = F.length ? F.reduce((a, f) => a + f.x, 0) / F.length : px, fz = F.length ? F.reduce((a, f) => a + f.z, 0) / F.length : pz, front = k === 'tower' ? -1 : 1, L = []; for (let i = 0; i < 44; i++) { const a = i * 2.4 + pi, r = 16 + i * .8, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r; L.push([x, z, k === 'irondome' ? i : r * 1.6 - front * Math.hypot(x - fx, z - fz) * .45]); } return L.sort((a, b) => a[2] - b[2]); };
export function bot(s, who) {
  if (s.op) return opBot(s);
  s.build1 = (k, pi, px, pz) => { for (const [x, z] of spotFor(s, k, pi, px, pz)) { const e = s.place(k, x, z); if (!e) return true; if (e === 'אין מספיק תקציב') return false; } return false; };
  const slow = who === 'novice'; let next = 0; const plan = ['power', 'supply', 'irondome', 'barracks', 'tower', 'power', 'factory', 'supply', 'irondome', 'dronebase', 'tower', 'power', 'airbase', 'tech', 'power', 'sling', 'irondome', 'arrow', 'power', 'beam', 'tower']; let pi = 0;
  return () => {
    if (s.t < next) return; next = s.t + (slow ? 7 : 1.5); const [px, pz] = s.m.player;
    for (const k of ['supply', 'barracks', 'factory']) if (plan.indexOf(k) < pi && !s.ents.some(e => e.k === k && e.team === 0 && !e.dead) && !s.locked(k)) { if (s.money >= BLDS[k].cost) s.build1(k, 3, px, pz); if (k !== 'factory') return; }
    if (pi < plan.length) { let k = plan[pi]; if (s.m.ban.includes(k)) { pi++; return; } if (!s.locked(k) && s.money >= (s.pwUse > s.pwGen ? 0 : 0)) { { if (s.build1(k, pi, px, pz)) pi++; } } }
    const q = (b, k, max) => { for (const e of s.mine(b)) if (e.q.length < 1 && s.ents.filter(u => u.team === 0 && u.k === k).length < max) s.enqueue(e, k); };
    q('hq', 'd9', 2); q('supply', 'truck', 5); const rich = s.money > 1500 || pi > 8; if (rich) { q('factory', 'merkava', 10); q('barracks', 'spike', 6); q('barracks', 'rifle', 6); q('factory', 'roem', 3); q('dronebase', 'hermes', 2); q('airbase', 'f15', 4); q('factory', 'namer', 3); if (s.up.x === undefined) q('tech', 'ammo', 1); }
    if (s.econ) { const c = k => s.econ.choices.find(q => q.k === k), free = k => c(k).cd <= 0 && !c(k).err; if (free('aid')) s.econCmd('aid'); if (free('bond') && s.money < 1500 && pi < plan.length) s.econCmd('bond'); if (free('repair') && s.econ.sites.some(q => q.state === 'closed')) s.econCmd('repair'); if (!slow && free('reserve')) s.econCmd('reserve');
      if (s.t > 200) for (const p of s.mine('cport')) if (!p.q.length && s.ents.filter(u => u.team === 0 && u.k === 'patrol').length < (slow ? 2 : 4) && !s.econ.lanes.find(l => l.site.e === p)?.astern) s.enqueue(p, 'patrol'); }
    // at sea: a few patrol boats beside the platform, the others with a merchant ship
    if (s.sea) { if (!s.econ && s.t > 200 && s.money > 2500) for (const h of s.mine('hq')) if (!h.q.length && s.ents.filter(u => u.team === 0 && u.k === 'patrol').length < (slow ? 1 : 2)) s.enqueue(h, 'patrol');
      s.ents.filter(u => u.team === 0 && u.kind === 'ship' && u.def.w && !u.guard).forEach((u, i) => { const T = s.sea.now?.e, R = s.sea.rigs[0]?.e, C = s.sea.civil(), g = T || ((u.id % 2 || !C.length) && R) || C.find(e => s.sea.fair(e)); if (g) s.escort([u], g); }); }
    const army = s.ents.filter(u => u.team === 0 && !u.isB && u.def.w && u.kind !== 'jet' && u.kind !== 'ship');
    const goal = () => { let b = null, bd = 1e9; for (const g of s.m.goals) if (g.t === 'kill' || g.t === 'front') for (const e of s.ents) if (e.team === 1 && e.isB && !e.extra && (g.f ? e.front === g.f : e.k === g.k)) { const d = Math.hypot(e.x - px, e.z - pz); if (d < bd) { bd = d; b = e; } } return b; };
    // when a base is under attack the army turns back first
    if (!(s.botGo > s.t + 12)) { const T = s.ents.find(b => b.team === 0 && b.isB && !b.def.civ && !b.def.econ && s.ents.filter(e => e.team === 1 && !e.isB && e.kind !== 'ship' && Math.hypot(e.x - b.x, e.z - b.z) < (s.econ ? 45 : 32)).length > 2); if (T) { s.botGo = s.t + 15; s.move(army, T.x, T.z + 10, 'amove'); return; } }
    if (army.length >= (slow ? 18 : 14) && !s.m.survive) { const g = goal(); if (g && !(s.botGo > s.t)) { s.botGo = s.t + 25; s.move(army, g.x, g.z, 'amove'); for (const j of s.ents) if (j.kind === 'jet' && j.st === 'park') s.attack([j], g); if (!slow) for (const p of ['sat', 'strike', 'cyber', 'tlam', 'b2', 'para']) if (s.powerState(p) === 0) s.power(p, g.x, g.z); if (!slow && s.powerState('abrams') === 0) s.power('abrams', 0, 0); } }
  };
}
if (process.argv[1].endsWith('sim.mjs')) for (const diff of (process.argv[2] || 'easy,normal,hard').split(',')) for (const m of MISSIONS.filter(m => !process.argv[4] || process.argv[4].includes(m.id))) {
  const s = new Sim({ mission: m, diff, world: flatWorld(m), seed: +(process.argv[3] || 1) }), b = bot(s, process.argv[5]); const t0 = process.cpuUsage(); let mx = 0;
  while (!s.ended && s.t < 2700) { const a = process.cpuUsage(); s.step(1 / 20); mx = Math.max(mx, process.cpuUsage(a).user / 1000); b(); for (const e of s.ents) if (!(e.x > -500 && e.x < 800) || Number.isNaN(e.hp) || Number.isNaN(e.y)) throw new Error('NaN ' + e.k + ' ' + e.o); if (Number.isNaN(s.money)) throw new Error('money'); }
  console.log(diff.padEnd(7), m.id.padEnd(5), s.ended ? (s.ended.win ? 'WIN ' : 'LOSE') + ' ' + s.ended.stars : 'time', 't=' + (s.t / 60).toFixed(1) + 'm', 'town', s.town.toFixed(2), 'rank', s.rank, 'ents', s.ents.length, JSON.stringify(s.stats), s.gs.map(g => g.s).join(' '), 'ms/step', (process.cpuUsage(t0).user / 1000 / (s.t * 20)).toFixed(2), 'max', mx.toFixed(0), s.ended?.why || '');
}
