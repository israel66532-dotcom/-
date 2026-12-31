// Seven Fronts — combat FX: ground decals.
// Instanced grids draped over the terrain in the vertex shader (height texture), so scorch marks
// hug slopes and expanding rings ripple over hills. Premultiplied blending lets the same draw call
// darken the ground (soot), add dust rings and add light (heat glow, order pulses, embers).
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

const STRIDE = 16;
export const D_SCORCH = 0, D_SHOCK = 1, D_GLOW = 2, D_PULSE = 3, D_FOAM = 4, D_DUST = 5, D_TRACK = 6, D_SHADE = 7;

const VERT = /* glsl */`
attribute vec4 aD0;   // x, z, radius at birth, radius at death
attribute vec4 aD1;   // birth, life, rotation, type
attribute vec4 aD2;   // colour, strength
attribute vec4 aD3;   // flat height (or < -9000: drape on terrain), seed, p1, p2
uniform vec3 uRingN; uniform vec3 uRingC;
varying vec2 vL;
flat varying vec2 vRot;
varying vec3 vLight;
varying float vFog;
flat varying vec4 vCol;
flat varying vec4 vP;    // life fraction, age, seed, type
flat varying vec4 vQ;    // radius, p1, p2, envelope

void main() {
  float age = uTime - aD1.x;
  float t = age / aD1.y;
  if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float u = 1.0 - t;
  float grow = 1.0 - u * u * u;
  float rad = mix(aD0.z, aD0.w, grow);
  vec2 l = position.xy;
  float cs = cos(aD1.z), sn = sin(aD1.z);
  vec2 lw = aD1.w > 5.5 && aD1.w < 6.5 ? l * vec2(aD3.z, 1.0) : l;       // track scars: a strip, p1 = width / length
  vec2 rl = vec2(cs * lw.x - sn * lw.y, sn * lw.x + cs * lw.y) * rad;
  vec3 P = vec3(aD0.x + rl.x, 0.0, aD0.y + rl.y);
  P.y = (aD3.x > -9000.0 ? aD3.x : max(groundH(P.xz), uWaterY)) + 0.045;
  vec4 mv = viewMatrix * vec4(P, 1.0);
  float id = float(gl_InstanceID);
  // slide towards the eye: no z-fighting, no visible parallax. Marks that stay slide further, over kerbs, slabs and yards
  mv.xyz *= 1.0 - (id < uRingN.x + uRingN.y ? 0.36 : 0.14) / max(length(mv.xyz), 1.0);
  gl_Position = projectionMatrix * mv;

  float rs = 0.0, rn = uRingN.x, rc = uRingC.x;
  if (id >= uRingN.x + uRingN.y) { rs = uRingN.x + uRingN.y; rn = uRingN.z; rc = uRingC.z; }
  else if (id >= uRingN.x) { rs = uRingN.x; rn = uRingN.y; rc = uRingC.y; }
  float press = clamp(mod(id - rs - rc + rn, rn) / (rn * 0.12), 0.0, 1.0);

  vec3 fl, fd; flashLight(P + vec3(0.0, 0.5, 0.0), fl, fd);
  vLight = mix(uAmbGnd, uAmbSky, 0.85) + uSunCol * max(uSunDir.y, 0.0) + fl * 0.6;
  vL = l; vRot = vec2(cs, sn);
  vFog = fogFactor(-mv.z);
  vCol = aD2;
  vP = vec4(t, age, aD3.y, aD1.w);
  vQ = vec4(rad, aD3.z, aD3.w, press);
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
#ifdef FX_SCORCH
uniform highp sampler2DArray uBookA;
#endif
varying vec2 vL;
flat varying vec2 vRot;
varying vec3 vLight;
varying float vFog;
flat varying vec4 vCol;
flat varying vec4 vP;
flat varying vec4 vQ;

void main() {
  vec2 l = vL; float r2 = dot(l, l);
  if (r2 >= 1.0 && (vP.w < 5.5 || vP.w > 6.5)) discard;
  float r = sqrt(r2), t = vP.x, age = vP.y, seed = vP.z, type = vP.w, env = vQ.w;
  vec3 rgb = vec3(0.0); float alpha = 0.0;
  float efog = 1.0 - vFog;
  if (type < 0.5) {
    // ---- burn mark: soot blasted outwards in rays, a pale apron of thrown soil around it, embers dying in the
    //      middle, and (p2 > 0) the crater itself: a dug bowl with a raised rim, lit by the sun ----
    float q = r * 1.55;                                          // the soot fills the inner two thirds, the apron the rest
    vec4 n = texture(uNoise, vec3(l * 0.65 + seed * vec2(3.1, 7.7), seed * 3.0));
    vec4 n2 = texture(uNoise, vec3(l * 1.9 + seed * vec2(5.3, 1.9), seed * 7.0));
    float ang = atan(l.y, l.x) * 0.159155;
    float rays = texture(uNoise, vec3(ang * 3.0, q * 0.22 + seed, seed * 5.0)).a;
    float edge = q + (n.a - 0.5) * 0.36 + (rays - 0.5) * 0.8 * smoothstep(0.1, 0.7, q);
    float soot = (1.0 - smoothstep(vQ.z > 0.01 ? 0.5 : 0.3, vQ.z > 0.01 ? 1.12 : 0.98, edge)) * (0.62 + 0.38 * n2.r);
#ifdef FX_SCORCH
    float mark = texture(uBookA, vec3(clamp(l * 0.85 + 0.5, 0.0, 1.0), FX_SCORCH + floor(seed * 2.999))).b;       // library burn mark, broken up by the noise
    soot = soot * 0.62 + clamp(mark * (0.6 + 0.8 * n.a), 0.0, 1.0) * 0.55;
#endif
    soot = min(soot * (vQ.z > 0.01 ? 1.45 : 1.0), 1.0) * vCol.a * (1.0 - smoothstep(0.66, 0.95, r));
    float apron = (1.0 - smoothstep(0.35, 1.0, r + (n.a - 0.5) * 0.3 + (rays - 0.5) * 0.9 * r)) * (0.4 + 0.6 * n.r) * 0.24 * vQ.z;
    float fin = smoothstep(0.0, 0.35, age), fout = 1.0 - smoothstep(vQ.z > 0.01 ? 0.82 : 0.35, 1.0, t), k = fin * fout * env;
    vec3 soil = mix(vCol.rgb, vec3(dot(vCol.rgb, vec3(0.33))), 0.45) * uView.z;
    alpha = soot + apron * (1.0 - soot);
    vec3 col = (mix(vec3(0.03, 0.026, 0.022), soil * 0.36, 0.7) * soot + soil * 0.8 * apron * (1.0 - soot)) * vLight;
    if (vQ.z > 0.01) {
      float cr = r / (0.25 * vQ.z) + (n.a - 0.5) * 0.5 + (rays - 0.5) * 0.35, rim = exp(-(cr - 1.0) * (cr - 1.0) * 16.0);
      float bowl = 1.0 - smoothstep(0.62, 1.15, cr), m = max(bowl * 0.95, rim * 0.5);
      // slope of the dug ground along the radius: falls into the bowl, climbs to the rim, runs off outside
      float sl = mix(-1.1 * smoothstep(0.1, 0.7, cr), 0.9 * exp(-max(cr - 1.0, 0.0) * 3.0), smoothstep(0.78, 1.22, cr));     // (a round crest: a sharp one draws a thin line)
      vec2 dw = l / max(r, 1e-3); dw = vec2(vRot.x * dw.x - vRot.y * dw.y, vRot.y * dw.x + vRot.x * dw.y);
      vec3 N = normalize(vec3(dw.x * sl + (n2.g - 0.5) * 1.2, 1.0, dw.y * sl + (n2.b - 0.5) * 1.2));
      float sh = 0.35 + 0.65 * clamp(dot(N, uSunDir) / max(uSunDir.y, 0.15), 0.0, 1.9);
      vec3 dug = soil * mix(0.5, 0.13, bowl) * (0.7 + 0.6 * n2.r) * vLight * sh;
      col = mix(col, dug, m); alpha = mix(alpha, 1.0, m);
    }
    alpha *= k;
    rgb = mix(col * k, uFogCol * alpha, vFog);
    float hotT = vQ.y > 0.0 ? max(0.0, 1.0 - age / vQ.y) : 0.0;
    if (hotT > 0.0) {
      float spots = smoothstep(0.5, 0.2, n2.r) * (0.4 + 0.6 * n.a);
      float core = 1.0 - smoothstep(0.1, 0.72, q);
      float fl = 0.8 + 0.2 * sin(age * 7.0 + n.a * 30.0);
      float T = hotT * hotT * (spots * 0.9 + core * 0.25) * core * fl;
      rgb += fireRamp(T * 0.95) * (0.9 * fout * env * efog * uGain);
    }
  } else if (type < 1.5) {
    // ---- shock ring: a thin pressure front skimming dust off the ground ----
    vec4 n = texture(uNoise, vec3(l * (1.5 + vQ.x * 0.1) + seed * 9.0, seed * 3.0 + age * 0.3));
    float x = (r - 0.84) / 0.1;
    float br = smoothstep(t * 0.6 + 0.22, t * 0.6 + 0.75, n.r * 0.85 + n.a * 0.55);      // the ring tears apart as it spreads
    float I = exp(-x * x) * (0.1 + 1.6 * n.a) * br;
    float fade = pow(1.0 - t, 1.6) * smoothstep(0.0, 0.08, t);
    alpha = I * vCol.a * fade * env;
    rgb = mix(vCol.rgb * vLight, uFogCol, vFog) * alpha;
    // the pressure front itself: a faint broken line just ahead of the dust
    float y = (r - 0.915) / 0.022;
    rgb += vec3(0.5, 0.48, 0.45) * (exp(-y * y) * fade * fade * env * efog * 0.5 * n.a * br * (1.0 - vQ.z)) * (vLight + 0.03);
  } else if (type < 2.5) {
    // ---- light pool ----
    float f = 1.0 - r2;
    float I = f * f * (0.55 + 0.9 * exp(-r2 * 7.0));
    float dec = pow(1.0 - t, vQ.y > 0.0 ? vQ.y : 2.0);
    rgb = fxEmit(vCol.rgb) * (I * dec * vCol.a * env * efog * uGain);
  } else if (type < 3.5) {
    // ---- order / EW pulse ----
    float w = clamp(vQ.y / max(vQ.x, 0.01), 0.004, 0.2);
    float x = (r - (1.0 - w * 2.0)) / w;
    float line = exp(-x * x);
    float inner = step(r, 1.0 - w * 2.0);
    float fill = pow(r, 3.0) * 0.2 * inner;
    float e2 = (r - 0.74) / (w * 0.7);
    float echo = exp(-e2 * e2) * 0.3;
    float fade = pow(1.0 - t, 1.15) * smoothstep(0.0, 0.07, t);
    rgb = fxEmit(vCol.rgb) * ((line * 1.0 + fill + echo) * fade * vCol.a * env * efog * uGain);
  } else if (type < 4.5) {
    // ---- foam on water: churned white water that thins into lace and drifts apart ----
    vec2 nl = l * (0.8 + vQ.x * 0.22) + seed * vec2(4.1, 2.3);
    vec4 n = texture(uNoise, vec3(nl, seed * 5.0 + age * 0.07));
    vec4 n2 = texture(uNoise, vec3(nl * 3.3 + 0.37, seed * 2.0 + age * 0.12));
    float x = (r - 0.7) / 0.2;
    float shape = mix(1.0 - r2, exp(-x * x), vQ.y);
    vec4 n3 = texture(uNoise, vec3(nl * 9.1 + 0.71, seed * 7.0 + age * 0.05));
    float lace = (1.0 - n.r) * 0.55 + (1.0 - n2.r) * 0.45 + (0.5 - n3.r) * 0.5;               // bright seams between the cells, fine bubbles over them
    float er = mix(0.14, 0.82, t) + 0.25 * vQ.y * n2.a;
    float d = smoothstep(er, er + 0.4, shape * (0.25 + 0.9 * lace) + (n.a - 0.5) * 0.4) * (0.72 + 0.28 * (1.0 - n3.r));
    float fade = pow(1.0 - t, 1.3) * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.8, 1.0, r));
    if (vQ.y > 1.5) {                                                   // waves running out from where something fell in: three thin rings, broken
      float s3 = 0.0; for (int i = 0; i < 3; i++) { float z = (r + (n.a - 0.5) * 0.13 - 0.86 + 0.24 * float(i)) / 0.026; s3 += exp(-z * z) * (1.0 - 0.25 * float(i)); }
      d = s3 * smoothstep(0.42, 0.72, n2.a * 0.45 + n.a * 0.55); fade = (1.0 - t) * smoothstep(0.0, 0.08, t);
    }
    alpha = d * vCol.a * fade * env;
    rgb = mix(vCol.rgb * vLight, uFogCol, vFog) * alpha;
  } else if (type > 6.5) {
    // ---- the shadow of a cloud: soft, broken at the edge like the cloud itself ----
    vec4 n = texture(uNoise, vec3(l * 0.55 + seed * vec2(2.3, 5.9) + age * 0.012, seed * 6.0 + age * 0.03));
    float d = 1.0 - smoothstep(0.3, 0.98, r + (n.a - 0.5) * 0.5);
    alpha = d * vCol.a * smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.35, 1.0, t)) * env * efog;
  } else if (type > 5.5) {
    // ---- track scar: two strips of torn soil with the print of the links across them ----
    vec2 w = vec2(l.x * vQ.y, l.y) * vQ.x;                       // world units across and along
    float hw = vQ.y * vQ.x, x = abs(w.x) / hw;
    vec4 n = texture(uNoise, vec3(w * 0.09 + seed * vec2(3.7, 1.3), seed * 5.0));
    float in0 = vQ.z < 0.5 ? 0.36 : vQ.z < 1.5 ? 0.68 : vQ.z < 2.5 ? 0.56 : -1.0;      // tracks, a car's tyres, a lorry's, a single wheel
    float strip = smoothstep(in0, in0 + 0.1, x + (n.a - 0.5) * 0.08) * (1.0 - smoothstep(0.86, 0.98, x + (n.a - 0.5) * 0.1));
    float link = vQ.z > 0.5 ? 0.85 : 0.72 + 0.28 * sin(w.y * 14.0) * (1.0 - smoothstep(0.02, 0.05, fwidth(w.y)));
    float ends = clamp(vQ.x - abs(w.y), 0.0, 1.0);      // two strips overlap by one unit: together they are as dark as one
    alpha = strip * link * (0.72 + 0.3 * n.r) * pow(ends, 0.7) * vCol.a * smoothstep(0.0, 0.5, age) * (1.0 - smoothstep(0.6, 1.0, t)) * env;
    rgb = mix(vCol.rgb * vLight, uFogCol, vFog) * alpha;
  } else {
    // ---- dust stain / ejecta apron ----
    vec4 n = texture(uNoise, vec3(l * 0.5 + seed * vec2(1.7, 6.1), seed * 4.0));
    float ang = atan(l.y, l.x) * 0.159155;
    float rays = texture(uNoise, vec3(ang * 5.0, r * 0.18 + seed, seed * 2.0)).a;
    float edge = r + (n.a - 0.5) * 0.3 + (rays - 0.5) * 0.7 * r;
    float d = (1.0 - smoothstep(0.25, 0.95, edge)) * (0.5 + 0.5 * n.r) * (1.0 - smoothstep(0.82, 1.0, r));
    float fade = smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(0.75, 1.0, t));
    alpha = d * vCol.a * fade * env;
    rgb = mix(vCol.rgb * vLight, uFogCol, vFog) * alpha;
  }
  if (alpha + rgb.r + rgb.g + rgb.b < 0.0012) discard;
  gl_FragColor = vec4(rgb, alpha);
  ${GLSL_TONE}
}
`;

