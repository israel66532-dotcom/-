// Seven Fronts — combat FX, shared foundation.
// Quality tiers, RNG, the procedural 3D noise volume, the terrain height field used for
// ground-aware effects, the shared uniform block and the GLSL every FX shader starts with.
import * as THREE from 'three';
import { RAMP_N, RAMP_TMAX } from './fx-view.js';

// ------------------------------------------------------------------------------------------
// quality tiers
// part : three particle rings [short-lived, medium, long-lived] so that a storm of cheap
//        short particles can never evict lingering smoke
// ------------------------------------------------------------------------------------------
export const TIERS = {
  low:   { part: [500, 1000, 1000, 1400],  streak: 900,  seg: 2400,  trails: 64,  decalLong: 200, decalTrack: 220,  decalGrid: 6,  decalShort: 72,  debris: 40,  lights: 1, nfl: 3, noise: 32, detail: 0, dens: 0.5,  ribK: 3, life: 0.7,  spacing: 1.5 },
  med:   { part: [1100, 2000, 2100, 2900],  streak: 1800, seg: 5000,  trails: 80,  decalLong: 240, decalTrack: 260, decalGrid: 8,  decalShort: 128, debris: 90,  lights: 2, nfl: 4, noise: 48, detail: 1, dens: 0.75, ribK: 4, life: 0.85, spacing: 1.2 },
  high:  { part: [2000, 3400, 3600, 5000],  streak: 3000, seg: 9000,  trails: 96,  decalLong: 260, decalTrack: 240, decalGrid: 10, decalShort: 192, debris: 160, lights: 3, nfl: 6, noise: 64, detail: 1, dens: 1.0,  ribK: 5, life: 1.0,  spacing: 1.0 },
  ultra: { part: [3000, 5000, 5600, 8400], streak: 4400, seg: 16000, trails: 128, decalLong: 360, decalTrack: 340, decalGrid: 10, decalShort: 288, debris: 260, lights: 4, nfl: 6, noise: 64, detail: 1, dens: 1.3,  ribK: 6, life: 1.15, spacing: 0.85 },
};

// ------------------------------------------------------------------------------------------
// tiny deterministic RNG (xorshift32), good enough for visuals. The state lives in a typed array: a
// closure variable holding a 32-bit value would be re-boxed on the heap at every call
// ------------------------------------------------------------------------------------------
export function makeRng(seed) {
  const s = new Int32Array(1); s[0] = (seed | 0) || 0x9e3779b9;
  return () => { let x = s[0]; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s[0] = x; return (x >>> 0) * 2.3283064365386963e-10; };
}

// ------------------------------------------------------------------------------------------
// Ring-buffer upload tracking. Writers call mark(n) after writing n consecutive slots at the
// cursor (which they advance themselves through alloc()); flush() turns what was written
// since the last real GPU upload into at most two update ranges. Range objects are reused.
// ------------------------------------------------------------------------------------------
export class RingUpload {
  constructor(buffer, stride, start, size) {
    this.buffer = buffer; this.stride = stride; this.start = start; this.size = size;
    this.cursor = 0;          // next slot to write, relative to start
    this.pending = 0;         // slots written since the last upload reached the GPU
    this.queued = 0;          // slots covered by the ranges currently queued on the buffer
    this.total = 0;           // lifetime counter (spawn-rate statistics)
    this.r0 = { start: 0, count: 0 }; this.r1 = { start: 0, count: 0 };
  }
  // returns the absolute slot index and advances the cursor
  alloc() {
    const i = this.cursor; this.cursor = i + 1 === this.size ? 0 : i + 1;
    if (this.pending < this.size) this.pending++;
    this.total++;
    return this.start + i;
  }
  // queue update ranges for everything written since the last successful upload
  flush() {
    const n = this.pending; if (n === 0) return false;
    const st = this.stride, buf = this.buffer, ur = buf.updateRanges;
    let a = this.cursor - n;
    if (n >= this.size) { this.r0.start = this.start * st; this.r0.count = this.size * st; ur.push(this.r0); }
    else if (a >= 0) { this.r0.start = (this.start + a) * st; this.r0.count = n * st; ur.push(this.r0); }
    else {
      a += this.size;
      this.r0.start = (this.start + a) * st; this.r0.count = (this.size - a) * st; ur.push(this.r0);
      this.r1.start = this.start * st; this.r1.count = this.cursor * st; ur.push(this.r1);
    }
    this.queued = n;
    return true;
  }
  // called from the buffer's onUpload callback
  uploaded() { this.pending -= this.queued; if (this.pending < 0) this.pending = 0; this.queued = 0; }
}

