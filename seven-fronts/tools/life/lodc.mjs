// Importance driven LODs for models made of many separate pieces.
//   1. hidden triangles are removed (visibility from the directions the game can show)
//   2. triangles seen from behind are flipped or doubled, so the game can draw single sided
//   3. every connected piece gets a triangle budget from the screen area it covers; repeated pieces (wheels, track links)
//      are kept or dropped together; pieces whose budget is too small disappear
import { bounds, components, subSoup, mergeSoups, MeshoptSimplifier } from './lib.mjs';
import { hemiViews, visibility } from './vis.mjs';
import { weld, compact, optimize } from './lod.mjs';

/** remove what can never be seen. returns { soup, cover Float32 per triangle (pixels over all views), stats }.
 *  twoSided: the source material is drawn double sided (then the share of pixels showing a back face tells whether the game must do the same) */
export function cullNode(soup, views, frame, opts = {}) {
  const v = visibility(soup, views, { res: opts.res || 1024, ctr: frame.ctr, R: frame.R, occ: opts.occ, twoSided: opts.twoSided !== false });
  const nt = soup.idx.length / 3, keep = [], idx = Uint32Array.from(soup.idx); let fTot = 0, bTot = 0, flipped = 0;
  // a triangle that is mostly seen from behind is wound the wrong way round: turn it (its normals are put right below)
  for (let t = 0; t < nt; t++) { if (!v.seen[t]) continue; let f = v.front[t], b = v.back[t]; if (b > f && opts.flip !== false) { const q = idx[t * 3 + 1]; idx[t * 3 + 1] = idx[t * 3 + 2]; idx[t * 3 + 2] = q; const x = f; f = b; b = x; flipped++; } fTot += f; bTot += b; keep.push(t); }
  const cover = new Float32Array(keep.length); keep.forEach((t, i) => { cover[i] = v.front[t] + v.back[t]; });
  const sub = normalSides(subSoup({ ...soup, idx }, keep));
  return { soup: sub, cover, stats: { in: nt, seen: keep.length, flipped, renormal: sub.renormal, backShare: +(bTot / Math.max(1, fTot + bTot)).toFixed(4) }, front: fTot, back: bTot };
}
/** vertex normals must lie on the front side of their triangles (double sided drawing negates them on back faces): corners that disagree get their own vertex with the normal turned */
export function normalSides(s) {
  const { pos, idx } = s, P = Array.from(s.pos), N = Array.from(s.nrm), U = Array.from(s.uv), twin = new Map(); let nv = pos.length / 3, n = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, fl = Math.hypot(fx, fy, fz); if (fl < 1e-12) continue;
    for (let j = 0; j < 3; j++) { const q = idx[t + j]; if ((N[q * 3] * fx + N[q * 3 + 1] * fy + N[q * 3 + 2] * fz) / fl >= -0.05) continue;
      let w = twin.get(q); if (w === undefined) { w = nv++; twin.set(q, w); P.push(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]); N.push(-N[q * 3], -N[q * 3 + 1], -N[q * 3 + 2]); U.push(U[q * 2], U[q * 2 + 1]); } idx[t + j] = w; n++; }
  }
  if (!n) { s.renormal = 0; return s; }
  return { ...s, pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), renormal: n };
}

function simp(m, target, flags, err) {
  const nv = m.pos.length / 3, attr = new Float32Array(nv * 5); for (let v = 0; v < nv; v++) { attr[v * 5] = m.nrm[v * 3]; attr[v * 5 + 1] = m.nrm[v * 3 + 1]; attr[v * 5 + 2] = m.nrm[v * 3 + 2]; attr[v * 5 + 3] = m.uv[v * 2]; attr[v * 5 + 4] = m.uv[v * 2 + 1]; }
  const [out, e] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attr, 5, [0.4, 0.4, 0.4, 0.8, 0.8], null, Math.max(3, Math.round(target) * 3), err, flags);
  return { idx: out, err: e };
}
/** simplify one welded piece to about `target` triangles; tries harder when the first pass stalls */
export function simplifyPiece(m, target, opts = {}) {
  const nt = m.idx.length / 3; if (nt <= target) return m;
  let r = simp(m, target, opts.permissive ? ['Permissive'] : [], opts.err ?? 0.05);
  if (r.idx.length / 3 > target * 1.25 && !opts.strict) { const r2 = simp(m, target, ['Permissive'], opts.err2 ?? 0.25); if (r2.idx.length < r.idx.length) r = r2; }
  if (r.idx.length / 3 > target * 1.6 && opts.sloppy !== false) { const [o2] = MeshoptSimplifier.simplifySloppy(m.idx, m.pos, 3, null, Math.max(3, Math.round(target) * 3), 0.5); if (o2.length >= 6 && o2.length < r.idx.length) r = { idx: o2 }; }
  return compact({ ...m, idx: r.idx });
}

/**
 * nodes: [{ name, soup, cover }] (after cullNode, model space). targets: [t0, t1, t2] triangles for the whole model.
 * returns per LOD: [{ name, mesh:{pos,nrm,uv,idx} }]
 */
