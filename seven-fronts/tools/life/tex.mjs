// Texture helpers (sharp): raw RGB images { w, h, d: Uint8Array(w*h*3) }.
import sharp from 'sharp';
export async function loadRGB(src, size) { let s = sharp(src).removeAlpha().toColourspace('srgb'); if (size) s = s.resize(size, size, { fit: 'fill', kernel: 'lanczos3' }); const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); if (info.channels !== 3) { const d = new Uint8Array(info.width * info.height * 3); for (let i = 0, j = 0; i < data.length; i += info.channels, j += 3) { d[j] = data[i]; d[j + 1] = data[i + (info.channels > 1 ? 1 : 0)]; d[j + 2] = data[i + (info.channels > 2 ? 2 : 0)]; } return { w: info.width, h: info.height, d }; } return { w: info.width, h: info.height, d: new Uint8Array(data.buffer, data.byteOffset, data.length).slice() }; }
export async function loadRGBA(src) { const { data, info } = await sharp(src).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, d: new Uint8Array(data.buffer, data.byteOffset, data.length).slice() }; }
export function solid(w, h, c) { const d = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) { d[i * 3] = c[0]; d[i * 3 + 1] = c[1]; d[i * 3 + 2] = c[2]; } return { w, h, d }; }
export async function resize(img, size, kernel = 'lanczos3') { if (img.w === size && img.h === size) return img; const { data } = await sharp(Buffer.from(img.d.buffer, img.d.byteOffset, img.d.length), { raw: { width: img.w, height: img.h, channels: 3 } }).resize(size, size, { fit: 'fill', kernel }).raw().toBuffer({ resolveWithObject: true }); return { w: size, h: size, d: new Uint8Array(data.buffer, data.byteOffset, data.length).slice() }; }
export function toWebp(img, quality = 84, opts = {}) { return sharp(Buffer.from(img.d.buffer, img.d.byteOffset, img.d.length), { raw: { width: img.w, height: img.h, channels: 3 } }).webp({ quality, effort: 6, smartSubsample: true, ...opts }).toBuffer(); }
export function toPng(img) { return sharp(Buffer.from(img.d.buffer, img.d.byteOffset, img.d.length), { raw: { width: img.w, height: img.h, channels: 3 } }).png().toBuffer(); }

