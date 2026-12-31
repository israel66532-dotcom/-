// Buildings that break. A heavy hit knocks one or two pieces off where it struck; they fly, bounce once, roll out and stay lying until the
// building is repaired, and a dark hole stays in the wall. A building that is lost comes down part by part: mast, tank and dish tip over, the
// roof breaks and drops, the walls fold in or out one after another; a tall one goes down floor upon floor. What lies there afterwards are the
// same pieces at the end of their way, between the jagged feet of the walls, so the ruin fits what stood there and nothing is exchanged.
// Only a picture: the rules know nothing of it, no random number of the sim is used. The pieces are cut ahead of time (breakup-cut.js); all pieces
// of a building are one draw call, a texture holds the place of each piece: four texels, three rows of a matrix, then light, whose piece it hangs on, and dust.
import * as THREE from 'three';
import { plan, cutting, corners, flat, rng, MAXP, SIDES4 } from './breakup-cut.js';
import { BX } from './models-bext.js';
import { heap } from './models-bext-ruin.js';
import { G } from './models-core.js';

const W = MAXP * 4, ROWS = 96, RUINS = { low: 14, med: 26, high: 44, ultra: 60 }, LOOSE = { low: 30, med: 60, high: 90, ultra: 120 }, EACH = 10, SCARS = 7;
// rubble between the pieces: two low heaps on a field of 6 x 6, without walls
BX.ruin_brk = () => { const g = new G(), o = { tint: [1, .97, .91] }; heap(g, -.5, -.3, 5.4, 5.0, 1, .5, o); heap(g, 1.1, .9, 3.9, 4.0, .8, 2.2, o); return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 1 }; };

const PARS = /* glsl */`
attribute float aPart;
attribute float aMan;
uniform highp sampler2D uBrk;
varying vec4 vBrk;
varying float vBrkUp;
void brkMove( inout vec3 p, inout vec3 n ) {
	ivec2 o = ivec2( int( aPart ) * 4, int( aMan + 0.5 ) ); float f = fract( aPart ); vBrk = texelFetch( uBrk, o + ivec2( 3, 0 ), 0 ); bool no = f > 0.1 && vBrk.a < 0.03; if ( f > 0.4 ) { o.x = int( vBrk.g + 0.5 ) * 4; no = no || texelFetch( uBrk, o + ivec2( 3, 0 ), 0 ).a > 0.1; }
	vec4 a = texelFetch( uBrk, o, 0 ), b = texelFetch( uBrk, o + ivec2( 1, 0 ), 0 ), c = texelFetch( uBrk, o + ivec2( 2, 0 ), 0 ); vBrk = texelFetch( uBrk, o + ivec2( 3, 0 ), 0 );
	if ( no ) p = vec3( 0.0, -3.0, 0.0 );
	p = vec3( dot( a.xyz, p ) + a.w, dot( b.xyz, p ) + b.w, dot( c.xyz, p ) + c.w ); n = normalize( vec3( dot( a.xyz, n ), dot( b.xyz, n ), dot( c.xyz, n ) ) + vec3( 0.0, 1e-5, 0.0 ) ); vBrkUp = n.y;
}
`;
// ground concrete lies on everything that has come down, most of it on what faces the sky; no light behind windows that are not there
const DUST = /* glsl */`
	{ float bK = clamp( vBrk.a * ( 0.42 + 0.5 * max( vBrkUp, 0.0 ) + 0.5 * ( gB - 0.5 ) ), 0.0, 0.9 ), bG = wN3( op * 9.0 + 3.0 ), bC = abs( wN3( op * 1.15 + 31.0 ) - 0.5 ), bW = clamp( vBrk.a * 3.0, 0.0, 1.0 );
	diffuseColor.rgb = mix( diffuseColor.rgb * vBrk.r, mix( vec3( 0.43, 0.41, 0.375 ), vec3( 0.47, 0.385, 0.285 ), smoothstep( 0.35, 0.7, gC ) ) * ( 0.62 + 0.34 * gB + 0.36 * bG ), bK );
	diffuseColor.rgb *= 1.0 - bW * ( 0.6 * ( 1.0 - smoothstep( 0.0, 0.03, bC ) ) + 0.42 * smoothstep( 0.55, 0.8, wN3( op * 0.55 + 11.0 ) ) );      // cracks, and soot in patches
	wLitC *= max( 0.0, 1.0 - vBrk.a * 6.0 ); wGlz *= 1.0 - bK; wMetalS *= 1.0 - bK; wRoughS = mix( wRoughS, 0.95, bK ); }
`;
// a flag waves in the wind first and goes with its pole then; on the ground it lies still, and little of it is left
const CLOTH = /* glsl */`
	{ vec3 bN = vONrm; if ( vFlag.x + vFlag.y > 0.0 || ( surf > 29.5 && surf < 31.5 && uv.x > 3.9 ) ) { transformed = mix( transformed, position, clamp( vBrk.a * 2.5, 0.0, 1.0 ) ); vFlag.z = max( vFlag.z, vBrk.a * 1.75 ); brkMove( transformed, bN );
#if ! defined( FLAT_SHADED ) && defined( USE_INSTANCING )
		vNormal = normalize( normalMatrix * ( mat3( instanceMatrix ) * bN ) );
#endif
	} else transformed = bP; }
`;
const M = new THREE.Matrix4(), A = new THREE.Matrix4(), I = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QI = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3(), C = new THREE.Color(), DUSTY = new THREE.Color(.96, .93, .88);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), soft = u => u * u * (3 - 2 * u), WHITE = new THREE.Color(1, 1, 1);
// turn q and size s about the point p, then moved by d
const pose = (m, p, d, q, sx = 1, sy = 1, sz = 1) => { m.compose(V.set(p[0] + d[0], p[1] + d[1], p[2] + d[2]), q, S.set(sx, sy, sz)); A.makeTranslation(-p[0], -p[1], -p[2]); return m.multiply(A); };

