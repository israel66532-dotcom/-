// Seven Fronts — combat FX: directed-energy beams.
// A handful of instances rewritten every frame: the beam itself (needle core, coloured sheath, wide
// halo, energy rippling towards the target) and a scintillating flare where it burns into the target.
import * as THREE from 'three';
import { GLSL_COMMON, GLSL_TONE } from './fx-core.js';

const STRIDE = 16;

const VERT = /* glsl */`
attribute vec4 iA;   // start, power
attribute vec4 iB;   // end, seed
attribute vec4 iC;   // colour, half width
attribute vec4 iD;   // kind (0 beam, 1 flare), time on, -, -
varying vec3 vUv;    // across, along (world units), pixel size (world units)
flat varying vec4 vCol;
flat varying vec4 vS;    // length, seed, kind, time on
void main() {
  vec2 q = position.xy;
  float w = iC.w;
  vec3 P; float pxs;
  if (iD.x < 0.5) {
    vec3 ab = iB.xyz - iA.xyz; float len = length(ab); vec3 dir = ab / max(len, 1e-4);
    vec3 C = iA.xyz + ab * (q.y * 0.5 + 0.5);
    vec3 toCam = cameraPosition - C; float dist = length(toCam);
    vec3 side = cross(dir, toCam / dist); float sl = length(side);
    side = sl > 1e-3 ? side / sl : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    pxs = dist / uPx;
    w = max(w, pxs * 3.0);
    P = C + side * (q.x * w);
    vUv = vec3(q.x * w, (q.y * 0.5 + 0.5) * len, pxs);
    vS = vec4(len, iB.w, 0.0, iD.y);
  } else {
    vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    P = iA.xyz + (cr * q.x + cu * q.y) * w;
    pxs = length(cameraPosition - iA.xyz) / uPx;
    vUv = vec3(q, pxs / w);
    vS = vec4(w, iB.w, 1.0, iD.y);
  }
  vec4 mv = viewMatrix * vec4(P, 1.0);
  // the flare sits on the target's surface: pull it towards the eye so it is not swallowed by the hull
  if (iD.x > 0.5) mv.xyz *= 1.0 - min(1.2, w) / max(length(mv.xyz), 2.0);
  gl_Position = projectionMatrix * mv;
  vCol = vec4(iC.rgb, iA.w * (1.0 - fogFactor(-mv.z)));
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
varying vec3 vUv;
flat varying vec4 vCol;
flat varying vec4 vS;
void main() {
  vec3 rgb;
  float power = vCol.a, seed = vS.y;
  if (vS.z < 0.5) {
    float x = vUv.x, y = vUv.y, len = vS.x, px = vUv.z;
    // travelling energy: two noise bands racing down the beam at different speeds
    float n1 = texture(uNoise, vec3(y * 0.06 - uTime * 2.6, x * 0.3, seed * 5.0 + uTime * 0.21)).a;
    float n2 = texture(uNoise, vec3(y * 0.33 - uTime * 7.5, x * 0.9 + 0.3, seed * 9.0 + uTime * 0.6)).r;
    float flick = 0.9 + 0.1 * sin(uTime * 211.0 + seed * 40.0) * sin(uTime * 77.0 + seed * 11.0);
    float sc = max(0.035, px * 0.75);                        // needle core, never thinner than ~1.5 px
    float core = exp(-x * x / (sc * sc)) * (0.035 / sc);
    float si = max(0.06, px * 1.3);
    float inner = exp(-x * x / (si * si)) * (0.95 + 0.1 * n2);
    float halo = exp(-abs(x) * 9.0) * (0.42 + 0.16 * n1);
    float edge = 1.0 - smoothstep(0.75, 1.0, abs(x) / max(0.55, px * 3.0));
    float ends = smoothstep(0.0, 0.5, y) * smoothstep(0.0, 0.35, len - y);
    // white needle, saturated sheath, faint breathing halo.  The sheath stays near 1.0 and uses a deepened tint:
    // anything brighter is bleached to white by the tone mapper and the beam would lose its colour
    vec3 tint = vCol.rgb * sqrt(vCol.rgb); tint /= max(max(tint.r, tint.g), max(tint.b, 1e-3));
    vec3 hot = mix(tint, vec3(1.0), 0.8);
    // (the real beam cannot be seen at all: here it is a thin, calm, pale line, so that the eye goes to the target that burns)
    rgb = hot * (core * 3.6) + mix(tint, vec3(1.0), 0.25) * (inner * 1.0) + tint * (halo * 0.26);
    rgb *= power * flick * edge * (0.25 + 0.75 * ends);
  } else {
    vec2 u = vUv.xy; float r2 = dot(u, u);
    if (r2 >= 1.0) discard;
    float r = sqrt(r2), ton = vS.w;
    float a = atan(u.y, u.x);
    // scintillation: angular noise sampled on a ring that keeps moving
    float sc1 = texture(uNoise, vec3(a * 0.159155 * 2.0, uTime * 1.7 + seed, r * 0.3 - uTime * 0.9)).a;
    float sc2 = texture(uNoise, vec3(a * 0.159155 * 5.0 + 0.3, uTime * 3.1 + seed * 2.0, r * 0.8 - uTime * 2.0)).r;
    float rays = pow(sc1, 3.0) * 2.4 + pow(sc2, 4.0) * 1.6;
    float f = 1.0 - r2;
    float core = exp(-r2 * 55.0);
    float glow = f * f * exp(-r2 * 7.0);
    float spikes = rays * exp(-r * 4.2) * f;
    // rotating four-point star
    float cs = cos(uTime * 1.3 + seed * 6.0), sn = sin(uTime * 1.3 + seed * 6.0);
    vec2 v = abs(vec2(cs * u.x - sn * u.y, sn * u.x + cs * u.y));
    float star = (exp(-v.y * 38.0) * pow(max(0.0, 1.0 - v.x), 3.0) + exp(-v.x * 38.0) * pow(max(0.0, 1.0 - v.y), 3.0)) * f;
    float flick = 0.8 + 0.2 * sin(uTime * 143.0 + seed * 20.0) * sin(uTime * 61.0 + seed * 7.0);
    vec3 hot = vec3(1.0, 0.97, 0.92);
    vec3 molten = mix(vec3(1.0, 0.5, 0.14), vec3(1.0, 0.78, 0.42), smoothstep(0.0, 0.6, ton));   // the target starts to glow
    rgb = hot * (core * 12.0 + star * 3.4) + mix(vCol.rgb, hot, 0.15) * (glow * 0.75 + spikes * 2.3) + molten * (glow * 0.95 * smoothstep(0.05, 0.5, ton));
    rgb *= power * flick;
  }
  rgb *= uGain;
  if (rgb.r + rgb.g + rgb.b < 0.002) discard;
  rgb = fxEmit(rgb);
  gl_FragColor = vec4(rgb, 0.0);
  ${GLSL_TONE}
}
`;

