// Seven Fronts — combat FX: ribbon trails.
// Every trail is a chain of cubic Hermite spans. A span is one instance carrying its four control
// points, so the curve, its camera-facing extrusion, the growth of the smoke, wind drift and the
// slow meander that twists old trails are all evaluated in the vertex shader from the age of each
// point. The CPU only writes a span when a trail actually advances.
// Spans that are complete live in one global ring; the two youngest spans of each trail (whose
// tangents still depend on where the head goes next) live in per-trail "live" slots.
// Joints are watertight by construction: both neighbours evaluate identical expressions there.
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

const STRIDE = 20;

// kind table ------------------------------------------------------------------------------
//   w0, w1      half width at birth / after spreading
//   grow        spreading rate (1/s)
//   life        seconds until the smoke is gone
//   hot         seconds of incandescent exhaust glow, hotI its brightness, hotC tint
//   op          smoke opacity, alb albedo
//   turb        meander amplitude, rise buoyancy (u/s), wind coupling
//   space       distance between control points
export const TRAIL_KINDS = {
  interceptor: { w0: 0.13, w1: 1.25, grow: 0.42, life: 9.5, hot: 1.15, hotI: 2.3, hotC: [1.0, 0.82, 0.62], op: 0.62, alb: [0.80, 0.80, 0.82], turb: 1.25, rise: 0.25, wind: 1.0, space: 2.2 },
  missile:     { w0: 0.08, w1: 0.62, grow: 0.75, life: 3.6, hot: 0.34, hotI: 1.6, hotC: [1.0, 0.72, 0.42], op: 0.5,  alb: [0.66, 0.66, 0.67], turb: 0.5,  rise: 0.3,  wind: 1.0, space: 1.5 },
  rocket:      { w0: 0.10, w1: 0.85, grow: 0.6,  life: 5.0, hot: 0.5,  hotI: 1.9, hotC: [1.0, 0.66, 0.34], op: 0.52, alb: [0.56, 0.54, 0.52], turb: 0.75, rise: 0.25, wind: 1.0, space: 2.0 },
  ballistic:   { w0: 0.24, w1: 2.1,  grow: 0.35, life: 12.0, hot: 1.5, hotI: 2.8, hotC: [1.0, 0.74, 0.46], op: 0.6,  alb: [0.74, 0.72, 0.70], turb: 1.6,  rise: 0.2,  wind: 1.0, space: 3.0 },
  drone:       { w0: 0.05, w1: 0.34, grow: 0.9,  life: 1.7, hot: 0.0,  hotI: 0.0, hotC: [1.0, 0.7, 0.4],    op: 0.14, alb: [0.5, 0.5, 0.52],    turb: 0.25, rise: 0.1,  wind: 1.0, space: 1.2 },
  cruise:      { w0: 0.07, w1: 0.5,  grow: 0.8,  life: 2.8, hot: 0.2,  hotI: 1.2, hotC: [1.0, 0.7, 0.45],   op: 0.26, alb: [0.7, 0.7, 0.72],    turb: 0.4,  rise: 0.15, wind: 1.0, space: 2.0 },
  jet:         { w0: 0.09, w1: 0.7,  grow: 0.5,  life: 4.6, hot: 0.16, hotI: 1.3, hotC: [1.0, 0.62, 0.36],  op: 0.24, alb: [0.86, 0.87, 0.9],   turb: 0.5,  rise: 0.0,  wind: 1.0, space: 3.0 },
  // internal kinds
  debris:      { w0: 0.07, w1: 0.5,  grow: 1.3,  life: 1.9, hot: 0.28, hotI: 1.1, hotC: [1.0, 0.6, 0.3],    op: 0.5,  alb: [0.13, 0.12, 0.11], turb: 0.35, rise: 0.5,  wind: 0.8, space: 0.7 },
  frag:        { w0: 0.05, w1: 0.42, grow: 0.9,  life: 3.4, hot: 0.5,  hotI: 1.5, hotC: [1.0, 0.7, 0.4],    op: 0.34, alb: [0.5, 0.48, 0.47],  turb: 0.6,  rise: 0.2,  wind: 1.0, space: 1.0 },
};
export const TRAIL_KIND_LIST = Object.keys(TRAIL_KINDS);
const NK = TRAIL_KIND_LIST.length;

