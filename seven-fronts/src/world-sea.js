// The sea: one large quad out to the horizon. Swell from a sea-spectrum slope map, colour from the water column over a sandy bed, breakers that
// follow the distance to the shore, foam (scanned, CC0), sun glitter, sky mirror, wakes. Rivers and the salt lake share the material.
import * as THREE from 'three';
import WAVES from '../assets/sea/waves.webp';
import FOAM from '../assets/sea/foam.webp';
import { MAP, EXT, HN, HS } from './world-terrain.js';
import { GLSL_COMMON } from './world-glsl.js';

const REACH = 1500, WAKES = 8;

const VERT = /* glsl */`
#include <common>
#ifndef W_PLAIN
#include <shadowmap_pars_vertex>
#endif
varying vec3 vWPos;
void main() {
	vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
	vec4 mvPosition = viewMatrix * worldPosition;
	vWPos = worldPosition.xyz;
	gl_Position = projectionMatrix * mvPosition;
#ifndef W_PLAIN
	#include <shadowmap_vertex>
#endif
}
`;
const FRAG = /* glsl */`
#include <common>
#ifndef W_PLAIN
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
#endif
varying vec3 vWPos;
#define W_SEA
${GLSL_COMMON}
uniform vec3 wWaterDeep;
uniform vec3 wWaterShallow;
uniform vec3 wFoamCol;
uniform vec3 wSunCol;           // colour * intensity
uniform vec3 wSkyCol;           // hemisphere sky * intensity
uniform vec3 wSkyTop;
uniform vec3 wSkyHor;
uniform vec4 wWaterP;           // wave amplitude, glint power, glitter gain, brightness of the bed
uniform vec4 wLakeP;            // salt lake: centre xz, radius, on
uniform sampler2D wShoreTex;    // R share of water within a dozen units, G distance to the nearest land, B open sea (0: a lake)
uniform sampler2D wWaveTex;     // slopes xz, height
uniform sampler2D wFoamTex;     // foam scan, equalised: a threshold is a share of the area
uniform sampler2D wFarTex;      // heights beyond the map
uniform vec4 wFarP;             // origin, 1 / size, on
uniform vec4 wSwell;            // direction the swell runs (xz)
#ifndef W_PLAIN
uniform vec4 wWake[ ${WAKES} ]; // x, z, heading, half length (negative: a fixed platform of that radius)
uniform vec4 wWakeP;            // number
#endif
vec3 wTap( vec2 p, float ang, float per, float run ) {
	// one layer of the sea, turned to its own direction and running along it
	float c = cos( ang ), s = sin( ang ); vec2 d = vec2( wSwell.x * c - wSwell.y * s, wSwell.x * s + wSwell.y * c );
	vec2 q = vec2( dot( p, d ) - run, dot( p, vec2( - d.y, d.x ) ) ) / per;
	vec3 v = texture2D( wWaveTex, q ).rgb * 2.0 - 1.0;
	return vec3( d * v.x + vec2( - d.y, d.x ) * v.y, v.z );
}
void main() {
	vec2 xz = vWPos.xz;
	float far = wOutside( xz ); vec2 hs = texture2D( wHeightTex, W_UVH( xz ) ).rg; float h = hs.r;
	if ( wFarP.w > 0.5 && far > 70.0 ) h = mix( h, texture2D( wFarTex, ( xz - wFarP.xy ) * wFarP.z ).r, smoothstep( 70.0, 100.0, far ) );
	float depth = - h;
	if ( depth < - 0.25 ) discard;
	float t = wTimeV.x, vd = distance( cameraPosition, vWPos );
	vec3 sh = texture2D( wShoreTex, ( xz + 104.0 ) / ( wGrid.w + 208.0 ) ).rgb;
	float lake = wLakeP.w * ( 1.0 - smoothstep( wLakeP.z - 5.0, wLakeP.z, distance( xz, wLakeP.xy ) ) );
	float river = ( 1.0 - smoothstep( 0.26, 0.46, sh.r ) ) * ( 1.0 - lake );
	float open = sh.b * ( 1.0 - lake ) * ( 1.0 - river ), sd = sh.g;
	vec4 nz = texture2D( wNoiseTex, xz * ( 1.0 / 61.0 ) + vec2( t * 0.004, 0.0 ) );

	// --- swell, wind waves and ripples; the swell flattens on the shelf, the ripples fade with distance before they flicker
	float calm = smoothstep( 0.0, 2.2, depth ), wamp = wWaterP.x * mix( 0.45, 1.0, open ) * ( 1.0 - 0.75 * lake ) * ( 1.0 - 0.6 * river );
	vec3 w1 = wTap( xz, 0.0, 74.0, t * 2.6 ), w2 = wTap( xz, 0.62, 31.0, t * 1.7 );
	float gust = 0.7 + 0.6 * nz.r;
	vec2 sl = ( w1.xy * ( 0.5 + 0.5 * calm ) + w2.xy * 0.8 * gust );
	float crest = w1.z * 0.65 + w2.z * 0.35;
#ifndef W_PLAIN
	vec3 w3 = wTap( xz, - 0.85, 9.7, t * 0.95 );
	sl += w3.xy * 0.62 * gust * ( 1.0 - smoothstep( 60.0, 260.0, vd ) );
#endif
	sl *= wamp;

	// --- breakers: the phase follows the distance to the shore, bent a little so that no line is a copy of the coast
	float T1 = 6.4, warp = ( nz.g - 0.5 ) * 7.0 + ( nz.b - 0.5 ) * 2.0;
	float ph = ( sd + warp ) / 6.2 + t / T1, f = fract( ph ), id = floor( ph );
#ifdef W_PLAIN
	float seg = 0.5 + 0.9 * ( fract( nz.b * 2.0 + id * 0.381 ) - 0.5 ) * smoothstep( 0.0, 0.3, nz.a );
#else
	float seg = texture2D( wNoiseTex, vec2( dot( xz, vec2( - wSwell.y, wSwell.x ) ) / 90.0 + id * 0.137, id * 0.31 + sd * 0.004 ) ).g;
#endif
	float zone = open * smoothstep( 15.0, 7.0, sd + warp * 0.3 ) * smoothstep( 0.34, 0.6, seg + 0.18 * smoothstep( 9.0, 3.0, sd ) );
	float rise = open * smoothstep( 24.0, 9.0, sd ) * smoothstep( 0.0, 3.0, sd );
	sl += - wSwell.xy * rise * 0.5 * ( smoothstep( 0.72, 1.0, f ) - smoothstep( 0.0, 0.2, f ) * smoothstep( 0.5, 0.2, f ) );      // the wave standing up in front of the break

	vec3 N = normalize( vec3( - sl.x, 1.0, - sl.y ) );
	vec3 V = normalize( cameraPosition - vWPos );
	float ndv = max( dot( N, V ), 0.0 );
	float fres = 0.02 + 0.9 * pow( 1.0 - ndv, 5.0 ) / ( 1.0 + 1.5 * wamp );
	float sunK = 1.0 - smoothstep( 0.1, 0.8, max( h, 0.0 ) + hs.g - vWPos.y ) * wCloudQ.z;
#ifndef W_PLAIN
	sunK *= mix( 1.0, wCloud( vWPos ), 0.6 ) * mix( 1.0, getShadowMask(), 0.8 );
#endif

	// --- the water column: red goes first, then green; what is left of the sandy bed shines through as turquoise
	float d = max( depth + crest * 0.12 * calm, 0.0 );
	vec3 tr = exp( - d * vec3( 1.15, 0.30, 0.22 ) );
	float off = 1.0 - exp( - d * 0.27 - max( sd - 22.0, 0.0 ) * 0.022 );
	vec3 body = mix( wWaterShallow, wWaterDeep, off );
	body = body * ( 1.0 - tr ) + vec3( 0.50, 0.43, 0.31 ) * wWaterP.w * tr * 0.62;
	body *= 0.88 + 0.3 * nz.a;                                                                      // wide patches: currents, weed, wind lanes
	body = mix( body, mix( vec3( 0.16, 0.30, 0.27 ), vec3( 0.035, 0.13, 0.14 ), 1.0 - exp( - d * 0.62 ) ) * ( wWaterShallow.g * 3.4 ), lake );
	body = mix( body, mix( vec3( 0.125, 0.135, 0.07 ), vec3( 0.05, 0.068, 0.04 ), 1.0 - exp( - d * 0.62 ) ) * ( wWaterShallow.g * 3.4 ), river );
	float ndl = max( dot( N, wSunDir ), 0.0 );
	vec3 lit = body * ( wSkyCol * 0.32 + wSunCol * ( 0.06 + 0.26 * ndl ) * sunK );
	lit += wWaterShallow * wSunCol * ( sunK * 0.10 * smoothstep( 0.25, 0.95, crest ) * calm * wamp );   // sun through the crests
	// --- sky mirror, sheen and glitter
	vec3 R = reflect( - V, N ); R.y = abs( R.y );
	vec3 sky = mix( wSkyHor, wSkyTop, pow( clamp( R.y, 0.0, 1.0 ), 0.55 ) );
	vec3 Ng = normalize( vec3( - sl.x * 2.1, 1.0, - sl.y * 2.1 ) );
	float hd = max( dot( Ng, normalize( V + wSunDir ) ), 0.0 );
	float fa = texture2D( wFoamTex, ( xz + sl * 1.3 ) * ( 1.0 / 11.0 ) + vec2( t * 0.004, - t * 0.003 ) ).r;
#ifdef W_PLAIN
	float fb = fa, spark = 0.62;
#else
	float fb = texture2D( wFoamTex, ( xz.yx + sl.yx * 1.3 ) * ( 1.0 / 5.1 ) - vec2( t * 0.006, t * 0.004 ) ).r;
	float spark = texture2D( wNoiseTex, xz * ( 1.0 / 0.83 ) + vec2( - t * 0.09, t * 0.07 ) ).a;
#endif
	float glit = pow( hd, wWaterP.y ) * mix( smoothstep( 0.5, 0.85, spark ), 0.2, smoothstep( 70.0, 220.0, vd ) );
	vec3 spec = wSunCol * ( glit * wWaterP.z * 1.4 + pow( hd, 18.0 ) * 0.018 ) * sunK;
	vec3 col = mix( lit, sky, fres ) + spec;

	// --- foam
	float fm = mix( fa * 0.55 + fb * 0.45, 0.5, smoothstep( 180.0, 420.0, vd ) );
	float roll = zone * exp( - f * 7.0 ) * smoothstep( 0.0, 0.035, f );                              // a hard front, a tail left behind
	float left = zone * exp( - f * 1.9 ) * 0.52 + open * 0.34 * smoothstep( 7.0, 0.5, sd );          // lace on the water after it
	float swash = 0.10 + 0.09 * sin( ( t / T1 + warp / 6.2 ) * 6.2832 );
	float edge = 1.0 - smoothstep( 0.02, 0.22 + swash * open, depth + ( fb - 0.5 ) * 0.16 );
	float caps = open * calm * smoothstep( 0.86, 1.2, crest + ( nz.r - 0.5 ) * 1.5 ) * smoothstep( 18.0, 40.0, sd ) * wamp * smoothstep( 0.5, 0.66, nz.b ) * ( 1.0 - smoothstep( 45.0, 130.0, cameraPosition.y ) );     // loose groups, gone from high up
	float lace = max( left, caps * 0.75 ), foam = smoothstep( 1.0 - lace, 1.18 - 0.6 * lace, fm + 0.12 ) * smoothstep( 0.02, 0.16, lace );
	foam = max( foam, smoothstep( 0.18, 0.62, roll * ( 0.55 + 0.75 * fm ) ) );
	foam = max( foam, edge * mix( 1.0, 0.2, river ) * ( 0.45 + 0.55 * fb ) * ( 1.0 - 0.6 * lake ) );
#ifndef W_PLAIN
	// --- wakes: churned water astern, two arms spreading from the bow; a ring of broken water at a platform
	for ( int i = 0; i < ${WAKES}; i++ ) {
		if ( float( i ) >= wWakeP.x ) break;
		vec4 k = wWake[ i ]; vec2 q = xz - k.xy; float L = abs( k.w );
		if ( dot( q, q ) > L * L * 90.0 ) continue;
		if ( k.w < 0.0 ) { float r = length( q ) + ( fb - 0.5 ) * 1.6; foam = max( foam, smoothstep( L + 1.4, L * 0.7, r ) * smoothstep( 0.35, 0.75, fm + 0.15 ) * 0.8 ); continue; }
		vec2 fw = vec2( sin( k.z ), cos( k.z ) ); float a = L - dot( q, fw ), b = abs( dot( q, vec2( fw.y, - fw.x ) ) );      // a: way behind the bow
		if ( a < 0.0 ) continue;
		float fade = exp( - a / ( L * 3.6 ) ), arm = b - a * 0.30 - L * 0.05, wd = 0.25 + a * 0.045;
		float kel = exp( - arm * arm / ( wd * wd ) ) * fade * ( 0.62 + 0.5 * ( nz.a - 0.5 ) );
		float ch = smoothstep( L * 0.24 + a * 0.05, 0.0, b ) * smoothstep( L * 1.6, L * 2.1, a ) * fade * 1.7 + smoothstep( 0.1 + a * 0.42, a * 0.2, b ) * smoothstep( L * 0.5, 0.0, a ) * smoothstep( 0.0, 0.4, a ) * 0.6;
		foam = max( foam, smoothstep( 0.35, 0.95, max( kel, ch ) * ( 0.5 + 0.9 * fm ) ) * 0.9 );
	}
#endif
	foam = max( foam, lake * ( 1.0 - smoothstep( 0.0, 0.3, depth + ( fa - 0.5 ) * 0.3 ) ) );
	vec3 foamLit = wFoamCol * ( wSkyCol * 0.3 + wSunCol * 0.27 * sunK ) * ( 0.82 + 0.25 * fb );
	col = mix( col, foamLit, clamp( foam, 0.0, 1.0 ) * 0.94 );
	float alpha = clamp( smoothstep( - 0.04, 0.55, depth ) + foam, 0.0, 1.0 ) * smoothstep( - 0.2, 0.02, depth );
	col = wHaze( wFowSea( col, vWPos ), vWPos );
	gl_FragColor = vec4( col, alpha );
}
`;

