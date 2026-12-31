// Turns sim state into three.js objects: units, buildings, wrecks, projectiles, ground markers, ghosts.
// Units, projectiles and wrecks are drawn instanced (models-ext-draw.js): every entity keeps a small hierarchy of plain
// Object3Ds (hull, turret, barrel, rotor ...) for its transforms and each frame the visible ones are written into one
// InstancedMesh per (model part, level of detail). A model comes from assets/models (downloaded, textured, three levels of
// detail, see models-ext.js) when there is one for its key and from models.js otherwise. Buildings use the same path: models.js
// gives one mesh per node, the coarser levels are derived from it (models-ext-lod.js), so a city of 250 houses costs as many draw
// calls as it has kinds of houses. Only the placement ghost is a plain mesh.
import { Crowns } from './view-crown.js';
import { seenAt } from './flight.js';
import { blow } from './feel.js';
import * as THREE from 'three';
import * as MODELS from './models.js';
import { PALS, SIDES, BLDS, UNITS } from './data.js';
import { known } from './foe-works.js'; import { stores } from './site-stores.js';
import { extModel, extStore, decodeTextures } from './models-ext.js';
import { Batches, sidePaint, LIFT, PUNCH } from './models-ext-draw.js'; import { NAT } from './world-ground.js'; import { coatOf, COAT } from './unit-coat.js'; import { Feet } from './unit-foot.js';
import { SeaLights } from './sealights.js'; import { Wakes } from './wakes.js'; import { Scars } from './scars.js'; import { ride, burning, platform, smoking, sinking, sink, Flotsam } from './ships.js';
import { setBaseLights, setMovingLights, modelLamps } from './world-glsl.js';
import { createHeadlamps } from './headlamps.js'; import { Rotors, discNodes, isCopter, lean, kick, breakTurn } from './heli.js';
import { simplified } from './models-ext-lod.js';
import { CELL } from './nav.js'; import { RopeLift } from './view-rope.js';
import { barrel } from './men-fire.js'; import { SQUAD, squadPose, Bones, muster, drill, pose, statue } from './men.js';
import { aimed, HEAVY, recoil, alive, heavyEnd, stepHeavy } from './guns.js'; import { Fallen } from './fallen.js'; import { noPower } from './ui-marks.js'; import { Aftermath } from './aftermath.js'; import { Drive } from './drive.js'; import { rollWheels } from './hubs.js'; import { FRAIL, burnout, burn, unseat } from './burnout.js'; import { Alive } from './alive.js'; import { Breakup } from './breakup.js'; import { AirView } from './view-air.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const PM = new THREE.Matrix4(), SPH = new THREE.Sphere(), WHITE = new THREE.Color(1, 1, 1), BURNT = new THREE.Color(0x2a2622);
// Civil buildings and ships never wear a side's colours: whatever palette the entity has, they are built with this neutral one.
const CIVIL = { main: 0xb9b2a2, dark: 0x6d685e, light: 0xd8d2c4, accent: 0x9a968c };
const isCivil = d => !!(d && (d.civ || d.econ || d.neutral || d.trade)), palOf = pal => (pal === 'civ' ? CIVIL : PALS[pal]);
const cache = new Map();
export function model(key, pal) { const k = key + '|' + pal; let m = cache.get(k); if (!m) { try { m = MODELS.buildModel(key, palOf(pal)); } catch (e) { if (!extModel(key)) console.warn('view: no model for ' + key + ', plain block instead', e); m = null; } cache.set(k, m = m && m.nodes && m.nodes.length ? m : block(key)); } return m; }
// a key without any model yet: a plain concrete block of the footprint, so that nothing stops the game
function block(key) {
  const d = Object.values(BLDS).find(b => b.model === key) || BLDS[key], [w, l] = d ? d.s : [1.6, 3], h = d ? 3 : 1.4, g = new THREE.BoxGeometry(w * .8, h, l * .8).toNonIndexed(), n = g.attributes.position.count; g.translate(0, h / 2, 0); g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(.36), 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(2), 1));
  return { nodes: [{ name: 'hull', pos: [0, 0, 0], geo: g }], muzzle: [0, h, 0], height: h };
}
// city buildings come as one mesh with a level for the distance (models.js buildCity), shared by every side
const cities = new Map();
function cityModel(key) {
  if (key === 'cport') return null; if (cities.has(key)) return cities.get(key); let m = null;   // the port has a crane that turns: an ordinary model of several parts
  try { const g = typeof MODELS.buildCity === 'function' ? MODELS.buildCity(key, false) : null; if (g) { if (!g.boundingBox) g.computeBoundingBox(); m = { nodes: [{ name: 'hull', pos: [0, 0, 0], geo: g, far: MODELS.buildCity(key, true) || null }], height: g.boundingBox.max.y }; } } catch (e) { console.warn('view: city building ' + key + ' not usable, ordinary model instead', e); }
  cities.set(key, m); return m;
}
// one kind of house for the rules, four faces for the eye (src/models-bext-civ.js): chosen by the place, so a saved battle shows the same street again
const FACES = { house0: ['house0', 'house0b', 'house0c', 'house0d'] }, faceOf = (d, e) => { const L = FACES[d.model]; if (!L || !isCivil(d) || !MODELS.bextReady?.()) return d.model; return L[(Math.abs(Math.round(e.x * 0.7) * 5 + Math.round(e.z * 0.7) * 3)) % 4]; };
const nameOf = k => (UNITS[k] || BLDS[k])?.model || k;                            // data key -> model key
const FACE = { stone: new THREE.Color(1.04, .955, .82), desert: new THREE.Color(1.03, .93, .79), small: new THREE.Color(1, .985, .95) };   // Jerusalem in pale stone, Be'er Sheva in the colour of sand
const SOOT = new THREE.Color(.74, .7, .66);                                  // ruins: scorched
const NEUTRAL = new THREE.Color(0xe4e2dc), DARK = new THREE.Color(0x0d0f0a);
const MIX = [[1, 1, 1], [.74, .82, .92], [1.12, .92, .7]];   // MIX: men without a uniform differ in the shade of their clothes
// projected radius in pixels above which the fine / middle level of detail is used
const LOD_BLD = { low: [230, 74], med: [150, 52], high: [112, 40], ultra: [88, 30] };        // the same for buildings
const LOD_PX = { low: [1e9, 170, 60, 13], med: [96, 40, 22, 9], high: [92, 21, 11, 5], ultra: [78, 18, 9, 4] };   // third and fourth: the two lightest levels of downloaded models
// triangles that units may take on screen: when a large battle passes this, every unit steps to a lighter level a little nearer to the camera
const UNIT_TRIS = { low: 190e3, med: 400e3, high: 900e3, ultra: 1600e3 };
// colours of a side (SIDES in data.js) for paint, ground markers, bars and names: { c, t: full and second colour (linear), css, css2 }.
// Civil things and unknown palettes give the neutral grey of the markers and no paint (k = 0)
// Sunlight pales the paint, so some are mixed deeper (blue, purple) or brighter (yellow) than the table; m is the table's own colour, for markers
const sides = new Map(), DEPTH = { il: .9, leb: 1.3 }, PAINT = { irn: 0x9a35cc }, EDGE = { leb: 0x1a1712, cells: 0x1a1712, yem: 0x1a1712 };      // EDGE: light bands on pale paint need a dark line beside them. PAINT: under a blue sky and by night the purple of the table turns into our blue, so it is mixed redder
export function sideOf(pal) { let s = sides.get(pal); if (!s) { const d = SIDES[pal] || SIDES.civ, civ = !SIDES[pal] || pal === 'civ'; sides.set(pal, s = { c: new THREE.Color(PAINT[pal] ?? d.hex).multiplyScalar(DEPTH[pal] || 1), m: new THREE.Color(d.hex), t: new THREE.Color(EDGE[pal] ?? d.hex2), k: civ ? 0 : 1, css: d.c, css2: d.c2, civ, pal }); } return s; }
const PLASTER = [[1.06, 1.05, 1.03], [1.04, .98, .88], [1, .93, .8], [1.02, .92, .85], [.9, .91, .92], [1.05, 1.02, .96], [.94, .9, .82], [.93, .97, .98]], STONE = [[1.04, .95, .8], [1.06, .98, .85], [1, .9, .74], [.97, .91, .79], [1.05, .93, .82]];
const BURNT_SIDE = { c: new THREE.Color(0x14110e), t: new THREE.Color(0x14110e), k: .8 };   // a wreck: the painted fields are burnt black
// soldiers of the other sides wear no painted helmet: a cap in the colour of the side, from the brow up (measured on the rest pose)
const capOf = h => { const b = h.kind === 'inf' && h.home !== 'il' && h.rig ? h.rig.b.indexOf('head') : -1; return b < 0 ? null : [b, h.key === 'esniper' ? 2.83 : h.key === 'bomber' ? 2.88 : 2.7]; };

