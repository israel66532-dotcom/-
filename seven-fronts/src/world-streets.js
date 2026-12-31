// Streets of the planned cities (src/cities.js): where they meet and end, what fills the free ground between the buildings, and the street map,
// a picture per city that the ground material reads: kerbs, pavements, lane markings, crossings, parking bays, lawns. The materials themselves are
// the scanned ones of the ground; this file only says where each of them lies. trimStreets and fillBlocks are pure (generator), paintStreets needs a canvas.
import { BLDS } from './data.js';
import { borders } from './borders.js';
// the square that every city's picture covers: its middle goes to city.cx, city.cz; returns the side, one size for all
export function frameCities(cities) {
  let side = 60;
  for (const c of cities) { let a = 1e9, b = 1e9, e = -1e9, d = -1e9; const add = (x, z, r) => { a = Math.min(a, x - r); e = Math.max(e, x + r); b = Math.min(b, z - r); d = Math.max(d, z + r); }; for (const s of c.streets) for (let i = 0; i < s.pts.length; i += 2) add(s.pts[i], s.pts[i + 1], 8); for (const l of c.plan.lots) add(l.x, l.z, 11); for (const f of c.fill) add(f.x, f.z, 9); for (let i = 0; i < (c.prom || []).length; i += 2) if (c.prom[i + 1] > b && c.prom[i + 1] < d) { a = Math.min(a, c.prom[i] - 4); e = Math.max(e, c.prom[i] + 4); } c.cx = (a + e) / 2; c.cz = (b + d) / 2; side = Math.max(side, e - a, d - b); }
  return Math.ceil(side * 1.012);
}
// half width of the carriageway and of the whole street with its pavements, for a street w wide
export const wide = (w) => w > 6.1, halfRoad = (w) => wide(w) ? Math.min(2.95, w * 0.375) : w * 0.305, halfStreet = (w) => halfRoad(w) + (wide(w) ? 1.15 : 0.95);

const at = (p, i) => [p[i * 2], p[i * 2 + 1]];
const dir = (p, i) => { const n = p.length >> 1, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), x = p[b * 2] - p[a * 2], z = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
const lotSize = (l) => { const b = BLDS[l.k]; return b && b.s ? b.s : [6, 6]; };
export const inLot = (pl, x, z, g) => { for (const l of pl.lots) { const dx = x - l.x, dz = z - l.z; if (Math.abs(dx) > 11 || Math.abs(dz) > 11) continue; const q = lotSize(l), c = Math.cos(l.rot), n = Math.sin(l.rot); if (Math.abs(dx * c - dz * n) < q[0] / 2 + g && Math.abs(dx * n + dz * c) < q[1] / 2 + g) return true; } return false; };

// meeting points of a city's streets, [{ x, z, arms: [[street, index], ...] }]; stubs that lead nowhere are cut back to the last junction
export function trimStreets(pl, streets) {
  const meet = () => {
    const out = [];
    for (let a = 0; a < streets.length; a++) for (let b = a + 1; b < streets.length; b++) {
      const A = streets[a].pts, B = streets[b].pts, na = A.length >> 1, nb = B.length >> 1, got = [];
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const d = Math.hypot(A[i * 2] - B[j * 2], A[i * 2 + 1] - B[j * 2 + 1]); if (d > 1.1) continue; const g = got.find((q) => Math.abs(q[0] - i) < 6 && Math.abs(q[1] - j) < 6); if (!g) got.push([i, j, d]); else if (d < g[2]) { g[0] = i; g[1] = j; g[2] = d; } }
      for (const [i, j] of got) out.push({ x: (A[i * 2] + B[j * 2]) / 2, z: (A[i * 2 + 1] + B[j * 2 + 1]) / 2, arms: [[streets[a], i], [streets[b], j]] });
    }
    return out;
  };
  const J = meet();
  for (const s of streets) {
    const own = J.flatMap((q) => q.arms.filter((r) => r[0] === s).map((r) => r[1])).sort((a, b) => a - b), n = s.pts.length >> 1; if (!own.length || wide(s.w)) continue;      // (the wide streets lead out of the city, the country roads take over there)
    const reach = halfStreet(s.w), served = (from, to) => { // the farthest point of a stub that a building looks at
      let far = from; const st = Math.sign(to - from); if (!st) return from;
      for (const l of pl.lots) { const q = lotSize(l); let bd = 1e9, bi = from; for (let i = from; i !== to + st; i += st) { const d = Math.hypot(s.pts[i * 2] - l.x, s.pts[i * 2 + 1] - l.z); if (d < bd) { bd = d; bi = i; } } if (Math.abs(bi - from) > reach + 1.5 && bi !== to && bd < q[1] / 2 + reach + 2 && Math.abs(bi - from) > Math.abs(far - from)) far = bi; }
      return far === from ? from : Math.max(0, Math.min(n - 1, far + st * 3));
    };
    const i0 = served(own[0], 0), i1 = served(own[own.length - 1], n - 1);
    s.open = [i0 !== own[0], i1 !== own[own.length - 1]]; if (i1 - i0 < 4) continue; s.pts = s.pts.slice(i0 * 2, i1 * 2 + 2); s.hs = s.hs.slice(i0, i1 + 1);
  }
  return meet();
}

