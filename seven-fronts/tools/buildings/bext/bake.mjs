// Retopo + rebake: a heavy or badly unwrapped library model becomes a clean low-poly shell with ONE new texture set
// (albedo, occlusion/roughness/metal, tangent-space normal), written as a plain .glb that the part pipeline reads like any download.
//   node tools/bake.mjs <id> [<id>...] | --all        specs: bakes.mjs        output: baked/<id>.glb, baked/<id>.json
// The shell is a position-only simplification of the source; its UV charts are planar projections; every texel looks the colour up
// on the source surface along the shell normal; ambient occlusion and the lost relief come from the source geometry.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as MS } from '/home/user/-/seven-fronts/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';
import { readGltf } from './gltf.mjs';
await MS.ready;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WORK = ROOT + '/work', OUT = ROOT + '/baked';
// which dark, not warm texels of upright faces are window panes, per building kind (brightness limit; y = height in game units they start at)
const GL = re => ({ mat: re }), CI = { h_cy: { lum: 0.24, warm: 1.4 }, h_ar1: { lum: 0.2, y: 0.8 }, h_ar4: { lum: 0.24, y: 0.8 }, h_pt1: { lum: 0.22, y: 0.7 }, h_pt2: { lum: 0.22, y: 0.7 }, h_ar2: { lum: 0.2, y: 0.8 }, c_work: { lum: 0.24, y: 0.8 }, s_front: { lum: 0.75, warm: 0.93 }, s_front2: { lum: 0.75, warm: 0.93 }, h_lui: GL(/^Part7Mtl/), h_mac: { mat: /^(material_7|material_2)$/, lum: 0.2 }, h_vil: GL(/^(03_-_Default|Solid_Glass)/), h_des: { lum: 0.13 }, c_stone: GL(/^Glass/), c_blk: { mat: /^Material\.01[03]$/, lum: 0.2 }, c_bal: { mat: /^(glass_b|shop)/, lum: 0.42, warm: 0.93 }, c_bal2: { mat: /^(glass_b|shop)/, lum: 0.42, warm: 0.93, top: 0.885 }, c_gr: { lum: 0.5, warm: 1.0 },
  c_off: { lum: 0.42, warm: 1.05 }, c_clin: { lum: 0.30, warm: 0.92 }, c_long: GL(/glass/), c_tower: GL(/^(glass|shop)/), c_mall: GL(/^(glass|door)/) }, TG = GL(/glass/i), WINS = { ...CI, e_hq: TG, e_barr: TG, e_guard: TG, e_kpp: TG, m_house: TG, m_dome2: TG };
Object.assign(WINS, (await import(new URL('../bakes-tower.mjs', import.meta.url))).WINS_TOWER);
const FAR_TRIS = { c_blk: 640, c_off: 1200, c_long: 1100, c_tower: 460, c_stone: 900, e_shop: 800, h_lui: 460, h_mac: 460, h_cy: 340 };
const { BAKES } = await import(ROOT + '/bakes.mjs?' + Date.now());
BAKES.push(...(await import(ROOT + '/bakes-mil.mjs?' + Date.now())).BAKES_MIL);
BAKES.push(...(await import(ROOT + '/bakes-tower.mjs?' + Date.now())).BAKES_TOWER);
if (fs.existsSync(ROOT + '/bakes-econ.mjs')) BAKES.push(...(await import(ROOT + '/bakes-econ.mjs?' + Date.now())).BAKES_ECON);
fs.mkdirSync(WORK + '/img', { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const md5 = b => crypto.createHash('md5').update(b).digest('hex');
const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)), toS = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

