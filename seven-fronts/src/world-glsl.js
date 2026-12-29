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

// ------------------------------------------------------------------ practical lights
// One light-pool texture (321^2, 1 u texels over [-40, 280]) is read once per pixel by ground, units and plants (wLamps), so any
// number of lights costs nothing more on the graphics card. world.js hands over the pools baked with the terrain (street lamps,
// floodlit sites); on top of them come the pools of buildings (setBaseLights) and of vehicle headlights (setMovingLights).
// A value v is stored as v * 127.5; wLampP.x scales it to irradiance (7.5 at full night).
const LN = 321, LX0 = -40;
const LAMP_WARM = [1.0, 0.70, 0.38], LAMP_FOE = [1.0, 0.52, 0.24], LAMP_CIV = [1.0, 0.62, 0.30], LAMP_HEAD = [1.0, 0.92, 0.74];
const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
let FIELD = null;
const hash01 = (a, b) => { let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ 0x9e3779b9, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
function stampPool(acc, x, z, rx, rz, cs, sn, col, k) {
  // elliptic pool, falloff (1 - d^2)^2, long axis rx along (cs, sn); evaluated at the texel centres so that moving pools glide
  const R = Math.max(rx, rz), i0 = Math.max(0, Math.floor(x - R - LX0)), i1 = Math.min(LN - 1, Math.ceil(x + R - LX0)), j0 = Math.max(0, Math.floor(z - R - LX0)), j1 = Math.min(LN - 1, Math.ceil(z + R - LX0));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const dx = LX0 + i - x, dz = LX0 + j - z, u = (dx * cs + dz * sn) / rx, v = (-dx * sn + dz * cs) / rz, d2 = u * u + v * v;
    if (d2 >= 1) continue;
    const f = (1 - d2) * (1 - d2) * k, o = (j * LN + i) * 3;
    acc[o] += col[0] * f; acc[o + 1] += col[1] * f; acc[o + 2] += col[2] * f;
  }
}
function stampBeam(acc, x, z, dx, dz, col, k) {
  // headlights: a pool that starts at the nose of the vehicle, widens and fades ahead of it
  const A0 = 1.2, L = 9.5, R = L + A0 + 1, i0 = Math.max(0, Math.floor(x - R - LX0)), i1 = Math.min(LN - 1, Math.ceil(x + R - LX0)), j0 = Math.max(0, Math.floor(z - R - LX0)), j1 = Math.min(LN - 1, Math.ceil(z + R - LX0));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const ex = LX0 + i - x, ez = LX0 + j - z, t = (ex * dx + ez * dz - A0) / L;
    if (t <= 0 || t >= 1) continue;
    const w = 1.1 + 2.3 * t, b = (-ex * dz + ez * dx) / w, b2 = b * b;
    if (b2 >= 1) continue;
    const f = (1 - b2) * (1 - b2) * Math.min(1, t * 7) * (1 - t) * (1 - t) * k / (0.55 + 1.2 * t), o = (j * LN + i) * 3;
    acc[o] += col[0] * f; acc[o + 1] += col[1] * f; acc[o + 2] += col[2] * f;
  }
}
/** Called by the terrain material factory: takes over U.wLampTex / U.wLampP for this world. level = env.lights (0 day .. 1 night). */
export function attachLampField(U, level, owner, low) {
  if (!U || !U.wLampTex || !U.wLampP) return null;
  const src = U.wLampTex.value && U.wLampTex.value.image, acc0 = new Float32Array(LN * LN * 3);
  if (src && src.width === LN && src.height === LN && src.data) for (let i = 0; i < LN * LN; i++) { acc0[i * 3] = src.data[i * 4] / 127.5; acc0[i * 3 + 1] = src.data[i * 4 + 1] / 127.5; acc0[i * 3 + 2] = src.data[i * 4 + 2] / 127.5; }
  const data = new Uint8Array(LN * LN * 4); for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const tex = new THREE.DataTexture(data, LN, LN, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false;
  const F = {
    U, tex, level: Math.max(0, +level || 0), acc0, acc1: new Float32Array(acc0), acc2: new Float32Array(LN * LN * 3), moving: 0, stamp: 0,
    base: [], points: [], sprites: null, heightAt: null, on: true, low: !!low,
    write(acc) { for (let i = 0, o = 0; i < LN * LN; i++, o += 4) { const p = i * 3; data[o] = Math.min(255, acc[p] * 127.5 + 0.5); data[o + 1] = Math.min(255, acc[p + 1] * 127.5 + 0.5); data[o + 2] = Math.min(255, acc[p + 2] * 127.5 + 0.5); } tex.needsUpdate = true; },
    dispose() { tex.dispose(); F.on = false; if (FIELD === F) FIELD = null; },
  };
  F.write(F.acc1);
  U.wLampTex.value = tex; U.wLampP.value.x = 7.5 * F.level;
  if (owner && owner.addEventListener) owner.addEventListener('dispose', () => F.dispose());
  FIELD = F;
  if (typeof window !== 'undefined' && window.__dev) window.__lights = { setBaseLights, setMovingLights, modelLamps, field: () => FIELD };
  return F;
}
export const lampField = () => FIELD;
/**
 * Lights of the bases. list: one entry per standing building that should be lit. Simulation entities can be passed as they are;
 * only these fields are read:
 *   x, z        centre;  y  ground height there (the terrain's when absent);  r  footprint radius in world units
 *   team        0 own: warm white, 1 enemy: amber, anything else (or def.civ / def.neutral): a dim civil light
 *   lamps       optional [[x, y, z], ...] lamp heads in the model space of the building (at most 6 are used); with
 *   rot         its rotation about the vertical in radians (h of a simulation entity is read when rot is absent).
 *               Without lamps, one to three lamps are put on the rim of the footprint.
 *   light       optional brightness (1);  lightColor  optional [r, g, b]
 * Replaces the previous list; call it when a building is finished, destroyed, switched off, or becomes known / unknown to
 * the player. Returns the number of lamps. Does nothing by day (env.lights 0).
 */
export function setBaseLights(list) {
  const F = FIELD; if (!F || !F.on) return 0;
  F.base = Array.isArray(list) ? list : [];
  F.acc1.set(F.acc0); F.points.length = 0;
  if (F.level > 0) for (const b of F.base) {
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
    const civ = (b.team !== 0 && b.team !== 1) || !!(b.def && (b.def.civ || b.def.neutral)), r = Math.min(14, Math.max(1.5, fin(b.r, 3))), k = Math.max(0, fin(b.light, 1)) * (civ ? 0.55 : 1);
    const lc = b.lightColor, col = Array.isArray(lc) && lc.length >= 3 && Number.isFinite(lc[0] + lc[1] + lc[2]) ? lc : civ ? LAMP_CIV : b.team ? LAMP_FOE : LAMP_WARM;
    if (!(k > 0)) continue;
    // a wide soft pool around the building, and a brighter one under each lamp
    stampPool(F.acc1, b.x, b.z, r + 6.5, r + 6.5, 1, 0, col, 0.15 * k);
    const own = Array.isArray(b.lamps) ? b.lamps.filter((q) => q && Number.isFinite(q[0] + q[1] + q[2])).slice(0, 6) : [];
    if (own.length) {
      // the lamps the model has: pools under them, halos on them
      const rot = fin(b.rot, fin(b.h, 0)), cs = Math.cos(rot), sn = Math.sin(rot), kk = k * Math.min(1, 2.2 / own.length + 0.25);
      for (const q of own) {
        const lx = b.x + q[0] * cs + q[2] * sn, lz = b.z - q[0] * sn + q[2] * cs, pr = Math.min(7.5, 2.4 + 1.05 * Math.max(0, q[1]));
        stampPool(F.acc1, lx, lz, pr, pr, 1, 0, col, 0.62 * kk);
        F.points.push(lx, fin(b.y, F.heightAt ? fin(F.heightAt(b.x, b.z), 0) : 0) + q[1], lz, col[0], col[1], col[2], kk);
      }
      continue;
    }
    const n = civ || r < 3.2 ? 1 : r < 6.5 ? 2 : 3, a0 = hash01(Math.round(b.x * 4), Math.round(b.z * 4)) * 6.2832;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 6.2832 / n + (hash01(Math.round(b.x * 4) + i, 7) - 0.5) * 0.7, d = r * 0.92, lx = b.x + Math.cos(a) * d, lz = b.z + Math.sin(a) * d;
      stampPool(F.acc1, lx, lz, 5.2, 5.2, 1, 0, col, 0.62 * k);
      const gy = fin(b.y, F.heightAt ? fin(F.heightAt(lx, lz), 0) : 0);
      F.points.push(lx, gy + 2.5 + Math.min(1.6, r * 0.16), lz, col[0], col[1], col[2], k);
    }
  }
  if (F.sprites) F.sprites.set(F.points, F.level);
  if (F.moving) composeMoving(F, F.lastMoving); else F.write(F.acc1);
  return F.points.length / 7;
}
/**
 * The lamps a model has: lamp lenses are the faces whose glow attribute is 0.85 or more (the white lamps of the building kit;
 * status lights and lit signs are weaker). nodes: [{ pos: [x, y, z], geo }] or [{ pos, lods: [geo, ...] }] as buildModel and the
 * view's render models have them. Returns [[x, y, z], ...] in model space, highest first, at most max: the lamps field of a
 * setBaseLights entry. Work it out once per model, not per frame.
 */
