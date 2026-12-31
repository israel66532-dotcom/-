// How a helicopter is seen: how it leans, its rotor as a blurred disc, the wind under it. Only pictures; where it is and what it does is src/sim.js.
// Real ones tilt to change their speed, not to keep it: nose down to go, nearly level under way, nose up to stop, banked in a turn. Their blades are
// a soft dark smear with the ground showing through; four solid ones would seem to turn backwards at 30 pictures a second.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2, MAX = 48;
export const isCopter = e => e.kind === 'heli' && !e.def.swarm;

/** Sets position and attitude of the drawn helicopter o.g from the unit e. */
export function lean(o, e, dt, time, init) {
  let f = o.fl; if (!f || init || Math.abs(e.x - f.x) + Math.abs(e.z - f.z) > 8) f = o.fl = { x: e.x, z: e.z, vx: 0, vz: 0, ax: 0, az: 0, p: 0, r: 0, pv: 0, rv: 0, t: 0 };
  const g = o.g, on = clamp((e.lift > 0 ? 2.1 - e.lift : 2) * .5, 0, 1);      // 0 while it stands on its wheels
  if (dt > 0) {
    // (the rules move in steps of their own: a few milliseconds of smoothing take the steps out)
    const q = 1 - Math.exp(-dt / .1), vx = (e.x - f.x) / dt, vz = (e.z - f.z) / dt, ox = f.vx, oz = f.vz; f.x = e.x; f.z = e.z; f.vx += (vx - f.vx) * q; f.vz += (vz - f.vz) * q;
    const k = 1 - Math.exp(-dt / .12); f.ax += ((f.vx - ox) / dt - f.ax) * k; f.az += ((f.vz - oz) / dt - f.az) * k;
    const s = Math.sin(e.h), c = Math.cos(e.h), vf = f.vx * s + f.vz * c, af = f.ax * s + f.az * c, al = f.ax * c - f.az * s, br = o.brk > time ? 1 : 0;
    const P = clamp(.0055 * vf + .0175 * af + br * .1, -.32, .4) * on, R = clamp(-.028 * al + br * .55 * (o.brS || 0), -.62, .62) * on;
    for (let left = Math.min(dt, .1); left > 1e-6; left -= .02) { const h = Math.min(left, .02); f.pv += ((P - f.p) * 49 - f.pv * 8.4) * h; f.p += f.pv * h; f.rv += ((R - f.r) * 49 - f.rv * 8.4) * h; f.r += f.rv * h; }
  }
  // nothing hangs quite still in the air: it wanders by a hand's breadth and corrects itself
  const w = (1 - clamp(Math.hypot(f.vx, f.vz) / 3, 0, 1)) * on, t = time + e.id * 7.13, S = Math.sin;
  g.position.set(e.x + w * .2 * S(t * .83), e.y + w * .13 * S(t * 1.07), e.z + w * .16 * S(t * .61 + 2));
  g.rotation.set(f.p + w * (-.035 + .014 * S(t * .9)), e.h + w * .035 * S(t * .47), f.r + w * .022 * S(t * .71));
}
/** A missile leaves the pod on one side: the machine rolls away from it for a moment. */
export function kick(o, side) { if (o.fl) o.fl.rv += side * .55; }
/** A missile is after it: it breaks away from where that comes from. */
export function breakTurn(o, e, m, time) { o.brk = time + 1.1; o.brS = (m.x - e.x) * Math.cos(e.h) - (m.z - e.z) * Math.sin(e.h) > 0 ? 1 : -1; }

