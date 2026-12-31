// Layers over the blended ground, added to the terrain material one after the other: calm, mid-dark open country with the soft side colours along the
// borders (calmGround), and the painted streets of the towns on every map (streetGround). The street map itself: world-streets.js.
import * as THREE from 'three';
import { paintStreets } from './world-streets.js';
import { territory } from './world-border.js';

const B = '// --- overlays that sit on top of the blended ground';
const missing = (f, what) => { if (f.includes(B)) return false; console.warn('world: ground shader changed, ' + what + ' left out'); return true; };

// How bright open ground may be: everything over `knee` (linear albedo) is pressed below `top`, all of it times `gain`. Asphalt, streets, kerbs and paint are
// laid on afterwards and keep their own colours, so roads, houses and vehicles stand out from the land.
const CALM = { steppe: [0.06, 0.115, 0.84], green: [0.06, 0.11, 0.84], basalt: [0.06, 0.11, 0.84], desert: [0.055, 0.092, 0.78], redsand: [0.06, 0.115, 0.84], coast: [0.065, 0.112, 0.78], mount: [0.07, 0.125, 0.84], isr: [0.06, 0.12, 0.84] };
export function calmGround(mat, keep, T, env) {
  const [knee, top, gain] = env.time === 'night' ? T.mission.biome === 'mount' ? [0.07, 0.13, 1.05] : [0.09, 0.18, 1.4] : CALM[T.geo ? 'isr' : T.mission.biome] || CALM.steppe, n = T.size > 300 ? 1024 : 512, px = territory(T, n), uni = { value: null };
  if (px) { const t = keep(new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType)); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; uni.value = t; }
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r); let f = sh.fragmentShader; if (missing(f, 'calm ground')) return; if (px) sh.uniforms.wLandTex = uni;
    f = f.replace(B, `{ float cy = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ) * ${gain.toFixed(3)}, cz = cy < ${knee.toFixed(3)} ? cy : ${knee.toFixed(3)} + ${(top - knee).toFixed(3)} * ( 1.0 - exp( ( ${knee.toFixed(3)} - cy ) / ${(top - knee).toFixed(3)} ) );
		cz = mix( cz, ( 0.62 + 0.38 * clamp( cy * 8.0, 0.0, 1.0 ) ) * ( ${env.time === 'night' ? '0.16' : T.geo ? '0.46' : '0.3'} ), beachK * 0.9 );      // beach sand stays sand, not asphalt
		vec3 cc = col * cz / max( dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ); col = mix( cc, mix( vec3( cz ), cc, 1.08 ), smoothstep( ${knee.toFixed(3)}, ${(top * 1.4).toFixed(3)}, cy ) );
		col = mix( col, vec3( 1.26, 0.97, 0.52 ) * cz, beachK * 0.85 );
${px ? `		if ( min( wxz.x, wxz.y ) > 0.0 && max( wxz.x, wxz.y ) < ${T.size.toFixed(1)} ) { vec4 lt = texture2D( wLandTex, wxz * ${(1 / T.size).toFixed(8)} ); col = mix( col, lt.rgb * 4.0 * cz * 1.06, lt.a * ( 1.0 - 0.55 * kAsph ) * ( 0.8 + 0.4 * nB.g ) ); }      // whose land it is
` : ''}	}
	` + B);
    sh.fragmentShader = (px ? 'uniform sampler2D wLandTex;\n' : '') + f;
  };
  mat.customProgramCacheKey = () => key + ':calm' + (px ? 1 : 0) + knee + top;
}

