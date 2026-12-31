// Terrain mesh (frustum-culled chunks of one tensor grid) + ground material + sea surface.
import * as THREE from 'three';
import { MAP, EXT, HN, HS } from './world-terrain.js';
import { patchMaterial, GLSL_COMMON, attachLampField } from './world-glsl.js';
import { lastEnv } from './world-env.js';
import { getAssets } from './assets-state.js';
import { GROUND_META } from './assets-meta.js';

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
  // chunk boundaries in world units -> node index ranges
  const cuts = [-EXT, -40]; for (let v = 0, st = tier.grid > 1 && MAP > 300 ? 120 : 60; v <= MAP; v += st) cuts.push(v); cuts.push(MAP + 40, MAP + EXT);
  const idxOf = (v) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.abs(xs[i] - v); if (d < bd) { bd = d; b = i; } } return b; };
  const ci = cuts.map(idxOf);
  const meshes = [], group = new THREE.Group(); group.name = 'world-terrain';
  let tris = 0, verts = 0; const shapes = new Map();
  const lattice = (w, h, odd, st = 1) => {      // st: every st-th node only, for chunks far from the camera
    const key = w + 'x' + h + '.' + odd + '.' + st; let at = shapes.get(key); if (at) return at;
    const W = w + 1, idx = new (W * (h + 1) > 65535 ? Uint32Array : Uint16Array)(w * h * 6 / st / st); let k = 0;
    for (let j = 0; j < h; j += st) for (let i = 0; i < w; i += st) {
      const a = j * W + i, b = a + st, c = a + W * st, d = c + st;
      if (((i + j) / st + odd) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    }
    shapes.set(key, at = new THREE.BufferAttribute(idx, 1)); return at;
  };
  for (let cj = 0; cj < ci.length - 1; cj++) for (let cx = 0; cx < ci.length - 1; cx++) {
    const i0 = ci[cx], i1 = ci[cx + 1], j0 = ci[cj], j1 = ci[cj + 1], cells = (i1 - i0) * (j1 - j0);
    if (cells <= 0) continue;
    // own vertices for every chunk, one index list for all chunks of the same shape: on a large map the lists would outweigh all else
    const w = i1 - i0, h = j1 - j0, W = w + 1, pos = new Float32Array(W * (h + 1) * 3); let lo = 1e9, hi = -1e9, o = 0;
    for (let j = j0; j <= j1; j++) { const z = xs[j], hj = Math.round((z + EXT) / HS) * HN; for (let i = i0; i <= i1; i++) { const y = H[hj + Math.round((xs[i] + EXT) / HS)]; pos[o++] = xs[i]; pos[o++] = y; pos[o++] = z; if (y < lo) lo = y; if (y > hi) hi = y; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(lattice(w, h, (i0 + j0) & 1)); verts += W * (h + 1);
    const x0 = xs[i0], x1 = xs[i1], z0 = xs[j0], z1 = xs[j1];
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, lo, z0), new THREE.Vector3(x1, hi, z1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (lo + hi) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, hi - lo, z1 - z0) / 2);
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.name = 'terrain';
    if (tier.grid > 1 && MAP > 300 && w % 4 === 0 && h % 4 === 0) m.userData.lod = [g.index, lattice(w, h, (i0 + j0) & 1, 2), lattice(w, h, (i0 + j0) & 1, 4)];
    group.add(m); meshes.push(m); tris += cells * 2;
  }
  const update = (camera) => {
    const p = camera.matrixWorld.elements;
    for (const m of meshes) { const l = m.userData.lod; if (!l) continue; const b = m.geometry.boundingBox, dx = Math.max(b.min.x - p[12], 0, p[12] - b.max.x), dz = Math.max(b.min.z - p[14], 0, p[14] - b.max.z), d = Math.hypot(dx, dz, Math.max(0, p[13] - b.max.y)), ix = l[d > 330 ? 2 : d > 150 ? 1 : 0]; if (m.geometry.index !== ix) m.geometry.setIndex(ix); }
  };
  return { group, meshes, tris, verts, update, dispose() { for (const m of meshes) m.geometry.dispose(); } };
}

// ------------------------------------------------------------------ ground material
// The ground is a splat blend of scanned aerial materials (texture arrays from assets.js: albedo + height, roughness + normal + AO).
// Ten slots get their weights from the baked zone maps and analytic features (parcels, roads, wadis, pads):
//   0 lush  1 dry  2 soil  3 sand  4 gravel  5 rock  6 asphalt  7 packed dirt  8 the biome's second open ground  9 the farm parcel
// Every slot is a scan normalised to mean 1 and multiplied by a target colour from the biome palette: the palette decides the
// colour of the land, the scan supplies everything smaller than a few metres. Scans are tapped twice at offsets picked by a
// low-frequency index (so the repeat never lines up) and all slots are blended by scan height: grass grows out of the cracks,
// stones stand proud of the dust, asphalt breaks up along its edges.
// Cost per pixel on high: ~17 map / noise fetches + 2 per candidate slot + 1 per slot that survives the height blend,
// typically 2 candidates and 1-2 survivors, so ~23 fetches (the same as the procedural version it replaces); low taps once.
const NS = 10;
const META = GROUND_META || { size: 1, layers: [] };
const NL = Math.max(1, META.layers.length);
const KEY = {}; META.layers.forEach((l, i) => { KEY[l.key] = i; });
const lay = (k) => (KEY[k] !== undefined ? KEY[k] : 0);

