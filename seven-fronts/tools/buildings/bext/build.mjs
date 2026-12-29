// Asset build for the library building parts.   node tools/build.mjs [--only id,id] [--notex]
// parts.mjs (specs) + raw/<uid>/ (downloads) -> dist/: parts.bin, index.json, b<i>{a,m,n}.webp, s<j>{a,m,n}.webp, models-bext-data.js, report.txt
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
// area of a mesh by facing: +x -x +y -y +z -z
const axisAreas = m => { const A = [0, 0, 0, 0, 0, 0], P = m.pos, I = m.idx; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let j = 0; for (let i = 1; i < 3; i++) if (Math.abs(n[i]) > Math.abs(n[j])) j = i; A[j * 2 + (n[j] < 0 ? 1 : 0)] += Math.hypot(...n) / 2; } return A; };
import { loadPart, place, normaliseUv, simplify, simplifyKeep, simplifyLoose, doubleSide, groupAreas, sortByGroup, octEncode, bboxOf, triCount, guessSurf, componentStats, dropComponents } from './geo.mjs';
const usedPos = m => { const out = []; for (const i of m.idx) out.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); return out; };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = ROOT + '/dist', WORK = ROOT + '/work';
const { PARTS } = await import(ROOT + '/parts.mjs?' + Date.now());
PARTS.push(...(await import(ROOT + '/parts-mil.mjs?' + Date.now())).PARTS_MIL);
PARTS.push(...(await import(ROOT + '/parts-tower.mjs?' + Date.now())).PARTS_TOWER);
if (fs.existsSync(ROOT + '/parts-econ.mjs')) PARTS.push(...(await import(ROOT + '/parts-econ.mjs?' + Date.now())).PARTS_ECON);   // civil life set (separate author file)
const args = process.argv.slice(2), onlyArg = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null, NOTEX = args.includes('--notex');
// what ships: the parts named by a composition in the model sources (quoted ids), plus --extra id,id while a part is being evaluated; --all keeps everything
const MSRC = process.env.BX_SRC || path.resolve(ROOT, '../models2/src'), extra = args.includes('--extra') ? args[args.indexOf('--extra') + 1].split(',') : [];
const srcText = fs.readdirSync(MSRC).filter(f => /^models-bext-(?!data).*\.js$/.test(f)).map(f => fs.readFileSync(MSRC + '/' + f, 'utf8')).join('\n');
const isUsed = id => args.includes('--all') || extra.includes(id) || srcText.includes(`'${id}'`);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(WORK + '/img', { recursive: true });
const LSIZE = { big: 1024, small: 512 }, DEFRES = { big: 1024, small: 256 };
const rep = []; const log = (...a) => { const s = a.join(' '); rep.push(s); console.log(s); };
const r5 = v => Math.round(v * 1e5) / 1e5;

