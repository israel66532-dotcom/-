// People, signs and flags of the civil life, drawn with one draw call each: the joints of a person are moved on the graphics chip, every
// person has clothes, skin, hair and headgear of his own. Everybody is fully dressed (shirt or dress, trousers or shorts). Made in code, no files.
//   createFolk(scene, world, max) -> { begin(), person(p), board(...), end(), dispose() }
import * as THREE from 'three';
const C3 = new THREE.Color(), lin = h => { C3.setHex(h); return [C3.r, C3.g, C3.b]; };
/** merges [geometry, colour, surface, glow, limb, slot] into one geometry with the attributes of the unit material; keeps nothing of the parts */
export function merge(L) {
  const A = { position: [], normal: [], color: [], surf: [], glow: [], aB: [] };
  for (const [g0, hex, s = 5, gl = 0, limb = 0, slot = 0] of L) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, c = lin(hex);
    for (let i = 0; i < p.count; i++) { A.position.push(p.getX(i), p.getY(i), p.getZ(i)); A.normal.push(n.getX(i), n.getY(i), n.getZ(i)); A.color.push(...c); A.surf.push(s); A.glow.push(gl); A.aB.push(limb, slot); }
    g.dispose(); if (g !== g0) g0.dispose();
  }
  const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['surf', 1], ['glow', 1], ['aB', 2]]) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(A[k]), n));
  o.computeBoundingSphere(); o.computeBoundingBox(); return o;
}
export const cyl = (r1, r0, h, x, y, z, n = 6, sx = 1, sz = 1) => new THREE.CylinderGeometry(r1, r0, h, n, 1).scale(sx, 1, sz).translate(x, y + h / 2, z);
export const box = (w, h, d, x, y, z, ry = 0, rx = 0) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0).rotateX(rx).rotateY(ry).translate(x, y, z);

