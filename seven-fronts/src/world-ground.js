// Terrain mesh (frustum-culled chunks of one tensor grid) + ground material + sea surface.
import * as THREE from 'three';
import { MAP, EXT, HN } from './world-terrain.js';
import { patchMaterial, GLSL_COMMON } from './world-glsl.js';

// ------------------------------------------------------------------ geometry
function axis(step, outer) {
  const xs = []; let x = -EXT;
  const segs = outer.slice().reverse();                 // far -> near
  for (const [len, st] of segs) { const end = x + len; for (; x < end - 1e-6; x += st) xs.push(x); x = end; }
  for (x = 0; x <= MAP + 1e-6; x += step) xs.push(x);
  x = MAP;
  for (const [len, st] of outer) { const end = x + len; for (let v = x + st; v <= end + 1e-6; v += st) xs.push(v); x = end; }
  return Float32Array.from(xs);
}

export function buildTerrainMeshes(T, tier, material) {
  const xs = axis(tier.grid, tier.outer), n = xs.length, H = T.H;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    const z = xs[j], hj = Math.round((z + EXT) * 2) * HN;
    for (let i = 0; i < n; i++) { const x = xs[i], o = (j * n + i) * 3; pos[o] = x; pos[o + 1] = H[hj + Math.round((x + EXT) * 2)]; pos[o + 2] = z; }
  }
  const posAttr = new THREE.BufferAttribute(pos, 3);
  // chunk boundaries in world units -> node index ranges
  const cuts = [-EXT, -40, 0, 60, 120, 180, 240, 280, MAP + EXT];
  const idxOf = (v) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.abs(xs[i] - v); if (d < bd) { bd = d; b = i; } } return b; };
  const ci = cuts.map(idxOf);
  const meshes = [], group = new THREE.Group(); group.name = 'world-terrain';
  let tris = 0;
  for (let cj = 0; cj < ci.length - 1; cj++) for (let cx = 0; cx < ci.length - 1; cx++) {
    const i0 = ci[cx], i1 = ci[cx + 1], j0 = ci[cj], j1 = ci[cj + 1], cells = (i1 - i0) * (j1 - j0);
    if (cells <= 0) continue;
    const idx = new Uint32Array(cells * 6); let k = 0, lo = 1e9, hi = -1e9;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if ((i + j) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = pos[(j * n + i) * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', posAttr); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const x0 = xs[i0], x1 = xs[i1], z0 = xs[j0], z1 = xs[j1];
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, lo, z0), new THREE.Vector3(x1, hi, z1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (lo + hi) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, hi - lo, z1 - z0) / 2);
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.name = 'terrain';
    group.add(m); meshes.push(m); tris += cells * 2;
  }
  return { group, meshes, posAttr, tris, verts: n * n, dispose() { for (const m of meshes) m.geometry.dispose(); } };
}