// slot -> [scan, tile in world units (1 u ~ 1.5 m), saturation kept from the scan, relief]
const SCANS = {
  _: {
    lush: ['grass', 24, 0.8, 1], dry: ['drygrass', 13, 0.5, 1], soil: ['soil', 16, 0.6, 0.9], sand: ['sand', 20, 0.4, 1], gravel: ['gravel', 10, 0.5, 1],
    rock: ['rock', 26, 0.35, 1.3], asphalt: ['asphalt', 18, 0.6, 0.6], track: ['track', 14, 0.5, 0.8], alt: ['stony', 14, 0.5, 1],
    // farm parcels by crop type: green crop, ploughed, stubble, fallow, orchard floor, row crop
    field: [['grass', 9, 0.6, 0.6], ['ploughed', 5, 0.6, 1.2], ['straw', 6, 0.6, 0.8], ['drygrass', 12, 0.5, 1], ['soil', 12, 0.5, 0.9], ['ploughed', 5, 0.6, 1]],
    // second open ground: noise threshold (above ~1.1 = never), slope gain, mountain gain, desert gain
    altP: [0.74, 0.0, 0.0, 0.0],
  },
  steppe: { alt: ['cracked', 7, 0.5, 1], altP: [0.7, 0, 0, 0] },
  green: { rock: ['rock', 26, 0.6, 1.3], alt: ['slabs', 30, 0.7, 1.2], altP: [0.72, 1.6, 0.25, 0] },
  basalt: { rock: ['cliff', 22, 0.1, 1.4], gravel: ['rubble', 9, 0.15, 1.2], alt: ['rubble', 10, 0.15, 1.3], altP: [0.6, 0.8, 0.2, 0] },
  desert: { dry: ['stony', 14, 0.45, 1], rock: ['cliff', 22, 0.4, 1.3], alt: ['cracked', 7, 0.5, 1], altP: [0.62, -1.5, -0.3, 0] },
  redsand: { dry: ['stony', 14, 0.5, 1], rock: ['cliff', 20, 0.45, 1.4], alt: ['rubble', 10, 0.4, 1.2], altP: [0.66, 1.2, 0.3, 0] },
  coast: { alt: ['stony', 14, 0.5, 1], altP: [0.78, 0, 0, 0] },
  mount: { rock: ['cliff', 22, 0.3, 1.4], alt: ['rubble', 10, 0.3, 1.3], altP: [0.66, 1.5, 0.3, 0] },
  isr: { rock: ['cliff', 22, 0.35, 1.3], alt: ['rubble', 10, 0.4, 1.2], altP: [0.8, 1.2, 0.2, 0.42] },
};
const ASPHALT = [0.056, 0.057, 0.062];

const TERRAIN_PARS = /* glsl */`
uniform vec4 wNatP; uniform vec3 wNatA; uniform vec3 wNatB;      // clear colour of open ground: middle light, spread, gain, strength; warm hue, green hue
#define NS ${NS}
#define NL ${NL}
uniform sampler2D wNrmTex;      // RG normal.xz, B cavity AO, A convexity
// Windows (Direct3D 11) allows 16 textures in one fragment shader; more and the program does not link and the ground is not drawn at all. So the
// data maps lie in two array textures and the permutation table in uniforms. test/units.cjs counts them: keep one unit free.
uniform highp sampler2DArray wZoneA;   // 0: sand, vegetation, mountain, farmland;  1: settlement, canopy, flow, slope;  2: regions: R mediterranean, G basalt plateau, B desert, A snow (>0.5) / salt (<0.5);  3: hills: R height over the valley, G terraced, B limestone
uniform highp sampler2DArray wRoadA;   // 0: distance/8, type, wadi, pad;  1: double-angle road direction;  2: R tyre-track distance field, G dark stains, B worn paths, A pale debris
uniform vec4 wHashT[ 64 ];             // permutation table of 256 (same one the CPU parcel code uses)
uniform vec4 wRegionP;          // x = 1 when the map has a region texture
uniform highp sampler2DArray wGA;   // scans: albedo (sRGB) + height
uniform highp sampler2DArray wGN;   // scans: roughness, normal x, AO, normal y
uniform vec4 wSlot[ NS ];       // array layer, 1 / tile, relief, saturation kept from the scan
uniform vec4 wField[ 6 ];       // the same for the six crop types (slot 9)
uniform vec4 wGInv[ NL ];       // per array layer: 1 / mean albedo, 1 / mean luminance
uniform vec3 wPalD[ 6 ];        // arid versions of dry, soil, gravel, rock, rock2, track (maps with a region texture)
uniform vec3 wPalX[ 6 ];        // second ground, asphalt, basalt rock, basalt soil, arid second ground, snow
uniform vec4 wAltP;             // second ground: noise threshold, slope gain, mountain gain, desert gain
uniform vec4 wDetP;             // unused, unused, blend depth, height weight
uniform vec3 wSkyRef;           // sky colour mirrored by wet ground
uniform vec3 wPal[ 8 ];         // lush, dry, soil, sand, gravel, rock, rock2, track
uniform vec3 wCrops[ 6 ];
uniform vec4 wFarmA;            // origin xz, cos, sin
uniform vec4 wFarmB;            // row height, min width, max width, salt
uniform vec4 wTerrP;            // snow line, strata contrast, hills, sea flag
uniform vec4 wTerrQ;            // asphalt marking flag, canopy darkening, detail bump, unused
float wAO, wRgh; vec3 wSpec;
int wTab( int i ) { int k = i & 255; return int( wHashT[ k >> 2 ][ k & 3 ] + 0.5 ); }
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
float wHash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
#define W_TO( i, k ) { float k_ = clamp( k, 0.0, 1.0 ); for ( int j_ = 0; j_ < NS; j_ ++ ) L[ j_ ] *= 1.0 - k_; L[ i ] += k_; }
`;

