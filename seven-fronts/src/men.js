// Soldiers on foot. A squad is one entity of the sim and three men on screen, each with a place, a pace and a step of his own:
// - drill(): where the men go. They follow the squad with a little delay, keep a loose formation, round a corner one after the other
//   and turn on the spot with steps. Legs are driven by the way a man has really covered, so the feet stay where they are put down.
// - pose(): what his body does. Walk and run come from motion capture, standing, kneeling and firing are single poses; everything is
//   mixed from one into the other, bone by bone, and written into the bone texture.
// - manSkin(): the vertex shader part that reads that texture. All men of one model and level of detail stay one draw call.
// Only a picture: the sim knows nothing of it, and nothing here draws from its random numbers.
import * as THREE from 'three';
import { readRig, mixPose, clipPose, solve, skin } from './men-rig.js'; import { onRope } from './transport.js';
import { GEAR } from './men-fire.js'; import { wait, rouse } from './men-wait.js';

export const SQUAD = [[0, .75], [-.85, -.45], [.85, -.45]], WIDE = [[.1, 1.25], [-1.55, .1], [1.5, -.75]];   // WIDE: the large, finely made soldiers stand further apart, every man with a pose of his own
const TURN = [0, -.12, .3], CHUTE = 2.2, TAU = Math.PI * 2, ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, near = a => a - TAU * Math.round(a / TAU), go = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
const WALK = 2.9, RUN = 4.1;                                                       // units a second: up to here he walks, from here on he runs
const PACE = 180 / 120, SPREAD = 1.1;      // PACE: double steps a second; whoever is faster takes longer steps, not more of them. SPREAD: on the move they keep further apart

// who stands how, for squads in which every man has the same weapon: which of the three poses each place takes
const LOOKS = [[0, 1, 2], [1, 0, 1], [2, 1, 0], [1, 2, 0], [0, 2, 1], [1, 0, 2], [0, 1, 1]], hash = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
/** no two squads stand alike: the triangle is turned, mirrored and pulled a little out of shape. free: only for men who are not tied to a piece of equipment in their middle */
function vary(S, id, free) {
  if (S.length < 3) return S; const a = (hash(id, 11) - .5) * (free ? .9 : .2), s = Math.sin(a), c = Math.cos(a), f = free && hash(id, 12) < .5 ? -1 : 1, j = free ? .5 : .16;
  return S.map(([x, z], i) => { const X = x * f + (hash(id, 13 + i) - .5) * j, Z = z + (hash(id, 17 + i) - .5) * j; return [X * c + Z * s, Z * c - X * s]; });
}
/** what a squad model can do: { rig, own, rest, act } (rest and act: a pose for each of the three places) or, for the built-in models, whole shapes { stand, walk } */
export function squadPose(nodes, rig) {
  if (!rig) return null;
  // a man at rest and a man in a fight: the second one kneels, the third covers. A model may say otherwise: rest, act, men (1: somebody who is alone), carry (what each man carries while he walks)
  return { rig: readRig(rig), names: rig.b, nodes, own: true, S: rig.men === 1 ? [[0, 0]] : WIDE, rest: rig.rest || ['stand', 'kneel', 'guard'], act: rig.act || ['fire', 'kneel', 'guard'], carry: rig.carry || null };
}