// the hub without the blades, for a geometry whose axis is its own Y (or X, the tail rotor): the triangles that stay within r of the axis
const hubs = new Map();
function hubOf(geo, r) {
  let h = hubs.get(geo); if (h !== undefined) return h; const P = geo.attributes.position, I = geo.index.array, out = [], near = v => P.getX(v) ** 2 + P.getZ(v) ** 2 < r * r;
  for (let i = 0; i < I.length; i += 3) if (near(I[i]) && near(I[i + 1]) && near(I[i + 2])) out.push(I[i], I[i + 1], I[i + 2]);
  h = null; if (out.length) { h = new THREE.BufferGeometry(); for (const n in geo.attributes) h.setAttribute(n, geo.attributes[n]); h.setIndex(new THREE.BufferAttribute(new I.constructor(out), 1)); h.boundingBox = geo.boundingBox; h.boundingSphere = geo.boundingSphere; }
  hubs.set(geo, h); return h;
}
/** Nodes of a downloaded helicopter whose rotors are drawn as discs: the rotor keeps its hub, the tail rotor nothing; whole they only throw the shadow. */
export function discNodes(nodes) {
  if (!nodes.some(n => n.name === 'rotor') || !nodes.some(n => n.name === 'trotor')) return nodes;
  return nodes.map(n => { if (n.name !== 'rotor' && n.name !== 'trotor') return n; const tail = n.name === 'trotor', b = n.lods[0].boundingBox, R = tail ? Math.max(b.max.y, -b.min.y) : Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z);
    return { ...n, lods: n.lods.map(g => (g && !tail ? hubOf(g, R * .19) : null)), sun: n.lods, disc: { tail, R, y: tail ? 0 : (b.min.y + b.max.y) / 2 } }; });
}

