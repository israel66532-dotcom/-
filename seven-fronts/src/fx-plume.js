// Columns of water: one picture-less plane per jet, turned to the eye around its own axis. The shader draws the water itself: many thin jets of different
// height that shoot up, hang for a moment, tear into drops and fall back. One plane costs less to fill than the dozen soft puffs it replaces.
import * as THREE from 'three';
import { GLSL_COMMON, GLSL_VERT, GLSL_TONE, RingUpload } from './fx-core.js';
const STRIDE = 12;
const VERT = /* glsl */`
attribute vec4 aP, aD, aS;             // foot + birth ; axis + life ; half width, height, seed, density
varying vec2 vU; varying vec3 vL; flat varying vec4 vK; varying float vF; varying float vY; flat varying float vA;
void main() {
  float age = uTime - aP.w, t = age / aD.w;
  if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 up = normalize(aD.xyz), eye = normalize(cameraPosition - aP.xyz), side = cross(up, eye); float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  float v = position.y * 0.5 + 0.5, w = aS.x * (0.75 + 0.5 * t);
  vec3 P = aP.xyz + side * (position.x * w) + up * (v * aS.y) + uWind * (age * age * 0.12 * v);
  vec4 mv = viewMatrix * vec4(P, 1.0); mv.xyz *= 1.0 - 0.35 * aS.x / max(length(mv.xyz), 1.0); gl_Position = projectionMatrix * mv;
  vec3 fl, fd; flashLight(aP.xyz + up * aS.y * 0.4, fl, fd);
  vL = mix(uAmbGnd, uAmbSky, 0.75) * 1.05 + uSunCol * (0.3 + 0.32 * max(uSunDir.y, 0.0)) + fl * 0.8;
  vA = aS.y / max(aS.x, 0.01); vU = vec2(position.x, v); vK = vec4(t, age, aS.z, aS.w); vF = fogFactor(-mv.z); vY = P.y - uWaterY;
}
`;
const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
varying vec2 vU; varying vec3 vL; flat varying vec4 vK; varying float vF; varying float vY; flat varying float vA;
void main() {
  float t = vK.x, sd = vK.z, v = vU.y, open = 0.34 + 0.66 * pow(v, 0.6) * smoothstep(0.0, 0.25, t + 0.1), s = vU.x / open;
  if (abs(s) > 1.0 || vY < 0.0) discard;
  // height of the water: up fast, a moment of rest, down
  float top = t < 0.34 ? 1.0 - pow(1.0 - t / 0.34, 2.4) : 1.0 - 0.62 * pow((t - 0.34) / 0.66, 1.8);
  vec2 p = vec2(vU.x, v * vA + (top - 1.0) * vA * 0.8);                                        // in half widths, so that the grain is round; it travels with the water
  vec4 n1 = texture(uNoise, vec3(p * vec2(0.42, 0.24) + sd * 7.0, sd * 3.1 + t * 0.12)), n2 = texture(uNoise, vec3(p * vec2(1.1, 0.7) + sd * 3.0, sd * 5.0 + t * 0.2)), n3 = texture(uNoise, vec3(p * vec2(3.3, 1.9) + sd, sd * 2.0));
  float sw = s + (n1.g - 0.5) * 0.9 + (n2.g - 0.5) * 0.35;                                     // jets are not straight
  float jets = texture(uNoise, vec3(sw * 0.62 + sd * 5.0, sd * 1.7, 0.4 + v * 0.05)).a, h = top * mix(0.4, 1.02, clamp(jets * 1.7 - 0.35, 0.0, 1.0)) * (1.0 - 0.4 * sw * sw);
  float body = smoothstep(h, h * 0.55, v + (n2.r - 0.5) * 0.2) * (1.0 - smoothstep(0.45, 1.0, abs(sw)));
  // the billows eat into it from the rim, the more the longer it hangs; what is left are flakes and drops
  float tear = 0.24 + 0.6 * t + 0.3 * smoothstep(0.3, 1.0, v / max(h, 0.05));
  float d = smoothstep(0.0, 0.34, body * 1.25 - (1.0 - (n1.r * 0.42 + n2.r * 0.33 + n3.r * 0.25)) * 1.25 * tear - 0.12);
  float al = clamp(d, 0.0, 1.0) * vK.w * (1.0 - smoothstep(0.6, 1.0, t)) * smoothstep(0.0, 0.05, t) * smoothstep(0.0, 0.05, v + 0.03);
  if (al < 0.004) discard;
  // light: the billows catch it from above and from the side of the sun, the folds and the foot lie in the blue shade of the water
  vec2 g = (n1.gb - 0.5) * 1.1 + (n2.gb - 0.5) * 0.9 + (n3.gb - 0.5) * 0.5;
  float side = dot(uSunDir, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), sh = 0.6 + 0.34 * (n1.r * 0.4 + n2.r * 0.6) - g.y * 0.55 - (g.x * 0.6 - s * 0.16) * side * 1.2 - 0.14 * (1.0 - smoothstep(0.0, 0.45, v));
  sh = clamp(sh, 0.3, 1.12);
  vec3 c = mix(vec3(0.62, 0.8, 0.94), vec3(0.93, 0.98, 1.0), smoothstep(0.45, 0.95, sh)) * vL * sh;
  gl_FragColor = vec4(mix(c, uFogCol, vF) * al, al);
  ${GLSL_TONE}
}
`;
export class Plumes {
  constructor(tier, common, order) {
    const n = this.count = tier.nfl > 4 ? 96 : 56, A = this.array = new Float32Array(n * STRIDE); for (let i = 0; i < n; i++) { A[i * STRIDE + 3] = -1e6; A[i * STRIDE + 7] = 1; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(A, STRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage); this.ring = new RingUpload(ib, STRIDE, 0, n); ib.onUpload(() => this.ring.uploaded());
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); ['aP', 'aD', 'aS'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...common }, defines: { NFL: tier.nfl }, vertexShader: GLSL_COMMON + GLSL_VERT + VERT, fragmentShader: GLSL_COMMON + FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide });
    this.time = 0; this.last = -9;
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; m.name = 'fx-plumes';
  }
  /** A jet from (x, y, z) along (dx, dy, dz): w half its width, h its height, a its density. */
  spawn(x, y, z, dx, dy, dz, delay, life, w, h, seed, a) {
    const o = this.ring.alloc() * STRIDE; this.array.set([x, y, z, this.time + delay, dx, dy, dz, life, w, h, seed, a], o); this.last = Math.max(this.last, this.time + delay + life);
  }
  flush() { this.mesh.visible = this.time < this.last; this.ib.updateRanges.length = 0; if (this.ring.flush()) this.ib.needsUpdate = true; }
  rebase(d) { const A = this.array; for (let i = 3; i < A.length; i += STRIDE) A[i] = A[i] < -1e5 ? -1e6 : A[i] - d; this.last -= d; this.ring.pending = this.ring.size; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
