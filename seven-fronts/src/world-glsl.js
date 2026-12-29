// Shared GLSL for every world material: baked terrain shadow, cloud shadows, fog of war, aerial haze,
// and the onBeforeCompile patcher that injects them into three.js built-in materials.
import * as THREE from 'three';

// World-space layout constants (must match world-terrain.js): heights 897^2 over [-104,344], zones 225^2, roads 641^2 over [-40,280].
export const GLSL_COMMON = /* glsl */`
#define W_UVH(xz) ( ( (xz) + 104.0 ) * ( 2.0 / 897.0 ) + 0.5 / 897.0 )
#define W_UVC(xz) ( ( (xz) + 104.0 ) * ( 0.5 / 225.0 ) + 0.5 / 225.0 )
#define W_UVR(xz) ( ( (xz) + 40.0 ) * ( 2.0 / 641.0 ) + 0.5 / 641.0 )
uniform sampler2D wHeightTex;   // R terrain height, G height of the baked sun-shadow volume above the ground
uniform sampler2D wFogTex;      // R visible now, G explored (both temporally smoothed, 120^2)
uniform sampler2D wNoiseTex;    // 256^2 tiling noise, 4 independent channels
uniform vec4 wTimeV;            // time, wetness, lightning flash, wind strength
uniform vec3 wSunDir;
uniform vec3 wHazeCol;
uniform vec3 wHazeSunCol;
uniform vec4 wHazeP;            // density, height falloff, base height, max opacity
uniform vec4 wCloudP;           // offset xz, 1/scale, strength
uniform vec4 wCloudQ;           // coverage threshold, softness, shadow strength on baked terrain shadow, unused
uniform vec4 wFowP;             // brightness explored, brightness hidden, desaturation, on/off
uniform vec3 wFowTint;
uniform vec4 wVeilP;            // sandstorm veils: strength, scale, speed, unused
uniform sampler2D wLampTex;     // baked pools of lamp light (rgb, 1 u texels over the detail window)
uniform vec4 wLampP;            // irradiance scale, unused
vec3 wLamps( vec2 xz ) { return texture2D( wLampTex, ( xz + 40.0 ) * ( 1.0 / 321.0 ) + 0.5 / 321.0 ).rgb * wLampP.x; }

float wCloud( vec3 p ) {
	vec2 q = ( p.xz + wSunDir.xz * ( ( 46.0 - p.y ) / max( wSunDir.y, 0.2 ) ) ) * wCloudP.z + wCloudP.xy;
	float n = texture2D( wNoiseTex, q ).r * 0.62 + texture2D( wNoiseTex, q * 2.63 + wCloudP.yx * 0.7 ).g * 0.38;
	return 1.0 - smoothstep( wCloudQ.x - wCloudQ.y, wCloudQ.x + wCloudQ.y, n ) * wCloudP.w;
}
// baked terrain shadow for a point on the ground
float wSunGround( vec2 xz ) {
	float d = texture2D( wHeightTex, W_UVH( xz ) ).g;
	return 1.0 - smoothstep( 0.02, 0.5, d ) * wCloudQ.z;
}
// ... and for a point anywhere above it (units, trees, water)
float wSunAt( vec3 p ) {
	vec2 hd = texture2D( wHeightTex, W_UVH( p.xz ) ).rg;
	return 1.0 - smoothstep( 0.1, 0.8, max( hd.r, 0.0 ) + hd.g - p.y ) * wCloudQ.z;
}
float wOutside( vec2 xz ) {
	vec2 o = max( max( - xz, xz - 240.0 ), 0.0 );
	return length( o );
}
vec3 wFow( vec3 col, vec3 p ) {
	// ragged, cloud-like edge instead of a drawn circle
	vec2 q = p.xz + ( texture2D( wNoiseTex, p.xz * 0.043 ).rg - 0.5 ) * 2.8;
	vec2 f = texture2D( wFogTex, q * ( 1.0 / 240.0 ) ).rg;
	float k = smoothstep( 0.0, 9.0, wOutside( p.xz ) );
	float vis = mix( f.r, 0.7, k ), expl = mix( f.g, 1.0, k );
	vis = vis * vis * ( 3.0 - 2.0 * vis );
	float b = mix( mix( wFowP.y, wFowP.x, expl ), 1.0, vis );
	float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
	// out of sight the land keeps its colours at reduced strength, as under a heavy cloud; land never seen goes almost monochrome
	float ds = ( 1.0 - vis ) * mix( 1.3, 0.62, expl ) * wFowP.z;
	col = mix( col, l * mix( vec3( 1.0 ), wFowTint, 0.5 ), min( ds, 0.9 ) );
	return mix( col, col * b, wFowP.w );
}
vec3 wHaze( vec3 col, vec3 p ) {
	vec3 v = p - cameraPosition;
	float d = length( v );
	float t = wHazeP.y * v.y;
	float integ = abs( t ) > 1e-3 ? ( 1.0 - exp( - t ) ) / t : 1.0 - 0.5 * t;
	float od = wHazeP.x * d * exp( - wHazeP.y * ( cameraPosition.y - wHazeP.z ) ) * integ;
	vec3 dir = v / max( d, 1e-3 );
	if ( wVeilP.x > 0.0 ) {
		// blowing sand: low veils drifting with the wind, sampled where the view ray meets the dust layer
		vec2 q = ( p.xz - dir.xz * 3.0 ) * wVeilP.y + wCloudP.xy * wVeilP.z;
		float n = texture2D( wNoiseTex, q ).g * 0.6 + texture2D( wNoiseTex, q * 3.1 + 0.4 ).b * 0.4;
		od += wVeilP.x * smoothstep( 0.42, 0.78, n ) * ( 0.35 + 0.004 * d );
	}
	float f = min( 1.0 - exp( - od ), wHazeP.w );
	f = max( f, smoothstep( 34.0, 100.0, wOutside( p.xz ) ) );
	float s = max( dot( dir, wSunDir ), 0.0 );
	vec3 hc = mix( wHazeCol, wHazeSunCol, s * s * s * 0.65 );
	return mix( col, hc, f );
}
`;

