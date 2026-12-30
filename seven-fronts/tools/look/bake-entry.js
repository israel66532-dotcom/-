// Browser side of the impostor baker: loads a CC0 plant scan (or builds a procedural plant), renders 4 yaw x 2 elevation
// orthographic views: albedo (+ coverage alpha) and view-space normal (+ depth). Returns PNG data URLs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let SS = 768;
const canvas = document.createElement('canvas'); document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(SS, SS, false); renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const VS = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
	vUv = uv;
#ifdef USE_COLOR
	vCol = color;
#else
	vCol = vec3( 1.0 );
#endif
#ifdef USE_INSTANCING
	mat4 mm = modelMatrix * instanceMatrix;
#else
	mat4 mm = modelMatrix;
#endif
	vec4 w = mm * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( mm ) * normal;
	vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const CUT = /* glsl */`
uniform sampler2D map; uniform float useMap; uniform float key;
varying vec2 vUv; varying vec3 vCol; varying vec3 vN; varying vec3 vV; varying vec3 vW;
vec4 base() { vec4 c = useMap > 0.5 ? texture2D( map, vUv ) : vec4( 1.0 ); if ( c.a < 0.5 ) discard; if ( key > 0.0 && max( c.r, max( c.g, c.b ) ) < key ) discard; return c; }
`;
const ALB_FS = CUT + /* glsl */`
uniform vec3 tint; uniform float gray;
void main() { vec3 c = base().rgb * vCol; float l = dot( c, vec3( 0.3, 0.6, 0.1 ) ); c = mix( c, vec3( l ), gray ) * tint; gl_FragColor = vec4( c, 1.0 ); }`;
const NRM_FS = CUT + /* glsl */`
uniform float puff; uniform vec3 centre; uniform float axis; uniform vec2 depthR;
void main() {
	base();
	vec3 n = normalize( ( viewMatrix * vec4( normalize( vN ), 0.0 ) ).xyz ); if ( n.z < 0.0 ) n = - n;
	vec3 c = centre; if ( axis > 0.5 ) c.y = vW.y - 0.35 * length( vW.xz );
	vec3 p = normalize( ( viewMatrix * vec4( normalize( vW - c ), 0.0 ) ).xyz );
	n = normalize( mix( n, p, puff ) ); if ( n.z < 0.06 ) { n.z = 0.06; n = normalize( n ); }
	float d = clamp( ( - vV.z - depthR.x ) * depthR.y, 0.0, 1.0 );
	gl_FragColor = vec4( n.xy * 0.5 + 0.5, d, 1.0 );
}`;

