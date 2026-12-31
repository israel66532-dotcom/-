// Seven Fronts — combat FX: tumbling debris chunks.
// A small CPU-simulated pool (bounces need the terrain), drawn as one opaque instanced mesh that is
// lit by the sun, the sky and the transient flash lights, and glows while it is still hot.
import * as THREE from 'three';
import { GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

const STRIDE = 16;

const VERT = /* glsl */`
attribute vec4 iP;   // position, shrink
attribute vec4 iQ;   // orientation
attribute vec4 iS;   // scale, heat
attribute vec4 iC;   // colour
varying vec3 vN;
varying vec3 vCol;
varying vec3 vFl;
varying vec3 vFlDir;
varying float vHeat;
varying float vFog;
varying vec4 vBox;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  // iC.w 1: a crate or a tube, straight edges and an even frame, instead of a broken lump
  vec3 an = abs(normal), bn = an.x > an.y && an.x > an.z ? vec3(sign(normal.x), 0.0, 0.0) : an.y > an.z ? vec3(0.0, sign(normal.y), 0.0) : vec3(0.0, 0.0, sign(normal.z));
  vec3 lp = mix(position, sign(position) * 0.5, iC.w), ln = mix(normal, bn, iC.w);
  vBox = vec4(abs(lp) * 2.0, iC.w);
  vec3 P = iP.xyz + qrot(iQ, lp * iS.xyz * iP.w);
  vN = normalize(qrot(iQ, ln / iS.xyz));
  vCol = iC.rgb; vHeat = iS.w;
  flashLight(iP.xyz, vFl, vFlDir);
  vec4 mv = viewMatrix * vec4(P, 1.0);
  vFog = fogFactor(-mv.z);
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = /* glsl */`
varying vec3 vN;
varying vec3 vCol;
varying vec3 vFl;
varying vec3 vFlDir;
varying float vHeat;
varying float vFog;
varying vec4 vBox;
void main() {
  vec3 N = normalize(vN);
  vec3 amb = mix(uAmbGnd, uAmbSky, N.y * 0.5 + 0.5);
  vec3 light = amb + uSunCol * max(dot(N, uSunDir), 0.0) + vFl * max(0.25 + 0.75 * dot(N, normalize(vFlDir)), 0.0);
  // the middle one of the three is how near the point lies to the edge of its face
  float mid = max(min(vBox.x, vBox.y), min(max(vBox.x, vBox.y), vBox.z));
  vec3 col = vCol * (1.0 - 0.55 * vBox.w * smoothstep(0.7, 0.78, mid)) * light + fireRamp(vHeat * (0.75 + 0.25 * (1.0 - N.y))) * 0.8 * uGain;
  col = mix(col, uFogCol, vFog);
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_TONE}
}
`;

// irregular 12-triangle chunk, flat shaded
function chunkGeometry(rnd) {
  const c = [];
  for (let i = 0; i < 8; i++) c.push([((i & 1) ? 0.5 : -0.5) * (0.7 + 0.5 * rnd()), ((i & 2) ? 0.5 : -0.5) * (0.7 + 0.5 * rnd()), ((i & 4) ? 0.5 : -0.5) * (0.7 + 0.5 * rnd())]);
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const pos = [], nor = [];
  const tri = (a, b, d) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    pos.push(...a, ...b, ...d); nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };
  for (const q of quads) { tri(c[q[0]], c[q[1]], c[q[2]]); tri(c[q[0]], c[q[2]], c[q[3]]); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor) };
}

export class Debris {
  constructor(tier, common, rnd, ground, waterY) {
    const M = this.max = tier.debris;
    this.rnd = rnd; this.ground = ground; this.waterY = waterY;
    this.array = new Float32Array(M * STRIDE);
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.range = { start: 0, count: 0 };
    const g = chunkGeometry(rnd);
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3));
    const names = ['iP', 'iQ', 'iS', 'iC'];
    for (let i = 0; i < 4; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common }, defines: { NFL: tier.nfl },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT, fragmentShader: GLSL_COMMON + FRAG,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'fx-debris';
    // simulation state
    this.count = 0;
    this.p = new Float32Array(M * 3); this.v = new Float32Array(M * 3); this.q = new Float32Array(M * 4);
    this.w = new Float32Array(M * 4);            // spin axis + rate
    this.s = new Float32Array(M * 3); this.c = new Float32Array(M * 3);
    this.age = new Float32Array(M); this.life = new Float32Array(M); this.heat = new Float32Array(M);
    this.state = new Uint8Array(M);              // bounce count, 255 = at rest
    this.box = new Uint8Array(M); this.trail = new Int32Array(M); this.trailT = new Float32Array(M);
    // hooks set by fx.js
    this.onBounce = null;     // (x, y, z, speed, size, wet)
    this.trailAdd = null;     // (trailId, x, y, z)
    this.trailEnd = null;     // (trailId)
  }

  // trailId: ribbon id or -1
  spawn(x, y, z, vx, vy, vz, sx, sy, sz, r, g, b, life, heat, trailId, trailTime, box = 0) {
    let i = this.count;
    if (i >= this.max) {
      // pool full: recycle the chunk closest to the end of its life
      let best = 0, bv = -1; for (let j = 0; j < this.max; j++) { const f = this.age[j] / this.life[j]; if (f > bv) { bv = f; best = j; } }
      i = best; if (this.trail[i] >= 0 && this.trailEnd) this.trailEnd(this.trail[i]);
    } else this.count = i + 1;
    const rnd = this.rnd, i3 = i * 3, i4 = i * 4;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    let qx = rnd() - 0.5, qy = rnd() - 0.5, qz = rnd() - 0.5, qw = rnd() - 0.5, l = 1 / (Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1);
    this.q[i4] = qx * l; this.q[i4 + 1] = qy * l; this.q[i4 + 2] = qz * l; this.q[i4 + 3] = qw * l;
    let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5; l = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
    this.w[i4] = ax * l; this.w[i4 + 1] = ay * l; this.w[i4 + 2] = az * l; this.w[i4 + 3] = 4 + rnd() * 14;
    this.s[i3] = sx; this.s[i3 + 1] = sy; this.s[i3 + 2] = sz;
    this.c[i3] = r; this.c[i3 + 1] = g; this.c[i3 + 2] = b;
    this.age[i] = 0; this.life[i] = life; this.heat[i] = heat; this.state[i] = 0;
    this.box[i] = box; this.trail[i] = trailId; this.trailT[i] = trailTime;
  }

  update(dt) {
    const n0 = this.count;
    if (n0 === 0) { this.geo.instanceCount = 0; return; }      // (the mesh stays in the scene when empty: its shader is built before the battle, not at the first blast)
    const p = this.p, v = this.v, q = this.q, w = this.w, s = this.s, c = this.c, A = this.array, ground = this.ground, waterY = this.waterY;
    const G = 17, dragK = Math.exp(-0.22 * dt);
    let n = n0;
    for (let i = 0; i < n; i++) {
      let age = this.age[i] + dt;
      if (age >= this.life[i]) {
        // remove: move the last chunk into this slot
        if (this.trail[i] >= 0 && this.trailEnd) this.trailEnd(this.trail[i]);
        n--;
        if (i < n) {
          const a3 = i * 3, b3 = n * 3, a4 = i * 4, b4 = n * 4;
          p[a3] = p[b3]; p[a3 + 1] = p[b3 + 1]; p[a3 + 2] = p[b3 + 2]; v[a3] = v[b3]; v[a3 + 1] = v[b3 + 1]; v[a3 + 2] = v[b3 + 2];
          s[a3] = s[b3]; s[a3 + 1] = s[b3 + 1]; s[a3 + 2] = s[b3 + 2]; c[a3] = c[b3]; c[a3 + 1] = c[b3 + 1]; c[a3 + 2] = c[b3 + 2];
          q[a4] = q[b4]; q[a4 + 1] = q[b4 + 1]; q[a4 + 2] = q[b4 + 2]; q[a4 + 3] = q[b4 + 3]; w[a4] = w[b4]; w[a4 + 1] = w[b4 + 1]; w[a4 + 2] = w[b4 + 2]; w[a4 + 3] = w[b4 + 3];
          this.age[i] = this.age[n]; this.life[i] = this.life[n]; this.heat[i] = this.heat[n]; this.state[i] = this.state[n]; this.box[i] = this.box[n]; this.trail[i] = this.trail[n]; this.trailT[i] = this.trailT[n];
          i--;
        }
        continue;
      }
      this.age[i] = age;
      const i3 = i * 3, i4 = i * 4;
      if (this.state[i] !== 255) {
        v[i3 + 1] -= G * dt; v[i3] *= dragK; v[i3 + 1] *= dragK; v[i3 + 2] *= dragK;
        let x = p[i3] + v[i3] * dt, y = p[i3 + 1] + v[i3 + 1] * dt, z = p[i3 + 2] + v[i3 + 2] * dt;
        const half = 0.3 * (s[i3] < s[i3 + 1] ? s[i3] : s[i3 + 1]);
        const gh = ground(x, z);
        if (gh < waterY && y - half < waterY) {
          if (this.onBounce) this.onBounce(x, waterY, z, -v[i3 + 1], s[i3], true);
          this.life[i] = age + 0.05; this.state[i] = 255; y = waterY - 0.2;
        } else if (y - half < gh) {
          y = gh + half;
          // reflect about the terrain normal
          let nx = ground(x - 0.6, z) - ground(x + 0.6, z), nz = ground(x, z - 0.6) - ground(x, z + 0.6), ny = 1.2;
          const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= nl; ny *= nl; nz *= nl;
          const vn = v[i3] * nx + v[i3 + 1] * ny + v[i3 + 2] * nz;
          if (vn < 0) {
            const rest = 0.34, b = this.state[i] + 1;
            v[i3] = (v[i3] - (1 + rest) * vn * nx) * 0.66; v[i3 + 1] = v[i3 + 1] - (1 + rest) * vn * ny; v[i3 + 2] = (v[i3 + 2] - (1 + rest) * vn * nz) * 0.66;
            w[i4 + 3] *= 0.55;
            if (b === 1 && this.onBounce) this.onBounce(x, gh, z, -vn, s[i3], false);
            if (-vn < 2.2 || b >= 4) { this.state[i] = 255; v[i3] = v[i3 + 1] = v[i3 + 2] = 0; w[i4 + 3] = 0; }
            else this.state[i] = b;
          }
        }
        p[i3] = x; p[i3 + 1] = y; p[i3 + 2] = z;
        const ang = w[i4 + 3] * dt * 0.5;
        if (ang !== 0) {
          const sn = Math.sin(ang), cs = Math.cos(ang), ax = w[i4] * sn, ay = w[i4 + 1] * sn, az = w[i4 + 2] * sn;
          const qx = q[i4], qy = q[i4 + 1], qz = q[i4 + 2], qw = q[i4 + 3];
          let rx = cs * qx + ax * qw + ay * qz - az * qy, ry = cs * qy + ay * qw + az * qx - ax * qz, rz = cs * qz + az * qw + ax * qy - ay * qx, rw = cs * qw - ax * qx - ay * qy - az * qz;
          const l = 1 / Math.sqrt(rx * rx + ry * ry + rz * rz + rw * rw);
          q[i4] = rx * l; q[i4 + 1] = ry * l; q[i4 + 2] = rz * l; q[i4 + 3] = rw * l;
        }
        const tr = this.trail[i];
        if (tr >= 0) {
          if (age > this.trailT[i] || this.state[i] !== 0) { if (this.trailEnd) this.trailEnd(tr); this.trail[i] = -1; }
          else if (this.trailAdd) this.trailAdd(tr, x, y, z);
        }
      }
      const left = this.life[i] - age, o = i * STRIDE;
      A[o] = p[i3]; A[o + 1] = p[i3 + 1]; A[o + 2] = p[i3 + 2]; A[o + 3] = left < 0.7 ? left / 0.7 : 1;
      A[o + 4] = q[i4]; A[o + 5] = q[i4 + 1]; A[o + 6] = q[i4 + 2]; A[o + 7] = q[i4 + 3];
      A[o + 8] = s[i3]; A[o + 9] = s[i3 + 1]; A[o + 10] = s[i3 + 2]; A[o + 11] = this.heat[i] * Math.exp(-age * 1.1);
      A[o + 12] = c[i3]; A[o + 13] = c[i3 + 1]; A[o + 14] = c[i3 + 2]; A[o + 15] = this.box[i];
    }
    this.count = n;
    this.geo.instanceCount = n;
    if (n > 0) { this.range.start = 0; this.range.count = n * STRIDE; this.ib.updateRanges.length = 0; this.ib.updateRanges.push(this.range); this.ib.needsUpdate = true; }
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
