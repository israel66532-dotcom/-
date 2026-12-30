// The civil airport near Tel Aviv (country map only): runway, apron, hall and tower, airliners of an invented company that come and go in quiet times.
// Planes take off to the west and turn north over the sea; they arrive from the sea and land to the east. One movement at a time uses the runway.
// While the sirens sound nobody takes off, arriving planes circle over the sea, and after the all-clear the traffic returns slowly. Only a picture:
// the rules know no airliner, so none can be aimed at, hit or lost.
import * as THREE from 'three';
import { merge, box, cyl } from './life-folk.js';
import * as MODELS from './models.js';

/** the closed ground of the airport and its lines (the same numbers are used by the ground and by the rules) */
export const AIRPORT = { x0: 256, x1: 342, z0: 393, z1: 421, run: 396.5, taxi: 402.5, stand: 411.4, hall: [300, 418.9], tower: [333, 417.6], stands: [275, 288, 301, 314, 327] };
const A = AIRPORT, PI = Math.PI, hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random, SCALE = .93, UP = .06;
const ease = t => t * t * (3 - 2 * t), angd = (a, b) => { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return d; };

// ---------- the ground: all flat work and the small things in one geometry ----------
function field() {
  const L = [], rect = (x0, z0, x1, z1, y, c, s = 6) => L.push([box(x1 - x0, .05, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2), c, s]), W = 0xe9e7df, Y = 0xe8b92c, AS = 0x33363a, CO = 0x8e8b82, r = A.run, t = A.taxi;
  rect(259, r - 3, 341, r + 3, UP, AS); rect(262, t - 1.7, 339, t + 1.7, UP - .01, 0x3b3e42); for (const x of [264, 337]) rect(x - 2, r, x + 2, t, UP - .015, 0x3b3e42); rect(300, r, 304, t, UP - .015, 0x3b3e42);
  rect(266, 406, 336, 416.4, UP - .02, CO, 2); for (const x of A.stands) { rect(x - 1.5, t, x + 1.5, 407, UP - .012, 0x3b3e42); rect(x - .1, t, x + .1, 414.6, UP + .03, Y, 0); rect(x - 1.1, 414.5, x + 1.1, 414.7, UP + .03, Y, 0); for (const o of [-6.1, 6.1]) for (let z = 407; z < 415; z += 1.6) rect(x + o - .07, z, x + o + .07, z + .8, UP + .03, W, 0); }
  for (const o of [-2.75, 2.65]) rect(259.5, r + o, 340.5, r + o + .1, UP + .03, W, 0); for (let x = 272; x < 328; x += 4) rect(x, r - .09, x + 2.1, r + .09, UP + .03, W, 0);
  for (const [x, d] of [[260.4, 1], [339.6, -1]]) for (let i = 0; i < 6; i++) { const z = r - 2.3 + i * .84; rect(Math.min(x, x + d * 3.6), z, Math.max(x, x + d * 3.6), z + .42, UP + .03, W, 0); } for (const x of [269, 328]) for (const o of [-1.7, .9]) rect(x, r + o, x + 3, r + o + .8, UP + .03, W, 0);
  rect(264, t - .07, 337, t + .07, UP + .03, Y, 0); for (const x of [264, 337, 302]) rect(x - .07, r, x + .07, t, UP + .03, Y, 0); rect(266, 405.9, 336, 406.05, UP + .03, 0xc23a2a, 0);
  // lamps: white along the runway, blue along the taxiway, green and red at the ends; brighter in the dark
  for (let x = 261; x <= 340; x += 5) for (const o of [-3.2, 3.2]) L.push([box(.16, .16, .16, x, .05, r + o), 0xfff3cf, 3, -2.4], [box(.12, .12, .12, x, .05, r + o), 0xfff3cf, 3, .4]); for (let x = 267; x < 336; x += 6) L.push([box(.16, .18, .16, x, .05, t - 1.95), 0x3f74ff, 3, -2.2]);
  for (let i = 0; i < 7; i++) for (const [x, c] of [[258.8, 0x46e070], [341.2, 0xff4330]]) L.push([box(.2, .2, .2, x, .05, r - 2.7 + i * .9), c, 3, -2.6]);
  // the frame of the name board between the two halves of the hall
  for (const o of [-3, 3]) L.push([box(.2, 5.8, .2, A.hall[0] + o, 0, A.hall[1]), 0x50575c, 1]); L.push([box(6.5, 1.7, .16, A.hall[0], 4.05, A.hall[1]), 0x0f8fa6, 0]);
  // masts over the apron and the windsock
  for (const x of [268.5, 294.5, 320.5]) L.push([cyl(.07, .11, 6.6, x, 0, 416.2, 6), 0xb9bdc0, 1], [box(1.6, .16, .4, x, 6.5, 416), 0xdfe2e3, 0], [box(1.4, .06, .3, x, 6.42, 415.9), 0xfff0cc, 3, -3]); L.push([cyl(.05, .06, 3, 262, 0, 406, 6), 0xe9e4d6, 1], [new THREE.CylinderGeometry(.12, .34, 1.7, 8, 1, true).rotateZ(PI / 2).translate(262.9, 2.8, 406), 0xf07a22, 5]);
  // a light fence all round, open at the gate behind the hall: this is a civil place, no wall and no wire
  const run = (x0, z0, x1, z1) => { const l = hyp(x1 - x0, z1 - z0), n = Math.round(l / 3), h = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) L.push([box(.08, 1.25, .08, x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n), 0xe4e6e2, 1]); for (const y of [.35, .75, 1.15]) L.push([box(l, .045, .04, (x0 + x1) / 2, y, (z0 + z1) / 2, h), 0xe4e6e2, 1]); };
  run(A.x0 + .4, A.z0 + .3, A.x1 - .4, A.z0 + .3); run(A.x0 + .4, A.z0 + .3, A.x0 + .4, A.z1); run(A.x1 - .4, A.z0 + .3, A.x1 - .4, A.z1); run(A.x0 + .4, A.z1, 281, A.z1); run(319, A.z1, A.x1 - .4, A.z1);
  return merge(L);
}
const LAMPS = { nav: () => merge([[box(.14, .12, .2, -4.45, 1.55, -1.25), 0xff2a1c, 3, 2], [box(.14, .12, .2, 4.45, 1.55, -1.25), 0x28ff5a, 3, 2], [box(.12, .12, .12, 0, 1.6, -4.75), 0xffffff, 3, 1.2]]), blink: () => merge([[box(.2, .12, .2, 0, 2.02, -.2), 0xff2418, 3, 3], [box(.2, .1, .2, 0, .5, -.2), 0xff2418, 3, 3]]), beam: () => merge([[box(.3, .16, .12, -.95, 1.0, .5), 0xfff6dc, 3, 3.2], [box(.3, .16, .12, .95, 1.0, .5), 0xfff6dc, 3, 3.2]]),
  stairs: () => { const L = [[box(1, .3, 2.4, 0, .1, -.2), 0xf2efe6, 0]]; for (let i = 0; i < 7; i++) L.push([box(.8, .12, .36, 0, .3 + i * .2, 1.05 - i * .33), i & 1 ? 0xd7dad8 : 0x18a0b8, 0]); return merge(L); }, cart: () => merge([[box(.9, .5, 1.3, 0, .2, 1.6), 0xf2b417, 0], [box(.8, .5, .1, 0, .7, 1.9), 0x20262c, 3], [box(1, .16, 1.5, 0, .3, 0), 0x767c80, 1], [box(.4, .34, .6, -.22, .46, .3), 0x2a62b0, 5], [box(.4, .4, .5, .22, .46, -.2), 0xb03a2a, 5], [box(1, .16, 1.5, 0, .3, -1.8), 0x767c80, 1], [box(.5, .4, .7, 0, .46, -1.8), 0x3a3d42, 5]]) };