function rng(seed) { let s = (seed * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function meshOf(P, C, leaf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, null); m.userData.leaf = leaf; m.userData.vc = true; return m;
}
// ---- procedural date palm (no CC0 scan exists): knobbly trunk, ~36 arching fronds with leaflets, a skirt of dead fronds
function palm(seed) {
  const R = rng(seed), grp = new THREE.Group(), TP = [], TC = [], LP = [], LC = [];
  const H = 7.2 + R() * 1.2, lean = (R() - 0.5) * 0.5, la = R() * 6.28;
  const axis = (y) => { const t = y / H; return [Math.cos(la) * lean * t * t * 1.4, y, Math.sin(la) * lean * t * t * 1.4]; };
  const rings = 44, seg = 12;
  const ring = (j) => { const y = j / rings * H, c = axis(y), out = []; for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, r = (0.3 - 0.07 * j / rings) * (1 + 0.13 * ((i + j) % 2)) * (j === 0 ? 1.35 : 1); out.push([c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r]); } return out; };
  let prev = ring(0);
  for (let j = 1; j <= rings; j++) { const cur = ring(j); for (let i = 0; i < seg; i++) { const a = prev[i], b = prev[i + 1], c = cur[i], d = cur[i + 1], k = 0.74 + 0.2 * (j % 2) + 0.22 * R(); for (const v of [a, b, c, b, d, c]) { TP.push(...v); TC.push(0.40 * k, 0.33 * k, 0.26 * k); } } prev = cur; }
  const top = axis(H), tri = (a, b, c, col) => { LP.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) LC.push(...col); };
  const N = 38;
  for (let f = 0; f < N; f++) {
    const u = f / (N - 1), az = f * 2.39996 + R() * 0.3, dead = u > 0.9;
    let el = 1.25 - u * 1.75 + (R() - 0.5) * 0.2; const L = (dead ? 2.6 : 3.1 + R() * 0.7) * (0.75 + 0.25 * Math.sin(u * 3.14)), droop = dead ? 0.5 : 0.75 + u * 0.9 + R() * 0.3;
    if (dead) el = -1.0 - R() * 0.35;
    const g0 = dead ? [0.46, 0.38, 0.25] : [0.25 + 0.09 * u, 0.33 + 0.02 * u, 0.21 + 0.01 * u], kk = 0.82 + 0.3 * R(); const col = g0.map((v) => v * kk);
    const st = 30; let p = [top[0], top[1] - 0.1, top[2]], e = el; const pts = [];
    for (let i = 0; i <= st; i++) { const t = i / st; e = el - droop * Math.pow(t, 1.6); pts.push([p.slice(), e]); const ds = L / st; p = [p[0] + Math.cos(az) * Math.cos(e) * ds, p[1] + Math.sin(e) * ds, p[2] + Math.sin(az) * Math.cos(e) * ds]; }
    const side = [-Math.sin(az), 0, Math.cos(az)];
    for (let i = 0; i < st; i++) {
      const [a, ea] = pts[i], [b] = pts[i + 1], w = 0.035;
      tri([a[0] - side[0] * w, a[1], a[2] - side[2] * w], [a[0] + side[0] * w, a[1], a[2] + side[2] * w], b, col.map((v) => v * 0.8));
      const t = i / st; if (t < 0.1) continue;
      const ll = (0.2 + 0.75 * Math.sin(Math.pow(t, 0.75) * 3.14)) * (dead ? 0.7 : 1), fw = [Math.cos(az) * Math.cos(ea), Math.sin(ea), Math.sin(az) * Math.cos(ea)];
      for (const sgn of [-1, 1]) {
        const dir = [side[0] * sgn * 0.8 + fw[0] * 0.55, -0.22 - (dead ? 0.5 : 0) + fw[1] * 0.55 + 0.25 * (1 - t), side[2] * sgn * 0.8 + fw[2] * 0.55], dl = Math.hypot(...dir);
        const tip = [a[0] + dir[0] / dl * ll, a[1] + dir[1] / dl * ll, a[2] + dir[2] / dl * ll], hw = 0.034, k2 = 0.85 + 0.3 * R();
        tri([a[0] + fw[0] * hw, a[1] + fw[1] * hw, a[2] + fw[2] * hw], [a[0] - fw[0] * hw, a[1] - fw[1] * hw, a[2] - fw[2] * hw], tip, col.map((v) => v * k2));
      }
    }
  }
  grp.add(meshOf(TP, TC, false), meshOf(LP, LC, true)); grp.userData.centre = [top[0], H + 0.4, top[2]]; return grp;
}
// ---- procedural Mediterranean cypress: a dense dark flame of small upright sprays
function cypress(seed) {
  const R = rng(seed), grp = new THREE.Group(), LP = [], LC = [], TP = [], TC = [];
  const H = 8.6 + R() * 2.2, Rm = 0.66 + R() * 0.18, ph = R() * 6.28;
  // the crown is a bundle of upright plumes of different height: the outline is ragged and splits near the top
  const plumes = []; for (let i = 0; i < 15; i++) { const a = i * 2.39996 + ph, r = i ? Rm * (0.25 + 0.5 * R()) : 0, y0 = i ? 0.5 + R() * H * 0.45 : 0.3, y1 = i ? Math.min(H * 0.93, y0 + H * (0.3 + 0.34 * R())) : H; plumes.push([Math.cos(a) * r, Math.sin(a) * r, y0, y1, i ? Rm * (0.34 + 0.22 * R()) : Rm * 0.62, 0.82 + 0.36 * R()]); }
  for (let i = 0; i < 21000; i++) {
    const p = plumes[(R() * plumes.length) | 0], t = Math.pow(R(), 0.8), pr = p[4] * Math.pow(Math.sin(Math.PI * Math.pow(0.04 + 0.95 * t, 0.6)), 0.8), a = R() * 6.2832, rr = pr * (0.45 + 0.62 * Math.sqrt(R())), y = p[2] + t * (p[3] - p[2]), lean = 1 - 0.55 * t;
    const x = p[0] * lean + Math.cos(a) * rr, z = p[1] * lean + Math.sin(a) * rr, s = 0.15 + 0.22 * R() * R(), tw = a + (R() - 0.5) * 1.8, out = 0.35 + 0.75 * R();
    const up = [Math.cos(a) * out * s, s * 1.35, Math.sin(a) * out * s], sd = [-Math.sin(tw) * s * 0.5, 0, Math.cos(tw) * s * 0.5];
    const k = p[5] * (0.6 + 0.6 * R()) * (0.42 + 0.58 * Math.min(1, rr / (pr + 1e-3))), dry = R() < 0.035 ? 1 : 0;
    LP.push(x - sd[0], y, z - sd[2], x + sd[0], y, z + sd[2], x + up[0], y + up[1], z + up[2]);
    for (let j = 0; j < 3; j++) { const q = k * (j === 2 ? 1.25 : 0.9); LC.push((dry ? 0.36 : 0.235) * q, (dry ? 0.3 : 0.325) * q, (dry ? 0.2 : 0.18) * q); }
  }
  const seg = 8; for (let i = 0; i < seg; i++) { const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, r = 0.17; const q = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r]; for (const v of [q(a0, 0), q(a1, 0), q(a0, 1.2), q(a1, 0), q(a1, 1.2), q(a0, 1.2)]) { TP.push(...v); TC.push(0.36, 0.3, 0.25); } }
  grp.add(meshOf(TP, TC, false), meshOf(LP, LC, true)); grp.userData.axis = 1; return grp;
}

