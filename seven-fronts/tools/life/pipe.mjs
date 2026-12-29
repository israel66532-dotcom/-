// High level steps shared by the per-model build scripts (models/<key>.mjs).
import fs from 'node:fs'; import path from 'node:path';
import { bounds, mergeSoups, writeDebugGLB, applyM, transM, scaleM, mul } from './lib.mjs';
import { hemiViews } from './vis.mjs';
import { cullNode, buildLods } from './lodc.mjs';
import { BinWriter } from './binw.mjs';
import { toWebp, toPng, uvMask, paintColour, stats, resize } from './tex.mjs';
const mergeSoupsLite = list => { const nv = list.reduce((a, s) => a + s.pos.length / 3, 0), nt = list.reduce((a, s) => a + s.idx.length, 0), o = { pos: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), idx: new Uint32Array(nt) }; let v0 = 0, t0 = 0; for (const s of list) { o.pos.set(s.pos, v0 * 3); o.uv.set(s.uv, v0 * 2); for (let i = 0; i < s.idx.length; i++) o.idx[t0 + i] = s.idx[i] + v0; v0 += s.pos.length / 3; t0 += s.idx.length; } return o; };
const joinMesh = (a, b) => { const na = a.pos.length / 3, nb = b.pos.length / 3, o = { pos: new Float32Array((na + nb) * 3), nrm: new Float32Array((na + nb) * 3), uv: new Float32Array((na + nb) * 2), idx: new Uint32Array(a.idx.length + b.idx.length) }; o.pos.set(a.pos); o.pos.set(b.pos, na * 3); o.nrm.set(a.nrm); o.nrm.set(b.nrm, na * 3); o.uv.set(a.uv); o.uv.set(b.uv, na * 2); o.idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) o.idx[a.idx.length + i] = b.idx[i] + na; return o; };
export const EXT = '/tmp/claude-0/s/259554362446/scratchpad/life', REPO = '/home/user/-/seven-fronts', OUT = process.env.OUT || REPO + '/assets/models';
export const VIEWS_GROUND = () => hemiViews(), VIEWS_AIR = () => hemiViews({ elev: [4, 16, 30, 45, 62, 78], below: [12, 35, 60] });
const r3 = a => a.map(v => +(+v).toFixed(4));

/**
 * cfg: { key, nodes:[{ name, parent?, pos:[x,y,z] pivot in model space, soup }], views, lods:[t0,t1,t2], tex:{ a, n?, o? } RGB images,
 *        texSize, quality:{a,n,o}, header:{ height, muzzle, home, credit, ... }, poses? }
 */
export async function finish(cfg) {
  const log = (...a) => console.log(`[${cfg.key}]`, ...a), work = path.join(EXT, 'work', cfg.key); fs.mkdirSync(work, { recursive: true });
  const all = mergeSoups(cfg.nodes.map(n => n.soup)), b = bounds(all.pos, all.idx);
  const frame = { ctr: b.ctr, R: Math.hypot(...b.size) / 2 * 1.02 }, views = cfg.views || VIEWS_GROUND();
  log('model bounds', r3(b.min), r3(b.max), 'tris', all.idx.length / 3);
  const frameOf = n => { if (!cfg.apart) return frame; const q = bounds(n.soup.pos, n.soup.idx); return { ctr: q.ctr, R: Math.hypot(...q.size) / 2 * 1.02 }; };
  const t0 = Date.now(); let fr = 0, bk = 0;
  const culled = cfg.nodes.map(n => { const c = n.noCull ? { soup: n.soup, cover: new Float32Array(n.soup.idx.length / 3).fill(1), stats: {}, front: 1, back: 0 } : cullNode(n.soup, views, frameOf(n), { res: cfg.visRes || 1024, twoSided: cfg.twoSided !== false }); log('cull', n.name, JSON.stringify(c.stats)); fr += c.front; bk += c.back; return { name: n.name, soup: c.soup, cover: c.cover }; });
  const ds = cfg.ds ?? (cfg.twoSided !== false && bk / Math.max(1, fr + bk) > 0.004 ? 1 : 0); log('back faces share', (bk / Math.max(1, fr + bk)).toFixed(4), '-> double sided:', ds);
  log('visibility', Date.now() - t0, 'ms');
  // nodes with their own targets (n.lods: small parts that must not vanish, such as a tail rotor) are simplified on their own
  // n.extra: [mesh, mesh, mesh] fixed meshes (never culled or simplified) added to the node's LODs, e.g. track bands; their triangles come off the budget
  const T0 = cfg.lods || [16000, 4000, 1000], T = T0.map((t, li) => Math.max(200, t - cfg.nodes.reduce((a, n) => a + (n.extra && n.extra[li] ? n.extra[li].idx.length / 3 : 0), 0))), sh = cfg.nodes.map((n, i) => i).filter(i => !cfg.nodes[i].lods);
  const shared = sh.length ? buildLods(sh.map(i => culled[i]), T, { log, ...(cfg.lodOpts || {}) }) : T.map(() => []);
  const lods = T.map((_, li) => cfg.nodes.map((n, i) => (n.lods ? null : shared[li][sh.indexOf(i)])));
  cfg.nodes.forEach((n, i) => { if (!n.lods) return; const r = buildLods([culled[i]], n.lods, { log, minTris: [2, 2, 2], ...(cfg.lodOpts || {}), ...(n.lodOpts || {}) }); r.forEach((L, li) => { lods[li][i] = L[0]; }); });
  cfg.nodes.forEach((n, i) => { if (n.extra) lods.forEach((L, li) => { const e = n.extra[li]; if (e && e.idx.length) L[i].mesh = joinMesh(L[i].mesh, e); }); });
  // optional repair of every finished LOD mesh (e.g. generated paint re-projects the picture coordinates after simplification)
  if (cfg.fixLod) lods.forEach((L, li) => L.forEach((n, ni) => { if (n && n.mesh && n.mesh.idx.length) n.mesh = cfg.fixLod(ni, li, n.mesh, cfg.nodes[ni]) || n.mesh; }));
  // n.into: a part that was simplified on its own (wheels with their far stand-ins) but is drawn as part of another node
  for (let i = cfg.nodes.length - 1; i >= 0; i--) { const n = cfg.nodes[i]; if (!n.into) continue; const ti = cfg.nodes.findIndex(q => q.name === n.into); if (ti < 0) throw new Error('into: no node ' + n.into);
    lods.forEach(L => { L[ti].mesh = L[i].mesh.idx.length ? joinMesh(L[ti].mesh, L[i].mesh) : L[ti].mesh; L.splice(i, 1); }); cfg.nodes.splice(i, 1); }
  if (cfg.mark) addMark(cfg, lods, culled, log);
  return emit(cfg, lods, { ds, culled });
}

