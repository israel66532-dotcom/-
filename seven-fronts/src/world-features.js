// Theatre dressing for the terrain generator (no three.js here): feature sites, small height edits (craters, canal, quay,
// tunnel portals), instanced props with nav blocking, ground marks (tyre tracks, paths, stains, debris) and night light pools.
// Original layouts only; everything is seeded and deterministic.
import { BLDS } from './data.js';
import { fillBlocks, wide, halfRoad, halfStreet, inLot, local, yardPlan, yardHard, yardAreas } from './world-streets.js';
import { hash2f, gnoise, smoothstep, clamp, lerp, mulberry32 } from './world-noise.js';
import { distPoly } from './world-geo.js';

// wartime: the streets are empty; cars stand only in the car parks
const KERB_CARS = false;

export const PSTRIDE = 13;   // x, y, z, yaw, sx, sy, sz, pitch (or rise for spans), r, g, b, rank, block radius
const CELL = 2, FMARG = 40, WX0 = -FMARG, C0 = -104, TAU = 6.2831853;
export let LN = 321;         // light-pool texture: 1 u texels over the detail window
let MAP = 240, NAV = 120, NN = NAV * NAV, HN = 897, WN = 641, WN2 = WN * WN, CN = 225, CS = 2, HS = 0.5, W0 = 128;       // sizes of the current world (world-terrain.js setMapSize)
export function setFeatureSize(size) { MAP = size; NAV = size / 2; NN = NAV * NAV; HS = size > 300 ? 1 : 0.5; W0 = 64 / HS; HN = (size + 208) / HS + 1; WN = (size + 80) / HS + 1; WN2 = WN * WN; CS = HS * 4; CN = (size + 208) / CS + 1; LN = size + 81; }
const WH = [1, 1, 1];
const wIdx = (x, z) => clamp(Math.round((z - WX0) / HS), 0, WN - 1) * WN + clamp(Math.round((x - WX0) / HS), 0, WN - 1);
const cellOf = (x, z) => clamp(z / CELL | 0, 0, NAV - 1) * NAV + clamp(x / CELL | 0, 0, NAV - 1);
const inMap = (x, z, m) => x > m && z > m && x < MAP - m && z < MAP - m;
const cbil = (a, x, z) => { let fx = clamp((x - C0) / CS, 0, CN - 1.001), fz = clamp((z - C0) / CS, 0, CN - 1.001); const i = fx | 0, j = fz | 0; fx -= i; fz -= j; const c = j * CN + i; return (a[c] * (1 - fx) + a[c + 1] * fx) * (1 - fz) + (a[c + CN] * (1 - fx) + a[c + CN + 1] * fx) * fz; };

// ---------------------------------------------------------------- extra flat sites (get pads and roads like the mission sites)
export function featureSites(mission, biome, sites, coastDist, seed, seaPts, seaSide) {
  const out = [], P = sites[0];
  const clear = (x, z) => { let m = 1e9; for (const s of sites) m = Math.min(m, Math.hypot(x - s.x, z - s.z) - s.r1); for (const s of out) m = Math.min(m, Math.hypot(x - s.x, z - s.z) - s.r1); return m; };
  const pick = (r1, score, x0 = 30, x1 = 210, z0 = 30, z1 = 210) => {
    let best = null, bs = -1e9;
    for (let z = z0; z <= z1; z += 6) for (let x = x0; x <= x1; x += 6) { const c = clear(x, z) - r1; if (c < 9 || coastDist(x, z) < r1 + 12) continue; const s = score(x, z, c) + 3 * hash2f(x, z, seed + 700); if (s > bs) { bs = s; best = [x, z]; } }
    return best;
  };
  const add = (key, p, r0, r1, extra) => { if (p) out.push(Object.assign({ kind: 'feat', key, x: p[0], z: p[1], r0, r1, h: 0 }, extra || {})); };
  const dP = (x, z) => Math.hypot(x - P.x, z - P.z);
  if (biome === 'desert') add('oil', pick(27, (x, z, c) => Math.min(c, 30) - 0.12 * Math.abs(dP(x, z) - 105)), 15, 27);
  if (biome === 'steppe') add('farm', pick(21, (x, z, c) => Math.min(c, 16) - 0.2 * Math.abs(dP(x, z) - 52), Math.min(200, P.x - 20), 224, 24, 216), 13, 21, { civ: true });
  if (biome === 'coast' && mission.towns && mission.towns[0]) { const t = mission.towns[0]; add('pitch', pick(17, (x, z, c) => Math.min(c, 12) - Math.abs(Math.hypot(x - t[0], z - t[1]) - 44)), 11, 17, { civ: true }); add('farm', pick(21, (x, z, c) => Math.min(c, 16) - 0.2 * Math.abs(dP(x, z) - 70)), 13, 21, { civ: true }); }
  if (biome === 'redsand' && seaSide) {
    const pt = (u, v) => seaSide === 'w' ? [u, v] : seaSide === 'e' ? [MAP - u, v] : seaSide === 'n' ? [v, u] : [v, MAP - u];
    const coastU = (v) => { for (let u = 2; u < 150; u += 0.5) { const p = pt(u, v); if (coastDist(p[0], p[1]) > 0) return u; } return -1; };
    let best = null, bs = -1e9;
    for (let v = 34; v <= 206; v += 4) {
      const u = coastU(v); if (u < 8) continue; const ua = coastU(v - 10), ub = coastU(v + 10), p = pt(u + 10, v), c = clear(p[0], p[1]) - 21; if (c < 10) continue;
      let sp = 1e9; for (const q of seaPts) sp = Math.min(sp, Math.hypot(q[0] - p[0], q[1] - p[1])); if (sp < 30) continue;
      const s = -1.2 * (Math.abs(ua - u) + Math.abs(ub - u)) - 0.08 * dP(p[0], p[1]) + Math.min(c, 25) * 0.3; if (s > bs) { bs = s; best = [u, v]; }
    }
    if (best) { const n = seaSide === 'w' ? [1, 0] : seaSide === 'e' ? [-1, 0] : seaSide === 'n' ? [0, 1] : [0, -1]; add('port', pt(best[0] + 10, best[1]), 12, 21, { nocoast: true, C: pt(best[0], best[1]), n }); }
  }
  return out;
}