// parks, car parks and gardens on the free ground along the streets: [{ t, x, z, w, d, rot }], front (+Z) to the street like a building
export function fillBlocks(pl, streets, blocked, rng) {
  const out = [], KIND = ['park', 'cars', 'garden', 'park', 'garden', 'cars', 'garden'];
  const free = (x, z, w, d, rot) => { const c = Math.cos(rot), n = Math.sin(rot); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const u = a * w / 4, v = b * d / 4, X = x + u * c + v * n, Z = z - u * n + v * c; if (inLot(pl, X, Z, 0.9) || blocked(X, Z)) return false; for (const f of out) { const dx = X - f.x, dz = Z - f.z, fc = Math.cos(f.rot), fn = Math.sin(f.rot); if (Math.abs(dx * fc - dz * fn) < f.w / 2 + 0.5 && Math.abs(dx * fn + dz * fc) < f.d / 2 + 0.5) return false; } for (const s of streets) { const h = halfStreet(s.w); for (let i = 0; i < s.pts.length; i += 4) if (Math.hypot(s.pts[i] - X, s.pts[i + 1] - Z) < h - 0.05) return false; } } return true; };
  for (const q of pl.open || []) out.push({ t: 'square', x: q.x, z: q.z, w: q.r * 1.7, d: q.r * 1.7, rot: pl.lots.length ? pl.lots[0].rot : 0 });
  for (const [w, d] of [[13, 9.5], [10, 8.5], [8, 7], [6, 6], [4.5, 5]]) for (const s of streets) { const n = s.pts.length >> 1, h = halfStreet(s.w);
    for (let i = 3; i < n - 3; i += 2) for (const sd of [-1, 1]) {
      const [tx, tz] = dir(s.pts, i), nx = -tz * sd, nz = tx * sd, x = s.pts[i * 2] + nx * (h + d / 2 + 0.15), z = s.pts[i * 2 + 1] + nz * (h + d / 2 + 0.15), rot = Math.atan2(-nx, -nz);
      if (out.length > 34 || !free(x, z, w, d, rot)) continue; const k = out.length + (rng() * 2 | 0); out.push({ t: w < 9 && KIND[k % 7] === 'cars' ? 'garden' : KIND[k % 7], x, z, w, d, rot });
    } }
  return out;
}
export const local = (f, u, v) => { const c = Math.cos(f.rot), n = Math.sin(f.rot); return [f.x + u * c + v * n, f.z - u * n + v * c]; };

