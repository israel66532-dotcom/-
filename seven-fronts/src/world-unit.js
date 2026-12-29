// The shared unit / building / decor material. Vertex colours + `glow` + `surf` (constant per part):
// 0 painted armour, 1 bare metal, 2 concrete/plaster, 3 glass, 4 rubber/tracks, 5 fabric/skin, 6 asphalt slab, 7 foliage, 8 bark/wood.
// All detail is procedural and anchored in the OBJECT space of each mesh (no uv), so nothing swims when things move.
import * as THREE from 'three';
import { patchMaterial, WIND_HOOK } from './world-glsl.js';

const VERT_PARS = /* glsl */`
attribute float glow;
attribute float surf;
varying float vGlow;
varying float vSurf;
varying vec3 vOPos;
varying vec3 vONrm;
uniform vec4 wUnitP;
`;
const VERT_BEGIN = /* glsl */`
	vGlow = glow < 0.0 ? - glow * wUnitP.w : glow; vSurf = surf; vOPos = position; vONrm = normal;
#if defined( W_PROP ) && defined( USE_INSTANCING )
	if ( surf > 10.5 ) {
		// rotor: turns around the hub (axis z, 9 u up), phase from the instance position
		float wA = wTimeV.x * 1.6 + dot( instanceMatrix[ 3 ].xz, vec2( 0.31, 0.17 ) );
		float wc = cos( wA ), ws = sin( wA ); vec2 wq = transformed.xy - vec2( 0.0, 9.0 );
		transformed.xy = vec2( wc * wq.x - ws * wq.y, ws * wq.x + wc * wq.y ) + vec2( 0.0, 9.0 );
		vSurf = 0.0;
	} else if ( surf > 9.5 ) {
		// open flame: licks and flickers
		float wf = sin( wTimeV.x * 13.0 + position.y * 5.0 ) * 0.5 + sin( wTimeV.x * 7.3 + position.y * 3.0 );
		transformed.xz += ( position.y - 6.6 ) * 0.08 * vec2( wf, cos( wTimeV.x * 9.0 + position.y * 4.0 ) );
		vGlow *= 0.82 + 0.22 * sin( wTimeV.x * 17.0 ); vSurf = 0.0;
	}
#endif
`;
// props that follow the ground (walls, fences, pipes): every vertex is lifted by the terrain height difference to the instance origin
const HUG_PARS = /* glsl */`
uniform sampler2D wHeightTex;
#define W_UVH(xz) ( ( (xz) + 104.0 ) * ( 2.0 / 897.0 ) + 0.5 / 897.0 )
`;
const HUG_HOOK = /* glsl */`
#ifdef USE_INSTANCING
	vec3 wIP = ( modelMatrix * instanceMatrix[ 3 ] ).xyz;
	wWorld.y += textureLod( wHeightTex, W_UVH( wWorld.xz ), 0.0 ).r - textureLod( wHeightTex, W_UVH( wIP.xz ), 0.0 ).r;
#endif
`;

const FRAG_PARS = /* glsl */`
varying float vGlow;
varying float vSurf;
varying vec3 vOPos;
varying vec3 vONrm;
uniform vec3 wDustCol;
uniform vec4 wUnitP;            // glow gain, detail amount, reflection gain, night lights (0 day .. 1 night)
float wRoughS; float wMetalS; float wBumpHt; vec3 wBaseCol; float wFoliage;
float wH3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float wN3( vec3 x ) {
	vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( wH3( i ), wH3( i + vec3( 1, 0, 0 ) ), f.x ), mix( wH3( i + vec3( 0, 1, 0 ) ), wH3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( wH3( i + vec3( 0, 0, 1 ) ), wH3( i + vec3( 1, 0, 1 ) ), f.x ), mix( wH3( i + vec3( 0, 1, 1 ) ), wH3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;

// after color_fragment: diffuseColor.rgb = vertex colour * material colour
const FRAG_COLOR = /* glsl */`
	int wS = int( vSurf + 0.5 );
	vec3 op = vOPos;
	vec3 onr = normalize( vONrm );
	vec3 oan = abs( onr );
	vec3 alb = diffuseColor.rgb;
	wBaseCol = alb; wFoliage = 0.0;