// share of water around each point, distance to the nearest land and open sea or lake, on a grid of two units
function shoreMap(T) {
  const H = T.H, side = MAP + 2 * EXT, n = side + 1, q = 1 / HS, D = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) D[j * n + i] = H[Math.round(j * q) * HN + Math.round(i * q)] < 0 ? 1e4 : 0;
  // the waterline between two samples, so that the lines of the surf are smooth
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const c = j * n + i; if (!D[c]) continue; const h = -H[Math.round(j * q) * HN + Math.round(i * q)]; let m = 1e4;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = H[Math.round((j + b) * q) * HN + Math.round((i + a) * q)]; if (k >= 0) m = Math.min(m, h / (h + k + 1e-4)); }
    D[c] = m;
  }
  const r2 = Math.SQRT2, r5 = Math.sqrt(5), N1 = [[-1, 0, 1], [0, -1, 1], [-1, -1, r2], [1, -1, r2], [-2, -1, r5], [2, -1, r5], [-1, -2, r5], [1, -2, r5]];
  for (const s of [1, -1]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = s > 0 ? x : n - 1 - x, j = s > 0 ? y : n - 1 - y, c = j * n + i; let m = D[c]; if (!m) continue;
    for (const [a, b, w] of N1) { const I = i + a * s, J = j + b * s; if (I >= 0 && J >= 0 && I < n && J < n) { const v = D[J * n + I] + w; if (v < m) m = v; } }
    D[c] = m;
  }
  const G = side / 4, fr = new Float32Array(G * G), tmp = new Float32Array(G * G), sea = new Uint8Array(G * G), st = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { let c = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) if (D[(j * 4 + b) * n + i * 4 + a] > 0) c++; fr[j * G + i] = c / 16; }
  for (let i = 0; i < G; i++) for (const c of [i, (G - 1) * G + i, i * G, i * G + G - 1]) if (fr[c] > .5 && !sea[c]) { sea[c] = 1; st.push(c); }
  while (st.length) { const c = st.pop(), x = c % G; for (const k of [x ? c - 1 : -1, x < G - 1 ? c + 1 : -1, c - G, c + G]) if (k >= 0 && k < G * G && !sea[k] && fr[k] > .5) { sea[k] = 1; st.push(k); } }
  for (let pass = 0; pass < 2; pass++) for (const [A, B, dx, dy] of [[fr, tmp, 1, 0], [tmp, fr, 0, 1]]) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { let a = 0; for (let d = -2; d <= 2; d++) a += A[Math.min(G - 1, Math.max(0, j + d * dy)) * G + Math.min(G - 1, Math.max(0, i + d * dx))]; B[j * G + i] = a / 5; }
  const N = side / 2, out = new Uint16Array(N * N * 4), hf = THREE.DataUtils.toHalfFloat; let lx = 0, lz = 0, ln = 0, wx = 0, wz = 0, wn = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = Math.min(n - 1, i * 2 + 1), b = Math.min(n - 1, j * 2 + 1), o = (j * N + i) * 4, g = Math.min(G - 1, j >> 1) * G + Math.min(G - 1, i >> 1);
    let m = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) m += D[Math.min(n - 1, Math.max(0, b + y)) * n + Math.min(n - 1, Math.max(0, a + x))]; m /= 9;
    let s = sea[g]; if (!s) for (const k of [g - 1, g + 1, g - G, g + G]) if (sea[k]) s = 1;
    out[o] = hf(fr[g]); out[o + 1] = hf(Math.min(400, m)); out[o + 2] = hf(s); out[o + 3] = hf(1);
    if (s && m > 0) { wx += i; wz += j; wn++; } else { lx += i; lz += j; ln++; }
  }
  // the swell runs from the open water to the land
  let dx = 1, dz = 0; if (wn && ln) { dx = lx / ln - wx / wn; dz = lz / ln - wz / wn; const l = Math.hypot(dx, dz); if (l > 2) { dx /= l; dz /= l; } else { dx = 1; dz = 0; } }
  return { data: out, N, dir: [dx, dz], any: D.some(v => v > 0) };
}
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); t.needsUpdate = true; return t; };
function picture(u, src, aniso, dead) {
  if (typeof Image === 'undefined') return;
  const im = new Image(); im.onload = () => { if (dead()) return; const t = new THREE.Texture(im), old = u.value; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; u.value = t; old.dispose(); };
  im.src = src;
}