const VERT_PARS = /* glsl */`
varying vec3 vWPos;
uniform sampler2D wNoiseTex;
uniform vec4 wTimeV;
uniform vec4 wWindV;            // direction xz, amplitude, flutter
`;

const PROJECT = /* glsl */`
vec4 wLocal = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	wLocal = batchingMatrix * wLocal;
#endif
#ifdef USE_INSTANCING
	wLocal = instanceMatrix * wLocal;
#endif
vec4 wWorld = modelMatrix * wLocal;
//W_HOOK
vWPos = wWorld.xyz;
vec4 mvPosition = viewMatrix * wWorld;
gl_Position = projectionMatrix * mvPosition;
`;

// gentle sway for instanced vegetation: whole-plant lean + leaf flutter, phase from the instance origin
export const WIND_HOOK = /* glsl */`
#ifdef USE_INSTANCING
	vec3 wIP = ( modelMatrix * instanceMatrix[ 3 ] ).xyz;
	float wHt = max( wWorld.y - wIP.y, 0.0 );
	float wPh = dot( wIP.xz, vec2( 0.37, 0.23 ) );
	float wGust = textureLod( wNoiseTex, wIP.xz * 0.011 - wWindV.xy * wTimeV.x * 0.035, 0.0 ).r;
	float wLean = ( 0.35 + 1.3 * wGust ) * ( 0.6 + 0.4 * sin( wTimeV.x * 1.9 + wPh ) + 0.2 * sin( wTimeV.x * 3.7 + wPh * 1.7 ) );
	wWorld.xz += wWindV.xy * ( wLean * wHt * wHt * wWindV.z );
	wWorld.xyz += wWindV.w * wHt * sin( wTimeV.x * vec3( 5.3, 4.1, 6.1 ) + wWorld.zxy * vec3( 2.9, 3.7, 2.3 ) + wPh );
#endif
`;

let LIGHTS_BEGIN = null;
function lightsBegin() {
  if (LIGHTS_BEGIN) return LIGHTS_BEGIN;
  const src = THREE.ShaderChunk.lights_fragment_begin, key = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (src.indexOf(key) < 0) { console.warn('world: lights chunk layout changed, baked terrain shadows disabled'); LIGHTS_BEGIN = src; }
  else LIGHTS_BEGIN = src.replace(key, key + '\n\t\tdirectLight.color *= wSunK;');
  return LIGHTS_BEGIN;
}

