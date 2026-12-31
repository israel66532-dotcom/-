// Effects on water: what a hit looks like by the weapon that made it, spray at a fast bow, steam where fire meets the sea, foam over a wreck and the
// path of light under a fire at night. Called by fx.js, which hands in its pools and helpers.
import { P_MIST } from './fx-particles.js';
import { D_FOAM, D_SHOCK, D_GLOW } from './fx-decals.js';
const TAU = Math.PI * 2;

export function makeSeaFx({ plumes, parts, decals, rnd, cnt, glow, waterY, D, dirCone, eye, load, smoke }) {
  const W = [0.93, 0.96, 0.98]; let blastT = -9;
  const mist = (x, y, z, vx, vy, vz, delay, life, s0, s1, drag, fall, a, st) => parts.spawn(P_MIST, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, fall, W[0], W[1], W[2], a, 0, 0, st, 0, rnd() * TAU, 0);
  /** A jet of water that leans over by (lx, lz) for every unit it rises. */
  const jet = (x, z, lx, lz, life, w, h, a, delay = 0) => plumes.spawn(x, waterY - 0.05, z, lx, 1, lz, delay, life, w, h, rnd(), a);
  const foam = (x, z, s0, s1, life, a, ring = 0, delay = 0) => decals.spawn(D_FOAM, false, x, z, s0, s1, delay, life, rnd() * TAU, 0.9, 0.94, 0.97, a, waterY + 0.04, ring, 0);

  /** k: 0.6 a bullet, 1.7 a rocket, 2.6 a shell, 4.5 a cruise or ballistic missile, 6 a boat full of explosives. */
  function hit(x, z, k) {
    const y = waterY + 0.05;
    if (k < 1) {          // a needle: thin, white, gone at once; the target behind it stays visible
      jet(x, z, 0, 0, 0.55, 0.2, 1.5 + 0.7 * rnd(), 0.8); if (rnd() < load()) foam(x, z, 0.25, 0.75, 1.2, 0.5); return;
    }
    if (k > 4) { burst(x, z, k); return; }
    const q = Math.sqrt(k), n = load() > 0.6 ? 3 : 2, a0 = rnd() * TAU;
    jet(x, z, 0.12 * (rnd() - 0.5), 0.12 * (rnd() - 0.5), 1.15 + 0.12 * k, 0.5 * q, 3.1 * q, 0.95);
    for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5 * rnd()) / n * TAU, l = 0.35 + 0.35 * rnd(); jet(x, z, Math.cos(a) * l, Math.sin(a) * l, 0.8 + 0.1 * k, 0.42 * q, (1.5 + 0.7 * rnd()) * q, 0.85); }
    for (let i = cnt(3); i > 0; i--) { const a = rnd() * TAU; mist(x, y + 0.2, z, Math.cos(a) * 1.4 * q, 0.7, Math.sin(a) * 1.4 * q, 0.15 + 0.2 * rnd(), 1.1, k * 0.25, k * 0.7, 1.8, -0.6, 0.2, 0); }
    foam(x, z, k * 0.35, k * 1.5, 4, 0.8, 0, 0.05); foam(x, z, k * 0.5, k * 2.1, 1.5, 0.4, 2);
  }
  /** A heavy charge at the surface: hard white jets in a fan, higher than a deck; foam and low mist run out from under it. */
  function burst(x, z, k) {
    const y = waterY + 0.05, now = parts.time, half = now - blastT < 0.25 && now >= blastT ? 0.5 : 1, n = Math.max(4, Math.round((k > 5 ? 9 : 7) * half * Math.max(0.6, load()))), a0 = rnd() * TAU, s = k / 5; blastT = now;
    jet(x, z, 0.1 * (rnd() - 0.5), 0.1 * (rnd() - 0.5), 2.1, 1.9 * s, 9.5 * s, 1);
    for (let j = 0; j < n; j++) { const a = a0 + (j + 0.6 * rnd()) / n * TAU, l = 0.3 + 0.95 * rnd(); jet(x + Math.cos(a) * 0.5 * s, z + Math.sin(a) * 0.5 * s, Math.cos(a) * l, Math.sin(a) * l, 1.35 + 0.5 * rnd(), (1.1 + 0.6 * rnd()) * s, (5 + 4.2 * rnd()) * s, 1, 0.06 * rnd()); }
    for (let i = cnt(8 * half); i > 0; i--) { const a = rnd() * TAU, sp = (3 + 3 * rnd()) * s; mist(x + Math.cos(a) * s, y + 0.3, z + Math.sin(a) * s, Math.cos(a) * sp, 1.2, Math.sin(a) * sp, 0.2 + 0.4 * rnd(), 1.8 + rnd(), 0.9 * s, 2.5 * s, 1.6, -0.6, 0.26, 0); }
    glow(x, y + 0.6, z, 5 * s, 0.9, 0.95, 1, 5, 0.09, 2, 0);
    decals.spawn(D_SHOCK, false, x, z, 1.5 * s, 12 * s, 0, 0.35, rnd() * TAU, 0.85, 0.9, 0.93, 0.12, waterY + 0.04, 0, 0);
    foam(x, z, 3 * s, 9 * s, 1.6, 0.5, 1); foam(x, z, 1.8 * s, 5.6 * s, 6.5, 0.95, 0, 0.1); foam(x + s, z - s, 1.2 * s, 4.4 * s, 5, 0.8, 0, 0.35);
  }
  /** Spray leaving a hull to one side: (dx, dz) is where it is thrown. */
  function spray(x, z, dx, dz, s, life, up) { if (load() < 0.45 && rnd() < 0.5) return; mist(x, waterY + 0.15, z, dx, up, dz, 0, life * (0.85 + 0.3 * rnd()), s * 0.32, s, 1.1, -7, 0.5, 0.9); }
  /** Fire that goes under: a white puff. */
  function steam(x, z, s) { for (let i = 0; i < 3; i++) smoke(x + (rnd() - 0.5) * s, waterY + 0.3 + 0.3 * i, z + (rnd() - 0.5) * s, s * (0.8 + 0.3 * i), 0.1, 1.9, 1.8); }
  /** A fire at night lays a path of light on the water towards the eye. */
  function path(x, z, s, a) {
    const e = eye(), dx = e[0] - x, dz = e[2] - z, L = Math.hypot(dx, dz) || 1;
    // a soft pool at the ship, then narrow glints that jump about on the waves, fewer and weaker towards the eye
    const put = (d, o, r, k, life) => decals.spawn(D_GLOW, false, x + (dx * d + dz * o) / L * s, z + (dz * d - dx * o) / L * s, s * r, s * r, 0, life, 0, 1, 0.46, 0.14, a * k, waterY + 0.05, 1.2, 0);
    put(0.3, 0, 1.05, 0.7, 0.75); for (let i = 0; i < 6; i++) { const u = (i + rnd()) / 6; put(0.7 + 2.1 * u, (rnd() - 0.5) * (0.5 - 0.2 * u), 0.2 + 0.16 * rnd(), 1.5 * (1 - 0.7 * u), 0.35 + 0.35 * rnd()); }
  }
  return { hit, foam: (x, z, s0, s1, life, a, ring) => foam(x, z, s0, s1, life, a, ring), spray, steam, path };
}
