// What the later squads carry (see squad.mjs): weapons and gear of the library models, in one plain colour per part, so that no print, mark or
// display of a source is left. A prop's own frame: +Z ahead, +Y up; weapons with the pistol grip at the origin, tubes with their axis over the shoulder.
import fs from 'node:fs'; import sharp from 'sharp';
import { loadSoup, bounds, applyM, mul, rotX, rotY, rotZ, scaleM, transM, subSoup, components } from '../tools/lib.mjs';
import { join, tag, clone, lib } from '../tools/hqkit.mjs'; import { EXT } from '../tools/pipe.mjs';
const SRC = process.env.ROSTER || EXT + '/../../roster/models/', D = Math.PI / 180, cache = {};
export const src = async k => clone(cache[k] ||= await loadSoup(SRC + k + '/model.glb'));
export const credit = (k, note) => { const p = JSON.parse(fs.readFileSync(SRC + k + '/provenance.json', 'utf8')); return { title: p.title, author: p.author, url: p.url, license: 'CC BY 4.0', note }; };
export const rows = (a, b, c) => Float64Array.from([a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1]);
const M = name => ({ name, base: [1, 1, 1, 1], rough: .8, metal: 0, bc: -1, nr: -1, mr: -1, oc: -1, em: -1 });
/** gives every triangle a class: rule(material name, [r, g, b] of the picture, centre) -> name, or null to leave it out */
export async function sort(s, rule) {
  const T = await Promise.all(s.mats.map(async m => m.bc >= 0 ? sharp(Buffer.from(s.textures[m.bc].image)).removeAlpha().raw().toBuffer({ resolveWithObject: true }) : null)), names = [], keep = [], tm = [];
  for (let t = 0; t < s.triMat.length; t++) { const m = s.mats[s.triMat[t]], P = T[s.triMat[t]], v = [0, 1, 2].map(j => s.idx[t * 3 + j]); let c = m.base.slice(0, 3).map(x => Math.pow(x, 1 / 2.2) * 255); if (P) { const u = (v.reduce((a, q) => a + s.uv[q * 2], 0) / 3), w = (v.reduce((a, q) => a + s.uv[q * 2 + 1], 0) / 3), x = Math.min(P.info.width - 1, Math.floor((u - Math.floor(u)) * P.info.width)), y = Math.min(P.info.height - 1, Math.floor((w - Math.floor(w)) * P.info.height)), o = (y * P.info.width + x) * 3; c = [P.data[o], P.data[o + 1], P.data[o + 2]]; }
    const n = rule(m.name, c, [0, 1, 2].map(k => v.reduce((a, q) => a + s.pos[q * 3 + k], 0) / 3), t); if (!n) continue; let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; keep.push(t); tm.push(i); }
  const o = compact(subSoup(s, keep)); o.mats = names.map(M); o.triMat = Uint16Array.from(tm); o.textures = []; return o;
}
export const compact = s => { const mp = new Map(), o = { ...s, idx: new Uint32Array(s.idx.length) }, P = [], N = [], U = []; s.idx.forEach((v, i) => { let w = mp.get(v); if (w === undefined) { w = mp.size; mp.set(v, w); P.push(...s.pos.subarray(v * 3, v * 3 + 3)); N.push(...s.nrm.subarray(v * 3, v * 3 + 3)); U.push(...s.uv.subarray(v * 2, v * 2 + 2)); } o.idx[i] = w; }); o.pos = Float32Array.from(P); o.nrm = Float32Array.from(N); o.uv = Float32Array.from(U); return o; };
const mv = (s, ...m) => { applyM(s, m.reduce((a, b) => mul(a, b))); return s; }, bb = s => bounds(s.pos, s.idx);
export function box(name, [w, h, d], at = [0, 0, 0]) { const pos = [], nrm = [], idx = []; for (const [a, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const b = (a + 1) % 3, c = (a + 2) % 3, i = pos.length / 3; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[a] = sg; v[b] = p; v[c] = q; pos.push(v[0] * w / 2 + at[0], v[1] * h / 2 + at[1], v[2] * d / 2 + at[2]); const n = [0, 0, 0]; n[a] = sg; nrm.push(...n); } idx.push(...(sg > 0 ? [i, i + 1, i + 2, i, i + 2, i + 3] : [i, i + 2, i + 1, i, i + 3, i + 2])); }
  return tag({ pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: new Float32Array(48), idx: Uint32Array.from(idx), triSrc: new Uint16Array(12), srcs: [name], textures: [] }, name); }
