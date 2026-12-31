// Instanced drawing for units: one InstancedMesh per (geometry, material). The view refills the instance lists every frame
// (only what is inside the camera frustum), so 150 units cost a few dozen draw calls whatever their number. A material made by
// sidePaint() reads two more values per instance, the colours of the side: units of all sides stay in the same batch.
import * as THREE from 'three';

// Paint in the colour of a side on the model's own surfaces. Where it goes was drawn offline: alpha of the colour picture = the
// painted fields, alpha of the occlusion picture = their edge line (255 none, 64 full). The light and dark of the original paint
// (wear, stains, seams) stays in it, dust, rain and shading come on top as on the rest of the vehicle.
const PAINT_V = 'attribute vec4 aSide;\nattribute vec3 aTrim;\nvarying vec4 vSide;\nvarying vec3 vTrim;\n', PAINT_VM = 'vSide = aSide; vTrim = aTrim;\n';
const PAINT_F = 'varying vec4 vSide;\nvarying vec3 vTrim;\nuniform vec2 uSideL;\nuniform vec4 uLift;\nuniform vec4 uPunch;\nfloat sBand = 0.0;\nfloat sWorn = 1.0;\n#ifdef S_HEAD\nvarying float vCap;\n#endif\n', PAINT_FM = /* glsl */`
#ifdef USE_MAP
	{
		// from far a vehicle is a few dozen pixels: the picture is read one level finer and its light and dark are spread, so that hatches, wheels, belts and rifles stay readable
		float sFar = smoothstep( 45.0, 105.0, length( vViewPosition ) );
		if ( sFar > 0.0 ) {
			vec3 sP = texture2D( map, vMapUv, -1.1 ).rgb, sQ = texture2D( map, vMapUv, 2.6 ).rgb; float sN = dot( sP, vec3( 0.2126, 0.7152, 0.0722 ) ), sO = dot( sQ, vec3( 0.2126, 0.7152, 0.0722 ) );
			vec3 sX = sP * clamp( pow( ( sN + 0.012 ) / ( sO + 0.012 ), 0.45 ), 0.55, 1.7 ); diffuseColor.rgb *= mix( vec3( 1.0 ), ( sX + 0.004 ) / ( sampledDiffuseColor.rgb + 0.004 ), sFar );
		}
		
		// dark paint of every side a little lighter; tyres, gun bores and what is light already stay
		float sD = dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		float sG = uLift.x;
	#ifdef W_KEY
		sG /= wKeyP.x;
	#endif
		diffuseColor.rgb *= 1.0 + sG * smoothstep( 0.012, 0.045, sD ) * ( 1.0 - smoothstep( 0.16, 0.42, sD ) );
	}
	{
		// strong shapes, like a painted miniature: around the mean light of its own paint every seam, hatch and wheel gets darker and every plate lighter;
		// sun-bleached tops, deep sides, black recesses. Seen from above this is what makes a vehicle stand out of the ground
		float pN = dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), pB = dot( texture2D( map, vMapUv, 3.0 ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		float pL = max( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.001 ), pU = dot( normalize( vNormal ), normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
		float pD = clamp( pow( ( pN + 0.006 ) / ( pB + 0.006 ), uPunch.x ), 0.2, 2.4 ), pM = pow( clamp( pB / uSideL.x, 0.12, 5.0 ), 0.8 );
		float pT = clamp( pL / max( pN, 0.002 ), 0.05, 1.7 ); sWorn = min( 1.0, pT * 1.05 );      // soot of a damaged vehicle, the coat of its side
		float pA = 1.0;
	#ifdef USE_AOMAP
		pA = pow( texture2D( aoMap, vAoMapUv ).r, 1.7 );
	#endif
		vec3 pC = max( mix( vec3( 1.0 ), diffuseColor.rgb / pL, uPunch.y ), 0.0 );
		diffuseColor.rgb = min( pC * ( 0.16 * pT * pM * pD * pA * mix( uPunch.z, uPunch.w, smoothstep( 0.05, 0.8, pU ) ) ), vec3( 0.92 ) );
	}
	// from far the picture is averaged and a thin band pales into the paint beside it: there the field is drawn full and a little wider
	float sM = clamp( ( 1.0 - sampledDiffuseColor.a ) * 1.335, 0.0, 1.0 ); sM = mix( sM, smoothstep( 0.1, 0.42, sM ), smoothstep( 45.0, 105.0, length( vViewPosition ) ) );
	#ifdef S_HEAD
	sM = max( sM, 0.86 * smoothstep( 0.35, 0.65, vCap ) );      // the cap or scarf of a man without a painted helmet
	#endif
	sM *= vSide.a; sBand = sM;
	if ( sM > 0.004 ) {
		float sL = clamp( pow( max( dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / uSideL.x, 0.0 ), uSideL.y ), 0.6, 1.5 ) * sWorn;
		vec3 sC = vSide.rgb;
	#ifdef USE_AOMAP
		sC = mix( sC, vTrim, clamp( ( 1.0 - texture2D( aoMap, vAoMapUv ).a ) * 1.335, 0.0, 1.0 ) );
	#endif
		diffuseColor.rgb = mix( diffuseColor.rgb, max( mix( vec3( dot( sC, vec3( 0.3333 ) ) ), sC, 1.15 ), 0.0 ) * sL, sM * 0.98 );
	}
#endif
`;
// Light of the open sky on units: a soft fill that reaches into the shade, stronger on what faces up, and a rim on what turns from the
// eye. Its strength follows the sky and the sun of the map, so it fits day and night, and the bands of the side keep their full colour; no light and no draw call more.
const LIFT_FM = /* glsl */`
#if NUM_HEMI_LIGHTS > 0
	{
		const vec3 sW = vec3( 0.2126, 0.7152, 0.0722 );
		vec3 sK = hemisphereLights[ 0 ].skyColor; float sY = max( dot( sK, sW ), 0.001 ), sE = min( sY, 0.5 );      // rain and dusk have a bright sky and a long exposure: not more than by day
	#if NUM_DIR_LIGHTS > 0
		sE += dot( directionalLights[ 0 ].color, sW ) * 0.1;
	#endif
	#ifdef W_KEY
		sE /= wKeyP.x;      // the map lifts its units already
	#endif
		vec3 sL = mix( vec3( 1.0 ), sK / sY, 0.12 ) * ( sE * ( 1.0 - 0.75 * sBand ) );
		float sU = dot( normal, viewMatrix[ 1 ].xyz ), sR = 1.0 - clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ); sR *= sR * sqrt( sR ); float sF = smoothstep( 45.0, 105.0, length( vViewPosition ) );
		reflectedLight.indirectDiffuse += material.diffuseColor * sL * ( uLift.z * ( 0.6 + 0.4 * sU ) * ( 1.0 + 1.1 * sF ) );
		reflectedLight.indirectDiffuse += ( material.diffuseColor * 0.8 + uLift.w ) * sL * ( uLift.y * ( 1.0 + 1.3 * sF ) * sR * ( 0.55 + 0.45 * sU ) );
	}
#endif
`;
// how much a point of a man in his rest pose belongs to the cap: on the head bone (men.js: aJ, aW) and above the brow
const CAP_VM = 'vCap = 0.0; for ( int i = 0; i < 4; i ++ ) if ( abs( aJ[ i ] - uCap.x ) < 0.5 ) vCap += aW[ i ]; vCap *= smoothstep( uCap.y - 0.05, uCap.y + 0.05, position.y );\n';
/** x: how much lighter dark paint gets, y: rim, z: sky fill, w: how much of the rim does not depend on the paint. One set for all units of all sides */
export const LIFT = new THREE.Vector4(0, 1.3, .26, .03);
/** x: contrast of the paint, y: its saturation, z: brightness of sides, w: of tops */
export const PUNCH = new THREE.Vector4(2.1, 1.12, .85, 3.3);
/** A wing is all top: with the light of a tank's deck the dark bomber came out white. These aircraft keep nearer to their own grey */
const TONE = { b2: new THREE.Vector4(1.5, 1.12, .4, .85), c130: new THREE.Vector4(1.8, 1.12, .6, 1.6) };
/** makes a textured unit material read the side's colours; avg: mean brightness (linear) of the paint under the fields (header.side); wear: how much of its light and dark stays;
 *  cap: [head bone, height at which the cap begins] for soldiers whose picture has no painted helmet */
