// evaluates the skinned animation of a file at given times -> per skinned mesh a soup {pos,nrm,uv,idx} (world space, linear blend skinning)
import { io, trs, mul, IDENT } from './lib.mjs';
const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1; const r = a.map((v, i) => v * (1 - t) + b[i] * s * t), l = Math.hypot(...r); return r.map(v => v / l); };
export async function posed(file, times) {
  const doc = await io.read(file), root = doc.getRoot(), an = root.listAnimations()[0], ch = an.listChannels().map(c => ({ node: c.getTargetNode(), path: c.getTargetPath(), t: c.getSampler().getInput().getArray(), a: c.getSampler().getOutput() }));
  const val = (c, t) => { const T = c.t, n = T.length; let i = 0; while (i < n - 2 && T[i + 1] < t) i++; const f = n < 2 ? 0 : Math.max(0, Math.min(1, (t - T[i]) / (T[i + 1] - T[i] || 1))), A = c.a.getElement(i, []), B = c.a.getElement(Math.min(n - 1, i + 1), []); return c.path === 'rotation' ? slerp(A, B, f) : A.map((v, k) => v + (B[k] - v) * f); };
  const out = [];
  for (const t of times) {
    const over = new Map(); for (const c of ch) { if (!over.has(c.node)) over.set(c.node, {}); over.get(c.node)[c.path] = val(c, t); }
    const W = new Map(), visit = (n, P) => { const o = over.get(n) || {}, m = mul(P, trs(o.translation || n.getTranslation(), o.rotation || n.getRotation(), o.scale || n.getScale())); W.set(n, m); n.listChildren().forEach(c => visit(c, m)); };
    root.listScenes()[0].listChildren().forEach(n => visit(n, IDENT));
    const men = [];
    for (const n of root.listNodes()) { const sk = n.getSkin(), me = n.getMesh(); if (!sk || !me) continue;
      const J = sk.listJoints(), ib = sk.getInverseBindMatrices(), M = J.map((j, i) => mul(W.get(j), ib.getElement(i, []))), pos = [], nrm = [], uv = [], idx = [];
      for (const p of me.listPrimitives()) { const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL'), u = p.getAttribute('TEXCOORD_0'), jj = p.getAttribute('JOINTS_0'), ww = p.getAttribute('WEIGHTS_0'), base = pos.length / 3;
        for (let v = 0; v < a.getCount(); v++) { const e = a.getElement(v, []), q = b.getElement(v, []), j = jj.getElement(v, []), w = ww.getElement(v, []), P = [0, 0, 0], N = [0, 0, 0]; let s = w[0] + w[1] + w[2] + w[3] || 1;
          for (let k = 0; k < 4; k++) { if (!w[k]) continue; const m = M[j[k]], g = w[k] / s; for (let r = 0; r < 3; r++) { P[r] += g * (m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r]); N[r] += g * (m[r] * q[0] + m[4 + r] * q[1] + m[8 + r] * q[2]); } }
          const l = Math.hypot(...N) || 1; pos.push(...P); nrm.push(...N.map(v => v / l)); uv.push(...u.getElement(v, [])); }
        for (const i of p.getIndices().getArray()) idx.push(i + base); }
      men.push({ pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx: Uint32Array.from(idx) }); }
    out.push(men);
  }
  return out;
}
