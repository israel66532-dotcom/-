// After a hit on a home or a civil site: crews with lights and tape first, then a scaffold while it is being repaired. Also the pallets
// that a transport has unloaded. Only a picture, drawn through the instanced batches of the view: a handful of draw calls, and none while
// nothing has happened. Vehicles stand at the kerb, nobody drives through the streets, nobody who was hurt is shown.
import * as THREE from 'three';
const C3 = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// one geometry out of coloured boxes: [x, y (bottom), z, width, height, depth, colour, surface (0 paint, 1 metal, 2 concrete, 3 glass, 5 cloth), glow, turn about y, tilt about x]
function boxes(L) {
  const pos = [], nor = [], col = [], sur = [], glo = [];
  for (const [x, y, z, w, h, d, c, s = 0, gl = 0, ry = 0, rx = 0] of L) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, h / 2, 0); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); C3.setHex(c);
    const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(C3.r, C3.g, C3.b); sur.push(s); glo.push(gl); } g.dispose();
  }
  const o = new THREE.BufferGeometry(), a = (n, v, k) => o.setAttribute(n, new THREE.BufferAttribute(new Float32Array(v), k)); a('position', pos, 3); a('normal', nor, 3); a('color', col, 3); a('surf', sur, 1); a('glow', glo, 1); o.computeBoundingSphere(); o.computeBoundingBox(); return o;
}
const wheels = (X, Z) => X.flatMap(z => [-1, 1].map(s => [s * Z, 0, z, .3, .72, .72, 0x17171a, 4]));
const man = (x, z, vest, hat, a = 0) => [[x, 0, z, .3, .72, .24, 0x2c3140, 5, 0, a], [x, .7, z, .44, .56, .28, vest, 5, 0, a], [x, .9, z, .47, .08, .31, 0xe8ecec, 5, .15, a], [x, 1.28, z, .22, .2, .22, 0xa87a58, 5, 0, a], [x, 1.45, z, .3, .15, .32, hat, 0, 0, a]];
const GEO = {
  engine: () => boxes([[0, .45, 0, 1.75, .35, 5.2, 0x20242a], [0, .75, 1.75, 1.72, 1.35, 1.5, 0xb3161b], [0, 1.25, 2.42, 1.5, .6, .2, 0x1b2630, 3], [0, .75, -.85, 1.75, 1.45, 3.5, 0xb3161b], [0, 1.0, -.85, 1.8, .2, 3.52, 0xe9e6dc], [0, 1.25, -.85, 1.79, .55, 2.6, 0x8f9499, 1], [0, 2.3, -.7, .75, .12, 4.4, 0xb9bdc0, 1], [-.3, 2.42, -.7, .08, .12, 4.4, 0xd8dcde, 1], [.3, 2.42, -.7, .08, .12, 4.4, 0xd8dcde, 1], ...wheels([1.7, -1.6], .78)]),
  ambulance: () => boxes([[0, .4, 0, 1.5, .3, 3.9, 0x2a2d30], [0, .6, -.45, 1.55, 1.45, 2.8, 0xeeece6], [0, .6, 1.4, 1.5, .8, 1.0, 0xeeece6], [0, 1.2, 1.12, 1.35, .6, .5, 0x1b2630, 3], [0, 1.05, -.45, 1.58, .2, 2.82, 0xc22026], ...wheels([1.25, -1.25], .68)]),
  beacon: () => boxes([[-.32, 0, 0, .4, .22, .3, 0x3a7dff, 3, 1.6], [.32, 0, 0, .4, .22, .3, 0xff3a2a, 3, 1.6]]),
  crew: () => boxes([...man(-.9, 0, 0xe2762a, 0xf0eee6, .3), ...man(.2, .6, 0xc7d72c, 0xc3262b, -.6), ...man(1.1, -.3, 0xe2762a, 0xf0eee6, 1.2)]),
  tape: () => { const L = [[-1.5, 0, 0, .09, 1.05, .09, 0xd8d6cc], [-1.5, 0, 0, .4, .06, .4, 0x2a2a2a, 4]]; for (let i = 0; i < 6; i++) L.push([-1.25 + i * .5, .82, 0, .5, .13, .03, i & 1 ? 0xc3161c : 0xf2f0ea, 5]); return boxes(L); },
  scaffold: () => { const L = [], T = 0x9aa0a4; for (const z of [0, .85]) for (const x of [-1.5, 1.5]) L.push([x, 0, z, .09, 3, .09, T, 1]); L.push([0, 1.42, .42, 3, .08, .8, 0x9b7a4e, 8], [0, 2.92, .42, 3, .08, .8, 0x9b7a4e, 8]); for (const y of [.95, 2.4]) L.push([0, y, .85, 3, .06, .06, T, 1]); L.push([0, .1, .86, .06, 3.1, .05, T, 1, 0, 0, 0], [.75, 1.5, .88, 1.5, 1.4, .02, 0x4f7f5c, 5]); return boxes(L); },
  rubble: () => { const L = [[0, 0, 0, 2.2, .3, 1.4, 0x8d877b, 2, 0, .3]]; for (let i = 0; i < 9; i++) L.push([Math.sin(i * 2.4) * (.3 + i * .13), .05 + (i % 3) * .12, Math.cos(i * 2.4) * (.2 + i * .09), .5 + i % 3 * .25, .25, .4, [0xa29b8d, 0x857d70, 0xb6ae9f][i % 3], 2, 0, i * 1.1, .25]); return boxes(L); },
  pallet: () => boxes([[0, 0, 0, 1.7, .14, 1.4, 0x8a6a43, 8], [0, .14, 0, 1.55, 1.05, 1.25, 0x5e6647], [0, .14, 0, .1, 1.08, 1.29, 0xcfc7a4, 5], [-.45, .14, 0, .06, 1.08, 1.29, 0xcfc7a4, 5], [.45, .14, 0, .06, 1.08, 1.29, 0xcfc7a4, 5], [0, .62, 0, 1.6, .07, 1.29, 0xcfc7a4, 5]]),
};
const CREW = 75, MOST = 7;   // seconds that the crews stay after the last hit; places shown at a time, the nearest to the camera first
export class Aftermath {
  constructor(view) { this.v = view; this.geo = {}; this.t = 0; this.next = 0; this.list = []; this.fell = []; }
  /** a building of the home front that came down: the crews stay at the ruin */
  fall(e) { if (!e.def.civ || e.team !== 0) return; this.fell.push({ e, hitT: this.v.sim.t, ruin: 1 }); if (this.fell.length > 12) this.fell.shift(); this.next = 0; }
  put(k, x, y, z, h, sx = 1, sy = 1, sz = 1) { const g = this.geo[k] ||= GEO[k](); this.v.bat.push(this.v.batch(g, this.v.mat), M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, h), S.set(sx, sy, sz)), 1, 1, 1, null); }
  draw(dt) {
    const v = this.v, s = v.sim, t = this.t += dt;
    if (s.pallets?.length) for (const p of s.pallets) if (v.inView(P.set(p.x, s.H(p.x, p.z), p.z), 2)) this.put('pallet', p.x, s.H(p.x, p.z), p.z, p.x * 7 % 1 * .5);
    if ((this.next -= dt) <= 0) {   // what needs somebody: looked up twice a second
      this.next = .5; const c = v.tgt, L = []; this.fell = this.fell.filter(q => s.t - q.hitT < CREW * 2);
      for (const e of s.ents) if (e.isB && !e.team && !e.dead && (e.def.civ || e.def.econ) && !e.def.sea && e.hp < e.mhp * .93) { const q = s.t - e.hitT; if (q > 3) L.push({ e, hitT: e.hitT, crew: q < CREW, work: q > 26 || e.hp > e.mhp * .6 && q > 12 }); }
      for (const q of this.fell) L.push({ ...q, crew: true });
      for (const q of L) q.d = (q.e.x - c.x) ** 2 + (q.e.z - c.z) ** 2; this.list = L.sort((a, b) => a.d - b.d).slice(0, MOST);
      this.list.forEach((q, i) => { q.cars = q.crew && !this.list.slice(0, i).some(o => o.cars && Math.hypot(o.e.x - q.e.x, o.e.z - q.e.z) < 20); });   // houses next to each other share one crew
    }
    for (const q of this.list) {
      const e = q.e, [w, d] = e.def.s, h = e.h || 0, c = Math.cos(h), n = Math.sin(h), at = (x, z) => [e.x + x * c + z * n, e.z - x * n + z * c]; if (!v.inView(P.set(e.x, e.y + 2, e.z), 14)) continue;
      const set = (k, x, z, a = 0, y = 0, ...r) => { const p = at(x, z); this.put(k, p[0], (y === null ? 0 : s.H(p[0], p[1])) + (y || 0), p[1], h + a, ...r); }, f = d / 2;
      const nt = Math.max(2, Math.round((w + 3) / 3)); for (let i = 0; i < nt; i++) set('tape', (i + .5 - nt / 2) * 3, f + 1.1); for (const x of [-1, 1]) set('tape', x * nt * 1.5, f - .4, Math.PI / 2);
      if (q.ruin || e.hp < e.mhp * .5) { set('rubble', -w * .3, f + .1); set('rubble', w * .34, f - .2, 1.2, 0, .8, .8, .8); }
      if (q.cars) {
        const z = f + 3.4, on = (t * 2.6 + e.id) % 1 < .5; set('engine', -w * .28, z, Math.PI / 2 + .04); set('beacon', -w * .28 + 1.75, z, Math.PI / 2, 2.12, on ? 1 : .5); set('crew', w * .05 + 1.2, f + 1.9, .5);
        if (q.ruin || e.hp < e.mhp * .62) { set('ambulance', w * .3 + 2.6, z + .2, -Math.PI / 2 - .05); set('beacon', w * .3 + 2.6, z + .2, Math.PI / 2, 2.05, on ? .5 : 1); }
      }
      if (q.work && !q.ruin) {   // scaffold on the two sides the camera sees, as high as the body, at most three storeys
        const H = Math.min(9, Math.max(3, (v.obs.get(e.id)?.h || 5) * .8)), l = Math.max(1, Math.round(H / 3)), nx = Math.max(1, Math.round(w * .7 / 3)), y0 = e.y + .15;
        for (let i = 0; i < nx; i++) for (let j = 0; j < l; j++) { const p = at((i + .5 - nx / 2) * 3, f - .55); this.put('scaffold', p[0], y0 + j * 3, p[1], h); }
        set('crew', -w * .2, f + .55, 2.2, .1); if (Math.random() < dt * .5) { const p = at((Math.random() - .5) * w * .6, f); v.fx.weld?.(p[0], y0 + Math.random() * l * 3, p[1]); }
      }
    }
  }
}
