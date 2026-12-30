// Street plans for the towns and villages of the small maps, in the format of src/cities.js: { n, x, z, r, streets: [{ pts, w }], lots, open }.
// The game stands the houses in a ring (world-geo.js houseTargets); the streets follow them: a ring road outside, two to four streets that run
// between the houses into a paved square in the middle. Pure and deterministic, no three.js.
const KERB = 2.35;      // half of a street 4.6 wide with its pavements (world-streets.js halfStreet)

export function townPlans(mission, houses, shut = () => false) {
  const out = [], list = [...(mission.towns || []).map((t) => [t, 0]), ...(mission.vill || []).map((t) => [t, 1])], N = mission.size || 240;
  for (const [t, vill] of list) {
    const [x, z] = t, all = houses.filter((h) => h[2] === vill && h[3] === x && h[4] === z), hs = all.filter((h) => !h[5]); if (!hs.length) continue;
    // ring road: a square with cut corners that clears every house
    const H = Math.max(...hs.map((h) => Math.max(Math.abs(h[0] - x), Math.abs(h[1] - z)))) + 3 + 1.0 + KERB, D = Math.max(1.42 * H, Math.max(...hs.map((h) => Math.abs(h[0] - x) + Math.abs(h[1] - z))) + 6 + (1.3 + KERB) * 1.42), c = Math.max(5, 2 * H - D);
    const P = [[H, -(H - c)], [H, H - c], [H - c, H], [-(H - c), H], [-H, H - c], [-H, -(H - c)], [-(H - c), -H], [H - c, -H]];
    // where a ray from the middle leaves the ring, as a position along it
    const seg = P.map((p, i) => [p, P[(i + 1) % 8]]), cut = (a) => { const dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i < 8; i++) { const [p, q] = seg[i], ex = q[0] - p[0], ez = q[1] - p[1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-6) continue; const s = (p[0] * ez - p[1] * ex) / det, u = (p[0] * dz - p[1] * dx) / det; if (s > 0 && u >= 0 && u < 1) return { i, u, x: p[0] + ex * u, z: p[1] + ez * u }; } return null; };
    // the clearance of a street that leaves the middle at angle a: distance of its centre line to the nearest house wall
    const gap = (a) => { let m = 1e9; for (let r = 2; r < H; r += 0.5) for (const h of hs) m = Math.min(m, Math.hypot(Math.max(Math.abs(x + Math.cos(a) * r - h[0]) - 3, 0), Math.max(Math.abs(z + Math.sin(a) * r - h[1]) - 3, 0))); return m; };
    const cand = []; for (let k = 0; k < 180; k++) { const a = k / 180 * Math.PI * 2, g = gap(a); if (g > 1.35) cand.push([g, a]); }
    cand.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    const arms = [], turn = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); };
    // the first pair: two streets nearly in line make the main street of the place
    let pair = null; for (const p of cand) for (const q of cand) if (turn(p[1], q[1]) > 2.5) { const s = Math.min(p[0], q[0], 2.6) + 0.5 * turn(p[1], q[1]); if (!pair || s > pair[0]) pair = [s, p[1], q[1]]; }
    if (pair) arms.push(pair[1], pair[2]); for (const q of cand) if (arms.length < (vill ? 3 : 4) && arms.every((a) => turn(a, q[1]) > 0.85)) arms.push(q[1]);
    if (!arms.length) arms.push(0);
    const ex = arms.map(cut).filter(Boolean).sort((p, q) => p.i + p.u - q.i - q.u), W = (p) => [+(x + p[0]).toFixed(2), +(z + p[1]).toFixed(2)], streets = [];
    if (pair) { const a = cut(arms[0]), b = cut(arms[1]), pts = []; for (const [q, n, m] of [[a, 5, 0], [b, 5, 1]]) for (let k = 0; k <= n; k++) { const s = m ? k / n : 1 - k / n; if (!m || k) pts.push(W([q.x * s, q.z * s])); } streets.push({ pts, w: 4.6 }); }
    const inner = pair ? arms.slice(2) : arms; for (const a of inner) { const q = cut(a); if (q) streets.push({ pts: [0, 0.25, 0.5, 0.75, 1].map((s) => W([q.x * s, q.z * s])), w: 4.6 }); }
    if (ex.length === 1) ex.push(Object.assign({}, ex[0], { i: (ex[0].i + 4) % 8, x: -ex[0].x, z: -ex[0].z }));
    ex.sort((p, q) => p.i + p.u - q.i - q.u);
    ex.forEach((p, k) => { const q = ex[(k + 1) % ex.length], pts = [W([p.x, p.z])]; let i = p.i; const end = k + 1 < ex.length ? q.i : q.i + 8; for (; i < end; i++) { const c0 = P[(i + 1) % 8]; if (Math.hypot(c0[0] - p.x, c0[1] - p.z) > 1.5 && Math.hypot(c0[0] - q.x, c0[1] - q.z) > 1.5) pts.push(W(c0)); } pts.push(W([q.x, q.z])); streets.push({ pts, w: 4.6 }); });
    // a border fence close by: the ring road stops short of it
    for (let k = streets.length - 1; k >= 0; k--) { const s = streets[k], fine = []; let run = []; for (let i = 0; i + 1 < s.pts.length; i++) { const [a, b] = s.pts[i], [e, f] = s.pts[i + 1], n = Math.ceil(Math.hypot(e - a, f - b) / 2); for (let q = 0; q < n; q++) fine.push([a + (e - a) * q / n, b + (f - b) * q / n]); } fine.push(s.pts[s.pts.length - 1]); if (!fine.some((p) => shut(p[0], p[1]))) continue;
      const cut2 = []; for (const p of fine) if (shut(p[0], p[1])) { if (run.length > 3) cut2.push(run); run = []; } else run.push(p); if (run.length > 3) cut2.push(run); streets.splice(k, 1, ...cut2.map((pts) => ({ pts, w: s.w }))); }
    const room = Math.min(...hs.map((h) => Math.hypot(Math.max(Math.abs(h[0] - x) - 3, 0), Math.max(Math.abs(h[1] - z) - 3, 0))));
    const zone = P.map(W); if (zone.some((p) => p[0] < 4 || p[1] < 4 || p[0] > N - 4 || p[1] > N - 4)) continue;
    out.push({ n: '', x, z, r: +Math.max(H * 1.13 + 2.6, ...all.filter((h) => h[5]).map((h) => Math.hypot(h[0] - x, h[1] - z) + 3)).toFixed(1), small: true, vill, zone, streets, lots: all.map((h) => ({ k: 'house', x: h[0], z: h[1], rot: 0 })), open: [{ x, z, r: Math.min(vill ? 4.2 : 5.6, Math.max(3.2, room - 0.6)), plaza: true }] });
  }
  return out;
}

/** the civil airport of the country map (built by src/life-air.js): { x, z, hx, hz } its closed level ground, at(x, z, m) = on it or, for trees and
 *  masts, below the way in from the sea; null on other maps */
export function airportOf(mission) {
  const q = mission.airport || (mission.id === 'isr' ? [256, 342, 393, 421] : null); if (!q) return null; const [x0, x1, z0, z1] = q;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, gate: [(x0 + x1) / 2 + 1, z1 + 3.4], on: (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m, at: (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m || x > x0 - 51 - m && x < x0 && z > z0 - 3 - m && z < z0 + 11 + m };
}
