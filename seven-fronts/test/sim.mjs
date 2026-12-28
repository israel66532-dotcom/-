// Headless balance / crash test: a simple scripted commander plays every mission.
import { Sim } from '../src/sim.js'; import { MISSIONS, UNITS } from '../src/data.js';
export function flatWorld(m) { const N = 120, land = new Uint8Array(N * N), sea = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) { const x = (i % N) * 2; if (m.sea && x < m.sea.w - 6) sea[i] = 1; else if (!m.sea || x > m.sea.w) land[i] = 1; } return { land, sea, waterY: -.6, heightAt: (x) => m.sea && x < m.sea.w - 2 ? -3 : 0 }; }
export function bot(s) {
  let next = 0; const plan = ['power', 'supply', 'irondome', 'barracks', 'tower', 'power', 'factory', 'supply', 'irondome', 'dronebase', 'tower', 'power', 'airbase', 'tech', 'power', 'sling', 'irondome', 'arrow', 'power', 'beam', 'tower']; let pi = 0;
  return () => {
    if (s.t < next) return; next = s.t + 1.5; const [px, pz] = s.m.player;
    if (pi < plan.length) { let k = plan[pi]; if (s.m.ban.includes(k)) { pi++; return; } if (!s.locked(k) && s.money >= (s.pwUse > s.pwGen ? 0 : 0)) { for (let i = 0; i < 40; i++) { let ox = px, oz = pz; if (k === 'irondome' && s.m.towns.length) { const t = s.m.towns[pi % s.m.towns.length]; ox = (px + t[0] * 2) / 3; oz = (pz + t[1] * 2) / 3; } const a = i * 2.4 + pi, r = 14 + i * 1.1; const e = s.place(k, ox + Math.cos(a) * r, oz + Math.sin(a) * r); if (!e) { pi++; break; } if (e === 'אין מספיק תקציב') break; } } }
    const q = (b, k, max) => { for (const e of s.mine(b)) if (e.q.length < 1 && s.ents.filter(u => u.team === 0 && u.k === k).length < max) s.enqueue(e, k); };
    q('hq', 'd9', 2); q('supply', 'truck', 5); const rich = s.money > 1500 || pi > 8; if (rich) { q('factory', 'merkava', 10); q('barracks', 'spike', 6); q('barracks', 'rifle', 6); q('factory', 'roem', 3); q('dronebase', 'hermes', 2); q('airbase', 'f15', 4); q('factory', 'namer', 3); if (s.up.x === undefined) q('tech', 'ammo', 1); }
    const army = s.ents.filter(u => u.team === 0 && !u.isB && u.def.w && u.kind !== 'jet' && u.kind !== 'ship');
    const goal = () => { let b = null, bd = 1e9; for (const g of s.m.goals) if (g.t === 'kill') for (const e of s.ents) if (e.team === 1 && e.k === g.k) { const d = Math.hypot(e.x - px, e.z - pz); if (d < bd) { bd = d; b = e; } } return b; };
    if (army.length >= 14 && !s.m.survive) { const g = goal(); if (g && !(s.botGo > s.t)) { s.botGo = s.t + 25; s.move(army, g.x, g.z, 'amove'); for (const j of s.ents) if (j.kind === 'jet' && j.st === 'park') s.attack([j], g); for (const p of ['sat', 'strike', 'cyber', 'tlam', 'b2', 'para']) if (s.powerState(p) === 0) s.power(p, g.x, g.z); if (s.powerState('abrams') === 0) s.power('abrams', 0, 0); } }
  };
}
if (process.argv[1].endsWith('sim.mjs')) for (const diff of (process.argv[2] || 'easy,normal,hard').split(',')) for (const m of MISSIONS) {
  const s = new Sim({ mission: m, diff, world: flatWorld(m), seed: +(process.argv[3] || 1) }), b = bot(s); const t0 = Date.now(); let mx = 0;
  while (!s.ended && s.t < 2700) { const a = performance.now(); s.step(1 / 20); b(); mx = Math.max(mx, performance.now() - a); for (const e of s.ents) if (!(e.x > -500 && e.x < 800) || Number.isNaN(e.hp) || Number.isNaN(e.y)) throw new Error('NaN ' + e.k + ' ' + e.o); if (Number.isNaN(s.money)) throw new Error('money'); }
  console.log(diff.padEnd(7), m.id.padEnd(5), s.ended ? (s.ended.win ? 'WIN ' : 'LOSE') + ' ' + s.ended.stars : 'time', 't=' + (s.t / 60).toFixed(1) + 'm', 'town', s.town.toFixed(2), 'rank', s.rank, 'ents', s.ents.length, JSON.stringify(s.stats), s.gs.map(g => g.s).join(' '), 'ms/step', ((Date.now() - t0) / (s.t * 20)).toFixed(2), 'max', mx.toFixed(0), s.ended?.why || '');
}
