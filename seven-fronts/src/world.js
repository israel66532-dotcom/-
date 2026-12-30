// Seven Fronts — world: terrain, water, sky, weather, light, fog of war, post-processing.
// createWorld(renderer, mission, quality) -> the object described in CONTRACT.md. Everything is procedural and seeded.
import * as THREE from 'three';
import * as MODELS from './models.js';
import { generateTerrain, rebakePart, CELL, EXT } from './world-terrain.js';
import { envFor } from './world-env.js';
import { createDay, HOUR0 } from './world-day.js';
import { tintBytes } from './world-geo.js';
import SAT from '../assets/map/sat.webp';
import { makeNoiseTexture, patchMaterial, lampField } from './world-glsl.js';
import { buildTerrainMeshes, createTerrainMaterial, createWater } from './world-ground.js';
import { createUnitMaterials } from './world-unit.js';
import { createDecor } from './world-decor.js';
import { paintStreets, paintYards, yardPlan, yardTiles } from './world-streets.js';
import { BLDS } from './data.js';
import { GROUND_META } from './assets-meta.js';
const GROUND_CONC = Math.max(0, ((GROUND_META && GROUND_META.layers) || []).findIndex((l) => l.key === 'concrete')), GROUND_STRAW = Math.max(0, ((GROUND_META && GROUND_META.layers) || []).findIndex((l) => l.key === 'straw'));
import { farField, createFar } from './world-far.js';
import { PROPS } from './world-props.js';
import { createSky } from './world-sky.js';
import { createPost } from './world-post.js';
import { createDetailTextures } from './world-detail.js';

// What each tier pays for. Estimates only (see the hand-over notes): low targets integrated GPUs, med/high a mid-range card at 1440p.
const TIERS = {
  low: { grid: 2, outer: [[104, 8]], shadow: 1024, msaa: 0, bloom: 0, ao: 0, decor: 0.3, plants: 0.55, decorShadow: false, rockShadow: false, aniso: 2, bump: 0.7, detail: 0.6, detailTex: 0 },
  med: { grid: 1, outer: [[40, 2], [64, 4]], shadow: 2048, msaa: 4, bloom: 1, ao: 1, decor: 0.62, plants: 0.75, decorShadow: true, rockShadow: false, aniso: 4, bump: 1, detail: 0.85, detailTex: 512 },
  high: { grid: 0.5, outer: [[16, 1], [24, 2], [64, 4]], shadow: 2048, msaa: 4, bloom: 1, ao: 1, decor: 0.86, decorShadow: true, rockShadow: true, aniso: 8, bump: 1, detail: 1, detailTex: 512 },
  ultra: { grid: 0.5, outer: [[16, 0.5], [24, 1], [64, 2]], shadow: 4096, msaa: 4, bloom: 2, ao: 2, decor: 1.01, decorShadow: true, rockShadow: true, aniso: 16, bump: 1, detail: 1, detailTex: 1024 },
};
const now = () => performance.now();
const C3 = (a) => new THREE.Color(a[0], a[1], a[2]);

// Country map: the colours of the real land (satellite picture, see public/CREDITS.txt) under the scanned ground layers. The scans keep
// their grain; roads, trodden ground and snow keep their own colour. A small copy is there at once, the full picture follows.
function tintGround(mat, keep, aniso, T, tier) {
  let streets = null, wStreetTex = null, wCity = null;
  if (T.cities && T.cities.length && typeof document !== 'undefined') {      // the street map of the planned cities
    const m = paintStreets(T, tier.aniso >= 16 ? 1024 : tier.aniso >= 8 ? 768 : tier.aniso >= 4 ? 640 : 512), t = keep(new THREE.CanvasTexture(m.canvas)); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace;
    const all = T.cities; streets = { n: all.length, side: m.side, tile: m.tile }; wStreetTex = { value: t }; wCity = { value: all.map((c) => new THREE.Vector2(c.cx, c.cz)) };
  }
  const src = tintBytes(), n = Math.round(Math.sqrt(src.length / 3)), px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { px[i * 4] = src[i * 3]; px[i * 4 + 1] = src[i * 3 + 1]; px[i * 4 + 2] = src[i * 3 + 2]; px[i * 4 + 3] = 255; }
  const setup = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, aniso); t.flipY = false; t.needsUpdate = true; return keep(t); };
  const uni = { value: setup(new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType)) }, base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r); const A = 'col += C[ i ] * d * b; wSum += b;', B = '// --- overlays that sit on top of the blended ground', D = 'vec3 col = vec3( 0.0 ); float wSum = 0.0,'; let f = sh.fragmentShader;
    if (!f.includes(A) || !f.includes(B) || !f.includes(D)) { console.warn('world: ground shader changed, satellite tint left out'); return; }
    sh.uniforms.wSatTex = uni;
    f = f.replace(D, 'vec3 wFlat = vec3( 0.0 ); float wOwn = 0.0; ' + D).replace(A, A + ' wFlat += C[ i ] * b; if ( i == 6 || i == 7 ) wOwn += b; else if ( i == 9 ) wOwn += b * 0.45; else if ( i == 3 ) wOwn += b * 0.75; else if ( i == 0 ) wOwn += b * 0.25;');
    const R = '// --- roads: worn dirt tracks'; if (streets && !f.includes(R)) { console.warn('world: ground shader changed, city streets left out'); streets = null; }
    if (streets) f = f.replace(R, `vec3 st = vec3( 0.0 );
	{ vec2 sgx = dFdx( wxz ) * ${(1 / streets.tile / streets.side).toFixed(8)}, sgy = dFdy( wxz ) * ${(1 / streets.tile / streets.side).toFixed(8)};      // (the pictures of two neighbouring cities can overlap at the rim)
	for ( int i = 0; i < ${streets.n}; i++ ) { vec2 q = ( wxz - wCity[ i ] ) / ${streets.tile.toFixed(1)} + 0.5; if ( q.x > 0.004 && q.y > 0.004 && q.x < 0.996 && q.y < 0.996 ) { float fi = float( i ), side = ${streets.side.toFixed(1)}; st = max( st, textureGrad( wStreetTex, ( vec2( mod( fi, side ), floor( fi / side + 0.001 ) ) + q ) / side, sgx, sgy ).rgb ); } }
	if ( st.r + st.g + st.b > 0.01 ) { W_TO( 0, smoothstep( 0.25, 0.75, st.g * ( 1.0 - st.r ) * 1.33 ) * 0.85 ) W_TO( 6, smoothstep( 0.25, 0.6, max( st.r, st.b * 1.4 ) ) ) } }
	` + R);
    f = f.replace(B, `{ vec3 sat = texture2D( wSatTex, ( wxz * ( 240.0 / wGrid.w ) + 52.0 ) / 344.0, 1.5 ).rgb; vec3 fl = max( wFlat / wSum, vec3( 0.004 ) );
	vec3 grain = clamp( col / fl, 0.0, 2.5 ); grain = 1.0 + ( mix( vec3( dot( grain, vec3( 0.3333 ) ) ), grain, 0.25 ) - 1.0 ) * 0.55; float lf = dot( fl, vec3( 0.2126, 0.7152, 0.0722 ) ), ls = dot( sat, vec3( 0.2126, 0.7152, 0.0722 ) );
	col = mix( col, sat * mix( 1.0, lf / max( ls, 0.01 ), 0.3 ) * grain, 0.82 * ( 1.0 - wOwn / wSum ) * ( 1.0 - 0.9 * debris ) * ( 1.0 - max( max( yin, yst ), yhalo * 0.8 ) ) ); }
	// R of the region map: over a half the watered land round a town, under a half the pale sand of a town beach
	{ float gb = texture2D( wRegionTex, W_UVC( wxz ) ).r * 2.0 - 1.0, own = ( 1.0 - wOwn / wSum ) * ( 1.0 - max( yin, yst ) );
	col = mix( col, col * vec3( 0.62, 0.95, 0.5 ), smoothstep( 0.1, 0.9, gb ) * 0.55 * own );
	col = mix( col, vec3( 0.66, 0.565, 0.42 ) * ( 0.8 + 0.4 * mix( nC.r, nD.g, 0.4 ) ) * ( 0.92 + 0.16 * nB.b ), smoothstep( 0.15, 0.8, - gb ) * 0.88 * smoothstep( -0.9, 0.1, wHgt ) ); }
${streets ? `	// planned streets, from their map (src/world-streets.js): red asphalt, blue pavement (full blue: kerb), red + green paint, green alone lawn
	if ( st.r + st.g + st.b > 0.01 ) { float pnt = min( st.r, st.g ), lawn = st.g * ( 1.0 - st.r ) * 1.33, wr = 0.86 + 0.28 * ( nB.g * 0.6 + nC.a * 0.4 ), px = length( fwidth( wxz ) );
		col = mix( col, C[ 0 ] * vec3( 0.86, 0.98, 0.8 ) * wr, smoothstep( 0.25, 0.75, lawn ) * 0.85 );
		vec2 jq = abs( fract( vec2( wxz.x + wxz.y, wxz.x - wxz.y ) * 0.78 ) - 0.5 ); float jt = ( 1.0 - smoothstep( 0.02, 0.06 + px, min( jq.x, jq.y ) ) ) * ( 1.0 - smoothstep( 0.08, 0.3, px ) );
		vec3 pv = mix( vec3( 0.335, 0.32, 0.295 ) * ( 0.78 + 0.44 * nC.a ) * ( 1.0 - 0.22 * jt ), mix( vec3( 0.54, 0.53, 0.51 ), mix( vec3( 0.075, 0.17, 0.36 ), vec3( 0.42, 0.075, 0.05 ), step( 0.75, st.g ) ), smoothstep( 0.3, 0.5, st.g ) * ( 0.55 + 0.4 * nC.g ) ) * ( 0.82 + 0.3 * nC.b ), smoothstep( 0.66, 0.95, st.b ) );
		col = mix( col, pv, smoothstep( 0.12, 0.45, st.b ) );
		vec3 as = C[ 6 ] * ( 0.8 + 0.34 * ( nB.r * 0.5 + nC.b * 0.5 ) ); // wear: polished wheel paths in the noise, hair cracks, newer patches with a tar seam, iron covers, dirt in the gutter
		float ptc = smoothstep( 0.97, 0.88, st.r ) * smoothstep( 0.72, 0.78, st.r ), lid = smoothstep( 0.76, 0.68, st.r ) * smoothstep( 0.5, 0.62, st.r ) * ( 1.0 - st.b );
		float crk = ( 1.0 - smoothstep( 0.0, 0.03 + px * 0.4, abs( nB.r - 0.5 ) ) ) * ( 1.0 - smoothstep( 0.04, 0.2, px ) ) * smoothstep( 0.45, 0.6, nC.g );
		as *= 1.0 + 0.22 * ( nA.r - 0.5 ); as *= 1.0 - 0.3 * crk; as = mix( as, as * vec3( 0.7, 0.7, 0.72 ), ptc * 0.6 ); as = mix( as, vec3( 0.05, 0.048, 0.045 ), lid * 0.75 );
		col = mix( col, as, smoothstep( 0.3, 0.7, st.r ) );
		col = mix( col, vec3( 0.70, 0.69, 0.655 ) * ( 0.82 + 0.3 * nC.b ), smoothstep( 0.14, 0.5, pnt ) * ( 1.0 - smoothstep( 0.4, 0.7, st.b ) ) * ( 0.7 + 0.28 * nC.g ) ); }
` : ''}	` + B);
    if (streets) { sh.uniforms.wStreetTex = wStreetTex; sh.uniforms.wCity = wCity; }
    sh.fragmentShader = 'uniform sampler2D wSatTex;\n' + (streets ? `uniform sampler2D wStreetTex; uniform vec2 wCity[ ${streets.n} ];\n` : '') + f;
  };
  mat.customProgramCacheKey = () => key + ':sat' + (streets ? streets.n : 0);
  if (typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { const old = uni.value; uni.value = setup(new THREE.Texture(im)); old.dispose(); }; im.src = SAT; }
}

