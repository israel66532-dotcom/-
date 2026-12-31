// Street plans for the towns and villages of the small maps, in the format of src/cities.js: { n, x, z, r, streets: [{ pts, w }], lots, open }.
// The game stands the houses (src/cities.js houseTargets: a ring, and a second row round it); the streets find their way between them, as in the
// real places. A town: a main street from one end to the other, side streets that leave it at different points and run out between the houses, one
// loop street. A village: no plan at all, two or three winding lanes that meet somewhere in the middle and a short lane to every house that lies
// off them. Pure and deterministic, no three.js.
const HALF = 2.35, STEP = 0.8, hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** the free ground of a place as a grid: ways between its houses. hs: [[x, z], ...] middles of the 6 x 6 houses, R half the side of the square */
function ground(cx, cz, hs, R, shut) {
  const n = Math.ceil(2 * R / STEP) + 1, X = (i) => cx - R + (i % n) * STEP, Z = (i) => cz - R + ((i / n) | 0) * STEP, near = (x, z) => Math.max(0, Math.min(n - 1, Math.round((z - cz + R) / STEP))) * n + Math.max(0, Math.min(n - 1, Math.round((x - cx + R) / STEP)));
  /** distance to the nearest house wall */
  const room = (x, z) => { let m = 99; for (const h of hs) m = Math.min(m, Math.hypot(Math.max(Math.abs(x - h[0]) - 3, 0), Math.max(Math.abs(z - h[1]) - 3, 0))); return m; };
  const C = new Float32Array(n * n); for (let i = 0; i < n * n; i++) C[i] = shut(X(i), Z(i)) ? 0 : room(X(i), Z(i));
  // cheapest way from a point to the first cell that `goal` accepts; hard: the least distance to a wall, soft: the one it would like to have
  const way = (x, z, goal, hard, soft, price = () => 0) => {
    const g = new Float64Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1), H = [], put = (d, i) => { let k = H.length; H.push([d, i]); while (k) { const p = (k - 1) >> 1; if (H[p][0] <= H[k][0]) break; [H[p], H[k]] = [H[k], H[p]]; k = p; } }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let k = 0; for (;;) { let c = k * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[k][0] <= H[c][0]) break; [H[k], H[c]] = [H[c], H[k]]; k = c; } } return t; };
    const s = near(x, z); g[s] = 0; put(0, s);
    while (H.length) { const [d, i] = pop(); if (d > g[i]) continue; if (goal(X(i), Z(i), d)) { const p = []; for (let k = i; k >= 0; k = from[k]) p.push([X(k), Z(k)]); return p.reverse(); }
      const a = i % n, b = (i / n) | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v || a + u < 0 || b + v < 0 || a + u >= n || b + v >= n) continue; const q = i + v * n + u, c = C[q]; if (c < hard) continue;
        const w = d + Math.hypot(u, v) * STEP * (1 + (c < soft ? 3 * (soft - c) / soft : 0) + price(X(q), Z(q))); if (w < g[q] - 1e-6) { g[q] = w; from[q] = i; put(w, q); } } }
    return null; };
  const sight = (a, b, hard) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(l / 0.5); for (let i = 1; i < k; i++) { const x = a[0] + (b[0] - a[0]) * i / k, z = a[1] + (b[1] - a[1]) * i / k; if (room(x, z) < hard || shut(x, z)) return false; } return true; };
  /** the way as a few straight pieces, at most `most` long (a lane keeps its turns, a street does not) */
  const straight = (p, hard, most = 99) => { const o = [p[0]]; let i = 0; while (i < p.length - 1) { let j = i + 1; for (let k = p.length - 1; k > j; k--) if (Math.hypot(p[k][0] - p[i][0], p[k][1] - p[i][1]) <= most && sight(p[i], p[k], hard)) { j = k; break; } o.push(p[j]); i = j; }
    // the generator rounds corners by a quarter of the pieces beside them: keep that short, or a long piece swings into a house
    const r = [o[0]]; for (let k = 1; k < o.length - 1; k++) for (const q of [o[k - 1], null, o[k + 1]]) { if (!q) { r.push(o[k]); continue; } const l = Math.hypot(q[0] - o[k][0], q[1] - o[k][1]), e = 3.2; if (l > 2 * e) r.push([o[k][0] + (q[0] - o[k][0]) * e / l, o[k][1] + (q[1] - o[k][1]) * e / l]); } if (o.length > 1) r.push(o[o.length - 1]); return r; };
  return { room, way, straight };
}