export function sidePaint(mat, avg, wear = .5, cap = null, model = '') {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey, L = { value: new THREE.Vector2(Math.max(.01, avg), wear) };
  mat.onBeforeCompile = function (sh, r) {
    if (before) before.call(this, sh, r); sh.uniforms.uSideL = L; sh.uniforms.uLift = { value: LIFT }; sh.uniforms.uPunch = { value: TONE[model] || PUNCH };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PAINT_V + (cap ? '#define S_HEAD\nvarying float vCap;\n' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + PAINT_VM + (cap ? CAP_VM : ''));
    if (cap) { sh.uniforms.uCap = { value: new THREE.Vector2(cap[0], cap[1]) }; sh.vertexShader = sh.vertexShader.replace('varying float vCap;', 'varying float vCap;\nuniform vec2 uCap;'); sh.fragmentShader = '#define S_HEAD\n' + sh.fragmentShader; }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT_F).replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT_FM).replace('#include <aomap_fragment>', LIFT_FM + '#include <aomap_fragment>');
  };
  mat.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|side' + (cap ? 'c' : ''); }; mat.userData.side = true; mat.userData.lift = LIFT; return mat;
}

// A caster batch is drawn into the shadow map only. three.js asks every object once for the camera (perspective) and once for the sun
// (parallel planes): it answers yes only to the sun
const forSun = f => { const a = f.planes[0].normal, b = f.planes[1].normal; return a.x * b.x + a.y * b.y + a.z * b.z < -.9999; };