export function buildLods(nodes, targets, opts = {}) {
  // pieces
  const pieces = [];
  nodes.forEach((nd, ni) => {
    const { list } = components(nd.soup, opts.weldEps);
    for (const c of list) { let cov = 0; for (const t of c.tris) cov += nd.cover[t]; pieces.push({ ni, tris: c.tris, n: c.tris.length, cov, size: c.size, ctr: c.ctr, area: c.area }); }
  });
  const total = pieces.reduce((a, p) => a + p.cov, 0) || 1; for (const p of pieces) p.imp = p.cov / total;
  // instance groups: same node, same triangle count (+-1), same size (sorted extents within 3%)
  const groups = new Map();
  for (const p of pieces) {
    const e = Array.from(p.size).sort((a, b) => a - b), q = v => Math.round(Math.log(Math.max(v, 1e-6)) / Math.log(1.04));
    const k = p.n < 12 ? 'u' + pieces.indexOf(p) : p.ni + ':' + Math.round(p.n / 2) + ':' + q(e[2]) + ':' + q(e[1]);
    let g = groups.get(k); if (!g) groups.set(k, g = { list: [], imp: 0 }); g.list.push(p); g.imp += p.imp;
  }
  const units = Array.from(groups.values());
  const log = opts.log || (() => {});
  log(`pieces ${pieces.length}, units ${units.length} (repeated groups: ${units.filter(u => u.list.length > 3).length})`);
  const welded = new Map(); // piece -> welded mesh
  const meshOf = p => { let w = welded.get(p); if (!w) { w = weld(subSoup(nodes[p.ni].soup, p.tris)); welded.set(p, w); } return w; };
  // opts.alt[li]: per node a soup with the same triangles but other uv (flat swatches) -> welded without normals, so the piece is watertight
  const weldedAlt = new Map(), meshAlt = (p, li) => { const k = li + ':' + pieces.indexOf(p); let w = weldedAlt.get(k); if (!w) { w = weld(subSoup(opts.alt[li][p.ni], p.tris), { noNrm: true }); weldedAlt.set(k, w); } return w; };
  const out = [];
  targets.forEach((T, li) => {
    const pw = opts.power?.[li] ?? [0.62, 0.7, 0.8][li] ?? 0.7, minT = opts.minTris?.[li] ?? [6, 8, 10][li] ?? 8;
    let Teff = T, best = null;
    for (let pass = 0; pass < 4; pass++) {
      let act = units.slice(), budget;
      for (let iter = 0; iter < 60; iter++) {
        const sum = act.reduce((a, u) => a + Math.pow(u.imp, pw), 0) || 1; budget = new Map();
        for (const u of act) budget.set(u, Teff * Math.pow(u.imp, pw) / sum / u.list.length);
        const under = act.filter(u => budget.get(u) < Math.min(minT, u.list[0].n)).sort((a, b) => budget.get(a) - budget.get(b)); if (!under.length) break;
        const gone = new Set(under.slice(0, Math.max(1, Math.ceil(under.length * 0.5)))); act = act.filter(u => !gone.has(u));
      }
      // budgets above the original triangle count flow back to the others
      for (let iter = 0; iter < 6; iter++) {
        let spare = 0, open = 0; for (const u of act) { const b = budget.get(u), o = u.list[0].n; if (b > o) { spare += (b - o) * u.list.length; budget.set(u, o); } else if (b < o) open += Math.pow(u.imp, pw); }
        if (spare < 1 || !open) break; for (const u of act) { const b = budget.get(u), o = u.list[0].n; if (b < o) budget.set(u, b + spare * Math.pow(u.imp, pw) / open / u.list.length); }
      }
      const perNode = nodes.map(() => []); let tris = 0, kept = 0;
      for (const u of act) { const b = budget.get(u); for (const p of u.list) { const m = opts.alt?.[li] ? meshAlt(p, li) : meshOf(p), r = b >= m.idx.length / 3 ? m : simplifyPiece({ pos: m.pos, nrm: m.nrm, uv: m.uv, idx: m.idx.slice() }, b, { permissive: opts.permissive?.[li] ?? li > 0, err: opts.err?.[li] ?? [0.03, 0.08, 0.2][li], err2: opts.err2?.[li] ?? [0.1, 0.3, 0.6][li], sloppy: opts.sloppy?.[li] ?? li > 0, strict: opts.strict?.[li] }); if (r.idx.length) { perNode[p.ni].push(r); tris += r.idx.length / 3; kept++; } } }
      if (!best || Math.abs(tris - T) < Math.abs(best.tris - T)) best = { perNode, tris, kept };
      if (tris <= T * 1.08 && tris >= T * 0.85) break;
      Teff = Math.max(T * 0.2, Teff * Math.min(1.6, Math.max(0.5, T / Math.max(1, tris))));
    }
    log(`LOD${li}: target ${T} -> ${best.tris} tris, pieces kept ${best.kept}/${pieces.length}`);
    out.push(best.perNode.map((list, ni) => {
      const nv = list.reduce((a, m) => a + m.pos.length / 3, 0), nt = list.reduce((a, m) => a + m.idx.length / 3, 0), M = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), idx: new Uint32Array(nt * 3) }; let v0 = 0, t0 = 0;
      for (const m of list) { M.pos.set(m.pos, v0 * 3); M.nrm.set(m.nrm, v0 * 3); M.uv.set(m.uv, v0 * 2); for (let i = 0; i < m.idx.length; i++) M.idx[t0 + i] = m.idx[i] + v0; v0 += m.pos.length / 3; t0 += m.idx.length; }
      return { name: nodes[ni].name, mesh: nt ? optimize(M) : M };
    }));
  });
  return out;
}
