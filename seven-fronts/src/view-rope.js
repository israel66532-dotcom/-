// The transport helicopter (src/transport.js) as it is seen: attitude, rotor and wind like every helicopter (src/heli.js), and its two ropes.
import * as THREE from 'three';
import { lean } from './heli.js';

const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DOOR = [.98, 1.18, .84];      // upper edge of the open doors, in the model

export class RopeLift {
  constructor(scene) { this.scene = scene; const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); g.translate(0, .5, 0); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x4a4636 }), 24); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; this.mesh.visible = false; scene.add(this.mesh); this.n = 0; }
  bar(a, b, r) { if (this.n >= 24) return; D.subVectors(b, a); const l = D.length(); if (l < .02) return; Q.setFromUnitVectors(UP, D.multiplyScalar(1 / l)); this.mesh.setMatrixAt(this.n++, M.compose(a, Q, S.set(r, l, r))); }
  /** one picture of every transport of the simulation; night: its lamps are lit too */
  update(view, dt, night) {
    this.n = 0;
    for (const f of view.sim.flys) {
      if (!f.rope || f.dead || f.t < 0) continue; const rm = view.rmodel(f.model, f.pal); let o = f.mesh;
      if (!o) { const h = view.spawn(rm); o = f.mesh = { g: new THREE.Group(), rm, body: h, n: h.n, lod: 0 }; o.g.add(h.g); o.g.rotation.order = 'YXZ'; lean(o, f, 0, view.time, true); }
      lean(o, f, dt, view.time); o.g.scale.setScalar(view.grow(o.g.position)); view.rot.spin(o, f, dt, 1); view.rot.seen(f, o); view.draw(o, rm.tint); if (night > .02 && view.inView(o.g.position, 8)) { o.g.updateMatrixWorld(true); view.hl.nav(o, view.time, f.id); }
      if (f.s > -.6 && !(f.fell > 1.2)) this.ropes(f, o, view, dt);
    }
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (this.n) { m.instanceMatrix.needsUpdate = true; }
  }
  ropes(f, o, view, dt) {
    o.g.updateMatrixWorld(true); f.out = (f.out || 0) + dt; const loose = f.gone || f.hang < .12; if (loose) f.fell = (f.fell || 0) + dt;
    for (const q of [1, -1]) {
      A.set(DOOR[0] * q, DOOR[1], DOOR[2]).applyMatrix4(o.g.matrixWorld); if (!f.at) f.at = {}; const w = view.world, F = f.at[q] ||= new THREE.Vector3();
      if (!loose) { const s = Math.sin(f.h), c = Math.cos(f.h), x = f.X + c * q * .95 + s * .84, z = f.Z - s * q * .95 + c * .84, g = w.heightAt(x, z) + .04; F.set(x, g, z); (f.top ||= {})[q] = A.clone(); }
      else { A.copy(f.top?.[q] || A); A.y = Math.max(F.y + .06, A.y - 11 * f.fell * f.fell); }
      // thrown out of the door it runs down in half a second; the wind of the rotor makes its lower half swing a little
      const k = clamp(f.out / .55, 0, 1), y = A.y + (F.y - A.y) * k, sw = Math.sin(view.time * 3.1 + q) * .13; let px = A.x, py = A.y, pz = A.z;
      const kx = k * k; for (let i = 1; i <= 4; i++) { const t = i / 4, b = Math.sin(t * Math.PI) * sw; B.set(A.x + (F.x - A.x) * t * kx + b, A.y + (y - A.y) * t, A.z + (F.z - A.z) * t * kx + b * .6); D.set(px, py, pz); const a = D.clone(); this.bar(a, B, .045); px = B.x; py = B.y; pz = B.z; }
      if (k === 1) for (let i = 0; i < 3; i++) { const a = i * 2.1 + q, r = .34; D.set(F.x + Math.cos(a) * r, F.y + .03, F.z + Math.sin(a) * r); B.set(F.x + Math.cos(a + 2) * r, F.y + .03, F.z + Math.sin(a + 2) * r); this.bar(D.clone(), B, .045); }   // the end lies in a loop
    }
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