// The ground of the bases, on every map: the painted yards (world-streets.js), the calm land round them, and the sites map, which follows
// what stands on the ground: R a slab under a building, G its spur to the ring road, B the trodden dirt of an enemy camp, A soot and oil.
function yardGround(mat, keep, aniso, T, tier) {
  const tiles = yardTiles(T); if (!tiles.length || typeof document === 'undefined') return null;
  const MAP = T.size, biome = T.geo ? 'isr' : T.mission.biome, DRY = { desert: 1, redsand: 1, mount: 0.7, steppe: 0.22, basalt: 0.3 }[biome] || 0, HALO = T.geo ? 70 : 42;
  const m = paintYards(T, tier.aniso >= 4 ? 1024 : 512), t = keep(new THREE.CanvasTexture(m.canvas)); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace;
  const N = 1024, data = new Uint8Array(N * N * 4), st = keep(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType)); st.minFilter = st.magFilter = THREE.LinearFilter; st.generateMipmaps = false; st.colorSpace = THREE.NoColorSpace; st.needsUpdate = true;
  const yards = { n: m.n, tile: m.tile, tex: { value: t }, site: { value: st }, at: { value: tiles.map((y) => new THREE.Vector3(y.cx, y.cz, y.area[3] / 2)) } }, plans = tiles.map((y) => yardPlan(T, y.area));
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r); let f = sh.fragmentShader; if (!f.includes('// W_YARD_READ')) { console.warn('world: ground shader changed, base yards left out'); return; }
      sh.uniforms.wYardTex = yards.tex; sh.uniforms.wSiteTex = yards.site; sh.uniforms.wYard = yards.at;
      f = `uniform sampler2D wYardTex; uniform sampler2D wSiteTex; uniform vec3 wYard[ ${yards.n} ];\n` + f.replace('// W_YARD_READ', `vec4 ySite = texture2D( wSiteTex, wxz * ${(1 / MAP).toFixed(7)} ) * step( 0.0, min( wxz.x, wxz.y ) ) * step( max( wxz.x, wxz.y ), ${MAP.toFixed(1)} );
	for ( int i = 0; i < ${yards.n}; i++ ) { vec2 q = wxz - wYard[ i ].xy; vec2 qe = abs( q ) - wYard[ i ].z + 14.0; float d = length( max( qe, 0.0 ) ) + min( max( qe.x, qe.y ), 0.0 ) - 14.0 + ( nB.r - 0.5 ) * 3.0 + ( nC.g - 0.5 ) * 1.2 + ( nA.r - 0.5 ) * 12.0;      // (rounded and uneven: no square seen from high up)
		if ( d < ${HALO.toFixed(1)} ) { yhalo = max( yhalo, 1.0 - smoothstep( 6.0, ${HALO.toFixed(1)}, d + ( nA.g - 0.5 ) * 40.0 ) ); float yi = 1.0 - smoothstep( 1.0, 14.0, d );
			if ( yi > 0.0 ) { yin = yi; vec2 u = clamp( q / ${yards.tile.toFixed(1)} + 0.5, 0.004, 0.996 ), k = vec2( 0.5, ${(1 / yards.n).toFixed(6)} ), o = vec2( 0.0, float( i ) ); vec2 yx = gX * k * ${(1 / yards.tile).toFixed(7)}, yy = gY * k * ${(1 / yards.tile).toFixed(7)};
				yA = textureGrad( wYardTex, ( o + u ) * k, yx, yy ).rgb; yB = textureGrad( wYardTex, ( o + vec2( 1.0, 0.0 ) + u ) * k, yx, yy ).rgb; } } }`)
      .replace('// W_YARD_LAND', `float gr = 1.0 - ${T.geo ? '0.8 * arid' : DRY.toFixed(2)}; vec3 gG = mix( vec3( ${T.geo ? '0.135, 0.104, 0.062' : '0.105, 0.081, 0.050'} ), vec3( 0.036, 0.052, 0.021 ), gr ), gD = mix( vec3( ${T.geo ? '0.20, 0.155, 0.094' : '0.165, 0.128, 0.080'} ), vec3( 0.098, 0.086, 0.044 ), gr ), gE = mix( vec3( ${T.geo ? '0.125, 0.09, 0.058' : '0.088, 0.064, 0.042'} ), vec3( 0.047, 0.036, 0.026 ), gr );
	if ( yhalo > 0.0 ) {      // the land round a base: rough dark grass between the fields, dry on the open places
		float dk = smoothstep( 0.4, 0.75, nA.b * 0.5 + nB.a * 0.36 + nC.r * 0.14 ), k_ = yhalo * 0.8 * ( 1.0 - farmK );
		SP[ 9 ] = farmK > 0.3 ? SP[ 9 ] : vec4( W_STRAW, 1.0 / 5.3, 0.9, 0.12 ); C[ 9 ] = mix( mix( gG, gD, dk * 0.85 ) * ( 0.88 + 0.24 * nB.g ), C[ 9 ], step( 0.3, farmK ) );
		C[ 1 ] = mix( C[ 1 ], gD * ( 0.88 + 0.24 * nB.b ), yhalo * 0.7 ); C[ 2 ] = mix( C[ 2 ], gE * 1.25, yhalo * 0.7 ); C[ 3 ] = mix( C[ 3 ], gE * 2.0, yhalo * 0.85 ); C[ 4 ] = mix( C[ 4 ], gE * 1.9, yhalo * 0.7 ); C[ 7 ] = mix( C[ 7 ], gE * 1.9, yhalo * 0.85 );
		W_TO( 9, k_ )
	}`.replace('W_STRAW', GROUND_STRAW.toFixed(1)))
      .replace('// W_YARD_MIX', `if ( yin > 0.0 ) {      // short grass, dry patches, dark earth; hard ground only where the picture says so
		float wob = ( nC.g - 0.5 ) * 0.5 + ( nD.a - 0.5 ) * 0.28;
		if ( yin > 0.0 ) {
			float dryK = smoothstep( 0.42, 0.78, nA.b * 0.5 + nB.a * 0.38 + nC.r * 0.12 ), earth = smoothstep( 0.4, 0.9, yB.r + wob * 0.8 + ( nB.r - 0.5 ) * 0.5 ), asK = smoothstep( 0.42, 0.58, yA.r + wob * 0.34 * step( yA.r, 0.97 ) ), coK = smoothstep( 0.42, 0.58, yA.g + wob * 0.3 * step( yA.g, 0.97 ) );
			for ( int j = 0; j < NS; j ++ ) L[ j ] *= 1.0 - yin;
			L[ 9 ] += yin; C[ 9 ] = mix( gG, gD, dryK * 0.7 ) * ( 0.88 + 0.24 * nB.g ); C[ 2 ] = gE * ( 0.86 + 0.28 * nC.b ); vec3 dust = gE * 2.0;
			W_TO( 2, earth * yin * 0.85 )
			if ( coK > 0.01 ) { SP[ 4 ] = vec4( W_CONC, 1.0 / 6.0, 0.5, 0.35 ); C[ 4 ] = mix( vec3( 0.215, 0.205, 0.182 ) * ( 0.84 + 0.32 * nB.g ) * ( 0.94 + 0.12 * wHash2( floor( wxz / 2.9 ) ) ), dust, ( 1.0 - smoothstep( 0.6, 1.0, yA.g ) ) * 0.7 ); }
			W_TO( 4, coK * yin )
			C[ 6 ] = mix( C[ 6 ], mix( vec3( 0.033, 0.0345, 0.038 ) * ( 0.84 + 0.32 * ( nB.r * 0.5 + nC.b * 0.5 ) ), dust, smoothstep( 0.35, 0.9, ( 1.0 - yA.r ) * 1.5 + yB.r * 0.05 + ( nB.g - 0.62 ) * 0.7 ) * 0.6 ), yin );
			W_TO( 6, asK * yin )
			paintC = mix( paintC, vec3( 0.52, 0.52, 0.49 ), yin ); paintK = max( paintK, smoothstep( 0.3, 0.62, yA.b ) * yin * smoothstep( 0.14, 0.42, nD.b * 0.6 + nC.a * 0.5 - 0.06 ) * 0.85 );
		}
	}
	if ( ySite.r + ySite.g + ySite.b > 0.02 ) {      // what stands there now: slabs and spurs of our buildings, the trodden dirt of an enemy camp
		float wb = ( nC.g - 0.5 ) * 0.34 + ( nD.a - 0.5 ) * 0.22, dirt = smoothstep( 0.22, 0.8, ySite.b + ( nB.r - 0.5 ) * 0.95 + ( nA.r - 0.5 ) * 0.6 + wb * 0.9 ) * step( 0.02, ySite.b ), spur = smoothstep( 0.4, 0.6, ySite.g + wb * 0.5 ), slab = smoothstep( 0.4, 0.58, ySite.r + wb * 0.42 );
		if ( dirt > 0.01 ) { vec3 eE = mix( gE, vec3( 0.15, 0.115, 0.075 ), 0.62 ), dc = mix( eE * 1.15, eE * 2.1, smoothstep( 0.35, 0.75, nB.b * 0.6 + nC.r * 0.4 ) ); C[ 2 ] = mix( C[ 2 ], dc * ( 0.82 + 0.36 * nC.b ), dirt ); W_TO( 2, dirt * 0.74 ) paintK *= 1.0 - dirt; }
		if ( spur > 0.01 ) { C[ 6 ] = mix( vec3( 0.033, 0.0345, 0.038 ) * ( 0.84 + 0.32 * ( nB.r * 0.5 + nC.b * 0.5 ) ), gE * 2.0, ( 1.0 - smoothstep( 0.5, 0.95, ySite.g ) ) * 0.55 ); W_TO( 6, spur ) paintK *= 1.0 - spur; }
		if ( slab > 0.01 ) { SP[ 4 ] = vec4( W_CONC, 1.0 / 6.0, 0.5, 0.35 ); C[ 4 ] = mix( vec3( 0.185, 0.177, 0.158 ) * ( 0.84 + 0.32 * nB.g ) * ( 0.92 + 0.16 * wHash2( floor( wxz / 2.9 ) ) ), gE * 1.8, ( 1.0 - smoothstep( 0.5, 0.95, ySite.r ) ) * 0.6 ); W_TO( 4, slab ) paintK *= 1.0 - slab; yB *= 1.0 - slab; }
		yst = max( dirt, max( spur, slab ) );
	}`.replaceAll('W_CONC', GROUND_CONC.toFixed(1)));
      // the marks lie over everything else; the land around keeps its own dark green
      f = f.replace('// --- overlays that sit on top of the blended ground', `col *= 1.0 - 0.6 * ySite.a * ( 0.55 + 0.45 * nC.r );
	if ( yin > 0.0 ) { float kb = smoothstep( 0.35, 0.8, yB.b ) * yin * ( 1.0 - smoothstep( 0.45, 0.6, max( yA.r, yA.g ) ) ); col = mix( col, vec3( 0.27, 0.255, 0.225 ) * ( 0.8 + 0.4 * nC.a ), kb * 0.9 ); col *= 1.0 - min( yB.g * 1.05, 0.72 ) * yin; }
	// --- overlays that sit on top of the blended ground`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + ':y' + yards.n + ':' + biome;
  // ---- the sites map
  const U = MAP / N, boxes = []; let live = false; st.onUpdate = () => { live = true; };
  // a rounded box with a soft edge, grown by g: the value is a half exactly on the line, so the shader finds a clean edge between texels
  const box = (ch, x, z, hx, hz, g, soft, top = 255) => {
    const R = g + soft, i0 = Math.max(0, Math.floor((x - hx - R) / U)), i1 = Math.min(N - 1, Math.ceil((x + hx + R) / U)), j0 = Math.max(0, Math.floor((z - hz - R) / U)), j1 = Math.min(N - 1, Math.ceil((z + hz + R) / U));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const ax = Math.abs((i + 0.5) * U - x) - hx, az = Math.abs((j + 0.5) * U - z) - hz, d = (ax > 0 || az > 0 ? Math.hypot(Math.max(ax, 0), Math.max(az, 0)) : Math.max(ax, az)) - g, v = top * Math.max(0, Math.min(1, 0.5 - d / soft / 2)), o = (j * N + i) * 4 + ch; if (v > data[o]) data[o] = v; }
    if (live && i1 >= i0) for (let j = j0; j <= j1; j++) st.addUpdateRange((j * N + i0) * 4, (i1 - i0 + 1) * 4); st.needsUpdate = true;      // (after the first upload only the rows that changed)
  };
  /** def: entry of BLDS; team 0 ours, 1 the other side */
  function site(x, z, def, team) {
    if (!def || def.civ || def.neutral || def.econ || def.pile || def.sea || (team !== 0 && team !== 1)) return;
    const hx = def.s[0] / 2, hz = def.s[1] / 2;
    if (team === 1 || def.e) { box(2, x, z, hx, hz, 4.5, 3.4); for (let k = 0; k < 3; k++) { const a = x * 0.7 + z * 1.3 + k * 2.1; box(3, x + Math.cos(a) * (hx + 1.8), z + Math.sin(a) * (hz + 1.8), 0.4, 0.4, 0.8, 1.5, 190); } return; }
    box(2, x, z, hx, hz, 2.6, 1.8, 215); box(0, x, z, hx, hz, 1.1, Math.max(0.6, U * 0.9)); boxes.push([x, z, hx + 1, hz + 1]);
    for (const P of plans) {
      const r = P.ring, cx = Math.max(r.x0, Math.min(r.x1, x)), cz = Math.max(r.z0, Math.min(r.z1, z)), dx = cx - x, dz = cz - z; if ((!dx && !dz) || Math.hypot(dx, dz) > 34) continue;
      // straight out of the side that faces the ring; nothing when the way is long, round a corner or across another building
      const alongX = Math.abs(dx) >= Math.abs(dz), off = alongX ? Math.abs(dz) : Math.abs(dx), L = (alongX ? Math.abs(dx) - hx : Math.abs(dz) - hz); if (off > (alongX ? hz : hx) - 2 || L < 0.5 || L > 20) continue;
      const w = 2.1, sx = Math.sign(dx), sz = Math.sign(dz), B = alongX ? [x + sx * (hx + L / 2), cz, L / 2, w] : [cx, z + sz * (hz + L / 2), w, L / 2];
      if (boxes.some((q) => q[0] !== x && Math.abs(q[0] - B[0]) < q[2] + B[2] && Math.abs(q[1] - B[1]) < q[3] + B[3])) continue;
      box(1, B[0], B[1], B[2], B[3], 0, Math.max(0.5, U * 0.8)); break;
    }
  }
  const M = T.mission; if (!M.op) site(M.player[0], M.player[1], BLDS.hq, 0); for (const q of M.start || []) if (BLDS[q[0]]) site(q[1], q[2], BLDS[q[0]], 0); for (const q of M.foes || []) site(q.x, q.z, BLDS[q.k], 1);
  return { site };
}