const VERT = /* glsl */`
attribute vec4 aA;   // P0, birth time of P1
attribute vec4 aB;   // P1, birth time of P2
attribute vec4 aC;   // P2, arc length at P1
attribute vec4 aD;   // P3, arc length at P2
attribute vec4 aK;   // kind, seed, start cap, end cap
uniform vec4 uK0[NK]; uniform vec4 uK1[NK]; uniform vec4 uK2[NK]; uniform vec4 uK3[NK];
uniform float uRingS; uniform float uRingN; uniform float uRingC;
varying vec4 vU;      // across, arc length, age, half width
varying vec3 vS;      // side vector
varying vec3 vT;      // tangent
varying vec3 vFl;
varying vec3 vFlDir;
varying vec3 vW;
varying float vEnv;
varying float vFog;
flat varying vec4 vK;     // life, hot life, hot intensity, opacity
flat varying vec3 vHotC;
flat varying vec4 vAlb;   // albedo, seed

vec3 drift(vec3 p, float age, float turb, float rise, float wind, float seed) {
  float a = 1.0 - exp(-age * 0.4);
  vec3 o = uWind * (wind * age);
  o.y += rise * (1.0 - exp(-age * 0.25)) * 4.0;
  vec3 q = p * 0.105 + seed * 17.0;
  o += (turb * a) * vec3(sin(q.y + q.z * 0.7 + age * 0.23), 0.55 * sin(q.x * 0.9 + q.z + 1.7), cos(q.x * 0.8 + q.y * 0.6 - age * 0.19));
  q = p * 0.36 + seed * 31.0;
  o += (turb * 0.3 * a) * vec3(sin(q.y * 1.1 + q.z), sin(q.x + q.z * 1.3), cos(q.x * 1.2 + q.y));
  return o;
}

void main() {
  int kind = int(aK.x + 0.5);
  vec4 k0 = uK0[kind], k1 = uK1[kind], k2 = uK2[kind], k3 = uK3[kind];
  vec3 P1 = aB.xyz, P2 = aC.xyz;
  vec3 sg = P2 - P1; float L = length(sg);
  float tOld = aA.w, tNew = aB.w, life = k0.w;
  if (uTime - tNew >= life || L < 1e-5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 m1 = P2 - aA.xyz, m2 = aD.xyz - P1;
  m1 *= L / max(length(m1), 1e-5); m2 *= L / max(length(m2), 1e-5);
  float s = position.x, s2 = s * s, s3 = s2 * s;
  vec3 C = P1 * (2.0 * s3 - 3.0 * s2 + 1.0) + m1 * (s3 - 2.0 * s2 + s) + P2 * (3.0 * s2 - 2.0 * s3) + m2 * (s3 - s2);
  vec3 dC = (P1 - P2) * (6.0 * s2 - 6.0 * s) + m1 * (3.0 * s2 - 4.0 * s + 1.0) + m2 * (3.0 * s2 - 2.0 * s);
  vec3 tau = dC / max(length(dC), 1e-5);
  float age = uTime - mix(tOld, tNew, s);
  float seed = aK.y;
  float turb = k1.w, rise = k2.w, wind = k3.w;
  vec3 Cd = C + drift(C, age, turb, rise, wind, seed);
  vec3 Tn = normalize(tau + (drift(C + tau * 0.5, age, turb, rise, wind, seed) - drift(C - tau * 0.5, age, turb, rise, wind, seed)));

  vec3 toCam = cameraPosition - Cd; float dist = length(toCam); toCam /= dist;
  vec3 S = cross(Tn, toCam); float sl = length(S);
  S /= max(sl, 1e-4);
  float w = k0.x + (k0.y - k0.x) * (1.0 - exp(-age * k0.z));
  float pxw = w * uPx / dist, thin = 1.0;
  if (pxw < 0.8) { thin = max(pxw / 0.8, 0.05); w = 0.8 * dist / uPx; }
  vec3 P = Cd + S * (position.y * w);

  float id = float(gl_InstanceID);
  float press = id < uRingS ? 1.0 : clamp(mod(id - uRingS - uRingC + uRingN, uRingN) / (uRingN * 0.07), 0.0, 1.0);
  float cap = 1.0;
  if (aK.z > 0.5) cap *= smoothstep(0.0, 1.0, s);
  if (aK.w > 0.5) cap *= 1.0 - smoothstep(0.0, 1.0, s);

  vec4 mv = viewMatrix * vec4(P, 1.0);
  gl_Position = projectionMatrix * mv;
  vU = vec4(position.y, mix(aC.w, aD.w, s), age, w);
  vS = S; vT = Tn; vW = P;
  vEnv = press * cap * thin * smoothstep(0.02, 0.2, sl) * smoothstep(0.4, 3.0, -mv.z);
  vFog = fogFactor(-mv.z);
  vK = vec4(life, k1.x, k1.y, k1.z);
  vHotC = k2.rgb;
  vAlb = vec4(k3.rgb, seed);
  flashLight(Cd, vFl, vFlDir);
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
varying vec4 vU;
varying vec3 vS;
varying vec3 vT;
varying vec3 vFl;
varying vec3 vFlDir;
varying vec3 vW;
varying float vEnv;
varying float vFog;
flat varying vec4 vK;
flat varying vec3 vHotC;
flat varying vec4 vAlb;

void main() {
  float v = vU.x, age = vU.z, w = vU.w, life = vK.x;
  float v2 = v * v;
  if (v2 >= 1.0) discard;
  float t = clamp(age / life, 0.0, 1.0);
  float hs = sqrt(1.0 - v2);
  float seed = vAlb.w;
  float f = 0.15 / sqrt(max(w, 0.12));
  vec3 nc = vec3(vU.y * f * 0.62, v * w * f, seed * 9.0 + age * 0.05);
  vec4 n1 = texture(uNoise, nc);
#ifdef FX_DETAIL
  vec4 n2 = texture(uNoise, nc * 2.6 + vec3(0.21, 0.4, 0.13));
  float b = n1.r * 0.64 + n2.r * 0.36;
  vec2 g = (n1.gb - 0.5) + (n2.gb - 0.5) * 0.9;
#else
  float b = n1.r; vec2 g = (n1.gb - 0.5) * 1.3;
#endif
  float body = hs * (0.3 + 0.95 * b);
  float er = mix(0.03, 0.9, t * sqrt(t));
  float d = smoothstep(er, er + 0.32, body);
  float fade = 1.0 - smoothstep(0.45, 1.0, t);
  float fadeIn = smoothstep(0.0, 0.06, age);

  vec3 S = normalize(vS), T = normalize(vT);
  vec3 F = cross(S, T);
  vec3 N = normalize(S * (v * 1.0 - g.y * 1.1) - T * (g.x * 1.1) + F * (hs * 0.85 + 0.2));
  float ndl = dot(N, uSunDir);
  float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
  float ao = 0.45 + 0.55 * b;
  vec3 Vd = normalize(vW - cameraPosition);
  float fwd = pow(max(dot(Vd, uSunDir), 0.0), 4.0) * (1.0 - d * 0.75);
  vec3 amb = mix(uAmbGnd, uAmbSky, N.y * 0.5 + 0.5);
  vec3 light = amb * (0.55 + 0.45 * ao) + uSunCol * (wrap * wrap * ao + fwd * 0.5);
  light += vFl * (0.6 + 0.4 * dot(N, normalize(vFlDir)));

  // exhaust: white-hot at the nozzle, cooling through orange; it also lights the young smoke
  vec3 em = vec3(0.0);
  float hot = vK.y;
  if (hot > 0.0 && age < hot * 2.2) {
    float x = age / hot;
    float Tm = 1.34 * exp(-x * 2.1);
    float prof = (1.0 - v2);
    float flick = 0.82 + 0.36 * n1.a;
    em = fireRamp(Tm * (0.42 + 0.58 * prof * prof) * flick) * vHotC * (vK.z * prof * uGain);
    light += vHotC * (2.2 * exp(-x * 1.6) * vK.z);
  }
  vec3 lit = vAlb.rgb * light;
  float alpha = d * vK.w * fade * fadeIn * vEnv;
  vec3 rgb = mix(lit, uFogCol, vFog) * alpha + em * (vEnv * (1.0 - vFog));
  if (alpha + rgb.r + rgb.g + rgb.b < 0.0012) discard;
  gl_FragColor = vec4(rgb, alpha);
  ${GLSL_TONE}
}
`;

