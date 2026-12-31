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
  // where the body really is at lamp height: the ends of the hull there, not those of a blade, a gun or an aerial above it
  const size = rm => {
    let b = box.get(rm); if (b) return b; const n = rm.nodes.find(q => q.name === 'hull') || rm.nodes[0], g = n.lods[0], P = g.attributes.position; g.computeBoundingBox(); const q = g.boundingBox, y = q.min.y + Math.min((q.max.y - q.min.y) * .5, 1.1), zs = []; let w = 0;
    for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < .35) { zs.push(P.getZ(i)); w = Math.max(w, Math.abs(P.getX(i))); }
    zs.sort((a, c) => a - c); const k = f => zs.length ? zs[Math.floor((zs.length - 1) * f)] : f > .5 ? q.max.z : q.min.z;
    box.set(rm, b = { w: Math.min(w || q.max.x, q.max.x) * .7, f: k(.97) + .04, r: k(.1) - .04, h: y + (n.pos?.[1] || 0) }); return b;
  };
  return {
    /** o: the drawn object ({ g, rm }), whose drawn direction and tilt count; foe: enemy side; on: 1 driving, less when it stands */
    add(o, foe, on) {
      const b = size(o.rm), E = o.g.matrixWorld.elements, h = Math.atan2(E[8], E[10]), sc = Math.hypot(E[8], E[9], E[10]), col = foe ? [1, .72, .3] : [.86, .94, 1];
      const at = (x, y, z) => [E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14]];
      for (const e of [-1, 1]) { const f = at(e * b.w, b.h, b.f), r = at(e * b.w, b.h, b.r); D.add(...f, .62, ...col, on); if (on > .6) B.add(...f, h, ...col, b.h * sc); D.add(...r, .36, 1, .06, .03, .8); }
    },
    /** The lamps of a helicopter: red on its left, green on its right, white at the tail, and the red light on its back that flashes once a second. */
    nav(o, time, id) {
      const E = o.g.matrixWorld.elements, at = (x, y, z) => [E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14]];
      D.add(...at(1.72, .98, .3), .5, 1, .05, .03, 1); D.add(...at(-1.72, .98, .3), .5, .05, 1, .28, 1); D.add(...at(0, 1.6, -4.2), .42, .9, .95, 1, .8);
      const t = (time + id * .37) % 1.1, f = t < .16 ? 1 - t / .16 * .5 : 0; if (f) { D.add(...at(0, 2.05, -.7), 1.15, 1, .07, .03, f); D.add(...at(0, 2.05, -.7), 3.2, 1, .05, .02, f * .22); }
    },
    flush(k) { D.flush(k); B.flush(k); }, dispose() { D.dispose(); B.dispose(); },
  };
}