// ------------------------------------------------------------------------------------------
// 3D noise volume (tileable, RGBA8)
//   R  : "cauliflower" billow height (3 octaves of inverted cellular noise)
//   G,B: d(R)/dx, d(R)/dy (signed, 0.5 = zero) for cheap volumetric-looking normals
//   A  : soft value-noise fBm (heat variation, erosion, wisps)
// Generated on the CPU in a few tens of ms; one volume is shared by every FX shader.
// ------------------------------------------------------------------------------------------
export function makeNoiseData(N, seed) {
  const rnd = makeRng(seed || 0x51f15e);
  const n3 = N * N * N;
  const bil = new Float32Array(n3);
  const cand = new Float32Array(27 * 3);

  const worley = (cellSize, weight, fmax) => {
    const C = Math.max(1, Math.round(N / cellSize)), S = N / C, c3 = C * C * C;
    const fx = new Float32Array(c3), fy = new Float32Array(c3), fz = new Float32Array(c3);
    for (let i = 0; i < c3; i++) { fx[i] = 0.12 + 0.76 * rnd(); fy[i] = 0.12 + 0.76 * rnd(); fz[i] = 0.12 + 0.76 * rnd(); }
    const inv = 1 / (S * S * fmax * fmax);
    for (let cz = 0; cz < C; cz++) for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      let k = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ax = cx + dx, ay = cy + dy, az = cz + dz;
        const wx = ((ax % C) + C) % C, wy = ((ay % C) + C) % C, wz = ((az % C) + C) % C, ci = (wz * C + wy) * C + wx;
        cand[k++] = (ax + fx[ci]) * S; cand[k++] = (ay + fy[ci]) * S; cand[k++] = (az + fz[ci]) * S;
      }
      const x0 = Math.round(cx * S), x1 = Math.round((cx + 1) * S), y0 = Math.round(cy * S), y1 = Math.round((cy + 1) * S), z0 = Math.round(cz * S), z1 = Math.round((cz + 1) * S);
      for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) {
        let o = (z * N + y) * N + x0;
        for (let x = x0; x < x1; x++, o++) {
          const px = x + 0.5, py = y + 0.5, pz = z + 0.5;
          let best = 1e9;
          for (let j = 0; j < 81; j += 3) {
            const ex = px - cand[j], ey = py - cand[j + 1], ez = pz - cand[j + 2], d = ex * ex + ey * ey + ez * ez;
            if (d < best) best = d;
          }
          const v = 1 - best * inv;
          bil[o] += weight * (v > 0 ? v : 0);
        }
      }
    }
  };
  worley(16, 0.56, 0.86);
  worley(8, 0.29, 0.9);
  worley(4, 0.15, 0.95);

  // value-noise fBm, tileable
  const fbm = new Float32Array(n3);
  const octave = (cells, weight) => {
    const C = Math.max(2, Math.round(N / cells)), c3 = C * C * C, lat = new Float32Array(c3), S = N / C;
    for (let i = 0; i < c3; i++) lat[i] = rnd();
    const ix0 = new Int32Array(N), ix1 = new Int32Array(N), fr = new Float32Array(N);
    for (let x = 0; x < N; x++) { const g = (x + 0.5) / S, i = Math.floor(g), f = g - i; ix0[x] = i % C; ix1[x] = (i + 1) % C; fr[x] = f * f * (3 - 2 * f); }
    for (let z = 0; z < N; z++) {
      const z0 = ix0[z] * C * C, z1 = ix1[z] * C * C, fz = fr[z];
      for (let y = 0; y < N; y++) {
        const y0 = ix0[y] * C, y1 = ix1[y] * C, fy = fr[y];
        let o = (z * N + y) * N;
        for (let x = 0; x < N; x++, o++) {
          const a = ix0[x], b = ix1[x], f = fr[x];
          const v00 = lat[z0 + y0 + a] + (lat[z0 + y0 + b] - lat[z0 + y0 + a]) * f, v10 = lat[z0 + y1 + a] + (lat[z0 + y1 + b] - lat[z0 + y1 + a]) * f;
          const v01 = lat[z1 + y0 + a] + (lat[z1 + y0 + b] - lat[z1 + y0 + a]) * f, v11 = lat[z1 + y1 + a] + (lat[z1 + y1 + b] - lat[z1 + y1 + a]) * f;
          const v0 = v00 + (v10 - v00) * fy, v1 = v01 + (v11 - v01) * fy;
          fbm[o] += weight * (v0 + (v1 - v0) * fz);
        }
      }
    }
  };
  octave(16, 0.52); octave(8, 0.3); octave(4, 0.18);

  // normalise both fields to the full 0..1 range
  let lo = 1e9, hi = -1e9, flo = 1e9, fhi = -1e9;
  for (let i = 0; i < n3; i++) { const v = bil[i], w = fbm[i]; if (v < lo) lo = v; if (v > hi) hi = v; if (w < flo) flo = w; if (w > fhi) fhi = w; }
  const sc = 1 / (hi - lo), fsc = 1 / (fhi - flo);
  for (let i = 0; i < n3; i++) { bil[i] = (bil[i] - lo) * sc; fbm[i] = (fbm[i] - flo) * fsc; }

  const data = new Uint8Array(n3 * 4), G = 2.6 * N / 64;   // gradient gain (kept resolution independent)
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) {
    const row = (z * N + y) * N, yu = (z * N + (y + 1) % N) * N, yd = (z * N + (y + N - 1) % N) * N;
    for (let x = 0; x < N; x++) {
      const o = row + x, xr = (x + 1) % N, xl = (x + N - 1) % N;
      const gx = (bil[row + xr] - bil[row + xl]) * G, gy = (bil[yu + x] - bil[yd + x]) * G;
      const p = o * 4;
      data[p] = bil[o] * 255 + 0.5;
      data[p + 1] = Math.min(255, Math.max(0, (0.5 + gx) * 255 + 0.5));
      data[p + 2] = Math.min(255, Math.max(0, (0.5 + gy) * 255 + 0.5));
      data[p + 3] = fbm[o] * 255 + 0.5;
    }
  }
  return data;
}

