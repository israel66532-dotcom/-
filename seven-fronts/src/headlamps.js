// Lamps of vehicles at night: two headlamps with a visible beam each and two red tail lamps, one instanced draw call for the discs
// and one for the beams. Ours shine cool white, the enemy's yellow. The pool of light on the ground is world-glsl.js setMovingLights.
import * as THREE from 'three';
const MAX = 160, LONG = 7.5;
const disc = { v: 'attribute vec4 aL;attribute vec4 aC;varying vec2 q;varying vec4 c;void main(){q=position.xy;c=aC;vec4 m=viewMatrix*vec4(aL.xyz,1.);m.xy+=position.xy*aL.w;m.z+=.35;gl_Position=projectionMatrix*m;}',
  f: 'uniform float k;varying vec2 q;varying vec4 c;void main(){float r=length(q);if(r>=1.)discard;float h=1.-r;gl_FragColor=vec4(c.rgb*((1.-smoothstep(.1,.24,r))*2.6+h*h*h*.9)*c.a*k,0.);}' };
const beam = { v: 'attribute vec4 aL;attribute vec4 aC;varying vec2 q;varying vec4 c;void main(){float t=position.y,w=mix(.12,1.35,t);q=vec2(position.x,t);c=aC;vec3 p=aL.xyz;float s=sin(aL.w),o=cos(aL.w);p.xz+=vec2(s,o)*t*' + LONG.toFixed(1) + '+vec2(o,-s)*position.x*w;p.y-=t*aC.a*.8;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
  f: 'uniform float k;varying vec2 q;varying vec4 c;void main(){float e=1.-q.x*q.x,t=1.-q.y;gl_FragColor=vec4(c.rgb*e*e*t*t*.34*k,0.);}' };
function layer(scene, sh, pos, order) {
  const g = new THREE.InstancedBufferGeometry(), L = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 8), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 8), 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); L.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aL', L); g.setAttribute('aC', C); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, vertexShader: sh.v, fragmentShader: sh.f, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); m.toneMapped = false;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.visible = false; scene.add(o); let n = 0;
  return { add(x, y, z, w, r, gg, b, a) { if (n >= MAX * 2) return; L.setXYZW(n, x, y, z, w); C.setXYZW(n++, r, gg, b, a); }, flush(k) { g.instanceCount = n; o.visible = n > 0; m.uniforms.k.value = k; L.needsUpdate = C.needsUpdate = n > 0; n = 0; }, dispose() { scene.remove(o); g.dispose(); m.dispose(); } };
}
export function createHeadlamps(scene) {
  const D = layer(scene, disc, [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 4), B = layer(scene, beam, [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3), box = new Map();
  const size = rm => { let b = box.get(rm); if (!b) { const n = rm.nodes.find(q => q.name === 'hull') || rm.nodes[0], g = n.lods[0]; g.computeBoundingBox(); const q = g.boundingBox; box.set(rm, b = { w: Math.min(-q.min.x, q.max.x) * .72, f: q.max.z * .97, r: q.min.z * .97, h: Math.min(q.max.y * .55, 1.1) + (n.pos?.[1] || 0) }); } return b; };
  return {
    /** o: the drawn object ({ g, rm }), whose drawn direction and tilt count; foe: enemy side; on: 1 driving, less when it stands */
    add(o, foe, on) {
      const b = size(o.rm), E = o.g.matrixWorld.elements, h = Math.atan2(E[8], E[10]), sc = Math.hypot(E[8], E[9], E[10]), col = foe ? [1, .72, .3] : [.86, .94, 1];
      const at = (x, y, z) => [E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14]];
      for (const e of [-1, 1]) { const f = at(e * b.w, b.h, b.f), r = at(e * b.w, b.h, b.r); D.add(...f, .62, ...col, on); if (on > .6) B.add(...f, h, ...col, b.h * sc); D.add(...r, .36, 1, .06, .03, .8); }
    },
    flush(k) { D.flush(k); B.flush(k); }, dispose() { D.dispose(); B.dispose(); },
  };
}
