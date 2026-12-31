// Seven Fronts — combat FX: what each weapon does where it lands. From above a player tells them apart by three things:
// pale and dusty = explosive on earth or concrete (the fire is over in a third of a second, what remains is thrown soil),
// orange and black = something burns (fuel, ammunition, a vehicle: that is explode() in fx-library.js),
// a white star with a fan of sparks = armour was hit.
// Bombs filmed from an aircraft show no lasting fire, but a hard-edged pale cloud and its shadow on the ground beside it.
import { P_BOOK, P_CLOD, P_TWINKLE } from './fx-particles.js';
import { S_SPARK, S_FRAG } from './fx-streaks.js';
import { D_SHOCK, D_GLOW, D_DUST, D_SHADE } from './fx-decals.js';

const TAU = Math.PI * 2, DRAPE = -1e5;
// the look of a hit, as data.js names it; the number travels with the queued explosion
export const LOOK = { he: 1, heat: 2, ap: 3, fuel: 4, deep: 5, ammo: 6, house: 7, heavy: 8, mortar: 9, small: 10 };
// looks that keep the rolling fireball of the library
export const BURNS = [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0];

export function makeBlasts(c) {
  const { BOOK, tier, parts, streaks, decals, rnd, cnt, glow, flash, flashKeep, addShake, sparks, chunk, splash, groundAt, waterY, dustCol, dirtCol, trailKindIdx, D, dirCone, dirHemi, mark, bits, sheet, jet, skirt, dustRing, thin, hang, camDist, sun, dayAdapt } = c;
  const LIFE = tier.life, EX = [BOOK.ex0, BOOK.ex2, BOOK.ex1], SM = [BOOK.sm0, BOOK.sm1], FL = [BOOK.fl0, BOOK.fl1];
  const day = () => 1 - (dayAdapt() - 0.3) / 0.7;           // 1 by day, 0 by night
  const sheetD = (book, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, col, k, a) => sheet(book, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, col[0] * k, col[1] * k, col[2] * k, a, -1, 0, 0);

  // The shadow a cloud throws on the ground: seen from above it is what makes the cloud stand over the field instead of lying on it.
  // h: height of the middle of the cloud, r0 -> r1 its radius
  function shade(x, z, h, r0, r1, delay, life, a) {
    a *= Math.min(1, Math.max(0, day() * 1.4)) * Math.min(1, sun.y * 2.4); if (a < 0.05 || groundAt(x, z) < waterY) return;
    const q = Math.min(h / Math.max(sun.y, 0.25), r1 * 1.7) / Math.max(1e-3, Math.hypot(sun.x, sun.z));
    decals.spawn(D_SHADE, false, x - sun.x * q, z - sun.z * q, r0, r1, delay, life, rnd() * TAU, 0, 0, 0, a, DRAPE, 0, 0);
  }
  // a spike of thrown soil: foot at the spot, tip along (dx, dy, dz); half width s, height h
  function spike(x, y, z, dx, dy, dz, delay, life, s, h, col, k, a) {
    parts.spawn(P_BOOK + BOOK.dt0, x, y, z, dx, dy, dz, delay, life, s * 0.45, s, 9, 0, col[0] * k, col[1] * k, col[2] * k, a, -1, 0, h / s * 0.5, 0, 0, 0);
  }
  // A pillar of soil: billows inside each other, all thrown up at once, the higher the faster, so that it shoots up, stands and leans
  // with the wind; at last it sinks. R: half its width, H: height, dark: how much of it is fresh soil
  function pillar(x, foot, z, R, H, n, life, dark, k, ox = 0, oz = 0) {
    const col = [0, 1, 2].map((i) => pale[i] * (1 - dark) + soil[i] * 1.5 * dark), o = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.4 * rnd()) / (n - 0.6), w = o + i * 2.4, q = R * 0.36 * (1 - 0.5 * u), s = R * (1.02 - 0.3 * u) * (0.9 + 0.25 * rnd()), t = 0.8 + 0.42 * rnd();
      sheetD(EX[i % 3], x + Math.cos(w) * q, foot + s * 0.5, z + Math.sin(w) * q, Math.cos(w) * R * 0.3 + ox, H * u * 2.1 + 0.4, Math.sin(w) * R * 0.3 + oz, 0.012 * i, life * (0.85 + 0.3 * rnd()), s * 0.72, s * 1.3, 2.1, -0.35 * u, col, t, 0.96 * k);
    }
    for (let i = 0; i < n; i++) {
      const u = (i + rnd()) / n, w = o + i * 1.9;
      sheetD(SM[i & 1], x + Math.cos(w) * R * 0.4, foot + R * 0.6, z + Math.sin(w) * R * 0.4, Math.cos(w) * R * 0.45 + ox, H * u * 1.9, Math.sin(w) * R * 0.45 + oz, 0.12 + 0.2 * u, life * (1.7 + 0.5 * rnd()), R * 0.6, R * 1.35, 1.9, -0.2, col, 1.08 + 0.2 * rnd(), 0.8 * k);
    }
  }
  const soil = [0, 0, 0], pale = [0, 0, 0], STONE = [0.59, 0.525, 0.43];
  function colours(stone) {
    // the cloud is the ground itself, finely ground: paler than the soil it came from; the fresh clods are darker
    const m = (dustCol.r + dustCol.g + dustCol.b) / 3;
    if (stone) { for (let i = 0; i < 3; i++) { pale[i] = STONE[i]; soil[i] = STONE[i] * 0.55; } return; }
    pale[0] = (dustCol.r * 0.78 + m * 0.22) * 1.38; pale[1] = (dustCol.g * 0.78 + m * 0.22) * 1.38; pale[2] = (dustCol.b * 0.78 + m * 0.22) * 1.42;
    soil[0] = dirtCol.r * 1.7 + dustCol.r * 0.12; soil[1] = dirtCol.g * 1.7 + dustCol.g * 0.12; soil[2] = dirtCol.b * 1.7 + dustCol.b * 0.12;
  }
  const flashes = (x, y, z, R, sq, size, fk, k) => {
    glow(x, y, z, R * 2.9 / (1 + R * 0.05), 1, 0.8, 0.5, 11 * fk * k, 0.07 + 0.004 * size, 2.2, 0, 40);
    flash(x, y + R * 0.5, z, 1, 0.66, 0.34, (2.2 * sq + 1) * fk * k, 5 + R * 3.2, 0.015, 0.12 + 0.02 * sq, 12 * R * R * fk * k / (1 + size * 0.05), 0);
    flash(x, y + R * 0.8, z, 1, 0.5, 0.18, (0.9 * sq + 0.5) * fk * k, 4 + R * 2.6, 0.05, 0.36 + 0.04 * sq, 5 * R * R * fk * k, 0);      // and a warm rest on the walls and hulls around
    decals.spawn(D_GLOW, false, x, z, R * 2.0, R * 2.0, 0, 0.25, 0, 1, 0.5, 0.18, 0.7 * fk * k, DRAPE, 2.2, 0);
  };

  // High explosive in the open. low: a mortar bomb bursts on touch, its star is wide and flat. hot: how much fire stays inside
  // (0 a shell, 1 a house with something burning in it). fx, fz: the way it came, a flat approach throws the cloud forward
  // follow: one of the bombs of a stick that is not a leading one, soil and dust with hardly any fire
  function he(x, y, z, size, target, low, hot, fx, fz, wet, surf, follow = false) {
    const stone = target === 2, k = thin(), R = Math.pow(size, 0.88), sq = Math.sqrt(size), fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2)), tall = low ? 0.55 : 1, foot = stone ? y - R * 0.35 : surf;
    hang[0] += R * R * 2.2; colours(stone); if (stone) { y = Math.max(y, surf + R * 0.4); }
    addShake(x, y, z, 0.1 * Math.pow(size, 1.15));
    const cy = foot + R * (hot && stone ? 1.25 : 0.75) * tall;
    flashes(x, cy, z, R, sq, size, fk, follow ? 0.4 : 1);
    const o0 = rnd() * TAU;
    // the fire: one bright burst, swallowed by its own dust
    const f = (rnd() * 2) | 0, fd = hot ? 0.95 + 0.24 * sq * hot : follow ? 0.28 : 0.42 + 0.06 * sq;
    sheet(EX[f], x, cy, z, 0, R * 1.2, 0, 0, fd, R * (hot ? 1.35 : follow ? 0.7 : 1.4), R * (hot ? 1.6 : follow ? 0.95 : 1.8), 1.6, 0.8, 0.13, 0.115, 0.1, hot ? 0.85 : 0.5, hot ? 0.95 : 1.08, hot ? 0.5 : 0.9, hot ? 1.25 : 1.6);
    if (hot && size > 4) for (let i = 0; i < 3; i++) { const w = o0 + i * 2.1; sheet(EX[(f + i) % 3], x + Math.cos(w) * R * 0.7, cy + R * 0.2, z + Math.sin(w) * R * 0.7, Math.cos(w) * R * 0.6, R * 0.7, Math.sin(w) * R * 0.6, 0.06 + 0.1 * i, fd * 0.95, R * 0.75, R * 0.95, 1.6, 0.8, 0.09, 0.08, 0.07, 0.85, 0.86, 0.3, 1); }
    sparks(x, cy, z, Math.min(30, cnt(4 + 2.6 * size)), (13 + 5 * rnd()) * Math.pow(size, 0.34), 0.05, size, S_SPARK, 0.45);

    // soil shot out in a fan, dark against the pale cloud; it falls back within a second
    const o = rnd() * TAU;
    if (!stone) {
      const n = Math.max(3, cnt((low ? 5 : 3.4) + size * 0.4));
      for (let i = 0; i < n; i++) {
        const w = o + (i + 0.5 * rnd()) / n * TAU, el = low ? 0.35 + 0.4 * rnd() : 0.8 + 0.6 * rnd(), h = R * (low ? 1.3 : 1.7) * (0.7 + 0.5 * rnd()), ce = Math.cos(el);
        spike(x + Math.cos(w) * R * 0.3, surf + 0.1, z + Math.sin(w) * R * 0.3, Math.cos(w) * ce + fx * 0.25, Math.sin(el), Math.sin(w) * ce + fz * 0.25, 0.015 * rnd(), (0.4 + 0.16 * sq) * (0.8 + 0.4 * rnd()), h * 0.3, h, soil, 0.5 + 0.35 * rnd(), 0.8);
      }
      // whole clods, large enough to be seen from the height of play
      const cl = Math.min(14, cnt(8 + 1.5 * size)); for (let i = 0; i < cl; i++) { const w = o + i / cl * TAU, el = low ? 0.7 + 0.3 * rnd() : 1.0 + 0.4 * rnd(), sp = (7 + 4 * rnd()) * Math.pow(R, 0.35), s = (0.09 + 0.12 * rnd()) * Math.pow(R, 0.35), u = 0.55 + 0.4 * rnd(); parts.spawn(P_CLOD, x + Math.cos(w) * R * 0.2, surf + 0.2, z + Math.sin(w) * R * 0.2, Math.cos(w) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(w) * Math.cos(el) * sp, 0, 2 * Math.sin(el) * sp / 14, s, s, 0.15, -14, soil[0] * u, soil[1] * u, soil[2] * u, 1, 0, 0, 0.8, 0, rnd() * TAU, 0); }
      const m = cnt(5 + 4 * R);
      for (let i = 0; i < m; i++) { dirCone(low ? 20 : 40, low ? 55 : 82); const sp = (4 + 6.5 * rnd()) * Math.sqrt(R), s = 0.05 + 0.07 * rnd(); parts.spawn(P_CLOD, x, surf + 0.1, z, D[0] * sp, D[1] * sp, D[2] * sp, 0, Math.min(2.6, 2 * D[1] * sp / 14 + 0.2), s, s * 1.1, 0.3, -14, soil[0] * 0.7, soil[1] * 0.7, soil[2] * 0.7, 0.95, 0, 0, 1.2, 0, rnd() * TAU, 0); }
    } else bits(x, y, z, 6 + size * 1.5, true, 6 + 1.6 * sq);

    // the cloud. First one hard-edged mass, its parts well inside each other; soft smoke of the same dust grows through it and
    // takes over when the hard edges dissolve
    const nb = follow ? 1 : low ? 2 : size >= 4.5 ? 4 : 3, life = (1.9 + 0.5 * sq) * LIFE, bx = stone ? -fx * R * 1.6 : fx * R * 0.8, bz = stone ? -fz * R * 1.6 : fz * R * 0.8;
    if (!low && size >= 4.5 && !follow) pillar(x, foot, z, R * 0.72, R * 3.1, 5, life * 1.15, stone ? 0.15 : 0.4, 0.5 + 0.5 * k, bx * 0.5, bz * 0.5);
    for (let i = 0; i < nb; i++) {
      const top = i === nb - 1 && !low, w = o + i / Math.max(1, nb - 1) * TAU, q = top ? 0 : 0.38 + 0.12 * rnd(), t = (follow ? 0.7 : 0.86) + 0.24 * rnd(), s = R * (low ? 1.0 : follow ? 1.5 : top ? 1.18 : 0.98) * (0.92 + 0.16 * rnd());
      sheetD(i & 1 ? BOOK.ex1 : EX[(i >> 1) % 2], x + Math.cos(w) * R * q, foot + s * 0.62 * tall, z + Math.sin(w) * R * q, Math.cos(w) * R * 0.55 + bx, R * (top ? 1.7 : 0.45) * tall, Math.sin(w) * R * 0.55 + bz, 0.02 * i + 0.16 * hot, life * (0.9 + 0.25 * rnd()), s * 0.85, s * 1.45, 2.2, top ? 0.5 : 0.15, pale, t, 0.96 * (0.6 + 0.4 * k));
    }
    const nm = Math.max(low ? 3 : 4, cnt((low ? 4 : 5 + 0.5 * size) * (0.4 + 0.6 * k)));
    for (let i = 0; i < nm; i++) {
      const w = o + (i + rnd() * 0.6) / nm * TAU, q = 0.35 + 0.35 * rnd(), t = 0.84 + 0.3 * rnd(), up = low ? 0.35 : i % 3 === 0 ? 1.5 : 0.6;
      sheetD(SM[i & 1], x + Math.cos(w) * R * q, foot + R * (0.45 + 0.3 * rnd()) * tall, z + Math.sin(w) * R * q, Math.cos(w) * R * (low ? 1.5 : 1.0) + bx, R * up, Math.sin(w) * R * (low ? 1.5 : 1.0) + bz, 0.05 + 0.1 * rnd(), (low ? 0.75 : 1) * (3.4 + 1.2 * rnd() + 0.6 * sq) * LIFE, R * 0.55, R * (1.2 + 0.35 * rnd()), 1.9, 0.35 + 0.3 * rnd(), pale, t, (low ? 0.5 : 0.6) * (0.4 + 0.6 * k));
    }
    // the black heart of a burst of TNT, thinning out within two seconds
    if (!low) for (let i = 0; i < 2; i++) sheet(SM[i], x + (rnd() - 0.5) * R * 0.5, cy + R * (0.3 + 0.55 * i), z - R * 0.1, fx * R * 0.4, R * (1.3 + 0.7 * i), fz * R * 0.4, 0.1 + 0.05 * i, (1.7 + 0.35 * sq) * LIFE, R * 0.5, R * 1.0, 1.7, 0.6, 0.085, 0.075, 0.065, 0.85 * (0.5 + 0.5 * k), 0, 0, 0);
    if (stone) { ground(x, z, R, size, sq, fk, surf, 0.6, k); mark(x, z, R, size, 0); return; }
    disc(x, z, R * (low ? 1.2 : 1));
    skirt(x, surf, z, R * (low ? 1.15 : 1), Math.max(3, cnt((4 + 0.5 * size) * k)), 0.75 * k, (1.5 + 0.35 * sq) * LIFE, fx * R, fz * R);
    ground(x, z, R, size, sq, fk, surf, 1, k); mark(x, z, R, size, low || size < 2.2 ? 0 : Math.min(1.5, 0.75 + 0.05 * size));
    shade(x, z, R * 1.0 * tall, R * 0.9, R * 2.3, 0.06, (2.8 + 0.6 * sq) * LIFE, 0.55 * (0.5 + 0.5 * k));
  }
  // the second substance of a hit on earth: when the dark clods come down a pale flat sheet of dust lies there, units stand clear in it
  function disc(x, z, R) { decals.spawn(D_DUST, false, x, z, R * 1.5, R * 2.7, 0.28, 2.2, rnd() * TAU, dustCol.r * 1.12, dustCol.g * 1.12, dustCol.b * 1.12, 0.35, DRAPE, 0, 0); }
  function ground(x, z, R, size, sq, fk, surf, a, k) { if (size >= 1.5) dustRing(x, surf, z, R, 3.0, 0.32 * a, 0.34 + 0.035 * size); }

  // A shaped charge: a hard white star, a needle of sparks on through the target, a small dirty puff. No soil.
  function heat(x, y, z, size, target, fx, fz) {
    const R = Math.pow(size, 0.88), hi = Math.min(2.6, Math.max(1, camDist(x, y, z) / 32)), any = fx || fz, fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2)); colours(target === 2);
    addShake(x, y, z, 0.12 * size);
    glow(x, y, z, R * 1.9, 1, 0.92, 0.78, 14 * fk, 0.09, 2, 0, 46); c.flare(x, y, z, R * 3.4, 1, 0.9, 0.72, 3.4 * fk, 0.12, 0);
    flash(x, y + 0.6, z, 1, 0.78, 0.5, 4.5 * fk, 6 + R * 3.4, 0.01, 0.12, 24 * R * fk, 0); decals.spawn(D_GLOW, false, x, z, R * 2, R * 2, 0, 0.22, 0, 1, 0.55, 0.22, 0.65 * fk, DRAPE, 2.2, 0);
    sheet(EX[(rnd() * 2) | 0], x, y + R * 0.25, z, 0, R * 0.7, 0, 0, 0.5 + 0.1 * R, R * 1.05, R * 1.45, 2, 0.6, 0.12, 0.11, 0.1, 0.8, 0.94, 0.9, 1.15);
    fan(x, y, z, fx, fz, cnt(20), any ? 0.45 : 3.2, 15, 15, 0.42, hi); fan(x, y, z, fx, fz, cnt(7), 3.2, 7, 9, 0.5, hi);
    if (target === 2) { plume(x, y, z, R, fx, fz); bits(x, y, z, 8, true, 7); mark(x, z, R * 0.8, size, 0); }
    else {
      for (let i = 0; i < 3; i++) { const w = rnd() * TAU, t = 0.09 + 0.07 * rnd(); sheet(SM[i & 1], x, y + R * 0.35, z, Math.cos(w) * R * 0.9, R * (0.9 + 0.5 * i), Math.sin(w) * R * 0.9, 0.07 + 0.05 * i, (2.8 + 1.2 * rnd()) * LIFE, R * 0.7, R * 1.6, 1.6, 0.9, t, t * 0.97, t * 0.93, 0.85 * (0.4 + 0.6 * thin()), 0, 0, 0); }
      if (target === 3) bits(x, y, z, 4, false, 8); else mark(x, z, R * 0.7, size, 0);
    }
  }
  // sparks in a fan around the direction of flight (wide: half its opening, radians)
  function fan(x, y, z, fx, fz, n, wide, v0, v1, life, hi) {
    const a0 = Math.atan2(fz, fx);
    for (let i = 0; i < n; i++) { const a = a0 + (rnd() + rnd() - 1) * wide, el = 0.05 + 0.55 * rnd() * rnd(), sp = v0 + v1 * rnd(), ce = Math.cos(el) * sp; streaks.spawn(i % 5 ? S_SPARK : S_FRAG, x, y, z, Math.cos(a) * ce, Math.sin(el) * sp + 1, Math.sin(a) * ce, 0, life * (0.5 + 0.9 * rnd()), 1.6, -13, (0.03 + 0.02 * rnd()) * hi, 0.035 + 0.02 * rnd(), 1, 0.93, 0.8, 1.15, 1.25 + 0.3 * rnd(), 0); }
  }
  // the dust a wall gives back towards the shooter
  function plume(x, y, z, R, fx, fz) {
    for (let i = 0; i < 4; i++) { const t = 0.9 + 0.25 * rnd(), s = R * (0.65 + 0.15 * i); sheetD(i & 1 ? SM[1] : BOOK.ex1, x - fx * R * 0.3 * i, y + (rnd() - 0.4) * R * 0.5, z - fz * R * 0.3 * i, -fx * R * (3.4 - 0.6 * i) + (rnd() - 0.5) * R, R * 0.35, -fz * R * (3.4 - 0.6 * i) + (rnd() - 0.5) * R, 0.02 * i, (1.5 + 0.5 * i) * LIFE, s * 0.55, s * 1.5, 2.4, -0.2, STONE, t * 1.1, 0.92); }
  }

  // A solid shot or a tank shell: on armour a flat fan of sparks thrown on past the target and hardly any fire, on a wall dust
  // and blocks towards the shooter, on earth a long low splash of soil in the direction of the shot.
  function ap(x, y, z, size, target, fx, fz, surf) {
    const R = Math.pow(size, 0.88), sq = Math.sqrt(size), hi = Math.min(2.6, Math.max(1, camDist(x, y, z) / 32)), any = fx || fz, fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2)); colours(target === 2);
    addShake(x, y, z, 0.13 * size); flashes(x, y + 0.2, z, R * 0.8, sq, size, fk, target === 3 ? 1.1 : 0.8);
    sheet(EX[(rnd() * 2) | 0], x, y + R * 0.2, z, fx * R, R * 0.4, fz * R, 0, 0.42, R * 0.8, R * 1.05, 2, 0.5, 0.2, 0.19, 0.17, 0.6, 0.93, 1.5, 1.1);
    if (target === 3) {
      c.flare(x, y, z, R * 2.2, 1, 0.86, 0.6, 2.2 * fk, 0.09, 0); fan(x, y, z, fx, fz, cnt(34), any ? 0.6 : 3.2, 17, 17, 0.5, hi); fan(x, y, z, -fx, -fz, cnt(8), any ? 0.9 : 3.2, 6, 8, 0.4, hi); bits(x, y, z, 4, false, 9);
      for (let i = 0; i < 3; i++) { const t = 0.3 + 0.12 * rnd(); sheet(SM[i & 1], x + fx * R * 0.4 * i, y + R * 0.2, z + fz * R * 0.4 * i, fx * R * 1.6 + (rnd() - 0.5) * R, R * 0.8, fz * R * 1.6 + (rnd() - 0.5) * R, 0.05, (2.2 + 0.8 * rnd()) * LIFE, R * 0.65, R * 1.6, 2, 0.7, t, t * 0.98, t * 0.95, 0.75, 0, 0, 0); }
      return;
    }
    if (target === 2) { plume(x, y, z, R, fx, fz); bits(x, y, z, 9, true, 8); mark(x, z, R * 0.7, size, 0); return; }
    const n = 4;
    for (let i = 0; i < n; i++) { const a = any ? Math.atan2(fz, fx) + (rnd() - 0.5) * 1.1 : rnd() * TAU, el = 0.35 + 0.6 * rnd(), h = R * (1.5 + 0.9 * rnd()); spike(x, surf + 0.1, z, Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), 0.02 * rnd(), 0.6 + 0.35 * rnd(), h * 0.3, h, soil, 0.6 + 0.4 * rnd(), 0.85); }
    for (let i = 0; i < 6; i++) { const s = R * (0.75 + 0.07 * i), t = 0.9 + 0.25 * rnd(), soft = i > 2; sheetD(soft ? SM[i & 1] : i === 1 ? BOOK.ex1 : EX[i >> 1], x + fx * R * 0.4 * (i % 3), surf + s * 0.55, z + fz * R * 0.4 * (i % 3), fx * R * (1.2 + 0.7 * (i % 3)) + (rnd() - 0.5) * R, R * 0.9, fz * R * (1.2 + 0.7 * (i % 3)) + (rnd() - 0.5) * R, soft ? 0.08 : 0.015 * i, (soft ? 3.6 : 1.7) * (0.9 + 0.3 * rnd()) * LIFE, s * 0.65, s * 1.4, 2.4, 0.25, pale, t, soft ? 0.75 : 0.95); }
    disc(x, z, R * 0.9); dustRing(x, surf, z, R, 2.6, 0.35, 0.36); mark(x, z, R * 0.75, size, 0); shade(x + fx * R, z + fz * R, R * 0.6, R * 0.8, R * 1.7, 0.05, 2 * LIFE, 0.4);
  }

  // The bunker bomb goes off deep in the ground: a needle of light where it enters, the ground jumps, half a second of nothing,
  // then a dark pillar with a crown of spikes, two and a half times as high as it is wide. No fire.
  function deep(x, z, size, surf) {
    const R = Math.pow(size, 0.88) * 0.82, t0 = 0.45; colours(false); hang[0] += R * R * 6;
    glow(x, surf + 1, z, 2.4, 1, 0.9, 0.7, 12, 0.09, 2, 0, 40); addShake(x, surf, z, 0.5); dustRing(x, surf, z, R, 3.6, 0.45, 0.6); spike(x, surf, z, 0, 1, 0, 0, 0.5, 1, 5, pale, 1, 0.9);
    for (let i = 0; i < 10; i++) { const w = (i + rnd()) / 10 * TAU, q = R * (0.6 + 1.6 * rnd()); sheetD(SM[i & 1], x + Math.cos(w) * q, surf + 0.4, z + Math.sin(w) * q, 0, 1.6, 0, 0.03 + q * 0.02, 1.6 * LIFE, 0.7, 1.9, 1.5, 0, pale, 1, 0.7); }
    glow(x, surf + 1, z, R * 1.6, 1, 0.42, 0.14, 2.2, 0.4, 1.4, t0); c.later(t0, 5, x, surf, z, R, 0);
  }
  function deepRise(x, surf, z, R) {
    colours(false); addShake(x, surf, z, 1.3); const k = 0.55 + 0.45 * thin();
    flash(x, surf + 2, z, 1, 0.5, 0.2, 3, 18, 0.03, 0.25, 160, 0); dustRing(x, surf, z, R, 5, 0.38, 0.85);
    // the pillar, three times as high as wide, with a crown of soil thrown out of its top
    pillar(x, surf - 0.3, z, R * 0.95, R * 3.2, 15, 5 * LIFE, 0.95, 0.4 + 0.6 * k);
    for (let i = 0; i < 3; i++) { const w = i / 3 * TAU, el = 1.05 + 0.4 * rnd(), h = R * (1.9 + 1.0 * rnd()); spike(x + Math.cos(w) * R * 0.45, surf + R * 0.6, z + Math.sin(w) * R * 0.45, Math.cos(w) * Math.cos(el), Math.sin(el), Math.sin(w) * Math.cos(el), 0.05 * rnd(), 0.42 + 0.15 * rnd(), h * 0.24, h, soil, 0.8 + 0.5 * rnd(), 0.5); }
    for (let i = cnt(40); i > 0; i--) { dirCone(58, 86); const sp = (12 + 13 * rnd()), s = 0.1 + 0.16 * rnd(); parts.spawn(P_CLOD, x, surf + 0.4, z, D[0] * sp, D[1] * sp, D[2] * sp, 0, Math.min(3.8, 2 * D[1] * sp / 14 + 0.2), s, s, 0.2, -14, soil[0], soil[1], soil[2], 0.95, 0, 0, 1.4, 0, rnd() * TAU, 0); }
    for (let i = 0; i < 5; i++) chunk(x, surf + 1, z, 10, 19, 0.6, 0.25, 0.7, soil[0], soil[1], soil[2], 4, 0, 0);
    // what falls back runs outwards along the ground, pale, and stays longest
    skirt(x, surf, z, R * 1.9, cnt(14 * k), 0.62 * k, 3.8 * LIFE, 0, 0); c.later(1.5, 6, x, surf, z, R, 0);
    decals.spawn(D_DUST, 1, x, z, R * 1.9, R * 1.9, 0.6, 1e6, rnd() * TAU, dustCol.r * 0.95, dustCol.g * 0.95, dustCol.b * 0.95, 0.24, DRAPE, 0, 0); mark(x, z, R * 1.5, 14, 1.5);
    shade(x, z, R * 3, R * 1.2, R * 2.6, 0.1, 4.5 * LIFE, 0.55);
  }
  function deepFall(x, surf, z, R) {
    const k = 0.55 + 0.45 * thin(); colours(false);
    for (let i = 0; i < 8; i++) { const w = (i + rnd()) / 8 * TAU, t = 0.85 + 0.3 * rnd(); sheetD(SM[i & 1], x + Math.cos(w) * R * 0.7, surf + R * 0.55, z + Math.sin(w) * R * 0.7, Math.cos(w) * R * 2.2, 0.5, Math.sin(w) * R * 2.2, 0.25 * rnd(), (3 + 1 * rnd()) * LIFE, R * 0.6, R * 1.6, 1.3, 0.35, pale, t, 0.5 * k); }
  }

  // autocannon with explosive rounds: a row of small white pops, each with its grey puff
  function small(x, y, z, size, target, surf) {
    const h = Math.min(2.2, Math.max(1, camDist(x, y, z) / 38)), s = 0.55 * size * Math.sqrt(h), t = 0.42 + 0.15 * rnd(); colours(target === 2);
    glow(x, y + 0.2, z, 0.75 * h * size, 1, 0.9, 0.68, 9, 0.07, 2.2, 0, 34); flash(x, y + 0.4, z, 1, 0.75, 0.45, 0.9, 5, 0.01, 0.06, 8, 0); sparks(x, y, z, cnt(target === 3 ? 5 : 2), 9, 0, 1, S_SPARK, 0.4);
    if (target === 3) sheet(SM[0], x, y + s * 0.5, z, 0, 1.4, 0, 0.02, 0.8 + 0.4 * rnd(), s * 0.5, s * 1.2, 2, 0.8, t, t, t * 0.98, 0.7, 0, 0, 0); else sheetD(BOOK.ex1, x, y + s * 0.5, z, 0, 1.6, 0, 0, 0.9 + 0.4 * rnd(), s * 0.7, s * 1.35, 2.2, 0.3, pale, 1, 0.9);
  }

  // Fire and ammunition: the library's ball, and what is only true of them. Called after it
  function burning(x, y, z, size, look, surf, wet) {
    const R = Math.pow(size, 0.88), sq = Math.sqrt(size);
    shade(x, z, R * 2.2, R * 1.1, R * 2.4, 0.12, (3.4 + 0.7 * sq) * LIFE, 0.5);
    if (wet || look !== 6) return;
    decals.spawn(D_GLOW, false, x, z, R * 2.6, R * 2.6, 0, 0.3, 0, 1, 0.42, 0.12, 0.5, DRAPE, 1.8, 0);
    if (size >= 3) c.later(0.28, 10, x, surf, z, R, size >= 6 ? 8 : 4);
  }
  // burning grains thrown out of a store, falling slowly
  function glitter(x, y, z, n, v) { for (let i = 0; i < n; i++) { dirHemi(-0.1); const sp = v * (0.4 + 0.8 * rnd()); parts.spawn(P_TWINKLE, x, y, z, D[0] * sp, D[1] * sp + 2, D[2] * sp, 0.1 + 0.3 * rnd(), 1.2 + 1.6 * rnd(), 0.26, 0.14, 1.5, -4.2, 1, 0.8, 0.5, 0, 0, 0, 0, 5, 0, 0); } }

  // The fall of a building. F: half its side, q: which wave. Dust starts at the foot, runs out as a low lumpy wall about three
  // half-sides beyond it, and when the roof is down the whole cloud swells upwards and thins.
  function stage(what, x, y, z, F, q) {
    if (what === 10) {      // the store throws its goods about: a fan of sparks upwards, then whole crates and tubes in front of the ball
      const hi = Math.min(2.4, Math.max(1, camDist(x, y, z) / 34));
      for (let i = cnt(34); i > 0; i--) { const a = rnd() * TAU, el = 0.75 + 0.75 * rnd(), sp = (22 + 14 * rnd()) * (0.75 + 0.05 * F), h = Math.cos(el) * sp; streaks.spawn(i % 4 ? S_SPARK : S_FRAG, x, y + F, z, Math.cos(a) * h, Math.sin(el) * sp, Math.sin(a) * h, 0.12 * rnd(), 0.45 + 0.4 * rnd(), 1.7, -9, 0.04 * hi, 0.06, 1, 0.86, 0.6, 1.5, 1.35, 0); }
      glitter(x, y + F * 1.6, z, cnt(14), 6 + F); c.cargo(x, y + F * 0.8, z, q, 11 + F); return;
    }
    if (what === 9) { const g = groundAt(x, z); he(x, y, z, F, q, false, 0, 0, 0, g < waterY, g, true); return; }
    const surf = groundAt(x, z), k = thin(), a = 0.62 + 0.38 * k; if (surf < waterY) return; colours(true);
    if (what === 11) {      // F: size, q 1: something burns there. A flash at the foot of a wall and a tongue of fire, over in half a second: nothing that hides the house
      const fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2)), sq = Math.sqrt(F); flashes(x, surf + F * 0.4, z, F * 0.8, sq, F, fk, 0.7); addShake(x, y, z, 0.1 * Math.pow(F, 1.15));
      sheet(EX[(rnd() * 2) | 0], x, surf + F * 0.5, z, 0, F * 0.5, 0, 0, q ? 0.62 : 0.45, F * 0.95, F * 1.2, 1.6, 0.6, 0.12, 0.11, 0.1, 0.6, 1, 0.8, 1.3); sparks(x, surf + 0.4, z, cnt(8 + 3 * F), 11, 0.05, F, S_SPARK, 0.5);
      for (let i = cnt(3); i > 0; i--) spike(x, surf, z, (rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9, 0, 0.5 + 0.2 * rnd(), 0.5, 1.6 + 1.2 * rnd(), pale, 0.95, 0.7); return;
    }
    if (what === 12) {      // F: which wave, 0 to 3; q: half the sides w, d, heading h, height H. Out of the foot of the four walls, low, away from the house; the last one is a thin veil
      const S = Math.sin(q.h), K = Math.cos(q.h), big = Math.max(q.w, q.d), o = rnd(), last = F === 3, e = Math.min(4.2, Math.max(2.1, q.H * 0.52)) * (0.85 + 0.2 * F), n = Math.max(7, cnt((last ? 8 : 11 + 0.9 * big) * (0.5 + 0.5 * k))); hang[0] += big * big * 0.15;
      for (let i = 0; i < n; i++) {
        const v = ((i + 0.8 * rnd()) / n + o) % 1 * 2 * (q.w + q.d) * 2, W = 2 * q.w, D = 2 * q.d, [lx, lz, nx, nz] = v < W ? [v - q.w, q.d, 0, 1] : v < W + D ? [q.w, v - W - q.d, 1, 0] : v < 2 * W + D ? [v - W - D - q.w, -q.d, 0, -1] : [-q.w, v - 2 * W - D - q.d, -1, 0], t = (rnd() - 0.5) * 1.1, ox = nx + nz * t, oz = nz - nx * t;
        const X = x + lx * K + lz * S, Z = z - lx * S + lz * K, sp = (2.4 + 0.75 * big) * (0.7 + 0.6 * rnd()) * (last ? 0.7 : 1), s = e * (0.75 + 0.5 * rnd()), T = i % 3 === 2 ? 0.84 : 1.05, g = groundAt(X, Z);
        sheetD(i % 4 === 1 ? BOOK.ex1 : SM[i & 1], X, g + s * 0.3, Z, (ox * K + oz * S) * sp, 0.15, (oz * K - ox * S) * sp, 0.2 * rnd() - 0.08, (3 + 1.7 * rnd()) * LIFE, s * 0.45, s * 1.3, 1.35, 0.14, pale, T, (last ? 0.42 : 0.72) * a);
      }
      if (F === 0) { dustRing(x, surf, z, big, 2.2, 0.22, 0.9); addShake(x, y, z, 0.45); }
      if (last) {
        for (let i = 0; i < 3; i++) { const w = rnd() * TAU, s = big * (0.8 + 0.3 * rnd()); sheetD(SM[i & 1], x + Math.cos(w) * big * 0.5, surf + s * 0.35, z + Math.sin(w) * big * 0.5, Math.cos(w) * 0.5, 0.5, Math.sin(w) * 0.5, 0.3 * i, (3.2 + rnd()) * LIFE, s, s * 1.8, 0.7, 0.35, pale, 1.02, 0.17 * a); }
        decals.spawn(D_DUST, 1, x, z, big * 2.3, big * 2.3, 0.6, 1e6, rnd() * TAU, dustCol.r * 0.95, dustCol.g * 0.95, dustCol.b * 0.95, 0.28, DRAPE, 0, 0);
      }
      return;
    }
    // sunlit dust is warm, its hollows are bluish
    const warm = (i) => { const s = i % 3 === 2 ? 0.82 : 1.06; pale[0] = (0.5 * STONE[0] + 0.5 * dustCol.r * 1.45) * s * 1.05; pale[1] = (0.5 * STONE[1] + 0.5 * dustCol.g * 1.5) * s; pale[2] = (0.5 * STONE[2] + 0.5 * dustCol.b * 1.6) * s * (i % 3 === 2 ? 1.12 : 0.97); };
    if (what === 2 || what === 3) {
      const last = what === 3, n = Math.max(7, cnt((last ? 15 : 9) * (0.45 + 0.55 * k))), o = rnd() * TAU, life = (last ? 4.9 : 3.6) * LIFE, R = F * (last ? 0.52 : 0.4 + 0.05 * q); hang[0] += F * F * 0.5;
      for (let i = 0; i < n; i++) {
        const w = o + (i + 0.7 * rnd()) / n * TAU, e = Math.max(Math.abs(Math.cos(w)), Math.abs(Math.sin(w))), sp = F * (0.72 + 0.56 * rnd()) * (last ? 3.0 : 2.0), s = R * (0.8 + 0.45 * rnd()); warm(i);
        sheetD(i % 4 === 1 ? BOOK.ex1 : SM[i & 1], x + Math.cos(w) * F * 0.8 / e, surf + s * 0.42, z + Math.sin(w) * F * 0.8 / e, Math.cos(w) * sp, 0.5, Math.sin(w) * sp, 0.18 * rnd(), life * (0.75 + 0.5 * rnd()), s * 0.55, s * 1.6, 1.25, 0.28, pale, 1, 0.9 * a);
      }
      dustRing(x, surf, z, F, last ? 2.8 : 2.2, last ? 0.32 : 0.2, last ? 1.1 : 0.7);
      if (last) {
        bits(x, surf + 1.4, z, 18, true, 11); addShake(x, y, z, 0.6); c.later(1.0, 4, x, y, z, F, 0); c.later(2.2, 4, x, y, z, F, 1);
        decals.spawn(D_DUST, 1, x, z, F * 2.3, F * 2.3, 1.4, 1e6, rnd() * TAU, dustCol.r * 0.95, dustCol.g * 0.95, dustCol.b * 0.95, 0.28, DRAPE, 0, 0); shade(x, z, F * 0.6, F * 1.2, F * 2.5, 0.1, 5 * LIFE, 0.4);
      }
    } else if (what === 4) for (let i = 0; i < 4; i++) { warm(i); const w = rnd() * TAU, s = F * (0.62 + 0.2 * rnd()); sheetD(SM[i & 1], x + Math.cos(w) * F * 0.55, surf + F * (0.35 + 0.25 * q), z + Math.sin(w) * F * 0.55, Math.cos(w) * F * 0.25, F * (0.55 + 0.2 * rnd()), Math.sin(w) * F * 0.25, 0.3 * i, (4 + 1.2 * rnd()) * LIFE, s, s * 2, 0.7, 0.45, pale, 1.02, 0.36 * a); }
    else if (what === 5) deepRise(x, surf, z, F);
    else if (what === 6) deepFall(x, surf, z, F);
  }

  // A tunnel shaft is blown in: a muffled glow, dust punched straight up out of the hole, then the ground sinks and draws the
  // dust in; the tunnel breathes out twice further along.
  function shaft(x, y, z) {
    const surf = groundAt(x, z); if (surf < waterY) return; colours(false); addShake(x, surf, z, 0.45);
    glow(x, surf + 0.5, z, 2.2, 1, 0.6, 0.26, 4, 0.16, 2, 0, 12); flash(x, surf + 1, z, 1, 0.6, 0.28, 2, 12, 0.02, 0.14, 60, 0);
    for (let i = 0; i < 6; i++) spike(x + (rnd() - 0.5) * 0.8, surf, z + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.35, 1, (rnd() - 0.5) * 0.35, 0.03 * i, 0.9 + 0.4 * rnd(), 1.1 + 0.4 * rnd(), 5 + 3.5 * rnd(), i & 1 ? pale : soil, 1.1, 0.95);
    for (let i = 0; i < 6; i++) sheetD(i & 1 ? BOOK.ex1 : SM[0], x, surf + 0.8, z, (rnd() - 0.5) * 1.2, 4 + 2.6 * i, (rnd() - 0.5) * 1.2, 0.05 * i, (2.6 + 0.3 * i) * LIFE, 0.8 + 0.12 * i, 1.7 + 0.3 * i, 1.8, -0.3, pale, 0.9 + 0.2 * rnd(), 0.92);
    for (let i = 0; i < 10; i++) { const w = i / 10 * TAU; sheetD(SM[i & 1], x + Math.cos(w) * 4.6, surf + 0.6, z + Math.sin(w) * 4.6, -Math.cos(w) * 3.4, 0.4, -Math.sin(w) * 3.4, 0.55 + 0.1 * rnd(), 2.4 * LIFE, 0.8, 1.8, 1.1, 0.2, pale, 1, 0.75); }
    bits(x, surf + 0.6, z, 8, true, 8); dustRing(x, surf, z, 1.4, 4, 0.45, 0.5); mark(x, z, 2.4, 1, 1.5);
    const a = rnd() * TAU; for (let i = 1; i < 3; i++) { const q = 5 * i, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, g = groundAt(X, Z); if (g < waterY) break; for (let j = 0; j < 2; j++) sheetD(SM[j], X, g + 0.4, Z, 0, 2.6 - 0.6 * i, 0, 0.35 + 0.35 * i + 0.1 * j, 2 * LIFE, 0.6, 1.7, 1.5, 0.3, pale, 1, 0.6); }
  }
  // the jet of flame out of a turret ring while the charges burn off, seconds before the hull goes: call it every frame or so
  function torch(x, y, z, size) {
    for (let i = 0; i < 2; i++) jet(FL[(rnd() * 2) | 0], x + (rnd() - 0.5) * 0.3, y, z + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.22, 1, (rnd() - 0.5) * 0.22, 0, 0.34 + 0.12 * rnd(), size * 0.62, size * 0.95, 3.4 + 1.4 * rnd(), 1.02, 0.2, 1.15);
    glow(x, y + size * 1.4, z, size * 2.4, 1, 0.56, 0.2, 0.9, 0.16, 1.4, 0); sparks(x, y + size, z, cnt(2.2), 9, 0.5, 1, S_SPARK, 0.7); flashKeep(x, y + size * 1.6, z, 1, 0.56, 0.22, 2.4, 9 + size * 5, 0.2, 60 * size);
    if (rnd() < 0.55) { const t = 0.035 + 0.02 * rnd(); sheet(SM[(rnd() * 2) | 0], x, y + size * 3.6, z, (rnd() - 0.5), 5, (rnd() - 0.5), 0, (3.4 + rnd()) * LIFE, size * 0.6, size * 1.8, 1.1, 2.2, t, t, t, 0.8, 0, 0, 0); }
  }

  // Several bombs in a row within a second: a row of equal balls looks like a toy. Every third leads, larger and with fire and a pillar;
  // the others come a moment out of step and are nearly all earth. Between neighbours soft dust joins them into one wall.
  const stick = []; let turn = 0;
  function salvo(x, y, z, size, target, fx, fz, wet, surf) {
    const now = c.uTime.value; for (let i = stick.length - 1; i >= 0; i--) if (now - stick[i][2] > 1.3 || now < stick[i][2]) stick.splice(i, 1);
    let n = 0, near = null, best = 24 * 24; for (const q of stick) { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d < 34 * 34) n++; if (d < best) { best = d; near = q; } }
    stick.push([x, z, now]); if (stick.length > 24) stick.shift();
    if (!n) { turn = 0; he(x, y, z, size, target, false, 0, fx, fz, wet, surf); return; }
    turn++;
    if (turn % 3 === 0) he(x, y, z, size * (1.18 + 0.2 * rnd()), target, false, 0, fx, fz, wet, surf);
    else c.later(0.03 + 0.2 * rnd(), 9, x, y, z, size * (0.72 + 0.4 * rnd()), target);
    if (near) {
      const R = Math.pow(size, 0.88), k = thin(), L = Math.sqrt(best) || 1; colours(false);
      for (let i = 0; i < 3; i++) { const u = (i + 0.5 * rnd() + 0.25) / 3, w = rnd() * TAU, X = x + (near[0] - x) * u, Z = z + (near[1] - z) * u; if (groundAt(X, Z) < waterY) continue;
        sheetD(SM[i & 1], X + (rnd() - 0.5) * R, groundAt(X, Z) + R * 0.6, Z + (rnd() - 0.5) * R, Math.cos(w) * R * 0.5, R * (0.5 + 0.5 * rnd()), Math.sin(w) * R * 0.5, 0.2 + 0.25 * rnd(), (3.4 + 1 * rnd()) * LIFE, R * 0.7, Math.max(R * 1.5, Math.min(L * 0.45, R * 2)), 1.5, 0.35, pale, 0.9 + 0.2 * rnd(), 0.5 * (0.4 + 0.6 * k)); }
    }
  }

  // does what the look asks for; false: the library's own explosion is wanted
  function strike(x, y, z, size, target, look, fx, fz, surf, wet) {
    if (look === 10) { small(x, y, z, size, target, surf); return true; }
    if (look === 2) { heat(x, y, z, size, target, fx, fz); return true; }
    if (wet) return false;
    if (look === 3) { ap(x, y, z, size, target, fx, fz, surf); return true; }
    if (look === 5) { deep(x, z, size, surf); return true; }
    if (look === 1 && size >= 4) { salvo(x, y, z, size, target === 3 ? 1 : target, fx, fz, wet, surf); return true; }
    if (look === 1 || look >= 7) {
      he(x, y, z, size, target === 3 ? 1 : target, look === 9, look === 7 ? 0.8 : look === 8 ? 1 : 0, fx, fz, wet, surf);
      if (target === 3) bits(x, y, z, 5, false, 9);
      if (size >= 8) { c.halo(x, surf + 1, z, size * 0.6, size * 4.2, 1, 0.95, 0.88, 0.16, 0.34, 0.12, 0); addShake(x, y, z, 0.3); }      // the pressure front, a breath of light
      return true;
    }
    return false;
  }
  return { strike, burning, glitter, stage, shaft, torch, shade };
}
