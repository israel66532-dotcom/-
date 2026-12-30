// Tests of the living country (src/econ.js, src/cities.js) on the big map. node test/econ.mjs [real]   (real: with the terrain the game uses)
import { Sim } from '../src/sim.js'; import { MISSIONS } from '../src/data.js'; import { cityPlans, skyline } from '../src/cities.js'; import { flatWorld } from './sim.mjs';
const M = MISSIONS.find(m => m.id === 'isr'), real = process.argv[2] === 'real', world = real ? (await import('./terrain.mjs')).realWorld('isr') : () => flatWorld(M); let bad = 0;
const ok = (c, n, v = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, v); };
// a quiet country: no enemy at all unless the test adds one
const quiet = (over = {}, diff = 'normal') => { const ev = [], s = new Sim({ mission: { ...M, foes: [], barrage: null, raids: [], goals: [{ t: 'survive', n: '' }], survive: 1e9, ...over }, world: world(), diff, on: (k, ...a) => ev.push([k, ...a]) }); s.ev = ev; return s; };
const run = (s, t, f) => { const e = s.t + t; while (s.t < e - 1e-6) { s.step(.05); f?.(); } }, ev = (s, k) => s.ev.filter(e => e[0] === k), S = (s, n) => s.econ.sites.find(q => q.n === n), threat = (s, x, z, cls = 'rocket') => s.launch({ cls, n: 1, dmg: 0, splash: 5, speed: 27, arc: .2, scatter: 0 }, x + 160, 3, z, x, z);

