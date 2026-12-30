// HDR scene target (MSAA) -> ambient occlusion (high/ultra) -> bloom (dual filter) -> grade + ACES + vignette -> screen (+ FXAA where no MSAA).
import * as THREE from 'three';
import { FullScreen, FS_VERT } from './world-glsl.js';

const DOWN_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform vec4 uP;                // threshold, knee, clamp, unused
vec3 S( vec2 o ) { vec3 c = texture2D( tSrc, vUv + o * uTexel ).rgb; return dot( c, vec3( 1.0 ) ) >= 0.0 ? clamp( c, 0.0, uP.z ) : vec3( 0.0 ); }      // one invalid pixel must not spread through the glow
float kw( vec3 c ) { return 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
void main() {
	vec3 a = S( vec2( - 2.0, 2.0 ) ), b = S( vec2( 0.0, 2.0 ) ), c = S( vec2( 2.0, 2.0 ) );
	vec3 d = S( vec2( - 2.0, 0.0 ) ), e = S( vec2( 0.0, 0.0 ) ), f = S( vec2( 2.0, 0.0 ) );
	vec3 g = S( vec2( - 2.0, - 2.0 ) ), h = S( vec2( 0.0, - 2.0 ) ), i = S( vec2( 2.0, - 2.0 ) );
	vec3 j = S( vec2( - 1.0, 1.0 ) ), k = S( vec2( 1.0, 1.0 ) ), l = S( vec2( - 1.0, - 1.0 ) ), m = S( vec2( 1.0, - 1.0 ) );
#ifdef FIRST
	// partial Karis average kills fireflies, then a soft-knee threshold
	vec3 g0 = ( j + k + l + m ) * 0.25, g1 = ( a + b + d + e ) * 0.25, g2 = ( b + c + e + f ) * 0.25, g3 = ( d + e + g + h ) * 0.25, g4 = ( e + f + h + i ) * 0.25;
	float w0 = 0.5 * kw( g0 ), w1 = 0.125 * kw( g1 ), w2 = 0.125 * kw( g2 ), w3 = 0.125 * kw( g3 ), w4 = 0.125 * kw( g4 );
	vec3 col = ( g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4 ) / ( w0 + w1 + w2 + w3 + w4 );
	float br = max( col.r, max( col.g, col.b ) );
	float soft = clamp( br - uP.x + uP.y, 0.0, 2.0 * uP.y ); soft = soft * soft / ( 4.0 * uP.y + 1e-4 );
	col *= max( soft, br - uP.x ) / max( br, 1e-4 );
#else
	vec3 col = e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + k + l + m ) * 0.125;
#endif
	gl_FragColor = vec4( max( col, vec3( 0.0 ) ), 1.0 );
}
`;
const UP_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;         // smaller level (already accumulated)
uniform sampler2D tAdd;         // this level's downsample
uniform vec2 uTexel;            // texel of tSrc
uniform vec4 uP;                // radius, weight of this level, unused
void main() {
	vec2 r = uTexel * uP.x;
	vec3 c = texture2D( tSrc, vUv ).rgb * 4.0;
	c += ( texture2D( tSrc, vUv + vec2( r.x, 0.0 ) ).rgb + texture2D( tSrc, vUv - vec2( r.x, 0.0 ) ).rgb + texture2D( tSrc, vUv + vec2( 0.0, r.y ) ).rgb + texture2D( tSrc, vUv - vec2( 0.0, r.y ) ).rgb ) * 2.0;
	c += texture2D( tSrc, vUv + r ).rgb + texture2D( tSrc, vUv - r ).rgb + texture2D( tSrc, vUv + vec2( r.x, - r.y ) ).rgb + texture2D( tSrc, vUv + vec2( - r.x, r.y ) ).rgb;
	gl_FragColor = vec4( c * ( 1.0 / 16.0 ) + texture2D( tAdd, vUv ).rgb * uP.y, 1.0 );
}
`;