// runs right after color_fragment: builds albedo + world normal + roughness + AO
const TERRAIN_COLOR = /* glsl */`
	vec2 wxz = vWPos.xz;
	float wOut = wOutside( wxz );
	vec4 tN = texture2D( wNrmTex, W_UVH( wxz ) );
	vec3 wN = vec3( tN.x * 2.0 - 1.0, 0.0, tN.y * 2.0 - 1.0 );
	wN.y = sqrt( max( 1.0 - dot( wN.xz, wN.xz ), 0.02 ) );
	float wSlope = 1.0 - wN.y, wN0y = max( wN.y, 0.2 );
	float wHgt = vWPos.y; vec2 wForm = wN.xz;
	vec4 z1 = texture( wZoneA, vec3( W_UVC( wxz ), 0.0 ) ), z2 = texture( wZoneA, vec3( W_UVC( wxz ), 1.0 ) );
	vec4 rg = texture( wZoneA, vec3( W_UVC( wxz ), 2.0 ) );
	vec4 hl = texture( wZoneA, vec3( W_UVC( wxz ), 3.0 ) );
	vec4 rd = texture( wRoadA, vec3( W_UVR( wxz ), 0.0 ) );
	float wRoadFade = 1.0 - smoothstep( 20.0, 37.0, wOut );
	vec4 mk = texture( wRoadA, vec3( W_UVR( wxz ), 2.0 ) ) * wRoadFade;
	vec4 nZ = texture2D( wNoiseTex, wxz * ( 1.0 / 431.0 ) + 0.23 );
	vec4 nA = texture2D( wNoiseTex, wxz * ( 1.0 / 113.0 ) );
	vec4 nB = texture2D( wNoiseTex, wxz * ( 1.0 / 29.0 ) + 0.37 );
	vec4 nC = texture2D( wNoiseTex, wxz * ( 1.0 / 6.7 ) + 0.11 );
	vec4 nD = texture2D( wNoiseTex, wxz * ( 1.0 / 1.63 ) + 0.71 );
	vec2 gX = dFdx( wxz ), gY = dFdy( wxz );
	float yin = 0.0, yhalo = 0.0, yst = 0.0; vec3 yA = vec3( 0.0 ), yB = vec3( 0.0 );      // base yards: inside, the land around, the two pictures of world-streets.js paintYards
	// W_YARD_READ
	float wPx = max( abs( gX.x ) + abs( gY.x ), abs( gX.y ) + abs( gY.y ) );
	float camD = length( vWPos - cameraPosition );
	float arid = rg.b * wRegionP.x, basK = rg.g * wRegionP.x;
	float L[ NS ]; vec3 C[ NS ]; vec4 SP[ NS ];
	for ( int i = 0; i < NS; i ++ ) { L[ i ] = 0.0; SP[ i ] = wSlot[ i ]; }
	vec2 dn = vec2( 0.0 );
	mat2 R9 = mat2( 1.0, 0.0, 0.0, 1.0 );

	// --- target colours: biome palette, drifting with the region on maps that have one, mottled at two scales
	vec3 cDry = mix( wPal[ 1 ], wPalD[ 0 ], arid ), cSoil = mix( mix( wPal[ 2 ], wPalD[ 1 ], arid ), wPalX[ 3 ], basK );
	vec3 cGrav = mix( mix( wPal[ 4 ], wPalD[ 2 ], arid ), wPalX[ 2 ] * 1.7, basK ), cTrack = mix( mix( wPal[ 7 ], wPalD[ 5 ], arid ), wPalX[ 3 ] * 1.5, basK * 0.7 );
	float strata = sin( wHgt * 5.3 + nB.r * 5.0 + nA.g * 7.0 ) * 0.5 + 0.5;
	strata = mix( nC.r, strata, wTerrP.y );
	vec3 cRock = mix( mix( wPal[ 5 ], wPalD[ 3 ], arid ), mix( wPal[ 6 ], wPalD[ 4 ], arid ), smoothstep( 0.25, 0.75, strata * 0.75 + nB.a * 0.35 ) );
	cRock = mix( cRock, wPalX[ 2 ] * ( 0.8 + 0.5 * nB.a ), basK );
	C[ 0 ] = wPal[ 0 ] * ( 0.92 + 0.16 * nB.r );
	C[ 1 ] = cDry * ( 0.93 + 0.14 * nB.b );
	C[ 2 ] = cSoil * ( 0.93 + 0.14 * nC.b );
	C[ 3 ] = wPal[ 3 ] * ( 0.93 + 0.14 * nB.r );
	C[ 4 ] = cGrav * ( 0.93 + 0.14 * nC.g );
	C[ 5 ] = cRock * ( 0.86 + 0.28 * nC.a );
	C[ 6 ] = wPalX[ 1 ];
	C[ 7 ] = cTrack * ( 0.9 + 0.2 * nC.r );
	C[ 8 ] = mix( mix( wPalX[ 0 ], wPalX[ 4 ], arid ), wPalX[ 2 ] * 1.4, basK ) * ( 0.86 + 0.28 * nB.g );
	C[ 9 ] = cSoil;

	// --- natural ground: lush / dry cover with bare soil showing through, and the biome's second open ground
	float veg = clamp( z1.g + ( nA.r - 0.5 ) * 0.7 + ( nB.g - 0.5 ) * 0.14, 0.0, 1.0 );      // (large quiet patches: units and buildings are the busy things)
	float lushK = smoothstep( 0.14, 0.95, veg + ( nC.r - 0.5 ) * 0.12 );
	L[ 0 ] = lushK; L[ 1 ] = 1.0 - lushK;
	float bare = smoothstep( 0.5, 0.78, nB.a * 0.25 + nA.g * 0.95 + ( nC.g - 0.5 ) * 0.1 - veg * 0.4 ) * 0.5;
	W_TO( 2, bare )
	float altK = smoothstep( wAltP.x, wAltP.x + 0.2, nA.b * 0.8 + nB.r * 0.2 + ( nC.a - 0.5 ) * 0.08 + wSlope * wAltP.y + z1.b * wAltP.z + arid * wAltP.w - veg * 0.35 );
	W_TO( 8, altK )
	// --- sand sheets and dunes
	float sandK = smoothstep( 0.22, 0.62, z1.r + ( nB.g - 0.5 ) * 0.25 );
	W_TO( 3, sandK )

	// --- farmland parcels (analytic, mirrors the CPU layout so orchards sit in their fields)
	float farmK = 0.0;
	if ( z1.a > 0.004 ) {
		vec2 ctr; vec4 pc = wParcel( wxz, ctr );
		float cfm = textureLod( wZoneA, vec3( W_UVC( ctr ), 0.0 ), 0.0 ).a;
		if ( cfm > 0.5 ) {
			int id = int( pc.x ); float fid = pc.x;
			int ty = id < 62 ? 0 : id < 112 ? 1 : id < 152 ? 2 : id < 190 ? 3 : id < 226 ? 4 : 5;
			bool alongX = ( id & 1 ) == 0;
			float along = alongX ? pc.z : pc.w;
			vec2 ax = alongX ? wFarmA.zw : vec2( - wFarmA.w, wFarmA.z );
			R9 = mat2( ax.x, - ax.y, ax.y, ax.x );
			SP[ 9 ] = wField[ ty ];
			float tintK = 0.86 + 0.28 * fract( fid * 0.61803 );
			vec3 cc = wCrops[ ty ] * tintK;
			float per = ty == 1 ? 1.15 : ty == 5 ? 1.7 : ty == 0 ? 0.8 : 1.0;
			float fadeF = clamp( 1.0 - wPx * 3.0 / per, 0.0, 1.0 );
			float ph = along * 6.2832 / per + nC.r * 1.5;
			float st = sin( ph ) * fadeF;
			float furrow = 0.1;
			if ( ty == 0 ) { cc *= 1.0 + 0.08 * st + 0.2 * ( nC.g - 0.5 ); furrow = 0.1; }
			else if ( ty == 1 ) { cc *= 1.0 + 0.14 * st + 0.16 * ( nB.r - 0.5 ); furrow = 0.18; }
			else if ( ty == 2 ) { cc *= 1.0 + 0.06 * st + 0.22 * ( nC.b - 0.5 ); furrow = 0.08; }
			else if ( ty == 3 ) { cc = mix( cDry * 0.9, cSoil, 0.35 + 0.3 * nC.r ) * tintK; furrow = 0.0; }
			else if ( ty == 4 ) { cc = mix( cc, cDry, 0.5 * nB.a ) * ( 0.9 + 0.25 * nC.g ); furrow = 0.0; }
			else {                                                             // crop rows on bare soil
				float rowK = mix( 0.6, smoothstep( - 0.2, 0.4, st ), 0.4 );
				cc = mix( cSoil * 0.92 * tintK, wCrops[ 5 ] * tintK, rowK ); furrow = 0.15;
			}
			cc = mix( cc, cSoil * tintK, 0.3 );                                    // fields are quiet areas: rows show from near, the colour stays close to the land
			farmK = smoothstep( 0.0, 0.25, z1.a ) * ( 1.0 - smoothstep( 0.1, 0.2, wSlope ) ) * ( 1.0 - sandK );
			C[ 9 ] = cc;
			W_TO( 9, farmK )
			dn -= ax * ( cos( ph ) * furrow * fadeF * farmK );
			float e = pc.y + ( nC.a - 0.5 ) * 0.5;
			float lane = ( 1.0 - smoothstep( 0.35, 0.95, e ) ) * farmK;                // dirt lanes between fields
			W_TO( 7, lane )
			dn *= 1.0 - lane;
		}
	}

	// W_YARD_LAND
	// --- settlements: trodden earth around buildings; worn paths and pale debris from the mark map
	float padK = max( rd.a * wRoadFade, 0.0 ) * ( 1.0 - yin ); mk.ba *= 1.0 - yin;
	float trod = smoothstep( 0.2, 1.1, padK * 0.8 + z2.r * 0.6 + ( nB.b - 0.5 ) * 0.6 + ( nC.g - 0.5 ) * 0.25 ) * 0.56 * ( 1.0 - farmK * 0.5 ) * ( 1.0 - 0.85 * max( hl.b, wRegionP.x ) * ( 1.0 - smoothstep( 0.1, 0.4, z2.r ) ) );
	trod = max( trod, mk.b * ( 0.55 + 0.45 * nC.b ) );
	C[ 7 ] = mix( C[ 7 ], mix( mix( cTrack, cGrav, nC.g * 0.6 ), mix( cDry, cSoil, 0.4 ), 0.6 ) * ( 0.9 + 0.2 * nB.r ), trod );      // worn ground is the land itself, trodden: a soft patch, no disc
	W_TO( 7, trod )
	float debris = mk.a * ( 0.84 + 0.16 * nC.a );
	C[ 4 ] = mix( C[ 4 ], vec3( 0.40, 0.39, 0.37 ) * ( 0.92 + 0.16 * nB.r ), debris );
	W_TO( 4, smoothstep( 0.08, 0.6, debris ) )

	// --- wadis: pale gravel beds
	float wadi = smoothstep( 0.12, 0.7, rd.b * wRoadFade ) * 0.85;
	C[ 4 ] = mix( C[ 4 ], mix( mix( wPal[ 3 ], cSoil, 0.45 ), cGrav, 0.35 + 0.4 * nC.g ) * ( 0.68 + 0.16 * nC.r ), wadi );   // kept darker than sand, or it looks like snow by night
	W_TO( 4, wadi )

	// --- rock on slopes with strata, scree below it
	float rockK = smoothstep( 0.12, 0.25, wSlope + ( nC.b - 0.5 ) * 0.09 + z1.b * 0.035 - 0.05 * tN.a + 0.025 );
	float scree = smoothstep( 0.05, 0.13, wSlope + ( nC.a - 0.5 ) * 0.05 ) * ( 0.35 + 0.65 * z1.b ) * ( 1.0 - farmK ) * 0.75;
	W_TO( 4, scree )
	W_TO( 5, rockK )

	// --- tyre tracks across open ground (distance field in the mark map)
	float tdist = ( 1.0 - mk.r ) * 2.5 + ( nC.g - 0.5 ) * 0.16;
	float rutT = ( 1.0 - smoothstep( 0.1, 0.3, abs( tdist - 0.72 ) ) ) * step( 0.004, mk.r ) * ( 0.55 + 0.45 * nB.g ) * ( 1.0 - rockK );
	W_TO( 7, rutT * 0.38 )

	// --- roads: worn dirt tracks; asphalt with crumbling shoulders, repairs, lane wear and paint
	float rawD = rd.r * 8.0;
	float rdist = rawD + ( nC.g - 0.5 ) * 0.5 + ( nD.a - 0.5 ) * 0.16;
	float rtype = rd.g * wRoadFade;
	float paintK = 0.0, rutK = rutT, sealK = 0.0; vec3 paintC = vec3( 0.55 );
	if ( rtype > 0.2 ) {
		bool asph = rtype > 0.75;
		float hw = asph ? 2.25 : 1.5;
		if ( asph ) rdist = rawD + ( nC.g - 0.5 ) * 0.14;      // a clean edge on asphalt, a ragged one on tracks
		float onRoad = ( 1.0 - smoothstep( hw - ( asph ? 0.08 : 0.22 ), hw + ( asph ? 0.1 : 0.2 ), rdist ) ) * ( 1.0 - yin );
		float verge = ( 1.0 - smoothstep( hw, hw + 1.6, rdist ) ) * ( 1.0 - onRoad ) * 0.8 * ( 1.0 - yin );
		C[ 4 ] = mix( C[ 4 ], mix( cGrav, cTrack, 0.5 ) * ( 0.9 + 0.2 * nC.r ), verge );
		W_TO( 4, verge )
		if ( asph ) {
			vec2 d2 = texture( wRoadA, vec3( W_UVR( wxz ), 1.0 ) ).rg * 2.0 - 1.0;
			float ang = 0.5 * atan( d2.y, d2.x );
			vec2 rdir = vec2( cos( ang ), sin( ang ) );
			float al = dot( wxz, rdir ), ac = dot( wxz, vec2( - rdir.y, rdir.x ) );
			// repairs: rectangles of younger, darker mix laid along the road, and long trench seams
			vec2 pq = vec2( al / 7.0, ac / 2.4 ), pcell = floor( pq ), pf = pq - pcell;
			float pr = wHash2( pcell ), plen = 0.25 + 0.6 * fract( pr * 7.31 );
			float patchK = step( 0.84, pr ) * step( 0.05, pf.x ) * step( pf.x, plen ) * step( 0.07, pf.y ) * step( pf.y, 0.93 );
			float seam = step( 0.9, wHash2( floor( vec2( al / 31.0, 3.0 ) ) ) ) * ( 1.0 - smoothstep( 0.1, 0.16, abs( fract( ac / 2.4 ) - 0.35 ) * 2.4 ) );
			sealK = max( patchK, seam * 0.8 );
			vec3 rc = C[ 6 ] * ( 0.86 + 0.3 * ( nB.r * 0.6 + nC.b * 0.4 ) );
			rc = mix( rc, C[ 6 ] * 0.55, sealK );
			float lane = abs( rdist );
			rc *= 1.0 - 0.1 * ( 1.0 - smoothstep( 0.12, 0.42, abs( lane - 0.62 ) ) ) - 0.1 * ( 1.0 - smoothstep( 0.12, 0.42, abs( lane - 1.6 ) ) );   // wheel paths
			rc *= 1.0 - 0.14 * smoothstep( 0.55, 0.9, nB.g ) * ( 1.0 - smoothstep( 0.2, 0.5, abs( lane - 1.1 ) ) );                                   // oil drip in the lane centre
			float dusty = smoothstep( 0.8, 1.0, rdist / hw ) * ( 0.1 + 0.4 * nC.b );                                                                 // dust blown in from the verge
			C[ 6 ] = mix( rc, cTrack * 0.82, dusty );
			W_TO( 6, onRoad )
			// paint: white dashes on the centre line, yellow lines along the shoulders. The baked distance field is rounded where
			// the centre line runs between texels, so the offset from it is rebuilt from two taps either side of the road axis.
			float aa = wPx * 0.75 + 0.012, sOff = rawD;
			if ( rawD < 0.9 ) {
				vec2 pn = vec2( - rdir.y, rdir.x ) * 0.75;
				sOff = abs( textureLod( wRoadA, vec3( W_UVR( wxz + pn ), 0.0 ), 0.0 ).r - textureLod( wRoadA, vec3( W_UVR( wxz - pn ), 0.0 ), 0.0 ).r ) * 4.0;
			}
			float wearP = smoothstep( 0.16, 0.5, nD.b * 0.7 + nC.a * 0.5 - 0.1 ) * smoothstep( 0.55, 0.9, length( d2 ) );
			float dash = 1.0 - smoothstep( 0.2 - aa / 4.8, 0.2 + aa / 4.8, abs( fract( al / 4.8 ) - 0.5 ) );
			float cLine = ( 1.0 - smoothstep( 0.075 - aa, 0.075 + aa, sOff ) ) * dash;
			float eLine = 1.0 - smoothstep( 0.075 - aa, 0.075 + aa, abs( rawD - ( hw - 0.3 ) ) );
			paintC = mix( vec3( 0.58, 0.58, 0.55 ), vec3( 0.52, 0.35, 0.04 ), step( cLine, eLine ) );
			paintK = max( cLine * wearP, eLine * ( 0.45 + 0.55 * wearP ) ) * ( 1.0 - 0.75 * sealK ) * wTerrQ.x * onRoad * ( 1.0 - dusty );
		} else {
			float rut = 1.0 - smoothstep( 0.14, 0.4, abs( abs( rdist ) - 0.72 ) );
			C[ 7 ] = mix( C[ 7 ], cTrack * ( 0.92 + 0.2 * nC.r ), onRoad );
			W_TO( 7, onRoad )
			float strip = ( 1.0 - smoothstep( 0.0, 0.3, abs( rdist ) ) ) * 0.5 * veg * onRoad;            // grass strip in the middle
			W_TO( 0, strip )
			rutK = max( rutK, rut * onRoad );
		}
	}

	// W_YARD_MIX

	// --- shoreline: beach sand
	float wetS = 0.0, beachK = 0.0;
	if ( wTerrP.w > 0.5 ) {
		float beach = ( 1.0 - smoothstep( 0.45, 1.25, wHgt + ( nB.r - 0.5 ) * 0.5 ) ) * ( 1.0 - L[ 5 ] );
		C[ 3 ] = mix( C[ 3 ], wPal[ 3 ] * ( 1.0 + 0.12 * nC.r ), beach );
		W_TO( 3, beach )
		beachK = max( beach, L[ 3 ] * ( 1.0 - smoothstep( 1.9, 2.7, wHgt ) ) );
		float swash = 0.07 * sin( wTimeV.x * 0.98 + wxz.y * 0.13 + nB.g * 6.0 );
		wetS = 1.0 - smoothstep( 0.05, 0.42, wHgt + swash );
	}

	// --- sample the candidate slots: two taps of each scan at offsets picked by a low-frequency index, mixed by height ...
	float P[ NS ]; vec4 SA[ NS ]; vec2 SO[ NS ];
	float pMax = 0.0, kBase = ( nA.g * 0.8 + nB.b * 0.2 ) * 6.0;
	for ( int i = 0; i < NS; i ++ ) {
		P[ i ] = 0.0;
		if ( L[ i ] > 0.02 ) {
			float sc = SP[ i ].y, ly = SP[ i ].x;
			vec2 uv = ( i == 9 ? R9 * wxz : wxz ) * sc, gx = ( i == 9 ? R9 * gX : gX ) * sc, gy = ( i == 9 ? R9 * gY : gY ) * sc;
#ifdef W_LOW
			vec4 s = textureGrad( wGA, vec3( uv, ly ), gx, gy );
			SO[ i ] = vec2( 0.0 );
#else
			float k = kBase + ly * 1.618, ki = floor( k ), kf = k - ki;
			vec2 o1 = fract( vec2( 0.7548777, 0.5698403 ) * ki ), o2 = fract( vec2( 0.7548777, 0.5698403 ) * ( ki + 1.0 ) );
			vec4 s1 = textureGrad( wGA, vec3( uv + o1, ly ), gx, gy ), s2 = textureGrad( wGA, vec3( uv + o2, ly ), gx, gy );
			float w = smoothstep( 0.3, 0.7, kf + ( s2.a - s1.a ) * 0.4 );
			vec4 s = mix( s1, s2, w );
			SO[ i ] = w > 0.5 ? o2 : o1;
#endif
			SA[ i ] = s; P[ i ] = L[ i ] + s.a * wDetP.w; pMax = max( pMax, P[ i ] );
		}
	}
	// --- ... and blend the ones that survive the height test (their normals come from the dominant tap)
	pMax -= wDetP.z;
	vec3 col = vec3( 0.0 ); float wSum = 0.0, dAO = 0.0, rgh = 0.0, kAsph = 0.0, kRock = 0.0; vec2 dnT = vec2( 0.0 );
	for ( int i = 0; i < NS; i ++ ) {
		float b = P[ i ] - pMax;
		if ( b > 0.0 ) {
			float sc = SP[ i ].y, ly = SP[ i ].x;
			vec4 inv = wGInv[ int( ly + 0.5 ) ];
			vec3 a = SA[ i ].rgb;
			vec3 d = mix( vec3( dot( a, vec3( 0.2126, 0.7152, 0.0722 ) ) * inv.a ), a * inv.rgb, SP[ i ].w );
			col += C[ i ] * d * b; wSum += b;
			if ( i == 6 ) kAsph = b;
			if ( i == 5 ) kRock = b;
			vec2 uv = ( i == 9 ? R9 * wxz : wxz ) * sc, gx = ( i == 9 ? R9 * gX : gX ) * sc, gy = ( i == 9 ? R9 * gY : gY ) * sc;
			vec4 n = textureGrad( wGN, vec3( uv + SO[ i ], ly ), gx, gy );
			vec2 t = ( n.ga * 2.0 - 1.0 ) * SP[ i ].z;
			if ( i == 9 ) t = t * R9;
			dnT += t * b; dAO += n.b * b; rgh += n.r * b;
		}
	}
	wSum = max( wSum, 1e-4 );
	col /= wSum; dnT /= wSum; dAO /= wSum; rgh /= wSum; kAsph /= wSum; kRock /= wSum;
	// grain finer than the scans, only when the camera is close
	float nearK = 1.0 - smoothstep( 28.0, 70.0, camD );
	dnT += ( nD.xy - 0.5 ) * ( 0.22 * nearK * ( 1.0 - 0.7 * kAsph ) );
	col *= 1.0 + ( nD.b - 0.5 ) * 0.12 * nearK;

	// --- overlays that sit on top of the blended ground
	col *= mix( vec3( 0.95, 0.975, 1.03 ), vec3( 1.06, 1.02, 0.93 ), nZ.r ) * ( 0.9 + 0.2 * nZ.g );          // colour drift at the scale of the map
	col = mix( col, paintC * ( 0.8 + 0.3 * nC.b ), paintK );                                                   // road paint
	rgh = mix( rgh, 0.55, max( paintK, sealK * kAsph ) );
	float wet = wTimeV.y;
	col *= mix( 1.0 + 0.16 * rutK, 1.0 - 0.2 * rutK, wet );                                                    // ruts: pale compacted dust, dark when damp
	col *= 1.0 - mk.g * ( 0.45 + 0.25 * nC.r );                                                                // stains, scorch, spilt oil
	float saltK = max( 0.5 - rg.a, 0.0 ) * 2.0 * wRegionP.x;
	col = mix( col, vec3( 0.47, 0.41, 0.32 ) * ( 0.75 + 0.5 * nC.g ), smoothstep( 0.25, 0.75, saltK + ( nB.r - 0.5 ) * 0.5 ) * 0.85 );
	float snowK = smoothstep( wTerrP.x, wTerrP.x + 2.2, wHgt + ( nB.r - 0.5 ) * 2.5 ) * ( 1.0 - smoothstep( 0.1, 0.3, wSlope ) ) * 0.92;
	snowK = max( snowK, smoothstep( 0.35, 0.8, max( rg.a - 0.5, 0.0 ) * 2.0 * wRegionP.x + ( nB.r - 0.5 ) * 0.7 ) * ( 1.0 - smoothstep( 0.22, 0.5, wSlope ) ) * ( 1.0 - 0.75 * smoothstep( 0.2, 0.8, rtype ) * ( 1.0 - smoothstep( 1.4, 2.6, rdist ) ) ) * 0.92 );      // the summit named by the region map
	if ( snowK > 0.004 ) {
		vec4 sn = textureGrad( wGA, vec3( wxz * ( 1.0 / 30.0 ), ${lay('snow')}.0 ), gX * ( 1.0 / 30.0 ), gY * ( 1.0 / 30.0 ) );
		snowK *= smoothstep( 0.0, 0.5, snowK + sn.a * 0.6 - 0.1 );
		col = mix( col, wPalX[ 5 ] * clamp( dot( sn.rgb, vec3( 0.3333 ) ) * wGInv[ ${lay('snow')} ].a * 0.5 + 0.5, 0.0, 1.25 ), snowK );
		dnT *= 1.0 - 0.6 * snowK; rgh = mix( rgh, 0.6, snowK );
	}
	col *= 1.0 - wTerrQ.y * smoothstep( 0.1, 0.9, z2.g ) * ( 0.75 + 0.5 * nC.r );                               // under the trees
	col *= 1.0 + wTerrQ.w * ( 1.0 - 0.8 * max( max( yin, yst ), yhalo * 0.6 ) ) * ( 1.0 - smoothstep( 0.04, 0.34, dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );        // dark open country is lifted by day, pale ground keeps its place
	col *= mix( 1.0, 0.55, wetS );
	col = mix( col, col * vec3( 0.55, 0.8, 0.85 ), smoothstep( 0.0, - 1.5, wHgt ) );                             // sea floor

	// --- rain: dark wet ground, mirror puddles in the hollows with ripple rings
	wSpec = vec3( 0.04, 0.0, wetS * 0.12 );
	rgh = mix( rgh, 0.3, wetS * 0.8 );
	if ( wet > 0.01 ) {
		float pud = wet * smoothstep( 0.6, 0.67, nB.g * 0.55 + nA.b * 0.4 + ( 0.5 - tN.a ) * 1.6 + rutK * 0.22 ) * ( 1.0 - smoothstep( 0.02, 0.07, wSlope ) ) * ( 1.0 - kRock );
		col *= mix( 1.0, mix( 0.62, 0.78, kAsph ), wet * ( 1.0 - kRock * 0.4 ) );
		col = mix( col, col * vec3( 0.4, 0.43, 0.45 ), pud );
		dnT *= 1.0 - pud; dn *= 1.0 - pud;
		vec2 rp = wxz * 2.3, ri = floor( rp ), rf = fract( rp ) - 0.5;
		float rh = wHash2( ri ), rt = fract( wTimeV.x * 0.9 + rh ), rr = length( rf );
		float ring = sin( ( rr - rt * 0.5 ) * 60.0 ) * smoothstep( 0.06, 0.0, abs( rr - rt * 0.5 ) ) * ( 1.0 - rt ) * clamp( 1.0 - wPx * 8.0, 0.0, 1.0 );
		dn += rf * ( ring * 0.9 * pud / max( rr, 0.05 ) );
		rgh = mix( mix( rgh, 0.42 - 0.14 * kAsph, wet * 0.8 ), 0.08, pud );
		wSpec.z += pud * 0.75 + wet * ( 0.06 + 0.1 * kAsph );
	}

	// clear colour: open ground keeps one full, warm (or living green) hue in a middle light, so that everything on it stands out. Roads, paint, snow and wet beach stay as they are
	{
		float nL = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ), nK = ( 1.0 - max( kAsph, max( paintK, snowK ) ) ) * ( 1.0 - wetS ) * ( 1.0 - 0.6 * wTimeV.y );
		float nG = smoothstep( - 0.14, 0.5, ( col.g - col.r ) / max( nL, 0.01 ) );      // how much of it is living green
		// hill country: pale limestone and grey-green scrub instead of the warm earth of the plain; crests lighter, valley floors deeper, slopes turned
		// to the sun lighter than those turned away (as on a relief map: from high above the shape shows only by this); terrace walls follow the height lines
		float hs = hl.b * ( 1.0 - farmK ) * ( 1.0 - 0.7 * sandK ), hOpen = nK * ( 1.0 - farmK ) * smoothstep( 0.02, 0.12, hl.r + hl.b * 0.3 );
		float hF = 1.0 + hOpen * ( clamp( dot( wForm, normalize( wSunDir.xz + 1e-4 ) ), - 0.6, 0.6 ) - 0.12 * smoothstep( 0.3, 0.9, hl.r ) );
		float tS = length( wForm ) / wN0y, tV = ( wHgt + 0.2 * ( nB.r - 0.5 ) ) / 1.25, tA = clamp( tS * wPx / 1.25, 0.0, 1.0 ), tG = smoothstep( 0.62, 0.9, hl.g );      // the same steps as the terraces of world-terrain.js; tG: a slope kept as a grove
		float tK = min( hl.g * 1.7, 1.0 ) * hOpen * smoothstep( 0.16, 0.3, tS ) * ( 1.0 - smoothstep( 0.9, 1.3, tS ) ) * ( 1.0 - smoothstep( 0.2, 0.42, tA ) ) * max( tG, 0.75 * smoothstep( 0.42, 0.66, nA.b * 0.6 + nB.g * 0.4 ) ) * ( 1.0 - 0.8 * arid );
		float tF = fract( tV ), tW = smoothstep( 0.05, 0.14 + tA, tF ) * ( 1.0 - smoothstep( 0.34, 0.46 + tA, tF ) );
		hF *= 1.0 + tK * ( 0.34 * smoothstep( 0.45, 0.58, tF ) * ( 1.0 - smoothstep( 0.72, 0.9, tF ) ) * smoothstep( 0.35, 0.65, nC.r * 0.6 + nB.b * 0.4 ) - 0.32 * tW );      // the wall in its shade, a pale band of stone above it
		hF *= 1.0 + nK * ( 1.0 - 0.5 * farmK ) * 0.7 * ( hl.a - 0.502 );      // the lit and the shaded side of a whole ridge
		hF *= 1.0 - 0.3 * nK * smoothstep( 0.03, 0.2, 0.5 - tN.a ) * smoothstep( 0.02, 0.3, hl.r + hl.b ) * ( 1.0 - padK );      // the foot of a steep slope lies dark
		// never white on the sunny side, never black on the other: the light itself does the rest; bare stone only as broken outcrops
		hF = mix( hF, clamp( hF, 0.74, 1.04 ), 0.9 ) * ( 1.0 - 0.14 * hs * nK );
		hF *= 1.0 + 0.3 * hs * nK * smoothstep( 0.62, 0.74, nC.a * 0.55 + nB.b * 0.45 ) * smoothstep( 0.2, 0.4, tS );
		nG = max( nG, hs * ( 1.0 - smoothstep( 0.3, 0.6, arid ) ) * ( 1.0 - kRock * 0.5 ) * clamp( 0.42 + 0.5 * ( nB.g - 0.5 ) - 0.9 * dot( wForm, normalize( wSunDir.xz + 1e-4 ) ), 0.12, 0.85 ) );      // scrub on the shaded slopes
		vec3 nT = mix( mix( wNatA, mix( vec3( 0.31, 0.262, 0.155 ), vec3( 0.37, 0.29, 0.165 ), arid ), hs * 0.95 ), mix( wNatB, vec3( 0.14, 0.155, 0.068 ), hs * 0.8 ), nG ); float nM = wNatP.x * pow( max( nL, 0.004 ) / wNatP.x, wNatP.y ) * wNatP.z * hF;
		col = mix( col, mix( vec3( 1.0 ), nT / dot( nT, vec3( 0.2126, 0.7152, 0.0722 ) ), wNatP.w ) * mix( vec3( 1.0 ), col / max( nL, 0.004 ), 0.45 ) * nM, nK );
	}

	diffuseColor.rgb = col;
	wAO = tN.b * mix( 1.0, dAO, 0.85 );
	wRgh = clamp( rgh, 0.06, 1.0 );
	vec2 dAll = dn + dnT * wTerrQ.z;
	wN = normalize( vec3( wN.x + dAll.x, wN.y, wN.z + dAll.y ) );
`;