// ---- the bones of all men on screen, two texels each: turn, then what to add and the size
const BONES = 21, ACROSS = 8, WIDTH = BONES * 2 * ACROSS;
const PARS = /* glsl */`
attribute vec4 aJ;
attribute vec4 aW;
attribute float aMan;
uniform highp sampler2D uBones;
void manSkin( inout vec3 p, inout vec3 n ) {
	int m = int( aMan + 0.5 ); ivec2 o = ivec2( ( m % ${ACROSS} ) * ${BONES * 2}, m / ${ACROSS} ); vec3 P = vec3( 0.0 ), N = vec3( 0.0 );
	for ( int i = 0; i < 4; i ++ ) {
		float w = aW[ i ]; if ( w <= 0.0 ) break;
		int j = int( aJ[ i ] + 0.5 ) * 2; vec4 q = texelFetch( uBones, o + ivec2( j, 0 ), 0 ), t = texelFetch( uBones, o + ivec2( j + 1, 0 ), 0 );
		P += w * ( t.w * ( p + 2.0 * cross( q.xyz, cross( q.xyz, p ) + q.w * p ) ) + t.xyz ); N += w * ( n + 2.0 * cross( q.xyz, cross( q.xyz, n ) + q.w * n ) );
	}
	p = P; n = normalize( N + vec3( 0.0, 1e-5, 0.0 ) );
}
`;
export class Bones {
  constructor(men = 64) { this.u = { value: null }; this.n = 0; this.size(men); this.dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }); this.patch(this.dm, true); }
  size(men) { const rows = Math.ceil(men / ACROSS), old = this.a; this.a = new Float32Array(WIDTH * rows * 4); if (old) this.a.set(old.subarray(0, Math.min(old.length, this.a.length))); this.cap = rows * ACROSS; this.u.value?.dispose(); const t = new THREE.DataTexture(this.a, WIDTH, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.u.value = t; }
  begin() { this.n = 0; }
  /** room for one more man: his number; the 8 numbers per bone go to this.a from at(number) */
  take() { if (this.n === this.cap) this.size(this.cap * 2); return this.n++; }
  at(i) { return ((i / ACROSS | 0) * WIDTH + i % ACROSS * BONES * 2) * 4; }
  end() { if (this.n) this.u.value.needsUpdate = true; }
  /** makes a material move its vertices with the bones (geometry with aJ, aW and, per instance, aMan) */
  patch(mat, depth) {
    const f = mat.onBeforeCompile, key = mat.customProgramCacheKey, u = this.u, own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
    mat.onBeforeCompile = function (sh, r) {
      if (f) f.call(this, sh, r); sh.uniforms.uBones = u; let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS);
      if (depth) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 mN = vec3( 0.0, 1.0, 0.0 ); manSkin( transformed, mN );');
      else v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 mP = position; manSkin( mP, objectNormal );').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mP;');
      sh.vertexShader = v;
    };
    mat.customProgramCacheKey = function () { return (own ? key.call(this) : '') + '|men'; }; if (!depth) { mat.userData.men = true; mat.userData.depth = this.dm; } return mat;
  }
  dispose() { this.u.value.dispose(); this.dm.dispose(); }
}

// ---- where the men are
/** Whoever runs faster does not take more steps but longer ones: he is in the air for longer. The feet on the ground keep the pace of the ground,
 *  only the time between two steps is stretched. Returns how much more way than usual belongs to this moment of the step; pace: double steps a second without it */
