// Deterministic CPU terrain generator for Seven Fronts. No three.js here: plain typed arrays, runs in node too.
// Pipeline: sites -> coarse relief (2 u) -> road routing -> stream-power erosion -> pads -> 0.5 u height grid with detail,
// carved roads / wadis / exact pads -> nav masks -> decor placement -> baked sun shadow volume -> zone maps -> minimap.
import { cityPlans, cityZones } from './cities.js';
import { borders, toBorder } from './borders.js';
import { airportOf, townPlans } from './world-towns.js';
import { BLDS } from './data.js';
import { trimStreets, yardAreas } from './world-streets.js';
import { hash2i, hash2f, gnoise, fbm, ridged, smoothstep, clamp, lerp, MinHeap } from './world-noise.js';
import { featureSites, planFeatures, placeFeatures, finishFeatures, setFeatureSize } from './world-features.js';
import { makeHills } from './world-hills.js';
import { LAND } from './world-hills-data.js';
import { makeGeo, distPoly, houseTargets, tintAt } from './world-geo.js';

export const CELL = 2, EXT = 104;
export const C0 = -EXT;                               // origin of the coarse design grid
export const FMARG = 40;                              // margin of the detail window (roads, marks) around the map
// Sizes of the current world, set from mission.size (default 240) at the start of generateTerrain. Importers see the live values; anything that
// outlives a mission must not copy them at module level.
// HS = step of the height grid over [-EXT, MAP+EXT] and of the detail window: 0.5 u, on maps larger than 300 it is 1 u.
// CS = step of the coarse design grid (relief, zones): 2 u, or 4 u there.
export let MAP = 240, NAV = 120, CN = 225, HN = 897, WN = 641, HS = 0.5, CS = 2, W0 = 128;      // W0: first height node of the detail window
let NN = NAV * NAV;
export function setMapSize(size) {
  MAP = Math.max(120, Math.round((+size || 240) / 120) * 120); NAV = MAP / CELL; NN = NAV * NAV; HS = MAP > 400 ? 1 : 0.5; CS = HS * 4; W0 = (EXT - FMARG) / HS;
  CN = (MAP + 2 * EXT) / CS + 1; HN = (MAP + 2 * EXT) / HS + 1; WN = (MAP + 2 * FMARG) / HS + 1;
  setFeatureSize(MAP);
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// decor type ids (shared with world-decor)
export const DECOR_TYPES = ['pine', 'cypress', 'olive', 'palm', 'bush', 'rock'];
export const DSTRIDE = 10; // x,y,z,scale,yaw,r,g,b,rank,flags(1=blocks a nav cell)

const BIOME = {
  //        base   lowland        mountains (cover of land, amp*hills, noise wavelengths, front width, ridge wl, outside boost)
  steppe:  { base: 1.9, low: 0.34, lowWL: 95, cover: 0, mAmp: 0, mWLx: 80, mWLz: 80, mW: 0.3, rWL: 30, edge: 0, mesa: 0,
             er: [5, 0.05, 0.55, 0], wadi: [70, 0.42], micro: 0.07, crag: 0, ridges: 0.34, dune: [1.0, 11, 30], terrace: 0,
             asphalt: 1, farm: 1, forest: 0.025, slopeTrees: 0.135, bush: 0.096, rocks: 0.03, boulder: 0.002,
             trees: [0.2, 0.3, 0.3, 0.2], veg: 0.5 },
  green:   { base: 2.0, low: 0.2, lowWL: 72, cover: 0.4, mAmp: 0.86, mWLx: 110, mWLz: 60, mW: 0.3, rWL: 36, edge: 0.2, mesa: 0,
             er: [8, 0.07, 0.8, 3.4], wadi: [90, 0.4], micro: 0.085, crag: 0.5, ridges: 0, dune: [0.6, 10, 9], terrace: 0.8,
             asphalt: 1, farm: 0.6, forest: 0.043, slopeTrees: 0.279, bush: 0.156, rocks: 0.07, boulder: 0.004,
             trees: [0.52, 0.14, 0.3, 0.04], veg: 0.82 },
  basalt:  { base: 2.6, low: 0.15, lowWL: 88, cover: 0, mAmp: 0, mWLx: 80, mWLz: 80, mW: 0.3, rWL: 30, edge: 0.12, mesa: 0,
             er: [4, 0.035, 0.4, 0.8], wadi: [120, 0.28], micro: 0.1, crag: 0.3, ridges: 0, dune: [0, 10, 0], terrace: 0,
             asphalt: 1, farm: 0.3, forest: 0.02, slopeTrees: 0.063, bush: 0.12, rocks: 0.22, boulder: 0.018,
             trees: [0.3, 0.1, 0.58, 0.02], veg: 0.66, cones: 7, scarp: 1.25 },
  desert:  { base: 2.0, low: 0.11, lowWL: 100, cover: 0.24, mAmp: 0.66, mWLx: 64, mWLz: 64, mW: 0.05, rWL: 40, edge: 0.08, mesa: 1,
             er: [6, 0.06, 0.6, 1.2], wadi: [46, 0.5], micro: 0.055, crag: 0.22, ridges: 0, dune: [1.35, 12.5, 0], terrace: 0,
             asphalt: 1, farm: 0, forest: 0.006, slopeTrees: 0, bush: 0.042, rocks: 0.07, boulder: 0.007,
             trees: [0, 0, 0.3, 0.7], veg: 0.07, duneField: 1 },
  redsand: { base: 1.7, low: 0.09, lowWL: 80, cover: 0.4, mAmp: 0.86, mWLx: 78, mWLz: 78, mW: 0.29, rWL: 34, edge: 0.25, mesa: 0,
             er: [9, 0.08, 0.7, 4.2], wadi: [56, 0.55], micro: 0.065, crag: 0.62, ridges: 0, dune: [0.8, 11, 16], terrace: 0,
             asphalt: 1, farm: 0.12, forest: 0.015, slopeTrees: 0.009, bush: 0.054, rocks: 0.1, boulder: 0.008,
             trees: [0, 0, 0.36, 0.64], veg: 0.14, inland: 0.2 },
  coast:   { base: 1.8, low: 0.3, lowWL: 100, cover: 0, mAmp: 0, mWLx: 80, mWLz: 80, mW: 0.3, rWL: 30, edge: 0, mesa: 0,
             er: [4, 0.04, 0.4, 0], wadi: [110, 0.3], micro: 0.06, crag: 0, ridges: 0.3, dune: [0.9, 10, 20], terrace: 0,
             asphalt: 1, farm: 1, forest: 0.03, slopeTrees: 0.135, bush: 0.102, rocks: 0.02, boulder: 0.001,
             trees: [0.32, 0.3, 0.26, 0.12], veg: 0.7 },
  // "Land of Israel in miniature" (mission.geo): relief, cover and coast come from world-geo.js, these are the shared constants
  isr:     { base: 1.55, low: 0.11, lowWL: 80, cover: 0.3, mAmp: 0.14, mWLx: 80, mWLz: 80, mW: 0.3, rWL: 34, edge: 0.1, mesa: 0,
             er: [7, 0.06, 0.7, 3.0], wadi: [80, 0.4], micro: 0.07, crag: 0.5, ridges: 0, dune: [1.0, 11, 12], terrace: 0.8,
             asphalt: 1, farm: 1, forest: 0.06, slopeTrees: 0.225, bush: 0.132, rocks: 0.08, boulder: 0.005,
             trees: [0.3, 0.2, 0.35, 0.15], veg: 0.5 },
  mount:   { base: 2.7, low: 0.085, lowWL: 72, cover: 0.46, mAmp: 0.9, mWLx: 88, mWLz: 88, mW: 0.27, rWL: 38, edge: 0.28, mesa: 0,
             er: [10, 0.085, 0.8, 5.2], wadi: [64, 0.5], micro: 0.08, crag: 0.8, ridges: 0, dune: [0, 10, 0], terrace: 0,
             asphalt: 1, farm: 0.1, forest: 0.015, slopeTrees: 0.045, bush: 0.06, rocks: 0.16, boulder: 0.012,
             trees: [0.42, 0.5, 0.08, 0], veg: 0.3 },
};

// ------------------------------------------------------------------ farmland parcels (mirrored 1:1 in GLSL)
export function makeHashTab(seed) {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) t[i] = hash2i(i, 77, seed) & 255;
  return t;
}
// out: {id, edge, cx, cz, qx, qy, type}
export function parcelAt(x, z, P, out) {
  const dx = x - P.ox, dz = z - P.oz;
  const qx = dx * P.cos + dz * P.sin, qy = -dx * P.sin + dz * P.cos;
  const r = Math.floor(qy / P.rowH);
  const h1 = P.tab[(r * 37 + P.salt) & 255] / 255;
  const colW = P.wMin + (P.wMax - P.wMin) * h1, off = h1 * 53;
  const c = Math.floor((qx + off) / colW);
  const id = P.tab[(r * 37 + c * 101 + P.salt * 13) & 255];
  const fx = qx + off - c * colW, fy = qy - r * P.rowH;
  out.edge = Math.min(fx, colW - fx, fy, P.rowH - fy);
  out.id = id; out.qx = qx; out.qy = qy;
  const cqx = (c + 0.5) * colW - off, cqy = (r + 0.5) * P.rowH;
  out.cx = P.ox + cqx * P.cos - cqy * P.sin; out.cz = P.oz + cqx * P.sin + cqy * P.cos;
  out.type = id < 62 ? 0 : id < 112 ? 1 : id < 152 ? 2 : id < 190 ? 3 : id < 226 ? 4 : 5; // green, ploughed, stubble, orchard, fallow, rows
  return out;
}

// ------------------------------------------------------------------ small grid helpers
function bilin(a, n, fx, fy) {
  if (fx < 0) fx = 0; else if (fx > n - 1.0001) fx = n - 1.0001;
  if (fy < 0) fy = 0; else if (fy > n - 1.0001) fy = n - 1.0001;
  const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * n + ix;
  const p = a[i], q = a[i + 1], r = a[i + n], s = a[i + n + 1];
  return (p + (q - p) * tx) * (1 - ty) + (r + (s - r) * tx) * ty;
}
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DZ8 = [0, 0, 1, -1, 1, -1, 1, -1], DD8 = [1, 1, 1, 1, 1.41421, 1.41421, 1.41421, 1.41421];

// Priority-flood + implicit stream-power erosion on an n*n grid (cell = CS). Sea / border cells are base level.
function erode(h, n, iters, kdt, cap, wantFlow, seed) {
  const FILL = 0.4;                                   // pits deeper than this stay (closed basins / playas)
  const N = n * n, heap = new MinHeap(N + 16);
  const fh = new Float32Array(N), rcv = new Int32Array(N), order = new Int32Array(N), area = new Float32Array(N), closed = new Uint8Array(N);
  const h0 = Float32Array.from(h);
  for (let it = 0; it < iters; it++) {
    closed.fill(0); heap.clear(); let cnt = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = j * n + i;
      if (i === 0 || j === 0 || i === n - 1 || j === n - 1 || h[c] <= 0) { closed[c] = 1; fh[c] = h[c]; rcv[c] = c; heap.push(h[c], c); }
    }
    while (heap.n > 0) {
      const c = heap.pop(); order[cnt++] = c;
      const ci = c % n, cj = (c / n) | 0, fc = fh[c];
      for (let k = 0; k < 8; k++) {
        const ni = ci + DX8[k], nj = cj + DZ8[k];
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        const q = nj * n + ni; if (closed[q]) continue;
        closed[q] = 1;
        const e = fc + 0.0015 * DD8[k] * (0.3 + 1.4 * hash2f(ni, nj, seed));   // random increments: meanders on flats
        fh[q] = h[q] > e ? h[q] : e; rcv[q] = c; heap.push(fh[q], q);
      }
    }
    // prefer the steepest descent neighbour when there is one
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i; if (rcv[c] === c) continue;
      let best = rcv[c], bs = 0; const f = fh[c];
      { const d = best - c; const diag = (d === n + 1 || d === n - 1 || d === -n + 1 || d === -n - 1); bs = (f - fh[best]) / (diag ? 1.41421 : 1); }
      bs *= 0.999;
      for (let k = 0; k < 8; k++) { const q = (j + DZ8[k]) * n + i + DX8[k]; const s = (f - fh[q]) / DD8[k] * (0.72 + 0.56 * hash2f(c, k, seed + 1)); if (s > bs) { bs = s; best = q; } }
      rcv[c] = best;
    }
    area.fill(1);
    for (let i = cnt - 1; i >= 0; i--) { const c = order[i], r = rcv[c]; if (r !== c) area[r] += area[c]; }
    for (let i = 0; i < cnt; i++) {
      const c = order[i], r = rcv[c]; if (r === c) continue;
      const d = c - r, diag = (d === n + 1 || d === n - 1 || d === -n + 1 || d === -n - 1);
      const f = kdt * Math.pow(area[c], 0.45) / (diag ? 1.41421 : 1);
      const top = h0[c] + FILL, hc = fh[c] < top ? fh[c] : top;
      let hn = (hc + f * h[r]) / (1 + f);
      const fl = h0[c] - cap[c]; if (hn < fl) hn = fl;
      if (hn < h[r] + 0.0008) hn = h[r] + 0.0008;
      if (hn > top) hn = top;
      h[c] = hn;
    }
  }
  return wantFlow ? { area, rcv } : null;
}


// ------------------------------------------------------------------ heavy per-texel passes
// (kept as small top-level functions: the optimising compiler picks them up at once; inside one huge function they stay slow)
const WX0 = -FMARG;                                   // world x of detail-window node 0

// cubic B-spline upsample of the coarse grid to the 0.5 u grid (separable)
function upsampleCubic(hC, H) {
    const WT = [];
    const R = CS / HS, sh = R === 4 ? 2 : 1, ma = R - 1;
    for (let p = 0; p < R; p++) { const t = p / R, t2 = t * t, t3 = t2 * t; WT.push([(1 - 3 * t + 3 * t2 - t3) / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]); }
    const tmp = new Float32Array(CN * HN);
    for (let j = 0; j < CN; j++) { const ro = j * CN, to = j * HN; for (let I = 0; I < HN; I++) { const i = I >> sh, w = WT[I & ma]; const a = i > 0 ? i - 1 : 0, b = i, c = i < CN - 1 ? i + 1 : CN - 1, d = i < CN - 2 ? i + 2 : CN - 1; tmp[to + I] = hC[ro + a] * w[0] + hC[ro + b] * w[1] + hC[ro + c] * w[2] + hC[ro + d] * w[3]; } }
    for (let J = 0; J < HN; J++) { const j = J >> sh, w = WT[J & ma]; const a = (j > 0 ? j - 1 : 0) * HN, b = j * HN, c = (j < CN - 1 ? j + 1 : CN - 1) * HN, d = (j < CN - 2 ? j + 2 : CN - 1) * HN, o = J * HN; const w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3]; for (let I = 0; I < HN; I++) H[o + I] = tmp[a + I] * w0 + tmp[b + I] * w1 + tmp[c + I] * w2 + tmp[d + I] * w3; }
}

// roads into the detail window: distance, profile height, type, direction
function rasterRoads(roads, rDist, rAccH, rAccW, rType, rHw, rDx, rDz) {
  for (const rd of roads) {
    const RS = rd.hw > 2.3 ? rd.hw + 6.8 : 8.5;
    const p = rd.pts, n = p.length >> 1, hs = rd.hs, dk = rd.dirK || 1;
    for (let s = 0; s < n - 1; s += 2) {
      const s1 = Math.min(n - 1, s + 2);
      const ax = p[s * 2], az = p[s * 2 + 1], bx = p[s1 * 2], bz = p[s1 * 2 + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-6;
      const il = 1 / Math.sqrt(L2), tx = ex * il, tz = ez * il;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RS - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((Math.max(ax, bx) + RS - WX0) / HS));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - RS - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((Math.max(az, bz) + RS - WX0) / HS));
      for (let j = j0; j <= j1; j++) { const z = WX0 + j * HS; for (let i = i0; i <= i1; i++) {
        const x = WX0 + i * HS; let t = ((x - ax) * ex + (z - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - (ax + ex * t), dz = z - (az + ez * t), d2 = dx * dx + dz * dz; if (d2 > RS * RS) continue;
        const d = Math.sqrt(d2), c = j * WN + i, hh = hs[s] + (hs[s1] - hs[s]) * t, w0 = 1 / (1 + d2 * 0.09), w = w0 * w0 * w0 + 1e-6;
        rAccH[c] += w * hh; rAccW[c] += w;
        if (rd.type === 1 && rType[c] === 2 && rDist[c] < rHw[c] + 0.4) continue;      // asphalt runs on where a dirt road crosses it
        if (d < rDist[c] || (rd.type === 2 && rType[c] === 1 && d < rd.hw + 0.4)) { rDist[c] = d; rType[c] = rd.type; rHw[c] = rd.hw; rDx[c] = tx * dk; rDz[c] = tz * dk; }
      } }
    }
  }
}

// an even strip under a border fence: the height along the line is smoothed and its grade limited, the sides run out into the hill
function gradeFence(H, line, rDist, rHw, padW) {
  const px = [], pz = [];
  for (let k = 0; k + 3 < line.length; k += 2) { const L = Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]), n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) { px.push(line[k] + (line[k + 2] - line[k]) * i / n); pz.push(line[k + 1] + (line[k + 3] - line[k + 1]) * i / n); } }
  const n = px.length, inside = (i) => px[i] > 0 && pz[i] > 0 && px[i] < MAP && pz[i] < MAP, at = (x, z) => H[clamp(Math.round((z + EXT) / HS), 0, HN - 1) * HN + clamp(Math.round((x + EXT) / HS), 0, HN - 1)];
  let h = Float32Array.from(px, (x, i) => at(x, pz[i])); const t = new Float32Array(n);
  for (let pass = 0; pass < 3; pass++) { for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let q = Math.max(0, i - 7); q <= Math.min(n - 1, i + 7); q++) { a += h[q]; w++; } t[i] = a / w; } h.set(t); }
  for (let i = 1; i < n; i++) h[i] = clamp(h[i], h[i - 1] - 0.24, h[i - 1] + 0.24);
  for (let i = n - 2; i >= 0; i--) h[i] = clamp(h[i], h[i + 1] - 0.24, h[i + 1] + 0.24);
  const R = 7, best = new Map();
  for (let i = 0; i < n; i++) { if (!inside(i) || h[i] < 0.5) continue; const i0 = Math.ceil((px[i] - R - WX0) / HS), i1 = Math.floor((px[i] + R - WX0) / HS), j0 = Math.ceil((pz[i] - R - WX0) / HS), j1 = Math.floor((pz[i] + R - WX0) / HS);
    for (let j = Math.max(0, j0); j <= Math.min(WN - 1, j1); j++) for (let q = Math.max(0, i0); q <= Math.min(WN - 1, i1); q++) { const d = Math.hypot(WX0 + q * HS - px[i], WX0 + j * HS - pz[i]); if (d > R) continue; const c = j * WN + q, b = best.get(c); if (!b) best.set(c, [d, h[i]]); else if (d < b[0]) { b[0] = d; b[1] = h[i]; } } }
  for (const [c, [d, y]] of best) { const o = (((c / WN) | 0) + W0) * HN + (c % WN) + W0; if (H[o] < 0.3) continue; const w = (1 - smoothstep(2.2, R, d)) * smoothstep(rHw[c], rHw[c] + 2.2, rDist[c]) * (1 - padW[c]); H[o] += (y - H[o]) * w; }
}

// fine relief inside the window: micro noise, crags, dunes, terraces, wadis, road beds, exact pads
function detailPass(o) {
  const { H, Mc, padW, padT, rDist, rHw, rAccH, rAccW, sandC, slopeC, wad, dCoast, B, hills, sFine, dwx, dwz, hasSea, terrC, relief } = o;
  const terrT = 1.25;
  for (let j = 0; j < WN; j++) {
    const z = WX0 + j * HS, Jh = j + W0, cz = (z - C0) / CS;
    const ez = Math.min(j, WN - 1 - j) * HS;
    for (let i = 0; i < WN; i++) {
      const x = WX0 + i * HS, c = j * WN + i, hi = Jh * HN + i + W0, cx = (x - C0) / CS;
      let h = H[hi];
      if (h <= -0.02) continue;                                   // sea floor stays smooth
      const edgeFade = smoothstep(0, 6, Math.min(ez, Math.min(i, WN - 1 - i) * HS));
      const M = bilin(Mc, CN, cx, cz), pw = padW[c];
      const rw = rDist[c] < 90 ? 1 - smoothstep(rHw[c], rHw[c] + 3.5, rDist[c]) : 0;
      const keep = (1 - pw) * (1 - rw) * edgeFade;
      let det = 0;
      if (keep > 0.003) {
        det = B.micro * (1 + 2.6 * M) * (0.66 * gnoise(x / 7.3, z / 7.3, sFine) + 0.34 * gnoise(x / 3.1, z / 3.1, sFine + 1));
        if (B.crag > 0 && M > 0.03) det += hills * B.crag * 0.075 * M * (ridged(x / 9.5, z / 9.5, 3, sFine + 2) - 0.42) * 2;
        if (relief) det += 0.8 * relief(x, z);                                // the real spurs and gullies the coarse grid cannot hold
        const sand = bilin(sandC, CN, cx, cz);
        if (sand > 0.02 && B.dune[0] > 0) {
          const ph = (x * dwx + z * dwz) / B.dune[1] + 1.5 * gnoise(x / 37, z / 37, sFine + 5) + 0.45 * gnoise(x / 13, z / 13, sFine + 6);
          const p = ph - Math.floor(ph);
          const pr = p < 0.72 ? Math.sin(1.5708 * p / 0.72) : Math.pow((1 - p) / 0.28, 1.3);
          det += sand * B.dune[0] * (0.55 + 0.45 * gnoise(x / 23, z / 23, sFine + 7)) * pr;
        }
        const sl = bilin(slopeC, CN, cx, cz);
        if (B.terrace > 0 && sl > 0.26) {
          const tw = B.terrace * smoothstep(0.26, 0.42, sl) * (1 - smoothstep(0.95, 1.3, sl)) * smoothstep(-0.25, 0.1, gnoise(x / 31, z / 31, sFine + 8)) * (terrC ? bilin(terrC, CN, cx, cz) : 1);
          if (tw > 0.01) { const q = (h + det) / terrT, f = q - Math.floor(q); det += tw * ((Math.floor(q) + smoothstep(0.6, 0.96, f)) * terrT - (h + det)); }
        } else if (sl > 0.55 && M > 0.2 && !B.terrace) {
          const T = 0.9, q = (h + det) / T, f = q - Math.floor(q); det += 0.45 * smoothstep(0.55, 0.9, sl) * ((Math.floor(q) + smoothstep(0.35, 0.9, f)) * T - (h + det));
        }
        det *= keep;
      }
      h += det;
      const wv = wad[c]; if (wv > 0) h -= B.wadi[1] * wv * (1 - pw) * (1 - rw);
      if (rDist[c] < 90) {                                           // carve the road bed
        const tgt = rAccH[c] / rAccW[c], hw = rHw[c] + 0.55, dh = Math.abs(h - tgt);
        const sh = clamp(2.2 + 2.3 * dh, 2.6, 8);
        h = lerp(h, tgt, 1 - smoothstep(hw, hw + sh, rDist[c]));
      }
      if (pw > 0) h = lerp(h, padT[c], pw);
      const dc = hasSea ? bilin(dCoast, CN, cx, cz) : 999;
      if (dc > 0.8 && h < 0.14) h = 0.14 + 0.02 * dc;                // no accidental puddles on land
      H[hi] = h;
    }
  }
}