#ifdef W_DECOR
	// scenery without a surf attribute: green parts are leaves, the rest bark
	if ( wS == 0 ) wS = ( alb.g > alb.r * 1.04 && alb.g > alb.b * 1.2 ) ? 7 : 8;
#endif
#ifdef W_ROCK
	wS = 9;
#endif
	vec3 opw = fwidth( op );
	float wPix = length( opw );
	float fine = clamp( 1.0 - wPix * 9.0, 0.0, 1.0 );                       // fades detail that would alias
	float gA = mix( 0.5, wN3( op * 13.0 ), fine );
	float gB = wN3( op * 3.1 + 7.3 );
	float gC = wN3( op * 0.83 + 3.7 );
	float wCurv = clamp( length( fwidth( onr ) ) / max( wPix, 1e-4 ) * 0.085, 0.0, 1.0 );   // bevels and tight curves
	float side = 1.0 - oan.y;
	float streak = wN3( vec3( op.x * 5.0, op.y * 0.55, op.z * 5.0 ) + 11.0 );
	float rough = 0.6, metal = 0.0, bumpH = 0.0, dustK = 1.0;
	float amt = wUnitP.y;
	if ( wS == 0 ) {
		// painted armour / painted sheet: mottled paint, panel seams, chipped edges, grime runs
		rough = 0.5 + 0.2 * gA + 0.1 * gB;
		alb *= 1.0 + amt * ( 0.2 * ( gB - 0.5 ) + 0.08 * ( gA - 0.5 ) + 0.1 * ( gC - 0.5 ) );
		vec3 sc = vec3( 0.93, 1.17, 0.81 );
		vec3 dl = 0.5 - abs( fract( op * sc + vec3( 0.31, 0.17, 0.43 ) ) - 0.5 );
		vec3 aa = opw * sc;
		vec3 ln = ( 1.0 - smoothstep( vec3( 0.011 ), vec3( 0.014 ) + aa * 1.5, dl ) ) * step( oan, vec3( 0.7 ) );
		float seam = max( ln.x, max( ln.y, ln.z ) ) * clamp( 1.0 - length( aa ) * 5.0, 0.0, 1.0 ) * amt;
		alb *= 1.0 - 0.34 * seam; bumpH -= seam * 0.006;
		float wear = wCurv * smoothstep( 0.32, 0.7, gA * 0.55 + gB * 0.65 ) * amt;
		alb = mix( alb, vec3( 0.40, 0.39, 0.37 ), wear * 0.6 ); metal = wear * 0.65; rough = mix( rough, 0.34, wear );
		alb *= 1.0 + 0.12 * wCurv * ( 1.0 - wear );
		alb *= 1.0 - 0.24 * amt * side * smoothstep( 0.5, 0.86, streak );
		bumpH += ( gA - 0.5 ) * 0.0012;
	} else if ( wS == 1 ) {
		// bare metal: brushed, bright reflections
		metal = 0.92; rough = 0.26 + 0.2 * gA + 0.12 * streak;
		alb *= 0.88 + 0.24 * gB; bumpH += ( gA - 0.5 ) * 0.0015; dustK = 0.6;
	} else if ( wS == 2 ) {
		// concrete / plaster: mottling, pores, rain stains, course joints
		rough = 0.9;
		alb *= 1.0 + amt * ( 0.28 * ( gC - 0.5 ) + 0.16 * ( gB - 0.5 ) + 0.1 * ( gA - 0.5 ) );
		float pore = smoothstep( 0.72, 0.92, gA ) * amt; alb *= 1.0 - 0.2 * pore; bumpH -= pore * 0.006;
		alb *= 1.0 - 0.26 * amt * side * smoothstep( 0.42, 0.85, streak ) * ( 0.5 + 0.5 * gC );
		float cj = 0.5 - abs( fract( op.y * 1.1 + 0.2 ) - 0.5 );
		float jl = ( 1.0 - smoothstep( 0.012, 0.03 + opw.y * 2.2, cj ) ) * side * clamp( 1.0 - opw.y * 6.0, 0.0, 1.0 );
		alb *= 1.0 - 0.14 * jl * amt; bumpH -= jl * 0.004;
		alb *= 1.0 + 0.1 * wCurv;
	} else if ( wS == 3 ) {
		// glass: dark, glossy, mirrors the sky
		metal = 0.88; rough = 0.05 + 0.06 * gB;
		alb = mix( alb, vec3( 0.30, 0.38, 0.47 ), 0.55 ) * ( 0.9 + 0.2 * gC ); dustK = 0.35;
	} else if ( wS == 4 ) {
		// rubber / tracks: matte, tread bars, always dusty
		rough = 0.93; alb *= 0.82 + 0.3 * gA;
		float tl = smoothstep( 0.25, 0.75, sin( op.z * 27.0 ) * 0.5 + 0.5 ) * clamp( 1.0 - opw.z * 9.0, 0.0, 1.0 );
		alb *= 0.86 + 0.24 * tl; bumpH += tl * 0.012; dustK = 1.9;
	} else if ( wS == 5 ) {
		// fabric / canvas / skin: soft, slightly fuzzy
		rough = 0.86; alb *= 0.9 + 0.2 * gB + 0.08 * ( gA - 0.5 ); bumpH += ( gB - 0.5 ) * 0.006 + ( gA - 0.5 ) * 0.002; dustK = 0.8;
	} else if ( wS == 6 ) {
		// asphalt / ground slab: aggregate, cracks, oil
		rough = 0.88; alb *= 0.82 + 0.3 * gA + 0.16 * ( gC - 0.5 );
		float crack = ( 1.0 - smoothstep( 0.0, 0.02 + wPix * 0.5, abs( gB - 0.5 ) ) ) * fine;
		alb *= 1.0 - 0.3 * crack; bumpH -= crack * 0.004;
		alb *= 1.0 - 0.3 * smoothstep( 0.74, 0.9, gC ); dustK = 1.5;
	} else if ( wS == 7 ) {
		// foliage: clumpy leaves, light passes through
		rough = 0.72; alb *= 0.74 + 0.5 * gB; alb = mix( alb, alb * vec3( 1.25, 1.12, 0.6 ), ( gA - 0.3 ) * 0.4 );
		bumpH += ( gB - 0.5 ) * 0.03 + ( gA - 0.5 ) * 0.01; dustK = 0.25; wFoliage = 1.0;
	} else if ( wS == 8 ) {
		// bark / wood: long fibres
		rough = 0.9; float fib = wN3( vec3( op.x * 9.0, op.y * 1.3, op.z * 9.0 ) );
		alb *= 0.72 + 0.5 * fib; bumpH += fib * 0.012; dustK = 0.6;
	} else {
		// boulders
		rough = 0.92; alb *= 0.72 + 0.34 * gB + 0.26 * ( gC - 0.5 ) + 0.16 * ( gA - 0.5 );
		alb = mix( alb, alb * vec3( 0.86, 0.95, 0.7 ), smoothstep( 0.6, 0.85, gC ) * max( onr.y, 0.0 ) * 0.5 );
		bumpH += ( gB - 0.5 ) * 0.05 + ( gA - 0.5 ) * 0.012; dustK = 0.5;
	}
	// dust settles low down and on upward faces
	float dust = clamp( ( 1.0 - smoothstep( 0.0, 1.6, op.y ) ) * 0.5 + max( onr.y, 0.0 ) * 0.2 + ( gB - 0.5 ) * 0.36, 0.0, 1.0 ) * dustK * amt * ( 1.0 - wTimeV.y * 0.7 );
	dust = min( dust, 0.85 );
	alb = mix( alb, wDustCol * ( 0.8 + 0.4 * gA ), dust * 0.62 ); rough = mix( rough, 0.92, dust * 0.7 ); metal *= 1.0 - dust * 0.8;
	// rain: darker, glossier on top
	alb *= 1.0 - 0.22 * wTimeV.y * ( 1.0 - metal ); rough = mix( rough, rough * 0.45, wTimeV.y * ( 0.35 + 0.65 * max( onr.y, 0.0 ) ) );
	diffuseColor.rgb = alb;
	wRoughS = clamp( rough, 0.045, 1.0 ); wMetalS = clamp( metal, 0.0, 1.0 ); wBumpHt = bumpH * amt;