export function makeNoiseTexture(N, seed) {
  const tex = new THREE.Data3DTexture(makeNoiseData(N, seed), N, N, N);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true; tex.unpackAlignment = 1; tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------------------------------
// Terrain height field: world.heightAt() sampled once into a grid. The same grid feeds the
// CPU (debris bounces, scorch placement) and, as an R32F texture, the vertex shaders
// (soft ground fade of sprites, decals draped over the terrain, sparks dying on impact).
// ------------------------------------------------------------------------------------------
export function makeHeightField(world) {
  const hAt = world && typeof world.heightAt === 'function' ? (x, z) => { const h = +world.heightAt(x, z); return h === h ? h : 0; } : () => 0;
  const MAP = world && world.size > 0 ? +world.size : 240, MARGIN = 36, BUDGET = MAP > 300 ? 130 : 70;
  // time a few calls and choose a grid step that keeps the bake short on any implementation
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  let t0 = now(), acc = 0;
  for (let i = 0; i < 400; i++) acc += hAt((i * 37.31) % MAP, (i * 91.7) % MAP);
  const per = Math.max(1e-5, (now() - t0) / 400);            // ms per call
  const span = MAP + MARGIN * 2;
  let step = 1; while (step < 4 && per * ((span / step + 1) ** 2) > BUDGET) step *= 2;
  const n = Math.floor(span / step) + 1, x0 = -MARGIN, z0 = -MARGIN;
  const data = new Float32Array(n * n);
  let hmin = 1e9, hmax = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hAt(x0 + i * step, z0 + j * step); data[j * n + i] = h; if (h < hmin) hmin = h; if (h > hmax) hmax = h; }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  const inv = 1 / step, lim = n - 1.001;
  const at = (x, z) => {
    let gx = (x - x0) * inv, gz = (z - z0) * inv;
    if (gx < 0) gx = 0; else if (gx > lim) gx = lim;
    if (gz < 0) gz = 0; else if (gz > lim) gz = lim;
    const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, o = iz * n + ix;
    const a = data[o], b = data[o + 1], c = data[o + n], d = data[o + n + 1];
    const u = a + (b - a) * fx, v = c + (d - c) * fx;
    return u + (v - u) * fz;
  };
  return { tex, at, n, step, x0, z0, hmin, hmax, bakeMs: per * n * n, _keep: acc };
}

