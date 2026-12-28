// Grid navigation: 120x120 cells of 2 units, two layers (land, sea), dynamic building blocks.
export const N = 120, CELL = 2, SIZE = 240;
const NN = N * N;
const g = new Float32Array(NN), came = new Int32Array(NN), stamp = new Uint32Array(NN), closed = new Uint32Array(NN);
const heapI = new Int32Array(NN * 4), heapF = new Float32Array(NN * 4);
let hn = 0, run = 0;
function push(i, f) { let c = hn++; while (c > 0) { const p = (c - 1) >> 1; if (heapF[p] <= f) break; heapF[c] = heapF[p]; heapI[c] = heapI[p]; c = p; } heapF[c] = f; heapI[c] = i; }
function pop() {
  const r = heapI[0]; const f = heapF[--hn], i = heapI[hn]; let c = 0;
  for (;;) { let k = c * 2 + 1; if (k >= hn) break; if (k + 1 < hn && heapF[k + 1] < heapF[k]) k++; if (heapF[k] >= f) break; heapF[c] = heapF[k]; heapI[c] = heapI[k]; c = k; }
  heapF[c] = f; heapI[c] = i; return r;
}
const clampC = v => v < 0 ? 0 : v >= N ? N - 1 : v;
export const cellOf = (x, z) => clampC(z / CELL | 0) * N + clampC(x / CELL | 0);
export const cx = i => (i % N) * CELL + 1, cz = i => (i / N | 0) * CELL + 1;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

export class Nav {
  constructor(land, sea) {
    this.base = { land, sea };
    this.land = new Uint8Array(land); this.sea = new Uint8Array(sea);
    // cells next to an obstacle cost more so vehicles do not hug walls
    this.cost = new Float32Array(NN); this.recost();
  }
  recost() {
    for (let i = 0; i < NN; i++) {
      const x = i % N, z = i / N | 0; let c = 1;
      for (let k = 0; k < 8; k++) { const a = x + DX[k], b = z + DZ[k]; if (a >= 0 && b >= 0 && a < N && b < N && !this.land[b * N + a] && !this.sea[b * N + a]) { c = 1.7; break; } }
      this.cost[i] = c;
    }
  }
  block(x, z, w, d, on) {
    const x0 = Math.floor((x - w / 2) / CELL + .01), x1 = Math.ceil((x + w / 2) / CELL - .01), z0 = Math.floor((z - d / 2) / CELL + .01), z1 = Math.ceil((z + d / 2) / CELL - .01);
    for (let b = z0; b < z1; b++) for (let a = x0; a < x1; a++) if (a >= 0 && b >= 0 && a < N && b < N) this.land[b * N + a] = on ? 0 : this.base.land[b * N + a];
    this.recost();
  }
  free(x, z, layer = 'land') { return x >= 0 && z >= 0 && x < SIZE && z < SIZE && !!this[layer][(z / CELL | 0) * N + (x / CELL | 0)]; }
  // nearest open cell centre
  near(x, z, layer = 'land', max = 30) {
    const L = this[layer], a0 = clampC(x / CELL | 0), b0 = clampC(z / CELL | 0);
    if (L[b0 * N + a0]) return [x, z];
    for (let r = 1; r < max; r++) {
      let best = null, bd = 1e9;
      for (let b = b0 - r; b <= b0 + r; b++) for (let a = a0 - r; a <= a0 + r; a++) {
        if (Math.max(Math.abs(a - a0), Math.abs(b - b0)) !== r || a < 0 || b < 0 || a >= N || b >= N || !L[b * N + a]) continue;
        const X = a * CELL + 1, Z = b * CELL + 1, d = (X - x) ** 2 + (Z - z) ** 2; if (d < bd) { bd = d; best = [X, Z]; }
      }
      if (best) return best;
    }
    return null;
  }
  clear(x0, z0, x1, z1, layer) {
    const L = this[layer], d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / .8), px = -(z1 - z0) / (d || 1) * .75, pz = (x1 - x0) / (d || 1) * .75;
    for (let i = 0; i <= n; i++) {
      const t = i / (n || 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (!L[cellOf(x + px, z + pz)] || !L[cellOf(x - px, z - pz)]) return false;
    }
    return true;
  }
  path(x0, z0, x1, z1, layer = 'land') {
    const L = this[layer], s0 = this.near(x0, z0, layer), e0 = this.near(x1, z1, layer);
    if (!s0 || !e0) return null;
    if (this.clear(x0, z0, e0[0], e0[1], layer)) return [e0];
    const s = cellOf(...s0), e = cellOf(...e0), ex = e % N, ez = e / N | 0; run++; hn = 0;
    const H = i => { const a = Math.abs(i % N - ex), b = Math.abs((i / N | 0) - ez); return a > b ? a + .414 * b : b + .414 * a; };
    g[s] = 0; came[s] = -1; stamp[s] = run; push(s, H(s));
    let best = s, bh = H(s), found = false;
    while (hn) {
      const i = pop(); if (closed[i] === run) continue; closed[i] = run;
      if (i === e) { found = true; best = i; break; }
      const h = H(i); if (h < bh) { bh = h; best = i; }
      const x = i % N, z = i / N | 0;
      for (let k = 0; k < 8; k++) {
        const a = x + DX[k], b = z + DZ[k]; if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const j = b * N + a; if (!L[j] || closed[j] === run) continue;
        if (k > 3 && (!L[z * N + a] || !L[b * N + x])) continue;
        const c = g[i] + DC[k] * this.cost[j];
        if (stamp[j] !== run || c < g[j]) { stamp[j] = run; g[j] = c; came[j] = i; if (hn < NN * 4 - 1) push(j, c + H(j)); }
      }
    }
    const raw = []; for (let i = best; i !== -1; i = came[i]) raw.push([cx(i), cz(i)]); raw.reverse();
    if (found) raw[raw.length - 1] = e0;
    // string pulling
    const out = []; let ax = s0[0], az = s0[1], i = 0;
    while (i < raw.length) { let j = Math.min(raw.length - 1, i + 24); while (j > i && !this.clear(ax, az, raw[j][0], raw[j][1], layer)) j--; out.push(raw[j]); [ax, az] = raw[j]; i = j + 1; }
    out.partial = !found; return out;
  }
}
