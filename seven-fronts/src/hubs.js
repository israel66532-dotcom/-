// Wheels that roll and steer. The downloaded lorries, cars and the motorcycle are one mesh each; their wheels are found when the file is read (every
// triangle inside the cylinder of a wheel) and get the number of their hub, one value per vertex. The vertex shader turns them, so it costs no draw
// call. While the body leans and dives on its springs the wheels stay on the ground.
import * as THREE from 'three';
// per model: inner side of the tyres (x), then the axles from front to back [z, radius]; the first one steers. lean: the wheels lean with the frame
const LORRY = { x: .62, ax: [[2.13, .515], [-.95, .515], [-2.13, .515]] };
export const HUBS = {
  jeep: { x: .8, ax: [[1.957, .565], [-1.78, .565]] }, technical: { x: .71, ax: [[1.79, .39], [-1.488, .39]] }, carbomb: { x: .7, ax: [[1.51, .34], [-1.5, .34]] },
  truck: LORRY, ew: LORRY, lahak: LORRY, grad: { x: .66, ax: [[2.23, .57], [-.967, .57], [-2.237, .57]] }, moto: { x: 0, lean: 1, ax: [[1.09, .53], [-1.097, .53]] },
};
/** marks the wheels of a decoded mesh (models-ext-parse.js): adds d.hub, Float32 per vertex: 0 body, 1.. number of the wheel. Vertices shared with the body are doubled */
export function findWheels(key, d) {
  const H = HUBS[key]; if (!H) return d; const P = d.position, I = d.index, own = new Float32Array(d.nv), tri = new Uint8Array(I.length / 3); let any = 0;
  for (let t = 0; t < tri.length; t++) {
    for (let a = 0; a < H.ax.length && !tri[t]; a++) {
      const [z, r] = H.ax[a]; let left = 0, right = 0, out = 0; for (let k = 0; k < 3; k++) { const v = I[t * 3 + k] * 3, x = P[v]; if ((H.x ? Math.abs(x) < H.x : Math.abs(x) > .2) || Math.hypot(P[v + 1] - r, P[v + 2] - z) > r * 1.06) out = 1; else if (x < 0) right++; else left++; }
      if (!out && !(H.x && left && right)) tri[t] = 1 + a * 2 + (left ? 1 : 0);
    }
    if (tri[t]) any++;
  }
  if (!any) return d; const body = new Uint8Array(d.nv), twin = new Map(), more = [], index = new Uint32Array(I); for (let t = 0; t < tri.length; t++) if (!tri[t]) for (let k = 0; k < 3; k++) body[I[t * 3 + k]] = 1;
  for (let t = 0; t < tri.length; t++) if (tri[t]) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; if (!body[v] && (!own[v] || own[v] === tri[t])) { own[v] = tri[t]; continue; } const q = v * 8 + tri[t]; let n = twin.get(q); if (n === undefined) { twin.set(q, n = d.nv + more.length); more.push([v, tri[t]]); } index[t * 3 + k] = n; }
  const n = d.nv + more.length, grow = (A, w) => { const B = new A.constructor(n * w); B.set(A.subarray(0, d.nv * w)); more.forEach(([v], i) => { for (let k = 0; k < w; k++) B[(d.nv + i) * w + k] = A[v * w + k]; }); return B; }, hub = new Float32Array(n); hub.set(own); more.forEach(([, h], i) => { hub[d.nv + i] = h; });
  return { ...d, position: grow(P, 3), normal: grow(d.normal, 3), uv: grow(d.uv, 2), index: n > 65535 ? index : new Uint16Array(index), hub, nv: n };
}
const PARS = /* glsl */`attribute float aHub;
attribute vec4 aRun;      // angle of the wheels, steering, roll and pitch of the body
uniform vec4 uHub[ 7 ];      // middle of a wheel, w: 1 steers
vec3 hubTurn( vec3 v, vec2 a ) { float s = sin( a.x ), c = cos( a.x ); v.yz = vec2( c * v.y - s * v.z, s * v.y + c * v.z ); s = sin( a.y ); c = cos( a.y ); v.xz = vec2( c * v.x + s * v.z, c * v.z - s * v.x ); return v; }
vec3 hubLevel( vec3 v ) { float s = sin( aRun.w ), c = cos( aRun.w ); v.yz = vec2( c * v.y + s * v.z, c * v.z - s * v.y ); s = sin( aRun.z ); c = cos( aRun.z ); v.xy = vec2( c * v.x + s * v.y, c * v.y - s * v.x ); return v; }
`;
/** makes a unit material turn the wheels found above */
export function rollWheels(mat, key) {
  const H = HUBS[key]; if (!H) return mat; const U = { value: Array.from({ length: 7 }, () => new THREE.Vector4()) }, before = mat.onBeforeCompile, ck = mat.customProgramCacheKey;
  H.ax.forEach(([z, r], a) => { for (const q of [0, 1]) U.value[1 + a * 2 + q].set(H.x ? (q ? 1 : -1) * (H.x + .2) : 0, r, z, !a && !H.lean ? 1 : 0); });
  mat.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r); sh.uniforms.uHub = U; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif ( aHub > 0.5 ) objectNormal = hubLevel( hubTurn( objectNormal, vec2( aRun.x, aRun.y * uHub[ int( aHub + 0.5 ) ].w ) ) );')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( aHub > 0.5 ) { vec4 hC = uHub[ int( aHub + 0.5 ) ]; transformed = hubLevel( hC.xyz + hubTurn( transformed - hC.xyz, vec2( aRun.x, aRun.y * hC.w ) ) ); }');
  };
  mat.customProgramCacheKey = function () { return (ck ? ck.call(this) : '') + '|hub'; }; mat.userData.hubs = true; return mat;
}