const TERRAIN_NORMAL = /* glsl */`
	float faceDirection = 1.0;
	vec3 normal = normalize( mat3( viewMatrix ) * wN );
	vec3 nonPerturbedNormal = normal;
`;

const TERRAIN_AFTER = /* glsl */`
	reflectedLight.indirectDiffuse *= wAO; reflectedLight.directDiffuse *= 0.55 + 0.45 * wAO;
	reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * wLamps( vWPos.xz );
	float wNV = max( dot( normal, geometryViewDir ), 0.0 );
#if NUM_DIR_LIGHTS > 0
	{
		// one GGX lobe for the sun: a broad sheen on dry ground, a hard glint on wet roads and puddles
		vec3 wHv = normalize( directLight.direction + geometryViewDir );
		float a2 = wRgh * wRgh; a2 *= a2;
		float nh = max( dot( normal, wHv ), 0.0 ), dd = nh * nh * ( a2 - 1.0 ) + 1.0;
		float nl = max( dot( normal, directLight.direction ), 0.0 );
		reflectedLight.directDiffuse += directLight.color * ( wSpec.x * a2 / ( PI * dd * dd ) * nl * 0.25 / max( 0.25, nl * 0.5 + wNV * 0.5 ) );
	}
#endif
	reflectedLight.indirectDiffuse += wSkyRef * ( wSpec.z * 0.48 * ( 0.04 + 0.96 * pow( 1.0 - wNV, 5.0 ) ) );   // sky radiance = irradiance / pi, x1.5 so standing water still reads from above
`;

