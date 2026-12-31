// Wakes: what a ship leaves behind lies on the water, it does not swing round with the ship. Every moving hull drops points at its stern;
// the points stay where they are, widen and fade, so a turn stays drawn as a curve. Large ships leave a pale jade band with white only close to the
// stern and along the outside of a turn, fast boats leave two white rails. The same mesh carries the white line along the hull from the stem aft.
// One mesh and one draw call for all ships; foam texture, light, haze and fog of war are those of the water (world-sea.js).
import * as THREE from 'three';
import { GLSL_COMMON } from './world-glsl.js';
import { hullOf } from './ships.js';

const SHIPS = 24, PTS = 40, SIDE = 4, NV = SHIPS * (PTS * 3 + SIDE * 4), NI = SHIPS * (PTS * 12 + SIDE * 12), F = 10;
const PIVOT = .5;               // the track starts under the hull, half way to the stern: a stern that swings out in a turn would draw corners
const VERT = /* glsl */`
attribute vec2 aP;               // world xz
attribute vec4 aA;               // across -1..1, age in seconds, turn (positive: to port), strength
attribute vec4 aB;               // 0 ship 1 fast boat 2 line along the hull, seconds it lasts, way along the track, half width
varying vec3 vWPos; varying vec4 vA; varying vec4 vB;
uniform float uY;
void main() { vA = aA; vB = aB; vWPos = vec3( aP.x, uY, aP.y ); gl_Position = projectionMatrix * viewMatrix * vec4( vWPos, 1.0 ); }
`;
const FRAG = /* glsl */`
#include <common>
varying vec3 vWPos; varying vec4 vA; varying vec4 vB;
#define W_SEA
${GLSL_COMMON}
uniform vec3 wFoamCol; uniform vec3 wSunCol; uniform vec3 wSkyCol;
uniform sampler2D wFoamTex; uniform float uNight;
void main() {
	vec2 xz = vWPos.xz; float w = clamp( vA.x, - 1.0, 1.0 ), aw = abs( w ), age = vA.y, k = vA.w, hw = vB.w;
	float fa = texture2D( wFoamTex, xz / 7.3 ).r, fb = texture2D( wFoamTex, xz.yx / 3.1 + 0.37 ).r, fm = fa * 0.5 + fb * 0.5;
	float st = texture2D( wFoamTex, vec2( vB.z / 21.0, w * hw / 2.7 + 0.21 ) ).r;                 // streaks drawn out along the track
	float jade = 0.0, foam = 0.0;
	if ( vB.x < 0.5 ) {                                                                           // a ship: churned white at the screws, then a pale smooth road
		float a = age / vB.y, e = 1.0 - smoothstep( 0.5, 0.98, aw + ( fa - 0.5 ) * 0.34 ), c = exp( - age / 1.7 );
		jade = 0.36 * pow( 1.0 - a, 1.3 ) * e * ( 0.45 + 0.9 * st );
		foam = smoothstep( 1.04 - 0.74 * c, 1.34 - 0.74 * c, fm * 0.62 + st * 0.5 ) * e * ( 0.35 + 0.65 * c );
		float x = ( - w * sign( vA.z ) - 0.76 + ( fa - 0.5 ) * 0.2 ) / 0.13;                          // the outer edge of a turn stays a broken white line
		foam = max( foam, exp( - x * x ) * smoothstep( 0.4, 0.8, fb * 0.55 + fa * 0.45 ) * min( abs( vA.z ) * 1.2, 1.0 ) * exp( - age / 3.6 ) * 0.85 );
	} else if ( vB.x < 1.5 ) {                                                                    // a fast boat: two rails that tear into flakes, streaks between them
		float q = exp( - age / 1.5 ), x = ( aw - 0.7 + ( fa - 0.5 ) * 0.2 ) / ( 0.17 + 0.05 * q );
		foam = exp( - x * x ) * smoothstep( 0.78 - 0.62 * q, 1.06 - 0.62 * q, fm * 0.8 + st * 0.25 ) * ( 0.3 + 0.7 * q );
		foam = max( foam, ( 1.0 - smoothstep( 0.45, 0.95, aw ) ) * smoothstep( 1.02 - 0.72 * q, 1.4 - 0.72 * q, st * 0.7 + fb * 0.4 ) * ( 0.2 + 0.7 * q ) );
		jade = 0.24 * pow( 1.0 - age / vB.y, 1.5 ) * ( 1.0 - smoothstep( 0.55, 1.0, aw + ( fa - 0.5 ) * 0.3 ) ) * ( 0.5 + 0.9 * st );
	} else {
		float n = texture2D( wFoamTex, vec2( vB.z / 6.0, vA.x * 0.22 + 0.4 ) ).r;                   // runs aft with the water; across 0 at the hull, 1 outside
		foam = smoothstep( vA.x * 0.85, vA.x * 0.85 + 0.35, n * 0.8 + 0.28 ) * ( 1.0 - smoothstep( 0.75, 1.0, vA.x ) ) * age;
	}
	if ( vB.x < 1.5 ) foam = max( foam, ( 1.0 - smoothstep( 0.0, 0.55, age ) ) * ( 1.0 - smoothstep( 0.62, 0.98, aw + ( fa - 0.5 ) * 0.3 ) ) * ( 0.5 + 0.6 * fb ) );     // white right up to the stern, under it as well
	foam = clamp( foam, 0.0, 1.0 ) * ( 0.84 - 0.24 * uNight ) * k; jade = clamp( jade, 0.0, 1.0 ) * ( 1.0 - 0.66 * uNight ) * k;          // in the dark the pale road would glow
	float al = foam + jade * ( 1.0 - foam ); if ( al < 0.004 ) discard;
	float sunK = wSunAt( vWPos );
	vec3 lum = wSkyCol * 0.3 + wSunCol * 0.27 * sunK, col = mix( vec3( 0.17, 0.44, 0.50 ) * lum, wFoamCol * vec3( 0.93, 1.0, 1.06 ) * lum * ( 0.74 + 0.36 * fb ), foam / al );
	gl_FragColor = vec4( wHaze( wFowSea( col, vWPos ), vWPos ), al );
}
`;