export function modelLamps(nodes, max = 6) {
  const cl = [];
  for (const n of nodes || []) {
    const geo = n && (n.geo || (n.lods && n.lods[0])), at = geo && geo.attributes; if (!at || !at.glow || !at.position) continue;
    const g = at.glow, p = at.position, o = n.pos || [0, 0, 0];
    for (let i = 0; i < g.count; i++) {
      if (Math.abs(g.getX(i)) < 0.85) continue;
      const x = p.getX(i) + o[0], y = p.getY(i) + o[1], z = p.getZ(i) + o[2];
      let c = null; for (const q of cl) if (Math.hypot(q[0] / q[3] - x, q[1] / q[3] - y, q[2] / q[3] - z) < 0.7) { c = q; break; }
      if (!c) cl.push(c = [0, 0, 0, 0]); c[0] += x; c[1] += y; c[2] += z; c[3]++;
    }
  }
  return cl.map((q) => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]).filter((q) => q[1] > 0.9 && Number.isFinite(q[0] + q[1] + q[2])).sort((a, b) => b[1] - a[1]).slice(0, max);
}
function composeMoving(F, arr) {
  F.acc2.set(F.acc1);
  const n = arr ? Math.floor(arr.length / 4) : 0;
  for (let i = 0; i < n; i++) {
    const x = arr[i * 4], z = arr[i * 4 + 1]; let dx = arr[i * 4 + 2], dz = arr[i * 4 + 3]; const l = Math.hypot(dx, dz);
    if (!Number.isFinite(x + z) || !(l > 1e-6)) continue;
    stampBeam(F.acc2, x, z, dx / l, dz / l, LAMP_HEAD, 0.6);
  }
  F.write(n ? F.acc2 : F.acc1); F.moving = n; F.lastMoving = n ? arr : null;
}
/**
 * Headlights. arr: flat [x, z, dirX, dirZ, ...] (array or Float32Array), one group per vehicle with its lights on; replaces the
 * previous set. Meant to be called from the frame loop while it is dark: it rewrites the 321^2 texture on the processor (a
 * fraction of a millisecond) at most 20 times a second and costs nothing per pixel. Pass an empty array to switch all of them
 * off. Does nothing by day, and nothing on the low tier.
 */
