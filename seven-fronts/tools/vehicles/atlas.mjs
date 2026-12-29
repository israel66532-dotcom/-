// Re-pack a multi material model into one picture set: every material gets a rectangle (its used uv box, or a small flat
// swatch when it has no pictures); albedo x base colour, normal, and occlusion / roughness / metalness are rendered into it.
import sharp from 'sharp';
import { solid, uvMask, inpaint, dilate } from './tex.mjs';
const clamp8 = v => Math.max(0, Math.min(255, Math.round(v)));
const lin2srgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
async function rawRGB(image, region, w, h) { // region in 0..1 of the picture -> w x h RGB
  const meta = await sharp(image).metadata(), W = meta.width, H = meta.height;
  let x0 = Math.max(0, Math.floor(region[0] * W)), y0 = Math.max(0, Math.floor(region[1] * H)), x1 = Math.min(W, Math.ceil(region[2] * W)), y1 = Math.min(H, Math.ceil(region[3] * H));
  if (x1 - x0 < 1) x1 = Math.min(W, x0 + 1); if (y1 - y0 < 1) y1 = Math.min(H, y0 + 1);
  const { data, info } = await sharp(image).removeAlpha().toColourspace('srgb').extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).resize(w, h, { fit: 'fill', kernel: w < x1 - x0 ? 'lanczos3' : 'cubic' }).raw().toBuffer({ resolveWithObject: true });
  if (info.channels === 3) return data; const o = Buffer.alloc(w * h * 3); for (let i = 0, j = 0; i < data.length; i += info.channels, j += 3) { o[j] = data[i]; o[j + 1] = data[i + (info.channels > 1 ? 1 : 0)]; o[j + 2] = data[i + (info.channels > 2 ? 2 : 0)]; } return o;
}
/**
 * soup: { pos, uv, idx, triMat, mats, textures }  (uv is rewritten in place)
 * opts: { size, pad, minPx, weight(matIndex, mat) -> multiplier, flat(matIndex, mat) -> true to force a flat swatch, colour(matIndex, mat) -> [r,g,b] 0..1 linear override }
 * returns { a, n, o: RGB images, rects, hasNormal }
 */
