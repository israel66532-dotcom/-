// What the short films inside the battle need besides the game's own models: lamps, a moonlit sea of clouds, a runway at night and the thin
// refuelling boom. Plain geometry and small shaders; the only texture is the noise the world already has. Everything is made when a film
// begins and thrown away when it ends.
import * as THREE from 'three';

const quad = (n, inst) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); for (const k in inst) g.setAttribute(k, inst[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.instanceCount = 0; return g; };
const mesh = (g, m, order, name) => { m.toneMapped = false; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.name = 'cine-' + name; return o; };

/** Lamps: soft discs turned to the camera, or (len > 0) their long shine on wet ground, running towards the eye. All in one draw call, written anew every picture. */
export function createGlows(scene, max = 420) {
  const A = { aP: 0, aC: 0, aS: 0 }, g = quad(max, A);
  const m = new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aP;attribute vec4 aC;attribute vec4 aS;varying vec2 q;varying vec4 c;varying float f;varying float e;
      void main(){q=position.xy;c=aC;e=aS.z<0.?0.:1.;f=aS.w>1.5?3.:aS.w>.5?2.:aS.x>0.?1.:0.;vec4 v;
      if(f>1.5){vec4 a=viewMatrix*vec4(aP.xyz,1.),b=viewMatrix*vec4(aS.xyz,1.);v=mix(a,b,position.y*.5+.5);c.a*=smoothstep(1.5,7.,-v.z);vec3 d=cross(normalize(b.xyz-a.xyz+1e-5),normalize(v.xyz));v.xyz+=normalize(d+1e-6)*position.x*max(aP.w*(f>2.5?1.:.3+.7*sqrt(position.y*.5+.5)),-v.z*.0009);}
      else if(f>.5){vec2 d=cameraPosition.xz-aP.xz;float l=length(d);d/=max(l,.01);vec2 n=vec2(-d.y,d.x);float L=min(aS.x,l*.85);vec3 p=aP.xyz;p.xz+=d*(position.y*.5+.5)*L+n*position.x*aP.w;v=viewMatrix*vec4(p,1.);}
      else{v=viewMatrix*vec4(aP.xyz,1.);float k=max(aP.w,-v.z*aS.y);v.xy+=position.xy*vec2(aS.z<0.?-aS.z:1.+aS.z,1.)*k;v.z+=min(.4,k);}
      gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying vec2 q;varying vec4 c;varying float f;varying float e;
      void main(){if(f>1.5){float x=1.-q.x*q.x,y=q.y*.5+.5;gl_FragColor=vec4(c.rgb*c.a*x*x*(f>2.5?1.:smoothstep(0.,.12,y)*(.25+.75*y)),0.);return;}if(f>.5){float y=q.y*.5+.5,x=1.-q.x*q.x;gl_FragColor=vec4(c.rgb*c.a*x*x*(1.-y)*(1.-y)*smoothstep(0.,.05,y),0.);return;}
      float r=length(q);if(r>=1.)discard;float h=1.-r;gl_FragColor=vec4(c.rgb*c.a*((1.-smoothstep(.06,.2,r))*2.6*e+h*h*h*.8),0.);}` });
  const o = mesh(g, m, 6, 'glows'); scene.add(o); let n = 0;
  return { mesh: o,
    /** size: radius; px: smallest radius as a share of the distance (far lamps stay points of light); wide: stretched sideways like through a lens, below 0: a halo without a core, so many times wider than high */
    add(x, y, z, size, r, gg, b, a = 1, px = 0, wide = 0) { if (n >= max || !(a > 0)) return; A.aP.setXYZW(n, x, y, z, size); A.aC.setXYZW(n, r, gg, b, a); A.aS.setXYZW(n++, 0, px, wide, 0); },
    shine(x, y, z, w, len, r, gg, b, a = 1) { if (n >= max) return; A.aP.setXYZW(n, x, y, z, w); A.aC.setXYZW(n, r, gg, b, a); A.aS.setXYZW(n++, len, 0, 0, 0); },
    /** A line of light from a to b: faint at a, full at b (tracks of falling bombs, vapour, the aiming beam). */
    line(ax, ay, az, bx, by, bz, w, r, gg, b, a = 1, even = false) { if (n >= max || !(a > 0)) return; A.aP.setXYZW(n, ax, ay, az, w); A.aC.setXYZW(n, r, gg, b, a); A.aS.setXYZW(n++, bx, by, bz, even ? 2 : 1); },
    flush() { g.instanceCount = n; o.visible = n > 0; for (const k in A) A[k].needsUpdate = n > 0; n = 0; }, dispose() { scene.remove(o); g.dispose(); m.dispose(); } };
}

const LOOK = `uniform sampler2D uN;uniform vec3 uSun;uniform vec3 uMoon;uniform vec3 uHor;uniform vec3 uLit;uniform vec3 uDark;uniform float uT;`;
/** The upper side of a layer of clouds under the moon: a rolling surface that follows the camera, and soft heads that stand out of it. */
export function createClouds(scene, noise, { puffs = 70, seg = 72 } = {}) {
  const U = { uN: { value: noise }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uT: { value: 0 }, uC: { value: new THREE.Vector4() }, uH: { value: 7 }, uA: { value: 1 } };
  // near rings are fine, far ones wide: a polar grid round the camera
  const P = [], I = [], R = 26; for (let j = 0; j <= R; j++) for (let i = 0; i <= seg; i++) { const r = 3 + 1300 * Math.pow(j / R, 2.6), a = i / seg * Math.PI * 2; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < R; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
  const FIELD = `float fld(vec2 p){float a=texture2D(uN,p*.0023).r,b=texture2D(uN,p*.0079+.37).g;return a*.68+b*.32;}`;
  const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: LOOK + `uniform vec4 uC;uniform float uH;varying vec3 w;${FIELD}void main(){vec3 p=position;p.xz+=uC.xz;float d=length(position.xz);p.y=uC.y+(fld(p.xz)-.5)*2.*uH*smoothstep(900.,250.,d);w=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: LOOK + `varying vec3 w;${FIELD}void main(){vec3 v=w-cameraPosition;float d=length(v);v/=d;vec2 s=normalize(uSun.xz+1e-4);
      float n=fld(w.xz),e=4.+d*.03,k=(fld(w.xz+s*e*3.)-fld(w.xz-s*e*3.))/(e*.05),f=texture2D(uN,w.xz*.019).r*.5+texture2D(uN,w.xz*.047).g*.3+texture2D(uN,w.xz*.13).r*.2;
      float lit=clamp(.46+(n-.5)*.9-k*.6+(f-.5)*.75*exp(-d*.006),0.,1.);vec3 c=mix(uDark,uLit,lit*lit*(3.-2.*lit));
      float a=max(dot(normalize(v.xz),s),0.);c+=uMoon*(pow(a,14.)*.055+pow(a,120.)*.12)*(.35+lit)*smoothstep(-.6,-.02,v.y);
      c=mix(c,uHor,1.-exp(-d*.0028));gl_FragColor=vec4(c,1.);}` });
  const top = mesh(g, m, -5, 'deck'); scene.add(top);
  const COL = 18, A = { aP: 0, aR: 0 }, pg = quad(puffs + COL, A), rnd = (() => { let s = 77; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const pm = new THREE.ShaderMaterial({ uniforms: { ...U, uBox: { value: new THREE.Vector4(240, 240, 0, 0) } }, transparent: true, premultipliedAlpha: true, depthWrite: false,
    vertexShader: LOOK + `uniform vec4 uC;uniform vec4 uBox;attribute vec4 aP;attribute vec4 aR;varying vec2 q;varying vec4 r;varying float d;varying vec3 vd;
      void main(){vec3 p=aP.xyz;vec2 b=uBox.xy;if(aR.w>0.)p.xz+=floor((cameraPosition.xz-p.xz)/b+.5)*b;if(aR.w>0.)p.y+=uC.y;vec4 v=viewMatrix*vec4(p,1.);q=position.xy;r=aR;d=-v.z;vd=p-cameraPosition;v.xy+=position.xy*vec2(aP.w*1.6,aP.w);gl_Position=projectionMatrix*v;}`,
    fragmentShader: LOOK + `uniform float uA;varying vec2 q;varying vec4 r;varying float d;varying vec3 vd;
      void main(){vec2 u=q*.17*r.w+r.xy+uT*.0015;if(r.w<0.){float n=texture2D(uN,u).r*.6+texture2D(uN,u*2.7).g*.4,a=smoothstep(1.,.2,length(q)+(n-.5)*1.3)*.85;gl_FragColor=vec4((uDark*(.35+.5*n)+vec3(1.,.36,.12)*r.z*(.5+.8*n)*.5)*a,a);return;}float n=texture2D(uN,u).r*.6+texture2D(uN,u*2.7).g*.4,l=length(q),a=smoothstep(1.,.15,l+(n-.5)*1.5);a*=(.35+.65*a)*r.z*uA*smoothstep(2.,20.,d)*smoothstep(118.,80.,length(vd.xz));if(a<.004)discard;
      float lit=clamp(.5+q.y*.42+(n-.5)*1.1,0.,1.),s=max(dot(normalize(vd),uSun),0.);vec3 c=mix(uDark,uLit,lit)+uMoon*pow(s,10.)*(1.-a)*.16;c=mix(c,uHor,1.-exp(-d*.0028));gl_FragColor=vec4(c*a,a);}` });
  const heads = mesh(pg, pm, 4, 'puffs'); scene.add(heads);
  return { deck: top, puffs: heads, U,
    /** o: y (height of the layer), h (waves), n (heads), lift ([from, to] above the layer), size, a, colours hor, lit, dark, moon, sun */
    set(o) { U.uC.value.y = o.y; U.uH.value = o.h ?? 7; U.uA.value = o.a ?? 1; for (const [k, u] of [['hor', 'uHor'], ['lit', 'uLit'], ['dark', 'uDark'], ['moon', 'uMoon']]) U[u].value.setRGB(...o[k]); const n = Math.min(puffs, o.n ?? puffs), [a, b] = o.lift || [-2, 5], [s0, s1] = o.size || [9, 24]; for (let i = 0; i < n; i++) { A.aP.setXYZW(i, rnd() * 240, a + (b - a) * rnd() ** 2, rnd() * 240, s0 + (s1 - s0) * rnd()); A.aR.setXYZW(i, rnd(), rnd(), .55 + .45 * rnd(), .7 + .6 * rnd()); } pg.instanceCount = n; this.n = n; A.aP.needsUpdate = A.aR.needsUpdate = true; },
    /** A column of dark smoke far away, lit from below: from (x, y, z) up. */
    column(x, y, z, h, w) { for (let i = 0; i < COL; i++) { const f = i / (COL - 1); A.aP.setXYZW(this.n + i, x - f * f * h * .45 + (rnd() - .5) * w * .3, y + f * h, z, w * (.32 + .68 * f)); A.aR.setXYZW(this.n + i, rnd(), rnd(), Math.max(0, .5 - f * 1.5), -.8); } pg.instanceCount = this.n + COL; A.aP.needsUpdate = A.aR.needsUpdate = true; },
    update(cam, t, sun) { U.uT.value = t; U.uSun.value.copy(sun); U.uC.value.x = cam.position.x; U.uC.value.z = cam.position.z; }, show(on, heads2 = on) { top.visible = on; heads.visible = heads2; },
    dispose() { scene.remove(top, heads); g.dispose(); pg.dispose(); m.dispose(); pm.dispose(); } };
}

/** A runway at night, wet, running along z. Its light comes from the lamps beside it and from up to three moving lights. */
export function createRunway(scene, noise) {
  const U = { uN: { value: noise }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uL: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uK: { value: [0, 1, 2].map(() => new THREE.Color()) } };
  const g = new THREE.PlaneGeometry(3000, 3000); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform vec3 uO;varying vec3 w;void main(){w=position+uO;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: LOOK + `uniform vec3 uO;uniform vec4 uL[3];uniform vec3 uK[3];varying vec3 w;
      void main(){vec3 v=w-cameraPosition;float d=length(v);v/=d;vec2 p=w.xz-uO.xz;float x=abs(p.x),n=texture2D(uN,p*.045).r,n2=texture2D(uN,p*vec2(.31,.05)).g,fw=max(d*.0014/max(-v.y,.02),.01);
      float road=1.-smoothstep(11.,11.4,x),wet=smoothstep(.42,.7,n)*road;
      vec3 c=mix(vec3(.010,.014,.012)*(.6+n),vec3(.016,.018,.022)*(.7+.6*n2),road);
      float mk=(1.-smoothstep(.16,.16+fw,abs(x-9.4)))+(1.-smoothstep(.22,.22+fw,x))*step(fract(p.y/13.),.55);c+=vec3(.075,.08,.085)*min(mk,1.)*road*exp(-d*.012);
      // the lamps stand every ten units on both sides
      float z=(fract(p.y/10.+.5)-.5)*10.,q=(x-12.)*(x-12.)+z*z;vec3 L=vec3(1.,.62,.26)*.5/(1.+q*.55);
      for(int i=0;i<3;i++){vec3 r=uL[i].xyz-w;float r2=dot(r,r);L+=uK[i]*uL[i].w*(r.y+.4)/(1.+r2*sqrt(r2)*.02);
        vec3 h=reflect(v,vec3((n2-.5)*.05,1.,(n-.5)*.03));float s=max(dot(h,normalize(r)),0.);c+=uK[i]*uL[i].w*pow(s,60.)*(.02+.06*wet)*road;}
      c+=(c*7.+.012)*L;float fr=pow(1.-max(-v.y,0.),6.);c=mix(c,uHor*.9,fr*(.35+.5*wet)*road);
      vec3 hm=reflect(v,vec3(0.,1.,0.));c+=uMoon*pow(max(dot(hm,uSun),0.),40.)*(.01+.05*wet)*road;
      c=mix(c,uHor,1.-exp(-d*.0022));gl_FragColor=vec4(c,1.);}` });
  const o = mesh(g, m, -6, 'runway'); scene.add(o);
  const B = [], box = (x, z, w, h, d) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(); b.translate(x, h / 2, z); B.push(...b.attributes.position.array); };
    // hangars: round roofs, their open side to the runway
  const arch = (x, z, L, h, d) => { const n = 12, P = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .7 * d / 2, q ** .75 * h]; }), s = Math.sign(x), f = x - s * L / 2, e = x + s * L / 2; for (let i = 0; i < n; i++) { const [z0, y0] = P[i], [z1, y1] = P[i + 1]; B.push(f, y0, z + z0, e, y0, z + z0, e, y1, z + z1, f, y0, z + z0, e, y1, z + z1, f, y1, z + z1); for (const q of [f + s * 1.2, e]) B.push(q, 0, z, q, y0, z + z0, q, y1, z + z1); } };
  for (const q of [[52, 84, 24, 10, 24], [52, 112, 24, 10, 24], [52, 140, 24, 10, 24], [-60, 128, 26, 11, 28], [-60, 160, 26, 11, 28]]) arch(...q);
  for (const [x, z, w, h, d] of [[-52, 196, 9, 24, 9], [-52, 196, 13, 4, 13]]) box(x, z, w, h, d);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B), 3));
  const bm = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform vec3 uO;varying vec3 w;void main(){w=position+uO;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: `uniform vec3 uO;uniform vec3 uHor;uniform vec3 uDark;varying vec3 w;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));float d=length(w-cameraPosition),h=w.y-uO.y;float in1=step(.9,abs(n.x))*step(abs(w.x-uO.x),50.)*step(h,11.);vec3 c=uDark*(.45+.9*max(n.y,0.)+.25*abs(n.z))+vec3(1.,.62,.3)*(.05*exp(-h*.35)*step(.2,1.-abs(n.y))+in1*.3*exp(-h*.22));gl_FragColor=vec4(mix(c,uHor,1.-exp(-d*.0022)),1.);}` });
  const houses = mesh(bg, bm, -5, 'hangars'); scene.add(houses);
  return { mesh: o, houses, U, dispose() { scene.remove(o, houses); g.dispose(); m.dispose(); bg.dispose(); bm.dispose(); } };
}