const FRAG_END = /* glsl */`
	gl_FragColor.rgb = wHaze( wFow( gl_FragColor.rgb, vWPos ), vWPos );
`;

/**
 * Patch a built-in three.js material.
 *  U          shared uniform objects ({ name: { value } })
 *  o.key      program cache key (materials with the same hooks share a program)
 *  o.vertPars / o.vertBegin (after begin_vertex, object space) / o.vertWorld (world space, may move wWorld)
 *  o.fragPars / o.fragColor (after color_fragment) / o.fragNormal (replaces normal_fragment_begin)
 *  o.fragSurface (after metalnessmap_fragment, standard only) / o.fragEmissive (after emissivemap_fragment)
 *  o.fragSun  (must define float wSunK) / o.fragAfterLights / o.fragEnd (before fog of war + haze)
 *  o.noIBLDiffuse  keep only the specular part of the environment map
 */
export function patchMaterial(mat, U, o = {}) {
  mat.onBeforeCompile = (sh) => {
    for (const k in U) sh.uniforms[k] = U[k];
    if (o.uniforms) for (const k in o.uniforms) sh.uniforms[k] = o.uniforms[k];
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    vs = vs.replace('#include <common>', '#include <common>\n' + VERT_PARS + (o.vertPars || ''));
    if (o.vertBegin) vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vertBegin);
    vs = vs.replace('#include <project_vertex>', PROJECT.replace('//W_HOOK', o.vertWorld || ''));
    fs = fs.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + GLSL_COMMON + (o.fragPars || ''));
    if (o.fragColor) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.fragColor);
    if (o.fragNormal) fs = fs.replace('#include <normal_fragment_begin>', o.fragNormal);
    if (o.fragSurface) fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.fragSurface);
    if (o.fragEmissive) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.fragEmissive);
    fs = fs.replace('#include <lights_fragment_begin>', (o.fragSun || 'float wSunK = wSunAt( vWPos ) * wCloud( vWPos );') + '\n' + lightsBegin());
    if (o.noIBLDiffuse) fs = fs.replace('#include <lights_fragment_maps>', /* glsl */`
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * wEnvK;
#endif
`);
    if (o.fragAfterLights) fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + o.fragAfterLights);
    fs = fs.replace('#include <fog_fragment>', (o.fragEnd || '') + FRAG_END);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  const key = 'w:' + (o.key || '');
  mat.customProgramCacheKey = () => key;
  mat.fog = false;
  return mat;
}

// 256^2 tiling noise: R,G fbm (period 8), B finer fbm (period 16), A fine (period 32)
export function makeNoiseTexture(seed) {
  const S = 256, data = new Uint8Array(S * S * 4);
  let st = (seed | 0) ^ 0x9e3779b9;
  const rnd = () => { st = (st + 0x6D2B79F5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const acc = new Float32Array(S * S);
  const chan = [[8, 4], [8, 4], [16, 3], [32, 3]];
  for (let ch = 0; ch < 4; ch++) {
    acc.fill(0); let amp = 1, tot = 0, per = chan[ch][0];
    for (let o = 0; o < chan[ch][1]; o++, per *= 2, amp *= 0.5) {
      const lat = new Float32Array(per * per); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      const sc = per / S;
      for (let y = 0; y < S; y++) {
        const fy = y * sc, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % per) * per, yb = ((y0 + 1) % per) * per;
        for (let x = 0; x < S; x++) {
          const fx = x * sc, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % per, xb = (x0 + 1) % per;
          const a = lat[ya + xa], b = lat[ya + xb], c = lat[yb + xa], d = lat[yb + xb];
          acc[y * S + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
        }
      }
      tot += amp;
    }
    // stretch to use the whole range (fbm sums cluster around 0.5)
    let mn = 1e9, mx = -1e9; for (let i = 0; i < acc.length; i++) { const v = acc[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    const k = 255 / (mx - mn || 1);
    for (let i = 0; i < acc.length; i++) data[i * 4 + ch] = Math.round((acc[i] - mn) * k);
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}

// full-screen triangle helper for post passes and bakes
export class FullScreen {
  constructor() {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(this.geo, null); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  render(renderer, material, target) {
    this.mesh.material = material;
    renderer.setRenderTarget(target || null);
    renderer.render(this.scene, this.cam);
  }
  dispose() { this.geo.dispose(); }
}
export const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }
`;
