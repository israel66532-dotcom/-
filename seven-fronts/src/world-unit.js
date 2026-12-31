// The shared unit / building / decor material. Vertex colours + `glow` + `surf` (constant per part):
// 0 painted armour, 1 bare metal, 2 concrete/plaster, 3 glass, 4 rubber/tracks, 5 fabric/skin, 6 asphalt slab, 7 foliage, 8 bark/wood.
// All detail is procedural and anchored in the OBJECT space of each mesh (no uv), so nothing swims when things move.
import * as THREE from 'three';
import { patchMaterial, WIND_HOOK } from './world-glsl.js';
import { lastEnv } from './world-env.js';
import { getAssets } from './assets-state.js';

const VERT_PARS = /* glsl */`
attribute float glow;
attribute float surf;
varying float vGlow;
varying float vSurf;
varying vec3 vOPos;
varying vec3 vONrm;
varying vec3 vFlag;
uniform vec4 wUnitP;
#ifdef W_BLD
varying vec2 vBUv;
#endif
`;
const VERT_BEGIN = /* glsl */`
	vGlow = glow < 0.0 ? - glow * wUnitP.w : glow; vSurf = surf; vOPos = position; vONrm = normal;
#ifdef W_BLD
	vBUv = uv;
#endif
	vFlag = vec3( 0.0 );
	if ( surf > 29.5 && surf < 31.5 && uv.x > 3.9 ) {
		// a flag: held at the pole, waves run out along it and grow, gusts come and go, the free end hangs a little when the wind drops. uv: models-bext.js
		float fQ = floor( uv.x * 0.25 ), fU = uv.x - fQ * 4.0, fW = fQ * 0.0625, fP = 0.0; vFlag = vec3( fU, uv.y, 0.0 );
#ifdef USE_INSTANCING
		fP = dot( instanceMatrix[ 3 ].xz, vec2( 0.31, 0.17 ) );
#endif
		float fT = wTimeV.x, fG = 0.62 + 0.26 * sin( fT * 0.61 + fP ) + 0.12 * sin( fT * 1.7 + fP * 2.0 );
		float fA = fU * 5.0 - fT * 4.6 + fP * 3.0 + uv.y * 0.7, fB = fU * 8.0 - fT * 7.1 + fP - uv.y * 1.3, fH = fW * 0.12 * fG;
		float fD = fH * fU * ( sin( fA ) + 0.32 * sin( fB ) );
		float fS = fH * ( sin( fA ) + 0.32 * sin( fB ) + fU * ( 5.0 * cos( fA ) + 2.56 * cos( fB ) ) ) / max( fW, 0.1 );
		vec3 fX = cross( vec3( 0.0, 1.0, 0.0 ), normal );            // along the cloth on its front, against it on its back
		vec3 fZ = normal * ( dot( normal, vec3( 0.0, 0.0, 1.0 ) ) < 0.0 ? - 1.0 : 1.0 );
		if ( surf < 30.5 ) transformed += normal * 0.1;            // the mark has few corners: it is held clear of the bending cloth
		transformed += fZ * fD; transformed.y -= fU * fU * fW * 0.3 * ( 1.0 - fG );
		vONrm = normalize( normal - fX * fS );
#if ! defined( FLAT_SHADED ) && defined( USE_INSTANCING ) && ! defined( DEPTH_PACKING )
		vNormal = normalize( normalMatrix * ( mat3( instanceMatrix ) * vONrm ) );
#endif
#ifdef USE_INSTANCING_COLOR
		vFlag.z = smoothstep( 0.066, 0.11, 1.0 - instanceColor.b / max( instanceColor.r, 0.01 ) );      // the soot of a hurt building is brown (view.js worn()): below 30 % of its health its flag is singed
#endif
	}
#if defined( W_PROP ) && defined( USE_INSTANCING )
	if ( surf > 10.5 && surf < 11.5 ) {
		// rotor: turns around the hub (axis z, 9 u up), phase from the instance position
		float wA = wTimeV.x * 1.6 + dot( instanceMatrix[ 3 ].xz, vec2( 0.31, 0.17 ) );
		float wc = cos( wA ), ws = sin( wA ); vec2 wq = transformed.xy - vec2( 0.0, 9.0 );
		transformed.xy = vec2( wc * wq.x - ws * wq.y, ws * wq.x + wc * wq.y ) + vec2( 0.0, 9.0 );
		vSurf = 0.0;
	} else if ( surf > 9.5 && surf < 10.5 ) {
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
uniform vec4 wGrid;
#define W_UVH(xz) ( ( (xz) + 104.0 ) * ( ( 1.0 - wGrid.x ) / ( wGrid.w + 208.0 ) ) + 0.5 * wGrid.x )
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
varying vec3 vFlag;            // flag: along, down, how much of it is burnt
uniform vec3 wDustCol;
uniform vec4 wUnitP;            // glow gain, detail amount, reflection gain, night lights (0 day .. 1 night)
float wRoughS; float wMetalS; float wBumpHt; vec3 wBaseCol; float wFoliage; float wAOS;
float wGlz;                     // 1 on window panes: they mirror the sky and the street (FRAG_AFTER)
vec3 wLitC;                     // light behind window glass (lit buildings at night)
#ifdef W_KEY
uniform vec4 wKeyP;             // what the game draws must read against dark ground: gain on every light, rim colour
#endif
#ifdef W_BLD
// textured library parts: surf = 32 + layer; two arrays (big, small) in the ground-layer packing: A = albedo + opacity, N = rough, nx, ao, ny
varying vec2 vBUv;
uniform highp sampler2DArray wBA0; uniform highp sampler2DArray wBN0;
uniform highp sampler2DArray wBA1; uniform highp sampler2DArray wBN1;
uniform vec4 wBldP;             // layers in the big array, layers in the small array
uniform float wBldMetal[ 64 ];
vec3 wBldN; float wBldK; vec2 wBdx; vec2 wBdy;
#endif
#ifdef W_SURF
// scanned surface layers (assets/s), projected along the dominant object axis: A = albedo + height, N = roughness, nx, AO, ny
uniform highp sampler2DArray wSA; uniform highp sampler2DArray wSN;
uniform vec4 wSurfA[ 21 ];          // per surf id: layer (-1 none), 1 / tile size, albedo amount, bump height
uniform vec4 wSurfInv[ 12 ];        // per layer: 1 / mean colour, 1 / mean roughness
#endif
#ifdef W_ROCKTEX
uniform highp sampler2DArray wRA;   // the ground scans (albedo + height); boulders wear the rock layer, projected from three sides
uniform vec4 wRockP;                // layer, scale, bump, saturation
uniform vec4 wRockInv;              // 1 / mean colour, 1 / mean luminance
#endif
float wH3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
#ifdef W_LIT
uniform vec4 wLitP;             // share of dark rooms, tube light instead of bulbs, brightness
// rooms are cells of world space: dark, or lit at their own strength, most by a warm bulb, some by a white tube, a few by a screen
vec3 wRoomLight( vec3 p ) {
	float r = wH3( floor( p * vec3( 0.55, 0.42, 0.55 ) + vec3( 0.37, 0.11, 0.59 ) ) );
	float t = max( r - wLitP.x, 0.0 ) / ( 1.0 - wLitP.x );
	vec3 c = mix( vec3( 1.0, 0.55, 0.20 ), vec3( 1.0, 0.80, 0.52 ), fract( t * 13.0 ) );
	c = mix( c, mix( vec3( 0.60, 0.82, 1.0 ), vec3( 0.88, 0.97, 1.0 ), fract( t * 13.0 ) ), wLitP.y );
	c = mix( c, vec3( 0.50, 0.66, 1.0 ) * 0.6, step( 0.93, t ) );
	return c * ( wLitP.z * step( 0.0001, t ) * ( 0.5 + 0.6 * fract( t * 7.0 ) ) );
}
#endif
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
	if ( wS == 30 || wS == 31 ) {
		wS = 5;
		if ( vFlag.z > 0.0 ) {
			// torn and burnt from the free end inwards, with a hole or two, black along the edge
			float fN = wN3( vec3( vFlag.x * 5.0, vFlag.y * 3.4, 2.7 ) ) * 0.65 + wN3( vec3( vFlag.x * 15.0, vFlag.y * 10.0, 9.1 ) ) * 0.35;
			float fE = min( 1.0 - 0.66 * vFlag.z - vFlag.x + 0.55 * ( fN - 0.42 ), ( 0.73 - fN ) * 1.1 + 1.0 - vFlag.z );
			if ( fE < 0.0 ) discard;
			alb *= mix( 0.16, 1.0, smoothstep( 0.02, 0.16, fE ) );
		}
	}
	wBaseCol = alb; wFoliage = 0.0; wAOS = 1.0; wLitC = vec3( 0.0 ); wGlz = 0.0;
#ifdef W_BLD
	wBldK = 0.0; wBldN = vec3( 0.0, 0.0, 1.0 ); wBdx = dFdx( vBUv ); wBdy = dFdy( vBUv );
	vec4 bA = vec4( 1.0 ), bN = vec4( 0.8, 0.5, 1.0, 0.5 );
	if ( wS > 31 ) {
		float bl = float( wS - 32 );
		if ( bl < wBldP.x ) { bA = textureGrad( wBA0, vec3( vBUv, bl ), wBdx, wBdy ); bN = textureGrad( wBN0, vec3( vBUv, bl ), wBdx, wBdy ); }
		else { bl -= wBldP.x; bA = textureGrad( wBA1, vec3( vBUv, bl ), wBdx, wBdy ); bN = textureGrad( wBN1, vec3( vBUv, bl ), wBdx, wBdy ); }
#ifdef W_PRP
		// wire mesh thinner than a pixel: keep its share of the pixels instead of losing it to the mip levels
#ifdef W_COV
		if ( bA.a < 0.05 ) discard; diffuseColor.a = min( bA.a * 1.15, 1.0 ); bA.rgb = min( bA.rgb / max( bA.a, 0.45 ), vec3( 1.0 ) );      // the share of the pixel goes to its samples
#else
		if ( bA.a < 0.06 + 0.7 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;
#endif
#else
		if ( bA.a < 0.5 ) discard;
#endif
		wBldK = 1.0;
	}
#else
	if ( wS > 31 ) wS = 2;       // no building textures loaded: plain concrete
#endif
#ifdef W_SURF
	vec4 sP = wSurfA[ clamp( wS, 0, 20 ) ];
	float sOn = step( 0.0, sP.x ) * step( float( wS ), 20.5 );
	vec2 suv, sgx, sgy; vec3 sdx = dFdx( op ), sdy = dFdy( op );
	if ( oan.y >= oan.x && oan.y >= oan.z ) {
		// roofs and decks: the picture's vertical runs down the slope (ribs, tile rows)
		if ( oan.x > oan.z ) { suv = op.zx; sgx = sdx.zx; sgy = sdy.zx; } else { suv = op.xz; sgx = sdx.xz; sgy = sdy.xz; }
	} else if ( oan.x >= oan.z ) { suv = op.zy; sgx = sdx.zy; sgy = sdy.zy; } else { suv = op.xy; sgx = sdx.xy; sgy = sdy.xy; }
	float sLy = max( sP.x, 0.0 );
	vec4 sA = textureGrad( wSA, vec3( suv * sP.y, sLy ), sgx * sP.y, sgy * sP.y ), sN = textureGrad( wSN, vec3( suv * sP.y, sLy ), sgx * sP.y, sgy * sP.y );
	vec4 sIv = wSurfInv[ int( sLy + 0.5 ) ];
#else
	float sOn = 0.0;
#endif
	// surfaces 12..20 borrow the nearest procedural look: stucco, corrugated sheet, clay tiles, roof felt, rusty steel, sandbags, masonry, camo net, bare earth
	float wRib = 0.0, wRust = 0.0, wEarth = 0.0;
	if ( wS > 11 && wS < 32 ) {
		if ( wS == 13 ) { wS = 0; wRib = 1.0; } else if ( wS == 15 ) wS = 6; else if ( wS == 16 ) { wS = 1; wRust = 1.0; }
		else if ( wS == 17 || wS == 19 ) wS = 5; else if ( wS == 20 ) { wS = 9; wEarth = 1.0; } else wS = 2;
	}
#ifdef W_DECOR
	// scenery without a surf attribute: green parts are leaves, the rest bark
	if ( wS == 0 ) wS = ( alb.g > alb.r * 1.04 && alb.g > alb.b * 1.2 ) ? 7 : 8;
#endif
#ifdef W_ROCK
	wS = 9;
#endif
#ifdef W_ROCKTEX
	vec3 wRw = pow( abs( normalize( vONrm ) ), vec3( 4.0 ) ); wRw /= wRw.x + wRw.y + wRw.z;
	vec3 wRp = vOPos * wRockP.y;
	vec4 wRs = texture( wRA, vec3( wRp.zy, wRockP.x ) ) * wRw.x + texture( wRA, vec3( wRp.xz * 1.13, wRockP.x ) ) * wRw.y + texture( wRA, vec3( wRp.xy, wRockP.x ) ) * wRw.z;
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
	float amt = wUnitP.y * ( 1.0 - 0.55 * sOn );
	if ( wS > 31 ) {
#ifdef W_BLD
		// library part: scanned / authored textures, vertex colour as tint
		alb *= bA.rgb; wBaseCol = alb; rough = bN.r; metal = wBldMetal[ min( wS - 32, 63 ) ]; wAOS = bN.b;
		vec2 bt = bN.ga * 2.0 - 1.0; wBldN = vec3( bt, sqrt( max( 1.0 - dot( bt, bt ), 0.0 ) ) ); dustK = 0.7;
#ifdef W_GRASS
		wBldN = vec3( 0.0, 0.0, 1.0 ); rough = 1.0; metal = 0.0; wAOS = 1.0; dustK = 0.0; wFoliage = 1.0;
#endif
#ifndef W_PRP
		// window glass in a library texture: mirror-smooth and bluish
		float wGl = ( 1.0 - smoothstep( 0.03, 0.1, bN.r ) ) * smoothstep( 0.0, 0.04, bA.b - bA.r ) * step( oan.y, 0.6 );
		wGlz = 0.62 * ( 1.0 - smoothstep( 0.12, 0.42, bN.r ) ) * max( smoothstep( -0.01, 0.03, bA.b - bA.r ), 1.0 - smoothstep( 0.05, 0.16, bA.g ) ) * step( oan.y, 0.6 );      // (curtains and blinds in the picture keep showing through)
#endif
#ifdef W_LIT
		{
			// rooms (cells of world space) have the light on or off
			wLitC = wRoomLight( vWPos ) * ( wGl * clamp( 0.45 + 1.6 * dot( bA.rgb, vec3( 0.3333 ) ), 0.6, 1.15 ) );
		}
#endif
#endif
	} else if ( wS == 0 ) {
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
		if ( wRib > 0.5 ) {
			// corrugated sheet: ribs run down the slope, rust blooms from the fixings
			float rc = ( oan.y > 0.5 ? op.x + op.z * 0.02 : op.x + op.z ) * 9.0;
			float rb = sin( rc * 6.2832 ) * clamp( 1.0 - wPix * 14.0, 0.0, 1.0 ) * ( 1.0 - sOn );
			bumpH += rb * 0.012; alb *= 1.0 + 0.1 * rb;
			float rs = smoothstep( 0.55, 0.85, gC * 0.6 + gB * 0.5 ) * amt;
			alb = mix( alb, vec3( 0.26, 0.13, 0.07 ) * ( 0.7 + 0.6 * gA ), rs * 0.75 ); rough = mix( rough, 0.9, rs ); metal *= 1.0 - rs;
		}
	} else if ( wS == 1 ) {
		// bare metal: brushed, bright reflections
		metal = 0.92; rough = 0.26 + 0.2 * gA + 0.12 * streak;
		alb *= 0.88 + 0.24 * gB; bumpH += ( gA - 0.5 ) * 0.0015; dustK = 0.6;
		if ( wRust > 0.5 ) {
			float rs = smoothstep( 0.3, 0.7, gC * 0.55 + gB * 0.6 + side * 0.1 * streak );
			alb = mix( alb, vec3( 0.25, 0.125, 0.065 ) * ( 0.65 + 0.7 * gA ), rs * 0.9 ); rough = mix( rough, 0.92, rs ); metal *= 1.0 - rs * 0.95; dustK = 1.0;
		}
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
		if ( oan.y < 0.6 ) { wGlz = 1.0; alb = mix( alb, vec3( 0.30, 0.38, 0.47 ), 0.55 ) * ( 0.9 + 0.2 * gC ); }
		else { metal = 0.25; rough = 0.16; alb *= vec3( 0.55, 0.72, 1.15 ); }      // lying glass (solar panels, skylights): dark blue, only a sheen of the sky
		dustK = 0.35;
#ifdef W_LIT
		{
			// upright panes of a building: rooms (cells of world space) have the light on or off, tungsten or tube light
			wLitC = wRoomLight( vWPos ) * ( step( oan.y, 0.6 ) * ( 0.72 + 0.56 * gB ) );
		}
#endif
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
#ifdef W_ROCKTEX
		rough = 0.9; alb *= mix( vec3( dot( wRs.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * wRockInv.a ), wRs.rgb * wRockInv.rgb, wRockP.w ) * ( 0.86 + 0.28 * gC );
		alb *= 0.62 + 0.38 * smoothstep( - 0.5, 0.5, onr.y );           // the underside sits in its own shade
		bumpH += ( wRs.a - 0.5 ) * wRockP.z + ( gA - 0.5 ) * 0.006; dustK = 0.6;
#else
		rough = 0.92; alb *= 0.72 + 0.34 * gB + 0.26 * ( gC - 0.5 ) + 0.16 * ( gA - 0.5 );
		alb = mix( alb, alb * vec3( 0.86, 0.95, 0.7 ), smoothstep( 0.6, 0.85, gC ) * max( onr.y, 0.0 ) * 0.5 );
		bumpH += ( gB - 0.5 ) * 0.05 + ( gA - 0.5 ) * 0.012; dustK = 0.5;
#endif
		if ( wEarth > 0.5 ) { alb = mix( alb, wDustCol * ( 0.62 + 0.5 * gB ), 0.7 ); dustK = 1.2; }
	}
#ifdef W_SURF
	if ( sOn > 0.5 ) {
		alb *= mix( vec3( 1.0 ), sA.rgb * sIv.rgb, sP.z );
		rough = clamp( rough * mix( 1.0, sN.r * sIv.a, 0.8 ), 0.08, 1.0 );
		bumpH += ( sA.a - 0.5 ) * sP.w * clamp( 1.0 - wPix * 6.0, 0.0, 1.0 );
		wAOS *= 0.45 + 0.55 * sN.b;
	}
#endif
	// dust settles low down and on upward faces
	float dust = clamp( ( 1.0 - smoothstep( 0.0, 1.6, op.y ) ) * 0.5 + max( onr.y, 0.0 ) * 0.2 + ( gB - 0.5 ) * 0.36, 0.0, 1.0 ) * dustK * amt * ( 1.0 - wTimeV.y * 0.7 );
	dust = min( dust, 0.85 );
	alb = mix( alb, wDustCol * ( 0.8 + 0.4 * gA ), dust * 0.62 ); rough = mix( rough, 0.92, dust * 0.7 ); metal *= 1.0 - dust * 0.8;
	// rain: darker, glossier on top
	alb *= 1.0 - 0.22 * wTimeV.y * ( 1.0 - metal ); rough = mix( rough, rough * 0.45, wTimeV.y * ( 0.35 + 0.65 * max( onr.y, 0.0 ) ) );
#ifdef W_GRASS
	rough = 1.0;
#endif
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
#ifdef W_BLD
		// normal map of a library part, tangent frame from screen derivatives (image v runs down, ny is stored for that)
		vec3 wq1 = cross( wp2, normal ), wq0 = cross( normal, wp1 );
		vec3 wT = wq1 * wBdx.x + wq0 * wBdy.x, wB = wq1 * wBdx.y + wq0 * wBdy.y;
		float wtd = max( dot( wT, wT ), dot( wB, wB ) ), wts = wtd == 0.0 ? 0.0 : inversesqrt( wtd );
		if ( wBldK > 0.5 ) normal = normalize( wT * ( wBldN.x * wts ) + wB * ( wBldN.y * wts ) + normal * wBldN.z );
#endif
	}
	totalEmissiveRadiance += wBaseCol * ( vGlow * wUnitP.x ) + wLitC * ( wUnitP.w * 1.25 );
`;

