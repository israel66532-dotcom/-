// Generated paint for vehicles that come without pictures: every triangle is projected along its dominant axis
// (top, side, front) into a chart of its own node and class; the charts are packed into one picture and filled with
// paint, dust and soft shading in hollows. Classes marked flat (glass, lamps) get a single swatch.
import sharp from 'sharp';
import { solid, inpaint } from './tex.mjs';
import { triCtx } from './kit.mjs';
import { fbm } from './planar.mjs';
const c8 = v => Math.max(0, Math.min(255, Math.round(v))), sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the pictures a re-bake reads: Map(texture index -> { w, h, d: RGB }) for every base colour / roughness-metal picture of the soup's materials */
export async function sourceTextures(soup, max = 2048) {
  const need = new Set(); for (const m of soup.mats) { if (m.bc >= 0) need.add(m.bc); if (m.mr >= 0) need.add(m.mr); }
  const out = new Map();
  for (const i of need) { let q = sharp(Buffer.from(soup.textures[i].image)).removeAlpha().toColourspace('srgb'); const meta = await sharp(Buffer.from(soup.textures[i].image)).metadata(); if (Math.max(meta.width, meta.height) > max) q = q.resize(max, max, { fit: 'inside' });
    const { data, info } = await q.raw().toBuffer({ resolveWithObject: true }), d = new Uint8Array(info.width * info.height * 3);
    for (let k = 0, j = 0; k < data.length; k += info.channels, j += 3) { d[j] = data[k]; d[j + 1] = data[k + (info.channels > 1 ? 1 : 0)]; d[j + 2] = data[k + (info.channels > 2 ? 2 : 0)]; }
    out.set(i, { w: info.width, h: info.height, d }); }
  return out;
}

/**
 * nodes: [{ name, soup }] in final model space (+Z front, +Y up, ground at 0).  o:
 *   size, cls(ctx, nodeIndex) -> class name (default 'paint'),
 *   classes: { name: { c:[r,g,b], rough, metal, flat, noise, dustTop, dustLow, weight } }, dust:[r,g,b], lowY:[y0, y1] (dust gathers below y1, full at y0)
 *   rebake: { tex: Map from sourceTextures(), ss (samples per texel side, default 3) } -> classes without `plain` take their colour, roughness and
 *            metalness from the model's own pictures (through the old uv) instead of the class colour; set their noise to 0
 * returns { nodes:[{ name, soup }], a, o, maskOf(...classes) -> texel mask, reproject }   (triangle order of every node is kept)
 */