const imgCache = new Map();
function loadImg(g, t) {
  if (!t) return null; const im = g.images[t.image]; if (!im || !im.bytes || !['png', 'jpg'].includes(im.type)) return null;
  const h = md5(im.bytes).slice(0, 12); if (imgCache.has(h)) return imgCache.get(h);
  const src = `${WORK}/img/${h}.${im.type}`, raw = `${WORK}/img/${h}.raw`;
  if (!fs.existsSync(src)) fs.writeFileSync(src, im.bytes);
  if (!fs.existsSync(raw)) execFileSync('python3', ['-I', ROOT + '/tools/img2raw.py', src, raw, '2048']);
  const b = fs.readFileSync(raw), o = { w: b.readUInt32LE(0), h: b.readUInt32LE(4), d: b.subarray(8) }; imgCache.set(h, o); return o;
}
const S4 = new Float64Array(4);
function samp(img, u, v) {   // bilinear, repeating; result in S4 (0..255)
  const w = img.w, h = img.h, d = img.d; let x = (u - Math.floor(u)) * w - 0.5, y = (v - Math.floor(v)) * h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, xa = (x0 + w) % w, xb = (x0 + 1 + w) % w, ya = (y0 + h) % h, yb = (y0 + 1 + h) % h;
  const a = (ya * w + xa) * 4, b = (ya * w + xb) * 4, c = (yb * w + xa) * 4, e = (yb * w + xb) * 4, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  for (let k = 0; k < 4; k++) S4[k] = d[a + k] * w00 + d[b + k] * w10 + d[c + k] * w01 + d[e + k] * w11;
}
function png(w, h, ch, data) {
  const line = w * ch + 1, raw = Buffer.alloc(line * h); for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * ch, w * ch).copy(raw, y * line + 1);
  const chunk = (type, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(type, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = ch === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

function bake(spec) {
  const t0 = Date.now(), g = readGltf(ROOT + '/' + spec.src);
  const only = spec.only ? new RegExp(spec.only) : null, not = spec.not ? new RegExp(spec.not) : null, mcfg = spec.mats || {};
  const cfgOf = mi => (g.materials[mi] && (mcfg[g.materials[mi].name] ?? mcfg[String(mi)])) || mcfg['*'] || {};
  const draws = g.draws.filter(d => (!only || only.test(d.node + '#' + d.mesh)) && (!not || !not.test(d.node + '#' + d.mesh)) && !cfgOf(d.material).drop);
  if (!draws.length) throw new Error(spec.id + ': nothing selected');
  let nt = 0; for (const d of draws) nt += d.idx.length / 3;
  let SP = new Float64Array(nt * 9), SN = new Float32Array(nt * 9), SU = new Float32Array(nt * 6), SM = new Int16Array(nt), SH = new Uint8Array(nt);
  { let t = 0; const q = spec.crop;
    for (const d of draws) { const xf = g.materials[d.material]?.baseTex?.xf, cfg = cfgOf(d.material);
      for (let k = 0; k < d.idx.length; k += 3) {
        let cx = 0, cy = 0, cz = 0;
        for (let c = 0; c < 3; c++) { const v = d.idx[k + c], o = t * 9 + c * 3; SP[o] = d.pos[v * 3]; SP[o + 1] = d.pos[v * 3 + 1]; SP[o + 2] = d.pos[v * 3 + 2]; cx += SP[o] / 3; cy += SP[o + 1] / 3; cz += SP[o + 2] / 3;
          if (d.nor) { SN[o] = d.nor[v * 3]; SN[o + 1] = d.nor[v * 3 + 1]; SN[o + 2] = d.nor[v * 3 + 2]; }
          if (d.uv) { let u = d.uv[v * 2], w = d.uv[v * 2 + 1]; if (xf) { const of = xf.offset || [0, 0], sc = xf.scale || [1, 1], r = xf.rotation || 0, cs = Math.cos(r), sn = Math.sin(r), a = u * sc[0], b = w * sc[1]; u = cs * a + sn * b + of[0]; w = -sn * a + cs * b + of[1]; } SU[t * 6 + c * 2] = u; SU[t * 6 + c * 2 + 1] = w; } }
        if (spec.cut) {   // take storeys out: [y0, y1, ...] pairs; faces inside the band go, faces across it get shorter
          let gone = false; for (let b = 0; b < spec.cut.length; b += 2) { const [a, e] = [spec.cut[b], spec.cut[b + 1]]; if (Math.min(SP[t * 9 + 1], SP[t * 9 + 4], SP[t * 9 + 7]) >= a && Math.max(SP[t * 9 + 1], SP[t * 9 + 4], SP[t * 9 + 7]) <= e) gone = true; }
          if (gone) continue;
          for (let c = 0; c < 3; c++) { const o = t * 9 + c * 3 + 1, y = SP[o]; let off = 0; for (let b = 0; b < spec.cut.length; b += 2) { const [a, e] = [spec.cut[b], spec.cut[b + 1]]; off += y >= e ? e - a : y > a ? y - a : 0; } SP[o] = y - off; } }
        if (spec.keep && !spec.keep(cx, cy, cz, g.materials[d.material]?.name || '')) continue;
        if (q && (cx < q[0] || cy < q[1] || cz < q[2] || cx > q[3] || cy > q[4] || cz > q[5])) continue;
        const o = t * 9, ux = SP[o + 3] - SP[o], uy = SP[o + 4] - SP[o + 1], uz = SP[o + 5] - SP[o + 2], vx = SP[o + 6] - SP[o], vy = SP[o + 7] - SP[o + 1], vz = SP[o + 8] - SP[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-20) continue; nx /= l; ny /= l; nz /= l; if (spec.maxNy && Math.abs(ny) > spec.maxNy && cy < spec.maxNyBelow) continue;
        if (!d.nor) for (let c = 0; c < 3; c++) { SN[o + c * 3] = nx; SN[o + c * 3 + 1] = ny; SN[o + c * 3 + 2] = nz; }
        SM[t] = d.material; SH[t] = cfg.noShell ? 0 : 1; t++;
      } }
    nt = t; SP = SP.subarray(0, nt * 9); SN = SN.subarray(0, nt * 9); SU = SU.subarray(0, nt * 6); }
  // working space: centred, diagonal 10
  const bb = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let k = 0; k < SP.length; k += 3) for (let c = 0; c < 3; c++) { const v = SP[k + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
  const diag0 = Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]), WS = 10 / diag0, C0 = [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2];
  for (let k = 0; k < SP.length; k += 3) for (let c = 0; c < 3; c++) SP[k + c] = (SP[k + c] - C0[c]) * WS;
  const lo = [0, 1, 2].map(c => (bb[c] - C0[c]) * WS), hi = [0, 1, 2].map(c => (bb[c + 3] - C0[c]) * WS);
  const mats = g.materials.map((m, i) => { const c = cfgOf(i), flat = c.color != null;
    return { name: m.name, base: flat ? [(c.color >> 16 & 255) / 255, (c.color >> 8 & 255) / 255, (c.color & 255) / 255, 1] : m.base, flat, tex: flat || c.notex ? null : loadImg(g, m.baseTex), mr: loadImg(g, m.mrTex), ao: loadImg(g, m.aoTex),
      nm: c.normal === false || spec.srcNormal === false ? null : loadImg(g, m.normalTex), nsc: m.normalTex?.scale ?? 1, rough: c.rough ?? m.rough ?? 1, metal: c.metal ?? m.metal ?? 0, alpha: m.alphaMode !== 'OPAQUE' && c.alpha !== false,
      nored: c.nored || 0, tint: c.tint || null, sat: c.sat ?? null, mix: c.mix ? [(c.mix[0] >> 16 & 255) / 255, (c.mix[0] >> 8 & 255) / 255, (c.mix[0] & 255) / 255, c.mix[1]] : null, lift: c.lift ?? null, wk: c.weather ?? 1 }; });
  const MDEF = { name: '(none)', base: [0.7, 0.7, 0.7, 1], flat: false, tex: null, mr: null, ao: null, nm: null, nsc: 1, rough: 0.8, metal: 0, alpha: false, wk: 1 };
  // weathering in game units (spec.weather): tone drift, rain streaks on walls, damp at the foot, grime in the occluded corners, dust on flat tops
  const WX = spec.weather || null, GS = (spec.realHeight || 4) / (hi[1] - lo[1]), WT = WX && WX.tone != null ? [(WX.tone >> 16 & 255) / 255, (WX.tone >> 8 & 255) / 255, (WX.tone & 255) / 255] : [0.5, 0.43, 0.34];
  const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const a0 = h3(xi, yi, zi), a1 = h3(xi + 1, yi, zi), a2 = h3(xi, yi + 1, zi), a3 = h3(xi + 1, yi + 1, zi), b0 = h3(xi, yi, zi + 1), b1 = h3(xi + 1, yi, zi + 1), b2 = h3(xi, yi + 1, zi + 1), b3 = h3(xi + 1, yi + 1, zi + 1);
    const p0 = a0 + (a1 - a0) * u, p1 = a2 + (a3 - a2) * u, q0 = b0 + (b1 - b0) * u, q1 = b2 + (b3 - b2) * u, r0 = p0 + (p1 - p0) * v, r1 = q0 + (q1 - q0) * v; return r0 + (r1 - r0) * w; };
  const fbm = (x, y, z, oct = 4) => { let sum = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { sum += a * vn(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; } return sum / n; };

  // ---------- shell ----------
  const vmap = new Map(), wp = [], wi = [], Q = 1 / 2e-4;
  for (let t = 0; t < nt; t++) { if (!SH[t]) continue; for (let c = 0; c < 3; c++) { const o = t * 9 + c * 3, k = Math.round(SP[o] * Q) + ',' + Math.round(SP[o + 1] * Q) + ',' + Math.round(SP[o + 2] * Q); let i = vmap.get(k); if (i === undefined) { i = wp.length / 3; vmap.set(k, i); wp.push(SP[o], SP[o + 1], SP[o + 2]); } wi.push(i); } }
  let idx = [];
  for (let k = 0; k < wi.length; k += 3) if (wi[k] !== wi[k + 1] && wi[k + 1] !== wi[k + 2] && wi[k] !== wi[k + 2]) idx.push(wi[k], wi[k + 1], wi[k + 2]);
  if (spec.shellBox) {   // plain box around the source (walls with a rough face): the relief goes into the normal map
    const k = spec.shellBox, B = lo.map((v, c) => [v + (hi[c] - v) * k[c] , hi[c] - (hi[c] - v) * k[c]]); wp.length = 0; idx = [];
    for (let i = 0; i < 8; i++) wp.push(B[0][i & 1], B[1][i >> 1 & 1], B[2][i >> 2 & 1]);
    for (const [a, b, c, d] of [[1, 3, 7, 5], [4, 6, 2, 0], [2, 6, 7, 3], [0, 1, 5, 4], [5, 7, 6, 4], [0, 2, 3, 1]]) idx.push(a, b, c, a, c, d); }
  if (spec.shells) {   // hand-given closed volumes in source coordinates (after the cut): boxes [x0,y0,z0,x1,y1,z1] or { twist: [half, y0, y1, a0, a1, sections] }
    wp.length = 0; idx = [];
    for (const b of spec.shells) { const n0 = wp.length / 3, put = (x, y, z) => wp.push((x - C0[0]) * WS, (y - C0[1]) * WS, (z - C0[2]) * WS);
      if (b.twist) { const [h, y0, y1, a0, a1, n] = b.twist; for (let i = 0; i <= n; i++) for (let c = 0; c < 4; c++) { const a = a0 + (a1 - a0) * i / n + c * Math.PI / 2; put(Math.SQRT2 * h * Math.cos(a), y0 + (y1 - y0) * i / n, Math.SQRT2 * h * Math.sin(a)); }
        for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const p = n0 + i * 4 + c, q = n0 + i * 4 + (c + 1) % 4; idx.push(p, p + 4, q, q, p + 4, q + 4); }
        const t = n0 + n * 4; idx.push(t, t + 2, t + 1, t, t + 3, t + 2); }
      else { for (let i = 0; i < 8; i++) put(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]); for (const [e, f, c, d] of [[1, 3, 7, 5], [4, 6, 2, 0], [2, 6, 7, 3], [5, 7, 6, 4], [0, 2, 3, 1]]) idx.push(n0 + e, n0 + f, n0 + c, n0 + e, n0 + c, n0 + d); } } }
  if (spec.minComp) {   // loose small pieces do not go into the shell (their colour is still projected onto what lies behind)
    const par = new Int32Array(wp.length / 3).map((_, i) => i), find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let k = 0; k < idx.length; k += 3) { const a = find(idx[k]); par[find(idx[k + 1])] = a; par[find(idx[k + 2])] = a; }
    const cb = new Map(); for (let k = 0; k < idx.length; k++) { const r = find(idx[k]); let b = cb.get(r); if (!b) cb.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, 0]); for (let c = 0; c < 3; c++) { const v = wp[idx[k] * 3 + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } b[6]++; }
    const keep = new Map(); for (const [r, b] of cb) keep.set(r, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= spec.minComp * 10);
    const o = []; for (let k = 0; k < idx.length; k += 3) if (keep.get(find(idx[k]))) o.push(idx[k], idx[k + 1], idx[k + 2]); idx = o;
  }
  const wpos = Float32Array.from(wp); let si = Uint32Array.from(idx), serr = 0; const tgt = Math.floor(spec.tris) * 3, srcShell = si.length / 3;
  if (!spec.shells && si.length > tgt) for (const e of [spec.err ?? 0.02, 0.06, 0.15, 0.4]) { [si, serr] = MS.simplify(Uint32Array.from(idx), wpos, 3, tgt, e, spec.flags || ['Prune']); if (si.length <= tgt * 1.1) break; }
  // triangles of the shell
  const ST = si.length / 3, fn = new Float64Array(ST * 3), far = new Float64Array(ST); let areaTot = 0;
  { let o = 0; for (let t = 0; t < ST; t++) { const a = si[t * 3] * 3, b = si[t * 3 + 1] * 3, c = si[t * 3 + 2] * 3, ux = wpos[b] - wpos[a], uy = wpos[b + 1] - wpos[a + 1], uz = wpos[b + 2] - wpos[a + 2], vx = wpos[c] - wpos[a], vy = wpos[c + 1] - wpos[a + 1], vz = wpos[c + 2] - wpos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue;
      si[o * 3] = si[t * 3]; si[o * 3 + 1] = si[t * 3 + 1]; si[o * 3 + 2] = si[t * 3 + 2]; fn[o * 3] = nx / l; fn[o * 3 + 1] = ny / l; fn[o * 3 + 2] = nz / l; far[o] = l / 2; areaTot += l / 2; o++; }
    si = si.subarray(0, o * 3); }
  if (spec.dropBottom !== false) {   // the face the model stands on is never seen
    let o = 0; const yb = lo[1] + (spec.dropBottom ?? 0.012) * 10;
    for (let t = 0; t < si.length / 3; t++) { const a = si[t * 3] * 3, b2 = si[t * 3 + 1] * 3, c = si[t * 3 + 2] * 3; if (fn[t * 3 + 1] < -0.75 && Math.max(wpos[a + 1], wpos[b2 + 1], wpos[c + 1]) < yb) continue;
      si[o * 3] = si[t * 3]; si[o * 3 + 1] = si[t * 3 + 1]; si[o * 3 + 2] = si[t * 3 + 2]; fn[o * 3] = fn[t * 3]; fn[o * 3 + 1] = fn[t * 3 + 1]; fn[o * 3 + 2] = fn[t * 3 + 2]; far[o] = far[t]; o++; }
    si = si.subarray(0, o * 3); areaTot = 0; for (let t = 0; t < o; t++) areaTot += far[t]; }
  const NT = si.length / 3;
  // corner normals with a crease angle
  const crease = Math.cos((spec.crease ?? 42) * Math.PI / 180), fan = new Map(), cn = new Float32Array(NT * 9);
  for (let t = 0; t < NT; t++) for (let c = 0; c < 3; c++) { const v = si[t * 3 + c]; let l = fan.get(v); if (!l) fan.set(v, l = []); l.push(t); }
  for (let t = 0; t < NT; t++) for (let c = 0; c < 3; c++) { let x = 0, y = 0, z = 0; for (const q of fan.get(si[t * 3 + c])) if (fn[t * 3] * fn[q * 3] + fn[t * 3 + 1] * fn[q * 3 + 1] + fn[t * 3 + 2] * fn[q * 3 + 2] >= crease) { x += fn[q * 3] * far[q]; y += fn[q * 3 + 1] * far[q]; z += fn[q * 3 + 2] * far[q]; }
    const l = Math.hypot(x, y, z) || 1; cn[t * 9 + c * 3] = x / l; cn[t * 9 + c * 3 + 1] = y / l; cn[t * 9 + c * 3 + 2] = z / l; }

  // ---------- charts ----------
  const NV = wpos.length / 3, emap = new Map();
  for (let t = 0; t < NT; t++) for (let c = 0; c < 3; c++) { const a = si[t * 3 + c], b = si[t * 3 + (c + 1) % 3], k = a < b ? a * NV + b : b * NV + a; let l = emap.get(k); if (!l) emap.set(k, l = []); l.push(t); }
  const nbr = t => { const o = []; for (let c = 0; c < 3; c++) { const a = si[t * 3 + c], b = si[t * 3 + (c + 1) % 3], l = emap.get(a < b ? a * NV + b : b * NV + a); for (const q of l) if (q !== t) o.push(q); } return o; };
  const chartOf = new Int32Array(NT).fill(-1), cosA = Math.cos((spec.chartAngle ?? 36) * Math.PI / 180); let charts = [];
  const order = Array.from({ length: NT }, (_, i) => i).sort((a, b) => far[b] - far[a]);
  for (const s of order) { if (chartOf[s] >= 0) continue; const c = charts.length, list = [s]; chartOf[s] = c;
    for (let q = 0; q < list.length; q++) for (const nb of nbr(list[q])) if (chartOf[nb] < 0 && fn[nb * 3] * fn[s * 3] + fn[nb * 3 + 1] * fn[s * 3 + 1] + fn[nb * 3 + 2] * fn[s * 3 + 2] >= cosA) { chartOf[nb] = c; list.push(nb); }
    charts.push({ tris: list }); }
  const chartN = ch => { let x = 0, y = 0, z = 0, a = 0; for (const t of ch.tris) { x += fn[t * 3] * far[t]; y += fn[t * 3 + 1] * far[t]; z += fn[t * 3 + 2] * far[t]; a += far[t]; } const l = Math.hypot(x, y, z) || 1; ch.n = [x / l, y / l, z / l]; ch.area = a; };
  charts.forEach(chartN);
  // very small charts join a neighbour that faces roughly the same way
  const tiny = areaTot * (spec.tinyChart ?? 0.0006);
  for (let pass = 0; pass < 3; pass++) { let moved = 0;
    for (const ch of charts) { if (!ch.tris.length || ch.area >= tiny) continue; const ci = charts.indexOf(ch);
      for (const t of ch.tris.slice()) { let best = -1, bd = 0.25; for (const q of nbr(t)) { const c2 = chartOf[q]; if (c2 === ci) continue; const n = charts[c2].n, d = fn[t * 3] * n[0] + fn[t * 3 + 1] * n[1] + fn[t * 3 + 2] * n[2]; if (d > bd) { bd = d; best = c2; } }
        if (best >= 0) { chartOf[t] = best; charts[best].tris.push(t); ch.tris.splice(ch.tris.indexOf(t), 1); moved++; } } }
    charts.forEach(chartN); if (!moved) break; }
  charts = charts.filter(c => c.tris.length); charts.forEach((c, i) => { for (const t of c.tris) chartOf[t] = i; });
  for (const ch of charts) { const n = ch.n; let T;
    if (Math.abs(n[1]) < 0.85) { const l = Math.hypot(n[2], n[0]); T = [n[2] / l, 0, -n[0] / l]; } else { const d = n[0], l = Math.hypot(1 - d * n[0], d * n[1], d * n[2]); T = [(1 - d * n[0]) / l, -d * n[1] / l, -d * n[2] / l]; }
    let B = [n[1] * T[2] - n[2] * T[1], n[2] * T[0] - n[0] * T[2], n[0] * T[1] - n[1] * T[0]];
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; const ext = () => { u0 = 1e9; u1 = -1e9; v0 = 1e9; v1 = -1e9; for (const t of ch.tris) for (let c = 0; c < 3; c++) { const p = si[t * 3 + c] * 3, u = wpos[p] * T[0] + wpos[p + 1] * T[1] + wpos[p + 2] * T[2], v = wpos[p] * B[0] + wpos[p + 1] * B[1] + wpos[p + 2] * B[2]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } };
    ext(); if (v1 - v0 > u1 - u0) { const t2 = B; B = [-T[0], -T[1], -T[2]]; T = t2; ext(); }
    Object.assign(ch, { T, B, u0, u1, v0, v1 }); }
  // ---------- packing (skyline) ----------
  const S = spec.res || 1024, pad = spec.pad ?? (S >= 1024 ? 3 : 2);
  const sorted = charts.slice().sort((a, b) => (b.v1 - b.v0) - (a.v1 - a.v0));
  const tryPack = k => { const sky = new Int32Array(S);
    for (const ch of sorted) { const W = Math.ceil((ch.u1 - ch.u0) * k) + 2 * pad + 1, H = Math.ceil((ch.v1 - ch.v0) * k) + 2 * pad + 1; if (W > S || H > S) return false;
      let bx = -1, by = 1e9; for (let x = 0; x + W <= S; x += 2) { let y = 0; for (let i = x; i < x + W; i++) { if (sky[i] > y) { y = sky[i]; if (y >= by) break; } } if (y < by) { by = y; bx = x; if (y === 0) break; } }
      if (bx < 0 || by + H > S) return false; ch.x = bx; ch.y = by; ch.W = W; ch.H = H; for (let i = bx; i < bx + W; i++) sky[i] = by + H; }
    return true; };
  let k = S * Math.sqrt(0.92 / charts.reduce((a, c) => a + (c.u1 - c.u0) * (c.v1 - c.v0), 1e-9)), tries = 0; while (!tryPack(k) && tries++ < 80) k *= 0.965;
  if (tries >= 80) throw new Error(spec.id + ': charts do not fit');

  // ---------- acceleration grid over the source ----------
  const GN = spec.grid || 64, dim = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], cell = Math.max(...dim) / GN, gx = Math.max(1, Math.ceil(dim[0] / cell)), gy = Math.max(1, Math.ceil(dim[1] / cell)), gz = Math.max(1, Math.ceil(dim[2] / cell)), inv = 1 / cell;
  const cix = (v, c, n) => { const i = Math.floor((v - lo[c]) * inv); return i < 0 ? 0 : i >= n ? n - 1 : i; };
  const gcount = new Int32Array(gx * gy * gz + 1), tb = new Int32Array(nt * 6);
  for (let t = 0; t < nt; t++) { const o = t * 9; for (let c = 0; c < 3; c++) { const a = SP[o + c], b = SP[o + 3 + c], d = SP[o + 6 + c], n = c === 0 ? gx : c === 1 ? gy : gz; tb[t * 6 + c] = cix(Math.min(a, b, d) - 1e-6, c, n); tb[t * 6 + 3 + c] = cix(Math.max(a, b, d) + 1e-6, c, n); }
    for (let z = tb[t * 6 + 2]; z <= tb[t * 6 + 5]; z++) for (let y = tb[t * 6 + 1]; y <= tb[t * 6 + 4]; y++) for (let x = tb[t * 6]; x <= tb[t * 6 + 3]; x++) gcount[(z * gy + y) * gx + x + 1]++; }
  for (let i = 1; i < gcount.length; i++) gcount[i] += gcount[i - 1];
  const gstart = gcount, gfill = Int32Array.from(gstart.subarray(0, gstart.length - 1)), glist = new Int32Array(gstart[gstart.length - 1]);
  for (let t = 0; t < nt; t++) for (let z = tb[t * 6 + 2]; z <= tb[t * 6 + 5]; z++) for (let y = tb[t * 6 + 1]; y <= tb[t * 6 + 4]; y++) for (let x = tb[t * 6]; x <= tb[t * 6 + 3]; x++) glist[gfill[(z * gy + y) * gx + x]++] = t;
  const stamp = new Int32Array(nt); let qid = 0, HU = 0, HV = 0;
  function isect(s, px, py, pz, dx, dy, dz) {
    const o = s * 9, ax = SP[o], ay = SP[o + 1], az = SP[o + 2], e1x = SP[o + 3] - ax, e1y = SP[o + 4] - ay, e1z = SP[o + 5] - az, e2x = SP[o + 6] - ax, e2y = SP[o + 7] - ay, e2z = SP[o + 8] - az;
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-13 && det < 1e-13) return NaN;
    const f = 1 / det, sx = px - ax, sy = py - ay, sz = pz - az, u = f * (sx * hx + sy * hy + sz * hz); if (u < -1e-4 || u > 1.0001) return NaN;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < -1e-4 || u + v > 1.0001) return NaN;
    HU = u; HV = v; return f * (e2x * qx + e2y * qy + e2z * qz);
  }
  const gnor = (s, o) => { const p = s * 9, ux = SP[p + 3] - SP[p], uy = SP[p + 4] - SP[p + 1], uz = SP[p + 5] - SP[p + 2], vx = SP[p + 6] - SP[p], vy = SP[p + 7] - SP[p + 1], vz = SP[p + 8] - SP[p + 2]; o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; };
  const GNM = [0, 0, 0];
  // surface point for a shell texel: the outermost outward-facing hit close to the shell, else the nearest hit, else the closest point
  const dIn = (spec.dIn ?? 0.022) * 10, dOut = (spec.dOut ?? 0.012) * 10; let HS = -1, HT = 0, hu = 0, hv = 0;
  function find(px, py, pz, nx, ny, nz) {
    qid++; let bestO = -1, tO = -1e9, uO = 0, vO = 0, bestA = -1, tA = 1e9, uA = 0, vA = 0;
    const x0 = cix(Math.min(px - nx * dIn, px + nx * dOut), 0, gx), x1 = cix(Math.max(px - nx * dIn, px + nx * dOut), 0, gx), y0 = cix(Math.min(py - ny * dIn, py + ny * dOut), 1, gy), y1 = cix(Math.max(py - ny * dIn, py + ny * dOut), 1, gy), z0 = cix(Math.min(pz - nz * dIn, pz + nz * dOut), 2, gz), z1 = cix(Math.max(pz - nz * dIn, pz + nz * dOut), 2, gz);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = (z * gy + y) * gx + x;
      for (let i = gstart[c], e = gstart[c + 1]; i < e; i++) { const s = glist[i]; if (stamp[s] === qid) continue; stamp[s] = qid;
        const t = isect(s, px, py, pz, nx, ny, nz); if (!(t >= -dIn && t <= dOut)) continue;
        gnor(s, GNM); if (GNM[0] * nx + GNM[1] * ny + GNM[2] * nz > 0 && t > tO) { tO = t; bestO = s; uO = HU; vO = HV; }
        if (Math.abs(t) < Math.abs(tA)) { tA = t; bestA = s; uA = HU; vA = HV; } } }
    if (bestO >= 0) { HS = bestO; HT = tO; hu = uO; hv = vO; return true; }
    if (bestA >= 0) { HS = bestA; HT = tA; hu = uA; hv = vA; return true; }
    return false;
  }
  function closest(px, py, pz, rad) {   // closest point on the source within rad; sets HS, hu, hv
    qid++; let best = -1, bd = rad * rad, bu = 0, bv = 0;
    const x0 = cix(px - rad, 0, gx), x1 = cix(px + rad, 0, gx), y0 = cix(py - rad, 1, gy), y1 = cix(py + rad, 1, gy), z0 = cix(pz - rad, 2, gz), z1 = cix(pz + rad, 2, gz);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = (z * gy + y) * gx + x;
      for (let i = gstart[c], e = gstart[c + 1]; i < e; i++) { const s = glist[i]; if (stamp[s] === qid) continue; stamp[s] = qid;
        const o = s * 9, ax = SP[o], ay = SP[o + 1], az = SP[o + 2], abx = SP[o + 3] - ax, aby = SP[o + 4] - ay, abz = SP[o + 5] - az, acx = SP[o + 6] - ax, acy = SP[o + 7] - ay, acz = SP[o + 8] - az, apx = px - ax, apy = py - ay, apz = pz - az;
        const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let u, v;
        if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; } else { const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
          if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; } else { const vc = d1 * d4 - d3 * d2;
            if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; } else { const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
              if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; } else { const vb = d5 * d2 - d1 * d6;
                if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); } else { const va = d3 * d6 - d5 * d4;
                  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); u = 1 - w; v = w; } else { const dn = 1 / (va + vb + vc); u = vb * dn; v = vc * dn; } } } } } }
        const qx = ax + abx * u + acx * v - px, qy = ay + aby * u + acy * v - py, qz = az + abz * u + acz * v - pz, dd = qx * qx + qy * qy + qz * qz; if (dd < bd) { bd = dd; best = s; bu = u; bv = v; } } }
    if (best < 0) return false; HS = best; hu = bu; hv = bv; return true;
  }
  // nearest hit of a ray within maxT (grid walk); -1 = free
  function ray(ox, oy, oz, dx, dy, dz, maxT) {
    let x = cix(ox, 0, gx), y = cix(oy, 1, gy), z = cix(oz, 2, gz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) > 1e-12 ? 1 / dx : 1e30 * sx, iy = Math.abs(dy) > 1e-12 ? 1 / dy : 1e30 * sy, iz = Math.abs(dz) > 1e-12 ? 1 / dz : 1e30 * sz;
    let tx = ((lo[0] + (x + (sx > 0 ? 1 : 0)) * cell) - ox) * ix, ty = ((lo[1] + (y + (sy > 0 ? 1 : 0)) * cell) - oy) * iy, tz = ((lo[2] + (z + (sz > 0 ? 1 : 0)) * cell) - oz) * iz; const ddx = cell * Math.abs(ix), ddy = cell * Math.abs(iy), ddz = cell * Math.abs(iz);
    for (;;) { const c = (z * gy + y) * gx + x, tExit = Math.min(tx, ty, tz); let best = 1e30;
      for (let i = gstart[c], e = gstart[c + 1]; i < e; i++) { const t = isect(glist[i], ox, oy, oz, dx, dy, dz); if (t > 1e-6 && t <= tExit + 1e-6 && t < best) best = t; }
      if (best < 1e30) return best < maxT ? best : -1; if (tExit > maxT) return -1;
      if (tx <= ty && tx <= tz) { x += sx; if (x < 0 || x >= gx) return -1; tx += ddx; } else if (ty <= tz) { y += sy; if (y < 0 || y >= gy) return -1; ty += ddy; } else { z += sz; if (z < 0 || z >= gz) return -1; tz += ddz; } }
  }

  // ---------- bake ----------
  const col = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 3), nrm = new Uint8Array(S * S * 3), pri = new Uint8Array(S * S), aoF = new Float32Array(S * S), WN = WINS[spec.id.replace(/_f$/, '')] || null, win = WN ? new Uint8Array(S * S) : null; let winShare = 0;
  const AOK = spec.aoRays ?? 14, aoDist = (spec.aoDist ?? 0.07) * 10, aoStr = spec.ao ?? 1, ground = spec.ground === false ? null : lo[1];
  const aoDirs = []; for (let i = 0; i < AOK; i++) { const r = Math.sqrt((i + 0.5) / AOK), a = i * 2.39996323; aoDirs.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
  let anyAlpha = false, miss = 0, filled = 0, viaClosest = 0; const sn = [0, 0, 0];
  const outV = [], outN = [], outUV = [], outI = [], vkey = new Map();
  for (const [ci, ch] of charts.entries()) { const { T, B } = ch;
    const px = p => ch.x + pad + 0.5 + (wpos[p] * T[0] + wpos[p + 1] * T[1] + wpos[p + 2] * T[2] - ch.u0) * k, py = p => ch.y + pad + 0.5 + (ch.v1 - (wpos[p] * B[0] + wpos[p + 1] * B[1] + wpos[p + 2] * B[2])) * k;
    for (const t of ch.tris) { const ia = si[t * 3] * 3, ib = si[t * 3 + 1] * 3, ic = si[t * 3 + 2] * 3, xa = px(ia), ya = py(ia), xb = px(ib), yb = py(ib), xc = px(ic), yc = py(ic);
      for (let c = 0; c < 3; c++) { const p = si[t * 3 + c] * 3, nx = cn[t * 9 + c * 3], ny = cn[t * 9 + c * 3 + 1], nz = cn[t * 9 + c * 3 + 2], key = ci + ':' + si[t * 3 + c] + ':' + Math.round(nx * 64) + ',' + Math.round(ny * 64) + ',' + Math.round(nz * 64); let vi = vkey.get(key);
        if (vi === undefined) { vi = outV.length / 3; vkey.set(key, vi); outV.push(wpos[p] / WS + C0[0], wpos[p + 1] / WS + C0[1], wpos[p + 2] / WS + C0[2]); outN.push(nx, ny, nz); outUV.push(px(p) / S, py(p) / S); } outI.push(vi); }
      const den = (yb - yc) * (xa - xc) + (xc - xb) * (ya - yc); if (Math.abs(den) < 1e-9) continue;
      const lab = Math.hypot(xb - xa, yb - ya), lbc = Math.hypot(xc - xb, yc - yb), lca = Math.hypot(xa - xc, ya - yc), h2 = Math.abs(den), tol = 1.05;
      const X0 = Math.max(0, Math.floor(Math.min(xa, xb, xc) - 1.5)), X1 = Math.min(S - 1, Math.ceil(Math.max(xa, xb, xc) + 1.5)), Y0 = Math.max(0, Math.floor(Math.min(ya, yb, yc) - 1.5)), Y1 = Math.min(S - 1, Math.ceil(Math.max(ya, yb, yc) + 1.5));
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const fx = X + 0.5, fy = Y + 0.5;
        let wa = ((yb - yc) * (fx - xc) + (xc - xb) * (fy - yc)) / den, wb = ((yc - ya) * (fx - xc) + (xa - xc) * (fy - yc)) / den, wc = 1 - wa - wb;
        // signed distance (texels) to the three edges: wa * |den| / |bc| and so on
        const da = wa * h2 / lbc, db = wb * h2 / lca, dc = wc * h2 / lab, dm = Math.min(da, db, dc); if (dm < -tol) continue;
        const pr = dm >= 0 ? 2 : 1, o = Y * S + X; if (pri[o] >= pr) continue;
        if (pr === 1) { wa = Math.max(wa, -0.02); wb = Math.max(wb, -0.02); wc = Math.max(wc, -0.02); const s3 = wa + wb + wc; wa /= s3; wb /= s3; wc /= s3; }
        const Px = wpos[ia] * wa + wpos[ib] * wb + wpos[ic] * wc, Py = wpos[ia + 1] * wa + wpos[ib + 1] * wb + wpos[ic + 1] * wc, Pz = wpos[ia + 2] * wa + wpos[ib + 2] * wb + wpos[ic + 2] * wc;
        let Nx = cn[t * 9] * wa + cn[t * 9 + 3] * wb + cn[t * 9 + 6] * wc, Ny = cn[t * 9 + 1] * wa + cn[t * 9 + 4] * wb + cn[t * 9 + 7] * wc, Nz = cn[t * 9 + 2] * wa + cn[t * 9 + 5] * wb + cn[t * 9 + 8] * wc; { const l = Math.hypot(Nx, Ny, Nz) || 1; Nx /= l; Ny /= l; Nz /= l; }
        let ok = find(Px, Py, Pz, fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]); if (!ok) { ok = closest(Px, Py, Pz, dIn * 2.5); if (ok) viaClosest++; }
        if (!ok) { miss++; continue; }
        const s = HS, w0 = 1 - hu - hv, m = mats[SM[s]] || MDEF, su = SU[s * 6] * w0 + SU[s * 6 + 2] * hu + SU[s * 6 + 4] * hv, sv = SU[s * 6 + 1] * w0 + SU[s * 6 + 3] * hu + SU[s * 6 + 5] * hv;
        let r, gC, b, a = 1;
        if (m.tex) { samp(m.tex, su, sv); r = S4[0] / 255; gC = S4[1] / 255; b = S4[2] / 255; a = S4[3] / 255 * m.base[3]; if (m.base[0] !== 1 || m.base[1] !== 1 || m.base[2] !== 1) { r = toS(toLin(r) * m.base[0]); gC = toS(toLin(gC) * m.base[1]); b = toS(toLin(b) * m.base[2]); } }
        else if (m.flat) { r = m.base[0]; gC = m.base[1]; b = m.base[2]; } else { r = toS(m.base[0]); gC = toS(m.base[1]); b = toS(m.base[2]); a = m.base[3]; }
        if (m.nored && r > 0.16 && r > 1.75 * Math.max(gC, b)) { const l = 0.45 * r + 0.3 * gC; r = l * 1.05; gC = l; b = l * 0.88; }   // stars, flags and signs lose their red
        if (m.sat != null) { const l = 0.299 * r + 0.587 * gC + 0.114 * b; r = l + (r - l) * m.sat; gC = l + (gC - l) * m.sat; b = l + (b - l) * m.sat; }
        if (m.tint) { r *= m.tint[0]; gC *= m.tint[1]; b *= m.tint[2]; }
        if (m.lift != null) { const l = Math.max(1e-4, 0.299 * r + 0.587 * gC + 0.114 * b), k = Math.pow(l, m.lift) / l; r = Math.min(1, r * k); gC = Math.min(1, gC * k); b = Math.min(1, b * k); }   // lifts the dark end (lift < 1): less stain contrast
        if (m.mix) { const q = m.mix[3]; r += (m.mix[0] - r) * q; gC += (m.mix[1] - gC) * q; b += (m.mix[2] - b) * q; }
        if (!m.alpha) a = 1; else if (a < 0.999) anyAlpha = true;
        let rough = m.rough, metal = m.metal, ao = 1;
        if (m.mr) { samp(m.mr, su, sv); rough *= S4[1] / 255; metal *= S4[2] / 255; } if (m.ao) { samp(m.ao, su, sv); ao = S4[0] / 255; }
        // source normal (smooth, with its normal map), flipped to the shell side
        sn[0] = SN[s * 9] * w0 + SN[s * 9 + 3] * hu + SN[s * 9 + 6] * hv; sn[1] = SN[s * 9 + 1] * w0 + SN[s * 9 + 4] * hu + SN[s * 9 + 7] * hv; sn[2] = SN[s * 9 + 2] * w0 + SN[s * 9 + 5] * hu + SN[s * 9 + 8] * hv;
        { let l = Math.hypot(sn[0], sn[1], sn[2]); if (l < 1e-6) { gnor(s, sn); l = Math.hypot(sn[0], sn[1], sn[2]) || 1; } sn[0] /= l; sn[1] /= l; sn[2] /= l; }
        if (sn[0] * fn[t * 3] + sn[1] * fn[t * 3 + 1] + sn[2] * fn[t * 3 + 2] < 0) { sn[0] = -sn[0]; sn[1] = -sn[1]; sn[2] = -sn[2]; }
        const hx = SP[s * 9] * w0 + SP[s * 9 + 3] * hu + SP[s * 9 + 6] * hv, hy = SP[s * 9 + 1] * w0 + SP[s * 9 + 4] * hu + SP[s * 9 + 7] * hv, hz = SP[s * 9 + 2] * w0 + SP[s * 9 + 5] * hu + SP[s * 9 + 8] * hv;
        let dnx = sn[0], dny = sn[1], dnz = sn[2];
        if (m.nm) { const p = s * 9, e1x = SP[p + 3] - SP[p], e1y = SP[p + 4] - SP[p + 1], e1z = SP[p + 5] - SP[p + 2], e2x = SP[p + 6] - SP[p], e2y = SP[p + 7] - SP[p + 1], e2z = SP[p + 8] - SP[p + 2], du1 = SU[s * 6 + 2] - SU[s * 6], dv1 = SU[s * 6 + 3] - SU[s * 6 + 1], du2 = SU[s * 6 + 4] - SU[s * 6], dv2 = SU[s * 6 + 5] - SU[s * 6 + 1], dt = du1 * dv2 - du2 * dv1;
          if (Math.abs(dt) > 1e-14) { let tx = (e1x * dv2 - e2x * dv1) / dt, ty = (e1y * dv2 - e2y * dv1) / dt, tz = (e1z * dv2 - e2z * dv1) / dt, bx = (e2x * du1 - e1x * du2) / dt, by = (e2y * du1 - e1y * du2) / dt, bz = (e2z * du1 - e1z * du2) / dt;
            const d1 = tx * sn[0] + ty * sn[1] + tz * sn[2]; tx -= sn[0] * d1; ty -= sn[1] * d1; tz -= sn[2] * d1; let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
            const d2 = bx * sn[0] + by * sn[1] + bz * sn[2]; bx -= sn[0] * d2; by -= sn[1] * d2; bz -= sn[2] * d2; l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l;
            samp(m.nm, su, sv); const mx = (S4[0] / 127.5 - 1) * m.nsc, my = -(S4[1] / 127.5 - 1) * m.nsc, mz = Math.max(0.05, S4[2] / 127.5 - 1);   // green points against +v
            dnx = tx * mx + bx * my + sn[0] * mz; dny = ty * mx + by * my + sn[1] * mz; dnz = tz * mx + bz * my + sn[2] * mz; const l2 = Math.hypot(dnx, dny, dnz) || 1; dnx /= l2; dny /= l2; dnz /= l2; } }
        // tangent frame of the shell at this texel
        let tx = T[0], ty = T[1], tz = T[2]; { const d = tx * Nx + ty * Ny + tz * Nz; tx -= Nx * d; ty -= Ny * d; tz -= Nz * d; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; }
        const bx = Ny * tz - Nz * ty, by = Nz * tx - Nx * tz, bz = Nx * ty - Ny * tx;
        let n0 = dnx * tx + dny * ty + dnz * tz, n1 = dnx * bx + dny * by + dnz * bz, n2 = dnx * Nx + dny * Ny + dnz * Nz; const ns = spec.relief ?? 1; n0 *= ns; n1 *= ns; if (n2 < 0.15) n2 = 0.15; { const l = Math.hypot(n0, n1, n2); n0 /= l; n1 /= l; n2 /= l; }
        // ambient occlusion from the source geometry (and the ground plane)
        if (AOK && aoStr > 0) { let occ = 0; const e = 0.004 * 10, ox = hx + sn[0] * e, oy = hy + sn[1] * e, oz = hz + sn[2] * e;
          let ax = Math.abs(sn[1]) < 0.9 ? 0 : 1, ay = Math.abs(sn[1]) < 0.9 ? 1 : 0, az = 0; let ux = ay * sn[2] - az * sn[1], uy = az * sn[0] - ax * sn[2], uz = ax * sn[1] - ay * sn[0]; { const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l; }
          const vx = sn[1] * uz - sn[2] * uy, vy = sn[2] * ux - sn[0] * uz, vz = sn[0] * uy - sn[1] * ux, rot = ((X * 73856093 ^ Y * 19349663) >>> 0) % 628 / 100, cr = Math.cos(rot), sr = Math.sin(rot);
          for (const d of aoDirs) { const lx = d[0] * cr - d[1] * sr, ly = d[0] * sr + d[1] * cr, dx = ux * lx + vx * ly + sn[0] * d[2], dy = uy * lx + vy * ly + sn[1] * d[2], dz = uz * lx + vz * ly + sn[2] * d[2];
            let tt = ray(ox, oy, oz, dx, dy, dz, aoDist); if (ground != null && dy < -1e-4) { const tg = (ground - oy) / dy; if (tg > 0 && tg < aoDist && (tt < 0 || tg < tt)) tt = tg; }
            if (tt >= 0) occ += 1 - tt / aoDist; }
          ao *= 1 - aoStr * Math.min(1, occ / AOK * 1.6); }
        if (WN && Math.abs(fn[t * 3 + 1]) < 0.5 && WN.mat && WN.mat.test(m.name || '')) win[o] = 1; else if (WN && WN.lum && Math.abs(fn[t * 3 + 1]) < 0.5) { const l = 0.299 * r + 0.587 * gC + 0.114 * b, hh = (Py - lo[1]) * GS; if (hh > (WN.y ?? 0.25) && l < WN.lum && l > (WN.min ?? 0) && r < Math.max(gC, b) * (WN.warm ?? 1.25) + 0.02) win[o] = 1; }
        if (WN && WN.top && (Py - lo[1]) / (hi[1] - lo[1]) > WN.top) win[o] = 0;      // plant boxes on the roof have no rooms
        if (WN && WN.at && Math.abs(fn[t * 3 + 1]) < 0.5) { const q = WN.at(Px / WS + C0[0], Py / WS + C0[1], Pz / WS + C0[2]); if (q != null) win[o] = q; }
        // sides the source left open or black: plain plaster with a regular grid of panes. back(x, y, z, nx, nz) -> 0 wall, 1 pane, null as sampled
        if (spec.back && Math.abs(fn[t * 3 + 1]) < 0.5) { const q = spec.back(Px / WS + C0[0], Py / WS + C0[1], Pz / WS + C0[2], fn[t * 3], fn[t * 3 + 2]); if (q != null) { win[o] = q; [r, gC, b] = spec.wall.map(v => v / 255); rough = 0.85; metal = 0; ao = 1; n0 = n1 = 0; n2 = 1; } }
        if (WX && m.wk > 0) { const wx = Px * GS, wy = (Py - lo[1]) * GS, wz = Pz * GS, fy = fn[t * 3 + 1], wall = Math.max(0, 1 - Math.abs(fy) * 1.6), top = Math.max(0, fy - 0.5) * 2, K = m.wk;
          const drift = 1 + (fbm(wx * 0.55 + 3.1, wy * 0.55, wz * 0.55 + 9.7) - 0.5) * 2 * (WX.macro ?? 0.14) * K;
          const along = Px * T[0] * GS + Pz * T[2] * GS + Py * T[1] * GS, st = Math.max(0, fbm(along * 4.2 + ci * 7.3, wy * 0.32, ci * 1.7, 3) - 0.5) * 2.6 * Math.min(1, 0.35 + wy * 0.35);
          const damp = Math.max(0, 1 - (wy + (fbm(along * 1.3, 0.5, ci * 3.1, 3) - 0.5) * 0.7) / (WX.dampH ?? 0.75));
          const grime = Math.pow(Math.max(0, 1 - ao), 1.3);
          let am = (st * (WX.streak ?? 0.35) + damp * damp * (WX.damp ?? 0.5)) * wall + grime * (WX.grime ?? 0.5); am = Math.min(0.85, am * K);
          r *= drift; gC *= drift; b *= drift;
          r += (r * WT[0] * 1.25 - r) * am; gC += (gC * WT[1] * 1.25 - gC) * am; b += (b * WT[2] * 1.25 - b) * am;
          if (top > 0 && (WX.dust ?? 0.3) > 0) { const d = Math.min(1, Math.max(0, fbm(wx * 0.9 + 17, wy, wz * 0.9 + 5) - 0.32) * 2.4) * top * (WX.dust ?? 0.3) * K; r += (0.56 - r) * d; gC += (0.52 - gC) * d; b += (0.45 - b) * d; }
          rough = Math.min(1, rough + am * 0.2); }
        col[o * 4] = Math.max(0, Math.min(255, Math.round(r * 255))); col[o * 4 + 1] = Math.max(0, Math.min(255, Math.round(gC * 255))); col[o * 4 + 2] = Math.max(0, Math.min(255, Math.round(b * 255))); col[o * 4 + 3] = Math.round(a * 255);
        pri[o] = pr; filled++; aoF[o] = ao;
        orm[o * 3 + 1] = Math.round(Math.max(0, Math.min(1, rough)) * 255); orm[o * 3 + 2] = Math.round(Math.max(0, Math.min(1, metal)) * 255);
        nrm[o * 3] = Math.round((n0 * 0.5 + 0.5) * 255); nrm[o * 3 + 1] = Math.round((n1 * 0.5 + 0.5) * 255); nrm[o * 3 + 2] = Math.round((n2 * 0.5 + 0.5) * 255);
      } } }
  if (WN) {   // window panes: smooth dark blue glass (the night material lights such texels); single dark specks and joints are left alone
    let w = win; for (let pass = 0; pass < (WN.mat && !WN.lum ? 0 : 1); pass++) { const q = new Uint8Array(S * S); for (let Y = 2; Y < S - 2; Y++) for (let X = 2; X < S - 2; X++) { const o = Y * S + X; if (!pri[o]) continue; let c = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) c += w[o + j * S + i]; q[o] = c >= 11 ? 1 : 0; } w = q; }
    let n = 0; for (let o = 0; o < S * S; o++) if (w[o]) { n++; const v = 0.9 + 0.25 * ((col[o * 4] + col[o * 4 + 1] + col[o * 4 + 2]) / 765); const pc = WN.rgb || [40, 52, 78]; col[o * 4] = pc[0] * v; col[o * 4 + 1] = pc[1] * v; col[o * 4 + 2] = pc[2] * v; orm[o * 3 + 1] = 0; orm[o * 3 + 2] = 0; nrm[o * 3] = 128; nrm[o * 3 + 1] = 128; nrm[o * 3 + 2] = 255; } else if (orm[o * 3 + 1] < 90) orm[o * 3 + 1] = 90;
    winShare = n / Math.max(1, filled); if (process.env.WINPIC) { const q = new Uint8Array(S * S * 3); for (let o = 0; o < S * S; o++) for (let c = 0; c < 3; c++) q[o * 3 + c] = w[o] ? [255, 200, 40][c] : col[o * 4 + c]; fs.writeFileSync(`${OUT}/${spec.id}.win.png`, png(S, S, 3, q)); }
  }
  // soften the occlusion noise (3x3 over valid texels), then grow every channel into the gutters
  for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) { const o = Y * S + X; if (!pri[o]) continue; let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= S || y >= S) continue; const q = y * S + x; if (pri[q]) { const w = (i || j) ? 1 : 2; s += aoF[q] * w; n += w; } } orm[o * 3] = Math.round(Math.max(0, Math.min(1, s / n)) * 255); }
  let have = Uint8Array.from(pri, v => (v ? 1 : 0));
  for (let pass = 0; pass < (spec.dilate ?? 10); pass++) { const nh = Uint8Array.from(have); let any = false;
    for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) { const o = Y * S + X; if (have[o]) continue; let n = 0; const acc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= S || y >= S) continue; const q = y * S + x; if (!have[q]) continue; n++; for (let c = 0; c < 4; c++) acc[c] += col[q * 4 + c]; for (let c = 0; c < 3; c++) { acc[4 + c] += orm[q * 3 + c]; acc[7 + c] += nrm[q * 3 + c]; } }
      if (!n) continue; any = true; nh[o] = 1; for (let c = 0; c < 4; c++) col[o * 4 + c] = Math.round(acc[c] / n); for (let c = 0; c < 3; c++) { orm[o * 3 + c] = Math.round(acc[4 + c] / n); nrm[o * 3 + c] = Math.round(acc[7 + c] / n); } }
    have = nh; if (!any) break; }
  { let r = 0, gg = 0, b = 0, n = 0; for (let o = 0; o < S * S; o++) if (pri[o]) { r += col[o * 4]; gg += col[o * 4 + 1]; b += col[o * 4 + 2]; n++; } n = n || 1;
    for (let o = 0; o < S * S; o++) if (!have[o]) { col[o * 4] = r / n; col[o * 4 + 1] = gg / n; col[o * 4 + 2] = b / n; col[o * 4 + 3] = 255; orm[o * 3] = 255; orm[o * 3 + 1] = 230; orm[o * 3 + 2] = 0; nrm[o * 3] = 128; nrm[o * 3 + 1] = 128; nrm[o * 3 + 2] = 255; } }
  let rgb = col, ch = 4; if (!anyAlpha) { rgb = new Uint8Array(S * S * 3); for (let o = 0; o < S * S; o++) { rgb[o * 3] = col[o * 4]; rgb[o * 3 + 1] = col[o * 4 + 1]; rgb[o * 3 + 2] = col[o * 4 + 2]; } ch = 3; }


  // ---------- repeated storeys / taper (after the bake: every copy uses the same texels) ----------
  if (spec.stack) for (const [y0, y1, n] of [spec.stack]) {
    const clip = plane => { const I2 = []; const mid = (a, b) => { const t = (plane - outV[a * 3 + 1]) / (outV[b * 3 + 1] - outV[a * 3 + 1]), v = outV.length / 3; for (let c = 0; c < 3; c++) { outV.push(outV[a * 3 + c] + (outV[b * 3 + c] - outV[a * 3 + c]) * t); outN.push(outN[a * 3 + c] + (outN[b * 3 + c] - outN[a * 3 + c]) * t); } for (let c = 0; c < 2; c++) outUV.push(outUV[a * 2 + c] + (outUV[b * 2 + c] - outUV[a * 2 + c]) * t); return v; };
      for (let k = 0; k < outI.length; k += 3) { const T3 = [outI[k], outI[k + 1], outI[k + 2]], e = (y1 - y0) * 1e-4, sd = T3.map(v => { const d = outV[v * 3 + 1] - plane; return Math.abs(d) < e ? 0 : Math.sign(d); });
        if (sd.includes(1) && sd.includes(-1)) { const poly = []; for (let c = 0; c < 3; c++) { const a = T3[c], b = T3[(c + 1) % 3]; poly.push([a, sd[c]]); if (sd[c] * sd[(c + 1) % 3] < 0) poly.push([mid(a, b), 0]); }
          for (const w of [1, -1]) { const q = poly.filter(e2 => e2[1] === w || e2[1] === 0).map(e2 => e2[0]); for (let c = 1; c + 1 < q.length; c++) I2.push(q[0], q[c], q[c + 1]); } }
        else I2.push(...T3); }
      outI.length = 0; for (const v of I2) outI.push(v); };
    clip(y0); clip(y1); const h = y1 - y0, I0 = outI.slice(), out = [], map = new Map();
    const at = (v, k) => { if (!k) return v; const q = v * 64 + k; let r = map.get(q); if (r === undefined) { r = outV.length / 3; map.set(q, r); outV.push(outV[v * 3], outV[v * 3 + 1] + k * h, outV[v * 3 + 2]); outN.push(outN[v * 3], outN[v * 3 + 1], outN[v * 3 + 2]); outUV.push(outUV[v * 2], outUV[v * 2 + 1]); } return r; };
    for (let k = 0; k < I0.length; k += 3) { const T3 = [I0[k], I0[k + 1], I0[k + 2]], cy = (outV[T3[0] * 3 + 1] + outV[T3[1] * 3 + 1] + outV[T3[2] * 3 + 1]) / 3;
      if (cy < y0) out.push(...T3); else if (cy > y1) out.push(...T3.map(v => at(v, n))); else for (let c = 0; c <= n; c++) out.push(...T3.map(v => at(v, c))); }
    outI.length = 0; for (const v of out) outI.push(v); }
  if (spec.taper) { let a = 1e30, b = -1e30; for (const v of outI) { a = Math.min(a, outV[v * 3 + 1]); b = Math.max(b, outV[v * 3 + 1]); } for (let v = 0; v < outV.length; v += 3) { const f = 1 + (spec.taper - 1) * (outV[v + 1] - a) / (b - a); outV[v] = C0[0] + (outV[v] - C0[0]) * f; outV[v + 2] = C0[2] + (outV[v + 2] - C0[2]) * f; } }
  { const used = new Map(), V = [], N2 = [], U2 = []; for (let k = 0; k < outI.length; k++) { let r = used.get(outI[k]); if (r === undefined) { r = V.length / 3; used.set(outI[k], r); for (let c = 0; c < 3; c++) { V.push(outV[outI[k] * 3 + c]); N2.push(outN[outI[k] * 3 + c]); } U2.push(outUV[outI[k] * 2], outUV[outI[k] * 2 + 1]); } outI[k] = r; } outV.length = outN.length = outUV.length = 0; for (const v of V) outV.push(v); for (const v of N2) outN.push(v); for (const v of U2) outUV.push(v); }

  // ---------- glb ----------
  const imgs = [png(S, S, ch, rgb), png(S, S, 3, orm), png(S, S, 3, nrm)];
  const P = Float32Array.from(outV), N = Float32Array.from(outN), U = Float32Array.from(outUV), I = Uint32Array.from(outI);
  const pb = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { if (P[i + c] < pb[c]) pb[c] = P[i + c]; if (P[i + c] > pb[c + 3]) pb[c + 3] = P[i + c]; }
  const parts = [Buffer.from(P.buffer), Buffer.from(N.buffer), Buffer.from(U.buffer), Buffer.from(I.buffer), ...imgs], views = []; let off = 0; const bin = [];
  for (const p of parts) { views.push({ buffer: 0, byteOffset: off, byteLength: p.length }); bin.push(p); off += p.length; const padn = (4 - off % 4) % 4; if (padn) { bin.push(Buffer.alloc(padn)); off += padn; } }
  const json = { asset: { version: '2.0', generator: 'bext bake' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: spec.id, mesh: 0 }],
    meshes: [{ name: spec.id, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: spec.id, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 }, metallicFactor: 1, roughnessFactor: 1 }, occlusionTexture: { index: 1 }, normalTexture: { index: 2 }, alphaMode: anyAlpha ? 'MASK' : 'OPAQUE', alphaCutoff: 0.5, doubleSided: !!spec.doubleSided }],
    textures: [{ source: 0, sampler: 0 }, { source: 1, sampler: 0 }, { source: 2, sampler: 0 }], samplers: [{ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 }],
    images: [4, 5, 6].map(v => ({ bufferView: v, mimeType: 'image/png' })),
    accessors: [{ bufferView: 0, componentType: 5126, count: P.length / 3, type: 'VEC3', min: pb.slice(0, 3), max: pb.slice(3) }, { bufferView: 1, componentType: 5126, count: N.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: U.length / 2, type: 'VEC2' }, { bufferView: 3, componentType: 5125, count: I.length, type: 'SCALAR' }],
    bufferViews: views, buffers: [{ byteLength: off }] };
  let jb = Buffer.from(JSON.stringify(json)); if (jb.length % 4) jb = Buffer.concat([jb, Buffer.alloc(4 - jb.length % 4, 0x20)]);
  const binb = Buffer.concat(bin), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + binb.length, 8); jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(binb.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(`${OUT}/${spec.id}.glb`, Buffer.concat([head, jh, jb, bh, binb]));
  const st = { id: spec.id, windows: +winShare.toFixed(3), src: spec.src, srcTris: nt, shellSrc: srcShell, tris: outI.length / 3, shell: NT, verts: P.length / 3, charts: charts.length, res: S, texelsPerUnit: +(k * WS).toFixed(2), filled: +(filled / (S * S)).toFixed(3), miss, viaClosest, simplifyError: +serr.toFixed(4), alpha: anyAlpha, size: [0, 1, 2].map(c => +(pb[c + 3] - pb[c]).toFixed(3)), ms: Date.now() - t0 };
  fs.writeFileSync(`${OUT}/${spec.id}.json`, JSON.stringify(st)); console.log(JSON.stringify(st));
}
const want = process.argv.slice(2);
// <id>_f = far level of a city body: the same source on a very light shell with its own small texture
for (const w of want) if (w.endsWith('_f')) { const b = BAKES.find(x => x.id === w.slice(0, -2)); if (b) BAKES.push(Object.assign({}, b, { id: w, tris: FAR_TRIS[b.id] || 280, res: 512, err: 0.5 }, b.far)); }
for (const spec of BAKES) if (want.includes('--all') || want.includes(spec.id)) bake(spec);