// ---------- geometry ----------
const built = [];
for (const spec of PARTS) {
  if (onlyArg ? !onlyArg.includes(spec.id) : !isUsed(spec.id)) continue;
  const t0 = Date.now();
  let m = loadPart(spec, ROOT); const srcTris = triCount(m);
  if (m.opposed > srcTris * 0.02) log(`  WARNING ${spec.id}: ${m.opposed} triangles with normals against the winding (${m.turned} turned over)`);
  place(m, spec.xf || {});
  if (args.includes('--comps')) { console.log('   placed bbox', bboxOf(usedPos(m)).map(v => v.toFixed(2)).join(' ')); const { st } = componentStats(m); const rows = st.map((c, i) => ({ i, ...c })).sort((a, b) => b.tris - a.tris).slice(0, +(process.env.NC || 40)); for (const c of rows) console.log(`   comp ${String(c.i).padStart(4)} ${String(c.tris).padStart(6)} tris  width ${c.width.toFixed(4)}  dims ${c.dims.map(v => v.toFixed(3)).join(' x ')}  mat ${m.groups[c.grp].name}  bb ${c.bb.map(v => v.toFixed(2)).join(' ')}`); console.log('   components:', st.length); }
  if (spec.crop) { // keep the triangles whose centre lies inside a box of the placed model ([x0, y0, z0, x1, y1, z1])
    const q = spec.crop, I = m.idx, P = m.pos; let o = 0;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; let ok = true;
      for (let k = 0; k < 3; k++) { const v = (P[a + k] + P[b + k] + P[c + k]) / 3; if (v < q[k] || v > q[k + 3]) ok = false; }
      if (ok) { I[o++] = I[t]; I[o++] = I[t + 1]; I[o++] = I[t + 2]; } }
    m.idx = I.slice(0, o); }
  if (spec.drop) dropComponents(m, c => spec.drop(c, m.groups[c.grp]));
  if (spec.dropIn) for (const [name, pred] of Object.entries(spec.dropIn)) {
    // components counted inside one material only (a frame welded to its pane is a component of its own here)
    const gi = m.groups.findIndex(g => g.name === name); if (gi < 0) { log(`  WARNING ${spec.id}: dropIn material ${name} not found`); continue; }
    const mine = [], rest = []; for (let t = 0; t < m.idx.length; t += 3) (m.grp[m.idx[t]] === gi ? mine : rest).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]);
    const sub = Object.assign({}, m, { idx: Uint32Array.from(mine) }); dropComponents(sub, pred);
    const I = new Uint32Array(rest.length + sub.idx.length); I.set(rest); I.set(sub.idx, rest.length); m.dropped = (m.dropped || 0) + (mine.length - sub.idx.length) / 3; m.idx = I;
  }
  if (spec.drop || spec.fitAfter || spec.crop || spec.boxAfter) {
    // what is left decides the final placement: centred on the footprint, standing on y = 0, optionally fitted to a size
    // (fitAfter { axis: size } keeps the proportions, boxAfter [x, y, z] sets each given axis exactly; null follows the first given one)
    const b2 = bboxOf(usedPos(m)), d2 = [b2[3] - b2[0], b2[4] - b2[1], b2[5] - b2[2]]; let kk = [1, 1, 1];
    if (spec.fitAfter) { const ax = Object.keys(spec.fitAfter)[0], i = 'xyz'.indexOf(ax), k2 = spec.fitAfter[ax] / d2[i]; kk = [k2, k2, k2]; }
    if (spec.boxAfter) { const f = spec.boxAfter.findIndex(v => v != null), s0 = spec.boxAfter[f] / d2[f]; kk = spec.boxAfter.map((v, i) => (v == null ? s0 : v / d2[i])); }
    const cx = (b2[0] + b2[3]) / 2, cz = (b2[2] + b2[5]) / 2, N = m.nor;
    for (let k = 0; k < m.pos.length; k += 3) { m.pos[k] = (m.pos[k] - cx) * kk[0]; m.pos[k + 1] = (m.pos[k + 1] - b2[1]) * kk[1]; m.pos[k + 2] = (m.pos[k + 2] - cz) * kk[2]; }
    if (kk[0] !== kk[1] || kk[1] !== kk[2]) for (let k = 0; k < N.length; k += 3) { const x = N[k] / kk[0], y = N[k + 1] / kk[1], z = N[k + 2] / kk[2], l = Math.hypot(x, y, z) || 1; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; }
    m.scale *= kk[1];
  }
  normaliseUv(m);
  const target = spec.tris ?? 3000, l0 = simplifyKeep(m, target, spec.simp || {}), l1t = spec.tris1 ?? (triCount(l0) > 500 ? Math.round(triCount(l0) * 0.4) : 0);
  let l1 = l1t ? simplifyKeep(l0, l1t, Object.assign({ err: 0.05 }, spec.simp1 || {})) : null;
  // the light level must keep its walls: when a direction loses a quarter of its area the level is made again with more triangles
  if (l1) { const A = axisAreas(l0), all = A.reduce((a, b) => a + b, 0), lost = q => { const B = axisAreas(q); return Math.max(...A.map((a, i) => (a > all * 0.08 ? 1 - B[i] / a : 0))); };
    for (let t = l1t, w; (w = lost(l1)) > 0.22; ) { t = Math.round(t * 1.45); if (t >= triCount(l0) * 0.92) { log(`    ${spec.id}: light level dropped, it lost ${(w * 100).toFixed(0)}% of one side`); l1 = null; break; } l1 = simplifyKeep(l0, t, Object.assign({ err: 0.05 }, spec.simp1 || {})); } }
  const lods = [doubleSide(l0)]; if (l1 && triCount(l1) < triCount(l0) * 0.8) lods.push(doubleSide(l1));
