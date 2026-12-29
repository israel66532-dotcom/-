// Seven Fronts — scenery props composed from library models (free CC0 / CC BY models, credited in public/CREDITS.txt).
// The part geometry and its texture layers live in assets/props/ and reach the bundle through props-data.js; cars come from the
// shared civil models (life-files.js). This file only decodes, places and scales them. Without that data (plain node, missing files)
// hasLib() is false and world-decor.js keeps drawing the generated models of world-props.js.
import * as THREE from 'three';
import { getAssets } from './assets-state.js';

let D = null, B = null, LF = null, MX = null;
try { D = require('./props-data.js').PRP; } catch (e) { D = null; }         // bundlers only; plain ESM has no require
try { B = require('./models-bext-data.js').BLD; } catch (e) { B = null; }
try { LF = require('./life-files.js'); } catch (e) { LF = null; }
try { MX = require('./models-ext.js'); } catch (e) { MX = null; }
/** picture store of the vehicle models (models-ext.js), null without it */
export const extStore = () => (MX ? MX.extStore() : null);
const CAR = (LF && LF.CAR_SCALE) || 0.75, LORRY = (LF && LF.LORRY_SCALE) || 0.8;

// ---- the compositions. A variant is a list of parts: [part id, x, y, z, yaw in degrees, scale | [sx, sy, sz], { tint:[r,g,b], pitch, roll, near }]
// ('b:' in front: a part of the buildings kit, assets/buildings/; '#glow': a lamp, a box that shines at night; near: only drawn in the finest level) or { ext: [file, node], s } for a model of the vehicle store. Sizes and origins follow the
// generated models: vehicles look along +Z, barriers run 4 u along X, the origin lies on the ground in the middle.
const car = (n) => ({ ext: ['lcars', n], s: CAR }), lorry = (n) => ({ ext: ['lwork', n], s: LORRY });
const row = (id, n, step, s, o) => Array.from({ length: n }, (_, i) => [id, (i - (n - 1) / 2) * step, 0, 0, (i % 2) * 180, s, o]);
const WARM = { tint: [1, 0.72, 0.36], glow: -2.6, near: 0 }, COOL = { tint: [0.8, 0.9, 1], glow: -3.2 }, RED = { tint: [1, 0.12, 0.06], glow: -3 };
const PAINT = [[0.5, 0.17, 0.1], [0.12, 0.26, 0.45], [0.16, 0.36, 0.22], [0.62, 0.45, 0.16], [0.42, 0.44, 0.46]];
const STEELBOX = (x, level, z, c) => ['b:container', x, level * 0.86, z, level * 180, [0.8, 0.43, 0.4], { tint: PAINT[c].map((v) => v * 1.7) }];
export const LIB = {
  car: [car('sedan'), car('hatch'), car('compact'), car('wagon'), car('suv'), car('hatch'), car('minivan'), car('sedan'), car('pickup')],
  van: [lorry('van')],
  wreck: [[['wr_a', 0, -0.04, 0, 0, 1]], [['wr_b', 0, -0.04, 0, 0, 1]], [['wr_c', 0, -0.05, 0, 0, 0.92]]],
  ruin: [
    [['ru_des', 0, -0.05, 0, 0, [1, 1.35, 1.1]], ['rb_b', 1.1, -0.03, 1.5, 30, 0.6]],
    [['ru_h3', 0, -0.05, 0, 0, 1], ['rb_b', 0.6, -0.04, 1.6, 70, [0.9, 1.3, 0.6]], ['bw_p', -1.3, 0.12, 1.75, 40, 0.7, { roll: 82 }]],
    [['ru_des', 0, -0.05, 0, 180, [0.95, 1.6, 1.2]], ['rb_a', -1.0, -0.05, 1.6, 0, [0.6, 0.6, 0.5]]],
    [['bw_c', -1.15, -0.05, -0.95, 0, [1.25, 1, 1.2]], ['bw_l', 0.75, -0.05, -1.4, 0, [0.9, 0.85, 1.3]], ['bw_p', 1.5, -0.08, 0.95, 20, 0.9], ['rb_b', 0.35, -0.04, 0.2, 70, [0.95, 1.15, 0.8]], ['bw_l', -1.5, -0.35, 0.75, 90, [0.55, 0.6, 1.3]]],
  ],
  rubble: [
    [['rb_b', 0, 0, 0, 0, 0.95]], [['rb_b', 0, 0, 0, 140, [0.85, 1.25, 0.95]], ['bw_p', 0.5, 0.16, 0.2, 40, 0.55, { roll: 84 }]],
    [['rb_a', 0, -0.03, 0.55, 0, [0.72, 0.62, 0.62]], ['rb_a', 0, -0.03, -0.55, 180, [0.68, 0.55, 0.62]]], [['rb_b', 0.15, 0, 0, 250, 0.8], ['rb_a', -0.2, -0.05, 0.35, 160, 0.4]],
  ],
  wall: [[['fw_a', 0, 0, 0, 0, 1]], [['fw_b', 0, 0, 0, 0, 1]], [['fw_a', 0, 0, 0, 180, 1]], [['fw_b', 0, 0, 0, 180, 1]]],
  fence: [[['fe_p', 0, 0, 0, 0, 1]]],
  // see-through security fence: posts every 2 u, wire coil on top
  bfence: [[['fe_p', -1, 0, 0, 0, [0.5, 1.75, 1.8]], ['fe_p', 1, 0, 0, 0, [0.5, 1.75, 1.8]], ['coil', -1, 1.95, 0, 0, [1, 0.8, 0.8]], ['coil', 1, 1.95, 0, 0, [1, 0.8, 0.8]]]],
  twall: [row('b:twall', 4, 1, [0.84, 0.78, 0.8], { tint: [0.62, 0.6, 0.55] }).map((p) => (p[4] = 0, p))],
  hesco: [row('b:hesco', 4, 1, [0.74, 0.74, 0.74]), row('b:hesco', 4, 1, [0.74, 0.7, 0.8])],
  sandbag: [[['b:sandbags', 0, 0, 0, 0, 0.62]], [['b:sandbags', 0, 0, 0, 180, [0.58, 0.66, 0.6]]]],
  boat: [[['bo_row', 0, 0, 0, 0, 1]], [['bo_f', 0, 0, 0, 0, 0.84]], { ext: ['lmisc', 'sail'], s: 0.7 }, [['bo_row', 0, 0, 0, 180, [0.95, 1, 0.95], { tint: [2.0, 1.5, 1.35] }]]],
  // ---- streets
  lamp: [[['lamp', 0.51, 0, 0, 0, 1], ['#glow', 0.93, 2.6, 0, 0, [0.26, 0.03, 0.1], WARM]]],
  pole: [[['pole', 0, 0, 0, 0, 1], ['pole', 0.65, 3.12, 0, 0, [0.9, 0.37, 0.9], { roll: 90 }]], [['pole', 0, 0, 0, 90, [1.1, 1, 1.1]], ['pole', 0.65, 3.12, 0, 0, [0.9, 0.37, 0.9], { roll: 90 }]]],
  busstop: [[['stop', 0, 0, 0, 0, 1]]],
  bench: [[['bench', 0, 0, 0, 0, 1]]],
  bin: [[['bin', 0, 0, 0, 0, 1]], [['bin', -0.34, 0, 0, 0, 1], ['bin', 0.34, 0, 0.03, 8, 1]]],
  dumpster: [[['b:dump', 0, 0, 0, 0, 1]]],
  ubox: [[['ubox1', 0, 0, 0, 0, 1]], [['ubox2', 0, 0, 0, 0, 1]]],
  cone: [[['cone', 0, 0, 0, 0, 1]]],
  roadwork: [[['board', 0, 0, 0, 0, 1], ['cone', 0.95, 0, 0.1, 0, 1], ['cone', -0.95, 0, 0.1, 40, 1]]],
  stall: [[['b:e_stall', 0, 0, 0, 0, 0.85]]],
  gwall: [[['b:gwall', -1, 0, 0, 90, 1], ['b:gwall', 1, 0, 0, 90, 1], ['b:gpost', 0, 0, 0, 0, 1], ['b:gpost', 2, 0, 0, 0, 1]]],
  hedge: [[['b:hedge', -1, 0, 0, 0, 1], ['b:hedge', 1, 0, 0, 0, 1]]],
  umbrella: [[['umb_b', 0, 0, 0, 0, 1.6]], [['umb_r', 0, 0, 0, 0, 1.6]], [['umb_b', 0, 0, 0, 20, 1.5, { tint: [2.4, 1.9, 1.3] }]]],
  folk: ['a0', 'b2', 'c0', 'a2', 'b0', 'c2'].map((n) => ({ ext: ['lfolk', n], s: 1 })),
  yacht: [{ ext: ['lmisc', 'yacht'], s: 0.65 }],
  goal: [[['goal', 0, 0, -0.18, 0, 1]]],
  rail: [[['rail', 0, 0, 0, 0, 1]]],
  // ---- camps and bases
  flood: [[['b:flood', 0, 0, 0, -90, 1], ['#glow', -0.45, 4.02, 0.2, 0, [0.34, 0.24, 0.03], COOL], ['#glow', 0.45, 4.02, 0.2, 0, [0.34, 0.24, 0.03], COOL]]],
  guard: [[['gtow', 0, 0, 0, 0, 1], ['#glow', 0, 4.35, 0, 0, [0.12, 0.08, 0.12], COOL]]],
  crate: [[['b:crates', 0, 0, 0, 0, 0.5]], [['b:crates', 0, 0, 0, 90, 0.46]], [['b:crates', 0, 0, 0, 200, [0.5, 0.56, 0.44]]]],
  barrel: [
    [['drum', 0, 0, 0, 0, 1], ['drum', 0.46, 0, 0.08, 60, 1], ['drum', 0.2, 0, 0.45, 100, 1, { tint: [1.5, 0.8, 0.45] }]],
    [['drum', 0, 0, 0, 0, 1, { tint: [1.5, 0.8, 0.45] }], ['drum', 0.5, 0, -0.1, 0, 1, { tint: [1.5, 0.8, 0.45] }], ['drum', -0.35, 0.21, 0.5, 30, 1, { roll: 90 }]],
    [['drum', 0, 0, 0, 0, 1, { tint: [1.3, 1.1, 0.5] }], ['drum', 0.47, 0, 0, 0, 1, { tint: [1.3, 1.1, 0.5] }], ['drum', 0, 0, 0.47, 0, 1], ['drum', 0.47, 0, 0.47, 0, 1]],
  ],
  // the gate of a base: barrier, guard's hut, concrete blocks, a small board in the colour of the side
  boom: [[['rail', -1.6, 0.25, 0, 0, [0.8, 1, 1]], ['rail', 1.6, 0.25, 0, 0, [0.8, 1, 1]], ['cone', -3.5, 0, 0.6, 0, 1.3], ['cone', 3.5, 0, 0.6, 0, 1.3], ['cone', 0, 0, 0.8, 0, 1.2]]],
  booth: [[['b:e_kpp', 0, 0, 0, 0, 0.95], ['#glow', 0, 2.1, 0.95, 0, [0.5, 0.05, 0.05], WARM]]],
  cblock: [[['b:cbar', 0, 0, 0, 0, 0.8]]],
  gsign: [[['#glow', 0, 1.5, 0.05, 0, [1.7, 0.5, 0.05], { tint: [0.05, 0.16, 0.55] }], ['#glow', 0, 1.5, 0.085, 0, [1.5, 0.05, 0.02], { tint: [0.8, 0.8, 0.8] }]]],
  tyres: [[['b:tyres', 0, 0, 0, 0, 0.72], ['b:tyres', 0.85, 0, 0.1, 60, [0.7, 0.5, 0.7]]]],
  genset: [[['b:genset_m', 0, 0, 0, 0, 0.8]]],
  pallets: [[['b:pallet', 0, 0, 0, 0, 0.95], ['b:pallet', 0.02, 0.19, 0.03, 4, 0.95], ['b:pallet', 1.3, 0, 0.1, 86, 0.95], ['b:crates', -1.1, 0, 0.1, 90, 0.4]]],
  mast: [[['b:rmast', 0, 0, 0, 0, 1.06], ['#glow', 0, 8.5, 0, 0, [0.09, 0.09, 0.09], RED]]],
  tank: [[['b:tank_r', 0, 0, 0, 0, 0.6]]],
  sock: [[['sock', 0.7, 0, 0, 0, 1]]],
  // ---- port, oil, power, farms
  crane: [[['b:e_crane', -1.89, 0, 0, 180, 0.65]], [['b:e_crane', -1.89, 0, 0, 176, [0.65, 0.68, 0.65]]]],
  cont: [[STEELBOX(0, 0, -0.52, 0), STEELBOX(0.1, 0, 0.52, 1)], [STEELBOX(0, 0, -0.52, 2), STEELBOX(-0.08, 0, 0.52, 3), STEELBOX(0.1, 1, -0.1, 4)], [STEELBOX(0, 0, -0.52, 1), STEELBOX(0.05, 0, 0.52, 0), STEELBOX(0, 1, -0.5, 3), STEELBOX(0.12, 1, 0.5, 2)], [STEELBOX(0.06, 0, -0.52, 4), STEELBOX(0, 0, 0.52, 2)]],
  whouse: [[['b:hall', 0, 0, 0, 0, [0.82, 0.72, 0.85]]]],
  shed: [[['b:shed', 0, 0, 0, 90, [0.62, 0.72, 0.6]]]],
  ghouse: [[['b:e_green', 0, 0, 0, 0, 0.66]]],
  otank: [[['b:e_tank', 0, 0, 0, 0, 1.12]], [['b:e_tank', 0, 0, 0, 140, [1.12, 1.05, 1.12]]]],
  solar: [[['solp', -1, 0, 0, 0, 1], ['solp', 1, 0, 0, 0, 1]]],
  villa: ['h_vil', 'h_mac', 'h_lui', 'h_cy'].map((h) => [['b:' + h, 0, 0, 0, 0, 0.68]]),
  // grass and reeds (up: lit like the ground they stand on); drawn by the static, wind-bent path of props-draw.js
  tuft: [[['gr_a', 0, -0.02, 0, 0, 1, { up: 1 }]], [['gr_b', 0, -0.02, 0, 30, 1, { up: 1 }]], [['gr_a', 0, -0.02, 0, 75, [1.1, 0.8, 1.1], { up: 1 }]], [['gr_b', 0, -0.02, 0, 100, [0.9, 1.1, 0.9], { up: 1 }]]],
  reed: [[['rd_a', 0, -0.03, 0, 0, 1, { up: 1 }]], [['rd_a', 0, -0.03, 0, 40, [1.1, 0.85, 1.1], { up: 1 }]]],
  pumpjack: [[['pump', 0, 0, 0.1, 0, 1]]],
  pipe: [[['pipe', 0, 0, 0, 0, 1], ['pipe', 0, 0, 0.42, 180, [1, 0.62, 0.62]]]],
  pylon: [[['pyl', 0, 0, 0, 0, 1], ['#glow', 0, 10, 0, 0, [0.09, 0.09, 0.09], RED]]],
  turbine: [[['turb', 0, 0, 0, 0, 1], ['blades', 0, 6.64, 0.5, 0, 1]]],
  lhouse: [[['lhouse', 0, 0, 0, 0, 1], ['#glow', 0, 6.9, 0.24, 0, [0.7, 0.5, 0.7], { tint: [1, 0.86, 0.5], glow: -4.5 }]]],
  vent: [[['vent', 0, -0.05, 0, 0, 1]]],
};
// lighter levels of the pieces that stand in long rows, [middle, far]: the fence keeps its posts, then only its textured mesh panels; concrete
// and earth walls become plain boxes of the same size and mean colour
const PANEL = (x) => ['fe_p#mesh', x, 0, 0, 0, [0.5, 1.75, 1.8]], POSTS = (x) => ['fe_p#far', x, 0, 0, 0, [0.5, 1.75, 1.8]];
const LIGHT = { bfence: [() => [POSTS(-1), POSTS(1)], () => [PANEL(-1), PANEL(1)]], twall: [null, 'foot'], hesco: [null, 'box'] };
/** how a name is drawn when its library model replaces the generated one (world-props.js PROP_META otherwise) */
export const LIB_META = {
  van: { shadow: 1, tint: 1 }, wall: { hug: 1, shadow: 1 }, rubble: { hug: 1, shadow: 1 }, fence: { hug: 1 }, bfence: { hug: 1, shadow: 0, coarse: 1.5 }, barrel: { shadow: 1 }, umbrella: { shadow: 1 },
  villa: { coarse: 1.6 }, twall: { hug: 1, shadow: 1, coarse: 1.5 }, hesco: { hug: 1, shadow: 1, coarse: 1.4 },      // coarse: changes to the lighter levels at a larger size on screen (low tier)
  boom: { shadow: 1 }, booth: { shadow: 1 }, cblock: { shadow: 1 }, gsign: {}, tyres: { shadow: 1 }, genset: { shadow: 1 }, pallets: { shadow: 1 },
  busstop: { shadow: 1 }, bench: { shadow: 1 }, bin: { shadow: 1 }, dumpster: { shadow: 1 }, ubox: { shadow: 1 }, cone: {}, roadwork: {}, stall: { shadow: 1 }, gwall: { hug: 1, shadow: 1 }, hedge: { hug: 1, shadow: 1 },
};