// ---- the ground of a base -------------------------------------------------------------------------------------------------------------
// The plan: a ring road round the main building, short roads from it to the gates and to the airfield, a few hard plots where vehicles stand
// (motor pool, landing pad, concrete), everything else short grass and bare earth. An invented layout, not one of a real place.
export function yardPlan(T, area) {
  const [, X, Z, S] = area, H = S / 2, M = T.mission || {}, bs = (M.geo && M.geo.bases) || (M.player ? [['', M.player[0], M.player[1]]] : []); let b = null, bd = 1e9;
  for (const q of bs) { const d = Math.hypot(q[1] - X, q[2] - Z); if (d < bd) { bd = d; b = q; } }
  const bx = b && bd < H ? b[1] : X, bz = b && bd < H ? b[2] : Z, RR = 19.8, RW = 2.4, lim = (v, c) => Math.max(c - H + 4, Math.min(c + H - 4, v));
  const ring = { x0: lim(bx - RR, X), x1: lim(bx + RR, X), z0: lim(bz - RR, Z), z1: lim(bz + RR, Z), hw: RW }, plots = [], links = [];
  const inRing = (x, z) => x > ring.x0 && x < ring.x1 && z > ring.z0 && z < ring.z1, onRing = (x, z) => { const cx = Math.max(ring.x0, Math.min(ring.x1, x)), cz = Math.max(ring.z0, Math.min(ring.z1, z)); return [cx, cz]; };
  const fields = (M.fields || []).filter((f) => Math.abs(f[0] - X) < H && Math.abs(f[1] - Z) < H);
  for (const f of fields) { plots.push({ t: 'strip', x: f[0], z: f[1], w: 31, d: 13, rot: 0 }); const c = onRing(f[0], f[1]); links.push([f[0], f[1], c[0], c[1]]); }
  for (const r of T.roads) { if (r.strip) continue; const p = r.pts, n = p.length >> 1; let run = null; const flush = () => { if (run && run.length > 3) links.push(run); run = null; };
    for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1], inside = Math.abs(x - X) < H + 5 && Math.abs(z - Z) < H + 5 && !inRing(x, z); if (!inside) { if (run && inRing(x, z)) run.push(x, z); flush(); continue; } if (!run) { run = []; if (i && inRing(p[i * 2 - 2], p[i * 2 - 1])) run.push(p[i * 2 - 2], p[i * 2 - 1]); } run.push(x, z); } flush();
    for (const e of [0, n - 1]) { const x = p[e * 2], z = p[e * 2 + 1]; if (Math.abs(x - X) < H - 1 && Math.abs(z - Z) < H - 1 && !inRing(x, z)) { const c = onRing(x, z); if (Math.hypot(c[0] - x, c[1] - z) > 1) links.push([x, z, c[0], c[1]]); } } }
  const starts = (M.start || []).filter((q) => Math.abs(q[1] - X) < H && Math.abs(q[2] - Z) < H).map((q) => ({ x: q[1], z: q[2] }));
  for (const q of M.piles || []) if (Math.abs(q[0] - X) < H && Math.abs(q[1] - Z) < H) starts.push({ x: q[0], z: q[1] });
  const near = (x, z, w, d) => { for (const l of links) for (let i = 0; i + 3 < l.length; i += 2) { const L = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]), n = Math.ceil(L) + 1; for (let k = 0; k <= n; k++) if (Math.abs(l[i] + (l[i + 2] - l[i]) * k / n - x) < w + 2.6 && Math.abs(l[i + 1] + (l[i + 3] - l[i + 1]) * k / n - z) < d + 2.6) return true; } return false; };
  const free = (x, z, w, d) => Math.abs(x - X) + w < H - 0.8 && Math.abs(z - Z) + d < H - 0.8 && !(x + w > ring.x0 - RW - 0.2 && x - w < ring.x1 + RW + 0.2 && z + d > ring.z0 - RW - 0.2 && z - d < ring.z1 + RW + 0.2) && !plots.some((q) => Math.abs(q.x - x) < q.w / 2 + w + 1.4 && Math.abs(q.z - z) < q.d / 2 + d + 1.4) && !starts.some((q) => Math.abs(q.x - x) < w + 6 && Math.abs(q.z - z) < d + 6) && !near(x, z, w, d);
  for (const [t, w, d, ux, uz] of [['pad', 8.8, 8.8, -1, 0.2], ['motor', 9, 14, -1, -0.8], ['motor', 16, 9, -0.6, 1], ['hard', 11, 9, 1, 0.3], ['hard', 9, 8, 0.7, 1], ['hard', 8, 6, 0.6, -1]]) {
    let best = null, bs2 = 1e9; for (const [a, c] of t === 'pad' ? [[w, d]] : [[w, d], [d, w]]) for (let z = Z - H; z <= Z + H; z += 1) for (let x = X - H; x <= X + H; x += 1) { if (!free(x, z, a / 2, c / 2)) continue; const l = Math.hypot(ux, uz), px = bx + ux / l * 31, pz = bz + uz / l * 31, sc = Math.hypot(x - px, z - pz) + (a === w ? 0 : 1.5); if (sc < bs2) { bs2 = sc; best = { t, x, z, w: a, d: c, rot: 0 }; } }
    if (best && bs2 < 34) { const c = onRing(best.x, best.z), along = Math.abs(c[0] - best.x) > Math.abs(c[1] - best.z); plots.push(best); best.gate = c; best.long = along; } }
  return { bx, bz, ring, plots, links, starts, inRing };
}
/** the building areas [key, x, z, side]: listed by the mission, or one square round the headquarters */
export function yardAreas(M) {
  if (!M) return []; if (M.areas && M.areas.length) return M.areas; if (!M.player || M.geo || M.op) return [];
  // the largest square round the headquarters that leaves a free strip to every town (22: half a town with its ring road, 3: the fence)
  const N = M.size || 240, [px, pz] = M.player, BR = borders(M), civ = (M.towns || []).map((t) => [t[0], t[1], 22]).concat((M.vill || []).map((t) => [t[0], t[1], 20])); let best = null;
  for (let s = 72; s >= 48 && !best; s -= 4) { const h = s / 2, m = Math.min(h - 20, 14); for (let a = -m; a <= m; a += 2) for (let b = -m; b <= m; b += 2) { const x = Math.max(h + 4, Math.min(N - h - 4, px + a)), z = Math.max(h + 4, Math.min(N - h - 4, pz + b)); if (civ.some((t) => Math.max(Math.abs(t[0] - x), Math.abs(t[1] - z)) < t[2] + h + 3 + 5)) continue; if (BR && [-1, -0.5, 0, 0.5, 1].some((k) => [[k, -1], [k, 1], [-1, k], [1, k]].some(([u, v]) => BR.side(x + u * (h + 9), z + v * (h + 9)) !== 'il'))) continue; const d = Math.hypot(x - px, z - pz); if (!best || d < best[0]) best = [d, x, z, s]; } }
  return best ? [['hq', best[1], best[2], best[3]]] : [['hq', px, pz, 48]];
}
/** the base yards, each with a picture of its own (paintYards) */
export const yardTiles = (T) => yardAreas(T.mission).map((area) => ({ area, cx: area[1], cz: area[2] }));
/** how hard the ground is at a point of a yard: 1 on asphalt, concrete or their edge (nothing grows or is stacked there) */
export function yardHard(plan, x, z, m = 0) {
  const r = plan.ring, dx = Math.max(r.x0 - x, x - r.x1), dz = Math.max(r.z0 - z, z - r.z1), d = Math.max(dx, dz); if (Math.abs(d) < r.hw + 0.5 + m || (d < 0 && Math.hypot(x - plan.bx, z - plan.bz) < 17.8)) return true;
  for (const q of plan.plots) if (Math.abs(q.x - x) < q.w / 2 + 0.5 + m && Math.abs(q.z - z) < q.d / 2 + 0.5 + m) return true;
  for (const q of plan.plots) if (q.gate) { const g = q.gate, h = q.long; if (h ? Math.abs(z - q.z) < 2.2 + m && (x - q.x) * (x - g[0]) < 0 : Math.abs(x - q.x) < 2.2 + m && (z - q.z) * (z - g[1]) < 0) return true; }
  for (const l of plan.links) for (let i = 0; i + 3 < l.length; i += 2) { const a = l[i], b = l[i + 1], c = l[i + 2] - a, e = l[i + 3] - b, L = c * c + e * e || 1, t = Math.max(0, Math.min(1, ((x - a) * c + (z - b) * e) / L)); if (Math.hypot(x - a - c * t, z - b - e * t) < 2.7 + m) return true; }
  return false;
}
// The picture of the yards: one row per base, two tiles side by side.  Left: red asphalt, green concrete, blue paint.  Right: red bare earth,
// green dark marks (tyres, oil, joints, damp), blue kerb and drain. Colours, grain and relief come from the scanned ground in the shader.
export function paintYards(T, res) {
  const ys = yardTiles(T); if (!ys.length) return null; const TILE = Math.max(...ys.map((y) => y.area[3])) + 12, cv = document.createElement('canvas'); cv.width = res * 2; cv.height = res * ys.length; const g = cv.getContext('2d'), k = res / TILE;
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  ys.forEach((y, row) => {
    const P = yardPlan(T, y.area), [, X, Z, S] = y.area, r = P.ring; let s = (row * 7919 + 13) >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const tile = (i, f) => { g.save(); g.beginPath(); g.rect(i * res, row * res, res, res); g.clip(); g.translate(i * res + res / 2, row * res + res / 2); g.scale(k, k); g.translate(-y.cx, -y.cz); g.lineJoin = 'round'; f(); g.restore(); };
    const C = (a, b, c) => `rgb(${a * 255 | 0},${b * 255 | 0},${c * 255 | 0})`, add = (f) => { g.globalCompositeOperation = 'lighter'; f(); g.globalCompositeOperation = 'source-over'; };
    const ringPath = (o, rad) => { g.beginPath(); g.roundRect(r.x0 - o, r.z0 - o, r.x1 - r.x0 + 2 * o, r.z1 - r.z0 + 2 * o, rad); }, soft = (w) => { g.filter = w ? `blur(${(w * k).toFixed(1)}px)` : 'none'; };
    const line = (p, w, c, cap = 'butt') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.stroke(); };
    const drive = (q) => q.gate ? (q.long ? [q.x + Math.sign(q.gate[0] - q.x) * (q.w / 2 - 0.2), q.z, q.gate[0], q.z] : [q.x, q.z + Math.sign(q.gate[1] - q.z) * (q.d / 2 - 0.2), q.x, q.gate[1]]) : null, rect = (q, m, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(q.x - q.w / 2 - m, q.z - q.d / 2 - m, q.w + 2 * m, q.d + 2 * m, 0.7 + Math.max(0, m)); g.fill(); };
    const blob = (x, z, a, c) => { const h = g.createRadialGradient(x, z, 0, x, z, a); h.addColorStop(0, c); h.addColorStop(0.45, c); h.addColorStop(1, '#000'); g.fillStyle = h; g.beginPath(); g.arc(x, z, a, 0, 7); g.fill(); };
    const roads = (w, c) => { for (const l of P.links) line(l, w, c, 'round'); for (const q of P.plots) { const d = drive(q); if (d) line(d, Math.min(w, 4.4), c); } g.strokeStyle = c; g.lineWidth = w; ringPath(0, 4); g.stroke(); };
    // the middle line of a side road ends before the ring and does not run through a hard plot
    const done = [], clipRing = (l) => { const out = []; let run = []; const end = () => { if (run.length > 5) out.push(run); run = []; }; for (let i = 0; i + 3 < l.length; i += 2) { const L = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]), n = Math.max(1, Math.ceil(L / 0.8)); for (let k = 0; k < n; k++) { const x = l[i] + (l[i + 2] - l[i]) * k / n, z = l[i + 1] + (l[i + 3] - l[i + 1]) * k / n; if ((x > r.x0 - 4 && x < r.x1 + 4 && z > r.z0 - 4 && z < r.z1 + 4) || P.plots.some((q) => Math.abs(q.x - x) < q.w / 2 + 1 && Math.abs(q.z - z) < q.d / 2 + 1)) end(); else if (done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4.2)) end(); else run.push(x, z); } } end(); for (const c of out) for (let i = 0; i < c.length; i += 2) done.push([c[i], c[i + 1]]); return out; };
    const RD = r.hw * 2;
    tile(0, () => {
      for (const q of P.plots) rect(q, q.t === 'strip' ? 0.7 : 0, q.t === 'hard' || q.t === 'pad' || q.t === 'strip' ? C(0, 1, 0) : C(1, 0, 0));
      for (const q of P.plots) if (q.t === 'pad') rect({ x: q.x, z: q.z, w: q.w - 1.4, d: q.d - 1.4 }, 0, C(1, 0, 0));      // (asphalt inside a concrete rim: olive vehicles stand out on it)
      for (const q of P.plots) if (q.t === 'strip') rect({ x: q.x, z: q.z, w: q.w - 1, d: q.d - 2.4 }, 0, C(1, 0, 0));
      roads(RD, C(1, 0, 0));
      const main = Math.hypot(P.bx - T.mission.player[0], P.bz - T.mission.player[1]) < 3;      // (only the headquarters has a forecourt; elsewhere the middle stays open for what is built there)
      if (main) { g.fillStyle = C(0, 1, 0); g.beginPath(); g.roundRect(P.bx - 14.8, P.bz - 14.8, 29.6, 29.6, 1); g.fill(); for (const [a, b] of [[0, 1], [1, 0]]) line([P.bx + a * 14, P.bz + b * 14, P.bx + a * 18, P.bz + b * 18], 5, C(0, 1, 0)); }      // the forecourt of the main building
      add(() => {      // paint: centre dashes, edge lines at the corners, bays, the landing circle, runway marks
        const W = C(0, 0, 0.95); g.setLineDash([1.5, 2.1]); g.strokeStyle = W; g.lineWidth = 0.15; ringPath(0, 4); g.stroke(); for (const l of P.links) for (const c of clipRing(l)) line(c, 0.15, W); g.setLineDash([]);
        for (const o of [-r.hw + 0.32, r.hw - 0.32]) { g.strokeStyle = C(0, 0, 0.6); g.lineWidth = 0.1; ringPath(o, 4 + o); g.stroke(); }
        for (const q of P.plots) { const w = q.w / 2, d = q.d / 2;
          if (q.t === 'pad') { g.strokeStyle = W; g.lineWidth = 0.32; g.beginPath(); g.arc(q.x, q.z, w - 0.9, 0, 7); g.stroke(); for (const u of [-1, 1]) line([q.x + u, q.z - 1.5, q.x + u, q.z + 1.5], 0.42, W); line([q.x - 1, q.z, q.x + 1, q.z], 0.4, W); g.strokeStyle = C(0, 0, 0.7); g.lineWidth = 0.14; g.strokeRect(q.x - w + 0.35, q.z - d + 0.35, 2 * w - 0.7, 2 * d - 0.7); }
          if (q.t === 'motor') { const L = q.w > q.d, a = L ? w : d, c = L ? d : w; for (let u = -a + 0.5; u <= a - 0.4; u += (2 * a - 1) / Math.max(2, Math.round((2 * a - 1) / 3.2))) { const far = (L ? P.bz > q.z : P.bx > q.x) ? -1 : 1, v0 = far * (c - 0.3), v1 = far * (c - 5.4); L ? line([q.x + u, q.z + v0, q.x + u, q.z + v1], 0.14, W) : line([q.x + v0, q.z + u, q.x + v1, q.z + u], 0.14, W); } }
          if (q.t === 'strip') { g.setLineDash([1.8, 1.8]); line([q.x - w + 2.6, q.z, q.x + w - 2.6, q.z], 0.2, W); g.setLineDash([]); for (const e of [-1, 1]) for (let v = -1.8; v <= 1.9; v += 0.72) line([q.x + e * (w - 1), q.z + v, q.x + e * (w - 2.3), q.z + v], 0.3, W); } }
        if (main) for (const [a, b] of [[0, 1], [1, 0]]) for (let v = -2; v <= 2; v += 0.8) line([P.bx + a * 17.6 + b * v, P.bz + b * 17.6 + a * v, P.bx + a * 21.8 + b * v, P.bz + b * 21.8 + a * v], 0.36, C(0, 0, 0.85));      // crossings in front of the doors
      });
    });
    tile(1, () => { add(() => {
      soft(0.9); roads(RD + 2.6, C(0.62, 0, 0)); for (const q of P.plots) rect(q, 0.9, C(0.6, 0, 0)); soft(0);                       // worn verges
      for (let i = 0; i < 26; i++) { const x = X + (rnd() - 0.5) * (S - 4), z = Z + (rnd() - 0.5) * (S - 4); blob(x, z, 2 + 4.5 * rnd(), C(0.3 + 0.45 * rnd(), 0, 0)); }      // bare patches in the grass
      for (const q of P.starts) blob(q.x, q.z, 8.5, C(0.9, 0, 0));
      for (let e = 0; e < 4; e++) { const a = [X - S / 2 + 3, Z - S / 2 + 3, X + S / 2 - 3, Z + S / 2 - 3], c = [[a[0], a[1], a[2], a[1]], [a[2], a[1], a[2], a[3]], [a[2], a[3], a[0], a[3]], [a[0], a[3], a[0], a[1]]][e]; for (const o of [-0.55, 0.55]) { soft(0.12); const h = e % 2; line([c[0] + (h ? o : 0), c[1] + (h ? 0 : o), c[2] + (h ? o : 0), c[3] + (h ? 0 : o)], 0.5, C(0.7, 0, 0)); } }      // the patrol track along the fence
      // where vehicles and people cut across the grass: pairs of ruts in wide curves, narrow footpaths, turning places
      const inY = (x) => Math.max(X - S / 2 + 4, Math.min(X + S / 2 - 4, x)), inZ = (z) => Math.max(Z - S / 2 + 4, Math.min(Z + S / 2 - 4, z));
      const spots = [...P.plots.map((q) => [q.x + (rnd() - 0.5) * q.w, q.z + (rnd() - 0.5) * q.d]), ...P.starts.map((q) => [q.x, q.z]), [r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
      for (let n = 0; n < 16; n++) { const a = spots[n % spots.length], ang = rnd() * 6.283, L = 14 + 16 * rnd(), bx = inY(a[0] + Math.cos(ang) * L), bz = inZ(a[1] + Math.sin(ang) * L), cx = inY((a[0] + bx) / 2 + (rnd() - 0.5) * 16), cz = inZ((a[1] + bz) / 2 + (rnd() - 0.5) * 16), w = 0.62, nx = -Math.sin(ang) * w, nz = Math.cos(ang) * w, e = 0.55 + 0.4 * rnd();
        soft(0.55); g.strokeStyle = C(e * 0.45, 0, 0); g.lineWidth = 2.1; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(cx, cz, bx, bz); g.stroke();
        soft(0.09); for (const o of [-1, 1]) { g.strokeStyle = C(e * 0.6, 0.2 + 0.14 * rnd(), 0); g.lineWidth = 0.42; g.beginPath(); g.moveTo(a[0] + nx * o, a[1] + nz * o); g.quadraticCurveTo(cx + nx * o, cz + nz * o, bx + nx * o, bz + nz * o); g.stroke(); } }
      soft(0.18); for (let n = 0; n < 6; n++) { const a = spots[(n * 5 + 2) % spots.length], b = spots[(n * 3 + 1) % spots.length]; g.strokeStyle = C(0.62, 0, 0); g.lineWidth = 0.7; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + b[0]) / 2 + (rnd() - 0.5) * 14, (a[1] + b[1]) / 2 + (rnd() - 0.5) * 14, b[0], b[1]); g.stroke(); }
      soft(0);
      const J = C(0, 0.3, 0), seam = (q, st) => { for (let u = st; u < q.w - 0.5; u += st) line([q.x - q.w / 2 + u, q.z - q.d / 2, q.x - q.w / 2 + u, q.z + q.d / 2], 0.09, J); for (let v = st; v < q.d - 0.5; v += st) line([q.x - q.w / 2, q.z - q.d / 2 + v, q.x + q.w / 2, q.z - q.d / 2 + v], 0.09, J); };
      for (const q of P.plots) if (q.t !== 'motor') seam(q, 2.9); if (Math.hypot(P.bx - T.mission.player[0], P.bz - T.mission.player[1]) < 3) seam({ x: P.bx, z: P.bz, w: 23.2, d: 23.2 }, 2.9);
      // tyre marks: from the ring into every plot and round the corners of the ring, in pairs; oil where vehicles stand
      soft(0.05); const pair = (f, c) => { for (const o of [-0.62, 0.62]) { g.strokeStyle = c; g.lineWidth = 0.34; g.beginPath(); f(o); g.stroke(); } };
      for (const q of P.plots) { if (!q.gate) continue; for (let n = 0; n < 3; n++) { const a = (rnd() - 0.5) * 2, u = (rnd() - 0.5) * (q.w - 3), v = (rnd() - 0.5) * (q.d - 3), sd = rnd() < 0.5 ? -9 : 9, gx = q.gate[0], gz = q.gate[1]; pair((o) => { if (q.long) { g.moveTo(gx + a + o, q.z + sd); g.quadraticCurveTo(gx + a + o, q.z + a + o, q.x + u, q.z + v + o); } else { g.moveTo(q.x + sd, gz + a + o); g.quadraticCurveTo(q.x + a + o, gz + a + o, q.x + u + o, q.z + v); } }, C(0, 0.09 + 0.09 * rnd(), 0)); } }
      for (let n = 0; n < 3; n++) for (const o of [-1.6 + n * 0.25, -0.65 - n * 0.2, 0.7 + n * 0.2, 1.75 - n * 0.2]) { g.strokeStyle = C(0, 0.09, 0); g.lineWidth = 0.42; ringPath(o, 4 + o); g.stroke(); }
      for (let n = 0; n < 9; n++) { const c = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]][n % 4], a = rnd() * 6.283, R = 3 + 4 * rnd(); pair((o) => g.arc(c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, R + o, a + 2.2, a + 3.6 + rnd()), C(0, 0.1 + 0.08 * rnd(), 0)); }
      soft(0); for (const q of P.plots) for (let n = 0; n < (q.t === 'motor' ? 16 : 6); n++) blob(q.x + (rnd() - 0.5) * (q.w - 1), q.z + (rnd() - 0.5) * (q.d - 1), 0.3 + 0.9 * rnd() * rnd(), C(0, 0.25 + 0.4 * rnd(), 0));
      for (let n = 0; n < 40; n++) { const e = n % 4, t = rnd(), o = (rnd() - 0.5) * 2.8, x = e % 2 ? (e > 1 ? r.x0 : r.x1) + o : r.x0 + t * (r.x1 - r.x0), z = e % 2 ? r.z0 + t * (r.z1 - r.z0) : (e > 1 ? r.z1 : r.z0) + o; blob(x, z, 0.3 + 1.1 * rnd() * rnd(), C(0, 0.2 + 0.35 * rnd(), 0)); }
      });
      // kerbs on both sides of the ring, a drain outside it
      add(() => { g.strokeStyle = C(0, 0, 1); g.lineWidth = 0.34; for (const o of [-r.hw - 0.1, r.hw + 0.1]) { ringPath(o, 4 + o); g.stroke(); } for (const q of P.plots) if (q.t === 'motor') { g.lineWidth = 0.22; g.strokeRect(q.x - q.w / 2 - 0.1, q.z - q.d / 2 - 0.1, q.w + 0.2, q.d + 0.2); } g.strokeStyle = C(0, 0, 0.6); g.lineWidth = 0.5; ringPath(r.hw + 1.05, 5 + r.hw); g.stroke(); });
      g.strokeStyle = '#009000'; g.lineWidth = 0.2; ringPath(r.hw + 1.05, 5 + r.hw); g.stroke();
    });
  });
  return { canvas: cv, n: ys.length, tile: TILE };
}

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
// the street map: red = asphalt (a little less than full: patches, darker still: covers), blue = pavement slabs (full blue = kerb, blue
// + full green: trodden earth, half as strong: earth and grass mixed), red + green = paint, green alone = lawn. One tile per city, three by three.
export function paintStreets(T, res) {
  const cities = T.cities, TILE = frameCities(cities), n = Math.ceil(Math.sqrt(cities.length)), cv = document.createElement('canvas'); cv.width = cv.height = n * res;
  const g = cv.getContext('2d'), k = res / TILE, LAWN = '#00c000', SLAB = '#000090', KERB = '#0000ff', ROAD = '#ff0000', PAINT = '#ffff00', PATCH = '#d40000', EARTH = '#00ffff', TROD = '#004a4a', LID = '#a80000'; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  cities.forEach((ct, ci) => {
    const pl = ct.plan, S = ct.streets, LAWN = (pl.small ? ct.bare : pl.z > 480) ? '#005400' : '#00c000'; g.save();   // no lawns in Be'er Sheva, Eilat and the dry small maps: trodden earth
    g.beginPath(); g.rect(ci % n * res, (ci / n | 0) * res, res, res); g.clip();
    g.translate(ci % n * res + res / 2, (ci / n | 0) * res + res / 2); g.scale(k, k); g.translate(-ct.cx, -ct.cz); g.lineJoin = 'round';
    const line = (pts, w, col, cap = 'butt') => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = cap; g.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[0], pts[1]); g.stroke(); };
    const box = (f, u0, v0, u1, v1, col) => { g.fillStyle = col; g.beginPath(); [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => { const p = local(f, u, v); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.fill(); };
    // a street reaches the far side of the one it ends at; an open end stops square, closed off by the pavement
    const ends = (s, over) => { const p = Array.from(s.pts), m = p.length, e = [0, 1].map((q) => { const i = q ? (m >> 1) - 1 : 0; let j = null; for (const J of ct.meets) for (const r of J.arms) if (r[0] === s && Math.abs(r[1] - i) < 3) j = J.arms.find((o) => o[0] !== s)[0]; return over(j); }), d0 = dir(p, 0), d1 = dir(p, (m >> 1) - 1); p.unshift(p[0] - d0[0] * e[0], p[1] - d0[1] * e[0]); p.push(p[m] + d1[0] * e[1], p[m + 1] + d1[1] * e[1]); return p; };
    const patch = (x, z, r0, col) => { g.fillStyle = col; g.beginPath(); for (let a = 0; a < 16; a++) { const b = a / 16 * Math.PI * 2, r = r0 * (0.92 + 0.26 * hash(a + x, z)); g.lineTo(x + Math.cos(b) * r, z + Math.sin(b) * r); } g.closePath(); g.fill(); };
    // the ground inside the town: trodden, half paved courtyards up to the green belt
    const vill = !!pl.vill, small = !!pl.small, alley = (s) => vill && s.w < 3.5;      // (a village has no kerbs and no paint: old asphalt between earth shoulders, and tracks)
    if (vill) for (const [o, c] of [[1.3, '#003030'], [0.6, '#003c3c'], [0, TROD]]) { for (const s of S) line(s.pts, halfRoad(s.w) * 2 + 3 + o * 2, c, 'round'); for (const l of pl.lots) patch(l.x, l.z, 5.1 + o, c); }      // (from outside in: trodden ground has no edge)
    else if (ct.zone && !small) { g.beginPath(); ct.zone.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = '#005800'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 18; g.stroke(); }
    else if (!ct.dry) for (const s of S) line(ends(s, (j) => 2), halfStreet(s.w) * 2 + (small ? 11 : 15), '#005400', small ? 'round' : 'butt');
    for (const q of ct.low || []) { box(q, -q.w / 2 - 0.9, -q.d / 2 - 0.9, q.w / 2 + 0.9, q.d / 2 + 1.1, SLAB); if (((q.x * 7 + q.z * 3) | 0) % 5 < 2) box(q, -q.w / 2 - 0.9, -q.d / 2 - 2.4, q.w / 2 + 0.9, -q.d / 2 - 0.7, LAWN); }
    // yards: a lawn round every building, a path from its door to the street
    // (a small town: only every second garden is watered, the ground of the others is trodden; the path goes to the nearest street)
    if (small) for (const l of pl.lots) { if (!vill) { const q = (ct.plots || []).find((o) => o.l === l), [a, b, c, d] = q ? q.d : [4.2, 4.2, 4.2, 4.2]; box(l, -a, -c, b, d, hash(l.x, l.z) < 0.6 ? LAWN : TROD); box(l, -3.6, -3.6, 3.6, 3.6, SLAB); }
      let b = null, m = 9; for (const s of S) for (let i = 0; i < s.pts.length; i += 2) { const q = Math.hypot(s.pts[i] - l.x, s.pts[i + 1] - l.z); if (q < m) { m = q; b = [s.pts[i], s.pts[i + 1]]; } } if (b) line([l.x, l.z, ...b], vill ? 2 : 1.4, vill ? TROD : SLAB); }
    else for (const l of pl.lots) { const [w, d] = lotSize(l); box(l, -w / 2 - 1.5, -d / 2 - 1.8, w / 2 + 1.5, d / 2 + 2, LAWN); if (l.k[0] === 'c') box(l, -w / 2 - 0.7, -d / 2 - 0.7, w / 2 + 0.7, d / 2 + 2, SLAB); box(l, -0.7, d / 2 - 0.5, 0.7, d / 2 + 2.6, SLAB); }
    for (const f of ct.fill) { const w = f.w / 2, d = f.d / 2;
      // the middle of a place: in a village an open patch of earth, in a town a small green with a path across it and a paved ring
      if (f.t === 'plaza') { if (vill) { patch(f.x, f.z, f.w / 1.7 + 0.8, '#003c3c'); patch(f.x, f.z, f.w / 1.7, EARTH); continue; }
        box(f, -w, -d, w, d, KERB); box(f, -w + 0.22, -d + 0.22, w - 0.22, d - 0.22, SLAB); box(f, -w + 1, -d + 1, w - 1, d - 1, LAWN); box(f, -0.6, -d, 0.6, d, SLAB); box(f, -w, -0.6, w, 0.6, SLAB); g.fillStyle = SLAB; g.beginPath(); g.arc(f.x, f.z, w * 0.5, 0, 7); g.fill(); continue; }
      if (f.t === 'hall') { box(f, -w, -d, w, d, LAWN); box(f, -w + 0.4, -d + 0.4, w - 0.4, d, SLAB); continue; }
      if (vill && f.t === 'cars') { box(f, -w, -d, w, d + 1, EARTH); continue; }
      if (f.t === 'cars') { box(f, -w, -d, w, d, KERB); box(f, -w + 0.25, -d + 0.25, w - 0.25, d - 0.25, ROAD); }
      else { box(f, -w, -d, w, d, LAWN); if (f.t !== 'garden') { box(f, -0.6, -d, 0.6, d + 0.3, SLAB); box(f, -w, -0.6, w, 0.6, SLAB); g.fillStyle = SLAB; g.beginPath(); g.arc(f.x, f.z, f.t === 'square' ? 2.6 : 1.7, 0, 7); g.fill(); } else box(f, -0.45, 0, 0.45, d + 0.3, SLAB); } }
    if (ct.prom && ct.prom.length > 3) { line(ct.prom, ct.promW + 0.5, KERB); line(ct.prom, ct.promW, SLAB); }
    for (const y of ct.yards || []) if (y.t === 'court') { box(y, -y.w / 2, -y.d / 2, y.w / 2, y.d / 2, SLAB); box(y, -y.w / 2 + 0.8, -0.5, y.w / 2 - 0.8, 0.5, LAWN); } else { box(y, -y.w / 2, -y.d / 2, y.w / 2, y.d / 2, KERB); box(y, -y.w / 2 + 0.2, -y.d / 2 + 0.2, y.w / 2 - 0.2, y.d / 2 - 0.2, ROAD); for (let u = -y.w / 2 + 0.7; u <= y.w / 2 - 0.6; u += 1.45) box(y, u - 0.06, -y.d / 2 + 0.4, u + 0.06, y.d / 2 - 0.4, PAINT); }
    for (const q of ct.drives || []) { line([q.x, q.z, q.tx, q.tz], 1.9, SLAB); box(q, -1.05, -2.1, 1.05, 2.1, SLAB); }
    if (vill) for (const s of S) line(s.pts, halfRoad(s.w) * 2 + (alley(s) ? 0.3 : 1.2), EARTH, 'round');
    else { for (const s of S) line(ends(s, (j) => j ? halfStreet(j.w) : halfStreet(s.w) - halfRoad(s.w)), halfStreet(s.w) * 2, SLAB);
      for (const s of S) line(ends(s, (j) => j ? halfRoad(j.w) + 0.24 : 0.24), halfRoad(s.w) * 2 + 0.48, KERB); }
    for (const c of ct.links) line(c, vill ? 3 : 3.9, ROAD, 'round');                // country roads running in across the pavement
    if (!vill) for (const f of ct.fill) if (f.t === 'cars') { box(f, -1.5, f.d / 2 - 0.6, 1.5, f.d / 2 + 1.8, ROAD); }
    for (const s of S) if (!alley(s)) line(ends(s, (j) => j ? halfRoad(j.w) : 0), halfRoad(s.w) * 2, ROAD, vill ? 'round' : 'butt');
    // corners: the kerb turns with a small radius (first the kerb, then the asphalt inside it)
    if (!vill) for (const J of ct.meets) { const [[A, i], [B, j]] = J.arms, a = dir(A.pts, i), b = dir(B.pts, j), det = a[0] * b[1] - a[1] * b[0]; if (Math.abs(det) < 0.35) continue; const R = 1.7, na = A.pts.length >> 1, nb = B.pts.length >> 1;
      for (const [e, col] of [[0.24, KERB], [0, ROAD]]) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        if ((sa > 0 ? na - 1 - i : i) < 5 || (sb > 0 ? nb - 1 - j : j) < 5) continue; const ha = (halfRoad(B.w) + e) / Math.abs(det), hb = (halfRoad(A.w) + e) / Math.abs(det), x = J.x + a[0] * sa * ha + b[0] * sb * hb, z = J.z + a[1] * sa * ha + b[1] * sb * hb, r = R - e;
        g.fillStyle = col; g.beginPath(); g.moveTo(x - (a[0] * sa + b[0] * sb) * 0.3, z - (a[1] * sa + b[1] * sb) * 0.3); g.lineTo(x + a[0] * sa * r, z + a[1] * sa * r); g.quadraticCurveTo(x, z, x + b[0] * sb * r, z + b[1] * sb * r); g.fill();
      } }
    // what years of repairs leave: trenches and squares of newer asphalt, manhole covers and drains along the kerb
    for (const s of S) { if (alley(s)) continue; const p = s.pts, m = p.length >> 1, hw = halfRoad(s.w);
      for (let i = 3; i < m - 4; i++) { const h = hash(i + p[0], p[1]), h2 = hash(i * 3.1, p[0]), a = at(p, i), d = dir(p, i), quad = (u0, v0, u1, v1, col) => { g.fillStyle = col; g.beginPath(); [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], n) => { const x = a[0] + d[0] * u - d[1] * v, z = a[1] + d[1] * u + d[0] * v; n ? g.lineTo(x, z) : g.moveTo(x, z); }); g.fill(); };
        if (h < 0.018) quad(-0.7 - h2 * 1.6, -hw + 0.4 + h2 * hw * 0.8, 0.7 + h2 * 2, -hw + 1.5 + h2 * hw * 1.1, PATCH); else if (h < 0.034) quad(-0.3, -hw, 0.3, hw, PATCH); else if (h < 0.041) { const v = (h2 - 0.5) * hw; quad(-5, v - 0.3, 5, v + 0.3, PATCH); }
        else if (h > 0.93) { const v = (h2 < 0.5 ? -1 : 1) * hw * 0.42; g.fillStyle = LID; g.beginPath(); g.arc(a[0] - d[1] * v, a[1] + d[0] * v, 0.3, 0, 7); g.fill(); }
        if (!vill && i % 11 === 5) for (const sd of [-1, 1]) quad(-0.4, sd * (hw - 0.34), 0.4, sd * (hw - 0.04), LID); } }
    // paint: centre dashes, crossings and stop lines at the junctions, parking bays along the avenues and in the car parks
    // (the paint is sparse: arrows only on the avenues, short dashes, none in a small town. White marks everywhere made the street the loudest thing in the picture)
    if (!vill) for (const s of S) { const p = s.pts, m = p.length >> 1, hw = halfRoad(s.w), js = ct.meets.flatMap((J) => J.arms.filter((r) => r[0] === s).map((r) => [r[1], halfRoad(J.arms.find((o) => o[0] !== s)[0].w)]));
      const near = (i) => Math.min(99, ...js.map(([q, h]) => Math.abs(q - i) - h)), bar = (i, off, u, v, w) => { const o = Math.max(0, Math.min(m - 1, i)), q = at(p, o), d = dir(p, o), x = q[0] + d[0] * (i - o) - d[1] * off, z = q[1] + d[1] * (i - o) + d[0] * off; g.strokeStyle = PAINT; g.lineCap = 'butt'; g.lineWidth = w; g.beginPath(); g.moveTo(x - d[0] * u - -d[1] * v, z - d[1] * u - d[0] * v); g.lineTo(x + d[0] * u + -d[1] * v, z + d[1] * u + d[0] * v); g.stroke(); };
      for (let i = 1; i < m - 1; i++) { const e = near(i); if (!small && e > 5.4 && i % 6 === 1) bar(i, 0, 0.95, 0, 0.15); if (wide(s.w) && e > 5.6 && i % 3 === 0) for (const sd of [-1, 1]) bar(i, sd * (hw - 0.62), 0, 0.6, 0.13); }
      // turn arrows on the approach lanes
      for (const [q, h] of js) for (const sd of [-1, 1]) { const c = q + sd * (h + 7.2); if (c < 3 || c > m - 4 || !wide(s.w) || hash(c, q * 3.7) < 0.5) continue; const o = -sd * hw / 2, i = Math.round(c), a = at(p, i), d = dir(p, i), P = (u, v) => [a[0] - d[0] * sd * u - d[1] * (o + v), a[1] - d[1] * sd * u + d[0] * (o + v)], turn = hash(q, sd) < 0.5;
        g.fillStyle = PAINT; for (const poly of [[[-1.3, -0.11], [0.5, -0.11], [0.5, 0.11], [-1.3, 0.11]], turn ? [[0.5, -0.11], [0.5, sd * 0.62], [0.28, sd * 0.62], [0.28, 0.11]] : [[0.35, -0.42], [1.35, 0], [0.35, 0.42]], turn ? [[0.86, sd * 0.5], [0.39, sd * 1.15], [-0.08, sd * 0.5]] : null]) if (poly) { g.beginPath(); poly.forEach(([u, v], n) => { const t = P(u, v); n ? g.lineTo(t[0], t[1]) : g.moveTo(t[0], t[1]); }); g.fill(); } }
      for (const [q, h] of js) for (const sd of [-1, 1]) { const c = q + sd * (h + 2.9); if (c < 1 || c > m - 2 || small && s.w < 4.5 || js.some(([o]) => o !== q && Math.abs(o - c) < 6)) continue; for (let v = -hw + 0.35; v <= hw - 0.3; v += 0.62) bar(c, v, 0.75, 0, 0.32); bar(c + sd * 1.45, -sd * hw / 2, 0, hw / 2 - 0.15, 0.24); }
    }
    if (!vill) for (const f of ct.fill) if (f.t === 'cars') { g.strokeStyle = PAINT; g.lineWidth = 0.12; g.lineCap = 'butt'; for (let u = -f.w / 2 + 0.7; u <= f.w / 2 - 0.6; u += 1.45) { const a = local(f, u, -f.d / 2 + 0.35), b = local(f, u, -f.d / 2 + 2.9); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
    g.restore();
  });
  return { canvas: cv, side: n, tile: TILE };
}
