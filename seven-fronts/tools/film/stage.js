// Runs inside the game's page: takes the battle `__g` over from the game loop and films it, one exact time step per picture.
// Every shot of shots.js gets this helper object `F`. Nothing here is part of the shipped game.
window.makeStage = function (g, fps) {
  const s = g.sim, w = g.world, fx = g.fx, v = g.view, cam = g.cam, V3 = g.f.constructor, TAU = Math.PI * 2;
  let seed = 20251229; const reseed = n => { seed = n; }; Math.random = () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, out = k => 1 - (1 - clamp(k)) ** 3;
  const mix = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  // --- the game stands still, only we move it
  if (s.op) for (const k of ['step', 'tick']) if (typeof s.op[k] === 'function') s.op[k] = () => {};
  s.enemy = () => {}; s.jobs.length = 0; s.goals = () => {}; s.course = () => {}; s.ended = null; s.money = 1e6; s.ai.next = 1e9; s.rs = 777;
  s.fog = function () { this.vis.fill(2); this.seen.fill(1); for (const e of this.ents) if (e.isB) e.spot = true; }; s.fog(); w.setFog(s.vis);
  const log = []; const F = {
    g, s, w, fx, v, cam, t: 0, clamp, lerp, ease, out, mix, TAU, reseed, hour: 9, shake: 1, hand: 1, tscale: 1, log, focus: null,
    H: (x, z) => Math.max(w.heightAt(clamp(x, 0, 720), clamp(z, 0, 720)), w.waterY), G: (x, z) => w.heightAt(x, z),
    /** Camera at p, looking at q (heights are absolute; use F.H), vertical angle fov, roll in radians. */
    look(p, q, fov = 30, roll = 0) { F.p = p; F.q = q; F.fov = fov; F.roll = roll; },
    u(k, x, z, o = {}) { const { team = 0, h = 0, side, hp = 1, ...r } = o; if (side) s.side = side; const e = s.addU(k, x, z, team); s.side = null; if (r.exact) { e.x = x; e.z = z; } delete r.exact; e.h = h; if (e.th !== undefined) e.th = h; e.hp = e.mhp = e.mhp * hp; Object.assign(e, r); return e; },
    b(k, x, z, o = {}) { const { team = 0, side, hp = 1, fit = true, ...r } = o; if (side) s.side = side; const e = s.addB(k, x, z, team, 1, fit); s.side = null; e.hp = e.mhp = e.mhp * hp; if (e.isB) e.spot = true; Object.assign(e, r); return e; },
    /** Removes trees and bushes, for a clear view. */
    prune(...L) { for (const [x, z, r] of L) w.clearDecor?.(x, z, r); },
    /** Takes away what stands in the way of a picture: units and army things (never drawn as destroyed). */
    clear(x, z, r, f = () => true) { for (const e of [...s.ents]) if (Math.hypot(e.x - x, e.z - z) < r && f(e)) { s.remove(e); s.on('gone', e); e.dead = true; const o = v.obs.get(e.id); if (o) { o.g.visible = false; v.obs.delete(e.id); } } s.ents = s.ents.filter(e => !e.dead); },
    /** A straight, forced path: no path finding, a formation keeps its shape. */
    drive(u, pts, o = 'move') { u.o = o; u.path = pts.map(p => [...p]); u.pi = 0; u.want = null; u.pend = false; u.pc = 0; u.stuck = 0; u.sp = u.def.sp; },
    /** One rocket, drone or missile of the other side, with an exact target. */
    threat(cls, x, y, z, tx, tz, o = {}) { const l = { rocket: { cls: 'rocket', dmg: 0, splash: 1, speed: 27, arc: .2, scatter: 0, model: 'rocket' }, drone: { cls: 'drone', dmg: 0, splash: 1, speed: 12, scatter: 0, model: 'shahed' }, ballistic: { cls: 'ballistic', dmg: 0, splash: 1, speed: 30, arc: .32, scatter: 0, model: 'ballistic' } }[cls]; const p = s.launch({ ...l, ...o }, x, y, z, tx, tz, o.pal || 'gaza'); p.danger = true; p.slip = !!o.slip; if (o.locks) p.locks = o.locks; return p; },
    /** A straight, even piece of an open road near x, z: [x, z, heading]; the way runs up to that point and 40 on. */
    road(x, z, r) { let b = null, bs = 1e9; for (const R of w.roads || []) if (R.kind !== 'street') for (let i = 3; i < R.pts.length - 3; i++) { const p = R.pts[i], d = Math.hypot(p[0] - x, p[1] - z); if (d > r) continue; for (const q of [-1, 1]) { const h = Math.atan2(R.pts[i + q * 3][0] - R.pts[i - q * 3][0], R.pts[i + q * 3][1] - R.pts[i - q * 3][1]), c = F.bad(p[0], p[1], h, -45, 20, R); if (c < bs) { bs = c; b = [p[0], p[1], h]; } } } F.where = { road: b?.map(v => +v.toFixed(2)), bad: +bs.toFixed(2) }; return b; },
    /** Open, even ground near x, z: [x, z, heading], looking about towards `to`. */
    field(x, z, r, to) { let b = null, bs = 1e9; for (let i = -r; i <= r; i += 7) for (let j = -r; j <= r; j += 7) for (let a = 0; a < 8; a++) { const h = a * TAU / 8, c = F.bad(x + i, z + j, h, -20, 46) + (to ? 14 * (1 - Math.sin(h) * to[0] - Math.cos(h) * to[1]) : 0); if (c < bs) { bs = c; b = [x + i, z + j, h]; } } F.where = { field: b.map(v => +v.toFixed(2)), bad: +bs.toFixed(2) }; return b; },
    bad(x, z, h, a0, a1, R) { let c = 0; const y = w.heightAt(x, z); for (let a = a0; a <= a1; a += 6) for (const o of [-9, 0, 9]) { const X = x + Math.sin(h) * a + Math.cos(h) * o, Z = z + Math.cos(h) * a - Math.sin(h) * o, H = w.heightAt(X, Z); c += Math.abs(H - y) * .6 + (H < w.waterY + 1 ? 9 : 0) + (X < 20 || Z < 20 || X > 700 || Z > 700 ? 9 : 0); for (const e of s.ents) if (e.isB && Math.hypot(e.x - X, e.z - Z) < e.r + 5) c += 4; if (R && !o) { let d = 1e9; for (const p of R.pts) d = Math.min(d, Math.hypot(p[0] - X, p[1] - Z)); c += Math.max(0, d - 1.5) * .5; } } return c; },
    sfx(n, x, z, gain = 1) { log.push([+F.t.toFixed(3), n, x, z, gain, ...F.p || [0, 0, 0], ...(F.q || [0, 0, 1])].map(q => typeof q === 'number' ? +q.toFixed(3) : q)); },
  };
  /** A thin rod between two points (the refuelling boom); returns a function that places it. */
  F.pipe = r => { let put = null; return (a, b) => { put ||= rod(r); put?.(a, b); }; };
  const rod = r => {
    let sm = null; w.scene.traverse(o => { if (!sm && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && [].concat(o.material)[0].color) sm = o; }); F.note = { sm: !!sm }; if (!sm) return null; const root = w.scene;
    const base = (o, key) => { let p = Object.getPrototypeOf(o); while (key in Object.getPrototypeOf(p)) p = Object.getPrototypeOf(p); return p.constructor; }, Geo = base(sm.geometry, 'setAttribute'), Mesh = base(sm, 'raycast') && (() => { let p = Object.getPrototypeOf(sm), m = p; while (p && p.constructor.prototype.updateMorphTargets) { m = p; p = Object.getPrototypeOf(p); } return m.constructor; })(), Attr = base(sm.geometry.index || sm.geometry.attributes.position, 'setXYZ'), Mat = (Array.isArray(sm.material) ? sm.material[0] : sm.material).constructor;
    const q = [], ix = [], geo = new Geo(); for (let i = 0; i < 6; i++) for (const y of [0, 1]) q.push(Math.cos(i * TAU / 6) * r, y, Math.sin(i * TAU / 6) * r); for (let i = 0; i < 6; i++) { const a = i * 2, b = (i + 1) % 6 * 2; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    geo.setAttribute('position', new Attr(new Float32Array(q), 3)); geo.setIndex(ix); geo.computeVertexNormals(); const m = new Mat({ color: 0x8d949c }); m.side = 2; const o = new Mesh(geo, m); o.frustumCulled = false; root.add(o); Object.assign(F.note, { made: o.type, mat: m.type }); const up = new V3(0, 1, 0);
    return (a, b) => { const d = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); o.position.set(...a); o.quaternion.setFromUnitVectors(up, d.normalize()); o.scale.set(1, l, 1); }; };
  /** An actor that follows fn(t) -> { x, z, h, sp, y, bank, th } instead of its own will: formations and flight paths stay exactly as staged. */
  const pups = F.pups = []; F.pup = (k, fn, o = {}) => { const p = fn(-9), { model, ...q } = o, e = F.u(k, p.x, p.z, q); e.off = 1e9; e.fn = fn; if (o.model) e.def = { ...e.def, model: o.model }; pups.push(e); F.pose(e, 0); return e; };
  F.pose = (e, t) => { const p = e.fn(t); e.x = p.x; e.z = p.z; if (p.h !== undefined) e.h = p.h; e.sp = p.sp || 0; e.bank = p.bank || 0; if (e.kind === 'jet') e.st = 'out'; e.y = p.y !== undefined ? p.y : e.lay === 'sea' ? w.waterY : F.G(p.x, p.z); if (p.th !== undefined) e.th = p.th; else if (!e.aimAt && e.th !== undefined) e.th = e.h; if (e.aimAt) { const a = Math.atan2(e.aimAt[0] - e.x, e.aimAt[1] - e.z); e.th = a; if (e.kind === 'inf') e.h = a; } };
  /** Straight way from x, z at heading h (radians, 0 = south, +90 degrees = east) with speed v; o.wob: a little life in the steering. */
  F.line = (x, z, h, v, o = {}) => t => { const T = Math.max(-20, t - (o.t0 || 0)), d = o.stop && T > o.stop ? v * o.stop : v * T, a = h + (o.wob ? Math.sin(t * .8 + x) * o.wob : 0); return { x: x + Math.sin(h) * d, z: z + Math.cos(h) * d, h: a, sp: o.stop && T > o.stop ? 0 : Math.abs(v), y: o.alt !== undefined ? o.alt + (o.climb || 0) * Math.max(0, T) + (o.bob ? Math.sin(t * 1.3 + x) * o.bob : 0) : undefined, bank: o.bank }; };
  F.still = (x, z, h) => () => ({ x, z, h, sp: 0 });
  /** Shoots now, with the unit's own weapon: at a unit, or at a point [x, z, y]. */
  F.fire = (e, to, o = {}) => { if (!e || e.dead) return; const W = { ...e.def.w, ...o }, t = Array.isArray(to) ? { x: to[0], z: to[1], y: to[2] ?? F.H(to[0], to[1]), def: {}, kind: 'veh', ar: 'heavy', r: 1, team: 1 - e.team, dead: false, hp: 1e9, mhp: 1e9, isP: to[2] !== undefined } : to; const a = Math.atan2(t.x - e.x, t.z - e.z); if (!o.free) { e.aimAt = [t.x, t.z]; e.th = a; } e.burst = (W.burst || 1) - 1; const h = e.h; s.shoot(e, W, t); e.burst = 0; e.h = h; };
  /** f(k) once at every one of the given seconds. */
  F.cue = (t, list, f) => { F.cued ||= new Map(); let c = F.cued.get(f.toString()); if (!c) F.cued.set(f.toString(), c = new Set()); list.forEach((q, i) => { if (t >= q && !c.has(i)) { c.add(i); f(i); } }); };
  // the mouth of the launcher box: upper front edge of the turning part, in another tube every time
  const tip = (e, a) => { const o = v.obs.get(e.id), i = o?.rm.nodes.findIndex(n => n.name === 'turret') ?? -1; if (i < 0) return [e.x + Math.sin(a) * 1.6, e.y + 4.4, e.z + Math.cos(a) * 1.6]; const g = o.rm.nodes[i].lods[0]; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, n = e.tube = (e.tube || 0) + 1; o.g.updateMatrixWorld(true); const q = new V3((b.min.x + b.max.x) / 2 + ((n % 3) - 1) * (b.max.x - b.min.x) * .28, b.max.y * .97, lerp(b.min.z, b.max.z, .72)).applyMatrix4(o.n.turret.matrixWorld); return [q.x, q.y, q.z]; };
  /** Battery e sends an interceptor at the threat p (default: the nearest one that nobody is after; o.high: the highest); it hits when its time comes. */
  F.icpt = (e, p, o = {}) => { e.gap = 1e9; if (!p) for (const q of s.proj) if (q.cls && !q.dead && !q.mine && (!p || (o.high ? q.y > p.y : Math.hypot(q.x - e.x, q.z - e.z) < Math.hypot(p.x - e.x, p.z - e.z)))) p = q; if (!p) return; p.mine = 1; const a = Math.atan2(p.x - e.x, p.z - e.z), S = o.sp || 62, U = o.up || .84, h = Math.sqrt(1 - U * U), T = tip(e, a), y = T[1]; e.th = a; e.fireT = s.t; const tr = fx.trail('interceptor', 0); s.proj.push({ type: 'int', team: 0, pal: 'il', tgt: p, x: T[0], y, z: T[2], vx: Math.sin(a) * h * S * .7, vy: U * S * .7, vz: Math.cos(a) * h * S * .7, sp: S, pk: 1, model: 'interceptor', t: 0, tr }); fx.launch(T[0], y, T[2], a, Math.asin(U), 1, tr); F.sfx('interceptor', e.x, e.z); };
  s.defend = () => {};      // batteries fire when the film says so
  const OLD = { sniper: 'rifle', hmg: 'mg', salvo: 'rocket', navgun: 'cannon', mortar: 'artillery' };      // the cut (cut.py) mixes by these names
  s.snd = (n, x, z, gn) => { if (F.live) F.sfx(OLD[n] || n, x ?? F.p[0], z ?? F.p[2], gn ?? 1); };
  s.on = (n, a) => { if (n === 'die') v.die(a); else if (n === 'fog') w.setFog(s.vis); };
  w.hourOf = () => F.hour;
  const n1 = (t, a) => Math.sin(t * 1.7 + a) * .5 + Math.sin(t * 2.9 + a * 2.3) * .3 + Math.sin(t * 5.3 + a * 1.1) * .2;
  // a shot may ask for more moonlight (moon: factor) and more clouds (cloud: 0 to 1)
  let lit = null; const light = S => {
    if (!lit) { lit = { sun: null, hemi: null, sky: null }; w.scene.traverse(o => { if (o.isDirectionalLight) lit.sun ||= o; if (o.isHemisphereLight) lit.hemi ||= o; const u = o.material?.uniforms; if (u?.wSkyP) lit.sky = u.wSkyP; }); lit.i = lit.sun?.intensity; lit.h = lit.hemi?.intensity; F.note = { sun: !!lit.sun, sky: !!lit.sky, ...F.where }; }
    if (S.moon && lit.sun) { lit.sun.intensity = lit.i * S.moon; if (lit.hemi) lit.hemi.intensity = lit.h * (1 + (S.moon - 1) * .3); } if (S.cloud && lit.sky) lit.sky.value.y = S.cloud; };
  // hide: names of props that do not belong into this shot (bathers in a night of rockets, lamp discs in front of the launchers); taken off every layer, picture and shadow alike
  const gone = new Set(), hide = S => { if (!S.hide) return; const re = new RegExp('^(prop|world)-(' + S.hide + ')'); w.scene.traverse(o => { if (o.isMesh && o.layers.mask && re.test(o.name)) { o.layers.mask = 0; gone.add(o.name); } }); F.note = { hidden: [...gone].join(' ').slice(0, 200), foes: s.ents.filter(e => e.team === 1).length }; };
  F.frame = (dt, draw) => {
    const S = F.shot; F.t += dt; const d = dt * F.tscale;
    S.each?.(F, F.t, d); for (let i = 0; i < 2; i++) { s.step(d / 2); const k = F.t - (i ? 0 : dt / 2); for (const e of pups) if (!e.dead) F.pose(e, k); S.sub?.(F, k); }
    S.cam(F, F.t); const p = F.p, q = F.q, sh = (fx.shake?.() || 0) * F.shake, L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), hk = F.hand * .0016 * L;
    cam.fov = F.fov; cam.updateProjectionMatrix(); cam.position.set(p[0] + (Math.random() - .5) * sh * .5, p[1] + (Math.random() - .5) * sh * .5, p[2] + (Math.random() - .5) * sh * .5);
    cam.up.set(Math.sin(F.roll), Math.cos(F.roll), 0); cam.lookAt(new V3(q[0] + n1(F.t, 1) * hk * 2, q[1] + n1(F.t, 4) * hk * 2, q[2] + n1(F.t, 7) * hk * 2)); cam.updateMatrixWorld();
    const f = F.focus || q; g.f.set(f[0], F.H(f[0], f[2]), f[2]); g.c.x = f[0]; g.c.z = f[2]; g.c.d = Math.min(150, L); g.t += d;
    g.wakes(); v.update(d, cam); g.life.update(d, cam); v.begin(); v.end(); fx.update(d, cam); w.update(d, cam, g.f, g.t); light(S); if (draw) hide(S); if (draw) w.render(cam);
  };
  // our own side of the country is ours: enemies stay only in the shots that are about them (foe: 1) and on other maps
  let shot = null; Object.defineProperty(F, 'shot', { get: () => shot, set: S => { shot = S; if (!S.foe && !S.map) F.clear(360, 360, 1e4, e => e.team === 1); } });
  return F;
};