`;

const FRAG_SURFACE = /* glsl */`
	roughnessFactor = clamp( wRoughS * roughness, 0.045, 1.0 );
	metalnessFactor = clamp( wMetalS + metalness, 0.0, 1.0 );
`;

// after emissivemap_fragment: `normal` (view space) exists; add the bump and the emitters
const FRAG_EMISSIVE = /* glsl */`
	{
		vec3 wp1 = dFdx( - vViewPosition ), wp2 = dFdy( - vViewPosition );
		vec3 wr1 = cross( wp2, normal ), wr2 = cross( normal, wp1 );
		float wdet = dot( wp1, wr1 );
		vec3 wgr = sign( wdet ) * ( dFdx( wBumpHt ) * wr1 + dFdy( wBumpHt ) * wr2 );
		normal = normalize( abs( wdet ) * normal - wgr );
	}
	totalEmissiveRadiance += wBaseCol * ( vGlow * wUnitP.x );
`;

const FRAG_SUN = /* glsl */`
	float wSunK = wSunAt( vWPos + vec3( 0.0, 0.12, 0.0 ) ) * wCloud( vWPos );
	float wEnvK = wUnitP.z;
`;

// leaves glow when the sun is behind them
const FRAG_AFTER = /* glsl */`
	reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * wLamps( vWPos.xz );
