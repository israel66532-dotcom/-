// Streets of the planned cities (src/cities.js): where they meet and end, what fills the free ground between the buildings, and the street map,
// a picture per city that the ground material reads: kerbs, pavements, lane markings, crossings, parking bays, lawns. The materials themselves are
// the scanned ones of the ground; this file only says where each of them lies. trimStreets and fillBlocks are pure (generator), paintStreets needs a canvas.
import { BLDS } from './data.js';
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

// the ground plan of a base yard: concrete aprons on a grid wherever no road, strip or standing building is, one of them a car park, one a landing pad
export function yardPlan(T, area) {
  const [, X, Z, S] = area, PX = 15.5, PZ = 14.5, W = 12, D = 11, out = [], n = Math.floor((S - 4 + PX - W) / PX), m = Math.floor((S - 4 + PZ - D) / PZ), M = T.mission || {};
  const near = []; for (const r of T.roads) for (let i = 0; i < r.pts.length; i += 2) if (Math.abs(r.pts[i] - X) < S / 2 + 4 && Math.abs(r.pts[i + 1] - Z) < S / 2 + 4) near.push([r.pts[i], r.pts[i + 1], r.hw + 0.8]);
  const bad = (x, z) => Math.abs(x - X) + W / 2 > S / 2 - 1 || Math.abs(z - Z) + D / 2 > S / 2 - 1 || near.some((q) => Math.abs(q[0] - x) < W / 2 + q[2] && Math.abs(q[1] - z) < D / 2 + q[2]) || (M.fields || []).some((f) => Math.abs(f[0] - x) < W / 2 + 12.5 && Math.abs(f[1] - z) < D / 2 + 5) || out.some((o) => Math.abs(o.x - x) < W + 2 && Math.abs(o.z - z) < D + 2);
  for (const [ox, oz] of [[0, 0], [0, 4], [0, -4], [4, 0], [-4, 0], [6, 3], [-6, 3], [6, -3], [-6, -3]]) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = X + (i - (n - 1) / 2) * PX + ox, z = Z + (j - (m - 1) / 2) * PZ + oz; if (!bad(x, z)) out.push({ x, z, w: W, d: D, rot: 0, t: 'slab' }); }
  const edge = out.slice().sort((a, b) => Math.hypot(b.x - X, b.z - Z) - Math.hypot(a.x - X, a.z - Z) || a.x - b.x || a.z - b.z); if (edge[0]) edge[0].t = 'pad'; if (edge[2]) edge[2].t = 'cars';
  return { aprons: out, near };
}
/** the base yards as further tiles of the street map */
export const yardTiles = (T) => ((T.mission && T.mission.areas) || []).map((area) => ({ area, cx: area[1], cz: area[2] }));
function paintYard(T, area, box, line, g) {
  const { aprons, near } = yardPlan(T, area), [, X, Z] = area, SLAB = '#00004c', SEAM = '#000030', WORN = '#8c8c00';
  for (const a of aprons) {
    const w = a.w / 2, d = a.d / 2; box(a, -w, -d, w, d, SLAB); for (let u = -w + 4; u < w; u += 4) box(a, u - 0.1, -d, u + 0.1, d, SEAM); for (let v = -d + 3.67; v < d - 0.5; v += 3.67) box(a, -w, v - 0.1, w, v + 0.1, SEAM);
    if (a.t === 'pad') { g.strokeStyle = WORN; g.lineWidth = 0.4; g.beginPath(); g.arc(a.x, a.z, 4.3, 0, 7); g.stroke(); for (const u of [-1.3, 1.3]) box(a, u - 0.28, -2, u + 0.28, 2, WORN); box(a, -1.3, -0.26, 1.3, 0.26, WORN); }
    if (a.t === 'cars') for (const v of [-1, 1]) for (let u = -w + 0.6; u <= w - 0.4; u += 2.7) box(a, u - 0.1, v > 0 ? 0.9 : -d + 0.3, u + 0.1, v > 0 ? d - 0.3 : -0.9, WORN);
  }
  // wheel tracks from the roads through the yard to every apron: two pale-to-dark bands, laid over what is there
  g.globalCompositeOperation = 'lighter';
  for (const a of aprons) { let b = null, bd = 1e9; for (const q of near) { const l = Math.hypot(q[0] - a.x, q[1] - a.z); if (l < bd) { bd = l; b = q; } } if (!b) b = [X, Z];
    const h = Math.abs(b[0] - a.x) > Math.abs(b[1] - a.z), c = h ? [(a.x + b[0]) / 2, a.z] : [a.x, (a.z + b[1]) / 2];
    for (const o of [-0.75, 0.75]) { g.strokeStyle = '#740000'; g.lineWidth = 0.55; g.lineCap = 'round'; g.beginPath(); g.moveTo(b[0] + (h ? 0 : o), b[1] + (h ? o : 0)); g.quadraticCurveTo(c[0] + (h ? 0 : o), c[1] + (h ? o : 0), a.x + (h ? 0 : o), a.z + (h ? o : 0)); g.stroke(); } }
  g.globalCompositeOperation = 'source-over';
}

