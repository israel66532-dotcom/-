// How a group moves off, keeps together, takes its places and comes to rest. Only the simulation's own state, no pictures.
//   places(us, S, x, z)   S = the places from Sim.slots: returns them in the order of us, so that nobody has to cross anybody
//   pace(us, o)           on an attack-move the group keeps together: nobody drives much faster than the slowest
//   there(s, u, p, d)     close to the last point: is this near enough? (a comrade stands on it, or it cannot be reached)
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
  if (d > (u.room || 6) || d < .5 || u.o !== 'move' && u.o !== 'amove' || s.t < (u.nrT || 0)) return false;
  u.nrT = s.t + .25; if (u.nrFor !== u.dest) { u.nrFor = u.dest; u.nrD = d; u.nrS = s.t; return false; }
  if (d < u.nrD - .6) { u.nrD = d; u.nrS = s.t; }
  // comrades who have already come to rest: one on the place itself, or one in the way for too long
  let on = false, by = false; s.near(u.x, u.z, u.r + 6, o => {
    if (o === u || o.isB || o.dead || o.team !== u.team || o.path || o.pend || o.def.alt) return; const q = hyp(o.x - u.x, o.z - u.z);
    if (q < o.r + u.r + 2.5) by = true; if (d < 8 && q < o.r + u.r + 1 && hyp(o.x - p[0], o.z - p[1]) < o.r + u.r * .5) on = true;
  }, s.uhash);
  return on || by && s.t - u.nrS > 1.7;
}

/** A tank rolls out in a third of a second over 1.3 units, men in half of that. Braking begins in the step of the order. */
export function coast(s, u, dt) {
  u.cv = Math.max(0, u.cv - u.def.sp * (u.kind === 'inf' ? 6 : 3) * dt); u.sp = u.cv; if (!u.cv) return;
  const x = u.x + Math.sin(u.h) * u.cv * dt, z = u.z + Math.cos(u.h) * u.cv * dt;
  if (s.layerOk(u, x, z) && !(s.fence && s.fence.at(x, z) !== s.fence.at(u.x, u.z))) { u.x = x; u.z = z; } else u.cv = 0;
}