const FRAG_SUN = /* glsl */`
	float wSunK = wSunAt( vWPos + vec3( 0.0, 0.12, 0.0 ) ) * wCloud( vWPos );
	float wEnvK = wUnitP.z;
`;

// leaves glow when the sun is behind them
const FRAG_AFTER = /* glsl */`
#ifdef W_KEY
	// what the game draws must read against dark ground: a little more of every light, and a sky-coloured rim on what turns from the eye
	float wKeyG = wKeyP.x;
#ifdef W_LIT
	wKeyG = mix( wKeyG, mix( 1.0, 0.62, clamp( ( wKeyP.x - 1.2 ) / 0.6, 0.0, 1.0 ) ), wLitP.w );                                  // homes need no readability gain: their windows show them
#endif
	reflectedLight.directDiffuse *= wKeyG; reflectedLight.directSpecular *= wKeyG; reflectedLight.indirectDiffuse *= wKeyG;
	{
		float wRim = 1.0 - max( dot( normal, geometryViewDir ), 0.0 ); wRim *= wRim;
		reflectedLight.indirectDiffuse += ( material.diffuseColor + 0.06 ) * wKeyP.yzw * ( wRim * ( 0.45 + 0.55 * max( dot( normal, viewMatrix[ 1 ].xyz ), 0.0 ) ) );
	}
#endif
	float wPool = 1.0;
#ifdef W_LIT
	{ float wUp = max( vOPos.y - 0.8, 0.0 ); wPool = mix( 1.0, 0.5, wLitP.w ) / ( 1.0 + wUp * wUp * mix( 0.05, 0.3, wLitP.w ) ); }   // the pools lie on the ground: walls lose them with height, roofs get none
#endif
	reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * wLamps( vWPos.xz ) * wPool;
	reflectedLight.indirectDiffuse *= wAOS; reflectedLight.indirectSpecular *= 0.5 + 0.5 * wAOS;
#if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
	if ( wGlz > 0.02 ) {
		// Panes. Seen from the air an upright pane really mirrors the street; the mirrored ray is turned up again so that the upper floors show the sky,
		// while the lower ones keep the dark of the houses opposite. Every pane hangs a little differently, so the sun is caught by some of them only.
		vec3 gN = inverseTransformDirection( normal, viewMatrix ), gV = normalize( cameraPosition - vWPos ), gL = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
		vec3 gC2 = floor( vWPos * vec3( 0.95, 0.8, 0.95 ) + gN * 0.3 );
		float h1 = wH3( gC2 ), h2 = wH3( gC2 + 17.3 );
		gN = normalize( gN + ( vec3( h1, h2, fract( h1 * 7.0 + h2 ) ) - 0.5 ) * 0.075 );
		vec3 gR = reflect( - gV, gN ); gR.y = abs( gR.y );
		float up = clamp( gR.y * 0.55 + max( vOPos.y, 0.0 ) * 0.045 + ( h1 - 0.5 ) * 0.16, 0.0, 1.0 );
		vec3 hs = hemisphereLights[ 0 ].skyColor, sc = directionalLights[ 0 ].color;
		vec3 sky = mix( hs * vec3( 0.36, 0.45, 0.56 ) + sc * 0.022, hs * vec3( 0.12, 0.24, 0.47 ), smoothstep( 0.25, 0.9, up ) );
		float cl = texture2D( wNoiseTex, gR.xz / ( gR.y + 0.35 ) * 0.09 + vWPos.xz * 0.0016 + vec2( vWPos.y * 0.012 ) ).r;
		sky = mix( sky, hs * vec3( 0.5, 0.53, 0.57 ) + sc * 0.045, smoothstep( 0.54, 0.76, cl ) * 0.5 );
		vec3 town = hs * vec3( 0.085, 0.09, 0.1 ) + sc * vec3( 0.013, 0.012, 0.01 );
		sky = mix( town * ( 0.7 + 0.7 * h2 ), sky, smoothstep( 0.24, 0.5, up ) );
		float fr = 0.5 + 0.5 * pow( 1.0 - max( dot( gN, gV ), 0.0 ), 3.0 ), sd = max( dot( gR, gL ), 0.0 );
		reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, sky * fr, wGlz * 0.85 );
		reflectedLight.directSpecular += sc * ( wGlz * wSunK * ( 0.34 * pow( sd, 420.0 ) + 0.035 * pow( sd, 14.0 ) ) );
	}
#endif
#if NUM_DIR_LIGHTS > 0
	{
		float wBack = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 ) * wFoliage * wSunK;
		reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.1, 1.0, 0.55 ) * ( wBack * 0.16 );
	}
#endif
`;

