// The border fence as the rules see it (lines and gates: src/borders.js): closed cells in the navigation grid, the side every cell belongs to,
// ways that lead through a gate, and the lanes in front of the gates that stay open. No three.js, also used headless.
import { CELL } from './nav.js';
import { toBorder } from './borders.js';
import { hull } from './hull.js';
const hyp = Math.hypot, NEAR = 7, LANE = 13, OUTSIDE = 18, FAR = 30;

export class Fence {
  constructor(B, nav) {
    this.B = B; this.nav = nav; const N = nav.N, wall = this.wall = nav.wall = new Uint8Array(N * N), reg = this.reg = nav.reg = new Uint8Array(N * N);
    this.foes = [...new Set(B.lines.map(l => l.foe))]; const land = { gaza: 1, leb: 2, syr: 2 };      // Lebanon and Syria: one stretch of land, nothing stands between them
    this.gates = B.lines.flatMap(l => l.gates.map(g => ({ ...g, line: l.id, foe: l.foe, r: land[g.foe ?? l.foe], tx: g.nz, tz: -g.nx, busy: 0 })));
    // every cell the line touches is closed for good, but for the openings
    const lane = (x, z) => this.gates.some(g => Math.abs((x - g.x) * g.tx + (z - g.z) * g.tz) < g.w / 2 && Math.abs((x - g.x) * g.nx + (z - g.z) * g.nz) < 5), door = new Uint8Array(N * N), shut = c => { if (lane((c % N + .5) * CELL, ((c / N | 0) + .5) * CELL)) { door[c] = 1; return; } wall[c] = 1; nav.base.land[c] = nav.land[c] = 0; };
    for (const P of [...B.lines.map(l => l.pts), ...B.seal]) for (let k = 1; k < P.length; k++) { const [ax, az] = P[k - 1], dx = P[k][0] - ax, dz = P[k][1] - az, n = Math.ceil(hyp(dx, dz) / .1); let last = -1;
      for (let i = 0; i <= n; i++) { const x = ax + dx * i / n, z = az + dz * i / n; if (x < 0 || z < 0 || x >= nav.size || z >= nav.size) { last = -1; continue; } const c = nav.cell(x, z); shut(c); if (last >= 0 && last !== c && last % N !== c % N && (last / N | 0) !== (c / N | 0)) shut((c / N | 0) * N + last % N); last = c; } }
    // the way through a gate is level and free of trees and rocks
    for (const g of this.gates) for (let a = -g.w / 2 + .5; a < g.w / 2; a += .5) for (let b = -LANE; b <= LANE; b += .5) { const i = nav.cell(g.x + g.tx * a + g.nx * b, g.z + g.tz * a + g.nz * b); if (!wall[i] && !nav.base.sea[i]) nav.base.land[i] = nav.land[i] = 1; }
    // the side of every cell: whatever hangs together with enemy ground once the gates are shut
    const q = [], add = (i, r) => { if (!wall[i] && !door[i] && !reg[i] && !nav.base.sea[i]) { reg[i] = r; q.push(i); } };
    for (const g of this.gates) add(nav.cell(g.x - g.nx * 5, g.z - g.nz * 5), g.r);
    while (q.length) { const i = q.pop(), a = i % N, r = reg[i]; if (a) add(i - 1, r); if (a < N - 1) add(i + 1, r); if (i >= N) add(i - N, r); if (i < N * (N - 1)) add(i + N, r); }
    for (let i = 0; i < N * N; i++) if (nav.base.sea[i]) reg[i] = land[B.side((i % N + .5) * CELL, ((i / N | 0) + .5) * CELL)] || 0;
    nav.recost(0, 0, N - 1, N - 1);
  }
  at(x, z) { return this.reg[this.nav.cell(x, z)]; }
  /** the gate whose lane x, z lies in (m: how much wider and longer), or null */
  gateAt(x, z, m = 0) { for (const g of this.gates) { const dx = x - g.x, dz = z - g.z; if (Math.abs(dx * g.tx + dz * g.tz) < g.w / 2 + m && Math.abs(dx * g.nx + dz * g.nz) < NEAR + 1 + m) return g; } return null; }
  /** does a building of w x d at x, z touch the fence, or the lane of a gate? */
  hits(x, z, w, d) {
    for (const g of this.gates) for (const a of [-1, 0, 1]) for (let b = -LANE; b <= LANE; b += 2) { const X = g.x + g.tx * a * (g.w / 2 + .5) + g.nx * b, Z = g.z + g.tz * a * (g.w / 2 + .5) + g.nz * b; if (Math.abs(X - x) < w / 2 + .5 && Math.abs(Z - z) < d / 2 + .5) return 'gate'; }
    const N = this.nav.N; for (let b = Math.floor((z - d / 2 - 1) / CELL); b <= (z + d / 2 + 1) / CELL; b++) for (let a = Math.floor((x - w / 2 - 1) / CELL); a <= (x + w / 2 + 1) / CELL; a++) if (a >= 0 && b >= 0 && a < N && b < N && this.wall[b * N + a]) return 'fence'; return null;
  }
  /** the gates of one stretch of land, best first, for the way from a to b: [[gate, length], ...] */
  ways(r, x0, z0, x1, z1) { return this.gates.filter(g => g.r === r).map(g => [g, hyp(g.x - x0, g.z - z0) + hyp(g.x - x1, g.z - z1)]).sort((a, b) => a[1] - b[1]); }
  /** how much longer the way through a gate is than the straight line; 0 on the same side */
  detour(x0, z0, x1, z1) { const a = this.at(x0, z0), b = this.at(x1, z1); return a === b ? 0 : this.ways(a || b, x0, z0, x1, z1)[0][1] - hyp(x1 - x0, z1 - z0) + (a && b ? 200 : 0); }
  /** a place on the same side as x0, z0 for one that lies beyond the fence but was meant to be beside it */
  same(x0, z0, x, z) { const r = this.at(x0, z0); return this.at(x, z) === r ? [x, z] : this.nav.near(x, z, 'land', 48, r); }
  // the gate a unit takes: the one it was given or took before, while that still leads there, else the shortest way, a crowded gate counts as longer
  pick(u, r, x1, z1, t) {
    const L = this.ways(r, u.x, u.z, x1, z1), old = u.gt && u.gtT > t && L.find(q => q[0] === u.gt); if (old && old[1] < L[0][1] * 1.6 + 60) return u.gt;
    let b = null, bd = 1e9; for (const [g, d] of L) { const c = d + g.busy * 2; if (c < bd) { bd = c; b = g; } } u.gt = b; u.gtT = t + 40; return b;
  }
  /** a way for a unit: like nav.path, through a gate when the goal lies on the other side */
  path(u, x1, z1, t) {
    const nav = this.nav, a = this.at(u.x, u.z), b = this.at(x1, z1), out = []; let x = u.x, z = u.z, part = false; if (a === b) return nav.path(x, z, x1, z1, 'land', a, b);
    const legs = []; if (a) legs.push([this.pick(u, a, b ? 360 : x1, b ? 360 : z1, t), 1, a, 0]); if (b) legs.push([a ? this.ways(b, x, z, x1, z1)[0][0] : this.pick(u, b, x1, z1, t), -1, 0, b]);
    for (const [g, s, from] of legs) {      // s: 1 towards our side, -1 out of it. Traffic keeps to the right: vehicles in one column clear of the post, men in two files
      const rx = s * g.nz, rz = -s * g.nx, o = this.off(g, u), px = g.x - rx * o, pz = g.z - rz * o, A = [px - g.nx * s * NEAR, pz - g.nz * s * NEAR, 2.6], Z = [px + g.nx * s * NEAR, pz + g.nz * s * NEAR, 2.6];
      const near = Math.abs((x - g.x) * g.nx + (z - g.z) * g.nz) < NEAR && Math.abs((x - g.x) * g.tx + (z - g.z) * g.tz) < g.w / 2 - .8;
      if (!near) { const p = nav.path(x, z, A[0], A[1], 'land', from, from); if (!p) return null; part ||= p.partial; if (p.length) p[p.length - 1] = [...p[p.length - 1].slice(0, 2), 2.6]; out.push(...p); }
      out.push([px, pz, 1.8], Z); x = Z[0]; z = Z[1];
    }
    const p = nav.path(x, z, x1, z1, 'land', b, b); if (!p) return null; out.push(...p); out.partial = part || p.partial; return out;
  }
  off(g, u) { return u.kind === 'veh' ? g.w / 2 - 2.45 : Math.max(.9, g.w / 2 - 1.2 - Math.min(1, u.r * .3) - (u.id % 2) * 1.7); }
  /** The queues before the gates, every step anew: who drives behind whom, and how far. One column for each side and direction; the nearest drives first,
   *  the next ones fall in behind him one by one, and whoever has to wait waits before the beam, never under it. */
  line(ents) {
    const Q = this.Q ||= new Map(), R = this.R ||= new Map(); Q.clear(); R.clear();
    for (const e of ents) {
      const g = e.gt; if (!g || e.kind !== 'veh' || e.dead || e.isB || e.def.alt || !e.path || !e.path.length || Math.abs(e.x - g.x) + Math.abs(e.z - g.z) > 60) continue;
      const w = e.path[e.path.length - 1], a = this.at(e.x, e.z), b = this.at(w[0], w[1]), s = a !== b ? a ? 1 : -1 : b ? -1 : 1, p = ((e.x - g.x) * g.nx + (e.z - g.z) * g.nz) * s, o = this.off(g, e), l = (e.x - g.x) * g.tx + (e.z - g.z) * g.tz + s * o;      // l: beside the column (the right-hand side of the way is -s along t)
      if (a === b ? p < -1 || p > OUTSIDE || Math.abs(l) > 6 : (s > 0 ? a : b) !== g.r) continue;
      const r = p < -NEAR || a !== b && Math.abs(l) > 5 ? NEAR + hyp(p + NEAR, l) : -p, k = g.x * 4096 + g.z + (s > 0 ? .25 : 0) + e.team * 1e7, L = Q.get(k); if (L) L.push({ e, r }); else Q.set(k, [{ e, r }]);
    }
    for (const L of Q.values()) { L.sort((a, b) => a.r - b.r || a.e.id - b.e.id); L.forEach((q, i) => { q.lead = L[i - 1] || null; q.last = i === L.length - 1; R.set(q.e, q); }); }
  }
  /** how much of its speed a vehicle keeps in the queue (1: free way) */
  hold(u, t) {
    const q = this.R?.get(u), l = q?.lead; if (!l || q.r > FAR || t - (l.e.fT ?? -9) > .5) { return 1; }
    const U = hull(u.def), O = hull(l.e.def), gap = q.r - l.r - U.nose - O.b, v = Math.max(0, l.e.cv || 0), top = u.def.sp; let k = Math.max(0, Math.min(1, (v + (gap - .6) * 1.3) / top));
    if (q.r > U.nose && q.r < U.nose + 2.5 && l.r > -(U.b + U.nose + O.b + 1.5) && v < 1.5) k = 0;      // no room for him behind the gate yet
    if (k < .1) { if (u.gw === undefined || t - u.gw > 9) u.gw = t; if (t - u.gw > 5) return 1; } return k;      // five seconds at most: then he drives as in open country
  }
  /** in the gate, or close before or behind it with others coming after: he fights on the move and does not stop */
  pass(u) { const g = this.gateAt(u.x, u.z, u.kind === 'veh' ? 2.5 : 0); if (g) return true; const q = this.R?.get(u); return !!q && !q.last && q.r < 15; }
  count(ents) { for (const g of this.gates) g.busy = 0; for (const e of ents) if (!e.dead && !e.isB && !e.def.alt && e.gt) { const g = e.gt; if (hyp(e.x - g.x, e.z - g.z) < 18) g.busy++; } }
}
export { toBorder };