// ------------------------------------------------------------------------------------------
// shared uniforms (one set of {value} holders referenced by every FX material)
// ------------------------------------------------------------------------------------------
export function makeCommonUniforms(nfl) {
  const flP = [], flC = [];
  for (let i = 0; i < nfl; i++) { flP.push(new THREE.Vector4(0, -1e4, 0, 1)); flC.push(new THREE.Vector3()); }
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() },
    uSunCol: { value: new THREE.Vector3(1, 0.96, 0.9) },
    uAmbSky: { value: new THREE.Vector3(0.2, 0.26, 0.36) },
    uAmbGnd: { value: new THREE.Vector3(0.12, 0.1, 0.08) },
    uWind: { value: new THREE.Vector3(1.6, 0, 0.75) },      // units a second well above the ground
    uFogP: { value: new THREE.Vector4(0, 0, 1, 0) },
    uFogCol: { value: new THREE.Vector3(0.5, 0.6, 0.7) },
    uHTex: { value: null },
    uHX: { value: new THREE.Vector4(0, 0, 1, 2) },
    uWaterY: { value: -1e4 },
    uNoise: { value: null },
    uFlP: { value: flP },
    uFlC: { value: flC },
    uPx: { value: 900 },
    uGain: { value: 1 },        // global emissive gain (fx.config.emissive)
    uBookA: { value: null }, uBookB: { value: null }, uStrip: { value: null },   // library sequences (fx-books.js), when loaded
    uRamp: { value: null },     // incandescence table for the view transform in use (fx-view.js)
    uView: { value: new THREE.Vector4(1, 1, 1, 0) },   // x: chroma expansion of coloured emitters, y: emitter gain (1 / exposure), z: albedo of dust (wet ground is dark)
  };
}

// ------------------------------------------------------------------------------------------
// GLSL shared by all FX shaders
// ------------------------------------------------------------------------------------------
export const GLSL_COMMON = /* glsl */`
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbSky;
uniform vec3 uAmbGnd;
uniform vec3 uWind;
uniform vec4 uFogP;
uniform vec3 uFogCol;
uniform float uWaterY;
uniform float uPx;
uniform float uGain;
uniform highp sampler2D uRamp;
uniform vec4 uView;
uniform vec4 uFlP[NFL];
uniform vec3 uFlC[NFL];

float fogFactor(float depth) {
  if (uFogP.x < 0.5) return 0.0;
  if (uFogP.x < 1.5) return smoothstep(uFogP.y, uFogP.z, depth);
  return 1.0 - exp(-uFogP.y * uFogP.y * depth * depth);
}
// incandescence: the colour a body at temperature T must have in the scene to show, through the game's view
// transform, as that temperature looks on a screen. The table is built for the grade in use (fx-view.js);
// through a dark, desaturated grade the values leave sRGB (negative blue), which the float target carries.
// T: 0.15 dying ember .. 0.3 dull red .. 0.45 orange .. 0.75 yellow .. 1.0 white hot .. above: HDR headroom
vec3 fireRamp(float T) {
  return texture(uRamp, vec2(clamp(T, 0.0, ${RAMP_TMAX.toFixed(1)}) * ${((RAMP_N - 1) / RAMP_N / RAMP_TMAX).toFixed(8)} + ${(0.5 / RAMP_N).toFixed(8)}, 0.5)).rgb;
}
// emitters with a colour of their own (tracers, glows, beams, pulses): pushed away from grey as far as the grade
// in use takes colour away, and scaled against its exposure, so that they look the same through every grade
vec3 fxTint(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return l + (c - l) * uView.x; }
vec3 fxEmit(vec3 c) { return fxTint(c) * uView.y; }
`;

// vertex-stage helpers (terrain height texture, flash lights)
export const GLSL_VERT = /* glsl */`
uniform highp sampler2D uHTex;
uniform vec4 uHX;
float groundH(vec2 xz) {
  vec2 g = clamp((xz - uHX.xy) * uHX.z, vec2(0.0), vec2(uHX.w - 1.001));
  ivec2 i = ivec2(g); vec2 f = g - vec2(i);
  float a = texelFetch(uHTex, i, 0).r, b = texelFetch(uHTex, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uHTex, i + ivec2(0, 1), 0).r, d = texelFetch(uHTex, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// light arriving at p from the transient flash lights (explosions, bursts, fires)
void flashLight(vec3 p, out vec3 col, out vec3 dir) {
  col = vec3(0.0); dir = vec3(0.0, 0.001, 0.0);
  for (int i = 0; i < NFL; i++) {
    vec3 d = uFlP[i].xyz - p; float r = uFlP[i].w;
    float l2 = dot(d, d), l = sqrt(l2);
    float w = max(0.0, 1.0 - l / r); w *= w;
    float a = w / (1.0 + l2 * 9.0 / (r * r));
    col += uFlC[i] * a;
    dir += d * (a * dot(uFlC[i], vec3(0.3, 0.5, 0.2)) / (l + 0.01));
  }
}
`;

export const GLSL_TONE = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