// ---- textured variant for downloaded models: makeUnitMat({ map, normalMap, ormMap, tint, transparent, opacity }) ----------------
// Albedo map (sRGB) x tint, tangent-space normal map (derivative frame, no tangents needed), ORM map (R occlusion, G roughness,
// B metalness). No vertex colours, no surf logic; the world still lays dust, rain, lamp light, shadows, fog of war and haze on it.
const TEX_VERT_PARS = /* glsl */`
attribute float glow;
varying float vGlow;
varying vec3 vOPos;
varying vec3 vWNrm;
uniform vec4 wUnitP;
`;
const TEX_VERT_BEGIN = /* glsl */`
	vGlow = glow < 0.0 ? - glow * wUnitP.w : glow;
`;
const TEX_VERT_WORLD = /* glsl */`
	{
		vec3 wOn = objectNormal;
#ifdef USE_INSTANCING
		wOn = mat3( instanceMatrix ) * wOn;
#endif
		vWNrm = mat3( modelMatrix ) * wOn;
		// object-anchored position in world units, so the dust pattern keeps its size whatever scale the model was authored at
		float wScl = length( modelMatrix[ 0 ].xyz );
#ifdef USE_INSTANCING
		wScl *= length( instanceMatrix[ 0 ].xyz );
#endif
		vOPos = position * wScl;
	}
`;
const TEX_FRAG_PARS = /* glsl */`
varying float vGlow;
varying vec3 vOPos;
varying vec3 vWNrm;
uniform vec3 wDustCol;
uniform vec4 wUnitP;
#ifdef W_KEY
uniform vec4 wKeyP;
#endif
float wDustS; float wUpS; vec3 wBaseCol;
float wH3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float wN3( vec3 x ) {
	vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( wH3( i ), wH3( i + vec3( 1, 0, 0 ) ), f.x ), mix( wH3( i + vec3( 0, 1, 0 ) ), wH3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( wH3( i + vec3( 0, 0, 1 ) ), wH3( i + vec3( 1, 0, 1 ) ), f.x ), mix( wH3( i + vec3( 0, 1, 1 ) ), wH3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;
const TEX_FRAG_COLOR = /* glsl */`
	vec3 alb = diffuseColor.rgb; wBaseCol = alb;
	wUpS = max( normalize( vWNrm ).y, 0.0 );
	float wFine = clamp( 1.0 - length( fwidth( vOPos ) ) * 9.0, 0.0, 1.0 );
	float gA = mix( 0.5, wN3( vOPos * 13.0 ), wFine ), gB = wN3( vOPos * 3.1 + 7.3 );
	// dust settles near the ground and on upward faces; rain washes most of it off and darkens the paint
	float wAbove = vWPos.y - max( texture2D( wHeightTex, W_UVH( vWPos.xz ) ).r, 0.0 );
	float dust = clamp( ( 1.0 - smoothstep( 0.0, 1.1, wAbove ) ) * 0.6 + wUpS * 0.1 + ( gB - 0.5 ) * 0.3, 0.0, 1.0 ) * wUnitP.y * ( 1.0 - wTimeV.y * 0.7 );
	dust = min( dust, 0.85 ) * 0.8;