/** which texels are used by the mesh: Uint8(w*h), triangles rasterised in uv space (uv wraps) */
export function uvMask(mesh, w, h, pad = 0) {
  const m = new Uint8Array(w * h), { uv, idx } = mesh;
  for (let t = 0; t < idx.length; t += 3) {
    let x0 = uv[idx[t] * 2] * w, y0 = uv[idx[t] * 2 + 1] * h, x1 = uv[idx[t + 1] * 2] * w, y1 = uv[idx[t + 1] * 2 + 1] * h, x2 = uv[idx[t + 2] * 2] * w, y2 = uv[idx[t + 2] * 2 + 1] * h;
    const ox = Math.floor(Math.min(x0, x1, x2) / w) * w, oy = Math.floor(Math.min(y0, y1, y2) / h) * h; x0 -= ox; x1 -= ox; x2 -= ox; y0 -= oy; y1 -= oy; y2 -= oy;
    const mnx = Math.floor(Math.min(x0, x1, x2)) - pad, mxx = Math.ceil(Math.max(x0, x1, x2)) + pad, mny = Math.floor(Math.min(y0, y1, y2)) - pad, mxy = Math.ceil(Math.max(y0, y1, y2)) + pad;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), e = 0.75 + pad;
    for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) {
      const cx = px + 0.5, cy = py + 0.5; let ok = false;
      if (Math.abs(area) > 1e-9) { const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area, w2 = 1 - w0 - w1, tol = e / Math.sqrt(Math.abs(area)); ok = w0 >= -tol && w1 >= -tol && w2 >= -tol; } else ok = true;
      if (ok) m[(((py % h) + h) % h) * w + (((px % w) + w) % w)] = 1;
    }
  }
  return m;
}
/** most common colour among masked texels (16-level bins, refined to the mean of the winning bin) and the plain mean */
export function paintColour(img, mask) {
  const bins = new Map(); let n = 0; const mean = [0, 0, 0];
  for (let i = 0; i < img.w * img.h; i++) { if (mask && !mask[i]) continue; const r = img.d[i * 3], g = img.d[i * 3 + 1], b = img.d[i * 3 + 2]; mean[0] += r; mean[1] += g; mean[2] += b; n++; const k = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4); let e = bins.get(k); if (!e) bins.set(k, e = [0, 0, 0, 0]); e[0]++; e[1] += r; e[2] += g; e[3] += b; }
  let best = null; for (const e of bins.values()) if (!best || e[0] > best[0]) best = e;
  return { dominant: best ? [best[1] / best[0], best[2] / best[0], best[3] / best[0]] : [128, 128, 128], share: best ? best[0] / n : 0, mean: mean.map(v => v / Math.max(1, n)), n };
}
/** fill masked texels (mask[i] != 0) from their surroundings (diffusion from the rim), in place */
export function inpaint(img, mask, iters = 64) {
  const { w, h, d } = img, m = Uint8Array.from(mask); let todo = 0; for (let i = 0; i < m.length; i++) if (m[i]) todo++;
  for (let it = 0; it < iters && todo > 0; it++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!m[i]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (m[j]) continue; const wt = dx && dy ? 1 : 2; r += d[j * 3] * wt; g += d[j * 3 + 1] * wt; b += d[j * 3 + 2] * wt; n += wt; }
      if (n >= 3) add.push(i, r / n, g / n, b / n); }
    if (!add.length) break;
    for (let k = 0; k < add.length; k += 4) { const i = add[k]; d[i * 3] = add[k + 1]; d[i * 3 + 1] = add[k + 2]; d[i * 3 + 2] = add[k + 3]; m[i] = 0; todo--; }
  }
  return todo;
}
export function dilate(mask, w, h, r = 1) { let m = mask; for (let k = 0; k < r; k++) { const o = Uint8Array.from(m); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (m[y * w + x]) continue; if ((x > 0 && m[y * w + x - 1]) || (x < w - 1 && m[y * w + x + 1]) || (y > 0 && m[(y - 1) * w + x]) || (y < h - 1 && m[(y + 1) * w + x])) o[y * w + x] = 1; } m = o; } return m; }
/** per channel gain so that colour `from` becomes `to`, with soft protection of very dark texels, and a saturation factor */
export function regrade(img, from, to, opts = {}) {
  const g = [0, 1, 2].map(k => to[k] / Math.max(1, from[k])), sat = opts.sat ?? 1, d = img.d, lift = opts.lift ?? 0, maxG = opts.maxGain ?? 2.2;
  for (let k = 0; k < 3; k++) g[k] = Math.min(maxG, Math.max(1 / maxG, g[k]));
  for (let i = 0; i < d.length; i += 3) {
    let r = d[i] * g[0], gg = d[i + 1] * g[1], b = d[i + 2] * g[2];
    const l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; r = l + (r - l) * sat; gg = l + (gg - l) * sat; b = l + (b - l) * sat;
    if (lift) { r += (255 - r) * lift * 0; }
    d[i] = Math.max(0, Math.min(255, Math.round(r))); d[i + 1] = Math.max(0, Math.min(255, Math.round(gg))); d[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
  }
  return g;
}
/** bleed island colours into the unused texels so that mip maps do not pick up padding garbage */
export function bleed(img, mask, iters = 12) { const inv = new Uint8Array(mask.length); for (let i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1; inpaint(img, inv, iters); }
export function stats(img, mask) { const s = [0, 0, 0], q = [0, 0, 0]; let n = 0; for (let i = 0; i < img.w * img.h; i++) { if (mask && !mask[i]) continue; n++; for (let k = 0; k < 3; k++) { const v = img.d[i * 3 + k]; s[k] += v; q[k] += v * v; } } return { mean: s.map(v => v / Math.max(1, n)), sd: q.map((v, k) => Math.sqrt(Math.max(0, v / Math.max(1, n) - (s[k] / Math.max(1, n)) ** 2))), n }; }
/**
 * Level a camouflage pattern to one paint colour, keeping the small detail (scratches, edges, dirt).
 * The masked texels are clustered by colour (k clusters = the camouflage tones); every texel keeps its brightness relative to
 * its own (softly assigned) tone, and that is applied to `target`.  opts: { k, sigma, lo, hi, tone:[per cluster factor, darkest first], sat }
 * returns the cluster colours (darkest first)
 */
export function decamo(img, mask, target, opts = {}) {
  const { w, h, d } = img, k = opts.k || 3, lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, pts = [];
  for (let i = 0; i < w * h; i++) if (mask[i]) pts.push(i);
  if (!pts.length) return [];
  const step = Math.max(1, Math.floor(pts.length / 60000)), sample = pts.filter((_, j) => j % step === 0), sorted = sample.map(i => lum(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])).sort((a, b) => a - b);
  let C = Array.from({ length: k }, (_, j) => { const L = sorted[Math.floor((j + 0.5) / k * sorted.length)]; let best = sample[0], bd = 1e9; for (const i of sample) { const e = Math.abs(lum(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) - L); if (e < bd) { bd = e; best = i; } } return [d[best * 3], d[best * 3 + 1], d[best * 3 + 2]]; });
  for (let it = 0; it < 14; it++) { const acc = C.map(() => [0, 0, 0, 0]);
    for (const i of sample) { const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2]; let bj = 0, bd = 1e12; for (let j = 0; j < k; j++) { const e = (r - C[j][0]) ** 2 + (g - C[j][1]) ** 2 + (b - C[j][2]) ** 2; if (e < bd) { bd = e; bj = j; } } acc[bj][0] += r; acc[bj][1] += g; acc[bj][2] += b; acc[bj][3]++; }
    C = C.map((c, j) => (acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : c)); }
  C.sort((a, b) => lum(...a) - lum(...b));
  const CL = C.map(c => lum(...c)), s2 = 2 * (opts.sigma || 16) ** 2, lo = opts.lo ?? 0.5, hi = opts.hi ?? 1.45, tone = opts.tone || C.map(() => 1), TL = lum(...target);
  for (const i of pts) { const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], L = lum(r, g, b); let ws = 0, Lc = 0, tn = 0;
    for (let j = 0; j < k; j++) { const e = (r - C[j][0]) ** 2 + (g - C[j][1]) ** 2 + (b - C[j][2]) ** 2, wt = Math.exp(-e / s2) + 1e-9; ws += wt; Lc += wt * CL[j]; tn += wt * tone[j]; }
    const f = Math.max(lo, Math.min(hi, L / Math.max(10, Lc / ws))) * (tn / ws);
    d[i * 3] = Math.max(0, Math.min(255, Math.round(target[0] * f))); d[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(target[1] * f))); d[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(target[2] * f))); }
  return C;
}
/** near white, colourless texels inside `mask` (painted numbers, chevrons, stencils): Uint8 mask */
export function whiteMarks(img, mask, opts = {}) { const { w, h, d } = img, m = new Uint8Array(w * h), mn0 = opts.min ?? 165, sp = opts.spread ?? 42; let n = 0; for (let i = 0; i < w * h; i++) { if (mask && !mask[i]) continue; const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b); if (mn > mn0 && mx - mn < sp) { m[i] = 1; n++; } } m.count = n; return m; }
/** thick blobs that are clearly brighter (ratio > 1) or darker (ratio < 1) than their surroundings inside `mask`: painted numbers and letters.
 *  Thin lines (edge highlights, scratches) do not survive the erosion and are left alone. returns Uint8 mask (count in .count) */