// ------------------------------------------------------------------ ground material
// Eight splat layers (grass, dry, soil, sand, gravel, rock, asphalt, packed dirt) get their weights from the baked zone maps and
// analytic features (parcels, roads, wadis, pads), are tinted by the biome palette, and are blended by the height stored in the
// detail textures, so grass grows out of the cracks and stones stand proud of the dust instead of cross-fading.
const TERRAIN_PARS = /* glsl */`
uniform sampler2D wNrmTex;      // RG normal.xz, B cavity AO, A convexity
uniform sampler2D wZoneTex;     // sand, vegetation, mountain, farmland
uniform sampler2D wZone2Tex;    // settlement, canopy, flow, slope
uniform sampler2D wRoadTex;     // distance/8, type, wadi, pad
uniform sampler2D wRoadDirTex;  // double-angle road direction
uniform sampler2D wMarkTex;     // R tyre-track distance field, G dark stains, B worn paths, A pale debris
uniform sampler2D wHashTex;     // 256x1 permutation table (same one the CPU parcel code uses)
#ifdef W_DETAIL
uniform highp sampler2DArray wDetA;
uniform highp sampler2DArray wDetN;
#endif
uniform vec4 wDetP;             // 1/near tile, 1/far tile, blend depth, height weight
uniform vec3 wSkyRef;           // sky colour mirrored by wet ground
uniform vec3 wPal[ 8 ];         // lush, dry, soil, sand, gravel, rock, rock2, track
uniform vec3 wCrops[ 6 ];
uniform vec4 wFarmA;            // origin xz, cos, sin
uniform vec4 wFarmB;            // row height, min width, max width, salt
uniform vec4 wTerrP;            // snow line, strata contrast, hills, sea flag
uniform vec4 wTerrQ;            // asphalt marking flag, canopy darkening, detail bump, unused
float wAO; vec3 wSpec;
const float WB[ 8 ] = float[ 8 ]( 1.4, 1.0, 1.4, 0.6, 1.25, 2.8, 0.2, 0.6 );   // relief of each layer
int wTab( int i ) { return int( texelFetch( wHashTex, ivec2( i & 255, 0 ), 0 ).r * 255.0 + 0.5 ); }
vec4 wParcel( vec2 xz, out vec2 ctr ) {
	vec2 d = xz - wFarmA.xy;
	vec2 q = vec2( d.x * wFarmA.z + d.y * wFarmA.w, - d.x * wFarmA.w + d.y * wFarmA.z );
	int salt = int( wFarmB.w );
	float rf = floor( q.y / wFarmB.x ); int r = int( rf );
	float h1 = float( wTab( r * 37 + salt ) ) / 255.0;
	float colW = wFarmB.y + ( wFarmB.z - wFarmB.y ) * h1, off = h1 * 53.0;
	float cf = floor( ( q.x + off ) / colW ); int c = int( cf );
	int id = wTab( r * 37 + c * 101 + salt * 13 );
	float fx = q.x + off - cf * colW, fy = q.y - rf * wFarmB.x;
	float edge = min( min( fx, colW - fx ), min( fy, wFarmB.x - fy ) );
	vec2 cq = vec2( ( cf + 0.5 ) * colW - off, ( rf + 0.5 ) * wFarmB.x );
	ctr = wFarmA.xy + vec2( cq.x * wFarmA.z - cq.y * wFarmA.w, cq.x * wFarmA.w + cq.y * wFarmA.z );
	return vec4( float( id ), edge, q );
}
#define W_TO( i, k ) { float k_ = clamp( k, 0.0, 1.0 ); for ( int j_ = 0; j_ < 8; j_ ++ ) L[ j_ ] *= 1.0 - k_; L[ i ] += k_; }
`;