const full = (s) => !!(s && s.big && s.big.texA && s.small && s.small.texA);
const setOf = (id) => (id.slice(0, 2) === 'b:' ? 'bld' : 'prp'), dataOf = (id) => (setOf(id) === 'bld' ? B : D), partOf = (id) => (setOf(id) === 'bld' ? id.slice(2) : id);
const variantSet = (v) => setOf((v.find((p) => p[0][0] !== '#') || ['x'])[0]);
const canDraw = (p) => { if (p[0][0] === '#') return true; const A = getAssets(), d = dataOf(p[0]); return !!(A && d && d.bin && d.index && d.index.parts[partOf(p[0])] && full(A[setOf(p[0])])); };
const extNode = (v) => { if (!extStore()) return null; const m = MX.extModel(v.ext[0]); return (m && m.nodes.find((n) => n.name === v.ext[1])) || null; };
/** true when every variant of the prop can be drawn from library models right now */
export function hasLib(name) {
  const L = LIB[name]; if (!L) return false;
  try { return L.every((v) => (v.ext ? !!extNode(v) : v.every(canDraw))); } catch (e) { return false; }
}
export const libNames = () => Object.keys(LIB);

const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const parts = new Map();
let lampB = null;
function lampBox() {
  if (lampB) return lampB; const g = new THREE.BoxGeometry(1, 1, 1), nv = g.attributes.position.count;
  lampB = { pos: g.attributes.position.array, nor: g.attributes.normal.array, uv: new Float32Array(nv * 2), col: new Float32Array(nv * 3).fill(1), srf: new Float32Array(nv).fill(3), idx: g.index.array, nv, nt: g.index.count / 3 }; g.dispose(); return lampB;
}
// quantised part -> float arrays. Layout per level: position u16 x3, octahedral normal i8 x2, uv u16 x2, preview colour u8 x3, indices
function decode(id, lod) {
  if (id === '#glow') return lampBox();
  if (id.endsWith('#far')) return decode(id.slice(0, -4), 2);
  if (id.endsWith('#mesh')) { let q = parts.get(id); if (!q) { const w = decode(id.slice(0, -5), 2), last = dataOf(id.slice(0, -5)).index.parts[id.slice(0, -5)].lods.at(-1).g.at(-1)[0]; parts.set(id, q = Object.assign({}, w, { idx: w.idx.slice((w.nt - last) * 3), nt: last })); } return q; }
  const src = dataOf(id), E = (lod > 1 && src.index.parts[partOf(id) + '_f']) || src.index.parts[partOf(id)]; lod = Math.min(lod, E.lods.length - 1);
  const key = id + '|' + lod; let p = parts.get(key); if (p) return p;
  const L = E.lods[lod], bb = E.bb, ub = E.uvb, nv = L.nv, nt = L.nt; let o = L.o;
  const take = (T, n) => { const bytes = n * T.BYTES_PER_ELEMENT, u = new Uint8Array(bytes); u.set(src.bin.subarray(o, o + bytes)); o += bytes + (4 - bytes % 4) % 4; return new T(u.buffer); };
  const P = take(Uint16Array, nv * 3), N = take(Int8Array, nv * 2), U = take(Uint16Array, nv * 2), K = take(Uint8Array, nv * 3), idx = take(L.w === 4 ? Uint32Array : Uint16Array, nt * 3);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), srf = new Float32Array(nv);
  for (let v = 0; v < nv; v++) {
    for (let c = 0; c < 3; c++) { pos[v * 3 + c] = bb[c] + P[v * 3 + c] * (bb[c + 3] - bb[c]) / 65535; col[v * 3 + c] = s2l(K[v * 3 + c] / 255); }
    let x = N[v * 2] / 127, y = N[v * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const tx = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), ty = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = tx; y = ty; }
    const l = Math.hypot(x, y, z) || 1; nor[v * 3] = x / l; nor[v * 3 + 1] = y / l; nor[v * 3 + 2] = z / l;
    uv[v * 2] = ub[0] + U[v * 2] * (ub[2] - ub[0]) / 65535; uv[v * 2 + 1] = ub[1] + U[v * 2 + 1] * (ub[3] - ub[1]) / 65535;
  }
  let t = 0; for (const [c, s] of L.g) { for (const e = (t + c) * 3; t * 3 < e; t++) for (let k = 0; k < 3; k++) srf[idx[t * 3 + k]] = s; }
  const mean = [0, 0, 0]; for (let v = 0; v < nv * 3; v++) mean[v % 3] += col[v] / nv;
  // vertices are shared inside one group only; textured surfaces take their colour from the picture
  for (let v = 0; v < nv; v++) if (srf[v] >= 32) col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = 1;
  p = { pos, nor, uv, col, srf, idx, nv, nt, mean }; parts.set(key, p); return p;
}

