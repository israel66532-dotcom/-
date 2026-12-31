// The transport helicopter that brings men by rope. It flies in fast and low, raises its nose to brake, hangs still at the height of a two storey house while the
// men slide down a rope on each side, lets the ropes fall and leaves nose down. The flight itself is part of the rules (the men stand on the ground at a fixed
// time); how it leans, its rotor, the ropes and the wind are pictures (src/view-rope.js).
const FAR = 172, V = 34, BRAKE = 8.5, HOVER = 8, TOP = V * V / (2 * BRAKE);
/** Seconds from the call until it hangs over the place, seconds a squad needs on the rope, and how many units of u.drop (6 a second) that is. */
export const ARRIVE = (FAR - TOP) / V + V / BRAKE, ROPE = 2.35, DROP = ROPE * 6, SPAN = 1.1, GAP = .6;

/** x, z: the place under it; h: heading; late: seconds behind the first one; squads: two functions (x, z, foot of the rope) -> unit, left and right */
export function transport(sim, x, z, h, late, squads) {
  const f = { model: 'uh60', pal: 'il', rope: 1, id: sim.id * 10 + sim.flys.length, X: x, Z: z, h, t: -late, s: -FAR, sp: V, hang: ROPE + .35, squads, drops: [] }; put(f, sim, 1); sim.flys.push(f); return f;
}
function put(f, sim, dt) {
  f.x = f.X + Math.sin(f.h) * f.s; f.z = f.Z + Math.cos(f.h) * f.s; const c = v => Math.max(1, Math.min(sim.size - 1, v)), g = Math.max(sim.H(c(f.x), c(f.z)), sim.H(c(f.x + Math.sin(f.h) * 9), c(f.z + Math.cos(f.h) * 9)));
  const y = g + HOVER + Math.min(6, Math.max(0, Math.abs(f.s) - 12) * .11); f.y = f.y === undefined ? y : f.y + (y - f.y) * Math.min(1, dt * 2.2);
}
export function fly(f, dt, sim) {
  f.t += dt; if (f.t < 0) return;
  if (f.s < 0) { const t = f.t - (FAR - TOP) / V, was = f.s; f.s = t < 0 ? -FAR + V * f.t : -BRAKE / 2 * Math.max(0, V / BRAKE - t) ** 2; f.sp = (f.s - was) / dt; if (f.s > -.02) { f.s = 0; f.sp = 0; } }
  else if (f.hang > 0) {
    if (!f.down) { f.down = 1; f.t0 = f.t; const S = Math.sin(f.h), C = Math.cos(f.h); f.men = f.squads.map((make, i) => { const q = i ? -1 : 1, foot = [f.X + C * q * .95 + S * .84, f.Z - S * q * .95 + C * .84], u = make(f.X + C * q * 2.5, f.Z - S * q * 2.5); if (u) { u.h = f.h; u.drop = DROP; u.rope = foot; } return u; }); f.squads = null; }
    f.hang -= dt;
  } else { f.gone = 1; f.sp = Math.min(V, f.sp + 9 * dt); f.s += f.sp * dt; if (f.s > FAR) f.dead = true; }
  put(f, sim, dt);
}

/** Where man i of a squad on the rope is: null not out yet, else his height over the foot as a part of the way (0: he is down). */
export function onRope(e, i) { const t = (DROP - e.drop) / 6 - i * GAP; return t < 0 ? null : Math.max(0, 1 - t / SPAN); }
