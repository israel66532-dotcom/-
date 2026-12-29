// Own paint for models whose pictures cannot be used (flat colours only, or third party photographs):
// the paint is projected straight down onto the model and the details that give it scale (panel joints, wear, streaks,
// soft shading in hollows) are generated here. Everything that is not paint (glass, tyres, nozzles) gets a flat swatch.
import { solid, inpaint } from './tex.mjs';
import { bounds } from './lib.mjs';
import { triCtx } from './kit.mjs';

const hash = (x, y, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const smooth = t => t * t * (3 - 2 * t);
function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi), a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
export function fbm(x, y, s = 0, oct = 4) { let v = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2.03; } return v / n; }
const c8 = v => Math.max(0, Math.min(255, Math.round(v)));

/**
 * s: soup in final model space (+Z front, +Y up).  o:
 *   size (1024), cls(ctx) -> class name ('paint' = projected), classes: { name: { c:[r,g,b] 0..255, rough, metal } },
 *   paint: { c:[r,g,b], rough, noise, panel (cell size, model units; 0 = none), line (darkening 0..1), cavity, edge:{ px, gain }, zone(x, z, y) -> [r,g,b] | undefined, mark(x, z, y, c) -> [r,g,b] | undefined }
 * returns { soup (uv rewritten, triangle order kept), a, o }
 */
