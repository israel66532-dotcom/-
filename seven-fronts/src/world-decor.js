// Instanced scenery: trees, bushes, rocks. One InstancedMesh per (geometry variant, map region) so regions cull,
// swap-remove for clearDecor. Geometry comes from models.js DECOR when present, else from small built-in fallbacks.
import * as THREE from 'three';
import { DSTRIDE, DECOR_TYPES, MAP, HN, HS } from './world-terrain.js';
import { createProps } from './props-draw.js';
import { patchMaterial, lampField, createLampSprites } from './world-glsl.js';
import { getAssets } from './assets-state.js';

// ---- plant impostors -----------------------------------------------------------------------------------------------------------
// Trees and shrubs are camera-facing quads showing baked views of scanned plants (assets/p, 4 yaw x 2 elevation views per layer,
// albedo + coverage and view-space normal + occlusion). The instance matrix is not a transform here:
//   column 0 = (world height, atlas layer, own yaw, sphere radius / height)   column 1.x = wind flex   column 2.x, .y = thrown by a blast: which way, when (0 = it stands)   column 3 = base position
// The quad is centred on the plant's bounding sphere, turned to the eye (or to the sun in the shadow pass, so the shadow has the
// plant's real outline), the nearest baked yaw is shown and the two elevations are cross-faded with the base kept on the ground.
const IMP_VERT_PARS = /* glsl */`
uniform vec3 wSunDir;
uniform vec4 wImpP;             // elevation of the lower and the upper baked row (rad), 1 / (upper - lower), baked yaws per row
varying vec2 vQ;
varying vec4 vImp;              // layer, baked yaw tile (+ 8 when shown mirrored), blend to the upper row, world radius
varying vec4 vBas;              // sin / cos of the eye's yaw, vertical shift of the lower and upper row (sphere radii)
varying float vImpS;            // 1 foliage (light passes through), 0 solid (boulders)
#ifdef W_VEIL
uniform vec4 wVeil[ W_VEIL ];   // units the player sees that stand behind a plant (view-crown.js): place, radius
uniform float wVeilW[ W_VEIL ]; // how much each counts (eases in and out)
uniform int wVeilN;
varying float vVeil;            // how far this crown is thinned out, 0..1
#endif
`;
const IMP_VERT_WORLD = /* glsl */`
#ifdef USE_INSTANCING
	{
		vec4 wI0 = instanceMatrix[ 0 ];
		vec3 wIP = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
		float wHw = wI0.x, wRw = wI0.x * wI0.w;
		vec3 wCt = wIP + vec3( 0.0, 0.5 * wHw, 0.0 );
		vec3 wEye = isOrthographic ? normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) ) : normalize( cameraPosition - wCt );
		float wEl = asin( clamp( wEye.y, - 0.999, 0.999 ) );
		vec2 wEh = normalize( wEye.xz + vec2( 1e-5, 0.0 ) );
		float wFr = floor( ( atan( wEh.x, wEh.y ) - wI0.z ) * 0.636619772 + 0.5 );
		vec3 wRt = vec3( wEh.y, 0.0, - wEh.x );
		vec3 wUpv = cross( wEye, wRt );
		float wCy = 0.5 / wI0.w;
		vec2 wShf = wCy * ( vec2( cos( wImpP.x ), cos( wImpP.y ) ) - cos( wEl ) );
		vec2 wQ = vec2( position.x, position.y * ( 1.0 + wCy * ( cos( wImpP.x ) - cos( wImpP.y ) ) ) );
		wWorld = vec4( wCt + ( wRt * wQ.x + wUpv * wQ.y ) * wRw, 1.0 );
		// wind: the crown leans with the gusts and springs back
		float wT = clamp( wQ.y * 0.5 + 0.5, 0.0, 1.0 ) * wHw;
		float wPh = dot( wIP.xz, vec2( 0.37, 0.23 ) );
		float wGust = textureLod( wNoiseTex, wIP.xz * 0.011 - wWindV.xy * wTimeV.x * 0.035, 0.0 ).r;
		float wLean = ( 0.35 + 1.3 * wGust ) * ( 0.6 + 0.4 * sin( wTimeV.x * 1.9 + wPh ) + 0.2 * sin( wTimeV.x * 3.7 + wPh * 1.7 ) );
		wWorld.xz += wWindV.xy * ( wLean * wT * wT * wWindV.z * instanceMatrix[ 1 ].x );
		wWorld.xz += rotorWash( wIP.xz, wT, wPh ) * min( 1.0, instanceMatrix[ 1 ].x );
		// thrown by a blast: slowly at first, then faster, a small rebound, and it stays lying (its picture turns about the trunk instead of the upright)
		bool wDown = instanceMatrix[ 2 ].y > 0.0;
		if ( wDown ) {
			float k = clamp( ( wTimeV.x - instanceMatrix[ 2 ].y ) / 1.05, 0.0, 1.3 ), a = 1.47 * min( k * k, 1.0 ) - 0.09 * sin( clamp( ( k - 1.0 ) / 0.3, 0.0, 1.0 ) * 3.1416 );
			vec3 ax = vec3( sin( instanceMatrix[ 2 ].x ) * sin( a ), cos( a ), cos( instanceMatrix[ 2 ].x ) * sin( a ) ), sd = cross( ax, wEye );
			sd /= max( length( sd ), 0.05 );
			wQ = position.xy; wShf = vec2( 0.0 );
			wWorld = vec4( wIP + vec3( 0.0, 0.12 * wRw * sin( a ), 0.0 ) + ax * ( 0.5 * wHw + wQ.y * wRw ) + sd * ( wQ.x * wRw ), 1.0 );
		}
		// atlases with fewer than four yaws show the missing quarter turns mirrored: a different tree, not a repeat
		float wQt = mod( wFr, 4.0 ), wTl = mod( wQt, wImpP.w );
		vImpS = instanceMatrix[ 1 ].y;
		vQ = wQ; vImp = vec4( wI0.y, wTl + 8.0 * step( wImpP.w - 0.5, wQt ), wDown ? 0.0 : clamp( ( wEl - wImpP.x ) * wImpP.z, 0.0, 1.0 ), wRw ); vBas = vec4( wEh, wShf );
#ifdef W_VEIL
		// does the crown stand between the eye and a unit? Along the view: from beside the unit to where the line of sight passes over the top
		vVeil = 0.0;
		if ( ! wDown && vImpS > 0.5 && wHw > 1.5 ) {
			float cr = wHw * sqrt( max( wI0.w * wI0.w - 0.25, 0.02 ) ), ct = length( wEye.xz ) / max( wEye.y, 0.15 );
			for ( int i = 0; i < wVeilN; i ++ ) {
				vec4 u = wVeil[ i ]; vec2 d = wIP.xz - u.xz;
				float al = dot( d, wEh ), sd = abs( dot( d, vec2( wEh.y, - wEh.x ) ) ), far = max( wIP.y + wHw - u.y, 0.0 ) * ct;
				float k = smoothstep( - cr, - 0.3 * cr, al ) * ( 1.0 - smoothstep( far, far + 2.0, al ) ) * ( 1.0 - smoothstep( 0.8, 1.15, sd / ( cr + u.w ) ) );
				vVeil = max( vVeil, k * wVeilW[ i ] );
			}
		}
#endif
	}
#endif
`;
const IMP_FRAG_PARS = /* glsl */`
uniform highp sampler2DArray wPA;   // rgb albedo, a coverage
uniform highp sampler2DArray wPN;   // r occlusion, g nx, b depth, a ny
uniform vec4 wImpQ;                 // cos / sin of the lower row's elevation, cos / sin of the upper row's
uniform vec4 wImpP;
varying vec2 vQ;
varying vec4 vImp;
varying vec4 vBas;
varying float vImpS;
#ifdef W_VEIL
varying float vVeil;
#endif
vec3 wImpN; float wImpAO;
float wImpFlip() { return 1.0 - 2.0 * step( 7.5, vImp.y ); }
vec3 wImpUV( vec2 q, float row ) { return vec3( ( clamp( q.x * wImpFlip(), - 0.985, 0.985 ) * 0.5 + 0.5 + vImp.y - 8.0 * step( 7.5, vImp.y ) ) / wImpP.w, ( 0.5 - clamp( q.y, - 0.985, 0.985 ) * 0.5 + row ) * 0.5, floor( vImp.x + 0.5 ) ); }
float wImpIn( vec2 q ) { return step( max( abs( q.x ), abs( q.y ) ), 0.985 ); }
`;
const IMP_FRAG_COLOR = /* glsl */`
	vec2 wq0 = vec2( vQ.x, vQ.y - vBas.z ), wq1 = vec2( vQ.x, vQ.y - vBas.w );
	vec3 wu0 = wImpUV( wq0, 0.0 ), wu1 = wImpUV( wq1, 1.0 );
	vec4 wa0 = texture( wPA, wu0 ), wa1 = texture( wPA, wu1 );
	float wc0 = wa0.a * wImpIn( wq0 ) * ( 1.0 - vImp.z ), wc1 = wa1.a * wImpIn( wq1 ) * vImp.z;
	float wAl = wc0 + wc1;
	// a crown in front of a unit keeps about a quarter (one of four samples of a point: even, without a visible raster), the trunk stays whole. The pattern belongs to the screen, so crowns one behind
	// the other leave the same holes and three of them hide no more than one
	float wKeep = 1.0;
#ifdef W_VEIL
	if ( vVeil > 0.003 ) {
		ivec2 bp = ivec2( gl_FragCoord.xy ) & 3, bq = bp >> 1; bp &= 1;
		float bay = ( float( ( ( bp.x ^ bp.y ) * 2 + bp.y ) * 4 + ( bq.x ^ bq.y ) * 2 + bq.y ) + 0.5 ) / 16.0;
		wKeep = 1.0 - 0.73 * vVeil * smoothstep( - 0.6, - 0.25, vQ.y );
#ifdef ALPHA_TO_COVERAGE
		wKeep = clamp( wKeep + ( bay - 0.5 ) * 0.25 * step( wKeep, 0.999 ) * smoothstep( 0.27, 0.36, wKeep ), 0.0, 1.0 );
#else
		if ( wKeep < bay ) discard;
#endif
	}
#endif
#ifdef ALPHA_TO_COVERAGE
	float wA2 = clamp( ( wAl - 0.4 ) / max( fwidth( wAl ), 1e-4 ) + 0.5, 0.0, 1.0 );
	if ( wA2 <= 0.0 ) discard;
	diffuseColor.a = wA2 * wKeep;
#else
	if ( wAl < 0.4 ) discard;
#endif
	vec4 wn0 = texture( wPN, wu0 ), wn1 = texture( wPN, wu1 );
	float wInv = 1.0 / max( wAl, 1e-3 );
	diffuseColor.rgb *= ( wa0.rgb * wc0 + wa1.rgb * wc1 ) * wInv;
	wImpAO = ( wn0.r * wc0 + wn1.r * wc1 ) * wInv;
	{
		// baked normals live in the view space of their row: right = horizontal, eye = the row's elevation at the current yaw
		vec3 rt = vec3( vBas.y, 0.0, - vBas.x );
		vec3 e0 = vec3( vBas.x * wImpQ.x, wImpQ.y, vBas.y * wImpQ.x ), e1 = vec3( vBas.x * wImpQ.z, wImpQ.w, vBas.y * wImpQ.z );
		vec2 m0 = wn0.ga * 2.0 - 1.0, m1 = wn1.ga * 2.0 - 1.0;
		m0.x *= wImpFlip(); m1.x *= wImpFlip();
		vec3 N0 = rt * m0.x + cross( e0, rt ) * m0.y + e0 * sqrt( max( 1.0 - dot( m0, m0 ), 0.0 ) );
		vec3 N1 = rt * m1.x + cross( e1, rt ) * m1.y + e1 * sqrt( max( 1.0 - dot( m1, m1 ), 0.0 ) );
		wImpN = normalize( N0 * wc0 + N1 * wc1 + vec3( 0.0, 1e-4, 0.0 ) );
	}
	// rain darkens the leaves a little
	diffuseColor.rgb *= 1.0 - 0.15 * wTimeV.y;
`;
const IMP_FRAG_NORMAL = /* glsl */`
	vec3 normal = normalize( ( viewMatrix * vec4( wImpN, 0.0 ) ).xyz );
	vec3 nonPerturbedNormal = normal;
`;
const IMP_FRAG_SUN = /* glsl */`
	float wSunK = wSunAt( vWPos + vec3( 0.0, 0.3, 0.0 ) ) * wCloud( vWPos );
`;
const IMP_FRAG_AFTER = /* glsl */`
	reflectedLight.indirectDiffuse *= 0.5 + 0.6 * wImpAO;
	reflectedLight.directDiffuse *= 0.5 + 0.5 * wImpAO;
	reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * wLamps( vWPos.xz );
#if NUM_DIR_LIGHTS > 0
	{
		// light that passes through the crown: the side away from the sun is never black
		float wBack = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 );
		reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.05, 1.0, 0.55 ) * ( RECIPROCAL_PI * ( 0.42 * wBack + 0.14 ) * wSunK * wImpAO * vImpS );
	}
#endif
`;
const IMP_DEPTH_ALPHA = /* glsl */`
	{
		float wRow = step( 0.5, vImp.z );
		vec2 wq = vec2( vQ.x, vQ.y - mix( vBas.z, vBas.w, wRow ) );
		if ( texture( wPA, wImpUV( wq, wRow ) ).a * wImpIn( wq ) < 0.4 ) discard;
	}
`;
const VEIL = 32;
function impostorKit(PL, U, tier, veil) {
  const el = (PL.meta.elev || [35, 65]).map((d) => d * Math.PI / 180);
  const IU = {
    wPA: { value: PL.texA }, wPN: { value: PL.texN },
    wImpP: { value: new THREE.Vector4(el[0], el[1], 1 / (el[1] - el[0]), (PL.meta.tiles && PL.meta.tiles[0]) || 4) },
    wImpQ: { value: new THREE.Vector4(Math.cos(el[0]), Math.sin(el[0]), Math.cos(el[1]), Math.sin(el[1])) },
  };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.shadowSide = THREE.DoubleSide; mat.alphaToCoverage = (tier.msaa | 0) > 0; mat.defines = { W_VEIL: VEIL };      // the shadow pass has no veil: the shadow stays whole
  patchMaterial(mat, U, { key: 'imp', uniforms: { ...IU, ...veil }, vertPars: IMP_VERT_PARS, vertWorld: IMP_VERT_WORLD, fragPars: IMP_FRAG_PARS, fragColor: IMP_FRAG_COLOR, fragNormal: IMP_FRAG_NORMAL, fragSun: IMP_FRAG_SUN, fragAfterLights: IMP_FRAG_AFTER });
  const base = mat.onBeforeCompile;
  // the shadow lookup must use the billboard's real position, pushed towards the sun so that a plant does not shadow its own quad
  mat.onBeforeCompile = (sh, r) => { base(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP ) || defined( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n\tvec4 worldPosition = vec4( wWorld.xyz + wSunDir * ( vImp.w * 0.9 ), 1.0 );\n#endif'); };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  patchMaterial(depth, U, { key: 'impdepth', uniforms: IU, vertPars: IMP_VERT_PARS, vertWorld: IMP_VERT_WORLD, fragPars: IMP_FRAG_PARS });
  const dbase = depth.onBeforeCompile;
  depth.onBeforeCompile = (sh, r) => { dbase(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', IMP_DEPTH_ALPHA); };
  const quad = new THREE.PlaneGeometry(2, 2);
  const byKind = {}; PL.meta.layers.forEach((l, i) => { (byKind[l.kind] || (byKind[l.kind] = [])).push(i); });
  return { mat, depth, quad, byKind, layers: PL.meta.layers };
}

const VARIANTS = [3, 3, 3, 3, 3, 4];
const REGION = 80;

// ---- fallback geometry (only used when models.js has no DECOR entry)
function colored(geo, hex, surf) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
  const n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3), gl = new Float32Array(n), sf = new Float32Array(n).fill(surf);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1)); g.setAttribute('surf', new THREE.BufferAttribute(sf, 1));
  g.deleteAttribute('uv');
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry(), names = ['position', 'normal', 'color', 'glow', 'surf'], sizes = [3, 3, 3, 1, 1];
  names.forEach((nm, k) => { const a = new Float32Array(n * sizes[k]); let o = 0; for (const g of list) { a.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; } out.setAttribute(nm, new THREE.BufferAttribute(a, sizes[k])); });
  for (const g of list) g.dispose();
  return out;
}
function fallbackGeo(type, seed) {
  let s = (seed * 2654435761) >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const parts = [];
  const cone = (r, h, y, hex, seg = 7) => { const g = new THREE.ConeGeometry(r, h, seg, 1); g.translate(0, y + h / 2, 0); parts.push(colored(g, hex, 7)); };
  const trunk = (r, h, hex) => { const g = new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1); g.translate(0, h / 2, 0); parts.push(colored(g, hex, 8)); };
  const blob = (x, y, z, rx, ry, hex, surf = 7) => { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(rx, ry, rx); g.translate(x, y, z); parts.push(colored(g, hex, surf)); };
  if (type === 0) { const h = 2.9 + R(); trunk(0.14, h * 0.4, 0x5a4530); for (let i = 0; i < 3; i++) cone(1.05 - i * 0.28, h * 0.42, h * (0.24 + i * 0.22), 0x47783f); }
  else if (type === 1) { const h = 3.3 + R(); trunk(0.1, 0.5, 0x4a3a28); cone(0.48, h, 0.3, 0x3a6b3c, 8); }
  else if (type === 2) { trunk(0.2, 1.0, 0x6a5a44); for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); blob(Math.cos(a) * 0.6, 1.6 + R() * 0.3, Math.sin(a) * 0.6, 0.8, 0.55, 0x7a8a58); } }
  else if (type === 3) { const h = 3.2 + R(); trunk(0.16, h, 0x7a6444); for (let i = 0; i < 7; i++) { const a = i * 0.9, g = new THREE.ConeGeometry(0.28, 1.7, 4, 1); g.rotateZ(-1.15); g.translate(0.8, 0, 0); g.rotateY(a); g.translate(0, h, 0); parts.push(colored(g, 0x4c8a3a, 7)); } }
  else if (type === 4) { for (let i = 0; i < 3; i++) blob((R() - 0.5) * 0.9, 0.25, (R() - 0.5) * 0.9, 0.55 + R() * 0.3, 0.45 + R() * 0.2, 0x5f7a40); }
  else { const n = 1 + (R() * 2 | 0); for (let i = 0; i < n; i++) blob(i ? (R() - 0.5) * 1.6 : 0, 0.2, i ? (R() - 0.5) * 1.6 : 0, (i ? 0.5 : 0.9) + R() * 0.4, (i ? 0.35 : 0.6) + R() * 0.3, 0x9a8f7c, 2); }
  return merge(parts);
}

