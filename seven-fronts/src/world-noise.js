// Seeded, allocation-free noise toolkit for the world generator (CPU side).
// Integer hashes only (no Math.sin based hashing) so the terrain is bit-identical on every machine.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2i(x, y, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function hash2f(x, y, s) { return hash2i(x, y, s) / 4294967296; }

// 32 evenly spread unit gradients
const GX = new Float32Array(32), GY = new Float32Array(32);
for (let i = 0; i < 32; i++) { const a = (i + 0.37) * Math.PI * 2 / 32; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }

// 2D gradient noise, quintic fade, output roughly [-1, 1]
export function gnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hash2i(xi, yi, s) & 31, b = hash2i(xi + 1, yi, s) & 31;
  const c = hash2i(xi, yi + 1, s) & 31, d = hash2i(xi + 1, yi + 1, s) & 31;
  const n00 = GX[a] * xf + GY[a] * yf;
  const n10 = GX[b] * (xf - 1) + GY[b] * yf;
  const n01 = GX[c] * xf + GY[c] * (yf - 1);
  const n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
  const nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
  return (nx0 + (nx1 - nx0) * v) * 1.4142;
}

// value noise (cheaper, blockier) [-1, 1]
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2f(xi, yi, s), b = hash2f(xi + 1, yi, s), c = hash2f(xi, yi + 1, s), d = hash2f(xi + 1, yi + 1, s);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * 2 - 1;
}

// fractal sum, octaves rotated against each other to hide the lattice. [-1, 1]
export function fbm(x, y, oct, s, lac, gain) {
  lac = lac || 2; gain = gain || 0.5;
  let a = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * gnoise(x, y, s + i * 131);
    norm += a; a *= gain;
    const nx = (x * 0.8 - y * 0.6) * lac + 11.3, ny = (x * 0.6 + y * 0.8) * lac - 7.1;
    x = nx; y = ny;
  }
  return sum / norm;
}

// ridged multifractal [0, 1], sharp crests
export function ridged(x, y, oct, s, lac, gain) {
  lac = lac || 2; gain = gain || 0.5;
  let a = 1, sum = 0, norm = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(gnoise(x, y, s + i * 197));
    n *= n;
    sum += n * a * prev; norm += a;
    prev = 0.35 + 0.65 * n; a *= gain;
    const nx = (x * 0.8 - y * 0.6) * lac + 5.7, ny = (x * 0.6 + y * 0.8) * lac + 3.9;
    x = nx; y = ny;
  }
  return sum / norm;
}

// billowy [0,1]
export function billow(x, y, oct, s) {
  let a = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * Math.abs(gnoise(x, y, s + i * 173)); norm += a; a *= 0.5;
    const nx = (x * 0.8 - y * 0.6) * 2 + 1.7, ny = (x * 0.6 + y * 0.8) * 2 + 9.2;
    x = nx; y = ny;
  }
  return sum / norm * 1.6;
}

// Worley / cellular. Writes into out: [F1, F2, cellHash(0..1), cellX, cellY]
export function worley(x, y, s, out) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 1e9, f2 = 1e9, id = 0, cx = 0, cy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const h = hash2i(xi + i, yi + j, s);
      const px = xi + i + (h & 0xffff) / 65536, py = yi + j + (h >>> 16) / 65536;
      const dx = px - x, dy = py - y, d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; id = h; cx = px; cy = py; } else if (d < f2) f2 = d;
    }
  }
  out[0] = Math.sqrt(f1); out[1] = Math.sqrt(f2); out[2] = (Math.imul(id, 0x9e3779b1) >>> 0) / 4294967296; out[3] = cx; out[4] = cy;
  return out;
}

export function smoothstep(a, b, x) {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}
export function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Binary min-heap on parallel typed arrays (key float, value int). Used by priority-flood and A*.
export class MinHeap {
  constructor(cap) { this.k = new Float32Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  clear() { this.n = 0; }
  push(key, val) {
    let i = this.n++;
    if (i >= this.k.length) {
      const k2 = new Float32Array(this.k.length * 2), v2 = new Int32Array(this.k.length * 2);
      k2.set(this.k); v2.set(this.v); this.k = k2; this.v = v2;
    }
    const k = this.k, v = this.v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() { // returns value; key readable from this.topKey before popping
    const k = this.k, v = this.v;
    const top = v[0];
    this.lastKey = k[0];
    const n = --this.n;
    if (n > 0) {
      const key = k[n], val = v[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= key) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}
