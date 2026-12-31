// Seven Fronts — combat FX: additive streaks.
// Sparks, embers, shell fragments and tracers are all the same primitive: a capsule stretched
// between where the particle is now and where it was a moment ago, both evaluated in closed form
// in the vertex shader (drag + gravity), so streak length follows the real motion along curved
// paths. A small "immediate" block at the start of the buffer is rewritten every frame for things
// that track moving objects (engine glows, laser end points).
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

const STRIDE = 20;
export const S_SPARK = 0, S_TRACER = 1, S_DOT = 2, S_FRAG = 3, S_FLAME = 4;

const VERT = /* glsl */`
attribute vec4 aP;   // spawn position, birth
attribute vec4 aV;   // velocity, life
attribute vec4 aQ;   // drag, gravity, half width, streak time
attribute vec4 aC;   // colour (linear, HDR), kind
attribute vec4 aX;   // travel limit (tracers), seed, temperature, intensity
uniform float uRingS; uniform float uRingN; uniform float uRingC;
varying vec2 vUv;
flat varying vec4 vCol;
flat varying vec4 vS;    // length / width, life fraction, seed, temperature

void main() {
  float age = uTime - aP.w;
  float t = age / aV.w;
  if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float kind = aC.w;
  float k = max(aQ.x, 0.002);
  float a1 = age, a0 = max(age - aQ.w, 0.0);
  vec3 head, tail;
  float gfade = 1.0;
  if (aX.x > 0.0) {
    // straight shot with a travel limit: the streak grows out of the muzzle and shrinks into the hit
    float sp = length(aV.xyz); vec3 dir = aV.xyz / max(sp, 1e-4);
    head = aP.xyz + dir * min(sp * a1, aX.x);
    tail = aP.xyz + dir * clamp(sp * (age - aQ.w), 0.0, aX.x);
  } else {
    vec3 vt = vec3(0.0, aQ.y / k, 0.0);
    vec3 v0 = aV.xyz - vt;
    head = aP.xyz + v0 * ((1.0 - exp(-k * a1)) / k) + vt * a1;
    tail = aP.xyz + v0 * ((1.0 - exp(-k * a0)) / k) + vt * a0;
    if (kind < 0.5 || kind > 2.5) {
      float gh = max(groundH(head.xz), uWaterY);
      gfade = smoothstep(-0.3, 0.06, head.y - gh);
    }
  }
  float id = float(gl_InstanceID);
  float press = id < uRingS ? 1.0 : clamp(mod(id - uRingS - uRingC + uRingN, uRingN) / (uRingN * 0.06), 0.0, 1.0);

  vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 axis = head - tail; float len = length(axis);
  vec3 dirn = len > 1e-4 ? axis / len : cu;
  vec3 toCam = cameraPosition - head; float dist = length(toCam); toCam /= dist;
  vec3 side = cross(dirn, toCam); float sl = length(side);
  side = sl > 1e-3 ? side / sl : cr;

  // keep thin streaks at least ~a pixel wide and pay for it with brightness: no shimmering
  float w = aQ.z;
  float pxw = w * uPx / dist;
  float minPx = kind > 0.5 && kind < 1.5 ? 1.7 : 0.85;                              // a round in flight is a clear line from every height
  float inten = aX.w;
  if (pxw < minPx) { inten *= max(pxw / minPx, kind > 0.5 && kind < 1.5 ? 0.6 : 0.06); w = minPx * dist / uPx; }

  vec2 q = position.xy;
  float along = (q.y * 0.5 + 0.5) * len + q.y * w;
  vec3 P = tail + dirn * along + side * (q.x * w);
  vec4 mv = viewMatrix * vec4(P, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = vec2(q.x, along / w);
  float fog = fogFactor(-mv.z);
  vCol = vec4(aC.rgb * (inten * press * gfade * (1.0 - fog)), kind);
  vS = vec4(len / w, t, aX.y, aX.z);
}
`;

const FRAG = /* glsl */`
varying vec2 vUv;
flat varying vec4 vCol;
flat varying vec4 vS;
// sparks are a pixel wide: they need more than the screen-referred table gives a broad surface to read as glints
const float SPARK = 2.4;
void main() {
  float L = vS.x, t = vS.y, kind = vCol.w;
  float a = vUv.y;
  vec2 d = vec2(vUv.x, a - clamp(a, 0.0, L));
  float r2 = dot(d, d);
  if (r2 >= 1.0) discard;
  float f = 1.0 - r2;
  float core = f * f;
  float alongF = L > 0.05 ? clamp(a / L, 0.0, 1.0) : 1.0;
  vec3 rgb;
  if (kind < 0.5) {
    // ember: cools while it flies, tail dimmer and redder than the head
    float T = vS.w * pow(1.0 - t, 1.25) * (0.45 + 0.55 * alongF);
    rgb = vCol.rgb * fireRamp(T) * core * (0.25 + 0.75 * alongF * alongF) * SPARK;
  } else if (kind < 1.5) {
    // tracer: white-hot core wrapped in the tracer colour, long fading tail
    float tail = alongF * alongF * (0.3 + 0.7 * alongF);
    float hot = smoothstep(0.55, 1.0, alongF) * core;
    rgb = (vCol.rgb * core + vec3(1.0, 0.96, 0.9) * hot * hot * dot(vCol.rgb, vec3(0.33)) * 1.5) * tail;
  } else if (kind < 2.5) {
    // engine glow: a small hot point in a soft halo (a plain bright disc reads as a ball from the game camera)
    rgb = vCol.rgb * (exp(-r2 * 26.0) * f * 1.15 + core * f * 0.28);
  } else if (kind > 3.5) {
    float w = mix(0.04, 0.12, alongF), dh = length(vec2(vUv.x, a - L));
    float tongue = exp(-vUv.x * vUv.x / (w * w)) * smoothstep(0.0, 0.9, alongF) * smoothstep(L + 0.35, L - 0.1, a);
    rgb = mix(vec3(1.0, 0.36, 0.08), vCol.rgb, alongF * alongF) * tongue + mix(vCol.rgb, vec3(1.0, 0.5, 0.2), 0.7) * (exp(-dh * dh * 6.0) * f * 0.04);
  } else {
    // burning fragment: flickers, stays hot longer
    float fl = 0.7 + 0.3 * sin(t * 90.0 + vS.z * 40.0) * sin(t * 37.0 + vS.z * 17.0);
    float T = vS.w * pow(1.0 - t, 0.8) * (0.4 + 0.6 * alongF);
    rgb = vCol.rgb * fireRamp(T) * core * fl * (0.2 + 0.8 * alongF * alongF) * SPARK;
  }
  rgb *= uGain;
  if (rgb.r + rgb.g + rgb.b < 0.002) discard;
  if ((kind > 0.5 && kind < 2.5) || kind > 3.5) rgb = fxEmit(rgb);                  // tracers and engine glows carry a colour of their own
  gl_FragColor = vec4(rgb, 0.0);
  ${GLSL_TONE}
}
`;