export class View {
  constructor(sim, world, fx) {
    this.sim = sim; this.world = world; this.fx = fx; fx.hides = (x, z) => !sim.see(x, z) && !sim.ents.some(e => e.isB && e.spot && !e.dead && Math.abs(e.x - x) < e.r + 3 && Math.abs(e.z - z) < e.r + 3); fx.from = (e, n, a) => { const o = this.obs.get(e.id); return o && o.squad && this.frame - o.squad.f < 3 ? barrel(o, n, a) : null; };      // where the shots of a squad really leave (sim.shoot)
    this.round = { t: 0, free: (x, z) => !sim.nav || sim.nav.free(x, z), help: e => { let b = this.fallen.rise(e), bd = 100; if (b) return b; for (const o of sim.ents) if (o.def.medic && o !== e && o.team === e.team && !o.dead) { const d = (o.x - e.x) ** 2 + (o.z - e.z) ** 2; if (d < bd) { bd = d; b = o; } } return b; },
      // the nearest danger a squad knows of: an enemy its side sees, or whoever friends close by are firing at. Asked some three times a second
      eyes: e => {
        if (e.team === undefined) return null; let b = null, bd = 900; for (const o of sim.ents) {
          if (o.dead || o.isB || o === e || o.def.civ || o.def.neutral) continue; const d = (o.x - e.x) ** 2 + (o.z - e.z) ** 2; if (d >= bd) continue;
          if (o.team !== e.team) { if (o.team > 1 || (e.team === 0 ? !sim.sees(o) : o.def.stealth)) continue; bd = d; b = o; } else if (d < 200 && o.tgt && !o.tgt.dead && o.tgt.team !== e.team) { bd = d; b = o.tgt; }
        } return b; },
      room: (x, z, q) => { if (sim.nav && !sim.nav.free(x, z)) return false; for (const o of this.obs.values()) { const p = o.squad; if (p && p !== q && (p.ax - x) ** 2 + (p.az - z) ** 2 < 20) for (const m of p.men) if (m.visible && (m.x - x) ** 2 + (m.z - z) ** 2 < 1.3) return false; } return true; } };
    this.scene = world.scene; this.root = new THREE.Group(); this.scene.add(this.root);
    this.dark = world.env.lights > 0 || !!world.cycle; this.hl = createHeadlamps(this.scene); this.litMat = {}; for (const k of ['base', 'home', 'foe']) this.litMat[k] = this.dark ? world.makeUnitMat({ lit: k }) : world.unitMat; this.lsig = -1; this.heads = [];   // night and dusk: windows (cool in bases, warm in homes, few at the enemy), lamp pools, headlights
    this.mat = world.unitMat; this.okMat = world.makeUnitMat({ transparent: true, opacity: .55, tint: 0x8dffa8 }); this.holos = []; this.tone2 = new THREE.Color(); this.lit = new THREE.Color(); this.holoMat = new THREE.MeshLambertMaterial({ color: 0xd3e6f5, emissive: 0x4a6880, transparent: true, opacity: .3, depthWrite: false }); this.holoCut = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }); this.badMat = world.makeUnitMat({ transparent: true, opacity: .5, tint: 0xff6a5a });
    this.drive = new Drive(this); this.rot = new Rotors(this.scene, world, fx); this.lift = new RopeLift(this.scene); this.air = new AirView(this); this.after = new Aftermath(this); this.alive = new Alive(this); this.lampT = 0; this.fallen = new Fallen(this, MIX); this.face = new THREE.Color(); this.obs = new Map(); this.wrecks = []; this.ruins = []; this.pool = new Map(); this.time = 0; this.ghost = null;
    // instanced units
    this.lean = world.quality === 'low' || world.quality === 'med';   // weak graphics chips: shadows from the coarsest level, only around the point the camera looks at
    this.tgt = new THREE.Vector3(); this.tgtR = 0; this.cb = new Map(); this.minPx = world.quality === 'low' ? 2 : 1;
    this.bat = new Batches(this.scene, this.lean); this.bones = new Bones(); this.feet = new Feet(this.scene); this.footK = (sim.m.weather === 'rain' ? .85 : 1); this.ground = (x, z) => this.world.heightAt(x, z); this.gb = new Map(); this.nb = new Map(); this.rms = new Map(); this.xms = new Map(); this.store = extStore(); this.xmats = [];
    this.cam = null; this.fr = new THREE.Frustum(); this.cp = new THREE.Vector3(); this.K = 0; this.lodPx = LOD_PX[world.quality] || LOD_PX.high; this.lodBld = LOD_BLD[world.quality] || LOD_BLD.high; this.uMax = UNIT_TRIS[world.quality] || UNIT_TRIS.high; this.uTri = 0; this.uK = 1; this.tone = new THREE.Color(); this.regs = new Map(); this.frame = 0;
    // the game hands the view no camera: a probe that is drawn first each frame remembers the one the scene is rendered with
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.probe = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })); this.probe.frustumCulled = false; this.probe.renderOrder = -1e3;
    this.probe.onBeforeRender = (r, s, c) => { if (c && c.isPerspectiveCamera) this.cam = c; }; this.scene.add(this.probe);
    // conforming ground markers (selection rings, ranges, rally lines) in one dynamic mesh
    this.gmax = 24000; this.gpos = new Float32Array(this.gmax * 3); this.gcol = new Float32Array(this.gmax * 4); const g = this.gg = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.gpos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.gcol, 4).setUsage(THREE.DynamicDrawUsage));
    this.gmesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: true, fog: false })); this.gmesh.frustumCulled = false; this.gmesh.renderOrder = 5; this.scene.add(this.gmesh); this.gn = 0; this.brk = new Breakup(this); this.warm();
    if (globalThis.__dev) globalThis.__look = { LIFT, PUNCH, NAT, COAT, coatOf };      // the numbers of the look, for pictures and tuning
  }
  /** Pictures of what the battle shows first: what stands on the map, nearest to the headquarters first, then what both sides build and fire early, then ships. The rest is
   *  decoded when it first appears. ready(ms) resolves when they are there, at the latest after ms; the loading screen can wait for it. */
  warm() {
    if (!this.store) return; const s = this.sim, K = new Set(), add = k => { const n = nameOf(k); if (!BLDS[k]) K.add(n); };
    const p = s.m.player, far = e => (e.x - p[0]) ** 2 + (e.z - p[1]) ** 2;
    for (const e of s.ents.filter(e => !e.isB).sort((a, b) => far(a) - far(b))) { add(e.k); if (far(e) < 4900 && nameOf(e.k)) (this.firstSeen ||= new Set()).add(nameOf(e.k)); } for (const k of ['rifle', 'merkava', 'd9', 'truck', 'interceptor', 'rocket', 'missile']) add(k);
    if (s.econ || s.sea?.lanes.length) for (const k in UNITS) if (UNITS[k].trade) add(k); this.store.prewarm([...K]);
    if (typeof MODELS.bextReady === 'function' && MODELS.bextReady()) for (const k in BLDS) { const d = BLDS[k]; if (d.cost && !d.e && !isCivil(d) && k !== 'hq') for (const n of [0, 1]) this.stage(d.model + '@' + n, 'il'); }
  }
  /** what is being built, or has come onto the map out of sight, is painted before anybody sees it: no man stands there in the plain colour of the stand-in */
  soon() {
    if (!this.store) return; const K = [], W = this.warmed ||= new Set(), add = k => { if (!W.has(k)) { W.add(k); if (!BLDS[k]) K.push(nameOf(k)); } };
    for (const e of this.sim.ents) { if (!e.isB) add(e.k); if (e.q) for (const q of e.q) add(q.k); } if (K.length) this.store.prewarm(K);
  }
  ready(ms = 2000) { return this.store ? this.store.ready(ms, this.firstSeen) : Promise.resolve(); }
  // a building under construction: fence, footings and crane, then the body in two cuts inside a scaffold, then the finished body with the scaffold
  // (models 'key@0' .. 'key@3', true size). Returns true while the site stands in for the building itself.
  siteOf(e, o, fx) {
    if (typeof MODELS.bextReady !== 'function' || !MODELS.bextReady()) return false; const n = Math.min(3, known(e) * 4 | 0); let q = o.site;
    if (!q || q.n !== n) { if (q) this.alive.dust(e); const rm = this.bmodel(e.def.model + '@' + n, e.pal), b = this.spawn(rm), g = new THREE.Group(); g.add(b.g); q = o.site = { g, rm, body: b, lod: 1, n, w: 0 }; g.position.set(e.x, e.y, e.z); g.rotation.y = e.h || 0; g.scale.setScalar(o.k || 1); if (n < 3) this.stage(e.def.model + '@' + (n + 1), e.pal); }
    if (q.lod < 2 && this.inView(q.g.position, q.rm.radius * 1.3)) { if (q.rm.anim) q.rm.anim(q.body.n, this.time); const W = q.rm.weld; if (W && W.length && fx.weld && this.time > q.w) { q.w = this.time + .3 + Math.random() * .5; const p = W[Math.random() * W.length | 0], S = Math.sin(e.h || 0) * (o.k || 1), K = Math.cos(e.h || 0) * (o.k || 1); fx.weld(e.x + p[0] * K + p[2] * S, e.y + p[1] * (o.k || 1), e.z - p[0] * S + p[2] * K); } }
    // what will stand here is seen from the first moment: the finished building as a clear, pale image that gives way as the walls rise
    const show = e.team === 0 && n < 3; if (show && !o.holo) { const H = o.holo = this.make(e.def.model, e.pal, this.holoMat); H.scale.setScalar((o.k || 1) * 1.004); H.position.set(e.x, e.y + .06, e.z); H.rotation.y = e.h || 0; const L = []; H.traverse(m => { if (m.isMesh) L.push(m); }); for (const m of L) { m.castShadow = m.receiveShadow = false; m.renderOrder = 12; const q = new THREE.Mesh(m.geometry, this.holoCut); q.renderOrder = 11; m.add(q); } this.scene.add(H); this.holos.push([e, o]); }
    this.draw(q, WHITE); return n < 3;
  }
  // the images of buildings to come: gone when the walls stand, the site is given up or lost
  sweepHolos() { if (this.holos.length) this.holos = this.holos.filter(([e, o]) => { if (!e.dead && e.built < .75 && this.obs.get(e.id) === o) { o.holo.visible = o.g.visible; return true; } this.scene.remove(o.holo); o.holo = null; return false; }); }
  // the men of the camp stand in the yard of the barracks: a squad of ours in ranks, only a picture (no orders, nothing to hit)
  ranks(e, o, dt) {
    if (!o.yard) { const rm = this.rmodel(e.pal === 'il' ? 'rifle' : 'militant', e.pal); if (!rm.pose) return; o.yard = [0, 1].map(i => { const k = o.k || 1, S = Math.sin(e.h || 0), K = Math.cos(e.h || 0), px = (3.4 + i * 2.5) * k, pz = 3.9 * k, f = { id: e.id * 7 + i, def: { sp: 5 }, x: e.x + px * K + pz * S, z: e.z - px * S + pz * K, h: (e.h || 0) + .5, hp: 1, mhp: 1, sp: 0, kind: 'inf' }, q = muster(f, rm.pose), g = new THREE.Group(); f.y = this.world.heightAt(f.x, f.z); g.position.set(f.x, f.y, f.z); return { g, rm, e: f, squad: q, men: q.men, lod: 1 }; }); }
    for (const y of o.yard) if (this.inView(y.g.position, 4)) { this.round.t = this.sim.t; drill(y.squad, y.e, y.rm.pose, dt, this.ground, this.frame, this.round); const k = this.grow(y.g.position, 1); for (const m of y.men) m.big = k; this.draw(y, y.rm.tint); }
  }
  // site models are put together ahead of time, one per idle moment
  stage(key, pal) { const L = this.stg || (this.stg = []); if (this.rms.has('B|' + key + '|' + pal) || L.some(q => q[0] === key && q[1] === pal)) return; L.push([key, pal]); if (L.length > 1) return;
    const idle = f => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 60)), next = () => { if (this.gone) return; const q = L[0]; if (q) this.bmodel(q[0], q[1]); L.shift(); if (L.length) idle(next); }; idle(next); }
  // ---- models ----
  // what the instanced path draws for (key, side): { nodes:[{ name, pos, parent, lods:[geo x3] }], mat, radius, height, pose, tint }
  rmodel(key, pal) {
    const k = key + '|' + pal; let r = this.rms.get(k); if (r) return r;
    let x = this.xms.get(key);
    if (x === undefined) {
      x = null; const xm = this.store ? extModel(key) : null, tex = xm ? this.store.textures(key) : null;
      if (xm && tex) {
        try {
          const mat = this.world.makeUnitMat({ map: tex.map, normalMap: tex.normalMap, ormMap: tex.ormMap, side: xm.ds ? THREE.DoubleSide : THREE.FrontSide });
          if (mat && mat.map) { if (xm.side) sidePaint(mat, xm.side, xm.header.kind === 'inf' ? .22 : .5, capOf(xm.header), xm.key); if (xm.header.rig) this.bones.patch(mat); rollWheels(mat, key); tex.bind(mat); this.xmats.push([tex, mat]); x = { key, ext: true, header: xm.header, side: !!xm.side, nodes: discNodes(xm.nodes), mat, radius: xm.radius, height: xm.header.vh || xm.height, home: xm.home, pose: squadPose(xm.nodes, xm.header.rig), lodK: xm.header.lodScale || 1 }; if (x.pose) x.pose.mix = !!xm.header.mix; }
        } catch (e) { console.warn('view: downloaded model ' + key + ' not usable, built-in model instead', e); x = null; }
      }
      this.xms.set(key, x);
    }
    if (x) r = Object.assign({}, x, { tint: coatOf(key, x.header, pal), paint: x.side ? sideOf(pal) : null });
    else {
      const md = model(key, pal), nodes = md.nodes.map(p => ({ name: p.name, pos: p.pos, parent: -1, lods: [p.geo, p.geo, p.geo] })); let rad = .5;
      for (const p of md.nodes) { if (!p.geo.boundingSphere) p.geo.computeBoundingSphere(); const b = p.geo.boundingSphere; rad = Math.max(rad, Math.hypot(b.center.x + p.pos[0], b.center.y + p.pos[1], b.center.z + p.pos[2]) + b.radius); }
      r = { key, ext: false, nodes, mat: this.mat, radius: rad, height: md.height, pose: md.walk ? { stand: nodes[0].lods, walk: md.walk.map(g => [g, g, g]) } : null, tint: WHITE };
    }
    this.rms.set(k, r); return r;
  }
  // the same for a building. models.js upgrades its geometries in place when the texture layers arrive, so the coarser levels are
  // checked against the attribute they were made from (freshLods) and made again when it has changed
  bmodel(key, pal) {
    const k = 'B|' + key + '|' + pal; let r = this.rms.get(k); if (r) return r; const md = cityModel(key) || model(key, pal); let rad = .5;
    for (const p of md.nodes) { if (!p.geo.boundingSphere) p.geo.computeBoundingSphere(); const b = p.geo.boundingSphere; rad = Math.max(rad, Math.hypot(b.center.x + p.pos[0], b.center.y + p.pos[1], b.center.z + p.pos[2]) + b.radius); }
    rad *= BLDS[key.split('@')[0]]?.sc || 1;
    r = { key, ext: false, bld: true, lamps: this.dark ? modelLamps(md.nodes) : null, nodes: md.nodes.map(p => ({ name: p.name, pos: p.pos, parent: -1, lods: [p.geo, null, p.far || null], far: p.far || null, src: null })), mat: this.litMat[pal === 'civ' ? 'home' : pal === 'il' ? 'base' : 'foe'], radius: rad, height: md.height, pose: null, tint: WHITE, moving: md.nodes.length > 1, vents: md.vents || null, anim: md.anim || null, weld: md.weld || null };
    this.rms.set(k, r); return r;
  }
  freshLods(rm) {
    for (const nd of rm.nodes) {
      const g = nd.lods[0], at = g.attributes.position; if (nd.src === at) continue; nd.src = at; const n = at.count / 3;
      for (let i = 1; i < 3; i++) this.dropLod(nd, i);
      nd.lods[1] = nd.far ? (this.world.quality === 'low' ? nd.far : g) : simplified(g, Math.max(1800, n * .4 | 0), .08, .012);   /* library houses bring their own far shell */ nd.lods[2] = nd.far || simplified(g, Math.max(500, n * .14 | 0), .3, .04);
    }
  }
  // up to three points [x, y, z] on the roofs of a building kind, for its fires: the first on the highest roof, the others well apart.
  // The surface is read from above on a half unit grid; a place counts when it is level with its surroundings (no masts, chimneys, tanks)
  roofOf(rm) {
    const src = rm.nodes[0].lods[0].attributes.position; if (rm.roof && rm.roofSrc === src) return rm.roof; rm.roofSrc = src; const D = .5, N = 72, H = new Float32Array(N * N).fill(-9), T = [];
    for (const nd of rm.nodes) {
      const g = nd.lods[0], P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count;
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) { const v = ix ? ix.getX(i + k) : i + k; T[k * 3] = (P.getX(v) + nd.pos[0]) / D + N / 2; T[k * 3 + 1] = P.getY(v) + nd.pos[1]; T[k * 3 + 2] = (P.getZ(v) + nd.pos[2]) / D + N / 2; }
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = T, A = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(A) < 1e-6) continue;
        for (let z = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)); z < N && z + .5 <= Math.max(az, bz, cz); z++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); x < N && x + .5 <= Math.max(ax, bx, cx); x++) {
          const u = ((x + .5 - ax) * (cz - az) - (cx - ax) * (z + .5 - az)) / A, v = ((bx - ax) * (z + .5 - az) - (x + .5 - ax) * (bz - az)) / A; if (u < 0 || v < 0 || u + v > 1) continue; const y = ay + u * (by - ay) + v * (cy - ay), j = z * N + x; if (y > H[j]) H[j] = y;
        }
      }
    }
    const C = []; let top = 0;
    for (let z = 2; z < N - 2; z++) for (let x = 2; x < N - 2; x++) { const h = H[z * N + x]; if (h < .8) continue; let k = 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) if (Math.abs(H[(z + j) * N + x + i] - h) < .55) k++; if (k > 19) { C.push([(x + .5 - N / 2) * D, h, (z + .5 - N / 2) * D]); top = Math.max(top, h); } }
    const R = [], ok = C.filter(c => c[1] > top * .4);
    while (R.length < 3 && ok.length) { let b = null, bs = -1; for (const c of ok) { const d = R.length ? Math.min(...R.map(r => Math.hypot(r[0] - c[0], r[2] - c[2]))) : 0, s = R.length ? (d < 1.8 ? -2 : d + c[1] * .4) : c[1] * 4 - Math.hypot(c[0], c[2]) * .5; if (s > bs) { bs = s; b = c; } } if (!b) break; R.push(b); }
    return rm.roof = R.length ? R : [[0, rm.height * .5, 0]];
  }
  dropLod(nd, i) { const g = nd.lods[i]; nd.lods[i] = null; if (!g || g === nd.lods[0] || g === nd.far) return; const b = this.gb.get(g); if (b) { this.bat.drop(b); this.gb.delete(g); } const u = this.nb.get(g); if (u) { this.bat.drop(u); this.nb.delete(g); } const q = this.cb.get(g); if (q) { this.bat.drop(q); this.cb.delete(g); } g.dispose(); }
  // transform holders of one model instance: { g, parts:[Object3D per node], n:{ name: Object3D }, rm }
  spawn(rm) {
    const g = new THREE.Group(), parts = [], n = {};
    rm.nodes.forEach((nd, i) => { const o = new THREE.Object3D(), par = nd.parent >= 0 ? parts[nd.parent] : null, pp = par ? rm.nodes[nd.parent].pos : [0, 0, 0]; o.position.set(nd.pos[0] - pp[0], nd.pos[1] - pp[1], nd.pos[2] - pp[2]); o.userData.p = [o.position.x, o.position.y, o.position.z]; (par || g).add(o); parts.push(o); n[nd.name] = o; });
    return { g, parts, n, rm, lod: 1, props: parts.filter((o, i) => rm.nodes[i].name.startsWith('prop')) };   // propellers spin about their own Z
  }
  // the same shape in the plain unit material, which has no lit windows: buildings without power at night
  unlit(geo) { let b = this.nb.get(geo); if (!b) this.nb.set(geo, b = this.bat.make(geo, this.world.unitMat)); return b; }
  batch(geo, mat) { let b = this.gb.get(geo); if (!b) this.gb.set(geo, b = this.bat.make(geo, mat)); return b; }
  // where the camera looks on the ground, and how far around it units and buildings throw shadows
  // seen from high above, men and vehicles are drawn a little larger than from near: a squad stays three men with rifles and does not become three dots
  grow(p, inf) { if (!this.K) return 1; const f = Math.min(1, Math.max(0, (this.cp.distanceTo(p) - 45) / 75)); return 1 + (inf ? .5 : .18) * f * f * (3 - 2 * f); }
  aim(C) { const e = C.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10], h = Math.max(4, e[13] - this.world.heightAt(e[12], e[14])), t = Math.min(160, dy < -.05 ? h / -dy : 160); this.tgt.set(e[12] + dx * t, 0, e[14] + dz * t); this.tgtR = Math.min(120, Math.max(48, t * .95)); }
  // level of detail from the size on screen (with a little hysteresis so that nothing flickers at the border)
  lodOf(rm, p, prev) {
    if (!this.K) return 1; const px = rm.radius * (rm.lodK || 1) * (rm.pose && this.world.quality !== 'low' ? 1.9 : rm.ext && this.world.quality !== 'low' ? 1.3 : 1) * this.K / Math.max(1, this.cp.distanceTo(p)) / (rm.ext ? this.uK : 1), t = rm.bld ? this.lodBld : this.lodPx;
    let n = 0; for (const n1 = rm.ext ? 4 : 2; n < n1 && !(px > t[n] * (n >= prev ? .88 : 1.06)); n++);   // to the finer side of a border only when well past it
    return n;
  }
  // buildings are culled by region first (squares of 48 units, tested once a frame): of a large map only a few are on screen
  regionIn(e) {
    if (!this.K) return true; const a = e.x / 48 | 0, b = e.z / 48 | 0, k = b * 64 + a; let r = this.regs.get(k); if (!r) this.regs.set(k, r = { f: -1, on: true });
    if (r.f !== this.frame) { r.f = this.frame; SPH.center.set(a * 48 + 24, e.y, b * 48 + 24); SPH.radius = 72; r.on = this.fr.intersectsSphere(SPH); } return r.on;
  }
  inView(p, r) { if (!this.K) return true; SPH.center.copy(p); SPH.radius = r * 1.4 + 7; return this.fr.intersectsSphere(SPH); }
  drawHolder(h, c, side = h.rm.paint, sun = h.rm.radius > 1.5 && this.casts(h.g.matrixWorld.elements, h.rm.radius)) {
    const rm = h.rm, L = h.lod;
    for (let i = 0; i < h.parts.length; i++) { const nd = rm.nodes[i], m = h.parts[i].matrixWorld; if (nd.mark && rm.side || !h.parts[i].visible) continue; const geo = nd.lods[L]; if (geo) { this.bat.push(h.off ? this.unlit(geo) : this.batch(geo, rm.mat), m, c.r, c.g, c.b, side, geo.attributes.aHub && h.run); if (rm.ext) this.uTri += geo.index.count / 3; } if (sun || nd.sun && !this.lean) this.cast(nd.sun || nd.lods, rm, m); }
  }
  // does something at this place (matrix elements) throw a shadow? Tall things a little further out than small ones
  casts(e, r) { if (!this.lean) return false; const R = this.tgtR + r * 2; return (e[12] - this.tgt.x) ** 2 + (e[14] - this.tgt.z) ** 2 < R * R; }
  cast(lods, rm, m, i = 3, man = 0) { const g = lods[i] || lods[2] || lods[1] || lods[0]; if (!g) return; let b = this.cb.get(g); if (!b) this.cb.set(g, b = this.bat.make(g, rm.mat, 8, true)); this.bat.push(b, m, 1, 1, 1, null, man); }
  // plain meshes (ghosts)
  mesh(geo, mat = this.mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
  make(key, pal, mat) { const md = model(key, pal), g = new THREE.Group(), n = {}; for (const p of md.nodes) { const m = this.mesh(p.geo, mat); m.position.set(...p.pos); g.add(m); n[p.name] = m; m.userData.p = p.pos; } g.userData = { n, md }; return g; }
  add(e) {
    const o = { g: new THREE.Group(), e }; const d = e.def;
    if (e.isB) { if (!e.dead) this.brk.clear(e, Math.max(e.fw || d.s[0], e.fd || d.s[1]) / 2 - .5); if (this.ruins.length && !e.dead) this.ruins = this.ruins.filter(r => Math.max(Math.abs(r.x - e.x), Math.abs(r.z - e.z)) > r.r + Math.max(e.fw || d.s[0], e.fd || d.s[1]) / 2 - .5); const rm = o.rm = this.bmodel(faceOf(d, e), isCivil(d) ? 'civ' : e.pal), h = this.spawn(rm); o.lod = 1; o.g.add(h.g); o.body = h; o.n = h.n; o.k = d.sc || 1; o.h = rm.height * o.k; o.g.scale.setScalar(o.k); if (d.pile) o.piles = 1; }
    else {
      const rm = o.rm = this.rmodel(d.swarm ? 'quad' : d.model, isCivil(d) ? 'civ' : e.pal); o.lod = 1;
      if (e.kind === 'inf' && rm.pose) { o.squad = muster(e, rm.pose); o.men = o.squad.men; o.h = rm.pose.own ? 2.95 : 1.7; }
      else if (d.swarm) { o.quads = []; for (let i = 0; i < d.swarm; i++) { const q = this.spawn(rm); q.g.userData.ph = i * 2.4; o.g.add(q.g); o.quads.push(q); } o.h = 1.2; }
      else { const h = this.spawn(rm); o.g.add(h.g); o.body = h; o.n = h.n; o.h = rm.height; }
    }
    o.g.rotation.order = 'YXZ'; o.kick = 0; this.obs.set(e.id, o); e.vh = o.h; this.place(o, e, 1, true); return o;
  }
  // fog cell of a point: the grid belongs to the map (sim.nav.N cells a side)
  cell(x, z) { const s = this.sim, n = s.nav && s.nav.N || Math.round(Math.sqrt(s.seen.length)), c = v => Math.max(0, Math.min(n - 1, v / CELL | 0)); return c(z) * n + c(x); }
  visible(e) { return e.team === 0 || (e.isB ? e.spot || e.def.neutral && this.sim.seen[this.cell(e.x, e.z)] : this.sim.sees(e)); }
  place(o, e, dt, init) {
    const g = o.g, w = this.world;
    if (e.isB) { const b = known(e); g.position.set(e.x, e.y - (b < 1 && (isCivil(e.def) || !(typeof MODELS.bextReady === 'function' && MODELS.bextReady())) ? (1 - b) * (o.h + .5) : 0), e.z); if (init) g.rotation.y = e.h; }
    else if (e.kind === 'veh') {
      const yaw = this.drive.yaw(o, e, dt, init), s = Math.sin(yaw), c = Math.cos(yaw), L = e.r * .9, W = e.r * .6, hf = w.heightAt(e.x + s * L, e.z + c * L), hb = w.heightAt(e.x - s * L, e.z - c * L), hr = w.heightAt(e.x + c * W, e.z - s * W), hl = w.heightAt(e.x - c * W, e.z + s * W);
      Z.set(s * 2 * L, hf - hb, c * 2 * L); X.set(c * 2 * W, hr - hl, -s * 2 * W); Y.crossVectors(Z, X).normalize(); if (init || !o.up) o.up = Y.clone(); else o.up.lerp(Y, Math.min(1, dt * 9)).normalize(); Y.copy(o.up); Z.set(s, -(s * Y.x + c * Y.z) / Y.y, c).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z); g.quaternion.setFromRotationMatrix(M); g.position.set(e.x, Math.max((hf + hb) / 2, (hr + hl) / 2) * .6 + w.heightAt(e.x, e.z) * .4 + .02, e.z); this.drive.body(o, e, dt, g);
      // a tank goes through an orchard: the trees in its way fall away from the hull and stay lying
      if (e.def.ar === 'heavy' && !e.dead && !((e.x - o.tx) ** 2 + (e.z - o.tz) ** 2 < .3 && Math.abs(yaw - o.ta) < .25)) { o.tx = e.x; o.tz = e.z; o.ta = yaw; for (const k of [.4, -.4]) w.fell?.(e.x + s * e.r * k, e.z + c * e.r * k, e.r * .75); }      // bow and stern: none stands inside the hull
    } else if (isCopter(e)) lean(o, e, dt, this.time, init);
    else if (e.kind === 'ship') ride(o, e, dt, this.time, this.fx, init);
    else { g.position.set(e.x, e.y, e.z); let p = 0, r = 0; if (e.kind === 'jet') { r = (e.bank || 0) * 1.1; p = e.pitch || 0; } if (e.kind === 'uav') { r = e.bank || 0; p = e.pitch || 0; } g.rotation.set(p, e.h, r); }
  }
  // write one instanced entity (or its wreck) into the batches
  draw(o, c, side = o.rm.paint) {
    const g = o.g, rm = o.rm; if (!this.inView(g.position, rm.bld ? rm.radius + 6 : rm.radius)) return; if (this.K && rm.radius * this.K < this.minPx * this.cp.distanceTo(g.position)) return; if (rm.bld) this.freshLods(rm); if (!o.still) g.updateMatrixWorld(true); const sun = this.casts(g.matrixWorld.elements, rm.radius), L = o.lod = this.lodOf(rm, g.position, o.lod);
    if (!rm.bld) this.foot(o);
    if (o.men) { for (let i = 0; i < o.men.length; i++) { const m = o.men[i], q = rm.pose.mix ? MIX[i] : MIX[0]; if (!m.visible) continue; const P = rm.pose, G = P.rig ? P.nodes[m.set].lods : m.g ? P.walk[m.ph * P.walk.length | 0] : P.stand, geo = G[L] || G[2] || G[1] || G[0], k = P.rig ? pose(this.bones, P, m, this.time) : 0; if (geo) { this.bat.push(this.batch(geo, rm.mat), m.matrixWorld, c.r * q[0], c.g * q[1], c.b * q[2], side, k); if (rm.ext) this.uTri += geo.index.count / 3; } if (sun) this.cast(G, rm, m.matrixWorld, 4, k); } if (o.ch) { const r = extModel('chute') ? this.rmodel('chute', 'il') : null; if (r) { const b = this.batch(r.nodes[0].lods[L] || r.nodes[0].lods[0], r.mat); for (const k of o.ch.children) this.bat.push(b, k.matrixWorld, 1, 1, 1); } } }
    else if (o.quads) { for (const q of o.quads) if (q.g.visible) { q.lod = L; this.drawHolder(q, c, side, sun); } }
    else { o.body.lod = L; this.drawHolder(o.body, c, side, sun); if (o.fl) this.rot.draw(o, o.rm.paint); }
  }
  // the dark edge on the ground around a vehicle and under every man (unit-foot.js); at night weaker, the ground is dark by itself
  foot(o) {
    const rm = o.rm, e = o.e, F = this.feet, a = this.footK * (1 - .4 * this.world.env.lights); if (!e) return;
    if (o.men) { if (o.ch) return; for (const m of o.men) if (m.visible) { const E = m.matrixWorld.elements, k = Math.hypot(E[0], E[1], E[2]) || 1, w = .3 * k; F.add(E[12], this.world.heightAt(E[12], E[14]) + .05, E[14], w, 0, 0, 0, 0, w, .55, .62 * a); } return; }
    if (e.kind !== 'veh') return; let b = rm.foot; if (!b) { const n = rm.nodes.find(q => q.name === 'hull') || rm.nodes[0], g = n.lods[2] || n.lods[1] || n.lods[0]; if (!g) return; if (!g.boundingBox) g.computeBoundingBox(); const q = g.boundingBox; b = rm.foot = [(q.max.x - q.min.x) / 2, (q.max.z - q.min.z) / 2, (q.max.x + q.min.x) / 2 + n.pos[0], (q.max.z + q.min.z) / 2 + n.pos[2]]; }
    const E = o.g.matrixWorld.elements, w = b[0] * .96, l = b[1] * .97; if (E[5] < .5) return;      // thrown over: it lies on its side
    F.add(E[12] + E[0] * b[2] + E[8] * b[3], E[13] + E[1] * b[2] + E[9] * b[3] + .05, E[14] + E[2] * b[2] + E[10] * b[3], E[0] * w, E[1] * w, E[2] * w, E[8] * l, E[9] * l, E[10] * l, 1, .72 * a);
  }
  // a vehicle is bright and clean while it is whole; hurt it is stained, near its end it is black with soot and only then dull
  scorched(e, t) { const f = e.hp / e.mhp; if (f >= .6) return t; const k = f < .3 ? .26 : .3 + .7 * (f - .3) / .3; return this.tone2.copy(t).multiplyScalar(k); }
  // a damaged building darkens with soot, more the closer it is to collapse
  // and one without power stands dark (off: 0 has power .. 1 has none)
  worn(e, off) { const f = e.hp / e.mhp, p = 1 - .38 * off, w = this.wash(e); if (!(f < .7)) return off ? this.tone.copy(w).multiplyScalar(p) : w; const k = Math.min(1, (.7 - f) / .6); return this.tone.setRGB((1 - .62 * k) * p * w.r, (1 - .66 * k) * p * w.g, (1 - .69 * k) * p * w.b); }
  /** The plaster of a home: every house has its own coat (white, cream, ochre, rose, grey), the city of stone is all pale limestone. */
  wash(e) {
    if (!isCivil(e.def) || e.def.econ) return WHITE; const M = this.coats || (this.coats = new Map()); let c = M.get(e.id); if (c) return c;
    let city = null, best = 70 * 70; for (const q of this.sim.m.cities || []) { const d = (q.x - e.x) ** 2 + (q.z - e.z) ** 2; if (d < best) { best = d; city = q; } }
    const h = Math.abs(Math.sin(e.x * 12.9898 + e.z * 78.233) * 43758.5453) % 1, v = .93 + .13 * (h * 7.31 % 1), L = city && city.mix === 'stone' ? STONE : PLASTER, a = L[h * L.length | 0];
    M.set(e.id, c = new THREE.Color(a[0] * v, a[1] * v, a[2] * v)); return c;
  }
  update(dt, cam) {
    const s = this.sim, fx = this.fx, t = this.time += dt; if (cam) this.cam = cam;
    const C = this.cam; this.K = 0; if (C) { PM.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); this.fr.setFromProjectionMatrix(PM); this.cp.setFromMatrixPosition(C.matrixWorld); this.K = C.projectionMatrix.elements[5] * (typeof innerHeight === 'number' && innerHeight || 900) * .5; this.aim(C); }
    this.bat.begin(); this.bones.begin(); this.feet.begin(); this.brk.begin(dt); this.air.begin(); this.frame++; if (this.frame % 20 === 1) this.soon(); this.alive.begin(dt);
    { const f = this.uTri / this.uMax; this.uTri = 0; if (f > 1) this.uK = Math.min(6, this.uK * Math.min(1.25, 1 + (f - 1) * .5 + .01)); else if (f < .7 && this.uK > 1) this.uK = Math.max(1, this.uK * .985); }
    let fires = 0; for (const e of s.ents) {
      let o = this.obs.get(e.id); if (!o) o = this.add(e); const vis = this.visible(e) && !(this.empty && e.kind === 'inf' && Math.hypot(e.x - this.empty.x, e.z - this.empty.z) < this.empty.r); o.g.visible = vis; if (!vis && o.air) this.air.lost(o); if (!vis || o.still && !this.regionIn(e)) continue;
      // a finished building without moving parts is placed once; its matrices are reused until it is hit out of the world
      if (o.still && (known(e) < 1 || o.sx !== e.x || o.sz !== e.z || o.sy !== e.y || o.sh !== e.h)) { o.still = false; o.g.rotation.y = e.h; } if (!o.still) this.place(o, e, dt); if (e.kind === 'veh' && this.alive.gates.length) this.alive.roll(e, o.g, dt); if (e.kind === 'veh' || o.fl) { o.g.scale.setScalar(this.grow(o.g.position)); this.drive.ground(o, e, dt); } else if (o.men) { const k = this.grow(o.g.position, 1); for (const m of o.men) m.big = k; }
      if (o.men) {
        this.fallen.watch(o, e); this.round.t = s.t; drill(o.squad, e, o.rm.pose, dt, this.ground, this.frame, this.round);
        if (e.chute && !o.ch) { o.ch = new THREE.Group(); for (const [x, z] of o.squad.S) { const c = new THREE.Object3D(); c.position.set(x * 2.2, 1.15, z * 2.2); c.rotation.y = x * 7 + z; o.ch.add(c); } o.g.add(o.ch); } if (o.ch && !this.air.stick(e, o, dt)) { o.g.remove(o.ch); o.ch = null; e.chute = 0; } }
      else if (o.quads) this.air.swarm(e, o, dt);
      else {
        const n = o.n; if (e.isB) this.alive.step(e, o, dt);
        if (n.turret) {
          n.turret.rotation.y = aimed(o, e, s.t) ? o.th - (o.ride?.yaw ?? e.h) : e.isB || e.kind === 'ship' || e.kind === 'veh' ? (e.th ?? 0) - (o.ride?.yaw ?? e.h) : 0; if (e.def.ad || e.def.launch) { const th = e.isB ? this.alive.yaw(e, o) : e.th || 0; n.turret.rotation.y = o.ty = (o.ty ?? 0) + Math.atan2(Math.sin(th - (o.ty ?? 0)), Math.cos(th - (o.ty ?? 0))) * Math.min(1, dt * (e.def.ad ? 14 : 2)); } if (e.fireT && e.fireT !== o.ft) { o.ft = e.fireT; o.kick = e.def.w?.type === 'shell' ? .45 : .12; } o.kick *= Math.exp(-dt * 7); const p = n.turret.userData.p, a = n.turret.rotation.y;
          // a model with its own barrel lets the gun recoil into the turret; otherwise the whole turret nudges back
          if (recoil(o, e, s.t)) ; else if (n.barrel) { n.barrel.position.z = n.barrel.userData.p[2] - o.kick * .9; n.turret.position.set(p[0] - Math.sin(a) * o.kick * .12, p[1], p[2] - Math.cos(a) * o.kick * .12); } else n.turret.position.set(p[0] - Math.sin(a) * o.kick, p[1], p[2] - Math.cos(a) * o.kick);
        }
        alive(this, o, e, dt); if (o.fl) { this.rot.spin(o, e, dt, e.lift > 1.8 ? Math.min(1, .15 + (2.6 - e.lift) * 1.1) : 1); this.rot.seen(e, o); if (e.fireT && e.fireT !== o.ft) { o.ft = e.fireT; if (!e.b2) kick(o, e.pod ? 1 : -1); } } else { if (n.rotor) n.rotor.rotation.y = t * 26 % 6.283; if (n.trotor) n.trotor.rotation.x = t * 34 % 6.283; } if (n.radar && !e.isB && !(e.off > s.t)) n.radar.rotation.y += dt * 1.1; const pr = o.body && o.body.props; if (pr && pr.length) for (const q of pr) q.rotation.z = t * 38 % 6.283; if (e.kind === 'jet') this.air.jet(e, o, dt);
      }
      if (e.isB && known(e) >= 1 && (e.k === 'barracks' || e.k === 'ecamp')) this.ranks(e, o, dt);
      const site = e.isB && known(e) < 1 && !isCivil(e.def) && this.siteOf(e, o, fx); if (!(e.isB && known(e) < 1)) o.site = null; if (e.isB && !isCivil(e.def) && (o.stores || known(e) < 1) && MODELS.bextReady?.()) stores(this, e, o, dt);
      if (!site) { const off = e.isB && o.pw !== undefined ? 1 - o.pw : 0; if (o.body) o.body.off = e.isB && !o.lamp && this.dark; let c = e.isB && e.mhp ? this.worn(e, off) : e.kind === 'inf' || !e.mhp ? o.rm.tint : this.scorched(e, o.rm.tint); if (e.city !== undefined) { const k = FACE[s.m.cities[e.city].mix]; if (k) c = this.face.copy(c).multiply(k); } const hit = e.mhp && !e.def.civ ? blow(o, e, t, this.dark) : 1; if (hit > 1) c = this.lit.copy(c).multiplyScalar(hit); if (!(e.isB && this.brk.stand(e, o, c))) this.draw(o, c); }
      if (e.isB && !o.rm.moving && !o.still && known(e) >= 1) { o.g.updateMatrixWorld(true); o.still = true; o.sx = e.x; o.sy = e.y; o.sz = e.z; o.sh = e.h; }
      // damage smoke, dust, wakes
      if (e.team !== 2 && (o.fxT = (o.fxT || 0) - dt) <= 0) {
        o.fxT = .16 + Math.random() * .1; const f = e.hp / e.mhp;
        if (e.isB && known(e) >= 1) {   // three states: whole, hurt, badly hurt. The step from one to the next is a burst with dust, not a slow change
          const w = f < .3 ? 2 : f < .6 ? 1 : 0; if (o.worn !== undefined && w > o.worn) { const P = this.roofOf(o.rm), S = Math.sin(e.h || 0) * (o.k || 1), K = Math.cos(e.h || 0) * (o.k || 1); for (let i = 0; i < w; i++) { const q = P[(e.id + i * 3) % P.length], x = e.x + q[0] * K + q[2] * S, z = e.z - q[0] * S + q[2] * K; fx.explosion(x, e.y + q[1] * (o.k || 1) + .3, z, 1.6 + w * .5, 'ground', 'concrete'); fx.debris(x, e.y + q[1] * (o.k || 1) + .4, z, 4, 0x8a8478, 7); } } o.worn = w;
        }
        if (e.isB && known(e) >= 1 && f < .6) { o.fxT = f < .3 ? .07 : .13; const n = o.fxN = (o.fxN | 0) + 1, spots = f < .3 ? 5 : 2, k = n % spots, P = this.roofOf(o.rm), q = P[(e.id + k) % P.length], S = Math.sin(e.h || 0) * (o.k || 1), K = Math.cos(e.h || 0) * (o.k || 1), x = e.x + q[0] * K + q[2] * S, y = e.y + q[1] * (o.k || 1), z = e.z - q[0] * S + q[2] * K; fx.smokePuff(x, y + .5, z, (1.6 + (1 - f) * 2.4) * (k ? .75 : 1) * (this.alive.fix.has(e) ? .7 : 1), .75, 2.6, 2.4); if (f < .3 ? k < 3 : k === 0 && f < .5) fx.fire(x, y + .05, z, k ? 1.1 : 1.5); }   // near the end it burns in several places
        else if (e.isB && known(e) >= 1) this.alive.smoke(e, o);   // stacks of a running plant
        else if (!e.isB && e.kind !== 'inf' && e.kind !== 'ship' && f < .45) fx.smokePuff(e.x, e.y + 1.4, e.z, 1.1, .7, 1.4, 2);
      }
      if (e.kind === 'ship') { if (e.def.trade) burning(o, e, dt, fx, s, this.world.env.lights, this.world.quality === 'low' || e.hp < e.mhp * .32 && ++fires > 2); else smoking(o, e, dt, fx); } else if (e.k === 'crig') platform(o, e, dt, fx, s, this.world.env.lights);
    }
    (this.crowns ||= new Crowns(this)).update(dt);      // trees in front of a unit thin out
    for (const [id, o] of this.obs) if (!s.byId.has(id)) { this.air.lost(o); this.obs.delete(id); } this.sweepHolos();
    this.projectiles(s.proj, dt); this.projectiles(s.flys, dt); this.air.end(); this.lift.update(this, dt, this.dark ? this.world.env.lights : 0); this.charges(s.chg?.list); this.air.flares(dt); if (dt > 0) this.rot.wind(dt, this.tgt, this.world.quality === 'low'); this.after.draw(dt); if (!this.empty) this.fallen.draw(dt); this.stepWrecks(dt);
    for (const [, l] of this.pool) for (const m of l) { if (m.used) { const g = m.g; if (this.inView(g.position, m.rm.radius)) { g.updateMatrixWorld(true); m.lod = this.lodOf(m.rm, g.position, m.lod); this.drawHolder(m, m.rm.tint); } } m.used = false; }
    for (const w of this.wrecks) this.draw(w.o, w.end?.sea ? this.tone.copy(WHITE).lerp(BURNT, Math.min(1, .35 + w.t / 9)) : BURNT, w.o.rm.paint ? BURNT_SIDE : null); for (const r of this.ruins) if (r.t < s.t) this.draw(r, SOOT); this.brk.draw(dt);
    this.scars?.update(dt, id => { const e = s.byId.get(id), o = this.obs.get(id); if (o && e) return { g: o.g, hp: e.hp / e.mhp }; const w = this.wrecks.find(w => w.e.id === id); return w ? { g: w.g, hp: 0 } : null; });
    if (this.world.water) (this.flot ||= new Flotsam(this.scene, this.world)).update(dt, s.t, this.fx, this.world.env.lights);
    if (this.world.water) (this.wakes ||= new Wakes(this.scene, this.world.water, this.world.water.U)).update(s.ents, dt, e => this.visible(e), Math.min(1, this.world.env.lights));
    this.bat.end(); this.bones.end(); this.feet.end(); this.rot.end(); if (this.dark) { if (this.world.env.lights > .02) this.lights(); else this.hl.flush(0); this.alive.night(this.world.env.lights); } if (this.dark && this.sim.sea) (this.seaL ||= new SeaLights(this.scene)).update(this.sim, this.world.env.lights, e => this.visible(e), this.time);
  }
  // lamps of the standing buildings the player knows (sent only when that set changes) and headlights of moving vehicles
  lights() {
    const s = this.sim, on = e => e.isB && !e.dead && known(e) >= 1 && this.alive.lit(e) && !e.shut && !e.def.pile && !e.def.launch && e.k !== 'tunnel' && this.visible(e), H = this.heads; let sig = 0; H.length = 0;
    for (const e of s.ents) { if (on(e)) sig = (sig * 31 + e.id + 1) | 0; else if (e.kind === 'veh' && !e.dead && this.visible(e)) { const o = this.obs.get(e.id), go = e.sp > .4; if (go) H.push(e.x, e.z, Math.sin(e.h), Math.cos(e.h)); if (o?.rm && o.g && this.inView(o.g.position, o.rm.radius + 8)) this.hl.add(o, e.team !== 0, go ? 1 : .5); } else if (e.kind === 'heli' && !e.dead && this.visible(e)) { const o = this.obs.get(e.id); if (o?.fl && this.inView(o.g.position, 8)) this.hl.nav(o, this.time, e.id); } }
    if (sig !== this.lsig && this.time > this.lampT) { this.lampT = this.time + .09; this.lsig = sig; setBaseLights(s.ents.filter(on).map(e => ({ x: e.x, y: e.y, z: e.z, r: e.r, team: isCivil(e.def) ? 2 : e.team, rot: e.h, lamps: this.obs.get(e.id)?.rm?.lamps }))); }
    setMovingLights(H); this.hl.flush(Math.min(1, this.world.env.lights * 1.2));
  }
  projectiles(list, dt) {
    for (const p of list) {
      if (!p.model || p.dead || p.rope) continue; const pal = p.pal || (p.team ? this.sim.m.pal : 'il'), k = p.model + '|' + pal; let l = this.pool.get(k); if (!l) this.pool.set(k, l = []);
      let m = p.mesh; if (!m) { m = l.find(q => !q.own); if (!m) { m = this.spawn(this.rmodel(p.model, pal)); l.push(m); } this.air.gone(m); m.own = p; p.mesh = m; }
      m.used = true; const g = m.g, q = seenAt(p); g.position.set(q.x - (p.bx || 0), q.y + (p.by || 0), q.z - (p.bz || 0)); if (p.site) this.alive.motor(p, g.position); if (p.off && p.t < .6) { const k = 1 - p.t / .6; g.position.x += p.off[0] * k; g.position.y += p.off[1] * k; g.position.z += p.off[2] * k; } g.scale.setScalar(p.type !== 'int' ? 1 : p.sp < 65 ? 1.2 : p.sp < 90 ? 1.3 : 1.7); if (p.type === 'int') this.fx.glint(g.position.x, g.position.y, g.position.z, 1.2);
      if (p.L) { g.rotation.order = 'YXZ'; g.rotation.set(p.pitch || 0, p.h, p.bank || 0); } else { V.set(p.rise ? p.lx || 0 : q.vx || 0, q.vy || 0, p.rise ? p.lz || 0 : q.vz || 0); if (V.lengthSq() > .01) { V.normalize(); g.quaternion.setFromUnitVectors(V2.set(0, 0, 1), V); if (Math.abs(V.y) < .97) { Z.copy(V); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z); g.quaternion.setFromRotationMatrix(M); }
        if (p.type === 'int') { const k = g.scale.x; g.scale.z = k * 1.3; g.position.addScaledVector(V, k * 1.25); } } }      // the flame burns at its tail, not over it: a slender body rides ahead of it
      if (p.type === 'homing' && !p.lit) { const q = g.position, b = m.rm?.radius ?? .8; this.fx.glint(q.x - V.x * b, q.y - V.y * b, q.z - V.z * b, .9); }      // the motor burns at the tail
      const n = m.n; if (n.rotor) n.rotor.rotation.y = this.time * 30; if (m.props) for (const q of m.props) q.rotation.z = this.time * 38 % 6.283;
      if (p.L) this.air.fly(p, m, dt); else this.air.shot(p, m, dt);
    }
    for (const [, l] of this.pool) for (const m of l) if (m.own?.dead) { this.air.gone(m); m.own = null; }
  }
  // road charges that have been found
  charges(L) {
    if (!L?.length) return; const G = this.chg ||= new Map(); for (const c of L) { if (!c.known) continue; let m = G.get(c.id); if (!m) { G.set(c.id, m = this.spawn(this.bmodel('charge', this.sim.m.pal))); m.g.position.set(c.x, this.world.heightAt(c.x, c.z), c.z); m.g.rotation.y = c.id * 2.1; m.g.scale.setScalar(1.6); m.g.updateMatrixWorld(true); this.world.clearDecor?.(c.x, c.z, 2.5); }
      if (this.inView(m.g.position, 3)) { this.freshLods(m.rm); m.lod = 0; this.drawHolder(m, m.rm.tint); } }
  }
  /** A missile comes near a helicopter: it breaks away to the side (the flares are in view-air.js). */
  evade(e, p) { const o = this.obs.get(e.id); if (o?.fl) breakTurn(o, e, p, this.time); }
  /** A ship was struck: the mark stays on its hull, and if it burns later it burns there first. */
  scar(a) { const o = this.obs.get(a.e.id); if (!o || !o.g.visible) return; const p = (this.scars ||= new Scars(this.scene)).add(a.e, o, a.x, a.y, a.z, a.r); if (p) o.scar = p; }
  die(e) {
    this.after.fall(e);
    const o = this.obs.get(e.id); if (!o) return; this.air.lost(o); this.obs.delete(e.id); if (o.men && o.g.visible && !e.sold) this.fallen.all(o, e, e.hitBy); if (!o.g.visible || e.kind === 'inf' || o.quads || e.sold || e.k === 'dboat' && e.hp > 0) return; if (e.k === 'moto') return unseat(this, e); if (e.isB && this.brk.fall(e, o, e.city !== undefined && FACE[this.sim.m.cities[e.city].mix])) return;   // it comes down in pieces
    o.still = false; this.wrecks.push({ g: o.g, o, e, t: 0, h: o.h, air: !!e.def.alt && !(e.st === 'park'), v: [Math.sin(e.h) * e.sp * .7, 0, Math.cos(e.h) * e.sp * .7], sx: Math.random() * 3 - 1.5, y0: o.g.position.y, tilt: (Math.random() - .5) * .3, f: 0, ruin: e.isB && this.ruin(e, o.h), end: !e.isB && this.ending(e, o) });
  }
  // rubble of a destroyed building: a library ruin fitted to its footprint, shown while the dust of the collapse hides the change. It stays
  // until something new is built there; the oldest go when there are many. Units drive over it (the ground is free again).
  ruin(e, h) {
    if (typeof MODELS.ruinOf !== 'function' || !MODELS.bextReady() || e.def.pile) return false; const w = e.fw || e.def.s[0], d = e.fd || e.def.s[1], side = isCivil(e.def) ? 'civ' : e.pal === 'il' ? 'il' : 'foe';
    const q = MODELS.ruinOf(w, d, side, h, e.id), rm = this.bmodel(q.key, side === 'civ' ? 'civ' : e.pal), b = this.spawn(rm), g = new THREE.Group(); if (!rm.nodes[0].lods[0].attributes.position.count) return false;
    g.add(b.g); g.position.set(e.x, e.y, e.z); g.rotation.y = e.h + (e.id & 2 ? Math.PI : 0); g.scale.set(q.sx, q.sy, q.sz); g.updateMatrixWorld(true);
    this.ruins.push({ g, rm, body: b, lod: 1, still: true, x: e.x, z: e.z, r: Math.max(w, d) / 2, t: this.sim.t + .9, burn: this.sim.t + 38 + Math.max(w, d) * 2, f: 0 }); if (this.ruins.length > 80) this.ruins.shift(); return true;
  }
  // How a vehicle or a helicopter ends. The heavy ones are in guns.js: each kind has its own way, a turret that flies or a hull that burns out through the roof.
  // Only a picture: for the rules it is dead already.
  ending(e, o) {
    const n = o.n || {}, R = Math.random, s = R() < .5 ? -1 : 1;
    if (e.kind === 'ship') return sinking(e);
    if (e.kind === 'heli' && !e.def.swarm) return { heli: 1, yaw: 1.75 * s, side: s };
    if (HEAVY[e.k]) return heavyEnd(e, o);
    if (FRAIL[e.k]) return burnout(e, o); if (e.kind !== 'veh' || e.def.suicide) return null;   /* a car bomb stopped in time burns out without a blast */ const T = n.turret, big = !!T && e.r > 1.5;
    return { T: big ? T : null, y0: T ? T.position.y : 0, at: big && R() < .5 ? 1.7 + R() * .6 : .06, v: null, s, pops: big ? [.17 + R() * .25, .45 + R() * .25] : [], hop: 0, vh: big ? 1.6 : 4.2, big };
  }
  stepEnd(w, dt) {
    if (w.end.sea) { sink(w, dt, this.fx, this.world.waterY, this.world.env.lights, this.flot); return; }
    const E = w.end, g = w.g, p = g.position, fx = this.fx, H = (x, z) => Math.max(this.world.heightAt(x, z), this.world.waterY);
    if (E.light) return burn(this, w, dt);
    if (E.heavy) return stepHeavy(this, w, dt);
    if (E.heli) {
      if (!E.down) {   // it spins faster and faster on a circle and sinks slowly; after a second and a half the blades are gone and nothing holds it any more
        E.yaw = Math.sign(E.yaw) * Math.min(5.3, Math.abs(E.yaw) + 2.1 * dt); g.rotation.y += E.yaw * dt; g.rotation.z += (E.side * .38 - g.rotation.z) * dt * 1.4; g.rotation.x += (.3 - g.rotation.x) * dt; const c = Math.cos(E.yaw * dt * .5), d = Math.sin(E.yaw * dt * .5), vx = w.v[0] * c + w.v[2] * d; w.v[2] = w.v[2] * c - w.v[0] * d; w.v[0] = vx;
        w.v[1] -= (E.cut ? 15 : 2.6) * dt; p.x += w.v[0] * dt; p.y += w.v[1] * dt; p.z += w.v[2] * dt; const n = w.o.n; if (w.o.fl) this.rot.spin(w.o, w.e, dt, Math.max(.3, 1 - w.t * .45), E.cut ? 0 : 1); else if (n.rotor && !E.cut) n.rotor.rotation.y = (n.rotor.rotation.y + 26 * dt) % 6.283;
        if (!E.cut && w.t > 1.5) { E.cut = 1; if (n.rotor && !w.o.fl) n.rotor.scale.setScalar(1e-3); fx.explosion(p.x, p.y + 1.6, p.z, 1.5, 'air'); fx.debris(p.x, p.y + 2, p.z, 7, 0x2a2c2e, 9); fx.blades(p.x, p.y + 2.2, p.z, w.v[0], w.v[2]); }
        if ((w.f -= dt) < 0) { w.f = .05; fx.smokePuff(p.x, p.y + .6, p.z, 1.7, .92, 2.6, 1); fx.fire(p.x, p.y + .4, p.z, 1.1); }
        const y = H(p.x, p.z); if (p.y <= y + .35) { E.down = w.t; E.wet = y <= this.world.waterY + .02; if (n.rotor && !w.o.fl) n.rotor.scale.setScalar(1e-3); p.y = y + (E.wet ? -.6 : .15); g.rotation.x = .16; g.rotation.z = E.side * .42; fx.explosion(p.x, y + .5, p.z, 2.4, 'ground'); fx.debris(p.x, y + 1, p.z, 9, 0x34383a, 8); fx.wash(p.x, y, p.z, 4.1, 1); if (E.wet) fx.impact(p.x, y, p.z, 'water'); else fx.dust(p.x, y, p.z, 4); if (!E.cut) fx.blades(p.x, y + 1.6, p.z, w.v[0], w.v[2]); E.cut = 1; w.o.discK = 0; }
        return; }
      const t = w.t - E.down; if (E.wet) { p.y -= dt * 1.2; if (t > 5) w.done = true; return; }
      if (!E.last && t > 1.5) { E.last = 1; fx.explosion(p.x, p.y + .6, p.z, 4.2, 'ground', 'metal', 'fuel'); fx.debris(p.x, p.y + 1, p.z, 16, 0x2a2c2e, 12); g.rotation.z *= 1.5; p.y -= .25; }
      this.burn(w, dt, t, 9); if (t > 9) p.y -= dt * .4; if (t > 15) w.done = true; return;
    }
    while (E.pops.length && w.t > E.pops[0]) { E.pops.shift(); const a = Math.random() * 6.3; fx.explosion(p.x + Math.cos(a) * 1.6, p.y + 1.1, p.z + Math.sin(a) * 1.6, 1.2, 'ground', 'metal'); }
    // the charges burn off first: a jet of flame straight up out of the turret ring, then the hull goes
    if (E.at > 1 && w.t > .25 && w.t < E.at && (E.jet = (E.jet || 0) - dt) < 0) { E.jet = .05; fx.torch?.(p.x, p.y + 1.7, p.z, .8 + .45 * Math.min(1, w.t)); }
    if (E.at !== null && w.t >= E.at) {
      if (E.at > 1) { fx.explosion(p.x, p.y + 1, p.z, 4, 'ground', 'metal', 'ammo'); fx.debris(p.x, p.y + 1.4, p.z, 12, 0x26282a, 12); }
      fx.scrap(p.x, p.y + 1, p.z, E.big ? 9 : 5, E.big ? 11 : 9); E.at = null; if (!E.big) E.roll = E.s * (1.2 + Math.random()); E.hop = E.vh; if (E.T) { const a = Math.random() * 6.3, q = 1.6 + Math.random() * 2.2; E.v = [Math.sin(a) * q, 13 + Math.random() * 4, Math.cos(a) * q]; E.w = [E.s * (2.4 + Math.random() * 2), 1.5 * E.s, 1.4 - Math.random() * 2.8]; E.b = 0; }
    }
    // the hull jumps and comes down hard
    if (E.hop !== null && E.at === null) { E.y = (E.y || 0) + E.hop * dt; E.hop -= 14 * dt; if (E.roll) g.rotation.z += E.roll * dt; if (E.y <= 0 && E.hop < 0) { E.y = 0; if (E.hop < -2.4) { E.hop *= -.25; if (E.roll) E.roll *= .3; } else E.hop = null; } p.y = w.y0 + (E.y || 0); }
    // the turret with its gun: up, over, down beside the hull; it bounces, slides and stays
    if (E.v) {
      const T = E.T, q = T.position, s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y); E.v[1] -= 15 * dt; q.x += E.v[0] * dt; q.y += E.v[1] * dt; q.z += E.v[2] * dt; T.rotation.x += E.w[0] * dt; T.rotation.y += E.w[1] * dt; T.rotation.z += E.w[2] * dt; const x = p.x + q.x * c + q.z * s, z = p.z - q.x * s + q.z * c, gy = H(x, z) - p.y + .45;
      if (E.v[1] > -3 && !E.b && (E.f = (E.f || 0) - dt) < 0) { E.f = .05; fx.smokePuff(x, p.y + q.y, z, .9, .85, 1.7, .5); fx.fire(x, p.y + q.y, z, .7); }
      const over = Math.hypot(q.x, q.z) < 1.7, floor = over ? E.y0 + .1 : gy; if (q.y < floor && E.v[1] < 0) { q.y = floor; E.b++; fx.dust(x, H(x, z) + .1, z, 2.2); fx.debris(x, p.y + q.y, z, 4, 0x34363a, 4); if (E.b > 3 && !over) { E.v = null; this.rest(T); } else { E.v[1] = Math.max(over ? 3 : 0, -E.v[1] * .32); const k = over ? 1.7 : .5; E.v[0] = (E.v[0] || .5) * k; E.v[2] *= k; for (let i = 0; i < 3; i++) E.w[i] *= .4; } }
    }
    this.burn(w, dt, w.t, E.big ? 11 : 6); if (w.t > 12) p.y -= dt * .4; if (w.t > 18) w.done = true;
  }
  rest(T) { const r = T.rotation, up = Math.cos(r.x) * Math.cos(r.z) > 0; r.x = (up ? 0 : Math.PI) + .12; r.z = .16; }
  burn(w, dt, t, secs) { const p = w.g.position; if (t > secs || (w.f -= dt) > 0) return; w.f = .14; const k = 1 - t / secs; this.fx.smokePuff(p.x, p.y + 1.3, p.z, 1 + 1.1 * k, .88, 3, 2.6); if (k > .4) this.fx.fire(p.x, p.y + 1, p.z, .8 + k * .6); }
  stepWrecks(dt) {
    // what has been destroyed burns on for a while: a dark column over the ruin, seen from far away
    for (let i = Math.max(0, this.ruins.length - 6); i < this.ruins.length; i++) { const r = this.ruins[i], left = r.burn - this.sim.t; if (left <= 0 || (r.f -= dt) > 0) continue; r.f = .3 + Math.random() * .12; const k = Math.min(1, left / 18), a = Math.random() * 6.3, q = r.r * .35 * Math.random(), x = r.x + Math.cos(a) * q, z = r.z + Math.sin(a) * q, y = r.g.position.y + .8; this.fx.smokePuff(x, y, z, (1.8 + r.r * .32) * (.5 + .5 * k), .85, 4.6, 3.1); if (left > 16) this.fx.fire(x, y - .4, z, 1 + r.r * .12); }
    for (const w of this.wrecks) {
      w.t += dt; const g = w.g, p = g.position; if (w.end) { this.stepEnd(w, dt); continue; } if (w.air) { w.v[1] -= 14 * dt; p.x += w.v[0] * dt; p.y += w.v[1] * dt; p.z += w.v[2] * dt; g.rotation.z += w.sx * dt; g.rotation.x += dt * .8; if ((w.f -= dt) < 0) { w.f = .05; this.fx.smokePuff(p.x, p.y, p.z, 1.5, .8, 1.8, .6); this.fx.fire(p.x, p.y, p.z, 1); } if (p.y < Math.max(this.world.heightAt(p.x, p.z), this.world.waterY)) { this.fx.explosion(p.x, p.y + .5, p.z, 3.6, 'ground', undefined, 'fuel'); w.done = true; } continue; }
      if (w.e.isB) {
        // A house does not sink straight down: the walls give way on one side, it shudders and leans there, then the floors crash into each other while it drops,
        // faster and faster (a tower topples, a low hall falls flat, floor on floor), behind a wall of dust that runs along its foot; the larger it is the longer it takes
        const tall = w.h / Math.max(4, Math.min(w.e.fw || w.e.def.s[0], w.e.fd || w.e.def.s[1])), F = w.F ||= { d: Math.random() < .5 ? 1 : -1, ax: Math.random() < .5, T: 1.5 + Math.min(1.1, w.e.r * .06), W: w.e.fw || w.e.def.s[0], D: w.e.fd || w.e.def.s[1], sy: g.scale.y, n: 0, q: g.quaternion.clone() }, T = F.T, a = Math.min(1, w.t / .55), k = Math.max(0, Math.min(1, (w.t - .4) / (T - .4))), k2 = k * k;
        const lean = F.d * (.035 * a * a + (tall > 1.1 ? .4 : tall < .5 ? .05 : .27) * k2), side = (F.ax ? F.W : F.D) * .5, shiver = w.t < T ? Math.sin(w.t * 47) * .06 * (1 - k) * a : 0; g.scale.y = F.sy * (1 - .5 * k2); g.quaternion.copy(F.q); if (F.ax) g.rotateZ(-lean); else g.rotateX(lean); g.rotateY(F.d * .06 * k2);
        p.x = w.e.x + shiver; p.z = w.e.z - shiver; p.y = w.y0 - k2 * (w.h * (w.ruin ? .62 : .5) + (w.ruin ? side * .2 + .5 : 0));
        if (w.t < T + .3 && (F.n -= dt) < 0) { F.n = .06; const e = Math.random() * 4 | 0, u = Math.random() - .5, X = (e < 2 ? (e ? .52 : -.52) : u) * F.W, Z = (e < 2 ? u : e === 2 ? .52 : -.52) * F.D, c = Math.cos(w.e.h), S = Math.sin(w.e.h), up = Math.random() < .4 ? w.h * (1 - k) * .75 : 0; this.fx.smokePuff(w.e.x + X * c + Z * S, w.y0 + .7 + up, w.e.z - X * S + Z * c, 3.4 + side * .3, .3, 3.2, 1); if (Math.random() < .3) this.fx.debris(w.e.x + X * c + Z * S, w.y0 + 1 + up, w.e.z - X * S + Z * c, 4, 0x9a9284, 7); }
        if (w.t > 24) p.y -= dt * .3; if (w.t > 34) w.done = true; if (w.t < 20 && (w.f -= dt) < 0) { w.f = .22; this.fx.smokePuff(p.x, w.y0 + 1, p.z, 3, .8, 4, 2.4); if (w.t < 11) this.fx.fire(p.x + (Math.random() - .5) * 4, w.y0 + .6, p.z + (Math.random() - .5) * 4, 1.8); } }
      else { if (w.t > 13) p.y -= dt * .4; if (w.t > 18) w.done = true; if (w.t < 10 && (w.f -= dt) < 0) { w.f = .15; this.fx.smokePuff(p.x, p.y + 1.2, p.z, 1.5, .85, 2.6, 2.4); if (w.t < 6) this.fx.fire(p.x, p.y + 1, p.z, 1.1); } }
    }
    this.wrecks = this.wrecks.filter(w => !w.done);
  }
  setGhost(k, x, z, ok) { if (this.ghost && this.ghost.k !== k) { this.scene.remove(this.ghost.g); this.ghost = null; } if (!k) return; if (!this.ghost) { this.ghost = { k, g: this.make(nameOf(k), isCivil(BLDS[k]) ? 'civ' : 'il', this.okMat) }; this.scene.add(this.ghost.g); this.ghost.g.traverse(m => { m.castShadow = false; }); } const g = this.ghost.g; g.scale.setScalar(BLDS[k].sc || 1); g.position.set(x, this.world.heightAt(x, z) + .05, z); const mt = ok ? this.okMat : this.badMat; g.traverse(m => { if (m.isMesh) m.material = mt; }); }
  // ---- ground markers ----
  begin() { this.gn = 0; }
  quad(ax, az, bx, bz, cx, cz, dx, dz, c, a) { if (this.gn + 6 > this.gmax) return; const P = this.gpos, C = this.gcol, h = (x, z) => Math.max(this.world.heightAt(x, z), this.world.waterY) + .16; const y = [h(ax, az), h(bx, bz), h(cx, cz), h(dx, dz)], q = [ax, y[0], az, bx, y[1], bz, cx, y[2], cz, ax, y[0], az, cx, y[2], cz, dx, y[3], dz]; P.set(q, this.gn * 3); for (let i = 0; i < 6; i++) { const j = (this.gn + i) * 4; C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b; C[j + 3] = a; } this.gn += 6; }
  ring(x, z, r, w, c, a = .9, dash = 0) { const n = Math.max(18, Math.min(110, r * 5 | 0)); for (let i = 0; i < n; i++) { if (dash && i % dash === 0) continue; const p = i / n * 6.2832, q = (i + 1) / n * 6.2832, s0 = Math.sin(p), c0 = Math.cos(p), s1 = Math.sin(q), c1 = Math.cos(q); this.quad(x + s0 * r, z + c0 * r, x + s1 * r, z + c1 * r, x + s1 * (r + w), z + c1 * (r + w), x + s0 * (r + w), z + c0 * (r + w), c, a); } }
  /** Ground marker of one entity in the colours of its side, for selection and hover. Ours: closed ring with a light rim. An enemy:
   *  ring open at four corners with a dark rim, so that the two differ by shape and by brightness as well. Buildings: a frame. */
  side(e, a = .9) {
    const s = sideOf(isCivil(e.def) ? 'civ' : e.pal || (e.team === 1 ? this.sim.m.pal : 'il')); if (e.isB) return this.mark(e, s.m, a);
    const r = e.r + .3, foe = e.team === 1, n = Math.max(20, Math.min(64, r * 9 | 0));
    for (const [r0, w, c, k] of [[r, .24, s.m, a], [r + .24, .09, foe ? DARK : s.pal === 'us' ? s.t : WHITE, a * .8]]) for (let i = 0; i < n; i++) {
      if (foe && (i / n * 4 + .5) % 1 < .3) continue; const p = i / n * 6.2832, q = (i + 1) / n * 6.2832, s0 = Math.sin(p), c0 = Math.cos(p), s1 = Math.sin(q), c1 = Math.cos(q);
      this.quad(e.x + s0 * r0, e.z + c0 * r0, e.x + s1 * r0, e.z + c1 * r0, e.x + s1 * (r0 + w), e.z + c1 * (r0 + w), e.x + s0 * (r0 + w), e.z + c0 * (r0 + w), c, k);
    }
  }
  line(x0, z0, x1, z1, w, c, a, dash) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.4), px = (z1 - z0) / (L || 1) * w / 2, pz = -(x1 - x0) / (L || 1) * w / 2; for (let i = 0; i < n; i++) { if (dash && i % 2) continue; const a0 = i / n, b0 = (i + 1) / n, ax = x0 + (x1 - x0) * a0, az = z0 + (z1 - z0) * a0, bx = x0 + (x1 - x0) * b0, bz = z0 + (z1 - z0) * b0; this.quad(ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz, ax + px, az + pz, c, a); } }
  rect(x, z, w, d, c, a = .9) { const X = w / 2 + .5, Z = d / 2 + .5; this.line(x - X, z - Z, x + X, z - Z, .22, c, a); this.line(x + X, z - Z, x + X, z + Z, .22, c, a); this.line(x + X, z + Z, x - X, z + Z, .22, c, a); this.line(x - X, z + Z, x - X, z - Z, .22, c, a); }
  /** Marker around a building, turned with it. Bases and enemy buildings: a closed frame in colour c. Civil ones: neutral light
   *  grey corner brackets, so that they never look like something to command. */
  mark(e, c, a = .9) {
    const d = e.def, X = d.s[0] / 2 + .5, Z = d.s[1] / 2 + .5, s = Math.sin(e.h || 0), k = Math.cos(e.h || 0), L = (x0, z0, x1, z1, w, q) => this.line(e.x + x0 * k + z0 * s, e.z - x0 * s + z0 * k, e.x + x1 * k + z1 * s, e.z - x1 * s + z1 * k, w, q, a);
    if (!isCivil(d)) { L(-X, -Z, X, -Z, .22, c); L(X, -Z, X, Z, .22, c); L(X, Z, -X, Z, .22, c); L(-X, Z, -X, -Z, .22, c); return; }
    const l = Math.min(X, Z) * .5; for (const i of [-1, 1]) for (const j of [-1, 1]) { L(i * X, j * Z, i * (X - l), j * Z, .16, NEUTRAL); L(i * X, j * Z, i * X, j * (Z - l), .16, NEUTRAL); }
  }
  end() { this.gg.setDrawRange(0, this.gn); const p = this.gg.attributes.position, c = this.gg.attributes.color; p.clearUpdateRanges(); c.clearUpdateRanges(); p.addUpdateRange(0, this.gn * 3); c.addUpdateRange(0, this.gn * 4); p.needsUpdate = c.needsUpdate = true; }
  dispose() { this.gone = true; this.feet.dispose(); this.brk.dispose(); this.air.dispose(); this.seaL?.dispose(); this.wakes?.dispose(); this.flot?.dispose(); this.scars?.dispose(); this.alive.dispose(); this.hl.dispose(); this.rot.dispose(); this.lift.dispose(); this.scene.remove(this.root, this.gmesh, this.probe); this.gg.dispose(); this.gmesh.material.dispose(); this.probe.geometry.dispose(); this.probe.material.dispose(); this.bat.dispose(); this.bones.dispose(); for (const [tex, mat] of this.xmats) { tex.unbind(mat); mat.dispose(); } this.xmats.length = 0; for (const [, r] of this.rms) if (r.bld) for (const nd of r.nodes) for (let i = 1; i < 3; i++) { const g = nd.lods[i]; if (g && g !== nd.lods[0] && g !== nd.far) g.dispose(); } if (this.dark) { setBaseLights([]); setMovingLights([]); } }
}
// a plain mesh has no per-instance colours: the attributes become constants
function iconPaint(m, s) { const f = m.onBeforeCompile, v = q => q.toArray().map(x => x.toFixed(4)).join(', '); m.onBeforeCompile = function (sh, r) { f.call(this, sh, r); sh.vertexShader = sh.vertexShader.replace('attribute vec4 aSide;', '').replace('attribute vec3 aTrim;', '').replace('vSide = aSide; vTrim = aTrim;', `vSide = vec4( ${v(s.c)}, ${s.k.toFixed(1)} ); vTrim = vec3( ${v(s.t)} );`); }; const k = m.customProgramCacheKey; m.customProgramCacheKey = function () { return k.call(this) + s.css; }; return m; }