// distance to polylines over the detail window: dist[] (min), val[] (interpolated per-point value)
function rasterPoly(pts, stride, radius, dist, val, vo) {
  for (let k = 0; k + 2 * stride <= pts.length; k += stride) {
    const ax = pts[k], az = pts[k + 1], bx = pts[k + stride], bz = pts[k + stride + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-6;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - radius - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((Math.max(ax, bx) + radius - WX0) / HS));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - radius - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((Math.max(az, bz) + radius - WX0) / HS));
    for (let j = j0; j <= j1; j++) { const z = WX0 + j * HS; for (let i = i0; i <= i1; i++) {
      const x = WX0 + i * HS; let t = ((x - ax) * ex + (z - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (ax + ex * t), dz = z - (az + ez * t), d = Math.sqrt(dx * dx + dz * dz), c = j * WN + i;
      if (d < dist[c]) { dist[c] = d; if (val) val[c] = pts[k + vo] + (pts[k + stride + vo] - pts[k + vo]) * t; }
    } }
  }
}

// ---------------------------------------------------------------- height edits (after the detail pass, before nav)
export function planFeatures(G) {
  const { mission, biome, seed, sites, H, rDist, rHw, padW, heightAt, Mc } = G;
  const rng = mulberry32((seed ^ 0x51f15e) >>> 0);
  const F = { rng, noWalk: new Uint8Array(NN), craters: [], canal: null, port: null, portals: [], cd: null };
  const edit = (x0, z0, x1, z1, fn) => {
    const i0 = Math.max(0, Math.floor((x0 - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((x1 - WX0) / HS)), j0 = Math.max(0, Math.floor((z0 - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((z1 - WX0) / HS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const hi = (j + W0) * HN + i + W0, v = fn(WX0 + i * HS, WX0 + j * HS, H[hi], j * WN + i); if (v !== undefined) H[hi] = v; }
  };
  const farFromSites = (x, z, m) => { for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r1 + m) return false; return true; };

  // shell craters, in loose clusters
  const nCl = G.geo ? 12 * (MAP / 240) ** 2 : { steppe: 9, green: 5, basalt: 8, desert: 5, redsand: 4, mount: 5 }[biome] || 0;
  for (let k = 0; k < nCl * 5 && F.craters.length < nCl * 4; k++) {
    const cx = 12 + rng() * (MAP - 24), cz = 12 + rng() * (MAP - 24), n = 2 + (rng() * 4 | 0);
    if (G.geo) { const ct = G.geo.country(cx, cz); if (ct !== 1 && ct !== 2 && ct !== 5) continue; }
    for (let q = 0; q < n; q++) {
      const a = rng() * TAU, d = rng() * 9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, r = 1.2 + rng() * 1.9;
      if (!inMap(x, z, 5) || !farFromSites(x, z, r + 1)) continue;
      const wi = wIdx(x, z); if (padW[wi] > 0 || rDist[wi] < rHw[wi] + r + 1.6) continue;
      if (heightAt(x, z) < 0.8 || Math.abs(heightAt(x + 2, z) - heightAt(x - 2, z)) + Math.abs(heightAt(x, z + 2) - heightAt(x, z - 2)) > 1.1) continue;
      const dep = 0.15 + 0.09 * r;
      edit(x - r * 1.7, z - r * 1.7, x + r * 1.7, z + r * 1.7, (px, pz, hh) => { const dd = Math.hypot(px - x, pz - z) / r; if (dd > 1.7) return undefined; const qq = dd < 1 ? 1 - dd * dd : 0; return hh - dep * qq * qq + 0.3 * dep * Math.exp(-((dd - 1.08) * (dd - 1.08)) / 0.05); });
      F.craters.push([x, z, r]);
    }
  }

  // irrigation canal (desert): from a pool by the village out to the map edge, interrupted by causeways where roads cross
  if (biome === 'desert' && mission.vill && mission.vill[0]) {
    const v = mission.vill[0]; let best = -1, bs = -1e9;
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * TAU, dx = Math.cos(a), dz = Math.sin(a); let pen = 0, ok = true, len = 0;
      for (let t = 22; t < 420 && ok; t += 3) {
        const x = v[0] + dx * t, z = v[1] + dz * t; if (x < -30 || z < -30 || x > 270 || z > 270) break; len = t;
        for (const s of sites) { if (s.x === v[0] && s.z === v[1]) continue; if (Math.hypot(x - s.x, z - s.z) < s.r1 + 8) ok = false; }
        pen += cbil(Mc, x, z);
      }
      const s = ok ? -pen * 2.5 - Math.abs(len - 150) * 0.03 + hash2f(k, 3, seed + 710) : -1e9; if (s > bs) { bs = s; best = k; }
    }
    if (best >= 0 && bs > -1e8) {
      const a = best / 32 * TAU, dx = Math.cos(a), dz = Math.sin(a), pts = [];
      for (let t = 21; t < 420; t += 1) { const o = 4.5 * gnoise(t / 38, best + 0.5, seed + 711) * smoothstep(21, 48, t), x = v[0] + dx * t - dz * o, z = v[1] + dz * t + dx * o; if (x < -34 || z < -34 || x > 274 || z > 274) break; pts.push(x, z, heightAt(x, z)); }
      const n = pts.length / 3, hs = new Float32Array(n), tmp = new Float32Array(n);
      for (let i = 0; i < n; i++) hs[i] = pts[i * 3 + 2];
      for (let pass = 0; pass < 3; pass++) { for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let q = -12; q <= 12; q++) { const j = i + q; if (j < 0 || j >= n) continue; s += hs[j]; w++; } tmp[i] = s / w; } hs.set(tmp); }
      for (let i = 1; i < n; i++) hs[i] = clamp(hs[i], hs[i - 1] - 0.012, hs[i - 1] + 0.012);
      for (let i = 0; i < n; i++) pts[i * 3 + 2] = hs[i];
      const cd = new Float32Array(WN2).fill(99), cv = new Float32Array(WN2);
      rasterPoly(pts, 3, 12, cd, cv, 2);
      { const px = pts[0], pz = pts[1]; edit(px - 7, pz - 7, px + 7, pz + 7, (x, z, hh, c) => { const d = Math.max(0, Math.hypot(x - px, z - pz) - 3.2); if (d < cd[c]) { cd[c] = d; cv[c] = hs[0]; } return undefined; }); }
      edit(-40, -40, MAP + 40, MAP + 40, (x, z, hh, c) => {
        const d = cd[c]; if (d > 7) return undefined;
        const keep = smoothstep(rHw[c] + 1.2, rHw[c] + 3.6, rDist[c]) * (1 - smoothstep(0.45, 0.75, padW[c]));
        const w = (1 - smoothstep(1.3, 3.7, d)) * keep; return lerp(hh, cv[c] - 0.95, w) + 0.1 * keep * Math.exp(-((d - 4.6) * (d - 4.6)) / 0.6);
      });
      const wet = new Uint8Array(n);
      for (let i = 0; i < n; i++) { const wi = wIdx(pts[i * 3], pts[i * 3 + 1]); wet[i] = (rDist[wi] > rHw[wi] + 2.8 && padW[wi] < 0.5) ? 1 : 0; }
      for (let c = 0; c < NN; c++) { const x = (c % NAV) * 2 + 1, z = ((c / NAV) | 0) * 2 + 1, wi = wIdx(x, z); if (cd[wi] < 2.7 && rDist[wi] > rHw[wi] + 2.2 && padW[wi] < 0.5) F.noWalk[c] = 1; }
      F.canal = { pts: Float32Array.from(pts), wet, level: 0.42, dir: [dx, dz] }; F.cd = cd;
    }
  }

  // harbour (red coast): squared quay, dredged basin, two piers and a rubble mole
  const port = sites.find((s) => s.key === 'port');
  if (port) {
    const C = port.C, n = port.n, t = [-n[1], n[0]], qh = port.h;
    const ab = (x, z) => [(x - C[0]) * n[0] + (z - C[1]) * n[1], (x - C[0]) * t[0] + (z - C[1]) * t[1]];
    const mole = []; for (let k = 0; k <= 22; k++) mole.push(C[0] + n[0] * (2 - k) + t[0] * (15.5 + 0.014 * k * k), C[1] + n[1] * (2 - k) + t[1] * (15.5 + 0.014 * k * k));
    const tip = [mole[mole.length - 2], mole[mole.length - 1]];
    edit(C[0] - 34, C[1] - 34, C[0] + 34, C[1] + 34, (x, z, hh) => {
      const [a, b] = ab(x, z), B = Math.abs(b); let h = hh;
      if (a < -1.6 && a > -12 && B < 17) h = Math.min(h, lerp(-1.9, h, smoothstep(14, 17, B)));
      if (a >= -1.6 && a <= 10 && B <= 14.5) h = lerp(qh, h, smoothstep(13, 14.5, B) * smoothstep(-1.6, 3, a));
      if (a < -1.4 && a > -13 && Math.abs(B - 7) < 1.15) h = qh - 0.22;
      let md = 1e9; for (let k = 0; k < mole.length; k += 2) md = Math.min(md, Math.hypot(x - mole[k], z - mole[k + 1]));
      if (md < 2.6) h = Math.max(h, lerp(0.95 + 0.3 * gnoise(x * 0.9, z * 0.9, seed + 720), h < 0 ? -2 : h, smoothstep(1.3, 2.6, md)));
      const td = Math.hypot(x - tip[0], z - tip[1]); if (td < 3.4) h = Math.max(h, lerp(1.25, h, smoothstep(2.4, 3.4, td)));
      return h === hh ? undefined : h;
    });
    F.port = { C, n, t, qh, tip, ab };
  }

  // tunnel portals (mountain theatre): dug into a berm at the edge of the bunker pads
  if (biome === 'mount') for (const s of sites) {
    if (s.key !== 'ebunker' && s.key !== 'ehq') continue;
    let bk = -1, bs = -1e9;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU, dx = Math.cos(a), dz = Math.sin(a), px = s.x + dx * (s.r0 + 4.5), pz = s.z + dz * (s.r0 + 4.5); if (!inMap(px, pz, 10)) continue;
      const wi = wIdx(px, pz); if (rDist[wi] < rHw[wi] + 7) continue;
      let ok = true; for (const o of sites) if (o !== s && Math.hypot(px - o.x, pz - o.z) < o.r1 + 14) ok = false; if (!ok) continue;
      const sc = heightAt(s.x + dx * (s.r1 + 8), s.z + dz * (s.r1 + 8)) - s.h + hash2f(k, 5, seed + 730); if (sc > bs) { bs = sc; bk = k; }
    }
    if (bk < 0) continue;
    const a = bk / 16 * TAU, dx = Math.cos(a), dz = Math.sin(a), px = s.x + dx * (s.r0 + 4.5), pz = s.z + dz * (s.r0 + 4.5);
    edit(px - 13, pz - 13, px + 13, pz + 13, (x, z, hh) => {
      const aa = (x - px) * dx + (z - pz) * dz, bb = Math.abs(-(x - px) * dz + (z - pz) * dx);
      if (aa > -0.3) { const m = smoothstep(-0.3, 2.6, aa) * (1 - smoothstep(5.5, 12, Math.hypot(aa * 0.8, bb))); return Math.max(hh, s.h + 3.9 * m * (0.9 + 0.2 * gnoise(x / 3, z / 3, seed + 731))); }
      if (aa > -6 && bb < 3.2) return lerp(s.h, hh, smoothstep(2.4, 3.2, bb));
      return undefined;
    });
    F.portals.push({ x: px, z: pz, y: s.h, yaw: Math.atan2(-dx, -dz), dx, dz });
  }
  return F;
}

// ---------------------------------------------------------------- props, blockers, marks, light pools
export function placeFeatures(G, F) {
  const { mission, biome, seed, sites, roads, rDist, rHw, rType, padW, wad, heightAt, land, protect, blockedByDecor, parcel, farmAt, vegC, sandC, Mc, coastDist, put } = G;
  const rng = F.rng, P = sites[0], props = {}, resv = new Uint8Array(NN), blockCnt = new Uint8Array(NN), blockers = [];
  const mk = new Uint8Array(WN2 * 4), lampAcc = new Float32Array(LN * LN * 3);
  const night = mission.time === 'night', dusk = mission.time === 'dusk', dark = night || dusk || !!mission.cycle;
  const geo = G.geo || null, baseKeep = geo ? P.r0 + 2 : 40;
  const bio = geo ? geo.flavour : () => biome;                    // the country map changes character from place to place
  const warAt = geo ? (x, z) => { const c = geo.country(x, z); return c === 1 || c === 2 || c === 5; } : () => biome !== 'coast';
  F.props = props; F.resv = resv; F.blockCnt = blockCnt; F.blockers = blockers; F.mk = mk;

  // keep-out discs: every footprint the game will occupy, plus the player's building ground
  const KO = [P.x, P.z, 25];
  for (const h of G.houses) KO.push(h[0], h[1], 5.7);            // (where the game really puts them: world-geo.js houseTargets)
  for (const t of mission.piles || []) KO.push(t[0], t[1], 5.8);
  for (const f of mission.foes || []) { const s = (BLDS[f.k] || { s: [8, 8] }).s; KO.push(f.x, f.z, Math.max(s[0], s[1]) / 2 + 2.8); }
  const houses = KO.slice(3, 3 + 3 * G.houses.length), fields = G.fields || [];
  // buildings the game stands by itself: the start list and the bases that open later (offsets as in src/sim.js outpost())
  for (const st of mission.start || []) if (BLDS[st[0]]) { const q = BLDS[st[0]].s; KO.push(st[1], st[2], Math.hypot(q[0], q[1]) / 2 + 1.6); }
  for (const o of mission.outposts || []) (o.b || []).forEach((k, i) => { const off = [[0, 0], [15, 2], [-14, 6], [2, 15]][i]; if (BLDS[k] && off) { const q = BLDS[k].s; KO.push(o.x + off[0], o.z + off[1], Math.hypot(q[0], q[1]) / 2 + 1.6); } });
  // the reserved airfields stay bare: nothing of ours stands on them (flag 128: the field's own markers)
  const onField = (x, z, r) => { for (const f of fields) if (Math.abs(x - f.x) < f.hx + 1.2 + r && Math.abs(z - f.z) < f.hz + 1.2 + r) return true; return false; };
  const sdist = (s, x, z) => s.hx ? Math.hypot(Math.max(Math.abs(x - s.x) - s.hx, 0), Math.max(Math.abs(z - s.z) - s.hz, 0)) : Math.hypot(x - s.x, z - s.z);

  // flags: 1 any ground (not only walkable), 4 may be outside the map, 8 ignore reservations, 16 blocking (stay clear of the base),
  //        32 ignore existing blockers, 64 town building (may stand on a town pad), 128 may stand on an airfield
  const ok = (x, z, r = 0.6, o = 0) => {
    const ins = inMap(x, z, 1.5); if (!ins && !(o & 4)) return false;
    if (heightAt(x, z) < 0.3) return false;
    if (!(o & 128) && fields.length && onField(x, z, r)) return false;
    const wi = wIdx(x, z); if (rDist[wi] < rHw[wi] + 0.5 + r) return false;
    for (let i = 0; i < KO.length; i += 3) { const d = KO[i + 2] + r, dx = x - KO[i], dz = z - KO[i + 1]; if (dx * dx + dz * dz < d * d) return false; }
    if (o & 16) { if (Math.hypot(x - P.x, z - P.z) < baseKeep) return false; for (const s of G.nearSites(x, z)) { if (s.kind === 'feat' || s.kind === 'gate' || ((o & 64) && (s.kind === 'town' || s.kind === 'vill'))) continue; if (sdist(s, x, z) < s.r0 + 1.5 + r) return false; } }
    if (ins) { const c = cellOf(x, z); if (!(o & 8) && resv[c]) return false; if (!(o & 1) && !land[c]) return false; if (!(o & 32) && (blockCnt[c] || blockedByDecor[c])) return false; if ((o & 16) && (protect[c] === 1 || (protect[c] === 2 && !(o & 64)))) return false; }
    return true;
  };
  const reserve = (x, z, r) => { const c0 = Math.max(0, (x - r) / CELL | 0), c1 = Math.min(NAV - 1, (x + r) / CELL | 0), r0 = Math.max(0, (z - r) / CELL | 0), r1 = Math.min(NAV - 1, (z + r) / CELL | 0); for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) resv[j * NAV + i] = 1; };
  const offRoad = (x, z, r) => { const wi = wIdx(x, z); return rDist[wi] > rHw[wi] + r; };
  const blockCells = (name, idx, cells, br, force) => {
    const list = []; for (const c of cells) { if (!land[c] || protect[c] === 1 || (protect[c] === 2 && !force)) continue; if (list.indexOf(c) < 0) list.push(c); }
    if (!list.length) return; for (const c of list) { blockCnt[c]++; blockedByDecor[c] = 4; resv[c] = 1; }
    blockers.push({ name, idx, cells: list }); props[name][idx * PSTRIDE + 12] = br;
  };
  const discCells = (x, z, r) => { const out = []; if (!inMap(x, z, 0)) return out; if (r < 1.2) { out.push(cellOf(x, z)); return out; } for (let j = Math.max(0, (z - r) / CELL | 0); j <= Math.min(NAV - 1, (z + r) / CELL | 0); j++) for (let i = Math.max(0, (x - r) / CELL | 0); i <= Math.min(NAV - 1, (x + r) / CELL | 0); i++) if (Math.hypot(i * 2 + 1 - x, j * 2 + 1 - z) <= r) out.push(j * NAV + i); if (!out.length) out.push(cellOf(x, z)); return out; };
  const segCells = (xa, za, xb, zb) => { const out = []; let pc = -1; const n = Math.ceil(Math.hypot(xb - xa, zb - za) / 0.45); for (let i = 0; i <= n; i++) { const x = xa + (xb - xa) * i / n, z = za + (zb - za) * i / n; if (!inMap(x, z, 0)) continue; const c = cellOf(x, z); if (c === pc) continue; if (pc >= 0 && Math.abs((c % NAV) - (pc % NAV)) === 1 && Math.abs(((c / NAV) | 0) - ((pc / NAV) | 0)) === 1) out.push(((pc / NAV) | 0) * NAV + (c % NAV)); out.push(c); pc = c; } return out; };
  const areas = yardAreas(mission), CIVIL = new Set(['car', 'van', 'busstop', 'gwall', 'hedge', 'villa', 'umbrella', 'sign', 'board', 'ghouse', 'cont']);
  const open = (x, z, r) => !geo && Math.hypot(x - P.x, z - P.z) < r;      // building ground of the start base on the small maps: nothing there that blocks
  const emit = (name, x, z, yaw = 0, o = {}) => {
    if (o.block && open(x, z, 72)) return -1;
    if (CIVIL.has(name)) for (const a of areas) if (Math.abs(x - a[1]) < a[3] / 2 + 6 && Math.abs(z - a[2]) < a[3] / 2 + 6) return -1;      // nothing civil in or beside a base
    const a = props[name] || (props[name] = []), s = o.s || 1, t = o.tint || WH;
    a.push(x, o.y !== undefined ? o.y : heightAt(x, z) + (o.dy || 0), z, yaw, (o.sx || 1) * s, (o.sy || 1) * s, (o.sz || 1) * s, o.pitch || 0, t[0], t[1], t[2], o.rank !== undefined ? o.rank : rng() * 0.98, 0);
    const idx = a.length / PSTRIDE - 1;
    if (o.block) blockCells(name, idx, discCells(x, z, o.block), o.block, o.force);
    if (o.resv) reserve(x, z, o.resv);
    return idx;
  };
  // 4 u barrier pieces along a polyline [x,z,...]; gap(x,z) leaves openings; returns the placed mid points
  const barrier = (name, pts, o = {}) => {
    const out = [], all = [];
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 4)), fl = (o.flags || 0) | 40;
      for (let i = 0; i < n; i++) {
        const x0 = ax + (bx - ax) * i / n, z0 = az + (bz - az) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z1 = az + (bz - az) * (i + 1) / n, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        all.push(ok(mx, mz, 1.6, fl) && ok(x0, z0, 0.9, fl) && ok(x1, z1, 0.9, fl) && !(o.gap && o.gap(mx, mz)) && !(o.block && open(mx, mz, 60)) ? [x0, z0, x1, z1, mx, mz, L / n / 4] : null);
      }
    }
    for (let i = 0; i < all.length; i++) {
      const q = all[i]; if (!q || (o.runs && !((all[i - 1] && (all[i - 2] || all[i + 1])) || (all[i + 1] && all[i + 2])))) continue;      // (runs: no lone pieces, three in a row at least)
      const idx = emit(name, q[4], q[5], Math.atan2(-(q[3] - q[1]), q[2] - q[0]), { sx: q[6], rank: o.rank !== undefined ? o.rank : rng() * 0.98, tint: o.tint });
      if (o.block) blockCells(name, idx, segCells(q[0], q[1], q[2], q[3]), 2.2);
      out.push(q[4], q[5]);
    }
    return out;
  };
  const span = (name, ax, az, ay, bx, bz, by) => emit(name, ax, az, Math.atan2(-(bz - az), bx - ax), { y: ay, sx: Math.hypot(bx - ax, bz - az), pitch: by - ay, rank: 0.2 });

  // ---- ground marks
  const stamp = (ch, x, z, r, s) => {
    const i0 = Math.max(0, Math.floor((x - r - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((x + r - WX0) / HS)), j0 = Math.max(0, Math.floor((z - r - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((z + r - WX0) / HS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = WX0 + i * HS, pz = WX0 + j * HS, d = Math.hypot(px - x, pz - z) / r * (0.78 + 0.44 * gnoise(px * 0.8, pz * 0.8, seed + 740 + ch)); if (d >= 1) continue; const v = 255 * s * (1 - smoothstep(0.3, 1, d)), o = (j * WN + i) * 4 + ch; if (v > mk[o]) mk[o] = v; }
  };
  const tdist = new Float32Array(WN2).fill(99), pdist = new Float32Array(WN2).fill(99);
  const track = (pts) => rasterPoly(pts, 2, 2.5, tdist, null, 0);
  const path = (pts) => rasterPoly(pts, 2, 1.6, pdist, null, 0);
  const wobble = (x0, z0, x1, z1, amp, key) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(L / 1.5)), nx = -(z1 - z0) / (L || 1), nz = (x1 - x0) / (L || 1), out = []; for (let i = 0; i <= n; i++) { const t = i / n, o = amp * gnoise(t * L / 14, key, seed + 750) * Math.sin(Math.PI * t); out.push(x0 + (x1 - x0) * t + nx * o, z0 + (z1 - z0) * t + nz * o); } return out; };
  const ringPts = (x, z, r, amp, key) => { const out = [], n = Math.max(12, Math.ceil(r * TAU / 1.5)); for (let i = 0; i <= n; i++) { const a = i / n * TAU, rr = r + amp * gnoise(Math.cos(a) * 1.7 + key, Math.sin(a) * 1.7, seed + 751); out.push(x + Math.cos(a) * rr, z + Math.sin(a) * rr); } return out; };
  const lamp = (x, z, rad, col, k) => { if (!dark) return; const i0 = Math.max(0, Math.floor(x - rad - WX0)), i1 = Math.min(LN - 1, Math.ceil(x + rad - WX0)), j0 = Math.max(0, Math.floor(z - rad - WX0)), j1 = Math.min(LN - 1, Math.ceil(z + rad - WX0)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d2 = ((WX0 + i - x) * (WX0 + i - x) + (WX0 + j - z) * (WX0 + j - z)) / (rad * rad); if (d2 >= 1) continue; const f = (1 - d2) * (1 - d2) * k, o = (j * LN + i) * 3; lampAcc[o] += col[0] * f; lampAcc[o + 1] += col[1] * f; lampAcc[o + 2] += col[2] * f; } };
  const WARM = [1.0, 0.66, 0.34], COOL = [0.72, 0.84, 1.0];
  const roadWalk = (rd, step, cb) => { const p = rd.pts, n = p.length >> 1; for (let i = 2; i < n - 2; i += step) { const x = p[i * 2], z = p[i * 2 + 1]; if (!inMap(x, z, 3)) continue; const tx = p[i * 2 + 2] - p[i * 2 - 2], tz = p[i * 2 + 3] - p[i * 2 - 1], l = Math.hypot(tx, tz) || 1; cb(x, z, tx / l, tz / l, i); } };
  const civTowns = sites.filter((s) => s.kind === 'town' || s.kind === 'vill'), nearCiv = (x, z, m) => { for (const s of civTowns) if (Math.hypot(x - s.x, z - s.z) < s.r0 + m) return s; return null; };
  const carTint = () => { const k = rng(); return k < 0.3 ? [0.92, 0.92, 0.9] : k < 0.45 ? [0.25, 0.27, 0.3] : k < 0.6 ? [0.62, 0.64, 0.67] : k < 0.72 ? [0.7, 0.16, 0.12] : k < 0.84 ? [0.16, 0.3, 0.55] : k < 0.92 ? [0.78, 0.7, 0.5] : [0.2, 0.42, 0.3]; };

  // ---- roads: power line, lamps, signs, boards, parked cars, wrecks
  const asphaltBiome = !!G.B.asphalt;
  for (let ri = 0; ri < roads.length; ri++) {
    const rd = roads[ri], main = rd.type === 2, side = (ri & 1) ? 1 : -1; let prev = null, lampSide = 1;
    if (rd.strip || rd.plan) continue;                            // (the airstrips stay bare; planned streets are dressed with their city)
    if (main && !rd.street) roadWalk(rd, 15, (x, z, tx, tz) => {
      const px = x - tz * side * (rd.hw + 1.7), pz = z + tx * side * (rd.hw + 1.7);
      if (!ok(px, pz, 0.4, 1)) { prev = null; return; }
      const y = heightAt(px, pz); emit('pole', px, pz, Math.atan2(-tz, tx) + 1.5708, { rank: 0.2, pitch: (rng() - 0.5) * 0.05 });
      if (prev && Math.hypot(px - prev[0], pz - prev[2]) < 22) span('wire', prev[0], prev[2], prev[1], px, pz, y);
      prev = [px, y, pz];
    });
    roadWalk(rd, 9, (x, z, tx, tz, i) => {
      const civ = rd.plan ? true : nearCiv(x, z, 16);
      if (civ && (asphaltBiome || dark)) { lampSide = -lampSide; const lx = x - tz * lampSide * (rd.hw + (rd.street ? 0.45 : 0.9)), lz = z + tx * lampSide * (rd.hw + (rd.street ? 0.45 : 0.9)); if (ok(lx, lz, rd.street ? -0.2 : 0.3, 1)) { emit('lamp', lx, lz, Math.atan2(tx * lampSide, tz * lampSide), { rank: 0.1 }); lamp(lx + tz * lampSide * 0.6, lz - tx * lampSide * 0.6, 8.5, WARM, 0.95); } }
      if (civ && asphaltBiome && !rd.street && KERB_CARS && rng() < 0.55) { const s2 = rng() < 0.5 ? 1 : -1, cx = x - tz * s2 * (rd.hw + 1.9), cz = z + tx * s2 * (rd.hw + 1.9); if (ok(cx, cz, 0.8, 0)) { emit('car', cx, cz, Math.atan2(tx, tz) + (rng() < 0.5 ? Math.PI : 0) + (rng() - 0.5) * 0.12, { tint: carTint(), resv: 1 }); stamp(1, cx, cz, 0.8, 0.35); } }
      else if (!civ && warAt(x, z) && rng() < (geo ? 0.07 : 0.035)) { const s2 = rng() < 0.5 ? 1 : -1, cx = x - tz * s2 * (rd.hw + 2.2), cz = z + tx * s2 * (rd.hw + 2.2); if (ok(cx, cz, 1.2, 0)) { emit('wreck', cx, cz, rng() * TAU, { pitch: (rng() - 0.5) * 0.3, resv: 1 }); stamp(1, cx, cz, 2.6, 0.75); stamp(3, cx, cz, 3.2, 0.4); } }
      else if (!civ && main && rng() < 0.05) { const s2 = -side, bx = x - tz * s2 * (rd.hw + 3.2), bz = z + tx * s2 * (rd.hw + 3.2); if (ok(bx, bz, 1.6, 0)) emit(rng() < 0.4 ? 'board' : 'sign', bx, bz, Math.atan2(tx, tz) + (rng() < 0.5 ? 0 : Math.PI) + 0.25, { resv: 1 }); }
    });
  }

  // ---- towns and villages: paths, tanks, clutter, lit windows
  let hi = 0;
  for (const s of sites) {
    if ((s.kind !== 'town' && s.kind !== 'vill') || s.plan) continue;
    const town = s.kind === 'town', src = (town ? mission.towns : mission.vill).find((t) => t[0] === s.x && t[1] === s.z), n = src ? src[2] : 0, rr = town ? 12.5 : 10.5;
    path(ringPts(s.x, s.z, rr - 5.6, 0.5, s.x));
    for (let i = 0; i < n; i++, hi++) {
      const hx = houses[hi * 3], hz = houses[hi * 3 + 1], a = Math.atan2(hz - s.z, hx - s.x), ca = Math.cos(a), sa = Math.sin(a);
      path(wobble(s.x + ca * 2, s.z + sa * 2, hx - ca * 3.2, hz - sa * 3.2, 0.5, i + s.x));
      lamp(hx - ca * 3.5, hz - sa * 3.5, 6.5, WARM, 0.62);
      const tx = hx - sa * 5.9, tz = hz + ca * 5.9; if (rng() < 0.6 && ok(tx, tz, 0.5, 1)) emit('tank', tx, tz, rng() * TAU, { resv: 1 });
      const bx = hx + ca * 6.2 + sa * 2, bz = hz + sa * 6.2 - ca * 2; if (rng() < 0.5 && ok(bx, bz, 0.6, 1)) emit(rng() < 0.5 ? 'crate' : 'barrel', bx, bz, rng() * TAU);
      { const b = bio(hx, hz); if (b !== 'desert' && b !== 'redsand' && b !== 'steppe') continue; const qx = hx + ca * 7.5 - sa * 3, qz = hz + sa * 7.5 + ca * 3; if (rng() < 0.55 && ok(qx, qz, 1, 1)) put(3, qx, qz, 0.8 + rng() * 0.4, rng() * TAU, [0.9, 1, 0.9], rng() * 0.5, 0); }
    }
    if (warAt(s.x, s.z)) for (let k = 0; k < (town ? 2 : 3); k++) { const a = rng() * TAU, d = s.r0 + 5 + rng() * 7, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (ok(x, z, 2.6, 16)) { emit('ruin', x, z, rng() * TAU, { block: 1.7, rank: 0.1 }); emit('rubble', x + 2.4, z + 1.2, rng() * TAU, {}); stamp(3, x, z, 4.2, 0.7); stamp(1, x, z, 3, 0.4); } }
    { const b = bio(s.x, s.z); if (b === 'coast' || (b === 'steppe' && town) || (geo && b === 'green')) { const a = rng() * TAU, x = s.x + Math.cos(a) * (s.r0 + 4.5), z = s.z + Math.sin(a) * (s.r0 + 4.5); if (ok(x, z, 2.2, 16)) emit('wtower', x, z, rng() * TAU, { block: 1.2, rank: 0 }); } }
  }

  // ---- enemy positions: sandbags, barriers, stores, floodlights, vehicle loops
  for (const s of sites) {
    if (s.kind !== 'foe') continue;
    const big = s.key === 'ehq' || s.key === 'ecamp' || s.key === 'eworkshop' || s.key === 'ebunker' || s.key === 'eballistic';
    track(ringPts(s.x, s.z, s.r0 + 1.5, 1.2, s.z));
    track(ringPts(s.x, s.z, s.r0 + 4.5, 2.4, s.x)); { const a = rng() * TAU; track(wobble(s.x + Math.cos(a) * s.r0, s.z + Math.sin(a) * s.r0, s.x + Math.cos(a + 0.5) * (s.r0 + 16), s.z + Math.sin(a + 0.5) * (s.r0 + 16), 3, s.z)); }
    const a0 = rng() * TAU, ns = big ? 4 : 2;
    for (let k = 0; k < (big ? 6 : 3); k++) { const a = rng() * TAU, d = s.r0 - 1 + rng() * 6; stamp(1, s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, 1.2 + 2.4 * rng(), 0.45 + 0.4 * rng()); }
    for (let k = 0; k < (big ? 9 : 4); k++) { const a = rng() * TAU, d = s.r0 + 0.4 + rng() * 5.5, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (ok(x, z, 0.8, 0)) emit(['rubble', 'tyres', 'pallets', 'rubble', 'barrel'][k % 5], x, z, rng() * TAU, { s: 0.75 + 0.35 * rng(), rank: 0.12 * k }); }
    for (let k = 0; k < ns; k++) { const a = a0 + k / ns * TAU, d = s.r0 + 2.6, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (ok(x, z, 1.4, 0)) emit('sandbag', x, z, Math.atan2(Math.cos(a), Math.sin(a)), { resv: 1 }); }
    for (let k = 0; k < (big ? 5 : 2); k++) { const a = rng() * TAU, d = s.r0 + 0.6 + rng() * 3, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (ok(x, z, 0.7, 0)) emit(rng() < 0.5 ? 'crate' : 'barrel', x, z, rng() * TAU); }
    if (big && biome !== 'mount') { const a = a0 + 0.8, d = s.r0 + 5.2, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, ya = a + 1.5708; barrier('hesco', [x - Math.cos(ya) * 6, z - Math.sin(ya) * 6, x + Math.cos(ya) * 6, z + Math.sin(ya) * 6], { block: 1, flags: 16, rank: 0.15 }); }
    if (dark) { const a = a0 + 2.2, d = s.r0 + 3.4, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (ok(x, z, 0.5, 1)) { emit('flood', x, z, Math.atan2(-Math.cos(a), -Math.sin(a)), { rank: 0 }); lamp(s.x + Math.cos(a) * d * 0.4, s.z + Math.sin(a) * d * 0.4, s.r0 + 6, COOL, 0.8); } }
    if (biome === 'mount' && (s.key === 'ebunker' || s.key === 'ehq')) { const pts = ringPts(s.x, s.z, s.r0 + 8.5, 0, 0), sq = []; for (let k = 0; k < pts.length; k += 6) sq.push(pts[k], pts[k + 1]); sq.push(sq[0], sq[1]); barrier('bfence', sq, { block: 1, flags: 16, rank: 0.1, gap: (x, z) => { const wi = wIdx(x, z); return rDist[wi] < rHw[wi] + 4.5; } }); }
  }
  for (const pt of F.portals) {
    emit('portal', pt.x, pt.z, pt.yaw, { y: pt.y, rank: 0, resv: 4, block: 2.1 });
    lamp(pt.x - pt.dx * 3.5, pt.z - pt.dz * 3.5, 9, COOL, 1.0);
    for (let k = 0; k < 2; k++) { const x = pt.x + pt.dx * (4 + k * 3) + (rng() - 0.5) * 6, z = pt.z + pt.dz * (4 + k * 3) + (rng() - 0.5) * 6; emit('vent', x, z, rng() * TAU, { rank: 0.3 }); }
    track(wobble(pt.x - pt.dx * 2, pt.z - pt.dz * 2, pt.x - pt.dx * 12, pt.z - pt.dz * 12, 0.6, pt.x));
  }

  // ---- the player's base: worn loops and spurs, a few stores at the rim
  for (const s of sites) if (s.kind === 'pile') { track(wobble(P.x, P.z, s.x, s.z, 3, s.x)); track(ringPts(s.x, s.z, 5.2, 0.6, s.x)); stamp(2, s.x, s.z, 6.5, 0.5); }
  if (!areas.length) for (let k = 0; k < 7; k++) { const a = rng() * TAU, x = P.x + Math.cos(a) * 26.5, z = P.z + Math.sin(a) * 26.5; if (ok(x, z, 0.7, 0)) emit(k % 3 === 0 ? 'barrel' : 'crate', x, z, rng() * TAU, { resv: 1 }); }
  // ---- reserved airfields: packed earth round the strip, rubber and oil on it, taxi tracks, edge markers, a windsock
  for (const f of fields) {
    const i0 = Math.max(0, Math.floor((f.x - f.hx - 2.5 - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((f.x + f.hx + 2.5 - WX0) / HS)), j0 = Math.max(0, Math.floor((f.z - f.hz - 2.5 - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((f.z + f.hz + 2.5 - WX0) / HS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = WX0 + i * HS, pz = WX0 + j * HS, ex = Math.abs(px - f.x) - f.hx, ez = Math.abs(pz - f.z) - f.hz;
      const d = (ex > 0 || ez > 0 ? Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) : Math.max(ex, ez)) + 0.9 * gnoise(px * 0.45, pz * 0.45, seed + 742);
      const v = 255 * 0.7 * (1 - smoothstep(-1.4, 0.7, d)) * (0.82 + 0.18 * gnoise(px * 0.17, pz * 0.17, seed + 743)), o = (j * WN + i) * 4 + 2; if (v > mk[o]) mk[o] = v;
    }
    track([f.x - f.hx + 2.6, f.z - f.hz + 2.4, f.x + f.hx - 2.6, f.z - f.hz + 2.4, f.x + f.hx - 1.8, f.z, f.x + f.hx - 2.6, f.z + f.hz - 2.4, f.x - f.hx + 2.6, f.z + f.hz - 2.4, f.x - f.hx + 1.8, f.z, f.x - f.hx + 2.6, f.z - f.hz + 2.4]);
    if (f.gate) track(wobble(f.gate[0], f.gate[1], f.x + (f.gate[2] ? f.gate[2] * (f.hx - 3) : f.gate[0] - f.x), f.z + f.gate[3] * (f.hz - 3), 0.5, f.x));
    for (const sx of [-1, 1]) for (let q = 0; q < 5; q++) stamp(1, f.x + sx * (4.6 + q * 1.25) + (rng() - 0.5) * 0.5, f.z + (rng() - 0.5) * 2.6, 0.9 + rng() * 0.5, 0.22 + 0.3 * rng());      // rubber where wheels touch down
    { const sx = f.gate && f.gate[0] > f.x ? -1 : 1, sz = f.gate ? -(f.gate[3] || 1) : 1; stamp(1, f.x + sx * (f.hx - 4), f.z + sz * (f.hz - 3.2), 1.7, 0.5); stamp(1, f.x + sx * (f.hx - 7.5), f.z + sz * (f.hz - 2.8), 1.1, 0.4); }
    // boards along the two long sides and at the corners; a windsock at the corner away from the gate
    for (const sz of [-1, 1]) for (let q = -2; q <= 2; q++) { const x = f.x + q * (f.hx + 0.5) / 2, z = f.z + sz * (f.hz + 0.5); if (ok(x, z, 0.3, 128 | 1 | 8)) emit('fmark', x, z, sz > 0 ? Math.PI : 0, { rank: Math.abs(q) === 2 ? 0 : 0.5 }); }
    for (const sx of [-1, 1]) { const x = f.x + sx * (f.hx + 0.5), z = f.z; if (ok(x, z, 0.3, 128 | 1 | 8)) emit('fmark', x, z, sx > 0 ? -1.5708 : 1.5708, { rank: 0.3 }); }
    { const sx = f.gate && f.gate[0] > f.x ? -1 : 1, sz = f.gate && f.gate[3] > 0 ? -1 : 1, x = f.x + sx * (f.hx + 1.4), z = f.z + sz * (f.hz + 1.4), wa = G.windAng || 0.6; if (ok(x, z, 0.4, 128 | 1 | 8)) emit('sock', x, z, Math.atan2(-Math.sin(wa), Math.cos(wa)), { rank: 0, resv: 1 }); }
  }
  // field tracks leaving the roads
  for (let k = 0; k < 26; k++) { const rd = roads[(rng() * roads.length) | 0]; if (!rd) break; if (rd.strip) continue; const p = rd.pts, i = 4 + ((rng() * ((p.length >> 1) - 8)) | 0); if (i < 4 || i * 2 + 3 >= p.length) continue; const x = p[i * 2], z = p[i * 2 + 1]; if (!inMap(x, z, 8)) continue; const a = Math.atan2(p[i * 2 + 3] - p[i * 2 - 1], p[i * 2 + 2] - p[i * 2 - 2]) + (rng() < 0.5 ? 1 : -1) * (1.1 + rng() * 0.9), L = 16 + rng() * 34; track(wobble(x, z, x + Math.cos(a) * L, z + Math.sin(a) * L, 4, k)); }
  for (const c of F.craters) { stamp(1, c[0], c[1], c[2] * 1.5, 0.6); stamp(3, c[0], c[1], c[2] * 2.3, 0.35); }

  // ---- theatre set pieces
  if (biome === 'steppe') {            // breached border barrier with patrol road, guard posts, gate blocks
    let mf = 0; for (const f of mission.foes || []) mf = Math.max(mf, f.x);
    const x0 = clamp((mf + 8 + P.x - 24) / 2, 60, 200), fx = (z) => x0 + 4.5 * gnoise(z / 55, 1.7, seed + 900);
    const breach = (x, z) => { const wi = wIdx(x, z); return rDist[wi] < rHw[wi] + 4.2 || wad[wi] > 0.15 || hash2f((z / 12) | 0, 7, seed + 901) < 0.2; };
    const line = [], line2 = [], pat = [];
    for (let z = 2; z <= 238; z += 4) { line.push(fx(z), z); line2.push(fx(z) - 5.5, z); pat.push(fx(z) + 3.4, z); }
    barrier('bfence', line, { block: 1, flags: 16, rank: 0.05, gap: breach }); barrier('fence', line2, { rank: 0.5, gap: (x, z) => breach(x + 5.5, z) || hash2f((z / 8) | 0, 8, seed + 902) < 0.3 });
    track(pat);
    for (let z = 6; z < 236; z += 4) { const x = fx(z); if (breach(x, z) && !breach(x, z - 4)) { stamp(3, x, z + 2, 5, 0.8); stamp(1, x, z + 2, 3.5, 0.45); if (ok(x - 1, z + 1, 1.2, 0)) emit('rubble', x - 1, z + 1, rng() * TAU, {}); track(wobble(x - 14, z + 3 + (rng() - 0.5) * 6, x + 14, z + 3 + (rng() - 0.5) * 6, 2, z)); const wi = wIdx(x, z); if (rDist[wi] < rHw[wi] + 4.2) for (const sg of [-1, 1]) { const gz = z + (sg < 0 ? -3 : 9); if (ok(x + 2.6, gz, 1.5, 16)) emit('hesco', x + 2.6, gz, 1.5708, { block: 1, rank: 0.1 }); } } }
    for (let z = 22; z < 230; z += 46) { const x = fx(z) + 6; if (ok(x, z, 1.6, 16)) emit('guard', x, z, 0, { block: 1, rank: 0 }); }
  }
  const farm = sites.filter((s) => s.key === 'farm');
  for (const s of farm) {                // growing tunnels on their own yard
    const c = parcel.cos, sn = parcel.sin; stamp(3, s.x, s.z, 14, 0.28);
    for (let r = -2; r <= 2; r++) for (let m = -1; m <= 1; m++) { const qx = r * 3.5, qz = m * 4.0 - 1, x = s.x + qx * c - qz * sn, z = s.z + qx * sn + qz * c; if ((Math.abs(r) === 2 && m === 1) || !offRoad(x, z, 2.2)) continue; emit('ghouse', x, z, -Math.atan2(sn, c), { block: 1.5, force: 1, rank: 0.05 + 0.1 * Math.abs(r) }); }
    const sx = s.x + 9.5 * c + 6 * sn, sz = s.z + 9.5 * sn - 6 * c; if (offRoad(sx, sz, 3)) emit('shed', sx, sz, -Math.atan2(sn, c), { block: 2.4, force: 1, rank: 0 });
    emit('tank', s.x - 9.5 * c, s.z - 9.5 * sn, 0, {}); emit('crate', s.x + 7 * c - 7 * sn, s.z + 7 * sn + 7 * c, 1, {}); track(ringPts(s.x, s.z, 12, 0.8, s.x));
  }
  const wallsB = biome === 'green' || biome === 'basalt', hedges = biome === 'coast' || biome === 'steppe';
  if ((wallsB || hedges || geo) && G.B.farm > 0) {   // field boundaries: dry-stone walls or cypress windbreaks along two sides of each parcel
    const seen = new Set(), wt = biome === 'basalt' ? [0.5, 0.5, 0.54] : [1.05, 1.02, 0.94];
    for (let cz = 2; cz < NAV - 2; cz += 2) for (let cx = 2; cx < NAV - 2; cx += 2) {
      const x = cx * 2 + 1, z = cz * 2 + 1; if (farmAt(x, z) <= 0.5) continue;
      const walls = geo ? z < 96 : wallsB;
      const dx = x - parcel.ox, dz = z - parcel.oz, qx = dx * parcel.cos + dz * parcel.sin, qy = -dx * parcel.sin + dz * parcel.cos, r = Math.floor(qy / parcel.rowH);
      const h1 = parcel.tab[(r * 37 + parcel.salt) & 255] / 255, colW = parcel.wMin + (parcel.wMax - parcel.wMin) * h1, off = h1 * 53, c = Math.floor((qx + off) / colW), key = r * 4096 + c;
      if (seen.has(key)) continue; seen.add(key);
      const hh = hash2f(r, c, seed + 910); if (hh < (walls ? 0.2 : 0.62)) continue;
      const toW = (a, b) => [parcel.ox + a * parcel.cos - b * parcel.sin, parcel.oz + a * parcel.sin + b * parcel.cos];
      const q0 = c * colW - off, q1 = q0 + colW, y0 = r * parcel.rowH, y1 = y0 + parcel.rowH;
      const edges = [[q0 + 1, y0 + 0.4, q1 - 1, y0 + 0.4], [q0 + 0.4, y0 + 1, q0 + 0.4, y1 - 1]];
      for (let e = 0; e < 2; e++) {
        if (hash2f(key, e, seed + 911) < 0.3) continue;
        const A = toW(edges[e][0], edges[e][1]), Bp = toW(edges[e][2], edges[e][3]);
        if (walls) barrier('wall', [A[0], A[1], Bp[0], Bp[1]], { tint: wt, gap: (px, pz) => farmAt(px, pz) < 0.3 || hash2f(px | 0, pz | 0, seed + 912) < 0.14 });
        else { const L = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]), n = Math.floor(L / 2.3); for (let i = 0; i < n; i++) { const px = lerp(A[0], Bp[0], (i + 0.5) / n), pz = lerp(A[1], Bp[1], (i + 0.5) / n); if (farmAt(px, pz) < 0.4 || !ok(px, pz, 0.8, 1)) continue; put(1, px, pz, 0.8 + 0.35 * hash2f(i, key, seed + 913), rng() * TAU, [0.9, 1, 0.92], 0.15 + 0.7 * rng(), 0); } }
      }
    }
  }
  if (biome === 'basalt' || geo) {       // wind farm on the high ground (country map: the basalt plateau only)
    const cand = [];
    for (let cz = 6; cz < NAV - 6; cz += 3) for (let cx = 6; cx < NAV - 6; cx += 3) { const x = cx * 2 + 1, z = cz * 2 + 1; if (!ok(x, z, 2, 16) || (geo && (geo.flavour(x, z) !== 'basalt' || geo.country(x, z) !== 0))) continue; let far = true; for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r1 + 12) far = false; if (far) cand.push([heightAt(x, z) + 2 * hash2f(cx, cz, seed + 920), x, z]); }
    cand.sort((a, b) => b[0] - a[0]); const got = [];
    for (const c of cand) { if (got.length >= (geo ? 5 : 7)) break; let okk = true; for (const g of got) if (Math.hypot(c[1] - g[1], c[2] - g[2]) < (geo ? 11 : 24)) okk = false; if (!okk || !ok(c[1], c[2], 2, 16)) continue; got.push(c); emit('turbine', c[1], c[2], G.windAng + 1.5708 + (rng() - 0.5) * 0.3, { block: 1, rank: 0, s: 0.9 + rng() * 0.2 }); stamp(3, c[1], c[2], 3, 0.5); }
    for (let i = 1; i < got.length; i++) if (Math.hypot(got[i][1] - got[i - 1][1], got[i][2] - got[i - 1][2]) < 60) track(wobble(got[i - 1][1], got[i - 1][2], got[i][1], got[i][2], 5, i));
  }
  const kit = { mk, ok, emit, barrier, span, stamp, track, path, wobble, ringPts, lamp, reserve, nearCiv, carTint, offRoad, rng, dark, WARM, COOL, KO };
  if (geo) placeGeo(G, F, kit);
  placeYards(G, F, kit);
  const oil = sites.find((s) => s.key === 'oil');
  if (oil) {                             // oil field: tank farm, flare, nodding pumps spread over the desert, pipelines
    const a = rng() * TAU, c = Math.cos(a), sn = Math.sin(a), L = (qx, qz) => [oil.x + qx * c - qz * sn, oil.z + qx * sn + qz * c];
    stamp(3, oil.x, oil.z, 17, 0.35);
    for (let k = -1; k <= 1; k++) { const p = L(k * 7.6, -6.5); if (!offRoad(p[0], p[1], 3.6)) continue; emit('otank', p[0], p[1], rng() * TAU, { block: 3.3, force: 1, rank: 0 }); stamp(1, p[0], p[1], 4.6, 0.4); }
    { const p = L(9.5, 6.5); emit('flare', p[0], p[1], 0, { block: 1, force: 1, rank: 0 }); stamp(1, p[0], p[1], 3, 0.7); lamp(p[0], p[1], 13, [1, 0.55, 0.2], 0.9); }
    { const p = L(-8, 6); if (offRoad(p[0], p[1], 3)) emit('shed', p[0], p[1], -a, { block: 2.4, force: 1, rank: 0.1 }); }
    for (let k = 0; k < 6; k++) { const p = L(-2 + k * 1.2 + rng(), 9 + rng() * 2); if (ok(p[0], p[1], 0.6, 1)) emit('barrel', p[0], p[1], rng() * TAU); }
    track(ringPts(oil.x, oil.z, 13.5, 0.8, oil.x));
    let made = 0;
    for (let k = 0; k < 40 && made < 7; k++) { const aa = rng() * TAU, d = 9 + rng() * 44, x = oil.x + Math.cos(aa) * d, z = oil.z + Math.sin(aa) * d; if (d < 21 && d > 13.5) continue; if (!ok(x, z, 2.6, 16)) continue; const yaw = rng() * TAU; emit('pumpjack', x, z, yaw, { block: 1.1, rank: 0.05 * made, resv: 3 }); stamp(1, x, z, 2.8, 0.6); made++;
      if (d > 21) { const e = L(0, -2), n = Math.floor(Math.hypot(x - e[0], z - e[1]) / 4), pl = []; for (let i = 3; i < n; i++) { pl.push(lerp(e[0], x, i / n), lerp(e[1], z, i / n)); } if (pl.length >= 4) barrier('pipe', pl, { rank: 0.3 }); track(wobble(oil.x + Math.cos(aa) * 14, oil.z + Math.sin(aa) * 14, x, z, 2.5, k)); } }
  }
  if (F.canal) {                         // palms, reeds and scrub along the canal
    const p = F.canal.pts, n = p.length / 3;
    for (let i = 2; i < n - 2; i += 1) {
      if (!F.canal.wet[i]) continue; const x = p[i * 3], z = p[i * 3 + 1], tx = p[i * 3 + 3] - p[i * 3 - 3], tz = p[i * 3 + 4] - p[i * 3 - 2], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
      for (const sd of [-1, 1]) {
        if (hash2f(i, sd, seed + 930) < 0.36) { const d = 4.4 + 2.2 * hash2f(i, sd + 5, seed + 931), px = x + nx * sd * d, pz = z + nz * sd * d; if (ok(px, pz, 0.7, 5)) { put(3, px, pz, 0.85 + 0.5 * hash2f(i, sd + 9, seed + 932), rng() * TAU, [0.92, 1.02, 0.9], 0.6 * rng(), 0); if (inMap(px, pz, 2)) resv[cellOf(px, pz)] = 1; } }
        if (hash2f(i, sd, seed + 933) < 0.5) { const d = 2.5 + 0.7 * rng(), px = x + nx * sd * d, pz = z + nz * sd * d; emit('reed', px, pz, rng() * TAU, { s: 0.8 + rng() * 0.5, tint: [0.8, 0.95, 0.6] }); }
        if (hash2f(i, sd, seed + 934) < 0.2) { const d = 3.6 + 3 * rng(), px = x + nx * sd * d, pz = z + nz * sd * d; if (ok(px, pz, 0.6, 5)) put(4, px, pz, 0.6 + rng() * 0.6, rng() * TAU, [0.85, 1.05, 0.8], rng(), 0); }
      }
    }
    { const bank = []; for (let i = 0; i < n; i += 2) bank.push(p[i * 3] - F.canal.dir[1] * 6.6, p[i * 3 + 1] + F.canal.dir[0] * 6.6); path(bank); }
  }
  if (F.port) {                          // harbour furniture
    const { C, n, t, qh, tip } = F.port, W = (a, b) => [C[0] + n[0] * a + t[0] * b, C[1] + n[1] * a + t[1] * b], seaYaw = Math.atan2(-n[1], n[0]), alongYaw = Math.atan2(-t[1], t[0]);
    for (let b = -14; b <= 14; b += 1) for (let a = -1; a <= 10; a += 1) { const p = W(a, b); stamp(3, p[0], p[1], 1.4, 0.85); }
    for (const b of [-7, 7]) for (let a = -12; a < -1; a += 1) { const p = W(a, b); stamp(3, p[0], p[1], 1.2, 0.8); }
    for (const b of [-6.5, 4]) { const p = W(2.2, b); emit('crane', p[0], p[1], seaYaw, { y: qh, block: 1.8, force: 1, rank: 0 }); }
    for (let b = -11; b <= 11; b += 5.4) { if (Math.abs(b - 4) < 2.2 || Math.abs(b + 6.5) < 2.2) continue; const p = W(6.3, b); if (!offRoad(p[0], p[1], 2)) continue; emit('cont', p[0], p[1], alongYaw + (rng() - 0.5) * 0.08, { y: qh, block: 1.9, force: 1, rank: 0.1 }); }
    { const p = W(15.5, -5); if (ok(p[0], p[1], 3, 1)) emit('whouse', p[0], p[1], seaYaw + 1.5708, { block: 3.6, rank: 0 }); }
    for (let b = -12; b <= 12; b += 8) { const p = W(0.1, b); emit('lamp', p[0], p[1], seaYaw + Math.PI, { y: qh, rank: 0.1 }); lamp(p[0], p[1], 8, WARM, 0.9); }
    for (const b of [-7, 7]) for (const sd of [-1, 1]) for (const a of [-5, -9.5]) { if (rng() < 0.3) continue; const p = W(a, b + sd * 1.95); emit('boat', p[0], p[1], seaYaw + 1.5708 + (rng() < 0.5 ? Math.PI : 0), { y: 0.03, rank: 0.2 }); }
    emit('lhouse', tip[0], tip[1], 0, { rank: 0 }); lamp(tip[0], tip[1], 9, [1, 0.9, 0.6], 0.8);
    for (let k = 0; k < 8; k++) { const p = W(1 + rng() * 8, -12 + rng() * 24); if (ok(p[0], p[1], 0.6, 1)) emit(rng() < 0.5 ? 'crate' : 'barrel', p[0], p[1], rng() * TAU, { y: qh }); }
  }
  const pitch = sites.find((s) => s.key === 'pitch');
  if (pitch) {                           // football pitch: chalk lines, goals, floodlights
    const c = parcel.cos, sn = parcel.sin, L = (qx, qz) => [pitch.x + qx * c - qz * sn, pitch.z + qx * sn + qz * c], ln = (x0, z0, x1, z1) => { const A = L(x0, z0), Bq = L(x1, z1), n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5); for (let i = 0; i <= n; i++) stamp(3, lerp(A[0], Bq[0], i / n), lerp(A[1], Bq[1], i / n), 0.5, 1); };
    ln(-8, -5, 8, -5); ln(-8, 5, 8, 5); ln(-8, -5, -8, 5); ln(8, -5, 8, 5); ln(0, -5, 0, 5);
    for (const sx of [-1, 1]) { const p = L(sx * 8, 0); emit('goal', p[0], p[1], -Math.atan2(sn, c) + (sx < 0 ? 1.5708 : -1.5708), { rank: 0, s: 1.6 }); for (const sz of [-1, 1]) { const f = L(sx * 9.5, sz * 6.5); emit('flood', f[0], f[1], -Math.atan2(sn, c) + (sx < 0 ? 1.5708 : -1.5708), { rank: 0.1 }); } }
    lamp(pitch.x, pitch.z, 14, COOL, 1.0); reserve(pitch.x, pitch.z, 11);
  }
  if ((biome === 'coast' || geo) && coastDist) {  // beach life
    for (let k = 0; k < (geo ? 2600 * (MAP / 240) ** 2 : 900); k++) { const x = 4 + rng() * (MAP - 8), z = 4 + rng() * (MAP - 8), d = coastDist(x, z); if (d < 2.2 || d > 6.5 || (geo && geo.adv > 3) || !nearCiv(x, z, geo ? 22 : 60) || (geo && geo.country(x, z) !== 0)) continue; if (ok(x, z, 0.8, 1)) emit('umbrella', x, z, rng() * TAU, { resv: 1 }); }
  }
  if (biome === 'coast' || biome === 'mount' || biome === 'green') {   // high-tension line across the map
    const horiz = biome === 'green'; let bx = MAP / 2, bs = -1e9;
    for (let x = 40; x <= MAP - 40; x += 5) { let m = 1e9; for (const s of sites) m = Math.min(m, Math.abs((horiz ? s.z : s.x) - x) - s.r0); const sc = Math.min(m, 30) + 4 * hash2f(x, 1, seed + 940); if (sc > bs) { bs = sc; bx = x; } }
    let prev = null;
    for (let v = -52; v <= MAP + 52; v += 36) {
      let done = false;
      for (const dv of [0, 5, -5, 10, -10]) { if (done) break; const u = bx + 6 * gnoise(v / 90, 2.2, seed + 941), x = horiz ? v + dv : u, z = horiz ? u : v + dv; if (heightAt(x, z) < 0.4 || !ok(x, z, 2.4, 1 | 4 | 16)) continue; const y = heightAt(x, z); emit('pylon', x, z, horiz ? 1.5708 : 0, { block: 1.1, rank: 0.05 }); if (prev) span('hwire', prev[0], prev[2], prev[1], x, z, y); prev = [x, y, z]; done = true; }
      if (!done) prev = null;
    }
  }
  if (biome === 'green' || biome === 'mount' || biome === 'redsand' || geo) {   // relay mast on a summit
    let best = null, bh = -1e9; for (let cz = 8; cz < NAV - 8; cz += 2) for (let cx = 8; cx < NAV - 8; cx += 2) { const x = cx * 2 + 1, z = cz * 2 + 1, h = heightAt(x, z); if (h > bh && G.slopeN[cz * NAV + cx] < 0.5 && ok(x, z, 2, 1 | 16) && (!geo || geo.country(x, z) === 0)) { let far = true; for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r1 + 6) far = false; if (far) { bh = h; best = [x, z]; } } }
    if (best) { emit('mast', best[0], best[1], rng() * TAU, { block: 1, rank: 0 }); lamp(best[0], best[1], 5, [1, 0.3, 0.2], 0.5); }
  }

  // ---- grass tufts and wadi reeds
  for (let cz = 0; cz < NAV; cz++) for (let cx = 0; cx < NAV; cx++) {
    const c = cz * NAV + cx; if (resv[c] || protect[c] === 1 || protect[c] === 2 || G.hN[c] < 0.5 || (geo && (G.zoneDepth(cx * 2 + 1, cz * 2 + 1) > 1 || G.onBeach(cx * 2 + 1, cz * 2 + 1)))) continue;
    const xm = cx * 2 + 1, zm = cz * 2 + 1, veg = cbil(vegC, xm, zm) * (1 - cbil(sandC, xm, zm)) * (1 - 0.8 * cbil(Mc, xm, zm)); if (veg < 0.16) continue;
    const fa = farmAt(xm, zm) > 0.5, wi = wIdx(xm, zm), n = fa ? 0 : (hash2f(cx, cz, seed + 950) < veg * 0.7 ? 1 : 0) + (hash2f(cx, cz, seed + 951) < veg * 0.3 ? 1 : 0);
    for (let q = 0; q < n; q++) { const x = cx * 2 + hash2f(c, q, seed + 952) * 2, z = cz * 2 + hash2f(c, q + 3, seed + 952) * 2, w2 = wIdx(x, z); if (rDist[w2] < rHw[w2] + 0.8 || padW[w2] > 0.6) continue; emit('tuft', x, z, hash2f(c, q + 6, seed + 952) * TAU, { s: 0.8 + 0.9 * hash2f(c, q + 9, seed + 952), tint: [veg, 0.85 + 0.3 * hash2f(c, q + 12, seed + 952), 0], rank: hash2f(c, q + 15, seed + 952) }); }
    if (wad[wi] > 0.3 && G.B.veg > 0.25 && veg > 0.3 && hash2f(cx, cz, seed + 953) < 0.3) emit('reed', xm + hash2f(c, 1, seed + 954) - 0.5, zm + hash2f(c, 2, seed + 954) - 0.5, 0, { s: 0.7 + 0.5 * hash2f(c, 3, seed + 954), tint: [0.75, 0.9, 0.55] });
  }

  // marks to texture: R tyre-track distance field, B paths
  for (let c = 0; c < WN2; c++) { const d = tdist[c]; if (d < 2.5 && padW[c] < 0.98) mk[c * 4] = Math.max(1, Math.round(255 * (1 - d / 2.5))); const p = pdist[c]; if (p < 1.6) mk[c * 4 + 2] = Math.round(235 * (1 - smoothstep(0.35, 1.6, p))); }
  const lampTex = new Uint8Array(LN * LN * 4); let any = false;
  for (let i = 0; i < LN * LN; i++) { for (let k = 0; k < 3; k++) { const v = lampAcc[i * 3 + k]; if (v > 0) { any = true; lampTex[i * 4 + k] = Math.min(255, Math.round(v * 127.5)); } } lampTex[i * 4 + 3] = 255; }
  F.lampTex = any ? lampTex : null;
}

// ---------------------------------------------------------------- the country map: frontiers, towns, farms, valley and coast life
function placeGeo(G, F, A) {
  const { geo, mission, seed, sites, roads, heightAt, rDist, rHw, wad, land, coastDist, farmAt, parcel, put } = G;
  const { mk, ok, emit, barrier, span, stamp, track, path, wobble, ringPts, lamp, reserve, carTint, offRoad, rng, dark, WARM, COOL } = A;
  const P = sites[0];
  const crossings = (line, r) => { const out = []; for (const rd of roads) { if (rd.patrol || rd.strip) continue; const p = rd.pts; for (let i = 2; i < p.length - 2; i += 2) if (distPoly(line, p[i], p[i + 1], false) < r && !out.some((g) => Math.hypot(g[0] - p[i], g[1] - p[i + 1]) < 9)) out.push([p[i], p[i + 1], p[i + 2] - p[i - 2], p[i + 3] - p[i - 1], rd.hw]); } return out; };
  const nrm = (pts, k) => { const a = Math.max(0, k - 2), b = Math.min(pts.length - 2, k + 2), nx = -(pts[b + 1] - pts[a + 1]), nz = pts[b] - pts[a], l = Math.hypot(nx, nz) || 1; return [nx / l, nz / l]; };

  // ---- fenced frontiers: security fence, smoothed sand strip, guard towers, lights, gates where the roads cross
  for (const name in geo.fences) {
    const pts = geo.fences[name], side = geo.sides[name], gaps = crossings(pts, 1.4);
    const gapF = (x, z) => { for (const g of gaps) if (Math.hypot(x - g[0], z - g[1]) < 3.3) return true; return wad[wIdx(x, z)] > 0.45; };
    barrier('bfence', pts, { block: 1, flags: 17, rank: 0.02, gap: gapF, runs: 1 });
    path(geo.offset(pts, 1.9 * side));
    for (let k = 14; k + 1 < pts.length; k += 2) {
      const n = nrm(pts, k), i = k >> 1;
      if (i % 15 === 7) { const x = pts[k] + n[0] * side * 8.6, z = pts[k + 1] + n[1] * side * 8.6; if (ok(x, z, 1.6, 16)) { emit('guard', x, z, Math.atan2(-n[0] * side, -n[1] * side), { block: 1, rank: 0 }); stamp(3, x, z, 2.6, 0.4); } }
      if (dark && i % 7 === 3) { const x = pts[k] + n[0] * side * 7.2, z = pts[k + 1] + n[1] * side * 7.2; if (ok(x, z, 0.5, 1)) { emit('flood', x, z, Math.atan2(-n[0] * side, -n[1] * side), { rank: 0.3 }); lamp(pts[k] + n[0] * side * 2, pts[k + 1] + n[1] * side * 2, 10, COOL, 0.55); } }
    }
    for (const g of gaps) {                              // gates: barrier baskets and a sign beside the road
      const l = Math.hypot(g[2], g[3]) || 1, tx = g[2] / l, tz = g[3] / l, yaw = Math.atan2(-tz, tx);
      for (const sd of [-1, 1]) { const x = g[0] - tz * sd * (g[4] + 2.3), z = g[1] + tx * sd * (g[4] + 2.3); if (ok(x, z, 1.2, 16 | 1)) emit('hesco', x, z, yaw, { block: 1, rank: 0.05 }); }
      const sx = g[0] - tz * (g[4] + 1.2) + tx * 5, sz = g[1] + tx * (g[4] + 1.2) + tz * 5; if (ok(sx, sz, 0.4, 1)) emit('sign', sx, sz, yaw + 1.5708, { rank: 0.2 });
      stamp(3, g[0], g[1], 4.5, 0.35); if (dark) lamp(g[0], g[1], 9, COOL, 0.7);
    }
  }
  // ---- quiet frontiers: a light fence with marker signs and a worn track
  for (const name in geo.quiet) {
    const pts = geo.quiet[name], side = geo.sides[name];
    barrier('fence', pts, { rank: 0.25, runs: 1, flags: 1, gap: (x, z) => hash2f(x | 0, z | 0, seed + 961) < 0.1 });
    path(geo.offset(pts, 2.4 * side));
    for (let k = 6; k + 1 < pts.length; k += 16) { const n = nrm(pts, k), x = pts[k] + n[0] * side * 1.2, z = pts[k + 1] + n[1] * side * 1.2; if (ok(x, z, 0.4, 1)) emit('sign', x, z, Math.atan2(n[0] * side, n[1] * side), { rank: 0.3 }); }
  }
  // ---- salt crust around the Dead Sea
  for (let z = geo.deadC[1] - 36; z < geo.deadC[1] + 36; z += 1.5) for (let x = geo.deadC[0] - 28; x < geo.deadC[0] + 28; x += 1.5) { const sl = -geo.biome4(x, z)[3]; if (sl > 0.25 && heightAt(x, z) > -0.3) stamp(3, x, z, 2.0, Math.min(1, sl * 1.1)); }

  // ---- towns: apartment blocks between and behind the houses the game places (ring 11 / 14 around the centre), towers on the seafront.
  //      Nothing that blocks goes near the headquarters or the bases; the middle of every town stays open.
  const TAU2 = Math.PI * 2, towns = sites.filter((s) => s.kind === 'town' || s.kind === 'vill');
  const built = [];                                   // [x, z, half x, half z] of everything that stands in a town
  for (const h of G.houses) built.push([h[0], h[1], 3.1, 3.1]);
  for (const q of sites) { if (q.kind === 'house' && (q.key === 'start' || q.key === 'econ')) built.push([q.x, q.z, q.r0 - 1.2, q.r0 - 1.2]); else if (q.kind === 'pile') built.push([q.x, q.z, 3.6, 3.6]); else if (q.kind === 'field') built.push([q.x, q.z, q.hx + 1.5, q.hz + 1.5]); else if (q.kind === 'player') built.push([q.x, q.z, 13, 13]); else if (q.kind === 'base') built.push([q.x, q.z, 18, 18]); else if (q.kind === 'foe') built.push([q.x, q.z, q.r0 + 2, q.r0 + 2]); }
  const BG = { bg_house_a: [6, 6], bg_house_b: [7, 6], bg_house_c: [6, 7], bg_house_d: [7, 7], bg_apt_a: [8, 7], bg_apt_b: [10, 7], bg_apt_c: [7, 7], bg_shop_a: [8, 6], bg_shop_b: [10, 7], bg_shed_a: [8, 6], bg_kiosk: [8, 6], bg_cafe: [8, 6], bg_villa: [7, 6] };
  const roadGap = (x, z) => { const wi = wIdx(x, z); return rDist[wi] - (rHw[wi] < 1.5 || rHw[wi] > 2.3 ? rHw[wi] : Math.max(rHw[wi], 2.25)); };
  const fitsBg = (x, z, hx, hz) => {
    if (x - hx < 4 || z - hz < 4 || x + hx > MAP - 4 || z + hz > MAP - 4 || geo.country(x, z) !== 0 || coastDist(x, z) < hx + 1.6 || geo.riverD(x, z) < hx + 3.5 || geo.borderD(x, z) < hx + 5.5) return false;
    for (const b of built) if (Math.abs(x - b[0]) < hx + b[2] + 0.25 && Math.abs(z - b[1]) < hz + b[3] + 0.25) return false;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (roadGap(x + a * hx, z + c * hz) < 0.45) return false;
    const y = heightAt(x, z), e = Math.max(Math.abs(heightAt(x + hx, z + hz) - y), Math.abs(heightAt(x - hx, z - hz) - y), Math.abs(heightAt(x + hx, z - hz) - y), Math.abs(heightAt(x - hx, z + hz) - y)); return y > 0.5 && e < 0.8;
  };
  // a town beach: rocks on the breakwaters, the promenade with its palms, lamps, benches and stalls, umbrellas and bathers on the sand, boats behind the mole
  for (const b of geo.beaches || []) {
    const ct = G.cities.find((q) => q.plan.n === mission.cities[b.i].n), w = b.w, face = (k) => { const s = b.sea(k); return Math.atan2(s[0], s[1]); }, GREY = () => { const v = 0.95 + 0.3 * rng(); return [v * 1.04, v, v * 0.93]; };
    for (const q of b.rocks) { const p = q.pts; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = Math.hypot(dx, dz), m = Math.ceil(L / 0.62), cap = q.mole ? 0 : 3; for (let j = -cap; j < m + cap; j++) { const t = (j + rng()) / m; for (const o of q.mole ? [-2.5, -1.7, 1.7, 2.5] : [-2.2, -1.1, 0, 1.1, 2.2]) { const e = o + (rng() - 0.5) * 0.9, x = p[k] + dx * t - dz / L * e, z = p[k + 1] + dz * t + dx / L * e; if (heightAt(x, z) > -1.3 && (!q.mole || coastDist(x, z) < 2)) put(5, x, z, 0.62 + 0.5 * rng(), rng() * TAU, GREY(), rng() * 0.55, 0); } } } }
    const prom = [], lk = b.a - 4, hk = b.b + 4, okP = (x, z) => heightAt(x, z) > 0.4 && inMap(x, z, 3);
    for (let k = lk; k <= hk; k += 2) { const e = b.at(k, -1.4); if (okP(e[0], e[1])) prom.push(e[0], e[1]); } if (ct) { ct.prom = prom; ct.promW = 5; }
    const free = (x, z, r) => { const wi = wIdx(x, z); return rDist[wi] > rHw[wi] + 0.6 + r && (!ct || !inLot(ct.plan, x, z, r)); };
    for (let k = lk + 2; k < hk; k += 1) {
      const f = face(k), m = k - lk;
      if (m % 5 === 0) for (const o of [0.5, -3.3]) { const e = b.at(k, o); if (free(e[0], e[1], 0.4)) { put(3, e[0], e[1], 0.62 + 0.22 * rng(), rng() * TAU, [0.95, 1, 0.9], 0.02, 0); reserve(e[0], e[1], 0.5); } }
      if (m % 10 === 3) { const e = b.at(k, -0.6); emit('lamp', e[0], e[1], f, { rank: 0.1 }); lamp(e[0], e[1], 9, WARM, 1); }
      if (m % 5 === 2) { const e = b.at(k, 0.2); emit('bench', e[0], e[1], f, { rank: 0.1 + 0.6 * rng() }); if (m % 15 === 2) { const q = b.at(k + 1.6, 0.2); emit('bin', q[0], q[1], f, { rank: 0.4 }); } }
      if (m % 34 === 21) { const e = b.at(k, 3.2); emit('stall', e[0], e[1], f + Math.PI, { rank: 0.05 }); for (const d of [-2.6, 2.6]) { const q = b.at(k + d, 3.4); emit('umbrella', q[0], q[1], rng() * TAU, { rank: 0.2 }); } }
      if (rng() < 0.42) { const e = b.at(k + rng(), -2.4 + 2.4 * rng()); if (free(e[0], e[1], 0.1)) emit('folk', e[0], e[1], rng() < 0.7 ? f + (rng() < 0.5 ? 1.57 : -1.57) : rng() * TAU, { rank: 0.08 + 0.8 * rng() }); }
    }
    // rows of umbrellas follow the water; people under them, at the water's edge and in the shallows
    for (let k = b.a; k <= b.b; k += 2.5) for (const o of [w - 5.5, w - 8.6, w - 11.7, w - 14.6]) {
      const dens = 0.62 + 0.38 * gnoise(k / 13, o / 9, seed + 777) - (o < w - 10 ? 0.22 : 0), e = b.at(k + (rng() - 0.5) * 0.9, o + (rng() - 0.5) * 1.1); if (Math.abs(k - b.mole) < 3 || rng() > dens || heightAt(e[0], e[1]) < 0.3 || coastDist(e[0], e[1]) < 3) continue;
      emit('umbrella', e[0], e[1], rng() * TAU, { rank: 0.02 + 0.55 * rng() }); if (rng() < 0.75) for (let j = rng() < 0.4 ? 2 : 1; j > 0; j--) { const a = rng() * TAU; emit('folk', e[0] + Math.cos(a) * 1.0, e[1] + Math.sin(a) * 1.0, rng() * TAU, { rank: 0.08 + 0.8 * rng() }); }
    }
    for (let k = b.a; k <= b.b; k += 1) if (rng() < 0.55) { const e = b.at(k, w - 4 + 5.5 * rng()), h = heightAt(e[0], e[1]); if (Math.abs(k - b.mole) > 3 && h > -0.6) emit('folk', e[0], e[1], rng() * TAU, { rank: 0.08 + 0.8 * rng() }); }
    if (b.rocks.length) for (let j = 0; j < 6; j++) for (const sd of [-1, 1]) if (rng() < 0.8) { const s = b.sea(b.mole), e = b.at(b.mole, w + 5 + j * 3), tx = -s[1] * sd, tz = s[0] * sd; emit(j % 3 === 1 ? 'yacht' : 'boat', e[0] + tx * 5.2, e[1] + tz * 5.2, Math.atan2(tx, tz) + (rng() < 0.5 ? Math.PI : 0), { y: 0.03, rank: 0.1 + 0.4 * rng(), tint: j % 3 === 1 ? [1.9, 1.9, 1.9] : undefined }); }
  }
  // a city laid out by src/cities.js: its buildings belong to the game; here come the pavements, street trees, parked cars and gardens
  function dressCity(s) {
    const ct = G.cities.find((q) => q.plan === s.plan), pl = s.plan, dry = geo.flavour(s.x, s.z) === 'desert' && s.z > 0.64 * MAP, sea = coastDist(s.x, s.z) < 70 && geo.body < 2, green = geo.flavour(s.x, s.z) === 'green';
    const land = (x, z) => coastDist(x, z) > 3 && heightAt(x, z) > 0.5 && geo.country(x, z) === 0, rk = () => 0.12 + 0.84 * rng();
    const tree = (x, z, sc, rank) => put(sea || dry ? (rng() < 0.6 ? 3 : 1) : green ? (rng() < 0.4 ? 0 : 1) : rng() < 0.5 ? 1 : 2, x, z, sc, rng() * TAU, [0.92, 1, 0.9], rank === undefined ? rk() : rank, 0);
    const bush = (x, z, sc) => put(4, x, z, sc, rng() * TAU, [0.78, 1, 0.72], rk(), 0), car = (x, z, yaw) => emit(rng() < 0.14 ? 'van' : 'car', x, z, yaw, { tint: carTint(), s: 0.92, rank: 0.04 + 0.6 * rng() });
    // rows of 4 u pieces between two points of a lot, stretched a little to fit
    const row = (name, f, u0, v0, u1, v1, o) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 4)), sx = L / n / 4; if (L < 1.5) return; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = local(f, u0 + (u1 - u0) * t, v0 + (v1 - v0) * t), q = local(f, u1, v1), q0 = local(f, u0, v0), hx = (q[0] - q0[0]) / n / 2, hz = (q[1] - q0[1]) / n / 2; if (land(p[0], p[1]) && Math.abs(heightAt(p[0] + hx, p[1] + hz) - heightAt(p[0] - hx, p[1] - hz)) < 0.3 * L / n) emit(name, p[0], p[1], Math.atan2(-(q[1] - q0[1]), q[0] - q0[0]), Object.assign({ sx, rank: 0.05 + 0.6 * rng() }, o)); } };
    const hedge = (f, u0, v0, u1, v1) => row(dry ? 'gwall' : 'hedge', f, u0, v0, u1, v1), wall = (f, u0, v0, u1, v1) => row('gwall', f, u0, v0, u1, v1);
    const prop = (name, f, u, v, yaw, o) => { const p = local(f, u, v); if (land(p[0], p[1])) emit(name, p[0], p[1], f.rot + yaw, Object.assign({ rank: 0.1 + 0.6 * rng() }, o)); };
    ct.dry = dry;
    // country roads that run in across the pavement
    for (const rd of roads) { if (rd.plan || rd.type !== 2 || rd.strip) continue; const p = rd.pts; let run = []; const cut = () => { if (run.length > 2) ct.links.push(run); run = []; }; for (let i = 0; i < p.length; i += 2) { let d = 99; if (Math.abs(p[i] - pl.x) < 70 && Math.abs(p[i + 1] - pl.z) < 70) for (const st of ct.streets) { const h = halfStreet(st.w); for (let k = 0; k < st.pts.length; k += 2) d = Math.min(d, Math.hypot(st.pts[k] - p[i], st.pts[k + 1] - p[i + 1]) - h); } if (d < 0.8) run.push(p[i], p[i + 1]); else cut(); } cut(); }
    const busy = (x, z) => { if (!land(x, z)) return true; const wi = wIdx(x, z); if (rHw[wi] <= 2.3 && rDist[wi] < rHw[wi] + 1.4) return true; for (const q of G.nearSites(x, z)) { if (q.lot || q.plan || q.kind === 'gate') continue; if (q.kind === 'area' ? Math.abs(x - q.x) < q.hx + 3 && Math.abs(z - q.z) < q.hz + 3 : Math.hypot(x - q.x, z - q.z) < (q.box ? Math.hypot(q.box[0], q.box[1]) / 2 : 5) + 1) return true; } return false; };
    ct.fill = fillBlocks(pl, ct.streets, busy, rng);
    // low houses and workshops on the ground that is left inside the blocks: from an angle the town reads as one built-up area
    ct.low = []; { const zp = (G.homeZones || []).reduce((b, q) => { const d = Math.hypot(q.x - pl.x, q.z - pl.z); return !b || d < b[1] ? [q, d] : b; }, null); ct.zone = zp ? zp[0].poly : null;
      const hills = s.z > 0.37 * MAP && !sea && !dry, KS = sea ? ['bg_apt_a', 'bg_villa', 'bg_shop_b', 'bg_villa'] : hills ? ['bg_apt_a', 'bg_house_b', 'bg_shop_b', 'bg_house_b'] : ['bg_house_b', 'bg_house_a', 'bg_shop_b', 'bg_house_a'], WALL = sea ? [1.06, 1.06, 1.04] : hills ? [1.04, 0.95, 0.8] : dry ? [1.04, 0.95, 0.82] : [1.03, 0.99, 0.93], R = zp ? Math.ceil(zp[0].r) : 60;
      const spot = (x, z, w, d, rot) => { const f = { x, z, rot }; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = local(f, a * w / 2, b * d / 2), wi = wIdx(p[0], p[1]); if (G.zoneDepth(p[0], p[1]) < G.CORE || rDist[wi] < rHw[wi] + 0.95 || inLot(pl, p[0], p[1], 0.8) || busy(p[0], p[1])) return null; for (const q of ct.fill) { const c = Math.cos(q.rot), n = Math.sin(q.rot), dx = p[0] - q.x, dz = p[1] - q.z; if (Math.abs(dx * c - dz * n) < q.w / 2 + 0.4 && Math.abs(dx * n + dz * c) < q.d / 2 + 0.4) return null; } }
        for (const q of ct.low) if (Math.hypot(q.x - x, q.z - z) < 11) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { let p = local(f, a * w / 2, b * d / 2), c = Math.cos(q.rot), n = Math.sin(q.rot), dx = p[0] - q.x, dz = p[1] - q.z; if (Math.abs(dx * c - dz * n) < q.w / 2 + 0.5 && Math.abs(dx * n + dz * c) < q.d / 2 + 0.5) return null; p = local(q, a * q.w / 2, b * q.d / 2); c = Math.cos(rot); n = Math.sin(rot); dx = p[0] - x; dz = p[1] - z; if (Math.abs(dx * c - dz * n) < w / 2 + 0.5 && Math.abs(dx * n + dz * c) < d / 2 + 0.5) return null; }
        const h = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([a, b]) => { const p = local(f, a * w / 2, b * d / 2); return heightAt(p[0], p[1]); }), lo = Math.min(...h); return lo > 0.6 && Math.max(...h) - lo < 0.9 ? lo : null; };
      let n = 0; for (const small of [0, 1, 2]) for (let j = -R; j <= R; j += 1.5) for (let i = -R; i <= R; i += 1.5) { const x = pl.x + i, z = pl.z + j; if (ct.low.length > 70 || G.zoneDepth(x, z) < G.CORE + 2) continue; let near = null, nd = 1e9; for (const l of pl.lots) { const e = (l.x - x) ** 2 + (l.z - z) ** 2; if (e < nd) { nd = e; near = l; } } if (!near) continue;
        const k = small ? (sea ? (n % 2 ? 'bg_kiosk' : 'bg_cafe') : small === 2 ? 'bg_shop_a' : KS[1]) : KS[n % 4], q = BG[k], sc = (small === 2 ? 0.4 : small ? 0.52 : 0.72) + 0.08 * rng(), rot = near.rot + (n % 3 === 1 ? Math.PI / 2 : 0), w = q[0] * sc, d = q[1] * sc, lo = spot(x, z, w, d, rot); if (lo === null) continue; const br = 0.9 + 0.16 * rng();
        emit(k, x, z, rot, { y: lo + 0.04, s: sc, tint: WALL.map((v) => v * br), rank: 0.02 + 0.4 * rng() }); ct.low.push({ x, z, w, d, rot }); reserve(x, z, w * 0.5); n++; } }
    for (const f of ct.fill) { const w = f.w / 2, d = f.d / 2;
      if (f.t === 'cars') { for (let u = -w + 1.42; u < w - 0.7; u += 1.45) if (rng() < 0.62) { const p = local(f, u, -d + 1.55); car(p[0], p[1], f.rot + (rng() < 0.5 ? Math.PI : 0)); } hedge(f, -w, -d - 0.45, w, -d - 0.45); hedge(f, -w - 0.4, -d, -w - 0.4, d - 0.5); hedge(f, w + 0.4, -d, w + 0.4, d - 0.5); continue; }
      if (f.t !== 'garden') { for (const sd of [-1, 1]) if (rng() < 0.85) prop('bench', f, sd * 1.35, d * 0.55, -sd * Math.PI / 2); prop('bin', f, 1.2, d - 0.6, 0); if (f.t === 'square') { prop('bench', f, -2.4, -2.4, Math.PI / 4); prop('stall', f, 0, 0.4, 0, { rank: 0.05 }); } }
      const n = f.t === 'garden' ? 2 + (f.w * f.d / 22 | 0) : 4 + (f.w * f.d / 16 | 0);
      for (let k = 0; k < n; k++) for (let t = 0; t < 5; t++) { const u = (rng() * 2 - 1) * (w - 0.8), v = (rng() * 2 - 1) * (d - 0.8); if (Math.abs(u) < 1.1 || (f.t !== 'garden' && Math.abs(v) < 1.1)) continue; const p = local(f, u, v); if (land(p[0], p[1])) rng() < 0.7 ? tree(p[0], p[1], 0.6 + 0.35 * rng()) : bush(p[0], p[1], 0.6 + 0.3 * rng()); break; }
      hedge(f, -w + 0.3, -d + 0.2, w - 0.3, -d + 0.2); hedge(f, -w + 0.2, -d + 0.6, -w + 0.2, d - 0.4); hedge(f, w - 0.2, -d + 0.6, w - 0.2, d - 0.4);
      if (f.t === 'garden') { wall(f, -w + 0.2, d - 0.1, -0.9, d - 0.1); wall(f, 0.9, d - 0.1, w - 0.2, d - 0.1); }
    }
    ct.yards = []; let ny = 0;
    for (const l of pl.lots) {      // the yard of a building: a car park, a planted court, a hedge or a low wall behind it, a tree beside it
      const q = (BLDS[l.k] || { s: [6, 6] }).s, w = q[0] / 2, d = q[1] / 2, clear = (u, v) => { const p = local(l, u, v), wi = wIdx(p[0], p[1]); return rDist[wi] > (rHw[wi] > 2.3 ? rHw[wi] + 0.9 : rHw[wi] + 1) && !inLot(pl, p[0], p[1], 0.3) && land(p[0], p[1]); };
      { const D = 3.1, v0 = -d - 0.5 - D / 2, inFill = (p) => ct.fill.concat(ct.low, ct.yards).some((f) => { const c = Math.cos(f.rot), n = Math.sin(f.rot), dx = p[0] - f.x, dz = p[1] - f.z; return Math.abs(dx * c - dz * n) < f.w / 2 + 0.3 && Math.abs(dx * n + dz * c) < f.d / 2 + 0.3; }); let good = true; for (const u of [-w, -w / 2, 0, w / 2, w]) for (const v of [v0 - D / 2, v0, v0 + D / 2 - 0.4]) if (good && (!clear(u, v) || inFill(local(l, u, v)))) good = false;
        if (good) { const p = local(l, 0, v0), y = { x: p[0], z: p[1], w: w * 2, d: D, rot: l.rot, t: ny++ % 3 === 1 ? 'court' : 'cars' }; ct.yards.push(y);
          if (y.t === 'cars') { for (let u = -w + 1.42; u < w - 0.7; u += 1.45) if (rng() < 0.6) { const c = local(y, u, 0); car(c[0], c[1], y.rot + (rng() < 0.5 ? Math.PI : 0)); } } else for (let u = -w + 1.4; u < w - 1; u += 1.9) { const c = local(y, u, 0); rng() < 0.6 ? tree(c[0], c[1], 0.5 + 0.2 * rng(), 0.3 * rng()) : bush(c[0], c[1], 0.6); } hedge(y, -w, -D / 2 - 0.3, w, -D / 2 - 0.3); continue; } }
      if (clear(-w, -d - 1.5) && clear(w, -d - 1.5) && clear(0, -d - 1.5)) (rng() < 0.5 ? hedge : wall)(l, -w - 1, -d - 1.4, w + 1, -d - 1.4);
      if (rng() < 0.3 && clear(w + 0.9, 0)) prop('ubox', l, w + 0.45, 0, Math.PI / 2); else if (rng() < 0.25 && clear(-w - 1, 0)) prop('dumpster', l, -w - 0.9, 0, 0);
      for (const [u, v] of [[-w - 1.1, -d + 1], [w + 1.1, -d + 1], [-w - 1.1, d - 0.6], [w + 1.1, d - 0.6]]) if (rng() < 0.6 && clear(u, v)) { const p = local(l, u, v); rng() < 0.55 ? tree(p[0], p[1], 0.55 + 0.3 * rng()) : bush(p[0], p[1], 0.6); }
    }
    // along the pavements: lamps and trees in turn, parked cars at the kerb, a few bus stops on the wide streets, one place where the road is dug up
    let stops = 0; { const rd = ct.streets[(rng() * ct.streets.length) | 0]; if (rd && rd.pts.length > 40) { const k = (rd.pts.length >> 2) * 2, tx = rd.pts[k + 2] - rd.pts[k], tz = rd.pts[k + 3] - rd.pts[k + 1], l = Math.hypot(tx, tz) || 1; emit('roadwork', rd.pts[k] - tz / l * 1.6, rd.pts[k + 1] + tx / l * 1.6, Math.atan2(tx, tz), { rank: 0.3 }); } }
    for (const rd of ct.streets) {
      const p = rd.pts, n = p.length >> 1, hw = halfRoad(rd.w), js = ct.meets.flatMap((J) => J.arms.filter((r) => r[0] === rd).map((r) => [r[1], halfStreet(J.arms.find((o) => o[0] !== rd)[0].w)])), nearJ = (i) => Math.min(99, ...js.map(([q, h]) => Math.abs(q - i) - h)); let skip = -1;
      for (let i = 1; i < n - 1; i++) {
        const tx0 = p[i * 2 + 2] - p[i * 2 - 2], tz0 = p[i * 2 + 3] - p[i * 2 - 1], tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl, e = nearJ(i); if (e < 0.4) continue;
        for (const sd of [-1, 1]) {
          const nx = -tz * sd, nz = tx * sd, at = (d) => [p[i * 2] + nx * d, p[i * 2 + 1] + nz * d], ph = (i + (sd > 0 ? 6 : 0)) % 12;
          const face = Math.atan2(-nx, -nz);
          if (wide(rd.w) && stops < 3 && e > 6 && i % 17 === (sd > 0 ? 9 : 3)) { const q = at(hw + 0.95); stops++; emit('busstop', q[0], q[1], face, { rank: 0.05 }); const b = at(hw + 1.1); emit('bin', b[0] + tx * 3, b[1] + tz * 3, face, { rank: 0.3 }); skip = i + 3; }
          if (i < skip && sd !== 0 && wide(rd.w)) continue;
          if (ph === 2) { const q = at(hw + 0.42); emit('lamp', q[0], q[1], Math.atan2(tx * sd, tz * sd), { rank: 0.1 }); lamp(q[0] - nx * 0.6, q[1] - nz * 0.6, 8.5, WARM, 0.95); }
          else if (ph === 5 || ph === 8 || ph === 11) { const q = at(hw + 0.62); if (rng() < 0.9) tree(q[0], q[1], 0.5 + 0.2 * rng(), 0.02 + 0.6 * rng()); }
          if (KERB_CARS && e > 4.6 && i % 3 === 1 && (wide(rd.w) || sd > 0) && rng() < (wide(rd.w) ? 0.75 : 0.55)) { const q = at(hw - 0.58); car(q[0], q[1], Math.atan2(tx, tz) + (sd > 0 ? Math.PI : 0)); }
        }
      }
    }
    for (const l of pl.lots) stamp(3, l.x, l.z, 6.5, 0.12);
  }
  for (const s of towns) {
    if (geo.country(s.x, s.z) !== 0) continue;
    if (s.plan) { dressCity(s); continue; }
    const vill = s.kind === 'vill', cd0 = coastDist(s.x, s.z), dry = geo.flavour(s.x, s.z) === 'desert', hillsTown = !vill && cd0 > 45 && s.z > 90 && !dry, sea = !vill && cd0 < 30, R = vill ? 16 : 23, palm = geo.flavour(s.x, s.z) !== 'green';
    // the character of the place: what is built, and the colour of its walls
    const kinds = vill ? ['bg_house_a', 'bg_house_b', 'bg_house_a', 'bg_shed_a', 'bg_house_c'] : sea ? ['bg_apt_b', 'bg_apt_a', 'bg_shop_b', 'bg_apt_c', 'bg_apt_a', 'bg_house_d', 'bg_shop_a'] : hillsTown ? ['bg_apt_a', 'bg_house_d', 'bg_house_c', 'bg_apt_a', 'bg_shop_b', 'bg_house_d'] : dry ? ['bg_apt_a', 'bg_house_b', 'bg_apt_b', 'bg_house_a', 'bg_shop_a', 'bg_house_d'] : ['bg_house_c', 'bg_house_d', 'bg_house_b', 'bg_apt_a', 'bg_shop_a', 'bg_house_a'];
    const wall = hillsTown ? [1.0, 0.92, 0.76] : dry ? [1.0, 0.92, 0.8] : sea ? [1.02, 1.02, 1.0] : vill ? [0.98, 0.93, 0.84] : [1, 0.97, 0.92];
    let made = 0; const cap = vill ? 14 : sea ? 44 : 34;
    const stand = (x, z, yaw, k0, back) => {
      for (let t = 0; t < 4; t++) {
        const k = t === 3 ? 'bg_house_a' : kinds[(k0 + t) % kinds.length], sc = (t === 3 ? 0.5 : 0.58) + 0.06 * rng(), q = BG[k], turn = Math.abs(Math.sin(yaw)) > 0.7, hx = (turn ? q[1] : q[0]) * sc / 2, hz = (turn ? q[0] : q[1]) * sc / 2;
        const ox = Math.sin(yaw), oz = Math.cos(yaw), px = x - ox * (back + q[1] * sc / 2), pz = z - oz * (back + q[1] * sc / 2); if (!fitsBg(px, pz, hx, hz)) continue;
        const br = 0.92 + 0.14 * rng(); built.push([px, pz, hx, hz]);
        const lo = Math.min(heightAt(px + hx, pz + hz), heightAt(px - hx, pz - hz), heightAt(px + hx, pz - hz), heightAt(px - hx, pz + hz), heightAt(px, pz));
        emit(k, px, pz, yaw, { y: Math.max(lo + 0.05, heightAt(px, pz) - 0.25), s: sc, tint: wall.map((v) => v * br), rank: made < 10 ? 0.02 * made : Math.min(0.97, 0.22 + 0.75 * (made - 10) / (cap - 10)) });
        reserve(px, pz, Math.max(hx, hz) * 0.8); lamp(px + ox * hz, pz + oz * hz, 5, WARM, 0.4); made++; return true;
      }
      return false;
    };
    // along both sides of every street, then the yards behind
    for (const rd of roads) {
      if (!rd.street || rd.town !== s) continue; const p = rd.pts, n = p.length >> 1, dx = Math.sign(Math.round(p[2 * n - 2] - p[0])), dz = Math.sign(Math.round(p[2 * n - 1] - p[1]));
      for (const sd of [-1, 1]) for (let i = 1; i < n - 1 && made < cap; i += 1) { if (stand(p[i * 2] - dz * sd * (rd.hw + 0.75), p[i * 2 + 1] + dx * sd * (rd.hw + 0.75), Math.atan2(dz * sd, -dx * sd), made + (s.x | 0), 0)) i += 2; }
      // pavements, parked cars, street trees
      for (let i = 0; i < n; i++) for (const sd of [-1, 1]) stamp(3, p[i * 2] - dz * sd * (rd.hw + 0.55), p[i * 2 + 1] + dx * sd * (rd.hw + 0.55), 0.95, 0.75);
      for (let i = 2; i < n - 2; i += 3) for (const sd of [-1, 1]) {
        const x = p[i * 2] - dz * sd * (rd.hw - 0.05), z = p[i * 2 + 1] + dx * sd * (rd.hw - 0.05), r = rng();
        if (KERB_CARS && r < 0.34) emit('car', x, z, Math.atan2(dx, dz) + (sd > 0 ? Math.PI : 0), { tint: carTint(), s: 0.8, rank: 0.15 + 0.8 * rng() });
        else if (r < 0.62) { const tx = x - dz * sd * 0.75, tz = z + dx * sd * 0.75; if (roadGap(tx, tz) > 0.2 && !built.some((b) => Math.abs(tx - b[0]) < b[2] + 0.3 && Math.abs(tz - b[1]) < b[3] + 0.3)) put(palm && (sea || dry) ? 3 : 1, tx, tz, 0.5 + rng() * 0.25, rng() * TAU2, [0.92, 1, 0.9], 0.25 + 0.7 * rng(), 0); }
      }
    }
    for (let k = 0; k < 260 && made < cap; k++) { const a = rng() * TAU2, d = 4 + Math.sqrt(rng()) * (R - 4), x = Math.round(s.x + Math.cos(a) * d), z = Math.round(s.z + Math.sin(a) * d); stand(x, z, (rng() * 4 | 0) * Math.PI / 2, k, -1.5); }
    // gardens: low walls, trees and shrubs between the houses
    for (let k = 0; k < (vill ? 50 : 110); k++) {
      const a = rng() * TAU2, d = 3 + Math.sqrt(rng()) * R, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (coastDist(x, z) < 3 || heightAt(x, z) < 0.5 || geo.country(x, z) !== 0 || roadGap(x, z) < 0.7 || built.some((b) => Math.abs(x - b[0]) < b[2] + 0.35 && Math.abs(z - b[1]) < b[3] + 0.35)) continue;
      const r = rng(); if (r < 0.16) { if (roadGap(x, z) > 2 && !built.some((b) => Math.abs(x - b[0]) < b[2] + 1.4 && Math.abs(z - b[1]) < b[3] + 1.4)) emit('wall', x, z, (rng() * 2 | 0) * Math.PI / 2, { sx: 0.6, sy: 0.7, rank: 0.3 + 0.6 * rng() }); } else put(r < 0.55 ? 4 : r < 0.8 ? 2 : palm ? 3 : 1, x, z, 0.45 + rng() * 0.35, rng() * TAU2, [0.9, 1, 0.88], 0.2 + 0.78 * rng(), 0);
    }
    stamp(3, s.x, s.z, vill ? 9 : 15, 0.16);
  }
  // ---- farm villages in the fields: a few tiled houses round a yard, sheds, a water tower, windbreak trees
  { const got = [];
    for (let k = 0; k < 500 * (MAP / 240) ** 2 && got.length < 9 * (MAP / 240) ** 2; k++) {
      const x = 14 + rng() * (MAP - 28), z = 14 + rng() * (MAP - 28); if (farmAt(x, z) < 0.6 || geo.country(x, z) !== 0 || !ok(x, z, 6, 16)) continue;
      let far = true; for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r0 + 13) far = false; for (const g of got) if (Math.hypot(x - g[0], z - g[1]) < 30) far = false; if (!far) continue;
      got.push([x, z]); const a0 = Math.atan2(parcel.sin, parcel.cos), n = 4 + (rng() * 3 | 0);
      stamp(3, x, z, 7.5, 0.22); path(ringPts(x, z, 4.2, 0.5, x));
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, d = 6.2 + (i % 2) * 1.4, hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d; if (!ok(hx, hz, 1.8, 16)) continue; emit(i === 1 ? 'shed' : 'villa', hx, hz, -a + 1.5708, { block: 1.5, rank: 0.08 * i, s: i === 1 ? 0.8 : 1 }); lamp(hx - Math.cos(a) * 2, hz - Math.sin(a) * 2, 5, WARM, 0.5); if (rng() < 0.6) { const tx = hx + Math.cos(a + 0.9) * 2.6, tz = hz + Math.sin(a + 0.9) * 2.6; if (ok(tx, tz, 0.8, 0)) put(z < 96 ? 0 : 1, tx, tz, 0.8 + rng() * 0.3, rng() * TAU, [0.9, 1, 0.9], 0.3 + 0.6 * rng(), 0); } }
      if (ok(x + 1, z - 1, 1.3, 16) && got.length % 2) emit('wtower', x + 1, z - 1, rng() * TAU, { block: 1.2, rank: 0.1, s: 0.8 }); else if (ok(x, z, 0.6, 1)) emit('tank', x, z, rng() * TAU, {});
      if (geo.flavour(x, z) !== 'green' || got.length % 3 === 0) for (let q = 0; q < 3; q++) { const u = 13 + q * 3.6, gx = x + Math.cos(a0) * u, gz = z + Math.sin(a0) * u; if (ok(gx, gz, 1.5, 16)) emit('ghouse', gx, gz, -a0, { block: 1.5, rank: 0.1 + 0.2 * q }); }      // growing tunnels beside the village
      track(wobble(x, z, x + Math.cos(a0) * 16, z + Math.sin(a0) * 16, 2, x));
    }
  }
  // ---- a solar field in the desert, radar domes at the bases
  { let best = null, bs = -1e9;
    for (let k = 0; k < 300; k++) { const x = 20 + rng() * (MAP - 40), z = MAP * 0.625 + rng() * (MAP * 0.32); if (geo.country(x, z) !== 0 || geo.flavour(x, z) !== 'desert' || !ok(x, z, 9, 16)) continue; let m = 1e9; for (const s of sites) m = Math.min(m, Math.hypot(x - s.x, z - s.z) - s.r1); if (m < 8) continue; const fl = Math.abs(heightAt(x + 8, z) - heightAt(x - 8, z)) + Math.abs(heightAt(x, z + 8) - heightAt(x, z - 8)), sc = -fl * 4 - Math.abs(m - 16) * 0.05 + rng(); if (sc > bs) { bs = sc; best = [x, z]; } }
    if (best) { stamp(3, best[0], best[1], 13, 0.2); for (let r = -3; r <= 3; r++) barrier('solar', [best[0] - 10, best[1] + r * 3.4, best[0] + 10, best[1] + r * 3.4], { block: 1, flags: 16, rank: 0.06 * Math.abs(r), tint: [0.55, 0.66, 0.95] }); track(ringPts(best[0], best[1], 14.5, 0.6, best[0])); const hx = best[0] + 12.5, hz = best[1] - 9; if (ok(hx, hz, 2, 16)) emit('shed', hx, hz, 0, { block: 2.2, rank: 0.1, s: 0.8 }); }
  }
  for (const s of sites) {
    if (s.kind !== 'base' && s.kind !== 'player') continue;
    if (mission.areas) continue;                                  // (a base with its own building ground is dressed below)
    for (let k = 0; k < 24; k++) { const a = rng() * TAU, x = s.x + Math.cos(a) * (s.r0 + 6), z = s.z + Math.sin(a) * (s.r0 + 6); if (!ok(x, z, 2.6, 16) || geo.country(x, z) !== 0) continue; emit('radome', x, z, rng() * TAU, { block: 1.8, rank: 0 }); if (dark) lamp(x, z, 6, COOL, 0.5); break; }
    if (s.kind === 'base') { track(ringPts(s.x, s.z, s.r0 - 3, 1.4, s.x)); track(ringPts(s.x, s.z, s.r0 * 0.5, 1.2, s.z)); for (let k = 0; k < 6; k++) { const a = rng() * TAU, x = s.x + Math.cos(a) * (s.r0 - 1), z = s.z + Math.sin(a) * (s.r0 - 1); if (ok(x, z, 0.7, 0)) emit(k % 2 ? 'crate' : 'barrel', x, z, rng() * TAU, { resv: 1 }); } }
  }
  // ---- where an army road crosses the asphalt: signs on both sides of the crossing, a pair of concrete blocks at the army road
  for (const A of roads) if (A.army) { const p = A.pts; let last = -99; for (let i = 4; i + 4 < p.length; i += 2) { const wi = wIdx(p[i], p[i + 1]); if (i - last < 24 || G.rType[wi] !== 2 || rDist[wi] > 0.8) continue; last = i; const B = roads.find((r) => r.type === 2 && !r.strip && !r.plan && r.pts.some((v, k) => !(k & 1) && Math.hypot(v - p[i], r.pts[k + 1] - p[i + 1]) < 1.6)); if (!B) continue;
    let k = 0, bd = 1e9; for (let q = 2; q + 3 < B.pts.length; q += 2) { const d = Math.hypot(B.pts[q] - p[i], B.pts[q + 1] - p[i + 1]); if (d < bd) { bd = d; k = q; } } const l = Math.hypot(B.pts[k + 2] - B.pts[k - 2], B.pts[k + 3] - B.pts[k - 1]) || 1, tx = (B.pts[k + 2] - B.pts[k - 2]) / l, tz = (B.pts[k + 3] - B.pts[k - 1]) / l;
    for (const sd of [-1, 1]) { const x = p[i] + tx * sd * 6.5 + tz * sd * 2.7, z = p[i + 1] + tz * sd * 6.5 - tx * sd * 2.7; if (offRoad(x, z, 0.3)) emit('sign', x, z, Math.atan2(tx * sd, tz * sd), { rank: 0.05 }); } } }
  // ---- the river: reeds on the banks, date palms in the valley, guardrails on the causeways, boats on the lake
  { const p = geo.river;
    for (let k = 4; k + 3 < p.length; k += 2) {
      const x = p[k], z = p[k + 1], n = nrm(p, k); if (coastDist(x, z) < 1.5) continue;
      for (const sd of [-1, 1]) {
        if (hash2f(k, sd, seed + 980) < 0.55) { const d = 2.3 + 0.9 * hash2f(k, sd + 3, seed + 981), px = x + n[0] * sd * d, pz = z + n[1] * sd * d; if (heightAt(px, pz) > 0.15 && offRoad(px, pz, 1.2)) emit('reed', px, pz, rng() * TAU, { s: 0.8 + rng() * 0.5, tint: [0.8, 0.95, 0.6] }); }
        if (hash2f(k, sd, seed + 982) < 0.16) { const d = 4.2 + 2.5 * hash2f(k, sd + 5, seed + 983), px = x + n[0] * sd * d, pz = z + n[1] * sd * d; if (ok(px, pz, 0.8, 1)) put(z > geo.kinC[1] ? 3 : 4, px, pz, 0.8 + 0.4 * rng(), rng() * TAU, [0.92, 1.02, 0.9], 0.2 + 0.7 * rng(), 0); }
      }
    }
    for (const g of crossings(p, 1.6)) { const l = Math.hypot(g[2], g[3]) || 1, tx = g[2] / l, tz = g[3] / l, yaw = Math.atan2(-tz, tx); for (const sd of [-1, 1]) for (const q of [-4, 0, 4]) emit('rail', g[0] + tx * q - tz * sd * (g[4] + 0.35), g[1] + tz * q + tx * sd * (g[4] + 0.35), yaw + (sd > 0 ? 0 : Math.PI), { rank: 0.1 }); stamp(3, g[0], g[1], 3.2, 0.5); }
    for (let k = 0, n = 0; k < 80 && n < 4; k++) { const a = rng() * TAU, d = 2 + rng() * 5, x = geo.kinC[0] + Math.cos(a) * d, z = geo.kinC[1] + Math.sin(a) * d, cd = coastDist(x, z); if (cd > -1.6 || cd < -4) continue; emit('boat', x, z, rng() * TAU, { y: 0.03, rank: 0.2 * n }); n++; }
  }
  // ---- high-tension line down the hill country (lattice towers: nothing blocks, units pass beneath)
  { const b = mission.geo.bases, nb = b[0], sb = b[b.length - 1], way = [[nb[1] + 15, nb[2] - 22], [nb[1] + 13, nb[2] + 10], [P.x + 38, P.z - 6], [P.x + 36, P.z + 20], [sb[1] + 26, sb[2] - 14], [sb[1] + 16, sb[2] + 14]];
    let prev = null, acc = 0;
    const free = (x, z) => { if (G.zoneDepth(x, z) > -1) return false; for (const a of mission.areas || []) if (Math.abs(x - a[1]) < a[3] / 2 + 8 && Math.abs(z - a[2]) < a[3] / 2 + 8) return false; for (const q of sites) if (Math.hypot(x - q.x, z - q.z) < (q.kind === 'town' || q.kind === 'vill' ? 6 : q.r0 * 0.7 + 2)) return false; return true; };
    for (let i = 0; i + 1 < way.length; i++) { const L = Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]); for (let t = acc; t < L; t += 28) { let done = false; for (const dv of [0, 4, -4, 8, -8]) { if (done) break; const f = (t + dv) / L, x = lerp(way[i][0], way[i + 1][0], f), z = lerp(way[i][1], way[i + 1][1], f); if (heightAt(x, z) < 0.4 || geo.country(x, z) !== 0 || !free(x, z) || !ok(x, z, 2.2, 1)) continue; const y = heightAt(x, z); emit('pylon', x, z, Math.atan2(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]), { rank: 0.05, resv: 1 }); if (prev && Math.hypot(x - prev[0], z - prev[2]) < 46) span('hwire', prev[0], prev[2], prev[1], x, z, y); prev = [x, y, z]; done = true; } if (!done) prev = null; } acc = (acc + 28 * Math.ceil((L - acc) / 28)) - L; }
  }
}