class TrailHandle {
  constructor(sys, id, gen) { this.s = sys; this.i = id; this.g = gen; }
  add(x, y, z) { const s = this.s; if (s.gen[this.i] === this.g) s.add(this.i, x, y, z); }
  end() { const s = this.s; if (s.gen[this.i] === this.g) s.end(this.i); }
}
const NULL_HANDLE = { add() {}, end() {} };

export class Ribbons {
  constructor(tier, common, renderOrder) {
    const T = this.maxTrails = tier.trails, S = tier.seg, live = this.live = T * 2, n = live + S;
    this.array = new Float32Array(n * STRIDE);
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.ring = new RingUpload(ib, STRIDE, live, S);
    ib.onUpload(() => { this.ring.uploaded(); });
    this.liveRange = { start: 0, count: 0 };
    this.liveLo = 1e9; this.liveHi = -1;

    const K = tier.ribK, pos = new Float32Array((K + 1) * 2 * 3), idx = new Uint16Array(K * 6);
    for (let i = 0; i <= K; i++) { pos[i * 6] = i / K; pos[i * 6 + 1] = -1; pos[i * 6 + 3] = i / K; pos[i * 6 + 4] = 1; }
    for (let i = 0; i < K; i++) { const a = i * 2, o = i * 6; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 3; idx[o + 3] = a; idx[o + 4] = a + 3; idx[o + 5] = a + 2; }
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const names = ['aA', 'aB', 'aC', 'aD', 'aK'];
    for (let i = 0; i < 5; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;

    const k0 = [], k1 = [], k2 = [], k3 = [];
    this.spacing = new Float32Array(NK); this.kindLife = new Float32Array(NK);
    TRAIL_KIND_LIST.forEach((name, i) => {
      const k = TRAIL_KINDS[name], life = k.life * tier.life;
      k0.push(new THREE.Vector4(k.w0, k.w1, k.grow, life));
      k1.push(new THREE.Vector4(k.hot, k.hotI, k.op, k.turb));
      k2.push(new THREE.Vector4(k.hotC[0], k.hotC[1], k.hotC[2], k.rise));
      k3.push(new THREE.Vector4(k.alb[0], k.alb[1], k.alb[2], k.wind));
      this.spacing[i] = k.space * tier.spacing; this.kindLife[i] = life;
    });
    this.uRingC = { value: 0 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common, uK0: { value: k0 }, uK1: { value: k1 }, uK2: { value: k2 }, uK3: { value: k3 }, uRingS: { value: live }, uRingN: { value: S }, uRingC: this.uRingC },
      defines: { NFL: tier.nfl, NK, ...(tier.detail ? { FX_DETAIL: 1 } : {}) },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; mesh.name = 'fx-ribbons';

    // per-trail state: A, B, C = last three committed points, H = head
    this.pts = new Float32Array(T * 12);
    this.tB = new Float32Array(T); this.tC = new Float32Array(T); this.tH = new Float32Array(T);
    this.uB = new Float32Array(T); this.uC = new Float32Array(T);
    this.n = new Int32Array(T); this.kind = new Uint8Array(T); this.seed = new Float32Array(T);
    this.active = new Uint8Array(T); this.gen = new Uint32Array(T); this.last = new Float32Array(T);
    this.free = new Int32Array(T); this.freeN = T; for (let i = 0; i < T; i++) this.free[i] = T - 1 - i;
    this.time = 0; this.activeCount = 0; this.seedState = 0.23;
  }

  kindIndex(name) { const i = TRAIL_KIND_LIST.indexOf(name); return i < 0 ? 1 : i; }

  // reserve: keep this many trail slots for more important trails (debris streamers pass > 0)
  begin(kindIdx, reserve) {
    if (this.freeN <= (reserve | 0)) return -1;
    const id = this.free[--this.freeN];
    this.active[id] = 1; this.n[id] = 0; this.kind[id] = kindIdx; this.last[id] = this.time; this.gen[id]++;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s; this.seed[id] = s;
    this.activeCount++;
    return id;
  }
  handle(kindName) {
    const id = this.begin(this.kindIndex(kindName), 0);
    return id < 0 ? NULL_HANDLE : new TrailHandle(this, id, this.gen[id]);
  }

  _write(slot, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, t1, t2, u1, u2, kind, seed, cap0, cap1) {
    const o = slot * STRIDE, A = this.array;
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = t1;
    A[o + 4] = bx; A[o + 5] = by; A[o + 6] = bz; A[o + 7] = t2;
    A[o + 8] = cx; A[o + 9] = cy; A[o + 10] = cz; A[o + 11] = u1;
    A[o + 12] = dx; A[o + 13] = dy; A[o + 14] = dz; A[o + 15] = u2;
    A[o + 16] = kind; A[o + 17] = seed; A[o + 18] = cap0; A[o + 19] = cap1;
  }
  _kill(slot) { const o = slot * STRIDE, A = this.array; A[o + 4] = A[o + 8]; A[o + 5] = A[o + 9]; A[o + 6] = A[o + 10]; A[o + 7] = -1e6; }
  _touch(slot) { if (slot < this.liveLo) this.liveLo = slot; if (slot > this.liveHi) this.liveHi = slot; }

  add(id, x, y, z) {
    if (!(x === x && y === y && z === z)) return;
    const p = this.pts, o = id * 12, now = this.time, kind = this.kind[id], seed = this.seed[id];
    this.last[id] = now;
    let n = this.n[id];
    if (n === 0) {
      p[o + 6] = p[o + 9] = x; p[o + 7] = p[o + 10] = y; p[o + 8] = p[o + 11] = z;
      this.tC[id] = this.tH[id] = now; this.uC[id] = 0; this.n[id] = 1; return;
    }
    let dx = x - p[o + 6], dy = y - p[o + 7], dz = z - p[o + 8], dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > 70) {                     // teleported: close this ribbon and start a new one in place
      this._finish(id); this.n[id] = 0; this.add(id, x, y, z); return;
    }
    p[o + 9] = x; p[o + 10] = y; p[o + 11] = z; this.tH[id] = now;
    if (dist >= this.spacing[kind]) {
      if (n >= 2) {
        const ax = n >= 3 ? p[o] : 2 * p[o + 3] - p[o + 6], ay = n >= 3 ? p[o + 1] : 2 * p[o + 4] - p[o + 7], az = n >= 3 ? p[o + 2] : 2 * p[o + 5] - p[o + 8];
        this._write(this.ring.alloc(), ax, ay, az, p[o + 3], p[o + 4], p[o + 5], p[o + 6], p[o + 7], p[o + 8], x, y, z, this.tB[id], this.tC[id], this.uB[id], this.uC[id], kind, seed, n === 2 ? 1 : 0, 0);
      }
      p[o] = p[o + 3]; p[o + 1] = p[o + 4]; p[o + 2] = p[o + 5];
      p[o + 3] = p[o + 6]; p[o + 4] = p[o + 7]; p[o + 5] = p[o + 8];
      p[o + 6] = x; p[o + 7] = y; p[o + 8] = z;
      this.tB[id] = this.tC[id]; this.tC[id] = now; this.uB[id] = this.uC[id]; this.uC[id] += dist;
      n = this.n[id] = n + 1; dx = dy = dz = dist = 0;
    }
    // live span B -> C (its far tangent still follows the head)
    const sa = id * 2, sb = sa + 1;
    const bx = p[o + 3], by = p[o + 4], bz = p[o + 5], cx = p[o + 6], cy = p[o + 7], cz = p[o + 8];
    if (n >= 2) {
      const ax = n >= 3 ? p[o] : 2 * bx - cx, ay = n >= 3 ? p[o + 1] : 2 * by - cy, az = n >= 3 ? p[o + 2] : 2 * bz - cz;
      if (dist > 0) this._write(sa, ax, ay, az, bx, by, bz, cx, cy, cz, x, y, z, this.tB[id], this.tC[id], this.uB[id], this.uC[id], kind, seed, n === 2 ? 1 : 0, 0);
      else this._write(sa, ax, ay, az, bx, by, bz, cx, cy, cz, 2 * cx - bx, 2 * cy - by, 2 * cz - bz, this.tB[id], this.tC[id], this.uB[id], this.uC[id], kind, seed, n === 2 ? 1 : 0, 0);
    } else this._kill(sa);
    // live span C -> head
    if (dist > 0) {
      const px = n >= 2 ? bx : cx - dx, py = n >= 2 ? by : cy - dy, pz = n >= 2 ? bz : cz - dz;
      this._write(sb, px, py, pz, cx, cy, cz, x, y, z, x + dx, y + dy, z + dz, this.tC[id], now, this.uC[id], this.uC[id] + dist, kind, seed, n === 1 ? 1 : 0, 0);
    } else this._kill(sb);
    this._touch(sa); this._touch(sb);
  }