// Soften low-poly vegetation: leaves get normals blended towards an ellipsoid around the canopy (reads as one soft volume
// instead of facets), a dark-inside / bright-top gradient, and proper surface ids (7 foliage, 8 bark).
function softenFoliage(g) {
  const P = g.attributes.position, N = g.attributes.normal, Cc = g.attributes.color; if (!P || !N || !Cc) return g;
  const n = P.count, leaf = new Uint8Array(n); let cnt = 0, cx = 0, cy = 0, cz = 0, y0 = 1e9, y1 = -1e9, r2 = 0;
  for (let i = 0; i < n; i++) { const r = Cc.getX(i), gg = Cc.getY(i), b = Cc.getZ(i); if (gg > r * 1.04 && gg > b * 1.2) { leaf[i] = 1; cnt++; cx += P.getX(i); cy += P.getY(i); cz += P.getZ(i); const y = P.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  let sf = g.attributes.surf; if (!sf) { sf = new THREE.BufferAttribute(new Float32Array(n), 1); g.setAttribute('surf', sf); }
  if (!g.attributes.glow) g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
  if (!cnt) { for (let i = 0; i < n; i++) if (sf.getX(i) === 0) sf.setX(i, 8); return g; }
  cx /= cnt; cy /= cnt; cz /= cnt;
  for (let i = 0; i < n; i++) if (leaf[i]) { const dx = P.getX(i) - cx, dz = P.getZ(i) - cz; r2 = Math.max(r2, dx * dx + dz * dz); }
  const ey = Math.max(0.2, (y1 - y0) * 0.5), er = Math.max(0.2, Math.sqrt(r2)), yc = cy - ey * 0.25;
  for (let i = 0; i < n; i++) {
    if (!leaf[i]) { if (sf.getX(i) === 0) sf.setX(i, 8); continue; }
    sf.setX(i, 7);
    let dx = (P.getX(i) - cx) / (er * er), dy = (P.getY(i) - yc) / (ey * ey), dz = (P.getZ(i) - cz) / (er * er);
    const il = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= il; dy *= il; dz *= il;
    let nx = N.getX(i) * 0.4 + dx * 0.6, ny = N.getY(i) * 0.4 + dy * 0.6 + 0.12, nz = N.getZ(i) * 0.4 + dz * 0.6;
    const nl = 1 / (Math.hypot(nx, ny, nz) || 1); N.setXYZ(i, nx * nl, ny * nl, nz * nl);
    const t = (P.getY(i) - y0) / (y1 - y0 || 1), tri = (i / 3) | 0, k = (0.66 + 0.46 * t) * (0.93 + 0.14 * (((tri * 2654435761) >>> 0) / 4294967296));
    Cc.setXYZ(i, Cc.getX(i) * k, Cc.getY(i) * k, Cc.getZ(i) * k);
  }
  N.needsUpdate = true; Cc.needsUpdate = true; sf.needsUpdate = true;
  return g;
}

export function createDecor(T, tier, mats, look, LIB) {
  const group = new THREE.Group(); group.name = 'world-decor';
  const geos = [], meshes = [];
  // scanned plants when the atlases are loaded, else the old low-poly scenery
  // (two atlases: trees at 512 px a view, bushes at 256; a kind found in both uses the tree one)
  const AS = getAssets(), SU = mats.decor && mats.decor.userData ? mats.decor.userData.wU : null;
  const kits = [], veil = { wVeil: { value: new Float32Array(VEIL * 4) }, wVeilW: { value: new Float32Array(VEIL) }, wVeilN: { value: 0 } };
  // how high plants stand on every square of 2 u (whole crowns): which units have one in front of them. Felled trees leave their mark, that costs only a place in the list
  const TN = Math.ceil(MAP / 2), tall = new Float32Array(TN * TN), crowns = {
    max: VEIL, count: veil.wVeilN, set(i, x, y, z, r, w) { veil.wVeil.value.set([x, y, z, r], i * 4); veil.wVeilW.value[i] = w; },
    before(x, y, z, dx, dz, tan, r) {      // (dx, dz) towards the eye, tan: how steeply it looks down
      for (let d = 0; d * tan < 12 && d < 24; d += 1.5) for (let q = -1; q < 2; q++) { const i = (x + dx * d + dz * q * r) / 2 | 0, j = (z + dz * d - dx * q * r) / 2 | 0; if (i >= 0 && j >= 0 && i < TN && j < TN && tall[j * TN + i] > y + Math.max(0, d - 2) * tan) return true; }
      return false;
    },
  };
  if (SU && AS) for (const k of ['trees', 'plants']) { const PL = AS[k]; if (PL && PL.texA && PL.meta && PL.meta.layers) { const kit = impostorKit(PL, SU, tier, veil); kits.push(kit); geos.push(kit.quad); } }
  const impOf = (t) => { for (const kit of kits) { const l = kit.byKind[DECOR_TYPES[t]]; if (l) return { kit, list: l }; } return null; };
  // scanned boulders take the biome's rock colour (their own picture is stored nearly grey)
  const rockCol = [0, 1, 2].map((i) => (look.rock[i] + look.rock2[i]) * 0.5), lumOf = (c) => Math.max(0.02, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  // geometry variants
  const geoOf = DECOR_TYPES.map((name, t) => {
    const list = [];
    if (impOf(t)) return list;
    for (let v = 0; v < VARIANTS[t]; v++) {
      let g = null;
      try { if (LIB && typeof LIB[name] === 'function') g = LIB[name](T.seed * 31 + t * 7 + v * 13 + 5); } catch (e) { g = null; }
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.color) g = fallbackGeo(t, T.seed + t * 7 + v);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (t < 5) softenFoliage(g);
      geos.push(g); list.push(g);
    }
    return list;
  });
  // which plant stands there: the map knows four kinds of trees, the atlas has more. Groups (cells of some 26 u) share their choice, so a windbreak
  // or an orchard is of one kind; dry land gets acacias, the coast eucalyptus and citrus, the hills oaks and umbrella pines
  const DRYNESS = { desert: 0.85, redsand: 0.8, steppe: 0.5 }, aridAt = T.geo && T.geo.arid ? T.geo.arid : () => DRYNESS[T.biome] || 0.2, hillAt = (x, z) => T.heightAt ? T.heightAt(x, z) : 0;
  const cellH = (x, z, s, k) => { const h = Math.sin(Math.floor(x / s) * 127.1 + Math.floor(z / s) * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
  const species = (kit, t, i, x, z, flag) => {
    const by = (k) => { const l = kit.byKind[k]; return l ? l[Math.min(l.length - 1, (hash(i, t) * l.length) | 0)] : -1; }, or = (...ks) => { for (const k of ks) { const l = by(k); if (l >= 0) return l; } return 0; };
    const name = DECOR_TYPES[t]; if (t > 3) return by(name); const A = aridAt(x, z), h = hash(i, 21), c = cellH(x, z, 26, t), high = hillAt(x, z) > 2.2;
    if (t === 3) return A > 0.32 && cellH(x, z, 30, 3) < 0.62 ? or(A > 0.5 || h < 0.5 ? 'acacia' : 'olive', name) : by('palm');   // dates in groves, acacias between them
    if (A > 0.6) return h < 0.86 ? or('acacia', name) : by(name);
    if (t === 0) return h < 0.14 ? or('umbrella', name) : h < 0.26 ? or('oak', name) : by(name);
    if (t === 1) return c < 0.42 ? by(name) : c < 0.7 ? (high ? or('pine', name) : or('euca', name)) : or(h < 0.5 ? 'oak' : 'pine', name);
    if (flag) return A < 0.45 && !high && cellH(x, z, 44, 3) < 0.55 ? or('citrus', name) : by(name);
    return h < 0.3 ? or('oak', name) : !high && h < 0.42 ? or('euca', name) : by(name);
  };
  const tintOf = [look.treeTint, look.treeTint, look.treeTint, look.treeTint, look.bushTint, look.rockTint];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const regOf = (v) => Math.max(-1, Math.min(Math.ceil(MAP / REGION), Math.floor(v / REGION)));
  let total = 0, tris = 0;
  // the layer of a scanned plant sits in its instance matrix, so all kinds of one atlas share a draw call per region (trees throw shadows, bushes and
  // stones by the tier: they are kept apart)
  const hash = (i, k) => { let h = Math.imul(i + 1, 2654435761) ^ Math.imul(k + 7, 40503); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const share = new Map(), shareRec = [], REG2 = MAP > 300 ? (tier.decor < 0.4 ? 240 : 120) : 80, reg2 = (v) => Math.max(-1, Math.min(Math.ceil(MAP / REG2), Math.floor(v / REG2)));
  for (let t = 0; t < DECOR_TYPES.length; t++) {
    const a = T.decor[t], n = a.length / DSTRIDE; if (!n) continue;
    const hit = impOf(t);
    if (hit) {
      const imp = hit.kit;
      const cast = tier.decorShadow && (t < 4 || tier.rockShadow);
      for (let i = 0; i < n; i++) {
        const o = i * DSTRIDE; if (a[o + 8] > (tier.plants || tier.decor)) continue;
        const L = species(imp, t, i, a[o], a[o + 2], a[o + 9]), key = (kits.indexOf(imp) * 2 + (cast ? 1 : 0)) * 256 + (reg2(a[o + 2]) + 1) * 16 + reg2(a[o]) + 1;
        let b = share.get(key); if (!b) share.set(key, b = { imp, cast, list: [] }); b.list.push(shareRec.length); shareRec.push([t, i, L]);
      }
      continue;
    }
    const buckets = new Map();
    for (let i = 0; i < n; i++) {
      const o = i * DSTRIDE; if (a[o + 8] > tier.decor) continue;
      const v = ((i * 7 + Math.abs(a[o] * 3.1 | 0)) >>> 0) % VARIANTS[t];
      const key = v * 256 + (regOf(a[o + 2]) + 1) * 16 + regOf(a[o]) + 1;
      let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(i);
    }
    for (const [key, list] of buckets) {
      const v = (key / 256) | 0, geo = geoOf[t][v], rock = t === 5;
      const mesh = new THREE.InstancedMesh(geo, rock ? mats.rock : mats.decor, list.length);
      mesh.name = 'decor-' + DECOR_TYPES[t];
      const ix = new Float32Array(list.length), iz = new Float32Array(list.length), ifl = new Uint8Array(list.length);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
      list.forEach((i, k) => {
        const o = i * DSTRIDE, x = a[o], y = a[o + 1], z = a[o + 2], s = a[o + 3], yaw = a[o + 4];
        if (rock) { e.set((a[o + 5] - 1) * 1.2, yaw, (a[o + 6] - 1) * 1.2); sc.set(s * (0.85 + 0.4 * ((i * 13) % 7) / 7), s * (0.7 + 0.4 * ((i * 5) % 9) / 9), s); p.set(x, y - 0.08 * s, z); }
        else { e.set(0, yaw, 0); sc.set(s, s * (0.92 + 0.16 * ((i * 11) % 5) / 5), s); p.set(x, y - 0.06, z); }
        q.setFromEuler(e); m4.compose(p, q, sc); mesh.setMatrixAt(k, m4);
        const tn = tintOf[t]; col.setRGB(a[o + 5] * tn[0], a[o + 6] * tn[1], a[o + 7] * tn[2]); mesh.setColorAt(k, col);
        ix[k] = x; iz[k] = z; ifl[k] = a[o + 9];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      const big = t < 4 || rock;
      mesh.castShadow = tier.decorShadow && (t < 4 || (rock && tier.rockShadow)); mesh.receiveShadow = true;
      if (!rock && mats.depthWind) mesh.customDepthMaterial = mats.depthWind;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0 + 8, z1 - z0) / 2 + 4);
      mesh.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - 3, y0 - 1, z0 - 3), new THREE.Vector3(x1 + 3, y1 + 7, z1 + 3));
      mesh.matrixAutoUpdate = false; mesh.userData.w = { ix, iz, ifl, big };
      group.add(mesh); meshes.push(mesh); total += list.length; tris += list.length * geo.attributes.position.count / 3;
    }
  }

  for (const { imp, cast, list } of share.values()) {
    const mesh = new THREE.InstancedMesh(imp.quad, imp.mat, list.length); mesh.name = 'plants';
    const ix = new Float32Array(list.length), iz = new Float32Array(list.length), ifl = new Uint8Array(list.length);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, rad = 0;
    list.forEach((ri, k) => {
      const [t, i, L] = shareRec[ri], a = T.decor[t], ly = imp.layers[L], o = i * DSTRIDE, x = a[o], y = a[o + 1], z = a[o + 2], hw = ly.h * a[o + 3] * (t === 3 ? 0.72 + 0.56 * hash(i, 3) : t < 3 ? 0.8 + 0.42 * hash(i, 3) : 0.86 + 0.28 * hash(i, 3));
      m4.set(hw, ly.flex, 0, x, L, ly.solid ? 0 : 1, 0, y - (ly.solid ? 0.07 * hw : 0.04), a[o + 4] + hash(i, 5) * 6.2832, 0, 1, z, ly.roh, 0, 0, 1); mesh.setMatrixAt(k, m4);
      const tn = tintOf[t], lt = ly.tint || [1, 1, 1], v = 0.9 + 0.2 * hash(i, 9);
      if (ly.solid) { const k2 = v / lumOf(ly.mean); col.setRGB(rockCol[0] * a[o + 5] * k2, rockCol[1] * a[o + 6] * k2, rockCol[2] * a[o + 7] * k2); }
      else col.setRGB(a[o + 5] * tn[0] * lt[0] * v, a[o + 6] * tn[1] * lt[1] * v, a[o + 7] * tn[2] * lt[2] * v);
      mesh.setColorAt(k, col);
      if (!ly.solid && hw > 1.5) { const c = hw * Math.sqrt(Math.max(0.02, ly.roh * ly.roh - 0.25)); for (let j = Math.max(0, (z - c) / 2 | 0); j < TN && j * 2 <= z + c; j++) for (let q2 = Math.max(0, (x - c) / 2 | 0); q2 < TN && q2 * 2 <= x + c; q2++) if (y + hw > tall[j * TN + q2]) tall[j * TN + q2] = y + hw; }
      ix[k] = x; iz[k] = z; ifl[k] = a[o + 9]; rad = Math.max(rad, hw * ly.roh * 1.3);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.customDepthMaterial = imp.depth;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + rad, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + rad * 2.2 + 1);
    mesh.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - rad * 2, y0 - 1, z0 - rad * 2), new THREE.Vector3(x1 + rad * 2, y1 + rad * 3, z1 + rad * 2));
    mesh.matrixAutoUpdate = false; mesh.userData.w = { ix, iz, ifl, big: true, kind: 1 };
    group.add(mesh); meshes.push(mesh); total += list.length; tris += list.length * 2;
  }

  // ---- props placed by world-features.js: library models, or the generated ones of world-props.js (props-draw.js)
  const props = createProps(T, tier, mats, look, { group, meshes, geos });

  const tmpA = new THREE.Matrix4(), tmpC = new THREE.Color();
  // remove instances within r of (x,z); blockers (flag 1) only inside rBlock. Returns removed blocker cells via callback.
  function clear(x, z, r, rBlock, onBlocker) {
    const r2 = r * r, rb2 = rBlock * rBlock; let removed = 0;
    for (const mesh of meshes) {
      const s = mesh.boundingSphere; if (Math.hypot(s.center.x - x, s.center.z - z) > s.radius + r) continue;
      const w = mesh.userData.w; let n = mesh.count, ch = false;
      for (let i = n - 1; i >= 0; i--) {
        const dx = w.ix[i] - x, dz = w.iz[i] - z, d2 = dx * dx + dz * dz;
        if (d2 > r2 || (w.ifl[i] && d2 > rb2)) continue;
        if (w.ifl[i] && onBlocker) onBlocker(w.ix[i], w.iz[i], w.ibr ? w.ibr[i] : 0);
        n--; removed++; ch = true;
        if (i !== n) { mesh.getMatrixAt(n, tmpA); mesh.setMatrixAt(i, tmpA); mesh.getColorAt(n, tmpC); mesh.setColorAt(i, tmpC); w.ix[i] = w.ix[n]; w.iz[i] = w.iz[n]; w.ifl[i] = w.ifl[n]; if (w.ibr) w.ibr[i] = w.ibr[n]; }
      }
      if (ch) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.visible = n > 0; }
    }
    return removed + props.clear(x, z, r, rBlock, onBlocker);
  }
  // a large bomb throws the trees round it away from itself; picture only: they keep their place in the rules
  function fell(x, z, r, t) {
    for (const mesh of meshes) {
      const w = mesh.userData.w, s = mesh.boundingSphere; if (!w.kind || Math.hypot(s.center.x - x, s.center.z - z) > s.radius + r) continue; let ch = false; const A = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count; i++) { const dx = w.ix[i] - x, dz = w.iz[i] - z, d = Math.hypot(dx, dz), o = i * 16; if (d > r || A[o + 9] > 0 || !A[o + 5] || A[o] < 1.2) continue; A[o + 8] = Math.atan2(dx, dz) + 0.5 * (hash(i, 31) - 0.5); A[o + 9] = Math.max(0.01, t + 0.04 + d * 0.02 + 0.12 * hash(i, 32)); ch = true; }
      if (ch) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // the lamps of lit buildings (world-glsl.js setBaseLights): one instanced draw call of small glowing discs
  let lamps = null;
  {
    const F = lampField(), LU = mats.decor && mats.decor.userData ? mats.decor.userData.wU : null;
    if (F && LU) {
      const H = T.H, hn = HN, hs = HS, hm = hn - 1.001, hAt = (x, z) => {
        const fx = Math.min(hm, Math.max(0, (x + 104) / hs)), fz = Math.min(hm, Math.max(0, (z + 104) / hs)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * hn + i;
        return Math.max(T.waterY || 0, (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + hn] * (1 - u) + H[o + hn + 1] * u) * v);
      };
      lamps = createLampSprites(LU); F.heightAt = hAt; F.sprites = lamps; group.add(lamps.mesh);
      if (F.points.length) lamps.set(F.points, F.level);
    }
  }
  return { group, meshes, total, tris, propCount: props.propCount, propTris: props.propTris, clear, fell, crowns, update: props.update, people: props.people, addModels: props.addModels, dispose() { props.dispose(); for (const g of geos) g.dispose(); for (const m of meshes) m.dispose(); for (const k of kits) { k.mat.dispose(); k.depth.dispose(); } if (lamps) lamps.dispose(); } };
}
