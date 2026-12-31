// How a group moves off, keeps together, takes its places and comes to rest. Only the simulation's own state, no pictures.
//   places(us, S, x, z)   S = the places from Sim.slots: returns them in the order of us, so that nobody has to cross anybody
//   pace(us, o)           on an attack-move the group keeps together: nobody drives much faster than the slowest
//   there(s, u, p, d)     close to the last point: is this near enough? (a comrade stands on it, or it cannot be reached)
//   roomy(s, p, took, n)  a place near p where a whole vehicle has room: not at a wall, a brink or in the lane of a gate, and not one already taken
//   aside(s, o, u, D)     where o can go to clear the way of u when there is no room beside it
//   steer(s, u, a, look, P, n, U)  the way round n others P in front: { side: how far to turn out, free: how far that way is open }
//   coast(s, u, dt)       whoever has no way any more rolls out instead of stopping dead
const hyp = Math.hypot, PACE = 1.15;

/** Artillery and other far shooters stand behind, men without a weapon last. */
const rank = u => !u.def.w ? 2 : u.def.w.min || u.def.w.range > 32 ? 1 : 0;

export function places(us, S, x, z) {
  const n = us.length; if (n < 2) return S;
  let ax = 0, az = 0; for (const u of us) { ax += u.x / n; az += u.z / n; }
  // the group's own directions: f forwards, l to the side
  const a = Math.atan2(x - ax, z - az), s = Math.sin(a), c = Math.cos(a), F = us.map(u => (u.x - ax) * s + (u.z - az) * c), L = us.map(u => (u.x - ax) * c - (u.z - az) * s), R = us.map(rank);
  const f = S.map(p => (p[0] - x) * s + (p[1] - z) * c), l = S.map(p => (p[0] - x) * c - (p[1] - z) * s);
  const I = us.map((_, i) => i).sort((p, q) => R[p] - R[q] || F[q] - F[p] || us[p].id - us[q].id), at = new Array(n);
  // whoever is ahead stands in front; in each row from left to right as they stand now
  for (let i = 0; i < n;) { let j = i; while (j < n && Math.abs(f[j] - f[i]) < .05) j++; const K = I.slice(i, j).sort((p, q) => L[p] - L[q] || us[p].id - us[q].id), P = []; for (let k = i; k < j; k++) P.push(k); P.sort((p, q) => l[p] - l[q]); K.forEach((q, k) => { at[q] = P[k]; }); i = j; }
  // then two of the same rank change places wherever both together have a shorter way
  if (n < 80) for (let t = 0, hit = true; hit && t < 4; t++) { hit = false; for (let p = 1; p < n; p++) for (let q = 0; q < p; q++) if (R[p] === R[q] && (F[p] - F[q]) * (f[at[p]] - f[at[q]]) + (L[p] - L[q]) * (l[at[p]] - l[at[q]]) < -.3) { [at[p], at[q]] = [at[q], at[p]]; hit = true; } }
  return at.map(i => S[i]);
}

export function pace(us, o) {
  let low = 1e9; for (const u of us) if (!u.def.alt && u.kind !== 'ship') low = Math.min(low, u.def.sp);
  const on = o === 'amove' && us.length > 3; for (const u of us) u.pace = on && !u.def.alt && u.kind !== 'ship' ? Math.min(1, low * PACE / u.def.sp) : 1;
}

/** Called near the end of the way, four times a second. room: how far from the place the group may still count as there. */
export function there(s, u, p, d) {
  if (s.fence && u.lay === 'land' && s.fence.gateAt(u.x, u.z, 3)) return false;
  if (d > (u.room || 6) || d < .5 || u.o !== 'move' && u.o !== 'amove' || s.t < (u.nrT || 0)) return false;
  u.nrT = s.t + .25; if (u.nrFor !== u.dest) { u.nrFor = u.dest; u.nrD = d; u.nrS = s.t; return false; }
  if (d < u.nrD - .6) { u.nrD = d; u.nrS = s.t; }
  // comrades who have already come to rest: one on the place itself, or one in the way for too long
  let on = false, by = false; s.near(u.x, u.z, u.r + 8, o => {
    if (o === u || o.isB || o.dead || o.team !== u.team || o.path || o.pend || o.def.alt) return; const q = hyp(o.x - u.x, o.z - u.z), v = u.kind === 'veh' && o.kind === 'veh' ? 1.8 : 0;
    if (q < o.r + u.r + 2.5 + v) by = true; if (d < 8 && q < o.r + u.r + 1 + v && hyp(o.x - p[0], o.z - p[1]) < o.r + u.r * .5) on = true;
  }, s.uhash);
  return on || by && s.t - u.nrS > 1.7;
}