// the street map: red = asphalt, blue = pavement slabs (full blue = kerb), red + green = paint, green alone = lawn. One tile per city, three by three.
export function paintStreets(T, res) {
  const cities = T.cities, yards = yardTiles(T), TILE = Math.max(frameCities(cities), ...yards.map((y) => y.area[3] + 8)), n = Math.ceil(Math.sqrt(cities.length + yards.length)), cv = document.createElement('canvas'); cv.width = cv.height = n * res;
  const g = cv.getContext('2d'), k = res / TILE, LAWN = '#00c000', SLAB = '#000090', KERB = '#0000ff', ROAD = '#ff0000', PAINT = '#ffff00'; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  cities.concat(yards).forEach((ct, ci) => {
    const pl = ct.plan, S = ct.streets; g.save(); g.beginPath(); g.rect(ci % n * res, (ci / n | 0) * res, res, res); g.clip();
    g.translate(ci % n * res + res / 2, (ci / n | 0) * res + res / 2); g.scale(k, k); g.translate(-ct.cx, -ct.cz); g.lineJoin = 'round';
    const line = (pts, w, col, cap = 'butt') => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = cap; g.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[0], pts[1]); g.stroke(); };
    const box = (f, u0, v0, u1, v1, col) => { g.fillStyle = col; g.beginPath(); [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => { const p = local(f, u, v); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.fill(); };
    if (ct.area) { paintYard(T, ct.area, box, line, g); g.restore(); return; }
    // a street reaches the far side of the one it ends at; an open end stops square, closed off by the pavement
    const ends = (s, over) => { const p = Array.from(s.pts), m = p.length, e = [0, 1].map((q) => { const i = q ? (m >> 1) - 1 : 0; let j = null; for (const J of ct.meets) for (const r of J.arms) if (r[0] === s && Math.abs(r[1] - i) < 3) j = J.arms.find((o) => o[0] !== s)[0]; return over(j); }), d0 = dir(p, 0), d1 = dir(p, (m >> 1) - 1); p.unshift(p[0] - d0[0] * e[0], p[1] - d0[1] * e[0]); p.push(p[m] + d1[0] * e[1], p[m + 1] + d1[1] * e[1]); return p; };
    // the ground inside the town: trodden, half paved courtyards up to the green belt
    if (ct.zone) { g.beginPath(); ct.zone.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = '#005800'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 18; g.stroke(); }
    else if (!ct.dry) for (const s of S) line(ends(s, (j) => 2), halfStreet(s.w) * 2 + 15, '#005400');
    for (const q of ct.low || []) { box(q, -q.w / 2 - 0.9, -q.d / 2 - 0.9, q.w / 2 + 0.9, q.d / 2 + 1.1, SLAB); if (((q.x * 7 + q.z * 3) | 0) % 5 < 2) box(q, -q.w / 2 - 0.9, -q.d / 2 - 2.4, q.w / 2 + 0.9, -q.d / 2 - 0.7, LAWN); }
    // yards: a lawn round every building, a path from its door to the street
    for (const l of pl.lots) { const [w, d] = lotSize(l); box(l, -w / 2 - 1.5, -d / 2 - 1.8, w / 2 + 1.5, d / 2 + 2, LAWN); if (l.k[0] === 'c') box(l, -w / 2 - 0.7, -d / 2 - 0.7, w / 2 + 0.7, d / 2 + 2, SLAB); box(l, -0.7, d / 2 - 0.5, 0.7, d / 2 + 2.6, SLAB); }
    for (const f of ct.fill) { const w = f.w / 2, d = f.d / 2;
      if (f.t === 'cars') { box(f, -w, -d, w, d, KERB); box(f, -w + 0.25, -d + 0.25, w - 0.25, d - 0.25, ROAD); }
      else { box(f, -w, -d, w, d, LAWN); if (f.t !== 'garden') { box(f, -0.6, -d, 0.6, d + 0.3, SLAB); box(f, -w, -0.6, w, 0.6, SLAB); g.fillStyle = SLAB; g.beginPath(); g.arc(f.x, f.z, f.t === 'square' ? 2.6 : 1.7, 0, 7); g.fill(); } else box(f, -0.45, 0, 0.45, d + 0.3, SLAB); } }
    if (ct.prom && ct.prom.length > 3) { line(ct.prom, ct.promW + 0.5, KERB); line(ct.prom, ct.promW, SLAB); }
    for (const y of ct.yards || []) if (y.t === 'court') { box(y, -y.w / 2, -y.d / 2, y.w / 2, y.d / 2, SLAB); box(y, -y.w / 2 + 0.8, -0.5, y.w / 2 - 0.8, 0.5, LAWN); } else { box(y, -y.w / 2, -y.d / 2, y.w / 2, y.d / 2, KERB); box(y, -y.w / 2 + 0.2, -y.d / 2 + 0.2, y.w / 2 - 0.2, y.d / 2 - 0.2, ROAD); for (let u = -y.w / 2 + 0.7; u <= y.w / 2 - 0.6; u += 1.45) box(y, u - 0.06, -y.d / 2 + 0.4, u + 0.06, y.d / 2 - 0.4, PAINT); }
    for (const s of S) line(ends(s, (j) => j ? halfStreet(j.w) : halfStreet(s.w) - halfRoad(s.w)), halfStreet(s.w) * 2, SLAB);
    for (const s of S) line(ends(s, (j) => j ? halfRoad(j.w) + 0.24 : 0.24), halfRoad(s.w) * 2 + 0.48, KERB);
    for (const c of ct.links) line(c, 3.9, ROAD, 'round');                 // country roads running in across the pavement
    for (const f of ct.fill) if (f.t === 'cars') { box(f, -1.5, f.d / 2 - 0.6, 1.5, f.d / 2 + 1.8, ROAD); }
    for (const s of S) line(ends(s, (j) => j ? halfRoad(j.w) : 0), halfRoad(s.w) * 2, ROAD);
    // corners: the kerb turns with a small radius (first the kerb, then the asphalt inside it)
    for (const J of ct.meets) { const [[A, i], [B, j]] = J.arms, a = dir(A.pts, i), b = dir(B.pts, j), det = a[0] * b[1] - a[1] * b[0]; if (Math.abs(det) < 0.35) continue; const R = 1.7, na = A.pts.length >> 1, nb = B.pts.length >> 1;
      for (const [e, col] of [[0.24, KERB], [0, ROAD]]) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        if ((sa > 0 ? na - 1 - i : i) < 5 || (sb > 0 ? nb - 1 - j : j) < 5) continue; const ha = (halfRoad(B.w) + e) / Math.abs(det), hb = (halfRoad(A.w) + e) / Math.abs(det), x = J.x + a[0] * sa * ha + b[0] * sb * hb, z = J.z + a[1] * sa * ha + b[1] * sb * hb, r = R - e;
        g.fillStyle = col; g.beginPath(); g.moveTo(x - (a[0] * sa + b[0] * sb) * 0.3, z - (a[1] * sa + b[1] * sb) * 0.3); g.lineTo(x + a[0] * sa * r, z + a[1] * sa * r); g.quadraticCurveTo(x, z, x + b[0] * sb * r, z + b[1] * sb * r); g.fill();
      } }
    // paint: centre dashes, crossings and stop lines at the junctions, parking bays along the avenues and in the car parks
    for (const s of S) { const p = s.pts, m = p.length >> 1, hw = halfRoad(s.w), js = ct.meets.flatMap((J) => J.arms.filter((r) => r[0] === s).map((r) => [r[1], halfRoad(J.arms.find((o) => o[0] !== s)[0].w)]));
      const near = (i) => Math.min(99, ...js.map(([q, h]) => Math.abs(q - i) - h)), bar = (i, off, u, v, w) => { const o = Math.max(0, Math.min(m - 1, i)), q = at(p, o), d = dir(p, o), x = q[0] + d[0] * (i - o) - d[1] * off, z = q[1] + d[1] * (i - o) + d[0] * off; g.strokeStyle = PAINT; g.lineCap = 'butt'; g.lineWidth = w; g.beginPath(); g.moveTo(x - d[0] * u - -d[1] * v, z - d[1] * u - d[0] * v); g.lineTo(x + d[0] * u + -d[1] * v, z + d[1] * u + d[0] * v); g.stroke(); };
      for (let i = 1; i < m - 1; i++) { const e = near(i); if (e > 5.4 && i % 4 === 1) bar(i, 0, 0.95, 0, 0.17); if (wide(s.w) && e > 5.6 && i % 3 === 0) for (const sd of [-1, 1]) bar(i, sd * (hw - 0.62), 0, 0.6, 0.11); }
      for (const [q, h] of js) for (const sd of [-1, 1]) { const c = q + sd * (h + 2.9); if (c < 1 || c > m - 2 || js.some(([o]) => o !== q && Math.abs(o - c) < 6)) continue; for (let v = -hw + 0.35; v <= hw - 0.3; v += 0.62) bar(c, v, 0.75, 0, 0.32); bar(c + sd * 1.45, -sd * hw / 2, 0, hw / 2 - 0.15, 0.24); }
    }
    for (const f of ct.fill) if (f.t === 'cars') { g.strokeStyle = PAINT; g.lineWidth = 0.12; g.lineCap = 'butt'; for (let u = -f.w / 2 + 0.7; u <= f.w / 2 - 0.6; u += 1.45) { const a = local(f, u, -f.d / 2 + 0.35), b = local(f, u, -f.d / 2 + 2.9); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
    g.restore();
  });
  return { canvas: cv, side: n, tile: TILE };
}