// Render every model once into small images for the command cards. The procedural ones are ready when this returns; the
// downloaded ones replace their entries in the same object a moment later (their pictures decode asynchronously).
// set (optional): a photo set for the pictures, { w, h, stage(renderer, scene, camera), shoot({ r, sc, cam, g, k, box }), done?(scene) }: it brings its
// own light, ground and backdrop, places the camera and renders
export function renderIcons(keys, set) {
  keys = keys.filter(([k]) => !UNITS[k]?.trade);                                    // merchant ships are never built
  const S = set ? set.w : 144, SH = set ? set.h : 144, out = {}, cv = document.createElement('canvas'); cv.width = S; cv.height = SH; const cx = cv.getContext('2d'), box = new THREE.Box3();
  const stage = () => { const r = new THREE.WebGLRenderer({ antialias: true, alpha: !set }); r.setSize(S, SH, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, S / SH, .1, 400); if (set) { set.stage(r, sc, cam); return { r, sc, cam }; } const sun = new THREE.DirectionalLight(0xfff0d8, 3.4); sun.position.set(-3, 5, 4); sc.add(sun, new THREE.HemisphereLight(0xdfe8ff, 0x7a6848, 1.7)); return { r, sc, cam }; };
  const shoot = (st, k, g) => { const { r, sc, cam } = st; g.rotation.y = BLDS[k] ? .55 : .85; sc.add(g); g.updateMatrixWorld(true); box.setFromObject(g); if (BLDS[k]) box.min.y = Math.max(box.min.y, -.3); if (set) set.shoot({ r, sc, cam, g, k, box }); else { const c = box.getCenter(V), sz = box.getSize(V2), R = Math.max(sz.x * .62, sz.y * .75, sz.z * .5), D = R / Math.tan(12 * Math.PI / 180) * 1.02; cam.position.set(c.x, c.y + D * .42, c.z + D * .91); cam.lookAt(c); r.render(sc, cam); } cx.clearRect(0, 0, S, SH); cx.drawImage(r.domElement, 0, 0); out[k] = set ? cv.toDataURL('image/webp', .85) : cv.toDataURL('image/png'); sc.remove(g); };
  const st = stage(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  for (const [k, pal] of keys) { const md = model(nameOf(k), isCivil(BLDS[k]) ? 'civ' : pal), g = new THREE.Group(); const put = (geo, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); g.add(m); }; if (md.walk) SQUAD.forEach(([x, z]) => put(md.nodes[0].geo, [x * .8, 0, z * .8])); else for (const n of md.nodes) put(n.geo, n.pos); shoot(st, k, g); }
  mat.dispose(); set?.done?.(st.sc); st.r.dispose(); st.r.forceContextLoss();
  // downloaded models
  const todo = keys.filter(([k]) => !BLDS[k] && extModel(nameOf(k)));
  if (todo.length) (async () => {
    const got = []; for (const [k, pal] of todo) { try { const t = await decodeTextures(nameOf(k), 256, 4); if (t) got.push([k, pal, t]); } catch (e) { /* the procedural icon stays */ } }
    if (!got.length) return; const st2 = stage();
    for (const [k, pal, t] of got) {
      const xm = extModel(nameOf(k)), m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, aoMap: t.ormMap, roughnessMap: t.ormMap, metalnessMap: t.ormMap, roughness: 1, metalness: t.ormMap ? 1 : 0, side: xm.ds ? THREE.DoubleSide : THREE.FrontSide }); m.color.copy(coatOf(nameOf(k), xm.header, pal)); if (xm.side) iconPaint(sidePaint(m, xm.side), sideOf(pal));
      const g = new THREE.Group(), P = squadPose(xm.nodes, xm.header.rig), made = [];
      if (P) P.S.forEach(([x, z], i) => { const w = statue(P, P.rest[i]), q = new THREE.Mesh(w, m); made.push(w); q.position.set(x * .8, 0, z * .8); g.add(q); });
      else for (const n of xm.nodes) { const geo = n.lods[0] || n.lods[1]; if (!geo || n.mark && xm.side) continue; const q = new THREE.Mesh(geo, m); q.position.set(...n.pos); g.add(q); }
      try { shoot(st2, k, g); } catch (e) { /* keep the procedural icon */ }
      for (const w of made) w.dispose(); m.dispose(); t.map.dispose(); if (t.normalMap) t.normalMap.dispose(); if (t.ormMap) t.ormMap.dispose();
    }
    set?.done?.(st2.sc); st2.r.dispose(); st2.r.forceContextLoss();
  })();
  return out;
}