export class Decals {
  constructor(tier, common, renderOrder, scorchLayer) {
    const L = tier.decalLong, T = tier.decalTrack, S = tier.decalShort, n = this.count = L + T + S;
    this.array = new Float32Array(n * STRIDE);
    for (let i = 0; i < n; i++) { this.array[i * STRIDE + 4] = -1e6; this.array[i * STRIDE + 5] = 1; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.rings = [new RingUpload(ib, STRIDE, 0, L), new RingUpload(ib, STRIDE, L + T, S), new RingUpload(ib, STRIDE, L, T)];   // marks, pulses, tracks
    ib.onUpload(() => { for (const q of this.rings) q.uploaded(); });

    const G = tier.decalGrid, nv = (G + 1) * (G + 1), pos = new Float32Array(nv * 3), idx = new Uint16Array(G * G * 6);
    for (let j = 0, k = 0; j <= G; j++) for (let i = 0; i <= G; i++, k += 3) { pos[k] = i / G * 2 - 1; pos[k + 1] = j / G * 2 - 1; }
    for (let j = 0, k = 0; j < G; j++) for (let i = 0; i < G; i++, k += 6) {
      const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1;
      idx[k] = a; idx[k + 1] = c; idx[k + 2] = b; idx[k + 3] = b; idx[k + 4] = c; idx[k + 5] = d;
    }
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const names = ['aD0', 'aD1', 'aD2', 'aD3'];
    for (let i = 0; i < 4; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;
    this.uRingC = new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common, uRingN: { value: new THREE.Vector3(L, T, S) }, uRingC: { value: this.uRingC } },
      defines: { NFL: tier.nfl, ...(scorchLayer >= 0 ? { FX_SCORCH: scorchLayer.toFixed(1) } : {}) },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending, depthWrite: false, depthTest: true,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; mesh.name = 'fx-decals';
    this.time = 0; this.seedState = 0.71;
  }

  // long: 0 transient pulses, 1 burn marks and craters, 2 track scars. Marks stay for the whole battle; when a ring is full
  // its oldest marks fade out ahead of the new ones
  spawn(type, long, x, z, r0, r1, delay, life, rot, r, g, b, strength, flatY, p1, p2) {
    const o = this.rings[long === 2 ? 2 : long ? 0 : 1].alloc() * STRIDE, A = this.array;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s;
    A[o] = x; A[o + 1] = z; A[o + 2] = r0; A[o + 3] = r1;
    A[o + 4] = this.time + delay; A[o + 5] = life; A[o + 6] = rot; A[o + 7] = type;
    A[o + 8] = r; A[o + 9] = g; A[o + 10] = b; A[o + 11] = strength;
    A[o + 12] = flatY; A[o + 13] = s; A[o + 14] = p1; A[o + 15] = p2;
  }

  flush() {
    this.ib.updateRanges.length = 0;     // see Particles.flush
    const a = this.rings[0].flush(), b = this.rings[1].flush(), c = this.rings[2].flush();
    if (a || b || c) this.ib.needsUpdate = true;
    this.uRingC.set(this.rings[0].cursor, this.rings[2].cursor, this.rings[1].cursor);
  }

  rebase(dt) {
    const A = this.array;
    for (let i = 4, n = A.length; i < n; i += STRIDE) A[i] = A[i] < -1e5 ? -1e6 : A[i] - dt;
    for (const q of this.rings) q.pending = q.size;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