/** Rocks close to the camera, dark against what happens behind them. */
export function createRocks(scene, mat, seed = 5) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, G = [], M = []; for (let k = 0; k < 4; k++) { const g = new THREE.IcosahedronGeometry(1, 8), P = g.attributes.position, a = rnd() * 9, b = rnd() * 9; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = 1 + .22 * Math.sin(x * 2.7 + a) * Math.cos(z * 3.1 + b) + .12 * Math.sin(y * 6.1 + a * 2 + x * 3) + .05 * Math.sin(z * 13 + b + y * 9) + .03 * Math.sin(x * 23 + z * 17 + a) + .02 * Math.sin(y * 41 + x * 31), c = .82; P.setXYZ(i, Math.max(-c, Math.min(c, x * r)), y * r * .72, Math.max(-.9, Math.min(.9, z * r))); } g.computeVertexNormals(); const f = g, N = f.attributes.normal, K = new Map(); for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(3) + P.getY(i).toFixed(3) + P.getZ(i).toFixed(3); let q = K.get(k); if (!q) K.set(k, q = [0, 0, 0, []]); q[0] += N.getX(i); q[1] += N.getY(i); q[2] += N.getZ(i); q[3].push(i); } for (const q of K.values()) { const l = Math.hypot(q[0], q[1], q[2]) || 1; for (const i of q[3]) N.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); } dress(f, 0x5a4e40, 0); G.push(f); const o = new THREE.Mesh(f, mat); o.castShadow = o.receiveShadow = true; o.name = 'cine-rock'; o.visible = false; scene.add(o); M.push(o); }
  return { list: M, hide() { for (const o of M) o.visible = false; }, dispose() { scene.remove(...M); for (const g of G) g.dispose(); } };
}