// The bases of our side on every map: G, F, A as in placeGeo
function placeYards(G, F, A) {
  const { mission, seed, roads, heightAt, rDist, rHw, geo, put } = G, coastDist = G.coastDist || (() => 99), { ok, emit, barrier, track, wobble, lamp, reserve, offRoad, rng, WARM, COOL } = A;
  const country = (x, z) => geo ? geo.country(x, z) : 0, dry = { desert: 1, redsand: 1, mount: 0.8, steppe: 0.35 }[G.biome] || 0, arid = (x, z) => geo ? geo.arid(x, z) : dry, zoneDepth = (x, z) => geo ? G.zoneDepth(x, z) : -99;
  // ---- the building ground of a base: short grass with a ring road and a few hard plots (yardPlan), a wire fence and runs of concrete wall, a
  //      gate with a barrier and a guard's hut where a road runs through, a watch tower at each corner. Dressing: it never blocks units or buildings.
  for (const area of yardAreas(mission)) {
    const s = { x: area[1], z: area[2], hx: area[3] / 2, hz: area[3] / 2, key: area[0] }, plan = yardPlan({ roads, mission }, area), e = s.hx + 2.6, gates = [];
    for (const [ux, uz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {      // closed all round; it opens where a road runs through, or once in a side without one
      const tx = -uz, tz = ux, at = (t, d = 0) => [s.x + ux * (e + d) + tx * t, s.z + uz * (e + d) + tz * t], ts = [], n = Math.floor((2 * e - 3) / 4);
      for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * 4, [x, z] = at(t), wi = wIdx(x, z), gap = rDist[wi] - rHw[wi]; ts.push({ t, x, z, wi, gap, open: gap < 1.9, out: coastDist(x, z) < 3 || country(x, z) !== 0 || heightAt(x, z) < heightAt(s.x, s.z) - 3.5 }); }
      for (let i = 0; i < n;) { let j = i; while (j < n && ts[j].open) j++; if (j - i > 4) for (let k = i; k < j; k++) ts[k].open = ts[k].gap < 0.4; i = Math.max(j, i + 1); }      // (a road beside the wall is no gate)
      if (!ts.some((q) => q.open)) { const m = clamp((n >> 1) + (s.x > MAP / 2 ? 2 : -2), 2, n - 3); for (let k = m - 1; k <= m + 1; k++) ts[k].open = true; }
      const yaw = Math.atan2(-tz, tx), nearGate = (i) => { let d = 99; ts.forEach((q, k) => { if (q.open) d = Math.min(d, Math.abs(k - i)); }); return d; };
      ts.forEach((q, i) => {
        if (q.out) return; if (q.open) { if (i % 2 === 0 && q.gap > 2) track(wobble(q.x, q.z, q.x + ux * 9, q.z + uz * 9, 0.6, q.x)); return; }
        const g = nearGate(i), solid = g < 4 || i < 2 || i > n - 3; if (!geo && !(g < 5 || i < 4 || i > n - 5)) return;      // (the small maps are fought over from all sides: runs of wall at the gates and corners, open ground between)
        emit(solid ? 'twall' : 'bfence', q.x, q.z, yaw, { rank: 0.02 + 0.2 * rng() });
        if (g === 1) { const sd = i > 0 && ts[i - 1].open ? -1 : 1, [x, z] = at(q.t + sd, -1.6); if (offRoad(x, z, 0.6)) { emit('flood', x, z, Math.atan2(-ux, -uz), { rank: 0 }); lamp(x - ux * 5, z - uz * 5, 13, COOL, 0.8); } const [a, b] = at(q.t, 0.42); emit('gsign', a, b, Math.atan2(ux, uz), { rank: 0 }); }
      });
      for (let i = 0; i < n;) { let j = i; while (j < n && ts[j].open) j++; if (j > i) { let best = i; for (let k = i; k < j; k++) if (ts[k].gap < ts[best].gap) best = k; const mid = ts[best].gap < 1.9 ? ts[best].t : (ts[i].t + ts[j - 1].t) / 2, hw = 3.4, h = at(mid + hw + 1.2, -2.2), bm = at(mid, -0.6); gates.push([bm[0], bm[1]]);
        emit('booth', h[0], h[1], Math.atan2(-tx, -tz), { rank: 0 }); emit('boom', bm[0], bm[1], yaw, { rank: 0 }); for (const sd of [-1, 1]) for (const k of [0, 1]) { const c = at(mid + sd * (hw + 0.2), 2.4 + k * 1.7); emit('cblock', c[0], c[1], yaw + 1.5708, { rank: 0.05 }); } lamp(h[0], h[1], 7, WARM, 0.6); } i = Math.max(j, i + 1); }
      const [cx, cz] = at(e - 1.7, -1.7); if (country(cx, cz) === 0) { emit('guard', cx, cz, Math.atan2(ux, uz), { rank: 0 }); lamp(cx, cz, 9, COOL, 0.6); }
    }
    // stores stand along the edge of the hard plots, trees and rough grass between them; the ground beside the main building stays free
    const grass = (x, z, m) => !yardHard(plan, x, z, m) && !plan.starts.some((q) => Math.hypot(q.x - x, q.z - z) < 6.5 + m) && Math.hypot(x - plan.bx, z - plan.bz) > 14.5;
    for (const q of plan.plots) { if (q.t === 'pad') { const x = q.x - q.w / 2 - 0.4, z = q.z - q.d / 2 - 0.4; emit('sock', x, z, 0.6, { rank: 0 }); continue; } if (q.t === 'strip') continue;
      const L = q.w > q.d, far = L ? (q.z > plan.bz ? 1 : -1) : (q.x > plan.bx ? 1 : -1), a = (L ? q.w : q.d) / 2, c = (L ? q.d : q.w) / 2, spot = (u, v) => L ? [q.x + u, q.z + far * v] : [q.x + far * v, q.z + u], kit = q.t === 'motor' ? ['barrel', 'tyres', 'barrel', 'crate'] : ['crate', 'genset', 'crate', 'pallets'];
      for (let k = 0; k < 4; k++) { const [x, z] = spot(-a + 1.4 + k * (2 * a - 2.8) / 3 + (rng() - 0.5), c - (q.t === 'hard' ? 1.1 : -0.9)); if (Math.abs(x - s.x) < s.hx - 0.6 && Math.abs(z - s.z) < s.hz - 0.6) emit(kit[k], x, z, (L ? 0 : 1.5708) + (rng() - 0.5) * 0.3, { rank: 0.1 + 0.15 * k }); }
      const f = spot(-a - 0.5, c + 0.4); if (Math.abs(f[0] - s.x) < s.hx && Math.abs(f[1] - s.z) < s.hz) { emit('flood', f[0], f[1], Math.atan2(q.x - f[0], q.z - f[1]), { rank: 0 }); lamp(q.x, q.z, 10, COOL, 0.6); } }
    const dryK = arid(s.x, s.z), green = [0.9, 1, 0.86];
    for (let k = 0, n = 0; k < 400 && n < 26; k++) { const x = s.x + (rng() * 2 - 1) * (s.hx - 1.6), z = s.z + (rng() * 2 - 1) * (s.hz - 1.6), rim = Math.max(Math.abs(x - s.x) - s.hx, Math.abs(z - s.z) - s.hz); if (!grass(x, z, 1.2) || (rim < -7 && rng() < 0.75)) continue; n++; const r = rng(); put(dryK > 0.5 ? 3 : r < 0.35 ? 1 : r < 0.6 ? 0 : r < 0.75 ? 2 : 4, x, z, 0.62 + 0.3 * rng(), rng() * TAU, green, 0.3 * rng(), 0); }
    // the land around: open woods, bushes, olives on terraces with field stone walls; rough grass everywhere near by
    const wild = (x, z, r) => { const dx = Math.abs(x - s.x) - s.hx, dz = Math.abs(z - s.z) - s.hz; return Math.max(dx, dz) > 4.4 + r && ok(x, z, r, 1) && zoneDepth(x, z) < 0 && country(x, z) === 0 && !gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < 7); }, R = geo ? 66 : 40;
    if (dryK < 0.6) {
      const ux = -0.707, uz = -0.707, tx = 0.707, tz = -0.707;      // terraces on the side away from the camera
      for (let k = 0; k < 5; k++) { const d = s.hx * 1.18 + 12 + k * 5.2, c = [s.x + ux * d - 20 * tx, s.z + uz * d - 20 * tz]; barrier('wall', wobble(c[0], c[1], c[0] - 26 * tx, c[1] - 26 * tz, 3, k * 3.1), { flags: 1, rank: 0.1 }); for (let q = 0; q < 8; q++) { const x = c[0] - q * 3.5 * tx + ux * 2.5 + (rng() - 0.5), z = c[1] - q * 3.5 * tz + uz * 2.5 + (rng() - 0.5); if (wild(x, z, 0.8)) { put(2, x, z, 0.78 + 0.24 * rng(), rng() * TAU, green, 0.2 * rng(), 0); reserve(x, z, 0.5); } } }
      for (let z = s.z - s.hz - R; z < s.z + s.hz + R; z += 2.7) for (let x = s.x - s.hx - R; x < s.x + s.hx + R; x += 2.7) {
        const px = x + (rng() - 0.5) * 2.4, pz = z + (rng() - 0.5) * 2.4, far = Math.max(Math.abs(px - s.x) - s.hx, Math.abs(pz - s.z) - s.hz) / R, w = gnoise(px / 15, pz / 15, seed + 771) + 0.4 * gnoise(px / 5, pz / 5, seed + 772), r = rng(); if (!wild(px, pz, 0.9)) continue;
        const wood = smoothstep(-0.05, 0.3, w) * (1 - 0.5 * clamp(far, 0, 1)); if (r < 0.62 * wood) { const t = rng(), p2 = gnoise(px / 26, pz / 26, seed + 773); put(p2 > 0.1 ? (t < 0.75 ? 0 : t < 0.88 ? 1 : 4) : t < 0.42 ? 2 : t < 0.62 ? 0 : t < 0.8 ? 1 : 4, px, pz, 0.8 + 0.45 * rng(), rng() * TAU, [0.86 + 0.14 * rng(), 0.92 + 0.1 * rng(), 0.8], 0.55 * rng(), 0); } else if (r < 0.62 * wood + 0.07) put(4, px, pz, 0.6 + 0.8 * rng(), rng() * TAU, [0.9 + 0.2 * rng(), 0.95, 0.8], 0.6 * rng(), 0);
      }
    }
    for (let k = 0; k < 5200; k++) { const x = s.x + (rng() * 2 - 1) * (s.hx + 34), z = s.z + (rng() * 2 - 1) * (s.hz + 34), inn = Math.max(Math.abs(x - s.x) - s.hx, Math.abs(z - s.z) - s.hz) < 1; if (inn ? !grass(x, z, 0.3) : !(offRoad(x, z, 0.4) && heightAt(x, z) > 0.5 && zoneDepth(x, z) < 0 && country(x, z) === 0)) continue;
      const w = gnoise(x / 9, z / 9, seed + 775), d = clamp(0.5 + 1.4 * gnoise(x / 21, z / 21, seed + 776) + dryK, 0, 1); if (rng() > 0.55 + w * 1.5) continue; const q = (0.5 + 0.55 * rng()) * (inn ? 0.62 : 1); emit('tuft', x, z, rng() * TAU, { s: q, tint: [clamp(1.15 - d, 0.2, 1), 0.62 + 0.4 * rng(), 0], rank: 0.62 * rng() }); }
  }
}