// Background buildings of the towns (T.props['bg_*'], placed by world-features.js): library models from models.js buildProp(), one instanced
// draw per model and 120 u region. A name the library does not have yet is stood in for by a plain generated house of the same size.
const BG_SIZE = { bg_house_a: [6, 3.3, 6], bg_house_b: [7, 3.5, 6], bg_house_c: [6, 5.6, 7], bg_house_d: [7, 5.8, 7], bg_apt_a: [8, 8.5, 7], bg_apt_b: [10, 10.5, 7], bg_apt_c: [7, 12, 7], bg_shop_a: [8, 4, 6], bg_shop_b: [10, 6.5, 7], bg_shed_a: [8, 3.5, 6], bg_kiosk: [8, 4.4, 6], bg_cafe: [8, 4.4, 6], bg_villa: [7, 4.4, 6] };
function createTownBuildings(T, tier, decor, unitMat, propMat) {
  const own = [], P = 13, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), box = new THREE.Box3();
  for (const name in T.props || {}) {
    const size = BG_SIZE[name], a = T.props[name]; if (!size || !a.length) continue;
    let geo = null, mat = unitMat; const k = [1, 1, 1];
    try { geo = MODELS.buildProp ? MODELS.buildProp(name) : null; } catch (e) { geo = null; }
    if (!geo) { geo = PROPS[size[1] > 6 ? 'block' : 'villa'](T.seed + size[0] * 7 + size[2]); own.push(geo); mat = propMat; box.setFromBufferAttribute(geo.attributes.position); k[0] = size[0] / (box.max.x - box.min.x); k[1] = size[1] / box.max.y; k[2] = size[2] / (box.max.z - box.min.z); }
    let far = null; if (mat === unitMat) try { far = MODELS.buildProp(name, { far: true }); } catch (e) { far = null; }
    const list = []; for (let i = 0; i < a.length; i += P) { if (a[i + 11] > tier.decor) continue; p.set(a[i], a[i + 1], a[i + 2]); q.setFromAxisAngle(up, a[i + 3]); sc.set(a[i + 4] * k[0], a[i + 5] * k[1], a[i + 6] * k[2]); m4.compose(p, q, sc); col.setRGB(a[i + 8], a[i + 9], a[i + 10]); list.push({ x: p.x, y: p.y, z: p.z, m: m4.toArray(new Float32Array(16)), c: [col.r, col.g, col.b], s: Math.max(a[i + 4], a[i + 5], a[i + 6]) }); }
    if (list.length) decor.addModels('town-' + name, [geo, far], mat, list, 1.8);
  }
  return { dispose() { for (const g of own) g.dispose(); } };
}

