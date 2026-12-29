// Contact-growing classifier: label mesh components by which seed group they are attached to.
import { bounds } from './lib.mjs';
/** grid of sample points per label */
class PGrid {
  constructor(h) { this.h = h; this.m = new Map(); }
  key(x, y, z) { return ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096); }
  add(x, y, z, label) { const k = this.key(Math.floor(x / this.h), Math.floor(y / this.h), Math.floor(z / this.h)); const v = this.m.get(k); if (v === undefined) this.m.set(k, 1 << label); else this.m.set(k, v | (1 << label)); }
  near(x, y, z) { // bitmask of labels within one cell
    const cx = Math.floor(x / this.h), cy = Math.floor(y / this.h), cz = Math.floor(z / this.h); let r = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const v = this.m.get(this.key(cx + i, cy + j, cz + k)); if (v) r |= v; }
    return r;
  }
}
// sample points over the triangles of a component (vertices + edge/face samples so that large triangles are covered)
function samples(s, tris, step) {
  const { pos, idx } = s, out = [];
  for (const t of tris) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ab = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), ac = Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]);
    const n = Math.min(40, Math.max(1, Math.ceil(Math.max(ab, ac) / step)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; out.push(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v); }
  }
  return out;
}
/**
 * list: components (from lib.components), seed(c, i) -> label index (0..n-1) or -1 (unknown) or -2 (leave unassigned / drop)
 * returns Int8Array label per component (-1 = never reached)
 */
export function growLabels(s, list, seed, opts = {}) {
  const b = bounds(s.pos, s.idx), h = opts.h || Math.max(...b.size) * 0.006, step = h * 0.7, grid = new PGrid(h);
  const lab = new Int8Array(list.length).fill(-1), samp = new Array(list.length);
  const addComp = (i, l) => { const p = samp[i] || (samp[i] = samples(s, list[i].tris, step)); for (let k = 0; k < p.length; k += 3) grid.add(p[k], p[k + 1], p[k + 2], l); };
  list.forEach((c, i) => { const l = seed(c, i); lab[i] = l; if (l >= 0) addComp(i, l); });
  const nl = opts.labels || 2; let changed = true, round = 0;
  while (changed && round < 60) {
    changed = false; round++; const todo = [];
    list.forEach((c, i) => {
      if (lab[i] !== -1) return; const p = samp[i] || (samp[i] = samples(s, c.tris, step)); const cnt = new Array(nl).fill(0);
      for (let k = 0; k < p.length; k += 3) { const m = grid.near(p[k], p[k + 1], p[k + 2]); if (m) for (let l = 0; l < nl; l++) if (m & (1 << l)) cnt[l]++; }
      let best = -1, bv = 0, second = 0; for (let l = 0; l < nl; l++) { if (cnt[l] > bv) { second = bv; bv = cnt[l]; best = l; } else if (cnt[l] > second) second = cnt[l]; }
      if (best >= 0 && bv > 0) todo.push([i, best, bv / (p.length / 3), second / Math.max(1, bv)]);
    });
    // most clearly attached first; ambiguous ones resolved by opts.tie(c, i, counts)
    for (const [i, l, frac, amb] of todo) { let L = l; if (amb > 0.6 && opts.tie) { const t = opts.tie(list[i], i); if (t >= 0) L = t; } lab[i] = L; addComp(i, L); changed = true; }
  }
  return lab;
}