const RING = [[3.2, 0], [-3.2, 0], [0, 3.2], [0, -3.2], [2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]];
export function roomy(s, p, took, n = 10) {
  const N = s.nav, F = s.fence, side = F ? F.at(p[0], p[1]) : 0, ok = (x, z) => { if (!N.free(x, z) || F && (F.at(x, z) !== side || F.gateAt(x, z, 1))) return false; for (const q of RING) if (!N.free(x + q[0], z + q[1])) return false; for (const t of took) if (hyp(t[0] - x, t[1] - z) < 5.2) return false; return true; };
  if (ok(p[0], p[1])) return p; for (let r = 2; r <= n; r += 2) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, x = p[0] + Math.sin(a) * r, z = p[1] + Math.cos(a) * r; if (ok(x, z) && N.clear(p[0], p[1], x, z, 'land')) return [x, z]; } return p;
}
export function aside(s, o, u, D) {
  const W = [[u.x, u.z], ...(u.path || []).slice(u.pi, u.pi + 4)], F = s.fence; let best = null, bs = 1e9;
  const off = (x, z) => { let m = 1e9; for (let i = 1; i < W.length; i++) { const [a, b] = W[i - 1], X = W[i][0] - a, Z = W[i][1] - b, t = Math.max(0, Math.min(1, ((x - a) * X + (z - b) * Z) / (X * X + Z * Z || 1))); m = Math.min(m, hyp(a + X * t - x, b + Z * t - z)); } return m; };
  // from where he stands, or, when houses close the lane in on both sides, first on ahead along it
  const A = [[o.x, o.z, 0]], vx = Math.sin(u.h), vz = Math.cos(u.h); for (let k = 1; k < 8; k++) { const x = o.x + vx * k * 5, z = o.z + vz * k * 5; if (!s.nav.clear(o.x, o.z, x, z, 'land')) break; A.push([x, z, k * 5 + 3]); }
  for (const [X, Z, c0] of A) { if (c0 >= bs) break; for (let r = 3; r <= 15; r += 3) for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r; let c = c0 + r; if (c >= bs || !s.nav.free(x, z) || F && (F.at(x, z) !== F.at(o.x, o.z) || F.gateAt(x, z, 1))) continue; const m = off(x, z); if (m < D * .7) continue; c += (D > m ? D - m : 0) * 4; if (c >= bs || !s.nav.clear(X, Z, x, z, 'land')) continue;
    if ((x - o.x) * vx + (z - o.z) * vz < -2) c += 9; s.near(x, z, o.r, e => { if (e !== o && e !== u && !e.isB && e.kind === 'veh') c += 9; }, s.uhash); if (c < bs) { bs = c; best = [x, z]; }
  } }
  return best;
}
const S = { side: 0, free: 0 }, TRY = [0, .3, -.3, .6, -.6, .9, -.9, 1.25, -1.25, 1.65, -1.65];
export function steer(s, u, a, look, P, n, U) {
  let bs = -1e9; const keep = u.byT > s.t ? u.byL : undefined;
  for (const t of TRY) {
    const x = Math.sin(a + t), z = Math.cos(a + t); let free = look, cost = Math.abs(t) * 2.4;
    for (let i = 0; i < n; i++) { const p = P[i], f = p.x * x + p.z * z, c = Math.abs(Math.cos(p.o.h - a - t)), e = Math.abs(Math.sin(p.o.h - a - t)); if (f <= 0 || Math.abs(p.x * z - p.z * x) > U.w + p.O.w * c + p.O.l * e + .15) continue; free = Math.min(free, Math.max(0, f - U.f - p.O.l * c - p.O.w * e)); if (p.on && t > 0) cost += 1.2; }      // he comes towards us: rather to the right
    for (let q = 2; q < free + U.f && q < 9; q += 2) if (!s.layerOk(u, u.x + x * q, u.z + z * q)) { free = Math.min(free, Math.max(0, q - 2)); break; }
    if (keep !== undefined && t && t > 0 !== keep) cost += 2.5; if (free - cost > bs) { bs = free - cost; S.side = t; S.free = free; }
  }
  if (S.side) { u.byL = S.side > 0; u.byT = s.t + 1.2; } return S;
}

/** A tank rolls out in a third of a second over 1.3 units, men in half of that. Braking begins in the step of the order. */
export function coast(s, u, dt) {
  u.cv = Math.max(0, u.cv - u.def.sp * (u.kind === 'inf' ? 6 : 3) * dt); u.sp = u.cv; if (!u.cv) return;
  const x = u.x + Math.sin(u.h) * u.cv * dt, z = u.z + Math.cos(u.h) * u.cv * dt;
  if (s.layerOk(u, x, z) && !(s.fence && s.fence.at(x, z) !== s.fence.at(u.x, u.z))) { u.x = x; u.z = z; } else u.cv = 0;
}