export function paintedBlobs(img, mask, opts = {}) {
  const { w, h, d } = img, R = opts.radius || 14, ratio = opts.ratio || 1.16, L = new Float32Array(w * h), acc = new Float32Array(w * h), cnt = new Float32Array(w * h), tmp = new Float32Array(w * h), tc = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2];
  for (let y = 0; y < h; y++) { let a = 0, n = 0; for (let x = -R; x < w + R; x++) { const xa = x + R, xr = x - R - 1; if (xa < w && mask[y * w + xa]) { a += L[y * w + xa]; n++; } if (xr >= 0 && mask[y * w + xr]) { a -= L[y * w + xr]; n--; } if (x >= 0 && x < w) { tmp[y * w + x] = a; tc[y * w + x] = n; } } }
  for (let x = 0; x < w; x++) { let a = 0, n = 0; for (let y = -R; y < h + R; y++) { const ya = y + R, yr = y - R - 1; if (ya < h) { a += tmp[ya * w + x]; n += tc[ya * w + x]; } if (yr >= 0) { a -= tmp[yr * w + x]; n -= tc[yr * w + x]; } if (y >= 0 && y < h) { acc[y * w + x] = a; cnt[y * w + x] = n; } } }
  const br = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (mask[i] && cnt[i] > 8) { const m = acc[i] / cnt[i]; br[i] = (ratio > 1 ? L[i] > m * ratio : L[i] < m * ratio) ? 1 : 0; }
  const er = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; er[i] = br[i] && br[i - 1] && br[i + 1] && br[i - w] && br[i + w] ? 1 : 0; }
  // grow the surviving cores back over the bright texels around them
  const out = Uint8Array.from(er); for (let k = 0; k < (opts.grow || 4); k++) { const nx = Uint8Array.from(out); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!out[i] && br[i] && (out[i - 1] || out[i + 1] || out[i - w] || out[i + w])) nx[i] = 1; } out.set(nx); }
  let n = 0; for (let i = 0; i < w * h; i++) n += out[i]; out.count = n; return out;
}