#if NUM_DIR_LIGHTS > 0
	{
		float wBack = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 ) * wFoliage * wSunK;
		reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.1, 1.0, 0.55 ) * ( wBack * 0.16 );
	}
#endif
`;

export function createUnitMaterials(U, UU, envMap, envI) {
  const all = new Set();
  function make(opts = {}, variant = '') {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    if (envMap) { m.envMap = envMap; m.envMapIntensity = envI; }
    if (opts.tint !== undefined) m.color.set(opts.tint);
    if (opts.emissive !== undefined) m.emissive.set(opts.emissive);
    if (opts.emissiveIntensity !== undefined) m.emissiveIntensity = opts.emissiveIntensity;
    if (opts.transparent) { m.transparent = true; m.depthWrite = opts.depthWrite !== undefined ? opts.depthWrite : false; }
    if (opts.opacity !== undefined) m.opacity = opts.opacity;
    if (opts.side !== undefined) m.side = opts.side;
    if (opts.roughness !== undefined) m.roughness = opts.roughness;
    if (opts.metalness !== undefined) m.metalness = opts.metalness;
    const wind = variant === 'decor', hug = variant === 'prophug';
    if (variant === 'decor') m.defines = Object.assign(m.defines || {}, { W_DECOR: 1 });
    if (variant === 'prop' || hug) m.defines = Object.assign(m.defines || {}, { W_PROP: 1 });
    if (variant === 'rock') m.defines = Object.assign(m.defines || {}, { W_ROCK: 1 });
    patchMaterial(m, U, {
      key: 'unit' + variant, uniforms: UU,
      vertPars: VERT_PARS + (hug ? HUG_PARS : ''), vertBegin: VERT_BEGIN, vertWorld: wind ? WIND_HOOK : hug ? HUG_HOOK : '',
      fragPars: FRAG_PARS, fragColor: FRAG_COLOR, fragSurface: FRAG_SURFACE, fragEmissive: FRAG_EMISSIVE,
      fragSun: FRAG_SUN, fragAfterLights: FRAG_AFTER, noIBLDiffuse: true,
    });
    all.add(m);
    const d = m.dispose.bind(m); m.dispose = () => { all.delete(m); d(); };
    return m;
  }
  // depth material that follows the same wind (so swaying trees cast swaying shadows)
  function makeDepth(hug) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
    patchMaterial(m, U, hug ? { key: 'depthhug', vertPars: HUG_PARS, vertWorld: HUG_HOOK } : { key: 'depthwind', vertWorld: WIND_HOOK });
    all.add(m);
    return m;
  }
  return { make, makeDepth, dispose() { for (const m of Array.from(all)) m.dispose(); all.clear(); } };
}