#ifdef USE_AOMAP
	// the model's own occlusion picture also shades the sunlit paint a little: hatches, grilles and gaps read from the air
	float wCav = texture2D( aoMap, vAoMapUv ).r;
	alb *= mix( 1.0, wCav, 0.55 ) * 1.06;
	dust *= 0.4 + 0.6 * wCav;
#endif
	alb = mix( alb, wDustCol * ( 0.8 + 0.4 * gA ), dust * 0.55 );
	alb *= 1.0 - 0.2 * wTimeV.y;
	diffuseColor.rgb = alb; wDustS = dust;
`;
const TEX_FRAG_SURFACE = /* glsl */`
	roughnessFactor = mix( roughnessFactor, 0.92, wDustS * 0.7 );
	roughnessFactor = clamp( mix( roughnessFactor, roughnessFactor * 0.45, wTimeV.y * ( 0.35 + 0.65 * wUpS ) ), 0.045, 1.0 );
	metalnessFactor *= 1.0 - wDustS * 0.8;
`;
const TEX_FRAG_EMISSIVE = /* glsl */`
	totalEmissiveRadiance += wBaseCol * ( vGlow * wUnitP.x );
`;
const TEX_FRAG_AFTER = /* glsl */`
#ifdef W_KEY
	// what the game draws must read against dark ground: a little more of every light, and a sky-coloured rim on what turns from the eye
	reflectedLight.directDiffuse *= wKeyP.x; reflectedLight.directSpecular *= wKeyP.x; reflectedLight.indirectDiffuse *= wKeyP.x;
	{
		float wRim = 1.0 - max( dot( normal, geometryViewDir ), 0.0 ); wRim *= wRim;
		reflectedLight.indirectDiffuse += ( material.diffuseColor + 0.06 ) * wKeyP.yzw * ( wRim * ( 0.45 + 0.55 * max( dot( normal, viewMatrix[ 1 ].xyz ), 0.0 ) ) );
	}
