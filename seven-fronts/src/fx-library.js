// Seven Fronts — combat FX built on the library sequences (fx-books.js): simulated fire, explosions and smoke.
// Few, large, well-made sprites instead of many small round ones: an explosion is two or three sequences from different
// books, mirrored and turned at random, over dust and dirt taken from the same smoke in the colour of the soil.
import { P_TWINKLE, P_BOOK, P_CLOD, P_MIST } from './fx-particles.js';
import { S_SPARK, S_TRACER, S_FRAG } from './fx-streaks.js';
import { D_SHOCK, D_GLOW } from './fx-decals.js';
import { makeTankFx } from './fx-tanks.js';
import { makeBlasts, LOOK, BURNS } from './fx-blasts.js';
import { makeVeil } from './fx-veil.js';

const TAU = Math.PI * 2, DRAPE = -1e5;

export function makeLibraryFx(c) {
  const { BOOK, tier, parts, streaks, decals, rnd, cnt, glow, flash, flashKeep, addShake, sparks, chunk, splash, groundAt, waterY, dustCol, dirtCol, trailKindIdx, D, dirHemi, dirCone, dirSphere, mark, bits } = c;
  const LIFE = tier.life;
  const EX = [BOOK.ex0, BOOK.ex2, BOOK.ex1], SM = [BOOK.sm0, BOOK.sm1], FL = [BOOK.fl0, BOOK.fl1];
  // how much smoke is already hanging over the field (area of recent large sprites): the more there is the thinner the
  // next cloud, so that a salvo never walls off the base
  const hang = new Float64Array(1);
  const thin = () => 1 / (1 + hang[0] / 260);
  const veil = makeVeil(c, (x, y, z, vx, vy, vz, delay, life, s0, s1, rise, r, g, b, a, top, H) => parts.spawn(P_BOOK + (rnd() < 0.65 ? BOOK.sm0 : BOOK.sm1), x, y, z, vx, vy, vz, delay, life, s0 * 1.45, s1 * 1.65, 1.1, rise * 1.1, r, g, b, a, 0, top, 0, H, lean(), (rnd() - 0.5) * 0.12));
  let whole = false;      // the fall of a building keeps its own measure

  // smoke and dust are lit from above in the source pictures: they lean by a third of a turn at most
  const lean = () => (rnd() - 0.5) * 1.3;
  // heat < 0: dust (drawn under everything else, darkened on wet ground)
  function sheet(book, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise, r, g, b, a, heat, cool, gain) {
    // (the smoke fills about the middle half of its cells: sizes are given for what is seen)
    if (book === BOOK.sm0 || book === BOOK.sm1) { s0 *= 1.45; s1 *= 1.65; }
    // what stays longer than a moment shares one thin veil over the place (fx-veil.js): thick while it is fresh, for some .6 s, then only what is left for it.
    // Where much hangs already the fresh cloud is thinner too, so that a salvo never keeps its launcher hidden
    if (heat <= 0 && life > 1.2 && a > 0.05) { const q = veil.share(x, y, z, Math.max(groundAt(x, z), waterY), s1, a); if (!whole) { a *= 0.6 + 0.4 * Math.min(1, q / Math.min(a, 0.3)); cool = Math.max(0, 1 - q / a); } }
    parts.spawn(P_BOOK + book, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, rise * drag, r, g, b, a, heat, cool, 0, gain, lean(), (rnd() - 0.5) * 0.12);
  }
  // picture whose up axis points along (dx, dy, dz), foot at (x, y, z); size = half width, stretch = height / width
  function jet(book, x, y, z, dx, dy, dz, delay, life, s0, s1, stretch, heat, cool, gain) {
    parts.spawn(P_BOOK + book, x, y, z, dx, dy, dz, delay, life, s0, s1, 12, 0, 0.05, 0.045, 0.04, 0, heat, cool, stretch, gain, 0, 0);
  }

  function dirtSpray(x, surf, z, R, n, a) {
    for (let i = 0; i < n; i++) {
      const h = R * (0.55 + 0.3 * rnd()), up = 3.2 * Math.sqrt(R) * (1 + 0.5 * rnd()), sh = 1 + 0.8 * rnd();
      parts.spawn(P_BOOK + BOOK.dt0, x + (rnd() - 0.5) * R * 0.5, surf + h * 0.5, z + (rnd() - 0.5) * R * 0.5, (rnd() - 0.5) * 2, up, (rnd() - 0.5) * 2, 0.02 + 0.03 * i, 0.55 + 0.22 * Math.sqrt(R), h * 0.35, h * 1.5, 0.6, -11,
        dirtCol.r * sh, dirtCol.g * sh, dirtCol.b * sh, a, -1, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 1.5);
    }
    const m = cnt(3 + 4 * R);
    for (let i = 0; i < m; i++) {
      dirCone(35, 82); const sp = (3 + 6.5 * rnd()) * Math.sqrt(R), s = 0.03 + 0.045 * rnd();
      parts.spawn(P_CLOD, x, surf + 0.1, z, D[0] * sp, D[1] * sp, D[2] * sp, 0, Math.min(2.4, 2 * D[1] * sp / 14 + 0.2), s, s * 1.1, 0.3, -14, dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1.2, 0, rnd() * TAU, 0);
    }
  }
  // dust pushed outwards along the ground
  function skirt(x, surf, z, R, n, a, life, dx, dz) {
    const o = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const w = o + (i + rnd() * 0.7) / n * TAU, sp = R * (1.5 + 1.2 * rnd()), t = 0.9 + 0.2 * rnd();
      sheet(rnd() < 0.5 ? BOOK.sm1 : BOOK.sm0, x + Math.cos(w) * R * 0.35, surf + R * 0.3, z + Math.sin(w) * R * 0.35, Math.cos(w) * sp + dx, 0.3, Math.sin(w) * sp + dz, 0.02, life * (0.8 + 0.5 * rnd()), R * 0.35, R * (0.95 + 0.5 * rnd()), 2.2, 0.12,
        dustCol.r * t * 1.1, dustCol.g * t * 1.12, dustCol.b * t * 1.18, a, -1, 0, 0);
    }
  }

  // a ring of dust racing outwards along the ground: a broken front with low rolling smoke behind it
  function dustRing(x, surf, z, R, reach, a, life) {
    decals.spawn(D_SHOCK, false, x, z, R * 0.8, R * reach, 0, life, rnd() * TAU, dustCol.r * 1.08, dustCol.g * 1.08, dustCol.b * 1.08, a, DRAPE, 0, 0.6);
  }
  const blasts = makeBlasts({ ...c, sheet, jet, skirt, dustRing, thin, hang });
  // target: 0 not told, 1 earth, 2 concrete, 3 metal; look: which weapon it was (LOOK in fx-blasts.js), 0 not told; fx, fz: the way it flew
  function explode(x, y, z, size, code, target, look = 0, fx = 0, fz = 0) {
    const air = code === 1, big = !air && (code === 2 || size >= 11);
    const g = groundAt(x, z), wet = g < waterY, surf = wet ? waterY : g;
    if (!air && y < surf + 0.05) y = surf + 0.05;
    const ground = !air && y - surf < 1.3 + size * 0.3;
    if (look && !air && !BURNS[look] && blasts.strike(x, y, z, size, target, look, fx, fz, surf, wet)) return;
    if (size < 0.8) { hit(x, y, z, size, ground, surf, wet); return; }
    const R = 1.0 * Math.pow(size, 0.88), sq = Math.sqrt(size), k = thin(), fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2));
    hang[0] += R * R * 2.8;
    // what flies: a hit well above the ground met something solid; metal throws sparks and plates, concrete pale dust and blocks
    const solid = target > 1 || (!air && !target && size < 5 && y - surf > 0.75), stone = target === 2;
    // a shell bursting on soil is a flash and a fountain of earth; fuel and ammunition make the rolling fireball
    const fuel = size >= 3 || air || BURNS[look] === 1, H = R * (fuel ? 1.95 : 1.35), cy = ground ? surf + H * 0.5 : y;
    const dur = (fuel ? 1.45 + 0.42 * sq : 0.95 + 0.2 * sq);

    // the core: white for a blink, then a small yellow heart that the fire takes over
    glow(x, cy, z, R * 2.6 / (1 + R * 0.05), 1, 0.74, 0.4, 8.6 * fk, 0.08 + 0.005 * size, 2.2, 0, 40);
    glow(x, cy - H * 0.12, z, R * 0.85 / (1 + R * 0.04), 1, 0.72, 0.36, 5 * fk, 0.2 + 0.03 * sq, 1.5, 0.02, 14);
    flash(x, cy + R * 0.5, z, 1, 0.62, 0.3, (2.2 * sq + 1) * fk, 5 + R * 3.2, 0.02, 0.13 + 0.03 * sq, 12 * R * R * fk / (1 + size * 0.05), 0);      // (its light stays near: a pale ground hides road, hulls and side colours)
    if (fuel) flash(x, cy + R * 0.7, z, 1, 0.42, 0.13, 1.35 * sq * fk, 5 + R * 3.4, 0.08, 0.35 * dur, 3.6 * R * R, 0.05);
    addShake(x, y, z, 0.1 * Math.pow(size, 1.15) * (air ? 0.5 : 1));

    const first = (rnd() * 3) | 0, dark = air ? 0.2 : 0.07;
    // the burst itself
    sheet(EX[first], x, cy, z, 0, ground ? R * 0.9 : 0, 0, 0, dur * (0.9 + 0.2 * rnd()), H * 0.92, H * 1.08, 1.4, ground ? 0.9 + 0.12 * R : 0.3,
      dark, dark * 0.95, dark * 0.9, (fuel ? 0.92 : 0.6) * (0.55 + 0.45 * k), fuel ? 0.86 : 0.84, fuel ? 0.1 : 0.9, 1);
    // a second and third lobe from other books, off centre and a moment later
    const lobes = size < 1.6 ? 0 : hang[0] > 520 ? 1 : fuel ? (size >= 6 ? 3 : 2) : 1;
    for (let i = 0; i < lobes; i++) {
      const w = rnd() * TAU, o = H * (0.17 + 0.17 * rnd()), h = H * (0.5 + 0.25 * rnd()), tint = dark * (0.9 + 0.7 * rnd());
      sheet(EX[(first + 1 + i) % 3], x + Math.cos(w) * o, cy + (ground ? h * 0.1 * i : (rnd() - 0.5) * o), z + Math.sin(w) * o, Math.cos(w) * R * 0.6, ground ? R * 0.5 : 0, Math.sin(w) * R * 0.6, 0.04 + 0.1 * rnd() + 0.07 * i, dur * (0.75 + 0.3 * rnd()), h * 0.9, h * 1.1, 1.6, ground ? 0.8 : 0.2,
        tint, tint * 0.95, tint * 0.9, (fuel ? 0.88 : 0.5) * (0.5 + 0.5 * k), fuel ? 0.82 : 0.76, fuel ? 0.12 : 1.2, 1);
    }
    // a vehicle or a store going up: the black cloud stands behind the fire from the start, so that the fire looks bright by day
    if (fuel && !air && size < 11 && k > 0.62) for (let i = 0; i < 2; i++) sheet(SM[i], x + (rnd() - 0.5) * R * 0.7, cy + R * (0.7 + 0.5 * i), z - R * 0.5, (rnd() - 0.5) * R * 0.4, R * 0.95, 0, 0.1 + 0.12 * i, (2.6 + 0.8 * rnd()) * LIFE, R * 0.8, R * (1.7 + 0.35 * rnd()), 1.1, 1.0, 0.035, 0.033, 0.03, 0.85 * (0.6 + 0.4 * k), 0, 0, 0);
    // smoke that stays behind, thin and grey
    const ns = Math.max(fuel ? 2 : 1, cnt((fuel ? 2.4 + 0.3 * size : 1.2) * k));
    for (let i = 0; i < ns; i++) {
      const w = rnd() * TAU, o = R * 0.6 * rnd(), t = air ? 0.3 : (fuel ? 0.055 : 0.1) + 0.08 * rnd();
      sheet(SM[(rnd() * 2) | 0], x + Math.cos(w) * o, cy + R * 0.4 * rnd(), z + Math.sin(w) * o, 0, R * 0.5, 0, dur * (0.3 + 0.25 * rnd()), (2.6 + 1.2 * rnd() + 0.3 * sq) * LIFE, R * 0.9, R * (fuel ? 1.75 : 1.6) * (1 + 0.35 * rnd()), 0.9, 0.8 + 0.7 * rnd(),
        t, t * 0.97, t * 0.94, 0.95 * k, 0, 0, 0);
    }
    sparks(x, cy, z, Math.min(44, cnt((5 + 3.4 * size) * (solid && !stone ? 1.8 : 1))), (14 + 5 * rnd()) * Math.pow(size, 0.34), ground ? 0.05 : -1, size, S_SPARK, 0.7);

    if (ground && wet) { splash(x, surf, z, R * 1.5); splashSmoke(x, surf, z, R * 1.5); }
    else if (ground) {
      // earth: a burst of soil-coloured smoke, clods, a low skirt of dust
      const e = solid ? 0.8 : fuel ? 0.85 : 1.25, t = 0.75 + 0.3 * rnd();
      sheet(BOOK.ex1, x, surf + R * e * 0.55, z, 0, 1.6 * R, 0, 0, (1.3 + 0.35 * sq) * LIFE, R * e * 1.25, R * e * 1.5, 2, 0.3, dustCol.r * t * (stone ? 1.15 : 0.8), dustCol.g * t * (stone ? 1.2 : 0.78), dustCol.b * t * (stone ? 1.35 : 0.75), 0.75 * (0.5 + 0.5 * k), -1, 0, 0);
      if (solid) bits(x, cy, z, stone ? 5 + size : 3 + size * 0.6, stone, 6 + 1.6 * sq); else dirtSpray(x, surf, z, R, size < 1.6 ? 1 : 2, 0.9);
      skirt(x, surf, z, R, Math.max(2, cnt((3 + 0.5 * size) * k)), 0.7 * k, (1.3 + 0.3 * sq) * LIFE, 0, 0);
      mark(x, z, R, size, !solid && !BURNS[look] && size >= 2.2 ? 0.75 + 0.03 * size : 0);
      if (fuel) blasts.burning(x, y, z, size, look, surf, wet);
      if (size >= 2 && !wet) decals.spawn(D_GLOW, false, x, z, R * 1.5, R * 1.1, 0, 1.7 + 0.12 * size, 0, 1, 0.2, 0.04, 0.55 * fk, DRAPE, 1.6, 0);      // the ground stays hot for a moment
      if (size >= 1.5) dustRing(x, surf, z, R, 3.0, 0.3, 0.36 + 0.035 * size);
      decals.spawn(D_GLOW, false, x, z, R * 2.1, R * 2.1, 0, 0.3, 0, 1, 0.45, 0.14, 0.6 * fk, DRAPE, 2.4, 0);
    }
    if (size >= 2.5) {
      const n = Math.min(6, cnt(0.8 + size * 0.45));
      for (let i = 0; i < n; i++) chunk(x, cy + 0.2, z, 5 + 2 * sq, 8 + 4.5 * sq, ground ? 0.3 : -0.4, 0.1, 0.16 + 0.03 * size, 0.05, 0.045, 0.04, 2.6 + rnd() * 2, 1.0, (size >= 6 ? trailKindIdx.debris2 : trailKindIdx.debris) + 1);
    }
    if (!big) return;
    // a bunker or a large store going up: the fire climbs, the smoke stands over it for a while
    flash(x, y + R * 1.2, z, 1, 0.66, 0.34, 5 * fk, 12 + R * 4, 0.03, 0.3, 10 * R * R * fk, 0);
    for (let i = 0; i < 3; i++) {
      const h = H * (0.78 - 0.1 * i), t = 0.055 + 0.03 * rnd();
      sheet(EX[(first + i) % 3], x + (rnd() - 0.5) * R * 0.7, surf + H * (0.8 + 0.42 * i), z + (rnd() - 0.5) * R * 0.7, 0, R * 1.2, 0, 0.12 + 0.16 * i, dur * (1.1 + 0.2 * rnd()), h * 0.9, h * 1.15, 1, 1.6 + 0.2 * R, t, t * 0.95, t * 0.9, 0.9 * (0.5 + 0.5 * k), 0.82, 0.1, 1);
    }
    const nl = cnt(6 * k);
    for (let i = 0; i < nl; i++) {
      const t = 0.09 + 0.08 * rnd();
      sheet(SM[i & 1], x + (rnd() - 0.5) * R, surf + R * (0.8 + 0.5 * i), z + (rnd() - 0.5) * R, 0, 2, 0, dur * 0.4 + 0.25 * i, (4 + 1.5 * rnd()) * LIFE, R, R * (1.6 + 0.4 * rnd()), 0.8, 1.8 + rnd(), t, t * 0.97, t * 0.94, 0.8 * k, 0, 0, 0);
    }
    if (!wet) skirt(x, surf, z, R * 1.5, cnt(8 * k), 0.4 * k, 2.4 * LIFE, 0, 0);
    sparks(x, y + R * 0.4, z, cnt(26), 30, 0.15, size, S_FRAG, 1.2);
  }

  function hit(x, y, z, size, ground, surf, wet) {
    const s = 0.55 + size * 1.25;
    glow(x, y, z, 0.35 + s * 0.35, 1, 0.82, 0.55, 7, 0.05, 2.5, 0, 30);
    sparks(x, y, z, cnt(2 + size * 4), 8, ground ? 0.1 : -1, size, S_SPARK, 0.5);
    if (ground && wet) { splash(x, surf, z, 0.5 + size); return; }
    puff(x, y, z, s * 0.75, ground, 0.6);
    flash(x, y + 0.3, z, 1, 0.7, 0.4, 0.8, 3 + s * 2, 0.01, 0.05, 6 * size, 0);
  }
  // the fall of a building and other things that come later (fx-blasts.js); 1: something inside goes up
  function stage(what, x, y, z, F, q) {
    if (what === 1) explode(x, y, z, 1.7 + F * 0.16 + rnd(), 0, 2);
    else if (what === 7) explode(x, y, z, F, 0, 3, LOOK.ammo, 0, 0);
    else { whole = true; blasts.stage(what, x, y, z, F, q); whole = false; }
  }

  // one small burst of soil (or grey smoke off a hard surface)
  function puff(x, y, z, r, soil, a) {
    const t = 0.8 + 0.35 * rnd();
    sheet(rnd() < 0.6 ? BOOK.ex1 : BOOK.sm1, x, y + r * 0.45, z, (rnd() - 0.5), 1.2, (rnd() - 0.5), 0, 0.55 + 0.45 * rnd(), r * 0.7, r * 1.35, 2.5, 0.35, soil ? dustCol.r * t : 0.3 * t, soil ? dustCol.g * t : 0.3 * t, soil ? dustCol.b * t : 0.3 * t, a, soil ? -1 : 0, 0, 0);
  }

  function impact(x, y, z, type, h = 1) {
    const hq = Math.sqrt(h);
    if (type === 'metal') {
      glow(x, y, z, 0.42 * h, 1, 0.86, 0.6, 10, 0.06, 2, 0, 20);
      const n = cnt(5);
      if (rnd() < 0.45) { dirHemi(0.25); const v = 34 + 20 * rnd(); streaks.spawn(S_TRACER, x, y, z, D[0] * v, D[1] * v * 0.7 + 6, D[2] * v, 0, 0.2 + 0.12 * rnd(), 0, 0, 0.045 * h, 0.04, 1, 0.5, 0.14, 6, 0, 5 + 5 * rnd()); }      // a round glances off and flies on
      for (let i = 0; i < n; i++) { dirHemi(-0.2); const sp = (4 + 12 * rnd()) * hq; streaks.spawn(S_SPARK, x, y, z, D[0] * sp, D[1] * sp + 1, D[2] * sp, 0, 0.15 + rnd() * 0.3, 1.2, -12, (0.026 + 0.012 * rnd()) * h, 0.03, 1, 0.92, 0.82, 1, 1.15 + 0.3 * rnd(), 0); }
      if (rnd() < 0.4) puff(x, y, z, 0.4 * h, false, 0.34);
      return;
    }
    const gh = groundAt(x, z); if (y < gh + 0.05) y = gh + 0.05;
    puff(x, y, z, (0.55 + 0.35 * rnd()) * hq * 1.25, true, 0.66);
    if (rnd() < 0.7) parts.spawn(P_BOOK + BOOK.dt0, x, y + 0.15, z, 0, 2.6 * hq, 0, 0, 0.42 * hq, 0.18 * h, 0.62 * h, 0.6, -11, dirtCol.r, dirtCol.g, dirtCol.b, 0.8, -1, 0, 0, 0, rnd() * TAU, 0);
  }

  // Scales the simulation uses: 0.55 rifle, 1.1 heavy machine gun, 1.2 missile or rocket off a rail, 2.4 interceptor off
  // its launcher, 2.6 tank gun, 3.4 howitzer
  function muzzle(x, y, z, dx, dy, dz, scale, h = 1, cal) {
    const gh = groundAt(x, z), low = gh >= waterY && y - gh < 5, k = thin();
    if (scale >= 1.15) scale *= Math.pow(h, 0.3);
    if (scale < 1.15) {
      jet(BOOK.mz0, x, y, z, dx, dy, dz, 0, 0.055 + 0.02 * h, (0.17 + 0.23 * scale) * h, (0.21 + 0.27 * scale) * h, 1.9, 1.02, 0, 1.7);
      glow(x + dx * 0.2, y + dy * 0.2, z + dz * 0.2, (0.42 + 0.4 * scale) * h, 1, 0.74, 0.42, 2.8, 0.06 + 0.015 * h, 2, 0);
      if (rnd() < 0.35 * c.load()) sheet(BOOK.sm1, x + dx * 0.5, y + dy * 0.5, z + dz * 0.5, dx * 3, dy * 3 + 0.2, dz * 3, 0.02, 0.6 + 0.4 * rnd(), 0.2 * h, (0.5 + 0.35 * scale) * Math.sqrt(h), 4, 0.5, 0.42, 0.42, 0.43, 0.2, 0, 0, 0);
      flash(x, y + 0.2, z, 1, 0.72, 0.4, 0.9 * h, 4 + 1.5 * h, 0.008, 0.05, 9 * scale * h, 0);
      return;
    }
    const launch = scale < 2.5 * Math.pow(h, 0.3);
    if (launch) {
      // back-blast: the flame and the smoke leave opposite to the missile, dust jumps up under the launcher
      const s = scale * 0.92;
      jet(BOOK.mz0, x, y, z, -dx, -dy - 0.12, -dz, 0, 0.13, 0.3 * s, 0.42 * s, 2.1, 1.05, 1, 1.3);
      glow(x, y, z, 0.8 * s, 1, 0.78, 0.5, 5, 0.1, 2, 0, 20);
      const n = Math.max(2, cnt(3 * k + 1));
      for (let i = 0; i < n; i++) {
        const sp = (4 + 9 * rnd()) * Math.sqrt(s), t = 0.34 + 0.1 * rnd();
        sheet(i & 1 ? BOOK.sm1 : BOOK.sm0, x - dx * 0.4, y - 0.1, z - dz * 0.4, -dx * sp + (rnd() - 0.5) * 2, 0.4, -dz * sp + (rnd() - 0.5) * 2, 0.02 + 0.05 * i, (1.2 + 0.9 * rnd()) * LIFE, 0.35 * s, (0.95 + 0.5 * rnd()) * s, 3, 0.5, t, t, t * 1.01, 0.45 * k, 0, 0, 0);
      }
      if (low) skirt(x - dx * s, gh, z - dz * s, 0.8 * s, cnt(3 * k), 0.35 * k, 1.3 * LIFE, -dx * 3, -dz * 3);
      flash(x, y + 0.3, z, 1, 0.74, 0.44, 1.8, 5 + 3 * scale, 0.02, 0.12, 9 * scale * scale, 0);
      return;
    }
    // guns (fx-tanks.js). cal: the calibre against a 120 mm gun; a barrel that points up is a howitzer's
    const s = scale / 2.1 * (cal || 1);
    if (dy > 0.25) tank.howitzer(x, y, z, dx, dy, dz, s, scale, gh, gh < waterY); else tank.gun(x, y, z, dx, dy, dz, s, scale * (cal || 1), low, gh);
    if (gh < waterY && y - waterY < 6) {      // a gun at sea: a brown ball that stays behind the ship, the water under the muzzle pressed flat
      sheet(BOOK.sm0, x + dx * 1.2 * s, y + dy * s + 0.2, z + dz * 1.2 * s, dx * 2.5, 0.5, dz * 2.5, 0.05, 2.4 * LIFE, 0.85 * s, 1.9 * s, 3, 0.35, 0.4, 0.36, 0.31, 0.62 * (0.5 + 0.5 * k), 0, 0, 0);
      decals.spawn(D_SHOCK, false, x + dx * 1.4 * s, z + dz * 1.4 * s, 0.8, 4.2, 0, 0.32, rnd() * TAU, 0.85, 0.9, 0.93, 0.32, waterY + 0.04, 0, 0);
    }
  }

  // ---- shoulder weapons and crews on foot. Each has a sign of its own, so that one learns from above who has fired
  // the launcher: (x, y, z) its mouth, (tx, ty, tz) its rear end, d the way of the shot, h how much the height of the eye enlarges it
  function backblast(x, y, z, tx, ty, tz, dx, dy, dz, kind, h) {
    const s = Math.pow(h, 0.35), g = groundAt(tx, tz), low = g >= waterY, k = thin(), kk = 0.45 + 0.55 * k, bx = -dx, bz = -dz, sx = dz, sz = -dx, by = -0.1 - dy; hang[0] += kind === 'kornet' ? 16 : 7;
    const cloud = (n, r0, r1, v, life, r, gr, b, a, ahead) => { for (let i = 0; i < n; i++) { const f = (i + rnd() * 0.6) / n, w = (rnd() - 0.5) * 1.6, t = 0.92 + 0.16 * rnd(); sheet(i & 1 ? BOOK.sm1 : BOOK.sm0, ahead ? x : tx + bx * f * 1.2, (ahead ? y : ty) + (rnd() - 0.5) * 0.3, ahead ? z : tz + bz * f * 1.2, (ahead ? dx : bx) * v * (0.35 + 0.9 * f) + sx * w, 0.35 + 0.4 * rnd(), (ahead ? dz : bz) * v * (0.35 + 0.9 * f) + sz * w, 0.02 + 0.03 * i, life * (0.8 + 0.4 * rnd()) * LIFE, r0 * s, r1 * (0.8 + 0.4 * rnd()) * s, 3, 0.45, r * t, gr * t, b * t, a * kk, 0, 0, 0); } };
    if (kind === 'rpg' || kind === 'kornet') {
      // a tongue of fire out of the rear, as long as a man is tall and longer, and the ground under it lit
      const R = kind === 'rpg', W = (R ? 1.0 : 0.78) * s, cg = R ? 0.8 : 0.62, cb = R ? 0.5 : 0.28, gain = R ? 2 : 2.3;
      jet(BOOK.mz0, tx, ty, tz, bx, by, bz, 0, R ? 0.12 : 0.17, W, W * 1.45, R ? 2.9 : 4.2, 1.1, 1, gain); jet(BOOK.mz0, tx + bx * 0.5, ty, tz + bz * 0.5, bx, by, bz, 0.02, R ? 0.1 : 0.14, W * 0.7, W * 1.1, 2, 1.02, 2, gain);
      glow(tx + bx * 0.9 * s, ty, tz + bz * 0.9 * s, 1.25 * s, 1, cg, cb, 4.2, 0.16, 2, 0, 20); glow(x + dx * 0.15, y, z + dz * 0.15, 0.5 * s, 1, 0.8, 0.5, 4, 0.08, 2, 0, 20);
      if (low) decals.spawn(D_GLOW, false, tx + bx * 1.6, tz + bz * 1.6, 4.6 * s, 4.6 * s, 0, 0.26, 0, 1, cg * 0.9, cb, 0.62, DRAPE, 2, 0);
      flash(tx + bx, ty + 0.4, tz + bz, 1, cg, cb, 2.2, 11, 0.01, 0.16, 26, 0);
    } else { glow(x, y, z, 0.45 * s, 1, 0.82, 0.56, 3.4, 0.09, 2, 0, 20); flash(x, y + 0.3, z, 1, 0.8, 0.5, 1, 7, 0.01, 0.08, 9, 0); }
    const n = Math.max(2, cnt(3 * k + 1));
    if (kind === 'rpg') { cloud(n + 2, 0.7, 2.1, 10, 2.6, 0.5, 0.52, 0.56, 0.78); cloud(1, 0.3, 0.9, 5, 0.9, 0.62, 0.64, 0.67, 0.6, true); if (low) skirt(tx + bx, g, tz + bz, 1.4 * s, Math.max(2, cnt(3 * k)), 0.42 * kk, 1.5 * LIFE, bx * 3.4, bz * 3.4); }
    else if (kind === 'kornet') {      // the light charge of a tripod launcher throws up the ground: a tan cloud that stays, long and low, and gives the crew away
      cloud(3, 0.6, 1.8, 9, 2.2, 0.56, 0.54, 0.51, 0.62); cloud(1, 0.3, 0.95, 4, 0.8, 0.62, 0.6, 0.56, 0.5, true);
      if (low) for (let i = 0, m = Math.max(4, cnt(7 * k + 1)); i < m; i++) { const f = i / m, v = 2 + 7 * f, w = (rnd() - 0.5) * 2.2, t = 1.1 + 0.18 * rnd(); sheet(i & 1 ? BOOK.sm0 : BOOK.sm1, tx + bx * f * 1.5 + sx * w * 0.5, g + 0.55 * s, tz + bz * f * 1.5 + sz * w * 0.5, bx * v + sx * w, 0.45, bz * v + sz * w, 0.02 + 0.04 * rnd(), (3 + 1.5 * rnd()) * LIFE, 0.9 * s, (1.9 + 1.0 * f + 0.4 * rnd()) * s, 2, 0.25, dustCol.r * t, dustCol.g * t, dustCol.b * t, 0.74 * kk, -1, 0, 0); }
    } else if (kind === 'spike') { cloud(3, 0.45, 1.5, 6, 1.5, 0.74, 0.74, 0.74, 0.68); cloud(1, 0.28, 0.85, 3, 0.7, 0.74, 0.74, 0.74, 0.5, true); if (low) skirt(tx + bx * 0.5, g, tz + bz * 0.5, 1.0 * s, 3, 0.42 * kk, 1.4 * LIFE, bx * 2, bz * 2); }      // soft launch: a white puff, the motor lights outside
    else { jet(BOOK.mz0, tx, ty, tz, bx, by, bz, 0, 0.07, 0.36 * s, 0.55 * s, 1.8, 0.9, 0, 1.3); cloud(n + 1, 0.45, 1.6, 12, 1.5, 0.74, 0.73, 0.7, 0.7); cloud(1, 0.28, 0.85, 5, 0.6, 0.66, 0.65, 0.64, 0.5, true); if (low) skirt(tx + bx * 0.6, g, tz + bz * 0.6, 1.0 * s, 3, 0.42 * kk, 1.3 * LIFE, bx * 2.4, bz * 2.4); }      // a counterweight flies out at the back, hardly any fire
  }
  // the motor of a missile lights some metres in front of the man who fired it
  function ignite(x, y, z, h) { const s = Math.pow(h, 0.35); glow(x, y, z, 0.5 * s, 1, 0.8, 0.5, 3.4, 0.1, 2, 0, 20); sheet(BOOK.sm1, x, y, z, 0, 0.3, 0, 0.02, 0.9 * LIFE, 0.25 * s, 0.7 * s, 3, 0.4, 0.7, 0.69, 0.68, 0.5, 0, 0, 0); }
  // a mortar on its base plate: a small flame straight out of the tube, a white column as high as two men, a ring of dust on the ground
  function mortar(x, y, z, dx, dz, h) {
    const s = Math.pow(h, 0.35), g = groundAt(x, z), k = thin(), kk = 0.45 + 0.55 * k; hang[0] += 6;
    jet(BOOK.mz0, x, y, z, dx * 0.2, 0.96, dz * 0.2, 0, 0.09, 0.42 * s, 0.62 * s, 2, 1.1, 0, 2); glow(x, y + 0.3 * s, z, 0.8 * s, 1, 0.72, 0.36, 5, 0.1, 2, 0, 20); flash(x, y + 0.6, z, 1, 0.72, 0.4, 1.8, 9, 0.01, 0.1, 18, 0);
    for (let i = 0; i < 5; i++) { const v = [9.5, 7.4, 5.4, 3.6, 2][i], t = 0.94 + 0.05 * rnd(); sheet(i & 1 ? BOOK.sm1 : BOOK.sm0, x, y + 0.15 + 0.1 * i, z, dx * v * 0.2 + (rnd() - 0.5) * 0.5, v, dz * v * 0.2 + (rnd() - 0.5) * 0.5, 0.02 * i, (2 + 0.8 * rnd()) * LIFE, 0.42 * s, (1.9 - 0.16 * i + 0.3 * rnd()) * s, 1.7, 0.3, t, t, t * 0.985, 0.86 * kk, 0, 0, 0); }
    if (g >= waterY) { dustRing(x, g, z, 0.8 * s, 2.6 * s, 0.4, 0.34); skirt(x, g, z, 0.7 * s, 3, 0.36 * kk, 1.1 * LIFE, 0, 0); }
  }
  // under a machine gun or a sniper's rifle: the first round beats dust out of the ground ahead of the muzzle; by night every flash lights the ground there
  function under(x, y, z, dx, dz, first, power, h) {
    const g = groundAt(x, z), s = Math.sqrt(h); if (g < waterY || y - g > 4) return;
    if (first) for (let i = 0; i < 2; i++) { const o = 0.9 + 1.2 * i, t = 1.02 + 0.16 * rnd(); sheet(i ? BOOK.sm0 : BOOK.sm1, x + dx * o, g + 0.35 * s, z + dz * o, dx * 2.6 + (rnd() - 0.5), 0.35, dz * 2.6 + (rnd() - 0.5), 0.03 * i, (0.9 + 0.5 * rnd()) * LIFE, 0.3 * s, (1.15 + 0.35 * rnd()) * s * power, 2.4, 0.25, dustCol.r * t, dustCol.g * t, dustCol.b * t, 0.5 * (0.4 + 0.6 * thin()), -1, 0, 0); }
    const n = Math.min(1, c.dayAdapt()); if (n > 0.02) decals.spawn(D_GLOW, false, x + dx * 1.5, z + dz * 1.5, 2.5 * s * power, 2.5 * s * power, 0, 0.09, 0, 1, 0.5, 0.22, 0.55 * n, DRAPE, 2, 0);
  }

  // A missile leaves its launcher, after photographs of real launches. Everything is there in the first instant: a white flame in the mouth of
  // the tube, two pale billows that burst sideways out of it, and the blast on the ground that rolls out as a low bank to both sides and behind.
  // The launcher itself stays free. Per type: flame, billows at the mouth and sheets on the ground (how many), share of the soil in the ground
  // smoke, whiteness, fire at the foot, length and width of the thick column behind the booster.
  const LOOK = {
    dome:      { mouth: 7, bank: 11, soil: 0.35, pale: 1, foot: 1, reach: 40, wide: 1.2, bits: 5 },
    sling:     { mouth: 7, bank: 14, soil: 0.35, pale: 1, foot: 1.3, reach: 34, wide: 1.25, bits: 5 },
    arrow:     { mouth: 7, bank: 18, soil: 0.3, pale: 1, foot: 1.7, reach: 36, wide: 1.6, bits: 6 },
    sam:       { mouth: 3, bank: 10, soil: 0.75, pale: 0.9, foot: 1, reach: 24, wide: 0.9, bits: 0 },
    rocket:    { mouth: 2, bank: 7, soil: 0.95, pale: 0.72, foot: 0.8, reach: 12, wide: 0.7, bits: 0 },
    ballistic: { mouth: 3, bank: 17, soil: 0.7, pale: 0.88, foot: 1.6, reach: 24, wide: 1.3, bits: 0 },
    drone:     { mouth: 2, bank: 4, soil: 0.9, pale: 0.8, foot: 0.4, reach: 0, wide: 0.5, bits: 0 },
  };
  const reach = (look) => (LOOK[look] || LOOK.dome).reach;
  const nightK = () => Math.min(1, Math.max(0, (c.dayAdapt() - 0.3) / 0.7));
  function launch(x, y, z, dx, dy, dz, s, look) {
    const Q = LOOK[look] || LOOK.dome, g = groundAt(x, z), low = g >= waterY && y - g < 14, k = 1 / (1 + hang[0] / 120), L = Math.hypot(dx, dz) || 1, bx = -dx / L, bz = -dz / L, sx = dz / L, sz = -dx / L, nt = nightK(), a0 = 0.3 + 0.7 * k;      // (in a salvo each further launch adds less: the launcher has to be found in its smoke)
    hang[0] += 30 * s * s;
    jet(BOOK.mz0, x, y, z, dx, dy, dz, 0, 0.2, 0.6 * s, 0.95 * s, 2.5, 1.12, 0.6, 1.8);
    glow(x + dx * s * 0.6, y + dy * s * 0.6, z + dz * s * 0.6, 2.5 * s, 1, 0.82, 0.55, 4.4, 0.3, 1.8, 0, 14);
    flash(x, y + 0.8, z, 1, 0.76, 0.46, 3, 14 + 7 * s, 0.02, 0.5, 58 * s * s, 0.05);
    // (born a moment ago: smoke fades in over its first frames, and here it has to stand at once)
    const n = Math.max(2, cnt(Q.mouth * k + 0.5));
    for (let i = 0; i < n; i++) {
      const q = i & 1 ? 1 : -1, v = (2.6 + 3.4 * rnd()) * s, t = (1.0 + 0.14 * rnd()) * Q.pale * (1 + 0.45 * nt);
      sheet(i & 1 ? BOOK.sm1 : BOOK.sm0, x + sx * q * 0.35 * s, y + (rnd() - 0.55) * 0.6 * s, z + sz * q * 0.35 * s, sx * q * v + bx * 1.4 * s * rnd(), 0.9 * rnd() * s, sz * q * v + bz * 1.4 * s * rnd(), -0.13 + 0.02 * i, (2.4 + 1.1 * rnd()) * LIFE, s, (1.6 + 0.6 * rnd()) * s, 2.3, 0.4, t, t * (1.005 - 0.06 * nt), t * (1.03 - 0.2 * nt), 0.92 * a0, 0, 0, 0);
    }
    if (Q.bits) for (let i = 0, m = cnt(Q.bits); i < m; i++) chunk(x, y, z, 5 * s, 12 * s, 0.1, 0.06 * s, 0.13 * s, 0.05, 0.05, 0.05, 1.6 + rnd(), 0, 0);      // the torn cover of the tube
    if (!low) return;
    // where the blast meets the ground: behind a leaning tube, right below a standing one
    const h = y - g, back = Math.min(3.4 * s, h * Math.min(1, Math.hypot(dx, dz) / Math.max(0.2, dy)) * 0.7), X = x + bx * back, Z = z + bz * back, arc = dy > 0.94 ? 6.28 : 4.4;
    glow(X, g + 0.7 * s, Z, 2.2 * s * Q.foot, 1, 0.62, 0.26, 2.2 + 1.8 * nt, 0.42, 1.6, 0, 8);
    const lit = Math.max(3.4 * nt, 2.4 * (Q.foot - 1));      // by night, and under the large missiles by day too, the fire lights the bank from inside
    if (lit > 0.3) flash(X, g + 1.2, Z, 1, 0.5, 0.16, lit, 10 + 5 * s, 0.03, 0.6, 12 * s * s * lit, 0.02);
    decals.spawn(D_GLOW, false, X, Z, 7.5 * s * Q.foot, 7.5 * s * Q.foot, 0, 0.8, 0, 1, 0.58, 0.24, 0.12 + 0.6 * nt, DRAPE, 2.6, 0);
    const m = Math.max(4, cnt(Q.bank * k + 1)), so = Q.soil, wh = (1 - so) * (1 + 0.45 * nt) * Q.pale, o = Math.atan2(bz, bx) - arc / 2, w0 = rnd();
    for (let i = 0; i < m; i++) {
      // the slow ones stay at the foot and pile up, the quick ones run out: a bank, not a ring
      const w = o + (i + w0) / m * arc, ux = Math.cos(w), uz = Math.sin(w), f = (i * 0.618 + w0) % 1, v = (3 + (arc > 6 ? 8 : 11) * f) * Math.sqrt(s), t = 0.92 + 0.16 * rnd(), r = (2.5 + 1.0 * rnd()) * (1.1 - 0.2 * f) * s;
      sheet(i & 1 ? BOOK.sm0 : BOOK.sm1, X + ux * 0.6 * s, g + 0.55 * r, Z + uz * 0.6 * s, ux * v, (1.3 - f) * 0.9 * s, uz * v, -0.16 + 0.05 * f, (2.6 + 1.2 * rnd()) * LIFE, 1.3 * s, r * 0.85, 1.8, 0.22,
        (wh + so * 1.25 * dustCol.r) * t, (wh + so * 1.25 * dustCol.g) * t, (wh * (1.01 - 0.2 * nt) + so * 1.25 * dustCol.b) * t, 0.84 * a0, -1, 0, 0);
    }
  }
  // the thick column behind a missile while its booster burns: k 1 at the launcher, 0 where the thin trail takes over; age: born so long ago
  const gap = (k) => (0.62 + 0.6 * (1 - k)) * Math.min(1.8, 1 + hang[0] / 500);
  function column(x, y, z, k, age, look) {
    const Q = LOOK[look] || LOOK.dome, n = nightK(), t = (0.98 + 0.14 * rnd()) * Q.pale * (1 + 0.45 * n), r = (0.55 + 0.8 * k) * Q.wide, h = thin(), W = c.wind; hang[0] += r * r * 0.5;
    // (it has the wind from the first moment: starting at rest it would stay beside the ribbon)
    sheet(rnd() < 0.5 ? BOOK.sm0 : BOOK.sm1, x + (rnd() - 0.5) * 0.4 * r, y + (rnd() - 0.5) * 0.3 * r, z + (rnd() - 0.5) * 0.4 * r, W.x + (rnd() - 0.5) * 1.3 * r, 0.2, W.z + (rnd() - 0.5) * 1.3 * r, -age - 0.07 * k, (3 + 1.4 * k + 0.8 * rnd()) * LIFE, r * 0.72, r * (1.45 + 0.5 * rnd()), 1.5, 0.3, t, t * (1.005 - 0.06 * n), t * (1.03 - 0.2 * n), (0.68 + 0.3 * k) * (0.25 + 0.75 * h), 0, 0, 0);
  }

  // the laser's kill (see fx.js)
  function burnt(x, y, z, vx, vy, vz, cls) {
    const small = cls === 'rocket', S = small ? 0.8 : 1, k = thin(), H = (small ? 1.9 : 1.5) * Math.min(1.35, Math.max(0.8, c.camDist(x, y, z) / 58)), t = 0.24;
    hang[0] += 12;
    glow(x, y, z, 2.6 * S, 1, 0.86, 0.62, 9, 0.12, 2, 0, 30); glow(x, y, z, 3.4 * S, 1, 0.6, 0.26, 1.2, 0.4, 1.6, 0.03, 8);
    flash(x, y, z, 1, 0.66, 0.36, 1.8, 20, 0.02, 0.4, 160 * c.dayAdapt(), 0);
    sheet(EX[(rnd() * 3) | 0], x, y, z, vx * 0.25, vy * 0.25, vz * 0.25, 0, 0.9 + 0.2 * rnd(), H * 0.6, H * 1.15, 1.4, 0.2, t, t * 0.96, t * 0.92, 0.9 * (0.5 + 0.5 * k), 0.95, 0.6, 1);
    for (let i = 0; i < 2; i++) { const g = 0.5 + 0.15 * rnd(); sheet(SM[i], x, y, z, vx * 0.2 + rnd() - 0.5, 0.6, vz * 0.2 + rnd() - 0.5, 0.15 + 0.1 * i, (2.6 + rnd()) * LIFE, 0.8 * S, 1.7 * S, 1.2, 0.4, g, g * 0.98, g * 0.95, 0.6 * k, 0, 0, 0); }
    sparks(x, y, z, small ? 12 : 8, 11, -0.8);
    // the wreck keeps some of its way and falls in burning pieces with smoke behind them
    for (let i = 0, m = small ? 2 : 4; i < m; i++) { const q = 0.55 + 0.3 * rnd(), id = i < 3 ? c.ribbons.begin(trailKindIdx.debris2, 10) : -1; c.debris.spawn(x, y, z, vx * q + (rnd() - 0.5) * 4, vy * 0.5 + 1 + 2 * rnd(), vz * q + (rnd() - 0.5) * 4, 0.2 + 0.25 * rnd(), 0.08 + 0.08 * rnd(), 0.2 + 0.3 * rnd(), 0.07, 0.065, 0.06, 4.5 + rnd(), 1.5, id, 0.8 + rnd()); }
  }

  // The signature moment: a white blink, a ball of fire with two lobes, a ring of light running outwards, long bright streaks in all
  // directions, burning pieces that fall with smoke behind them, and a grey cloud that stays in the sky for some seconds.
  function intercept(x, y, z) {
    const alt = y - Math.max(groundAt(x, z), waterY), ka = Math.min(1, Math.max(0, (alt - 2.5) / 6.5)), S = 0.5 + 0.5 * ka, k = thin();
    const F = S * Math.min(1.25, Math.max(0.6, c.camDist(x, y, z) / 58)), fk = 1 / (1 + 0.45 * Math.max(0, c.flashE() - 2));
    hang[0] += 40 * S;
    glow(x, y, z, 9 * F, 0.86, 0.92, 1, 2.6 * fk, 0.12, 2.4, 0, 30);
    glow(x, y, z, 3.6 * F, 1, 0.97, 0.92, 26 * fk, 0.09, 2.2, 0, 60);
    glow(x, y, z, 6.5 * F, 1, 0.62, 0.26, 1.5 * fk, 0.55, 1.6, 0.06, 8);
    flash(x, y, z, 0.9, 0.92, 1, 4 * fk, 50 * S, 0.015, 0.12, 1300 * S * S * (0.3 + 0.7 * ka) * c.dayAdapt() * fk, 0);
    flash(x, y, z, 1, 0.6, 0.3, 1.6 * fk, 32 * S, 0.05, 0.6, 300 * S * S * ka * c.dayAdapt() * fk, 0.04);
    addShake(x, y, z, 0.12 * S);
    const first = (rnd() * 3) | 0, nt = nightK(), H = (3 + 1.2 * nt) * F, t = 0.24 + 0.08 * rnd() + 0.4 * (1 - nt);      // by day the ball of fire is small and soon hidden by its smoke
    sheet(EX[first], x, y, z, 0, 0, 0, 0, 1.15 + 0.2 * rnd(), H * 0.8, H * 1.2, 1.1, 0.1, t, t * 0.96, t * 0.92, 0.92 * (0.55 + 0.45 * k), 0.95, 0.5, 1);
    const lobes = k > 0.6 ? 2 : 1;
    for (let i = 0; i < lobes; i++) {
      dirSphere();
      sheet(EX[(first + 1 + i) % 3], x + D[0] * H * 0.38, y + D[1] * H * 0.3, z + D[2] * H * 0.38, D[0] * 3, D[1] * 2, D[2] * 3, 0.05 + 0.07 * i, 0.95 + 0.3 * rnd(), H * 0.5, H * 0.8, 1.2, 0.1, t, t * 0.96, t * 0.92, 0.85 * (0.5 + 0.5 * k), 0.9, 0.7, 1);
    }
    const n = Math.max(2, cnt(4 * k));
    for (let i = 0; i < n; i++) {
      dirSphere(); const g = 0.84 + 0.16 * rnd();      // a compact white puff that hangs where it burst
      sheet(SM[i & 1], x + D[0] * F * 0.9, y + D[1] * F * 0.7, z + D[2] * F * 0.9, D[0] * 3, D[1] * 2, D[2] * 3, 0.12 + 0.14 * rnd(), (5.5 + 2.5 * rnd()) * LIFE, 1.2 * F, (2.3 + 0.8 * rnd()) * F, 1.5, 0.12, g, g * 0.99, g * 0.97, 0.82 * k, 0, 0, 0);
    }
    const nf = cnt(34 * S * fk);
    for (let i = 0; i < nf; i++) {
      dirSphere(); const q = rnd(), sp = 14 + 34 * q;
      streaks.spawn(S_FRAG, x, y, z, D[0] * sp, D[1] * sp, D[2] * sp, 0, 0.5 + 0.9 * rnd(), 1.3 + rnd(), -8.5, 0.05 + 0.04 * rnd(), 0.05 + 0.04 * rnd(), 1, 0.86, 0.62, 1.5, 1.15 + 0.3 * rnd(), 0);
    }
    // glowing bits that rain down slowly after the burst
    for (let i = 0, m = cnt(9 * S * fk); i < m; i++) { dirSphere(); const sp = 2 + 7 * rnd(); streaks.spawn(S_SPARK, x, y, z, D[0] * sp, D[1] * sp + 1, D[2] * sp, 0.05, 1.8 + 1.8 * rnd(), 1.2, -5, 0.055, 0.05, 1, 0.55, 0.2, 1.4, 1.1, 0); }
    const nh = Math.min(5, cnt(4 * S));
    for (let i = 0; i < nh; i++) chunk(x, y, z, 6, 13, -0.3, 0.1, 0.2, 0.06, 0.055, 0.05, 4.5 + rnd() * 2, 1.4, trailKindIdx.debris + 1);
  }

  function smokePuff(x, y, z, size, dark, life, rise) {
    // dark smoke is something burning: a column (fx-veil.js), whose rhythm and thickness are its own. What hardly rises is the trail of something falling
    if (dark > 0.6 && rise > 1) { if (rnd() < 0.05 && size > 1.3 && dark > 0.72) blasts.shade(x + c.wind.x * 1.5, z + c.wind.z * 1.5, size * 1.6, size * 0.9, size * 1.6, 1.2, 3, 0.14); veil.column(x, y, z, size, dark > 0.72, dark); return; }
    // the callers send several puffs a second: about half of them, larger, make the same cloud
    if (rnd() > 0.55) return;
    const k = thin(), a = (dark > 0.6 ? 0.22 - 0.2 * dark : 0.44 - 0.38 * dark) * (0.85 + 0.35 * rnd());
    size *= size > 2 ? 1.25 : 1.15; hang[0] += size * size * 0.5;
    sheet(rnd() < 0.65 ? BOOK.sm0 : BOOK.sm1, x + (rnd() - 0.5) * size * 0.4, y + size * 0.3, z + (rnd() - 0.5) * size * 0.4, (rnd() - 0.5) * 0.4 * size, rise * 0.8, (rnd() - 0.5) * 0.4 * size, 0, life * (0.95 + 0.4 * rnd()), size * 0.7, size * (1.55 + 0.6 * rnd()), 1.1, rise,
      a * (1 + 0.06 * dark), a, a * (1 - 0.05 * dark), (0.5 + 0.48 * dark) * (0.35 + 0.65 * k), 0, 0, 0);
  }

  function fire(x, y, z, size) {
    size *= size >= 1.4 ? 1.4 : 1.15;
    // size 1.6 and up is a burning building: a patch of fire several flames wide, taller towards the middle
    const house = size >= 1.6, n = Math.max(house ? 2 : 1, cnt(house ? 3.4 : 1.8)), ss = Math.sqrt(size);
    for (let i = 0; i < n; i++) {
      const w = rnd() * TAU, q = Math.sqrt(rnd()), o = q * size * (house ? 1.15 : 0.55), s = size * (0.5 + 0.4 * rnd()) * (house ? 1.35 - 0.6 * q : 1), ox = Math.cos(w) * o, oz = Math.sin(w) * o;
      jet(FL[(rnd() * 2) | 0], x + ox, y - size * 0.15, z + oz, (rnd() - 0.5) * 0.25 + 0.12, 1, (rnd() - 0.5) * 0.25, rnd() * 0.1, 0.6 + 0.45 * rnd(), s * 0.85, s * 1.1, 1.5 + 0.5 * rnd(), 0.86, 0.15, 1);
    }
    glow(x, y + size * 0.4, z, size * 1.3, 1, 0.5, 0.16, 0.45, 0.4, 1.2, 0);
    if (rnd() < 0.35 * (c.dayAdapt() - 0.3)) parts.spawn(P_TWINKLE, x + (rnd() - 0.5) * size, y + size * 0.6, z + (rnd() - 0.5) * size, (rnd() - 0.5) * 1.4, 2.6 + 2 * rnd(), (rnd() - 0.5) * 1.4, 0, 1.6 + 1.4 * rnd(), 0.14, 0.07, 0.5, 0.8, 1, 0.55, 0.2, 0, 0, 0, 0, 3, 0, 0);      // embers, seen by night
    if (rnd() < 0.3) streaks.spawn(S_SPARK, x, y + size * 0.4, z, (rnd() - 0.5) * 2, 2 + 3 * rnd(), (rnd() - 0.5) * 2, 0, 0.6 + rnd() * 0.9, 1.3, 1.6, 0.018, 0.03, 1, 0.9, 0.8, 1, 1.0, 0);
    flashKeep(x, y + size * 0.5, z, 1, 0.52, 0.18, (0.6 + 0.4 * rnd()) * ss, 5 + size * 3.5, 0.3, 9 * size * size);
  }

  function dust(x, y, z, size, r, g, b) {
    const burst = size > 2.4, n = burst ? cnt(2 + size * 0.6) : 1;
    for (let i = 0; i < n; i++) {
      const w = rnd() * TAU, sp = size * (burst ? 0.9 : 0.4) * rnd(), t = 0.9 + 0.2 * rnd();
      sheet(rnd() < 0.5 ? BOOK.sm1 : BOOK.sm0, x + Math.cos(w) * size * 0.25, y + size * 0.35, z + Math.sin(w) * size * 0.25, Math.cos(w) * sp, 0.4, Math.sin(w) * sp, 0, (1.3 + 0.8 * rnd()) * (0.85 + 0.12 * size), size * 0.5, size * (1.1 + 0.5 * rnd()), 1.7, 0.2, r * t, g * t, b * t, burst ? 0.4 : 0.26, -1, 0, 0);
    }
  }
  // the trail of a vehicle: dense and low where the wheel throws it up, then wide, thin and slow
  function plume(x, y, z, vx, vz, size, k, wet) {
    const t = 0.92 + 0.18 * rnd(), j = 0.7 * size;
    if (wet) { sheet(BOOK.sm1, x, y + 0.3, z, vx * 1.6 + (rnd() - 0.5) * j, 0.9, vz * 1.6 + (rnd() - 0.5) * j, 0, 0.45 + 0.3 * rnd(), size * 0.25, size * 0.6, 2, -0.5, 0.62, 0.66, 0.7, 0.24 * k, 0, 0, 0); return; }
    // the body of the trail: soft clouds that run into each other, paler than the ground they come from (as mist: dust sprites look like balls); a small curling one at the wheel gives it life.
    // each lives for another time and drifts its own way: the trail is closed behind the wheels, then thin, then torn into single wisps
    parts.spawn(P_MIST, x, y + size * 0.45, z, vx + (rnd() - 0.5) * j * 2, 0.4 + 0.6 * rnd(), vz + (rnd() - 0.5) * j * 2, 0, (0.9 + 0.8 * k + 2.6 * rnd() * rnd()) * (0.4 + 0.6 * LIFE), size * (0.65 + 0.4 * rnd()), size * (1.8 + 0.95 * rnd()), 1.5, 0.35, dustCol.r * 1.5 * t, dustCol.g * 1.55 * t, dustCol.b * 1.66 * t, Math.min(0.42, 0.36 * k) * (0.75 + 0.5 * rnd()), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.7);
    if (rnd() < 0.55) sheet(rnd() < 0.5 ? BOOK.sm1 : BOOK.sm0, x, y + size * 0.25, z, vx * 1.3 + (rnd() - 0.5) * j, 0.35 + 0.3 * rnd(), vz * 1.3 + (rnd() - 0.5) * j, 0, 0.7 + 0.5 * rnd(), size * 0.34, size * 0.8, 1.6, 0.3, dustCol.r * 1.4 * t, dustCol.g * 1.42 * t, dustCol.b * 1.45 * t, Math.min(0.42, 0.34 * k), -1, 0, 0);
  }
  // A rocket out of a pack of tubes, after films of real launchers: a long tongue out of the rear end slants down and bursts on the ground behind the lorry, a small
  // flash at the mouth, and with every rocket the bank of grey smoke and brown dust behind it grows. It rolls away backwards: the lorry stays in sight
  function ripple(x, y, z, dx, dy, dz, len, s) {
    const X = x - dx * len, Y = y - dy * len, Z = z - dz * len, L = Math.hypot(dx, dz) || 1, bx = -dx / L, bz = -dz / L, g = groundAt(X, Z), k = thin(), d = Math.min(6, Math.max(1.5, (Y - g) / Math.max(0.12, dy))), hx = X - dx * d, hz = Z - dz * d;
    hang[0] += 5 * s;
    jet(BOOK.mz0, X, Y, Z, -dx, -dy, -dz, 0, 0.2, 0.75 * s, 0.95 * s, 3.4, 1.1, 1, 1.7);
    jet(FL[(rnd() * 2) | 0], X, Y, Z, -dx, -dy, -dz, 0, 0.26, 0.6 * s, 0.85 * s, 3.6, 1.0, 0.6, 1.4);
    glow(X - dx * 1.2, Y - dy * 1.2, Z - dz * 1.2, 1.5 * s, 1, 0.76, 0.42, 5, 0.16, 2, 0, 20);
    glow(x, y, z, 0.7 * s, 1, 0.84, 0.6, 9, 0.07, 2, 0, 20);
    decals.spawn(D_GLOW, false, hx, hz, 3.4 * s, 3.4 * s, 0, 0.3, 0, 1, 0.62, 0.26, 0.9, DRAPE, 2, 0);
    sheet(EX[(rnd() * 3) | 0], X - dx * d * 0.72, Y - dy * d * 0.72, Z - dz * d * 0.72, bx * 6, 0.6, bz * 6, 0.03, 0.42, 0.75 * s, 1.6 * s, 2.5, 0.3, 0.2, 0.17, 0.14, 0.7, 0.95, 0.9, 1);
    flash(X, Y + 0.3, Z, 1, 0.72, 0.4, 2.2, 12, 0.01, 0.16, 26 * s * s, 0);
    // the cloud: it begins at the mouth of the tube, follows the fire down to the ground and rolls away backwards, higher and wider the farther it is; cream where the sun meets it
    const n = Math.max(2, cnt(3 * k + 0.6)), sx = dz / L, sz = -dx / L;
    for (let i = 0; i < n; i++) {
      const q = Math.min(1.15, (i + 0.25 + 0.6 * rnd()) / n * 1.15), v = (3 + 8 * q * (0.6 + 0.6 * rnd())) * s, w = (rnd() - 0.5) * (1 + 3 * q) * s, t = 0.62 + 0.14 * rnd(), py = Math.max(g + 0.7 * s, Y - dy * d * q);
      sheet(SM[(rnd() * 2) | 0], X - dx * d * q + sx * w * 0.35, py, Z - dz * d * q + sz * w * 0.35, bx * v + sx * w, 0.5 + 0.9 * q * rnd(), bz * v + sz * w, 0.02 + 0.03 * i, (3 + 2.6 * q + rnd()) * LIFE, (0.5 + 0.45 * q) * s, (1.3 + 1.9 * q + 0.7 * rnd()) * s, 1.5, 0.5, t * 1.05, t, t * 0.93, (0.38 + 0.3 * q) * (0.45 + 0.55 * k), 0, 0, 0);
    }
    // under it the ground is blown away as dust, low and wide
    for (let i = 0; i < 2; i++) {
      const w = (rnd() - 0.5) * 7 * s, v = (3 + 7 * rnd()) * s, t = 1.35 + 0.2 * rnd();
      parts.spawn(P_MIST, hx + sx * w * 0.3 - bx * 1.4 * s * i, g + 0.5 * s, hz + sz * w * 0.3 - bz * 1.4 * s * i, bx * v + sx * w, 0.4, bz * v + sz * w, 0.02, (3.4 + 1.6 * rnd()) * LIFE, 0.7 * s, (2.1 + 0.8 * rnd()) * s, 1.5, 0.25, dustCol.r * t, dustCol.g * t * 1.03, dustCol.b * t * 1.1, 0.62 * (0.45 + 0.55 * k), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.4);
    }
  }
  // spray hanging over a hit on water
  function splashSmoke(x, y, z, s) {
    for (let i = 0; i < 2; i++) sheet(i ? BOOK.sm0 : BOOK.sm1, x, y + s * 0.6, z, 0, 2.2 * Math.sqrt(s), 0, 0.02 + 0.1 * i, 1.0 + 0.5 * rnd(), s * 0.6, s * 1.25, 2, -0.6, 0.78, 0.83, 0.87, 0.5, 0, 0, 0);
  }

  const tank = makeTankFx(c, { sheet, jet, skirt, thin, EX, SM, hang });
  // A heavy rocket leaves the ground (after photographs of launches from trucks): its jet tears the soil loose and drives it out behind the launcher as a
  // brown wall, wider than high, with paler smoke in front of it. (dx, dz): the way it flies, s: 1 a rocket, 2.4 a ballistic missile
  function blast(x, y, z, dx, dz, s) {
    const g = groundAt(x, z), k = thin(), L = Math.hypot(dx, dz) || 1, bx = -dx / L, bz = -dz / L, sx = -bz, sz = bx; if (g < waterY) return; hang[0] += 34 * s * s;
    jet(BOOK.mz0, x, y, z, bx * 0.8, -0.35, bz * 0.8, 0, 0.2, 0.55 * s, 0.85 * s, 2.2, 1.1, 1, 1.6); glow(x, g + 0.8 * s, z, 3.4 * s, 1, 0.72, 0.38, 3.4, 0.34, 1.6, 0, 14); flash(x, y + 1, z, 1, 0.72, 0.4, 3, 14 + 7 * s, 0.02, 0.5, 60 * s * s, 0.04);
    const n = Math.max(6, cnt((9 + 4 * s) * k + 2));
    for (let i = 0; i < n; i++) {
      const f = (i + rnd()) / n, side = (rnd() - 0.5) * 2, front = i % 5 === 4, v = (front ? 2 : 3 + 8.5 * f) * s, X = front ? -bx : bx, Z = front ? -bz : bz, t = 0.62 + 0.3 * rnd();
      sheet(i & 1 ? BOOK.sm0 : BOOK.sm1, x + X * s + sx * side * 0.6 * s, g + (0.5 + 0.35 * f) * s, z + Z * s + sz * side * 0.6 * s, X * v + sx * side * 2.6 * s, 0.5 + 1.1 * f * s, Z * v + sz * side * 2.6 * s, 0.02 + 0.1 * rnd(), (3.6 + 2.6 * rnd()) * LIFE, 0.6 * s, (1.5 + 0.9 * rnd()) * s, 1.7, 0.28,
        dustCol.r * t, dustCol.g * t * 0.97, dustCol.b * t * 0.94, 0.78 * (0.45 + 0.55 * k), -1, 0, 0);
    }
    for (let i = Math.max(2, cnt(4 * k)); i > 0; i--) { const t = 0.74 + 0.14 * rnd(), a = rnd() * TAU; sheet(BOOK.sm1, x + bx * s * rnd(), y + 0.2 * s, z + bz * s * rnd(), Math.cos(a) * 1.3 * s + bx * 1.5 * s, 0.8 * s, Math.sin(a) * 1.3 * s + bz * 1.5 * s, 0.05 + 0.1 * rnd(), (3 + rnd()) * LIFE, 0.55 * s, (1.3 + 0.5 * rnd()) * s, 1.8, 0.5, t, t * 0.98, t * 0.95, 0.7 * (0.4 + 0.6 * k), 0, 0, 0); }
  }
  // its burning tail, called every frame: (x, y, z) the nozzle, (dx, dy, dz) the way it flies, k: 1 at the launch .. 0 burnt out. The smoke it leaves is laid by the caller
  function burn(x, y, z, dx, dy, dz, s, k, dt) {
    const f = 0.85 + 0.3 * rnd(), l = Math.max(0.06, dt * 1.7);
    jet(BOOK.mz0, x, y, z, -dx, -dy, -dz, 0, l, 0.24 * s * f, 0.3 * s * f, 4.2 + 1.4 * k, 1.15, 0.7, 1.7 + k); glow(x - dx * s * 0.5, y - dy * s * 0.5, z - dz * s * 0.5, 0.95 * s * f, 1, 0.78, 0.46, 3.2 + 2.4 * k, l, 1, 0, 10);
    flashKeep(x, y, z, 1, 0.68, 0.36, 1.2 * k + 0.5, 9 + 5 * s, 0.12, 22 * s * s);
  }
  function wake(x, y, z, s, k) {
    const t = 0.7 + 0.16 * rnd(), h = thin(); hang[0] += 0.5 * s * s;
    sheet(rnd() < 0.5 ? BOOK.sm0 : BOOK.sm1, x, y, z, (rnd() - 0.5) * 0.9, 0.1, (rnd() - 0.5) * 0.9, 0.03, (2.2 + 1.6 * k + rnd()) * LIFE, 0.3 * s, (0.75 + 0.35 * rnd()) * s, 1.5, 0.3, t, t * 0.97, t * 0.93, (0.4 + 0.4 * k) * (0.4 + 0.6 * h), 0, 0, 0);
  }

  return { tank, blast, burn, tail: wake, explode, stage, shaft: blasts.shaft, torch: blasts.torch, glitter: blasts.glitter, shade: blasts.shade, intercept, burnt, launch, reach, gap, column, muzzle, backblast, ignite, mortar, under, impact, smokePuff, fire, dust, plume, ripple, splashSmoke, tick: (dt) => { veil.tick(dt); hang[0] = Math.min(hang[0], 700) * Math.exp(-dt * 0.45); } };
}