/** A tube along +z from 0 to 1 (length by scale) in the attributes of the unit material. */
function tube(r0, r1, len, n = 10, col = 0x9aa3ab, surf = 1) {
  const g = new THREE.CylinderGeometry(r1, r0, len, n, 1).toNonIndexed(); g.rotateX(Math.PI / 2); g.translate(0, 0, len / 2); return dress(g, col, surf);
}
function dress(g, col, surf) { const N = g.attributes.position.count, c = new THREE.Color(col), C = new Float32Array(N * 3); for (let i = 0; i < N; i++) C.set([c.r, c.g, c.b], i * 3); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(N).fill(surf), 1)); return g; }

/** The refuelling boom of a tanker: a stiff tube with two small rudders and a thinner tube that slides out of it. aim(from, to): from the hinge to the tip. */
export function createBoom(scene, mat, len = 4.4) {
  const o = new THREE.Group(); o.name = 'cine-boom'; const G = [tube(.13, .1, len, 12, 0x7f8890, 0), tube(.05, .05, 1, 8, 0xc4ccd2, 1), tube(.08, .055, .3, 8, 0x2b2f33, 1), tube(.2, .2, .5, 10, 0x4a5157, 0)], M = G.map(g => { const q = new THREE.Mesh(g, mat); q.frustumCulled = false; o.add(q); return q; });
  const fin = dress(new THREE.BoxGeometry(.85, .035, .4).toNonIndexed(), 0x7f8890, 0); G.push(fin); for (const s of [-1, 1]) { const q = new THREE.Mesh(fin, mat); q.frustumCulled = false; q.position.set(s * .4, .24, len - .7); q.rotation.z = s * .55; o.add(q); }
  M[3].position.z = -.15; o.visible = false; scene.add(o); const a = new THREE.Vector3(), b = new THREE.Vector3();
  return { obj: o, tip: b, aim(f, t) { a.set(...f); b.set(...t); o.position.copy(a); o.lookAt(b); const L = a.distanceTo(b); M[1].position.z = len - .1; M[1].scale.z = Math.max(.05, L - len + .1 - .3); M[2].position.z = Math.max(len, L - .34); }, dispose() { scene.remove(o); for (const g of G) g.dispose(); } };
}