const VERT = /* glsl */`
attribute vec4 aP;      // phase, speed of the rotor 0..1, tail rotor, how much of it is left
attribute vec3 aSide;
varying vec2 vL; varying vec4 vP; varying vec4 vRim; varying vec3 vW;
void main() {
	vec4 w = instanceMatrix * vec4( position, 1.0 ); vec4 m = viewMatrix * w; vL = position.xz; vP = aP; vW = w.xyz - instanceMatrix[ 3 ].xyz;
	// the painted tips: pale yellow as on the real machine; from the height of play the ring takes the colour of the side
	vRim.a = smoothstep( 34.0, 62.0, - m.z ); vRim.rgb = mix( vec3( 0.75, 0.66, 0.36 ), aSide * 1.1, vRim.a );
	gl_Position = projectionMatrix * m;
}`;
const FRAG = /* glsl */`
uniform vec4 uSun;      // direction of the light, light of the scene
varying vec2 vL; varying vec4 vP; varying vec4 vRim; varying vec3 vW;
void main() {
	float r = length( vL ); if ( r >= 1.0 ) discard;
	float px = max( fwidth( r ), 1e-4 ), edge = 1.0 - smoothstep( 1.0 - 2.0 * px, 1.0, r ), q = vP.y, a, rim = 0.0; vec3 c = vec3( 0.055, 0.06, 0.056 );
	if ( vP.z > 0.5 ) a = ( 0.2 + 0.22 * smoothstep( 0.75, 0.95, r ) ) * q;      // the tail rotor: an even pale disc
	else {
		// four smears, each dark at its leading edge and fading behind it; slow, they are still blades
		float t = atan( - vL.y, vL.x ), u = fract( ( vP.x - t ) * 0.6366198 ), len = mix( 0.1, 0.5, q ), s = clamp( 1.0 - u / len, 0.0, 1.0 );
		s *= smoothstep( 0.0, 0.02 + px, u ); a = mix( 0.85, 0.4, q ) * s * sqrt( s ) + q * 0.1 * ( 1.6 - r );
		a *= smoothstep( 0.1, 0.2, r ); float w = mix( 0.935, 0.915, vRim.a ); rim = smoothstep( w - px, w + 0.01, r ) * mix( s, mix( 0.55, 0.85, vRim.a ) + mix( 0.45, 0.15, vRim.a ) * s, q );
	}
	// blades that lie across the light shine for a moment in every turn: two paler sectors that stand still
	float g = abs( dot( normalize( vW.xz + 1e-4 ), normalize( vec2( - uSun.z, uSun.x ) + 1e-4 ) ) ); g *= g; g *= g * g;
	c = mix( c, vec3( 0.5, 0.52, 0.52 ), 0.42 * g ); a = mix( a, a + 0.03, g ); a = max( a, rim * mix( 0.62, 0.92, vRim.a ) );
	c = mix( c * uSun.w, vRim.rgb * max( uSun.w, 0.6 * vRim.a ), rim );      // far away it is a sign and is read at night too
	gl_FragColor = vec4( c, a * edge * vP.w );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export class Rotors {
  constructor(scene, world, fx) {
    this.scene = scene; this.world = world; this.fx = fx; this.list = []; this.n = 0; this.night = 1; this.m = new THREE.Matrix4(); this.s = new THREE.Matrix4(); this.turnX = new THREE.Matrix4().makeRotationZ(Math.PI / 2); this.washed = 0;
    const g = new THREE.RingGeometry(.09, 1, 40, 1); g.rotateX(-Math.PI / 2); this.P = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); g.setAttribute('aP', this.P); g.setAttribute('aSide', this.C);
    this.mat = new THREE.ShaderMaterial({ uniforms: { uSun: { value: new THREE.Vector4(0, 1, 0, 1) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const o = this.mesh = new THREE.InstancedMesh(g, this.mat, MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.P.setUsage(THREE.DynamicDrawUsage); this.C.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.renderOrder = 6; o.matrixAutoUpdate = false; o.count = 0; o.name = 'rotors'; scene.add(o);
  }
  /** one rotor: matrix of its node without its own turning, its disc, phase, speed 0..1, colour of the side, how much is left */
  put(matrix, d, phase, q, side, left = 1) {
    if (this.n >= MAX) return; const i = this.n++, R = d.R; this.m.copy(matrix); this.s.makeTranslation(0, d.y, 0); this.m.multiply(this.s); if (d.tail) this.m.multiply(this.turnX); this.s.makeScale(R, R, R); this.m.multiply(this.s); this.mesh.setMatrixAt(i, this.m);
    this.P.setXYZW(i, phase % TAU, q, d.tail ? 1 : 0, left); const c = side?.c; this.C.setXYZ(i, c ? c.r : .6, c ? c.g : .6, c ? c.b : .6);
  }
  /** Turns the rotors of the drawn helicopter o (a fallen one too) and puts their discs in. q: 0 stands, 1 full speed. */
  spin(o, e, dt, q, left = 1) {
    const n = o.n; o.ph = ((o.ph ?? e.id * 1.7) + (1 + 4 * q) * dt) % TAU;      // the pattern turns slowly forward whatever the picture rate
    if (n.rotor) n.rotor.rotation.y = (n.rotor.rotation.y + Math.min(26 * dt * (.15 + .85 * q), .6)) % TAU; if (n.trotor) n.trotor.rotation.x = (n.trotor.rotation.x + Math.min(34 * dt, .6)) % TAU;
    o.disc = q; o.discK = left;
  }
  /** after o.g has its matrices for this picture */
  draw(o, side) {
    if (o.disc === undefined || !(o.discK > 0)) return; o.rm.nodes.forEach((nd, i) => { if (!nd.disc) return; const p = o.body.parts[i], par = p.parent; this.s.makeTranslation(p.position.x, p.position.y, p.position.z); M.multiplyMatrices(par.matrixWorld, this.s); this.put(M, nd.disc, o.ph, o.disc, side, o.discK); });
  }
  /** a helicopter that is seen: it takes its part in the wind */
  seen(e, o) { this.list.push(e, o); }
  // the wind under the rotors, for the six nearest to the place the camera looks at
  wind(dt, aim, low) {
    const L = [], w = this.world; for (let i = 0; i < this.list.length; i += 2) { const e = this.list[i]; L.push([(e.x - aim.x) ** 2 + (e.z - aim.z) ** 2, e, this.list[i + 1]]); } this.list.length = 0; L.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < L.length && i < 6; i++) {
      const [, e, o] = L[i], g = Math.max(w.heightAt(e.x, e.z), w.waterY), h = o.g.position.y - g, k = clamp((14 - h) / 10, 0, 1) * clamp(1.15 - e.sp / 14, .15, 1), R = o.rm.nodes.find(n => n.disc && !n.disc.tail)?.disc.R || 4;
      if (i < 3) w.setWash?.(i, e.x, e.z, R * 2.2, k); if ((o.wsh = (o.wsh || 0) - dt) > 0) continue; o.wsh = low ? .34 : .2; this.fx.wash(e.x, g, e.z, R, k, o.fl?.vx, o.fl?.vz);
    }
    const n = Math.min(3, L.length); for (let i = n; i < this.washed; i++) w.setWash?.(i, 0, 0, 1, 0); this.washed = n;
  }
  end() {
    const n = this.n, m = this.mesh; m.count = n; m.visible = n > 0; this.n = 0; if (!n) return; for (const a of [m.instanceMatrix, this.P, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    const v = this.world.env, d = v?.sunDir, u = this.mat.uniforms.uSun.value; if (d) u.set(d[0], d[1], d[2], 0); u.w = 1 - .86 * clamp(v?.lights || 0, 0, 1);
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); }
}
const M = new THREE.Matrix4();