// ground-truth-style horizon AO, two slices per pixel rotated on a 4x4 pattern, view-space positions from depth
const AO_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec4 uProj;             // near, far, tan(fov/2)*aspect, tan(fov/2)
uniform vec4 uAO;               // world radius, intensity, 1/width, 1/height
uniform vec2 uFull;             // size of the depth texture
float viewZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return uProj.x * uProj.y / ( uProj.y - d * ( uProj.y - uProj.x ) ); }
// always reconstruct from the centre of a real depth texel (the AO target may be half resolution)
vec3 vpos( vec2 uv ) { uv = ( floor( uv * uFull ) + 0.5 ) / uFull; float z = viewZ( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uProj.zw * z, - z ); }
void main() {
	float d0 = texture2D( tDepth, vUv ).x;
	if ( d0 >= 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; }
	vec3 P = vpos( vUv );
	vec2 px = max( uAO.zw, 1.0 / uFull );
	// normal from depth, picking the closer neighbour on each axis (keeps edges clean)
	vec3 l = vpos( vUv - vec2( px.x, 0.0 ) ), r = vpos( vUv + vec2( px.x, 0.0 ) ), u = vpos( vUv + vec2( 0.0, px.y ) ), dn = vpos( vUv - vec2( 0.0, px.y ) );
	vec3 dx = abs( l.z - P.z ) < abs( r.z - P.z ) ? P - l : r - P;
	vec3 dy = abs( dn.z - P.z ) < abs( u.z - P.z ) ? P - dn : u - P;
	vec3 N = normalize( cross( dx, dy ) );
	vec3 V = normalize( - P );
	float rpx = uAO.x / ( - P.z * uProj.w * 2.0 * uAO.w );                 // radius in pixels
	rpx = clamp( rpx, 3.0, 64.0 );
	vec2 fc = floor( gl_FragCoord.xy );
	float jit = fract( 52.9829189 * fract( dot( fc, vec2( 0.06711056, 0.00583715 ) ) ) );
	float rot = fract( ( mod( fc.x, 4.0 ) * 4.0 + mod( fc.y, 4.0 ) ) * 0.0625 + jit * 0.25 );
	float ao = 0.0;
	for ( int s = 0; s < W_SLICES; s ++ ) {
		float phi = ( float( s ) + rot ) * 3.14159265 / float( W_SLICES );
		vec2 dir = vec2( cos( phi ), sin( phi ) );
		vec3 sdir = vec3( dir, 0.0 );
		vec3 axis = normalize( cross( sdir, V ) );
		vec3 pn = N - axis * dot( N, axis ); float pl = length( pn ) + 1e-5;
		vec3 ort = cross( V, axis );
		float n = sign( dot( pn, ort ) ) * acos( clamp( dot( pn, V ) / pl, - 1.0, 1.0 ) );
		float h1 = - 1.0, h2 = - 1.0;
		for ( int k = 1; k <= W_STEPS; k ++ ) {
			float t = ( float( k ) - 0.5 + jit * 0.5 ) / float( W_STEPS ); t = t * t;
			vec2 o = dir * px * ( rpx * t + 1.0 );
			vec3 a = vpos( vUv + o ) - P, b = vpos( vUv - o ) - P;
			float la = length( a ), lb = length( b );
			float fa = clamp( 1.0 - la / ( uAO.x * 1.6 ), 0.0, 1.0 ), fb = clamp( 1.0 - lb / ( uAO.x * 1.6 ), 0.0, 1.0 );
			h1 = max( h1, mix( - 1.0, dot( a, V ) / ( la + 1e-5 ), fa ) );
			h2 = max( h2, mix( - 1.0, dot( b, V ) / ( lb + 1e-5 ), fb ) );
		}
		// h1 is the horizon on the + side of the slice (where the normal's angle n is positive), h2 on the - side
		float a1 = n + max( - acos( h2 ) - n, - 1.5707963 ), a2 = n + min( acos( h1 ) - n, 1.5707963 );
		float sn = sin( n ), cn = cos( n );
		ao += pl * 0.25 * ( ( cn + 2.0 * a1 * sn - cos( 2.0 * a1 - n ) ) + ( cn + 2.0 * a2 * sn - cos( 2.0 * a2 - n ) ) );
	}
	ao = clamp( ao / float( W_SLICES ), 0.0, 1.0 );
	gl_FragColor = vec4( ao, viewZ( vUv ) / uProj.y, 0.0, 1.0 );
}
`;
// depth-aware 4x4 box (the AO pattern repeats every 4 px)
const AO_BLUR_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tAO;
uniform vec2 uTexel;
void main() {
	vec2 c0 = texture2D( tAO, vUv ).rg; float sum = 0.0, w = 0.0;
	for ( int y = - 2; y < 2; y ++ ) for ( int x = - 2; x < 2; x ++ ) {
		vec2 s = texture2D( tAO, vUv + ( vec2( float( x ), float( y ) ) + 0.5 ) * uTexel ).rg;
		float k = max( 0.0, 1.0 - abs( s.g - c0.g ) / ( 0.0025 + c0.g * 0.03 ) );
		sum += s.r * k; w += k;
	}
	gl_FragColor = vec4( w > 0.0 ? sum / w : c0.r, c0.g, 0.0, 1.0 );
}
`;