/** paints a free block of the pictures with one colour and returns its uv centre (for parts that need a plain colour: track bands, panels).
 *  tex: { a, n?, o? }, meshes: everything that uses the pictures ({ uv, idx }), colour [r,g,b], orm [ao, rough, metal] */
export function swatch(tex, meshes, colour, orm = [255, 220, 0]) {
  const A = tex.a, S = A.w, B = Math.max(6, Math.round(S / 1024 * 12)), mask = uvMask(mergeSoupsLite(meshes), S, S, 2), I = new Uint32Array((S + 1) * (S + 1));
  { const R = Math.ceil(S / 1024 * 7); for (const src of meshes) for (let q = 0; q < src.uv.length; q += 2) { const ux = Math.floor((src.uv[q] - Math.floor(src.uv[q])) * S), uy = Math.floor((src.uv[q + 1] - Math.floor(src.uv[q + 1])) * S); for (let y = Math.max(0, uy - R); y <= Math.min(S - 1, uy + R); y++) mask.fill(1, y * S + Math.max(0, ux - R), y * S + Math.min(S - 1, ux + R) + 1); } }   // flat swatches have no area: keep clear of every vertex
  for (const q of tex.taken || []) for (let y = q[1]; y < q[1] + B; y++) mask.fill(1, y * S + q[0], y * S + q[0] + B);
  for (let y = 0; y < S; y++) { let row = 0; for (let x = 0; x < S; x++) { row += mask[y * S + x]; I[(y + 1) * (S + 1) + x + 1] = I[y * (S + 1) + x + 1] + row; } }
  let bx = -1, by = -1; outer: for (let y = S - B - 3; y >= 2; y -= 2) for (let x = S - B - 3; x >= 2; x -= 2) { const n = I[(y + B) * (S + 1) + x + B] - I[y * (S + 1) + x + B] - I[(y + B) * (S + 1) + x] + I[y * (S + 1) + x]; if (!n) { bx = x; by = y; break outer; } }
  if (bx < 0) return null; (tex.taken = tex.taken || []).push([bx, by]);
  const fill = (img, c) => { if (!img) return; const k = img.w / S; for (let y = Math.floor(by * k); y < Math.ceil((by + B) * k); y++) for (let x = Math.floor(bx * k); x < Math.ceil((bx + B) * k); x++) { const i = (y * img.w + x) * 3; img.d[i] = c[0]; img.d[i + 1] = c[1]; img.d[i + 2] = c[2]; } };
  fill(A, colour); fill(tex.o, orm); fill(tex.n, [128, 128, 255]);
  return [(bx + B / 2) / S, (by + B / 2) / S];
}