// flat stand-ins when the scans are not loaded: every layer is its mean colour, mid height, flat normal
let FLAT = null;
function flatLayers() {
  if (FLAT) return FLAT;
  const A = new Uint8Array(NL * 4), N = new Uint8Array(NL * 4), enc = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
  for (let i = 0; i < NL; i++) {
    const l = META.layers[i] || { mean: [0.2, 0.2, 0.2], rough: 0.85 };
    A[i * 4] = enc(l.mean[0]); A[i * 4 + 1] = enc(l.mean[1]); A[i * 4 + 2] = enc(l.mean[2]); A[i * 4 + 3] = 128;
    N[i * 4] = Math.round(l.rough * 255); N[i * 4 + 1] = 128; N[i * 4 + 2] = 255; N[i * 4 + 3] = 128;
  }
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, 1, 1, NL); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  FLAT = { texA: mk(A, true), texN: mk(N, false) };
  return FLAT;
}
export function groundTextures() {
  const a = getAssets();
  return a && a.ground && a.ground.layers === NL ? a.ground : flatLayers();
}

/** How light open ground is, everywhere: the one number that decides whether units stand out of it. They are painted lighter than this ground (PUNCH, LIFT
 *  in models-ext-draw.js); raise it and they sink into it: 1.6 was the same lightness as a tank */