// three's own view transforms (AgX: Blender's filmic successor); the exposure uniform is renamed because the pass sets its own
const TONE_GLSL = (THREE.ShaderChunk.tonemapping_pars_fragment || '').replace(/toneMappingExposure/g, 'wTME') + (/AgXToneMapping/.test(THREE.ShaderChunk.tonemapping_pars_fragment || '')
  ? '\nvec3 wToneMap( vec3 c ) { return AgXToneMapping( c ); }\n' : '\nvec3 wToneMap( vec3 c ) { return ACESFilmicToneMapping( c ); }\n');
const FINAL_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tAO;
uniform vec4 uA;                // bloom strength, exposure, vignette, AO intensity
uniform vec4 uB;                // saturation, contrast, flash, time
uniform vec3 uLift;
uniform vec3 uGain;
uniform vec3 uShade;            // tint of the shadows
uniform vec3 uLight;            // tint of the lights
uniform vec3 uSharp;            // texel, strength
uniform vec2 uSize;
uniform vec4 uRain;             // amount, slant, height of the picture in pixels, unused
float wDrops( vec2 p, float n, float sp, float sd ) {   // one curtain of falling drops: long thin streaks in cells of a sheared grid
	p.x += p.y * uRain.y; vec2 q = vec2( p.x * n, p.y * n * 0.075 + uB.w * sp ); float cx = floor( q.x ); q.y += fract( sin( cx * 91.7 + sd ) * 4373.1 ) * 9.0;
	vec2 id = vec2( cx, floor( q.y ) ), f = fract( q ); float r = fract( sin( dot( id, vec2( 12.9898, 78.233 ) ) + sd ) * 43758.5453 );
	return step( 0.62, r ) * smoothstep( 0.16, 0.0, abs( f.x - 0.2 - 0.6 * fract( r * 17.0 ) ) ) * smoothstep( 0.0, 0.25, f.y ) * smoothstep( 0.75, 0.3, f.y );
}
${TONE_GLSL}
void main() {
	vec3 c = texture2D( tScene, vUv ).rgb;
	if ( uSharp.z > 0.0 ) {         // the 3D picture is smaller than the screen: bring back its edges while enlarging (limited to what the neighbours hold: no halos)
		vec3 n1 = texture2D( tScene, vUv + vec2( uSharp.x, 0.0 ) ).rgb, n2 = texture2D( tScene, vUv - vec2( uSharp.x, 0.0 ) ).rgb, n3 = texture2D( tScene, vUv + vec2( 0.0, uSharp.y ) ).rgb, n4 = texture2D( tScene, vUv - vec2( 0.0, uSharp.y ) ).rgb;
		vec3 lo = min( c, min( min( n1, n2 ), min( n3, n4 ) ) ), hi = max( c, max( max( n1, n2 ), max( n3, n4 ) ) );
		c = clamp( c + ( c - 0.25 * ( n1 + n2 + n3 + n4 ) ) * uSharp.z, lo * 0.92, hi * 1.08 );
	}
	if ( ! ( dot( c, vec3( 1.0 ) ) >= 0.0 ) ) c = vec3( 0.0 );
#ifdef W_AO
	float ao = texture2D( tAO, vUv ).r;
	float lum = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c *= pow( max( ao, 0.001 ), 1.7 * uA.w * ( 1.0 - smoothstep( 0.9, 2.5, lum ) ) );         // a firmer contact shade; emitters are not occluded
#endif
#ifdef W_BLOOM
	c += texture2D( tBloom, vUv ).rgb * uA.x;
#endif
	c *= uA.y * ( 1.0 + uB.z * 0.6 );
	// filmic view transform: highlights roll off and lose saturation the way they do on film, hues stay put
	c = wToneMap( c );
	// restrained look on top: saturation, contrast around mid grey, lift / gain
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = mix( vec3( l ), c, uB.x );
	c = pow( max( c, 0.0 ) / 0.36, vec3( uB.y ) ) * 0.36;      // pivot above mid grey: shadows deepen, bright ground keeps its place
	c = c * uGain * mix( uShade, uLight, smoothstep( 0.06, 0.55, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ) + uLift * ( 1.0 - c );
	vec2 q = vUv - 0.5; q.x *= 0.82;
	c *= mix( 1.0, smoothstep( 0.92, 0.2, length( q ) * 1.25 ), uA.z );
	if ( uRain.x > 0.01 ) {
		vec2 p = vUv * vec2( uSize.x / uSize.y, 1.0 );
		float d = wDrops( p, 58.0, 2.6, 1.0 ) * 0.5 + wDrops( p, 105.0, 2.1, 5.0 ) * 0.36 + wDrops( p, 170.0, 1.7, 9.0 ) * 0.26;
		c += ( 0.1 + 0.5 * c ) * d * uRain.x * vec3( 0.86, 0.95, 1.06 ) * 0.62;
	}
	c = clamp( c, 0.0, 1.0 );
#ifdef W_LUMA
	// plain 8-bit target feeding the anti-aliasing pass: encode here, luma in alpha
	gl_FragColor = vec4( mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ), 1.0 );
#else
	gl_FragColor = vec4( c, 1.0 );
	#include <colorspace_fragment>
#endif
	float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
	gl_FragColor.rgb += ( n - 0.5 ) / 255.0;
#ifdef W_LUMA
	gl_FragColor.a = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
#endif
}
`;
// compact edge-directed anti-aliasing for the tiers without MSAA (luma in alpha)
const FXAA_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
	vec4 m = texture2D( tSrc, vUv );
	vec4 cN = texture2D( tSrc, vUv + vec2( 0.0, uTexel.y ) ), cS = texture2D( tSrc, vUv - vec2( 0.0, uTexel.y ) ), cE = texture2D( tSrc, vUv + vec2( uTexel.x, 0.0 ) ), cW = texture2D( tSrc, vUv - vec2( uTexel.x, 0.0 ) );
	float lN = cN.a, lS = cS.a, lE = cE.a, lW = cW.a;
	// the same taps sharpen what is not an edge: ground, walls and water stay crisp at a reduced render scale
	vec3 crisp = clamp( m.rgb + ( m.rgb - 0.25 * ( cN.rgb + cS.rgb + cE.rgb + cW.rgb ) ) * 0.55, 0.0, 1.0 );
	float lMin = min( m.a, min( min( lN, lS ), min( lE, lW ) ) ), lMax = max( m.a, max( max( lN, lS ), max( lE, lW ) ) );
	float range = lMax - lMin;
	if ( range < max( 0.035, lMax * 0.11 ) ) { gl_FragColor = vec4( crisp, 1.0 ); return; }
	float lNW = texture2D( tSrc, vUv + vec2( - uTexel.x, uTexel.y ) ).a, lNE = texture2D( tSrc, vUv + uTexel ).a;
	float lSW = texture2D( tSrc, vUv - uTexel ).a, lSE = texture2D( tSrc, vUv + vec2( uTexel.x, - uTexel.y ) ).a;
	vec2 dir = vec2( - ( ( lNW + lNE ) - ( lSW + lSE ) ), ( lNW + lSW ) - ( lNE + lSE ) );
	float red = max( ( lNW + lNE + lSW + lSE ) * 0.03125, 0.0078125 );
	dir = clamp( dir / ( min( abs( dir.x ), abs( dir.y ) ) + red ), - 8.0, 8.0 ) * uTexel;
	vec4 a = 0.5 * ( texture2D( tSrc, vUv + dir * ( 1.0 / 3.0 - 0.5 ) ) + texture2D( tSrc, vUv + dir * ( 2.0 / 3.0 - 0.5 ) ) );
	vec4 b = a * 0.5 + 0.25 * ( texture2D( tSrc, vUv - dir * 0.5 ) + texture2D( tSrc, vUv + dir * 0.5 ) );
	gl_FragColor = vec4( ( b.a < lMin || b.a > lMax ) ? a.rgb : b.rgb, 1.0 );
}
`;

