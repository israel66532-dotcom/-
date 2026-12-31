// Which engines are heard: picks the units nearest to the view for the loops of audio.js. Knows nothing of sound itself and changes nothing in the battle.
const still = new WeakMap();      // unit -> when it last moved

/** sim, c: middle of the view, seen(unit), t: seconds. Returns { slot: { x, z, rate, gain } } for audio.engines(). */
export function running(sim, c, seen, t) {
  const best = {}, out = {}, heavies = [], near = (k, d, e, rate, gain = 1) => { if (!(d >= best[k])) { best[k] = d; out[k] = { x: e.x, z: e.z, rate, gain }; } };
  for (const u of sim.ents) {
    if (u.isB || u.dead) continue; const k = u.kind, air = k === 'heli' || k === 'uav'; if (!air && k !== 'veh' && k !== 'ship') continue;
    const d = (u.x - c.x) ** 2 + (u.z - c.z) ** 2, R = k === 'ship' || air ? 110 : 90; if (d > R * R) continue;
    const go = u.sp > .4, v = Math.min(1, (u.sp || 0) / (u.def.sp || 1)); if (go) still.set(u, t); const idle = t - (still.get(u) ?? -99); if (!air && idle > 5 || !seen(u)) continue;      // after five seconds of standing the driver switches off
    const rate = (.8 + .4 * v - .08 * v * v) * (.97 + u.id % 7 * .01), gain = go ? .7 + .3 * v : .3;
    if (u.def.swarm) near('uav', d, u, 1.35); else if (k === 'uav') near('uav', d, u, .97 + .06 * v); else if (k === 'heli') near('heli', d, u, .97 + .05 * v);
    else if (k === 'ship') near('ship', d, u, (u.r > 3.5 ? .85 : u.r > 2.2 ? 1 : 1.35) * (.9 + .15 * v), go ? 1 : .4);
    else if (u.def.model === 'd9') near('dozer', d, u, rate, gain); else if (u.def.ar === 'heavy') heavies.push([d, u, rate, gain]); else near('light', d, u, u.k === 'moto' ? rate * 1.5 : rate, gain);
  }
  for (const f of sim.flys || []) if (f.rope && !(f.t < 0)) { const d = (f.x - c.x) ** 2 + (f.z - c.z) ** 2; if (d < 110 * 110) near('heli', d, f, .92); }      // the transports that bring men by rope
  // the two nearest tanks that do not stand side by side; a platoon is a little louder than one
  if (heavies.length) {
    heavies.sort((a, b) => a[0] - b[0]); const A = heavies[0], pack = heavies.filter(q => Math.hypot(q[1].x - A[1].x, q[1].z - A[1].z) < 25).length > 2 ? 1.26 : 1, B = heavies.find(q => Math.hypot(q[1].x - A[1].x, q[1].z - A[1].z) > 8);
    out.heavy = { x: A[1].x, z: A[1].z, rate: A[2], gain: A[3] * pack }; if (B) out.heavy2 = { x: B[1].x, z: B[1].z, rate: B[2] * .94, gain: B[3] };
  }
  // explosive drones in the air buzz all the way: they are drawn for the player from the start, so nothing is given away
  for (const p of sim.proj) if (!p.dead && (p.cls === 'drone' || p.model === 'quad' || p.model === 'harop')) { const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < 140 * 140) near('drone', d, p, p.model === 'quad' ? 1.35 : p.model === 'harop' ? 1.05 : .8, p.team ? 1.1 : .6); }
  return out;
}