// The road network for traffic: centre lines as drawn, points about two units apart, all on the ground (heightAt). A road that ends at another
// one ends exactly on a point of that road, which can be an inner point. Airstrips are left out; kind 'patrol' is the army track along a border.
function roadNet(roads, areas = []) {
  // the road into a base is closed to civil traffic, like the patrol roads
  const inBase = (r) => [0, r.pts.length - 2].some((i) => areas.some((a) => Math.abs(r.pts[i] - a[1]) < a[3] / 2 && Math.abs(r.pts[i + 1] - a[2]) < a[3] / 2));
  const keep = new Map(); roads.forEach((r) => { for (const e of [r.a, r.b]) if (e && e.junction) { const [q, i] = e.junction; if (!keep.has(q)) keep.set(q, new Set()); keep.get(q).add(i); } });
  const out = [];
  roads.forEach((r, q) => {
    if (r.strip) return; const n = r.pts.length >> 1, pts = [];
    for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || (i & 1) === 0 || (keep.has(q) && keep.get(q).has(i))) pts.push([r.pts[i * 2], r.pts[i * 2 + 1]]);
    out.push({ pts, w: r.type === 2 && !r.street ? 4.5 : r.hw * 2, kind: r.patrol || r.army || inBase(r) ? 'patrol' : r.street ? 'street' : r.type === 2 ? 'highway' : 'road' });
  });
  return out;
}

