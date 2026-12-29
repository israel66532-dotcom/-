// Ground detail textures, generated on the GPU once per world: two tiling 2D-array textures with 8 layers
//   0 grass  1 dry grass / cracked earth  2 soil  3 sand  4 gravel  5 rock  6 asphalt  7 packed dirt
//   A: rgb = albedo detail (0.5 is neutral, the terrain shader tints it with the biome palette), a = height
//   N: rg  = surface slope (0.5 is flat), b = cavity occlusion, a = height
// Every pattern is periodic over the tile, so the layers repeat without seams.
import * as THREE from 'three';
import { FullScreen, FS_VERT } from './world-glsl.js';

export const DETAIL_LAYERS = 8;

const GEN_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform int uLayer;
uniform int uOut;
float h1( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec2 h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
// periodic value noise: p in lattice units, per = lattice period
float vn( vec2 p, vec2 per, float s ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	vec2 a = mod( i, per ), b = mod( i + 1.0, per );
	return mix( mix( h1( a + s ), h1( vec2( b.x, a.y ) + s ), f.x ), mix( h1( vec2( a.x, b.y ) + s ), h1( b + s ), f.x ), f.y );
}
float fbm( vec2 uv, float per, float s ) {
	float v = 0.0, a = 0.5;
	for ( int i = 0; i < 5; i ++ ) { v += a * vn( uv * per, vec2( per ), s + float( i ) * 13.7 ); per *= 2.0; a *= 0.5; }
	return v / 0.96875;
}
// periodic cellular noise: x = F1, y = F2, z = random id of the nearest cell
vec3 wor( vec2 uv, float per, float s ) {
	vec2 p = uv * per, i = floor( p ), f = fract( p ); float f1 = 8.0, f2 = 8.0, id = 0.0;
	for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		vec2 g = vec2( float( x ), float( y ) ), c = mod( i + g, per ), d = g + 0.12 + 0.76 * h2( c + s ) - f;
		float q = dot( d, d );
		if ( q < f1 ) { f2 = f1; f1 = q; id = h1( c + s + 3.3 ); } else if ( q < f2 ) f2 = q;
	}
	return vec3( sqrt( f1 ), sqrt( f2 ), id );
}
vec4 grass( vec2 uv ) {
	float m = fbm( uv, 6.0, 1.0 );
	vec3 w1 = wor( uv, 26.0, 11.0 ), w2 = wor( uv, 61.0, 12.0 );
	float c1 = 1.0 - smoothstep( 0.05, 0.78, w1.x ), c2 = 1.0 - smoothstep( 0.05, 0.7, w2.x );
	float sA = vn( uv * vec2( 220.0, 34.0 ), vec2( 220.0, 34.0 ), 21.0 ), sB = vn( uv * vec2( 34.0, 220.0 ), vec2( 34.0, 220.0 ), 22.0 );
	float sC = vn( uv * 150.0, vec2( 150.0 ), 23.0 );
	float blade = mix( mix( sA, sB, step( 0.5, w1.z ) ), sC, 0.35 );
	float h = clamp( 0.16 + 0.56 * max( c1 * ( 0.55 + 0.45 * w1.z ), c2 * 0.8 ) * ( 0.4 + 0.8 * blade ) + 0.3 * ( m - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( h - 0.42 ) * vec3( 0.66, 0.6, 0.34 );
	col += ( w1.z - 0.5 ) * vec3( 0.12, 0.05, - 0.03 ) * c1 + ( m - 0.5 ) * vec3( 0.1, 0.12, 0.06 );
	return vec4( col, h );
}
vec4 dry( vec2 uv ) {
	float m = fbm( uv, 5.0, 31.0 );
	vec3 wc = wor( uv, 9.0, 32.0 );
	float crack = ( 1.0 - smoothstep( 0.0, 0.045, wc.y - wc.x ) ) * smoothstep( 0.35, 0.6, fbm( uv, 4.0, 33.0 ) );
	vec3 wt = wor( uv, 30.0, 34.0 );
	float tuft = ( 1.0 - smoothstep( 0.1, 0.62, wt.x ) ) * step( 0.42, wt.z );
	float st = vn( uv * vec2( 200.0, 30.0 ), vec2( 200.0, 30.0 ), 35.0 ), st2 = vn( uv * vec2( 30.0, 200.0 ), vec2( 30.0, 200.0 ), 36.0 );
	float straw = tuft * ( 0.4 + 0.9 * mix( st, st2, step( 0.7, wt.z ) ) );
	vec3 wp = wor( uv, 80.0, 37.0 );
	float peb = ( 1.0 - smoothstep( 0.12, 0.3, wp.x ) ) * step( 0.78, wp.z );
	float grain = vn( uv * 256.0, vec2( 256.0 ), 38.0 );
	float h = clamp( 0.3 + 0.16 * ( m - 0.5 ) + 0.42 * straw + 0.35 * peb - 0.3 * crack + 0.08 * ( grain - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( m - 0.5 ) * vec3( 0.2, 0.18, 0.14 ) + straw * vec3( 0.17, 0.15, 0.02 ) + peb * ( wp.z - 0.86 ) * 1.2 - crack * 0.2 + ( grain - 0.5 ) * 0.08;
	return vec4( col, h );
}
vec4 soil( vec2 uv ) {
	vec3 w1 = wor( uv, 34.0, 41.0 ), w2 = wor( uv, 85.0, 42.0 );
	float clod = sqrt( clamp( 1.0 - w1.x * 1.45, 0.0, 1.0 ) ) * ( 0.5 + 0.5 * w1.z );
	float crumb = sqrt( clamp( 1.0 - w2.x * 1.5, 0.0, 1.0 ) ) * ( 0.4 + 0.6 * w2.z );
	float m = fbm( uv, 7.0, 43.0 );
	float h = clamp( 0.12 + 0.55 * clod + 0.22 * crumb + 0.2 * ( m - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( h - 0.42 ) * vec3( 0.5, 0.46, 0.4 ) + ( w1.z - 0.5 ) * vec3( 0.1, 0.04, 0.0 ) * clod + ( m - 0.5 ) * vec3( 0.14, 0.12, 0.1 );
	return vec4( col, h );
}
vec4 sand( vec2 uv ) {
	float warp = fbm( uv, 3.0, 51.0 ), pat = smoothstep( 0.3, 0.62, fbm( uv + 0.37, 3.0, 52.0 ) );
	float r = pow( 0.5 + 0.5 * sin( ( uv.x * 21.0 + uv.y * 3.0 + warp * 2.4 ) * 6.2832 ), 1.7 );
	float grain = vn( uv * 256.0, vec2( 256.0 ), 53.0 ), g2 = vn( uv * 128.0, vec2( 128.0 ), 54.0 );
	float m = fbm( uv, 6.0, 55.0 );
	float h = clamp( 0.3 + 0.42 * r * pat + 0.16 * ( m - 0.5 ) + 0.1 * ( grain - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( r * pat - 0.3 ) * vec3( 0.14, 0.13, 0.1 ) + ( m - 0.5 ) * vec3( 0.1, 0.09, 0.07 ) + ( grain - 0.5 ) * 0.1 + step( 0.93, g2 * grain * 1.6 ) * 0.1;
	return vec4( col, h );
}
vec4 gravel( vec2 uv ) {
	vec3 w1 = wor( uv, 30.0, 61.0 ), w2 = wor( uv, 74.0, 62.0 );
	float s1 = sqrt( clamp( 1.0 - w1.x * w1.x * 5.2, 0.0, 1.0 ) ) * step( 0.22, w1.z );
	float s2 = sqrt( clamp( 1.0 - w2.x * w2.x * 4.6, 0.0, 1.0 ) );
	float m = fbm( uv, 6.0, 63.0 );
	float h = clamp( max( s1 * ( 0.62 + 0.38 * w1.z ), s2 * 0.46 ) + 0.1 * ( m - 0.5 ), 0.0, 1.0 );
	float tone = mix( w2.z, w1.z, step( 0.001, s1 ) );
	vec3 col = vec3( 0.5 ) + ( tone - 0.5 ) * vec3( 0.42, 0.4, 0.38 ) * step( 0.02, max( s1, s2 ) ) + ( h - 0.5 ) * 0.3 + ( m - 0.5 ) * 0.08;
	col += ( w1.z - 0.5 ) * vec3( 0.08, 0.0, - 0.06 ) * s1;
	return vec4( col, h );
}
vec4 rock( vec2 uv ) {
	vec3 w1 = wor( uv + 0.11 * vec2( fbm( uv, 4.0, 71.0 ), fbm( uv, 4.0, 72.0 ) ), 6.0, 73.0 );
	float crack = 1.0 - smoothstep( 0.0, 0.05, w1.y - w1.x );
	vec3 w2 = wor( uv, 17.0, 74.0 );
	float crack2 = ( 1.0 - smoothstep( 0.0, 0.035, w2.y - w2.x ) ) * 0.5;
	float rdg = 1.0 - abs( 2.0 * fbm( uv, 8.0, 75.0 ) - 1.0 );
	float m = fbm( uv, 5.0, 76.0 ), grain = vn( uv * 256.0, vec2( 256.0 ), 77.0 );
	float h = clamp( 0.36 + 0.28 * w1.z + 0.22 * ( rdg - 0.5 ) + 0.1 * ( m - 0.5 ) - 0.42 * crack - 0.2 * crack2 + 0.05 * ( grain - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( w1.z - 0.5 ) * 0.2 + ( rdg - 0.6 ) * 0.22 + ( m - 0.5 ) * vec3( 0.16, 0.14, 0.12 ) - crack * 0.22 - crack2 * 0.1 + ( grain - 0.5 ) * 0.08;
	col += smoothstep( 0.62, 0.8, fbm( uv + 0.5, 6.0, 78.0 ) ) * vec3( - 0.03, 0.03, - 0.05 );
	return vec4( col, h );
}
vec4 asphalt( vec2 uv ) {
	float g1 = vn( uv * 256.0, vec2( 256.0 ), 81.0 ), g2 = vn( uv * 170.0, vec2( 170.0 ), 82.0 );
	vec3 w = wor( uv, 110.0, 83.0 );
	float stone = ( 1.0 - smoothstep( 0.15, 0.42, w.x ) ) * step( 0.55, w.z );
	vec3 wc = wor( uv + 0.05 * fbm( uv, 5.0, 84.0 ), 4.0, 85.0 );
	float crack = ( 1.0 - smoothstep( 0.0, 0.012, wc.y - wc.x ) ) * smoothstep( 0.45, 0.6, fbm( uv, 3.0, 86.0 ) );
	float m = fbm( uv, 4.0, 87.0 );
	float h = clamp( 0.5 + 0.12 * ( g1 - 0.5 ) + 0.14 * stone - 0.45 * crack + 0.06 * ( m - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( g1 - 0.5 ) * 0.14 + ( g2 - 0.5 ) * 0.08 + stone * ( w.z - 0.62 ) * 0.5 - crack * 0.3 + ( m - 0.5 ) * 0.14;
	return vec4( col, h );
}
vec4 dirt( vec2 uv ) {
	float m = fbm( uv, 6.0, 91.0 ), g = vn( uv * 256.0, vec2( 256.0 ), 92.0 ), g2 = fbm( uv, 24.0, 93.0 );
	vec3 wp = wor( uv, 52.0, 94.0 );
	float peb = sqrt( clamp( 1.0 - wp.x * wp.x * 9.0, 0.0, 1.0 ) ) * step( 0.72, wp.z );
	vec3 wc = wor( uv, 13.0, 95.0 );
	float crack = ( 1.0 - smoothstep( 0.0, 0.03, wc.y - wc.x ) ) * smoothstep( 0.5, 0.7, fbm( uv, 4.0, 96.0 ) ) * 0.6;
	float h = clamp( 0.38 + 0.2 * ( g2 - 0.5 ) + 0.14 * ( m - 0.5 ) + 0.45 * peb - 0.25 * crack + 0.06 * ( g - 0.5 ), 0.0, 1.0 );
	vec3 col = vec3( 0.5 ) + ( g2 - 0.5 ) * 0.16 + ( m - 0.5 ) * vec3( 0.14, 0.12, 0.1 ) + peb * ( wp.z - 0.8 ) * 1.1 - crack * 0.16 + ( g - 0.5 ) * 0.07;
	return vec4( col, h );
}
vec4 layer( vec2 uv ) {
	if ( uLayer == 0 ) return grass( uv );
	if ( uLayer == 1 ) return dry( uv );
	if ( uLayer == 2 ) return soil( uv );
	if ( uLayer == 3 ) return sand( uv );
	if ( uLayer == 4 ) return gravel( uv );
	if ( uLayer == 5 ) return rock( uv );
	if ( uLayer == 6 ) return asphalt( uv );
	return dirt( uv );
}
void main() {
	vec4 c = layer( vUv );
	if ( uOut == 0 ) { gl_FragColor = vec4( clamp( c.rgb, 0.0, 1.0 ), c.a ); return; }
	const float e = 1.0 / 512.0;
	float hx = layer( vUv + vec2( e, 0.0 ) ).a, hz = layer( vUv + vec2( 0.0, e ) ).a;
	vec2 sl = vec2( c.a - hx, c.a - hz ) * ( 512.0 / 48.0 );              // 1.0 = a full height step over 1/48 of the tile
	gl_FragColor = vec4( clamp( sl * 0.5 + 0.5, 0.0, 1.0 ), 0.5 + 0.5 * smoothstep( 0.02, 0.6, c.a ), c.a );
}
`;

export function createDetailTextures(renderer, size, anisotropy) {
  const mk = () => {
    const rt = new THREE.WebGLArrayRenderTarget(size, size, DETAIL_LAYERS, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
    const t = rt.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = false; t.anisotropy = anisotropy || 1; t.colorSpace = THREE.NoColorSpace;
    return rt;
  };
  const rtA = mk(), rtN = mk();
  const mat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: GEN_FRAG, uniforms: { uLayer: { value: 0 }, uOut: { value: 0 } }, depthTest: false, depthWrite: false });
  mat.toneMapped = false;
  const fs = new FullScreen();
  const prev = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
  renderer.autoClear = false;
  for (let o = 0; o < 2; o++) {
    const rt = o ? rtN : rtA; mat.uniforms.uOut.value = o;
    for (let l = 0; l < DETAIL_LAYERS; l++) {
      mat.uniforms.uLayer.value = l;
      if (l === DETAIL_LAYERS - 1) rt.texture.generateMipmaps = true;        // build the mip chain once, after the last layer
      fs.mesh.material = mat; renderer.setRenderTarget(rt, l); renderer.render(fs.scene, fs.cam);
    }
  }
  renderer.setRenderTarget(prev); renderer.autoClear = prevAuto;
  mat.dispose(); fs.dispose();
  return { texA: rtA.texture, texN: rtN.texture, size, dispose() { rtA.dispose(); rtN.dispose(); } };
}
