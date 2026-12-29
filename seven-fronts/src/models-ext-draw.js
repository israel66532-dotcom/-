// Instanced drawing for units: one InstancedMesh per (geometry, material). The view refills the instance lists every frame
// (only what is inside the camera frustum), so 150 units cost a few dozen draw calls whatever their number.
import * as THREE from 'three';

export class Batches {
  constructor(scene) { this.scene = scene; this.list = []; this.root = new THREE.Group(); this.root.name = 'unit-batches'; scene.add(this.root); }
  /** a batch for this geometry + material (the caller keeps the returned object) */
  make(geo, mat, cap = 8) { const b = { geo, mat, n: 0, cap: 0, mesh: null, idle: 0 }; this.alloc(b, cap); this.list.push(b); return b; }
  alloc(b, cap) {
    const old = b.mesh, m = new THREE.InstancedMesh(b.geo, b.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, b.n * 16)); m.instanceColor.array.set(old.instanceColor.array.subarray(0, b.n * 3)); this.root.remove(old); old.dispose(); }
    b.mesh = m; b.cap = cap; b.M = m.instanceMatrix.array; b.C = m.instanceColor.array; this.root.add(m);
  }
  drop(b) { const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); this.root.remove(b.mesh); b.mesh.dispose(); }
  begin() { for (const b of this.list) b.n = 0; }
  /** add one instance: world matrix (Matrix4) and colour multiplier (r, g, b in linear space) */
  push(b, matrix, r, g, bl) {
    if (b.n === b.cap) this.alloc(b, b.cap * 2);
    const e = matrix.elements, M = b.M, o = b.n * 16, c = b.n * 3;
    M[o] = e[0]; M[o + 1] = e[1]; M[o + 2] = e[2]; M[o + 3] = e[3]; M[o + 4] = e[4]; M[o + 5] = e[5]; M[o + 6] = e[6]; M[o + 7] = e[7];
    M[o + 8] = e[8]; M[o + 9] = e[9]; M[o + 10] = e[10]; M[o + 11] = e[11]; M[o + 12] = e[12]; M[o + 13] = e[13]; M[o + 14] = e[14]; M[o + 15] = e[15];
    b.C[c] = r; b.C[c + 1] = g; b.C[c + 2] = bl; b.n++;
  }
  end() {
    let calls = 0, tris = 0;
    for (const b of this.list) {
      const m = b.mesh; m.count = b.n; m.visible = b.n > 0; if (!b.n) continue;
      const a = m.instanceMatrix, c = m.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(0, b.n * 16); a.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, b.n * 3); c.needsUpdate = true;
      calls++; tris += b.n * (b.geo.index ? b.geo.index.count : b.geo.attributes.position.count) / 3;
    }
    this.calls = calls; this.tris = tris;
  }
  dispose() { for (const b of this.list) { this.root.remove(b.mesh); b.mesh.dispose(); } this.list.length = 0; this.scene.remove(this.root); }
}