function float(R, m, pace) {
  if (m.run < .8 || pace <= PACE) return 1; const A = R.air ||= airOf(R), f = m.ph * A.n, i = f | 0, a = A.v[i % A.n] + (A.v[(i + 1) % A.n] - A.v[i % A.n]) * (f - i);
  return 1 + a * Math.min(A.most, (pace / PACE - 1) / A.mean) * (m.run * 5 - 4);
}
// how far both feet are off the ground, over one double step of the run: 0 he stands on one, 1 he flies
function airOf(R) {
  const n = 48, v = new Float32Array(n), M = new Float32Array(R.nb * 8), y = []; for (let i = 0; i < n; i++) { clipPose(R, QA, TA, R.run, i / n); solve(R, QA, TA, 1, 1, 0, M, 0); y.push(Math.min(...R.toes.map(b => { const o = b * 8, x = M[o], Y = M[o + 1], z = M[o + 2], w = M[o + 3], X = R.r[b * 3], q = R.r[b * 3 + 1], Z = R.r[b * 3 + 2], a = 2 * (Y * Z - z * q), c = 2 * (z * X - x * Z), d = 2 * (x * q - Y * X); return w * c + z * a - x * d + M[o + 5]; }))); }
  let sum = 0; for (let i = 0; i < n; i++) sum += v[i] = step(.018, .035, y[i]); return { n, v, mean: Math.max(.02, sum / n), most: 2.2 };
}
export function muster(e, P) {
  const G = GEAR[e.def.model || e.k] || null, free = !!P.rig && !!G && G.slots.length > 2, S = P.own ? vary(P.S || WIDE, e.id, free) : P.S || SQUAD, men = S.map((_, i) => { const r = Math.abs(Math.sin(e.id * 12.9898 + i * 78.233) * 43758.5453) % 1; return { i, slot: i, seed: r, s: .965 + .07 * (r * 7.31 % 1), w: 4.6 - i * .55, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, yr: 0, lean: 0, roll: 0, ph: (r + i * .37) % 1, g: 0, run: 0, visible: true, matrixWorld: new THREE.Matrix4(), kick: 0, duck: 0, bend: 0, ox: 0, oz: 0, kn: 0, ix: 0, iz: 0, gx: 0, gz: 0, hx: 0, hz: 0, way: 0, face: 0, act: '', pose: '', until: 0, rolls: 0, other: -1, lx: 0, ly: 0, ln: 0, tw: 0, hd: 0, nod: 0, sw: 0, low: 0, haste: 0, stay: false, name: '', rest: true, from: -1, to: -1, k: 1, buf: null, set: -1, size: 1 }; });
  return { men, S, no: e.id, idle: false, ready: null, since: -1e9, lookAt: -1e9, awake: -1e9, gear: G, look: free ? LOOKS[hash(e.id, 7) * LOOKS.length | 0] : LOOKS[0], wide: 1, hs: null, next: 0, turnNo: 0, lh: 0, ax: e.x, az: e.z, vx: 0, vz: 0, h: e.h, way: 0, f: -1, wait: 0 };
}
/** one frame of a squad: q from muster(), P its poses, wide: 1, more under parachutes; ground(x, z) -> height, frame: number of the frame (a squad that was out of sight takes its places at once).
 *  w: what is going on around them, { t: time of the sim, free(x, z): may a man stand there, help(e): who heals them, or null, eyes, room: see wait() }; left out, they only march */
