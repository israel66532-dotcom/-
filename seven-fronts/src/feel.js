// What the hand and the ear notice around the battle: the shake of the camera, warnings that say where, the marks of an order,
// the flash on whoever is hit, and the war beyond the edge of the picture. Pictures and sounds only: nothing here touches the simulation.
import * as THREE from 'three';
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const DEG = Math.PI / 180, AREA = 40, LONG = 12;
const COL = { move: new THREE.Color(0x8fcf7a), amove: new THREE.Color(0xff7a2f), attack: new THREE.Color(0xff5a45), white: new THREE.Color(0xffffff) };

/** Smooth noise from -1 to 1 at about 8 Hz: sines without a common beat. */
const noise = (t, k) => (Math.sin(t * 47 + k * 2.1) + Math.sin(t * 33.7 + k * 4.7) * .8 + Math.sin(t * 64.3 + k) * .4) / 2.2;

export class Feel {
  constructor(game) { Object.assign(this, { g: game, t: 0, clock: 0, areas: new Map(), tone: -9, arrows: [], places: [], step: -1, stepAt: -9, orders: [], far: 20 + Math.random() * 10, beats: [], glow: 0 }); }
  get now() { return performance.now() / 1000; }

  // ---- camera: only turned, never moved, so that near and far shake alike and nothing slides under the pointer
  shake(cam, dt, d) {
    if (!this.g.paused) this.clock += dt; const q = this.g.cfg.shake && !calm.matches ? this.g.fx.tremor?.() || 0 : 0; if (q < .0004) return;
    const k = q * Math.sqrt(46 / Math.max(46, d)) * DEG, t = this.clock; cam.rotateX(.8 * k * noise(t, 0)); cam.rotateY(.8 * k * noise(t, 9)); cam.rotateZ(.5 * k * noise(t, 21));
  }
  /** The wheel: what is under the pointer comes nearer. Going out the middle stays, or the view would drift away. */
  zoom(d2, nx, ny) {
    const G = this.g, q = G.goal, d1 = q.d; q.d = d2; if (d2 >= d1) return; const a = this.under(d1, nx, ny), b = this.under(d2, nx, ny); if (!a || !b || hyp(...a) > 1.5 * d1) return;
    const f = a[0] - b[0], s = a[1] - b[1], S = Math.sin(q.yaw), C = Math.cos(q.yaw); q.x += s * C - f * S; q.z += -s * S - f * C;
  }
  /** Where the sight line through a point of the picture (-1 to 1) meets level ground, from the middle: forwards and to the right. */
  under(d, nx, ny) {
    const { p, look } = this.g.pitch(d), T = Math.tan(this.g.cam.fov * Math.PI / 360), y = ny * T, down = Math.sin(look) - y * Math.cos(look); if (down < .05) return null;
    const t = Math.sin(p) * d / down; return [(Math.cos(look) + y * Math.sin(look)) * t - Math.cos(p) * d, nx * T * this.g.cam.aspect * t];
  }
  /** A long way: the picture starts just before the place and glides in, instead of rushing over the whole map. */
  jump(x, z) { const c = this.g.c, dx = x - c.x, dz = z - c.z, d = hyp(dx, dz); if (d > 2 * c.d) { c.x = x - dx / d * LONG; c.z = z - dz / d * LONG; } }

