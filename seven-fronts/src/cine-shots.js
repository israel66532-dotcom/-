// The pictures of the film "the long arm": from the runway over the tanker to the target and home again. Every shot is a small table: how long,
// what stands there (setup), what moves (each), where the camera is (cam), what is said (cap). S is the stage of cine.js.
// Sky shots fly along +z; +x is to the left of an aircraft. On the ground a is the way from the target to the camera, s to the side of it.
import * as THREE from 'three';
import { UNITS } from './data.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
const NIGHT = { hor: [.052, .068, .105], lit: [.21, .25, .34], dark: [.045, .058, .092], moon: [.75, .82, 1] };
/** What stands where on each aircraft: nozzles, wing tips, tail light, refuelling port. */
const PLANE = {
  f15: { jets: [[.52, .52, -4.75], [-.52, .52, -4.75]], tip: 2.85, tz: -2.4, ty: .62, tail: [0, 1.7, -4.4], port: [.3, .92, .35], nose: [0, .1, 3.2] },
  f35: { jets: [[0, .62, -4.0]], tip: 2.85, tz: -1.6, ty: .75, tail: [0, 1.7, -3.7], port: [0, 1.2, .35], nose: [0, .2, 2.7] },
  b2: { jets: [], tip: 8.4, tz: -1.7, ty: .35, tail: [0, .5, -2.2], port: [0, .82, .4], nose: [0, .1, 2.6] },
};
const V = 62;                                  // speed of the sky shots, in world units a second

export function closingLine(f, s) {
  if (!f) return s.m.survive ? 'הגבול החזיק, העורף בטוח' : '';
  const n = { launcher: 'המשגר האחרון הושמד', tunnel: 'המנהרה האחרונה נאטמה', ebunker: 'המתקן התת־קרקעי הושמד', esam: 'סוללת הנ"מ האחרונה הושמדה', hq: 'מפקדת האויב נפלה', ehq: 'מפקדת האויב נפלה', ecamp: 'מחנה האויב האחרון נפל' }[f.k]; return n || 'היעד האחרון הושמד';
}