// after the connectivity pass: props whose cells were re-opened are dropped, their other cells freed
export function finishFeatures(G, F) {
  const { blockedByDecor } = G, { blockers, blockCnt, props } = F; let dropped = 0;
  const open = new Uint8Array(NN); for (let c = 0; c < NN; c++) if (blockCnt[c] && blockedByDecor[c] !== 4) open[c] = 1;
  for (const b of blockers) { let hit = false; for (const c of b.cells) if (open[c]) hit = true; if (!hit) continue; props[b.name][b.idx * PSTRIDE + 11] = 99; dropped++; for (const c of b.cells) { if (blockCnt[c] > 0) blockCnt[c]--; if (!blockCnt[c] && blockedByDecor[c] === 4) blockedByDecor[c] = 0; } }
  const out = {}; let count = 0;
  for (const k in props) { const a = props[k], keep = []; for (let i = 0; i < a.length; i += PSTRIDE) if (a[i + 11] < 50) for (let q = 0; q < PSTRIDE; q++) keep.push(a[i + q]); out[k] = Float32Array.from(keep); count += keep.length / PSTRIDE; }
  return { props: out, count, dropped, markTex: F.mk, lampTex: F.lampTex, canal: F.canal, port: F.port ? { C: F.port.C, n: F.port.n, tip: F.port.tip } : null };
}