export function streetGround(mat, keep, aniso, T, tier) {
  let streets = null, wStreetTex = null, wCity = null;
  if (T.cities && T.cities.length && typeof document !== 'undefined') {      // the street map of the planned cities
    const m = paintStreets(T, tier.aniso >= 16 ? 1024 : tier.aniso >= 8 ? 768 : tier.aniso >= 4 ? 640 : 512), t = keep(new THREE.CanvasTexture(m.canvas)); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace;
    const all = T.cities; streets = { n: all.length, side: m.side, tile: m.tile }; wStreetTex = { value: t }; wCity = { value: all.map((c) => new THREE.Vector2(c.cx, c.cz)) };
  }
  if (!streets) return;
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r); let f = sh.fragmentShader; if (missing(f, 'streets')) return;
    const R = '// --- roads: worn dirt tracks'; if (streets && !f.includes(R)) { console.warn('world: ground shader changed, city streets left out'); streets = null; }
    f = f.replace(R, `vec3 st = vec3( 0.0 );
	{ vec2 sgx = dFdx( wxz ) * ${(1 / streets.tile / streets.side).toFixed(8)}, sgy = dFdy( wxz ) * ${(1 / streets.tile / streets.side).toFixed(8)};      // (the pictures of two neighbouring cities can overlap at the rim)
	for ( int i = 0; i < ${streets.n}; i++ ) { vec2 q = ( wxz - wCity[ i ] ) / ${streets.tile.toFixed(1)} + 0.5; if ( q.x > 0.004 && q.y > 0.004 && q.x < 0.996 && q.y < 0.996 ) { float fi = float( i ), side = ${streets.side.toFixed(1)}; st = max( st, textureGrad( wStreetTex, ( vec2( mod( fi, side ), floor( fi / side + 0.001 ) ) + q ) / side, sgx, sgy ).rgb ); } }
	if ( st.r + st.g + st.b > 0.01 ) { W_TO( 0, smoothstep( 0.25, 0.75, st.g * ( 1.0 - st.r ) * 1.33 ) * 0.85 ) float ea = smoothstep( 0.55, 0.85, st.g / max( st.b, 0.02 ) ) * smoothstep( 0.1, 0.45, st.b ) * ( 1.0 - st.r ); W_TO( 6, smoothstep( 0.25, 0.6, max( st.r, st.b * 1.4 ) ) * ( 1.0 - ea ) ) W_TO( 7, ea * 0.8 ) } }
	` + R);
    if (!streets) return;
    f = f.replace(B, `	// planned streets, from their map (src/world-streets.js): red asphalt, blue pavement (full blue: kerb), blue + green earth, red + green paint, green alone lawn
	if ( st.r + st.g + st.b > 0.01 ) { float pnt = min( st.r, st.g ), lawn = st.g * ( 1.0 - st.r ) * 1.33, wr = 0.86 + 0.28 * ( nB.g * 0.6 + nC.a * 0.4 ), px = length( fwidth( wxz ) );
		col = mix( col, C[ 0 ] * vec3( 0.86, 0.98, 0.8 ) * wr, smoothstep( 0.25, 0.75, lawn ) * 0.85 );
		vec2 jq = abs( fract( vec2( wxz.x + wxz.y, wxz.x - wxz.y ) * 0.78 ) - 0.5 ); float jt = ( 1.0 - smoothstep( 0.02, 0.06 + px, min( jq.x, jq.y ) ) ) * ( 1.0 - smoothstep( 0.08, 0.3, px ) );
		vec3 pv = mix( vec3( 0.335, 0.32, 0.295 ) * ( 0.78 + 0.44 * nC.a ) * ( 1.0 - 0.22 * jt ), vec3( 0.5, 0.49, 0.47 ) * ( 0.82 + 0.3 * nC.b ), smoothstep( 0.66, 0.95, st.b ) );
		pv = mix( pv, mix( cTrack, cSoil, 0.35 ) * ( 0.62 + 0.3 * nB.r + 0.2 * nC.a ), smoothstep( 0.55, 0.85, st.g / max( st.b, 0.02 ) ) * ( 1.0 - st.r ) );      // trodden earth
		col = mix( col, pv, smoothstep( 0.12, 0.45, st.b ) );
		vec3 as = C[ 6 ] * ( 0.8 + 0.34 * ( nB.r * 0.5 + nC.b * 0.5 ) ); // wear: polished wheel paths in the noise, hair cracks, newer patches with a tar seam, iron covers, dirt in the gutter
		float ptc = smoothstep( 0.97, 0.88, st.r ) * smoothstep( 0.72, 0.78, st.r ), lid = smoothstep( 0.76, 0.68, st.r ) * smoothstep( 0.5, 0.62, st.r ) * ( 1.0 - st.b );
		float crk = ( 1.0 - smoothstep( 0.0, 0.03 + px * 0.4, abs( nB.r - 0.5 ) ) ) * ( 1.0 - smoothstep( 0.04, 0.2, px ) ) * smoothstep( 0.45, 0.6, nC.g );
		as *= 1.0 + 0.22 * ( nA.r - 0.5 ); as *= 1.0 - 0.3 * crk; as = mix( as, as * vec3( 0.7, 0.7, 0.72 ), ptc * 0.6 ); as = mix( as, vec3( 0.05, 0.048, 0.045 ), lid * 0.75 );
		col = mix( col, as, smoothstep( 0.3, 0.7, st.r ) );
		col = mix( col, vec3( 0.70, 0.69, 0.655 ) * ( 0.82 + 0.3 * nC.b ), smoothstep( 0.14, 0.5, pnt ) * ( 1.0 - smoothstep( 0.1, 0.35, st.b ) ) * ( 0.62 + 0.25 * nC.g ) ); }
	` + B);
    sh.uniforms.wStreetTex = wStreetTex; sh.uniforms.wCity = wCity; sh.fragmentShader = `uniform sampler2D wStreetTex; uniform vec2 wCity[ ${streets.n} ];\n` + f;
  };
  mat.customProgramCacheKey = () => key + ':st' + streets.n;
}