const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), E3 = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), R = Math.PI / 180;
function compose(list, lod) {
  const use = list.filter((p) => !(p[6] && p[6].near && lod > 0)).map((p) => [p, decode(p[0], lod)]);
  let nv = 0, ni = 0; for (const [, d] of use) { nv += d.nv; ni += d.nt * 3; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), srf = new Float32Array(nv), glw = new Float32Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v0 = 0, i0 = 0;
  for (const [p, d] of use) {
    const s = p[5] === undefined ? 1 : p[5], o = p[6] || {}, t = o.tint || [1, 1, 1];
    E3.set((o.pitch || 0) * R, (p[4] || 0) * R, (o.roll || 0) * R, 'YXZ'); M.compose(V.set(p[1], p[2], p[3]), Q.setFromEuler(E3), Array.isArray(s) ? SC.set(s[0], s[1], s[2]) : SC.set(s, s, s)); NM.getNormalMatrix(M);
    for (let v = 0; v < d.nv; v++) {
      const a = v * 3, b = (v0 + v) * 3;
      V.set(d.pos[a], d.pos[a + 1], d.pos[a + 2]).applyMatrix4(M); pos[b] = V.x; pos[b + 1] = V.y; pos[b + 2] = V.z;
      V.set(d.nor[a], d.nor[a + 1], d.nor[a + 2]).applyMatrix3(NM).normalize(); if (o.up) V.set(d.pos[a] * 0.7, 1, d.pos[a + 2] * 0.7).normalize(); nor[b] = V.x; nor[b + 1] = V.y; nor[b + 2] = V.z;
      for (let c = 0; c < 3; c++) col[b + c] = d.col[a + c] * t[c];
    }
    if (o.glow) glw.fill(o.glow, v0, v0 + d.nv);
    uv.set(d.uv, v0 * 2); srf.set(d.srf, v0); for (let i = 0; i < d.nt * 3; i++) idx[i0 + i] = d.idx[i] + v0;
    v0 += d.nv; i0 += d.nt * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(glw, 1)); g.setAttribute('surf', new THREE.BufferAttribute(srf, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
// a row of equal pieces as one box (with a wider foot): open at the bottom, no pictures
function boxOf(list, foot) {
  const near = compose(list, 0), d = decode(list[0][0], 0), t = (list[0][6] && list[0][6].tint) || [1, 1, 1]; near.computeBoundingBox(); const { min: a, max: b } = near.boundingBox, H = b.y - a.y, bs = foot ? [[1, 0, 0.12], [0.34, 0.1, 1]] : [[1, 0, 1]], n = bs.length * 24;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = []; let o = 0;
  for (const [w, y0, y1] of bs) { const g = new THREE.BoxGeometry(b.x - a.x, H * (y1 - y0), (b.z - a.z) * w), at = g.attributes.position; g.translate((a.x + b.x) / 2, a.y + H * (y0 + y1) / 2, (a.z + b.z) / 2); pos.set(at.array, o * 3); nor.set(g.attributes.normal.array, o * 3); g.index.array.forEach((i, k) => { if (k < 18 || k > 23) idx.push(i + o); }); o += 24; g.dispose(); }
  for (let i = 0; i < n * 3; i++) col[i] = d.mean[i % 3] * t[i % 3]; near.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(2), 1));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** -> [{ geo:[near, middle, far], tex: null | store key }] : three detail levels per variant; tex names a vehicle-store picture set */
export function libVariants(name) {
  return LIB[name].map((v) => {
    if (!v.ext) return { geo: [0, 1, 2].map((l) => { const q = l && LIGHT[name] ? LIGHT[name][l - 1] : null; return !q ? compose(v, l) : typeof q === 'string' ? boxOf(v, q === 'foot') : compose(q(), l); }), tex: null, set: variantSet(v) };
    const n = extNode(v), last = n.lods[2] || n.lods[1] || n.lods[0];
    return { tex: v.ext[0], geo: [0, 1, 2].map((l) => {
      const s = n.lods[l] || last, g = new THREE.BufferGeometry(), nv = s.attributes.position.count, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), P = s.attributes.position, N = s.attributes.normal, U = s.attributes.uv;
      for (let i = 0; i < nv; i++) { pos[i * 3] = P.getX(i) * v.s; pos[i * 3 + 1] = P.getY(i) * v.s; pos[i * 3 + 2] = P.getZ(i) * v.s; nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(nv), 1));
      if (s.index) g.setIndex(new THREE.BufferAttribute(s.index.array.slice(), 1)); g.computeBoundingSphere(); return g;
    }) };
  });
}