/** small recognition panel (node 'mark': one quad the game colours with the side's accent colour) on a flat, open spot of a node's top.
 *  cfg.mark: { node: 'turret' | 'hull' | ..., size: [w, l], zone: [x0, x1, z0, z1]?, rear: bias towards the back (default 1), at: [x, z]? } */
function addMark(cfg, lods, culled, log) {
  const mk = cfg.mark, pn = mk.node || 'hull', ni = cfg.nodes.findIndex(n => n.name === pn); if (ni < 0) { log('mark: no node', pn); return; }
  const W = mk.size?.[0] ?? 0.6, L = mk.size?.[1] ?? 0.42, cell = 0.03, own = lods[0][ni].mesh, b = bounds(own.pos, own.idx), all = mergeSoupsLite(lods[0].filter(n => n.mesh.idx.length).map(n => n.mesh));
  const x0 = b.min[0], z0 = b.min[2], nx = Math.ceil(b.size[0] / cell) + 1, nz = Math.ceil(b.size[2] / cell) + 1;
  const raster = m => { const H = new Float32Array(nx * nz).fill(-1e9), p = m.pos, I = m.idx;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3, ax = (p[a] - x0) / cell, az = (p[a + 2] - z0) / cell, bx = (p[c] - x0) / cell, bz = (p[c + 2] - z0) / cell, cx = (p[d] - x0) / cell, cz = (p[d + 2] - z0) / cell, ar = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(ar) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), i1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), j1 = Math.min(nz - 1, Math.ceil(Math.max(az, bz, cz)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const qx = i + 0.5, qz = j + 0.5, w0 = ((bx - qx) * (cz - qz) - (cx - qx) * (bz - qz)) / ar, w1 = ((cx - qx) * (az - qz) - (ax - qx) * (cz - qz)) / ar, w2 = 1 - w0 - w1; if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue; const y = w0 * p[a + 1] + w1 * p[c + 1] + w2 * p[d + 1], k = j * nx + i; if (y > H[k]) H[k] = y; } }
    return H; };
  const H = raster(own), HA = raster(all), hw = Math.ceil(W / 2 / cell), hl = Math.ceil(L / 2 / cell), Z = mk.zone || [-1e9, 1e9, -1e9, 1e9], cands = [];
  for (let j = hl; j < nz - hl; j += 2) for (let i = hw; i < nx - hw; i += 2) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; if (x - W / 2 < Z[0] || x + W / 2 > Z[1] || z - L / 2 < Z[2] || z + L / 2 > Z[3]) continue;
    if (mk.at && (Math.abs(x - mk.at[0]) > cell * 1.1 || Math.abs(z - mk.at[1]) > cell * 1.1)) continue;
    let lo = 1e9, hi = -1e9, ok = true; for (let q = -hl; q <= hl && ok; q++) for (let r = -hw; r <= hw; r++) { const k = (j + q) * nx + i + r, h = H[k]; if (h < -1e8 || h < HA[k] - 0.02) { ok = false; break; } if (h < lo) lo = h; if (h > hi) hi = h; }
    if (ok) cands.push({ x, z, y: hi, rng: hi - lo });
  }
  if (!cands.length) { log('mark: no open spot on', pn); return; }
  let pick = null; for (const tol of [0.02, 0.04, 0.07, 0.11, 0.16, 9]) { const c = cands.filter(q => q.rng <= tol); if (!c.length) continue; const rear = mk.rear ?? 1; c.sort((p, q) => (q.y - Math.abs(q.x) * 0.3 - q.z * 0.12 * rear) - (p.y - Math.abs(p.x) * 0.3 - p.z * 0.12 * rear)); pick = c[0]; break; }
  const sw = swatch(cfg.tex, culled.map(c => c.soup).concat(lods[0].filter(n => n.mesh.idx.length).map(n => n.mesh)), [236, 236, 236], [255, 235, 0]); if (!sw) { log('mark: no free texels'); return; }
  const [u, v] = sw, y = pick.y + 0.014, w = W / 2, l = L / 2, bx = Math.round(u * cfg.tex.a.w), by = Math.round(v * cfg.tex.a.w);
  const mesh = { pos: Float32Array.from([pick.x - w, y, pick.z - l, pick.x - w, y, pick.z + l, pick.x + w, y, pick.z + l, pick.x + w, y, pick.z - l]), nrm: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), uv: Float32Array.from([u, v, u, v, u, v, u, v]), idx: Uint32Array.from([0, 1, 2, 0, 2, 3]) };
  cfg.nodes.push({ name: 'mark', pos: [pick.x, y, pick.z], ...(pn === 'hull' ? {} : { parent: pn }) }); lods.forEach(Lv => Lv.push({ name: 'mark', mesh })); culled.push({ soup: mesh });
  log('mark on', pn, 'at', r3([pick.x, y, pick.z]), 'flatness', pick.rng.toFixed(3), 'swatch', bx, by);
}