// limb: 1, 2 legs; 3, 4 arms; 5 headgear; 6 skirt; 7 long hair (5 to 7 are folded away when the person has none). slot: 1 shirt, 2 trousers, 3 shin, 4 skin, 5 hair, 6 hat
function body(n) {
  const L = [], a = (g, limb, slot, hex = 0xffffff, s = 5) => L.push([g, hex, s, 0, limb, slot]);
  for (const [k, x] of [[1, .105], [2, -.105]]) { a(cyl(.105, .085, .44, x, .47, 0, n), k, 2); a(cyl(.08, .055, .42, x, .06, 0, n), k, 3); a(box(.12, .09, .28, x, 0, .05), k, 0, 0x33302e, 4); }
  a(cyl(.17, .19, .2, 0, .84, 0, n + 2, 1.05, .78), 0, 2); a(cyl(.235, .165, .5, 0, .98, 0, n + 2, 1, .66), 0, 1); a(cyl(.07, .235, .06, 0, 1.48, 0, n + 2, 1, .66), 0, 1);
  if (n < 5) {      // low and medium quality: the same figure from fewer faces
    for (const [k, x] of [[3, .27], [4, -.27]]) { a(cyl(.052, .073, .34, x, 1.13, 0, 3), k, 1); a(cyl(.05, .05, .36, x * 1.06, .78, 0, 3), k, 4); }
    a(new THREE.SphereGeometry(.142, 6, 4).scale(.92, 1.1, 1).translate(0, 1.67, .015), 0, 4); a(new THREE.SphereGeometry(.16, 6, 3, 0, Math.PI * 2, 0, 1.8).rotateX(-.42).translate(0, 1.7, -.015), 0, 5); a(cyl(.27, .27, .025, 0, 1.8, 0, 6), 5, 6); a(cyl(.12, .17, .12, 0, 1.82, 0, 5), 5, 6);
    a(cyl(.17, .3, .5, 0, .5, 0, 5, 1, .85), 6, 1); a(cyl(.12, .1, .36, 0, 1.33, -.12, 3, 1, .6), 7, 5); return merge(L);
  }
  for (const [k, x] of [[3, .27], [4, -.27]]) { a(cyl(.075, .065, .3, x, 1.16, 0, n), k, 1); a(cyl(.052, .042, .34, x * 1.06, .83, 0, n), k, 4); a(new THREE.IcosahedronGeometry(.055, 0).translate(x * 1.06, .8, 0), k, 4); }
  a(cyl(.055, .06, .1, 0, 1.5, 0, n), 0, 4); a(new THREE.IcosahedronGeometry(.135, 1).scale(.92, 1.08, 1).translate(0, 1.68, .01), 0, 4);
  a(new THREE.SphereGeometry(.152, n + 2, 4, 0, Math.PI * 2, 0, 1.75).rotateX(-.42).translate(0, 1.7, -.015), 0, 5);
  a(cyl(.27, .27, .025, 0, 1.76, 0, n + 4), 5, 6); a(cyl(.12, .165, .13, 0, 1.77, 0, n + 2), 5, 6);
  a(cyl(.17, .3, .5, 0, .5, 0, n + 3, 1, .85), 6, 1); a(cyl(.12, .1, .36, 0, 1.33, -.1, n, 1, .6), 7, 5);
  return merge(L);
}
const PARS = /* glsl */`
attribute vec2 aB; attribute vec4 aL; attribute vec4 aM; attribute vec3 aS; attribute vec3 aP;
bool pFlag( float b ) { return mod( floor( aM.w / b ), 2.0 ) > .5; }
void pTurn( inout vec3 p, float y, float a ) { float c = cos( a ), s = sin( a ); p.y -= y; p.yz = vec2( c * p.y - s * p.z, s * p.y + c * p.z ); p.y += y; }
void pJoint( inout vec3 p, float on ) {      // on 1: a point, 0: a direction
	float k = aB.x;
	if ( k > .5 && k < 4.5 ) { bool leg = k < 2.5; pTurn( p, ( leg ? .92 : 1.42 ) * on, leg ? ( k < 1.5 ? aL.x : aL.y ) : ( k < 3.5 ? aL.z : aL.w ) ); }
	if ( ! ( k > .5 && k < 2.5 ) && k != 6.0 ) pTurn( p, .92 * on, aM.x );
	if ( on > .5 ) { if ( k > 5.5 && k < 6.5 && aM.y > .3 ) p = vec3( p.x, .92 + ( p.z > 0. ? .12 : -.1 ), ( .95 - p.y ) * 1.2 + .1 );
		p.y -= aM.y; if ( ( k == 5.0 && ! pFlag( 1.0 ) ) || ( k == 6.0 && ! pFlag( 2.0 ) ) || ( k == 7.0 && ! pFlag( 4.0 ) ) ) p = vec3( 0., .9, 0. ); }
}
`, TINT = /* glsl */`
	{
		float pS = aB.y, pK = mod( aM.z, 4.0 ), pH = floor( aM.z / 4.0 );
		vec3 pSkin = pK < .5 ? vec3( .62, .36, .22 ) : pK < 1.5 ? vec3( .47, .25, .14 ) : pK < 2.5 ? vec3( .30, .15, .08 ) : vec3( .14, .07, .04 );
		if ( pS > .5 ) vColor.rgb = pS < 1.5 ? aS : pS < 2.5 ? aP : pS < 3.5 ? ( pFlag( 8.0 ) ? pSkin : aP ) : pS < 4.5 ? pSkin : pS < 5.5 ? ( pH < .5 ? vec3( .02, .015, .012 ) : pH < 1.5 ? vec3( .07, .035, .018 ) : pH < 2.5 ? vec3( .35, .2, .08 ) : vec3( .32, .31, .3 ) ) : ( pFlag( 16.0 ) ? aS : vec3( .72, .58, .34 ) );
	}
`;
/** adds code to the vertex shader of a material of the world, before the world's own */
function hook(m, key, f) { const b = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { b?.call(this, sh, r); f(sh); }; m.customProgramCacheKey = function () { return (k ? k.call(this) : '') + key; }; return m; }
const joints = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n	pJoint( objectNormal, 0.0 );').replace('#include <begin_vertex>', '#include <begin_vertex>\n	pJoint( transformed, 1.0 );').replace('#include <color_vertex>', '#include <color_vertex>\n' + TINT); };

