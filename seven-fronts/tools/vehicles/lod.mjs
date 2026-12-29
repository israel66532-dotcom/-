// Welding, simplification (meshoptimizer) and vertex-cache optimisation.
import { MeshoptSimplifier, MeshoptEncoder, bounds } from './lib.mjs';
/** merge vertices that are identical in position/normal/uv (quantised) -> compact indexed mesh {pos,nrm,uv,idx} */
export function weld(s, opts = {}) {
  const { pos, nrm, uv, idx } = s, b = bounds(pos, idx), ext = Math.max(...b.size) || 1, qp = 1 / (ext * (opts.posEps || 2e-5)), qn = opts.nrmQ || 64, qu = opts.uvQ || 4096;
  const map = new Map(), P = [], N = [], T = [], I = new Uint32Array(idx.length); let n = 0;
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i]; const key = Math.round(pos[v * 3] * qp) + ',' + Math.round(pos[v * 3 + 1] * qp) + ',' + Math.round(pos[v * 3 + 2] * qp) + (opts.noNrm ? '' : ',' + Math.round(nrm[v * 3] * qn) + ',' + Math.round(nrm[v * 3 + 1] * qn) + ',' + Math.round(nrm[v * 3 + 2] * qn)) + ',' + Math.round(uv[v * 2] * qu) + ',' + Math.round(uv[v * 2 + 1] * qu);
    let w = map.get(key); if (w === undefined) { w = n++; map.set(key, w); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); T.push(uv[v * 2], uv[v * 2 + 1]); }
    I[i] = w;
  }
  // drop degenerate triangles
  const J = []; for (let t = 0; t < I.length; t += 3) if (I[t] !== I[t + 1] && I[t] !== I[t + 2] && I[t + 1] !== I[t + 2]) J.push(I[t], I[t + 1], I[t + 2]);
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: Uint32Array.from(J) };
}
export function compact(m) {
  const used = new Int32Array(m.pos.length / 3).fill(-1), P = [], N = [], T = [], I = new Uint32Array(m.idx.length); let n = 0;
  for (let i = 0; i < m.idx.length; i++) { const v = m.idx[i]; let w = used[v]; if (w < 0) { w = used[v] = n++; P.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); N.push(m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]); T.push(m.uv[v * 2], m.uv[v * 2 + 1]); } I[i] = w; }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: I };
}
/** simplify an indexed mesh to about targetTris. opts: { error (relative, default .02), nrmW, uvW, flags, sloppy } */
export function simplify(m, targetTris, opts = {}) {
  const nt = m.idx.length / 3; if (nt <= targetTris) return { ...compact(m), err: 0 };
  const nv = m.pos.length / 3, attr = new Float32Array(nv * 5); for (let v = 0; v < nv; v++) { attr[v * 5] = m.nrm[v * 3]; attr[v * 5 + 1] = m.nrm[v * 3 + 1]; attr[v * 5 + 2] = m.nrm[v * 3 + 2]; attr[v * 5 + 3] = m.uv[v * 2]; attr[v * 5 + 4] = m.uv[v * 2 + 1]; }
  const nw = opts.nrmW ?? 0.6, uw = opts.uvW ?? 1.0; let idx = m.idx, err = 0;
  const steps = opts.errors || [opts.error ?? 0.02];
  for (const e of steps) {
    const [out, er] = MeshoptSimplifier.simplifyWithAttributes(idx, m.pos, 3, attr, 5, [nw, nw, nw, uw, uw], null, targetTris * 3, e, opts.flags || ['Prune']);
    idx = out; err = er; if (idx.length / 3 <= targetTris * 1.08) break;
  }
  if (opts.sloppy && idx.length / 3 > targetTris * 1.25) { const [out, er] = MeshoptSimplifier.simplifySloppy(idx, m.pos, 3, null, targetTris * 3, opts.sloppy); idx = out; err = Math.max(err, er); }
  return { ...compact({ ...m, idx }), err };
}
export function optimize(m) {
  const [remap, unique] = MeshoptEncoder.reorderMesh(m.idx, true, false); // reorders indices in place, returns vertex remap
  const nv = m.pos.length / 3, P = new Float32Array(unique * 3), N = new Float32Array(unique * 3), T = new Float32Array(unique * 2);
  for (let v = 0; v < nv; v++) { const w = remap[v]; if (w === 0xffffffff) continue; P.set(m.pos.subarray(v * 3, v * 3 + 3), w * 3); N.set(m.nrm.subarray(v * 3, v * 3 + 3), w * 3); T.set(m.uv.subarray(v * 2, v * 2 + 2), w * 2); }
  return { pos: P, nrm: N, uv: T, idx: m.idx };
}
