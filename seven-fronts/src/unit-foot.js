// The dark foot under everything that stands on the ground: a soft, dark edge all around the hull and under every man. The sun's shadow falls to one side
// only; on the lit side a tank met lit sand without a line and the eye had to look for it. One draw call for all.
import * as THREE from 'three';
const SOFT = .75;      // how far the edge fades out beyond the hull
export class Feet {
  constructor(scene, cap = 256) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      // aP: middle, strength; aX, aZ: half width and half length as directions on the ground (they carry tilt and size)
      vertexShader: `attribute vec4 aP; attribute vec4 aX; attribute vec3 aZ; varying vec2 vQ; varying vec2 vH; varying float vA; varying float vR;
        void main() { vec2 h = vec2(length(aX.xyz), length(aZ)); vec2 e = 1. + ${SOFT.toFixed(2)} * aX.w / h; vH = h; vQ = position.xz * h * e; vA = aP.w; vR = aX.w; gl_Position = projectionMatrix * viewMatrix * vec4(aP.xyz + aX.xyz * position.x * e.x + aZ * position.z * e.y, 1.); }`,
      // distance to a box with round corners, squared fall: dense at the hull, nothing at the end
      fragmentShader: `varying vec2 vQ; varying vec2 vH; varying float vA; varying float vR;
        void main() { float r = min(vH.x, vH.y) * .5; vec2 d = abs(vQ) - vH + r; float s = length(max(d, 0.)) - r, k = 1. - clamp(s / (${SOFT.toFixed(2)} * vR), 0., 1.); gl_FragColor = vec4(0.012, 0.010, 0.012, vA * k * k); }` });
    const o = this.mesh = new THREE.Mesh(g, this.mat); o.name = 'unit-feet'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 1; o.visible = false; this.scene = scene; scene.add(o); this.n = 0; this.size(cap);
  }
  size(cap) { const old = this.a; this.cap = cap; this.a = [4, 4, 3].map((k, i) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); b.setUsage(THREE.DynamicDrawUsage); if (old) b.array.set(old[i].array); this.geo.setAttribute(['aP', 'aX', 'aZ'][i], b); return b; }); if (old) this.geo.dispose(); }
  begin() { this.n = 0; }
  /** x, y, z: middle; X, Z: half axes on the ground; soft: width of the fading edge (1 vehicle, less for a man); a: strength */
  add(x, y, z, Xx, Xy, Xz, Zx, Zy, Zz, soft, a) {
    if (this.n === this.cap) this.size(this.cap * 2); const i = this.n++, [P, X, Z] = this.a; P.setXYZW(i, x, y, z, a); X.setXYZW(i, Xx, Xy, Xz, soft); Z.setXYZ(i, Zx, Zy, Zz);
  }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; } }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
