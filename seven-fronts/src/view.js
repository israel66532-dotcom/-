// Turns sim state into three.js objects: units, buildings, wrecks, projectiles, ground markers, ghosts.
import * as THREE from 'three';
import { buildModel } from './models.js';
import { PALS, BLDS } from './data.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const cache = new Map();
export function model(key, pal) { const k = key + '|' + pal; let m = cache.get(k); if (!m) cache.set(k, m = buildModel(key, PALS[pal])); return m; }
const SQUAD = [[0, .75], [-.85, -.45], [.85, -.45]];

export class View {
  constructor(sim, world, fx) {
    this.sim = sim; this.world = world; this.fx = fx; this.scene = world.scene; this.root = new THREE.Group(); this.scene.add(this.root);
    this.mat = world.unitMat; this.burnt = world.makeUnitMat({ tint: 0x2a2622 }); this.okMat = world.makeUnitMat({ transparent: true, opacity: .55, tint: 0x8dffa8 }); this.badMat = world.makeUnitMat({ transparent: true, opacity: .5, tint: 0xff6a5a });
    this.obs = new Map(); this.wrecks = []; this.pool = new Map(); this.time = 0; this.ghost = null;
    const cg = new THREE.SphereGeometry(1.5, 10, 5, 0, Math.PI * 2, 0, Math.PI * .42).toNonIndexed(); cg.deleteAttribute('uv'); const n = cg.attributes.position.count, col = new Float32Array(n * 3).fill(.55), gl = new Float32Array(n); cg.setAttribute('color', new THREE.BufferAttribute(col, 3)); cg.setAttribute('glow', new THREE.BufferAttribute(gl, 1)); this.chute = cg;
    // conforming ground markers (selection rings, ranges, rally lines) in one dynamic mesh
    this.gmax = 24000; this.gpos = new Float32Array(this.gmax * 3); this.gcol = new Float32Array(this.gmax * 4); const g = this.gg = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.gpos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.gcol, 4).setUsage(THREE.DynamicDrawUsage));
    this.gmesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: true, fog: false })); this.gmesh.frustumCulled = false; this.gmesh.renderOrder = 5; this.scene.add(this.gmesh); this.gn = 0;
  }
  mesh(geo, mat = this.mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
  make(key, pal, mat) { const md = model(key, pal), g = new THREE.Group(), n = {}; for (const p of md.nodes) { const m = this.mesh(p.geo, mat); m.position.set(...p.pos); g.add(m); n[p.name] = m; m.userData.p = p.pos; } g.userData = { n, md }; return g; }
  add(e) {
    const o = { g: new THREE.Group(), e }; const d = e.def;
    if (e.kind === 'inf') { const md = model(d.model, e.pal); o.walk = md.walk; o.stand = md.nodes[0].geo; o.men = SQUAD.map(([x, z], i) => { const m = this.mesh(o.stand); m.position.set(x, 0, z); m.userData.ph = i * .37; o.g.add(m); return m; }); o.h = 1.7; }
    else if (d.swarm) { o.quads = []; for (let i = 0; i < d.swarm; i++) { const q = this.make('quad', e.pal); q.userData.ph = i * 2.4; o.g.add(q); o.quads.push(q); } o.h = 1.2; }
    else { const m = this.make(d.model, e.pal); o.g.add(m); o.body = m; o.n = m.userData.n; o.h = m.userData.md.height; if (d.pile) o.piles = 1; }
    o.g.rotation.order = 'YXZ'; o.kick = 0; o.q = new THREE.Quaternion(); this.root.add(o.g); this.obs.set(e.id, o); e.vh = o.h; this.place(o, e, 1, true); return o;
  }
  visible(e) { return e.team === 0 || (e.isB ? e.spot || e.def.neutral && this.sim.seen[(e.z / 2 | 0) * 120 + (e.x / 2 | 0)] : this.sim.see(e.x, e.z)); }
  place(o, e, dt, init) {
    const g = o.g, w = this.world;
    if (e.isB) { const b = e.built; g.position.set(e.x, e.y - (b < 1 ? (1 - b) * (o.h + .5) : 0), e.z); if (init) g.rotation.y = e.h; }
    else if (e.kind === 'veh') {
      const s = Math.sin(e.h), c = Math.cos(e.h), L = e.r * .9, W = e.r * .6, hf = w.heightAt(e.x + s * L, e.z + c * L), hb = w.heightAt(e.x - s * L, e.z - c * L), hr = w.heightAt(e.x + c * W, e.z - s * W), hl = w.heightAt(e.x - c * W, e.z + s * W);
      Z.set(s * 2 * L, hf - hb, c * 2 * L).normalize(); X.set(c * 2 * W, hr - hl, -s * 2 * W).normalize(); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z); Q.setFromRotationMatrix(M); if (init) o.q.copy(Q); else o.q.slerp(Q, Math.min(1, dt * 9)); g.quaternion.copy(o.q); g.position.set(e.x, Math.max((hf + hb) / 2, (hr + hl) / 2) * .6 + w.heightAt(e.x, e.z) * .4 + .02, e.z);
    } else { g.position.set(e.x, e.y, e.z); let p = 0, r = 0; if (e.kind === 'heli' && !e.def.swarm) p = Math.min(.28, e.sp * .02); if (e.kind === 'jet') { r = (e.bank || 0) * 1.1; } if (e.kind === 'uav') r = e.path ? 0 : -.3; if (e.kind === 'ship') { r = Math.sin(this.time * .9 + e.id) * .02; p = Math.sin(this.time * .7 + e.id) * .012; } g.rotation.set(p, e.h, r); }
  }
  update(dt) {
    const s = this.sim, fx = this.fx, t = this.time += dt;
    for (const e of s.ents) {
      let o = this.obs.get(e.id); if (!o) o = this.add(e); const vis = this.visible(e); o.g.visible = vis; if (!vis) continue; this.place(o, e, dt);
      if (o.men) { const alive = Math.max(1, Math.ceil(e.hp / e.mhp * 3)), mv = e.sp > .6; o.men.forEach((m, i) => { m.visible = i < alive; if (mv && o.walk) { const f = (t * e.def.sp * .62 + m.userData.ph) % 1; m.geometry = o.walk[f < .5 ? 0 : 1]; m.position.y = Math.abs(Math.sin(f * Math.PI * 2)) * .09; } else { m.geometry = o.stand; m.position.y = 0; } if (!mv && e.tgt) m.rotation.y = (e.th || 0) - e.h; else m.rotation.y = 0; const wx = e.x + Math.cos(e.h) * m.position.x + Math.sin(e.h) * m.position.z, wz = e.z - Math.sin(e.h) * m.position.x + Math.cos(e.h) * m.position.z; if (!(e.drop > 0)) m.position.y += this.world.heightAt(wx, wz) - e.y; });
        if (e.chute && !o.ch) { o.ch = new THREE.Group(); for (const [x, z] of SQUAD) { const c = this.mesh(this.chute); c.position.set(x * 2.2, 3, z * 2.2); o.ch.add(c); } o.g.add(o.ch); } if (o.ch && !(e.drop > 0)) { o.g.remove(o.ch); o.ch = null; e.chute = 0; } }
      else if (o.quads) { const alive = Math.max(1, Math.ceil(e.hp / e.mhp * o.quads.length)); o.quads.forEach((q, i) => { q.visible = i < alive; const a = t * (.5 + (i % 3) * .2) + q.userData.ph, r = i ? 1.1 + (i % 3) * .55 : 0; q.position.set(Math.cos(a) * r, Math.sin(t * 2 + i * 1.3) * .4 + (i % 2) * .5, Math.sin(a) * r); q.rotation.set(Math.sin(a) * .12, 0, Math.cos(a) * .12); }); }
      else {
        const n = o.n, on = !(e.off > s.t) && !(e.isB && e.built < 1);
        if (n.turret) { n.turret.rotation.y = e.isB || e.kind === 'ship' || e.kind === 'veh' ? (e.th ?? 0) - e.h : 0; if (e.def.ad || e.def.launch) n.turret.rotation.y = o.ty = (o.ty ?? 0) + Math.atan2(Math.sin((e.th || 0) - (o.ty ?? 0)), Math.cos((e.th || 0) - (o.ty ?? 0))) * Math.min(1, dt * 5); if (e.fireT && e.fireT !== o.ft) { o.ft = e.fireT; o.kick = e.def.w?.type === 'shell' ? .45 : .12; } o.kick *= Math.exp(-dt * 7); const p = n.turret.userData.p, a = n.turret.rotation.y; n.turret.position.set(p[0] - Math.sin(a) * o.kick, p[1], p[2] - Math.cos(a) * o.kick); }
        if (n.rotor) n.rotor.rotation.y = t * 26 % 6.283; if (n.trotor) n.trotor.rotation.x = t * 34 % 6.283; if (n.radar && on) n.radar.rotation.y += dt * 1.1;
      }
      // damage smoke, dust, wakes
      if (e.team !== 2 && (o.fxT = (o.fxT || 0) - dt) <= 0) {
        o.fxT = .16 + Math.random() * .1; const f = e.hp / e.mhp;
        if (e.isB && e.built >= 1 && f < .55) { const a = e.id * 7.3, R = e.r * .4; fx.smokePuff(e.x + Math.cos(a) * R, e.y + o.h * .7, e.z + Math.sin(a) * R, 1.6 + (1 - f) * 2.4, .75, 2.6, 2.4); if (f < .33) fx.fire(e.x + Math.cos(a) * R, e.y + o.h * .55, e.z + Math.sin(a) * R, 1.5); }
        else if (!e.isB && e.kind !== 'inf' && f < .45) fx.smokePuff(e.x, e.y + 1.4, e.z, 1.1, .7, 1.4, 2);
        if (e.kind === 'veh' && e.sp > 2.5) fx.dust(e.x - Math.sin(e.h) * e.r, g(e), e.z - Math.cos(e.h) * e.r, 1.1 + e.sp * .06); else if (e.kind === 'ship' && e.sp > 1) fx.wake(e.x, e.z, e.h, e.r);
      }
    }
    for (const [id, o] of this.obs) if (!s.byId.has(id)) { this.root.remove(o.g); this.obs.delete(id); }
    this.projectiles(s.proj); this.projectiles(s.flys); this.stepWrecks(dt);
    for (const [, l] of this.pool) for (const m of l) { if (!m.userData.used) m.visible = false; m.userData.used = false; }
    function g(e) { return e.y + .1; }
  }
  projectiles(list) {
    for (const p of list) {
      if (!p.model || p.dead) continue; const k = p.model + '|' + (p.pal || (p.team ? this.sim.m.pal : 'il')); let l = this.pool.get(k); if (!l) this.pool.set(k, l = []);
      let m = p.mesh; if (!m) { m = l.find(q => !q.userData.own); if (!m) { m = this.make(p.model, k.split('|')[1]); this.root.add(m); l.push(m); } m.userData.own = p; p.mesh = m; }
      m.userData.used = true; m.visible = true; m.position.set(p.x, p.y, p.z);
      if (p.L) m.rotation.set(0, p.h, 0); else { V.set(p.vx || 0, p.vy || 0, p.vz || 0); if (V.lengthSq() > .01) { V.normalize(); m.quaternion.setFromUnitVectors(V2.set(0, 0, 1), V); if (Math.abs(V.y) < .97) { Z.copy(V); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z); m.quaternion.setFromRotationMatrix(M); } } }
      const n = m.userData.n; if (n.rotor) n.rotor.rotation.y = this.time * 30;
    }
    for (const [, l] of this.pool) for (const m of l) if (m.userData.own?.dead) m.userData.own = null;
  }
  die(e) {
    const o = this.obs.get(e.id); if (!o) return; this.obs.delete(e.id); if (!o.g.visible || e.kind === 'inf' || o.quads || e.sold) { this.root.remove(o.g); return; }
    o.g.traverse(m => { if (m.isMesh) m.material = this.burnt; }); this.wrecks.push({ g: o.g, e, t: 0, h: o.h, air: !!e.def.alt && !(e.st === 'park'), v: [Math.sin(e.h) * e.sp * .7, 0, Math.cos(e.h) * e.sp * .7], sx: Math.random() * 3 - 1.5, y0: o.g.position.y, tilt: (Math.random() - .5) * .3, f: 0 });
  }
  stepWrecks(dt) {
    for (const w of this.wrecks) {
      w.t += dt; const g = w.g, p = g.position; if (w.air) { w.v[1] -= 14 * dt; p.x += w.v[0] * dt; p.y += w.v[1] * dt; p.z += w.v[2] * dt; g.rotation.z += w.sx * dt; g.rotation.x += dt * .8; if ((w.f -= dt) < 0) { w.f = .05; this.fx.smokePuff(p.x, p.y, p.z, 1.5, .8, 1.8, .6); this.fx.fire(p.x, p.y, p.z, 1); } if (p.y < Math.max(this.world.heightAt(p.x, p.z), this.world.waterY)) { this.fx.explosion(p.x, p.y + .5, p.z, 3.6, 'ground'); w.done = true; } continue; }
      if (w.e.isB) { const k = Math.min(1, w.t / 2.6); p.y = w.y0 - k * k * (w.h * .82); g.rotation.z = w.tilt * k * .5; g.rotation.x = w.tilt * k * .35; if (w.t < 2.6 && Math.random() < dt * 26) this.fx.smokePuff(p.x + (Math.random() - .5) * w.e.def.s[0], w.y0 + .6, p.z + (Math.random() - .5) * w.e.def.s[1], 4, .35, 3.4, 1); if (w.t > 24) p.y -= dt * .3; if (w.t > 34) w.done = true; if (w.t < 20 && (w.f -= dt) < 0) { w.f = .22; this.fx.smokePuff(p.x, w.y0 + 1, p.z, 3, .8, 4, 2.4); if (w.t < 11) this.fx.fire(p.x + (Math.random() - .5) * 4, w.y0 + .6, p.z + (Math.random() - .5) * 4, 1.8); } }
      else { if (w.e.kind === 'ship') { p.y -= dt * .7; g.rotation.x -= dt * .04; if (w.t > 9) w.done = true; } if (w.t > 13) p.y -= dt * .4; if (w.t > 18) w.done = true; if (w.t < 10 && (w.f -= dt) < 0) { w.f = .15; this.fx.smokePuff(p.x, p.y + 1.2, p.z, 1.5, .85, 2.6, 2.4); if (w.t < 6) this.fx.fire(p.x, p.y + 1, p.z, 1.1); } }
    }
    this.wrecks = this.wrecks.filter(w => { if (w.done) this.root.remove(w.g); return !w.done; });
  }
  setGhost(k, x, z, ok) { if (this.ghost && this.ghost.k !== k) { this.scene.remove(this.ghost.g); this.ghost = null; } if (!k) return; if (!this.ghost) { this.ghost = { k, g: this.make(k, 'il', this.okMat) }; this.scene.add(this.ghost.g); this.ghost.g.traverse(m => { m.castShadow = false; }); } const g = this.ghost.g; g.position.set(x, this.world.heightAt(x, z) + .05, z); const mt = ok ? this.okMat : this.badMat; g.traverse(m => { if (m.isMesh) m.material = mt; }); }
  // ---- ground markers ----
  begin() { this.gn = 0; }
  quad(ax, az, bx, bz, cx, cz, dx, dz, c, a) { if (this.gn + 6 > this.gmax) return; const P = this.gpos, C = this.gcol, h = (x, z) => Math.max(this.world.heightAt(x, z), this.world.waterY) + .16; const y = [h(ax, az), h(bx, bz), h(cx, cz), h(dx, dz)], q = [ax, y[0], az, bx, y[1], bz, cx, y[2], cz, ax, y[0], az, cx, y[2], cz, dx, y[3], dz]; P.set(q, this.gn * 3); for (let i = 0; i < 6; i++) { const j = (this.gn + i) * 4; C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b; C[j + 3] = a; } this.gn += 6; }
  ring(x, z, r, w, c, a = .9, dash = 0) { const n = Math.max(18, Math.min(110, r * 5 | 0)); for (let i = 0; i < n; i++) { if (dash && i % dash === 0) continue; const p = i / n * 6.2832, q = (i + 1) / n * 6.2832, s0 = Math.sin(p), c0 = Math.cos(p), s1 = Math.sin(q), c1 = Math.cos(q); this.quad(x + s0 * r, z + c0 * r, x + s1 * r, z + c1 * r, x + s1 * (r + w), z + c1 * (r + w), x + s0 * (r + w), z + c0 * (r + w), c, a); } }
  line(x0, z0, x1, z1, w, c, a, dash) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.4), px = (z1 - z0) / (L || 1) * w / 2, pz = -(x1 - x0) / (L || 1) * w / 2; for (let i = 0; i < n; i++) { if (dash && i % 2) continue; const a0 = i / n, b0 = (i + 1) / n, ax = x0 + (x1 - x0) * a0, az = z0 + (z1 - z0) * a0, bx = x0 + (x1 - x0) * b0, bz = z0 + (z1 - z0) * b0; this.quad(ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz, ax + px, az + pz, c, a); } }
  rect(x, z, w, d, c, a = .9) { const X = w / 2 + .5, Z = d / 2 + .5; this.line(x - X, z - Z, x + X, z - Z, .22, c, a); this.line(x + X, z - Z, x + X, z + Z, .22, c, a); this.line(x + X, z + Z, x - X, z + Z, .22, c, a); this.line(x - X, z + Z, x - X, z - Z, .22, c, a); }
  end() { this.gg.setDrawRange(0, this.gn); const p = this.gg.attributes.position, c = this.gg.attributes.color; p.clearUpdateRanges(); c.clearUpdateRanges(); p.addUpdateRange(0, this.gn * 3); c.addUpdateRange(0, this.gn * 4); p.needsUpdate = c.needsUpdate = true; }
  dispose() { this.scene.remove(this.root, this.gmesh); this.gg.dispose(); this.gmesh.material.dispose(); }
}