export function townPlans(mission, houses, shut = () => false) {
  const out = [], list = [...(mission.towns || []).map((t) => [t, 0]), ...(mission.vill || []).map((t) => [t, 1])], N = mission.size || 240;
  for (const [t, vill] of list) {
    const [x, z] = t, all = houses.filter((h) => h[2] === vill && h[3] === x && h[4] === z), hs = all.filter((h) => !h[5]); if (!hs.length) continue;
    // the strip between the two rows of houses (src/cities.js outerHouses leaves it free): a square with cut corners, H from the middle
    const H = Math.max(...hs.map((h) => Math.max(Math.abs(h[0] - x), Math.abs(h[1] - z)))) + 3 + 1.0 + HALF, D = Math.max(1.42 * H, Math.max(...hs.map((h) => Math.abs(h[0] - x) + Math.abs(h[1] - z))) + 6 + (1.3 + HALF) * 1.42), c = Math.max(5, 2 * H - D);
    const P = [[H, -(H - c)], [H, H - c], [H - c, H], [-(H - c), H], [-H, H - c], [-H, -(H - c)], [-(H - c), -H], [H - c, -H]], W = (p) => [+(x + p[0]).toFixed(2), +(z + p[1]).toFixed(2)], zone = P.map(W); if (zone.some((p) => p[0] < 4 || p[1] < 4 || p[0] > N - 4 || p[1] > N - 4)) continue;
    const r = +Math.max(H * 1.13 + 2.6, ...all.filter((h) => h[5]).map((h) => Math.hypot(h[0] - x, h[1] - z) + 3)).toFixed(1), seed = hash(x, z), closed = (a, b) => a < 5 || b < 5 || a > N - 5 || b > N - 5 || shut(a, b);
    const G = ground(x, z, all, H + 15, closed), streets = [], net = [], far = (a, b) => { let m = 1e9; for (const p of net) m = Math.min(m, Math.hypot(p[0] - a, p[1] - b)); return m; };
    const lay = (p, w, hard, most) => { if (!p || p.length < 3) return false; const pts = G.straight(p, hard, most); streets.push({ pts: pts.map((q) => [+q[0].toFixed(2), +q[1].toFixed(2)]), w }); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [e, f] = pts[i], k = Math.max(1, Math.ceil(Math.hypot(e - a, f - b) / 0.5)); for (let q = i > 1 ? 1 : 0; q <= k; q++) net.push([a + (e - a) * q / k, b + (f - b) * q / k]); } return true; };
    const join = (a, b) => far(a, b) < 0.75, snap = (p) => { if (!p) return p; const e = p[p.length - 1]; let m = 1e9, o = e; for (const q of net) { const d = Math.hypot(q[0] - e[0], q[1] - e[1]); if (d < m) { m = d; o = q; } } p[p.length - 1] = [...o]; return p; };      // (a side street ends exactly on the line of the other)
    // the middle: the roomiest point near the centre
    let mid = [x, z], mr = -1; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const q = G.room(x + a, z + b) - 0.25 * Math.hypot(a, b) - 0.3 * hash(a + x, b + z); if (q > mr) { mr = q; mid = [x + a, z + b]; } }
    if (!vill) {
      // four ways out, one on each side: between the two houses of the second row there, or beside them. The main street takes two opposite ones
      const SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]], exit = SIDE.map(([u, v]) => (a, b) => (a - x) * u + (b - z) * v > H + 10 && Math.abs((a - x) * v) + Math.abs((b - z) * u) < 9), k = seed < 0.5 ? 0 : 1, HARD = 1.6, SOFT = 2;
      const A = G.way(mid[0], mid[1], exit[k], HARD, SOFT), B = G.way(mid[0], mid[1], exit[k + 2], HARD, SOFT); if (A && B) lay([...A.slice(1).reverse(), ...B], 4.6, HARD); else lay(A || B, 4.6, HARD);
      // side streets: from the way out to the nearest point of the main street, so they do not meet in one star
      const arms = []; for (const s of [k + 1, (k + 3) % 4]) { const [u, v] = SIDE[s]; let e = null, m = 1e9; for (let q = -8; q <= 8; q += 0.8) { const a = x + u * (H + 10) + v * q, b = z + v * (H + 10) + u * q, g = G.room(a, b); if (!closed(a, b) && g > HARD && Math.abs(q) - g < m) { m = Math.abs(q) - g; e = [a, b]; } } if (e && !net.length) { lay(G.way(mid[0], mid[1], exit[s], HARD, SOFT), 4.6, HARD); continue; } if (e) { const p = snap(G.way(e[0], e[1], join, HARD, SOFT)); if (lay(p, 4.3, HARD)) arms.push(s); } }
      // one loop between the rows, from the main street round a corner to a side street: a quarter has a second way out, the others stay quiet
      const band = (a, b) => Math.max(Math.abs(a - x), Math.abs(b - z)), on = (s) => { const [u, v] = SIDE[s]; let m = 1e9, o = null; for (const p of net) if ((p[0] - x) * u + (p[1] - z) * v > 0 && Math.abs((p[0] - x) * v) + Math.abs((p[1] - z) * u) < 9) { const d = Math.abs(band(p[0], p[1]) - H); if (d < m) { m = d; o = p; } } return m < 1 ? o : null; };
      const loops = arms.flatMap((s) => [[s, k], [s, k + 2]]).sort((p, q) => hash(p[0] + x, p[1] + z) - hash(q[0] + x, q[1] + z)); for (const [s, m] of loops) { const a = on(s), b = on(m); if (!a || !b) continue; const inner = (u, v) => band(u, v) < H - 3 || band(u, v) > H + 2.4 ? 5 : 0; if (lay(G.way(a[0], a[1], (u, v) => Math.hypot(u - b[0], v - b[1]) < 0.8, HARD, SOFT, inner)?.map((q, i, l) => i === 0 ? a : i === l.length - 1 ? b : q), 4.3, HARD)) break; }
    } else {
      const HARD = 1.35, SOFT = 2.2, wild = (a, b) => 1.6 * hash(Math.round((a - x) / 3.1) + x, Math.round((b - z) / 3.1) + z), row = all.filter((h) => h[5]), LONG = 6.5;
      // the lane through the village: past two houses at its opposite ends and out into the fields
      const ang = (h) => Math.atan2(h[1] - z, h[0] - x), turn = (a, b) => { const d = Math.abs(a - b) % 6.2832; return Math.min(d, 6.2832 - d); }, ends = row.length > 1 ? row : all; let pair = null; for (const p of ends) for (const q of ends) if (p !== q) { const s = turn(ang(p), ang(q)) + 0.4 * hash(p[0] + q[0], p[1] + q[1]); if (!pair || s > pair[0]) pair = [s, ang(p), ang(q)]; }
      const out1 = (w) => (a, b) => Math.hypot(a - x, b - z) > H + 10 && turn(Math.atan2(b - z, a - x), w) < 0.35, A = pair && G.way(mid[0], mid[1], out1(pair[1]), HARD, SOFT, wild), B = pair && G.way(mid[0], mid[1], out1(pair[2]), HARD, SOFT, wild); if (A && B) lay([...A.slice(1).reverse(), ...B], 4, HARD, LONG); else lay(A || B, 4, HARD, LONG);
      // every other house: the lane passes within four steps of its wall, or gets a branch; far ones first, near ones then find a lane already
      for (const h of [...all].sort((p, q) => Math.hypot(q[0] - x, q[1] - z) - Math.hypot(p[0] - x, p[1] - z))) { if (!net.length) break; let m = 1e9; for (const p of net) m = Math.min(m, Math.hypot(Math.max(Math.abs(p[0] - h[0]) - 3, 0), Math.max(Math.abs(p[1] - h[1]) - 3, 0))); if (m < 4) continue;
        let best = null; for (const [u, v] of [[4.9, 0], [-4.9, 0], [0, 4.9], [0, -4.9]]) { const a = h[0] + u, b = h[1] + v; if (closed(a, b) || G.room(a, b) < HARD) continue; const p = G.way(a, b, join, HARD, SOFT, wild); if (p && (!best || p.length < best.length)) best = p; } if (best && best.length * STEP > 4) lay(snap(best), h[5] ? 3.4 : 3, HARD, LONG); }
    }
    if (!streets.length) continue;
    // the square: the largest free spot beside the streets, not a circle in the middle of the crossing
    let sq = null; const most = vill ? 3.4 : 4.6, side = vill ? 1.6 : HALF; for (let a = -14; a <= 14; a += 0.7) for (let b = -14; b <= 14; b += 0.7) { const q = Math.min(most, G.room(x + a, z + b) - 0.9, far(x + a, z + b) - side), s = q - 0.05 * Math.hypot(a, b); if (q > 2 && !closed(x + a, z + b) && far(x + a, z + b) < most + side + 2 && (!sq || s > sq[0])) sq = [s, +(x + a).toFixed(1), +(z + b).toFixed(1), +q.toFixed(1)]; }
    out.push({ n: '', x, z, r, small: true, vill, zone, streets, lots: all.map((h) => ({ k: 'house', x: h[0], z: h[1], rot: 0 })), open: sq ? [{ x: sq[1], z: sq[2], r: sq[3], plaza: true }] : [] });
  }
  return out;
}

/** the civil airport of the country map (built by src/life-air.js): { x, z, hx, hz } its closed level ground, at(x, z, m) = on it or, for trees and
 *  masts, below the way in from the sea; null on other maps */
export function airportOf(mission) {
  const q = mission.airport || (mission.id === 'isr' ? [256, 342, 393, 421] : null); if (!q) return null; const [x0, x1, z0, z1] = q;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, gate: [(x0 + x1) / 2 + 1, z1 + 3.4], on: (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m, at: (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m || x > x0 - 51 - m && x < x0 && z > z0 - 3 - m && z < z0 + 11 + m };
}
