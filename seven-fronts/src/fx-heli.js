// Seven Fronts — combat FX of helicopters, after photographs and films of real ones: the air a rotor throws at the ground (flat sheets of
// dust, on water a calm dark middle in a ring of foam and spray), the gun under the nose with its falling cases and the line of small bursts
// it draws, the missile that drops off its rail, the blades that fly off in a crash.
import { P_BOOK, P_DUST, P_MIST, P_CLOD } from './fx-particles.js';
import { D_SHOCK, D_FOAM } from './fx-decals.js';

const TAU = Math.PI * 2, DRAPE = -1e5;

export function makeHeliFx(c) {
  const { books, BOOK, tier, parts, decals, debris, rnd, cnt, glow, flash, groundAt, waterY, dustCol, dirtCol, seen, high, muzzle, load, wet } = c;
  const small = tier.dens < 0.6;
  // a picture of the library (sizes are given for what is seen: smoke fills about the middle half of its cells)
  const smoke = (book, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, r, g, b, a, heat = 0) =>
    parts.spawn(P_BOOK + book, x, y, z, vx, vy, vz, delay, life, s0 * 1.45, s1 * 1.65, drag, rise * drag, r, g, b, a, heat, 0, 0, 0, (rnd() - 0.5) * 1.3, (rnd() - 0.5) * 0.12);
  // one flat sheet of dust: heat -1 = drawn under everything else, darker on wet ground
  function sheet(x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, r, g, b, a) {
    if (books) smoke(rnd() < 0.5 ? BOOK.sm0 : BOOK.sm1, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, r, g, b, a, -1);
    else parts.spawn(P_DUST, x, y, z, vx, vy, vz, Math.max(0, delay), life, s0, s1, drag, rise * drag, r, g, b, a * 0.8, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.6);
  }

  /** The wind of a rotor of radius R whose middle is over (x, z), h above the surface; call it five times a second. k 0..1: how hard it blows down there;
   *  vx, vz: the way of the helicopter, its dust stays behind. The middle stays free: whoever is under it is seen. */
  function wash(x, y, z, R, k, vx = 0, vz = 0) {
    if (!(k > 0.03) || !seen(x, Math.max(groundAt(x, z), waterY), z, R * 3, 260)) return;
    x -= vx * 0.25; z -= vz * 0.25; const g = groundAt(x, z), low = Math.max(0, k - 0.6) / 0.4;
    if (g < waterY) {
      decals.spawn(D_FOAM, false, x, z, R * 0.8, R * (1.55 + 0.35 * k), 0, 1.5, rnd() * TAU, 0.9, 0.95, 0.98, 0.05 + 0.11 * k, waterY + 0.02, 1, 0);
      for (let m = small ? 2 : 4, i = m, o = rnd() * TAU; i > 0; i--) {      // a low veil of fine spray that runs outwards
        const w = o + (i + 0.6 * rnd()) / m * TAU, u = Math.cos(w), v = Math.sin(w), r = R * (0.95 + 0.35 * rnd()), sp = (4 + 3 * rnd()) * (0.7 + 0.5 * k), s = (1.9 + 1.1 * rnd()) * (0.8 + 0.4 * k);
        parts.spawn(P_MIST, x + u * r, waterY + 0.3 * s, z + v * r, u * sp - v, 0.3, v * sp + u, 0.2 * rnd(), 1.2 + 0.6 * rnd(), s * 0.8, s * 2.2, 1.5, 0.1, 0.84, 0.9, 0.93, 0.055 + 0.07 * k, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.5);
      }
      const n = cnt(3 + 6 * k);
      for (let i = 0; i < n; i++) {      // spray curls up where the wind leaves the disc
        const w = rnd() * TAU, u = Math.cos(w), v = Math.sin(w), r = R * (1.0 + 0.35 * rnd()), sp = 4 + 3 * rnd();
        parts.spawn(P_MIST, x + u * r, waterY + 0.15, z + v * r, u * sp, (1.4 + 1.8 * rnd()) * (0.6 + k), v * sp, 0.2 * rnd(), 0.55 + 0.4 * rnd(), 0.35, 1.3 + 0.6 * k, 1.6, -3.5, 0.86, 0.91, 0.94, 0.06 + 0.08 * k, 0, 0, 0.6, 0, 0, 0);
      }
      return;
    }
    const n = small ? 1 + (k > 0.7) : Math.max(2, Math.round((2.2 + 5 * low) * load())), a = (0.13 + 0.24 * k + 0.12 * low) * (1 - 0.65 * wet()), o = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const w = o + (i + rnd() * 0.8) / n * TAU, u = Math.cos(w), v = Math.sin(w), r = R * (0.95 + 0.3 * rnd()), sp = (4.5 + 3 * rnd()) * (0.7 + 0.8 * k), X = x + u * r, Z = z + v * r, gy = groundAt(X, Z); if (gy < waterY) continue;
      const t = 1.05 + 0.2 * rnd(), s = (1.7 + 0.9 * rnd()) * (0.8 + 0.45 * k + 0.45 * low);
      sheet(X, gy + 0.32 * s, Z, u * sp - v * 1.2, 0.15 + 0.5 * low, v * sp + u * 1.2, 0.22 * rnd() - 0.1, (1.1 + 0.6 * rnd()) * (1 + 0.5 * low), s * 0.4, s, 1.5, 0.12 + 0.2 * low, dustCol.r * t, dustCol.g * t, dustCol.b * t * 1.04, a * 0.5);
    }
    // between and above the rolls hangs an even veil: from the side real rotor dust has no lumps, it is one pale curtain
    for (let i = small ? 1 : Math.round((2 + 4 * low) * load()); i > 0; i--) {
      const w = rnd() * TAU, u = Math.cos(w), v = Math.sin(w), r = R * (0.75 + 0.7 * rnd()), X = x + u * r, Z = z + v * r, gy = groundAt(X, Z); if (gy < waterY) continue;
      const t = 1.12 + 0.15 * rnd(), s = (2.6 + 1.4 * rnd()) * (0.8 + 0.4 * k + 0.5 * low);
      parts.spawn(P_MIST, X, gy + 0.35 * s, Z, u * 4 - v, 0.3 + 0.7 * low, v * 4 + u, 0.2 * rnd(), 1.5 + 0.8 * rnd() + low, s * 0.7, s * 1.7, 1.3, 0.1, dustCol.r * t, dustCol.g * t, dustCol.b * t * 1.05, a * 0.42, -1, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.4);
    }
    // the gusts themselves, running outwards over the ground
    if (rnd() < 0.55) decals.spawn(D_SHOCK, false, x, z, R * 0.7, R * (1.7 + 0.8 * k), 0, 0.95, rnd() * TAU, dustCol.r * 1.2, dustCol.g * 1.2, dustCol.b * 1.2, a * 1.1, DRAPE, 0, 1);
    if (low > 0) for (let i = cnt(3 * low); i > 0; i--) { const w = rnd() * TAU, r = R * (0.5 + 0.6 * rnd()), sp = 6 + 5 * rnd(); parts.spawn(P_CLOD, x + Math.cos(w) * r, g + 0.1, z + Math.sin(w) * r, Math.cos(w) * sp, 1.4 + 1.6 * rnd(), Math.sin(w) * sp, 0, 0.5 + 0.3 * rnd(), 0.03, 0.05, 0.8, -12, dirtCol.r * 1.5, dirtCol.g * 1.5, dirtCol.b * 1.5, 0.9, 0, 0, 1, 0, rnd() * TAU, 0); }
  }

  /** Round i of the gun: from its muzzle (x, y, z) in the direction yaw to the ground at (X, Y, Z). fv: speed of the helicopter, its cases fall with it. */
  function chain(x, y, z, yaw, i, X, Y, Z, fv) {
    const dx = X - x, dy = Y - y, dz = Z - z, L = Math.hypot(dx, dy, dz) || 1, h = high(x, y, z), vx = fv ? fv[0] : 0, vz = fv ? fv[1] : 0;
    muzzle(x, y, z, yaw, 1.05, Math.asin(dy / L));
    if (seen(x, y, z, 6, 150)) {
      if (!small && i % 2 === 0) debris.spawn(x - dx / L * 1.2, y - 0.15, z - dz / L * 1.2, vx * 0.8 + (rnd() - 0.5) * 0.7, -2 - rnd(), vz * 0.8 + (rnd() - 0.5) * 0.7, 0.09 * h, 0.09 * h, 0.26 * h, 0.42, 0.29, 0.1, 1.5 + 0.4 * rnd(), 0, -1, 0);
      if (books && i % 3 === 1) smoke(BOOK.sm1, x + dx / L * 0.8, y - 0.2, z + dz / L * 0.8, vx * 0.6 + dx / L * 2, -1.6, vz * 0.6 + dz / L * 2, 0, 0.9 + 0.4 * rnd(), 0.3, 1.0 + 0.3 * rnd(), 2, -0.6, 0.5, 0.49, 0.47, 0.3);
    }
    if (!seen(X, Y, Z, 5, 260)) return;
    // where it lands, when it lands: a white blink, a small fountain of soil, and dust that joins with that of its neighbours into one long cloud
    const t = L / 120, q = Math.sqrt(h), wetG = groundAt(X, Z) < waterY; Y += 0.05;
    glow(X, Y + 0.3, Z, 1.05 * h, 1, 0.84, 0.56, 11, 0.09, 2.2, t, 20);
    if (i % 3 === 0) flash(X, Y + 0.6, Z, 1, 0.74, 0.42, 1.4, 6, 0.01, 0.06, 10, t);
    if (wetG) { for (let j = 0; j < 3; j++) parts.spawn(P_MIST, X, Y, Z, (rnd() - 0.5) * 1.6, 3 + 3 * rnd(), (rnd() - 0.5) * 1.6, t, 0.6, 0.15, 0.7 * q, 1, -7, 0.88, 0.92, 0.95, 0.5, 0, 0, 0, 0, rnd() * TAU, 0); return; }
    if (books) parts.spawn(P_BOOK + BOOK.dt0, X, Y + 0.4, Z, 0, 4.6 * q, 0, t, 0.62 * q, 0.35 * h, 1.5 * h, 0.6, -11, dirtCol.r * 0.8, dirtCol.g * 0.8, dirtCol.b * 0.8, 0.95, -1, 0, 0, 0, rnd() * TAU, 0);
    for (let j = small ? 1 : 2; j > 0; j--) { const w = rnd() * TAU, e = 1.18 + 0.25 * rnd(), s = (1.35 + 0.7 * rnd()) * q; sheet(X, Y + 0.35 * s, Z, Math.cos(w) * 1.1 + dx / L * 1.4, 0.9 * rnd(), Math.sin(w) * 1.1 + dz / L * 1.4, t, 1.5 + 0.8 * rnd(), s * 0.4, s * 1.1, 2, 0.35, dustCol.r * e, dustCol.g * e, dustCol.b * e * 1.05, 0.72); }
    for (let j = cnt(3); j > 0; j--) { const w = rnd() * TAU, sp = 1.5 + 2.5 * rnd(); parts.spawn(P_CLOD, X, Y, Z, Math.cos(w) * sp, 3 + 3 * rnd(), Math.sin(w) * sp, t, 0.6, 0.04 * q, 0.06 * q, 0.3, -14, dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1, 0, rnd() * TAU, 0); }
  }

  /** A missile leaves the rail at (x, y, z): the flame of its motor behind it, and a pale puff that the rotor presses down in front of the wing. */
  function hellfire(x, y, z, yaw, vx = 0, vz = 0) {
    if (!seen(x, y, z, 10, 420)) return; const ux = Math.sin(yaw), uz = Math.cos(yaw);
    muzzle(x, y, z, yaw, 1.2, 0); if (!books) return;
    glow(x + ux * 0.6, y, z + uz * 0.6, 1.5, 1, 0.72, 0.36, 7, 0.16, 1.8, 0, 16);
    const n = small ? 1 : 3;
    for (let i = 0; i < n; i++) { const t = 0.62 + 0.12 * rnd(); smoke(i & 1 ? BOOK.sm0 : BOOK.sm1, x + ux * (0.6 + 1.1 * i), y - 0.25, z + uz * (0.6 + 1.1 * i), ux * (3 - i) + vx * 0.5, -2.6 - 0.8 * rnd(), uz * (3 - i) + vz * 0.5, 0.03 * i, 1.3 + 0.5 * rnd(), 0.55, 1.35 + 0.4 * rnd(), 1.8, -0.5, t, t, t * 1.03, 0.55); }
  }

  /** The rotor breaks: four long plates thrown outwards with a turn. */
  function blades(x, y, z, vx, vz) {
    if (!seen(x, y, z, 25, 420)) return; const o = rnd() * TAU;
    for (let i = 0; i < 4; i++) { const w = o + i * TAU / 4, sp = 8 + 5 * rnd(); debris.spawn(x + Math.cos(w) * 1.6, y, z + Math.sin(w) * 1.6, vx + Math.cos(w) * sp, 1 + 4 * rnd(), vz + Math.sin(w) * sp, 0.26, 0.07, 2 + 1.4 * rnd(), 0.05, 0.052, 0.05, 6 + 2 * rnd(), 0, -1, 0); }
  }
  return { wash, chain, hellfire, blades };
}