export class Breakup {
  constructor(view) {
    this.v = view; this.sim = view.sim; this.cuts = new Map(); this.bm = new Map(); this.st = new Map(); this.fallen = []; this.late = []; this.soon = []; this.mats = new Map(); this.jobs = []; this.held = []; this.kills = []; this.t = 0; this.n = 0; this.max = RUINS[view.world.quality] || 26; this.loose = LOOSE[view.world.quality] || 60;
    this.a = new Float32Array(W * ROWS * 4); this.tex = new THREE.DataTexture(this.a, W, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.free = []; for (let i = ROWS - 1; i >= 0; i--) this.free.push(i); this.dirty = new Set();
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }); this.patch(this.depth, true);
    // every hit in the game passes through the effects: listen there, so that the rules need not know of us
    // One shall see the building fall, not the fire: the blast that belongs to a lost building, its rubble and the shell that killed it (it burst in the same moment) wait until
    // the end of the step; when the building comes down in pieces they are left out, and start() lights a small fire at the foot of the wall instead
    const fx = view.fx, f = fx.explosion, d = fx.debris, me = this; if (typeof f === 'function' && typeof d === 'function') {
      const h = fx.explosion = function (...a) {
        const [x, y, z, s, kind, on, look, dx, dz] = a, mine = view.sim === me.sim, e = mine && on === 'concrete' ? me.sim.ents.find(e => e.isB && e.dead && e.x === x && e.z === z && view.obs.has(e.id)) : null; if (e) { me.kills.push({ e, a, d: null, s: 0 }); return; }
        if (mine && kind !== 'air' && s >= 1.7) me.held.push(a); else f.apply(this, a); if (s >= 2.05 && kind !== 'air') me.hit(x, y, z, s, on, dx || 0, dz || 0);
      }, g = fx.debris = function (...a) { const k = me.kills[me.kills.length - 1]; if (k && !k.d && k.e.x === a[0] && k.e.z === a[2]) k.d = a; else d.apply(this, a); };
      this.play = { f: a => f.apply(fx, a), d: a => d.apply(fx, a) }; this.off = () => { if (fx.explosion === h) fx.explosion = f; if (fx.debris === g) fx.debris = d; };
    }
  }
  // ---- material and batches
  patch(mat, depth) {
    const f = mat.onBeforeCompile, key = mat.customProgramCacheKey, own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey'), u = { value: this.tex };
    mat.onBeforeCompile = function (sh, r) {
      if (f) f.call(this, sh, r); sh.uniforms.uBrk = u; let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (depth ? 'attribute float surf;\n' : '') + PARS);
      if (depth) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 bN = vec3( 0.0, 1.0, 0.0 ); brkMove( transformed, bN ); if ( surf > 29.5 && surf < 31.5 && uv.x > 3.9 && vBrk.a > 0.35 ) transformed = vec3( 0.0, -3.0, 0.0 );');      // burnt cloth throws no shadow
      else { v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 bP = position; brkMove( bP, objectNormal );').replace('#include <morphtarget_vertex>', CLOTH + '#include <morphtarget_vertex>'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBrk;\nvarying float vBrkUp;').replace('wBumpHt = bumpH * amt;', 'wBumpHt = bumpH * amt;' + DUST); }
      sh.vertexShader = v;
    };
    mat.customProgramCacheKey = function () { return (own ? key.call(this) : '') + '|brk'; }; if (!depth) { mat.userData.men = true; mat.userData.depth = this.depth; } return mat;
  }
  matOf(like) { let m = this.mats.get(like); if (!m) { const v = this.v, k = Object.keys(v.litMat).find(k => v.litMat[k] === like && v.dark && like !== v.world.unitMat); this.mats.set(like, m = this.patch(v.world.makeUnitMat(k ? { lit: k } : {}))); } return m; }
  batch(geo, mat, sun) { let L = this.bm.get(geo); if (!L) this.bm.set(geo, L = new Map()); const k = sun ? 'sun' : mat; let b = L.get(k); if (!b) L.set(k, b = this.v.bat.make(geo, mat, 4, !!sun)); return b; }
  drop(geo) { const L = this.bm.get(geo); if (L) { for (const b of L.values()) this.v.bat.drop(b); this.bm.delete(geo); } geo.dispose(); }
  // ---- the cut models, made one step at a time while nothing else is to be done
  src(rm) { return rm.nodes.map(n => ({ name: n.name, pos: n.pos, geo: n.lods[0] })); }
  /** the model rm in pieces: { pl, lods:[near, far] }; now: wait for it */
  model(rm, now) {
    let c = this.cuts.get(rm); if (!c) { let seed = 0; for (const ch of rm.key) seed = (seed * 31 + ch.charCodeAt(0)) % 9973; this.cuts.set(rm, c = { rm, seed, pl: undefined, at: null, lods: [null, null], step: 0 }); this.jobs.push(c); }
    const at = rm.nodes[0].lods[0].attributes.position; if (c.at && c.at !== at && c.step) { c.run = null; c.step = 1; if (!this.jobs.includes(c)) this.jobs.push(c); }   // the textures have arrived: cut again along the same lines, the old cut stays until then
    c.at = at; if (now) while (c.step < 2) this.work(c); return c;
  }
  work(c, ms = 1e9) {
    const rm = c.rm, v = this.v, bad = e => { console.warn('breakup: ' + rm.key + ' stays in one piece', e); c.pl = null; c.run = null; c.step = 9; };
    try {
      if (c.step > 2) return; if (c.step === 0) { c.pl = plan(this.src(rm), c.seed); c.step = c.pl ? 1 : 9; return; }
      if (c.step === 2 && !c.pts) { c.pts = corners(c.lods[0], c.pl.parts.length); return; }
      if (!c.run) { v.freshLods(rm); const near = c.step === 1, n = rm.nodes[0].lods[0].attributes.position.count / 3, l = near ? (n > 5000 && rm.nodes[0].lods[1] ? 1 : 0) : 2; c.run = cutting(rm.nodes.map(q => ({ pos: q.pos, geo: q.lods[l] || q.lods[0] })), c.pl, !near); }
      const t = performance.now(); do { const r = c.run.next(); if (r.done) { const old = c.lods[c.step - 1]; c.lods[c.step - 1] = r.value; if (old && !c.lods.includes(old)) this.drop(old); c.run = null; c.step = c.step === 1 ? 2 : 9; return; } } while (performance.now() - t < ms);
    } catch (e) { bad(e); }
  }
  // this one is under fire: it is cut next
  first(rm) { const c = this.cuts.get(rm), i = this.jobs.indexOf(c); if (i > 0) { this.jobs.splice(i, 1); this.jobs.unshift(c); } }
  idle(dt) {
    if (this.busy || (this.wait = (this.wait || 0) - dt) > 0) return;
    if (!this.jobs.length) { this.wait = 1; if (this.t > 1) for (const e of this.v.sim.ents) if (e.isB && this.fits(e)) { const o = this.v.obs.get(e.id); if (o?.rm && this.cuts.get(o.rm)?.at !== o.rm.nodes[0].lods[0].attributes.position) { this.model(o.rm); break; } } if (!this.jobs.length) return; }
    this.busy = true; this.wait = .02; const go = () => { this.busy = false; if (this.gone) return; const c = this.jobs[0]; if (!c) return; if (c.step < 9) this.work(c, 5); if (c.step >= 9) this.jobs.shift(); }; typeof requestIdleCallback === 'function' ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 30);
  }
  fits(e) { return e.built >= 1 && !e.def.pile && e.k !== 'tunnel' && !e.def.sea && this.v.world.heightAt(e.x, e.z) > this.v.world.waterY; }
  // ---- one building in pieces
  take(e, o, now) {
    let s = this.st.get(e.id); if (s) return s; if (!this.fits(e) || !o?.rm?.bld || !o.g) return null; const c = this.model(o.rm, now); if (!c.pl || !c.lods[0]) return null; c.pts ||= corners(c.lods[0], c.pl.parts.length); if (!this.free.length) this.retire(true); if (!this.free.length) return null;
    const P = c.pl.parts, row = this.free.pop(); s = { e, o, c, pl: c.pl, row, g: o.g, k: o.k || 1, h: e.h || 0, R: rng(e.id * 13 + 5), m: P.map(() => new THREE.Matrix4()), dust: new Float32Array(P.length), sh: new Float32Array(P.length).fill(1), out: new Map(), scars: [], lod: 0, rm: { radius: o.rm.radius, bld: true }, t: -1 };
    this.st.set(e.id, s); this.write(s); return s;
  }
  release(s) { this.free.push(s.row); this.st.delete(s.e.id); }
  write(s) { const a = this.a, P = s.pl.parts, o = s.row * W * 4; s.m.forEach((m, i) => { const e = m.elements, j = o + i * 16, h = s.sh[i]; a[j] = e[0]; a[j + 1] = e[4]; a[j + 2] = e[8]; a[j + 3] = e[12]; a[j + 4] = e[1]; a[j + 5] = e[5]; a[j + 6] = e[9]; a[j + 7] = e[13]; a[j + 8] = e[2]; a[j + 9] = e[6]; a[j + 10] = e[10]; a[j + 11] = e[14]; a[j + 12] = h; a[j + 13] = P[i].own || 0; a[j + 15] = s.dust[i]; }); this.dirty.add(s.row); }
  local(s, x, z) { const e = s.e, c = Math.cos(s.h), n = Math.sin(s.h), dx = x - e.x, dz = z - e.z; return [(dx * c - dz * n) / s.k, (dx * n + dz * c) / s.k]; }
  world(s, x, z) { const e = s.e, c = Math.cos(s.h) * s.k, n = Math.sin(s.h) * s.k; return [e.x + x * c + z * n, e.z - x * n + z * c]; }
  // the ground there, or the paved plot of the building
  floor(s, x, z) { const [X, Z] = this.world(s, x, z), g = clamp((this.v.world.heightAt(X, Z) - s.y0) / s.k, -2, 2), d = s.e.def.s; return Math.abs(x) < d[0] / 2 / s.k - .3 && Math.abs(z) < d[1] / 2 / s.k - .3 ? Math.max(g, .3) : g; }
  // the lowest corner of the piece i under the matrix m
  low(s, i, m) { let y = 1e9; for (const p of s.c.pts[i] || []) y = Math.min(y, V.set(p[0], p[1], p[2]).applyMatrix4(m).y); return y; }
  // ---- hits
  hit(x, y, z, size, on, dx, dz) {
    const v = this.v; if (v.sim !== this.sim) return; let best = null, bd = 1e9;
    for (const e of v.sim.ents) { if (!e.isB || e.dead || Math.abs(e.x - x) > 30 || Math.abs(e.z - z) > 30 || !this.fits(e)) continue; const c = Math.cos(e.h || 0), n = Math.sin(e.h || 0), X = (x - e.x) * c - (z - e.z) * n, Z = (x - e.x) * n + (z - e.z) * c, d = Math.max(Math.abs(X) - (e.fw || e.def.s[0]) / 2, Math.abs(Z) - (e.fd || e.def.s[1]) / 2); if (d < (on === 'concrete' ? 2 : .8) && d < bd) { bd = d; best = e; } }
    if (!best || !v.visible(best)) return; const o = v.obs.get(best.id); if (!o || !o.g.visible) return; const s = this.take(best, o, false); if (!s) { this.first(o.rm); const c = this.cuts.get(o.rm); if (c?.pl !== null && this.soon.length < 6) this.soon.push([c, .7, arguments]); return; } if (s.t >= 0) return; s.y0 = best.y;
    const [lx, lz] = this.local(s, x, z), ly = (y - best.y) / s.k, B = s.pl.blocks; let b = B[0], q = 1e9; for (const k of B) { const d = Math.max(k.x0 - lx, lx - k.x1, k.z0 - lz, lz - k.z1); if (d < q) { q = d; b = k; } }
    // the wall it struck: the one that faces the shot, or the nearest
    let side = 0, w = -1e9; const [sx, sz] = [Math.cos(s.h) * dx - Math.sin(s.h) * dz, Math.sin(s.h) * dx + Math.cos(s.h) * dz]; for (let i = 0; i < 4; i++) { const [nx, nz] = SIDES4[i], f = nx * lx + nz * lz - (nx > 0 ? b.x1 : nx < 0 ? -b.x0 : nz > 0 ? b.z1 : -b.z0) - (nx * sx + nz * sz) * 6; if (f > w) { w = f; side = i; } }
    s.side = side; const along = SIDES4[side][0] ? lz : lx, steep = !dx && !dz, n = size >= 4 ? 3 : size >= 3 ? 2 : 1 + (s.R() < .5), L = s.pl.parts.filter(p => (p.kind === 'chunk' || p.kind === 'tip') && !s.out.has(p.i)).map(p => ({ p, d: Math.hypot(p.piv[0] - lx, p.piv[2] - lz) + (p.kind === 'chunk' ? (p.side === side ? 0 : 3) + Math.abs(p.piv[1] - ly) * .25 : steep ? 0 : 5) + (p.b === b.i ? 0 : 6) })).sort((i, j) => i.d - j.d);
    let k = 0; for (const { p, d } of L) { if (k >= n || d > 9 + size * 1.5 || [...s.out.values()].filter(f => !f.back).length >= EACH) break; this.fly(s, p, dx, dz, size, k++ * .05); }
    this.scar(s, b, side, along, steep ? b.y0 + b.rise * (.35 + .4 * s.R()) : ly, size, k);
  }
  // a hole that does not go through: dark, with a pale broken border
  scar(s, b, side, along, y, size, any) {
    if (s.scars.length >= SCARS) return; const wl = b.walls[side], q0 = flat(b, side, along, clamp(y, b.y0 + .8, b.h - .8)); if (!q0) return; const [nx, nz] = SIDES4[side], [a, h, f0] = q0, r = clamp(.42 + size * .13, .6, 1.1) * (.9 + .25 * s.R()), f = f0 + .05, p = nx ? [f * nx, h, a] : [a, h, f * nz];
    for (const q of s.scars) if (Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < r * 1.3) return;
    for (const c of b.chunks) if (s.out.has(c.part) && c.side === side && Math.abs(c.c - a) < c.w / 2 + r * .6 && h > c.y0 - r * .6 && h < c.y1) return;
    const own = b.tall ? b.storeys[clamp(Math.floor((h - b.y0) / b.sh), 0, b.floors - 1) * b.halves + (b.halves > 1 && p[0] * b.split[0] + p[2] * b.split[1] > b.splitC ? 1 : 0)] : (wl.segs.find(g => a < g.a1) || wl.segs[wl.segs.length - 1]).part;
    s.scars.push({ p, own, f: s.e.hp / s.e.mhp, m: new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromAxisAngle(AX.set(0, 1, 0), Math.atan2(nx, nz)).multiply(Q.setFromAxisAngle(V.set(0, 0, 1), s.R() * 6.28)), new THREE.Vector3(r, r * (.8 + .3 * s.R()), 1)) });
  }
  // a piece leaves the building: thrown out, one bounce, rolls out and lies
  fly(s, p, dx, dz, size, late, from = p.piv) {
    const R = s.R, b = s.pl.blocks[p.b], [cx, cz] = [b.cx, b.cz], out = p.kind === 'chunk' ? SIDES4[p.side] : (() => { const a = p.piv[0] - cx, c = p.piv[2] - cz, l = Math.hypot(a, c); return l > .3 ? [a / l, c / l] : SIDES4[R() * 4 | 0]; })();
    const a = Math.atan2(out[0], out[1]) + (R() - .5) * 1.1, ux = Math.sin(a), uz = Math.cos(a), wide = Math.min(b.w, b.d), edge = p.kind === 'chunk' ? 0 : Math.max(0, wide / 2 - Math.abs((p.piv[0] - cx) * out[0] + (p.piv[2] - cz) * out[1])), dist = edge + clamp(wide * (.35 + .5 * R()) + size * .25, 2.2, 7.5), up = (from === p.piv ? 1 : .3) * 3.2 + 2.6 * R() + size * .3, g0 = this.floor(s, from[0] + ux * dist, from[2] + uz * dist), turns = (1 + (R() * 2 | 0)) * Math.PI * 2 + Math.PI / 2 + (R() - .5) * .16, yaw = (R() - .5) * 1.8, ax = p.kind === 'chunk' ? [SIDES4[p.side][1], 0, -SIDES4[p.side][0]] : [uz, 0, -ux], lie = p.piv[1] - .06 - this.low(s, p.i, pose(M, p.piv, [0, 0, 0], Q.setFromAxisAngle(AX.set(...ax), turns).premultiply(Q2.setFromAxisAngle(AX.set(0, 1, 0), yaw)))), drop = from[1] - g0 - lie, T = (up + Math.sqrt(up * up + 2 * 15 * Math.max(.5, drop))) / 15;
    const D2 = dist * .24, T2 = .42 + .1 * R(), D3 = dist * .1, X = from[0] + ux * (dist + D2 + D3), Z = from[2] + uz * (dist + D2 + D3), g1 = this.floor(s, X, Z);
    // the axis lies across the way; at the end the broad face looks up
    s.out.set(p.i, { p, t: -late, T, T2, T3: .55, up, dist, D2, D3, ux, uz, y0: from[1], from,  y1: g0 + lie, y2: g1 + lie, ax, turn: turns, yaw, f: s.e.hp / s.e.mhp, born: this.n++, rest: false, back: 0, puff: 0 });
  }
  // place of a piece that has left; true while it moves
  way(s, f, dt) {
    const m = s.m[f.p.i], p = f.from; f.t += dt; const t = Math.max(0, f.t), E = f.T + f.T2 + f.T3; let d, y, r;
    if (t < f.T) { d = f.dist * t / f.T; y = f.y0 + f.up * t - 7.5 * t * t; r = .72 * t / f.T; }
    else if (t < f.T + f.T2) { const u = (t - f.T) / f.T2; d = f.dist + f.D2 * u; y = f.y1 + (f.y2 - f.y1) * u + .62 * 4 * u * (1 - u); r = .72 + .2 * u; if (!f.puff) { f.puff = 1; this.puff(s, p[0] + f.ux * f.dist, p[2] + f.uz * f.dist, 1.5); } }
    else { const u = clamp((t - f.T - f.T2) / f.T3, 0, 1), e = 1 - (1 - u) * (1 - u); d = f.dist + f.D2 + f.D3 * e; y = f.y2; r = .92 + .08 * e; }
    if (f.sink) { f.sink = Math.min(2, f.sink + dt); y -= Math.max(0, f.sink - .01) * .9; }
    Q.setFromAxisAngle(AX.set(...f.ax), f.turn * r); Q2.setFromAxisAngle(AX.set(0, 1, 0), f.yaw * Math.min(1, t / E)); Q.premultiply(Q2); const z = f.sink >= 1.9 ? 1e-4 : 1; { const c = f.p.piv; pose(m, c, [p[0] - c[0] + f.ux * d, y - c[1], p[2] - c[2] + f.uz * d], Q, z, z, z); } s.dust[f.p.i] = .04 + .5 * Math.min(1, t / E); return t < E || f.sink > 0 && f.sink < 2;
  }
  puff(s, x, z, size, dark = .06) { const [X, Z] = this.world(s, x, z); this.v.fx.dust?.(X, this.v.world.heightAt(X, Z) + .1, Z, (s.t < 0 ? size : Math.min(size, s.t < s.tD ? 1 : 2.2)) * s.k); }
  // ---- a building that still stands. Returns true when it has been drawn here
  stand(e, o, c) {
    const s = this.st.get(e.id); if (!s) return false; if (e.built < 1) { this.release(s); return false; } if (s.sx !== e.x || s.sz !== e.z) { s.sx = e.x; s.sz = e.z; s.y0 = e.y; s.h = e.h || 0; }
    const f = e.hp / e.mhp, dt = this.dt; let move = false;
    for (const [i, q] of s.out) {
      if (!q.back && f > q.f + .1 && f > .62) q.back = .001;                            // repaired: the piece on the ground is cleared away, the wall closes
      if (q.back) { q.back += dt; move = true; if (q.back < 1.6) { q.sink = Math.max(q.sink || .01, 0); this.way(s, q, dt); } else { const u = soft(clamp((q.back - 1.6) / 1.2, 0, 1)); pose(s.m[i], q.p.piv, [0, 0, 0], QI, .02 + .98 * u, .02 + .98 * u, .02 + .98 * u); s.dust[i] = .3 * (1 - u) + (u < 1 ? .04 : 0); if (u >= 1) { s.m[i].identity(); s.dust[i] = 0; s.out.delete(i); } } }
      else if (!q.rest) { move = true; if (!this.way(s, q, dt)) q.rest = true; }
    }
    if (s.scars.length) s.scars = s.scars.filter(q => !(f > q.f + .1 && f > .62));
    if (!s.out.size && !s.scars.length) { this.release(s); return false; }
    s.pl.moving.forEach((i, n) => { if (!i || s.out.has(i)) return; const q = o.body.parts[n + 1], p = o.rm.nodes[n + 1].pos; if (!q) return; q.updateMatrix(); s.m[i].copy(q.matrix).multiply(A.makeTranslation(-p[0], -p[1], -p[2])); move = true; });
    // only holes in the wall: the building itself is drawn as always
    if (!s.out.size) { if (move) this.write(s); if (!o.still) o.g.updateMatrixWorld(true); this.holes(s, o.g.matrixWorld); return false; }
    // what hangs on another piece goes where that goes
    if (move) this.write(s); if (!o.still) o.g.updateMatrixWorld(true); this.show(s, o.g.matrixWorld, c, o.body.off ? this.v.world.unitMat : o.rm.mat); return true;
  }
  show(s, mw, c, like) {
    const v = this.v; V.setFromMatrixPosition(mw); if (!v.inView(V, s.rm.radius + 7)) return; s.lod = v.lodOf(s.rm, V, s.lod); const L = s.c.lods, geo = s.lod > 1 || s.lod === 1 && s.t > s.end + 2 ? L[1] || L[0] : L[0]; if (!geo) return;      // an old ruin is light: many of them stay lying
    v.bat.push(this.batch(geo, this.matOf(like)), mw, c.r, c.g, c.b, null, s.row); if (v.casts(mw.elements, s.rm.radius)) v.bat.push(this.batch(L[1] || L[0], this.matOf(like), true), mw, 1, 1, 1, null, s.row);
    if (s.lod < 2) this.holes(s, mw);
  }
  holes(s, mw) {
    const v = this.v; V.setFromMatrixPosition(mw); if (!s.scars.length || !v.inView(V, s.rm.radius)) return; for (const q of s.scars) { A.multiplyMatrices(mw, s.m[q.own]).multiply(q.m); v.bat.push(v.batch(this.hole ||= holeGeo(), v.mat), A, 1, 1, 1, null); }
  }
  // ---- the fall
  /** the building e with the picture o is lost. False: this one cannot be broken, the old way has to do */
  fall(e, o, face) {
    if (this.v.sim !== this.sim) return false; if (e.sold || !o.g.visible || !this.fits(e)) { const s = this.st.get(e.id); if (s) this.release(s); return false; }
    const c = this.model(o.rm); if (c.step === 9 && !c.pl) return false; if (!this.free.length) this.retire(true); if (!this.free.length) return false;
    // not cut yet: it goes on standing in the fire of the blast while it is cut, a few thousandths of a second per picture, and falls as soon as that is done
    if (!c.lods[0]) { this.late.push({ e, o, face, c, t: 0, k: this.claim(e) }); return true; } return this.start(e, o, face);
  }
  claim(e, by) { const k = this.kills.find(k => k.e === e); if (k) k.falls = by || {}; return k?.falls; }
  start(e, o, face, was) {
    const s = this.take(e, o, false); if (!s) return false; s.blow = was?.blow; this.claim(e, s);
    s.y0 = e.y; s.h = e.h || 0; o.g.updateMatrixWorld(true); s.mw = o.g.matrixWorld.clone(); s.t = 0; s.go = []; s.puffs = []; s.x = e.x; s.z = e.z; s.r = Math.max(e.fw || e.def.s[0], e.fd || e.def.s[1]) / 2; s.mul = this.v.wash(e).clone(); const f = clamp(e.hp / e.mhp, 0, 1); s.c0 = this.v.worn(Object.create(e, { hp: { value: Math.max(e.hp, e.mhp * .25) } }), false).clone(); if (face) { s.mul.multiply(face); s.c0.multiply(face); } s.civ = !!(e.def.civ || e.def.econ || e.def.neutral); s.f = f; this.fallen.push(s); this.st.delete(e.id); s.side ??= this.near(s); this.script(s);
    if (this.fallen.length > this.max) this.retire(); return true;
  }
  blocked(s, x, z) { const [X, Z] = this.world(s, x, z); for (const q of s.near || []) { const c = Math.cos(q.h || 0), n = Math.sin(q.h || 0), a = (X - q.x) * c - (Z - q.z) * n, b = (X - q.x) * n + (Z - q.z) * c; if (Math.abs(a) < q.def.s[0] / 2 + .3 && Math.abs(b) < q.def.s[1] / 2 + .3) return true; } return false; }
  // who moves when and where to. Fixed curves: nothing is simulated
  script(s) {
    const R = s.R, P = s.pl.parts, B = s.pl.blocks, go = s.go; s.near = this.v.sim.ents.filter(q => q.isB && !q.dead && q !== s.e && Math.hypot(q.x - s.e.x, q.z - s.e.z) < s.r * 2 + 14);
    const start = B.map((b, i) => .18 + (b.on ? -.08 : i * .26)); B.forEach((b, i) => { if (b.on) start[i] = Math.max(.12, start[b.on.i] - .15); });
    const pile = b => .35 + .13 * Math.min(b.rise, 6), under = b => (b.on ? pile(b.on) : 0), last = B.map(() => 0);
    B.forEach((b, bi) => {
      const t0 = start[bi], low = b.on ? b.y0 - pile(b.on) : 0, first = s.side ?? (R() * 4 | 0);
      if (b.tall) {
        const n = b.floors, keep = [...Array(n)].map((_, k) => (k === n - 1 ? .36 : k === n - 2 ? .22 : .1 + .07 * R())), a = Math.atan2(...SIDES4[first]) + (R() - .5) * .9, reach = Math.min(2.4, .5 + b.rise * .09); let sum = 0; for (const k of keep) sum += b.sh * (1 - k);
        const T = b.tower = { t0, n, keep, sum, g: 6.4 + 1.4 * R(), low, dir: [Math.sin(a), Math.cos(a)], lean: .07 + .05 * R(), reach, end: [] }; T.T = Math.sqrt(2 * sum / T.g); T.late = R() * 2 | 0; T.lag = b.halves > 1 ? T.T * (.22 + .2 * R()) : 0; last[bi] = t0 + T.T + T.lag;     // one half goes first, the other follows it
        for (let k = 0; k < n; k++) for (let h = 0; h < b.halves; h++) { const u = n > 1 ? k / (n - 1) : 1, q = k === n - 1 ? .07 + .1 * R() : .015 + .06 * R(), w = a + (R() - .5) * 1.4 + (k === n - 1 ? 0 : R() * 6), l = reach * Math.pow(u, 1.2) * (.6 + .8 * R()) + R() * .6, out = b.halves > 1 ? (h ? .5 : -.5) * u * (.3 + 1.6 * R()) : 0, j = (R() - .5) * 1.5; T.end.push({ i: b.storeys[k * b.halves + h], k, h, d: [T.dir[0] * l + b.split[0] * out - T.dir[1] * j, T.dir[1] * l + b.split[1] * out + T.dir[0] * j], q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(w), 0, -Math.sin(w)), q).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), (R() - .5) * .5 * u)), hit: 0 }); }
        // the roof comes apart on the last stretch and slides over the edge of the heap
        T.roof = b.roof.map(i => { const p = P[i], dx = p.piv[0] - b.cx, dz = p.piv[2] - b.cz, l = Math.hypot(dx, dz) || 1, o = .2 + .9 * R(); return { i, own: p.own, d: [dx / l * o, -.1 - .1 * o, dz / l * o], q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / l, 0, -dx / l), .05 + .13 * R()).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), (R() - .5) * .6)) }; });
      } else {
        const top = pile(b), order = [0, 1, 2, 3].map(i => (first + [0, 1, 3, 2][i]) % 4); go.push({ i: b.core, kind: 'gone', t: t0 + .06 });
        b.roof.forEach((i, j) => { const p = P[i], dx = p.piv[0] - b.cx, dz = p.piv[2] - b.cz, l = Math.hypot(dx, dz) || 1, r = clamp(l / Math.max(b.w, b.d) * 2, 0, 1), y = under(b) + top * (1 - .5 * r) + .32, a = (R() < .72 ? 1 : -1) * (.12 + .26 * R()), out = .25 + .7 * R(); go.push({ i, kind: 'drop', t: t0 + j * .16 + R() * .08, T: Math.sqrt(2 * Math.max(.6, p.piv[1] - y) / 11) + .12, d: [dx / l * out, y - p.piv[1], dz / l * out], q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / l, 0, -dx / l), a).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), (R() - .5) * .3)), dust: 1.6 }); });
        let k = 0, stood = false; for (const side of order) for (const g of b.walls[side].segs) {
          const p = P[g.part], [nx, nz] = SIDES4[side], L = p.high, len = b.walls[side].len, foot = p.piv[1] - b.y0, t = t0 + .3 + k * (1.1 / Math.max(4, b.walls.reduce((q, v) => q + v.segs.length, 0))) + R() * .06; k++;
          const far = b.on ? 1 : L * .85, open = !this.blocked(s, p.piv[0] + nx * far, p.piv[2] + nz * far) && !this.blocked(s, p.piv[0] + nx * far * .5, p.piv[2] + nz * far * .5), gy = this.floor(s, p.piv[0] + nx * L * .9, p.piv[2] + nz * L * .9), ax = new THREE.Vector3(nz, 0, -nx), yaw = Q2.setFromAxisAngle(V.set(0, 1, 0), (R() - .5) * .42).clone(); let how = open && R() < .6 ? 'out' : 'in'; if (!stood && !b.on && k > 2 && R() < .3 && L > 1.6 && L < 3.6) { how = 'lean'; stood = true; }
          let ang, d; if (how === 'out') { const sink = -foot * .35 - low, y = p.piv[1] + sink - (b.on ? pile(b.on) : gy) - .16; ang = Math.PI / 2 + Math.asin(clamp(y / L, -.35, .6)); d = [nx * (.2 + .4 * R()), sink, nz * (.2 + .4 * R())]; }
          else if (how === 'in') { ang = -(Math.PI / 2 - Math.asin(clamp((under(b) + top + .15 - (p.piv[1] - foot * .3 - low)) / L, -.2, .75))) * (.82 + .14 * R()); d = [-nx * .25, -foot * .3 - low, -nz * .25]; }
          else { ang = (R() < .5 ? -1 : 1) * (.16 + .16 * R()); d = [0, -L * .42, 0]; }
          go.push({ i: g.part, kind: 'fold', t, T: .5 + .21 * Math.sqrt(L) + (how === 'lean' ? .15 : 0), d, q: new THREE.Quaternion().setFromAxisAngle(ax, ang).premultiply(yaw), ax, ang, yaw, dust: 1.2 + len * .1, land: how === 'out' ? [p.piv[0] + nx * L * .7, p.piv[2] + nz * L * .7] : null }); last[bi] = Math.max(last[bi], t + .9);
        }
      }
    });
    // pieces of the edge that nobody hit yet tear off on the way down
    s.loose = []; for (const p of P) if (p.kind === 'chunk' && !s.out.has(p.i) && R() < (B[p.b].tall ? (p.low ? .6 : 1) : go.find(g => g.i === p.own)?.land ? .4 : 1)) s.loose.push([start[p.b] + (B[p.b].tall ? B[p.b].tower.T * (.25 + .6 * R()) : .2 + .5 * R()), p]);
    // what stands on the roof or in the yard tips over first
    for (const p of P) { if (p.kind !== 'tip' && p.kind !== 'pole' && p.kind !== 'node' && p.kind !== 'flag') continue; if (s.out.has(p.i)) continue; const b = B[p.b], w = b && p.own;
      // a flag falls across its cloth, so that the cloth lies flat
      const cl = p.cloth, way = cl && (-cl[1] * (p.piv[0] - (b?.cx || 0)) + cl[0] * (p.piv[2] - (b?.cz || 0)) < 0 ? [cl[1], -cl[0]] : [-cl[1], cl[0]]);
      if (!w) { const a = cl ? Math.atan2(...way) : Math.atan2(p.piv[0], p.piv[2]) + (R() - .5) * 1.2, l = p.high * .5; let A2 = a; if (cl) { if (this.blocked(s, p.piv[0] + way[0] * l * 1.6, p.piv[2] + way[1] * l * 1.6)) A2 += Math.PI; } else for (let i = 0; i < 6 && this.blocked(s, p.piv[0] + Math.sin(A2) * l * 1.6, p.piv[2] + Math.cos(A2) * l * 1.6); i++) A2 += 1.05; go.push({ i: p.i, kind: 'fold', t: .1 + R() * .3, T: .75 + .12 * p.high, d: [0, 0, 0], ax: new THREE.Vector3(Math.cos(A2), 0, -Math.sin(A2)), ang: cl ? 1.54 : 1.45 - .1 * R(), yaw: new THREE.Quaternion(), dust: 1 }); continue; }
      const dx = p.piv[0] - b.cx, dz = p.piv[2] - b.cz, l = Math.hypot(dx, dz), a = cl ? Math.atan2(...way) : l > .4 ? Math.atan2(dx, dz) : R() * 6.28, ux = Math.sin(a), uz = Math.cos(a); let e = Math.min(ux ? (ux > 0 ? b.x1 - p.piv[0] : p.piv[0] - b.x0) / Math.abs(ux) : 99, uz ? (uz > 0 ? b.z1 - p.piv[2] : p.piv[2] - b.z0) / Math.abs(uz) : 99) + .8 + 1.8 * R(); const big = p.high > 3 && p.w > 2.5 || p.w > 4; if (big || this.blocked(s, p.piv[0] + ux * e, p.piv[2] + uz * e)) e *= .3;
      const X = p.piv[0] + ux * e, Z = p.piv[2] + uz * e, inside = X > b.x0 && X < b.x1 && Z > b.z0 && Z < b.z1, y = (inside ? pile(b.on || b) + (b.tall ? b.rise * .2 : 0) : this.floor(s, X, Z)) + Math.min(p.w, p.high) * .38, h = p.piv[1] - y; go.push({ i: p.i, kind: 'drop', t: R() * .18, T: Math.max(.75, .32 + Math.sqrt(2 * Math.max(.5, h) / 15)), d: [ux * e, y - p.piv[1], uz * e], hop: .25, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(uz, 0, -ux), cl ? 1.55 : 1.5 + .5 * R()).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), cl ? 0 : R() - .5)), dust: 1.3 }); }
    // nothing may hang in the air at the end: every piece goes down until its lowest corner lies on the ground, or on the heap inside the walls
    for (const g of go) { if (g.kind === 'gone' || !s.c.pts[g.i]?.length) continue; const p = P[g.i].piv, q = g.kind === 'fold' ? Q.setFromAxisAngle(g.ax, g.ang).premultiply(g.yaw) : g.q; pose(M, p, g.d, q); const L = s.c.pts[g.i], c = [0, 0, 0]; for (const k of L) { V.set(...k).applyMatrix4(M); c[0] += V.x / L.length; c[2] += V.z / L.length; } const in_ = B.find(b => !b.on && c[0] > b.x0 && c[0] < b.x1 && c[2] > b.z0 && c[2] < b.z1), sup = in_ ? pile(in_) * (in_.tall ? 1 : .55) : this.floor(s, c[0], c[2]), y = this.low(s, g.i, M); if (y > sup) g.d[1] -= y - sup + .06; else if (!in_ && y < sup - .35) g.d[1] += sup - .35 - y; }
    s.end = Math.max(...go.map(g => g.t + (g.T || 0)), ...last) + .7; s.dark = P.map(() => .58 + .5 * R()); s.dm = P.map(p => (p.kind === 'flag' ? .9 : .34 + .56 * R())); s.tone = .85 + .4 * R(); s.heapT = Math.min(...start) + .8;
    s.tD = clamp(Math.min(...go.filter(g => P[g.i].kind === 'roof').map(g => g.t + g.T), 9) + .15, 1.25, 1.55); s.waves = [s.tD, s.tD + .35, s.tD + .8, Math.max(s.tD + 1.2, s.end - .8)];
    s.smoke = B.slice(0, 2).map(b => [b.cx + (R() - .5) * b.w * .5, pile(b) + .3, b.cz + (R() - .5) * b.d * .5]); if (s.smoke.length < 2) { const b = B[0]; s.smoke.push([b.cx - (s.smoke[0][0] - b.cx) * 1.2 + .8, pile(b) + .2, b.cz - (s.smoke[0][2] - b.cz) - .8]); } s.burn = 22 + 8 * R(); s.sm = 0;
  }
  step(s, dt) {
    const t = s.t += dt, P = s.pl.parts, moving = t < s.end + .1; if (!s.lit) { s.lit = 1; this.kick(s); } while (s.waves.length && t >= s.waves[0]) { s.waves.shift(); this.cloud(s, 3 - s.waves.length); } if (moving) {
      const sh = t < .35 ? Math.sin(t * 61) * .03 : 0;                          // it shudders before it gives way
      for (const g of s.go) {
        const m = s.m[g.i], p = P[g.i].piv; if (g.kind === 'gone') { s.dust[g.i] = .05; if (t >= g.t) m.makeScale(0, 0, 0); continue; } const u = clamp((t - g.t) / g.T, 0, 1), a = t - g.t - g.T;
        if (g.kind === 'fold') { const over = a > 0 ? Math.sin(Math.min(a, .5) * 15) * Math.exp(-a * 8) * .05 : 0, r = u * u * (1 - .12 * u + .12 * u * u); Q.setFromAxisAngle(g.ax, g.ang * r - over * Math.sign(g.ang)); Q2.copy(QI).slerp(g.yaw, u); Q.premultiply(Q2); pose(m, p, [g.d[0] * u + sh, g.d[1] * u * u, g.d[2] * u], Q); }
        else { const r = Math.pow(u, 1.4), hop = a > 0 && a < .3 ? .16 * Math.sin(a / .3 * Math.PI) : 0; Q.copy(QI).slerp(g.q, r); pose(m, p, [g.d[0] * u + sh, g.d[1] * u * u + (g.hop || 0) * 4 * u * (1 - u) + hop, g.d[2] * u], Q); }
        s.dust[g.i] = s.dm[g.i] * clamp((t - g.t) / .9, 0, 1); s.sh[g.i] = 1 + (s.dark[g.i] - 1) * u;
        if (a > 0 && !g.done) { g.done = 1; const [x, z] = g.land || [p[0] + g.d[0], p[2] + g.d[2]]; this.puff(s, x, z, 2.2 * g.dust); }
      }
      for (const b of s.pl.blocks) if (b.tall) for (let h = 0; h < b.halves; h++) { const T = b.tower, tt = Math.max(0, t - T.t0 - (h === T.late ? T.lag : 0)), sum = Math.min(T.sum, .5 * T.g * tt * tt), all = sum / T.sum; let y = 0, left = sum; const base = -T.low * Math.min(1, tt * tt * 2), Y = [], F = []; for (let k = 0; k < T.n; k++) { const c = b.sh * (1 - T.keep[k]), q = Math.min(c, left); left -= q; Y.push(y); F.push(1 - q / b.sh); y -= q; }
        const w = Math.sin(Math.min(1, all * 1.05) * Math.PI) * T.lean, a = tt > T.T ? tt - T.T : 0, hop = a && a < .28 ? .14 * Math.sin(a / .28 * Math.PI) : 0;
        for (const e of T.end) { if (e.h !== h) continue; const p = P[e.i].piv, above = (e.k + .5) * b.sh * (1 - all), r = soft(all) * all; Q.copy(QI).slerp(e.q, r); Q2.setFromAxisAngle(AX.set(T.dir[1], 0, -T.dir[0]), w); Q.premultiply(Q2); const l = above * Math.sin(w); pose(s.m[e.i], p, [e.d[0] * r + T.dir[0] * l + sh, base + Y[e.k] + hop, e.d[1] * r + T.dir[1] * l], Q, 1, F[e.k], 1); s.dust[e.i] = s.dm[e.i] * clamp(all * 1.3 - .1, 0, 1); s.sh[e.i] = 1 + (s.dark[e.i] - 1) * all;
          if (!e.hit && F[e.k] < .75) { e.hit = 1; const q = s.R() * 6.28, rx = b.w * .55, rz = b.d * .55; for (let i = 0; i < 2; i++) this.puff(s, b.cx + Math.cos(q + i * 3.1) * rx, b.cz + Math.sin(q + i * 3.1) * rz, 3.2); } }
        for (const g of T.roof) { const p = P[g.i].piv, r = soft(clamp((all - .45) / .55, 0, 1)), e = T.end.find(k => k.i === g.own); if (e.h !== h) continue; V.set(...p).applyMatrix4(s.m[g.own]); const d = [V.x - p[0] + g.d[0] * r, V.y - p[1] + g.d[1] * r + hop, V.z - p[2] + g.d[2] * r]; Q.copy(QI).slerp(e.q, soft(all) * all).slerp(g.q, r); pose(s.m[g.i], p, d, Q); s.dust[g.i] = s.dm[g.i] * all; s.sh[g.i] = 1 + (s.dark[g.i] - 1) * all; } }
      if (s.loose.length) s.loose = s.loose.filter(([at, p]) => { if (t < at) return true; V.set(...p.piv).applyMatrix4(s.m[p.own]); this.fly(s, p, 0, 0, 1, 0, V.toArray()); return false; });
      // pieces that nobody knocked off go with the wall they belong to
      for (const p of P) if (p.kind === 'chunk' && !s.out.has(p.i)) { s.m[p.i].copy(s.m[p.own]); s.dust[p.i] = s.dust[p.own]; s.sh[p.i] = s.sh[p.own]; } for (const [, f] of s.out) if (!f.rest) { if (!this.way(s, f, dt)) f.rest = true; } s.dust[0] = .3 * clamp((t - .5) / 1.6, 0, 1); this.write(s); if (t > 1.1 && s.scars.length) s.scars = [];
    } else if (s.out.size) { let mv = false; for (const [, f] of s.out) if (!f.rest) { mv = true; if (!this.way(s, f, dt)) f.rest = true; } if (mv) this.write(s); }
    // two thin smokes, half a minute, when one has seen how it lies
    if (t > 3.6 && t < s.burn && (s.sm -= dt) < 0) { s.sm = .2 + Math.random() * .1; const k = 1 - t / s.burn; s.smoke.forEach((q, i) => { const [x, z] = this.world(s, q[0], q[2]), y = s.y0 + q[1] * s.k; this.v.fx.smokePuff(x, y + .3, z, (.75 + .5 * k) * (i ? .8 : 1) * clamp((t - 2.6) / 3, .3, 1), .62, 3.4, 2.3); if (!s.civ && t < 11 && !i) this.v.fx.fire(x, y, z, .8); }); }
  }
  // the oldest ruins become an ordinary library ruin, best while nobody looks
  retire(must) { const L = this.fallen, v = this.v; let i = L.findIndex(s => s.t > s.end + 3 && !v.inView(V.set(s.x, s.y0, s.z), s.rm.radius)); if (i < 0 && (must || L.length > this.max + 14)) i = L.findIndex(s => s.t > s.end); if (i < 0) return; const s = L.splice(i, 1)[0]; this.free.push(s.row); v.ruin?.(s.e, s.o.h); }
  /** something new is built here */
  clear(e, r) { const L = this.fallen; for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; if (Math.max(Math.abs(s.x - e.x), Math.abs(s.z - e.z)) <= s.r + r) { this.free.push(s.row); L.splice(i, 1); } } }
  begin(dt) { this.dt = dt; this.t += dt; if (this.held.length || this.kills.length) this.blasts(); }
  blasts() {
    const K = this.kills, H = this.held; this.kills = []; this.held = [];
    for (const a of H) { const k = K.find(k => k.falls && Math.abs(k.e.x - a[0]) < k.e.r + 3 && Math.abs(k.e.z - a[2]) < k.e.r + 3); if (k) k.falls.blow = Math.max(k.falls.blow || 0, a[3]); else this.play.f(a); }
    for (const k of K) if (!k.falls) { if (k.a[6] === 'house') k.a[3] *= .62; this.play.f(k.a); if (k.d) this.play.d(k.d); }
  }
  // nobody knows from where it was struck: one of the two walls that face the viewer
  near(s) { const c = this.v.cp, r = s.R(), F = SIDES4.map(([x, z], i) => { const [X, Z] = this.world(s, x, z); return [c ? (X - s.x) * (c.x - s.x) + (Z - s.z) * (c.z - s.z) : s.R(), i]; }).sort((a, b) => b[0] - a[0]); return F[r < .65 ? 0 : 1][1]; }
  // how it begins: a short flash low down, outside at the foot of the wall that was struck, and a few stones
  kick(s) {
    const b = s.pl.blocks[0], [nx, nz] = SIDES4[s.side], a = (s.R() - .5) * .6, [x, z] = this.world(s, nx ? (nx > 0 ? b.x1 : b.x0) + nx * .6 : b.cx + a * b.w, nz ? (nz > 0 ? b.z1 : b.z0) + nz * .6 : b.cz + a * b.d), y = this.v.world.heightAt(x, z) + .3;
    this.v.fx.fall?.(11, x, y, z, clamp((s.blow || 2.4) * .55, 1.5, 2.6), s.civ ? 0 : 1); this.play?.d([x, y + .4, z, 9, 0x8a8478, 8]);
  }
  // the dust: it comes when the first pieces lie, out of the foot of the building, and rolls away low; the middle stays open to the eye
  cloud(s, i) {
    const b = s.pl.blocks.reduce((q, b) => ({ x0: Math.min(q.x0, b.x0), x1: Math.max(q.x1, b.x1), z0: Math.min(q.z0, b.z0), z1: Math.max(q.z1, b.z1) }), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }), k = s.k, [x, z] = this.world(s, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    this.v.fx.fall?.(12, x, s.y0, z, i, { w: (b.x1 - b.x0) / 2 * k, d: (b.z1 - b.z0) / 2 * k, h: s.h, H: s.pl.top * k });
  }
  /** the shaders are made in the first moments of a battle, not at the first fall: one triangle of no size in every material */
  warm() {
    if (this.fr > 4) return; this.fr = (this.fr || 0) + 1; const v = this.v; if (!this.dot) { const g = this.dot = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['color', 3], ['glow', 1], ['surf', 1], ['uv', 2], ['aPart', 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); }
    M.identity(); for (const m of new Set([v.world.unitMat, ...(v.dark ? Object.values(v.litMat) : [])])) v.bat.push(this.batch(this.dot, this.matOf(m)), M, 1, 1, 1, null, 0); v.bat.push(this.batch(this.dot, this.matOf(v.world.unitMat), true), M, 1, 1, 1, null, 0); v.bat.push(v.batch(this.hole ||= holeGeo(), v.mat), A.makeScale(0, 0, 0), 1, 1, 1, null);
  }
  draw(dt) {
    const v = this.v; if (v.sim !== this.sim) return;                                  // a film is on: it has a stage of its own
    for (const [id, s] of this.st) if (!v.obs.has(id)) this.release(s);
    // too many pieces about: the oldest sink into the ground, their holes stay
    let n = 0, old = null; for (const s of this.st.values()) for (const f of s.out.values()) if (!f.sink) { n++; if (f.rest && (!old || f.born < old.born)) old = f; } if (n > this.loose && old) { old.sink = .01; old.rest = false; }
    this.late = this.late.filter(q => { const { e, o, c } = q; q.t += dt; if (!c.lods[0] && c.pl !== null) this.work(c, 8); if (c.lods[0] || c.pl === null) { if (!this.start(e, o, q.face, q.k)) v.ruin?.(e, o.h); return false; } o.still = false; v.draw(o, v.worn(e, false)); return true; });
    const hp = this.heap ||= (() => { try { const h = v.bmodel('ruin_brk', 'civ'); v.freshLods(h); return h; } catch { return null; } })();
    for (const s of this.fallen) {
      this.step(s, dt); const k = clamp(s.t / 2.2, 0, 1); C.copy(s.c0).lerp(S1.copy(s.mul).multiply(DUSTY), k); this.show(s, s.mw, C, v.world.unitMat);
      if (hp && s.t > s.heapT) for (const b of s.pl.blocks) { if (b.on) continue; const sk = b.tall ? 4 : 1.7, T = b.tower, u = soft(clamp(T ? (s.t - T.t0 - T.T * .4) / T.T : (s.t - s.heapT) / 1.5, 0, 1)), top = (b.tall ? 1 + Math.min(b.rise, 20) * .09 : .6 + .17 * Math.min(b.rise, 6)) * (.35 + .65 * u); for (const w of [0, 1]) { pose(M, [0, 0, 0], [b.cx, .12 - (1 - u) * .8, b.cz], Q.set(0, w, 0, 1 - w), (b.w + sk) / 6, top * (w ? .8 : 1), (b.d + sk) / 6); A.multiplyMatrices(s.mw, M); V.setFromMatrixPosition(A); if (!v.inView(V, 8)) continue; v.freshLods(hp); const q = s.lod > 1 || s.lod === 1 && s.t > s.end + 2 ? 2 : 1, geo = hp.nodes[0].lods[q] || hp.nodes[0].lods[0]; v.bat.push(v.batch(geo, hp.mat), A, .62 * s.tone, .6 * s.tone, .56 * s.tone, null); } }
    }
    if (this.soon.length) { this.work(this.soon[0][0], 5); this.soon = this.soon.filter(q => { q[1] -= dt; if (!q[0].lods[0]) return q[1] > 0; this.hit(...q[2]); return false; }); }     // the piece flies a moment later, still in the flash
    this.warm(); if (this.dirty.size) { for (const r of this.dirty) this.tex.addUpdateRange(r * W * 4, W * 4); this.dirty.clear(); this.tex.needsUpdate = true; }
    this.idle(dt);
  }
  dispose() { this.gone = true; this.off?.(); this.tex.dispose(); this.depth.dispose(); for (const c of this.cuts.values()) for (const g of new Set(c.lods)) g?.dispose(); this.hole?.dispose(); for (const m of this.mats.values()) m.dispose(); }
}
const S1 = new THREE.Color();
// the hole: a dark, uneven patch inside a pale ring of broken plaster, with a few cracks of shadow; faces +z, half a unit in every direction is r = 1
function holeGeo() {
  const R = rng(3), n = 11, pos = [], col = [], put = (a, b, c, k) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); col.push(...k); } }, A1 = [], A2 = [], A3 = [];
  for (let i = 0; i < n; i++) { const w = i / n * 6.283, r = .5 + .2 * R(), s = r + .16 + .24 * R(), q = p => [Math.cos(w) * p, Math.sin(w) * p]; A1.push([...q(r), .035]); A2.push([...q(s), .02]); A3.push([...q(r * .62), .04]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; put([0, 0, .042], A3[i], A3[j], [.012, .011, .01]); put(A3[i], A1[i], A1[j], [.035, .032, .028]); put(A3[i], A1[j], A3[j], [.035, .032, .028]); const k = .42 + .16 * R(), c = [k, k * .95, k * .86]; put(A1[i], A2[i], A2[j], c); put(A1[i], A2[j], A1[j], c); }
  const g = new THREE.BufferGeometry(), m = pos.length / 3, f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f([...Array(m)].flatMap(() => [0, 0, 1]), 3)); g.setAttribute('color', f(col, 3)); g.setAttribute('glow', f(new Array(m).fill(0), 1)); g.setAttribute('surf', f(new Array(m).fill(2), 1)); g.setAttribute('uv', f(new Array(m * 2).fill(0), 2)); return g;
}