// ---------- what is written on signs and flags: one picture for all ----------
const SZ = 1024, SH = 1338;
/** cells of the picture: x, y, width, height in pixels, and width of the sign in units */
export const SIGN = { shelter: [0, 0, 512, 170], kaplan: [512, 0, 512, 128], flag: [0, 170, 384, 256], kiosk: [512, 128, 512, 128], s0: [384, 256, 320, 170], s1: [704, 256, 320, 170], s2: [0, 426, 320, 170], s3: [320, 426, 320, 170], s4: [640, 426, 320, 170], s5: [0, 596, 320, 170], big: [0, 768, 1024, 150], police: [320, 596, 320, 100], closed: [640, 596, 320, 100], airport: [0, 918, 420, 105], jeru: [320, 696, 350, 72], haifa: [674, 696, 350, 72], s6: [722, 918, 302, 105], big2: [0, 1024, 584, 86], intake: [0, 1184, 512, 154], collect: [512, 1184, 512, 154] };
function paint(cv) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, SZ, SH); g.fillStyle = '#fff'; g.fillRect(0, 0, SZ, SH); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  const txt = (s, x, y, px, c, w) => { g.fillStyle = c; g.font = `800 ${px}px Rubik, Heebo, Arial, sans-serif`; const m = g.measureText(s).width; if (m > w) g.font = `800 ${px * w / m | 0}px Rubik, Heebo, Arial, sans-serif`; g.fillText(s, x, y); };
  const cell = (k, bg, edge) => { const [x, y, w, h] = SIGN[k]; g.fillStyle = bg; g.fillRect(x, y, w, h); if (edge) { g.strokeStyle = edge; g.lineWidth = 9; g.strokeRect(x + 9, y + 9, w - 18, h - 18); } return [x, y, w, h]; };
  { const [x, y, w, h] = cell('shelter', '#0c7d6a', '#ffffff'); txt('מרחב מוגן', x + w * .4, y + h / 2 + 4, 84, '#fff', w * .62);      // our own sign: a running figure and a door
    g.fillStyle = '#ffd23a'; g.fillRect(x + w - 74, y + 30, 46, h - 60); g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round'; const X = x + w - 118, Y = y + 34; g.fillStyle = '#fff'; g.beginPath(); g.arc(X + 10, Y + 6, 12, 0, 7); g.fill();
    g.beginPath(); g.moveTo(X + 4, Y + 24); g.lineTo(X - 8, Y + 58); g.lineTo(X + 14, Y + 76); g.lineTo(X + 6, Y + 100); g.moveTo(X - 8, Y + 58); g.lineTo(X - 20, Y + 80); g.lineTo(X - 38, Y + 82); g.moveTo(X + 4, Y + 28); g.lineTo(X + 24, Y + 46); g.moveTo(X + 2, Y + 28); g.lineTo(X - 24, Y + 40); g.stroke(); }
  { const [x, y, w, h] = cell('kaplan', '#1550a8', '#fff'); txt('רחוב קפלן', x + w / 2, y + h / 2 + 4, 76, '#fff', w * .84); }
  { const [x, y, w, h] = cell('kiosk', '#f26a1b', '#fff4d8'); txt('קיוסק החוף', x + w / 2, y + h / 2 + 4, 76, '#fff', w * .84); }
  { const [x, y, w, h] = cell('flag', '#fdfdfb'); g.fillStyle = '#1c62c4'; g.fillRect(x, y, w * .2, h); g.fillRect(x + w * .8, y, w * .2, h);       // blue and white with the game's own mark: seven rays over a dome
    g.save(); g.translate(x + w / 2, y + h / 2 + 50); g.strokeStyle = g.fillStyle = '#1c62c4'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(-66, 0); g.lineTo(66, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 30, Math.PI, 0); g.fill(); g.lineWidth = 11; for (let i = 0; i < 7; i++) { const a = Math.PI + (i + .5) / 7 * Math.PI, c = Math.cos(a), n = Math.sin(a), r = i === 3 ? 112 : 90; g.beginPath(); g.moveTo(c * 46, n * 46); g.lineTo(c * r, n * r); g.stroke(); g.beginPath(); g.arc(c * r, n * r, 10, 0, 7); g.fill(); } g.restore(); }
  // several views side by side, as on any real square
  [['מרי אזרחי', '#fff', '#c4161c'], ['שוויון בנטל', '#ffd42e', '#151515'], ['רוצים שקט', '#fff', '#1550a8'], ['עולם התורה', '#f4efe0', '#23365c'], ['ביטחון עכשיו', '#fff', '#151515'], ['עתיד לילדים', '#1c62c4', '#fff'], ['אחדות', '#e9f3ff', '#1550a8']].forEach(([s, bg, c], i) => { const [x, y, w, h] = cell('s' + i, bg, c); txt(s, x + w / 2, y + h / 2 + 5, s.length < 5 ? 122 : 74, c, w * .84); });
  { const [x, y, w, h] = cell('big', '#fdfdfb', '#1c62c4'); txt('מרי אזרחי · רוצים שקט', x + w / 2, y + h / 2 + 5, 104, '#1a2a4a', w * .9); }
  for (const [k, t] of [['jeru', 'הכניסה לירושלים'], ['haifa', 'מרכז חיפה']]) { const [x, y, w, h] = cell(k, '#1550a8', '#fff'); txt(t, x + w / 2, y + h / 2 + 3, 44, '#fff', w * .86); }
  for (const [k, t, c] of [['intake', 'בסיס קליטה', '#4a5530'], ['collect', 'נקודת איסוף', '#4a5530']]) { const [x, y, w, h] = cell(k, c, '#f1ead2'); txt(t, x + w / 2, y + h / 2 + 5, 96, '#f7f2df', w * .84); }
  { const [x, y, w, h] = cell('big2', '#fdfdfb', '#1c62c4'); txt('הקול שלנו חשוב', x + w / 2, y + h / 2 + 3, 58, '#1a2a4a', w * .9); }
  { const [x, y, w, h] = cell('airport', '#0f8fa6', '#fff'); txt('נתב"ג', x + w / 2, y + h / 2 + 5, 84, '#fff', w * .8); }
  { const [x, y, w, h] = cell('police', '#14305f', '#fff'); txt('משטרה', x + w / 2, y + h / 2 + 4, 66, '#fff', w * .8); }
  { const [x, y, w, h] = cell('closed', '#ffd42e', '#151515'); txt('הכביש חסום', x + w / 2, y + h / 2 + 4, 56, '#151515', w * .84); }
}