export const GROUND_LIGHT = 1.13;
export const NAT = { p: new THREE.Vector4(0.1, 0.55, GROUND_LIGHT, 0.85), a: new THREE.Color(0.40, 0.24, 0.085), b: new THREE.Color(0.115, 0.16, 0.045) };
function groundUniforms(env) {
  const look = (env && env.look) || {}, set = Object.assign({}, SCANS._, SCANS[env && env.biome] || {});
  const v4 = (s) => new THREE.Vector4(lay(s[0]), 1 / s[1], s[3], s[2]);
  const c3 = (a) => new THREE.Color(a[0], a[1], a[2]);
  const pick = (k, d) => c3(look[k] || d);
  const arid = look.arid || {};
  const g = groundTextures();
  return {
    wGA: { value: g.texA }, wGN: { value: g.texN },
    wSlot: { value: ['lush', 'dry', 'soil', 'sand', 'gravel', 'rock', 'asphalt', 'track', 'alt'].map((k) => v4(set[k])).concat([v4(set.field[0])]) },
    wField: { value: set.field.map(v4) },
    wGInv: { value: Array.from({ length: NL }, (_, i) => { const m = (META.layers[i] || { mean: [0.2, 0.2, 0.2] }).mean; return new THREE.Vector4(1 / m[0], 1 / m[1], 1 / m[2], 1 / (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2])); }) },
    wPalD: { value: ['dry', 'soil', 'gravel', 'rock', 'rock2', 'track'].map((k) => c3(arid[k] || look[k] || [0.3, 0.3, 0.3])) },
    wPalX: { value: [pick('alt', look.gravel || [0.3, 0.3, 0.3]), pick('asphalt', ASPHALT), pick('basalt', [0.07, 0.066, 0.064]), pick('basaltSoil', [0.115, 0.085, 0.062]), c3(arid.alt || look.alt || look.gravel || [0.3, 0.3, 0.3]), pick('snowCol', [0.8, 0.84, 0.9])] },
    wAltP: { value: new THREE.Vector4().fromArray(set.altP) },
    wNatP: { value: NAT.p }, wNatA: { value: NAT.a }, wNatB: { value: NAT.b },
  };
}