// ---- composite tree: a procedural trunk and limbs carrying many copies of a scanned shrub / sapling as foliage clusters
async function composite(cfg) {
  const c = cfg.comp, R = rng(cfg.seed || 1), grp = new THREE.Group(), TP = [], TC = [];
  const g = await new GLTFLoader().loadAsync(cfg.url); g.scene.updateMatrixWorld(true);
  const units = []; g.scene.traverse((o) => { if (o.isMesh && (!cfg.node || o.name.indexOf(cfg.node) >= 0 || (o.parent && o.parent.name.indexOf(cfg.node) >= 0))) units.push(o); });
  let hu = 0; for (const u of units) { u.geometry.computeBoundingBox(); hu = Math.max(hu, u.geometry.boundingBox.max.y); }
  const bark = c.bark || [0.36, 0.3, 0.25];
  const tube = (a, b, ra, rb) => {
    const ax = new THREE.Vector3().subVectors(b, a).normalize(), s1 = new THREE.Vector3(1, 0, 0).cross(ax); if (s1.lengthSq() < 0.01) s1.set(0, 0, 1).cross(ax); s1.normalize(); const s2 = new THREE.Vector3().crossVectors(ax, s1), n = 7;
    const q = (o, r, i) => { const an = i / n * 6.2832; return [o.x + (s1.x * Math.cos(an) + s2.x * Math.sin(an)) * r, o.y + (s1.y * Math.cos(an) + s2.y * Math.sin(an)) * r, o.z + (s1.z * Math.cos(an) + s2.z * Math.sin(an)) * r]; };
    for (let i = 0; i < n; i++) { const k = 0.8 + 0.4 * R(); for (const v of [q(a, ra, i), q(a, ra, i + 1), q(b, rb, i), q(a, ra, i + 1), q(b, rb, i + 1), q(b, rb, i)]) { TP.push(...v); TC.push(bark[0] * k, bark[1] * k, bark[2] * k); } }
  };
  // trunk: a few leaning segments
  const lean = new THREE.Vector3((R() - 0.5) * c.lean, 0, (R() - 0.5) * c.lean), seg = 6, tp = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg; tp.push(new THREE.Vector3(lean.x * t * t + Math.sin(t * 5 + cfg.seed) * 0.05 * c.trunkH, t * c.trunkH, lean.z * t * t + Math.cos(t * 4 + cfg.seed) * 0.05 * c.trunkH)); }
  for (let i = 0; i < seg; i++) tube(tp[i], tp[i + 1], c.trunkR * (1 - 0.45 * i / seg) * (i ? 1 : 1.25), c.trunkR * (1 - 0.45 * (i + 1) / seg));
  const centre = new THREE.Vector3(lean.x, c.cy, lean.z), mats4 = [];
  for (let k = 0; k < c.n; k++) {
    let d; do { d = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); } while (d.lengthSq() > 1 || d.lengthSq() < 0.05 || d.y / d.length() < c.minY); d.normalize();
    const rr = 0.55 + 0.45 * Math.sqrt(R()), tip = new THREE.Vector3(centre.x + d.x * c.rx * rr, centre.y + d.y * c.ry * rr, centre.z + d.z * c.rx * rr);
    const up = new THREE.Vector3(d.x * c.out, 0.55 + d.y * 0.4, d.z * c.out).normalize(), s = c.unit * (0.8 + 0.4 * R());
    const base = tip.clone().addScaledVector(up, -hu * s * 0.62);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28));
    mats4.push(new THREE.Matrix4().compose(base, q, new THREE.Vector3(s, s, s)));
    const from = tp[Math.min(seg, 3 + (R() * 4 | 0))]; tube(from, base, c.trunkR * 0.32, c.trunkR * 0.1);
  }
  for (const u of units) { const im = new THREE.InstancedMesh(u.geometry, u.material, c.n); mats4.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; grp.add(im); }
  grp.add(meshOf(TP, TC, false)); grp.userData.centre = [centre.x, centre.y - c.ry * 0.3, centre.z];
  return grp;
}