// the company's colours are laid over the white model: fin and engines turquoise, a sand-coloured edge on the fin
function livery(g) { const p = g?.attributes.position, c = g?.attributes.color; if (!c) return g; for (let i = 0; i < p.count; i++) { const X = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); if (X < .3 && y > 1.62 && z < -2.9) c.setXYZ(i, ...(y > 2.62 ? [1, .55, .16] : [.03, .42, .55])); else if (X > .95 && X < 2 && y < .92 && y > .2 && z > -.9 && z < 1.6) c.setXYZ(i, .05, .5, .62); } c.needsUpdate = true; return g; }
const PARTS = { plane: 'air_plane', hall: 'air_hall', tower: 'air_tower' };

// ---------- a course through given points: place, heading and bend at a distance ----------
function course(P) {
  const c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = P.length * 40, Q = c.getPoints(n), D = [0]; for (let i = 1; i <= n; i++) D.push(D[i - 1] + Q[i].distanceTo(Q[i - 1])); const len = D[n], o = {};
  const at = s => { s = clamp(s, 0, len - 1e-3); let a = 0, b = n; while (b - a > 1) { const m = a + b >> 1; if (D[m] <= s) a = m; else b = m; } const k = (s - D[a]) / (D[b] - D[a] || 1); o.x = Q[a].x + (Q[b].x - Q[a].x) * k; o.z = Q[a].z + (Q[b].z - Q[a].z) * k; return o; };
  const find = (x, z) => { let b = 0, bd = 1e9; Q.forEach((q, i) => { const d = hyp(q.x - x, q.z - z); if (d < bd) { bd = d; b = i; } }); return D[b]; };
  const dir = s => { const a = at(clamp(s - .7, 0, len)), x = a.x, z = a.z, b = at(clamp(s + .7, 0, len)); return Math.atan2(b.x - x, b.z - z); };
  return { len, at, dir, find, bend: s => angd(dir(s - 3), dir(s + 3)) / 6 };
}
const OUT = course([[330, A.run], [290, A.run], [250, A.run], [205, A.run], [165, 393], [128, 372], [106, 330], [100, 270], [108, 190], [118, 90], [122, -40], [122, -120]]), IN = course([[-150, 560], [-60, 522], [40, 470], [110, 425], [158, 402], [200, A.run], [250, A.run], [300, A.run], [322, A.run], [331, 397], [336.2, 399.3], [333, 402.1], [326, A.taxi]]);
const LIFT = OUT.find(278, A.run), DOWN = IN.find(273, A.run), JOIN = IN.find(128, 417), RIM = 34;