export class Beams {
  constructor(tier, common, renderOrder, maxBeams) {
    const n = this.max = maxBeams * 3;
    this.array = new Float32Array(n * STRIDE);
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.range = { start: 0, count: 0 };
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const names = ['iA', 'iB', 'iC', 'iD'];
    for (let i = 0; i < 4; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common }, defines: { NFL: tier.nfl },
      vertexShader: GLSL_COMMON + VERT, fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; mesh.name = 'fx-beams';
    this.used = 0;
  }
  begin() { this.used = 0; }
  put(kind, ax, ay, az, bx, by, bz, power, seed, r, g, b, width, timeOn) {
    if (this.used >= this.max) return;
    const o = this.used++ * STRIDE, A = this.array;
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = power;
    A[o + 4] = bx; A[o + 5] = by; A[o + 6] = bz; A[o + 7] = seed;
    A[o + 8] = r; A[o + 9] = g; A[o + 10] = b; A[o + 11] = width;
    A[o + 12] = kind; A[o + 13] = timeOn; A[o + 14] = 0; A[o + 15] = 0;
  }
  flush() {
    const n = this.used;
    this.geo.instanceCount = n;
    if (n > 0) { this.range.start = 0; this.range.count = n * STRIDE; this.ib.updateRanges.length = 0; this.ib.updateRanges.push(this.range); this.ib.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
