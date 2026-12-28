// Seven Fronts — combat FX: camera-facing sprite particles.
// One instanced draw call. Every particle is uploaded once when it is spawned; position, size,
// temperature, erosion and fading are all evaluated in the vertex shader from its age.
// Blending is premultiplied "over", so one particle can be anything between a purely additive
// flame and an opaque lit smoke puff — fireballs cool from one into the other.
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

export const P_FIRE = 0, P_SMOKE = 1, P_DUST = 2, P_FLAME = 3, P_CLOD = 4, P_MIST = 5, P_GLOW = 6, P_FLARE = 7, P_RING = 8, P_TWINKLE = 9;

const STRIDE = 24;

const VERT = /* glsl */`
attribute vec4 aP;   // spawn position, birth time
attribute vec4 aV;   // initial velocity, life
attribute vec4 aS;   // radius at birth, radius at death, rotation, spin
attribute vec4 aQ;   // drag, vertical acceleration (buoyancy + / gravity -), seed, type
attribute vec4 aC;   // colour (smoke albedo or emissive tint), opacity
attribute vec4 aX;   // temperature at birth, cooling rate, stretch, emissive gain
uniform vec3 uRingS; uniform vec3 uRingN; uniform vec3 uRingC;
varying vec2 vUv;
varying float vGnd;
varying vec3 vW;
flat varying vec4 vCol;
flat varying vec4 vA;     // life fraction, age, seed, type
flat varying vec4 vB;     // temperature, emissive gain, erosion threshold, erosion softness
flat varying vec4 vD;     // noise scale, noise depth coordinate, normal strength, envelope
flat varying vec4 vR;     // noise rotation (cos, sin), sprite axis (cos, sin) relative to the camera
flat varying vec3 vFl;
flat varying vec3 vFlDir;
flat varying float vFog;

#define NT 10
//                         wind  turb  growth noise
const vec4 PT[NT] = vec4[NT](
  vec4(0.50, 0.18, 5.5, 0.34),   // fire ball puff that cools into smoke
  vec4(1.00, 0.40, 2.3, 0.33),   // lingering smoke
  vec4(0.85, 0.22, 3.4, 0.30),   // dust
  vec4(0.35, 0.04, 1.4, 0.40),   // flame lick
  vec4(0.00, 0.00, 1.2, 0.55),   // dirt clod / ejecta
  vec4(0.45, 0.12, 3.0, 0.42),   // water spray, steam
  vec4(0.0, 0.0, 3.0, 0.0), vec4(0.0, 0.0, 3.0, 0.0), vec4(0.0, 0.0, 4.5, 0.0), vec4(0.3, 0.3, 1.0, 0.0));
//                         erode0 erode1 soft  boil
const vec4 PE[NT] = vec4[NT](
  vec4(0.03, 0.80, 0.30, 0.30),
  vec4(0.05, 0.86, 0.34, 0.12),
  vec4(0.04, 0.74, 0.42, 0.10),
  vec4(0.10, 0.86, 0.26, 0.55),
  vec4(0.30, 0.62, 0.16, 0.00),
  vec4(0.08, 0.80, 0.40, 0.25),
  vec4(0.0), vec4(0.0), vec4(0.0), vec4(0.0));
//                         fadeIn fadeOut normal groundSoft
const vec4 PF[NT] = vec4[NT](
  vec4(0.015, 0.50, 1.25, 0.45),
  vec4(0.070, 0.42, 1.15, 0.45),
  vec4(0.050, 0.30, 0.90, 0.40),
  vec4(0.100, 0.45, 0.00, 0.30),
  vec4(0.000, 0.72, 0.90, 0.25),
  vec4(0.030, 0.35, 0.70, 0.35),
  vec4(0.0, 0.0, 0.0, 0.6), vec4(0.0, 0.0, 0.0, 0.0), vec4(0.0, 0.0, 0.0, 0.0), vec4(0.0, 0.0, 0.0, 0.0));

void main() {
  float age = uTime - aP.w;
  float t = age / aV.w;
  if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  int type = int(aQ.w + 0.5);
  vec4 K = PT[type], E = PE[type], F = PF[type];

  // how soon will this slot be recycled? fade out gracefully ahead of the write cursor
  float id = float(gl_InstanceID);
  float rs = uRingS.x, rn = uRingN.x, rc = uRingC.x;
  if (id >= uRingS.z) { rs = uRingS.z; rn = uRingN.z; rc = uRingC.z; }
  else if (id >= uRingS.y) { rs = uRingS.y; rn = uRingN.y; rc = uRingC.y; }
  float ahead = mod(id - rs - rc + rn, rn);
  float press = clamp(ahead / (rn * 0.09), 0.0, 1.0);

  // closed-form motion: initial impulse bleeding off against drag, then terminal drift (wind + buoyancy / fall)
  float k = max(aQ.x, 0.002);
  float ek = exp(-k * age);
  float e = (1.0 - ek) / k;
  vec3 vt = vec3(uWind.x * K.x, aQ.y / k, uWind.z * K.x);
  vec3 v0 = aV.xyz - vt;
  vec3 c = aP.xyz + v0 * e + vt * age;
  float ph = aQ.z * 6.2831853;
  float tw = K.y * (1.0 - exp(-age * 0.7));
  c += vec3(sin(age * 0.83 + ph * 3.0), 0.5 * sin(age * 0.61 + ph * 5.0), cos(age * 0.74 + ph * 7.0)) * tw;

  float gr = (1.0 - exp(-K.z * t)) / (1.0 - exp(-K.z));
  float size = mix(aS.x, aS.y, gr);

  vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 cb = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 ax = cr, ay = cu; float sy = size; vec2 axis = vec2(1.0, 0.0);
  if (aX.z > 0.0) {
    vec3 d = type == 3 ? vec3(0.0, 1.0, 0.0) : v0 * ek + vt;       // flames stand up, ejecta follows its velocity
    vec3 dp = d - cb * dot(d, cb);
    float sp = length(dp);
    if (sp > 1e-3) {
      ay = dp / sp; ax = cross(ay, cb);
      axis = vec2(dot(ax, cr), dot(ax, cu));
      sy = size * (1.0 + aX.z * (type == 3 ? 1.0 : min(sp * 0.11, 3.0)));
    }
  }
  vec2 q = position.xy;
  vec3 P = c + ax * (q.x * size) + ay * (q.y * sy);
  // lift the flame so that its base stays where it was spawned
  if (type == 3) P += ay * (sy - size) * 0.8;

  float soft = max(size, 0.25) * F.w;
  vGnd = F.w > 0.0 ? (P.y - max(groundH(P.xz), uWaterY)) / soft : 1.0;

  vec4 mv = viewMatrix * vec4(P, 1.0);
  vec4 clip = projectionMatrix * mv;
  float bias = min(size * 0.55, 2.2);
  if (mv.z + bias < -0.3) { vec4 cz = projectionMatrix * vec4(mv.xy, mv.z + bias, 1.0); clip.z = cz.z * clip.w / cz.w; }
  gl_Position = clip;

  float depth = -mv.z;
  float fin = F.x > 0.0 ? smoothstep(0.0, F.x, t) : 1.0;
  float fout = F.y > 0.0 ? 1.0 - smoothstep(F.y, 1.0, t) : 1.0;
  float env = fin * fout * press * smoothstep(0.4, 2.0 + size, depth);

  float rot = aS.z + aS.w * age;
  vUv = q;
  vW = P;
  vCol = aC;
  vA = vec4(t, age, aQ.z, aQ.w);
  vB = vec4(aX.x * exp(-aX.y * age), aX.w, E.x + (E.y - E.x) * t * sqrt(t), E.z);
  vD = vec4(K.w * (0.72 + 0.28 * sqrt(size)), aQ.z * 5.0 + age * E.w, F.z, env);
  vR = vec4(cos(rot), sin(rot), axis);
  flashLight(c, vFl, vFlDir);
  vFog = fogFactor(depth);
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
varying vec2 vUv;
varying float vGnd;
varying vec3 vW;
flat varying vec4 vCol;
flat varying vec4 vA;
flat varying vec4 vB;
flat varying vec4 vD;
flat varying vec4 vR;
flat varying vec3 vFl;
flat varying vec3 vFlDir;
flat varying float vFog;

void main() {
  vec2 uv = vUv;
  float r2 = dot(uv, uv);
  if (r2 >= 1.0) discard;
  float type = vA.w, t = vA.x, env = vD.w;
  vec3 rgb; float alpha = 0.0;

  if (type < 5.5) {
    // ---------------- volumetric puff: smoke, dust, fire, flame, ejecta, spray ----------------
    float hs = sqrt(1.0 - r2);
    vec2 ruv = vec2(vR.x * uv.x - vR.y * uv.y, vR.y * uv.x + vR.x * uv.y);
    vec3 nc = vec3(ruv * vD.x + vA.z * vec2(13.7, 7.3), vD.y);
    float flame = step(2.5, type) * step(type, 3.5);
    nc.y -= flame * vA.y * 0.9;                                  // flames: detail streams upwards
    vec4 n1 = texture(uNoise, nc);
#ifdef FX_DETAIL
    vec4 n2 = texture(uNoise, nc * 2.83 + vec3(0.37, 0.11, 0.6));
    float b = n1.r * 0.66 + n2.r * 0.34;
    vec2 g = (n1.gb - 0.5) + (n2.gb - 0.5) * 0.95;
#else
    float b = n1.r;
    vec2 g = (n1.gb - 0.5) * 1.3;
#endif
    g = vec2(vR.x * g.x + vR.y * g.y, -vR.y * g.x + vR.x * g.y);
    float body = hs * (0.3 + 0.95 * b);
    float er = vB.z + flame * (uv.y * 0.5 + 0.5) * 0.45;          // flames taper into tongues
    float d = smoothstep(er, er + vB.w, body);
    float gfade = clamp(vGnd, 0.0, 1.0);
    gfade *= gfade * (3.0 - 2.0 * gfade);

    // fake volume normal: sphere bulge + billow relief, turned into world space
    vec3 N = normalize(vec3(uv * 1.05 - g * vD.z, hs * 0.85 + 0.22));
    vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 cb = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 ax = cr * vR.z + cu * vR.w, ay = cross(cb, ax);
    vec3 Nw = N.x * ax + N.y * ay + N.z * cb;
    float ndl = dot(Nw, uSunDir);
    float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
    float ao = 0.42 + 0.58 * b;
    vec3 Vd = normalize(vW - cameraPosition);
    float fwd = pow(max(dot(Vd, uSunDir), 0.0), 4.0) * (1.0 - d * 0.75);    // light bleeding through thin edges
    vec3 amb = mix(uAmbGnd, uAmbSky, Nw.y * 0.5 + 0.5);
    vec3 light = amb * (0.55 + 0.45 * ao) + uSunCol * (wrap * wrap * ao + fwd * 0.5);
    light += vFl * (0.6 + 0.4 * dot(Nw, normalize(vFlDir)));
    vec3 lit = vCol.rgb * light;

    // incandescence: hot gas shows in the creases between the sooty billows and in the thick core
    float temp = vB.x;
    vec3 em = vec3(0.0);
    float smokeVis = 1.0;
    if (temp > 0.015) {
      float core = smoothstep(0.1, 0.9, body);
      float heat = temp * (0.34 + 0.66 * core) * (1.28 - 0.8 * b) * (0.8 + 0.4 * n1.a);
      heat *= 1.0 - flame * (uv.y * 0.5 + 0.5) * 0.55;
      float emMask = smoothstep(er * 0.55, er * 0.55 + vB.w * 1.5, body);
      em = fireRamp(heat) * (vB.y * emMask * uGain);
      lit += vCol.rgb * fireRamp(temp * 0.55) * 0.35;              // soot lit from inside by its own fire
      smokeVis = 1.0 - smoothstep(0.55, 1.2, temp);
    }
    alpha = d * vCol.a * env * gfade * smokeVis;
    float efog = 1.0 - vFog;
    rgb = mix(lit, uFogCol, vFog) * alpha + em * (env * gfade * efog);
  } else if (type < 6.5) {
    // ---------------- additive glow ----------------
    float f = 1.0 - r2;
    float I = f * f * f * 0.55 + exp(-r2 * 14.0) * 0.9 * f;
    float gfade = clamp(vGnd + 0.5, 0.0, 1.0);
    float dec = pow(1.0 - t, vB.x > 0.0 ? vB.x : 2.0);
    rgb = vCol.rgb * (I * dec * vB.y * env * gfade * uGain * (1.0 - vFog));
  } else if (type < 7.5) {
    // ---------------- star flare ----------------
    vec2 u = vec2(vR.x * uv.x - vR.y * uv.y, vR.y * uv.x + vR.x * uv.y);
    vec2 a = abs(u);
    float h = exp(-a.y * 46.0) * pow(max(0.0, 1.0 - a.x), 2.5);
    float v = exp(-a.x * 46.0) * pow(max(0.0, 1.0 - a.y), 2.5);
    vec2 dg = abs(vec2(u.x + u.y, u.x - u.y)) * 0.7071;
    float x1 = exp(-dg.y * 60.0) * pow(max(0.0, 1.0 - dg.x * 1.6), 3.0);
    float x2 = exp(-dg.x * 60.0) * pow(max(0.0, 1.0 - dg.y * 1.6), 3.0);
    float I = h * 1.0 + v * 0.65 + (x1 + x2) * 0.35 + exp(-r2 * 60.0) * 0.8;
    float dec = (1.0 - t); dec *= dec;
    rgb = vCol.rgb * (I * dec * vB.y * env * uGain * (1.0 - r2) * (1.0 - vFog));
  } else if (type < 8.5) {
    // ---------------- expanding pressure halo ----------------
    float rr = sqrt(r2);
    float w = max(vB.x, 0.02);
    float x = (rr - 0.9 + w) / w;
    float I = exp(-x * x * 2.2) * smoothstep(1.0, 0.93, rr);
    I += smoothstep(0.0, 0.9, rr) * 0.07 * (1.0 - smoothstep(0.86, 0.92, rr));
    float dec = pow(1.0 - t, 1.6);
    rgb = vCol.rgb * (I * dec * vB.y * env * uGain * (1.0 - vFog));
  } else {
    // ---------------- twinkling point ----------------
    float f = 1.0 - r2;
    float tw = 0.35 + 0.65 * step(0.45, fract(sin(floor(vA.y * 24.0 + vA.z * 91.0) * 12.9898) * 43758.5453));
    rgb = vCol.rgb * (f * f * exp(-r2 * 5.0) * tw * (1.0 - t) * vB.y * env * uGain * (1.0 - vFog));
  }
  if (alpha + rgb.r + rgb.g + rgb.b < 0.0012) discard;
  gl_FragColor = vec4(rgb, alpha);
  ${GLSL_TONE}
}
`;