let cur = null;
window.__bake = async (cfg) => {
  if (cur) { cur.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); cur = null; }
  let obj;
  if (cfg.proc === 'palm') obj = palm(cfg.seed || 1); else if (cfg.proc === 'cypress') obj = cypress(cfg.seed || 1);
  else if (cfg.comp) obj = await composite(cfg);
  else {
    const g = await new GLTFLoader().loadAsync(cfg.url); obj = g.scene;
    if (cfg.node) { const drop = []; obj.traverse((o) => { if (o.isMesh && o.name.indexOf(cfg.node) < 0 && !(o.parent && o.parent.name.indexOf(cfg.node) >= 0)) drop.push(o); }); for (const o of drop) { o.parent.remove(o); o.geometry.dispose(); } }
  }
  const root = new THREE.Group(); root.add(obj);
  if (cfg.scale) obj.scale.multiply(new THREE.Vector3(...cfg.scale)); if (cfg.rotY) obj.rotation.y = cfg.rotY;
  root.updateMatrixWorld(true);
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  // bounds, base centre (mean of the lowest vertices), radius around the centre
  const v = new THREE.Vector3(); let y0 = 1e9, y1 = -1e9, tris = 0;
  const im4 = new THREE.Matrix4();
  const each = (fn) => { for (const m of meshes) { const P = m.geometry.attributes.position, ni = m.isInstancedMesh ? m.count : 1, st = Math.max(1, Math.floor(P.count * ni / 400000));
    for (let k = 0; k < ni; k++) { if (m.isInstancedMesh) { m.getMatrixAt(k, im4); im4.premultiply(m.matrixWorld); } else im4.copy(m.matrixWorld); for (let i = 0; i < P.count; i += st) { v.fromBufferAttribute(P, i).applyMatrix4(im4); fn(v); } } } };
  for (const m of meshes) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1);
  each((p) => { if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; });
  const H = y1 - y0; let bx = 0, bz = 0, bn = 0; each((p) => { if (p.y < y0 + H * 0.06) { bx += p.x; bz += p.z; bn++; } }); bx /= bn || 1; bz /= bn || 1;
  root.position.set(-bx, -y0, -bz); root.updateMatrixWorld(true);
  const C = new THREE.Vector3(0, H * 0.5, 0); let R = 0, rh = 0; each((p) => { R = Math.max(R, p.distanceTo(C)); rh = Math.max(rh, Math.hypot(p.x, p.z)); }); R *= 1.02;
  const scene = new THREE.Scene(); scene.add(root);
  const centre = obj.userData.centre ? new THREE.Vector3(...obj.userData.centre) : new THREE.Vector3(0, H * (cfg.cy || 0.6), 0);
  const mats = meshes.map((m) => {
    const src = Array.isArray(m.material) ? m.material[0] : m.material, name = (src && src.name || '').toLowerCase();
    const leaf = m.userData.leaf !== undefined ? m.userData.leaf : /leav|leaf|twig|needle/.test(name) || !!cfg.allLeaf;
    const map = src && src.map || null; if (map) { map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true; }
    const U = { map: { value: map }, useMap: { value: map ? 1 : 0 }, key: { value: cfg.key || 0 } };
    const tint = leaf ? (cfg.tint || [1, 1, 1]) : (cfg.barkTint || [1, 1, 1]);
    const common = { vertexShader: VS, side: THREE.DoubleSide, vertexColors: !!m.userData.vc };
    return [
      new THREE.ShaderMaterial(Object.assign({ fragmentShader: ALB_FS, uniforms: Object.assign({ tint: { value: new THREE.Vector3(...tint) }, gray: { value: leaf ? (cfg.gray || 0) : (cfg.barkGray || 0) } }, U) }, common)),
      new THREE.ShaderMaterial(Object.assign({ fragmentShader: NRM_FS, uniforms: Object.assign({ puff: { value: leaf ? (cfg.puff !== undefined ? cfg.puff : 0.6) : (cfg.barkPuff !== undefined ? cfg.barkPuff : 0.15) }, centre: { value: centre }, axis: { value: obj.userData.axis || 0 }, depthR: { value: new THREE.Vector2(2 * R, 1 / (2 * R)) } }, U) }, common)),
    ];
  });
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, 6 * R), out = { key: cfg.key2, H, R, rh, tris, frames: [] };
  const elev = cfg.elev || [35, 65], NYAW = cfg.yaws || 4;
  if ((cfg.ss || 768) !== SS) { SS = cfg.ss || 768; renderer.setSize(SS, SS, false); }
  for (let f = 0; f < NYAW * 2; f++) {
    const yaw = (f % NYAW) * Math.PI / 2, e = elev[(f / NYAW) | 0] * Math.PI / 180;
    cam.position.set(C.x + Math.sin(yaw) * Math.cos(e) * 3 * R, C.y + Math.sin(e) * 3 * R, C.z + Math.cos(yaw) * Math.cos(e) * 3 * R); cam.up.set(0, 1, 0); cam.lookAt(C); cam.updateMatrixWorld();
    const fr = [];
    for (let pass = 0; pass < 2; pass++) { meshes.forEach((m, i) => { m.material = mats[i][pass]; }); renderer.render(scene, cam); fr.push(canvas.toDataURL('image/png')); }
    out.frames.push(fr);
  }
  out.glError = renderer.getContext().getError();
  for (const mm of mats) { mm[0].dispose(); mm[1].dispose(); }
  cur = root; return out;
};
window.__ready = true;