export function drill(q, e, P, dt, ground, frame, w) {
  const rope = e.drop > 0 && e.rope, drop = e.drop > 0 && !rope, far = (e.x - q.ax) ** 2 + (e.z - q.az) ** 2 > 36, snap = q.f < 0 || frame - q.f > 20 || far; q.f = frame; const men = q.men, S = q.S, alive = Math.max(1, Math.ceil(e.hp / e.mhp * S.length)), aim = e.tgt ? e.th ?? e.h : null;
  // nothing to do: src/men-wait.js. ready: awake, the weapon up, but nobody to shoot at yet
  if (w && P.own) { if (far) q.idle = false; if (snap) { q.ax = e.x; q.az = e.z; q.h = e.h; } wait(q, e, P, dt, w, snap, aim === null && !(e.drop > 0) && !e.chute && (snap ? !(e.sp > .2) : Math.hypot(q.vx, q.vz) < .4 && !(e.sp > .2)), snap ? e.sp > .2 : Math.hypot(q.vx, q.vz) > .7); }
  const ready = aim === null ? q.ready : null; if (!q.idle && w) for (const m of men) rouse(m, dt, w.t, !!ready);
  if (snap || drop) {
    const k = drop ? CHUTE : 1, s = Math.sin(e.h), c = Math.cos(e.h), v = drop ? 0 : e.sp || 0; q.ax = e.x; q.az = e.z; q.h = e.h; q.vx = s * v; q.vz = c * v;
    for (const m of men) { const [ox, oz] = S[m.slot], b = v > .6 ? 1 : 0; m.x = e.x + (c * ox + s * oz) * k; m.z = e.z + (c * oz - s * ox) * k; m.h = b ? e.h : (aim ?? e.h + (P.own ? TURN[m.slot] : 0)); m.vx = q.vx; m.vz = q.vz; m.g = b; m.run = v > (WALK + RUN) / 2 ? 1 : 0; m.yr = m.lean = m.roll = 0; if (q.idle) { m.x = q.ax + m.ix; m.z = q.az + m.iz; m.h = m.face; } }
  } else if (dt > 0) {
    // the squad's own place runs a little behind the sim's and comes to rest softly
    const a = 1 - Math.exp(-dt * 5), bx = (e.x - q.ax) * a, bz = (e.z - q.az) * a; q.ax += bx; q.az += bz; q.vx = bx / dt; q.vz = bz / dt; const v = Math.hypot(q.vx, q.vz); q.way += v * dt;
    const to = v > .7 ? Math.atan2(q.vx, q.vz) : q.h, d = near(to - q.h);   // a squad that stands keeps its places: only the men turn to the target
    if (Math.abs(d) > 1.75 && v > .7 && S.length === 3) {                                              // back the way they came: nobody walks round the others, the places are given out anew
      q.h = to; const s = Math.sin(to), c = Math.cos(to); let best = null, bd = 1e9; for (const o of ORDERS) { let l = 0; for (let i = 0; i < 3; i++) { const p = S[o[i]]; l += (q.ax + c * p[0] + s * p[1] - men[i].x) ** 2 + (q.az + c * p[1] - s * p[0] - men[i].z) ** 2; } if (l < bd - .01) { bd = l; best = o; } } men.forEach((m, i) => { m.slot = best[i]; });
    } else q.h = near(q.h + d * (1 - Math.exp(-dt * (v > .7 ? 3 : 1.6))));
    if (P.own) q.wide = go(q.wide, v > .7 ? SPREAD : 1, dt * .33); if (w) alarm(q, e, w, v, aim);
    const s = Math.sin(q.h), c = Math.cos(q.h), n = Math.ceil(dt / .02), t = dt / n, top = Math.max(3.2, (e.def.sp || 5) * 1.25);
    for (const m of men) {
      const hot = under(q, m, w); m.kick *= Math.exp(-dt * 14); m.duck *= Math.exp(-dt * 6);
      const [ox, oz] = S[m.slot], A = q.way * .19 + m.seed * 40, wx = ox * q.wide + Math.sin(A) * .24, wz = oz * q.wide + Math.sin(A * .77 + 2) * .34, bx = q.ax + c * wx + s * wz, bz = q.az + c * wz - s * wx; if (m.stay) { m.stay = false; m.ox = m.x - bx; m.oz = m.z - bz; }
      const px = q.idle ? q.ax + m.ix : bx + m.ox, pz = q.idle ? q.az + m.iz : bz + m.oz, still = v < .2 && (px - m.x) ** 2 + (pz - m.z) ** 2 < .16, vx0 = m.vx, vz0 = m.vz;
      for (let i = 0; i < n; i++) {
        const W = m.w; let fx = still ? -m.vx * 9 : W * W * (px - m.x) + 2 * W * (q.vx - m.vx), fz = still ? -m.vz * 9 : W * W * (pz - m.z) + 2 * W * (q.vz - m.vz); const f = Math.hypot(fx, fz) || 1; let F = f > 16 ? 16 / f : 1;
        if (v > .7) { const cs = (fx * Math.sin(m.h) + fz * Math.cos(m.h)) / f; if (cs < .3 && fx * m.vx + fz * m.vz > -.2) F *= Math.max(.08, cs + .7); } fx *= F; fz *= F;      // first he turns, then he runs: nobody glides away backwards or sideways
        m.vx += fx * t; m.vz += fz * t; const u = Math.hypot(m.vx, m.vz); if (u > top) { m.vx *= top / u; m.vz *= top / u; } m.x += m.vx * t; m.z += m.vz * t;
      }
      // he faces the way he goes; what is only a step or two he takes without turning round
      const sp = Math.hypot(m.vx, m.vz), going = m.going = sp > (m.going ? .7 : 1.1), want = v > .7 && sp < 2.4 ? to : going ? Math.atan2(m.vx, m.vz) : aim !== null ? aim + (P.own ? (m.seed - .5) * .16 : 0) : q.idle ? m.face : ready ? Math.atan2(ready.x - m.x, ready.z - m.z) + (m.seed - .5) * .5 : q.h + (P.own ? TURN[m.slot] + (m.seed - .5) * .5 : 0), dh = near(want - m.h), fast = v > .7 || m.haste > 0 ? 10 : q.idle && !going ? 2.4 : 6.5, yr = clamp(dh * (going || v > .7 ? 9 : m.haste > 0 ? 14 : 5), -fast, fast); m.yr += (yr - m.yr) * (1 - Math.exp(-dt * 14)); if (Math.abs(m.yr * dt) > Math.abs(dh)) m.yr = dh / dt; m.h = near(m.h + m.yr * dt);
      const sh = Math.sin(m.h), ch = Math.cos(m.h), along = m.vx * sh + m.vz * ch, acc = ((m.vx - vx0) * sh + (m.vz - vz0) * ch) / dt; m.lean += (clamp(acc * .012, -.08, .07) - m.lean) * (1 - Math.exp(-dt * 7)); m.bend += (clamp(acc * .006, 0, .05) + (hot && going ? .1 : 0) - m.bend) * (1 - Math.exp(-dt * 7)); m.roll += (clamp(-m.yr * sp * .009, -.13, .13) + m.sw * (1 - m.g) - m.roll) * (1 - Math.exp(-dt * 7));
      // walk or run, and how much of it; the step follows the ground covered
      if (P.rig) {
        const turn = going ? 0 : step(.8, 2.6, Math.abs(m.yr)) * .4, R = P.rig; m.g = go(m.g, Math.max(step(.12, 1.5, sp), turn), dt * 5); m.run = go(m.run, step(WALK, RUN, sp), dt * 6);
        const L = (R.walk.stride + (R.run.stride - R.walk.stride) * m.run) * m.s, on = Math.max(.3, m.g); const by = clamp(Math.abs(along) < sp * .5 && !going ? sp : along, -9, 9) * dt / (L * on) / 3; for (let i = 0; i < 3; i++) m.ph = (m.ph + by / float(R, m, sp / (L * on)) + 4) % 1; if (turn && sp < .5) m.ph = (m.ph + dt * 1.25) % 1;
      } else { m.g = sp > .5 ? 1 : 0; m.ph = (m.ph + sp * dt / 2.2) % 1; }
    }
  }
  // the weapon the squad is there for is not lost with the man who had it: the one who is left takes it up
  const G = q.gear; if (G && G.slots.length < men.length && !men.some(m => m.i < alive && G.slots.includes(m.slot))) { const l = men.find(m => m.slot === G.slots[0]), z = men[0].slot; if (l) { men[0].slot = l.slot; l.slot = z; } }
  for (const m of men) {
    // whoever comes back to the squad gets up where he lay, or runs in from the medic or from behind; he is not suddenly there
    if (m.i < alive && !m.visible && !snap && !drop && w) { const h = w.help?.(e), x = h ? h.x : m.x - Math.sin(q.h) * 3.5, z = h ? h.z : m.z - Math.cos(q.h) * 3.5; if (!w.free || w.free(x, z)) { m.kn = w.t + .5; m.to = -1; m.x = x; m.z = z; m.vx = m.vz = 0; m.h = Math.atan2(q.ax - x, q.az - z); m.g = 0; } }
    m.visible = m.i < alive; m.y = drop ? e.y : ground(m.x, m.z);
    // on the rope one after the other: each comes down at its foot and runs out to his place from there
    if (rope) { const w = onRope(e, m.i); if (w === null) { m.visible = false; m.x = rope[0]; m.z = rope[1]; } else if (w > 0) { m.x = rope[0]; m.z = rope[1]; m.y = ground(m.x, m.z) + w * 8.4; m.vx = m.vz = m.g = m.run = m.lean = m.roll = 0; m.h = e.h; } } if (!m.visible) continue;
    if (P.rig) {
      const R = P.rig, own = q.idle ? m.pose : (aim !== null || ready ? P.act : P.rest)[q.look[m.slot] ?? m.slot], name = m.name = (under(q, m, w) || w && m.kn > w.t) && R.pose.kneel !== undefined && R.set.kneel === R.set[own] ? 'kneel' : own, to = R.pose[name]; if (m.to !== to) { if (m.to < 0 || snap) { m.from = m.to = to; m.k = 1; } else { keep(R, m); m.to = to; m.k = 0; } } if (m.k < 1) m.k = Math.min(1, m.k + dt / .32);
      // another weapon: the old one is put away, then the new one is there
      m.gait = m.gait ? m.g > .3 : m.g > .55; const set = m.gait ? P.carry?.[m.slot] ?? R.walk.set : R.set[name]; if (m.set < 0 || snap) { m.set = set; m.size = 1; } if (m.set !== set) { if ((m.size -= dt * 8) <= 0) { m.set = set; m.size = 0; } } else if (m.size < 1) m.size = Math.min(1, m.size + dt * 8);
    }
    place(m);
  }
}
// ---- what a fight does to them
// is he one of those who have got down by now? They do not all do it at once
const under = (q, m, w) => !!w && q.hs !== null && w.t - q.hs > m.seed * .35;
function alarm(q, e, w, v, aim) {
  const t = w.t, S = q.S, hit = e.hitT ?? -9; if (t - hit < 4) q.hs ??= t; else q.hs = null;
  if (hit !== q.lh) { if (hit - q.lh > .45 && t - hit < .3) { const m = q.men[++q.turnNo % q.men.length]; m.duck = .12; m.roll += m.seed > .5 ? .08 : -.08; } q.lh = hit; }
  // a squad in a fight is not three statues: from time to time one man changes his place, two or three steps, while the others go on firing
  if (aim === null || v > .7) { if (v > .7) for (const m of q.men) m.ox = m.oz = 0; q.next = t + 1.5 + q.men[0].seed * 2; return; }
  if (v > .2 || !q.gear || q.gear.hold || q.men.length < 3 || !e.tgt || e.tgt.dead || t < q.next) return; const n = ++q.turnNo, r = Math.abs(Math.sin(n * 12.9898 + e.id * 4.1) * 43758.5453) % 1, r2 = r * 17.3 % 1; q.next = t + 2.2 + r * 1.6;
  const m = q.men[n % 3], s = Math.sin(q.h), c = Math.cos(q.h), at = o => [q.ax + c * S[o.slot][0] + s * S[o.slot][1] + o.ox, q.az + c * S[o.slot][1] - s * S[o.slot][0] + o.oz]; if (!m.visible || q.gear.slots.length < 3 && m.slot === 1) return;
  const f = -.5 + r * 1.9, d = (r2 < .5 ? -1 : 1) * (.7 + r2), ox = m.ox, oz = m.oz; m.ox = Math.sin(aim) * f + Math.cos(aim) * d; m.oz = Math.cos(aim) * f - Math.sin(aim) * d; const l = Math.hypot(m.ox, m.oz), k = l > 2 ? 2 / l : 1; m.ox *= k; m.oz *= k;
  const [x, z] = at(m); if (w.free && !w.free(x, z) || q.men.some(o => { if (o === m) return false; const p = at(o); return Math.hypot(p[0] - x, p[1] - z) < 1.5; })) { m.ox = ox; m.oz = oz; return; } m.kn = t + 2;
}
// turn about the heading, then lean and roll, size: straight into the matrix
function place(m) {
  const s = Math.sin(m.h), c = Math.cos(m.h), a = Math.sin(m.lean), b = Math.cos(m.lean), p = Math.sin(m.roll), o = Math.cos(m.roll), k = m.s * (m.big || 1), M = m.matrixWorld.elements;
  M[0] = (c * o + s * a * p) * k; M[1] = b * p * k; M[2] = (c * a * p - s * o) * k; M[3] = 0; M[4] = (s * a * o - c * p) * k; M[5] = b * o * k; M[6] = (s * p + c * a * o) * k; M[7] = 0; M[8] = s * b * k; M[9] = -a * k; M[10] = c * b * k; M[11] = 0; M[12] = m.x; M[13] = m.y; M[14] = m.z; M[15] = 1;
}