export class Particles {
  constructor(tier, common, renderOrder) {
    const sizes = tier.part, n = sizes[0] + sizes[1] + sizes[2];
    this.count = n;
    this.array = new Float32Array(n * STRIDE);
    for (let i = 0; i < n; i++) { this.array[i * STRIDE + 3] = -1e6; this.array[i * STRIDE + 7] = 1; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.rings = [new RingUpload(ib, STRIDE, 0, sizes[0]), new RingUpload(ib, STRIDE, sizes[0], sizes[1]), new RingUpload(ib, STRIDE, sizes[0] + sizes[1], sizes[2])];
    ib.onUpload(() => { for (let i = 0; i < 3; i++) this.rings[i].uploaded(); });

    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const names = ['aP', 'aV', 'aS', 'aQ', 'aC', 'aX'];
    for (let i = 0; i < 6; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;

    this.uRingC = new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...common,
        uRingS: { value: new THREE.Vector3(0, sizes[0], sizes[0] + sizes[1]) },
        uRingN: { value: new THREE.Vector3(sizes[0], sizes[1], sizes[2]) },
        uRingC: { value: this.uRingC },
      },
      defines: { NFL: tier.nfl, ...(tier.detail ? { FX_DETAIL: 1 } : {}) },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending,
      depthWrite: false, depthTest: true,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false;
    mesh.name = 'fx-particles';
    this.time = 0;
    this.seedState = 0.37;
  }

  // Everything a particle will ever need, written once.
  // delay: seconds until birth (particles may be scheduled ahead — whole effects are uploaded in one go)
  spawn(type, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, grav, r, g, b, a, temp, cool, stretch, glow, rot, spin) {
    const span = life + delay;
    const ring = this.rings[span < 1.25 ? 0 : span < 4.2 ? 1 : 2];
    const o = ring.alloc() * STRIDE, A = this.array;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.time + delay;
    A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
    A[o + 8] = s0; A[o + 9] = s1; A[o + 10] = rot; A[o + 11] = spin;
    A[o + 12] = drag; A[o + 13] = grav; A[o + 14] = s; A[o + 15] = type;
    A[o + 16] = r; A[o + 17] = g; A[o + 18] = b; A[o + 19] = a;
    A[o + 20] = temp; A[o + 21] = cool; A[o + 22] = stretch; A[o + 23] = glow;
  }

  flush() {
    const R = this.rings;
    let any = false;
    for (let i = 0; i < 3; i++) if (R[i].flush()) any = true;
    if (any) this.ib.needsUpdate = true;
    this.uRingC.set(R[0].cursor, R[1].cursor, R[2].cursor);
  }

  // shift every stored birth time (keeps float precision over very long sessions)
  rebase(dt) {
    const A = this.array;
    for (let i = 3, n = A.length; i < n; i += STRIDE) A[i] = A[i] < -1e5 ? -1e6 : A[i] - dt;
    for (let i = 0; i < 3; i++) { this.rings[i].pending = this.rings[i].size; }
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
