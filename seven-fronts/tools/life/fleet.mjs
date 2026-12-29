// helpers for vehicle packs whose members stand on a circle, heading along the radius (36 degree steps)
import { triCtx, subSoup, bounds, orient, applyM, transM, scaleM, mul } from './kit.mjs';
const mod = (a, n) => ((a % n) + n) % n;
/** triangles of the vehicle around the body materials `mats`: everything whose centre lies in the body's box (in the turned frame), widened a little */
export function vehicle(s0, body, turn, k, o = {}) {
  const s = subSoup(s0, Array.from({ length: s0.idx.length / 3 }, (_, t) => t)); orient(s, [['y', -turn]]);
  const nt = s.idx.length / 3, B = []; for (let t = 0; t < nt; t++) if (body.includes(s.mats[s.triMat[t]].name)) B.push(t);
  const bs = subSoup(s, B), b = bounds(bs.pos, bs.idx), p = 0.12, keep = [], ctx = triCtx(s);
  for (let t = 0; t < nt; t++) { if ((o.drop || []).includes(s.mats[s.triMat[t]].name)) continue; const a = s.idx[t * 3] * 3, c = s.idx[t * 3 + 1] * 3, d = s.idx[t * 3 + 2] * 3, x = (s.pos[a] + s.pos[c] + s.pos[d]) / 3, y = (s.pos[a + 1] + s.pos[c + 1] + s.pos[d + 1]) / 3, z = (s.pos[a + 2] + s.pos[c + 2] + s.pos[d + 2]) / 3;
    if (y > 0.002 && x > b.min[0] - p && x < b.max[0] + p && z > b.min[2] - p && z < b.max[2] + p) keep.push(t); }
  const v = subSoup(s, keep), q = bounds(v.pos, v.idx); applyM(v, mul(scaleM(k), transM(-q.ctr[0], -q.min[1], -q.ctr[2]))); if (o.flip) orient(v, [['y', 180]]);
  return v;
}
/** strong colours of a picture become light grey paint, so that the game can tint every vehicle; to: [r,g,b] = another colour instead */
export function neutral(im, o = {}) {
  const d = im.d, n = d.length / 3, hist = new Uint32Array(256), sel = new Uint8Array(n), hue = o.hue;
  for (let i = 0; i < n; i++) { const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < (o.min ?? 14) || (mx - mn) / mx < (o.sat ?? 0.35)) continue;
    if (hue) { const c = mx - mn, h = mx === r ? mod((g - b) / c, 6) : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; if (h * 60 < hue[0] || h * 60 > hue[1]) continue; } sel[i] = 1; hist[mx]++; }
  let tot = 0, acc = 0, ref = 255; for (const h of hist) tot += h; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= tot * (o.pct ?? 0.8)) { ref = v; break; } }
  const to = o.to || [214, 214, 212]; for (let i = 0; i < n; i++) if (sel[i]) { const f = Math.min(1.12, Math.pow(Math.max(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) / ref, o.gamma ?? 0.7)); for (let k = 0; k < 3; k++) d[i * 3 + k] = Math.min(255, to[k] * f); }
  return ref;
}
/** grey body (no hue): lift */
export function lift(im, ref, to = 205) { const d = im.d; for (let i = 0; i < d.length; i += 3) { const v = d[i], f = v > ref * 1.6 ? 1 : v > ref * 0.55 ? to / ref : 1; d[i] = Math.min(255, d[i] * f); d[i + 1] = Math.min(255, d[i + 1] * f); d[i + 2] = Math.min(255, d[i + 2] * f); } }