export function createFolk(scene, world, max, fine) {
  const root = new THREE.Group(); root.name = 'folk'; scene.add(root);
  const mk = (geo, mat, cap, attrs) => { const m = new THREE.InstancedMesh(geo, mat, cap), A = {}; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (const [n, k] of attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); A[n] = a; } m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false; root.add(m); return { m, A, n: 0, cap }; };
  const gp = body(fine ? 7 : 4), mp = hook(world.makeUnitMat({ side: THREE.DoubleSide }), '|folk', joints), md = hook(new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide }), '|folk', sh => { joints(sh); });
  const F = mk(gp, mp, max, [['aL', 4], ['aM', 4], ['aS', 3], ['aP', 3]]); F.m.customDepthMaterial = md;
  // boards: a picture on both sides; a flag waves, its free end the most
  const cv = document.createElement('canvas'); cv.width = SZ; cv.height = SH; paint(cv); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
  document.fonts?.load?.('800 40px Rubik', 'אב').then(() => { paint(cv); map.needsUpdate = true; }).catch(() => {});
  const gb = (() => { const a = new THREE.PlaneGeometry(1, 1, 6, 1), b = a.clone().rotateY(Math.PI); const g = new THREE.BufferGeometry(), P = [], N = [], U = []; for (const [q, s] of [[a.toNonIndexed(), 1], [b.toNonIndexed(), -1]]) for (let i = 0; i < q.attributes.position.count; i++) { P.push(q.attributes.position.getX(i), q.attributes.position.getY(i), .02 * s); N.push(0, 0, s); U.push(q.attributes.uv.getX(i), q.attributes.uv.getY(i)); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(.12), 1)); g.computeBoundingSphere(); return g; })();
  const wave = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aU; attribute vec2 aW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n	{ float wq = position.x + .5; transformed.z += aW.x * wq * sin( wq * 5.5 - aW.y ); transformed.y += aW.x * .35 * wq * sin( wq * 3. - aW.y * .7 ); }'); for (const v of ['vMapUv', 'vNormalMapUv', 'vAoMapUv', 'vRoughnessMapUv', 'vMetalnessMapUv']) if (v === 'vMapUv') sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n	vMapUv = aU.xy + uv * aU.zw;'); };
  const mb = hook(world.makeUnitMat({ map }), '|board', wave), B = mk(gb, mb, 180, [['aU', 4], ['aW', 2]]), UV = {}; for (const k in SIGN) { const [x, y, w, h] = SIGN[k]; UV[k] = [(x + 2) / SZ, 1 - (y + h - 2) / SH, (w - 4) / SZ, (h - 4) / SH]; }
  const set = (a, i, v) => a.array.set(v, i * a.itemSize), flush = q => { q.m.count = q.n; q.m.visible = q.n > 0; if (!q.n) return; const up = a => { a.clearUpdateRanges(); a.addUpdateRange(0, q.n * a.itemSize); a.needsUpdate = true; }; up(q.m.instanceMatrix); for (const k in q.A) up(q.A[k]); };
  return {
    people: F, boards: B, begin() { F.n = B.n = 0; },
    /** joints: [left leg, right leg, left arm, right arm] in radians (negative: forward and up); lean forward; sink: how far the hips go down */
    person(M, look, joint, lean = 0, sink = 0) { if (F.n >= F.cap) return; const i = F.n++; M.toArray(F.m.instanceMatrix.array, i * 16); set(F.A.aL, i, joint); set(F.A.aM, i, [lean, sink, look.skin, look.flags]); set(F.A.aS, i, look.shirt); set(F.A.aP, i, look.pants); },
    board(M, k, amp = 0, ph = 0) { if (B.n >= B.cap) return; const i = B.n++; M.toArray(B.m.instanceMatrix.array, i * 16); set(B.A.aU, i, UV[k]); set(B.A.aW, i, [amp, ph]); },
    end() { flush(F); flush(B); return { n: F.n, calls: (F.n > 0) + (B.n > 0), tris: F.n * gp.attributes.position.count / 3 + B.n * 24 }; },
    dispose() { scene.remove(root); F.m.dispose(); B.m.dispose(); gp.dispose(); gb.dispose(); mp.dispose(); mb.dispose(); md.dispose(); map.dispose(); } };
}