  _finish(id) {
    const p = this.pts, o = id * 12, n = this.n[id], kind = this.kind[id], seed = this.seed[id];
    if (n >= 1) {
      const bx = p[o + 3], by = p[o + 4], bz = p[o + 5], cx = p[o + 6], cy = p[o + 7], cz = p[o + 8], hx = p[o + 9], hy = p[o + 10], hz = p[o + 11];
      const dx = hx - cx, dy = hy - cy, dz = hz - cz, dist = Math.sqrt(dx * dx + dy * dy + dz * dz), moved = dist > 1e-4;
      if (n >= 2) {
        const ax = n >= 3 ? p[o] : 2 * bx - cx, ay = n >= 3 ? p[o + 1] : 2 * by - cy, az = n >= 3 ? p[o + 2] : 2 * bz - cz;
        if (moved) this._write(this.ring.alloc(), ax, ay, az, bx, by, bz, cx, cy, cz, hx, hy, hz, this.tB[id], this.tC[id], this.uB[id], this.uC[id], kind, seed, n === 2 ? 1 : 0, 0);
        else this._write(this.ring.alloc(), ax, ay, az, bx, by, bz, cx, cy, cz, 2 * cx - bx, 2 * cy - by, 2 * cz - bz, this.tB[id], this.tC[id], this.uB[id], this.uC[id], kind, seed, n === 2 ? 1 : 0, 1);
      }
      if (moved) {
        const px = n >= 2 ? bx : cx - dx, py = n >= 2 ? by : cy - dy, pz = n >= 2 ? bz : cz - dz;
        this._write(this.ring.alloc(), px, py, pz, cx, cy, cz, hx, hy, hz, hx + dx, hy + dy, hz + dz, this.tC[id], this.tH[id], this.uC[id], this.uC[id] + dist, kind, seed, n === 1 ? 1 : 0, 1);
      }
    }
    this._kill(id * 2); this._kill(id * 2 + 1); this._touch(id * 2); this._touch(id * 2 + 1);
  }