// Render every model once into small images for the command cards.
export function renderIcons(keys) {
  const S = 144, r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(S, S, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 400), sun = new THREE.DirectionalLight(0xfff0d8, 3.4); sun.position.set(-3, 5, 4); sc.add(sun, new THREE.HemisphereLight(0xdfe8ff, 0x7a6848, 1.7)); const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  const out = {}, cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'), box = new THREE.Box3();
  for (const [k, pal] of keys) { const md = model(k, pal), g = new THREE.Group(); const put = (geo, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); g.add(m); }; if (md.walk) SQUAD.forEach(([x, z]) => put(md.nodes[0].geo, [x * .8, 0, z * .8])); else for (const n of md.nodes) put(n.geo, n.pos); g.rotation.y = BLDS[k] ? .55 : .85; sc.add(g); g.updateMatrixWorld(true); box.setFromObject(g); if (BLDS[k]) box.min.y = Math.max(box.min.y, -.3); const c = box.getCenter(V), sz = box.getSize(V2), R = Math.max(sz.x * .62, sz.y * .75, sz.z * .5), D = R / Math.tan(12 * Math.PI / 180) * 1.02; cam.position.set(c.x, c.y + D * .42, c.z + D * .91); cam.lookAt(c); r.render(sc, cam); cx.clearRect(0, 0, S, S); cx.drawImage(r.domElement, 0, 0); out[k] = cv.toDataURL('image/png'); sc.remove(g); }
  mat.dispose(); r.dispose(); r.forceContextLoss(); return out;
}