export function createWorld(renderer, mission, quality = 'high', debugOpts = null) {
  const t0 = now();
  const tier = Object.assign({}, TIERS[quality] || TIERS.high, debugOpts || {});
  if (mission.size > 300) { tier.grid = Math.max(1, tier.grid); tier.outer = tier.grid > 1 ? [[104, 8]] : [[40, 2], [64, 4]]; }      // (heights are one unit apart there)
  const env = envFor(mission), cyc = mission.cycle ? createDay(mission, env) : null; if (cyc) cyc.at(HOUR0);
  const T = generateTerrain(mission, env.sunDir);
  T.far = farField(T);
  const tGen = now() - t0;
  const MAP = T.size, NAV = T.nav, HN = T.hn, CN = T.cn, WN = T.wn, HS = T.hs, NN = NAV * NAV, MID = MAP / 2;
  const look = env.look;
  const maxAniso = Math.min(tier.aniso, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  // ---------------------------------------------------------------- renderer state (restored in dispose)
  const saved = { shadow: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type, shadowAuto: renderer.shadowMap.autoUpdate };
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = true;

  // ---------------------------------------------------------------- data textures
  const floatLinear = renderer.extensions.has('OES_texture_float_linear');
  const hd = new Float32Array(HN * HN * 2);
  for (let i = 0, n = HN * HN; i < n; i++) { hd[i * 2] = T.H[i]; hd[i * 2 + 1] = T.SH[i]; }
  let heightTex;
  if (floatLinear) heightTex = new THREE.DataTexture(hd, HN, HN, THREE.RGFormat, THREE.FloatType);
  else { const hh = new Uint16Array(hd.length); for (let i = 0; i < hd.length; i++) hh[i] = THREE.DataUtils.toHalfFloat(hd[i]); heightTex = new THREE.DataTexture(hh, HN, HN, THREE.RGFormat, THREE.HalfFloatType); }
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.generateMipmaps = false; heightTex.needsUpdate = true; keep(heightTex);
  const dataTex = (data, w, h, fmt, opts = {}) => {
    const t = new THREE.DataTexture(data, w, h, fmt, THREE.UnsignedByteType);
    t.magFilter = opts.nearest ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = opts.mip ? THREE.LinearMipmapLinearFilter : t.magFilter; t.generateMipmaps = !!opts.mip;
    if (opts.aniso) t.anisotropy = maxAniso;
    t.needsUpdate = true; return keep(t);
  };
  const nrmTex = dataTex(T.nrm, HN, HN, THREE.RGBAFormat, { mip: true, aniso: true });
  const zoneTex = dataTex(T.zone, CN, CN, THREE.RGBAFormat);
  const zone2Tex = dataTex(T.zone2, CN, CN, THREE.RGBAFormat);
  const roadTex = dataTex(T.roadTex, WN, WN, THREE.RGBAFormat);
  const roadDirTex = dataTex(T.roadDir, WN, WN, THREE.RGFormat);
  const hashTex = dataTex(T.hashTab, 256, 1, THREE.RedFormat, { nearest: true });
  const markTex = T.markTex ? dataTex(T.markTex, WN, WN, THREE.RGBAFormat) : dataTex(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
  const regionTex = T.regionTex ? dataTex(T.regionTex, CN, CN, THREE.RGBAFormat) : null, region2Tex = T.region2Tex ? dataTex(T.region2Tex, CN, CN, THREE.RGBAFormat) : null;   // country map only
  const lampTex = T.lampTex ? dataTex(T.lampTex, T.ln, T.ln, THREE.RGBAFormat) : dataTex(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
  const nightK = env.time === 'night' ? 1 : env.time === 'dusk' ? 0.5 : 0;
  const noiseTex = keep(makeNoiseTexture(T.seed)); noiseTex.anisotropy = maxAniso;
  const fogData = new Uint8Array(NN * 2);
  const fogTex = new THREE.DataTexture(fogData, NAV, NAV, THREE.RGFormat, THREE.UnsignedByteType);
  fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter; fogTex.generateMipmaps = false; fogTex.needsUpdate = true; keep(fogTex);

  // ---------------------------------------------------------------- shared uniforms
  const sunDir = new THREE.Vector3().fromArray(env.sunDir).normalize();
  const windDir = new THREE.Vector2(Math.cos(T.windAng), Math.sin(T.windAng));
  const sand = env.weather === 'sand', rain = env.weather === 'rain';
  const U = {
    wGrid: { value: new THREE.Vector4(1 / HN, 1 / CN, 1 / WN, MAP) },      // texel sizes of the height, zone and road textures, map size
    wHeightTex: { value: heightTex }, wFogTex: { value: fogTex }, wNoiseTex: { value: noiseTex },
    wTimeV: { value: new THREE.Vector4(0, env.wet, 0, 1) },
    wSunDir: { value: sunDir },
    wHazeCol: { value: C3(env.haze) }, wHazeSunCol: { value: C3(env.hazeSun) },
    wHazeP: { value: new THREE.Vector4(env.fogDensity, env.fogHeight, env.fogBase, env.fogMax) },
    wCloudP: { value: new THREE.Vector4(0, 0, 1 / 165, env.cloud) },
    wCloudQ: { value: new THREE.Vector4(1 - env.cloudCover, 0.13, env.shadowI, T.far ? 0 : 1) },
    wFowP: { value: new THREE.Vector4(...env.fow, 1) },
    wFowTint: { value: env.time === 'night' ? new THREE.Color(0.8, 0.95, 1.3) : new THREE.Color(0.95, 0.99, 1.06) },
    wVeilP: { value: new THREE.Vector4(sand ? 0.32 : 0, 1 / 170, 6, 0) },
    wWindV: { value: new THREE.Vector4(windDir.x, windDir.y, sand ? 0.05 : rain ? 0.04 : 0.022, 0.012) },
    wLampTex: { value: lampTex }, wLampP: { value: new THREE.Vector4(T.lampTex ? 7.5 * nightK : 0, 0, 0, 0) },
  };

  // ---------------------------------------------------------------- scene + lights
  const scene = new THREE.Scene(); scene.name = 'world';
  scene.background = C3(env.haze);
  scene.fog = new THREE.FogExp2(C3(env.haze).getHex(), env.fogDensity * 1.9);
  scene.fog.color.setRGB(env.haze[0], env.haze[1], env.haze[2]);
  const sun = new THREE.DirectionalLight(0xffffff, env.sunI); sun.color.setRGB(env.sun[0], env.sun[1], env.sun[2]); sun.name = 'sun';
  sun.castShadow = true; sun.shadow.mapSize.set(tier.shadow, tier.shadow); sun.shadow.radius = quality === 'low' ? 1.6 : 2.2; sun.shadow.intensity = env.shadowI;
  sun.position.copy(sunDir).multiplyScalar(260).add(new THREE.Vector3(MID, 0, MID)); sun.target.position.set(MID, 0, MID);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, env.hemiI); hemi.color.setRGB(env.hemiSky[0], env.hemiSky[1], env.hemiSky[2]); hemi.groundColor.setRGB(env.hemiGround[0], env.hemiGround[1], env.hemiGround[2]); hemi.name = 'sky-light';
  scene.add(sun, sun.target, hemi);
  let baseSunI = env.sunI, baseHemiI = env.hemiI;

  // ---------------------------------------------------------------- sky + environment map
  const groundCol = [look.dry[0] * 0.5, look.dry[1] * 0.5, look.dry[2] * 0.5];
  const sky = createSky(renderer, U, env, groundCol); scene.add(sky.mesh);
  function paintSky(e) {
    const q = sky.uniforms, c = (u, a, k = 1) => u.value.setRGB(a[0] * k, a[1] * k, a[2] * k); c(q.wSkyTop, e.skyTop); c(q.wSkyHor, e.skyHorizon); c(q.wSunDisc, e.sun, e.sunI * 9); c(U.wHazeCol, e.haze); c(U.wHazeSunCol, e.hazeSun);
    q.wSkyP.value.x = e.stars; q.wSkyP.value.y = e.cloud; sunDir.fromArray(e.sunDir).normalize();
  }
  let envMap = null;
  const skies = [];
  try { if (cyc) { for (const e of cyc.envs) { paintSky(e); skies.push(sky.bakeEnv()); } paintSky(env); envMap = skies[0]; } else envMap = sky.bakeEnv(); } catch (e) { console.warn('world: environment map bake failed', e); }

  // ---------------------------------------------------------------- terrain
  const TU = {
    wNrmTex: { value: nrmTex }, wZoneTex: { value: zoneTex }, wZone2Tex: { value: zone2Tex }, wRoadTex: { value: roadTex }, wRoadDirTex: { value: roadDirTex }, wHashTex: { value: hashTex },
    wPal: { value: [look.lush, look.dry, look.soil, look.sand, look.gravel, look.rock, look.rock2, look.track].map(C3) },
    wCrops: { value: look.crops.map(C3) },
    wFarmA: { value: new THREE.Vector4(T.parcel.ox, T.parcel.oz, T.parcel.cos, T.parcel.sin) },
    wFarmB: { value: new THREE.Vector4(T.parcel.rowH, T.parcel.wMin, T.parcel.wMax, T.parcel.salt) },
    wTerrP: { value: new THREE.Vector4(1e4, look.strata, T.hills, T.sea ? 1 : 0) },
    wTerrQ: { value: new THREE.Vector4(T.B.asphalt ? 1 : 0, tier.decorShadow ? 0.22 : 0.42, tier.bump, env.land || 0) },
    wDetP: { value: new THREE.Vector4(1 / 8, 1 / 29, 0.18, 0.55) },
    wSkyRef: { value: new THREE.Color() },
    wMarkTex: { value: markTex },
  };
  // country map: regional weights for the ground shader (channel layout in world-terrain.js); other maps leave them out and the shader binds neutrals
  if (regionTex) { TU.wRegionTex = { value: regionTex }; TU.wRegionP = { value: new THREE.Vector4(1, 0, 0, 0) }; TU.wRegion2Tex = { value: region2Tex }; }
  // ground detail layers (GPU generated); the low tier runs the same blend on plain noise
  let detail = null;
  if (tier.detailTex > 0) { try { detail = keep(createDetailTextures(renderer, tier.detailTex, maxAniso)); } catch (e) { console.warn('world: detail textures unavailable', e); detail = null; } }
  if (detail) { TU.wDetA = { value: detail.texA }; TU.wDetN = { value: detail.texN }; }
  const terrainMat = keep(createTerrainMaterial(U, TU, !!detail));
  if (T.geo) tintGround(terrainMat, keep, maxAniso, T, tier);
  const yards = yardGround(terrainMat, keep, maxAniso, T, tier);
  const terrain = keep(buildTerrainMeshes(T, tier, terrainMat)); scene.add(terrain.group);
  const farLand = createFar(T, U, tier.grid > 1); if (farLand) { keep(farLand); scene.add(farLand.mesh); }

  // ---------------------------------------------------------------- water
  const WU = {
    wWaterDeep: { value: C3(env.water.deep) }, wWaterShallow: { value: C3(env.water.shallow) }, wFoamCol: { value: C3(env.water.foam) },
    wSunCol: { value: new THREE.Color() }, wSkyCol: { value: new THREE.Color() },
    wSkyTop: { value: C3(env.skyTop) }, wSkyHor: { value: C3(env.skyHorizon) },
    wWaterP: { value: new THREE.Vector4(rain ? 0.58 : env.water.amp, env.time === 'night' ? 420 : 240, env.time === 'night' ? 0.16 : 1.3, env.water.bed) },
    wLakeP: { value: T.geo ? new THREE.Vector4(T.geo.deadC[0], T.geo.deadC[1], 24 * MAP / 240, 1) : new THREE.Vector4(0, 0, 0, 0) },   // salt lake: centre xz, radius, on
  };
  const water = createWater(T, U, WU, { plain: quality === 'low', aniso: maxAniso }); if (water) { keep(water); scene.add(water.mesh); }

  // ---------------------------------------------------------------- unit material + decor
  const UU = {
    wDustCol: { value: C3(look.track) },
    wUnitP: { value: new THREE.Vector4(env.glow, tier.detail, 1, nightK) },
  };
  const umats = keep(createUnitMaterials(U, UU, envMap, env.envI, tier.msaa, !!cyc));
  const unitMat = umats.make(); unitMat.name = 'unitMat';
  const makeUnitMat = (opts) => umats.make(opts || {});
  const decorMats = { decor: umats.make({}, 'decor'), rock: umats.make({}, 'rock'), depthWind: umats.makeDepth(), prop: umats.make({}, 'prop'), prophug: umats.make({}, 'prophug'), depthHug: umats.makeDepth(true) };
  const decor = keep(createDecor(T, tier, decorMats, look, MODELS.DECOR)); scene.add(decor.group);
  if (T.geo) keep(createTownBuildings(T, tier, decor, unitMat, decorMats.prop));

  // ---------------------------------------------------------------- canal water (irrigation canal ribbon + pool)
  let canal = null;
  if (T.canal) {
    const p = T.canal.pts, n = p.length / 3, pos = [], idx = [], lv = T.canal.level, hw = 3.0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), tx = p[b * 3] - p[a * 3], tz = p[b * 3 + 1] - p[a * 3 + 1], l = Math.hypot(tx, tz) || 1, y = p[i * 3 + 2] - lv;
      pos.push(p[i * 3] - tz / l * hw, y, p[i * 3 + 1] + tx / l * hw, p[i * 3] + tz / l * hw, y, p[i * 3 + 1] - tx / l * hw);
      if (i < n - 1 && T.canal.wet[i] && T.canal.wet[i + 1]) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const c0 = pos.length / 3; pos.push(p[0], p[2] - lv, p[1]);
    for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2; pos.push(p[0] + Math.cos(a) * 6.2, p[2] - lv, p[1] + Math.sin(a) * 6.2); if (k) idx.push(c0, c0 + k + 1, c0 + k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(env.water.shallow[0] * 0.55, env.water.shallow[1] * 0.6, env.water.shallow[2] * 0.55), roughness: 0.1, metalness: 0, transparent: true, opacity: 0.9, envMap, envMapIntensity: env.envI * 1.6 });
    patchMaterial(m, U, { key: 'canal' });
    canal = new THREE.Mesh(g, m); canal.name = 'canal'; canal.receiveShadow = true; canal.renderOrder = 1; scene.add(canal); keep(g); keep(m);
  }

  // ---------------------------------------------------------------- post
  const post = keep(createPost(renderer, tier, env));

  // ---------------------------------------------------------------- fog of war (temporal smoothing + soft edges)
  const fogTgt = new Float32Array(NN * 2), fogCur = new Float32Array(NN * 2), fogTmp = new Float32Array(NN * 2);
  let fogInit = false, fogLive = false;
  function setFog(arr) {
    if (!arr || arr.length < NN) return;
    // 3x3 binomial blur of the two masks (visible, explored)
    for (let i = 0; i < NN; i++) { const v = arr[i]; fogTmp[i * 2] = v === 2 ? 1 : 0; fogTmp[i * 2 + 1] = v >= 1 ? 1 : 0; }
    for (let z = 0; z < NAV; z++) {
      const zm = z > 0 ? z - 1 : 0, zp = z < NAV - 1 ? z + 1 : z;
      for (let x = 0; x < NAV; x++) {
        const xm = x > 0 ? x - 1 : 0, xp = x < NAV - 1 ? x + 1 : x;
        for (let k = 0; k < 2; k++) {
          const a = fogTmp[(zm * NAV + xm) * 2 + k] + fogTmp[(zm * NAV + xp) * 2 + k] + fogTmp[(zp * NAV + xm) * 2 + k] + fogTmp[(zp * NAV + xp) * 2 + k];
          const b = fogTmp[(zm * NAV + x) * 2 + k] + fogTmp[(zp * NAV + x) * 2 + k] + fogTmp[(z * NAV + xm) * 2 + k] + fogTmp[(z * NAV + xp) * 2 + k];
          fogTgt[(z * NAV + x) * 2 + k] = (a + 2 * b + 4 * fogTmp[(z * NAV + x) * 2 + k]) / 16;
        }
      }
    }
    if (!fogInit) { fogCur.set(fogTgt); fogInit = true; pushFog(); }
    fogLive = true;
  }
  function pushFog() { for (let i = 0; i < NN * 2; i++) fogData[i] = (fogCur[i] * 255 + 0.5) | 0; fogTex.needsUpdate = true; }
  function stepFog(dt) {
    if (!fogLive || dt <= 0) return;
    const kv = 1 - Math.exp(-dt * 5.5), ke = 1 - Math.exp(-dt * 3.5); let moving = false;
    for (let i = 0; i < NN * 2; i += 2) {
      const dv = fogTgt[i] - fogCur[i], de = fogTgt[i + 1] - fogCur[i + 1];
      if (dv > 0.004 || dv < -0.004) { fogCur[i] += dv * kv; moving = true; } else fogCur[i] = fogTgt[i];
      if (de > 0.004 || de < -0.004) { fogCur[i + 1] += de * ke; moving = true; } else fogCur[i + 1] = fogTgt[i + 1];
    }
    pushFog(); fogLive = moving;
  }
  // until the game sends the first mask everything is shown as visible
  fogCur.fill(1); pushFog();

  // ---------------------------------------------------------------- minimap
  let minimap = null;
  if (typeof document !== 'undefined') {
    minimap = document.createElement('canvas'); minimap.width = minimap.height = T.mm;
    const ctx = minimap.getContext('2d'); const img = ctx.createImageData(T.mm, T.mm); img.data.set(T.minimap); ctx.putImageData(img, 0, 0);
  }

  // ---------------------------------------------------------------- height queries
  const H = T.H;
  function heightAt(x, z) {
    let fx = (x + EXT) / HS, fz = (z + EXT) / HS;
    if (fx < 0) fx = 0; else if (fx > HN - 1.001) fx = HN - 1.001;
    if (fz < 0) fz = 0; else if (fz > HN - 1.001) fz = HN - 1.001;
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * HN + ix;
    const a = H[i], b = H[i + 1], c = H[i + HN], d = H[i + HN + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  function normalAt(x, z, target) {
    const e = 0.5, gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    const il = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    return (target || new THREE.Vector3()).set(-gx * il, il, -gz * il);
  }

  // ---------------------------------------------------------------- decor clearing (new buildings)
  // (e: the building that comes to stand there; the ground follows it)
  function clearDecor(x, z, r, e) {
    if (e && e.def && yards) yards.site(x, z, e.def, e.team);
    if (!(r > 0)) return 0;
    return decor.clear(x, z, r, Math.max(0, r - 2), (bx, bz, br) => {
      const open = (c) => { if (T.blockedByDecor[c] && T.terrainLand[c]) { T.blockedByDecor[c] = 0; T.land[c] = 1; } };
      if (!(br > 1.2)) { open(Math.min(NAV - 1, Math.max(0, bz / CELL | 0)) * NAV + Math.min(NAV - 1, Math.max(0, bx / CELL | 0))); return; }
      for (let j = Math.max(0, (bz - br) / CELL | 0); j <= Math.min(NAV - 1, (bz + br) / CELL | 0); j++) for (let i = Math.max(0, (bx - br) / CELL | 0); i <= Math.min(NAV - 1, (bx + br) / CELL | 0); i++) if (Math.hypot(i * 2 + 1 - bx, j * 2 + 1 - bz) <= br + 0.01 && T.blockedByDecor[j * NAV + i] === 4) open(j * NAV + i);
    });
  }

  // ---------------------------------------------------------------- per-frame: light rig following the view
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), lightX = new THREE.Vector3(), lightY = new THREE.Vector3(), ctr = new THREE.Vector3();
  const NDC = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const hits = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  // light-space basis
  const UP = new THREE.Vector3(0, 1, 0); let sinEl = 1, cosEl = 0;
  const aim = () => { lightX.crossVectors(UP, sunDir).normalize(); lightY.crossVectors(sunDir, lightX).normalize(); sinEl = Math.max(0.05, sunDir.y); cosEl = Math.sqrt(Math.max(0, 1 - sunDir.y * sunDir.y)); };
  aim();
  let shadowR = 0;
  function fitShadow(camera, focus) {
    const gy = focus ? focus.y : 0;
    camera.updateMatrixWorld();
    let n = 0; ctr.set(0, 0, 0); const ctr0 = focus || v2.set(camera.position.x, gy, camera.position.z);
    for (let i = 0; i < 4; i++) {
      v0.set(NDC[i][0], NDC[i][1], 0.5).unproject(camera).sub(camera.position).normalize();
      let t = v0.y < -1e-3 ? (gy - camera.position.y) / v0.y : 1e9;
      const cap = Math.max(90, 3.2 * camera.position.distanceTo(ctr0)); if (t > cap || t < 0) t = cap;
      hits[i].copy(camera.position).addScaledVector(v0, t); ctr.add(hits[i]); n++;
    }
    ctr.multiplyScalar(1 / n);
    let R = 8; for (let i = 0; i < 4; i++) { v1.copy(hits[i]).sub(ctr); v1.y = 0; R = Math.max(R, v1.length()); }
    R = Math.min(Math.max(170, 1.1 * camera.position.y), R + 5); const far = Math.max(300, R + 130);
    R = Math.pow(2, Math.ceil(Math.log2(R) * 4) / 4);                  // quantised: resolution only changes in steps while zooming
    // height range of the ground in view
    let lo = 1e9, hi = -1e9;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const h = heightAt(ctr.x + i * R * 0.5, ctr.z + j * R * 0.5); if (h < lo) lo = h; if (h > hi) hi = h; }
    lo = Math.min(lo, gy) - 1; hi = Math.max(hi, gy) + 14;
    const halfW = R, halfH = R * sinEl + (hi - lo) * 0.5 * cosEl + 2;
    ctr.y = (lo + hi) * 0.5;
    const S = tier.shadow, tx = 2 * halfW / S, ty = 2 * halfH / S;
    const cx = Math.round(ctr.dot(lightX) / tx) * tx, cy = Math.round(ctr.dot(lightY) / ty) * ty, cz = ctr.dot(sunDir);
    v2.set(0, 0, 0).addScaledVector(lightX, cx).addScaledVector(lightY, cy).addScaledVector(sunDir, cz);
    sun.target.position.copy(v2); sun.position.copy(v2).addScaledVector(sunDir, far);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    const cam = sun.shadow.camera;
    if (cam.right !== halfW || cam.top !== halfH || cam.far !== far * 2 + 20) { cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH; cam.near = 1; cam.far = far * 2 + 20; cam.updateProjectionMatrix(); }
    const texel = Math.max(tx, ty);
    sun.shadow.normalBias = texel * 1.4; sun.shadow.bias = -texel * 0.9 / (far * 2 + 19);
    shadowR = R;
  }

  // ---------------------------------------------------------------- weather: lightning in rain
  let storm = rain, flash = 0, nextStrike = rain ? 6 + (T.seed & 7) : 1e9, strikeT = -1, strikeSeed = T.seed >>> 0;
  const srnd = () => { strikeSeed = (strikeSeed * 1664525 + 1013904223) >>> 0; return strikeSeed / 4294967296; };
  function stepWeather(dt, time) {
    if (cyc && storm !== env.wet > .55) { storm = !storm; nextStrike = storm ? 2 + srnd() * 5 : 1e9; }
    if (!storm && strikeT < 0) return;
    nextStrike -= dt;
    if (nextStrike <= 0) { nextStrike = 7 + srnd() * 16; strikeT = 0; if (api.onLightning) api.onLightning(0.6 + srnd() * 0.4); }
    if (strikeT >= 0) {
      strikeT += dt;
      const e = (t0, w) => Math.max(0, 1 - Math.abs(strikeT - t0) / w);
      flash = Math.max(e(0.04, 0.05), 0.7 * e(0.16, 0.06), 0.9 * e(0.27, 0.12));
      if (strikeT > 0.6) { strikeT = -1; flash = 0; }
    }
    hemi.intensity = baseHemiI * (1 + flash * 5.5); sun.intensity = baseSunI * (1 + flash * 1.5);
    U.wTimeV.value.z = flash;
  }

  // ---------------------------------------------------------------- the course of the day (theatres with a clock)
  let hourOf = null, dayT = 0, shadeDir = sunDir.clone(), skyNo = -1;
  let days = 0, lastH = HOUR0, bake = null, SH2 = null; const PARTS = 24;
  function bakeStep() {      // a portion a frame: first the shadows, then the texture
    const d = heightTex.image.data, half = !floatLinear, m = bake.n++; SH2 ||= new Float32Array(T.SH.length);
    if (m < PARTS) return rebakePart(T, bake.dir, SH2, m, PARTS);
    const a = Math.floor(HN * HN * (m - PARTS) / 8), b = Math.floor(HN * HN * (m - PARTS + 1) / 8); for (let i = a; i < b; i++) d[i * 2 + 1] = half ? THREE.DataUtils.toHalfFloat(SH2[i]) : SH2[i];
    if (m === PARTS + 7) { [T.SH, SH2] = [SH2, T.SH]; bake = null; heightTex.needsUpdate = true; }
  }
  function setHour(h, day) {
    if (day !== undefined) { days = day; lastH = h; } else { if (h < lastH - 12) days++; lastH = h; }
    const n = cyc.at(h + 24 * days), rgb = (c, a, k = 1) => c.setRGB(a[0] * k, a[1] * k, a[2] * k), g = env.grade, P = post.uniforms;
    paintSky(env); aim(); baseSunI = sun.intensity = env.sunI; baseHemiI = hemi.intensity = env.hemiI; rgb(sun.color, env.sun); rgb(hemi.color, env.hemiSky); rgb(hemi.groundColor, env.hemiGround); sun.shadow.intensity = env.shadowI;
    rgb(scene.background, env.haze); rgb(scene.fog.color, env.haze); scene.fog.density = env.fogDensity * 1.9; U.wHazeP.value.set(env.fogDensity, env.fogHeight, env.fogBase, env.fogMax);
    U.wCloudP.value.w = env.cloud; U.wCloudQ.value.x = 1 - env.cloudCover; U.wCloudQ.value.z = env.shadowI; U.wFowP.value.set(env.fow[0], env.fow[1], env.fow[2], U.wFowP.value.w);
    const l = env.lights, N = Math.max(0, l * 2 - 1); U.wFowTint.value.setRGB(0.95 - 0.15 * N, 0.99 - 0.04 * N, 1.06 + 0.24 * N); UU.wUnitP.value.x = env.glow; UU.wUnitP.value.w = l; TU.wTerrQ.value.w = env.land || 0;
    rgb(WU.wWaterDeep.value, env.water.deep); rgb(WU.wWaterShallow.value, env.water.shallow); rgb(WU.wFoamCol.value, env.water.foam); rgb(WU.wSkyTop.value, env.skyTop); rgb(WU.wSkyHor.value, env.skyHorizon); WU.wWaterP.value.set(env.water.amp, 240 + 180 * N, 1.3 - 1.14 * N, env.water.bed);
    P.uA.value.z = g.vig; P.uA.value.x = env.bloom ?? 0.07; P.uB.value.x = g.sat; P.uB.value.y = g.contrast; P.uLift.value.fromArray(g.lift); P.uGain.value.fromArray(g.gain); P.uShade.value.fromArray(env.shade); P.uLight.value.fromArray(env.light);
    P.uRain.value.x = env.wet; U.wTimeV.value.y = env.wet; U.wVeilP.value.x = 0.32 * env.veil; U.wWindV.value.z = 0.022 + 0.03 * Math.max(env.wet, env.veil);
    const F = lampField(); if (F && F.shine) F.shine(l);
    if (skies[n]) { umats.relight(skies[n], env.envI, env.unit); if (n !== skyNo && canal) canal.material.envMap = skies[n]; skyNo = n; }
    // shadows the hills throw far away are worked out anew when the sun has moved on a little
    if (baseSunI > 0.02 && !bake && shadeDir.dot(sunDir) < 0.9985) { shadeDir.copy(sunDir); bake = { n: 0, dir: env.sunDir.slice() }; if (day !== undefined || !hourOf) while (bake) bakeStep(); }
  }
  if (cyc) setHour(HOUR0);

  // ---------------------------------------------------------------- frame
  let lastTime = 0, alarm = false, folk = 1, lastFolk = null;
  function update(dt, camera, focus, time) {
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    const t = Number.isFinite(time) ? time : lastTime + dt; lastTime = t;
    U.wTimeV.value.x = t;
    U.wCloudP.value.x = t * 0.0042 * windDir.x; U.wCloudP.value.y = t * 0.0042 * windDir.y;
    if (bake) bakeStep();
    if (cyc && hourOf && (dayT -= dt) <= 0) { dayT = 0.2; setHour(hourOf()); }
    stepFog(dt); stepWeather(dt, t);
    WU.wSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); WU.wSkyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    TU.wSkyRef.value.copy(WU.wSkyCol.value);
    if (decor.people) { const w = Math.min(alarm ? 0 : 1, Math.max(0, 1 - env.lights * 1.25)); folk = time === undefined || lastFolk === null ? w : folk + Math.max(-dt / 6, Math.min(dt / 25, w - folk)); lastFolk = w; decor.people(folk); }
    if (camera) { fitShadow(camera, focus); if (decor.update) decor.update(camera); terrain.update(camera); }
  }
  // the shadow map is drawn in every second picture: map and matrix stay a pair, so only the shadows of moving things lag by one picture.
  // After a jump of the camera it is drawn at once.
  let shN = 0; const shP = new THREE.Vector3(1e9, 0, 0);
  function render(camera) {
    sky.uniforms.wSkyP.value.w = lastTime;
    const S = renderer.shadowMap, p = camera.position; S.autoUpdate = shN++ % 2 === 0 || Math.abs(p.x - shP.x) + Math.abs(p.y - shP.y) + Math.abs(p.z - shP.z) > 2.5; if (S.autoUpdate) shP.copy(p);
    post.render(scene, camera, lastTime, flash); S.autoUpdate = true;
  }
  function resize() { post.resize(); }
  const ease = (k, l) => post.ease(k, l);

  let dead = false;
  function dispose() {
    if (dead) return; dead = true;
    scene.remove(terrain.group, decor.group, sky.mesh); if (water) scene.remove(water.mesh); if (canal) scene.remove(canal);
    for (const d of disposables) d.dispose();
    sky.dispose(); if (sun.shadow.map) sun.shadow.map.dispose(); sun.dispose(); hemi.dispose();
    renderer.shadowMap.enabled = saved.shadow; renderer.shadowMap.type = saved.shadowType; renderer.shadowMap.autoUpdate = saved.shadowAuto;
    renderer.setRenderTarget(null);
  }

  const api = {
    scene, sun, heightAt, normalAt, waterY: T.waterY, land: T.land, sea: T.sea_,
    unitMat, makeUnitMat, setWakes: water ? water.setWakes : () => {}, setFog, minimap, update, render, resize, ease, clearDecor, dispose, size: MAP, roads: roadNet(T.roads, mission.areas),
    onLightning: null, get flash() { return flash; },
    env, set alarm(v) { alarm = v; }, cycle: !!cyc, set hourOf(f) { hourOf = f; }, env_at: cyc ? setHour : null, quality: TIERS[quality] ? quality : 'high',
    stats: { genMs: tGen, totalMs: 0, prof: T.prof, terrainTris: terrain.tris, decorInstances: decor.total, decorTris: decor.tris, propInstances: decor.propCount, propTris: decor.propTris, walkFrac: T.stats.walkFrac },
    _debug: { T, U, TU, UU, post, tier, terrain, decor, sky, get shadowR() { return shadowR; } },
  };
  api.stats.totalMs = now() - t0;
  return api;
}