export async function bakeAtlas(soup, opts = {}) {
  const S = opts.size || 1024, pad = opts.pad ?? 3, { pos, uv, idx, triMat, mats, textures } = soup, nt = idx.length / 3;
  const use = new Map();
  for (let t = 0; t < nt; t++) {
    const m = triMat[t]; let u = use.get(m); if (!u) use.set(m, u = { m, area: 0, u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, tris: 0 });
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    u.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; u.tris++;
    for (const q of [a, b, c]) { u.u0 = Math.min(u.u0, uv[q * 2]); u.u1 = Math.max(u.u1, uv[q * 2]); u.v0 = Math.min(u.v0, uv[q * 2 + 1]); u.v1 = Math.max(u.v1, uv[q * 2 + 1]); }
  }
  const list = Array.from(use.values()); let total = 0;
  for (const u of list) {
    const mat = mats[u.m], hasTex = mat.bc >= 0 || mat.nr >= 0 || mat.mr >= 0 || mat.oc >= 0;
    // uv outside 0..1: whole tiles are shifted back; real tiling (span > 1.02) cannot be kept -> flat swatch of the mean colour
    u.su = Math.floor(u.u0 + 1e-4); u.sv = Math.floor(u.v0 + 1e-4);
    const span = Math.max(u.u1 - u.su, u.v1 - u.sv);
    u.flat = !hasTex || span > 1.02 || (opts.flat && opts.flat(u.m, mat)); u.tiled = hasTex && span > 1.02;
    u.w8 = (opts.weight ? opts.weight(u.m, mat) : 1); if (!u.flat) total += u.area * u.w8;
  }
  const flats = list.filter(u => u.flat), texd = list.filter(u => !u.flat);
  const FP = opts.flatPx || 8, cell = FP + pad * 2;
  // layout: flats in rows at the bottom, textured rectangles shelf-packed above, scaled to fit
  const nSw = flats.length + (opts.swatches ? texd.length : 0), flatRows = Math.ceil(nSw / Math.max(1, Math.floor(S / cell))), flatH = flatRows * cell, availH = S - flatH;
  const place = k => {
    const rs = texd.map(u => { const uw = Math.max(1e-4, u.u1 - u.u0), vh = Math.max(1e-4, u.v1 - u.v0); let tw = 1, th = 1; const ti = mats[u.m].bc >= 0 ? mats[u.m].bc : mats[u.m].nr >= 0 ? mats[u.m].nr : mats[u.m].mr; if (ti >= 0 && textures[ti].w) { tw = textures[ti].w; th = textures[ti].h; }
      const asp = (uw * tw) / (vh * th), px = Math.max(opts.minPx || 16, Math.sqrt(k * u.area * u.w8 / Math.max(total, 1e-9)) * S); let w = Math.round(px * Math.sqrt(asp)), h = Math.round(px / Math.sqrt(asp)); w = Math.max(4, Math.min(S - pad * 2, w)); h = Math.max(4, Math.min(availH - pad * 2, h)); return { u, w, h }; }).sort((a, b) => b.h - a.h);
    let x = 0, y = 0, rowH = 0;
    for (const r of rs) { const W = r.w + pad * 2, H = r.h + pad * 2; if (x + W > S) { x = 0; y += rowH; rowH = 0; } if (y + H > availH) return null; r.x = x + pad; r.y = y + pad; x += W; rowH = Math.max(rowH, H); }
    return rs;
  };
  for (const t of textures) if (!t.w) { try { const md = await sharp(t.image).metadata(); t.w = md.width; t.h = md.height; } catch (e) { t.w = t.h = 1; } }
  let lo = 0.02, hi = 1.5, best = null; for (let i = 0; i < 22; i++) { const k = (lo + hi) / 2, r = place(k); if (r) { best = r; lo = k; } else hi = k; }
  if (!best) best = place(0.01) || [];
  const A = solid(S, S, [128, 128, 128]), N = solid(S, S, [128, 128, 255]), O = solid(S, S, [255, 200, 0]); let hasNormal = false;
  const blit = (img, buf, r, w, h) => { for (let y = -pad; y < h + pad; y++) for (let x = -pad; x < w + pad; x++) { const sx = Math.max(0, Math.min(w - 1, x)), sy = Math.max(0, Math.min(h - 1, y)), X = r.x + x, Y = r.y + y; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const d = (Y * S + X) * 3, s = (sy * w + sx) * 3; img.d[d] = buf[s]; img.d[d + 1] = buf[s + 1]; img.d[d + 2] = buf[s + 2]; } };
  const rects = new Map();
  for (const r of best) {
    const u = r.u, mat = mats[u.m], reg = [u.u0 - u.su, u.v0 - u.sv, u.u1 - u.su, u.v1 - u.sv], w = r.w, h = r.h, base = (opts.colour && opts.colour(u.m, mat)) || mat.base || [1, 1, 1, 1];
    const a = Buffer.alloc(w * h * 3);
    if (mat.bc >= 0) { const src = await rawRGB(textures[mat.bc].image, reg, w, h); for (let i = 0; i < a.length; i += 3) { a[i] = clamp8(src[i] * base[0]); a[i + 1] = clamp8(src[i + 1] * base[1]); a[i + 2] = clamp8(src[i + 2] * base[2]); } }
    else { const c = [0, 1, 2].map(k => clamp8(lin2srgb(base[k]) * 255)); for (let i = 0; i < a.length; i += 3) { a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; } }
    if (opts.albedo) opts.albedo(u.m, mat, a, w, h);
    blit(A, a, r, w, h);
    if (mat.nr >= 0) { blit(N, await rawRGB(textures[mat.nr].image, reg, w, h), r, w, h); hasNormal = true; }
    const o = Buffer.alloc(w * h * 3), rough = mat.rough ?? 1, metal = mat.metal ?? 0;
    const mr = mat.mr >= 0 ? await rawRGB(textures[mat.mr].image, reg, w, h) : null, oc = mat.oc >= 0 ? (mat.oc === mat.mr ? mr : await rawRGB(textures[mat.oc].image, reg, w, h)) : null;
    for (let i = 0; i < o.length; i += 3) { o[i] = oc ? oc[i] : 255; o[i + 1] = clamp8(mr ? mr[i + 1] * rough : rough * 255); o[i + 2] = clamp8(mr ? mr[i + 2] * metal : metal * 255); }
    if (mat.sg) for (let i = 0; i < o.length; i += 3) { o[i + 1] = clamp8((mat.rough ?? 0.6) * 255); o[i + 2] = 0; }
    if (opts.orm) opts.orm(u.m, mat, o, w, h);
    blit(O, o, r, w, h);
    rects.set(u.m, { x: r.x, y: r.y, w, h, u0: u.u0, v0: u.v0, du: Math.max(1e-6, u.u1 - u.u0), dv: Math.max(1e-6, u.v1 - u.v0) });
  }
  // flat swatches
  for (let i = 0; i < flats.length; i++) {
    const u = flats[i], mat = mats[u.m], perRow = Math.floor(S / cell), x = (i % perRow) * cell + pad, y = S - flatH + Math.floor(i / perRow) * cell + pad;
    let base = (opts.colour && opts.colour(u.m, mat)) || mat.base || [1, 1, 1, 1], c = [0, 1, 2].map(k => clamp8(lin2srgb(base[k]) * 255));
    if (u.tiled && mat.bc >= 0) { const st = await sharp(textures[mat.bc].image).removeAlpha().stats(); c = [0, 1, 2].map(k => clamp8(st.channels[Math.min(k, st.channels.length - 1)].mean * base[k])); }
    const a = Buffer.alloc(FP * FP * 3), o = Buffer.alloc(FP * FP * 3); for (let k = 0; k < a.length; k += 3) { a[k] = c[0]; a[k + 1] = c[1]; a[k + 2] = c[2]; o[k] = 255; o[k + 1] = clamp8((mat.rough ?? 0.7) * 255); o[k + 2] = clamp8((mat.metal ?? 0) * 255); }
    if (opts.albedo) opts.albedo(u.m, mat, a, FP, FP, true); if (opts.orm) opts.orm(u.m, mat, o, FP, FP, true);
    const r = { x, y }; blit(A, a, r, FP, FP); blit(O, o, r, FP, FP);
    rects.set(u.m, { x: x + FP / 2 - 0.5, y: y + FP / 2 - 0.5, w: 1, h: 1, u0: 0, v0: 0, du: 1e9, dv: 1e9, flat: true });
  }
  // rewrite uv (vertices are not shared between materials in a soup read from separate primitives; shared ones are checked)
  const done = new Int32Array(uv.length / 2).fill(-1); let clash = 0;
  for (let t = 0; t < nt; t++) { const r = rects.get(triMat[t]); for (let j = 0; j < 3; j++) { const q = idx[t * 3 + j]; if (done[q] >= 0) { if (done[q] !== triMat[t]) clash++; continue; } done[q] = triMat[t];
    if (r.flat) { uv[q * 2] = (r.x + 0.5) / S; uv[q * 2 + 1] = (r.y + 0.5) / S; } else { uv[q * 2] = (r.x + (uv[q * 2] - r.u0) / r.du * r.w) / S; uv[q * 2 + 1] = (r.y + (uv[q * 2 + 1] - r.v0) / r.dv * r.h) / S; } } }
  // texels no triangle uses: the mean of their rectangle (so that simplified LODs, whose uv cut corners, never pick up the
  // black background of the source pictures), with a few texels of true edge colour around every island
  if (opts.fill !== false) {
    const cov = uvMask({ uv, idx }, S, S, 0), un = new Uint8Array(S * S);
    for (const [m, r] of rects) { if (r.flat) continue; const x0 = Math.max(0, r.x - pad), y0 = Math.max(0, r.y - pad), x1 = Math.min(S, r.x + r.w + pad), y1 = Math.min(S, r.y + r.h + pad);
      for (const img of [A, O]) { const mean = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * S + x; if (!cov[i]) continue; mean[0] += img.d[i * 3]; mean[1] += img.d[i * 3 + 1]; mean[2] += img.d[i * 3 + 2]; n++; } if (!n) continue;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * S + x; if (cov[i]) continue; img.d[i * 3] = mean[0] / n; img.d[i * 3 + 1] = mean[1] / n; img.d[i * 3 + 2] = mean[2] / n; un[i] = 1; } }
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * S + x; if (!cov[i]) { N.d[i * 3] = 128; N.d[i * 3 + 1] = 128; N.d[i * 3 + 2] = 255; } } }
    // one flat swatch per textured material (its mean colour): far LODs map whole materials to it
    if (opts.swatches) { let k = flats.length; const perRow = Math.floor(S / cell);
      for (const [m, r] of rects) { if (r.flat) continue; const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(S, r.x + r.w), y1 = Math.min(S, r.y + r.h), sx = (k % perRow) * cell + pad, sy = S - flatH + Math.floor(k / perRow) * cell + pad; k++;
        for (const img of [A, O]) { const mean = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * S + x; if (!cov[i]) continue; mean[0] += img.d[i * 3]; mean[1] += img.d[i * 3 + 1]; mean[2] += img.d[i * 3 + 2]; n++; } n = n || 1;
          for (let y = -pad; y < FP + pad; y++) for (let x = -pad; x < FP + pad; x++) { const X = sx + x, Y = sy + y; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const i = Y * S + X; img.d[i * 3] = mean[0] / n; img.d[i * 3 + 1] = mean[1] / n; img.d[i * 3 + 2] = mean[2] / n; } }
        r.swatch = [(sx + FP / 2) / S, (sy + FP / 2) / S]; } }
    const ring = dilate(cov, S, S, opts.ring ?? 3); for (let i = 0; i < S * S; i++) ring[i] = ring[i] && un[i] ? 1 : 0;
    inpaint(A, ring, 6); inpaint(O, ring, 6);
  }
  return { a: A, n: hasNormal ? N : null, o: O, rects, hasNormal, clash, textured: best.length, flats: flats.length, tiled: list.filter(u => u.tiled).length };
}
/** mask (Uint8 S*S) of rectangles given in the uv space of a source material: boxes [[u0, v0, u1, v1], ...] (0..1) -> atlas texels */
export function srcBoxes(at, mat, boxes, S, grow = 0) {
  const r = at.rects.get(mat), m = new Uint8Array(S * S); if (!r || r.flat) return m; let n = 0;
  for (const [u0, v0, u1, v1] of boxes) { const x0 = Math.floor(r.x + (u0 - r.u0) / r.du * r.w) - grow, x1 = Math.ceil(r.x + (u1 - r.u0) / r.du * r.w) + grow, y0 = Math.floor(r.y + (v0 - r.v0) / r.dv * r.h) - grow, y1 = Math.ceil(r.y + (v1 - r.v0) / r.dv * r.h) + grow;
    for (let y = Math.max(0, y0); y <= Math.min(S - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(S - 1, x1); x++) { m[y * S + x] = 1; n++; } }
  m.count = n; return m;
}