// ---- what the body does
const QA = new Float32Array(BONES * 4), TA = new Float32Array(9), QB = new Float32Array(BONES * 4), TB = new Float32Array(9), QC = new Float32Array(BONES * 4), TC = new Float32Array(9);
function still(R, m, Q, T) { if (m.k >= 1) return false; const u = m.k * m.k * (3 - 2 * m.k); if (m.from >= 0) mixPose(Q, T, R.q, R.t, m.from, R.q, R.t, m.to, u, R.nq); else mixPose(Q, T, m.buf.q, m.buf.t, 0, R.q, R.t, m.to, u, R.nq); return true; }
// the pose he is in now becomes the one he starts from
function keep(R, m) { if (m.k >= 1) { m.from = m.to; return; } still(R, m, QC, TC); m.buf ||= { q: new Float32Array(R.nq), t: new Float32Array(9) }; m.buf.q.set(QC); m.buf.t.set(TC); m.from = -1; }
function bow(Q, b, yaw, nod) {      // turns bone b, seen from its parent: about the upright first, then forward
  const i = b * 4, s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), S = Math.sin(nod / 2), C = Math.cos(nod / 2), X = c * S, Y = s * C, Z = -s * S, W = c * C, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3];
  Q[i] = W * x + X * w + Y * z - Z * y; Q[i + 1] = W * y - X * z + Y * w + Z * x; Q[i + 2] = W * z + X * y - Y * x + Z * w; Q[i + 3] = W * w - X * x - Y * y - Z * z;
}
// arms and weapon turn together about the line through the shoulders, so the hands stay on the weapon
function lower(R, Q, T, a) {
  const [l, r] = R.arms, c = R.chest * 3, y = (R.r[l * 3 + 1] + R.r[r * 3 + 1]) / 2 - R.r[c + 1], z = (R.r[l * 3 + 2] + R.r[r * 3 + 2]) / 2 - R.r[c + 2], S = Math.sin(a), C = Math.cos(a), u = T[4] - y, v = T[5] - z;
  bow(Q, l, 0, a); bow(Q, r, 0, a); bow(Q, R.gun, 0, a); T[4] = y + C * u - S * v; T[5] = z + S * u + C * v;
}
/** writes the bones of one man; time: for his breath. Returns his number in the texture */
export function pose(B, P, m, time) {
  const R = P.rig, n = B.take(), o = B.at(n), g = m.g * m.g * (3 - 2 * m.g); let Q = QA, T = TA;
  if (g > 0) { if (m.run <= 0) clipPose(R, QA, TA, R.walk, m.ph); else if (m.run >= 1) clipPose(R, QA, TA, R.run, m.ph); else { clipPose(R, QA, TA, R.walk, m.ph); clipPose(R, QB, TB, R.run, m.ph); mixPose(QA, TA, QA, TA, 0, QB, TB, 0, m.run, R.nq); } }
  if (g < 1) { const mid = still(R, m, QC, TC), q = mid ? QC : R.q, t = mid ? TC : R.t, f = mid ? 0 : m.to; mixPose(QA, TA, q, t, f, g > 0 ? QA : q, g > 0 ? TA : t, g > 0 ? 0 : f, g, R.nq); }
  // what he does with his chest and his head by himself: turned to the side, bent forward; the weapon goes with the chest
  if (m.tw || m.hd || m.nod) { const k = 1 - .7 * g; bow(Q, R.chest, m.tw * k, m.nod * k); bow(Q, R.head, m.hd * k, -m.nod * .5 * k); }
  if (m.low > .01 && g < 1) lower(R, Q, T, m.low * (1 - g));
  solve(R, Q, T, m.size, m.size, (1 - g) * Math.sin(time * (1.3 + m.seed * .4) + m.seed * 40) * .009 - m.kick + m.duck + m.bend, B.a, o); return n;
}
/** the limp body of a man who falls: from the pose he was hit in (keepsake) into loose limbs, k 0..1. Writes his bones, returns his number in the texture */
export function keepsake(P, m) { const R = P.rig, s = { q: new Float32Array(R.nq), t: new Float32Array(9) }, g = m.g * m.g * (3 - 2 * m.g); if (g > .5) clipPose(R, s.q, s.t, m.run > .5 ? R.run : R.walk, m.ph); else if (m.to >= 0) mixPose(s.q, s.t, R.q, R.t, m.to, R.q, R.t, m.to, 0, R.nq); s.set = m.set; return s; }
const JOINT = { lUpperarm: 1, rUpperarm: 1, lForearm: 1, rForearm: 1, lThigh: 1, rThigh: 1, lCalf: 1, rCalf: 1, head: 1 };
export function limp(B, P, s, k, names, back) {
  const R = P.rig, n = B.take(), o = B.at(n), u = k * k * (3 - 2 * k), q = QB, t = TB; q.fill(0); for (let b = 0; b < R.nb; b++) q[b * 4 + 3] = 1; t.set(s.t); for (let i = 0; i < 3; i++) t[i] = R.r[i];
  names.forEach((b, i) => { if (!JOINT[b]) return; const r = s.seed * (i * 7.13 + 1), v = (r - Math.floor(r)) * 2 - 1, a = (b === 'head' ? .5 : /arm/i.test(b) ? .45 : .22) * v, l = b[0] === 'l' ? 1 : -1, z = /Upperarm/.test(b) ? -l * (.25 + .5 * Math.abs(v)) : a * .5; q[i * 4] = Math.sin(a / 2); q[i * 4 + 2] = Math.sin(z / 2); q[i * 4 + 3] = Math.sqrt(Math.max(0, 1 - q[i * 4] ** 2 - q[i * 4 + 2] ** 2)); });
  // what he carried does not stay upright: it slips out of his hands and comes to lie flat at his side, the barrel towards his head
  const side = s.seed % 1 < .5 ? -1 : 1, z = back ? -.12 : .12; for (const b of [R.gun, R.heavy]) if (b >= 0) { q[b * 4] = -.5; q[b * 4 + 1] = q[b * 4 + 2] = .5 * side; q[b * 4 + 3] = .5; if (b === R.gun) { t[3] = .85 * side; t[4] = -.8; t[5] = z; } else { t[6] = -1.2 * side; t[7] = 1.1; t[8] = back ? .1 : -.45; } }
  mixPose(QA, TA, s.q, s.t, 0, q, t, 0, u * .85, R.nq); if (u > .6) for (const b of [R.gun, R.heavy]) if (b >= 0) for (let i = b * 4; i < b * 4 + 4; i++) QA[i] += (q[i] - QA[i]) * (u - .6) * 2.5; solve(R, QA, TA, 1, 1, 0, B.a, o); return n;
}
/** a plain shape of one pose, for pictures */
export function statue(P, name) {
  const R = P.rig, f = R.pose[name], M = new Float32Array(R.nb * 8), g = P.nodes[R.set[name]].lods[0] || P.nodes[R.set[name]].lods[1], A = g.attributes, s = new THREE.BufferGeometry(); mixPose(QA, TA, R.q, R.t, f, R.q, R.t, f, 0, R.nq); solve(R, QA, TA, 1, 1, 0, M, 0);
  const r = skin(A.position.array, A.normal.array, A.aJ.array, A.aW.array, M, 1 / 127); s.setAttribute('position', new THREE.BufferAttribute(r.position, 3)); s.setAttribute('normal', new THREE.BufferAttribute(r.normal, 3)); s.setAttribute('uv', A.uv); s.setIndex(g.index); return s;
}