/** What is drawn when a graphics driver refuses the full ground: plain dark land with its roads. Never leave the land out: the bright sky shows through like snow. */
export function plainGround(U, TU) {
  return patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), U, { key: 'plainland', uniforms: { wZoneA: TU.wZoneA, wRoadA: TU.wRoadA }, fragPars: 'uniform highp sampler2DArray wZoneA;\nuniform highp sampler2DArray wRoadA;\n',
    fragSun: 'float wSunK = wCloud( vWPos );', fragColor: `{ vec2 p = vWPos.xz; vec4 z = texture( wZoneA, vec3( W_UVC( p ), 0.0 ) ), r = texture( wRoadA, vec3( W_UVR( p ), 0.0 ) ); float a = texture2D( wNoiseTex, p / 113.0 ).r, b = texture2D( wNoiseTex, p / 29.0 ).g, c = texture2D( wNoiseTex, p / 6.7 ).b;
		vec3 g = mix( vec3( 0.075, 0.062, 0.036 ), vec3( 0.040, 0.050, 0.022 ), clamp( z.g * 1.2 + a - 0.5, 0.0, 1.0 ) ) * ( 0.6 + 0.4 * a + 0.3 * b + 0.2 * c ); float hw = r.g > 0.75 ? 2.25 : 1.5;
		float k = r.g > 0.2 ? 1.0 - smoothstep( hw - 0.1, hw + 0.15, r.r * 8.0 ) : 0.0; diffuseColor.rgb = mix( g, r.g > 0.75 ? vec3( 0.034, 0.035, 0.038 ) : vec3( 0.10, 0.085, 0.055 ), max( k, step( 0.5, r.a ) * 0.8 ) ); }` });
}

export function createTerrainMaterial(U, TU, detail, env) {
  env = env || lastEnv();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const low = !detail;
  if (low) mat.defines = { W_LOW: 1 };
  const GU = groundUniforms(env);
  if (!TU.wRegionP) GU.wRegionP = { value: new THREE.Vector4(0, 0, 0, 0) };
  patchMaterial(mat, U, {
    key: 'terrain' + (low ? 'L' : ''), uniforms: Object.assign({}, TU, GU),
    fragPars: TERRAIN_PARS, fragColor: TERRAIN_COLOR, fragNormal: TERRAIN_NORMAL,
    fragSun: 'float wSunK = wSunGround( vWPos.xz ) * wCloud( vWPos );',
    fragAfterLights: TERRAIN_AFTER,
  });
  mat.userData.ground = GU;
  attachLampField(U, env ? env.lights : 0, mat, low);            // base and vehicle lights go into the pool texture of this world (world-glsl.js)
  return mat;
}

// ------------------------------------------------------------------ sea
// (the sea takes the sun's shadow map through three's own chunks: ships, piers and shore trees shade the water they stand in)
export { createWater } from './world-sea.js';