const FARSET = /^(m_|crates|hesco|genset|tyres|container|barrels|cabin|twall|rmast|tent_a|sandbags|forklift|flood|cbar|transformer|shed|pylon|hall|tank_r|e_(hq|shel|guard|kpp|kung|store|bunk|adit|stack|uav|boom|scud|t63|t63b|s75b|s75t)$)/;
  // the far level of the army's and the enemy's parts: about a sixth of the triangles, but never without its walls. Kept last; f2 marks a part that has no middle level
  let f2 = false; if (FARSET.test(spec.id) && triCount(l0) > 90) { const A = axisAreas(l0), all = A.reduce((a, b) => a + b, 0), floor = triCount(lods[lods.length - 1]);
    let best = null; const loss = q => { const B = axisAreas(q); return Math.max(...A.map((a, i) => (a > all * 0.08 ? 1 - B[i] / a : 0))); };
    for (const [lim, o] of [[0.3, { err: 0.12 }], [0.33, { err: 0.25, flags: ['Prune'] }], [0.5, { err: 0.25, flags: ['Prune'] }]]) { for (let t = Math.max(40, spec.tris2 ?? triCount(l0) * 0.15) | 0; !best && t < triCount(l0) * 0.42; t = Math.ceil(t * 1.35)) { const l2 = simplifyKeep(m, t, o); if (l2 && triCount(l2) < triCount(l0) * 0.45 && loss(l2) <= lim) best = l2; } if (best) break; }
    if (!best) for (const f of [0.24, 0.32, 0.4]) { const l2 = simplifyLoose(m, triCount(l0) * f); if ((loss(l2) <= 0.5 && triCount(l2) > 60) || f === 0.4) { best = l2; break; } }
    if (best) { const d = doubleSide(best); if (triCount(d) < floor * 0.75) { f2 = lods.length === 1; lods.push(d); log(`${' '.repeat(15)}far level ${triCount(d)} tris, loss ${loss(best).toFixed(2)}`); } } else log(`    ${spec.id}: no far level`);
  } else if (spec.tris2 && lods.length > 1) { const l2 = simplifyKeep(m, spec.tris2, spec.simp2 || { err: 0.25, flags: ['Prune'] }); if (l2) { lods.push(doubleSide(l2)); log(`${' '.repeat(15)}far level ${triCount(l2)} tris`); } }
  const areas = groupAreas(lods[0]), bb = bboxOf(lods[0].pos);
  built.push({ spec, m, lods, f2, areas, bb, groups: m.groups, images: m.src.images });
  log(`${spec.id.padEnd(14)} src ${String(srcTris).padStart(7)} tris${m.dropped ? ' (-' + m.dropped + ')' : ''} -> lod0 ${String(triCount(lods[0])).padStart(6)}${lods[1] ? ' lod1 ' + String(triCount(lods[1])).padStart(5) : '           '} (backs ${lods[0].backs || 0}, mixed ${l0.mixed || 0}, pass ${l0.simpPass ?? '-'}) size ${(bb[3] - bb[0]).toFixed(2)} x ${(bb[4] - bb[1]).toFixed(2)} x ${(bb[5] - bb[2]).toFixed(2)} scale ${m.scale.toPrecision(4)} ${Date.now() - t0} ms`);
  for (const [i, g] of m.groups.entries()) log(`    ${g.kind} ${String(g.name).slice(0, 24).padEnd(24)} area ${areas[i].toFixed(2).padStart(8)} ${g.kind === 'tex' ? (g.tile ? 'TILING ' : '') + 'uv[' + g.uvb.map(v => v.toFixed(2)).join(',') + '] ' + g.mat.alphaMode : 'surf ' + g.surf + ' rgb ' + g.color.map(v => v.toFixed(2)).join(',')}${g.mat.doubleSided ? ' 2S' : ''}`);
}