// ---------- clothes ----------
// what people wear, seen from a helicopter: pale and dark, now and then a coloured shirt. Strong colours belong to the sides and to warnings; nobody
// wears olive or khaki, green is the army. On the beach and for children a little more colour
const OLIVE = lin(0x5f6a3c), OLIVE2 = lin(0x525c36), COAT = lin(0x17181c), WHITE = lin(0xf6f5f0);
const SHIRT = [0xf1efe8, 0xf1efe8, 0xf1efe8, 0xd9d2c2, 0xd9d2c2, 0x8f9aa3, 0x8f9aa3, 0x4a5563, 0x3a4250, 0x6f9ac4, 0xb0564a, 0xd6b356].map(lin), GAY = [0xf6f5f0, 0xf6f5f0, 0xd9574c, 0x4a86cf, 0xe8c04a, 0xe59a5a, 0xd98aa6, 0x9cc9e8].map(lin), PANTS = [0x3a5f96, 0x3a5f96, 0xd2be96, 0x24262c, 0xeeeae0, 0x7b8794, 0x9c5a3c].map(lin), NAVY = lin(0x16294f), NAVY2 = lin(0x101a30);
// what people wear at a demonstration: mostly white, black, navy and denim, as on photographs; between them the flags stand out
const STREET = [0xf6f5f0, 0xf6f5f0, 0xf6f5f0, 0x22242a, 0x22242a, 0x2a4578, 0x5f86b8, 0x9aa3ac, 0xc9c2ae, 0xc8362e, 0x4c7a5a].map(lin);
/** r: random generator. kind: 'crowd' (at a demonstration) | 'town' | 'beach' | 'kid' | 'police' | 'army' | 'vest' (stewards) | 'haredi' | 'kippa' */
export function dress(r, kind) {
  if (kind === 'police') return { shirt: NAVY, pants: NAVY2, skin: (r() * 3 | 0) + 4 * (r() * 2 | 0), flags: 17, kind, s: 1.05 };
  const man = (shirt, pants, flags) => ({ shirt, pants, skin: pickSkin(r()) + 4 * (r() < .6 ? 0 : 1), flags, kind, s: 1 + r() * .07 });
  if (kind === 'army') { const w = r() < .35; return { ...man(OLIVE, OLIVE2, w ? 4 : 0), s: w ? .97 : 1.03 }; } if (kind === 'vest') return man(lin(0xff7a1a), PANTS[5], 0);
  if (kind === 'haredi') return { ...man(COAT, COAT, 0), head: 'brim' }; if (kind === 'kippa') return { ...man(r() < .5 ? WHITE : SHIRT[3 + (r() * 3 | 0)], PANTS[r() * 4 | 0], 0), head: 'kippa' };
  const w = r() < .5, beach = kind === 'beach', kid = kind === 'kid', gown = w && r() < (beach ? .6 : .35), short = !gown && r() < (beach || kid ? .85 : .25), hat = r() < (beach ? .55 : kid ? .2 : .07);
  const pick = L => L[r() * L.length | 0], old = !kid && r() < .16; return { shirt: pick(beach || kid ? GAY : kind === 'crowd' ? STREET : SHIRT), pants: pick(PANTS), skin: pickSkin(r()) + 4 * (old ? 3 : r() < .55 ? 0 : r() < .7 ? 1 : 2), flags: (hat ? 1 : 0) + (gown ? 2 : 0) + (w ? 4 : 0) + (short || gown ? 8 : 0) + (hat && r() < .5 ? 16 : 0), kind, s: kid ? .58 + r() * .2 : w ? .95 + r() * .06 : 1 + r() * .07 };
}
const pickSkin = v => v < .38 ? 0 : v < .78 ? 1 : v < .92 ? 2 : 3;