export function setMovingLights(arr) {
  const F = FIELD; if (!F || !F.on || F.low || !(F.level > 0)) return;
  const n = arr ? Math.floor(arr.length / 4) : 0;
  if (!n && !F.moving) return;
  const t = typeof performance !== 'undefined' ? performance.now() : 0;
  if (n && F.moving && t - F.stamp < 48) return;
  F.stamp = t; composeMoving(F, arr);
}

// the lamps themselves: small additive discs with a halo, one instanced draw call
const LAMP_VERT = /* glsl */`
attribute vec4 aL;              // lamp position, size
attribute vec4 aC;              // colour, brightness
varying vec2 vQ; varying vec4 vC; varying vec3 vWPos;
void main() {
	vQ = position.xy; vC = aC; vWPos = aL.xyz;
	vec4 mv = viewMatrix * vec4( aL.xyz, 1.0 );
	mv.xy += position.xy * aL.w;
	gl_Position = projectionMatrix * mv;
}
`;
const LAMP_FRAG = /* glsl */`
varying vec2 vQ; varying vec4 vC; varying vec3 vWPos;
${GLSL_COMMON}
uniform float wLampLevel;
void main() {
	float r = length( vQ ); if ( r >= 1.0 ) discard;
	float core = 1.0 - smoothstep( 0.0, 0.13, r ), halo = ( 1.0 - r ) * ( 1.0 - r ); halo *= halo;
	vec2 fw = texture2D( wFogTex, vWPos.xz * ( 1.0 / 240.0 ) ).rg;                  // full where we see now, a glimmer where we have been
	float see = mix( 1.0, max( smoothstep( 0.25, 0.75, fw.r ), fw.g * 0.22 ), wFowP.w );
	vec3 col = vC.rgb * ( ( core * 7.0 + halo * 0.7 ) * vC.a * wLampLevel * see );
	gl_FragColor = vec4( col, 0.0 );
}
`;
export function createLampSprites(U, max = 384) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
  const aL = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aC = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  aL.setUsage(THREE.DynamicDrawUsage); aC.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aL', aL); geo.setAttribute('aC', aC); geo.instanceCount = 0;
  const uniforms = { wLampLevel: { value: 0 } }; for (const k in U) uniforms[k] = U[k];
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'world-lamps'; mesh.matrixAutoUpdate = false; mesh.visible = false;
  return {
    mesh,
    set(points, level) {
      const n = Math.min(max, Math.floor(points.length / 7));
      for (let i = 0; i < n; i++) { const o = i * 7; aL.setXYZW(i, points[o], points[o + 1], points[o + 2], 0.8); aC.setXYZW(i, points[o + 3], points[o + 4], points[o + 5], points[o + 6]); }
      aL.needsUpdate = aC.needsUpdate = true; geo.instanceCount = n; uniforms.wLampLevel.value = level; mesh.visible = n > 0 && level > 0;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