// ---------- texture allocation ----------
const pools = new Map();   // key cls:metal -> [{ free: [{x,y,s}], cells: [], cls, metal }]
const layersOf = { big: [], small: [] };
function allocSquare(cls, metal, s) {
  const key = cls + ':' + metal; let pool = pools.get(key); if (!pool) pools.set(key, pool = []);
  let best = null;
  for (const L of pool) for (const f of L.free) if (f.s >= s && (!best || f.s < best.f.s)) best = { L, f };
  if (!best) { const L = { free: [{ x: 0, y: 0, s: LSIZE[cls] }], cells: [], cls, metal, key: null }; pool.push(L); layersOf[cls].push(L); best = { L, f: L.free[0] }; }
  const { L, f } = best; L.free.splice(L.free.indexOf(f), 1);
  let cur = f; while (cur.s > s) { const h = cur.s / 2; L.free.push({ x: cur.x + h, y: cur.y, s: h }, { x: cur.x, y: cur.y + h, s: h }, { x: cur.x + h, y: cur.y + h, s: h }); cur = { x: cur.x, y: cur.y, s: h }; }
  return { L, x: cur.x, y: cur.y, s };
}
// slice-and-dice treemap: rectangles with area in proportion to the weights
function treemap(items, x, y, w, h, out) {
  if (items.length === 1) { out.push({ it: items[0].it, x, y, w, h }); return; }
  const tot = items.reduce((a, b) => a + b.w, 0); let acc = 0, k = 0;
  while (k < items.length - 1 && acc + items[k].w <= tot / 2 + 1e-9) acc += items[k++].w;
  if (k === 0) { k = 1; acc = items[0].w; }
  const fr = acc / tot;
  if (w >= h) { const w1 = Math.max(8, Math.min(w - 8, Math.round(w * fr / 4) * 4)); treemap(items.slice(0, k), x, y, w1, h, out); treemap(items.slice(k), x + w1, y, w - w1, h, out); }
  else { const h1 = Math.max(8, Math.min(h - 8, Math.round(h * fr / 4) * 4)); treemap(items.slice(0, k), x, y, w, h1, out); treemap(items.slice(k), x, y + h1, w, h - h1, out); }
}
const imgFile = (b, t) => { if (!t) return null; const im = b.images[t.image]; if (!im || !im.bytes) return null; const h = crypto.createHash('md5').update(im.bytes).digest('hex').slice(0, 12), f = `${WORK}/img/${h}.${im.type === 'jpg' ? 'jpg' : im.type}`; if (!fs.existsSync(f)) fs.writeFileSync(f, im.bytes); return f; };
const reqs = [];
for (const b of built) {
  const cls = b.spec.cls || 'small', metal = b.spec.metal || 0;
  const tex = b.groups.map((g, i) => ({ g, i })).filter(e => e.g.kind === 'tex' && b.areas[e.i] > 0);
  const tiled = tex.filter(e => e.g.tile), flat = tex.filter(e => !e.g.tile);
  for (const e of tiled) reqs.push({ b, cls, metal: e.g.cfg.metal ?? metal, s: LSIZE[cls], list: [e], tile: true });
  if (flat.length) reqs.push({ b, cls, metal, s: Math.min(LSIZE[cls], b.spec.res || DEFRES[cls]), list: flat });
}
reqs.sort((a, b) => b.s - a.s);
for (const r of reqs) {
  const a = allocSquare(r.cls, r.metal, r.s), tot = r.list.reduce((s, e) => s + r.b.areas[e.i] * e.g.w, 0);
  const items = r.list.map(e => ({ it: e, w: Math.max(r.b.areas[e.i] * e.g.w / tot, r.list.length > 1 ? 0.05 : 1) })).sort((p, q) => q.w - p.w), rects = [];
  treemap(items, a.x, a.y, a.s, a.s, rects);
  for (const rc of rects) {
    const g = rc.it.g, m = g.mat, full = r.tile || (rects.length === 1 && a.s === LSIZE[r.cls]);
    const pad = full ? 0 : Math.max(2, Math.min(8, Math.round(Math.min(rc.w, rc.h) / 128)));
    g.cell = { L: a.L, rect: [rc.x, rc.y, rc.w, rc.h], pad };
    const packed = m.mrTex && m.aoTex && m.mrTex.image === m.aoTex.image;
    a.L.cells.push({ id: r.b.spec.id + ':' + g.name, rect: g.cell.rect, pad, base: imgFile(r.b, m.baseTex), factor: m.base, alpha: g.cfg.alpha || r.b.spec.alpha || (m.alphaMode === 'OPAQUE' ? 'OPAQUE' : m.alphaMode), cutoff: m.alphaMode === 'MASK' ? m.alphaCutoff : 0.5,
      mr: imgFile(r.b, m.mrTex), sg: imgFile(r.b, m.sgTex), rough: m.rough ?? 1, metal: m.metal ?? 0, gloss: 1, ao: imgFile(r.b, m.aoTex), aoStrength: m.aoTex?.strength ?? 1, normal: g.cfg.normal === false ? null : imgFile(r.b, m.normalTex), normalScale: m.normalTex?.scale ?? 1,
      grade: Object.assign({}, r.b.spec.grade, g.cfg.grade), fix: g.cfg.fix || null });
  }
}
for (const cls of ['big', 'small']) layersOf[cls].forEach((L, i) => { L.key = (cls === 'big' ? 'b' : 's') + i; L.index = i; });
const nBig = layersOf.big.length, nSmall = layersOf.small.length;
log(`layers: big ${nBig} x ${LSIZE.big}, small ${nSmall} x ${LSIZE.small}  (limit 96 in total)`);
if (nBig + nSmall > 96) throw new Error('too many texture layers');