export class Wakes {
  constructor(scene, water, U) {
    this.list = new Map(); this.scene = scene; const g = this.g = new THREE.BufferGeometry(), b = this.b = new THREE.InterleavedBuffer(new Float32Array(NV * F), F); b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(b, 2, 0)); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 4, 2)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 4, 6));
    const ix = this.ix = new THREE.BufferAttribute(new Uint16Array(NI), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0);
    const u = { uNight: { value: 0 }, uY: { value: water.mesh.position.y + .03 } }; for (const k in U) u[k] = U[k]; for (const k of ['wFoamCol', 'wSunCol', 'wSkyCol', 'wFoamTex', 'wNoiseTex']) if (water.uniforms[k]) u[k] = water.uniforms[k];
    this.m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: water.plain ? { W_PLAIN: 1 } : {} }); this.m.toneMapped = false;
    const o = this.o = new THREE.Mesh(g, this.m); o.name = 'wakes'; o.renderOrder = 2; o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; scene.add(o);
  }
  /** Once a frame. dt 0 (pause) stops the ageing. seen(e): only what the player sees leaves a trace. */
  update(ents, dt, seen, night = 0) {
    this.m.uniforms.uNight.value = night;
    const L = this.list;
    for (const e of ents) if (e.kind === 'ship' && !e.dead && e.sp > .8 && !L.has(e.id) && L.size < SHIPS && seen(e)) { const h = hullOf(e), boat = h[0] < 5 && !e.def.trade; L.set(e.id, { e, h, boat, T: boat ? 7 : e.def.trade ? 12 : 14, P: [], turn: 0, v: Math.min(1, e.sp / e.def.sp), way: 0, run: 0, lh: e.h, x: e.x, z: e.z }); }
    const A = this.b.array, I = this.ix.array; let v = 0, n = 0;
    const put = (x, z, a, b, c, d, k, t, l, w) => { const o = v++ * F; A[o] = x; A[o + 1] = z; A[o + 2] = a; A[o + 3] = b; A[o + 4] = c; A[o + 5] = d; A[o + 6] = k; A[o + 7] = t; A[o + 8] = l; A[o + 9] = w; };
    for (const [id, q] of L) {
      const e = q.e, P = q.P, S = Math.sin(e.h), C = Math.cos(e.h), step = Math.hypot(e.x - q.x, e.z - q.z), live = !e.dead && seen(e);
      for (const p of P) p.t += dt; while (P.length && P[0].t > q.T) P.shift();
      if (dt > 0) {
        const sp = live ? step / dt : 0, dir = (e.x - q.x) * S + (e.z - q.z) * C < -1e-4 ? -1 : 1, k = Math.min(1, dt / .3); q.dir = dir;
        const dh = Math.atan2(Math.sin(e.h - q.lh), Math.cos(e.h - q.lh)); q.turn += (Math.max(-1, Math.min(1, dh / dt / .5)) - q.turn) * k; q.v += (Math.min(1, sp / e.def.sp) - q.v) * k; q.run += sp * dt; q.lh = e.h;
        if (step > 6) { P.length = 0; q.v = 0; }        // set down somewhere else
        q.x = e.x; q.z = e.z;
      }
      const f = Math.max(0, Math.min(1, (q.v - .15) / .45)), k = f * f * (3 - 2 * f), at = (q.dir < 0 ? q.h[0] : q.h[1]) * PIVOT, lag = Math.abs(at) * (.96 / PIVOT - 1) / Math.max(2, e.def.sp), sx = e.x + S * at, sz = e.z + C * at, last = P[P.length - 1];
      const d = last ? Math.hypot(sx - last.x, sz - last.z) : 9;
      if (live && k > .01 && dt > 0 && d >= Math.max(.8, (q.h[0] - q.h[1]) * .05, q.T * e.def.sp / (PTS - 3))) { q.way += last ? d : 0; P.push({ x: sx, z: sz, t: 0, k, turn: q.turn, l: q.way }); if (P.length > PTS - 1) P.shift(); }
      if (!P.length && (!live || e.sp < .5)) { L.delete(id); continue; }
      // --- the track: from the oldest point to the stern
      const n0 = P.length, head = live && k > .01 && n0 ? { x: sx, z: sz, t: 0, k, turn: q.turn, l: q.way + d } : null, on = i => (i < 0 ? P[0] : i < n0 ? P[i] : head || P[n0 - 1]);
      const row = (p, j) => { const A0 = on(j - 1), B0 = on(j + 1), X = B0.x - A0.x, Z = B0.z - A0.z, R = Math.hypot(X, Z), s = R > .05 ? X / R : S, c = R > .05 ? Z / R : C, t = Math.max(0, p.t - lag), g = p.t / q.T, hb = q.h[2], wd = q.boat ? hb * (.85 + 1.6 * Math.min(1, p.t * e.def.sp / 14)) : hb * (1.02 + 1.25 * Math.sqrt(g)), kd = q.boat ? 1 : 0, a = p.k * Math.min(1, (q.T - p.t) / 1.5); for (let i = -1; i < 2; i++) put(p.x + c * wd * i, p.z - s * wd * i, i, t, p.turn, a, kd, q.T, p.l, wd); };
      const v0 = v; if (!live) q.end = (q.end || 0) + dt; for (let i = 0; i < n0; i++) row(P[i], i); if (!live) for (let r = v - 3, i = 0; r >= v0 && i < 6; r -= 3, i++) for (let c = 0; c < 3; c++) A[(r + c) * F + 5] *= Math.max(0, 1 - Math.min(1, q.end * 2) * (1 - i / 6));      // behind a ship that sank it closes softly
      if (head) row(head, n0);
      if (P.length && P[0].t < q.T * .98) for (let i = v0; i < v0 + 3; i++) A[i * F + 5] = 0;      // the far end fades out instead of being cut
      for (let r = v0; r + 3 < v; r += 3) for (let i = 0; i < 2; i++) { const a = r + i; I[n++] = a; I[n++] = a + 1; I[n++] = a + 3; I[n++] = a + 3; I[n++] = a + 1; I[n++] = a + 4; }
      // --- the white line from the stem along the hull
      if (live && k > .02) { const fwd = q.dir < 0 ? q.h[1] : q.h[0], len = q.h[0] - q.h[1], s = Math.sign(fwd), hb = q.h[2] * .92, w0 = q.boat ? .3 : .4, w1 = q.boat ? .7 : 1;
        for (const m of [-1, 1]) { const b = v; for (let i = 0; i < SIDE; i++) { const u = i / (SIDE - 1), f = fwd * .97 - s * len * .68 * u, x0 = hb * Math.min(1, Math.sqrt(u * 1.9)) * m, x1 = x0 + m * (w0 + (w1 - w0) * u), a = u > .9 ? 0 : 1 - u * .45; put(e.x + S * f + C * x0, e.z + C * f - S * x0, 0, a, 0, k, 2, 1, u * len * .68 - q.run, 1); put(e.x + S * f + C * x1, e.z + C * f - S * x1, 1, a, 0, k, 2, 1, u * len * .68 - q.run, 1); }
          for (let r = b; r + 2 < v; r += 2) { I[n++] = r; I[n++] = r + 1; I[n++] = r + 2; I[n++] = r + 2; I[n++] = r + 1; I[n++] = r + 3; } } }
    }
    this.o.visible = n > 0; this.g.setDrawRange(0, n); if (n) { this.b.clearUpdateRanges?.(); this.b.addUpdateRange?.(0, v * F); this.b.needsUpdate = true; this.ix.clearUpdateRanges?.(); this.ix.addUpdateRange?.(0, n); this.ix.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.o); this.g.dispose(); this.m.dispose(); }
}