const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
// ---- weapons
export const G = {
  async rpg7(k = 1.35) { const g = await sort(clone(await lib('rpg7')), n => /006$/.test(n) ? 'head' : /00[34]$/.test(n) ? 'wood' : 'gun'); return mv(g, rotY(-90 * D), scaleM(k, k * 1.45, k * 1.45), transM(.15, -.045, 0)); },
  async pzf3() { const g = await sort(await src('matador/pzf3'), n => /008$/.test(n) ? null : /007$/.test(n) ? 'warhead' : /(00[56]|01[1-4]|002)$/.test(n) ? 'gun' : 'tube'), k = .74; return mv(g, scaleM(k * 1.95, k * 1.95, k * 1.08), rows([0, 0, -1], [1, 0, 0], [0, -1, 0]), transM(-1.105, -.42, 0)); },
  async m249() { const g = await sort(await src('negev/m249_ak'), (n, c, p) => c[0] > c[2] * 1.6 && lum(c) > 20 ? 'wood' : p[1] < -45 && p[0] < -250 ? 'legs' : 'gun'), k = 1.28e-3; mv(g, scaleM(k * 1.5, k * 1.25, k), rows([0, 0, 1], [0, 1, 0], [-1, 0, 0]), transM(-200, -70, 0)); return join([g, box('ammo', [.15, .16, .18], [0, -.03, .2])]); },
  async pkm() { const g = await sort(await src('pkm/pkm'), n => /00[1-5]$/.test(n) && !/001$/.test(n) ? (/00[25]$/.test(n) ? 'gun' : 'wood') : /(009|010|011)$/.test(n) ? 'ammo' : /(004|014)$/.test(n) ? 'wood' : 'gun'), k = 1.32e-3; return mv(g, scaleM(k * 1.5, k * 1.25, k), rows([0, -1, 0], [0, 0, -1], [1, 0, 0]), transM(140, 0, 10)); },
  async svd() { const g = await sort(await src('esniper/svd'), n => /Material(\.004|\.00[235]|\.013)$/.test(n) ? 'wood' : 'gun'), k = 6.9e-4; return mv(g, scaleM(k * 1.9, k * 1.5, k), rows([-1, 0, 0], [0, 0, -1], [0, -1, 0]), transM(0, -600, -20)); },
  async cutter() { const g = await sort(await src('engineer/boltcutter'), (n, c) => c[0] > 90 && c[0] > c[1] * 1.8 ? 'red' : 'gun'); return mv(g, scaleM(.62, 1.1, .56), rotY(90 * D), transM(-.35, 0, 0)); },
  async control() { const g = await sort(await src('fpvteam/controller'), (n, c) => lum(c) > 90 ? 'white' : c[1] > c[0] + 40 ? 'gun' : 'case'), b = bb(g); return mv(g, scaleM(2.1), rotX(62 * D), rotY(40 * D), transM(...b.ctr.map(v => -v))); } };
// ---- things worn or put on the ground
export const W = {
  async charge(k = .062) { return mv(await sort(await src('engineer/charge'), (n, c, p) => p[0] < 2.2 && lum(c) > 26 && c[1] >= c[2] || (c[0] > 90 && c[2] < 60) ? 'charge' : 'strap'), scaleM(k), rotX(90 * D), rotZ(0)); },
  async pipes(k) { const s = await src('bomber/pipes'), { list } = components(s), ok = new Map(); list.forEach(c => { const b = bounds(s.pos, s.idx, c.tris), n = b.size[2] > 5.5 && b.size[0] > .5 ? 'pipe' : b.size[2] > .5 && b.size[2] < 1 && b.size[0] > 1.8 ? 'strap' : null; if (n) for (const t of c.tris) ok.set(t, n); }); console.log('pipes', list.length, 'kept', ok.size); return mv(await sort(s, (n, c, p, t) => ok.get(t)), scaleM(k)); },
  async vest() { const s = await src('bomber/vest'); return mv(await sort(s, n => /34/.test(n) ? 'vest1' : 'pouch1'), scaleM(.8, .86, .84), transM(0, -1.92, .012)); },
  async stretcher() { const s = await src('medic/stretcher'); return mv(await sort(s, (n, c, p) => Math.abs(p[0]) > 2.27 ? 'gun' : Math.abs(p[2]) > .9 ? 'pole' : 'canvas'), scaleM(.72 / 2.2, .4, .92 / 3.2), rotY(90 * D)); },
  async medpack() { const s = await src('medic/backpack'); return mv(await sort(s, (n, c, p) => p[2] < -.2 ? 'medlid' : 'med'), scaleM(.42, .33, .42), transM(0, 0, 0)); },
  async drone(k = 2.9) { return mv(await sort(await src('fpvteam/drone_kvasovich'), (n, c, p) => p[1] < -.022 ? 'head' : c[2] > c[0] * 1.5 && lum(c) > 25 ? 'blue' : p[1] > .004 && p[1] < .02 && Math.hypot(p[0], p[2]) > .1 ? 'prop' : 'gun'), scaleM(k)); },
  async goggles() { return mv(await sort(await src('fpvteam/goggles'), (n, c, p) => p[2] > .3 ? 'gog' : 'strap'), scaleM(.21, .24, .2)); },
  async mortar(k = 2.6) { const s = await sort(await src('mortar/m224'), (n, c, p) => p[1] < .03 && p[2] < .1 ? 'base' : p[2] < .11 && Math.abs(p[0]) < .035 ? 'tube' : 'legs'); return mv(s, scaleM(k * 1.15, k, k * 1.1), transM(0, 0, -.05)); },
  async tripod() { return mv(await sort(await src('pkm/tripod'), () => 'legs'), scaleM(.62, .55, .62)); } };