// ---------- textures ----------
let stats = {};
if (!NOTEX && !onlyArg) {
  const jobLayers = [];
  for (const cls of ['big', 'small']) for (const L of layersOf[cls]) {
    const spec = { key: L.key, size: LSIZE[cls], cells: L.cells }, h = crypto.createHash('md5').update(JSON.stringify(spec) + fs.readFileSync(ROOT + '/tools/tex.py')).digest('hex'), hf = `${OUT}/${L.key}.hash`;
    if (fs.existsSync(hf) && fs.readFileSync(hf, 'utf8') === h && ['a', 'm', 'n'].every(c => fs.existsSync(`${OUT}/${L.key}${c}.webp`)) && fs.existsSync(`${OUT}/${L.key}.stats.json`) && fs.existsSync(`${WORK}/${L.key}p.rgb`)) { stats[L.key] = JSON.parse(fs.readFileSync(`${OUT}/${L.key}.stats.json`, 'utf8')); continue; }
    L.hash = h; jobLayers.push(spec);
  }
  if (jobLayers.length) {
    fs.writeFileSync(WORK + '/job.json', JSON.stringify({ out: OUT, work: WORK, result: WORK + '/job.result.json', layers: jobLayers }));
    console.log(execFileSync('python3', [ROOT + '/tools/tex.py', WORK + '/job.json'], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim());
    const res = JSON.parse(fs.readFileSync(WORK + '/job.result.json', 'utf8'));
    for (const cls of ['big', 'small']) for (const L of layersOf[cls]) if (res[L.key]) { stats[L.key] = res[L.key]; fs.writeFileSync(`${OUT}/${L.key}.stats.json`, JSON.stringify(res[L.key])); fs.writeFileSync(`${OUT}/${L.key}.hash`, L.hash); }
  }
  for (const k of Object.keys(stats)) for (const s of stats[k]) log(`  tex ${k} ${s.id.padEnd(34)} lum ${s.lum} rgb ${s.rgb.join(',')} rough ${s.rough} metal ${s.metal} opaque ${s.opaque}`);
  // drop stale layer files
  for (const f of fs.readdirSync(OUT)) { const mm = f.match(/^([bs])(\d+)[amn]\.webp$/); if (mm && +mm[2] >= (mm[1] === 'b' ? nBig : nSmall)) fs.unlinkSync(OUT + '/' + f); }
}

// ---------- pack geometry ----------
const l2s = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055);
const pvCache = new Map();
function preview(L) { if (!pvCache.has(L.key)) { const f = `${WORK}/${L.key}p.rgb`; if (fs.existsSync(f)) { const d = fs.readFileSync(f); pvCache.set(L.key, { d, n: Math.round(Math.sqrt(d.length / 3)) }); } else pvCache.set(L.key, null); } return pvCache.get(L.key); }
const chunks = []; let off = 0; const index = { v: 2, nBig, nSmall, size: LSIZE, parts: {} };
const push = buf => { const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength); chunks.push(b); off += b.length; const padN = (4 - off % 4) % 4; if (padN) { chunks.push(Buffer.alloc(padN)); off += padN; } };
for (const b of built) {
  const bb = b.bb.slice(); for (const m of b.lods) { const q = bboxOf(m.pos); for (let c = 0; c < 3; c++) { bb[c] = Math.min(bb[c], q[c]); bb[c + 3] = Math.max(bb[c + 3], q[c + 3]); } }
  const entry = { bb: bb.map(r5), ...(b.f2 ? { f2: 1 } : {}), lods: [], src: b.spec.credit || null };
  // texture cell remap of uv (once per lod)
  const ub = [1e9, 1e9, -1e9, -1e9];
  for (const m of b.lods) {
    const uv = m.uv = Float32Array.from(m.uv);
    for (let v = 0; v < m.grp.length; v++) {
      const g = b.groups[m.grp[v]];
      if (g.kind === 'tex' && g.cell) { const [x, y, w, h] = g.cell.rect, p = g.cell.pad, S = LSIZE[g.cell.L.cls]; uv[v * 2] = (x + p + uv[v * 2] * (w - 2 * p)) / S; uv[v * 2 + 1] = (y + p + uv[v * 2 + 1] * (h - 2 * p)) / S; }
      else { uv[v * 2] = 0; uv[v * 2 + 1] = 0; }
      ub[0] = Math.min(ub[0], uv[v * 2]); ub[1] = Math.min(ub[1], uv[v * 2 + 1]); ub[2] = Math.max(ub[2], uv[v * 2]); ub[3] = Math.max(ub[3], uv[v * 2 + 1]);
    }
  }
  if (ub[2] - ub[0] < 1e-6) ub[2] = ub[0] + 1; if (ub[3] - ub[1] < 1e-6) ub[3] = ub[1] + 1;
  entry.uvb = ub.map(r5);
  for (const m of b.lods) {
    const nv = m.pos.length / 3, { idx, counts } = sortByGroup(m);
    const P = new Uint16Array(nv * 3), N = new Int8Array(nv * 2), U = new Uint16Array(nv * 2), K = new Uint8Array(nv * 3);
    for (let v = 0; v < nv; v++) {
      for (let c = 0; c < 3; c++) P[v * 3 + c] = Math.round((m.pos[v * 3 + c] - bb[c]) / Math.max(1e-9, bb[c + 3] - bb[c]) * 65535);
      const [a, e] = octEncode(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]); N[v * 2] = a; N[v * 2 + 1] = e;
      U[v * 2] = Math.round((m.uv[v * 2] - ub[0]) / (ub[2] - ub[0]) * 65535); U[v * 2 + 1] = Math.round((m.uv[v * 2 + 1] - ub[1]) / (ub[3] - ub[1]) * 65535);
      // preview colour (sRGB bytes): the layer picture at the vertex for textured groups, the flat colour otherwise
      const g = b.groups[m.grp[v]];
      if (g.kind === 'tex' && g.cell) {
        const pv = preview(g.cell.L);
        if (pv) { const n = pv.n, x = Math.min(n - 1, Math.max(0, Math.floor(m.uv[v * 2] * n))), y = Math.min(n - 1, Math.max(0, Math.floor(m.uv[v * 2 + 1] * n))), o = (y * n + x) * 3; K[v * 3] = pv.d[o]; K[v * 3 + 1] = pv.d[o + 1]; K[v * 3 + 2] = pv.d[o + 2]; }
        else { K[v * 3] = K[v * 3 + 1] = K[v * 3 + 2] = 128; }
      } else for (let c = 0; c < 3; c++) K[v * 3 + c] = Math.round(255 * l2s(g.color[c]));
    }
    const wide = nv > 65535, I = wide ? idx : Uint16Array.from(idx), o = off;
    push(P); push(N); push(U); push(K); push(I);
    const g = []; b.groups.forEach((gr, i) => { if (!counts[i]) return; if (gr.kind === 'tex') { const L = gr.cell.L; g.push([counts[i], 32 + (L.cls === 'big' ? L.index : nBig + L.index), gr.cfg.psurf ?? b.spec.psurf ?? guessSurf(gr.mat)]); } else g.push([counts[i], gr.surf, gr.surf]); });
    entry.lods.push({ o, nv, nt: idx.length / 3, w: wide ? 4 : 2, g });
  }
  index.parts[b.spec.id] = entry;
}
if (!onlyArg) {
  const bin = Buffer.concat(chunks); fs.writeFileSync(OUT + '/parts.bin', bin); fs.writeFileSync(OUT + '/index.json', JSON.stringify(index));
  const meta = cls => ({ size: LSIZE[cls], layers: layersOf[cls].map(L => ({ key: L.key, metal: L.metal })) });
  // generated data module (the only file that imports the binaries)
  let js = '// GENERATED by the building asset pipeline (scratch tools/build.mjs) -- do not edit by hand.\n// Library building parts (CC BY / CC0, see public/CREDITS.txt): quantised geometry + texture layers, bundled through the esbuild loaders in build.mjs.\n';
  js += "import bin from '../assets/buildings/parts.bin';\n";
  const names = cls => layersOf[cls].map(L => ['a', 'm', 'n'].map(c => { js += `import ${L.key}${c} from '../assets/buildings/${L.key}${c}.webp';\n`; return L.key + c; }));
  const nb = names('big'), ns = names('small');
  js += "import * as AS from './assets-state.js';\n";
  js += `export const BLD = {\n  bin,\n  index: ${JSON.stringify(index)},\n  big: { files: [${nb.map(n => '[' + n.join(', ') + ']').join(', ')}], meta: ${JSON.stringify(meta('big'))} },\n  small: { files: [${ns.map(n => '[' + n.join(', ') + ']').join(', ')}], meta: ${JSON.stringify(meta('small'))} },\n  ready: false, quality: 'high',\n};\n`;
  js += `// texture arrays are decoded by the shared loader (src/assets.js); the unit material reads them from getAssets().bld\nif (AS.registerAssetLoader) AS.registerAssetLoader('bld', async (renderer, quality, ctx) => {\n  const S = { low: [512, 256], med: [512, 256], high: [1024, 512], ultra: [1024, 512] }[quality] || [512, 256];\n  const big = await ctx.loadLayers(BLD.big.files, BLD.big.meta, S[0]), small = await ctx.loadLayers(BLD.small.files, BLD.small.meta, S[1]);\n  BLD.ready = true; BLD.quality = quality;\n  if (BLD.onChange) BLD.onChange();   // models built before the textures arrived (menu icons at start-up) are upgraded in place\n  return { big, small, dispose() { BLD.ready = false; big.dispose(); small.dispose(); } };\n});\n`;
  fs.writeFileSync(OUT + '/models-bext-data.js', js);
  let tot = bin.length; const sizes = {}; for (const f of fs.readdirSync(OUT)) if (/\.webp$/.test(f)) { const s = fs.statSync(OUT + '/' + f).size; tot += s; sizes[f[0]] = (sizes[f[0]] || 0) + s; }
  log(`dist: parts.bin ${(bin.length / 1024).toFixed(0)} KB, big layers ${((sizes.b || 0) / 1048576).toFixed(2)} MB, small layers ${((sizes.s || 0) / 1048576).toFixed(2)} MB, total ${(tot / 1048576).toFixed(2)} MB`);
  fs.writeFileSync(OUT + '/report.txt', rep.join('\n') + '\n');
}