export function createWater(T, U, WU, opts = {}) {
  const S = shoreMap(T), F = T.far && T.far.h ? T.far : null; if (!S.any) return null;
  const shore = new THREE.DataTexture(S.data, S.N, S.N, THREE.RGBAFormat, THREE.HalfFloatType); shore.magFilter = shore.minFilter = THREE.LinearFilter; shore.needsUpdate = true;
  let farTex = flat(0, 0, 0);
  if (F) { const a = new Uint16Array(F.n * F.n); for (let i = 0; i < a.length; i++) a[i] = THREE.DataUtils.toHalfFloat(F.h[i]); farTex = new THREE.DataTexture(a, F.n, F.n, THREE.RedFormat, THREE.HalfFloatType); farTex.magFilter = farTex.minFilter = THREE.LinearFilter; farTex.needsUpdate = true; }
  const uniforms = THREE.UniformsUtils.clone(THREE.UniformsLib.lights);        // filled by the renderer (lights: true)
  for (const k in U) uniforms[k] = U[k]; for (const k in WU) uniforms[k] = WU[k];
  uniforms.wShoreTex = { value: shore }; uniforms.wWaveTex = { value: flat(128, 128, 128) }; uniforms.wFoamTex = { value: flat(110, 110, 110) };
  uniforms.wFarTex = { value: farTex }; uniforms.wFarP = { value: F ? new THREE.Vector4(F.x0, F.z0 ?? F.x0, 1 / F.size, 1) : new THREE.Vector4() };
  uniforms.wSwell = { value: new THREE.Vector4(S.dir[0], S.dir[1], 0, 0) };
  const wakes = Array.from({ length: WAKES }, () => new THREE.Vector4()), wakeP = new THREE.Vector4(); uniforms.wWake = { value: wakes }; uniforms.wWakeP = { value: wakeP };
  let dead = false; const an = opts.aniso || 1; picture(uniforms.wWaveTex, WAVES, an, () => dead); picture(uniforms.wFoamTex, FOAM, an, () => dead);

  const a = -REACH, b = MAP + REACH, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a, 0, a, a, 0, b, b, 0, a, b, 0, b]), 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, lights: !opts.plain, defines: opts.plain ? { W_PLAIN: 1 } : {} });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = T.waterY; mesh.renderOrder = 1; mesh.receiveShadow = !opts.plain; mesh.frustumCulled = false; mesh.name = 'world-water'; mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
  return {
    mesh, uniforms,
    /** list: [x, z, heading, half length]; a negative length is a fixed platform. The nearest eight are enough. */
    setWakes(list) { const n = Math.min(WAKES, list.length); for (let i = 0; i < n; i++) wakes[i].fromArray(list[i]); wakeP.x = n; },
    dispose() { dead = true; geo.dispose(); mat.dispose(); shore.dispose(); for (const k of ['wFarTex', 'wWaveTex', 'wFoamTex']) uniforms[k].value.dispose(); },
  };
}
