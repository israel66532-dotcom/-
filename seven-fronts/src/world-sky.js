// Procedural sky dome (gradient, sun, stars, thin cloud deck) and the environment map baked from it for reflections.
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vDir;
uniform float wDomeFar;
void main() {
	vDir = position;
	vec4 p = projectionMatrix * viewMatrix * vec4( cameraPosition + position * 100.0, 1.0 );
	gl_Position = mix( p, p.xyww, wDomeFar );
}
`;
const FRAG = /* glsl */`
varying vec3 vDir;
uniform sampler2D wNoiseTex;
uniform vec3 wSkyTop;
uniform vec3 wSkyHor;
uniform vec3 wHazeCol;
uniform vec3 wHazeSunCol;
uniform vec3 wGroundCol;
uniform vec3 wSunDir;
uniform vec3 wSunDisc;          // radiance of the disc
uniform vec4 wSkyP;             // stars, cloud amount, disc on/off, time
uniform vec4 wCloudP;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
void main() {
	vec3 d = normalize( vDir );
	float h = max( d.y, 0.0 );
	vec3 col = mix( wSkyHor, wSkyTop, pow( h, 0.42 ) );
	float s = max( dot( d, wSunDir ), 0.0 );
	// glow around the sun, warmer towards the horizon
	col += wSunDisc * ( pow( s, 18.0 ) * 0.004 + pow( s, 3.0 ) * 0.0012 );
	col += wSunDisc * smoothstep( 0.99972, 0.99988, s ) * wSkyP.z;
	if ( wSkyP.x > 0.0 && d.y > 0.0 ) {
		vec2 uv = d.xz / ( 0.35 + d.y ) * 70.0; vec2 id = floor( uv ), f = fract( uv ) - 0.5;
		float r = h21( id );
		float st = smoothstep( 0.12, 0.0, length( f + ( vec2( h21( id + 3.1 ), h21( id + 7.7 ) ) - 0.5 ) * 0.6 ) ) * step( 0.86, r );
		col += vec3( 0.8, 0.88, 1.0 ) * st * ( 0.3 + 0.7 * h21( id + 1.7 ) ) * wSkyP.x * smoothstep( 0.02, 0.25, d.y );
	}
	if ( wSkyP.y > 0.0 && d.y > 0.0 ) {
		vec2 uv = d.xz / ( 0.12 + d.y ) * 0.11 + wCloudP.xy * 0.6;
		float n = texture2D( wNoiseTex, uv ).r * 0.6 + texture2D( wNoiseTex, uv * 2.7 + 0.3 ).g * 0.4;
		float c = smoothstep( 0.48, 0.8, n ) * wSkyP.y * smoothstep( 0.0, 0.2, d.y );
		vec3 cc = mix( wSkyHor * 1.05, wSkyTop * 0.6 + wSkyHor * 0.7, 0.4 ) + wSunDisc * 0.0006 * pow( s, 4.0 );
		col = mix( col, cc, c * 0.75 );
	}
	vec3 hz = mix( wHazeCol, wHazeSunCol, s * s * s * 0.65 );                 // the same haze as on land and sea (wHaze), so the horizon has no seam
	// below the horizon: the haze layer, then the ground colour (matters for reflections)
	col = mix( wGroundCol, col, smoothstep( - 0.12, 0.0, d.y ) );
	col = mix( col, hz, ( 1.0 - smoothstep( 0.0, 0.16, abs( d.y ) ) ) );
	if ( d.y < 0.0 ) col = mix( col, hz, wSkyP.z );                     // in the picture itself: haze down from the horizon (not in reflections)
	gl_FragColor = vec4( col, 1.0 );
}
`;

export function createSky(renderer, U, env, groundCol) {
  const uniforms = {
    wNoiseTex: U.wNoiseTex, wSunDir: U.wSunDir, wHazeCol: U.wHazeCol, wHazeSunCol: U.wHazeSunCol, wCloudP: U.wCloudP,
    wSkyTop: { value: new THREE.Color().fromArray(env.skyTop) }, wSkyHor: { value: new THREE.Color().fromArray(env.skyHorizon) },
    wGroundCol: { value: new THREE.Color().fromArray(groundCol) },
    wSunDisc: { value: new THREE.Color(env.sun[0] * env.sunI * 9, env.sun[1] * env.sunI * 9, env.sun[2] * env.sunI * 9) },
    wSkyP: { value: new THREE.Vector4(env.stars, env.cloud, 1, 0) }, wDomeFar: { value: 1 },
  };
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'world-sky'; mesh.matrixAutoUpdate = false;

  // environment map: same dome without the hard sun disc (the direct light already gives that highlight)
  let envMap = null; const baked = [];
  function bakeEnv() {
    const sc = new THREE.Scene(); const m2 = new THREE.Mesh(geo, mat); m2.frustumCulled = false; sc.add(m2);
    uniforms.wSkyP.value.z = 0; uniforms.wDomeFar.value = 0;
    const pm = new THREE.PMREMGenerator(renderer);
    const pmremRT = pm.fromScene(sc, 0, 0.1, 400); baked.push(pmremRT);
    pm.dispose();
    uniforms.wSkyP.value.z = 1; uniforms.wDomeFar.value = 1;
    envMap = pmremRT.texture;
    return envMap;
  }
  return { mesh, uniforms, bakeEnv, get envMap() { return envMap; }, dispose() { geo.dispose(); mat.dispose(); for (const t of baked) t.dispose(); } };
}
