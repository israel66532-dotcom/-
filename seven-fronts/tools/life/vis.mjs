// Software visibility: which triangles can be seen from a set of directions (orthographic z-buffer), how many pixels they
// cover (importance) and from which side they are seen.
import { bounds } from './lib.mjs';
export function hemiViews(opts = {}) {
  const el = opts.elev || [6, 14, 26, 40, 55, 72], az = opts.az || 16, out = [];
  for (const e of el) { const n = Math.max(4, Math.round(az * Math.cos(e * Math.PI / 180) + 2)); for (let i = 0; i < n; i++) { const a = (i + (out.length % 2) * .5) / n * Math.PI * 2, c = Math.cos(e * Math.PI / 180); out.push([Math.sin(a) * c, Math.sin(e * Math.PI / 180), Math.cos(a) * c]); } }
  if (!opts.noTop) out.push([0, 1, 0]);
  if (opts.below) for (const e of opts.below) { const n = Math.max(4, Math.round(az * Math.cos(e * Math.PI / 180))); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(e * Math.PI / 180); out.push([Math.sin(a) * c, -Math.sin(e * Math.PI / 180), Math.cos(a) * c]); } if (opts.below.length) out.push([0, -1, 0]); }
  return out;
}
/**
 * s: soup to test. opts: { res, occ: [soups drawn only as occluders], ctr, R (shared framing so that several calls are comparable), eps }
 * returns { seen Uint16(nt) views in which the triangle is visible, front Float32(nt) / back Float32(nt): pixels covered, seen from its front / back side }
 */
export function visibility(s, views, opts = {}) {
  const res = opts.res || 1024, { pos, idx } = s, nt = idx.length / 3, occ = opts.occ || [];
  let c = opts.ctr, R = opts.R;
  if (!c) { const b = bounds(pos, idx); for (const o of occ) { const ob = bounds(o.pos, o.idx); for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], ob.min[k]); b.max[k] = Math.max(b.max[k], ob.max[k]); } } c = [0, 1, 2].map(k => (b.min[k] + b.max[k]) / 2); R = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2 * 1.02; }
  const eps = (opts.eps || 0.004) * R, sc = res / (2 * R), zb = new Float32Array(res * res), ib = new Int32Array(res * res), seen = new Uint16Array(nt), front = new Float32Array(nt), back = new Float32Array(nt), cnt = new Uint32Array(nt);
  const nv = pos.length / 3, X = new Float32Array(nv), Y = new Float32Array(nv), Z = new Float32Array(nv);
  const proj = (P, n, d, r, u, OX, OY, OZ) => { for (let v = 0; v < n; v++) { const x = P[v * 3] - c[0], y = P[v * 3 + 1] - c[1], z = P[v * 3 + 2] - c[2]; OX[v] = (x * r[0] + y * r[1] + z * r[2]) * sc + res / 2; OY[v] = (x * u[0] + y * u[1] + z * u[2]) * sc + res / 2; OZ[v] = x * d[0] + y * d[1] + z * d[2]; } };
  const oneSided = opts.twoSided === false;
  const raster = (I, n, PX, PY, PZ, id0) => {
    for (let t = 0; t < n; t++) {
      const a = I[t * 3], b2 = I[t * 3 + 1], c2 = I[t * 3 + 2], x0 = PX[a], y0 = PY[a], z0 = PZ[a], x1 = PX[b2], y1 = PY[b2], z1 = PZ[b2], x2 = PX[c2], y2 = PY[c2], z2 = PZ[c2];
      if (oneSided && (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) < 0) continue;
      const mnx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), mxx = Math.min(res - 1, Math.floor(Math.max(x0, x1, x2))), mny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), mxy = Math.min(res - 1, Math.floor(Math.max(y0, y1, y2)));
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (mxx - mnx <= 0 && mxy - mny <= 0 || Math.abs(area) < 1e-9) { // sub-pixel: splat the centroid
        const px = Math.min(res - 1, Math.max(0, Math.floor((x0 + x1 + x2) / 3))), py = Math.min(res - 1, Math.max(0, Math.floor((y0 + y1 + y2) / 3))), z = Math.max(z0, z1, z2), k = py * res + px; if (z > zb[k]) { zb[k] = z; ib[k] = id0 < 0 ? -2 : id0 + t; } continue;
      }
      const inv = 1 / area;
      for (let py = mny; py <= mxy; py++) { const cy = py + 0.5; for (let px = mnx; px <= mxx; px++) { const cx = px + 0.5;
        const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * inv, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * inv, w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue; const z = w0 * z0 + w1 * z1 + w2 * z2, k = py * res + px; if (z > zb[k]) { zb[k] = z; ib[k] = id0 < 0 ? -2 : id0 + t; } } }
    }
  };
  const occP = occ.map(o => { const n = o.pos.length / 3; return { X: new Float32Array(n), Y: new Float32Array(n), Z: new Float32Array(n), n }; });
  for (const d of views) {
    const up0 = Math.abs(d[1]) > 0.97 ? [0, 0, 1] : [0, 1, 0]; let r = [up0[1] * d[2] - up0[2] * d[1], up0[2] * d[0] - up0[0] * d[2], up0[0] * d[1] - up0[1] * d[0]]; const rl = Math.hypot(...r); r = r.map(v => v / rl); const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
    zb.fill(-1e30); ib.fill(-1); proj(pos, nv, d, r, u, X, Y, Z); raster(idx, nt, X, Y, Z, 0);
    occ.forEach((o, i) => { const q = occP[i]; proj(o.pos, q.n, d, r, u, q.X, q.Y, q.Z); raster(o.idx, o.idx.length / 3, q.X, q.Y, q.Z, -1); });
    cnt.fill(0);
    for (let k = 0; k < ib.length; k++) { const t = ib[k]; if (t >= 0) cnt[t]++; }
    for (let t = 0; t < nt; t++) {
      const a = idx[t * 3], b2 = idx[t * 3 + 1], c2 = idx[t * 3 + 2]; let n = cnt[t];
      if (oneSided && (X[b2] - X[a]) * (Y[c2] - Y[a]) - (X[c2] - X[a]) * (Y[b2] - Y[a]) < 0) continue;
      if (!n) { // small / thin triangles that never own a pixel centre: point samples against the depth buffer
        for (let si = 0; si < 4 && !n; si++) { const w0 = si === 0 ? 1 / 3 : si === 1 ? .7 : .15, w1 = si === 0 ? 1 / 3 : si === 2 ? .7 : .15, w2 = 1 - w0 - w1; const x = w0 * X[a] + w1 * X[b2] + w2 * X[c2], y = w0 * Y[a] + w1 * Y[b2] + w2 * Y[c2], z = w0 * Z[a] + w1 * Z[b2] + w2 * Z[c2]; const px = Math.floor(x), py = Math.floor(y); if (px < 0 || py < 0 || px >= res || py >= res) continue; if (z >= zb[py * res + px] - eps) n = 0.25; }
        if (!n) continue;
      }
      seen[t]++;
      // facing: screen-space winding (the view looks along -d, x right, y up => counter-clockwise = front)
      const ar = (X[b2] - X[a]) * (Y[c2] - Y[a]) - (X[c2] - X[a]) * (Y[b2] - Y[a]);
      if (ar >= 0) front[t] += n; else back[t] += n;
    }
  }
  return { seen, front, back, ctr: c, R };
}