// runs right after color_fragment: builds albedo + world normal + AO from the baked maps
const TERRAIN_COLOR = /* glsl */`
	vec2 wxz = vWPos.xz;
	float wOut = wOutside( wxz );
	vec4 tN = texture2D( wNrmTex, W_UVH( wxz ) );
	vec3 wN = vec3( tN.x * 2.0 - 1.0, 0.0, tN.y * 2.0 - 1.0 );
	wN.y = sqrt( max( 1.0 - dot( wN.xz, wN.xz ), 0.02 ) );
	float wSlope = 1.0 - wN.y;
	float wHgt = vWPos.y;
	vec4 z1 = texture2D( wZoneTex, W_UVC( wxz ) ), z2 = texture2D( wZone2Tex, W_UVC( wxz ) );
	vec4 rd = texture2D( wRoadTex, W_UVR( wxz ) );
	float wRoadFade = 1.0 - smoothstep( 20.0, 37.0, wOut );
	vec4 mk = texture2D( wMarkTex, W_UVR( wxz ) ) * wRoadFade;
	vec4 nZ = texture2D( wNoiseTex, wxz * ( 1.0 / 431.0 ) + 0.23 );
	vec4 nA = texture2D( wNoiseTex, wxz * ( 1.0 / 113.0 ) );
	vec4 nB = texture2D( wNoiseTex, wxz * ( 1.0 / 29.0 ) + 0.37 );
	vec4 nC = texture2D( wNoiseTex, wxz * ( 1.0 / 6.7 ) + 0.11 );
	vec4 nD = texture2D( wNoiseTex, wxz * ( 1.0 / 1.63 ) + 0.71 );
	vec2 wFw = fwidth( wxz ); float wPx = max( wFw.x, wFw.y );
	float camD = length( vWPos - cameraPosition );
	float L[ 8 ]; vec3 C[ 8 ];
	vec2 dn = vec2( 0.0 );

	// --- natural ground: lush / dry grass with bare soil showing through
	float veg = clamp( z1.g + ( nA.r - 0.5 ) * 0.55 + ( nB.g - 0.5 ) * 0.4, 0.0, 1.0 );
	float lushK = smoothstep( 0.32, 0.72, veg + ( nC.r - 0.5 ) * 0.4 );
	L[ 0 ] = lushK; L[ 1 ] = 1.0 - lushK; L[ 2 ] = 0.0; L[ 3 ] = 0.0; L[ 4 ] = 0.0; L[ 5 ] = 0.0; L[ 6 ] = 0.0; L[ 7 ] = 0.0;
	C[ 0 ] = wPal[ 0 ] * ( 0.8 + 0.4 * nB.r );
	C[ 1 ] = wPal[ 1 ] * ( 0.84 + 0.32 * nB.b );
	C[ 2 ] = wPal[ 2 ] * ( 0.84 + 0.32 * nC.b );
	C[ 3 ] = wPal[ 3 ] * ( 0.92 + 0.16 * nB.r );
	C[ 4 ] = wPal[ 4 ] * ( 0.86 + 0.28 * nC.g );
	float strata = sin( wHgt * 5.3 + nB.r * 5.0 + nA.g * 7.0 ) * 0.5 + 0.5;
	strata = mix( nC.r, strata, wTerrP.y );
	C[ 5 ] = mix( wPal[ 5 ], wPal[ 6 ], smoothstep( 0.25, 0.75, strata * 0.75 + nB.a * 0.35 ) ) * ( 0.84 + 0.32 * nC.a );
	C[ 6 ] = vec3( 0.075, 0.076, 0.08 );
	C[ 7 ] = wPal[ 7 ] * ( 0.88 + 0.24 * nC.r );
	float bare = smoothstep( 0.5, 0.78, nB.a * 0.55 + nA.g * 0.65 + ( nC.g - 0.5 ) * 0.3 - veg * 0.4 ) * 0.7;
	W_TO( 2, bare )
	// --- sand sheets and dunes
	float sandK = smoothstep( 0.22, 0.62, z1.r + ( nB.g - 0.5 ) * 0.25 );
	W_TO( 3, sandK )

	// --- farmland parcels (analytic, mirrors the CPU layout so orchards sit in their fields)
	float farmK = 0.0;
	if ( z1.a > 0.004 ) {
		vec2 ctr; vec4 pc = wParcel( wxz, ctr );
		float cfm = textureLod( wZoneTex, W_UVC( ctr ), 0.0 ).a;
		if ( cfm > 0.5 ) {
			int id = int( pc.x ); float fid = pc.x;
			int ty = id < 62 ? 0 : id < 112 ? 1 : id < 152 ? 2 : id < 190 ? 3 : id < 226 ? 4 : 5;
			bool alongX = ( id & 1 ) == 0;
			float along = alongX ? pc.z : pc.w;
			vec2 ax = alongX ? wFarmA.zw : vec2( - wFarmA.w, wFarmA.z );
			float tintK = 0.84 + 0.32 * fract( fid * 0.61803 );
			vec3 cc = wCrops[ ty ] * tintK;
			float per = ty == 1 ? 1.15 : ty == 5 ? 1.7 : ty == 0 ? 0.8 : 1.0;
			float fadeF = clamp( 1.0 - wPx * 3.0 / per, 0.0, 1.0 );
			float ph = along * 6.2832 / per + nC.r * 1.5;
			float st = sin( ph ) * fadeF;
			int fl = 1; float furrow = 0.1;
			if ( ty == 0 ) { cc *= 1.0 + 0.1 * st + 0.2 * ( nC.g - 0.5 ); fl = 0; furrow = 0.12; }
			else if ( ty == 1 ) { cc *= 1.0 + 0.16 * st + 0.16 * ( nB.r - 0.5 ); fl = 2; furrow = 0.34; }
			else if ( ty == 2 ) { cc *= 1.0 + 0.07 * st + 0.25 * ( nC.b - 0.5 ); furrow = 0.1; }
			else if ( ty == 3 ) { cc = mix( wPal[ 1 ] * 0.9, wPal[ 2 ], 0.35 + 0.3 * nC.r ) * tintK; furrow = 0.0; }
			else if ( ty == 4 ) { cc = mix( cc, wPal[ 1 ], 0.5 * nB.a ) * ( 0.9 + 0.25 * nC.g ); furrow = 0.0; }
			else { cc = wPal[ 2 ] * 0.95; fl = 2; furrow = 0.3; }
			farmK = smoothstep( 0.0, 0.25, z1.a ) * ( 1.0 - smoothstep( 0.1, 0.2, wSlope ) ) * ( 1.0 - sandK );
			W_TO( fl, farmK )
			C[ fl ] = mix( C[ fl ], cc, farmK );
			if ( ty == 5 ) {                                                   // crop rows on bare soil
				float rowK = smoothstep( - 0.25, 0.35, st ) * farmK;
				float mv = L[ 2 ] * rowK; L[ 2 ] -= mv; L[ 0 ] += mv;
				C[ 0 ] = mix( C[ 0 ], wCrops[ 5 ] * tintK, farmK );
			}
			dn -= ax * ( cos( ph ) * furrow * fadeF * farmK );
			float e = pc.y + ( nC.a - 0.5 ) * 0.5;
			float lane = ( 1.0 - smoothstep( 0.35, 0.95, e ) ) * farmK;                // dirt lanes between fields
			W_TO( 7, lane )
			dn *= 1.0 - lane;
		}
	}

	// --- settlements: trodden earth around buildings; worn paths and pale debris from the mark map
	float padK = max( rd.a * wRoadFade, 0.0 );
	float trod = smoothstep( 0.25, 0.95, padK * 0.75 + z2.r * 0.6 + ( nB.b - 0.5 ) * 0.45 ) * 0.82 * ( 1.0 - farmK * 0.5 );
	trod = max( trod, mk.b * ( 0.55 + 0.45 * nC.b ) );
	C[ 7 ] = mix( C[ 7 ], mix( wPal[ 7 ], wPal[ 4 ], nC.g * 0.6 ) * ( 0.9 + 0.2 * nB.r ), trod );
	W_TO( 7, trod )
	float debris = mk.a * ( 0.6 + 0.4 * nC.a );
	C[ 4 ] = mix( C[ 4 ], vec3( 0.40, 0.39, 0.37 ) * ( 0.8 + 0.4 * nC.r ), debris );
	W_TO( 4, debris * 0.85 )

	// --- wadis: pale gravel beds
	float wadi = smoothstep( 0.12, 0.7, rd.b * wRoadFade ) * 0.85;
	C[ 4 ] = mix( C[ 4 ], mix( wPal[ 3 ], wPal[ 4 ], 0.35 + 0.4 * nC.g ) * ( 1.0 + 0.2 * nC.r ), wadi );
	W_TO( 4, wadi )

	// --- rock on slopes with strata, scree below it
	float rockK = smoothstep( 0.12, 0.25, wSlope + ( nC.b - 0.5 ) * 0.09 + z1.b * 0.035 - 0.05 * tN.a + 0.025 );
	float scree = smoothstep( 0.05, 0.13, wSlope + ( nC.a - 0.5 ) * 0.05 ) * ( 0.35 + 0.65 * z1.b ) * ( 1.0 - farmK ) * 0.75;
	W_TO( 4, scree )
	W_TO( 5, rockK )

	// --- tyre tracks across open ground (distance field in the mark map)
	float tdist = ( 1.0 - mk.r ) * 2.5 + ( nC.g - 0.5 ) * 0.16;
	float rutT = ( 1.0 - smoothstep( 0.1, 0.3, abs( tdist - 0.72 ) ) ) * step( 0.004, mk.r ) * ( 0.55 + 0.45 * nB.g ) * ( 1.0 - rockK );
	W_TO( 7, rutT * 0.7 )

	// --- roads: worn dirt tracks and patched asphalt
	float rdist = rd.r * 8.0 + ( nC.g - 0.5 ) * 0.5 + ( nD.a - 0.5 ) * 0.16;
	float rtype = rd.g * wRoadFade;
	float paintK = 0.0, rutK = rutT;
	if ( rtype > 0.2 ) {
		bool asph = rtype > 0.75;
		float hw = asph ? 2.25 : 1.5;
		float onRoad = 1.0 - smoothstep( hw - 0.22, hw + 0.2, rdist );
		float verge = ( 1.0 - smoothstep( hw, hw + 1.6, rdist ) ) * ( 1.0 - onRoad ) * 0.8;
		C[ 4 ] = mix( C[ 4 ], mix( wPal[ 4 ], wPal[ 7 ], 0.5 ) * ( 0.9 + 0.2 * nC.r ), verge );
		W_TO( 4, verge )
		if ( asph ) {
			float wear = nB.r * 0.6 + nC.b * 0.4;
			vec3 rc = mix( vec3( 0.058, 0.06, 0.066 ), vec3( 0.105, 0.102, 0.098 ), wear );
			rc = mix( rc, vec3( 0.04, 0.041, 0.045 ), smoothstep( 0.62, 0.8, nC.r ) * 0.6 );             // tar patches
			rc *= 1.0 + 0.12 * ( 1.0 - smoothstep( 0.18, 0.5, abs( abs( rdist ) - 1.1 ) ) );             // polished wheel paths
			float dusty = smoothstep( 0.55, 0.95, rdist / hw ) * ( 0.25 + 0.5 * nC.b );                 // dust blown in from the verge
			C[ 6 ] = mix( rc, wPal[ 7 ] * 0.8, dusty );
			W_TO( 6, onRoad )
			vec2 d2 = texture2D( wRoadDirTex, W_UVR( wxz ) ).rg * 2.0 - 1.0;
			float ang = 0.5 * atan( d2.y, d2.x );
			float al = dot( wxz, vec2( cos( ang ), sin( ang ) ) );
			float dash = step( 0.5, fract( al / 3.2 ) ) * ( 1.0 - smoothstep( 0.07, 0.13, rd.r * 8.0 ) );
			float edgeLine = ( 1.0 - smoothstep( 0.05, 0.1, abs( rd.r * 8.0 - 2.0 ) ) ) * 0.6 * nC.a;
			paintK = max( dash * ( 0.5 + 0.4 * nC.b ), edgeLine ) * wTerrQ.x * onRoad;
		} else {
			float rut = 1.0 - smoothstep( 0.14, 0.4, abs( abs( rdist ) - 0.72 ) );
			C[ 7 ] = mix( C[ 7 ], wPal[ 7 ] * ( 0.9 + 0.22 * nC.r ), onRoad );
			W_TO( 7, onRoad )
			float strip = ( 1.0 - smoothstep( 0.0, 0.3, abs( rdist ) ) ) * 0.5 * veg * onRoad;            // grass strip in the middle
			W_TO( 0, strip )
			rutK = max( rutK, rut * onRoad );
		}
	}

	// --- shoreline: beach sand
	float wetS = 0.0;
	if ( wTerrP.w > 0.5 ) {
		float beach = ( 1.0 - smoothstep( 0.45, 1.25, wHgt + ( nB.r - 0.5 ) * 0.5 ) ) * ( 1.0 - L[ 5 ] );
		C[ 3 ] = mix( C[ 3 ], wPal[ 3 ] * ( 1.0 + 0.12 * nC.r ), beach );
		W_TO( 3, beach )
		float swash = 0.06 * sin( wTimeV.x * 0.9 + wxz.y * 0.13 + nB.g * 6.0 );
		wetS = 1.0 - smoothstep( 0.04, 0.3, wHgt + swash );
	}

	// --- sample the active layers and blend them by height
	float wFarK = smoothstep( 28.0, 105.0, camD ) * 0.62;
#ifdef W_DETAIL
	vec2 uvN = wxz * wDetP.x, uvF = wxz * wDetP.y + vec2( 0.37, 0.61 );
	vec2 gxN = dFdx( uvN ), gyN = dFdy( uvN ), gxF = dFdx( uvF ), gyF = dFdy( uvF );
#endif
	float P[ 8 ]; vec3 D[ 8 ];
	float pMax = 0.0;
	for ( int i = 0; i < 8; i ++ ) {
		P[ i ] = 0.0; D[ i ] = vec3( 0.5 );
		if ( L[ i ] > 0.012 ) {
#ifdef W_DETAIL
			vec4 s = mix( textureGrad( wDetA, vec3( uvN, float( i ) ), gxN, gyN ), textureGrad( wDetA, vec3( uvF, float( i ) ), gxF, gyF ), wFarK );
#else
			vec4 s = vec4( 0.5, 0.5, 0.5, i < 4 ? nD[ i ] : nC[ i - 4 ] );
#endif
			D[ i ] = s.rgb; P[ i ] = L[ i ] + s.a * wDetP.w; pMax = max( pMax, P[ i ] );
		}
	}
	pMax -= wDetP.z;
	vec3 col = vec3( 0.0 ); float wSum = 0.0, dAO = 0.0, bmp = 0.0, kAsph = 0.0, kRock = 0.0; vec2 dnT = vec2( 0.0 );
	for ( int i = 0; i < 8; i ++ ) {
		float b = P[ i ] - pMax;
		if ( b > 0.0 ) {
			wSum += b; col += C[ i ] * D[ i ] * ( b * 2.0 ); bmp += b * WB[ i ];
			if ( i == 6 ) kAsph = b;
			if ( i == 5 ) kRock = b;
#ifdef W_DETAIL
			vec4 n = textureGrad( wDetN, vec3( uvN, float( i ) ), gxN, gyN );
			dnT += ( n.xy - 0.5 ) * ( b * WB[ i ] ); dAO += n.b * b;
#else
			dAO += b;
#endif
		}
	}
	wSum = max( wSum, 1e-4 );
	col /= wSum; dnT /= wSum; dAO /= wSum; kAsph /= wSum; kRock /= wSum; bmp /= wSum;
#ifndef W_DETAIL
	dnT = ( ( nC.xy - 0.5 ) * 0.2 + ( nD.xy - 0.5 ) * 0.26 ) * bmp;
	col *= 0.9 + 0.2 * nD.r;
#endif

	// --- overlays that sit on top of the blended ground
	col *= mix( vec3( 0.94, 0.97, 1.03 ), vec3( 1.07, 1.02, 0.92 ), nZ.r ) * ( 0.9 + 0.2 * nZ.g );        // colour drift at the scale of the map
	col = mix( col, vec3( 0.5, 0.48, 0.42 ) * ( 0.8 + 0.4 * nC.b ), paintK );                                  // road paint
	col *= 1.0 - 0.2 * rutK;                                                                                   // ruts are darker and damp
	col *= 1.0 - mk.g * ( 0.45 + 0.25 * nC.r );                                                                // stains, scorch, spilt oil
	float snowK = smoothstep( wTerrP.x, wTerrP.x + 2.2, wHgt + ( nB.r - 0.5 ) * 2.5 ) * ( 1.0 - smoothstep( 0.1, 0.3, wSlope ) ) * 0.92;
	col = mix( col, vec3( 0.86, 0.9, 0.95 ), snowK ); dnT *= 1.0 - 0.75 * snowK;
	col *= 1.0 - wTerrQ.y * smoothstep( 0.1, 0.9, z2.g ) * ( 0.75 + 0.5 * nC.r );                               // under the trees
	col *= mix( 1.0, 0.58, wetS );
	col = mix( col, col * vec3( 0.55, 0.8, 0.85 ), smoothstep( 0.0, - 1.5, wHgt ) );                             // sea floor

	// --- rain: dark wet ground, mirror puddles in the hollows with ripple rings
	float wet = wTimeV.y;
	wSpec = vec3( 0.06 * kAsph + wetS * 0.5 + snowK * 0.12, 48.0, wetS * 0.1 );
	if ( wet > 0.01 ) {
		float pud = wet * smoothstep( 0.5, 0.62, nB.g * 0.55 + nA.b * 0.4 + ( 0.5 - tN.a ) * 1.6 + rutK * 0.22 ) * ( 1.0 - smoothstep( 0.02, 0.07, wSlope ) ) * ( 1.0 - kRock );
		col *= mix( 1.0, 0.7, wet * ( 1.0 - kRock * 0.4 ) );
		col = mix( col, col * 0.4, pud );
		dnT *= 1.0 - pud; dn *= 1.0 - pud;
		vec2 rp = wxz * 2.3, ri = floor( rp ), rf = fract( rp ) - 0.5;
		float rh = fract( sin( dot( ri, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
		float rt = fract( wTimeV.x * 0.9 + rh ), rr = length( rf );
		float ring = sin( ( rr - rt * 0.5 ) * 60.0 ) * smoothstep( 0.06, 0.0, abs( rr - rt * 0.5 ) ) * ( 1.0 - rt ) * clamp( 1.0 - wPx * 8.0, 0.0, 1.0 );
		dn += rf * ( ring * 0.9 * pud / max( rr, 0.05 ) );
		wSpec.x += wet * ( 0.22 + 0.5 * kAsph ) + pud * 0.35; wSpec.y = mix( 48.0, 160.0, pud ); wSpec.z += pud * 0.6 + wet * 0.05;
	}

	diffuseColor.rgb = col;
	wAO = tN.b * dAO;
	vec2 dAll = dn + dnT * wTerrQ.z;
	wN = normalize( vec3( wN.x + dAll.x, wN.y, wN.z + dAll.y ) );
`;