export function createPost(renderer, tier, env) {
  const fs = new FullScreen();
  const hdrOK = renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const mk = (frag, uniforms, defines) => { const m = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false }); m.toneMapped = false; return m; };
  const LEVELS = tier.bloom ? (tier.bloom > 1 ? 6 : 5) : 0;
  const useAO = !!tier.ao && hdrOK, useFXAA = !tier.msaa && tier.fxaa !== false;
  const size = new THREE.Vector2(); let scale = 1, lean = 0, stale = false;       // share of the screen's pixels a side; lean 1: no contact shading, 2: also lighter edge smoothing
  let rtScene = null, rtLDR = null, rtAO = null, rtAO2 = null; const down = [], up = [];
  const mDownFirst = mk(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4(1.0, 0.55, 48, 0) } }, { FIRST: 1 });
  const mDown = mk(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4(0, 0, 1e4, 0) } });
  const mUp = mk(UP_FRAG, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4(1.0, 1.0, 0, 0) } });
  const g = env.grade;
  const fu = {
    tScene: { value: null }, tBloom: { value: null }, tAO: { value: null },
    uA: { value: new THREE.Vector4(env.bloom !== undefined ? env.bloom : 0.07, env.exposure, g.vig, 1.0) },
    uB: { value: new THREE.Vector4(g.sat, g.contrast, 0, 0) },
    uLift: { value: new THREE.Vector3().fromArray(g.lift) }, uGain: { value: new THREE.Vector3().fromArray(g.gain) }, uShade: { value: new THREE.Vector3().fromArray(env.shade || [1, 1, 1]) }, uLight: { value: new THREE.Vector3().fromArray(env.light || [1, 1, 1]) },
    uRain: { value: new THREE.Vector4(env.wet || 0, 0.14, 0, 0) }, uSize: { value: size }, wTME: { value: 1 }, uSharp: { value: new THREE.Vector3() },
  };
  const fdef = {}; if (LEVELS) fdef.W_BLOOM = 1; if (useAO) fdef.W_AO = 1; if (useFXAA) fdef.W_LUMA = 1;
  const mFinal = mk(FINAL_FRAG, fu, fdef);
  const mFXAA = useFXAA ? mk(FXAA_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }) : null;
  const mAO = useAO ? mk(AO_FRAG, { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uAO: { value: new THREE.Vector4(2.2, 1, 0, 0) }, uFull: { value: new THREE.Vector2(1, 1) } }, { W_SLICES: tier.ao > 1 ? 3 : 2, W_STEPS: tier.ao > 1 ? 6 : 4 }) : null;
  const mAOB = useAO ? mk(AO_BLUR_FRAG, { tAO: { value: null }, uTexel: { value: new THREE.Vector2() } }) : null;

  function free() { for (const t of [rtScene, rtLDR, rtAO, rtAO2, ...down, ...up]) if (t) t.dispose(); if (rtScene && rtScene.depthTexture) rtScene.depthTexture.dispose(); rtScene = rtLDR = rtAO = rtAO2 = null; down.length = 0; up.length = 0; }
  function alloc() {
    free(); stale = false; renderer.getDrawingBufferSize(size);
    const w = Math.max(4, Math.round(size.x * scale)), h = Math.max(4, Math.round(size.y * scale));
    if (!hdrOK) return;
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false, samples: lean > 1 ? Math.min(2, tier.msaa | 0) : tier.msaa | 0, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false };
    rtScene = new THREE.WebGLRenderTarget(w, h, opt);
    if (useAO) { const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter; rtScene.depthTexture = dt; }
    const o2 = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false };
    let bw = w, bh = h;
    for (let i = 0; i < LEVELS; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); down.push(new THREE.WebGLRenderTarget(bw, bh, o2)); if (i < LEVELS - 1) up.push(new THREE.WebGLRenderTarget(bw, bh, o2)); }
    if (useFXAA) rtLDR = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    if (useAO) {
      const aw = Math.max(2, w >> 1), ah = Math.max(2, h >> 1);
      const o3 = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false };
      rtAO = new THREE.WebGLRenderTarget(aw, ah, o3); rtAO2 = new THREE.WebGLRenderTarget(aw, ah, o3);
    }
  }
  alloc();
  const pv = new THREE.Vector2();

  function render(scene, camera, time, flash) {
    renderer.getDrawingBufferSize(pv); if (stale || pv.x !== size.x || pv.y !== size.y) alloc();
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    if (!hdrOK || !rtScene) { renderer.setRenderTarget(prevRT); renderer.render(scene, camera); return; }
    renderer.autoClear = true;
    renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
    renderer.autoClear = false;
    fu.uSharp.value.set(1 / rtScene.width, 1 / rtScene.height, useFXAA ? 0 : scale < 0.99 ? 0.5 : 0.22); fu.uA.value.w = lean ? 0 : 1;
    if (useAO && !lean) {
      const t = Math.tan(camera.fov * Math.PI / 360);
      mAO.uniforms.tDepth.value = rtScene.depthTexture; mAO.uniforms.uProj.value.set(camera.near, camera.far, t * camera.aspect, t);
      mAO.uniforms.uAO.value.set(tier.aoRadius || 2.4, 1, 1 / rtAO.width, 1 / rtAO.height); mAO.uniforms.uFull.value.set(rtScene.width, rtScene.height);
      fs.render(renderer, mAO, rtAO);
      mAOB.uniforms.tAO.value = rtAO.texture; mAOB.uniforms.uTexel.value.set(1 / rtAO.width, 1 / rtAO.height);
      fs.render(renderer, mAOB, rtAO2);
      fu.tAO.value = rtAO2.texture;
    }
    if (LEVELS) {
      let src = rtScene;
      for (let i = 0; i < LEVELS; i++) {
        const m = i === 0 ? mDownFirst : mDown; m.uniforms.tSrc.value = src.texture; m.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        fs.render(renderer, m, down[i]); src = down[i];
      }
      let low = down[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) {
        mUp.uniforms.tSrc.value = low.texture; mUp.uniforms.tAdd.value = down[i].texture; mUp.uniforms.uTexel.value.set(1 / low.width, 1 / low.height);
        fs.render(renderer, mUp, up[i]); low = up[i];
      }
      fu.tBloom.value = low.texture;
    }
    fu.tScene.value = rtScene.texture; fu.uB.value.z = flash || 0; fu.uB.value.w = time || 0;
    fu.uA.value.y = env.exposure * (renderer.toneMappingExposure || 1);
    if (useFXAA) {
      fs.render(renderer, mFinal, rtLDR);
      mFXAA.uniforms.tSrc.value = rtLDR.texture; mFXAA.uniforms.uTexel.value.set(1 / rtLDR.width, 1 / rtLDR.height);
      fs.render(renderer, mFXAA, prevRT);
    } else fs.render(renderer, mFinal, prevRT);
    renderer.setRenderTarget(prevRT); renderer.autoClear = prevAuto;
  }
  return {
    render, resize() { stale = true; }, /** k: pixels a side against the screen, l: how much to leave out */ ease(k, l = 0) { if (k === scale && l === lean) return; scale = k; lean = l; stale = true; }, uniforms: fu, hdr: hdrOK, levels: LEVELS,
    dispose() { free(); fs.dispose(); for (const m of [mDownFirst, mDown, mUp, mFinal, mFXAA, mAO, mAOB]) if (m) m.dispose(); },
  };
}
