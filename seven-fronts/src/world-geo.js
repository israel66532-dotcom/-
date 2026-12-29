// "Land of Israel in miniature": turns the geography in mission.geo (src/israel.js: coast, lakes, river, borders, hills,
// cities, bases, fronts; map units) into the fields the terrain generator needs. No three.js; seeded and deterministic.
// Generic landscape only: no real landmarks, no real base layouts. (Part of the terrain generator: world agent's file.)
import { gnoise, fbm, smoothstep, clamp, lerp } from './world-noise.js';
import { cityPlans } from './cities.js';
import { ELEV, TINT } from './world-mapdata.js';

// real elevation (metres) and ground colour of the region, on the same projection as the map
const bytes = (b) => { const s = atob(b), o = new Uint8Array(s.length); for (let i = 0; i < o.length; i++) o[i] = s.charCodeAt(i); return o; };
let elevM = null, tintB = null;
// both cover -52 .. 292 in the units of the 240 map (src/israel.js projection at size 240); a larger map (K = size / 240) stretches them
const EN = 689, TN0 = 345, E0 = -52; let K = 1;
export function metres(x, z) {
  if (!elevM) { const b = bytes(ELEV); elevM = new Float32Array(EN * EN); for (let i = 0; i < elevM.length; i++) elevM[i] = (b[i * 2] + b[i * 2 + 1] * 256) * 3500 / 65535 - 500; }
  const u = clamp((x / K - E0) * 2, 0, EN - 1.001), v = clamp((z / K - E0) * 2, 0, EN - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * EN + i;
  return (elevM[k] * (1 - a) + elevM[k + 1] * a) * (1 - b) + (elevM[k + EN] * (1 - a) + elevM[k + EN + 1] * a) * b;
}
export const tintBytes = () => tintB || (tintB = bytes(TINT));      // 345 x 345 x 3, sRGB
export function tintAt(x, z) { const t = tintBytes(), i = clamp(Math.round(x / K - E0), 0, TN0 - 1), j = clamp(Math.round(z / K - E0), 0, TN0 - 1), k = (j * TN0 + i) * 3; return [t[k], t[k + 1], t[k + 2]]; }
const flat = (a) => { const o = []; for (const p of a) o.push(p[0], p[1]); return o; };
function chaikin(p, it, closed) {
  for (let k = 0; k < it; k++) {
    const o = [], n = p.length; if (!closed) o.push(p[0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = p[i], b = p[(i + 1) % n]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    if (!closed) o.push(p[n - 1]); p = o;
  }
  return p;
}
// min distance from (x,z) to a polyline [x,z,...] (closed: also the last-first edge)
export function distPoly(p, x, z, closed) {
  let best = 1e18; const n = p.length;
  for (let k = 0; k < (closed ? n : n - 2); k += 2) {
    const ax = p[k], az = p[k + 1], bx = p[(k + 2) % n], bz = p[(k + 3) % n], ex = bx - ax, ez = bz - az; let t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz; if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function inPoly(p, x, z) {
  let c = false; const n = p.length;
  for (let k = 0, j = n - 2; k < n; j = k, k += 2) { const az = p[k + 1], bz = p[j + 1]; if ((az > z) !== (bz > z) && x < (p[j] - p[k]) * (z - az) / (bz - az) + p[k]) c = !c; }
  return c;
}
function resample(p, step) {      // flat [x,z,...] -> flat, points `step` apart (keeps the last point)
  const o = [p[0], p[1]]; let acc = 0;
  for (let i = 0; i + 3 < p.length; i += 2) { let ax = p[i], az = p[i + 1]; const bx = p[i + 2], bz = p[i + 3]; let L = Math.hypot(bx - ax, bz - az); while (acc + L >= step) { const t = (step - acc) / L; ax += (bx - ax) * t; az += (bz - az) * t; o.push(ax, az); L = Math.hypot(bx - ax, bz - az); acc = 0; } acc += L; }
  const lx = p[p.length - 2], lz = p[p.length - 1]; if (Math.hypot(lx - o[o.length - 2], lz - o[o.length - 1]) > step * 0.4) o.push(lx, lz);
  return o;
}
const bl = (x, z, cx, cz, rx, rz, rot) => { const dx = x - cx, dz = z - cz, c = Math.cos(rot), s = Math.sin(rot), u = (dx * c + dz * s) / rx, v = (-dx * s + dz * c) / rz; return Math.exp(-(u * u + v * v)); };

// Where the game stands the houses of its towns and villages (src/sim.js setup): a ring round the centre, each house slid
// round the ring off the reserved airfields, then moved to the nearest free footprint if the headquarters, a supply pile or an
// earlier house is in the way (ground itself is taken as free: the generator levels it afterwards).
// Returns [x, z, 1 for a village, centre x, centre z] in the game's order, snapped like its 6 x 6 houses.
export function houseTargets(mission) {
  const out = [], F = mission.fields || [], TAU = Math.PI * 2, SIZE = mission.size || 240, N = SIZE / 2, occ = new Uint8Array(N * N);
  const onField = (x, z) => F.some((f) => Math.abs(x - f[0]) < 17 && Math.abs(z - f[1]) < 13);
  const snap = (v, w) => Math.min(SIZE - w / 2 - 2, Math.max(w / 2 + 2, Math.round((v - w / 2) / 2) * 2 + w / 2));
  const each = (x, z, w, d, cb) => { for (let b = z - d / 2 + 1; b < z + d / 2; b += 2) for (let a = x - w / 2 + 1; a < x + w / 2; a += 2) if (cb(a, b)) return true; return false; };
  const fits = (x, z) => !each(x, z, 6, 6, (a, b) => a < 2 || b < 2 || a > SIZE - 2 || b > SIZE - 2 || occ[(b / 2 | 0) * N + (a / 2 | 0)] === 1);
  const take = (x, z, w, d) => { each(x, z, w, d, (a, b) => { if (a >= 0 && b >= 0 && a < SIZE && b < SIZE) occ[(b / 2 | 0) * N + (a / 2 | 0)] = 1; return false; }); };
  if (mission.player) take(snap(mission.player[0], 12), snap(mission.player[1], 12), 12, 12);
  for (const p of mission.piles || []) take(snap(p[0], 6), snap(p[1], 6), 6, 6);
  const ring = (list, vill) => {
    for (const [cx, cz, n] of list || []) for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (vill ? cz : cx), r = (vill ? 9 : 11) + (i % 2) * 3;
      for (let j = 0; j < 24; j++) {
        const b = a + Math.ceil(j / 2) * (j % 2 ? 0.3 : -0.3), hx = cx + Math.cos(b) * r, hz = cz + Math.sin(b) * r; if (onField(hx, hz)) continue;
        let x = snap(hx, 6), z = snap(hz, 6);
        for (let q = 0; q < 14 && !fits(x, z); q++) { const t = q * 2.4, X = snap(x + Math.cos(t) * q, 6), Z = snap(z + Math.sin(t) * q, 6); if (fits(X, Z)) { x = X; z = Z; break; } }
        take(x, z, 6, 6); out.push([x, z, vill, cx, cz]); break;
      }
    }
  };
  ring(mission.towns, 0); ring(mission.vill, 1);
  return out;
}

export function makeGeo(mission, seed, size = 240) {
  const g = mission.geo, B = g.borders; K = size / 240;
  const EDGE = size + 12, FAR = size + 22;               // just outside the map
  // ---- water bodies: 0 Mediterranean (west of the coast line), 1 Red Sea gulf, 2 Kinneret, 3 Dead Sea
  const c0 = g.coast[0], c1 = g.coast[1], cn = g.coast[g.coast.length - 1], cm = g.coast[g.coast.length - 2];
  const north = [c0[0] + (c0[0] - c1[0]) / (c1[1] - c0[1]) * (c0[1] + 104), -104], west = [-104, cn[1] + (cn[1] - cm[1]) / (cm[0] - cn[0]) * (cn[0] + 104)];
  const med = flat(chaikin([north].concat(g.coast, [west]), 2, false)), medPoly = med.concat([-130, size + 200, -130, -130]);
  const rs = g.redSea, red = flat(chaikin([rs[0], rs[1], rs[2], [rs[2][0] + 8 * K, EDGE], [140 * K, size + 110], [66 * K, size + 110], [rs[0][0] - 7 * K, EDGE]], 1, true));
  const kin = flat(chaikin(g.kinneret.slice(), 2, true)), dead = flat(chaikin(g.deadSea.slice(), 2, true));
  const bodies = [[medPoly, med, false], [red, red, true], [kin, kin, true], [dead, dead, true]];
  const bbox = bodies.map(([poly]) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < poly.length; k += 2) { x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); z0 = Math.min(z0, poly[k + 1]); z1 = Math.max(z1, poly[k + 1]); } return [x0, x1, z0, z1]; });
  const geo = { body: 0 };
  // town beaches: along a city by the sea the sand reaches out from the coast line of the mission. line: the old shore, smoothed, one unit apart;
  // sea(i): unit vector to the water there; rocks: breakwaters and the mole, [[x, z, ...], ...] (built into the height map, scanned rocks on top)
  const beaches = []; (mission.cities || []).forEach((c, i) => {
    const share = c.beach !== undefined ? +c.beach : c.mix === 'metro' ? 1 : 0; if (!(share > 0)) return; const pl = cityPlans(mission)[i]; let z0 = 1e9, z1 = -1e9;
    for (const l of pl.lots) if (distPoly(med, l.x, l.z, false) < 42) { z0 = Math.min(z0, l.z - 5); z1 = Math.max(z1, l.z + 5); } for (const e of mission.econ || []) if (e.k === 'cport' && Math.abs(e.x - c.x) < 160) { if (e.z > c.z) z1 = Math.min(z1, e.z - 46); else z0 = Math.max(z0, e.z + 46); } if (z1 - z0 < 30) return;
    const run = []; for (let k = 0; k < med.length; k += 2) if (med[k + 1] > z0 - 40 && med[k + 1] < z1 + 40) run.push(med[k], med[k + 1]); if (run.length < 8) return;
    let p = resample(run, 1); for (let it = 0; it < 3; it++) { const q = p.slice(), n = p.length >> 1; for (let k = 0; k < n; k++) { const r = Math.min(7, k, n - 1 - k); let x = 0, z = 0; for (let j = k - r; j <= k + r; j++) { x += q[j * 2]; z += q[j * 2 + 1]; } p[k * 2] = x / (2 * r + 1); p[k * 2 + 1] = z / (2 * r + 1); } }
    const n = p.length >> 1, sea = (k) => { const a = Math.max(0, k - 3), b = Math.min(n - 1, k + 3), x = p[b * 2] - p[a * 2], z = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(x, z) || 1, s = inPoly(medPoly, p[k * 2] + z / l * 6, p[k * 2 + 1] - x / l * 6) ? 1 : -1; return [z / l * s, -x / l * s]; };
    const at = (k, o) => { const j = Math.max(0, Math.min(n - 1, Math.round(k))), s = sea(j); return [p[j * 2] + s[0] * o, p[j * 2 + 1] + s[1] * o]; }, w = 25 * share, rocks = []; let a = 0, b = n - 1; while (a < n && p[a * 2 + 1] < z0) a++; while (b > 0 && p[b * 2 + 1] > z1) b--;
    if (a > b) { const t = a; a = b; b = t; }
    const mole = Math.round(a + (b - a) * 0.36);
    if (share > 0.6) {
      const m0 = at(mole, w - 7), m1 = at(mole, w + 27), s = sea(mole), t = [-s[1], s[0]], line = []; for (let k = 0; k <= 12; k++) line.push(m0[0] + (m1[0] - m0[0]) * k / 12, m0[1] + (m1[1] - m0[1]) * k / 12);
      rocks.push({ pts: line, r: 1.7, mole: 1 }, { pts: [m1[0] - t[0] * 9 - s[0] * 2, m1[1] - t[1] * 9 - s[1] * 2, m1[0], m1[1], m1[0] + t[0] * 8 - s[0] * 1.5, m1[1] + t[1] * 8 - s[1] * 1.5], r: 1.9 });
      for (let k = a + 8; k < b - 4; k += 27) if (Math.abs(k + 8 - mole) > 22) { const q = []; for (let j = 0; j <= 15; j += 3) { const e = at(k + j, w + 17 - 1.6 * Math.sin(j / 15 * Math.PI)); q.push(e[0], e[1]); } rocks.push({ pts: q, r: 1.8 }); }
    }
    beaches.push({ i, w, line: p, n, a, b, z0, z1, at, sea, mole, rocks });
  });
  geo.beaches = beaches;
  geo.farShore = { north, west, red: [103 * K, 37 * K] };      // where the shores leave the generated area (src/world-far.js)
  // how far the sand of a town beach reaches out at x, z, where the coast line of the mission is d away
  const advance = (x, z, d) => { let v = 0; for (const b of beaches) { if (z < b.z0 - 30 || z > b.z1 + 30) continue; v = Math.max(v, b.w * smoothstep(b.z0 - 24, b.z0 + 4, z) * (1 - smoothstep(b.z1 - 4, b.z1 + 24, z)) * (1 - smoothstep(b.w + 26, b.w + 90, -d)) * (1 - smoothstep(30, 60, d))); } return v; };
  // signed distance to the nearest shore (land positive); geo.body = which water it belongs to
  function coastRaw(x, z) {
    let d = 1e9, id = 0;
    for (let b = 0; b < 4; b++) {
      const bb = bbox[b], far = Math.max(bb[0] - x, x - bb[1], bb[2] - z, z - bb[3]); if (far > d || far > 60) { if (far < d) { d = far; id = b; } continue; }
      const q = distPoly(bodies[b][1], x, z, bodies[b][2]), s = inPoly(bodies[b][0], x, z) ? -q : q; if (s < d) { d = s; id = b; }
    }
    geo.body = id; geo.adv = 0; if (id === 0 && beaches.length) { geo.adv = advance(x, z, d); d += geo.adv; } const k = id >= 2 ? 0.45 : 1 - 0.75 * smoothstep(4, 18, geo.adv);
    return d + k * (1.3 * gnoise(x / 17, z / 17, seed + 14) + 0.5 * gnoise(x / 6.5, z / 6.5, seed + 15));
  }
  const cen = (p) => { let x = 0, z = 0; for (let k = 0; k < p.length; k += 2) { x += p[k] * 2 / p.length; z += p[k + 1] * 2 / p.length; } return [x, z]; };
  const deadC = cen(dead), kinC = cen(kin);
  // the river, with small meanders; it runs through the lake and ends in the Dead Sea
  const river = (() => { const p = resample(flat(chaikin(g.jordan.slice(), 2, false)), 2), o = []; for (let k = 0; k < p.length; k += 2) { const a = Math.max(0, k - 2), b = Math.min(p.length - 2, k + 2), tx = p[b] - p[a], tz = p[b + 1] - p[a + 1], l = Math.hypot(tx, tz) || 1, m = 1.5 * gnoise(k / 9, 4.1, seed + 610) * Math.min(1, k / 8, (p.length - 2 - k) / 8); o.push(p[k] - tz / l * m, p[k + 1] + tx / l * m); } return o; })();
  const ar = B.jordan.filter((p) => p[1] >= deadC[1] + 4);                                  // the Arava frontier
  const rift = flat(chaikin([[g.jordan[0][0], 8]].concat(g.jordan, [[deadC[0], deadC[1] - 8], [deadC[0] - 3, deadC[1] + 12]], ar.map((p) => [p[0] - 2.5, p[1] - 1.5])), 2, false));

  // ---- countries: 0 home, 1 lebanon, 2 syria, 3 jordan, 4 egypt, 5 gaza pocket
  const jb = B.jordan, jordanPoly = flat(jb.concat([[jb[jb.length - 1][0] + 8, EDGE], [FAR, EDGE], [FAR, jb[0][1] + 5]]));
  const eb = B.egypt, egyptPoly = flat(eb.concat([[cn[0] - 14, cn[1] + 4], [-14, EDGE], [eb[0][0], EDGE]]));
  const lb = B.lebanon, lebPoly = flat(lb.concat([[lb[lb.length - 1][0], -14], [lb[0][0] - 14, -14]]));
  const sb = B.syria, syrPoly = flat(sb.concat([[FAR, sb[sb.length - 1][1] + 5], [FAR, -14], [sb[0][0], -14]]));
  const gb = B.gaza, cst = g.coast.filter((p) => p[1] > gb[0][1] - 6 && p[1] < gb[gb.length - 1][1]).reverse(), gazaPoly = flat(gb.concat(cst));
  const gazaC = cen(gazaPoly), gAx = (() => { const a = gb[1], b = gb[2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; })();
  const rawCountry = (x, z) => inPoly(jordanPoly, x, z) ? 3 : inPoly(egyptPoly, x, z) ? 4 : inPoly(gazaPoly, x, z) ? 5 : inPoly(lebPoly, x, z) ? 1 : inPoly(syrPoly, x, z) ? 2 : 0;
  let home = [], pocket = [], open = [];            // [x, z, r] discs: home ground that reaches over a quiet border; enemy ground of the pocket; other enemy positions
  const inDiscs = (a, x, z) => { for (let i = 0; i < a.length; i += 3) { const dx = x - a[i], dz = z - a[i + 1]; if (dx * dx + dz * dz < a[i + 2] * a[i + 2]) return true; } return false; };
  const country = (x, z) => { const c = rawCountry(x, z); if (c === 0) return inDiscs(pocket, x, z) ? 5 : 0; if (c >= 3 && inDiscs(home, x, z)) return 0; return c; };
  const foreign = (x, z) => (inPoly(jordanPoly, x, z) || inPoly(egyptPoly, x, z)) && !inDiscs(home, x, z) && !inDiscs(pocket, x, z) && !inDiscs(open, x, z);
  const allBorders = [flat(lb), flat(sb), flat(jb), flat(eb), flat(gb)];
  const borderRawD = (x, z) => { let d = 1e9; for (const p of allBorders) d = Math.min(d, distPoly(p, x, z, false)); return d; };

  // ---- relief: mountain masses [x, z, rx, rz, rotation, amplitude]
  const hl = g.hills, hill = (i) => [hl[i][1] / K, hl[i][2] / K];      // (land cover below is written in the units of the 240 map)
  const galil = hill(0), hermon = hill(1), carmel = hill(2), golan = hill(3), shomron = hill(4), yehuda = hill(5), negev = hill(6);
  const eilat = g.cities[g.cities.length - 1];
  // height of the real land in map units, exaggerated so that it reads from above: 1000 m stand 8.5 units high at hills = 10, 15 on the large map
  const LIFT = K > 1 ? 15 : 8.5, lift = (m) => m <= 0 ? 0 : LIFT * Math.pow(m / 1000, 0.94);
  const elev = (x, z, hills) => lift(metres(x, z)) * hills / 10;
  // rocky, broken ground (the generator's mountain mask) is where the real relief is steep
  const amp = (x, z) => {
    let mn = 1e9, mx = -1e9; for (let k = 0; k < 9; k++) { const m = lift(metres(x + (k % 3 - 1) * 2.6, z + ((k / 3 | 0) - 1) * 2.6)); if (m < mn) mn = m; if (m > mx) mx = m; }
    return clamp((mx - mn) / (LIFT * 0.61), 0, 1.1) + 0.06 * fbm(x / 21, z / 21, 2, seed + 602);
  };
  const plateau = (x, z) => smoothstep(golan[0] - 15, golan[0] - 5, x + 2.5 * gnoise(z / 14, 1.5, seed + 604)) * (1 - smoothstep(golan[1] + 16, golan[1] + 24, z + 0.25 * (x - golan[0])));
  const hermonTop = hermon;
  // real elevation on top of the plain; the floor of the rift stays low and open along the river and the lakes
  const shape = (x, z, h, hills) => {
    h += elev(x, z, hills);
    const rd = distPoly(rift, x, z, false), tight = smoothstep(deadC[1] - 30 * K, deadC[1] - 10 * K, z);
    return lerp(h, 1.0 + 0.25 * gnoise(x / 9, z / 9, seed + 603) + 0.012 * rd, 0.94 * (1 - smoothstep((3 - tight) * K, (10 - 3 * tight) * K, rd)));
  };

  // ---- land cover by region
  const arid = (x, z) => {
    let a = lerp(0.04, 0.46, smoothstep(34, 150, z));                                                      // Mediterranean gradient, north to south
    a = lerp(a, 1, smoothstep(140, 192, z));                                                               // the Negev
    a = Math.max(a, 0.92 * smoothstep(yehuda[0] + 14, yehuda[0] + 30, x) * smoothstep(92, 122, z));        // rain shadow: Judean desert, lower valley
    a = Math.max(a, 0.55 * smoothstep(golan[0] - 28, golan[0] - 20, x) * smoothstep(70, 92, z));
    a = Math.max(a, 0.7 * smoothstep(206, 240, x) * smoothstep(20, 80, z));                                // steppe east of the plateau
    const t = tintAt(x * K, z * K), bright = smoothstep(105, 185, 0.3 * t[0] + 0.59 * t[1] + 0.11 * t[2]);           // pale ground in the satellite picture is bare ground
    return clamp(0.5 * a + 0.5 * bright + 0.05 * gnoise(x / 23, z / 23, seed + 607), 0, 1);
  };
  const veg = (x, z) => clamp(0.86 - 0.84 * arid(x, z), 0, 1);
  const sand = (x, z) => clamp(0.85 * smoothstep(176, 204, z) * (1 - smoothstep(92, 112, x)) + 0.8 * bl(x, z, 56, 184, 22, 14, 0.7) + 0.5 * bl(x, z, 20, 200, 40, 26, 0.3), 0, 1);
  const C1 = (c) => [c[0], c[1] / K, c[2] / K], nb = C1(g.bases[0]), beer = g.cities[5] ? C1(g.cities[5]) : [0, 87, 170], kir = C1(g.cities[0]);
  const farm = (x, z, dc) => clamp(1.25 * bl(x, z, nb[1], nb[2], 24, 10, -0.45) + 0.95 * smoothstep(6, 11, dc) * (1 - smoothstep(22, 32, dc)) * smoothstep(60, 72, z) * (1 - smoothstep(150, 162, z))
    + bl(x, z, kir[1] + 6, kir[2] + 2, 6, 12, 0) + 0.9 * bl(x, z, golan[0] - 30, golan[1] + 40, 5, 10, 0) + 0.8 * bl(x, z, beer[1] - 12, beer[2] - 9, 15, 8, 0.4) + 0.6 * bl(x, z, golan[0] - 2, golan[1] + 2, 6, 9, 0), 0, 1.25);
  const forest = (x, z) => 0.5 * (bl(x, z, galil[0] - 5, galil[1], 24, 13, 0.1) + bl(x, z, carmel[0] - 2.8, carmel[1] + 16.5, 12, 6, 1.2) + 0.8 * bl(x, z, yehuda[0] + 6, yehuda[1] + 8, 9, 9, 0.2) + 0.5 * bl(x, z, shomron[0] + 9, shomron[1], 8, 18, 0)) - 0.9 * smoothstep(0.45, 0.75, arid(x, z));
  const terrace = (x, z) => smoothstep(46, 58, z) * (1 - smoothstep(166, 178, x)) * (1 - smoothstep(162, 176, z)) * (1 - smoothstep(0.5, 0.75, arid(x, z)));
  const oasis = (x, z) => z > 188 && Math.abs(x - 152 + (z - 190) * 1.05) < 8 || Math.abs(x * K - deadC[0]) < 26 * K && Math.abs(z * K - deadC[1]) < 34 * K && distPoly(dead, x * K, z * K, true) < 6 * K;
  const TN = [0.55, 0.16, 0.29, 0], TH = [0.36, 0.2, 0.44, 0], TC = [0.36, 0.3, 0.24, 0.1], TD = [0.1, 0, 0.9, 0], TO = [0, 0, 0.1, 0.9];   // pine, cypress, olive, palm. Date palms only by the Dead Sea, in the Arava and round the gulf
  const trees = (x, z, dc) => { const a = arid(x, z); return a > 0.6 ? oasis(x, z) ? TO : TD : dc < 24 && z > 66 ? TC : z < 94 ? TN : TH; };
  const flavour = (x, z) => { if (plateau(x, z) > 0.5 && z > hermon[1] + 6) return 'basalt'; const a = arid(x, z); return a > 0.62 ? 'desert' : a > 0.43 ? 'steppe' : z < 96 ? 'green' : 'coast'; };
  const beachW = (id, z) => id === 0 ? lerp(5, 12, smoothstep(84, 130, z)) : id === 1 ? 5 : id === 2 ? 2.2 : 0;       // sand width by water body
  // weights for the ground shader: [aridity, basalt, red sandstone, salt (-)]
  const biome4 = (x, z) => {
    const a = arid(x, z), bas = plateau(x, z) * smoothstep(hermon[1] + 5, hermon[1] + 14, z);
    let red = 0.85 * smoothstep(204, 226, z) * (0.7 + 0.3 * gnoise(x / 13, z / 13, seed + 608)) + 0.6 * bl(x, z, 172, 214, 30, 30, 0);
    const mx = x * K, mz = z * K; let salt = 0; if (Math.abs(mx - deadC[0]) < 30 * K && Math.abs(mz - deadC[1]) < 38 * K) { const q = distPoly(dead, mx, mz, true); salt = inPoly(dead, mx, mz) ? 1 - smoothstep(0, 2.5, q) : 1 - smoothstep(0.5, 5 + 1.5 * K, q); }
    return [a, bas, clamp(red, 0, 1), -salt];
  };

  // ---- sites: bases, cities, fronts that the mission does not already list
  const clearOf = (x, z) => Math.min(coastRaw(x, z) + 6, borderRawD(x, z), distPoly(river, x, z, false) + 1);     // (towns may stand on the shore)
  const townR = (x, z) => clamp(Math.min(borderRawD(x, z), distPoly(river, x, z, false) + 1) - 3, 11, 15);
  const relax = (x, z, want, maxMove) => {          // walk towards open ground: away from shores, borders and the river
    const x0 = x, z0 = z;
    for (let it = 0; it < 24; it++) { const c = clearOf(x, z); if (c >= want) break; const gx = clearOf(x + 1, z) - clearOf(x - 1, z), gz = clearOf(x, z + 1) - clearOf(x, z - 1), l = Math.hypot(gx, gz); if (l < 1e-4) break; const nx = x + gx / l * 0.7, nz = z + gz / l * 0.7; if (Math.hypot(nx - x0, nz - z0) > maxMove) break; x = nx; z = nz; }
    return [x, z, clearOf(x, z)];
  };
  const extraSites = (sites) => {
    const out = [], near = (x, z, r, kinds) => sites.concat(out).some((s) => kinds.indexOf(s.kind) >= 0 && Math.hypot(s.x - x, s.z - z) < r);
    for (const b of g.bases) if (!near(b[1], b[2], 14, ['player', 'base'])) out.push({ kind: 'base', key: 'base', x: b[1], z: b[2], r0: 23, r1: 29, h: 0, civ: true });
    for (const c of g.cities) if (!near(c[1], c[2], 12, ['town', 'vill'])) { const p = relax(c[1], c[2], 13.5, 7.5), r0 = clamp(p[2] - 1, 10, 12.5); out.push({ kind: 'town', key: 'city', x: +p[0].toFixed(1), z: +p[1].toFixed(1), r0, r1: r0 + 6, h: 0, civ: true, gx: c[1], gz: c[2] }); }
    for (const f of g.fronts) {                                                           // (a front the mission already populates needs no pad of its own)
      if (sites.some((q) => q.kind === 'foe' && Math.hypot(q.x - f[1], q.z - f[2]) < 22)) continue;
      const d = coastRaw(f[1], f[2]);
      if (d > 14) { out.push({ kind: 'front', key: 'front', x: f[1], z: f[2], r0: 19, r1: 25, h: 0 }); continue; }
      // a front on the shore: a pocket of three discs along the strip, so that several buildings fit
      const cx = (f[1] + gazaC[0]) / 2, cz = (f[2] + gazaC[1]) / 2;
      for (const k of [0, -10 * K, 10 * K]) out.push({ kind: 'front', key: 'front', x: +(cx + gAx[0] * k).toFixed(1), z: +(cz + gAx[1] * k).toFixed(1), r0: 12, r1: 18, h: 0, sub: k !== 0 });
    }
    return out;
  };
  // ---- border lines: fenced fronts (lebanon, syria, gaza) and quiet frontiers (egypt, the Arava)
  const line = (pts) => resample(flat(chaikin(pts.slice(), 2, false)), 4);
  const fences = { lebanon: line(lb), syria: line(sb), gaza: line(gb) }, quiet = { egypt: line(eb), arava: line(ar) };
  const isHome = (s) => s.kind === 'player' || s.kind === 'base' || s.kind === 'town' || s.kind === 'vill' || s.kind === 'pile' || s.kind === 'house' || s.kind === 'field' || s.kind === 'gate';
  // unit vector from a site (its centre, or the nearest point of its rectangle) to a point, and the distance
  const away = (s, x, z) => {
    const dx = x - s.x, dz = z - s.z;
    if (s.hx) { const qx = Math.abs(dx) - s.hx, qz = Math.abs(dz) - s.hz; if (qx <= 0 && qz <= 0) return qx > qz ? [dx < 0 ? -1 : 1, 0, qx] : [0, dz < 0 ? -1 : 1, qz]; const ex = Math.max(qx, 0) * (dx < 0 ? -1 : 1), ez = Math.max(qz, 0) * (dz < 0 ? -1 : 1), l = Math.hypot(ex, ez) || 1e-3; return [ex / l, ez / l, l]; }
    const l = Math.hypot(dx, dz) || 1e-3; return [dx / l, dz / l, l];
  };
  const needOf = (s, slack) => s.kind === 'house' ? 6.5 : s.kind === 'gate' ? 0 : s.kind === 'field' ? 3.5 : s.r0 + (isHome(s) ? 4 : 5) + slack;
  // keep the lines clear of the pads: they bow around towns and bases on one side and enemy ground on the other
  const bow = (pts, sites) => {
    const o = pts.slice();
    for (let it = 0; it < 3; it++) {
      for (let k = 0; k < o.length; k += 2) for (const s of sites) { if (s.kind === 'edge' || s.plan) continue; const need = needOf(s, 0.5), v = away(s, o[k], o[k + 1]); if (v[2] < need) { o[k] += v[0] * (need - v[2]); o[k + 1] += v[1] * (need - v[2]); } }
      const t = o.slice(); for (let k = 2; k < o.length - 2; k += 2) { o[k] = t[k] * 0.5 + (t[k - 2] + t[k + 2]) * 0.25; o[k + 1] = t[k + 1] * 0.5 + (t[k - 1] + t[k + 3]) * 0.25; }
    }
    for (let k = 0; k < o.length; k += 2) for (const s of sites) { if (s.kind === 'edge' || s.plan) continue; const need = needOf(s, 0), v = away(s, o[k], o[k + 1]); if (v[2] < need) { o[k] += v[0] * (need - v[2]); o[k + 1] += v[1] * (need - v[2]); } }
    return resample(o, 4);
  };
  // which side of a line is home: +1 = the normal (-dz, dx)
  const homeSide = (pts) => { let v = 0; for (let k = 2; k < pts.length - 2; k += 2) { const nx = -(pts[k + 3] - pts[k - 1]), nz = pts[k + 2] - pts[k - 2], l = Math.hypot(nx, nz) || 1, a = rawCountry(pts[k] + nx / l * 5, pts[k + 1] + nz / l * 5), b = rawCountry(pts[k] - nx / l * 5, pts[k + 1] - nz / l * 5); if (a === 0 && b !== 0) v++; else if (b === 0 && a !== 0) v--; } return v >= 0 ? 1 : -1; };
  const sides = { lebanon: homeSide(fences.lebanon), syria: homeSide(fences.syria), gaza: homeSide(fences.gaza), egypt: homeSide(quiet.egypt), arava: homeSide(quiet.arava) };
  const offset = (pts, off) => { const o = []; for (let k = 0; k < pts.length; k += 2) { const a = Math.max(0, k - 2), b = Math.min(pts.length - 2, k + 2); const nx = -(pts[b + 1] - pts[a + 1]), nz = pts[b] - pts[a], l = Math.hypot(nx, nz) || 1; o.push(pts[k] + nx / l * off, pts[k + 1] + nz / l * off); } return o; };
  // called once the site list is complete: final frontier lines and the ground each side holds
  const setSites = (all) => {
    // (the streets of a planned city keep the lines away like its houses do)
    const sites = all.concat(all.filter((s) => s.plan).flatMap((s) => s.plan.streets.flatMap((q) => q.pts.map((p) => ({ kind: 'house', x: p[0], z: p[1], r0: 4.7 })))));
    home = []; pocket = []; open = [];
    for (const s of sites) {
      if (s.plan) continue;                                                      // (its lots count one by one)
      if (s.kind === 'area') { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) home.push(s.x + i * s.hx * 0.66, s.z + j * s.hz * 0.66, 17); }
      else if (s.kind === 'field') { for (const q of [-8, 0, 8]) home.push(s.x + q, s.z, 12.5); }            // (a rectangle: three discs cover it)
      else if (s.kind === 'house') home.push(s.x, s.z, 7.7);
      else if (s.kind === 'gate') continue;
      else if (isHome(s) && s.kind !== 'pile') home.push(s.x, s.z, s.r0 + 3);
      else if ((s.kind === 'front' || s.kind === 'foe') && (inPoly(gazaPoly, s.x, s.z) || distPoly(gazaPoly, s.x, s.z, true) < 16)) pocket.push(s.x, s.z, s.r0 + 4.5);
      else if (s.kind === 'front' || s.kind === 'foe') open.push(s.x, s.z, s.r0 + 4.5);                  // an enemy position is never scenery-only ground
    }
    // the river gives way to every pad (its bed and banks reach 3.3 either side); it keeps its course through the lakes
    for (let it = 0; it < 4; it++) {
      for (let k = 0; k < river.length; k += 2) for (const s of sites) { if (s.kind === 'edge' || s.kind === 'gate' || s.plan) continue; const need = s.r0 + (it < 3 ? 4.6 : 4.2), v = away(s, river[k], river[k + 1]); if (v[2] < need) { river[k] += v[0] * (need - v[2]); river[k + 1] += v[1] * (need - v[2]); } }
      if (it < 3) { const t = river.slice(); for (let k = 2; k < river.length - 2; k += 2) { river[k] = t[k] * 0.5 + (t[k - 2] + t[k + 2]) * 0.25; river[k + 1] = t[k + 1] * 0.5 + (t[k - 1] + t[k + 3]) * 0.25; } }
    }
    for (const k in fences) geo.fences[k] = bow(fences[k], sites);
    for (const k in quiet) geo.quiet[k] = bow(quiet[k], sites);
    geo.lines = []; for (const k in geo.fences) geo.lines.push(geo.fences[k]); for (const k in geo.quiet) geo.lines.push(geo.quiet[k]); geo.lines.push(resample(flat(jb.filter((p) => p[1] <= deadC[1] + 4)), 4));
  };
  const S = (f) => (x, z, dc) => f(x / K, z / K, dc === undefined ? dc : dc / K);
  const borderD = (x, z) => { let d = 1e9; for (const p of geo.lines) d = Math.min(d, distPoly(p, x, z, false)); return d; };
  return Object.assign(geo, { coastRaw, river, riverD: (x, z) => distPoly(river, x, z, false), amp, shape, arid: S(arid), veg: S(veg), sand: S(sand), farm: S(farm), forest: S(forest), terrace: S(terrace), trees: S(trees), flavour: S(flavour), beachW: (id, z) => beachW(id, z / K), biome4: S(biome4), snowY: (hills) => 1.55 + lift(1750) * hills / 10,
    country, foreign, extraSites, setSites, townR, clearOf, fences: {}, quiet: {}, lines: [], sides, offset, elev, borderD, deadC, kinC, golan, hermon, plateau: S(plateau) });
}