// river (geo maps): a narrow channel below sea level along a polyline; roads keep a causeway. Returns the distance field.
// a bank of rocks in the sea (breakwater, mole): the height map gets its body, the rocks themselves are placed with the scenery
function rockBank(H, q) {
  const p = q.pts, n = p.length; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < n; k += 2) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 1]); z1 = Math.max(z1, p[k + 1]); }
  const i0 = Math.max(0, Math.floor((x0 - 10 + EXT) / HS)), i1 = Math.min(HN - 1, Math.ceil((x1 + 10 + EXT) / HS)), j0 = Math.max(0, Math.floor((z0 - 10 + EXT) / HS)), j1 = Math.min(HN - 1, Math.ceil((z1 + 10 + EXT) / HS));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = distPoly(p, i * HS - EXT, j * HS - EXT, false), c = j * HN + i, h = q.mole ? 0.95 - 0.6 * Math.max(0, d - q.r * 0.75) : 0.6 - 0.55 * Math.max(0, d - q.r * 0.6); if (h > H[c]) H[c] = h; }
}
function carveRiver(H, river, rDist, rHw) {
  const rd = new Float32Array(WN * WN).fill(99);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < river.length; k += 2) { x0 = Math.min(x0, river[k]); x1 = Math.max(x1, river[k]); z0 = Math.min(z0, river[k + 1]); z1 = Math.max(z1, river[k + 1]); }
  const i0 = Math.max(0, Math.floor((x0 - 13 - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((x1 + 13 - WX0) / HS)), j0 = Math.max(0, Math.floor((z0 - 13 - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((z1 + 13 - WX0) / HS));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = j * WN + i, d = distPoly(river, WX0 + i * HS, WX0 + j * HS, false); rd[c] = d; if (d > 4) continue;
    const hi = (j + W0) * HN + i + W0, h = H[hi], keep = smoothstep(rHw[c] + 1.0, rHw[c] + 3.0, rDist[c]);
    H[hi] = lerp(h, Math.min(h, lerp(-0.8, h, smoothstep(0.7, 3.3, d))), keep);
  }
  return rd;
}

// baked sun shadow volume: SH = height of the shadow surface above the ground (0 = lit)
/** The same for a sun that has moved; H and SH of a finished terrain. */
export function rebakeShadow(T, sunDir) { setMapSize(T.size); bakeShadow(T.H, T.SH, sunDir); }
/** In portions, so that no frame notices: call with n = 0, 1, ... of parts; into is a field of the size of T.SH, finished after the last one. */
export function rebakePart(T, sunDir, into, n, parts) { setMapSize(T.size); bakeShadow(T.H, into, sunDir, Math.floor(HN * n / parts), Math.floor(HN * (n + 1) / parts), n === parts - 1); }
function bakeShadow(H, SH, sunDir, n0 = 0, n1 = HN, last = true) {
    const sx = sunDir[0], sy = sunDir[1], sz = sunDir[2], hl = Math.hypot(sx, sz) || 1e-6;
    const ax = Math.abs(sx) >= Math.abs(sz);
    if (ax) {
      const dir = sx > 0 ? 1 : -1, sl = sz / Math.abs(sx), drop = HS * Math.sqrt(1 + sl * sl) * sy / hl * (hl / hl);
      const dropH = HS * Math.sqrt(1 + sl * sl) * (sy / hl);
      void drop;
      for (let n = n0; n < n1; n++) {
        const i = dir > 0 ? HN - 1 - n : n, ip = i + dir;
        for (let j = 0; j < HN; j++) {
          const c = j * HN + i; let s = H[c] > 0 ? H[c] : 0;
          if (ip >= 0 && ip < HN) { const fj = j + sl; if (fj >= 0 && fj <= HN - 1) { const j0 = fj | 0, t = fj - j0, j1 = j0 < HN - 1 ? j0 + 1 : j0; const up = SH[j0 * HN + ip] * (1 - t) + SH[j1 * HN + ip] * t - dropH; if (up > s) s = up; } }
          SH[c] = s;
        }
      }
    } else {
      const dir = sz > 0 ? 1 : -1, sl = sx / Math.abs(sz), dropH = HS * Math.sqrt(1 + sl * sl) * (sy / hl);
      for (let n = n0; n < n1; n++) {
        const j = dir > 0 ? HN - 1 - n : n, jp = j + dir;
        for (let i = 0; i < HN; i++) {
          const c = j * HN + i; let s = H[c] > 0 ? H[c] : 0;
          if (jp >= 0 && jp < HN) { const fi = i + sl; if (fi >= 0 && fi <= HN - 1) { const i0 = fi | 0, t = fi - i0, i1 = i0 < HN - 1 ? i0 + 1 : i0; const up = SH[jp * HN + i0] * (1 - t) + SH[jp * HN + i1] * t - dropH; if (up > s) s = up; } }
          SH[c] = s;
        }
      }
    }
    if (last) for (let c = 0; c < HN * HN; c++) SH[c] -= (H[c] > 0 ? H[c] : 0);
}

// normal / cavity map from the 0.5 u heights: RG = normal.xz, B = ambient occlusion, A = convexity
// Fs (optional): a second, shading-only height field added on top of H; its gradient is soft-limited to `cap` so that level
// ground never reads as a slope steep enough for scree or rock
function bakeNormals(H0, Fs, cap = 0.26) {
  const nrm = new Uint8Array(HN * HN * 4);
  let H = H0; if (Fs) { H = new Float32Array(HN * HN); for (let c = 0; c < H.length; c++) H[c] = H0[c] + Fs[c]; }
    const HH = HN * HN, b1 = new Float32Array(HH), b2 = new Float32Array(HH);
    const boxBlur = (src, dst, r) => {                       // separable running-sum box blur (clamped borders)
      const inv = 1 / (2 * r + 1), tmp = b2 === dst ? new Float32Array(HH) : b2;
      for (let j = 0; j < HN; j++) { const o = j * HN; let acc = src[o] * (r + 1); for (let k = 1; k <= r; k++) acc += src[o + k]; for (let i = 0; i < HN; i++) { tmp[o + i] = acc * inv; const a = i + r + 1 < HN ? i + r + 1 : HN - 1, b = i - r > 0 ? i - r : 0; acc += src[o + a] - src[o + b]; } }
      for (let i = 0; i < HN; i++) { let acc = tmp[i] * (r + 1); for (let k = 1; k <= r; k++) acc += tmp[k * HN + i]; for (let j = 0; j < HN; j++) { dst[j * HN + i] = acc * inv; const a = j + r + 1 < HN ? j + r + 1 : HN - 1, b = j - r > 0 ? j - r : 0; acc += tmp[a * HN + i] - tmp[b * HN + i]; } }
    };
    boxBlur(H, b1, Math.round(2.5 / HS));                                       // ~2.5 u neighbourhood
    const b3 = new Float32Array(HH); boxBlur(b1, b3, Math.round(4.5 / HS));     // ~7 u neighbourhood (wide valleys)
    for (let j = 0; j < HN; j++) {
      const jm = j > 0 ? j - 1 : 0, jp = j < HN - 1 ? j + 1 : HN - 1;
      for (let i = 0; i < HN; i++) {
        const c = j * HN + i, im = i > 0 ? i - 1 : 0, ip = i < HN - 1 ? i + 1 : HN - 1;
        let gx = (H0[j * HN + ip] - H0[j * HN + im]) / ((ip - im) * HS), gz = (H0[jp * HN + i] - H0[jm * HN + i]) / ((jp - jm) * HS);
        if (Fs) { const fx = (Fs[j * HN + ip] - Fs[j * HN + im]) / ((ip - im) * HS), fz = (Fs[jp * HN + i] - Fs[jm * HN + i]) / ((jp - jm) * HS), m = Math.hypot(fx, fz); if (m > 1e-6) { const k = cap * Math.tanh(m / cap) / m; gx += fx * k; gz += fz * k; } }
        const il = 1 / Math.sqrt(gx * gx + gz * gz + 1), o = c * 4, h = H[c];
        nrm[o] = Math.round((-gx * il * 0.5 + 0.5) * 255); nrm[o + 1] = Math.round((-gz * il * 0.5 + 0.5) * 255);
        const cav = (b1[c] - h) * 0.75 + (b3[c] - h) * 0.22;
        nrm[o + 2] = Math.round(clamp(1 - cav, 0.25, 1) * 255);
        nrm[o + 3] = Math.round(clamp(0.5 + (h - b1[c]) * 1.1, 0, 1) * 255);
      }
    }
  return nrm;
}

// zone (sand, veg, mountain, farm), zone2 (town, canopy, flow, slope), road texture + direction over the detail window
function packZones(decor, sandC, vegC, Mc, farmQ, townC, flowArea, slopeC, rDist, rType, wad, padW, rDx, rDz, rHw) {
  const CN2 = CN * CN, WN2 = WN * WN;
  const zone = new Uint8Array(CN2 * 4), zone2 = new Uint8Array(CN2 * 4);
  // tree canopy darkening from the actual tree positions (coarse splat)
  const canopy = new Float32Array(CN2);
  for (let t = 0; t < 4; t++) { const a = decor[t]; for (let k = 0; k < a.length; k += DSTRIDE) { const fx = (a[k] - C0) / CS, fz = (a[k + 2] - C0) / CS; const i = Math.round(fx), j = Math.round(fz); if (i < 1 || j < 1 || i >= CN - 1 || j >= CN - 1) continue; canopy[j * CN + i] += 0.55; canopy[j * CN + i + 1] += 0.14; canopy[j * CN + i - 1] += 0.14; canopy[(j + 1) * CN + i] += 0.14; canopy[(j - 1) * CN + i] += 0.14; } }
  for (let c = 0; c < CN2; c++) {
    zone[c * 4] = Math.round(clamp(sandC[c], 0, 1) * 255); zone[c * 4 + 1] = Math.round(vegC[c] * 255); zone[c * 4 + 2] = Math.round(clamp(Mc[c], 0, 1) * 255); zone[c * 4 + 3] = farmQ[c];
    zone2[c * 4] = Math.round(clamp(townC[c], 0, 1) * 255); zone2[c * 4 + 1] = Math.round(clamp(canopy[c], 0, 1) * 255);
    zone2[c * 4 + 2] = Math.round(clamp(Math.log2(Math.max(1, flowArea[c])) / 12, 0, 1) * 255); zone2[c * 4 + 3] = Math.round(clamp(slopeC[c], 0, 1) * 255);
  }
  // road texture over the detail window: R dist/8, G type (0 none .5 dirt 1 asphalt), B wadi, A pad ; dir: RG double-angle direction
  const roadTex = new Uint8Array(WN2 * 4), roadDir = new Uint8Array(WN2 * 2);
  for (let c = 0; c < WN2; c++) {
    const d = rDist[c] + (rType[c] === 2 && rHw[c] < 1.5 ? 2.25 - rHw[c] : 0); roadTex[c * 4] = Math.round(clamp(d / 8, 0, 1) * 255); roadTex[c * 4 + 1] = rDist[c] < 90 ? (rType[c] === 2 ? 255 : 128) : 0;
    if (rType[c] === 2 && rHw[c] > 2.27) { roadTex[c * 4] = 255; roadTex[c * 4 + 1] = 0; }      // (streets of a planned city are drawn from their own map, src/world-streets.js)
    roadTex[c * 4 + 2] = Math.round(clamp(wad[c], 0, 1) * 255); roadTex[c * 4 + 3] = Math.round(padW[c] * 255);
    const tx = rDx[c], tz = rDz[c]; roadDir[c * 2] = Math.round((tx * tx - tz * tz) * 127 + 128); roadDir[c * 2 + 1] = Math.round((2 * tx * tz) * 127 + 128);
  }
  return { zone, zone2, roadTex, roadDir };
}

// sites by 24 u cells: near(x, z) -> every site whose claimed ground (r0 + pad) can reach the point
function siteGrid(sites, pad) {
  const n = Math.ceil(MAP / 24) + 2, cells = Array.from({ length: n * n }, () => []), at = (v) => clamp(Math.floor(v / 24) + 1, 0, n - 1);
  for (const s of sites) { const r = s.r0 + pad + (s.hx ? Math.max(s.hx, s.hz) : 0); for (let j = at(s.z - r); j <= at(s.z + r); j++) for (let i = at(s.x - r); i <= at(s.x + r); i++) cells[j * n + i].push(s); }
  return (x, z) => cells[at(z) * n + at(x)];
}

// ------------------------------------------------------------------ main entry
export function generateTerrain(mission, sunDir) {
  const prof = {}; let tp = now(); const t00 = tp;
  const mark = (k) => { const t = now(); prof[k] = +(t - tp).toFixed(1); tp = t; };
  setMapSize(mission.size);
  const seed = (Math.imul((mission.seed | 0) + 17, 7919) ^ 0x5bd1e995) | 0;
  const geo = mission.geo ? makeGeo(mission, seed, MAP) : null;
  const B = geo ? BIOME.isr : BIOME[mission.biome] || BIOME.steppe;
  const biome = geo ? 'isr' : BIOME[mission.biome] ? mission.biome : 'steppe';
  const hills = +mission.hills || (geo ? 8 : 5);
  const waterY = 0;
  const sea = geo ? { side: '', w: 0, geo: true } : mission.sea && mission.sea.side ? mission.sea : null;
  const seaSide = sea ? sea.side : '';
  const R = (k) => hash2f(k, 911, seed);          // indexed deterministic random

  const lanePts = [], inMapXZ = (p) => p[0] >= 0 && p[1] >= 0 && p[0] < MAP && p[1] < MAP;      // the trade routes, a point every 6 u
  if (geo) for (const l of mission.lanes || []) for (let i = 1; i < l.pts.length; i++) { const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 6); for (let k = i > 1 ? 1 : 0; k <= n; k++) lanePts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  // the guarded borders (src/borders.js): roads and thickets keep off the fence, roads cross it at the gates only
  const BR = borders(mission), wall = (x, z) => BR ? toBorder(BR, x, z).d : 999, GATES = BR ? BR.lines.flatMap((l) => l.gates.map((g) => Object.assign({ line: l }, g))) : [];
  /** how far a point lies from the free lane of the nearest gate (0 inside: `w` wide, `len` to each side) */
  const lane = (x, z, w = 5, len = 12) => { let d = 1e9; for (const g of GATES) { const dx = x - g.x, dz = z - g.z, across = Math.abs(dx * g.nx + dz * g.nz), along = Math.abs(dx * g.nz - dz * g.nx); d = Math.min(d, Math.hypot(Math.max(along - w, 0), Math.max(across - len, 0))); } return d; };
  const houses = houseTargets(mission);
  const plans = geo ? (mission.cities ? cityPlans(mission).filter(Boolean) : []) : townPlans(mission, houses, (x, z) => wall(x, z) < 6.5);      // towns laid out by src/cities.js (country map) or world-towns.js: streets and building lots
  // ---------------- sites
  const sites = [];
  const addSite = (kind, x, z, r0, r1, key) => sites.push({ kind, x, z, r0, r1, key: key || '', h: 0 });
  // (the country map is small for its number of sites: tighter pads and blends there)
  if (!mission.op) addSite('player', mission.player[0], mission.player[1], geo ? 35 : 17, geo ? 41 : 46);
  for (const t of mission.towns || []) { const pl = plans.find((q) => Math.hypot(q.x - t[0], q.z - t[1]) < 3), r0 = pl ? pl.r : geo ? geo.townR(t[0], t[1]) : 21; addSite('town', t[0], t[1], r0, geo ? r0 + 6 : Math.max(36, r0 + 12)); if (pl) sites[sites.length - 1].plan = pl; }
  for (const t of mission.vill || []) { const pl = geo ? null : plans.find((q) => Math.hypot(q.x - t[0], q.z - t[1]) < 3), r0 = pl ? pl.r : geo ? 14 : 18; addSite('vill', t[0], t[1], r0, geo ? 20 : Math.max(30, r0 + 10)); if (pl) sites[sites.length - 1].plan = pl; }
  for (const t of mission.piles || []) addSite('pile', t[0], t[1], 6.5, geo ? 11 : 15);
  for (const f of mission.foes || []) { const s = (BLDS[f.k] || { s: [8, 8] }).s; const r0 = Math.hypot(s[0], s[1]) / 2 + 3.2; addSite('foe', f.x, f.z, r0, r0 + (geo ? 6 : 9.5), f.k); }
  for (const t of mission.edge || []) if (!geo || (t[0] > 8 && t[1] > 8 && t[0] < MAP - 8 && t[1] < MAP - 8 && !geo.foreign(t[0], t[1]))) addSite('edge', t[0], t[1], 7, 17);
  if (geo) for (const s of geo.extraSites(sites)) sites.push(s);      // bases, cities and fronts the mission does not list itself
  // a site may be a rectangle (hx, hz half extents): its radii then count from the rectangle's edge
  const sdist = (s, x, z) => s.hx ? Math.hypot(Math.max(Math.abs(x - s.x) - s.hx, 0), Math.max(Math.abs(z - s.z) - s.hz, 0)) : Math.hypot(x - s.x, z - s.z);
  const sext = (s) => s.hx ? Math.max(s.hx, s.hz) : 0;
  // The level part of a site: a rectangle px, pz (half extents; 0 = a point) grown by p0, blended into the land until p1. r0, r1 are
  // the ground a site claims (borders, obstacles, dressing); on the country map the level part is much smaller, so that the land
  // keeps its shape between the terraces.
  const LEVEL = { player: [13, 17], base: [19.5, 23], town: [1.5, 3], vill: [1.5, 3] };
  const setLevel = () => { for (const s of sites) {
    s.px = s.hx || 0; s.pz = s.hz || 0; s.p0 = s.r0; s.p1 = s.r1; if (!geo) { if (s.kind === 'player') { s.p0 = 46; s.p1 = 76; } continue; }      // (the start base of a small map: level as far as its buildings reach)
    const l = LEVEL[s.kind]; if (l) { s.p0 = Math.min(l[0], s.r0); s.p1 = Math.min(l[1], s.r1); continue; }
    if (s.kind === 'area') { s.px = s.hx - 9; s.pz = s.hz - 9; s.p0 = 8.5; s.p1 = 15; } else if (s.lot) { s.px = s.lot[0] / 2 - 1; s.pz = s.lot[1] / 2 - 1; s.p0 = 1.6; s.p1 = 3.6; }
    else if (s.kind === 'field') { s.p0 = 0.8; s.p1 = 3; } else if (s.kind === 'pile') { s.px = s.pz = 2; s.p0 = 1.5; s.p1 = 3.4; }
    else if (s.box) { s.px = s.box[0] / 2 - 1; s.pz = s.box[1] / 2 - 1; s.p0 = 2; s.p1 = 5; }
    else if (s.kind === 'house') { const q = s.key === 'start' || s.key === 'econ' ? s.r0 - 1.7 : 3; s.px = s.pz = q - 1; s.p0 = 1.5; s.p1 = 3.4; }
    else if (s.kind === 'foe') { const q = (BLDS[s.key] || { s: [8, 8] }).s; s.px = q[0] / 2 - 1; s.pz = q[1] / 2 - 1; s.p0 = 3.6; s.p1 = 5.9; }
  } };
  const adist = (s, x, z) => Math.max(0, Math.hypot(Math.max(Math.abs(x - s.x) - s.px, 0), Math.max(Math.abs(z - s.z) - s.pz, 0)) - 5 * (0.5 + 0.5 * gnoise(x / 13, z / 13, seed + 763)));
  const pdist = (s, x, z) => s.kind === 'area' ? adist(s, x, z) : s.rot ? rdist(s, x, z) : s.px ? Math.hypot(Math.max(Math.abs(x - s.x) - s.px, 0), Math.max(Math.abs(z - s.z) - s.pz, 0)) : Math.hypot(x - s.x, z - s.z);
  const rdist = (s, x, z) => { const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = x - s.x, dz = z - s.z; return Math.hypot(Math.max(Math.abs(dx * c - dz * n) - s.px, 0), Math.max(Math.abs(dx * n + dz * c) - s.pz, 0)); };      // a pad turned by rot
  const pext = (s) => s.rot ? Math.hypot(s.px, s.pz) : Math.max(s.px, s.pz);
  // reserved airfields (mission.fields: centres of clear 26 x 18 rectangles, x along the long side): level open ground with an
  // access road from the base each one belongs to. The game keeps its houses off them; nothing of ours stands there either.
  const fields = (mission.fields || []).map((f) => ({ x: f[0], z: f[1], hx: BLDS.airbase.s[0] / 2, hz: BLDS.airbase.s[1] / 2 }));
  if (fields.length) {
    // buildings the game is known to put down by itself: the headquarters, the start list, the bases that open later (src/sim.js)
    const occ = [[mission.player[0], mission.player[1], BLDS.hq.s[0] / 2, BLDS.hq.s[1] / 2]], OFF = [[0, 0], [15, 2], [-14, 6], [2, 15]];
    for (const st of mission.start || []) if (BLDS[st[0]]) occ.push([st[1], st[2], BLDS[st[0]].s[0] / 2, BLDS[st[0]].s[1] / 2]);
    for (const o of mission.outposts || []) (o.b || []).forEach((k, i) => { if (BLDS[k] && OFF[i]) occ.push([o.x + OFF[i][0], o.z + OFF[i][1], BLDS[k].s[0] / 2, BLDS[k].s[1] / 2]); });
    for (const f of fields) {
      const fs = { kind: 'field', x: f.x, z: f.z, r0: 3, r1: 9, hx: f.hx, hz: f.hz, key: 'field', h: 0 }; sites.push(fs); f.site = fs;
      let base = sites[0], bd = 1e9; for (const q of sites) if (q.kind === 'player' || q.kind === 'base') { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < bd) { bd = d; base = q; } }
      // the gate: the nearest free point outside the long sides or the two ends, four units out; the access road ends there
      let best = null, bs = 1e9;
      for (const [ux, uz, t] of [[0, -1, -8], [0, -1, 0], [0, -1, 8], [0, 1, -8], [0, 1, 0], [0, 1, 8], [-1, 0, 0], [1, 0, 0]]) {
        const gx = f.x + ux * (f.hx + 4) + (ux ? 0 : t), gz = f.z + uz * (f.hz + 4); if (gx < 8 || gz < 8 || gx > MAP - 8 || gz > MAP - 8) continue;
        if (occ.some((o) => Math.abs(o[0] - gx) < o[2] + 3.5 && Math.abs(o[1] - gz) < o[3] + 3.5)) continue;
        const d = Math.hypot(gx - base.x, gz - base.z) + (ux ? 0 : 1.5); if (d < bs) { bs = d; best = [gx, gz, ux, uz]; }
      }
      f.base = base; f.gate = best;
      if (best) sites.push({ kind: 'gate', x: best[0], z: best[1], r0: 1.5, r1: 6, key: 'gate', h: 0, civ: true, from: base });
    }
  }
  // (country map) every house the game stands round a town or village gets level ground of its own
  if (geo) for (const h of houses) sites.push({ kind: 'house', x: h[0], z: h[1], r0: 4.7, r1: 8.5, key: h[2] ? 'vhouse' : 'house', h: 0 });
  if (geo) for (const st of mission.start || []) { const b = BLDS[st[0]]; if (b && b.s) sites.push({ kind: 'house', x: st[1], z: st[2], r0: Math.max(b.s[0], b.s[1]) / 2 + 1.7, r1: Math.max(b.s[0], b.s[1]) / 2 + 5.5, key: 'start', h: 0 }); }
  // civil economy (mission.econ): every plant, farm, port and market gets level ground and a road; the gas rig stands in the open sea
  for (const e of geo ? mission.econ || [] : []) { if (e.k === 'crig') continue; const q = (BLDS[e.k] || { s: [8, 8] }).s, m = Math.max(q[0], q[1]) / 2; sites.push({ kind: 'house', x: e.x, z: e.z, r0: m + 1.7, r1: m + 5.5, key: 'econ', h: 0, road: true, civ: true, port: e.k === 'cport', rot: e.h || 0, box: q }); }
  if (geo) for (const pl of plans) for (const l of pl.lots) { const b = BLDS[l.k], q = b && b.s ? b.s : [6, 6]; sites.push({ kind: 'house', x: l.x, z: l.z, rot: l.rot || 0, lot: q, r0: Math.max(q[0], q[1]) / 2 + 1.7, r1: Math.max(q[0], q[1]) / 2 + 5.5, key: 'lot', h: 0 }); }
  if (geo) for (const a of mission.areas || []) sites.push({ kind: 'area', x: a[1], z: a[2], hx: a[3] / 2, hz: a[3] / 2, r0: 0, r1: 7, key: a[0], h: 0 });      // level building ground round a base
  const AIR = airportOf(mission); if (AIR) {      // the civil airport: one level, and a road from its gate to the nearest town
    sites.push({ kind: 'area', x: AIR.x, z: AIR.z, hx: AIR.hx, hz: AIR.hz, r0: 0, r1: 7, key: 'air', h: 0 });
    let t = null, bd = 1e9; for (const q of sites) if (q.kind === 'town') { const d = Math.hypot(q.x - AIR.x, q.z - AIR.z); if (d < bd) { bd = d; t = q; } }
    if (t) sites.push({ kind: 'gate', x: AIR.gate[0], z: AIR.gate[1], r0: 1.5, r1: 6, key: 'air', h: 0, civ: true, from: t });
  }
  const seaPts = [].concat(mission.ships || [], mission.boats ? [mission.boats] : [], geo ? (mission.econ || []).filter((e) => e.k === 'crig').map((e) => [e.x, e.z]) : []);

  // ---------------- coast
  const uOf = (x, z) => seaSide === 'w' ? x : seaSide === 'e' ? MAP - x : seaSide === 'n' ? z : MAP - z;
  const vOf = (x, z) => (seaSide === 'w' || seaSide === 'e') ? z : x;
  const coastFix = [];
  function coastRaw(x, z) {
    if (geo) return geo.coastRaw(x, z);
    const u = uOf(x, z), v = vOf(x, z);
    const c = sea.w + 6.5 * gnoise(v / 55, 3.7, seed + 11) + 3.0 * gnoise(v / 21, 9.1, seed + 12) + 1.1 * gnoise(v / 8, 1.3, seed + 13);
    return u - c + 2.2 * gnoise(x / 17, z / 17, seed + 14) + 0.8 * gnoise(x / 6.5, z / 6.5, seed + 15);
  }
  function coastDist(x, z) {
    if (!sea) return 999;
    let d = coastRaw(x, z);
    let mx = 0, mn = 0;
    for (let i = 0; i < coastFix.length; i++) { const f = coastFix[i]; const q = Math.hypot(x - f[0], z - f[1]); if (q < f[3]) { const v = f[2] * (1 - smoothstep(f.length > 4 ? f[4] : f[3] * 0.35, f[3], q)); if (geo && v > 0) { if (v > mx) mx = v; } else if (geo && f.length > 4) { if (v < mn) mn = v; } else d += v; } }
    return d + mx + mn;
  }
  if (sea) {
    for (const p of seaPts) { const d = coastRaw(p[0], p[1]); if (d > -15) coastFix.push([p[0], p[1], -15 - d, 46]); }
    for (const p of lanePts) { const d = coastRaw(p[0], p[1]); if (d > -11 && d < 40) coastFix.push([p[0], p[1], -11 - d, 15, 6]); }      // (deep water along the trade routes)
    if (geo) for (const s of sites) {   // the sea gives way to bases and fronts; towns stand on the shore; lakes and the gulf keep their shape
      const d = coastRaw(s.x, s.z), body = geo.body; if (body >= 2 && !s.lot && !s.box) continue;
      const civ = s.kind === 'town' || s.kind === 'vill', ext = s.hx ? Math.hypot(s.hx, s.hz) : 0, need = (civ ? 6 : s.kind === 'pile' || s.kind === 'edge' ? 8 : s.r0 + 1.5) + ext, inner = civ ? need : s.r0 + 1 + ext;
      if (s.port) { const w = s.box[0] / 2 - 0.8; if (Math.abs(d - w) > 0.3) coastFix.push([s.x, s.z, clamp(w - d, -24, 24), s.r0 + 16, s.r0 + 1]); continue; }      // (a port: its front edge on the waterline)
      if (d < need) coastFix.push([s.x, s.z, Math.min(need - d, body === 1 && !s.box && !s.lot ? 3 : s.box ? 28 : s.lot ? 9 : s.kind === 'house' ? 5 : 16), inner + (s.kind === 'house' ? 12 : 24), inner]);
    }
    else for (const s of sites) { const d = coastRaw(s.x, s.z), need = s.r1 + 6; if (d < need) coastFix.push([s.x, s.z, need - d, s.r1 + 34]); }
  }
  // extra flat sites for theatre set pieces (oil field, harbour, growing tunnels, pitch): they get pads and access roads too
  for (const fs of featureSites(mission, biome, sites, coastDist, seed, seaPts, seaSide)) sites.push(fs);
  setLevel();
  if (geo) geo.setSites(sites);
  // the fence stands exactly on the lines of src/borders.js, a point every two units; sides: which way our own land lies
  const FENCE = {}, FSIDE = {}; if (BR) for (const l of BR.lines) { const o = []; for (let i = 0; i + 1 < l.pts.length; i++) { const [a, b] = l.pts[i], [e, f] = l.pts[i + 1], n = Math.max(1, Math.round(Math.hypot(e - a, f - b) / 2)); for (let q = 0; q < n; q++) o.push(a + (e - a) * q / n, b + (f - b) * q / n); } o.push(...l.pts[l.pts.length - 1]); FENCE[l.id] = o; let v = 0; for (let k = 4; k < o.length - 6; k += 6) { const nx = -(o[k + 3] - o[k - 1]), nz = o[k + 2] - o[k - 2], L = Math.hypot(nx, nz) || 1; v += (BR.side(o[k] + nx / L * 4, o[k + 1] + nz / L * 4) === 'il') - (BR.side(o[k] - nx / L * 4, o[k + 1] - nz / L * 4) === 'il'); } FSIDE[l.id] = v >= 0 ? 1 : -1; }
  if (geo && BR) for (const k in FENCE) if (geo.fences[k]) { geo.lines = geo.lines.map((q) => q === geo.fences[k] ? FENCE[k] : q); geo.fences[k] = FENCE[k]; geo.sides[k] = FSIDE[k]; }

  // ---------------- coarse pass 1: masks and raw mountain noise
  const CN2 = CN * CN;
  const dCoast = new Float32Array(CN2), sPad = new Float32Array(CN2), padSumW = new Float32Array(CN2), padSumH = new Float32Array(CN2);
  const sSup = new Float32Array(CN2), mraw = new Float32Array(CN2), outF = new Float32Array(CN2), mN = new Float32Array(CN2), bodyC = new Uint8Array(CN2), advC = new Float32Array(geo ? CN2 : 0);
  for (let si = 0; si < sites.length; si++) {
    const s = sites[si], rr = geo ? s.p0 + (s.kind === 'house' || s.kind === 'gate' ? 3 : 4) : s.r1 + 18, bx = rr + pext(s);   // (country map: the talus rule below shapes the foot of the hills)
    const i0 = Math.max(0, Math.floor((s.x - bx - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + bx - C0) / CS));
    const j0 = Math.max(0, Math.floor((s.z - bx - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + bx - C0) / CS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = pdist(s, C0 + i * CS, C0 + j * CS), c = j * CN + i;
      const ws = 1 - smoothstep(geo ? s.p0 + 1 : s.r1 * 0.75, rr, d); if (ws > sSup[c]) sSup[c] = ws;
    }
  }
  // volcanic cones (basalt)
  const cones = [];
  if (B.cones) {
    let tries = 0;
    while (cones.length < B.cones && tries < 400) {
      const k = tries++; const x = -30 + R(k * 3 + 1) * 300, z = -30 + R(k * 3 + 2) * 300, r = 12 + R(k * 3 + 3) * 9;
      let ok = true;
      for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r1 + r + 6) { ok = false; break; }
      for (const c of cones) if (Math.hypot(x - c.x, z - c.z) < c.r + r + 14) { ok = false; break; }
      if (ok) cones.push({ x, z, r, h: hills * (0.55 + 0.45 * R(k * 3 + 77)), crater: R(k * 3 + 78) > 0.35 });
    }
  }
  const sMtn = seed + 1000;
  function mtnNoise(x, z) {
    if (geo) return geo.amp(x, z);
    if (biome === 'green') { const wx = 0.3 * gnoise(x / 64, z / 64, sMtn + 7); return fbm(x / B.mWLx + wx, z / B.mWLz - wx, 3, sMtn); }
    if (biome === 'mount') return 0.62 * fbm(x / B.mWLx, z / B.mWLz, 3, sMtn) + 0.38 * (ridged(x / 125, z / 125, 2, sMtn + 5) * 2 - 1);
    if (biome === 'redsand') return fbm(x / B.mWLx, z / B.mWLz, 3, sMtn) + clamp((uOf(x, z) - 118) / 120, -0.45, 0.55);
    if (biome === 'desert') return fbm(x / B.mWLx, z / B.mWLz, 3, sMtn);
    return -2;
  }
  for (let j = 0; j < CN; j++) {
    const z = C0 + j * CS;
    for (let i = 0; i < CN; i++) {
      const x = C0 + i * CS, c = j * CN + i;
      const d = sea ? coastDist(x, z) : 999; dCoast[c] = d; if (geo) { bodyC[c] = geo.body; advC[c] = geo.adv; }
      const dOut = Math.max(-x, x - MAP, -z, z - MAP, 0); const o = dOut > 0 ? smoothstep(6, 84, dOut + 26 * gnoise(x / 52, z / 52, seed + 16)) : 0; outF[c] = o;
      let m = -2;
      if (B.cover > 0) {
        const mn = mtnNoise(x, z); mN[c] = mn;
        m = mn + B.edge * o - 1.7 * sSup[c];
        if (sea && !geo) m -= 1.3 * (1 - smoothstep(8, 32, d));
      }
      mraw[c] = m;
    }
  }
  // calibrate the mountain threshold on in-map land
  let thr = 9;
  if (B.cover > 0) {
    const tmp = [];                                      // on the free noise: ranges keep their own shape, sites then carve into them
    for (let j = EXT / CS; j <= (EXT + MAP) / CS; j++) for (let i = EXT / CS; i <= (EXT + MAP) / CS; i++) { const c = j * CN + i; if (dCoast[c] > 6) tmp.push(mN[c]); }
    const arr = Float32Array.from(tmp).sort();
    thr = arr[Math.min(arr.length - 1, Math.floor(arr.length * (1 - B.cover)))];
  }
  if (geo) thr = 0.42;
  const foreignN = new Uint8Array(NN), riverN = geo ? new Float32Array(NN) : null;
  const fieldN = new Uint8Array(NN);                     // nav cells of the reserved airfields (with a margin of one cell)
  for (const f of fields) for (let cz = Math.max(0, (f.z - f.hz - 2) / CELL | 0); cz <= Math.min(NAV - 1, (f.z + f.hz + 1.99) / CELL | 0); cz++) for (let cx = Math.max(0, (f.x - f.hx - 2) / CELL | 0); cx <= Math.min(NAV - 1, (f.x + f.hx + 1.99) / CELL | 0); cx++) fieldN[cz * NAV + cx] = 1;
  if (geo) for (let c = 0; c < NN; c++) { const x = (c % NAV) * 2 + 1, z = ((c / NAV) | 0) * 2 + 1; foreignN[c] = geo.foreign(x, z) ? 1 : 0; riverN[c] = geo.riverD(x, z); }
  mark('masks');

  // the hill country (world-hills.js); hillK: where it has room, between the places and away from the fences
  const HILL = makeHills(mission.id, seed), hillK = new Float32Array(HILL ? CN2 : 0);
  if (HILL) {
    hillK.fill(1); const give = (s, r0, r1, dist) => { const e = r1 + pext(s), i0 = Math.max(0, Math.floor((s.x - e - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + e - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - e - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + e - C0) / CS)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const w = smoothstep(r0, r1, dist(s, C0 + i * CS, C0 + j * CS)), c = j * CN + i; if (w < hillK[c]) hillK[c] = w; } };
    for (const s of sites) { if (s.plan && geo) give({ x: s.x, z: s.z, px: 0, pz: 0 }, s.r0 - 3, s.r0 + 9, (q, x, z) => Math.hypot(x - q.x, z - q.z)); if (geo) give(s, s.p0 + 1, s.p1 + (s.kind === 'house' || s.kind === 'gate' ? 8 : 14), pdist); else give(s, s.kind === 'player' ? 34 : s.p0 + 1, s.kind === 'player' ? 64 : s.p1 + 9, pdist); }
    if (BR) for (let c = 0; c < CN2; c++) { const x = C0 + (c % CN) * CS, z = C0 + ((c / CN) | 0) * CS; if (x > -20 && z > -20 && x < MAP + 20 && z < MAP + 20) hillK[c] *= smoothstep(5, 15, wall(x, z)) * smoothstep(2, 12, lane(x, z, 6, 16)); }
    for (let c = 0; c < CN2; c++) hillK[c] *= smoothstep(4, 16, dCoast[c]) * (geo ? smoothstep(5, 14, geo.riverD(C0 + (c % CN) * CS, C0 + ((c / CN) | 0) * CS)) : 1);
  }

  // ---------------- roads: MST + loops, A* on the nav grid, each road cell owned by one polyline
  const cost = new Float32Array(NN);
  for (let cz = 0; cz < NAV; cz++) for (let cx = 0; cx < NAV; cx++) {
    const c0 = Math.floor((cz * 2 + EXT) / CS) * CN + Math.floor((cx * 2 + EXT) / CS);
    const mr = (mraw[c0] + mraw[c0 + 1] + mraw[c0 + CN] + mraw[c0 + CN + 1]) * 0.25;
    const dc = Math.min(dCoast[c0], dCoast[c0 + 1], dCoast[c0 + CN], dCoast[c0 + CN + 1]);
    let k = 1 + 0.3 * hash2f(cx, cz, seed + 31);
    if (B.cover > 0) { const p = smoothstep(thr - (B.mesa ? 0.2 : 0.34), thr + 0.08, mr); k += 16 * p * p; }
    const x = cx * 2 + 1, z = cz * 2 + 1;
    for (const co of cones) { const d = Math.hypot(x - co.x, z - co.z); if (d < co.r + 3) k += 12 * (1 - d / (co.r + 3)); }
    if (B.scarp) { const wx = 14 * gnoise(x / 41, z / 41, seed + 63), sn = fbm((x + wx) / 84, (z - wx) / 84, 2, seed + 61); k += 3 * (1 - smoothstep(0.0, 0.07, Math.abs(sn - 0.05))) + 3 * (1 - smoothstep(0.0, 0.07, Math.abs(sn + 0.33))); }
    if (geo) { const gx = geo.elev(x + 2, z, hills) - geo.elev(x - 2, z, hills), gz = geo.elev(x, z + 2, hills) - geo.elev(x, z - 2, hills); k += 2.5 * smoothstep(0.12, 0.45, Math.hypot(gx, gz) / 4); }
    if (HILL) { const q = HILL(x, z); k += 5 * smoothstep(0.8, 4, q[1] * hillK[c0]); }       // roads follow the valleys
    if (dc < 5.5) k = Infinity; else if (dc < 12) k += 2.5 * (1 - (dc - 5.5) / 6.5);
    if (geo) { if (foreignN[cz * NAV + cx]) k = Infinity; else k += 7 * (1 - smoothstep(1.5, 5.5, riverN[cz * NAV + cx])); }
    if (fieldN[cz * NAV + cx]) k = Infinity;                                   // roads go round the airfields
    if (cx < 1 || cz < 1 || cx > NAV - 2 || cz > NAV - 2) k += 3;
    cost[cz * NAV + cx] = k;
  }
  if (BR) for (let c = 0; c < NN; c++) { const x = (c % NAV) * 2 + 1, z = ((c / NAV) | 0) * 2 + 1; if (wall(x, z) < 5.5) cost[c] = lane(x, z, 1.6, 9) > 0 ? Infinity : 0.5; }      // (a gate draws the road into its middle)
  const near = (x, z, r, k) => { for (let cz = Math.max(0, (z - r) / 2 | 0); cz <= Math.min(NAV - 1, (z + r) / 2 | 0); cz++) for (let cx = Math.max(0, (x - r) / 2 | 0); cx <= Math.min(NAV - 1, (x + r) / 2 | 0); cx++) if (Math.hypot(cx * 2 + 1 - x, cz * 2 + 1 - z) < r) cost[cz * NAV + cx] += k; };
  for (const q of mission.piles || []) near(q[0], q[1], 5.5, 40);      // roads go round supply piles and houses
  for (const h of houses) near(h[0], h[1], 5.5, 40);
  for (const s of sites) if (s.lot) { const e = pext(s) + 4; for (let cz = Math.max(0, (s.z - e) / 2 | 0); cz <= Math.min(NAV - 1, (s.z + e) / 2 | 0); cz++) for (let cx = Math.max(0, (s.x - e) / 2 | 0); cx <= Math.min(NAV - 1, (s.x + e) / 2 | 0); cx++) if (pdist(s, cx * 2 + 1, cz * 2 + 1) < 3.2) cost[cz * NAV + cx] = Infinity; }
  // a base yard is the end of its road: nothing drives through it
  const inArea = (x, z, m = 0) => { for (const a of mission.areas || []) if (Math.abs(x - a[1]) < a[3] / 2 + m && Math.abs(z - a[2]) < a[3] / 2 + m) return true; return false; };
  if (mission.areas) for (let c = 0; c < NN; c++) if (inArea((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1, 3)) cost[c] += 9;
  if (AIR) for (let c = 0; c < NN; c++) if (AIR.on((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1, 1.6)) cost[c] = Infinity;
  const cellOfXZ = (x, z) => clamp(z / CELL | 0, 0, NAV - 1) * NAV + clamp(x / CELL | 0, 0, NAV - 1);
  const roadCell = new Int16Array(NN).fill(-1);           // polyline index owning the cell
  const gArr = new Float32Array(NN), came = new Int32Array(NN), heap = new MinHeap(NN * 2);
  function astar(a, b, mil) {
    gArr.fill(Infinity); heap.clear(); gArr[a] = 0; came[a] = -1; heap.push(0, a);
    const bx = b % NAV, bz = (b / NAV) | 0;
    while (heap.n > 0) {
      const c = heap.pop(); if (c === b) break;
      const cx = c % NAV, cz = (c / NAV) | 0, gc = gArr[c];
      if (heap.lastKey > gc + 0.32 * Math.hypot(cx - bx, cz - bz) + 1e-3) continue;
      const kc = mil && zoneN[c] ? 40 : roadCell[c] >= 0 ? 0.32 : cost[c];
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX8[k], nz = cz + DZ8[k]; if (nx < 0 || nz < 0 || nx >= NAV || nz >= NAV) continue;
        const q = nz * NAV + nx; const kq = mil && zoneN[q] && cost[q] !== Infinity ? 40 : roadCell[q] >= 0 ? 0.32 : cost[q]; if (kq === Infinity && q !== b) continue;
        const g = gc + DD8[k] * (kc + (kq === Infinity ? 40 : kq)) * 0.5;
        if (g < gArr[q]) { gArr[q] = g; came[q] = c; heap.push(g + 0.32 * Math.hypot(nx - bx, nz - bz), q); }
      }
    }
    if (gArr[b] === Infinity) return null;
    const path = []; for (let c = b; c !== -1; c = came[c]) path.push(c); path.reverse(); return path;
  }
  // home-front zones (src/cities.js): how deep a point lies inside one (negative: outside). 0 .. BELT is the green belt, deeper is the town itself.
  const homeZones = geo ? cityZones(mission).map((q) => { const p = q.poly, x = p.reduce((s, v) => s + v[0], 0) / p.length, z = p.reduce((s, v) => s + v[1], 0) / p.length, e = p.map((a, i) => { const b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1; let nx = -ez / l, nz = ex / l; if ((x - a[0]) * nx + (z - a[1]) * nz < 0) { nx = -nx; nz = -nz; } return [nx, nz, a[0] * nx + a[1] * nz]; }), r = Math.max(...p.map((a) => Math.hypot(a[0] - x, a[1] - z))); return { x, z, r, e, poly: p, vill: r < 28 }; }) : [];
  const zoneDepth = (x, z) => { let best = -99; for (const q of homeZones) { if (Math.abs(x - q.x) > q.r + 14 || Math.abs(z - q.z) > q.r + 14) continue; let d = 1e9; for (const e of q.e) d = Math.min(d, x * e[0] + z * e[1] - e[2]); if (d > best) best = d; } return best; };
  const zoneN = new Uint8Array(geo ? NN : 0); if (geo) for (let c = 0; c < NN; c++) if (zoneDepth((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1) > -3) zoneN[c] = 1;
  // graph
  const nodes = sites.filter((s) => s.kind !== 'field' && s.kind !== 'area' && (s.kind !== 'house' || s.road)).map((s) => ({ x: s.x, z: s.z, site: s, from: s.from }));
  // a road ends beside a supply pile, on the side of the base, not on top of it
  for (const n of nodes) if (n.site.kind === 'pile') { const dx = sites[0].x - n.x, dz = sites[0].z - n.z, d = Math.hypot(dx, dz) || 1; n.x += dx / d * 6.5; n.z += dz / d * 6.5; }
  // a planned city is reached at the point of its avenue nearest to the middle
  for (const n of nodes) if (n.site.plan) { let bd = 1e9; const st = n.site.plan.streets[0]; if (st) for (const p of st.pts) { const d = Math.hypot(p[0] - n.site.x, p[1] - n.site.z); if (d < bd) { bd = d; n.x = p[0]; n.z = p[1]; } } }
  if (!geo) { // exit road towards the nearest non-sea map edge from the player
    const p = sites[0]; const cand = [['w', p.x], ['e', MAP - p.x], ['n', p.z], ['s', MAP - p.z]].filter((c) => c[0] !== seaSide).sort((a, b) => a[1] - b[1]);
    const side = cand[0][0];
    const ex = side === 'w' ? 3 : side === 'e' ? MAP - 3 : p.x, ez = side === 'n' ? 3 : side === 's' ? MAP - 3 : p.z;
    nodes.push({ x: ex, z: ez, exit: side });
  }
  if (!geo) for (const s of sites) if (s.kind === 'edge') { // edge spawn points also continue off-map
    const cand = [['w', s.x], ['e', MAP - s.x], ['n', s.z], ['s', MAP - s.z]].filter((c) => c[0] !== seaSide).sort((a, b) => a[1] - b[1]);
    const side = cand[0][0];
    nodes.push({ x: side === 'w' ? 3 : side === 'e' ? MAP - 3 : s.x, z: side === 'n' ? 3 : side === 's' ? MAP - 3 : s.z, exit: side, from: s });
  }
  const nn = nodes.length, inTree = new Uint8Array(nn), parent = new Int32Array(nn).fill(-1), best = new Float32Array(nn).fill(1e9);
  const edges = [];
  const civ = (n) => !!n.exit || (n.site && (n.site.civ || n.site.kind === 'player' || n.site.kind === 'town' || n.site.kind === 'vill' || n.site.kind === 'edge'));
  const endN = nodes.map((n) => inArea(n.x, n.z)), far = (i, j) => (endN[i] || endN[j] ? 200 : 0);      // (nodes that are only ever the end of a road)
  inTree[0] = 1;
  for (let i = 1; i < nn; i++) { best[i] = nodes[i].from ? (nodes[i].from === sites[0] ? 0 : 1e8) : Math.hypot(nodes[i].x - nodes[0].x, nodes[i].z - nodes[0].z) + far(i, 0); parent[i] = 0; }
  for (let it = 1; it < nn; it++) {
    let bi = -1, bd = 1e10; for (let i = 0; i < nn; i++) if (!inTree[i] && best[i] < bd) { bd = best[i]; bi = i; }
    if (bi < 0) break; inTree[bi] = 1; edges.push([parent[bi], bi]);
    for (let i = 0; i < nn; i++) if (!inTree[i]) {
      let d = Math.hypot(nodes[i].x - nodes[bi].x, nodes[i].z - nodes[bi].z) + far(i, bi);
      if (nodes[i].from) d = nodes[i].from === nodes[bi].site ? 0 : 1e8;      // off-map stubs hang on their own site only
      else if (nodes[bi].exit) d = 1e8;
      if (d < best[i]) { best[i] = d; parent[i] = bi; }
    }
  }
  { // loops: pairs with a long detour through the tree
    const adj = nodes.map(() => []); for (const [a, b] of edges) { const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); adj[a].push([b, d]); adj[b].push([a, d]); }
    const cand = [];
    for (let a = 0; a < nn; a++) {
      if (nodes[a].exit || nodes[a].from || endN[a]) continue;
      const dist = new Float32Array(nn).fill(-1); dist[a] = 0; const st = [a];
      while (st.length) { const c = st.pop(); for (const [q, d] of adj[c]) if (dist[q] < 0) { dist[q] = dist[c] + d; st.push(q); } }
      for (let b = a + 1; b < nn; b++) { if (nodes[b].exit || nodes[b].from || endN[b]) continue; const e = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); if (e > 26 && e < 100 && dist[b] / e > 2.3) cand.push([dist[b] / e, a, b]); }
    }
    cand.sort((p, q) => q[0] - p[0]);
    const used = []; const maxLoops = clamp(Math.round(nn / 5), 1, 4);
    for (const [, a, b] of cand) {
      if (used.length >= maxLoops) break;
      let near = false;
      for (const [ua, ub] of used) { const dd = (i, j) => Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z); if (Math.min(dd(a, ua), dd(a, ub)) < 34 && Math.min(dd(b, ua), dd(b, ub)) < 34) near = true; }
      if (near) continue; used.push([a, b]); edges.push([a, b]);
    }
  }
  const asphaltOK = !!B.asphalt;
  { // main roads: tree edges lying between two civil nodes (player, towns, villages, map exits)
    const cnt = new Int32Array(nn); let total = 0;
    for (let i = 0; i < nn; i++) if (civ(nodes[i])) { total++; for (let q = i; q >= 0; q = q === 0 ? -1 : parent[q]) cnt[q]++; }
    for (const e of edges) { const ch = parent[e[1]] === e[0] ? e[1] : parent[e[0]] === e[1] ? e[0] : -1; e[2] = ch >= 0 ? (cnt[ch] > 0 && total - cnt[ch] > 0) : (civ(nodes[e[0]]) && civ(nodes[e[1]])); }
  }
  edges.sort((p, q) => (q[2] ? 1 : 0) - (p[2] ? 1 : 0) || (endN[p[0]] || endN[p[1]] ? 1 : 0) - (endN[q[0]] || endN[q[1]] ? 1 : 0));
  const roads = [];   // {pts: Float32Array [x,z,...] 1 u apart, hs: Float32Array, type 1 dirt 2 asphalt, hw, ha, hb (end heights or NaN), ja, jb junction refs}
  function nearestOnRoads(x, z, maxD, skip) {
    let bd = maxD * maxD, br = -1, bi = -1;
    for (let r = 0; r < roads.length; r++) { if (skip && skip.includes(roads[r])) continue; const p = roads[r].pts; for (let i = 0; i < p.length; i += 2) { const dx = p[i] - x, dz = p[i + 1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; br = r; bi = i >> 1; } } }
    return br < 0 ? null : [br, bi];
  }
  function chaikin(pts, it) {
    for (let k = 0; k < it; k++) {
      const o = [pts[0], pts[1]];
      for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3]; o.push(ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25, ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75); }
      o.push(pts[pts.length - 2], pts[pts.length - 1]); pts = o;
    }
    return pts;
  }
  function resample(pts, step) {
    const o = [pts[0], pts[1]]; let acc = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      let ax = pts[i], az = pts[i + 1]; const bx = pts[i + 2], bz = pts[i + 3]; let L = Math.hypot(bx - ax, bz - az);
      while (acc + L >= step) { const t = (step - acc) / L; ax += (bx - ax) * t; az += (bz - az) * t; o.push(ax, az); L = Math.hypot(bx - ax, bz - az); acc = 0; }
      acc += L;
    }
    const lx = pts[pts.length - 2], lz = pts[pts.length - 1];
    if (Math.hypot(lx - o[o.length - 2], lz - o[o.length - 1]) > 0.3) o.push(lx, lz); else { o[o.length - 2] = lx; o[o.length - 1] = lz; }
    return Float32Array.from(o);
  }
  function addRoad(raw, type, endA, endB) { // raw [x,z..]; ends: {site} | {junction:[r,i]} | {free:true}
    if (raw.length < 4) return;
    const pts = resample(chaikin(raw, 3), 1.0);
    if (pts.length < 4) return;
    roads.push({ pts, hs: new Float32Array(pts.length >> 1), type, hw: type === 2 ? (geo ? 1.85 : 2.25) : (geo ? 1.3 : 1.55), a: endA, b: endB });
  }
  // (country map) every home town gets a grid of small streets, laid between the houses the game stands there and joined to the road net
  function cityStreets() {
    const rect = []; const block = (x, z, hx, hz) => rect.push([x, z, hx, hz]);
    for (const s of sites) { if (s.kind === 'house') { const q = s.key === 'start' || s.key === 'econ' ? s.r0 - 1.7 : 3; block(s.x, s.z, q, q); } else if (s.kind === 'pile') block(s.x, s.z, 3, 3); else if (s.kind === 'field') block(s.x, s.z, s.hx + 1.5, s.hz + 1.5); else if (s.kind === 'player' || s.kind === 'base') block(s.x, s.z, 13, 13); else if (s.kind === 'foe') block(s.x, s.z, s.r0, s.r0); }
    const G4 = 4, freeAt = (s, R, cx, cz) => {
      if (cx < 3 || cz < 3 || cx > NAV - 4 || cz > NAV - 4) return false; const x = cx * 2 + 1, z = cz * 2 + 1, c = cz * NAV + cx;
      if (Math.hypot(x - s.x, z - s.z) > R || foreignN[c] || coastDist(x, z) < 4 || riverN[c] < 5 || geo.borderD(x, z) < 6.5) return false;
      for (const q of rect) if (Math.abs(x - q[0]) < q[2] + 1 && Math.abs(z - q[1]) < q[3] + 1) return false; return true;
    };
    for (const s of sites) {
      if ((s.kind !== 'town' && s.kind !== 'vill') || geo.country(s.x, s.z) !== 0) continue;
      const R = s.kind === 'vill' ? 15 : 21, n = 5, bx = s.x / 2 | 0, bz = s.z / 2 | 0; let best = null, bs = 0;
      for (let ox = 0; ox < G4; ox++) for (let oz = 0; oz < G4; oz++) {
        const X = [], Z = []; for (let k = -n; k <= n; k++) { X.push(bx + ox + k * G4); Z.push(bz + oz + k * G4); }
        const W = X.length, par = Array.from({ length: W * W }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i]; return i; }, ed = [];
        const run = (ax, az, dx, dz) => { for (let t = 0; t <= G4; t++) if (!freeAt(s, R, ax + dx * t, az + dz * t)) return false; return true; };
        for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { if (i + 1 < W && run(X[i], Z[j], 1, 0)) { ed.push([i, j, 0]); par[find(j * W + i)] = find(j * W + i + 1); } if (j + 1 < W && run(X[i], Z[j], 0, 1)) { ed.push([i, j, 1]); par[find(j * W + i)] = find((j + 1) * W + i); } }
        const cnt = {}; let rt = -1, m = 0; for (const e of ed) { const f = find(e[1] * W + e[0]); cnt[f] = (cnt[f] || 0) + 1; if (cnt[f] > m) { m = cnt[f]; rt = f; } }
        if (m > bs) { bs = m; best = { X, Z, W, ed: ed.filter((e) => find(e[1] * W + e[0]) === rt) }; }
      }
      if (!best || bs < 2) continue;
      const { X, Z, W, ed } = best, has = new Set(ed.map((e) => (e[1] * W + e[0]) * 2 + e[2])), first = roads.length;
      const lay = (ax, az, bx2, bz2) => { const ri = roads.length; addRoad([ax * 2 + 1, az * 2 + 1, bx2 * 2 + 1, bz2 * 2 + 1], 2, { free: true }, { free: true }); if (roads.length > ri) { roads[ri].street = true; roads[ri].hw = 0.95; roads[ri].dirK = 0.6; roads[ri].town = s; } };
      for (let j = 0; j < W; j++) for (let i = 0; i < W;) { let e = i; while (e + 1 < W && has.has((j * W + e) * 2)) e++; if (e > i) lay(X[i], Z[j], X[e], Z[j]); i = e + 1; }
      for (let i = 0; i < W; i++) for (let j = 0; j < W;) { let e = j; while (e + 1 < W && has.has((e * W + i) * 2 + 1)) e++; if (e > j) lay(X[i], Z[j], X[i], Z[e]); j = e + 1; }
      // the way out: from the crossing nearest to an existing road along the easiest ground to it
      let link = null, ld = 1e9; for (const e of ed) for (const q of [[e[0], e[1]], e[2] ? [e[0], e[1] + 1] : [e[0] + 1, e[1]]]) for (let c = 0; c < NN; c++) { if (roadCell[c] < 0 || roads[roadCell[c]].street) continue; const d = Math.hypot(c % NAV - X[q[0]], ((c / NAV) | 0) - Z[q[1]]); if (d < ld) { ld = d; link = [Z[q[1]] * NAV + X[q[0]], c]; } }
      if (link && ld > 1) {
        const p = astar(link[0], link[1]);
        if (p) { const raw = [(p[0] % NAV) * 2 + 1, ((p[0] / NAV) | 0) * 2 + 1]; let k = 1; for (; k < p.length && roadCell[p[k]] < 0; k++) if (k % 2 === 0) raw.push((p[k] % NAV) * 2 + 1, ((p[k] / NAV) | 0) * 2 + 1); const c = p[Math.min(k, p.length - 1)], j = nearestOnRoads((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1, 5); if (j && !roads[j[0]].street) { raw.push(roads[j[0]].pts[j[1] * 2], roads[j[0]].pts[j[1] * 2 + 1]); const ri = roads.length; addRoad(raw, 2, { free: true }, { junction: j }); if (roads.length > ri) { roads[ri].street = true; roads[ri].hw = 1.2; roads[ri].dirK = 0.6; } } }
      }
      for (let r = first; r < roads.length; r++) { const p = roads[r].pts; for (let i = 0; i < p.length; i += 2) { const c = cellOfXZ(p[i], p[i + 1]); if (roadCell[c] < 0) roadCell[c] = r; } }
    }
  }
  const cities = plans.map((plan) => {      // the planned streets come first: the country roads run into them
    const streets = []; for (const st of plan.streets) { const ri = roads.length; addRoad(st.pts.flat(), 2, { free: true }, { free: true }); if (roads.length > ri) streets.push(Object.assign(roads[ri], { street: true, plan, w: st.w, hw: st.w / 2, dirK: 0.6, town: sites.find((q) => q.plan === plan) })); }
    const meets = trimStreets(plan, streets);
    for (const rd of streets) { const ri = roads.indexOf(rd); for (let i = 0; i < rd.pts.length; i += 2) { const x = rd.pts[i], z = rd.pts[i + 1]; if (x > 1 && z > 1 && x < MAP - 1 && z < MAP - 1) { const c = cellOfXZ(x, z); if (roadCell[c] < 0) roadCell[c] = ri; } } }
    return { plan, streets, meets, fill: [], links: [] };
  });
  const layRoad = (raw, type, a, b, o) => { const ri = roads.length; addRoad(raw, type, a, b); if (roads.length === ri) return null; const p = roads[ri].pts; for (let i = 0; i < p.length; i += 2) if (p[i] > 1 && p[i + 1] > 1 && p[i] < MAP - 1 && p[i + 1] < MAP - 1) { const c = cellOfXZ(p[i], p[i + 1]); if (roadCell[c] < 0) roadCell[c] = ri; } return Object.assign(roads[ri], o || {}); };
  const gateRoads = []; for (const g of GATES) if (g.road) { const raw = []; for (let i = 0; i + 1 < g.road.length; i++) { const [a, b] = g.road[i], [e, f] = g.road[i + 1], n = Math.max(1, Math.round(Math.hypot(e - a, f - b) / 7)); for (let q = 0; q < n; q++) raw.push(a + (e - a) * q / n, b + (f - b) * q / n); } raw.push(...g.road[g.road.length - 1]); const rd = layRoad(raw, asphaltOK ? 2 : 1, { free: true }, { free: true }, { gate: g }); if (rd) gateRoads.push(rd); }
  // the roads of the army: round the towns, wide enough for a column. The roads between the towns are laid first and cross them, everything military joins them.
  const openRuns = (pts) => { const p = resample(pts.flat(), 2), out = []; let run = []; const cut = () => { if (run.length > 8) out.push(run); run = []; }; for (let i = 0; i < p.length; i += 2) if (inArea(p[i], p[i + 1], -5)) cut(); else run.push(p[i], p[i + 1]); cut(); return out; };      // (a base yard is gravel already)
  let armyLaid = false; const layArmy = () => {
    armyLaid = true; for (const a of (geo && mission.armyRoads) || []) for (const raw of openRuns(a.pts)) { if (AIR && a.pts.some((q, i) => i && [0, 0.25, 0.5, 0.75, 1].some((t) => AIR.on(q[0] + (a.pts[i - 1][0] - q[0]) * t, q[1] + (a.pts[i - 1][1] - q[1]) * t, 2)))) continue; const ri = roads.length; addRoad(raw, 1, { free: true }, { free: true }); if (roads.length === ri) continue; const rd = Object.assign(roads[ri], { army: true, hw: a.w * 0.44 }), p = rd.pts; for (let i = 0; i < p.length; i += 2) if (p[i] > 1 && p[i + 1] > 1 && p[i] < MAP - 1 && p[i + 1] < MAP - 1) { const c = cellOfXZ(p[i], p[i + 1]); if (roadCell[c] < 0) roadCell[c] = ri; } }
  };
  for (const [ia, ib, main] of edges) {
    if (!main && !armyLaid) layArmy();
    const A = nodes[ia], Bn = nodes[ib];
    const S1 = A.site, S2 = Bn.site, rough = (q) => q && (q.kind === 'pile' || q.kind === 'feat' || q.kind === 'edge'), type = asphaltOK && (main || (!geo && !rough(S1) && !rough(S2))) ? 2 : 1;      // (small maps: supply piles and the way in from the edge keep a dirt track)
    const path = astar(cellOfXZ(A.x, A.z), cellOfXZ(Bn.x, Bn.z), !main);
    if (!path) continue;
    // split into runs not yet owned by a road
    let run = null;
    const flush = (endIdx) => {
      if (!run) return;
      const first = run[0], last = run[run.length - 1];
      const raw = []; let ea, eb;
      const pi0 = path.indexOf(first), pi1 = path.indexOf(last);
      if (pi0 === 0) { raw.push(A.x, A.z); ea = A.site ? { site: A.site } : { free: true }; }
      else { const pc = path[pi0 - 1]; const j = nearestOnRoads((pc % NAV) * 2 + 1, ((pc / NAV) | 0) * 2 + 1, 5); if (j) { const p = roads[j[0]].pts; raw.push(p[j[1] * 2], p[j[1] * 2 + 1]); ea = { junction: j }; } else { raw.push((pc % NAV) * 2 + 1, ((pc / NAV) | 0) * 2 + 1); ea = { free: true }; } }
      const cells = run;
      for (let i = (pi0 === 0 ? 1 : 0); i < cells.length - (pi1 === path.length - 1 ? 1 : 0); i++) { if (i % 3 !== 1 && cells.length > 5) continue; const c = cells[i]; raw.push((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1); }
      if (pi1 === path.length - 1) { raw.push(Bn.x, Bn.z); eb = Bn.site ? { site: Bn.site } : { free: true }; }
      else { const nc = path[pi1 + 1]; const j = nearestOnRoads((nc % NAV) * 2 + 1, ((nc / NAV) | 0) * 2 + 1, 5); if (j) { const p = roads[j[0]].pts; raw.push(p[j[1] * 2], p[j[1] * 2 + 1]); eb = { junction: j }; } else { raw.push((nc % NAV) * 2 + 1, ((nc / NAV) | 0) * 2 + 1); eb = { free: true }; } }
      // off-map continuation of exit roads
      if (Bn.exit && pi1 === path.length - 1) { const ox = Bn.exit === 'w' ? -1 : Bn.exit === 'e' ? 1 : 0, oz = Bn.exit === 'n' ? -1 : Bn.exit === 's' ? 1 : 0; raw.push(Bn.x + ox * 22, Bn.z + oz * 22 + ox * 5, Bn.x + ox * 58 + oz * 9, Bn.z + oz * 58 - ox * 8); }
      const ri = roads.length; addRoad(raw, type, ea, eb);
      if (roads.length > ri) for (const c of cells) roadCell[c] = ri;
      run = null;
    };
    for (let i = 0; i < path.length; i++) { const c = path[i]; if (roadCell[c] >= 0) flush(); else (run || (run = [])).push(c); }
    flush();
  }
  if (!armyLaid) layArmy();
  // both ends of a gate road reach the road net; a gate that no road found gets one
  const joinRoad = (x, z, skip, type) => { let end = -1, bd = 1e9; const c0 = cellOfXZ(x, z), cx = c0 % NAV, cz = (c0 / NAV) | 0, sd = BR ? BR.side(x, z) : null;
    for (let c = 0; c < NN; c++) { const r = roadCell[c]; if (r < 0 || skip.includes(roads[r]) || roads[r].patrol || roads[r].strip) continue; const d = Math.hypot(c % NAV - cx, ((c / NAV) | 0) - cz); if (d < bd && (!BR || BR.side((c % NAV) * 2 + 1, ((c / NAV) | 0) * 2 + 1) === sd)) { bd = d; end = c; } }
    if (end < 0 || bd < 1.6) return; const p = astar(c0, end); if (!p) return; const raw = [x, z]; let k = 1; for (; k < p.length - 1 && !(roadCell[p[k]] >= 0 && !skip.includes(roads[roadCell[p[k]]])); k++) if (k % 3 === 0) raw.push((p[k] % NAV) * 2 + 1, ((p[k] / NAV) | 0) * 2 + 1);
    const j = nearestOnRoads((p[k] % NAV) * 2 + 1, ((p[k] / NAV) | 0) * 2 + 1, 6, skip); if (j) raw.push(roads[j[0]].pts[j[1] * 2], roads[j[0]].pts[j[1] * 2 + 1]); layRoad(raw, type, { free: true }, j ? { junction: j } : { free: true }); };
  for (const rd of gateRoads) { const p = rd.pts, n = p.length; joinRoad(p[0], p[1], [rd], rd.type); joinRoad(p[n - 2], p[n - 1], [rd], rd.type); }
  for (const g of GATES) if (!roads.some((r) => { for (let i = 0; i < r.pts.length; i += 2) if (Math.hypot(r.pts[i] - g.x, r.pts[i + 1] - g.z) < 3) return true; return false; })) { const e = 9, type = asphaltOK ? 2 : 1, rd = layRoad([g.x + g.nx * e, g.z + g.nz * e, g.x, g.z, g.x - g.nx * e, g.z - g.nz * e], type, { free: true }, { free: true }, { gate: g }); if (rd) for (const s of [1, -1]) joinRoad(g.x + g.nx * e * s, g.z + g.nz * e * s, [rd], type); }
  if (!geo) {      // one net on each side of a border, and through every gate asphalt
    for (const r of roads) if (asphaltOK && r.type === 1) for (let i = 0; i < r.pts.length; i += 2) if (lane(r.pts[i], r.pts[i + 1], 3, 3) === 0) { r.type = 2; r.hw = 2.25; break; }
    const touch = (A, Bq) => { for (const i of [0, A.pts.length - 2]) for (let k = 0; k < Bq.pts.length; k += 2) if (Math.hypot(A.pts[i] - Bq.pts[k], A.pts[i + 1] - Bq.pts[k + 1]) < 3.2) return true; return false; };
    for (const r of roads.slice()) { const p = r.pts; let gate = false; for (let i = 0; i < p.length; i += 2) if (lane(p[i], p[i + 1], 3, 3) === 0) gate = true; if (!gate) continue;      // (no gate leads into a field)
      for (const i of [0, p.length - 2]) if (!roads.some((q) => { if (q === r) return false; for (let k = 0; k < q.pts.length; k += 2) if (Math.hypot(q.pts[k] - p[i], q.pts[k + 1] - p[i + 1]) < 3.2) return true; return false; }) && !sites.some((q) => q.kind === 'foe' && Math.hypot(q.x - p[i], q.z - p[i + 1]) < q.r0)) joinRoad(p[i], p[i + 1], [r], 2); }
    for (let guard = 0; guard < 6; guard++) {
      const seen = new Set([0]), st = [0]; while (st.length) { const a = st.pop(); roads.forEach((r, b) => { if (!seen.has(b) && (touch(r, roads[a]) || touch(roads[a], r))) { seen.add(b); st.push(b); } }); }
      const rest = roads.filter((r, i) => !seen.has(i)); if (!rest.length) break; let best = null;
      for (const r of rest) for (const i of [0, r.pts.length - 2]) { const x = r.pts[i], z = r.pts[i + 1]; if (x < 4 || z < 4 || x > MAP - 4 || z > MAP - 4) continue; const j = nearestOnRoads(x, z, 200, rest); if (!j) continue; const q = roads[j[0]].pts, d = Math.hypot(q[j[1] * 2] - x, q[j[1] * 2 + 1] - z); if (!best || d < best[0]) best = [d, x, z, r]; }
      if (!best) break; const n0 = roads.length; joinRoad(best[1], best[2], rest, best[3].type); if (roads.length === n0) break;
    }
  }
  if (geo) for (const k in geo.fences) {                 // patrol roads on the home side of the fenced frontiers
    const pts = geo.offset(geo.fences[k], 4.4 * geo.sides[k]); let run = [];
    const flush = () => { if (run.length >= 12) { const ri = roads.length; addRoad(run, 1, { free: true }, { free: true }); if (roads.length > ri) { roads[ri].patrol = true; roads[ri].hw = 1.1; } } run = []; };
    for (let i = 0; i < pts.length; i += 2) { const x = pts[i], z = pts[i + 1]; if (x < 3 || z < 3 || x > MAP - 3 || z > MAP - 3 || coastDist(x, z) < 6 || geo.riverD(x, z) < 4) flush(); else run.push(x, z); }
    flush();
  }
  if (geo) {                                             // the last stretch to a farm, a yard or an outpost is a dirt track: asphalt only runs between places
    const lastJ = new Map(); for (const r of roads) for (const e of [r.a, r.b]) if (e && e.junction) { const [q, i] = e.junction; lastJ.set(q, Math.max(lastJ.get(q) || 0, i)); }
    for (let q = 0, n0 = roads.length; q < n0; q++) { const r = roads[q], s = r.b && r.b.site; if (r.type !== 2 || r.strip || r.street || r.plan || !s || !['house', 'pile', 'foe'].includes(s.kind)) continue;
      const n = r.pts.length >> 1, j = lastJ.get(q) || 0; if (n - j < 5) continue; if (!j) { r.type = 1; r.hw = 1.3; continue; }
      const cut = (a, b) => ({ pts: r.pts.slice(a * 2, b * 2), hs: new Float32Array(b - a) }); roads.push(Object.assign(cut(j, n), { type: 1, hw: 1.3, a: { junction: [q, j] }, b: r.b })); Object.assign(r, cut(0, j + 1), { b: { free: true } }); }
  }
  if (geo && !plans.length) cityStreets();
  for (const f of fields) {                              // the airstrip: old asphalt three lanes wide, only the centre line painted; a link from the gate
    const own = (raw, o) => { const ri = roads.length; addRoad(raw, 2, { free: true }, { free: true }); if (roads.length > ri) Object.assign(roads[ri], o); };
    for (const dz of [0, -2, 2]) own([f.x - 10.4, f.z + dz, f.x - 4, f.z + dz, f.x + 4, f.z + dz, f.x + 10.4, f.z + dz], { strip: true, hw: 2.25, dirK: dz ? 0.5 : 1 });
    if (f.gate) { const [gx, gz, ux, uz] = f.gate; own(ux ? [gx, gz, gx - ux * 2.5, gz, f.x + ux * 10.4, gz] : [gx, gz, gx, gz - uz * 4, gx, f.z + uz * 2], { strip: true, link: true, dirK: 0.5 }); }
  }
  mark('roads');

  // road influence on the coarse grid (valleys / passes follow the roads)
  const rInf = new Float32Array(CN2);
  const rI0 = geo ? 3 : 3.5, rI1 = geo ? 10 : 13;
  for (const rd of roads) { if (rd.patrol) continue; const p = rd.pts; for (let k = 0; k < p.length; k += 4) {
    const x = p[k], z = p[k + 1]; const i0 = Math.max(0, Math.floor((x - 13 - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((x + 13 - C0) / CS)), j0 = Math.max(0, Math.floor((z - 13 - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((z + 13 - C0) / CS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(C0 + i * CS - x, C0 + j * CS - z); const w = 1 - smoothstep(rI0, rI1, d); const c = j * CN + i; if (w > rInf[c]) rInf[c] = w; }
  } }

  // ---------------- coarse pass 2: compose relief
  const hC = new Float32Array(CN2), Mc = new Float32Array(CN2), sandC = new Float32Array(CN2), capC = new Float32Array(CN2), flatC = new Float32Array(CN2);
  // the sea bed of the country map falls away gently (turquoise shallows), except along the trade routes and in the ports
  const laneC = new Float32Array(geo ? CN2 : 0); if (geo) for (const p of lanePts.concat(seaPts, sites.filter((q) => q.port).map((q) => [q.x, q.z]))) for (let j = Math.max(0, Math.floor((p[1] - 34 - C0) / CS)); j <= Math.min(CN - 1, (p[1] + 34 - C0) / CS); j++) for (let i = Math.max(0, Math.floor((p[0] - 34 - C0) / CS)); i <= Math.min(CN - 1, (p[0] + 34 - C0) / CS); i++) { const w = 1 - smoothstep(16, 32, Math.hypot(C0 + i * CS - p[0], C0 + j * CS - p[1])); if (w > laneC[j * CN + i]) laneC[j * CN + i] = w; }
  const vC = geo ? new Float32Array(CN2) : null;          // (country map) the relief the land would have with no site on it
  for (let j = 0; j < CN; j++) {
    const z = C0 + j * CS;
    for (let i = 0; i < CN; i++) {
      const x = C0 + i * CS, c = j * CN + i, d = dCoast[c], o = outF[c];
      const sup = Math.max(sSup[c], 0.8 * rInf[c]); flatC[c] = sup;
      let M = 0, h = B.base + hills * B.low * fbm(x / B.lowWL, z / B.lowWL, 3, seed + 21);
      if (vC) { const mv = mN[c] + B.edge * o, MV = smoothstep(thr - B.mW, thr + B.mW, mv); vC[c] = geo.shape(x, z, h + hills * B.mAmp * Math.pow(MV, 1.25) * (0.4 + 0.6 * ridged(x / B.rWL, z / B.rWL, 4, seed + 23)) * (1 + 0.5 * o) * clamp(mv / 0.72, 0.6, 1.9), hills); }
      if (B.cover > 0) {
        const mr = mraw[c] - 1.5 * 0.8 * rInf[c] * (1 - sSup[c]);
        if (B.mesa) {
          M = smoothstep(thr, thr + B.mW, mr);
          h += hills * B.mAmp * (M * (0.9 + 0.1 * gnoise(x / 9, z / 9, seed + 22)) + 0.2 * smoothstep(thr - 0.24, thr, mr)) * (1 + 0.5 * o);
        } else {
          M = smoothstep(thr - B.mW, thr + B.mW, mr);
          const rel = ridged(x / B.rWL, z / B.rWL, 4, seed + 23);
          h += hills * B.mAmp * Math.pow(M, 1.25) * (0.4 + 0.6 * rel) * (1 + 0.5 * o) * (geo ? clamp(mr / 0.72, 0.6, 1.9) : 1);
        }
      }
      if (B.ridges) { const u = sea ? uOf(x, z) : x, v = sea ? vOf(x, z) : z; const rg = ridged(u / 36, v / 150, 2, seed + 24); h += hills * B.ridges * rg * rg * rg * (1 - 0.85 * sup); }
      if (B.inland) h += hills * B.inland * clamp((uOf(x, z) - 66) / 170, 0, 1.3);
      for (let k = 0; k < cones.length; k++) {
        const co = cones[k], dd = Math.hypot(x - co.x, z - co.z); if (dd > co.r) continue;
        const t = dd / co.r; let ch = co.h * Math.pow(1 - smoothstep(0, 1, t), 1.15);
        if (co.crater) ch -= co.h * 0.34 * (1 - smoothstep(0, 0.3, t));
        h += ch; M = Math.max(M, smoothstep(0.02, 0.4, ch / co.h));
      }
      if (B.scarp) { const wx = 14 * gnoise(x / 41, z / 41, seed + 63), sn = fbm((x + wx) / 84, (z - wx) / 84, 2, seed + 61) + 0.03 * gnoise(x / 8, z / 8, seed + 62); const k = (1 - 0.9 * sup); h += B.scarp * k * (smoothstep(0.02, 0.075, sn) + 0.7 * smoothstep(-0.36, -0.3, sn)) + 0.5 * B.scarp * fbm(x / 23, z / 23, 3, seed + 64) * k; }
      if (geo) h = geo.shape(x, z, h, hills);
      if (HILL) { const u = HILL(x, z)[0] * smoothstep(3, 22, d) * (geo ? smoothstep(8, 22, geo.riverD(x, z)) : 1); h += u; if (vC) vC[c] += u; }
      let sand = geo ? geo.sand(x, z) * (1 - smoothstep(0.05, 0.85, M)) : 0;      // (country map: sand stays sand under a site; the dunes themselves are levelled by the pad weight)
      if (B.duneField) sand = smoothstep(0.02, 0.3, fbm(x / 78 + 31, z / 78, 2, seed + 25)) * (1 - smoothstep(0.0, 0.25, M)) * (1 - sup);
      if (sea) {
        if (d < 0) { const deep = -5.4 * (1 - Math.exp(d / 15)); h = (geo ? lerp(-5.3 * (1 - Math.exp(-Math.pow(-d / 27, 1.35))), -5.4 * (1 - Math.exp(d / 8)), laneC[c]) : deep) + 0.35 * gnoise(x / 14, z / 14, seed + 26) * smoothstep(0, -8, d); if (h > -0.02) h = -0.02 + d * 0.01; M = 0; }
        else if (geo) { const lake = bodyC[c] >= 2, bw = geo.beachW(bodyC[c], z), beach = Math.min(1.35, 0.155 * d); h = lerp(beach, Math.max(h, 1.0), smoothstep(1.5, lake ? 8 : 12, d)); if (bw > 0) sand = Math.max(sand, (1 - smoothstep(bw * 0.45, bw, d)) * (1 - 0.8 * sup)); const av = advC[c]; if (av > 3) { h = lerp(h, lerp(Math.min(1.75, 0.085 * d), Math.max(h, 1.6), smoothstep(av * 0.8, av + 9, d)), smoothstep(3, 10, av)); sand = Math.max(sand, (1 - smoothstep(av, av + 5, d)) * smoothstep(3, 8, av)); } M *= lake ? smoothstep(2, 9, d) : smoothstep(3, 11, d); }
        else { const beach = Math.min(1.35, 0.155 * d); h = lerp(beach, Math.max(h, 1.0), smoothstep(1.5, 14, d)); if (B.dune[2] > 0) sand = Math.max(sand, (1 - smoothstep(B.dune[2] * 0.45, B.dune[2], d)) * (1 - 0.8 * sup)); M *= smoothstep(4, 20, d); }
      }
      hC[c] = h; Mc[c] = M; sandC[c] = sand;
      capC[c] = (B.er[2] + M * B.er[3] + (geo ? 0.35 * clamp(h - 2.6, 0, 5) : 0)) * (1 - 0.9 * sSup[c]);
    }
  }
  mark('compose');

  // ---------------- erosion
  const hPre = Float32Array.from(hC);
  const flow = erode(hC, CN, B.er[0], B.er[1], capC, true, seed + 81);
  { // soften the incised V's a little
    const t = Float32Array.from(hC);
    for (let j = 1; j < CN - 1; j++) for (let i = 1; i < CN - 1; i++) { const c = j * CN + i; if (t[c] <= 0) continue; hC[c] = t[c] * 0.6 + (t[c - 1] + t[c + 1] + t[c - CN] + t[c + CN]) * 0.1; }
  }
  mark('erosion');

  // a planned city stands on gently sloping ground: the land inside it is drawn towards the plane that fits it best
  if (geo) for (const s of sites) if (s.plan) {
    const R0 = s.r0, R1 = R0 + 26, i0 = Math.max(0, Math.floor((s.x - R1 - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + R1 - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - R1 - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + R1 - C0) / CS));
    const all = []; let n = 0, sh = 0, sx = 0, sz = 0, xx = 0, zz = 0, xh = 0, zh = 0; const each = (R, f) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * CN + i, x = C0 + i * CS - s.x, z = C0 + j * CS - s.z, d = Math.hypot(x, z); if (d < R && dCoast[c] > 1 && hC[c] > 0) f(c, x, z, d); } };
    each(R0, (c, x, z) => { n++; sh += hC[c]; sx += x; sz += z; all.push(hC[c]); }); if (n < 9) continue; all.sort((a, b) => a - b); const mh = sh / n, up = Math.max(0, all[n * 0.72 | 0] - mh),      // (a town on a ridge stays on the ridge)
      mx = sx / n, mz = sz / n;
    each(R0, (c, x, z) => { xx += (x - mx) ** 2; zz += (z - mz) ** 2; xh += (x - mx) * (hC[c] - mh); zh += (z - mz) * (hC[c] - mh); });
    let gx = xh / (xx || 1), gz = zh / (zz || 1); const g = Math.hypot(gx, gz), k = g > 0.06 ? 0.06 / g : 1; gx *= k; gz *= k;
    each(R1, (c, x, z, d) => { const t = Math.max(1.05, mh + up + gx * (x - mx) + gz * (z - mz)), w = (1 - smoothstep(R0 - 4, R1, d)) * smoothstep(2, 12, dCoast[c]); hC[c] = lerp(hC[c], lerp(t, hC[c], 0.12), w); });
  }
  if (HILL) {      // the hills, and the water that runs between them (the wadis are drawn along `flow`)
    for (let c = 0; c < CN2; c++) { if (hC[c] <= 0.2) continue; const q = HILL(C0 + (c % CN) * CS, C0 + ((c / CN) | 0) * CS), k = hillK[c] * (1 - 0.94 * rInf[c]); hC[c] += q[1] * k; if (vC) vC[c] += q[1]; Mc[c] = Math.max(Mc[c], q[2] * k); }
    Object.assign(flow, erode(Float32Array.from(hC), CN, 1, 0, capC, true, seed + 81));
  }
  // ---------------- pad heights (unify overlapping pads), blend on coarse
  const padClip = geo ? (s, dc) => s.kind === 'player' || s.kind === 'base' || s.kind === 'foe' || s.kind === 'house' || s.kind === 'area' || s.kind === 'field' || s.kind === 'gate' ? smoothstep(0.2, 1.6, dc) : smoothstep(1.5, 6.5, dc) : null;
  for (const s of sites) {
    const rr = s.kind === 'area' ? 0.5 : s.hx ? 0.5 : geo ? s.p0 * 0.8 + 1 : Math.max(5, s.r0 * 0.8), bx = rr + pext(s); let sum = 0, n = 0;
    const i0 = Math.max(0, Math.floor((s.x - bx - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + bx - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - bx - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + bx - C0) / CS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (pdist(s, C0 + i * CS, C0 + j * CS) <= rr) { sum += hC[j * CN + i]; n++; }
    s.h = Math.max(n ? sum / n : B.base, 1.05); if (s.port) s.h = 1.3;      // (a quay lies just above the water)
  }
  // (overlapping pads share one level; a rectangle or a house takes the level of the bigger pad it touches)
  const sgap = (A, Bs) => A.hx ? sdist(A, Bs.x, Bs.z) - sext(Bs) : Bs.hx ? sdist(Bs, A.x, A.z) : Math.hypot(A.x - Bs.x, A.z - Bs.z);
  const sWt = (s) => s.kind === 'house' || s.kind === 'gate' ? 0.4 : s.hx ? 6 : Math.max(s.r0, s.p0);
  if (geo) {
    // (country map) every site is a terrace at the height of the land it stands on. Level cores that touch share one height; between
    // the others the difference may not ask for more than an easy slope over the gap, so every terrace stays connected on all sides.
    const N = sites.length, par = sites.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, links = [];
    const gap = (A, Bs) => Math.hypot(Math.max(Math.abs(A.x - Bs.x) - A.px - Bs.px, 0), Math.max(Math.abs(A.z - Bs.z) - A.pz - Bs.pz, 0)) - A.p0 - Bs.p0;
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) { const g = gap(sites[a], sites[b]); if (g < 0.2) par[find(a)] = find(b); else if (g < 30) links.push([a, b, 0.1 + g * 0.42]); }
    const sh = new Float64Array(N), sw = new Float64Array(N);
    sites.forEach((q, i) => { const r = find(i), w = q.port ? 50 : q.kind === 'player' || q.kind === 'base' ? 40 : q.kind === 'area' ? 60 : q.kind === 'field' ? 20 : q.kind === 'gate' ? 0.2 : q.kind === 'house' ? 1 : 3; sh[r] += q.h * w; sw[r] += w; });
    for (let i = 0; i < N; i++) if (sw[i] > 0) sh[i] /= sw[i];
    for (let it = 0; it < 80; it++) { let mx = 0; for (const [a, b, lim] of links) { const i = find(a), j = find(b), d = sh[i] - sh[j], o = Math.abs(d) - lim; if (o <= 1e-3) continue; if (o > mx) mx = o; const s = d > 0 ? 1 : -1, wi = sw[j] / (sw[i] + sw[j]); sh[i] -= s * o * wi; sh[j] += s * o * (1 - wi); } if (mx < 0.01) break; }
    sites.forEach((q, i) => { const r = find(i); q.dh = Math.max(1.05, sh[r]) - q.h; q.h = Math.max(1.05, sh[r]); q.group = r; });
  } else for (let pass = 0; pass < 4; pass++) for (let a = 0; a < sites.length; a++) for (let b = a + 1; b < sites.length; b++) {
    const A = sites[a], Bs = sites[b]; if (sgap(A, Bs) < Math.max(A.r0, A.p0) + Math.max(Bs.r0, Bs.p0) + 2.5 && Math.abs(A.h - Bs.h) > 1e-4) { const m = (A.h * sWt(A) + Bs.h * sWt(Bs)) / (sWt(A) + sWt(Bs)); A.h = Bs.h = m; }
  }
  for (const s of sites) {
    const rr = s.p1 + pext(s); const i0 = Math.max(0, Math.floor((s.x - rr - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + rr - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - rr - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + rr - C0) / CS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = pdist(s, C0 + i * CS, C0 + j * CS), c = j * CN + i; let w = 1 - smoothstep(s.p0, s.p1, d); if (padClip) w *= padClip(s, dCoast[c]); if (w <= 0) continue; const ww = w / (1.00001 - w); padSumW[c] += ww; padSumH[c] += ww * s.h; if (w > sPad[c]) sPad[c] = w; }
  }
  if (!geo) for (let c = 0; c < CN2; c++) if (sPad[c] > 0 && hC[c] > 0) hC[c] = lerp(hC[c], padSumH[c] / padSumW[c], sPad[c]);

  // (country map) the sites are cut into the land and banked up on it: round a level core the natural ground is kept wherever it lies
  // between the slopes that climb and fall away from the core, so a terrace shows only where hill and core really differ.
  // (the heights of neighbouring cores never ask for more than these slopes, see the links above)
  if (geo) {
    // first the land itself leans towards the heights its sites were given (smooth offsets), then the terraces are cut
    const ow = new Float32Array(CN2), oh = new Float32Array(CN2), OR = 24;
    for (const s of sites) {
      if (s.kind === 'gate') continue; const rr = s.p0 + OR + pext(s), i0 = Math.max(0, Math.floor((s.x - rr - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + rr - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - rr - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + rr - C0) / CS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = pdist(s, C0 + i * CS, C0 + j * CS) - s.p0; if (d > OR) continue; const q = Math.max(0, d), f = 1 - q / OR, w = f * f / (1 + q * q * 0.16), c = j * CN + i; ow[c] += w; oh[c] += w * s.dh; }
    }
    for (let c = 0; c < CN2; c++) if (ow[c] > 0 && hC[c] > 0) hC[c] = Math.max(Math.min(hC[c], 0.7), hC[c] + oh[c] / (ow[c] + 0.03) * smoothstep(1, 8, dCoast[c]));
    const up = new Float32Array(CN2).fill(1e9), lo = new Float32Array(CN2).fill(-1e9), nh = new Float32Array(CN2), RR = 26;
    for (let si = 0; si < sites.length; si++) {
      const s = sites[si], rr = s.p0 + RR + pext(s), i0 = Math.max(0, Math.floor((s.x - rr - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + rr - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - rr - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + rr - C0) / CS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = C0 + i * CS, z = C0 + j * CS, d = Math.max(0, pdist(s, x, z) - s.p0 - 0.2 - 0.6 * (0.5 + 0.5 * gnoise(x / 6.5 + si * 3.1, z / 6.5, seed + 762))); if (d > RR) continue;
        const c = j * CN + i, k = (0.36 + 0.08 * gnoise(x / 11, z / 11, seed + 761)) * d * (1 + 0.03 * d); if (s.h + k < up[c]) up[c] = s.h + k; if (s.h - k > lo[c]) lo[c] = s.h - k;
      }
    }
    for (let c = 0; c < CN2; c++) { let h = hC[c]; nh[c] = h; if (h <= 0 || up[c] > 1e8) continue; const m = up[c] < lo[c] ? (up[c] + lo[c]) / 2 : clamp(h, lo[c], up[c]); nh[c] = lerp(h, m, smoothstep(0.2, 2.2, dCoast[c])); }
    for (let j = 1; j < CN - 1; j++) for (let i = 1; i < CN - 1; i++) {      // round off the cut edges
      const c = j * CN + i; if (hC[c] <= 0 || up[c] > 1e8) continue;
      hC[c] = up[c] - lo[c] < 0.05 ? nh[c] : nh[c] * 0.4 + (nh[c - 1] + nh[c + 1] + nh[c - CN] + nh[c + CN]) * 0.1 + (nh[c - CN - 1] + nh[c - CN + 1] + nh[c + CN - 1] + nh[c + CN + 1]) * 0.05;
    }
  }

  // (country map) most of the land has to be level for building, so its relief lives on in the light and in what grows:
  // fakeC is a second, shading-only height field in which the hills that the sites levelled still roll, compressed to gentle
  // swells. The normal map, the plant cover and the stoniness follow it; heights, navigation, shadows and everything that
  // stands on the ground use the true, level field.
  const fakeC = geo ? new Float32Array(CN2) : null;
  if (geo) {
    const A = 2.2, g = 0.25;
    for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
      const c = j * CN + i, sp = sSup[c]; if (sp < 0.004 || hC[c] < 0.25) continue;
      const x = C0 + i * CS, z = C0 + j * CS, e = vC[c] - hC[c], env = clamp(0.55 + 0.12 * Math.max(e, 0), 0.55, 1.15);
      const f = A * Math.tanh(e * g / A) + 1.25 * env * (ridged(x / 17, z / 17, 3, seed + 771) - 0.55) + 1.5 * fbm(x / 30, z / 30, 3, seed + 773) + 0.2 * fbm(x / 7, z / 7, 2, seed + 772);
      fakeC[c] = sp * f * smoothstep(2.5, 9, dCoast[c]);
    }
  }

  // ---------------- road profiles
  const hAtC = (x, z) => bilin(hC, CN, (x - C0) / CS, (z - C0) / CS);
  for (const rd of roads) {
    const p = rd.pts, n = p.length >> 1, hs = rd.hs;
    for (let i = 0; i < n; i++) hs[i] = Math.max(0.5, hAtC(p[i * 2], p[i * 2 + 1]));
    const endH = (e) => e.site ? e.site.h : e.junction ? roads[e.junction[0]].hs[e.junction[1]] : NaN;
    const ha = endH(rd.a), hb = endH(rd.b);
    const tmp = new Float32Array(n);
    for (let pass = 0; pass < 3; pass++) {
      if (!isNaN(ha)) hs[0] = ha; if (!isNaN(hb)) hs[n - 1] = hb;
      for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -5; k <= 5; k++) { const q = i + k; if (q < 0 || q >= n) continue; s += hs[q]; w++; } tmp[i] = s / w; }
      hs.set(tmp);
    }
    if (!isNaN(ha)) { for (let i = 0; i < Math.min(n, 9); i++) hs[i] = lerp(ha, hs[i], smoothstep(0, 8, i)); }
    if (!isNaN(hb)) { for (let i = 0; i < Math.min(n, 9); i++) hs[n - 1 - i] = lerp(hb, hs[n - 1 - i], smoothstep(0, 8, i)); }
    const g = geo ? 0.27 : 0.19;
    for (let i = 1; i < n; i++) hs[i] = clamp(hs[i], hs[i - 1] - g, hs[i - 1] + g);
    if (!isNaN(hb)) hs[n - 1] = hb;
    for (let i = n - 2; i >= 0; i--) hs[i] = clamp(hs[i], hs[i + 1] - g, hs[i + 1] + g);
  }
  mark('pads+profiles');

  // ---------------- upsample to the 0.5 u grid (cubic B-spline, separable)
  const H = new Float32Array(HN * HN);
  upsampleCubic(hC, H);
  mark('upsample');

  // coarse slope (for terraces / strata / decor)
  const slopeC = new Float32Array(CN2);
  for (let j = 1; j < CN - 1; j++) for (let i = 1; i < CN - 1; i++) { const c = j * CN + i; slopeC[c] = Math.hypot(hC[c + 1] - hC[c - 1], hC[c + CN] - hC[c - CN]) / (2 * CS); }

  // ---------------- rasterise roads into the detail window (distance, profile height, type, direction)
  const WN2 = WN * WN;
  const rDist = new Float32Array(WN2).fill(99), rAccH = new Float32Array(WN2), rAccW = new Float32Array(WN2), rType = new Uint8Array(WN2), rHw = new Float32Array(WN2);
  const rDx = new Float32Array(WN2), rDz = new Float32Array(WN2);
  rasterRoads(roads, rDist, rAccH, rAccW, rType, rHw, rDx, rDz);
  mark('roadRaster');

  // ---------------- wadis: smoothed polylines along the drainage tree (heads -> junctions)
  const wad = new Float32Array(WN2);
  {
    const A0 = B.wadi[0], area = flow.area, rcv = flow.rcv;
    const isCh = (c) => area[c] >= A0 && hC[c] > 0.3 && rcv[c] !== c && hC[rcv[c]] < hC[c] - 2e-4 && flatC[c] < 0.92;
    const don = new Uint8Array(CN2), seen = new Uint8Array(CN2);
    const lo = 60 / CS, hi = CN - lo;
    for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) { const c = j * CN + i; if (isCh(c)) don[rcv[c]] = 1; }
    const px = (c) => C0 + (c % CN) * CS + (hash2f(c, 71, seed) - 0.5) * 1.7, pz = (c) => C0 + ((c / CN) | 0) * CS + (hash2f(c, 72, seed) - 0.5) * 1.7;
    const raster = (pts) => { // pts [x,z,a,...]
      for (let k = 0; k + 5 < pts.length; k += 3) {
        const ax = pts[k], az = pts[k + 1], bx = pts[k + 3], bz = pts[k + 4], am = (pts[k + 2] + pts[k + 5]) * 0.5;
        const lg = Math.log2(Math.max(1, am / A0)), hw = Math.min(3.6, 1.05 + 0.5 * lg), str = Math.min(1, 0.42 + 0.17 * lg);
        const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-6, rs = hw + 0.5;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - rs - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((Math.max(ax, bx) + rs - WX0) / HS));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - rs - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((Math.max(az, bz) + rs - WX0) / HS));
        for (let jj = j0; jj <= j1; jj++) { const z = WX0 + jj * HS; for (let ii = i0; ii <= i1; ii++) {
          const x = WX0 + ii * HS; let t = ((x - ax) * ex + (z - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - (ax + ex * t), z - (az + ez * t)); if (d > hw) continue;
          const v = str * (1 - smoothstep(hw * 0.22, hw, d)); const q = jj * WN + ii; if (v > wad[q]) wad[q] = v;
        } }
      }
    };
    for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) {
      const c0 = j * CN + i; if (don[c0] || !isCh(c0)) continue;          // channel heads only
      let pts = [], c = c0, guard = 0;
      while (guard++ < 900) {
        pts.push(px(c), pz(c), area[c]);
        if (seen[c]) break; seen[c] = 1;
        if (!isCh(c)) break;
        c = rcv[c];
      }
      if (pts.length < 9) continue;
      pts[2] = A0 * 0.5;                                                    // heads taper in
      for (let it = 0; it < 2; it++) { const o = [pts[0], pts[1], pts[2]]; for (let k = 0; k + 5 < pts.length; k += 3) for (const t of [0.25, 0.75]) o.push(pts[k] + (pts[k + 3] - pts[k]) * t, pts[k + 1] + (pts[k + 4] - pts[k + 1]) * t, pts[k + 2] + (pts[k + 5] - pts[k + 2]) * t); o.push(pts[pts.length - 3], pts[pts.length - 2], pts[pts.length - 1]); pts = o; }
      raster(pts);
    }
  }
  mark('wadis');

  for (const f of fields) for (let j = Math.max(0, Math.floor((f.z - f.hz - 4 - WX0) / HS)); j <= Math.min(WN - 1, Math.ceil((f.z + f.hz + 4 - WX0) / HS)); j++) for (let i = Math.max(0, Math.floor((f.x - f.hx - 4 - WX0) / HS)); i <= Math.min(WN - 1, Math.ceil((f.x + f.hx + 4 - WX0) / HS)); i++) wad[j * WN + i] *= smoothstep(1, 4, sdist(f.site, WX0 + i * HS, WX0 + j * HS));

  // ---------------- fine detail inside the window
  const padW = new Float32Array(WN2);                   // exact pad weight (max over sites)
  const padT = new Float32Array(WN2);                   // weighted target height
  { const sw = new Float32Array(WN2);
    for (const s of sites) {
      const rr = s.p1 + pext(s); const i0 = Math.max(0, Math.floor((s.x - rr - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((s.x + rr - WX0) / HS)), j0 = Math.max(0, Math.floor((s.z - rr - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((s.z + rr - WX0) / HS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = WX0 + i * HS, pz = WX0 + j * HS, d = pdist(s, px, pz); let w = 1 - smoothstep(s.p0, s.p1, d); if (w <= 0) continue; if (padClip) { w *= padClip(s, bilin(dCoast, CN, (px - C0) / CS, (pz - C0) / CS)); if (w <= 0) continue; } const c = j * WN + i, ww = w / (1.00001 - w); sw[c] += ww; padT[c] += ww * s.h; if (w > padW[c]) padW[c] = w; }
    }
    for (let c = 0; c < WN2; c++) if (sw[c] > 0) padT[c] /= sw[c];
  }
  // what the ground shader shows as worn earth (road texture alpha). Elsewhere it is the pad weight itself; on the country map
  // the level ground is most of the land, so only the yards really in use are worn: headquarters, bases, enemy positions, stores.
  let padLook;
  {
    padLook = new Float32Array(WN2);
    for (const s of sites) {
      let a, b, k = 1;
      if (s.kind === 'player') { a = 10; b = 18; } else if (s.kind === 'base') { a = 7; b = 15; k = 0.9; }
      else if (s.kind === 'foe') { a = s.r0 - 4; b = s.r1 - 1.5; k = 0.62; } else if (s.kind === 'pile') { a = 4.2; b = 7.5; k = 0.85; }
      else if (s.kind === 'edge' || s.kind === 'feat') { a = s.r0; b = s.r1; }
      else if (s.key === 'air') continue; else if (s.kind === 'area') {      // the whole ground of a base is a gravel yard
        const e = 46, i0 = Math.max(0, Math.floor((s.x - e - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((s.x + e - WX0) / HS)), j0 = Math.max(0, Math.floor((s.z - e - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((s.z + e - WX0) / HS));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * WN + i, w = 1 - smoothstep(8.5, 10.5, pdist(s, WX0 + i * HS, WX0 + j * HS)); if (w > padLook[c]) padLook[c] = w; }
      } else continue;
      if (s.kind === 'area') continue;
      const i0 = Math.max(0, Math.floor((s.x - b - WX0) / HS)), i1 = Math.min(WN - 1, Math.ceil((s.x + b - WX0) / HS)), j0 = Math.max(0, Math.floor((s.z - b - WX0) / HS)), j1 = Math.min(WN - 1, Math.ceil((s.z + b - WX0) / HS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * WN + i, w = k * (1 - smoothstep(a, b, Math.hypot(WX0 + i * HS - s.x, WX0 + j * HS - s.z))); if (w > padLook[c]) padLook[c] = w; }
    }
  }
  const sFine = seed + 3000;
  const windAng = 0.6 + R(5) * 1.2, dwx = Math.cos(windAng), dwz = Math.sin(windAng);
  let terrC = null; if (geo) { terrC = new Float32Array(CN2); for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) terrC[j * CN + i] = geo.terrace(C0 + i * CS, C0 + j * CS); }
  detailPass({ H, Mc, padW, padT, rDist, rHw, rAccH, rAccW, sandC, slopeC, wad, dCoast, B, hills, sFine, dwx, dwz, hasSea: !!sea, terrC, relief: geo ? (x, z) => { const q = 1 - 0.85 * bilin(sSup, CN, (x - C0) / CS, (z - C0) / CS), i = Math.floor((x - C0) / CS) * CS + C0, j = Math.floor((z - C0) / CS) * CS + C0, a = (x - i) / CS, b = (z - j) / CS; return q * (geo.elev(x, z, hills) - lerp(lerp(geo.elev(i, j, hills), geo.elev(i + CS, j, hills), a), lerp(geo.elev(i, j + CS, hills), geo.elev(i + CS, j + CS, hills), a), b)); } : null });
  const riverD = geo ? carveRiver(H, geo.river, rDist, rHw) : null;
  for (const k in FENCE) gradeFence(H, FENCE[k], rDist, rHw, padW);
  if (geo) for (const b of geo.beaches) for (const q of b.rocks) rockBank(H, q);
  mark('detail');

  function heightAt(x, z) {
    let fx = (x + EXT) / HS, fz = (z + EXT) / HS;
    if (fx < 0) fx = 0; else if (fx > HN - 1.001) fx = HN - 1.001;
    if (fz < 0) fz = 0; else if (fz > HN - 1.001) fz = HN - 1.001;
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * HN + ix;
    const a = H[i], b = H[i + 1], c = H[i + HN], d = H[i + HN + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }

  // ---------------- theatre features: small height edits (craters, canal, quay, portals)
  const G = { AIR, MAP, NAV, BR, GATES, FENCE, FSIDE, wall, lane, cities, nearSites: siteGrid(sites, 14), mission, biome, B, seed, hills, sea, seaSide, sites, roads, H, heightAt, rDist, rHw, rType, padW, wad, Mc, sandC, homeZones, zoneDepth: (x, z) => zoneDepth(x, z), onBeach: (x, z) => onBeach(x, z), CORE: 9.5, coastDist: sea ? coastDist : null, windAng, fields, houses };
  const F = planFeatures(G);
  if (geo) { G.geo = geo; F.cd = riverD; for (let c = 0; c < NN; c++) if (foreignN[c]) F.noWalk[c] = 1; }   // Jordan and Egypt: scenery only
  mark('featPlan');

  // ---------------- nav masks
  const land = new Uint8Array(NN), seaN = new Uint8Array(NN), slopeN = new Float32Array(NN), hN = new Float32Array(NN);
  const SC = CELL / HS, E0 = EXT / HS;                  // height nodes per cell, first node of the map
  const protect = new Uint8Array(NN);                   // 1 road corridor, 2 pad
  for (let cz = 0; cz < NAV; cz++) for (let cx = 0; cx < NAV; cx++) {
    const b = (cz * SC + E0) * HN + cx * SC + E0; let mn = 1e9, mx = -1e9, gx = 0, gz = 0;
    for (let r = 0; r <= SC; r++) { const o = b + r * HN; for (let q = 0; q <= SC; q++) { const v = H[o + q]; if (v < mn) mn = v; if (v > mx) mx = v; } gx += H[o + SC] - H[o]; gz += H[b + SC * HN + r] - H[b + r]; }
    const sl = Math.hypot(gx, gz) / (CELL * (SC + 1)), c = cz * NAV + cx;
    slopeN[c] = sl; hN[c] = H[b + SC / 2 * HN + SC / 2];
    land[c] = (sl < 0.56 && mx - mn < 1.55 && mn > 0.1 && !F.noWalk[c]) ? 1 : 0;
    seaN[c] = mx < -0.8 ? 1 : 0;
    const wi = (cz * SC + SC / 2 + FMARG / HS) * WN + cx * SC + SC / 2 + FMARG / HS;
    if (rDist[wi] < rHw[wi] + 1.7) { protect[c] = 1; if (mn > 0.1) land[c] = 1; }
    if (padW[wi] > 0.999) { protect[c] = 2; if (mn > 0.1) land[c] = 1; } else if (padW[wi] > 0.35 && !protect[c]) protect[c] = 3;
    if (foreignN[c]) land[c] = 0;
  }
  if (geo) for (const s of sites) {                     // (country map) the whole ground of a base, town or position stays free of thickets, not only its level core
    if (s.hx || s.kind === 'house' || s.kind === 'gate' || s.kind === 'feat') continue;
    for (let cz = Math.max(0, (s.z - s.r0) / 2 | 0); cz <= Math.min(NAV - 1, (s.z + s.r0) / 2 | 0); cz++) for (let cx = Math.max(0, (s.x - s.r0) / 2 | 0); cx <= Math.min(NAV - 1, (s.x + s.r0) / 2 | 0); cx++) { const c = cz * NAV + cx; if (!protect[c] && Math.hypot(cx * 2 + 1 - s.x, cz * 2 + 1 - s.z) < s.r0) protect[c] = 3; }
  }
  if (BR) for (let c = 0; c < NN; c++) { const x = (c % NAV) * 2 + 1, z = ((c / NAV) | 0) * 2 + 1; if (wall(x, z) < 4.2 || lane(x, z, 8, 12) === 0) { if (!protect[c]) protect[c] = 3; if (lane(x, z, 5, 8) === 0 && hN[c] > 0.3) { protect[c] = 1; land[c] = 1; } } }      // nothing solid grows at the fence or in front of a gate
  { // despeckle
    const t = Uint8Array.from(land);
    for (let cz = 1; cz < NAV - 1; cz++) for (let cx = 1; cx < NAV - 1; cx++) { const c = cz * NAV + cx; let n = 0; for (let k = 0; k < 8; k++) n += t[c + DZ8[k] * NAV + DX8[k]]; if (!t[c] && n === 8 && slopeN[c] < 0.72 && hN[c] > 0.2 && !foreignN[c]) land[c] = 1; else if (t[c] && n <= 1 && !protect[c]) land[c] = 0; }
  }
  const terrainLand = Uint8Array.from(land);
  const flood = (mask, start, out) => { const st = [start]; out[start] = 1; while (st.length) { const c = st.pop(), cx = c % NAV, cz = (c / NAV) | 0; if (cx > 0 && mask[c - 1] && !out[c - 1]) { out[c - 1] = 1; st.push(c - 1); } if (cx < NAV - 1 && mask[c + 1] && !out[c + 1]) { out[c + 1] = 1; st.push(c + 1); } if (cz > 0 && mask[c - NAV] && !out[c - NAV]) { out[c - NAV] = 1; st.push(c - NAV); } if (cz < NAV - 1 && mask[c + NAV] && !out[c + NAV]) { out[c + NAV] = 1; st.push(c + NAV); } } };
  const pcell = cellOfXZ(sites[0].x, sites[0].z); land[pcell] = 1;
  mark('nav');

  const foreignAt = (x, z) => geo ? geo.country(x, z) : 0, CORE = 9.5, beltField = (x, z) => gnoise(x / 26, z / 26, seed + 7710) > 0.06;      // the belt is fields here, groves and gardens there
  const onBeach = (x, z) => { if (!geo || !geo.beaches.length) return false; const d = coastDist(x, z); return geo.adv > 3 && d < geo.adv + 3; };

  // ---------------- zone fields (coarse): vegetation, forest, farm
  const vegC = new Float32Array(CN2), forC = new Float32Array(CN2), farmC = new Float32Array(CN2), townC = new Float32Array(CN2);
  const hashTab = makeHashTab(seed);
  const farmAng = (R(9) - 0.5) * 0.9 + (seaSide ? 0 : 0.3);
  const parcel = { ox: MAP / 2, oz: MAP / 2, cos: Math.cos(farmAng), sin: Math.sin(farmAng), rowH: geo ? 10 + R(10) * 3 : 17 + R(10) * 5, wMin: geo ? 7 : 13, wMax: geo ? 17 : 30, salt: (seed >>> 3) & 63, tab: hashTab };
  // townC: settlement weight for the ground look (worn earth); townF: where no field is ploughed. On the country map the look
  // weight is small (a square in the middle of a town, the yard of a base): the land between the houses stays natural ground.
  const townF = new Float32Array(CN2);
  for (const s of sites) if (s.kind === 'town' || s.kind === 'vill' || s.kind === 'player' || s.kind === 'base') {
    const mil = s.kind === 'player' || s.kind === 'base', rr = geo ? (mil ? 26 : s.r0 + 5) : s.r0 + 8; const i0 = Math.max(0, Math.floor((s.x - rr - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((s.x + rr - C0) / CS)), j0 = Math.max(0, Math.floor((s.z - rr - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((s.z + rr - C0) / CS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(C0 + i * CS - s.x, C0 + j * CS - s.z), c = j * CN + i;
      const w = (1 - smoothstep(geo ? (mil ? 12 : s.r0 - 4) : s.r0 - 3, rr, d)) * (mil ? 0.55 : 1); if (w > townF[c]) townF[c] = w;
      if (geo) { const wl = mil ? 0.5 * (1 - smoothstep(8, 19, d)) : 0.5 * (1 - smoothstep(2.5, 7.5, d)); if (wl > townC[c]) townC[c] = wl; } else if (!s.plan && !mil && w > townC[c]) townC[c] = w;
    }
  }
  const areas = yardAreas(mission), inYard = (x, z, m) => { for (const a of areas) if (Math.abs(x - a[1]) < a[3] / 2 + m && Math.abs(z - a[2]) < a[3] / 2 + m) return true; return false; };
  if (geo && mission.areas) for (let c = 0; c < CN2; c++) if (inYard(C0 + (c % CN) * CS, C0 + ((c / CN) | 0) * CS, 5) || AIR && AIR.on(C0 + (c % CN) * CS, C0 + ((c / CN) | 0) * CS, 3)) townF[c] = 1;      // (no fields inside a base)
  if (homeZones.length) for (let c = 0; c < CN2; c++) { const d = zoneDepth(C0 + (c % CN) * CS, C0 + ((c / CN) | 0) * CS); if (d > CORE - 1) townF[c] = 1; }
  if (geo) for (const h of houses) { const i0 = Math.max(0, Math.floor((h[0] - 7 - C0) / CS)), i1 = Math.min(CN - 1, Math.ceil((h[0] + 7 - C0) / CS)), j0 = Math.max(0, Math.floor((h[1] - 7 - C0) / CS)), j1 = Math.min(CN - 1, Math.ceil((h[1] + 7 - C0) / CS)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const w = 1 - smoothstep(4.5, 7, Math.hypot(C0 + i * CS - h[0], C0 + j * CS - h[1])), c = j * CN + i; if (w > townF[c]) townF[c] = w; } }
  const civSites = sites.filter((s) => s.kind === 'town' || s.kind === 'vill' || s.kind === 'player');
  for (let j = 0; j < CN; j++) {
    const z = C0 + j * CS;
    for (let i = 0; i < CN; i++) {
      const x = C0 + i * CS, c = j * CN + i, M = Mc[c], sl = slopeC[c];
      if (hC[c] <= 0) { vegC[c] = 0; continue; }
      let v = (geo ? geo.veg(x, z) : B.veg) + 0.3 * fbm(x / 44, z / 44, 2, seed + 41) * (geo ? 0.6 : 1) - 0.6 * sandC[c] - 0.35 * M;
      const fl = flow.area[c]; if (fl > B.wadi[0] * 0.5) v += 0.22;
      if (F.cd && x > -40 && x < MAP + 40 && z > -40 && z < MAP + 40) v += 0.8 * (1 - smoothstep(3, 13, F.cd[Math.round((z + FMARG) / HS) * WN + Math.round((x + FMARG) / HS)]));
      if (fakeC) v -= 0.2 * clamp(fakeC[c] / 1.1, -1, 1);
      if (geo) v += 0.2 * (1 - geo.arid(x, z)) * (1 - geo.biome4(x, z)[1]) * (HILL ? 1 - smoothstep(0.4, 2.5, HILL(x, z)[0] + HILL(x, z)[1]) : 1);      // the coastal plain and the valleys are the green country
      if (HILL) { const q = HILL(x, z); v += (0.16 - 0.34 * smoothstep(0.5, 6, q[1])) * hillK[c] * smoothstep(0.5, 2, q[1] + q[0]) * (geo ? 1 - geo.arid(x, z) : B.veg); }      // green valley floors, pale crests
      vegC[c] = clamp(v, 0, 1);
      const f = fbm(x / 27, z / 27, 3, seed + 42) + 0.25 * gnoise(x / 9, z / 9, seed + 43);
      forC[c] = geo ? f + geo.forest(x, z) : f;
      if (B.farm > 0 && M < 0.05 && sl < 0.16 && sandC[c] < 0.2) {
        let near = 0; for (const s of civSites) { const d = Math.hypot(x - s.x, z - s.z); near = Math.max(near, 1 - smoothstep(30, 95, d)); }
        const fm = (geo ? geo.farm(x, z, dCoast[c]) : B.farm * (0.35 + 0.65 * near)) + 0.3 * fbm(x / 60, z / 60, 2, seed + 44) * (geo ? 0.5 : 1) - 0.25;
        farmC[c] = clamp(fm * 2.2, 0, 1) * (geo ? 1 - smoothstep(0.45, 0.9, townF[c]) : 1 - smoothstep(0.3, 0.7, sPad[c])) * (geo ? smoothstep(4, 10, dCoast[c]) * (1 - smoothstep(2, 6, advC[c]) * (1 - smoothstep(advC[c] + 2, advC[c] + 8, dCoast[c]))) : sea ? smoothstep(10, 22, dCoast[c]) : 1);
        if (homeZones.length && !(geo && geo.arid(x, z) > 0.6) && dCoast[c] > 9 && slopeC[c] < 0.16 && !inYard(x, z, 5) && foreignAt(x, z) === 0) { const d = zoneDepth(x, z); if (d > -9 && d < CORE - 1 && beltField(x, z)) farmC[c] = Math.max(farmC[c], smoothstep(-9, -5, d) * (1 - smoothstep(CORE - 3, CORE - 0.5, d))); }
      }
    }
  }
  for (const f of fields) for (let j = Math.max(0, Math.floor((f.z - f.hz - 8 - C0) / CS)); j <= Math.min(CN - 1, Math.ceil((f.z + f.hz + 8 - C0) / CS)); j++) for (let i = Math.max(0, Math.floor((f.x - f.hx - 8 - C0) / CS)); i <= Math.min(CN - 1, Math.ceil((f.x + f.hx + 8 - C0) / CS)); i++) farmC[j * CN + i] *= smoothstep(2, 6, sdist(f.site, C0 + i * CS, C0 + j * CS));
  const farmQ = new Uint8Array(CN2); for (let c = 0; c < CN2; c++) farmQ[c] = Math.round(farmC[c] * 255);
  const farmAt = (x, z) => bilin(farmQ, CN, (x - C0) / CS, (z - C0) / CS) / 255;
  mark('zones');

  // ---------------- decor placement (+ nav obstacles)
  const decor = DECOR_TYPES.map(() => []);
  const blockedByDecor = new Uint8Array(NN);
  const look = mission._look || null; void look;
  const pc = {}; // parcel scratch
  // Where no tree may stand: beside a road, or in front of one (the camera looks from the south-east: a tree covers the ground behind it, to the
  // north-west), in a base, at an enemy position, at the fence or a gate. `m`: free strip beside the road.
  const roadAt = (x, z) => { const i = Math.round((x + FMARG) / HS), j = Math.round((z + FMARG) / HS); if (i < 0 || j < 0 || i >= WN || j >= WN) return 99; const wi = j * WN + i; return rDist[wi] - (rType[wi] === 2 ? Math.min(rHw[wi], 2.3) : rHw[wi]); };
  const noTree = (x, z, h = 1, m = 2.2) => { if (roadAt(x, z) < m || roadAt(x - 1.5 * h, z - 1.5 * h) < 0.4 || roadAt(x - 2.7 * h, z - 2.7 * h) < 0.2) return true; if (inYard(x, z, 2.5) || (BR && (wall(x, z) < 4 || lane(x, z, 9, 15) === 0 || GATES.some((g) => { const u = (x - g.x + z - g.z) * 0.7071, v = (x - g.x - z + g.z) * 0.7071; return Math.hypot(u, v) < 15 || u > 0 && u < 24 && Math.abs(v) < 11; }) || wall(x - 2 * h, z - 2 * h) < 1)) || (AIR && AIR.at(x, z, 3))) return true; for (const s of nearFoe(x, z)) if (s.kind === 'foe' && Math.hypot(x - s.x, z - s.z) < s.r0 + 4) return true; return false; }, nearFoe = siteGrid(sites.filter((s) => s.kind === 'foe'), 12);
  const put = (type, x, z, scale, yaw, tint, rank, flag) => { if (AIR && AIR.at(x, z, 2)) return; if (type < 4 && !flag && noTree(x, z, scale, 0.35)) return; decor[type].push(x, heightAt(x, z), z, scale, yaw, tint[0], tint[1], tint[2], rank, flag); };
  const TW = B.trees, tsum = TW[0] + TW[1] + TW[2] + TW[3] || 1;
  const pickTree = (x, z, k) => {
    const W = geo ? geo.trees(x, z, bilin(dCoast, CN, (x - C0) / CS, (z - C0) / CS)) : TW;
    let r = (hash2f(k, 5, seed + 51) * 0.55 + (0.5 + 0.5 * gnoise(x / 40, z / 40, seed + 52)) * 0.45) * (geo ? W[0] + W[1] + W[2] + W[3] : tsum);
    for (let t = 0; t < 4; t++) { r -= W[t]; if (r <= 0) return t; } return geo ? 2 : 0;
  };
  const tintOf = (k, a, b) => { const v = a + (b - a) * hash2f(k, 1, seed + 53), w = 0.94 + 0.12 * hash2f(k, 2, seed + 53); return [v * w, v, v * (2 - w) * 0.98]; };
  Object.assign(G, { land, protect, blockedByDecor, parcel, farmAt, vegC, slopeN, hN, put });
  placeFeatures(G, F);
  mark('featPlace');
  const keepP = geo ? sites[0].r0 + 3 : 74;             // nothing that blocks near the base
  { // forest clumps on walkable land: threshold calibrated to the allowed blocked share
    const cand = [];
    for (let cz = 1; cz < NAV - 1; cz++) for (let cx = 1; cx < NAV - 1; cx++) {
      const c = cz * NAV + cx; if (!land[c] || protect[c] || F.resv[c] || blockedByDecor[c]) continue;
      const x = cx * 2 + 1, z = cz * 2 + 1; if (Math.hypot(x - sites[0].x, z - sites[0].z) < keepP) continue;
      if (farmAt(x, z) > 0.5 || noTree(x, z, 1.25, 3)) continue;
      const f = bilin(forC, CN, (x - C0) / CS, (z - C0) / CS) + 0.35 * (bilin(vegC, CN, (x - C0) / CS, (z - C0) / CS) - 0.5);
      cand.push(f, c);
    }
    const fs = new Float32Array(cand.length / 2); for (let i = 0; i < fs.length; i++) fs[i] = cand[i * 2];
    const sorted = Float32Array.from(fs).sort();
    const thrF = sorted.length ? sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * (1 - B.forest * 1.25))))] : 9;
    for (let i = 0; i < fs.length; i++) if (fs[i] > thrF) blockedByDecor[cand[i * 2 + 1]] = 1;
    const seen = new Uint8Array(NN);      // a wood is a group: specks of one, two or three cells are left out
    for (let i = 0; i < fs.length; i++) { const c0 = cand[i * 2 + 1]; if (blockedByDecor[c0] !== 1 || seen[c0]) continue; const g = [c0]; seen[c0] = 1; for (let q = 0; q < g.length; q++) for (let k = 0; k < 8; k++) { const n = g[q] + DZ8[k] * NAV + DX8[k]; if (blockedByDecor[n] === 1 && !seen[n]) { seen[n] = 1; g.push(n); } } if (g.length < 4) for (const c of g) blockedByDecor[c] = 0; }
  }
  // orchards: whole parcels of type 3
  if (B.farm > 0) for (let cz = 1; cz < NAV - 1; cz++) for (let cx = 1; cx < NAV - 1; cx++) {
    const c = cz * NAV + cx; if (!land[c] || protect[c] || F.resv[c] || blockedByDecor[c]) continue;
    const x = cx * 2 + 1, z = cz * 2 + 1; parcelAt(x, z, parcel, pc);
    if (pc.type !== 3 || pc.edge < 2.6 || hash2f(Math.round(pc.cx), Math.round(pc.cz), seed + 9731) < 0.45 || noTree(x, z, 1, 3) || farmAt(pc.cx, pc.cz) <= 0.5) continue;
    if (Math.hypot(x - sites[0].x, z - sites[0].z) < keepP) continue;
    blockedByDecor[c] = 2;
  }
  // boulder fields
  if (B.boulder > 0) for (let cz = 1; cz < NAV - 1; cz++) for (let cx = 1; cx < NAV - 1; cx++) {
    const c = cz * NAV + cx; if (!land[c] || protect[c] || blockedByDecor[c]) continue;
    const x = cx * 2 + 1, z = cz * 2 + 1; if (Math.hypot(x - sites[0].x, z - sites[0].z) < keepP - 4) continue;
    const f = 0.5 + 0.5 * gnoise(x / 19, z / 19, seed + 54);
    if (hash2f(cx, cz, seed + 55) < B.boulder * (0.2 + 3.2 * f * f * f)) blockedByDecor[c] = 3;
  }
  // keep everything connected: open any decor cell that walls off a walkable pocket
  const reach = new Uint8Array(NN), walk = new Uint8Array(NN);
  for (let pass = 0; pass < 6; pass++) {
    for (let c = 0; c < NN; c++) walk[c] = land[c] && !blockedByDecor[c] ? 1 : 0;
    reach.fill(0); flood(walk, pcell, reach);
    let changed = 0;
    for (let cz = 1; cz < NAV - 1; cz++) for (let cx = 1; cx < NAV - 1; cx++) {
      const c = cz * NAV + cx; if (!blockedByDecor[c]) continue;
      let r = 0, u = 0; for (let k = 0; k < 4; k++) { const q = c + DZ8[k] * NAV + DX8[k]; if (reach[q]) r = 1; else if (walk[q]) u = 1; }
      if (r && u) { blockedByDecor[c] = 0; changed++; }
    }
    if (!changed) break;
  }
  const FF = finishFeatures(G, F);                      // props standing on re-opened cells are dropped
  for (let c = 0; c < NN; c++) walk[c] = land[c] && !blockedByDecor[c] ? 1 : 0;
  reach.fill(0); flood(walk, pcell, reach);
  // instances
  const wrecks = [], wp = (FF.props && FF.props.wreck) || []; for (let i = 0; i < wp.length; i += 13) wrecks.push([wp[i], wp[i + 2]]);      // (no boulder on top of a wreck)
  const treeTint = [0.92, 1.06];      // one tone to a wood: a group reads as one mass
  // Trees, bushes and stones stand in groups with open ground between them, so that armies show at once: groves on the side of a hill that lies in the shade,
  // bushes at the edge of the woods. (single plants the size of a vehicle, spread evenly, were the restless thing on the map)
  const grove = (x, z) => gnoise(x / 19, z / 19, seed + 72), shady = (c) => { const x = c % NAV, a = hN[c - (x > 0 ? 1 : 0)] - hN[c + (x < NAV - 1 ? 1 : 0)], b = hN[Math.max(0, c - NAV)] - hN[Math.min(NN - 1, c + NAV)]; return clamp(0.5 - (a * sunDir[0] + b * sunDir[2]) / Math.hypot(sunDir[0], sunDir[2]) * 0.55, 0, 1); };
  const byWood = (cx, cz) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = cx + a, v = cz + b; if (u >= 0 && v >= 0 && u < NAV && v < NAV && blockedByDecor[v * NAV + u] === 1) return true; } return false; };
  // (country map) free-standing trees thin out towards the middle of bases and enemy positions; they are not obstacles
  const nearSites = siteGrid(sites, 14);
  const treeK = (x, z) => { let k = 1; for (const s of nearSites(x, z)) { if (s.kind === 'town' || s.kind === 'vill' || s.kind === 'feat') continue; const d = Math.hypot(x - s.x, z - s.z), q = s.kind === 'player' || s.kind === 'base' ? smoothstep(s.r0 * 0.55, s.r0 * 0.95, d) * 0.6 + 0.4 * smoothstep(s.r0, s.r0 + 6, d) : smoothstep(s.r0 * 0.8, s.r0 + 4, d); if (q < k) k = q; } return k; };
  for (let cz = 0; cz < NAV; cz++) for (let cx = 0; cx < NAV; cx++) {
    const c = cz * NAV + cx, x0 = cx * 2, z0 = cz * 2, xm = x0 + 1, zm = z0 + 1, bd = blockedByDecor[c];
    const kk = c * 7;
    if (inYard(xm, zm, 3)) continue;
    if (geo && (zoneDepth(xm, zm) > CORE || onBeach(xm, zm) || (geo.beaches.length && hN[c] < 1.3 && dCoast[Math.round((zm - C0) / CS) * CN + Math.round((xm - C0) / CS)] < 4 && geo.beaches.some((b) => zm > b.z0 - 20 && zm < b.z1 + 20)))) continue;
    if (bd === 1) {
      const n = 1 + (hash2f(cx, cz, seed + 56) < 0.2 ? 1 : 0);
      for (let q = 0; q < n; q++) { const x = x0 + 0.35 + hash2f(kk + q, 3, seed + 57) * 1.3, z = z0 + 0.35 + hash2f(kk + q, 4, seed + 57) * 1.3; const t = pickTree(x, z, kk + q); put(t, x, z, (t === 2 ? 0.8 : 0.9) + hash2f(kk + q, 6, seed + 57) * 0.5, hash2f(kk + q, 7, seed + 57) * 6.283, tintOf(kk + q, treeTint[0], treeTint[1]), 0, 1); }
      if (hash2f(cx, cz, seed + 58) < 0.5) put(4, x0 + hash2f(kk, 8, seed) * 2, z0 + hash2f(kk, 9, seed) * 2, 0.6 + hash2f(kk, 10, seed) * 0.6, hash2f(kk, 11, seed) * 6.283, tintOf(kk + 3, 0.8, 1.1), hash2f(kk, 12, seed), 0);
    } else if (bd === 2) {
      parcelAt(xm, zm, parcel, pc);
      // trees on a 3.4 u lattice in parcel space
      const sp = 3.4, gx0 = Math.floor((pc.qx - 1) / sp), gy0 = Math.floor((pc.qy - 1) / sp);
      for (let gy = gy0; gy <= gy0 + 1; gy++) for (let gx = gx0; gx <= gx0 + 1; gx++) {
        const qx = (gx + 0.5) * sp, qy = (gy + 0.5) * sp; const x = parcel.ox + qx * parcel.cos - qy * parcel.sin, z = parcel.oz + qx * parcel.sin + qy * parcel.cos;
        if (x < x0 || x >= x0 + 2 || z < z0 || z >= z0 + 2) continue;
        const k2 = hash2i(gx, gy, seed + 59); put(2, x, z, 0.74 + (k2 & 255) / 255 * 0.22, (k2 >>> 8 & 255) / 40, tintOf(k2 & 1023, 0.86, 1.06), 0, 1);
      }
    } else if (bd === 3) {
      if (wrecks.some((w) => Math.hypot(w[0] - xm, w[1] - zm) < 3.6)) { blockedByDecor[c] = 0; continue; }
      const n = 1 + (hash2f(cx, cz, seed + 60) < 0.45 ? 1 : 0);
      for (let q = 0; q < n; q++) put(5, x0 + 0.5 + hash2f(kk + q, 13, seed) * 1.0, z0 + 0.5 + hash2f(kk + q, 14, seed) * 1.0, (geo ? 0.72 : 1.25) + hash2f(kk + q, 15, seed) * (geo ? 0.4 : 0.9), hash2f(kk + q, 16, seed) * 6.283, tintOf(kk + q, 0.85, 1.1), 0, 1);
    } else {
      const isLand = hN[c] > 0.3, tl = terrainLand[c];
      if (!isLand || fieldN[c]) continue;
      const cxf = (xm - C0) / CS, czf = (zm - C0) / CS;
      const veg = bilin(vegC, CN, cxf, czf), M = bilin(Mc, CN, cxf, czf), f = bilin(forC, CN, cxf, czf);
      const pr = protect[c];
      const wi = (cz * SC + SC / 2 + FMARG / HS) * WN + cx * SC + SC / 2 + FMARG / HS;
      const nearRoad = rDist[wi] < rHw[wi] + 2.6, inPad = padW[wi] > 0.9;
      if (!tl && !pr && slopeN[c] < 1.5) { // unwalkable slopes: trees and big rocks are free decoration here
        if (grove(xm, zm) > 0.2 - 0.3 * shady(c) && hash2f(cx, cz, seed + 63) < 2.4 * B.slopeTrees * shady(c) * clamp(0.35 + veg + 0.6 * f, 0, 1.2) * (1 - smoothstep(0.75, 1.4, slopeN[c]))) {
          const x = x0 + 0.3 + hash2f(kk, 17, seed) * 1.4, z = z0 + 0.3 + hash2f(kk, 18, seed) * 1.4; const t = pickTree(x, z, kk);
          put(t, x, z, 0.8 + hash2f(kk, 19, seed) * 0.5, hash2f(kk, 20, seed) * 6.283, tintOf(kk, treeTint[0], treeTint[1]), hash2f(kk, 21, seed) * 0.6, 0);
        }
        if (hash2f(cx, cz, seed + 64) < B.rocks * 1.1 * (0.15 + M)) put(5, x0 + hash2f(kk, 22, seed) * 2, z0 + hash2f(kk, 23, seed) * 2, geo ? 0.4 + Math.pow(hash2f(kk, 24, seed), 2.2) * 0.75 : 0.8 + hash2f(kk, 24, seed) * 1.3, hash2f(kk, 25, seed) * 6.283, tintOf(kk + 1, 0.85, 1.1), hash2f(kk, 26, seed) * 0.7, 0);
      }
      if ((inPad && !geo) || nearRoad || F.resv[c]) continue;
      const wd = wad[wi];
      const quiet = (geo ? 0.4 : 0.6) * (inPad ? 0 : 1) * treeK(xm, zm);      // open ground stays calm, the middle of a base or a position is bare
      let bushP = byWood(cx, cz) ? 0.3 : grove(xm, zm) > 0.3 ? quiet * B.bush * (0.25 + 1.3 * veg) * 0.8 + (wd > 0.05 ? 0.08 : 0) : 0;
      if (farmAt(xm, zm) > 0.5) { parcelAt(xm, zm, parcel, pc); bushP = pc.edge < 1.3 ? 0.08 : 0; }
      if (hash2f(cx, cz, seed + 65) < bushP) put(4, x0 + hash2f(kk, 27, seed) * 2, z0 + hash2f(kk, 28, seed) * 2, 0.45 + hash2f(kk, 29, seed) * 0.75, hash2f(kk, 30, seed) * 6.283, tintOf(kk + 2, 0.9, 1.05), hash2f(kk, 31, seed), 0);
      if (geo && tl && grove(xm, zm) > 0.3 && hash2f(cx, cz, seed + 70) < 0.07 * smoothstep(0.08, 0.3, gnoise(xm / 21, zm / 21, seed + 71)) * clamp(veg * 1.7, 0.12, 1.2) * (farmAt(xm, zm) > 0.5 ? 0.3 : 1) * treeK(xm, zm)) { const x = x0 + 0.3 + hash2f(kk, 37, seed) * 1.4, z = z0 + 0.3 + hash2f(kk, 38, seed) * 1.4, t = pickTree(x, z, kk + 5); put(t, x, z, 0.72 + hash2f(kk, 39, seed) * 0.4, hash2f(kk, 40, seed) * 6.283, tintOf(kk + 5, treeTint[0], treeTint[1]), 0.3 + 0.65 * hash2f(kk, 41, seed), 0); }
      if (hash2f(cx, cz, seed + 66) < quiet * 0.2 * B.rocks * (0.2 + 1.6 * M + (wd > 0.05 ? 0.8 : 0))) put(5, x0 + hash2f(kk, 32, seed) * 2, z0 + hash2f(kk, 33, seed) * 2, 0.28 + hash2f(kk, 34, seed) * 0.42, hash2f(kk, 35, seed) * 6.283, tintOf(kk + 4, 0.85, 1.1), hash2f(kk, 36, seed), 0);
    }
  }
  // green belts round the towns: rows of fruit trees and gardens, a line of cypresses (date palms in the desert) where the town land ends
  for (const q of homeZones) {
    const free = (x, z, r) => { if (x < 3 || z < 3 || x > MAP - 3 || z > MAP - 3 || foreignAt(x, z) !== 0 || heightAt(x, z) < 0.6 || coastDist(x, z) < 5 || onBeach(x, z) || inYard(x, z, 3)) return false; const wi = Math.round((z + FMARG) / HS) * WN + Math.round((x + FMARG) / HS), c = (z >> 1) * NAV + (x >> 1); return rDist[wi] > rHw[wi] + r && !F.resv[c] && !blockedByDecor[c] && slopeN[c] < 0.6; };
    const dry = geo.arid(q.x, q.z) > 0.55, sp = 3.3, R = Math.ceil(q.r / sp) + 1; let k = 0;
    if (!q.vill) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const u = i * sp, v = j * sp, x = q.x + u * parcel.cos - v * parcel.sin + (hash2f(i, j, seed + 7720) - 0.5) * 0.5, z = q.z + u * parcel.sin + v * parcel.cos + (hash2f(i, j, seed + 7721) - 0.5) * 0.5, d = zoneDepth(x, z);
      if (d < 1.8 || dry && hash2f(i, j, seed + 7729) < 0.8 || d > CORE - 0.8 || farmAt(x, z) > 0.4 || gnoise(x / 14, z / 14, seed + 7722) < 0.1 || hash2f(i, j, seed + 7722) < 0.3 || !free(x, z, 2.2)) continue; const park = gnoise(x / 19, z / 19, seed + 7711) > 0.12;
      if (park && !dry && hash2f(i, j, seed + 7723) < 0.45) { put(4, x, z, 0.5 + 0.4 * hash2f(i, j, seed + 7724), i, tintOf(k++, 0.85, 1.1), hash2f(i, j, seed + 7725), 0); continue; }
      put(dry ? 3 : park ? (hash2f(i, j, seed + 7726) < 0.6 ? 0 : hash2f(i, j, seed + 7726) < 0.78 ? 1 : 2) : 2, x, z, dry ? 0.62 : park ? 0.75 : 0.66, hash2f(i, j, seed + 7727) * 6.283, tintOf(k++, 0.9, 1.08), 0.7 * hash2f(i, j, seed + 7728), 0);
    }
    const P0 = q.poly; for (let i = 0; i < P0.length; i++) { const a = P0[i], b = P0[(i + 1) % P0.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3.6); for (let s = 0; s < n; s++) { const x = a[0] + (b[0] - a[0]) * s / n, z = a[1] + (b[1] - a[1]) * s / n; const g3 = gnoise(x / 11, z / 11, seed + 7733); if (hash2f(i, s, seed + 7734) < (dry ? 0.2 : 0.55) && free(x, z, 2.4)) put(dry ? 3 : g3 > 0.16 ? 1 : g3 > -0.14 ? 0 : 2, x + (g3 > 0.16 ? 0 : 1.6 * g3), z, dry ? 0.6 : 0.74 + 0.14 * hash2f(i, s, seed + 7730), hash2f(i, s, seed + 7731) * 6.283, tintOf(k++, 0.88, 1.05), 0.5 * hash2f(i, s, seed + 7732), 0); } }
  }
  // olives on the terraces: rows along the height lines, one to every second wall; no obstacles
  if (HILL) for (const [gx, gz, gr] of LAND[mission.id].groves || []) {
    const P = [];
    for (let z = gz - gr; z <= gz + gr; z += 0.8) for (let x = gx - gr; x <= gx + gr; x += 0.8) {
      if (Math.hypot(x - gx, z - gz) > gr * (0.85 + 0.25 * gnoise(x / 7, z / 7, seed + 7801))) continue;
      const h = heightAt(x, z), sl = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2, q = h / 2.5; if (sl < 0.12 || sl > 0.95 || Math.abs(q - Math.floor(q) - 0.18) * 2.5 > 0.55 * sl) continue;
      const wi = Math.round((z + FMARG) / HS) * WN + Math.round((x + FMARG) / HS), k = P.length; if (rDist[wi] < rHw[wi] + 2 || padW[wi] > 0.4 || P.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.7)) continue;
      P.push([x, z]); put(2, x, z, 0.62 + 0.16 * hash2f(k, gx, seed + 7802), 6.28 * hash2f(k, gz, seed + 7803), tintOf(k, 0.9, 1.04), 0.1 + 0.5 * hash2f(k, gx, seed + 7804), 0);
    }
  }
  // decor outside the map (backdrop only, thins out with distance)
  const M0 = 28 / CS; for (let j = M0; j < CN - M0; j += 1) for (let i = M0; i < CN - M0; i += 1) {
    const x = C0 + i * CS, z = C0 + j * CS; if (x >= 0 && x < MAP && z >= 0 && z < MAP) continue;
    const c = j * CN + i; if (hC[c] < 0.4) continue;
    const o = 1 - outF[c] * 1.1; if (o <= 0) continue;
    const kk = c * 5 + 9, veg = vegC[c], f = forC[c], M = Mc[c], gr = gnoise(x / 19, z / 19, seed + 72) > 0.15;
    if (gr && hash2f(i, j, seed + 67) < 1.6 * o * (B.forest * 2.2 + B.slopeTrees * M) * clamp(0.3 + veg + f, 0, 1.3)) { const px = x + hash2f(kk, 1, seed) * 2, pz = z + hash2f(kk, 2, seed) * 2; const t = pickTree(px, pz, kk); put(t, px, pz, 0.85 + hash2f(kk, 3, seed) * 0.5, hash2f(kk, 4, seed) * 6.283, tintOf(kk, treeTint[0], treeTint[1]), 0.3 + hash2f(kk, 5, seed) * 0.7, 0); }
    else if (gr && hash2f(i, j, seed + 68) < 0.5 * o * B.bush * (0.3 + veg)) put(4, x + hash2f(kk, 6, seed) * 2, z + hash2f(kk, 7, seed) * 2, 0.5 + hash2f(kk, 8, seed) * 0.7, 0, tintOf(kk, 0.8, 1.1), 0.3 + hash2f(kk, 9, seed) * 0.7, 0);
    else if (hash2f(i, j, seed + 69) < 0.4 * o * B.rocks * (0.6 + 2 * M)) put(5, x + hash2f(kk, 10, seed) * 2, z + hash2f(kk, 11, seed) * 2, geo ? 0.35 + Math.pow(hash2f(kk, 12, seed), 2.2) * 0.7 : 0.6 + hash2f(kk, 12, seed) * 1.2, hash2f(kk, 13, seed) * 6.283, tintOf(kk, 0.85, 1.1), 0.3 + hash2f(kk, 14, seed) * 0.7, 0);
  }
  mark('decor');

  // ---------------- final nav: reachable land only; connected sea
  let landCells = 0, walkCells = 0;
  for (let c = 0; c < NN; c++) { if (hN[c] > 0.1 && !seaN[c] && !foreignN[c]) landCells++; land[c] = reach[c]; if (reach[c]) walkCells++; }
  const seaOut = new Uint8Array(NN);
  if (sea) {
    let start = -1;
    for (const p of seaPts) { const c = cellOfXZ(p[0], p[1]); if (seaN[c]) { start = c; break; } }
    if (start < 0) for (let c = 0; c < NN && start < 0; c++) if (seaN[c]) { const cx = c % NAV, cz = (c / NAV) | 0; if (cx === 0 || cz === 0 || cx === NAV - 1 || cz === NAV - 1) start = c; }
    if (start >= 0) flood(seaN, start, seaOut);
    for (const p of lanePts) if (inMapXZ(p)) { const c = cellOfXZ(p[0], p[1]); if (seaN[c] && !seaOut[c]) flood(seaN, c, seaOut); }
  }
  const stats = { landCells, walkCells, walkFrac: landCells ? walkCells / landCells : 0 };
  mark('navFinal');

  // ---------------- baked sun shadow volume: D = height of the shadow above the ground (0 = lit)
  const SH = new Float32Array(HN * HN);
  bakeShadow(H, SH, sunDir);
  mark('shadow');

  // ---------------- normal / cavity map from the 0.5 u heights: RG = normal.xz, B = ambient occlusion, A = convexity
  let Fs = null; if (fakeC) { Fs = new Float32Array(HN * HN); upsampleCubic(fakeC, Fs); }
  const nrm = bakeNormals(H, Fs);
  mark('normalMap');

  // ---------------- textures: zone (coarse RGBA: sand, veg, mountain, farm), zone2 (town, forest, flow, slope)
  let McLook = Mc; if (fakeC) { McLook = new Float32Array(CN2); for (let c = 0; c < CN2; c++) McLook[c] = Math.max(Mc[c], 0.55 * smoothstep(0.55, 1.7, fakeC[c])); }
  const { zone, zone2, roadTex, roadDir } = packZones(decor, sandC, vegC, McLook, farmQ, townC, flow.area, slopeC, rDist, rType, wad, padLook, rDx, rDz, rHw);
  mark('zoneTex');

  // biome map for the ground shader (geo maps), coarse grid RGBA: R aridity (0 Mediterranean green .. 255 hyper-arid), G basalt,
  // B red sandstone / granite, A 128 neutral, > 128 snow, < 128 salt crust
  // regional weights for the ground shader of the country map (coarse grid, same mapping as the zone textures)
  //   regionTex   R mediterranean green, G basalt plateau, B aridity (desert), A 128 neutral / above: snow / below: salt crust
  //   region2Tex  R red sandstone and granite of the far south, G terraced hill country, B loess and dune sand, A free (255)
  //   hillTex     R height of the hill over its valley / 13, G terraced slopes, B pale limestone, A light and shade of the great forms (128 level)
  let regionTex = null, region2Tex = null, hillTex = null;
  if (HILL) {
    hillTex = new Uint8Array(CN2 * 4); const L = LAND[mission.id];
    // the land smoothed over some twenty units: which side of a ridge the sun is on, towns and level yards on it included
    let a = Float32Array.from(hC, (h) => Math.max(h, 0.5)), b = new Float32Array(CN2); const R = Math.round(9 / CS), n = 2 * R + 1, cl = (i) => i < 0 ? 0 : i >= CN ? CN - 1 : i;
    for (let pass = 0; pass < 6; pass++) { for (let j = 0; j < CN; j++) { let s = 0; for (let k = -R; k <= R; k++) s += a[j * CN + cl(k)]; for (let i = 0; i < CN; i++) { b[i * CN + j] = s / n; s += a[j * CN + cl(i + R + 1)] - a[j * CN + cl(i - R)]; } } [a, b] = [b, a]; }
    const sl = Math.hypot(sunDir[0], sunDir[2]) || 1, sx = sunDir[0] / sl, sz = sunDir[2] / sl;
    for (let c = 0; c < CN2; c++) {
      const i0 = c % CN, j0 = (c / CN) | 0, gx = (a[j0 * CN + cl(i0 + 1)] - a[j0 * CN + cl(i0 - 1)]) / (2 * CS), gz = (a[cl(j0 + 1) * CN + i0] - a[cl(j0 - 1) * CN + i0]) / (2 * CS);
      const x = C0 + (c % CN) * CS, z = C0 + ((c / CN) | 0) * CS, q = HILL(x, z), k = hillK[c], ar = geo ? geo.arid(x, z) : 0, up = smoothstep(0.3, 2.5, q[0] + q[1]);
      hillTex[c * 4] = Math.round(255 * clamp(q[1] * k / 13, 0, 1)); let gv = 0; for (const s of L.groves || []) gv = Math.max(gv, 1 - smoothstep(s[2] - 2, s[2] + 4, Math.hypot(x - s[0], z - s[1])));      // 200 and more: the slopes that are kept as groves
      hillTex[c * 4 + 1] = Math.round(Math.max(150 * clamp(geo ? terrC[c] : L.terrace, 0, 1), 255 * gv));
      hillTex[c * 4 + 2] = Math.round(255 * up * clamp(geo ? (0.95 - 0.3 * ar) * (1 - geo.biome4(x, z)[1]) * (1 - geo.biome4(x, z)[2]) : L.stone, 0, 1)); hillTex[c * 4 + 3] = Math.round(128 + 127 * clamp(-1.6 * (gx * sx + gz * sz), -1, 1));
    }
  }
  if (geo) {
    regionTex = new Uint8Array(CN2 * 4); region2Tex = new Uint8Array(CN2 * 4);
    for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
      const x = C0 + i * CS, z = C0 + j * CS, r = geo.biome4(x, z), o = (j * CN + i) * 4, a = clamp(r[0], 0, 1);
      { const zd = zoneDepth(x, z), g = smoothstep(-2, 2, zd) * (dCoast[j * CN + i] > 0 ? 1 : 0), av = advC[j * CN + i], dc = dCoast[j * CN + i], bz = smoothstep(2, 9, av) * (1 - smoothstep(av - 1, av + 3, dc)) * (dc > -6 ? 1 : 0); regionTex[o] = Math.round(128 + 127 * g * (1 - bz) - 128 * bz); } regionTex[o + 1] = Math.round(clamp(r[1], 0, 1) * 255); regionTex[o + 2] = Math.round(a * 255); regionTex[o + 3] = Math.round(128 + 127 * clamp(r[3], -1, 1));
      region2Tex[o] = Math.round(clamp(r[2], 0, 1) * 255); region2Tex[o + 1] = Math.round(clamp(terrC[j * CN + i], 0, 1) * 255); region2Tex[o + 2] = Math.round(clamp(sandC[j * CN + i], 0, 1) * 255); region2Tex[o + 3] = 255;
    }
    mark('regionTex');
  }

  const T = {
    plans, cities, homeZones, border: BR, gates: GATES, air: AIR,
    size: MAP, mm: MAP > 400 ? MAP / 2 : MAP, nav: NAV, cn: CN, hn: HN, wn: WN, ln: MAP + 81, hs: HS, cs: CS,
    geo, regionTex, region2Tex, hillTex, foreignN, riverD, fields: fields.map((f) => ({ x: f.x, z: f.z, hx: f.hx, hz: f.hz, h: f.site.h, gate: f.gate ? [f.gate[0], f.gate[1]] : null })), fieldN, houses,
    mission, biome, B, seed, hills, waterY, sea, seaSide, sites, roads, cones, parcel, hashTab,
    H, SH, hC, Mc, sandC, vegC, forC, farmC, townC, slopeC, dCoast, flowArea: flow.area,
    zone, zone2, roadTex, roadDir, nrm, rDist, rHw, rType, wad, padW, padLook,
    land, sea_: seaOut, terrainLand, blockedByDecor, slopeN, hN, protect,
    decor: decor.map((a) => Float32Array.from(a)),
    heightAt, coastDist, farmAt, stats, prof, windAng,
    props: FF.props, propCount: FF.count, markTex: FF.markTex, lampTex: FF.lampTex, canal: FF.canal, port: FF.port, cd: F.cd,
  };
  T.minimap = renderMinimap(T, sunDir);
  mark('minimap');
  prof.total = +(now() - t00).toFixed(1);
  return T;
}

// ------------------------------------------------------------------ minimap (RGBA 240*240), no fog
export function renderMinimap(T, sunDir) {
  const MM = T.mm, MS = MAP / MM;                       // pixels a side, units a pixel
  const px = new Uint8ClampedArray(MM * MM * 4);
  const { H, biome, parcel } = T; const pc = {};
  const PAL = {
    steppe: [[150, 138, 84], [176, 150, 100], [198, 172, 120], [120, 104, 84]],
    green: [[92, 122, 60], [128, 132, 74], [190, 168, 120], [128, 124, 112]],
    basalt: [[112, 124, 70], [128, 122, 78], [120, 108, 90], [64, 62, 64]],
    desert: [[176, 150, 100], [196, 160, 104], [214, 176, 116], [150, 112, 78]],
    redsand: [[170, 136, 92], [190, 146, 98], [212, 170, 118], [140, 84, 60]],
    coast: [[98, 128, 64], [140, 138, 80], [200, 178, 128], [124, 112, 92]],
    mount: [[122, 120, 86], [146, 132, 100], [170, 150, 118], [112, 104, 96]],
    isr: [[100, 132, 64], [172, 152, 98], [208, 182, 128], [140, 130, 110]],
  }[biome];
  const lx = -sunDir[0] * 0.55 - 0.35, lz = -sunDir[2] * 0.55 - 0.35;   // mostly conventional NW light, nudged by the sun
  const crops = [[104, 142, 62], [128, 96, 66], [186, 164, 96], [84, 116, 58], [150, 144, 86], [78, 122, 54]];
  const D1 = 1 / HS;
  for (let mz = 0; mz < MM; mz++) for (let mx = 0; mx < MM; mx++) {
    const x = mx * MS + (MS >> 1), z = mz * MS + (MS >> 1);
    const hi = (Math.floor((z + 0.5 + EXT) / HS)) * HN + Math.floor((x + 0.5 + EXT) / HS), h = H[hi];
    const o = (mz * MM + mx) * 4;
    let r, g, b;
    if (h < 0) { const d = clamp(-h / 4.5, 0, 1); r = lerp(70, 22, d); g = lerp(150, 62, d); b = lerp(160, 110, d); if (T.geo && Math.abs(x - T.geo.deadC[0]) < 16 * MAP / 240 && Math.abs(z - T.geo.deadC[1]) < 26 * MAP / 240) { r = lerp(120, 70, d); g = lerp(190, 150, d); b = lerp(180, 150, d); } }
    else {
      const gx = (H[hi + D1] - H[hi - D1]) * 0.5, gz = (H[hi + D1 * HN] - H[hi - D1 * HN]) * 0.5, sl = Math.hypot(gx, gz);
      const cxf = (x + 0.5 + EXT) / CS, czf = (z + 0.5 + EXT) / CS;
      const veg = bilin(T.vegC, CN, cxf, czf), sand = bilin(T.sandC, CN, cxf, czf);
      const A = PAL[0], D = PAL[1], S = PAL[2], Rk = PAL[3];
      r = lerp(D[0], A[0], veg); g = lerp(D[1], A[1], veg); b = lerp(D[2], A[2], veg);
      r = lerp(r, S[0], sand); g = lerp(g, S[1], sand); b = lerp(b, S[2], sand);
      if (T.geo) { const t = tintAt(x + 0.5, z + 0.5), k = 0.8; r = lerp(r, t[0] * 1.12, k); g = lerp(g, t[1] * 1.12, k); b = lerp(b, t[2] * 1.02, k); }      // the satellite colours of the ground
      if (!T.geo && T.farmAt(x + 0.5, z + 0.5) > 0.5) { parcelAt(x + 0.5, z + 0.5, parcel, pc); if (T.farmAt(pc.cx, pc.cz) > 0.5) { const cc = crops[pc.type], e = pc.edge < 0.7 ? 0.8 : 1, k = T.geo ? 0.5 : 1; r = lerp(r, cc[0] * e, k); g = lerp(g, cc[1] * e, k); b = lerp(b, cc[2] * e, k); } }
      const rk = smoothstep(0.42, 0.8, sl); r = lerp(r, Rk[0], rk); g = lerp(g, Rk[1], rk); b = lerp(b, Rk[2], rk);
      if (h < 0.5) { const w = 1 - h / 0.5; r = lerp(r, 214, w * 0.6); g = lerp(g, 196, w * 0.6); b = lerp(b, 150, w * 0.6); }
      const wi = Math.floor((z + 0.5 + FMARG) / HS) * WN + Math.floor((x + 0.5 + FMARG) / HS);
      if (T.cd && T.cd[wi] < (T.geo ? 1.1 : 2.2)) { r = 58; g = 128; b = 136; }
      const wd = T.wad[wi]; if (wd > 0.1) { r = lerp(r, S[0] + 10, wd * 0.6); g = lerp(g, S[1] + 8, wd * 0.6); b = lerp(b, S[2] + 6, wd * 0.6); }
      const c = (z >> 1) * NAV + (x >> 1);
      if (T.blockedByDecor[c] === 1) { r = r * 0.55 + 14; g = g * 0.62 + 30; b = b * 0.5 + 10; } else if (T.blockedByDecor[c] === 2) { r = r * 0.7 + 18; g = g * 0.75 + 34; b = b * 0.6 + 12; }
      { const l = 0.3 * r + 0.59 * g + 0.11 * b, q = l > 92 ? (92 + (l - 92) * 0.35) / l : 1; r *= q; g *= q; b *= q; }      // the same calm, mid-dark land as on the ground itself
      const rd = T.rDist[wi]; if (rd < T.rHw[wi] + 0.1 - (T.geo ? 0.9 : 0.4)) { if (T.rType[wi] === 2) { r = 196; g = 190; b = 174; } else { r = lerp(r, 176, 0.6); g = lerp(g, 152, 0.6); b = lerp(b, 112, 0.6); } }
      const sh = clamp(1 + (gx * lx + gz * lz) * 1.5, 0.55, 1.4); r *= sh; g *= sh; b *= sh;
      const lift = 1 + clamp(h / (T.hills + 4), 0, 1) * 0.12; r *= lift; g *= lift; b *= lift;
    }
    if (T.geo) {   // neighbours are greyed, frontiers drawn: the map must read at a glance
      const ct = h < 0 ? 0 : T.geo.country(x + 0.5, z + 0.5);
      if (ct >= 1 && ct <= 4) { const l = (r + g + b) / 3; r = lerp(r, l * 0.9 + 12, 0.55); g = lerp(g, l * 0.9 + 10, 0.55); b = lerp(b, l * 0.9 + 6, 0.55); } else if (ct === 5) { r = lerp(r, 150, 0.3); g = lerp(g, 96, 0.3); b = lerp(b, 80, 0.3); }
      const bd = T.geo.borderD(x + 0.5, z + 0.5); if (bd < 0.9 && h >= 0 && ((x + z) & 3) !== 3) { r = 120; g = 36; b = 28; }
    }
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
  }
  return px;
}