// the streets are closed to the army; for the civil traffic they must be free of buildings: open the ground again, except under them
const openTowns = s => { const N = s.nav, dry = s.world.land, on = new Uint8Array(N.N * N.N); for (const e of s.ents) if (e.isB) { const [w, d] = e.def.s, h = e.turned ? e.h : 0, c = Math.cos(h), n = Math.sin(h), R = Math.hypot(w, d) / 2 + 2; for (let x = e.x - R; x <= e.x + R; x += .7) for (let z = e.z - R; z <= e.z + R; z += .7) { const X = Math.floor(x / 2) * 2 + 1 - e.x, Z = Math.floor(z / 2) * 2 + 1 - e.z; if (Math.abs(X * c - Z * n) < w / 2 && Math.abs(X * n + Z * c) < d / 2) on[N.cell(x, z)] = 1; } } for (let i = 0; i < on.length; i++) N.land[i] = dry[i] && !on[i] ? 1 : 0; };
{ // cities: 25 to 30 buildings, everything reachable along the streets
  const s = quiet(), P = cityPlans(M), hq = s.exitOf(s.hq); let least = 1e9; openTowns(s);
  for (const c of P) {
    least = Math.min(least, c.lots.length); let block = 0; for (const st of c.streets) for (let i = 1; i < st.pts.length; i++) { const [a, b] = st.pts[i - 1], [d, e] = st.pts[i]; for (let t = 0; t <= 1; t += .25) if (!s.nav.free(a + (d - a) * t, b + (e - b) * t)) block++; }
    const ends = [c.streets[0].pts[0], c.streets[0].pts.at(-1), ...c.streets.filter((q, i) => i && q.w > 6).flatMap(q => [q.pts[0], q.pts.at(-1)])]; let fail = 0, worst = 0;
    for (const e of ends) { const p = s.nav.path(hq[0], hq[1], e[0], e[1]); if (p.partial) fail++; for (const f of ends) if (f !== e) { const q = s.nav.path(e[0], e[1], f[0], f[1]); let L = 0, x = e[0], z = e[1]; for (const [a, b] of q) { L += Math.hypot(a - x, b - z); x = a; z = b; } if (q.partial) fail++; worst = Math.max(worst, L / Math.hypot(f[0] - e[0], f[1] - e[1])); } }
    let through = 0; for (const st of c.streets) { const a = st.pts[1], b = st.pts.at(-2), q = s.nav.path(...a, ...b); let L = 0, x = a[0], z = a[1]; for (const [d, e] of q) { L += Math.hypot(d - x, e - z); x = d; z = e; } if (!q.partial && L < Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.25 + 4) through++; }
    ok(!block && !fail && through === c.streets.length && worst < 1.6, `city ${c.n}`, `${c.lots.length} buildings, streets passed ${through}/${c.streets.length}, blocked points ${block}, unreachable ${fail}, longest way round ${worst.toFixed(2)}`);
  }
  ok(least >= 25, 'at least 25 buildings in every city', least);
  const tw = c => c.lots.filter(l => l.k.startsWith('ctower')), ta = tw(P[2]); ok(ta.length >= 9 && ta.length <= 12 && new Set(ta.map(l => l.k)).size >= 5 && P.every(c => skyline(tw(c))), 'a mixed skyline', ta.length + ' towers, ' + new Set(ta.map(l => l.k)).size + ' designs');
  // a column drives round the cities, from the headquarters to each of the other bases, and arrives together
  for (const b of M.geo.bases.slice(0, 1).concat(M.geo.bases.slice(2))) { const s = quiet(), us = []; for (let i = 0; i < 8; i++) us.push(s.addU('merkava', 296 + i % 4 * 5, 425 + (i / 4 | 0) * 5, 0)); s.move(us, b[1], b[2] + 18, 'move'); run(s, 130); const far = us.map(u => Math.round(Math.hypot(u.x - b[1], u.z - b[2] - 18))); ok(far.every(d => d < 25), 'a column reaches ' + b[0], far.join(' ')); }
}
{ // income follows the working day
  const s = quiet(), at = {}; run(s, 700, () => { const h = Math.floor(s.econ.hour); at[h] = s.econ.perMin; }); const night = at[2] ?? at[1] ?? at[3]; ok(at[12] > night * 1.8, 'income at noon against the night', `${at[12]} / ${night}`); ok(at[7] < at[10], 'morning rises', `${at[7]} -> ${at[10]}`); ok(Math.abs(Object.values(s.econ.by).reduce((a, b) => a + b, 0) - s.stats.earned) < s.stats.earned * .7, 'earned money is on the books');
}
{ // an alert empties only the places under fire, and gives the true time of arrival
  const s = quiet(); for (const e of s.ents) if (e.def.ad) e.def.isB && s.kill(e); run(s, 100); const before = s.econ.perMin, p = threat(s, M.cities[2].x, M.cities[2].z), t0 = s.t; run(s, .5); const a = s.alerts.find(a => a.area === M.cities[2].n); ok(a && s.alerts.length === 1, 'one alert, for the right city', s.alerts.map(a => a.area).join()); const eta = s.t + a.eta; let hit = 0, low = 1e9; run(s, 30, () => { if (p.dead && !hit) hit = s.t; low = Math.min(low, s.econ.perMin); });
  ok(Math.abs(hit - eta) < .5, 'time of arrival', `said ${(eta - t0).toFixed(1)} s, was ${(hit - t0).toFixed(1)} s`); ok(low < before && low > before * .7, 'income falls, not everywhere', `${before} -> ${low}`); ok(ev(s, 'alert').length === 1 && ev(s, 'allclear').length === 1, 'alert and all-clear once each'); run(s, 20); ok(!s.alerts.length && s.econ.sheltered < .01, 'back to work');
}
{ // a port under attack closes, the crews open it again; the quick repair is faster
  const s = quiet(), q = S(s, 'נמל חיפה'); run(s, 5); s.dmg(q.e, 1e5, 'he', null); run(s, 1); ok(q.state === 'closed' && !q.e.dead, 'port closed, not lost', q.state); const paid = ev(s, 'trade').length; run(s, 120); ok(!ev(s, 'trade').some(e => s.econ.ships.find(x => x.e === e[1])?.lane?.site === q), 'no ship unloads in a closed port'); const h1 = q.e.hp / q.e.mhp; ok(h1 > .2 && h1 < .7, 'crews repair by themselves, slowly', h1.toFixed(2));
  s.dmg(q.e, 1e5, 'he', null); const m = s.money; ok(s.econCmd('repair', q.e.id) === null && s.money === m - 600, 'repair ordered'); run(s, 32); ok(q.state !== 'closed' && q.e.hp / q.e.mhp > .8, 'quick repair', (q.e.hp / q.e.mhp).toFixed(2)); void paid;
}
{ // ships arrive on their lanes, pay once and leave the map; they never touch land
  const s = quiet(); let dry = 0, seen = new Set(), left = new Set(); run(s, 420, () => { for (const q of s.econ.ships) if (!q.fish) { seen.add(q.e.id); const e = q.e; if (e.x > 0 && e.z < s.size && s.t % .5 < .05) for (const k of [-.45, 0, .45]) { const x = e.x + Math.sin(e.h) * e.def.len * k, z = e.z + Math.cos(e.h) * e.def.len * k; if (x > 0 && z < s.size && s.nav.free(x, z)) dry++; } } for (const e of ev(s, 'gone')) left.add(e[1].id); });
  const T = ev(s, 'trade').filter(e => e[1].k !== 'tfishing'), by = k => T.filter(e => e[1].k === k).length; ok(T.length >= 8, 'ships unload in seven minutes', `${T.length}: ` + ['tcontainer', 'ttanker', 'tcargo', 'tferry'].map(k => k + ' ' + by(k)).join(', ')); ok(new Set(T.map(e => e[1].id)).size === T.length, 'each ship pays once'); ok(left.size >= 5, 'ships leave the map', left.size); ok(!dry, 'hulls stay in the water', dry); ok(s.ents.every(e => !e.def.trade || !e.path), 'nobody gives them orders');
}
{ // boats close a lane, an escort opens it
  const s = quiet(), l = s.econ.lanes[0]; for (const e of s.ents) if (e.k === 'patrol') s.kill(e); run(s, 5); const b = [0, 1, 2].map(i => s.addU('boat', 296 + i * 4, 118, 1)); run(s, 3); ok(S(s, 'נמל חיפה').state === 'blocked', 'boats block the lane'); ok(s.econ.loss.sea > 0, 'loss at sea is shown', s.econ.loss.sea); s.move(b, 300, 120, 'hold');
  s.addU('saar', 320, 130, 0); run(s, 45); ok(S(s, 'נמל חיפה').state === 'open' && b.every(q => q.dead), 'a Saar 6 reopens it');
}
{ // choices of the player
  const s = quiet(); run(s, 61); const n = s.ents.length, m = s.money; ok(s.econCmd('reserve') === null && s.ents.length === n + 8, 'reservists'); run(s, 1); ok(s.econ.loss.reserve > 0 && s.econ.choices.find(c => c.k === 'reserve').on, 'fewer people at work', s.econ.loss.reserve); ok(typeof s.econCmd('reserve') === 'string', 'not twice'); const e = s.stats.earned; ok(s.econCmd('bond') === null && s.money > m + 4900, 'war loan'); run(s, 310); ok(s.econ.debt === 0, 'loan paid back'); ok(s.stats.earned - e < 40000, 'the loan is not income'); ok(s.econCmd('aid') === null, 'aid package');
  const p = s.mine('cport')[0]; ok(s.makes(p).sort().join() === 'patrol,saar', 'the port builds ships', s.makes(p).join()); s.money = 9000; ok(s.enqueue(p, 'patrol') === null, 'order a patrol boat'); run(s, 20); ok(s.ents.filter(e => e.k === 'patrol').some(e => Math.hypot(e.x - p.x, e.z - p.z) < 50), 'it leaves the port');
}
{ // a fallen base brings help once, the cease-fire decides by what was achieved
  const s = quiet(), said = k => ev(s, 'news').filter(e => e[1].key === k).length; run(s, 170); const near = e => e.team === 0 && Math.hypot(e.x - M.geo.bases[0][1], e.z - M.geo.bases[0][2]) < 50, m = s.money, n = s.ents.filter(e => e.k === 'merkava').length; ok(s.ents.some(e => near(e) && e.isB), 'the northern base stands');
  for (const e of s.ents) if (near(e) && e.isB && !e.def.civ && !e.def.econ) s.kill(e); run(s, 2); ok(said('basefall') === 1 && said('comeback') === 1, 'base lost, help is on its way'); ok(s.money >= m + 4000 && s.ents.filter(e => e.k === 'merkava').length === n + 3, 'money and tanks arrive'); run(s, 5); ok(said('comeback') === 1, 'only once for a base');
  const end = part => { const s = quiet({ foes: M.foes }); let L = s.ents.filter(e => e.team === 1 && e.isB && !e.k.startsWith('etower')); for (const e of L.slice(0, Math.ceil(L.length * part))) s.kill(e); s.t = s.truce.t - 1; run(s, 2); return s.ended; };
  const a = end(.7), b = end(.3); ok(a?.win && a.stars === 1, 'cease-fire with most targets gone is a one-star win', a?.why); ok(b && !b.win, 'cease-fire with most targets standing is a loss', b?.why);
}
{ // the older theatres have alerts and no economy
  const m = MISSIONS.find(m => m.id === 'gaza'); let n = 0, jump = 0; const s = new Sim({ mission: m, world: flatWorld(m), on: k => { if (k === 'alert') n++; } }), last = new Map(); run(s, 200, () => { for (const a of s.alerts) { if (!(a.eta >= 0 && a.eta < 100)) jump++; } }); ok(s.econ === null && Array.isArray(s.alerts) && n > 0 && !jump, 'alerts in gaza', n); ok(typeof s.econCmd('aid') === 'string', 'no economy there'); void last;
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