#endif
	reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * wLamps( vWPos.xz );
`;
function pixel(r, g, b, srgb) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}

export function createUnitMaterials(U, UU, envMap, envI, msaa = 0, cycle = false) {
  const all = new Set();
  // dark scenes: units and buildings get a little more light than the land and a sky-coloured rim; night-only lights follow env.lights
  const env = lastEnv() || {}, eu = env.unit || { gain: 1, rim: [0, 0, 0] }, lights = env.lights !== undefined ? env.lights : 0;
  const KU = { wKeyP: { value: new THREE.Vector4(eu.gain, eu.rim[0], eu.rim[1], eu.rim[2]) } };
  const keyed = cycle || eu.gain !== 1 || eu.rim[0] + eu.rim[1] + eu.rim[2] > 0;      // by day the shaders stay without the key light
  if (UU && UU.wUnitP && env.lights !== undefined) UU.wUnitP.value.w = lights;
  // lit windows by who is inside: makeUnitMat({ lit: 'base' (or true) | 'home' | 'foe' }); one shader, three sets of numbers
  const LIT = { base: [0.34, 0.45, 1.15, 0], home: [0.36, 0, 1.5, 1], foe: [0.6, 0, 1.0, 0] };
  // textured library building parts (surf >= 32), when the buildings agent's loader has delivered its arrays
  const A = getAssets(), bld = A && A.bld && A.bld.big && A.bld.big.texA && A.bld.small && A.bld.small.texA ? A.bld : null;
  let BU = UU;
  const partSet = (set) => {
    const metal = new Float32Array(64), nb = set.big.layers | 0, ns = set.small.layers | 0;
    const ml = (g, o) => { const L = g.meta && g.meta.layers || []; for (let i = 0; i < L.length && o + i < 64; i++) metal[o + i] = +L[i].metal || 0; };
    ml(set.big, 0); ml(set.small, nb);
    return Object.assign({}, UU, {
      wBA0: { value: set.big.texA }, wBN0: { value: set.big.texN }, wBA1: { value: set.small.texA }, wBN1: { value: set.small.texN },
      wBldP: { value: new THREE.Vector4(nb, ns, 0, 0) }, wBldMetal: { value: metal },
    });
  };
  if (bld) BU = partSet(bld);
  // the scenery parts (props-data.js) have arrays of their own: make({ set: 'prp' }, 'prop' | 'prophug')
  const prp = A && A.prp && A.prp.big && A.prp.big.texA && A.prp.small && A.prp.small.texA ? A.prp : null, PU = prp ? partSet(prp) : null;
  // boulders wear the scanned rock layer of the ground set
  let RU = null;
  if (A && A.ground && A.ground.texA && A.ground.meta) {
    const L = A.ground.meta.layers, li = Math.max(0, L.findIndex((l) => l.key === 'cliff')), mn = L[li].mean, lum = 0.2126 * mn[0] + 0.7152 * mn[1] + 0.0722 * mn[2];
    RU = Object.assign({}, UU, { wRA: { value: A.ground.texA }, wRockP: { value: new THREE.Vector4(li, 0.42, 0.09, 0.55) }, wRockInv: { value: new THREE.Vector4(1 / mn[0], 1 / mn[1], 1 / mn[2], 1 / lum) } });
  }
  // scanned surfaces for the procedural models, by surf id
  let SU = null;
  if (A && A.quality !== 'low' && A.surf && A.surf.texA && A.surf.meta) {
    const L = A.surf.meta.layers, ix = (k) => L.findIndex((l) => l.key === k), sa = new Float32Array(21 * 4), si = new Float32Array(12 * 4);
    for (let i = 0; i < 21; i++) sa[i * 4] = -1;
    //            surf: [layer, albedo amount, bump height, tile multiplier]
    const MAP = { 0: ['paint', 0.5, 0.004, 1], 2: ['concrete', 1, 0.012, 1], 5: ['fabric', 0.7, 0.008, 1], 6: ['asphalt', 0.9, 0.01, 1], 12: ['stucco', 1, 0.008, 1], 13: ['corrugated', 1, 0.03, 1],
      14: ['tiles', 1, 0.035, 1], 15: ['felt', 1, 0.01, 1], 16: ['rust', 0.9, 0.01, 1], 17: ['fabric', 1, 0.012, 1.4], 18: ['masonry', 1, 0.03, 1], 19: ['fabric', 0.6, 0.012, 2] };
    for (const k in MAP) { const [key, amt, bump, tm] = MAP[k], li = ix(key); if (li < 0 || li > 11) continue; sa.set([li, 1 / (L[li].tile * tm), amt, bump], k * 4); }
    L.forEach((l, i) => { if (i < 12) si.set([1 / l.mean[0], 1 / l.mean[1], 1 / l.mean[2], 1 / Math.max(0.05, l.rough)], i * 4); });
    SU = { wSA: { value: A.surf.texA }, wSN: { value: A.surf.texN }, wSurfA: { value: sa }, wSurfInv: { value: si } };
  }
  let phN = null, phO = null;
  function makeTex(opts) {
    if (!phN) { phN = pixel(128, 128, 255, false); phO = pixel(255, 230, 0, false); }
    const orm = opts.ormMap || phO;
    const m = new THREE.MeshStandardMaterial({ map: opts.map, normalMap: opts.normalMap || phN, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 });
    if (envMap) { m.envMap = envMap; m.envMapIntensity = envI; }
    if (opts.tint !== undefined) m.color.set(opts.tint);
    if (opts.transparent) { m.transparent = true; m.depthWrite = opts.depthWrite !== undefined ? opts.depthWrite : false; }
    if (opts.opacity !== undefined) m.opacity = opts.opacity;
    if (opts.alphaTest !== undefined) m.alphaTest = opts.alphaTest;
    if (opts.side !== undefined) m.side = opts.side;
    if (keyed) m.defines = Object.assign(m.defines || {}, { W_KEY: 1 });
    patchMaterial(m, U, {
      key: 'unittex', uniforms: Object.assign({}, UU, KU),
      vertPars: TEX_VERT_PARS, vertBegin: TEX_VERT_BEGIN, vertWorld: TEX_VERT_WORLD,
      fragPars: TEX_FRAG_PARS, fragColor: TEX_FRAG_COLOR, fragSurface: TEX_FRAG_SURFACE, fragEmissive: TEX_FRAG_EMISSIVE,
      fragSun: FRAG_SUN, fragAfterLights: TEX_FRAG_AFTER, noIBLDiffuse: true,
    });
    all.add(m);
    const d = m.dispose.bind(m); m.dispose = () => { all.delete(m); d(); };
    return m;
  }
  function make(opts = {}, variant = '') {
    if (opts.map && !variant) return makeTex(opts);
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
    const wind = variant === 'decor' || !!opts.wind, hug = variant === 'prophug';
    if (variant === 'decor') m.defines = Object.assign(m.defines || {}, { W_DECOR: 1 });
    if (variant === 'prop' || hug) m.defines = Object.assign(m.defines || {}, { W_PROP: 1 });
    if (variant === 'rock') m.defines = Object.assign(m.defines || {}, { W_ROCK: 1 });
    const pset = PU && opts.set === 'prp', tex = (bld || pset) && (variant === '' || variant === 'prop' || variant === 'prophug'), rtex = RU && variant === 'rock';
    if (tex) m.defines = Object.assign(m.defines || {}, { W_BLD: 1 });
    if (pset) { m.defines = Object.assign(m.defines || {}, { W_PRP: 1 }); if (msaa) { m.alphaToCoverage = true; m.defines.W_COV = 1; } }
    if (opts.wind) m.defines = Object.assign(m.defines || {}, { W_GRASS: 1 });
    if (rtex) m.defines = Object.assign(m.defines || {}, { W_ROCKTEX: 1 });
    const stex = SU && (variant === '' || variant === 'prop' || variant === 'prophug');
    if (stex) m.defines = Object.assign(m.defines || {}, { W_SURF: 1 });
    // what the game itself draws (units, buildings) gets the key light; buildings drawn with { lit } light their windows when it is dark
    const key = keyed && variant === '', lit = variant === '' && !!opts.lit && (cycle || lights > 0);
    if (key) m.defines = Object.assign(m.defines || {}, { W_KEY: 1 });
    if (lit) m.defines = Object.assign(m.defines || {}, { W_LIT: 1 });
    patchMaterial(m, U, {
      key: 'unit' + variant + (tex ? 'B' : '') + (pset ? 'P' : '') + (rtex ? 'R' : '') + (stex ? 'S' : '') + (key ? 'K' : '') + (lit ? 'L' : '') + (opts.wind ? 'W' : ''), uniforms: Object.assign({}, pset ? PU : tex ? BU : rtex ? RU : UU, stex ? SU : null, key ? KU : null, lit ? { wLitP: { value: new THREE.Vector4(...(LIT[opts.lit] || LIT.base)) } } : null),
      vertPars: VERT_PARS + (hug ? HUG_PARS : ''), vertBegin: VERT_BEGIN, vertWorld: wind ? WIND_HOOK : hug ? HUG_HOOK : '',
      fragPars: FRAG_PARS, fragColor: FRAG_COLOR, fragSurface: FRAG_SURFACE, fragEmissive: FRAG_EMISSIVE,
      fragSun: FRAG_SUN, fragAfterLights: FRAG_AFTER, noIBLDiffuse: true,
    });
    all.add(m); m.userData.wU = U; m.userData.wUU = UU; m.userData.wK = KU; m.userData.wMake = make;     // world-decor.js builds its impostor materials from these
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
  /** Another hour of the day: reflections, readability light and rim of everything made here. */
  const relight = (map, i, u) => { for (const m of all) if (m.envMap) { m.envMap = map; m.envMapIntensity = i; } KU.wKeyP.value.set(u.gain, u.rim[0], u.rim[1], u.rim[2]); };
  return { make, makeDepth, relight, dispose() { for (const m of Array.from(all)) m.dispose(); all.clear(); if (phN) { phN.dispose(); phO.dispose(); phN = phO = null; } } };
}