/** x: { world, sim, bat, C, seen, stand } */
export function createAirport(x) {
  const { world, sim, bat, C, seen } = x, H = world.heightAt, y0 = H((A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2), geo = {}, lots = {}, planes = []; let quiet = 5, wait = 6 + R() * 6, turn = 0;
  for (let i = A.x0 + 3; i < A.x1; i += 7) for (let j = A.z0 + 3; j < A.z1; j += 7) world.clearDecor?.(i, j, 5.2);
  const draw1 = (k, M, c = [1, 1, 1]) => { let g = geo[k]; if (g === undefined) { g = null; try { g = k === 'field' ? field() : PARTS[k] ? k === 'plane' ? livery(MODELS.buildProp(PARTS[k])) : MODELS.buildProp(PARTS[k]) : LAMPS[k](); } catch {} geo[k] = g; } if (g) bat.push(lots[k] ||= bat.make(g, world.unitMat, 4), M, c[0], c[1], c[2]); };
  // some stand at the hall from the beginning; two stands are kept free for those that arrive
  A.stands.forEach((s, i) => { if (i !== 1 && i !== 4) planes.push({ st: 'park', stand: i, t: 20 + i * 25, x: s, z: A.stand, y: 0, h: 0, p: 0, b: 0, v: 0 }); });
  const danger = () => { for (const a of sim.alerts || []) if (hyp(a.x - 300, a.z - 405) < 100) return true; return false; };
  const freeStand = () => { const L = A.stands.map((_, i) => i).filter(i => !planes.some(p => p.stand === i)); return L.length ? L[R() * L.length | 0] : -1; };
  const busy = () => planes.some(p => ['push', 'taxi', 'line', 'out'].includes(p.st) && !(p.st === 'out' && p.s > LIFT + 70) || p.st === 'in' && p.s > JOIN - 5 || p.st === 'gate');      // the runway belongs to one
  const go = (p, v, a, dt) => { p.v += clamp(v - p.v, -a * dt, a * dt); p.s += p.v * dt; };
  const follow = (p, c, dt, fly) => { const q = c.at(p.s); p.x = q.x; p.z = q.z; p.h = c.dir(p.s); const b = fly ? clamp(-c.bend(p.s) * p.v * p.v * .12, -.42, .42) : 0; p.b += (b - p.b) * Math.min(1, dt * .9); };
  function begin(k) {
    if (k === 'out') { const L = planes.filter(p => p.st === 'park' && p.t <= 0); if (!L.length) return false; const p = L[R() * L.length | 0]; p.st = 'push'; p.t = 0; return true; }
    const s = freeStand(); if (s < 0) return false; planes.push({ st: 'in', stand: s, s: 0, v: 17, x: -150, z: 560, y: 40, h: 1, p: 0, b: 0, t: 0 }); return true;
  }
  function step(p, dt, bad) {
    const X = A.stands[p.stand]; p.t += p.st === 'park' ? -dt : dt;
    if (p.st === 'push') { const k = clamp(p.t / 9, 0, 1), e = ease(k); p.z = A.stand + (A.taxi - A.stand) * e; p.x = X; p.h = PI / 2 * ease(clamp((k - .42) / .58, 0, 1)); p.v = 0; if (k >= 1) { p.st = 'taxi'; p.t = 0; p.s = 0; p.c = course([[X, A.taxi], [Math.min(X + 4, 331), A.taxi], [332.5, A.taxi], [336.6, 400.4], [334.6, 397.2], [330, A.run]]); } }
    else if (p.st === 'taxi') { go(p, bad ? 0 : Math.min(3.6, .5 + Math.sqrt(Math.max(0, p.c.len - p.s)) * 1.1), 1, dt); follow(p, p.c, dt); if (p.s >= p.c.len - .15) { p.st = 'line'; p.t = 0; p.v = 0; } }
    else if (p.st === 'line') { p.h = -PI / 2; if (bad) p.t = 0; else if (p.t > 3) { p.st = 'out'; p.s = 0; p.stand = -1; p.t = 0; } }
    else if (p.st === 'out') {      // a long run, a soft rotation, a gentle climb
      if (bad && p.s < 14 && !p.fast) { go(p, 0, 3, dt); follow(p, OUT, dt); if (p.v < .1) p.v = 0; } else { p.fast = p.s > 14; go(p, p.s < LIFT ? 13.5 : 17.5, p.s < LIFT ? 1.75 : .8, dt); follow(p, OUT, dt, p.y > 3); }
      const d = p.s - LIFT; p.y = d <= 0 ? 0 : d < 60 ? d * d * .0014 : 5.04 + (d - 60) * .168 - Math.max(0, d - 220) * .07; p.p += ((d < -7 ? 0 : d < 8 ? .13 : .17 - Math.min(.1, Math.max(0, d - 130) * .0006)) - p.p) * Math.min(1, dt * 1.1); if (p.s >= OUT.len - 1) p.off = true;
    } else if (p.st === 'in' || p.st === 'hold') {
      if (p.st === 'in' && p.s < JOIN && p.s + p.v * dt >= JOIN && (bad || quiet < 7 || planes.some(o => o !== p && (o.st === 'in' && o.s >= JOIN || ['push', 'taxi', 'line', 'gate'].includes(o.st) || o.st === 'out' && o.s < LIFT + 60)))) { p.st = 'hold'; p.s = JOIN; p.a = 0; }      // round and round over the sea, always back to the same point
      if (p.st === 'hold') { const q = IN.at(JOIN), qx = q.x, qz = q.z, h = IN.dir(JOIN), nx = Math.cos(h), nz = -Math.sin(h); p.v += clamp(14 - p.v, -dt, dt); p.a += p.v * dt / RIM; const k = 1; p.x = qx + nx * RIM * (1 - Math.cos(p.a)) * k + Math.sin(h) * Math.sin(p.a) * RIM; p.z = qz + nz * RIM * (1 - Math.cos(p.a)) * k + Math.cos(h) * Math.sin(p.a) * RIM; p.h = h + p.a; p.b += (-.36 - p.b) * Math.min(1, dt * .9); p.y += (22 + p.lvl * 9 - p.y) * Math.min(1, dt * .3); p.p *= 1 - Math.min(1, dt);
        if (p.a >= PI * 2) { p.a -= PI * 2; if (!bad && quiet > 7 && !busy()) { p.st = 'in'; p.s = JOIN + p.a * RIM; } } return; }
      const d = DOWN - p.s; go(p, d > 60 ? 15.5 : d > 0 ? 11.5 : p.s < IN.len - 22 ? Math.max(3.2, 11.5 + d * .2) : 3, d > 0 ? 1 : 2.1, dt); follow(p, IN, dt, d > 16);
      const Y = d <= 0 ? 0 : d < 26 ? d * d * .0019 : 1.284 + (d - 26) * .0988; p.y += (Math.min(Y, 24 + p.lvl * 9) - p.y) * (d < 90 ? 1 : Math.min(1, dt * .6)); p.p += ((d > 26 ? .035 : d > -3 ? .1 : 0) - p.p) * Math.min(1, dt * (d > 0 ? 1.6 : .8));
      if (d <= 0 && !p.down) { p.down = true; const s = Math.cos(p.h), c = Math.sin(p.h); for (const o of [-.9, .9]) for (let i = 0; i < 3; i++) sim.fx?.smokePuff?.(p.x + s * o - c * i * .5, y0 + .25, p.z + c * o, .8 + i * .2, .12, 1.7, .5); }
      if (p.s >= IN.len - .3) { p.st = 'gate'; p.s = 0; p.c = course(X < 322 ? [[326, A.taxi], [X + 5, A.taxi], [X + 1.4, 403.4], [X, 406.6], [X, A.stand]] : [[326, A.taxi], [324.6, 403.2], [325.6, 406.4], [X, 408.6], [X, A.stand]]); }
    } else if (p.st === 'gate') { go(p, Math.min(3.2, .35 + Math.max(0, p.c.len - p.s) * .5), 1.2, dt); follow(p, p.c, dt); if (p.s >= p.c.len - .1) { Object.assign(p, { st: 'park', t: 70 + R() * 60, x: X, z: A.stand, h: 0, v: 0, y: 0, p: 0, b: 0, down: false }); } }
  }
  function update(dt) {
    const bad = danger(); quiet = bad ? 0 : quiet + dt; const night = sim.econ && (sim.econ.hour > 23.3 || sim.econ.hour < 4.7);
    if (bad) wait = Math.max(wait, 9 + R() * 8); else if ((wait -= dt) <= 0) { const inn = planes.filter(p => p.st === 'in' || p.st === 'hold').length; if (inn < 2 && turn % 2 && begin('in') || !busy() && !inn && !(turn % 2) && begin('out')) { turn++; wait = (night ? 90 : 34) + R() * 16; } else { wait = 4; if (!planes.some(p => p.st === 'park' && p.t <= 0) && !inn) turn |= 1; } }
    for (const p of planes) { p.lvl ??= planes.indexOf(p) % 2; step(p, dt, bad); } for (let i = planes.length - 1; i >= 0; i--) if (planes[i].off) planes.splice(i, 1);
  }
  const O = new THREE.Object3D(); O.rotation.order = 'YXZ'; const at = (X, y, Z, h = 0, p = 0, b = 0, sx = 1, sy = sx, sz = sx) => { O.position.set(X, y, Z); O.rotation.set(-p, h, b); O.scale.set(sx, sy, sz); O.updateMatrix(); return O.matrix; };
  const mast = new THREE.Vector3();
  function draw(t) {
    const here = seen(300, 407, 50) && C.h < 260;
    if (here) { draw1('field', at(0, y0, 0)); for (const d of [-8.3, 8.3]) draw1('hall', at(A.hall[0] + d, y0, A.hall[1], PI)); draw1('tower', at(A.tower[0], y0, A.tower[1])); x.board?.(at(A.hall[0], y0 + 4.9, A.hall[1] - .12, PI, 0, 0, 6.4, 1.6, 1), 'airport'); x.board?.(at(A.hall[0], y0 + 4.9, A.hall[1] + .12, 0, 0, 0, 6.4, 1.6, 1), 'airport'); }
    for (const p of planes) { if (!seen(p.x, p.z, 10 + p.y)) continue; const y = y0 + UP + p.y, M = at(p.x, y, p.z, p.h, p.p, p.b, SCALE).clone(), live = p.st !== 'park';
      draw1('plane', M); if (live) { draw1('nav', M); if ((t * .9 + p.lvl * .4) % 1 < .16) draw1('blink', M); if (p.st === 'out' || p.st === 'line' || p.st === 'in' && p.s > JOIN) draw1('beam', M); }
      else if (here && p.t > 12) { draw1('stairs', at(p.x + 1.75, y0 + UP, p.z + 2.9, PI / 2 + PI)); draw1('cart', at(p.x - 2.3, y0 + UP, p.z - .6, .25)); } }
  }
  return { planes, update, draw, y0, danger, dispose() { for (const k in geo) geo[k]?.dispose?.(); } };
}
