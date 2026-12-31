// Lights of ships and gas platforms at night: red to port, green to starboard, white at the mast and stern, warm lamps on deck. One draw call.
import * as THREE from 'three';
import { hullOf } from './ships.js';
const N = 320;
export class SeaLights {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    const S = 32, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = Math.hypot(x - 15.5, y - 15.5) / 15.5, v = Math.max(0, 1 - r), a = Math.min(1, v * v * .55 + (r < .22 ? 1 : 0)) * 255, i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = a; d[i + 3] = 255; }
    const t = this.t = new THREE.DataTexture(d, S, S); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.m = new THREE.PointsMaterial({ size: 3, map: t, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.visible = false; this.scene = scene; scene.add(this.o);
  }
  update(sim, k, seen, time) {
    this.o.visible = k > .02; if (!this.o.visible) return; let n = 0; const { p, c } = this;
    const put = (e, f, w, y, r, g, b) => { if (n >= N) return; const S = Math.sin(e.h), C = Math.cos(e.h), i = n++ * 3; p[i] = e.x + S * f + C * w; p[i + 1] = e.y + y; p[i + 2] = e.z + C * f - S * w; c[i] = r * k; c[i + 1] = g * k; c[i + 2] = b * k; };
    for (const e of sim.ents) {
      if (e.dead || e.team || !(e.kind === 'ship' || e.isB && e.def.sea) || !seen(e)) continue;
      if (e.isB) { const R = e.def.s[0] / 2 + .4; if (e.hp > e.mhp * .3) for (let i = 0; i < 8; i++) { const a = i * .785, k = R / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); put(e, Math.cos(a) * k, Math.sin(a) * k, i % 2 ? 9.6 : 7.4, 1.6, 1.1, .55); } if (time % 1.6 < .8) put(e, 0, 0, 17, 2.4, .2, .12); continue; }
      const [F, A, B] = hullOf(e), big = F - A > 15, H = e.def.trade ? (F - A) * .17 : big ? 3 : 1.7, war = !e.def.trade && big && sim.sea?.now ? .6 : 1; put(e, F * .35, B, H * .8, 2.2 * war, .1, .08); put(e, F * .35, -B, H * .8, .08, 1.9 * war, .5);
      if (war < 1) continue;      // a warship in action shows only its side lamps
      put(e, A * .94, 0, H * .7, 1.5, 1.45, 1.3); put(e, F * .2, 0, H * 1.6, 1.8, 1.75, 1.6); if (big) put(e, A * .35, 0, H * 1.95, 1.8, 1.75, 1.6);
      if (e.def.trade && F > 6) { const n = e.k === 'tferry' || e.k === 'tcontainer' ? 4 : 2; for (let i = 0; i < n * 2; i++) put(e, A * .8 + (i >> 1) * (n > 2 ? (F - A) * .22 : 2), (i % 2 ? 1 : -1) * B * .85, H * 1.1, 1.5, 1.1, .6); }
    }
    this.g.setDrawRange(0, n); this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.o); this.g.dispose(); this.m.dispose(); this.t.dispose(); }
}