  end(id) {
    if (!this.active[id]) return;
    this._finish(id);
    this.active[id] = 0; this.gen[id]++; this.free[this.freeN++] = id; this.activeCount--;
  }

  // position of a trail's head (for engine glows); returns false if the trail has no point yet
  headInto(id, out) { if (!this.active[id] || this.n[id] === 0) return false; const o = id * 12; out.x = this.pts[o + 9]; out.y = this.pts[o + 10]; out.z = this.pts[o + 11]; return true; }

  flush() {
    // trails whose owner went silent are closed so their slots return to the pool
    if (this.activeCount > 0) { const T = this.maxTrails, now = this.time; for (let i = 0; i < T; i++) if (this.active[i] && now - this.last[i] > 1.5) this.end(i); }
    let any = this.ring.flush();
    if (this.liveHi >= this.liveLo) {
      this.liveRange.start = this.liveLo * STRIDE; this.liveRange.count = (this.liveHi - this.liveLo + 1) * STRIDE;
      this.ib.updateRanges.push(this.liveRange); any = true;
      this.liveLo = 1e9; this.liveHi = -1;
    }
    if (any) this.ib.needsUpdate = true;
    this.uRingC.value = this.ring.cursor;
  }

  rebase(dt) {
    const A = this.array;
    for (let i = 0, n = A.length; i < n; i += STRIDE) { A[i + 3] -= dt; A[i + 7] = A[i + 7] < -1e5 ? -1e6 : A[i + 7] - dt; }
    const T = this.maxTrails;
    for (let i = 0; i < T; i++) { this.tB[i] -= dt; this.tC[i] -= dt; this.tH[i] -= dt; this.last[i] -= dt; }
    this.ring.pending = this.ring.size; this.liveLo = 0; this.liveHi = this.live - 1;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
