// What a hit leaves on a ship: a scorched hole on the very plates that were struck. The triangles of the hull around the hit are copied once, lie a
// hand's breadth outside it and move with the ship; the shader draws the hole, soot licking up from it and embers that die away. Only a picture.
import * as THREE from 'three';
const MAX = 8, EACH = 3, MOVES = /turret|barrel|radar|rotor|gun/;
const VERT = /* glsl */`
attribute vec4 aC; attribute float aT; varying vec3 vP; varying vec4 vC; varying float vT; varying vec3 vN;
void main() { vP = position; vC = aC; vT = aT; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position + normal * 0.035, 1.0 ); }
`;
const FRAG = /* glsl */`
varying vec3 vP; varying vec4 vC; varying float vT; varying vec3 vN; uniform float uT, uK;
float h3( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
void main() {
	vec3 q = vP - vC.xyz; q.y *= q.y > 0.0 ? 0.72 : 1.25;                                        // soot climbs
	float n = n3( vP * 2.1 + vC.w ) * 0.6 + n3( vP * 5.7 ) * 0.4, d = length( q ) / vC.w + ( n - 0.5 ) * 0.75, age = uT - vT;
	float soot = ( 1.0 - smoothstep( 0.3, 1.0, d ) ) * 0.88, hole = 1.0 - smoothstep( 0.2, 0.27, d ), rim = smoothstep( 0.2, 0.27, d ) * ( 1.0 - smoothstep( 0.3, 0.42, d ) );
	float al = max( soot, hole ) * uK * smoothstep( 0.0, 0.12, age ); if ( al < 0.01 ) discard;
	vec3 c = mix( vec3( 0.022, 0.02, 0.019 ), vec3( 0.075, 0.066, 0.06 ), rim * n ) * ( 1.0 - hole * 0.8 );
	c += vec3( 1.0, 0.24, 0.03 ) * ( exp( - age / 7.0 ) * ( 1.0 - smoothstep( 0.1, 0.5, d ) ) * smoothstep( 0.5, 0.8, n3( vP * 6.5 + floor( uT * 3.0 ) * 0.02 ) ) * 1.6 );
	gl_FragColor = vec4( c, al );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;
export class Scars {
  constructor(scene) {
    this.scene = scene; this.L = new Map(); this.t = 0; this.v = new THREE.Vector3(); this.i = new THREE.Matrix4();
    this.m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  }
  /** Ship e, drawn by o, is struck at (x, y, z); R is the size of the mark. */
  add(e, o, x, y, z, R) {
    if (!o?.rm || !o.g) return; let q = this.L.get(e.id); if (!q) { if (this.L.size >= MAX) this.drop(this.L.keys().next().value); q = { S: [], m: null, k: 1 }; this.L.set(e.id, q); }
    o.g.updateMatrixWorld(true); const c = this.v.set(x, y, z).applyMatrix4(this.i.copy(o.g.matrixWorld).invert()), P = [], N = [], T = [], R2 = R * R * 2.2, a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
    for (const nd of o.rm.nodes) {
      if (MOVES.test(nd.name)) continue; const g = nd.lods[0], A = g?.attributes.position, ix = g?.index; if (!A) continue; const m = ix ? ix.count : A.count;
      for (let i = 0; i < m && P.length < 45000; i += 3) {
        let near = false; for (let k = 0; k < 3; k++) { const v = ix ? ix.getX(i + k) : i + k; T[k * 3] = A.getX(v) + nd.pos[0]; T[k * 3 + 1] = A.getY(v) + nd.pos[1]; T[k * 3 + 2] = A.getZ(v) + nd.pos[2]; }
        const lo = j => Math.min(T[j], T[j + 3], T[j + 6]), hi = j => Math.max(T[j], T[j + 3], T[j + 6]), out = (j, w) => { const d = Math.max(lo(j) - w, w - hi(j), 0); return d * d; }; near = out(0, c.x) + out(1, c.y) + out(2, c.z) < R2; if (!near) continue;
        a.set(T[3] - T[0], T[4] - T[1], T[5] - T[2]); b.set(T[6] - T[0], T[7] - T[1], T[8] - T[2]); n.crossVectors(a, b); const l = n.length(); if (l < 1e-7) continue; n.multiplyScalar(1 / l); for (let k = 0; k < 9; k++) P.push(T[k]); for (let k = 0; k < 3; k++) N.push(n.x, n.y, n.z);
      }
    }
    q.S.push({ P, N, c: [c.x, c.y, c.z, R], t: this.t }); if (q.S.length > EACH) q.S.shift(); this.build(q); return [c.x, c.y, c.z];
  }
  build(q) {
    const g = new THREE.BufferGeometry(), cat = k => new Float32Array(q.S.flatMap(s => s[k])), C = [], T = []; for (const s of q.S) for (let i = s.P.length / 3; i--;) { C.push(...s.c); T.push(s.t); }
    g.setAttribute('position', new THREE.BufferAttribute(cat('P'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat('N'), 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(C), 4)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(T), 1));
    if (q.m) { q.m.geometry.dispose(); q.m.geometry = g; } else { const m = q.m = new THREE.Mesh(g, this.m.clone()); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 1; m.name = 'scar'; this.scene.add(m); }
  }
  drop(id) { const q = this.L.get(id); if (!q) return; this.L.delete(id); if (q.m) { this.scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); } }
  /** find(id): how the ship is drawn now, sailing or going down. A repaired ship loses its marks. */
  update(dt, find) {
    this.t += dt; for (const [id, q] of this.L) { const o = find(id); if (!o) { this.drop(id); continue; } if (o.hp > .96) q.k -= dt * .5; if (q.k <= 0) { this.drop(id); continue; } const m = q.m; m.visible = o.g.visible; if (!m.visible) continue; o.g.updateMatrixWorld(true); m.matrix.copy(o.g.matrixWorld); m.matrixWorldNeedsUpdate = true; m.material.uniforms.uT.value = this.t; m.material.uniforms.uK.value = q.k; }
  }
  dispose() { for (const id of [...this.L.keys()]) this.drop(id); this.m.dispose(); }
}
