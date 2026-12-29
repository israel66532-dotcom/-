// Runs inside the game's page: takes the battle `__g` over from the game loop and films it, one exact time step per picture.
// Every shot of shots.js gets this helper object `F`. Nothing here is part of the shipped game.
window.makeStage = function (g, fps) {
  const s = g.sim, w = g.world, fx = g.fx, v = g.view, cam = g.cam, V3 = g.f.constructor, TAU = Math.PI * 2;
  let seed = 20251229; const reseed = n => { seed = n; }; Math.random = () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, out = k => 1 - (1 - clamp(k)) ** 3;
  const mix = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  // --- the game stands still, only we move it
  s.enemy = () => {}; s.jobs.length = 0; s.goals = () => {}; s.course = () => {}; s.ended = null; s.money = 1e6; s.ai.next = 1e9; s.rs = 777;
  s.fog = function () { this.vis.fill(2); this.seen.fill(1); for (const e of this.ents) if (e.isB) e.spot = true; }; s.fog(); w.setFog(s.vis);
  const log = []; const F = {
    g, s, w, fx, v, cam, t: 0, clamp, lerp, ease, out, mix, TAU, reseed, hour: 9, shake: 1, hand: 1, tscale: 1, log, focus: null,
    H: (x, z) => Math.max(w.heightAt(clamp(x, 0, 720), clamp(z, 0, 720)), w.waterY), G: (x, z) => w.heightAt(x, z),
    /** Camera at p, looking at q (heights are absolute; use F.H), vertical angle fov, roll in radians. */
    look(p, q, fov = 30, roll = 0) { F.p = p; F.q = q; F.fov = fov; F.roll = roll; },
    u(k, x, z, o = {}) { const { team = 0, h = 0, side, hp = 1, ...r } = o; if (side) s.side = side; const e = s.addU(k, x, z, team); s.side = null; if (r.exact) { e.x = x; e.z = z; } delete r.exact; e.h = h; if (e.th !== undefined) e.th = h; e.hp = e.mhp = e.mhp * hp; Object.assign(e, r); return e; },
    b(k, x, z, o = {}) { const { team = 0, side, hp = 1, fit = true, ...r } = o; if (side) s.side = side; const e = s.addB(k, x, z, team, 1, fit); s.side = null; e.hp = e.mhp = e.mhp * hp; if (e.isB) e.spot = true; Object.assign(e, r); return e; },
    /** Takes away what stands in the way of a picture: units and army things (never drawn as destroyed). */
    clear(x, z, r, f = () => true) { for (const e of [...s.ents]) if (Math.hypot(e.x - x, e.z - z) < r && f(e)) { s.remove(e); s.on('gone', e); e.dead = true; const o = v.obs.get(e.id); if (o) { o.g.visible = false; v.obs.delete(e.id); } } s.ents = s.ents.filter(e => !e.dead); },
    /** A straight, forced path: no path finding, a formation keeps its shape. */
    drive(u, pts, o = 'move') { u.o = o; u.path = pts.map(p => [...p]); u.pi = 0; u.want = null; u.pend = false; u.pc = 0; u.stuck = 0; u.sp = u.def.sp; },
    /** One rocket, drone or missile of the other side, with an exact target. */
    threat(cls, x, y, z, tx, tz, o = {}) { const l = { rocket: { cls: 'rocket', dmg: 0, splash: 1, speed: 27, arc: .2, scatter: 0, model: 'rocket' }, drone: { cls: 'drone', dmg: 0, splash: 1, speed: 12, scatter: 0, model: 'shahed' }, ballistic: { cls: 'ballistic', dmg: 0, splash: 1, speed: 30, arc: .32, scatter: 0, model: 'ballistic' } }[cls]; const p = s.launch({ ...l, ...o }, x, y, z, tx, tz, o.pal || 'gaza'); p.danger = true; p.slip = !!o.slip; if (o.locks) p.locks = o.locks; return p; },
    sfx(n, x, z, gain = 1) { log.push([+F.t.toFixed(3), n, x, z, gain, ...F.p || [0, 0, 0], ...(F.q || [0, 0, 1])].map(q => typeof q === 'number' ? +q.toFixed(3) : q)); },
  };
  s.snd = (n, x, z, gn) => { if (F.live) F.sfx(n, x ?? F.p[0], z ?? F.p[2], gn ?? 1); };
  s.on = (n, a) => { if (n === 'die') v.die(a); else if (n === 'fog') w.setFog(s.vis); };
  w.hourOf = () => F.hour;
  const n1 = (t, a) => Math.sin(t * 1.7 + a) * .5 + Math.sin(t * 2.9 + a * 2.3) * .3 + Math.sin(t * 5.3 + a * 1.1) * .2;
  F.frame = (dt, draw) => {
    const S = F.shot; F.t += dt; const d = dt * F.tscale;
    S.each?.(F, F.t, d); for (let i = 0; i < 2; i++) { s.step(d / 2); S.sub?.(F, F.t); }
    S.cam(F, F.t); const p = F.p, q = F.q, sh = (fx.shake?.() || 0) * F.shake, L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), hk = F.hand * .0016 * L;
    cam.fov = F.fov; cam.updateProjectionMatrix(); cam.position.set(p[0] + (Math.random() - .5) * sh * .5, p[1] + (Math.random() - .5) * sh * .5, p[2] + (Math.random() - .5) * sh * .5);
    cam.up.set(Math.sin(F.roll), Math.cos(F.roll), 0); cam.lookAt(new V3(q[0] + n1(F.t, 1) * hk * 2, q[1] + n1(F.t, 4) * hk * 2, q[2] + n1(F.t, 7) * hk * 2)); cam.updateMatrixWorld();
    const f = F.focus || q; g.f.set(f[0], F.H(f[0], f[2]), f[2]); g.c.x = f[0]; g.c.z = f[2]; g.c.d = Math.min(150, L); g.t += d;
    g.wakes(); v.update(d, cam); g.life.update(d, cam); v.begin(); v.end(); fx.update(d, cam); w.update(d, cam, g.f, g.t); if (draw) w.render(cam);
  };
  return F;
};