/** write the runtime file from finished LOD meshes. lods[li][ni] = { name, mesh:{pos,nrm,uv,idx} } in model space; ex: { ds, culled? (for the paint statistics) } */
export async function emit(cfg, lods, ex = {}) {
  const log = (...a) => console.log(`[${cfg.key}]`, ...a), work = path.join(EXT, 'work', cfg.key); fs.mkdirSync(work, { recursive: true });
  const ds = ex.ds ?? cfg.ds ?? 0, culled = ex.culled || lods[0].map(n => ({ soup: n.mesh }));
  const all = mergeSoupsLite(lods[0].map(n => n.mesh)), b = bounds(all.pos, all.idx);
  // pictures
  const S = cfg.texSize || 1024, q = cfg.quality || {}, W = new BinWriter(), tex = { size: S };
  const full = mergeSoupsLite(culled.map(c => c.soup)), mask = uvMask(full, S, S, 1);
  const A = await resize(cfg.tex.a, S), pc = paintColour(A, mask);
  const wa = await toWebp(A, q.a || 84); tex.a = W.add(wa); let wn = null, wo = null;
  if (cfg.tex.n) { wn = await toWebp(await resize(cfg.tex.n, S), q.n || 86); tex.n = W.add(wn); }
  if (cfg.tex.o) { wo = await toWebp(await resize(cfg.tex.o, S), q.o || 80); tex.o = W.add(wo); }
  log('textures', S, 'albedo', wa.length, 'normal', wn ? wn.length : 0, 'orm', wo ? wo.length : 0, 'paint', r3(pc.dominant), 'mean', r3(pc.mean));
  // nodes
  const nodes = cfg.nodes.map((n, ni) => {
    const meshes = lods.map(L => { const m = L[ni].mesh, p = Float32Array.from(m.pos); for (let v = 0; v < p.length; v += 3) { p[v] -= n.pos[0]; p[v + 1] -= n.pos[1]; p[v + 2] -= n.pos[2]; } return W.mesh({ pos: p, nrm: m.nrm, uv: m.uv, idx: m.idx }); });
    const o = { name: n.name, pos: r3(n.pos), lods: meshes }; if (n.parent) o.parent = n.parent; if (n.spin) o.spin = n.spin; return o;
  });
  let rad = 0; for (let v = 0; v < all.pos.length; v += 3) rad = Math.max(rad, Math.hypot(all.pos[v], all.pos[v + 1] - b.size[1] / 2, all.pos[v + 2]));
  const header = { v: 1, key: cfg.key, ds, height: +b.max[1].toFixed(3), radius: +rad.toFixed(3), size: r3(b.size), bmin: r3(b.min), paint: pc.dominant.map(Math.round), avg: pc.mean.map(Math.round), nodes, tex, ...(cfg.header || {}) };
  const file = path.join(OUT, cfg.key + '.bin'), bytes = W.write(file + '.tmp', header); fs.renameSync(file + '.tmp', file);
  const tri = lods.map(L => L.reduce((a, n) => a + n.mesh.idx.length / 3, 0));
  log('wrote', file, (bytes / 1024).toFixed(0), 'KB', 'tris', tri.join(' / '));
  // debug GLBs (one per LOD) for the contact sheets
  const png = await toPng(A), npng = cfg.tex.n ? await toPng(await resize(cfg.tex.n, S)) : null, opng = cfg.tex.o ? await toPng(await resize(cfg.tex.o, S)) : null;
  for (let li = 0; li < lods.length; li++) await writeDebugGLB(path.join(work, `lod${li}.glb`), lods[li].filter(n => n.mesh.idx.length).map((n, i) => ({ name: n.name, soup: cfg.apart ? { ...n.mesh, pos: n.mesh.pos.map((v, k) => (k % 3 ? v : v + i * cfg.apart)) } : n.mesh, tex: png, ntex: npng, otex: opng, mime: 'image/png' })));
  fs.writeFileSync(path.join(work, 'albedo.png'), png); if (opng) fs.writeFileSync(path.join(work, 'orm.png'), opng); if (npng) fs.writeFileSync(path.join(work, 'normal.png'), npng);
  const st = { key: cfg.key, bytes, tris: tri, tex: { size: S, a: wa.length, n: wn ? wn.length : 0, o: wo ? wo.length : 0 }, size: r3(b.size), nodes: nodes.map(n => n.name), credit: cfg.header?.credit };
  fs.writeFileSync(path.join(work, 'stats.json'), JSON.stringify(st, null, 1));
  return st;
}