export function raidShots(S, { T, jet, short }) {
  const P = PLANE[jet] || PLANE.f15, G = S.glow, O = S.O, b2 = jet === 'b2', W = S.world, H = (x, z) => W.heightAt(x, z), big = T.r > 6, D = big ? 1.55 : 1, pal = b2 ? 'us' : 'il';
  // ------------------------------------------------ small things that many shots need
  /** The flame of the engines: white at the nozzle, orange behind it, flickering. */
  const burn = (e, k, len = 3.2, back = true) => { for (const [x, y, z] of P.jets) { const f = .85 + .3 * S.rnd(), a = S.at(e, x, y, z), ax = a.x, ay = a.y, az = a.z; G.add(ax, ay, az, .85 * k, 1, .62, .32, .75 * f * k); G.add(ax, ay, az, .3, .75, .85, 1, 1.5 * f * k); if (back) { const b = S.at(e, x, y, z - len * f * k); G.line(b.x, b.y, b.z, ax, ay, az, .24, .7, .5, .9, .9 * k); const c = S.at(e, x, y, z - len * .55 * f * k); G.line(c.x, c.y, c.z, ax, ay, az, .13, 1, .85, .7, 1.4 * k); } } };
  const lamps = (e, t, k = 1, q = P) => { const L = S.at(e, q.tip, q.ty, q.tz); G.add(L.x, L.y, L.z, .3, 1, .12, .08, 1.1 * k, .0016); const R = S.at(e, -q.tip, q.ty, q.tz); G.add(R.x, R.y, R.z, .3, .12, 1, .35, .9 * k, .0016); const s = (t * 1.1 + e.id * .37) % 1; if (s < .07) { const A = S.at(e, ...q.tail); G.add(A.x, A.y, A.z, .42, 1, 1, 1, 1.2 * k, .003); } };
  const TANK = { tip: 8.7, ty: 2.1, tz: .4, tail: [0, 5, -5] };
  const fly = (o) => S.actor({ model: jet, pal, ...o });
  const put = (e, x, y, z, h = 0, pitch = 0, bank = 0) => { e.x = x; e.y = y; e.z = z; e.h = h; e.pitch = pitch; e.bank = bank / 1.1; };
  const wob = (t, k, s = 0) => k * (Math.sin(t * 1.7 + s) * .6 + Math.sin(t * 2.9 + s * 2.3) * .4);
  const clouds = (y, o = {}) => { const q = { y: O[1] + y, ...NIGHT, ...o }; S.clouds.set(q); S.horizon(q.hor); };
  // wisps that fly past the lens: the only way to feel the speed high above everything
  const wisps = (n, box, k = .05) => { S.set.w = Array.from({ length: n }, () => [S.rnd() * box[0] - box[0] / 2, S.rnd() * box[1] - box[1] / 2, S.rnd() * box[2] - box[2] / 2, 1 + S.rnd()]); S.set.wb = box; S.set.wk = k; };
  const blow = (t, cx, cy, cz, v = V) => { const b = S.set.wb; for (const [x, y, z, s] of S.set.w || []) { const Z = ((z - v * .55 * t * s) % b[2] + b[2] * 1.5) % b[2] - b[2] / 2; G.line(cx + x, cy + y, cz + Z + 2.6 * s, cx + x, cy + y, cz + Z, .045 * s, .6, .7, .9, S.set.wk); } };

  // ------------------------------------------------ the place of the strike: the side from which it is seen best
  const seen = [...S.known()], copy = { ...T, id: 0, dead: false, hp: T.mhp, off: 0, mark: 0, spot: 1, hitT: -99, built: 1 };
  const stand = (a, s, y, th) => { const A = S.dir[th], x = T.x + A[0] * a + A[1] * s, z = T.z + A[1] * a - A[0] * s; return [x, z, H(x, z) + y]; };
  S.dir = Array.from({ length: 32 }, (_, i) => [Math.sin(i * PI / 16), Math.cos(i * PI / 16)]);
  const free = (th, a, s, y, h = 2.5) => { const [x, z, Y] = stand(a, s, y, th); let c = 0; if (x < 8 || z < 8 || x > S.g.S - 8 || z > S.g.S - 8) c += 20; for (let k = 0; k < 14; k++) { const f = k / 14, X = mix(x, T.x, f), Z = mix(z, T.z, f), L = mix(Y, T.y + h, f); if (Math.hypot(X - T.x, Z - T.z) < T.r + 1) break; const q = H(X, Z) - (L - .5); if (q > 0) c += 2 + q; for (const e of seen) if (Math.abs(X - e.x) < e.r + 1 && Math.abs(Z - e.z) < e.r + 1 && e.y + (e.vh || 5) > L - .5) c += 3; } return c; };
  // the mouth of a tunnel looks along +z of the building; the film looks into it, a little from the side
  const front = T.h || 0; let th = 0, bc = 1e9; for (let i = 0; i < 32; i++) { const da = Math.abs(Math.atan2(Math.sin(i * PI / 16 - front), Math.cos(i * PI / 16 - front))); const c = free(i, 26 * D, 3, 2.4) + free(i, 48 * (big ? 1.2 : 1), 14, 3) * .8 + Math.abs(da - .35) * 1.6; if (c < bc) { bc = c; th = i; } }
  const A = S.dir[th], head = Math.atan2(A[0], A[1]), at = (a, s, y = 0) => { const x = T.x + A[0] * a + A[1] * s, z = T.z + A[1] * a - A[0] * s; return [x, H(x, z) + y, z]; };
  S.place = { th, head, cost: bc };
  const ground = (target = copy) => { S.focus.set(T.x, T.y, T.z); for (const e of seen) S.sim.ents.push(e); if (target) { S.set.T = S.actor({ ...target }); } };
  const door = [T.x + Math.sin(front) * T.r * .8, T.y + 1.4, T.z + Math.cos(front) * T.r * .8];
  // the lamps of the place: warm, over the doors
  const site = (k = 1) => { const sx = Math.cos(front), sz = -Math.sin(front), f = [Math.sin(front), Math.cos(front)]; for (const s of [-1, 1]) { const x = T.x + f[0] * T.r * 1.02 + sx * s * T.r * .55, z = T.z + f[1] * T.r * 1.02 + sz * s * T.r * .55, y = T.y + (big ? 5 : 3.4); G.add(x, y, z, .9, 1, .66, .3, .7 * k, .0025); G.shine(x, H(x, z) + .12, z, 2.2, 7, 1, .6, .25, .16 * k); } };

  const shots = [
    // ---------------------------------------------- 1. the runway
    { id: 1, len: 2.6,
      setup() {
        S.light({ stage: 'runway', moon: [.42, .2, 1.1], hemi: .5, stars: undefined }); const U = S.runway.U; U.uO.value.set(O[0], O[1], O[2]); U.uSun.value.copy(S.sun); U.uMoon.value.setRGB(...NIGHT.moon); U.uHor.value.setRGB(.040, .052, .080); U.uDark.value.setRGB(.016, .020, .030); S.rows = 34;
        S.set.a = fly({}); S.set.b = fly({}); S.set.c = S.actor({ model: 'c130' }); put(S.set.c, O[0] - 38, O[1], O[2] + 74, 1.25); S.snd('jet', 1.1, .15); S.snd('jet', 1.4, 1.5); S.snd('explosion_s', .5, 2.2); S.jolts = [[0, .12, 2.6], [2.1, 1.5, .5]];
      },
      each(_, t) {
        const go = (e, x, lag, k) => { const u = t - lag, z = 150 - 62 * Math.max(0, u + .25) - 6 * Math.max(0, u + .25) ** 2, r = Math.max(0, u - .95), y = r * r * 4.6, p = -.22 * step(.75, 1.35, u); put(e, O[0] + x, O[1] + y, O[2] + z, PI, p, wob(t, .03, x)); burn(e, 1.15 * k, 4.4); lamps(e, t, .7); const l = S.at(e, ...P.nose), f = clamp(z / 16, .0, 1); G.add(l.x, l.y + .1, l.z, .5 + .25 * f, 1, .96, .86, 1.9, .009, .5); if (z > 0) G.shine(l.x, O[1] + .06, l.z, .7, 60, 1, .92, .78, .32); const b = S.at(e, 0, .5, -4.6); if (z > 0) G.shine(b.x, O[1] + .05, b.z, 1.5, 34, 1, .5, .2, .3); return [l.x, l.y, l.z, b.x, b.y, b.z]; };
        const a = go(S.set.a, b2 ? -.5 : -1.7, .2, 1), b = b2 ? (put(S.set.b, 0, -900, 0), a) : go(S.set.b, 3.4, .56, 1), U = S.runway.U; U.uL.value[0].set(a[0], a[1], a[2], 1.4); U.uL.value[1].set(b[0], b[1], b[2], 1.4); U.uL.value[2].set(a[3], a[4], a[5], 3.2); U.uK.value[0].setRGB(1, .95, .85); U.uK.value[1].setRGB(1, .95, .85); U.uK.value[2].setRGB(1, .5, .2);
        for (let i = 0; i < S.rows; i++) for (const s of [-1, 1]) { const z = i * 10 - 10, x = O[0] + s * 12, far = 1 - i / S.rows * .45; G.add(x, O[1] + .42, O[2] + z, .55, 1, .72, .36, .85 * far, .0032); if (i < 22) G.shine(x, O[1] + .04, O[2] + z, .34, 7, 1, .62, .26, .24 * far); }
        for (let i = 0; i < 9; i++) G.add(O[0] - 12 + i * 3, O[1] + .3, O[2] + 336, .5, 1, .16, .1, .8, .0022);      // the red bar at the far end
        for (const [x, y, z, r, g2, b3, k] of [[-52, 26, 196, 1, .15, .1, 1], [38.5, 10.6, 84, 1, .7, .38, .7], [38.5, 10.6, 112, 1, .7, .38, .7], [38.5, 10.6, 140, 1, .7, .38, .7], [-45.5, 11.6, 128, 1, .7, .38, .7], [-45.5, 11.6, 160, 1, .7, .38, .7], [-44, 22, 188, .7, .9, 1, .4]]) G.add(O[0] + x, O[1] + y, O[2] + z, 1.6, r, g2, b3, k, .004);
        if (t > 2.15 && !S.set.w1) { S.set.w1 = 1; for (let i = 0; i < 16; i++) S.fx.smokePuff(O[0] + (S.rnd() - .5) * 13, O[1] + .3, O[2] + 3 + S.rnd() * 26, 1.2 + S.rnd(), .1, 1.1, .8); }
      },
      cam(_, t) { S.look(O[0] + .25, O[1] + .8, O[2] - 1.5, O[0] - .1, O[1] + 4.2 + 1.1 * step(1.4, 2.3, t), O[2] + 60, 30); } },
    // ---------------------------------------------- 2. the tanker
    { id: 2, len: 3.0, cap: 'תדלוק באוויר, רחוק מהבית',
      setup() {
        S.light({ stage: 'air', moon: [-PI / 2 + .5, .3, 2.1], hemi: .55 }); clouds(-13, { n: S.low ? 40 : 70, lift: [-3, 3.5], size: [9, 22], h: 4.5 }); S.set.k = S.actor({ model: 'c130' }); S.set.a = fly({}); S.set.b = fly({}); wisps(14, [26, 14, 60], .07); S.snd('uav', .9); S.snd('heli', .35, .1); S.snd('jet', .5, 1.2);
      },
      each(_, t) {
        const z = O[2] + 40 + V * t, k = S.set.k; put(k, O[0], O[1] + wob(t, .12), z, 0, 0, wob(t, .012, 2)); lamps(k, t + .4, 1.2, TANK); const h = S.at(k, 0, 1.25, -3.9), hx = h.x, hy = h.y, hz = h.z; S.boom.obj.visible = true; S.boom.aim([hx, hy, hz], [hx, hy - 2.9 + wob(t, .1), hz - 4.9]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const q = S.at(k, s * .5, .02, 1.5 - i * .7); G.add(q.x, q.y, q.z, .1, .3, 1, .5, .8, .0012); } G.add(S.boom.tip.x, S.boom.tip.y, S.boom.tip.z, .28, 1, .85, .6, 1, .0014);
        const u = step(-.35, 1, t / 2.7); put(S.set.a, O[0] - 7 + 1.5 * u, O[1] - 16 + 12.2 * u + wob(t, .1, 1), z - 15 + 5.5 * u, 0, -.16 * Math.sin(PI * u), wob(t, .06, 1)); put(S.set.b, O[0] - 21, O[1] - 23 + 14 * u + wob(t, .1, 4), z - 3 + 5 * u, 0, -.17 * Math.sin(PI * u), wob(t, .06, 5)); burn(S.set.a, .55, 1.6); burn(S.set.b, .55, 1.6); lamps(S.set.a, t); lamps(S.set.b, t + .5);
        blow(t, O[0] + 17, O[1] + 2, z);
      },
      cam(_, t) { const z = O[2] + 40 + V * t; S.look(O[0] + 30, O[1] + 5 + wob(t, .05, 3), z - 6 + 4 * t / 3, O[0], O[1] - 1.9, z - 4 + 1.2 * t / 3, 28); } },
    // ---------------------------------------------- 3. the boom meets the port
    { id: 3, len: 3.0, cap: 'יש חיבור', capAt: 1.45,
      setup() {
        S.light({ stage: 'air', moon: [-.5, .34, 2], hemi: .65 }); clouds(-26, { n: S.low ? 36 : 60, lift: [-4, 5], size: [12, 26], h: 5.5 }); S.set.k = S.actor({ model: 'c130' }); S.set.a = fly({}); S.set.b = fly({}); wisps(10, [16, 9, 40], .05); S.set.v = [0, 0]; S.snd('uav', 1); S.snd('laser', .12, .9); S.snd('metal', .5, 1.6); S.snd('click', 1.1, 1.62); S.snd('select', .7, 1.95);
      },
      each(_, t) {
        const z = O[2] + 40 + V * t, a = S.set.a, k = S.set.k, near = step(.1, 1.55, t), sway = 1 - .6 * step(1.5, 1.9, t); put(a, O[0] + wob(t, .1, 1) * sway, O[1] + wob(t * 1.2, .09, 2) * sway - .35 * (1 - near), z - .8 * (1 - near), 0, wob(t, .008, 3), wob(t, .03, 1) * sway);
        put(k, O[0] + wob(t, .05, 5), O[1] + 3.55 + wob(t, .05, 6), z + 9.3, 0, 0, wob(t, .008, 4)); lamps(k, t, 1, TANK); burn(a, .4, 1.1); lamps(a, t + .2, .8);
        put(S.set.b, O[0] - 9.5 + wob(t, .1, 8), O[1] + 1.3 + wob(t, .12, 7), z + 8, 0, 0, wob(t, .05, 9)); burn(S.set.b, .5, 1.4); lamps(S.set.b, t + .6);
        const p = S.at(a, ...P.port), px = p.x, py = p.y, pz = p.z, h = S.at(k, 0, 1.25, -3.9), hx = h.x, hy = h.y, hz = h.z, o = 1 - step(.25, 1.58, t), play = t < 1.6 ? .1 : 0; S.boom.obj.visible = true;
        S.boom.aim([hx, hy, hz], [px + .55 * o + wob(t * 2.2, play, 1), py + .06 + .75 * o + wob(t * 2.6, play * .7, 3), pz + .7 * o]); const q = S.boom.tip; G.add(q.x, q.y + .12, q.z + .1, .32, 1, .86, .62, 1.1);
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const c = S.at(k, s * .55, .0, 2 - i * .75), on = i === 2 ? 1 : .35; G.add(c.x, c.y, c.z, .17, s > 0 ? .25 : 1, s > 0 ? 1 : .66, s > 0 ? .5 : .2, on); }
        if (t >= 1.58 && t < 1.95) { const f = 1 - (t - 1.58) / .37; G.add(q.x, q.y + .05, q.z, .5, 1, .95, .8, 1.5 * f * f, 0, 1); } blow(t, O[0], O[1] + 3, z + 6);
      },
      cam(_, t) { const z = O[2] + 40 + V * t; S.look(O[0] + 2.7 + wob(t, .05, 2), O[1] + 4.0 + wob(t, .05, 5), z - 7.4 + .6 * t / 3, O[0] - .15, O[1] + 2.05, z + 2.5, 36, wob(t, .006, 1)); } },
    // ---------------------------------------------- 4. they peel off
    { id: 4, len: 2.0,
      setup() {
        S.light({ stage: 'air', moon: [PI - .1, .2, 2.4], hemi: .5 }); clouds(-24, { n: S.low ? 36 : 60, lift: [-4, 4], size: [12, 26], h: 5.5, hor: [.026, .036, .062], lit: [.17, .20, .29] }); S.set.k = S.actor({ model: 'c130' }); S.set.a = fly({}); S.set.b = fly({}); S.set.h = [[], [], [], []]; wisps(12, [22, 12, 50], .06); S.snd('jet', 1.2, .4); S.snd('jet', 1.4, 1.15); S.jolts = [[1.45, .9, .5]];
      },
      each(_, t) {
        const z = O[2] + 60 + V * t; put(S.set.k, O[0] + 2.5, O[1] + 5.5, z - 30 - 3 * t, 0, 0, 0); lamps(S.set.k, t, 1, TANK);
        const u = Math.max(0, t - .3), r = step(.35, 1.25, t), w = Math.max(0, t - .7), a = S.set.a, b = S.set.b;
        put(a, O[0] - 4.2 - 5.2 * w * w, O[1] - .3 - 3 * w * w, z - 13.5 + 5.5 * u, -.5 * step(.8, 1.9, t), .16 * r, 1.35 * r);
        put(b, O[0] + 3.4 - 1.2 * r + 6.5 * Math.max(0, w - .45) ** 2, O[1] + .1 + 1.5 * r - 1.2 * w * w, z - 13 + 8.4 * u + 2.6 * w * w, .34 * step(.9, 1.9, t), .05 * r, -1.2 * r);
        for (const [e, i] of [[a, 0], [b, 2]]) { burn(e, .4 + .75 * r, 3.4); lamps(e, t + i); [1, -1].forEach((s, j) => { const p = S.at(e, s * P.tip, P.ty, P.tz - .5); const L = S.set.h[i + j]; if (r > .12) { L.push([p.x, p.y, p.z]); if (L.length > 26) L.shift(); for (let k = 2; k < L.length; k += 2) G.line(...L[k - 2], ...L[k], .035 + .004 * (L.length - k), .7, .8, 1, .55 * k / L.length, true); } }); }
        blow(t, O[0], O[1] - 1, z);
      },
      cam(_, t) { const z = O[2] + 60 + V * t; S.look(O[0] + .5, O[1] - 2.6, z + 3, O[0] + .1, O[1] + .3, z - 12, 36, wob(t, .01)); } },
    // ---------------------------------------------- 5. the team on the slope
    { id: 5, len: 2.4, cap: 'הצוות מסמן את המטרה',
      setup() {
        const c = at(26 * D, 3, 1.9); if (Math.hypot(c[0] - T.x, c[2] - T.z) < T.r + 6) return false; S.light({ stage: 'land', moon: [head + PI + .42, .36, 1.7], hemi: .8, haze: 1.2 }); ground(); const m = UNITS.mossad, p = at(26 * D - 6.6, 3.1), q = at(26 * D - 12, -.6);
        S.set.m = S.actor({ def: m, k: 'mossad', kind: 'inf', x: p[0], y: p[1], z: p[2], h: head + PI, th: head + PI, r: 1.7, tgt: S.set.T, hid: 1, o: 'idle' }); S.set.n = S.actor({ def: m, k: 'mossad', kind: 'inf', x: q[0], y: q[1], z: q[2], h: head + PI, th: head + PI, tgt: S.set.T, r: 1.7, hid: 1, o: 'idle' });
        S.set.run = [[S.set.m, at(26 * D - 2.6, 5.4), p, 0], [S.set.n, at(26 * D - 8.2, -3.4), q, .15]]; for (const [e, a] of S.set.run) { e.x = a[0]; e.y = a[1]; e.z = a[2]; } S.set.m.hp = S.set.n.hp = .3; const V1 = S.g.view, sq = V1.add(S.set.m).squad; if (sq) sq.men[0].slot = 1; V1.add(S.set.n);
        S.rocks.list.forEach((o, i) => { const g = at(26 * D - [2.6, 3.4, 9.5, 12][i], [6.2, -2.6, -4.6, 8][i]); o.visible = true; o.position.set(g[0], g[1] + .1, g[2]); o.rotation.set(i, i * 2.1, 0); o.scale.set(...[[1.7, 1.2, 1.3], [1.3, .8, 1.1], [1.5, 1, 1.2], [1.9, 1.3, 1.5]][i]); }); S.snd('drone', .25); S.snd('select', .6, 1.15);
      },
      each(_, t, dt) { site(1);
        // they run up bent and drop behind the rocks, then the first one aims
        for (const [e, a, b, l] of S.set.run) { const k = clamp((t - l) / 1.0, 0, 1), f = k * (1.5 - .5 * k * k), x = mix(a[0], b[0], f), z = mix(a[2], b[2], f), L = Math.hypot(b[0] - a[0], b[2] - a[2]); e.sp = k < 1 ? L * 1.3 : 0; e.x = x; e.z = z; e.y = H(x, z); e.h = k < .92 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : head + PI; e.tgt = k < .85 ? null : S.set.T; }
        const o = S.g.view.obs.get(S.set.m.id), m = o?.men?.[0]; if (t > 1.2 && m) { const f = Math.min(1, (t - 1.2) / .12) * (.8 + .2 * S.rnd()), x = m.x + Math.sin(m.h) * .9, z = m.z + Math.cos(m.h) * .9, y = m.y + 1.45 * (m.big || 1); G.line(x, y, z, ...door, .02, .25, 1, .45, .8 * f); G.add(...door, .7, .3, 1, .5, 1.2 * f, .003); G.add(x, y, z, .12, .4, 1, .6, f); } },
      cam(_, t) { const c = at(26 * D + .8 - 1.9 * t / 2.4, 3.4 - .5 * t / 2.4, 1.9), l = at(0, .8); S.look(c[0], c[1] + .1, c[2], l[0], T.y + (big ? 3.4 : 2.2), l[2], 30); } },
    // ---------------------------------------------- 6. the bombs leave
    { id: 6, len: 2.2,
      setup() { S.light({ stage: 'air', moon: [2.2, .16, 2.6], hemi: .75 }); clouds(-30, { n: S.low ? 40 : 70, lift: [-4, 6], size: [12, 26], h: 5.5, hor: [.026, .036, .062], lit: [.17, .20, .29] }); S.set.a = fly({}); S.set.b2 = []; wisps(16, [16, 14, 46], .07); S.snd('jet', .8); S.snd('metal', .8, .35); S.snd('metal', .8, .8); S.snd('bomb', .8, 1.0); },
      each(_, t) {
        const z = O[2] + 60 + V * t, a = S.set.a, r = step(1.15, 2.2, t); put(a, O[0] + 4.5 * Math.max(0, t - 1.2) ** 2, O[1] + 1.3 * r, z, .25 * r, -.06 * r, -1.1 * r); burn(a, .35 + .5 * r, 1.8);
        [[.35, .95], [.8, -.95]].forEach(([at0, x], i) => { if (t < at0) return; const u = t - at0, b = S.set.b2[i] ||= S.bomb(0, 0, 0, 0, 0, V); b.x = O[0] + x + (i ? -.35 : .5) * u; b.y = O[1] - .25 - .5 * u - 3.1 * u * u; b.z = z + .4 - 1.9 * u * u; b.vy = -3 - 9 * u; b.vz = 40; });
        blow(t, O[0], O[1] - 4, z);
      },
      // beside the wing, a little above; when the first one falls the eye goes down with it to the clouds
      cam(_, t) { const z = O[2] + 60 + V * t, b = S.set.b2[0], k = step(.55, 1.25, t), X = O[0] + .3, Y = O[1] - .3, Z = z - .4; S.look(O[0] + 8.5 - 1.5 * k, O[1] + 1.6 + .8 * k, z - 7.5 - 1.5 * k, mix(X, b ? b.x : X, k), mix(Y, b ? b.y + 1.2 : Y, k), mix(Z, b ? b.z : Z, k), 38 - 6 * k, wob(t, .008) + .05 * k); } },
    // ---------------------------------------------- 7. seen by the drone
    { id: 7, len: 2.2, drone: true,
      setup() { S.light({ stage: 'land', moon: [head + 2.3, .55, 3.6], hemi: 1.3, sat: 0, con: 1.35, haze: .1, exp: .82 }); ground(); S.snd('uav', .35); S.snd('bomb', 1.3, .7); },
      each(_, t) { site(1.2); const L = 2.05; for (const [d, s] of [[0, 1], [.1, -1]]) { const u = (t - (L - .85) - d) / .85; if (u <= 0 || u > 1) continue; const f = (k) => [door[0] + A[1] * s * .8 + (A[0] * 19 + A[1] * 15) * (1 - k), door[1] + 62 * (1 - k), door[2] - A[0] * s * .8 + (A[1] * 19 - A[0] * 15) * (1 - k)], p = f(u), q = f(Math.max(0, u - .22)); G.line(...q, ...p, .16, 1, 1, 1, 1.5); G.add(...p, .35, 1, 1, 1, 1.2); } if (t > L - .35) S.hush = .25; if (t > L) S.flash = Math.min(1, (t - L) / .05); },
      cam(_, t) { const y = -.5 + .17 * t, zoom = 1.42 - .42 * step(0, 1.6, t), r = 26 * (big ? 1.3 : 1), sh = .15 * PI / 180, h = head + y, x = T.x + Math.sin(h) * r, z = T.z + Math.cos(h) * r; S.look(x, T.y + 76, z, T.x + A[0] * T.r * .3, T.y + 1, T.z + A[1] * T.r * .3, (big ? 21 : 15) * zoom); S.cam.rotateX(wob(t * 5, sh)); S.cam.rotateY(wob(t * 6, sh, 3)); } },
    // ---------------------------------------------- 8. the hit
    { id: 8, len: 3.0,
      setup() {
        S.light({ stage: 'land', moon: [head + PI + .5, .4, 1.6], hemi: .8, haze: 1.2 }); ground(); const Q = big ? 60 : 48; S.set.q = Q; const c = at(Q, 14, 3);
        S.rocks.list.forEach((o, i) => { const g = at(Q - [5.5, 6.5, 9, 12][i], 14 - Q * .0 + [-2.9, 3.6, 5.2, -5.6][i]); o.visible = true; const y = Math.min(g[1], c[1] - 2.4); o.position.set(g[0], Math.max(g[1] - .2, y), g[2]); o.rotation.set(i * 1.3, i * 2.7, i); o.scale.set(...[[1.7, 1.25, 1.4], [2, 1.5, 1.7], [2.4, 1.5, 1.8], [1.9, 1.1, 1.5]][i]); });
        const F = S.fx, X = T.x, Y = T.y, Z = T.z; this.cam(S, 0); S.cam.updateMatrixWorld(); F.update(0, S.cam);      // effects are made for the distance of the camera: it has to stand there first
        F.explosion(door[0], door[1], door[2], 9, 'ground', 'concrete'); F.debris(door[0], door[1], door[2], 26, 0x6a5c48, 15); F.flash?.(door[0], door[1] + 2, door[2], 0xffc890, 14, 50, .3); S.jolts = [[.18, .55, .8], [1.05, .8, .9]]; S.snd('explosion_l', 1.3, .2); S.snd('collapse', .9, .55); S.snd('explosion_l', 1.6, 1.05); S.set.X = [X, Y, Z];
      },
      each(_, t, dt) {
        const F = S.fx, s = S.set, [X, Y, Z] = s.X; if (t > .1 && !s.r1) { s.r1 = 1; F.ring(door[0], Y + .3, door[2], T.r + 9, 0xcdb48c, .7); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; F.dust(X + Math.sin(a) * (T.r + 2), H(X + Math.sin(a) * (T.r + 2), Z + Math.cos(a) * (T.r + 2)), Z + Math.cos(a) * (T.r + 2), 3.4); } }
        if (t > .9 && !s.r2) { s.r2 = 1; F.explosion(X, Y + 2.5, Z, 12, 'ground', 'concrete'); F.debris(X, Y + 3, Z, 34, 0x3a332a, 19); const f = [Math.sin(front), Math.cos(front)]; for (let i = 0; i < 7; i++) F.fire(door[0] + f[0] * i * 1.1, door[1] + .2 * i, door[2] + f[1] * i * 1.1, 2.6 - i * .22); F.scrap?.(X, Y + 3, Z, 10, 12); if (s.T) { S.drop(s.T); s.T = null; } S.g.view.ruins = S.ruins; }
        if (t > .95) { s.f = (s.f || 0) - dt; if (s.f <= 0) { s.f = .07; const w = T.r * .5; F.smokePuff(X + (S.rnd() - .5) * w, Y + 3 + S.rnd() * 3, Z + (S.rnd() - .5) * w, 3 + S.rnd() * 2, .9, 4.2, 6); if (S.rnd() < .6) F.fire(X + (S.rnd() - .5) * w * 1.6, Y + .8, Z + (S.rnd() - .5) * w * 1.6, 1.9); } G.add(X, Y + 2.5, Z, 11, 1, .5, .2, .22 * step(.95, 1.1, t) * (.8 + .2 * S.rnd())); }
      },
      cam(_, t) { const c = at(S.set.q, 14, 3), l = at(0, 0); S.look(c[0], c[1], c[2], l[0], T.y + 4.6 + 1.6 * step(.8, 3, t), l[2], 36); } },
    // ---------------------------------------------- 9. home
    { id: 9, len: 2.6, cap: 'המטרה הושמדה. חוזרים הביתה',
      setup() {
        S.light({ stage: 'air', moon: [2.5, .5, 1.7], hemi: .7, con: 1.14, exp: .92 }); clouds(-34, { n: S.low ? 40 : 70, lift: [-5, 5], size: [13, 28], h: 6, hor: [.105, .088, .105], lit: [.19, .20, .27], dark: [.040, .048, .075], moon: [.5, .36, .28] }); S.set.a = fly({}); S.set.b = fly({}); wisps(10, [22, 10, 50], .05); S.snd('jet', .7); S.snd('explosion_m', .25, .9);
        const s = S.set.s = [O[0] + 92, O[1] - 38, O[2] + 40 + 520]; S.clouds.column(s[0], s[1], s[2], 62, 15);
      },
      each(_, t) {
        const z = O[2] + 40 + V * t, a = S.set.a, b = S.set.b, k = step(0, 2.6, t); put(a, O[0] + 2.2 + wob(t, .12, 1), O[1] + wob(t, .1, 2), z + 1.5 * k, 0, 0, wob(t, .06, 1) + .1 * (1 - k)); put(b, O[0] - 5 + wob(t, .12, 4), O[1] + 1.4 + wob(t, .1, 5), z + 6 + 1.5 * k, 0, 0, wob(t, .06, 6) + .16 * (1 - k)); burn(a, .6, 1.8); burn(b, .6, 1.8); lamps(a, t, 1.2); lamps(b, t + .45, 1.2); blow(t, O[0], O[1] + 1, z);
        const [X, Y, Z] = S.set.s; G.add(X, Y, Z, 20, 1, .42, .16, .5 + .08 * S.rnd(), 0, -1.6); G.add(O[0] - 160, O[1] - 20, z + 1900, 190, 1, .62, .42, .34, 0, -7);
      },
      cam(_, t) { const z = O[2] + 40 + V * t, k = step(0, 2.6, t); S.look(O[0] + .6, O[1] + 3.2 + .5 * k, z - 14 - 3.5 * k, O[0] - .3, O[1] - .4, z + 14, 30, wob(t, .006)); } },
  ];
  const pick = short ? [7, 8] : b2 ? [1, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9]; return shots.filter(s => (S.only || pick).includes(s.id));
}