export class Batches {
  /** split: the visible meshes throw no shadow themselves, the caller fills caster batches (make(..., true)) with coarse shapes instead */
  constructor(scene, split = false) { this.split = split; this.scene = scene; this.list = []; this.root = new THREE.Group(); this.root.name = 'unit-batches'; scene.add(this.root); }
  /** a batch for this geometry + material (the caller keeps the returned object) */
  make(geo, mat, cap = 8, sun = false) { const b = { sun, geo, src: geo, mat, n: 0, cap: 0, mesh: null, idle: 0, S: null, T: null, N: null }; this.alloc(b, cap); this.list.push(b); return b; }
  alloc(b, cap) {
    const old = b.mesh, og = b.geo; const men = !!b.mat.userData.men; if (b.mat.userData.side && !b.sun || men || b.mat.userData.hubs && !b.sun) b.geo = shallow(b.src);
    const m = new THREE.InstancedMesh(b.geo, b.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.castShadow = b.sun || !this.split; m.receiveShadow = !b.sun; if (b.sun) { m.frustumCulled = true; m.intersectsFrustum = forSun; } m.count = 0; m.visible = false; m.matrixAutoUpdate = false;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, b.n * 16)); m.instanceColor.array.set(old.instanceColor.array.subarray(0, b.n * 3)); this.root.remove(old); old.dispose(); if (og !== b.src) free(og); }
    if (b.mat.userData.side && !b.sun) {
      const S = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), T = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); S.setUsage(THREE.DynamicDrawUsage); T.setUsage(THREE.DynamicDrawUsage);
      if (b.S) { S.array.set(b.S.subarray(0, b.n * 4)); T.array.set(b.T.subarray(0, b.n * 3)); } b.geo.setAttribute('aSide', S); b.geo.setAttribute('aTrim', T); b.S = S.array; b.T = T.array;
    }
    if (men) { const N = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); N.setUsage(THREE.DynamicDrawUsage); if (b.N) N.array.set(b.N.subarray(0, b.n)); b.geo.setAttribute('aMan', N); b.N = N.array; m.customDepthMaterial = b.mat.userData.depth; }   // which bones (men.js)
    if (b.mat.userData.hubs && !b.sun && b.src.attributes.aHub) { const H = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); H.setUsage(THREE.DynamicDrawUsage); if (b.H) H.array.set(b.H.subarray(0, b.n * 4)); b.geo.setAttribute('aRun', H); b.H = H.array; }      // the wheels (hubs.js)
    b.mesh = m; b.cap = cap; b.M = m.instanceMatrix.array; b.C = m.instanceColor.array; this.root.add(m);
  }
  drop(b) { const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); this.release(b); }
  release(b) { this.root.remove(b.mesh); b.mesh.dispose(); if (b.geo !== b.src) free(b.geo); }
  begin() { for (const b of this.list) b.n = 0; }
  /** add one instance: world matrix (Matrix4), colour multiplier (r, g, b in linear space), side { c, t: Color, k: how much of it is left }, man: his number in the bone texture */
  push(b, matrix, r, g, bl, side, man) {
    if (b.n === b.cap) this.alloc(b, b.cap * 2);
    const e = matrix.elements, M = b.M, o = b.n * 16, c = b.n * 3;
    M[o] = e[0]; M[o + 1] = e[1]; M[o + 2] = e[2]; M[o + 3] = e[3]; M[o + 4] = e[4]; M[o + 5] = e[5]; M[o + 6] = e[6]; M[o + 7] = e[7];
    M[o + 8] = e[8]; M[o + 9] = e[9]; M[o + 10] = e[10]; M[o + 11] = e[11]; M[o + 12] = e[12]; M[o + 13] = e[13]; M[o + 14] = e[14]; M[o + 15] = e[15];
    if (b.S) { const q = b.n * 4; if (side) { b.S[q] = side.c.r; b.S[q + 1] = side.c.g; b.S[q + 2] = side.c.b; b.S[q + 3] = side.k; b.T[c] = side.t.r; b.T[c + 1] = side.t.g; b.T[c + 2] = side.t.b; } else b.S[q + 3] = 0; }
    if (b.H) { const q = b.n * 4; for (let i = 0; i < 4; i++) b.H[q + i] = man ? man[i] : 0; } if (b.N) b.N[b.n] = man; b.C[c] = r; b.C[c + 1] = g; b.C[c + 2] = bl; b.n++;
  }
  end() {
    let calls = 0, tris = 0;
    for (const b of this.list) {
      const m = b.mesh; m.count = b.n; m.visible = b.n > 0; if (!b.n) continue;
      const a = m.instanceMatrix, c = m.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(0, b.n * 16); a.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, b.n * 3); c.needsUpdate = true;
      if (b.S) for (const n of ['aSide', 'aTrim']) { const q = b.geo.attributes[n]; q.clearUpdateRanges(); q.addUpdateRange(0, b.n * q.itemSize); q.needsUpdate = true; }
      if (b.H) { const q = b.geo.attributes.aRun; q.clearUpdateRanges(); q.addUpdateRange(0, b.n * 4); q.needsUpdate = true; }
      if (b.N) { const q = b.geo.attributes.aMan; q.clearUpdateRanges(); q.addUpdateRange(0, b.n); q.needsUpdate = true; }
      calls++; tris += b.n * (b.geo.index ? b.geo.index.count : b.geo.attributes.position.count) / 3;
    }
    this.calls = calls; this.tris = tris;
  }
  dispose() { for (const b of this.list) { this.release(b); } this.list.length = 0; this.scene.remove(this.root); }
}
// the same vertex data under a geometry of its own, so that the per-instance colours of one renderer do not land on the shared one
function shallow(g) { const s = new THREE.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, g.attributes[n]); s.setIndex(g.index); s.boundingBox = g.boundingBox; s.boundingSphere = g.boundingSphere; return s; }
// frees such a geometry with its own per-instance buffers only: the shared vertex data is taken out first and stays on the GPU for others
function free(g) { for (const n of Object.keys(g.attributes)) if (n !== 'aSide' && n !== 'aTrim' && n !== 'aMan' && n !== 'aRun') g.deleteAttribute(n); g.setIndex(null); g.dispose(); }
