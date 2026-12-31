// Seven Fronts — effects of the heavy vehicles, after films and photographs of real ones (drone films of tank gunnery, almost the camera of this game).
// The shot: a round ball of fire clear of the muzzle, gone after a tenth of a second, then a pale cloud, grey gas above and dust in the colour of the
// ground below, and a line of dust that jumps off along the tracks. Active protection: a short hard blast beside the turret, and the missile breaks up.
// c: the parts all effects share (fx.js), h: the helpers of fx-library.js
import { P_BOOK } from './fx-particles.js';
import { S_SPARK, S_TRACER } from './fx-streaks.js';
import { D_SHOCK, D_GLOW, D_DUST } from './fx-decals.js';

const TAU = Math.PI * 2, DRAPE = -1e5;

export function makeTankFx(c, h) {
  const { BOOK, tier, streaks, decals, parts, rnd, cnt, glow, flash, addShake, groundAt, waterY, dustCol, D, dirCone, sun } = c, { sheet, jet, skirt, thin, EX, SM, hang } = h;
  const LIFE = tier.life, smoke = () => SM[(rnd() * 2) | 0];
  // dust in the colour of the soil, k: lighter (sunlit, thin) than the soil itself
  const dusty = (x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, a, k) => { const t = k * (0.92 + 0.16 * rnd()); sheet(smoke(), x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, dustCol.r * t, dustCol.g * t * 1.02, dustCol.b * t * 1.06, a, -1, 0, 0); };

  // sparks that belong to the shot: short, fast, straight on
  function spit(x, y, z, dx, dy, dz, n) {
    for (let i = cnt(n); i > 0; i--) { const sp = 14 + 26 * rnd(), j = 0.3; streaks.spawn(S_SPARK, x, y, z, (dx + (rnd() - 0.5) * j) * sp, (dy + (rnd() - 0.5) * j) * sp, (dz + (rnd() - 0.5) * j) * sp, 0, 0.08 + rnd() * 0.15, 2.5, -6, 0.03, 0.03, 1, 0.9, 0.78, 1, 1.2, 0); }
  }

  /** A tank gun. s: size (1.4 for 120 mm seen from near), low: the ground under the muzzle is close enough to feel the blast */
  function gun(x, y, z, dx, dy, dz, s, scale, low, gh) {
    const k = thin(), jx = dz, jz = -dx, bx = x + dx * 1.75 * s, by = y + dy * 1.75 * s, bz = z + dz * 1.75 * s;
    // fire: a ball, white in its heart, thrown clear of the muzzle; the jet only ties it to the barrel
    jet(BOOK.mz0, x, y, z, dx, dy, dz, 0, 0.1, 0.75 * s, 1.05 * s, 1.9, 1.12, 1, 1.7);
    const first = (rnd() * 3) | 0;
    for (let i = 0; i < 2; i++) sheet(EX[(first + i) % 3], bx + dx * 0.5 * i * s, by + 0.12 * s, bz + dz * 0.5 * i * s, dx * 7, dy * 7 + 0.4, dz * 7, 0.012 * i, 0.2 + 0.06 * i, 1.6 * s, (2.15 - 0.25 * i) * s, 5, 0.6, 0.3, 0.25, 0.2, 0.25, 1.3, 0.8, 2);
    glow(bx, by, bz, 2.9 * s, 1, 0.66, 0.3, 1.8, 0.18, 1.6, 0, 4);
    glow(x + dx * 0.9 * s, y + dy * 0.9 * s, z + dz * 0.9 * s, 1.7 * s, 1, 0.84, 0.56, 6, 0.09, 1.6, 0, 22);
    flash(bx, by + 0.3, bz, 1, 0.72, 0.4, 3.4, 7 + 4.5 * scale, 0.01, 0.15, 9 * scale * scale, 0);
    spit(x, y, z, dx, dy, dz, 4);
    // the cloud: from the muzzle on wider and wider, dense and pale, there at once when the fire goes out; then it only drifts and thins.
    // Many guns together make thinner clouds, so a tank battle stays readable
    hang[0] += 4 * s * s;
    const m = k < 0.4 ? 2 : k < 0.65 ? 3 : 5, pale = (0.5 + 0.5 * k);
    for (let i = 0; i < m; i++) { const q = (i + 0.35) / m, f = 0.35 + 1.6 * q, w = (rnd() - 0.5) * 1.5 * q * s, t = 0.7 + 0.1 * rnd(), r = (0.8 + 1.35 * q) * s;
      sheet(smoke(), x + dx * f * s + jx * w, y + dy * f * s + (0.1 + 0.35 * rnd()) * s * q, z + dz * f * s + jz * w, dx * (2 + 8 * q) * s, dy * 5 + 0.5, dz * (2 + 8 * q) * s, 0.015 * i - 0.1, (2.9 + 1.1 * rnd()) * LIFE, 0.72 * r, 1.2 * r, 6, 0.32, t, t * 0.94, t * 0.82, 0.84 * pale, 0, 0, 0); }      // (it starts a little before its time: it must stand there when the fire goes out)
    if (!low) { addShake(x, y, z, 0.02 * scale); return; }
    // the ground answers: a flat sheet of dust pressed out under the muzzle, most of it forward and to both sides
    const gx = x + dx * 1.7 * s, gz = z + dz * 1.7 * s, n = Math.max(3, cnt(7 * k));
    for (let i = 0; i < n; i++) { const w = (i + 0.6 * rnd()) / n * TAU, X = Math.cos(w), Z = Math.sin(w), f = X * dx + Z * dz, sp = (3.4 + 2.2 * rnd() + 1.6 * Math.max(0, f)) * s; dusty(gx + X * 0.7 * s, gh + 0.95 * s, gz + Z * 0.7 * s, X * sp + dx * 2, 0.5, Z * sp + dz * 2, 0.02 * rnd() - 0.06, (1.9 + 0.9 * rnd()) * LIFE, 0.75 * s, (1.45 + 0.5 * rnd()) * s, 2.7, 0.2, 0.66 * (0.35 + 0.65 * k), 1.75); }
    decals.spawn(D_DUST, false, gx - sun.x / Math.max(0.35, sun.y) * 2, gz - sun.z / Math.max(0.35, sun.y) * 2, 2.2 * s, 2.7 * s, 0.02, 3 * LIFE, rnd() * TAU, 0, 0, 0, 0.4 * k, DRAPE, 0, 0);      // its shadow
    decals.spawn(D_SHOCK, false, gx, gz, 0.8 * s, 4.4 * s, 0, 0.36, rnd() * TAU, dustCol.r * 1.25, dustCol.g * 1.25, dustCol.b * 1.25, 0.42, DRAPE, 0, 1);
    decals.spawn(D_GLOW, false, gx, gz, 6.8 * s, 6.8 * s, 0, 0.3, 0, 1, 0.7, 0.34, 0.85, DRAPE, 2, 0);
    // and the vehicle shakes its own dust off: two lines beside the tracks, a moment later
    if (scale > 2.2) for (let q = -1; q <= 1; q += 2) for (let i = 0; i < 2; i++) { const b = 4.6 + 2.8 * i; dusty(x - dx * b + jx * 1.95 * q, gh + 0.8, z - dz * b + jz * 1.95 * q, jx * q * 1.3 - dx, 0.5, jz * q * 1.3 - dz, 0.16 + 0.1 * i + 0.05 * rnd(), 0.9 + 0.35 * rnd(), 0.45, 1.2 + 0.3 * rnd(), 2, 0.3, 0.72 * (0.3 + 0.7 * k), 1.75); }
    addShake(x, y, z, 0.02 * scale);
  }

  /** A howitzer, barrel up: the muzzle brake throws the fire out to both sides, brown smoke stays at the muzzle, dust rises all around the vehicle */
  function howitzer(x, y, z, dx, dy, dz, s, scale, gh, wet) {
    const k = thin(), H = Math.hypot(dx, dz) || 1, jx = dz / H, jz = -dx / H;
    jet(BOOK.mz0, x, y, z, dx, dy, dz, 0, 0.09, 0.55 * s, 0.75 * s, 1.9, 1.1, 1, 1.6);
    for (let q = -1; q <= 1; q += 2) sheet(EX[q > 0 ? 0 : 2], x + (jx * q * 0.95 - dx * 0.15) * s, y, z + (jz * q * 0.95 - dz * 0.15) * s, jx * q * 8, 0.3, jz * q * 8, 0, 0.19, 0.8 * s, 1.25 * s, 5, 0.4, 0.26, 0.21, 0.17, 0.3, 1.25, 0.8, 1.9);
    sheet(EX[1], x + dx * 0.9 * s, y + dy * 0.9 * s, z + dz * 0.9 * s, dx * 7, dy * 7, dz * 7, 0, 0.2, 0.9 * s, 1.35 * s, 5, 0.4, 0.26, 0.21, 0.17, 0.3, 1.25, 0.8, 1.9);
    glow(x, y, z, 2.8 * s, 1, 0.7, 0.34, 1.9, 0.17, 1.6, 0, 5); glow(x, y, z, 1.6 * s, 1, 0.84, 0.56, 6, 0.09, 1.6, 0, 24);
    flash(x, y + 0.3, z, 1, 0.72, 0.4, 3.4, 8 + 4.5 * scale, 0.01, 0.15, 9 * scale * scale, 0);
    spit(x, y, z, dx, dy, dz, 5); hang[0] += 3 * s * s;
    for (let i = 0, m = k < 0.5 ? 3 : 5; i < m; i++) { const q = (i + 0.5) / m * 2 - 1, t = 0.4 + 0.12 * rnd(); sheet(smoke(), x + (dx * 0.7 + jx * q * 0.9) * s, y + dy * 0.7 * s, z + (dz * 0.7 + jz * q * 0.9) * s, dx * 4 + jx * q * 4, dy * 4 + 0.4, dz * 4 + jz * q * 4, -0.08, (2.9 + 0.9 * rnd()) * LIFE, 0.95 * s, 1.75 * s, 3, 0.5, t, t * 0.91, t * 0.79, 0.74 * (0.4 + 0.6 * k), 0, 0, 0); }
    addShake(x, y, z, 0.025 * scale); if (wet) return;
    // the middle of the vehicle lies that far behind the muzzle
    const b = 6.6, X0 = x - dx / H * b, Z0 = z - dz / H * b, n = Math.max(4, cnt(11 * k));
    for (let i = 0; i < n; i++) { const w = (i + 0.5 * rnd()) / n * TAU, X = Math.cos(w), Z = Math.sin(w), r = 3 + 1.1 * Math.abs(X * dx + Z * dz) / H; dusty(X0 + X * r, groundAt(X0 + X * r, Z0 + Z * r) + 1.0, Z0 + Z * r, X * 2.8, 0.45, Z * 2.8, 0.1 * rnd() - 0.05, (2 + 0.9 * rnd()) * LIFE, 1.0, 2.2 + 0.6 * rnd(), 2, 0.22, 0.62 * (0.3 + 0.7 * k), 1.7); }
    const gx = x + dx / H * 1.5, gz = z + dz / H * 1.5; skirt(gx, gh, gz, 1.5 * s, Math.max(2, cnt(4 * k)), 0.5 * k, 1.4 * LIFE, dx * 3, dz * 3);
    decals.spawn(D_GLOW, false, x, z, 6 * s, 6 * s, 0, 0.26, 0, 1, 0.7, 0.34, 0.6, DRAPE, 2, 0);
    decals.spawn(D_SHOCK, false, X0, Z0, 3, 9, 0, 0.45, rnd() * TAU, dustCol.r * 1.25, dustCol.g * 1.25, dustCol.b * 1.25, 0.3, DRAPE, 0, 1);
  }

  /** Active protection: (tx, ty, tz) the vehicle, (x, y, z) the threat, (vx, vz) its flight. The launcher on the turret fires a few slugs, the threat falls apart in front of the hull. */
  function aps(tx, ty, tz, x, y, z, vx, vz) {
    let ux = x - tx, uz = z - tz; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L; const ax = tx + ux * 1.5, ay = ty + 2.55, az = tz + uz * 1.5, dx = x - ax, dy = y - ay, dz = z - az, d = Math.hypot(dx, dy, dz) || 1, X = dx / d, Y = dy / d, Z = dz / d, k = thin(), V = Math.hypot(vx, vz) || 1, fx = vx / V, fz = vz / V;
    // the launcher: a white crack, a flat puff, dust off the ground beside the vehicle
    jet(BOOK.mz0, ax, ay, az, X, Y, Z, 0, 0.08, 0.6, 0.95, 2, 1.12, 0, 1.8); glow(ax, ay, az, 1.7, 1, 0.94, 0.84, 9, 0.08, 1.4, 0, 26); flash(ax, ay, az, 1, 0.9, 0.75, 3.2, 14, 0.008, 0.1, 80, 0);
    for (let i = 0; i < 2; i++) sheet(smoke(), ax + X * 0.5, ay, az + Z * 0.5, X * (2 + 3 * i), 0.5, Z * (2 + 3 * i), 0.03, 0.9 + 0.3 * rnd(), 0.35, 0.95, 3, 0.5, 0.62, 0.61, 0.59, 0.5 * (0.4 + 0.6 * k), 0, 0, 0);
    decals.spawn(D_SHOCK, false, ax, az, 1, 4.2, 0, 0.3, rnd() * TAU, dustCol.r * 1.3, dustCol.g * 1.3, dustCol.b * 1.3, 0.4, DRAPE, 0, 0.7);
    // the slugs: straight white lines from the tank to the threat. They tell who did it
    for (let i = -2; i <= 2; i++) { const a = i * 0.075 + (rnd() - 0.5) * 0.03, C = Math.cos(a), S = Math.sin(a), v = 95; streaks.spawn(S_TRACER, ax, ay, az, (X * C + Z * S) * v, (Y + (rnd() - 0.5) * 0.08) * v, (Z * C - X * S) * v, 0, (d + 2.4) / v + 0.05, 0, 0, 0.075, 0.035, 1, 0.93, 0.8, 9, 0, d + 0.6 * rnd()); }
    // the threat breaks up: a small hard burst, no rolling fireball; its pieces fly on, lower, and fall short or to the side
    const t = 0.03; glow(x, y, z, 2.1, 1, 0.9, 0.7, 10, 0.1, 1.6, t, 30); flash(x, y, z, 1, 0.8, 0.55, 2.4, 13, 0.01, 0.12, 60, t);
    sheet(EX[(rnd() * 3) | 0], x, y, z, fx * 3, 0.4, fz * 3, t, 0.5, 1.15, 1.75, 3, 0.4, 0.16, 0.15, 0.14, 0.75, 1.1, 1.6, 1.4);
    for (let i = cnt(15); i > 0; i--) { const a = (rnd() - 0.5) * 1.5, C = Math.cos(a), S = Math.sin(a), v = 12 + 17 * rnd(); streaks.spawn(S_SPARK, x, y, z, (fx * C + fz * S) * v, (0.35 - 0.75 * rnd()) * v, (fz * C - fx * S) * v, t, 0.2 + 0.3 * rnd(), 1.6, -12, 0.05, 0.05, 1, 0.86, 0.62, 1.3, 1.2, 0); }
    for (let i = 0; i < 2; i++) { const g = 0.25 + 0.12 * i; sheet(smoke(), x + (rnd() - 0.5), y, z + (rnd() - 0.5), fx * 2, 0.5, fz * 2, t + 0.05, 1.3 + 0.4 * rnd(), 0.9, 1.9, 2.2, 0.4, g, g * 0.98, g * 0.95, 0.5 * (0.4 + 0.6 * k), 0, 0, 0); }
    const gy = groundAt(x, z); if (y - gy < 4 && gy > waterY) skirt(x, gy, z, 1.1, Math.max(2, cnt(3 * k)), 0.4 * k, 1.1, fx * 2, fz * 2);
    addShake(x, y, z, 0.05);
  }

  /** A blow on armour that did not kill: dust jumps off the whole hull, and now and then the round glances off. ux, uz: away from the shooter */
  function jolt(x, y, z, r, ux, uz, ap) {
    const k = thin();
    for (let i = Math.max(2, cnt(4 * k)); i > 0; i--) { const a = rnd() * TAU, q = r * (0.65 + 0.4 * rnd()); dusty(x + Math.cos(a) * q, y + 1.1 + 0.9 * rnd(), z + Math.sin(a) * q, Math.cos(a) * 1.4 + ux, 0.6, Math.sin(a) * 1.4 + uz, 0.05 * rnd() - 0.04, 1.0 + 0.4 * rnd(), 0.6, 1.5, 2.2, 0.25, 0.62 * (0.3 + 0.7 * k), 1.5); }
    if (!ap || rnd() > 0.36) return;
    const a = (rnd() - 0.5) * 1.2, C = Math.cos(a), S = Math.sin(a), e = 0.55 + 0.35 * rnd(), v = 46; streaks.spawn(S_TRACER, x - ux * r * 0.6, y + 1.6, z - uz * r * 0.6, (ux * C + uz * S) * v * Math.cos(e), v * Math.sin(e), (uz * C - ux * S) * v * Math.cos(e), 0, 0.42, 0, 0, 0.1, 0.05, 1, 0.55, 0.18, 8, 0, 15 + 5 * rnd());
  }

  /** Ammunition burning inside a hull: a hard jet of fire straight up out of the roof. Called every few hundredths of a second, k 1 at full force */
  function roofJet(x, y, z, k) {
    const q = 0.8 + 0.4 * rnd(), tilt = () => (rnd() - 0.5) * 0.16;
    jet(rnd() < 0.5 ? BOOK.fl0 : BOOK.fl1, x, y - 0.2, z, tilt() + 0.05, 1, tilt(), 0, 0.26 + 0.1 * rnd(), 0.55 * q * (0.5 + 0.5 * k), 0.85 * q * (0.5 + 0.5 * k), 2.6 + 1.6 * k, 1.12, 0.5, 1.5);
    jet(BOOK.mz0, x, y - 0.3, z, tilt() * 0.6 + 0.03, 1, tilt() * 0.6, 0, 0.13 + 0.03 * rnd(), 1.15 * q * (0.4 + 0.6 * k), 1.5 * q * (0.4 + 0.6 * k), 2 + 1 * k, 1.15, 1, 1.7);
    glow(x, y + 0.9 * k, z, 1.6 * k + 0.3, 1, 0.78, 0.42, 1.6, 0.12, 1.4, 0, 8);
    for (let i = cnt(2.2 * k); i > 0; i--) { dirCone(62, 88); const v = 8 + 9 * rnd(); streaks.spawn(S_SPARK, x, y + 0.4, z, D[0] * v, D[1] * v, D[2] * v, 0, 0.5 + 0.6 * rnd(), 0.8, -11, 0.032, 0.05, 1, 0.86, 0.6, 1.1, 1.2, 0); }
    if (rnd() < 0.5) sheet(smoke(), x, y + 2.4 + 1.6 * k, z, 0.3, 3.2, 0, 0.08, 1.9 + 0.6 * rnd(), 0.7, 1.75, 1.2, 1.5, 0.05, 0.046, 0.042, 0.62, 0, 0, 0);
  }

  /** Diesel at full throttle: one breath out of the grille. dark 0..1, (dx, dz) the way it leaves */
  function exhaust(x, y, z, dx, dz, dark, size) {
    const t = 0.6 - 0.42 * dark, n = dark < 0.3 ? 1 : 2; for (let i = 0; i < n; i++) sheet(smoke(), x, y, z, dx * (1.6 + i), 0.9 + 0.4 * rnd(), dz * (1.6 + i), 0.04 * i, 0.65 + 0.3 * rnd(), 0.22 * size, (0.6 + 0.2 * rnd()) * size, 2, 0.7, t, t * 0.98, t * 0.96, 0.2 + 0.2 * dark, 0, 0, 0);
  }
  /** a shell of an anti-aircraft gun at the end of its way: a small dark puff in the sky */
  function flak(x, y, z) {
    glow(x, y, z, 0.55, 1, 0.8, 0.5, 5, 0.06, 1.6, 0, 20); sheet(smoke(), x, y, z, 0, 0.1, 0, 0.02, 0.95 + 0.3 * rnd(), 0.35, 0.8, 2, 0.1, 0.12, 0.118, 0.115, 0.55, 0, 0, 0);
  }
  return { gun, howitzer, aps, jolt, roofJet, exhaust, flak };
}