export class Streaks {
  constructor(tier, common, renderOrder, immCount) {
    const imm = this.immCount = immCount, n = this.count = imm + tier.streak;
    this.array = new Float32Array(n * STRIDE);
    for (let i = 0; i < n; i++) { this.array[i * STRIDE + 3] = -1e6; this.array[i * STRIDE + 7] = 1; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.ring = new RingUpload(ib, STRIDE, imm, tier.streak);
    this.immUsed = 0; this.immPrev = 0; this.immDirty = 0;
    this.immRange = { start: 0, count: 0 };
    ib.onUpload(() => { this.ring.uploaded(); this.immDirty = 0; });

    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const names = ['aP', 'aV', 'aQ', 'aC', 'aX'];
    for (let i = 0; i < 5; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;
    this.uRingC = { value: 0 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common, uRingS: { value: imm }, uRingN: { value: tier.streak }, uRingC: this.uRingC },
      defines: { NFL: tier.nfl },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; mesh.name = 'fx-streaks';
    this.time = 0; this.seedState = 0.11;
  }

  spawn(kind, x, y, z, vx, vy, vz, delay, life, drag, grav, width, streakTime, r, g, b, intensity, temp, limit) {
    const o = this.ring.alloc() * STRIDE, A = this.array;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.time + delay;
    A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
    A[o + 8] = drag; A[o + 9] = grav; A[o + 10] = width; A[o + 11] = streakTime;
    A[o + 12] = r; A[o + 13] = g; A[o + 14] = b; A[o + 15] = kind;
    A[o + 16] = limit; A[o + 17] = s; A[o + 18] = temp; A[o + 19] = intensity;
  }

  // immediate glow dot, valid for this frame only
  dot(x, y, z, radius, r, g, b, intensity) {
    if (this.immUsed >= this.immCount) return;
    const o = this.immUsed++ * STRIDE, A = this.array;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.time - 0.001;
    A[o + 4] = 0; A[o + 5] = 0; A[o + 6] = 0; A[o + 7] = 1e3;
    A[o + 8] = 1; A[o + 9] = 0; A[o + 10] = radius; A[o + 11] = 0;
    A[o + 12] = r; A[o + 13] = g; A[o + 14] = b; A[o + 15] = S_DOT;
    A[o + 16] = 0; A[o + 17] = 0; A[o + 18] = 0; A[o + 19] = intensity;
  }

  // motor flame for this frame only: a short tapering tongue behind the head (unit direction dx, dy, dz) in a soft warm glow
  flame(x, y, z, dx, dy, dz, len, radius, r, g, b, intensity) {
    if (this.immUsed >= this.immCount) return;
    const o = this.immUsed++ * STRIDE, A = this.array, v = len * 20;
    A[o] = x - dx * len; A[o + 1] = y - dy * len; A[o + 2] = z - dz * len; A[o + 3] = this.time - 0.05;
    A[o + 4] = dx * v; A[o + 5] = dy * v; A[o + 6] = dz * v; A[o + 7] = 1e3;
    A[o + 8] = 1; A[o + 9] = 0; A[o + 10] = radius; A[o + 11] = 0.05;
    A[o + 12] = r; A[o + 13] = g; A[o + 14] = b; A[o + 15] = S_FLAME;
    A[o + 16] = len; A[o + 17] = 0; A[o + 18] = 0; A[o + 19] = intensity;
  }

  flush() {
    const A = this.array;
    this.ib.updateRanges.length = 0;     // see Particles.flush
    let any = this.ring.flush();
    const used = this.immUsed, top = used > this.immPrev ? used : this.immPrev;
    for (let i = used; i < this.immPrev; i++) { A[i * STRIDE + 3] = -1e6; A[i * STRIDE + 7] = 1; }   // retire last frame's leftovers
    // everything touched since the last upload that actually reached the GPU (several updates may pass between renders)
    if (top > this.immDirty) this.immDirty = top;
    if (this.immDirty > 0) { this.immRange.start = 0; this.immRange.count = this.immDirty * STRIDE; this.ib.updateRanges.push(this.immRange); any = true; }
    this.immPrev = used; this.immUsed = 0;
    if (any) this.ib.needsUpdate = true;
    this.uRingC.value = this.ring.cursor;
  }

  rebase(dt) {
    const A = this.array;
    for (let i = this.immCount * STRIDE + 3, n = A.length; i < n; i += STRIDE) A[i] = A[i] < -1e5 ? -1e6 : A[i] - dt;
    this.ring.pending = this.ring.size;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