const TERRAIN_NORMAL = /* glsl */`
	float faceDirection = 1.0;
	vec3 normal = normalize( mat3( viewMatrix ) * wN );
	vec3 nonPerturbedNormal = normal;
`;

const TERRAIN_AFTER = /* glsl */`
	reflectedLight.indirectDiffuse *= wAO; reflectedLight.directDiffuse *= 0.5 + 0.5 * wAO;
#if NUM_DIR_LIGHTS > 0
	{
		vec3 wHv = normalize( directLight.direction + geometryViewDir );
		reflectedLight.directDiffuse += directLight.color * ( pow( max( dot( normal, wHv ), 0.0 ), wSpec.y ) * wSpec.x * ( wSpec.y + 8.0 ) * 0.02 );
	}
#endif
	reflectedLight.indirectDiffuse += wSkyRef * ( wSpec.z * ( 0.04 + 0.96 * pow( 1.0 - max( dot( normal, geometryViewDir ), 0.0 ), 5.0 ) ) );
`;

export function createTerrainMaterial(U, TU, detail) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (detail) mat.defines = { W_DETAIL: 1 };
  patchMaterial(mat, U, {
    key: 'terrain' + (detail ? 'D' : ''), uniforms: TU,
    fragPars: TERRAIN_PARS, fragColor: TERRAIN_COLOR, fragNormal: TERRAIN_NORMAL,
    fragSun: 'float wSunK = wSunGround( vWPos.xz ) * wCloud( vWPos );',
    fragAfterLights: TERRAIN_AFTER,
  });
  return mat;
}