  // ---- warnings
  sees(x, z) { const c = this.g.c; return hyp(x - c.x, z - c.z) < .8 * c.d; }
  /** One of ours is hit. 0: nothing to say (the player looks at it, or knows of this fight), 1: words and an arrow, 2: a sound too. */
  attacked(e) {
    const s = this.g.sim, k = (e.isB ? 'b' : 'u') + (e.x / AREA | 0) + ',' + (e.z / AREA | 0), was = this.areas.get(k) || 0; this.place(e.x, e.z);
    if (this.sees(e.x, e.z)) { this.areas.set(k, Math.max(was, s.t + 8)); return 0; }
    this.areas.set(k, s.t + 20); if (was > s.t) return 0; this.arrow(e.x, e.z, e); if (s.t - this.tone < 6) return 1; this.tone = s.t; return 2;
  }
  arrow(x, z, e = null) { const q = this.arrows.find(a => hyp(a.x - x, a.z - z) < AREA); if (q) { q.at = Math.max(q.at, this.now - .15); return; } this.arrows.push({ x, z, e, at: this.now }); if (this.arrows.length > 3) this.arrows.shift(); }
  place(x, z) { const i = this.places.findIndex(p => hyp(p[0] - x, p[1] - z) < 25); if (i >= 0) this.places.splice(i, 1); this.places.unshift([x, z]); this.places.length = Math.min(4, this.places.length); }
  /** Space: the last place where something happened; pressed again soon, the ones before it. */
  back() { const n = this.now; if (n - this.stepAt > 2.5 || !this.tour) { this.tour = [...this.places]; this.step = -1; } this.stepAt = n; if (!this.tour.length) return null; this.step = (this.step + 1) % this.tour.length; return this.tour[this.step]; }
  /** Arrows at the edge of the picture, above the console and beside the alert panel. */
  draw(c, W, H, Z) {
    if (!this.arrows.length) return; const G = this.g, n = this.now, A = G.news?.box?.(), m = 30 * Z, L = m, T = 78 * Z, B = H - G.hud.deck * Z - m, S = Math.sin(G.c.yaw), C = Math.cos(G.c.yaw);
    this.arrows = this.arrows.filter(a => n - a.at < 3.5); for (const a of this.arrows) {
      if (a.e && !a.e.dead) { a.x = a.e.x; a.z = a.e.z; } const u = n - a.at, dx = a.x - G.c.x, dz = a.z - G.c.z, p = G.proj(a.x, G.hh || 0, a.z); if (p && p[0] > L && p[0] < W - m && p[1] > T && p[1] < B) { if (u < 3) a.at = n - 3; }
      const R = W - m, x0 = (L + R) / 2, y0 = (T + B) / 2; let vx = dx * C - dz * S, vy = (dx * S + dz * C) * .6; const l = hyp(vx, vy) || 1; vx /= l; vy /= l;
      const k = Math.min(Math.abs((vx > 0 ? R - x0 : x0 - L) / (vx || 1e-6)), Math.abs((vy > 0 ? B - y0 : y0 - T) / (vy || 1e-6))); let x = x0 + vx * k; const y = y0 + vy * k; if (A && y > A[1] - m && y < A[3] + m && x > A[0] - m) x = A[0] - m;
      const b = calm.matches ? 0 : Math.sin(u * 7) * 3 * Z, r = 16 * Z; c.save(); c.globalAlpha = clamp(Math.min(u / .15, (3.5 - u) / .5), 0, 1); c.translate(x + vx * b, y + vy * b); c.rotate(Math.atan2(vy, vx)); c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * .72, -r * .86); c.lineTo(-r * .3, 0); c.lineTo(-r * .72, r * .86); c.closePath();
      c.lineJoin = 'round'; c.lineWidth = 5 * Z; c.strokeStyle = '#140503d8'; c.stroke(); c.fillStyle = '#ff5a45'; c.fill(); c.restore();
    }
  }

  // ---- orders: the mark closes in on the place (an explosion opens out), thin lines tell who goes
  order(k, us, x, z, t) { this.orders.push({ k, x, z, e: t || null, at: this.now, us: us.length > 12 ? us.filter((_, i) => i % Math.ceil(us.length / 12) === 0) : [...us] }); if (this.orders.length > 4) this.orders.shift(); }
  /** The same order on the same place, clicked twice in haste: shown again, but nobody has to plan his way again. */
  twice(k, us, x, z, add) { const q = this.same, n = this.now, same = q && n - q.at < .4 && q.k === k && q.add === add && hyp(q.x - x, q.z - z) < 2 && q.us.length === us.length && q.us.every((u, i) => u === us[i]); this.same = { k, x, z, add, at: n, us: [...us] }; return !!same; }
  marks(v) {
    const n = this.now; this.orders = this.orders.filter(o => n - o.at < .8 && !o.e?.dead); for (const o of this.orders) {
      const u = n - o.at, c = COL[o.k], X = o.e ? o.e.x : o.x, Z = o.e ? o.e.z : o.z, f = Math.max(0, 1 - u / .4);
      if (f > 0) for (const w of o.us) if (!w.dead) { const d = hyp(X - w.x, Z - w.z), r = o.e ? o.e.r + .6 : .6; if (d > r + w.r + 1.5) v.line(w.x + (X - w.x) / d * (w.r + .6), w.z + (Z - w.z) / d * (w.r + .6), X - (X - w.x) / d * r, Z - (Z - w.z) / d * r, .16, c, .5 * f, 0); }
      if (o.e) { if (u < .54 && (u / .09 | 0) % 2 === 0) o.e.isB ? v.mark(o.e, COL.white, 1) : v.ring(o.e.x, o.e.z, o.e.r + .25, .46, COL.white, 1); else if (u < .6) o.e.isB ? v.mark(o.e, c, 1) : v.ring(o.e.x, o.e.z, o.e.r + .25, .46, c, 1); continue; }
      const q = Math.min(1, u / .35), r = 2.2 - 1.7 * (1 - (1 - q) ** 2), a = clamp((.8 - u) / .25, 0, 1); if (q < 1) v.ring(X, Z, r, .26, c, .95); v.ring(X, Z, 0, .1 + .3 * q, c, a); if (q === 1) v.ring(X, Z, .55, .13, c, a * .8);
    }
    // the way in stages (Shift): the points still to come. Units sent together have one way: the middle of their places
    const ways = new Map(); for (const u of this.g.sel) if (!u.team && !u.isB && !u.dead && u.wq?.length) { const k = u.wq.map(q => q[0]).join(); ways.has(k) ? ways.get(k).push(u) : ways.set(k, [u]); }
    for (const L of ways.values()) {
      const mid = f => { let x = 0, z = 0; for (const u of L) { const p = f(u); x += p[0] / L.length; z += p[1] / L.length; } return [x, z]; }, go = L.filter(u => u.dest && (u.o === 'move' || u.o === 'amove')), W = L[0].wq; let p = mid(u => [u.x, u.z]);
      const leg = (q, c, a) => { const d = hyp(q[0] - p[0], q[1] - p[1]); if (d > 3) v.line(p[0] + (q[0] - p[0]) / d * 1.2, p[1] + (q[1] - p[1]) / d * 1.2, q[0] - (q[0] - p[0]) / d * 1.2, q[1] - (q[1] - p[1]) / d * 1.2, .2, c, a, 1); v.ring(q[0], q[1], .7, .16, c, a); v.ring(q[0], q[1], 0, .3, c, a); p = q; };
      if (go.length === L.length) leg(mid(u => u.dest), COL[L[0].o], .6); W.forEach((q, i) => leg(mid(u => [u.wq[i][1], u.wq[i][2]]), COL[q[0]] || COL.move, .85));
    }
  }

  // ---- the war beyond the edge: when it is quiet here, a far rumble now and then; at night its light runs over the ground first
  tick(dt) {
    const G = this.g, s = G.sim, w = G.world; let p = 0;
    if (this.beats.length) { for (const b of this.beats) b.t += dt; this.beats = this.beats.filter(b => b.t < .3); for (const b of this.beats) if (b.t > 0) p = Math.max(p, b.p * (b.t < .06 ? b.t / .06 : Math.max(0, 1 - (b.t - .06) / .18))); }
    if (p !== this.glow) { this.glow = p; w.farLight?.(p, this.cold); }
    if (s.t < 20 || s.alerts?.length || s.siren || s.ended || (this.far -= dt) > 0) return; this.far = 14 + Math.random() * 16; if (s.heat > .12) return;      // from there on the ambience has its own
    let b = null, bd = 1e9; for (const e of s.ents) if (e.team === 1 && e.isB && !e.dead) { const d = hyp(e.x - G.c.x, e.z - G.c.z); if (d < bd) { bd = d; b = e; } }
    const S = Math.sin(G.c.yaw), C = Math.cos(G.c.yaw), pan = b ? clamp(((b.x - G.c.x) * C - (b.z - G.c.z) * S) / (bd || 1), -1, 1) * .8 : Math.random() * 1.4 - .7, late = .6 + Math.random();
    G.audio.farWar?.(.05 + Math.random() * .02, pan, late); if (w.env.lights > .5 && !calm.matches) { this.cold = 0; for (let i = 0, t = 0, n = 2 + (Math.random() * 2 | 0); i < n; i++) { this.beats.push({ t: -t, p: .14 * (.6 + Math.random() * .4) }); t += .13 + Math.random() * .28; } }
  }
  /** Sounds of the battle pass here: an interception outside the picture lights the night from the side. */
  heard(n, x, z) { if (n !== 'intercept' || !this.g.world?.env || !(this.g.world.env.lights > .5) || calm.matches || this.beats.length || hyp(x - this.g.c.x, z - this.g.c.z) < 1.2 * this.g.c.d) return; this.cold = 1; this.beats.push({ t: 0, p: .1 }); }

  // ---- the health bar: what was lost just now stays pale for a moment
  ghost(e, f) {
    const M = this.bars ||= new WeakMap(), n = this.now; let q = M.get(e); if (!q) M.set(e, q = { v: f, at: 0, n }); const dt = n - q.n; q.n = n;
    if (f >= q.v || dt > 1) { q.v = f; q.at = 0; return f; } q.at ||= n; if (n - q.at > .35) q.v = Math.max(f, q.v - dt * 1.6); return q.v;
  }
}

/** How bright a unit flashes when it is hit: 1 is nothing. Only a loss that counts, at most three times a second; at night less, or it would glow. */
export function blow(o, e, t, dark) {
  if (o.bh === undefined || e.hp > o.bh || t - o.bs > .25) { if (o.bh - e.hp >= e.mhp * .03 && !(t - o.bt < .35)) o.bt = t; o.bh = e.hp; o.bs = t; } else if (o.bh - e.hp >= e.mhp * .03 && !(t - o.bt < .35)) { o.bt = t; o.bh = e.hp; }
  const q = (t - o.bt) / .11; return q >= 0 && q < 1 ? Math.min(dark ? 1.6 : 2.1, 1 + 1.1 * (1 - q)) : 1;
}