export function boxPaint(nodes, o = {}) {
  const S = o.size || 1024, m = 4, CL = o.classes || {}, DUST = o.dust || [168, 152, 122], lowY = o.lowY || [0.15, 1.15];
  const cdef = n => ({ c: [150, 145, 118], rough: 0.72, metal: 0, noise: 0.07, dustTop: 0.22, dustLow: 0.45, weight: 1, ...(CL[n] || {}) });
  const charts = new Map(), flats = [], outNodes = [];
  nodes.forEach((nd, ni) => {
    const s = nd.soup, ctx = triCtx(s), nt = s.idx.length / 3, key = new Array(nt), maps = new Map(), pos = [], nrm = [], vch = [], idx = new Uint32Array(nt * 3); let nv = 0;
    for (let t = 0; t < nt; t++) {
      const c = ctx(t), cls = (o.cls && o.cls(c, ni)) || 'paint', a = s.idx[t * 3] * 3, b = s.idx[t * 3 + 1] * 3, d = s.idx[t * 3 + 2] * 3, p = s.pos;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], n = [Math.abs(uy * vz - uz * vy), Math.abs(uz * vx - ux * vz), Math.abs(ux * vy - uy * vx)];
      const ax = n[1] >= n[0] * 0.9 && n[1] >= n[2] * 0.9 ? 1 : n[0] >= n[2] ? 0 : 2, k = cdef(cls).flat ? 'F|' + cls : ni + '|' + cls + '|' + ax; key[t] = k;
      if (cdef(cls).flat) { if (!flats.includes(cls)) flats.push(cls); } else if (!charts.has(k)) charts.set(k, { k, ni, cls, ax, u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, tris: [] });
      let mp = maps.get(k); if (!mp) maps.set(k, mp = new Map());
      for (let j = 0; j < 3; j++) { const v = s.idx[t * 3 + j]; let w = mp.get(v); if (w === undefined) { w = nv++; mp.set(v, w); pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); nrm.push(s.nrm[v * 3], s.nrm[v * 3 + 1], s.nrm[v * 3 + 2]); vch.push(k); } idx[t * 3 + j] = w; }
      if (!cdef(cls).flat) charts.get(k).tris.push(t);
    }
    outNodes.push({ name: nd.name, soup: { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: new Float32Array(nv * 2), idx, triMat: s.triMat, triSrc: s.triSrc, mats: s.mats, srcs: s.srcs, textures: s.textures }, vch, key });
  });
  // chart coordinates: top -> (x, -z, y), side -> (z, -y, |x|), front -> (x, -y, |z|)
  const UVD = (ax, x, y, z) => (ax === 1 ? [x, -z, y] : ax === 0 ? [z, -y, Math.abs(x)] : [x, -y, Math.abs(z)]);
  for (const ch of charts.values()) { const s = outNodes[ch.ni].soup; for (const t of ch.tris) for (let j = 0; j < 3; j++) { const v = s.idx[t * 3 + j], q = UVD(ch.ax, s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]); ch.u0 = Math.min(ch.u0, q[0]); ch.u1 = Math.max(ch.u1, q[0]); ch.v0 = Math.min(ch.v0, q[1]); ch.v1 = Math.max(ch.v1, q[1]); } }
  const FP = 8, pad = 3, cell = FP + pad * 2, perRow = Math.floor(S / cell), strip = flats.length ? Math.ceil(flats.length / perRow) * cell : 0, H = S - strip, list = Array.from(charts.values());
  const place = d => { const rs = list.map(ch => { const wt = Math.sqrt(cdef(ch.cls).weight); return { ch, w: Math.max(3, Math.ceil((ch.u1 - ch.u0) * d * wt)) + 2 * m, h: Math.max(3, Math.ceil((ch.v1 - ch.v0) * d * wt)) + 2 * m, d: d * wt }; }).sort((a, b) => b.h - a.h);
    let x = 0, y = 0, rowH = 0; for (const r of rs) { if (r.w > S) return null; if (x + r.w > S) { x = 0; y += rowH; rowH = 0; } if (y + r.h > H) return null; r.x = x; r.y = y; x += r.w; rowH = Math.max(rowH, r.h); } return rs; };
  let lo = 1, hi = 4000, best = null; for (let i = 0; i < 30; i++) { const d = (lo + hi) / 2, r = place(d); if (r) { best = r; lo = d; } else hi = d; }
  if (!best) throw new Error('boxPaint: charts do not fit');
  const A = solid(S, S, [128, 128, 128]), O = solid(S, S, [255, 190, 0]), used = new Uint8Array(S * S);
  const tcl = new Uint8Array(S * S), cnames = [], cid = n => { let i = cnames.indexOf(n); if (i < 0) { cnames.push(n); i = cnames.length - 1; } return i + 1; };
  // re-bake: colour of the model's own pictures under a chart texel, averaged over ss x ss points inside the triangle that owns the texel
  const RB = o.rebake || null, SS = (RB && RB.ss) || 3, s2l = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, l2s = c => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const bil = (im, u, v, k) => { const fx = Math.min(im.w - 1.001, Math.max(0, u * im.w - 0.5)), fy = Math.min(im.h - 1.001, Math.max(0, v * im.h - 0.5)), x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, i0 = (y0 * im.w + x0) * 3 + k, i1 = i0 + im.w * 3; return (im.d[i0] * (1 - ax) + im.d[i0 + 3] * ax) * (1 - ay) + (im.d[i1] * (1 - ax) + im.d[i1 + 3] * ax) * ay; };
  function sampleSrc(ch, so, t, cx, cy, PX, PY) {
    const s0 = nodes[ch.ni].soup, mat = s0.mats[s0.triMat[t]], Ai = mat.bc >= 0 ? RB.tex.get(mat.bc) : null, Mi = mat.mr >= 0 ? RB.tex.get(mat.mr) : null, uv = s0.uv, ia = s0.idx[t * 3], ib = s0.idx[t * 3 + 1], ic = s0.idx[t * 3 + 2];
    const q = [0, 1, 2].map(j => { const v = so.idx[t * 3 + j], e = UVD(ch.ax, so.pos[v * 3], so.pos[v * 3 + 1], so.pos[v * 3 + 2]); return [PX(e[0]), PY(e[1])]; }), [[x0, y0], [x1, y1], [x2, y2]] = q, area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    let r = 0, g = 0, b = 0, ro = 0, me = 0, oc = 0, n = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const px = cx + (sx + 0.5) / SS - 0.5, py = cy + (sy + 0.5) / SS - 0.5; let w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area, w2 = 1 - w0 - w1;
      w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const ws = w0 + w1 + w2 || 1; w0 /= ws; w1 /= ws; w2 /= ws;
      let u = w0 * uv[ia * 2] + w1 * uv[ib * 2] + w2 * uv[ic * 2], v = w0 * uv[ia * 2 + 1] + w1 * uv[ib * 2 + 1] + w2 * uv[ic * 2 + 1]; u -= Math.floor(u); v -= Math.floor(v);
      if (Ai) { r += bil(Ai, u, v, 0); g += bil(Ai, u, v, 1); b += bil(Ai, u, v, 2); } else { r += 255; g += 255; b += 255; }
      if (Mi) { oc += mat.oc === mat.mr ? bil(Mi, u, v, 0) : 255; ro += bil(Mi, u, v, 1); me += bil(Mi, u, v, 2); } else { oc += 255; ro += 255; me += 255; } n++;
    }
    const B = mat.base, c = [r / n, g / n, b / n], c2 = B[0] > 0.995 && B[1] > 0.995 && B[2] > 0.995 ? c : c.map((x, k) => l2s(s2l(x) * B[k]));
    return { c: c2, rough: Math.min(1, ro / n / 255 * mat.rough), metal: Math.min(1, me / n / 255 * mat.metal), ao: oc / n / 255 };
  }
  for (const r of best) {
    const ch = r.ch, s = outNodes[ch.ni].soup, K = cdef(ch.cls), w = r.w, h = r.h, d = r.d, PX = u => m + (u - ch.u0) * d, PY = v => m + (v - ch.v0) * d, dep = new Float32Array(w * h).fill(-1e9), own = RB && !K.plain ? new Int32Array(w * h).fill(-1) : null;
    for (const t of ch.tris) {
      const q = [0, 1, 2].map(j => { const v = s.idx[t * 3 + j], e = UVD(ch.ax, s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]); s.uv[v * 2] = (r.x + PX(e[0])) / S; s.uv[v * 2 + 1] = (r.y + PY(e[1])) / S; return [PX(e[0]), PY(e[1]), e[2]]; });
      const [[x0, y0, h0], [x1, y1, h1], [x2, y2, h2]] = q, area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), mnx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1), mxx = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)) + 1), mny = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1), mxy = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)) + 1), hm = Math.max(h0, h1, h2), hn = Math.min(h0, h1, h2);
      if (Math.abs(area) < 1e-7) { if (mxx - mnx <= 4 && mxy - mny <= 4) for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) { const i = py * w + px; if (hm > dep[i]) dep[i] = hm; } continue; }
      const tol = 0.8 / Math.sqrt(Math.abs(area));
      for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) { const cx = px + 0.5, cy = py + 0.5, w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area, w2 = 1 - w0 - w1; if (w0 < -tol || w1 < -tol || w2 < -tol) continue; const hh = Math.max(hn, Math.min(hm, w0 * h0 + w1 * h1 + w2 * h2)), i = py * w + px; if (hh > dep[i]) { dep[i] = hh; if (own) own[i] = t; } }
    }
    // blurred depth: hollows are darker
    const R = Math.max(3, Math.round(d * 0.12)), tmp = new Float32Array(w * h), tc = new Float32Array(w * h), blur = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let acc = 0, n = 0; for (let x = -R; x < w + R; x++) { const xa = x + R, xr = x - R - 1; if (xa < w && dep[y * w + xa] > -1e8) { acc += dep[y * w + xa]; n++; } if (xr >= 0 && dep[y * w + xr] > -1e8) { acc -= dep[y * w + xr]; n--; } if (x >= 0 && x < w) { tmp[y * w + x] = acc; tc[y * w + x] = n; } } }
    for (let x = 0; x < w; x++) { let acc = 0, n = 0; for (let y = -R; y < h + R; y++) { const ya = y + R, yr = y - R - 1; if (ya < h) { acc += tmp[ya * w + x]; n += tc[ya * w + x]; } if (yr >= 0) { acc -= tmp[yr * w + x]; n -= tc[yr * w + x]; } if (y >= 0 && y < h) blur[y * w + x] = n > 0 ? acc / n : 0; } }
    const seed = ch.ni * 31 + ch.ax * 7;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, X = r.x + x, Y = r.y + y; if (dep[i] < -1e8 || X >= S || Y >= S || (own && own[i] < 0)) continue; const j = Y * S + X; used[j] = 1; tcl[j] = cid(ch.cls);
      const u = ch.u0 + (x + 0.5 - m) / d, v = ch.v0 + (y + 0.5 - m) / d, hgt = ch.ax === 1 ? dep[i] : -v;                       // height above the ground
      const n1 = fbm(u * 1.1, v * 1.1, seed + 1) - 0.5, n2 = ch.ax === 1 ? fbm(u * 2.3, v * 2.3, seed + 5) - 0.5 : fbm(u * 7, v * 0.9, seed + 5) - 0.5, n3 = fbm(u * 11, v * 11, seed + 3, 2) - 0.5;
      let f = 1 + K.noise * (1.5 * n1 + 1.2 * n2 + 0.7 * n3), ao = 1; const dd = (blur[i] - dep[i]) / 0.16; if (dd > 0) { ao = 1 - 0.3 * Math.min(1, dd); f *= 1 - 0.14 * Math.min(1, dd); } else f *= 1 + 0.035 * Math.min(1, -dd);
      let dust = (ch.ax === 1 ? K.dustTop : K.dustTop * 0.3) * (0.45 + 1.1 * fbm(u * 1.7, v * 1.7, seed + 9)) + K.dustLow * (1 - sstep(lowY[0], lowY[1], hgt)) * (0.6 + 0.8 * fbm(u * 3.1, v * 3.1, seed + 11)); dust = Math.max(0, Math.min(0.85, dust));
      let col = o.zone ? (o.zone(ch, u, v, hgt, K) || K.c) : K.c, rough = K.rough, metal = K.metal;
      if (own) { const sm = sampleSrc(ch, s, own[i], x + 0.5, y + 0.5, PX, PY); col = sm.c; rough = sm.rough; metal = sm.metal; ao *= sm.ao; }
      A.d[j * 3] = c8((col[0] * (1 - dust) + DUST[0] * dust) * f); A.d[j * 3 + 1] = c8((col[1] * (1 - dust) + DUST[1] * dust) * f); A.d[j * 3 + 2] = c8((col[2] * (1 - dust) + DUST[2] * dust) * f);
      O.d[j * 3] = c8(255 * ao); O.d[j * 3 + 1] = c8((rough + dust * 0.2) * 255 + (K.noise > 0 ? n3 * 40 : 0)); O.d[j * 3 + 2] = c8(metal * (1 - dust) * 255);
    }
  }
  const inv = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) inv[i] = used[i] ? 0 : 1;
  inpaint(A, inv, 10); inpaint(O, inv, 10);
  flats.forEach((n, i) => { const K = cdef(n), fx = (i % perRow) * cell + pad, fy = H + Math.floor(i / perRow) * cell + pad;
    for (let y = -pad; y < FP + pad; y++) for (let x = -pad; x < FP + pad; x++) { const X = fx + x, Y = fy + y; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const j = Y * S + X; A.d[j * 3] = K.c[0]; A.d[j * 3 + 1] = K.c[1]; A.d[j * 3 + 2] = K.c[2]; O.d[j * 3] = 255; O.d[j * 3 + 1] = c8(K.rough * 255); O.d[j * 3 + 2] = c8(K.metal * 255); }
    for (const nd of outNodes) for (let v = 0; v < nd.vch.length; v++) if (nd.vch[v] === 'F|' + n) { nd.soup.uv[v * 2] = (fx + FP / 2) / S; nd.soup.uv[v * 2 + 1] = (fy + FP / 2) / S; } });
  // after simplification triangles may span several charts: give every triangle the chart of its own facing again
  const rects = best.map(r => ({ r, x0: r.x / S, y0: r.y / S, x1: (r.x + r.w) / S, y1: (r.y + r.h) / S })), byKey = new Map(best.map(r => [r.ch.k, r]));
  const chartAt = (u, v) => { for (const q of rects) if (u >= q.x0 && u <= q.x1 && v >= q.y0 && v <= q.y1) return q.r; return null; };
  function reproject(ni, mesh) {
    const nt = mesh.idx.length / 3, p = mesh.pos, pos = [], nrm = [], uv = [], idx = new Uint32Array(nt * 3), maps = new Map(); let nv = 0, moved = 0;
    for (let t = 0; t < nt; t++) {
      const ia = mesh.idx[t * 3], ib = mesh.idx[t * 3 + 1], ic = mesh.idx[t * 3 + 2], cs = [ia, ib, ic].map(v => chartAt(mesh.uv[v * 2], mesh.uv[v * 2 + 1]));
      let key = 'keep', R = null;
      if (cs[0] || cs[1] || cs[2]) {
        const cnt = new Map(); for (const c of cs) if (c) cnt.set(c.ch.cls, (cnt.get(c.ch.cls) || 0) + 1); const cls = [...cnt].sort((a, b) => b[1] - a[1])[0][0];
        const a = ia * 3, b = ib * 3, d = ic * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], n = [Math.abs(uy * vz - uz * vy), Math.abs(uz * vx - ux * vz), Math.abs(ux * vy - uy * vx)];
        const ax = n[1] >= n[0] * 0.9 && n[1] >= n[2] * 0.9 ? 1 : n[0] >= n[2] ? 0 : 2;
        R = byKey.get(ni + '|' + cls + '|' + ax) || cs.find(c => c && c.ch.cls === cls && c.ch.ni === ni) || cs.find(c => c); key = R.ch.k; if (cs.some(c => c !== R)) moved++;
      }
      let mp = maps.get(key); if (!mp) maps.set(key, mp = new Map());
      for (let j = 0; j < 3; j++) { const v = mesh.idx[t * 3 + j]; let w = mp.get(v); if (w === undefined) { w = nv++; mp.set(v, w); pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); nrm.push(mesh.nrm[v * 3], mesh.nrm[v * 3 + 1], mesh.nrm[v * 3 + 2]);
          if (R) { const ch = R.ch, e = UVD(ch.ax, p[v * 3], p[v * 3 + 1], p[v * 3 + 2]), cu = Math.max(ch.u0, Math.min(ch.u1, e[0])), cv = Math.max(ch.v0, Math.min(ch.v1, e[1])); uv.push((R.x + m + (cu - ch.u0) * R.d) / S, (R.y + m + (cv - ch.v0) * R.d) / S); } else uv.push(mesh.uv[v * 2], mesh.uv[v * 2 + 1]); }
        idx[t * 3 + j] = w; }
    }
    return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx, moved };
  }
  const maskOf = (...names) => { const ids = names.map(n => cnames.indexOf(n) + 1).filter(Boolean), mk = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) if (ids.includes(tcl[i])) mk[i] = 1; return mk; };
  return { nodes: outNodes.map(n => ({ name: n.name, soup: n.soup })), a: A, o: O, density: lo, charts: best.length, reproject, maskOf, used };
}