export { mv, bb, lib, clone, tag, join, components, bounds, applyM, mul, rotX, rotY, rotZ, scaleM, transM, D };

// ---- the squads: which props, how they are held, and the poses that differ from the rifle squad's
export const FLAT = { warhead: [70, 82, 44], ammo: [92, 104, 66], charge: [196, 158, 58], strap: [44, 44, 42], pipe: [150, 72, 48], vest1: [196, 176, 128], pouch1: [160, 140, 96], canvas: [206, 186, 140], pole: [84, 80, 56], med: [222, 112, 44], medlid: [236, 226, 206], blue: [44, 88, 140], prop: [34, 35, 36], gog: [214, 216, 214], base: [88, 94, 66], case: [70, 72, 74], white: [220, 220, 216], red: [196, 44, 34] };
const T = (s, a, b, c) => ({ s, lods: [a, b, c] }), RPG = { title: 'Low-Poly RPG-7', author: 'TastyTony', url: 'https://sketchfab.com/3d-models/5243ac034391491f9a47f797ea212afe', license: 'CC BY 4.0', note: 'enlarged, recoloured' }, BAG = { title: 'Low Poly Game Ready Military Tactical Backpack', author: 'DanlyVostok', url: 'https://sketchfab.com/3d-models/95a4fc7300584384b56ce3add58dbc9f', license: 'CC BY 4.0', note: 'recoloured' };
const bag = async (k = [.72, .85, .6]) => mv(tag(clone(await lib('pack')), 'pack'), scaleM(...k), transM(0, -.04, 0));
const TUBE = { low: [[.02, .17, .03], [6, 24, 0]], aim: [[.02, .17, .02], [0, 4]], r: [0, -.13, .22], l: [.04, -.12, .42], tilt: -3 };
const chest = (P, B, o, d, r = 6) => o.mul(o.transM(...o.vadd(P.at(B.chest), d)), o.rotX(r * D));
const calm = h => { h.leg(h.P, 'l', 6, 8); h.leg(h.P, 'r', -5, 6); h.twist(h.P, 0, 4); }, hang = (h, r = [-.13, -.5, .1], l = [.13, -.5, .1]) => { for (const [s, v] of [['r', r], ['l', l]]) h.P.reach(h.B[s + 'Upperarm'], h.B[s + 'Forearm'], h.B[s + 'Hand'], h.vadd(h.P.at(h.B[s + 'Upperarm']), v), [s === 'l' ? .6 : -.6, 0, -1]); };
/** kneeling before something on the ground: at [x, z] from the hips, both hands on it */
const low = (h, at, r, l, o = {}) => { const { P, B, mul, transM } = h; h.kneelLegs(P); h.twist(P, 0, o.lean ?? 22); const pe = P.at(B.pelvis), M = mul(transM(pe[0] + at[0], 0, pe[2] + at[1]), rotY((o.yaw || 0) * D)); return { P, use: { stand: M, ...(o.use ? o.use(h) : h.worn(P)) }, late: (P2, lo) => { const M2 = mul(transM(0, lo, 0), M); if (r) h.hands(P2, M2, r, l, 'ground'); return { stand: M2, ...(o.use ? o.use(h) : h.worn(P2)) }; } }; };
export const SQUADS = {
  // three launchers on the shoulders, spare rockets standing out of the packs
  rpg: { foe: 1, gun: 'rpg7', hold: TUBE, go: [[.03, .16, .03], [5, 22]], credits: [RPG, BAG], goal: { cloth: [122, 126, 92], legs: [92, 86, 72], vest: [84, 90, 58] }, flat: { head: [118, 132, 62], pack: [96, 88, 60] },
    async make(p) { p.gun = T(await G.rpg7(1.5), 1000, 380, 120); const one = await sort(await G.rpg7(1.2), n => n === 'head' ? 'head' : null), b = bb(one); const up = x => mv(clone(one), transM(x, .3, 0), rotX(-90 * D), transM(...b.ctr.map(v => -v))); p.pack = T(join([await bag([.62, .62, .5]), up(-.09), up(.09)]), 620, 240, 90); },
    wear: (P, B, o) => ({ pack: chest(P, B, o, [0, .02, -.24]) }) },
  matador: { gun: 'pzf3', hold: TUBE, go: [[.03, .16, .03], [5, 14]], credits: ['matador/pzf3'], flat: { tube: [140, 134, 92], warhead: [82, 92, 50] }, async make(p) { p.gun = T(await G.pzf3(), 1100, 400, 130); } },
  // satchel charges on the back; one works at a charge on the ground, one holds the cutters
  engineer: { gun: 'tavor', credits: ['engineer/charge', 'engineer/boltcutter'], goal: { lid: [168, 150, 88] },
    async make(p) { const c = await W.charge(.07); p.pack = T(c, 520, 200, 70); p.stand = T(join([mv(clone(await W.charge(.085)), rotX(-90 * D), transM(0, 0, -.02))]), 560, 220, 80); { const b = bb(p.stand.s); mv(p.stand.s, transM(-b.ctr[0], -b.min[1], -b.ctr[2])); } p.tool = T(await G.cutter(), 420, 170, 60); },
    wear: (P, B, o) => ({ pack: chest(P, B, o, [0, 0, -.27]) }),
    poses: { kneel: h => low(h, [.04, .62], [-.17, .3, -.02], [.17, .3, -.02], { lean: 30 }), guard: h => { calm(h); const M = h.held(h.P, [[.16, -.24, .3], [48, 6]], 'cutters'); return { P: h.P, use: { tool: M, ...h.worn(h.P) } }; } }, act: ['fire', 'kneel', 'fire'] },
  // one man, hands free, pipes strapped to his vest and a load on his back
  bomber: { foe: 1, tall: 3.08, gun: 'none', free: 1, men: 1, rest: ['stand'], act: ['stand'], drop: /Helmet|SunGl|HeadMasked|Plate|Pouches/, credits: ['bomber/vest', 'bomber/pipes'], goal: { cloth: [74, 80, 92], legs: [62, 60, 58] },
    async make(p) { const v = await W.vest(), a = await W.pipes(.044), q = (x, y, z, rx, ry) => mv(clone(a), transM(x, y, z), rotX(rx * D), rotY(ry * D)); p.vest = T(join([v, q(-.13, -.02, .3, 90, 0), q(.0, -.02, .32, 90, 0), q(.13, -.02, .3, 90, 0), q(-.09, .04, -.24, 90, 0), q(.09, .04, -.24, 90, 0)]), 1500, 560, 170); },
    wear: (P, B, o) => ({ vest: chest(P, B, o, [0, .09, -.005], 0) }),
    poses: Object.fromEntries(['stand', 'kneel', 'guard', 'fire'].map(k => [k, h => { calm(h); hang(h); return { P: h.P, use: h.worn(h.P) }; }])) },
  pkm: { foe: 1, gun: 'pkm', hold: { low: [[.05, -.24, .3], [30, -6]], l: [.02, .0, .26], r: [0, -.06, .02] }, go: [[.06, -.22, .26], [30, -4]], credits: ['pkm/pkm', 'pkm/tripod'], goal: { cloth: [150, 134, 98], legs: [112, 104, 82], vest: [92, 82, 56] }, flat: { ammo: [92, 108, 62] },
    async make(p) { p.gun = T(await G.pkm(), 1150, 420, 130); const g = mv(await G.pkm(), transM(0, .66, -.12), scaleM(1.12)); p.stand = T(join([await W.tripod(), g]), 1500, 560, 170); p.back = T(mv(join([box('ammo', [.34, .26, .16]), box('strap', [.36, .05, .17], [0, .05, 0])]), scaleM(1)), 24, 24, 24); },
    wear: (P, B, o) => ({ back: chest(P, B, o, [0, -.04, -.25]) }), poses: { kneel: h => low(h, [.02, .56], [0, .6, -.22], [.12, .62, -.2], { lean: 16, use: () => ({}) }) } },
  negev: { gun: 'm249', hold: { low: [[.05, -.26, .28], [26, -4]], r: [0, -.08, .02], l: [.02, .02, .25] }, go: [[.06, -.24, .25], [28, -3]], credits: ['negev/m249_ak'], flat: { ammo: [104, 110, 70], legs: [58, 60, 56] },
    async make(p) { p.gun = T(await G.m249(), 1250, 460, 150); p.back = T(join([box('ammo', [.36, .28, .17]), box('strap', [.38, .05, .18], [0, .05, 0])]), 24, 24, 24); }, wear: (P, B, o) => ({ back: chest(P, B, o, [0, -.04, -.26]) }) },
  esniper: { foe: 1, tall: 3.02, gun: 'svd', men: 1, rest: ['kneel'], act: ['kneel'], hold: { l: [0, .0, .27], r: [0, -.07, .02], aim: [[.07, .1, .36], [0, 0]] }, credits: ['esniper/svd', BAG], goal: { cloth: [128, 118, 78], legs: [116, 108, 74], vest: [96, 98, 60] }, flat: { mask: [120, 112, 76], pack: [104, 104, 64] },
    async make(p) { p.gun = T(await G.svd(), 1100, 400, 130); p.pack = T(await bag([.7, .8, .5]), 420, 170, 60); }, wear: (P, B, o) => ({ pack: chest(P, B, o, [0, .02, -.22]) }) },
  // the kneeling man has the picture before his eyes and the box in his hands, the drone waits beside him
  fpvteam: { foe: 1, gun: 'akm', credits: ['fpvteam/drone_kvasovich', 'fpvteam/controller', 'fpvteam/goggles'], goal: { cloth: [96, 104, 98], legs: [84, 84, 80], vest: [70, 74, 62] },
    async make(p) { p.tool = T(await G.control(), 360, 140, 50); p.gog = T(await W.goggles(), 300, 120, 40); const d = await W.drone(2.9), b = bb(d); p.stand = T(mv(d, transM(0, -b.min[1], 0)), 1500, 620, 220); p.back = T(mv(clone(await W.drone(2.2)), rotX(-90 * D)), 700, 280, 100); },
    wear: (P, B, o) => ({ back: chest(P, B, o, [0, .02, -.3]) }),
    poses: { kneel: h => { const { P, B } = h; h.kneelLegs(P); h.twist(P, 0, 8); const pe = P.at(B.pelvis), M = h.mul(h.transM(...h.vadd(P.at(B.chest), [.0, -.12, .4])), rotX(20 * D)); h.hands(P, M, [-.12, -.02, .02], [.12, -.02, .02], 'box'); return { P, use: { tool: M, gog: h.mask(P), stand: h.transM(pe[0] + .15, 0, pe[2] + 1.02) }, late: (P2, lo) => ({ stand: h.transM(pe[0] + .15, lo, pe[2] + 1.02) }) }; } } },
  mortar: { foe: 1, gun: 'akm', credits: ['mortar/m224'], goal: { cloth: [140, 124, 88], legs: [104, 98, 78], vest: [90, 86, 58] }, flat: { tube: [104, 116, 82], legs: [70, 74, 60], base: [92, 100, 72] },
    async make(p) { p.stand = T(await W.mortar(2.75), 1900, 700, 230); const t = await sort(await W.mortar(2.5), n => n === 'tube' ? 'tube' : null); mv(t, rotX(75 * D)); const b = bb(t); mv(t, transM(...b.ctr.map(v => -v))); p.back = T(t, 300, 130, 50); },
    wear: (P, B, o) => ({ back: o.slung(P) }), poses: { kneel: h => low(h, [.12, .78], [-.13, .72, .12], [.16, .7, .12], { lean: 12, use: () => ({}) }) } },
  // orange packs without any sign; one carries the stretcher, and when they stand it lies open beside the kneeling man
  medic: { gun: 'none', free: 1, credits: ['medic/backpack', 'medic/stretcher'], goal: { lid: [214, 208, 190] },
    async make(p) { p.pack = T(await W.medpack(), 520, 200, 70); p.stand = T(mv(await W.stretcher(), transM(0, .17, 0)), 620, 240, 90); p.back = T(mv(await W.stretcher(), rotX(-90 * D)), 480, 200, 80); },
    wear: (P, B, o) => ({ pack: chest(P, B, o, [0, .02, -.27]) }), also: (P, B, o) => ({ back: chest(P, B, o, [0, .2, -.3], -8) }), carry: ['pack', 'back', 'pack'],
    poses: { ...Object.fromEntries(['stand', 'guard', 'fire'].map(k => [k, h => { calm(h); hang(h); return { P: h.P, use: h.worn(h.P) }; }])), kneel: h => low(h, [.62, .2], [-.3, .24, .0], [-.1, .24, .3], { lean: 24 }) } } };