export function planarPaint(s, o = {}) {
  const S = o.size || 1024, P = { c: [120, 124, 128], rough: 0.6, noise: 0.07, panel: 0.6, line: 0.14, cavity: 0.22, ...(o.paint || {}) };
  const ctx = triCtx(s), nt = s.idx.length / 3, cls = new Array(nt), names = ['paint'];
  for (let t = 0; t < nt; t++) { const c = (o.cls && o.cls(ctx(t))) || 'paint'; cls[t] = c; if (!names.includes(c)) names.push(c); }
  const sw = names.filter(n => n !== 'paint'), FP = 8, pad = 3, cell = FP + pad * 2, perRow = Math.floor(S / cell), strip = Math.max(1, Math.ceil(sw.length / perRow)) * cell, H = S - strip, m = 6;
  // vertices are not shared between classes
  const maps = new Map(names.map(n => [n, new Map()])), pos = [], nrm = [], uvc = [], idx = new Uint32Array(nt * 3); let nv = 0;
  for (let t = 0; t < nt; t++) for (let j = 0; j < 3; j++) { const v = s.idx[t * 3 + j], mp = maps.get(cls[t]); let w = mp.get(v); if (w === undefined) { w = nv++; mp.set(v, w); pos.push(s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]); nrm.push(s.nrm[v * 3], s.nrm[v * 3 + 1], s.nrm[v * 3 + 2]); uvc.push(cls[t]); } idx[t * 3 + j] = w; }
  const out = { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: new Float32Array(nv * 2), idx, triMat: s.triMat, triSrc: s.triSrc, mats: s.mats, srcs: s.srcs, textures: s.textures };
  const paintTris = []; for (let t = 0; t < nt; t++) if (cls[t] === 'paint') paintTris.push(t);
  const b = bounds(out.pos, out.idx, paintTris.length ? paintTris : null), kx = (S - 2 * m) / b.size[0], kz = (H - 2 * m) / b.size[2];
  const PX = x => m + (x - b.min[0]) * kx, PY = z => m + (b.max[2] - z) * kz;
  const swAt = new Map(sw.map((n, i) => [n, [(i % perRow) * cell + pad, H + Math.floor(i / perRow) * cell + pad]]));
  for (let v = 0; v < nv; v++) { const c = uvc[v]; if (c === 'paint') { out.uv[v * 2] = PX(out.pos[v * 3]) / S; out.uv[v * 2 + 1] = PY(out.pos[v * 3 + 2]) / S; } else { const q = swAt.get(c); out.uv[v * 2] = (q[0] + FP / 2) / S; out.uv[v * 2 + 1] = (q[1] + FP / 2) / S; } }
  // height seen from above
  const hgt = new Float32Array(S * S).fill(-1e9);
  for (const t of paintTris) {
    const a = idx[t * 3], c1 = idx[t * 3 + 1], c2 = idx[t * 3 + 2], x0 = PX(out.pos[a * 3]), y0 = PY(out.pos[a * 3 + 2]), x1 = PX(out.pos[c1 * 3]), y1 = PY(out.pos[c1 * 3 + 2]), x2 = PX(out.pos[c2 * 3]), y2 = PY(out.pos[c2 * 3 + 2]), h0 = out.pos[a * 3 + 1], h1 = out.pos[c1 * 3 + 1], h2 = out.pos[c2 * 3 + 1];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), mnx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1), mxx = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2)) + 1), mny = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1), mxy = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)) + 1);
    if (Math.abs(area) < 1e-7) { for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) { const i = py * S + px, h = Math.max(h0, h1, h2); if (mxx - mnx <= 3 && mxy - mny <= 3 && h > hgt[i]) hgt[i] = h; } continue; }
    const tol = 0.8 / Math.sqrt(Math.abs(area));
    for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) {
      const cx = px + 0.5, cy = py + 0.5, w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area, w2 = 1 - w0 - w1;
      if (w0 < -tol || w1 < -tol || w2 < -tol) continue; const h = Math.max(Math.min(h0, h1, h2), Math.min(Math.max(h0, h1, h2), w0 * h0 + w1 * h1 + w2 * h2)), i = py * S + px; if (h > hgt[i]) hgt[i] = h;
    }
  }
  const mask = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) mask[i] = hgt[i] > -1e8 ? 1 : 0;
  // blurred height (hollows are darker), distance from the outline (edge bands)
  const blur = new Float32Array(S * S), cnt = new Float32Array(S * S), R = Math.max(4, Math.round(S / 70));
  { const tmp = new Float32Array(S * S), tc = new Float32Array(S * S);
    for (let y = 0; y < H; y++) { let acc = 0, n = 0; for (let x = -R; x < S + R; x++) { const xa = x + R, xr = x - R - 1; if (xa < S && mask[y * S + xa]) { acc += hgt[y * S + xa]; n++; } if (xr >= 0 && mask[y * S + xr]) { acc -= hgt[y * S + xr]; n--; } if (x >= 0 && x < S) { tmp[y * S + x] = acc; tc[y * S + x] = n; } } }
    for (let x = 0; x < S; x++) { let acc = 0, n = 0; for (let y = -R; y < H + R; y++) { const ya = y + R, yr = y - R - 1; if (ya < H) { acc += tmp[ya * S + x]; n += tc[ya * S + x]; } if (yr >= 0) { acc -= tmp[yr * S + x]; n -= tc[yr * S + x]; } if (y >= 0 && y < H) { blur[y * S + x] = n > 0 ? acc / n : 0; cnt[y * S + x] = n; } } } }
  const dist = new Float32Array(S * S).fill(1e6);
  for (let i = 0; i < S * S; i++) if (!mask[i]) dist[i] = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (y > 0) { dist[i] = Math.min(dist[i], dist[i - S] + 1); if (x > 0) dist[i] = Math.min(dist[i], dist[i - S - 1] + 1.414); if (x < S - 1) dist[i] = Math.min(dist[i], dist[i - S + 1] + 1.414); } }
  for (let y = H - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) { const i = y * S + x; if (x < S - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (y < H - 1) { dist[i] = Math.min(dist[i], dist[i + S] + 1); if (x < S - 1) dist[i] = Math.min(dist[i], dist[i + S + 1] + 1.414); if (x > 0) dist[i] = Math.min(dist[i], dist[i + S - 1] + 1.414); } }
  const A = solid(S, S, P.c), O = solid(S, S, [255, c8(P.rough * 255), 0]), span = Math.max(b.size[0], b.size[2]), cavS = 0.035 * span, tx = 1 / kx, tz = 1 / kz, lw = 1.25 * Math.max(tx, tz), pc = P.panel;
  for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x; if (!mask[i]) continue;
    const wx = b.min[0] + (x + 0.5 - m) * tx, wz = b.max[2] - (y + 0.5 - m) * tz, h = hgt[i];
    let col = (P.zone && P.zone(wx, wz, h)) || P.c;
    const n1 = fbm(wx * 1.3 / span * 8, wz * 1.3 / span * 8, 1) - 0.5, n2 = fbm(wx * 9 / span * 8, wz * 0.9 / span * 8, 7) - 0.5, n3 = fbm(wx * 16 / span * 8, wz * 16 / span * 8, 3, 2) - 0.5;
    let f = 1 + P.noise * (1.6 * n1 + 1.1 * n2 + 0.6 * n3), ao = 1;
    if (pc > 0) { const pz = pc * 1.7, gz = wz / pz, row = Math.floor(gz), gx = wx / pc + hash(row, 0, 5) * 0.83, colm = Math.floor(gx), fx = (gx - colm) * pc, fz = (gz - row) * pz;
      if ((fx < lw && hash(colm, row, 9) < 0.72) || (fz < lw && hash(colm, row, 11) < 0.8)) f *= 1 - P.line; else f *= 1 + (hash(colm, row, 13) - 0.5) * P.noise * 0.9; }
    const d = (blur[i] - h) / cavS; if (d > 0) { ao = 1 - P.cavity * Math.min(1, d); f *= 1 - P.cavity * 0.6 * Math.min(1, d); } else f *= 1 + 0.04 * Math.min(1, -d);
    if (P.edge && dist[i] < P.edge.px) { const k = 1 - Math.max(0, dist[i] - P.edge.px * 0.6) / (P.edge.px * 0.4); f *= 1 + (P.edge.gain - 1) * Math.min(1, k); }
    if (P.mark) { const mc = P.mark(wx, wz, h, col); if (mc) col = mc; }
    A.d[i * 3] = c8(col[0] * f); A.d[i * 3 + 1] = c8(col[1] * f); A.d[i * 3 + 2] = c8(col[2] * f);
    O.d[i * 3] = c8(255 * ao); O.d[i * 3 + 1] = c8(P.rough * 255 + n3 * 46 + n1 * 30); O.d[i * 3 + 2] = c8((P.metal || 0) * 255);
  }
  const inv = new Uint8Array(S * S); for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) inv[y * S + x] = mask[y * S + x] ? 0 : 1;
  inpaint(A, inv, 40); inpaint(O, inv, 40);
  for (const n of sw) { const q = swAt.get(n), k = (o.classes && o.classes[n]) || { c: [90, 90, 90], rough: 0.7, metal: 0 };
    for (let y = -pad; y < FP + pad; y++) for (let x = -pad; x < FP + pad; x++) { const X = q[0] + x, Y = q[1] + y; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const i = Y * S + X; A.d[i * 3] = k.c[0]; A.d[i * 3 + 1] = k.c[1]; A.d[i * 3 + 2] = k.c[2]; O.d[i * 3] = 255; O.d[i * 3 + 1] = c8((k.rough ?? 0.7) * 255); O.d[i * 3 + 2] = c8((k.metal ?? 0) * 255); } }
  return { soup: out, a: A, o: O, classes: names, mask, bounds: b };
}