// ------------------------------------------------------------------ sea
const WATER_VERT = /* glsl */`
varying vec3 vWPos;
void main() {
	vec4 w = modelMatrix * vec4( position, 1.0 );
	vWPos = w.xyz;
	gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const WATER_FRAG = /* glsl */`
varying vec3 vWPos;
${GLSL_COMMON}
uniform vec3 wWaterDeep;
uniform vec3 wWaterShallow;
uniform vec3 wFoamCol;
uniform vec3 wSunCol;           // colour * intensity
uniform vec3 wSkyCol;           // hemisphere sky * intensity
uniform vec3 wSkyTop;
uniform vec3 wSkyHor;
uniform vec4 wWaterP;           // wave amplitude, glint power, foam amount, glitter gain
float wWaveH( vec2 p, float t ) {
	float h = texture2D( wNoiseTex, p * ( 1.0 / 37.0 ) + vec2( t * 0.009, t * 0.005 ) ).r * 1.0;
	h += texture2D( wNoiseTex, p * ( 1.0 / 11.3 ) + vec2( - t * 0.017, t * 0.012 ) ).g * 0.42;
	h += texture2D( wNoiseTex, p * ( 1.0 / 3.7 ) + vec2( t * 0.031, - t * 0.027 ) ).b * 0.16;
	return h;
}
void main() {
	vec2 xz = vWPos.xz;
	float h = texture2D( wHeightTex, W_UVH( xz ) ).r;
	float depth = - h;
	if ( depth < - 0.25 ) discard;
	float t = wTimeV.x;
	float calm = smoothstep( 0.0, 2.5, depth );
	// surface slope from a drifting height field (central differences), calmer in the shallows
	float e = 0.35;
	float h0 = wWaveH( xz, t ), hx = wWaveH( xz + vec2( e, 0.0 ), t ), hz = wWaveH( xz + vec2( 0.0, e ), t );
	vec2 sl = vec2( h0 - hx, h0 - hz ) * ( wWaterP.x * ( 0.35 + 0.65 * calm ) / e );
	vec2 mic = ( texture2D( wNoiseTex, xz * ( 1.0 / 1.3 ) + vec2( t * 0.06, - t * 0.05 ) ).ba - 0.5 ) * 0.22 * wWaterP.x;
	vec3 N = normalize( vec3( sl.x + mic.x, 1.0, sl.y + mic.y ) );
	vec3 V = normalize( cameraPosition - vWPos );
	float ndv = max( dot( N, V ), 0.0 );
	float fres = 0.02 + 0.98 * pow( 1.0 - ndv, 5.0 );
	float sunK = wSunAt( vWPos ) * wCloud( vWPos );
	// body colour: light scattered back from the water column, bottom showing in the shallows
	float dep = 1.0 - exp( - max( depth, 0.0 ) * 0.62 );
	vec3 body = mix( wWaterShallow, wWaterDeep, dep );
	float ndl = max( dot( N, wSunDir ), 0.0 );
	vec3 lit = body * ( wSkyCol * 0.32 + wSunCol * ( 0.1 + 0.22 * ndl ) * sunK );
	lit += wWaterShallow * wSunCol * ( 0.05 * sunK * max( h0 - 0.95, 0.0 ) * calm );                    // light through the wave crests
	// sky reflection
	vec3 R = reflect( - V, N ); R.y = abs( R.y );
	vec3 sky = mix( wSkyHor, wSkyTop, pow( clamp( R.y, 0.0, 1.0 ), 0.55 ) );
	// sun: a soft sheen plus sparse glitter on the facets that happen to line up
	float sd = max( dot( R, wSunDir ), 0.0 );
	float spark = texture2D( wNoiseTex, xz * ( 1.0 / 0.61 ) + vec2( - t * 0.11, t * 0.09 ) ).a;
	float glit = pow( sd, wWaterP.y ) * smoothstep( 0.55, 0.9, spark ) * wWaterP.w;
	vec3 spec = wSunCol * ( glit * 1.6 + pow( sd, 22.0 ) * 0.035 ) * sunK;
	vec3 col = mix( lit, sky, fres ) + spec;
	// shore foam: breaking lines that travel in with the swell, lace near the waterline; whitecaps further out
	float lace = texture2D( wNoiseTex, xz * ( 1.0 / 3.3 ) + vec2( t * 0.02, - t * 0.015 ) ).a;
	float lace2 = texture2D( wNoiseTex, xz * ( 1.0 / 1.1 ) - vec2( t * 0.03, t * 0.01 ) ).b;
	float band = sin( depth * 5.2 + t * 1.15 + h0 * 5.0 ) * 0.5 + 0.5;
	float surf = ( 1.0 - smoothstep( 0.0, 1.15, depth ) ) * smoothstep( 0.55, 0.95, band * 0.7 + lace * 0.5 );
	float edge = 1.0 - smoothstep( 0.0, 0.22, depth + ( lace2 - 0.5 ) * 0.22 );
	float caps = smoothstep( 1.22, 1.4, h0 + lace * 0.25 ) * calm * 0.55;
	float foam = clamp( max( max( surf * 0.85, edge ), caps ) * smoothstep( 0.25, 0.6, lace2 * 0.6 + lace * 0.6 ) * wWaterP.z, 0.0, 1.0 );
	vec3 foamLit = wFoamCol * ( wSkyCol * 0.3 + wSunCol * 0.26 * sunK );
	col = mix( col, foamLit, foam );
	float alpha = clamp( smoothstep( - 0.06, 0.5, depth ) * ( 0.55 + 0.45 * dep ) + fres * 0.5 + foam, 0.0, 1.0 );
	alpha *= smoothstep( - 0.2, 0.02, depth );
	col = wHaze( wFow( col, vWPos ), vWPos );
	gl_FragColor = vec4( col, alpha );
}
`;

export function createWater(T, U, WU) {
  // bounds of everything below sea level (+ margin), one quad
  const H = T.H; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let j = 0; j < HN; j += 4) for (let i = 0; i < HN; i += 4) if (H[j * HN + i] < 0.25) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < z0) z0 = j; if (j > z1) z1 = j; }
  if (x1 < x0) return null;
  const wx0 = Math.max(-EXT, x0 * 0.5 - EXT - 3), wx1 = Math.min(MAP + EXT, x1 * 0.5 - EXT + 3), wz0 = Math.max(-EXT, z0 * 0.5 - EXT - 3), wz1 = Math.min(MAP + EXT, z1 * 0.5 - EXT + 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([wx0, 0, wz0, wx0, 0, wz1, wx1, 0, wz0, wx1, 0, wz1]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  const uniforms = {}; for (const k in U) uniforms[k] = U[k]; for (const k in WU) uniforms[k] = WU[k];
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = T.waterY; mesh.renderOrder = 1; mesh.name = 'world-water'; mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}
