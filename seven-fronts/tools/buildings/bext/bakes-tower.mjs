// High-rise bodies. Storeys are cut out of the source before the bake (cut) and one band of storeys is repeated afterwards (stack),
// so the facade keeps its texels. `far` = overrides of the light shell for the distance.
const R = u => `raw/${u}/model.glb`, X = { drop: true }, PALE = 0xe4ddcf;
const WT = { streak: 0.1, damp: 0.2, grime: 0.3, macro: 0.05, dust: 0.12 };
const pale = (k, c = PALE) => ({ mix: [c, k] });
export const WINS_TOWER = {
  t_round: { mat: /^(glass_b|shop|glass_mul|glass_col|frame)$/, rgb: [58, 78, 102],
    at: (x, y, z) => (Math.abs(z) < 4.6 && y > 5.6 ? ((y - 5.25) % 3.1417 < 0.32 || Math.abs(Math.abs(z) - 2.3) < 0.14 ? 0 : 1) : null) },   // glass slots over the full height on both narrow ends
  t_slab: { mat: /^(Windows|Glass|Glass_Lobby|Blinds|Parralax_Mapping|Lobby_Interior_Baked)$/, rgb: [104, 130, 156] },
  t_taper: { mat: /^Zoya$/, rgb: [50, 72, 100] },
  t_curve: { lum: 0.36, warm: 1.02, rgb: [48, 70, 88] },
  t_glass: { mat: /^glass$/, rgb: [62, 92, 124] },
  t_hotel: { mat: /^(Glass|Color_M00|Dark_Steel)$/, rgb: [48, 64, 86] },
};
const NS = { noShell: true };
const OV = { stone: pale(0.85), joint: pale(0.7), material: pale(0.8), slab: pale(0.85), bal_d: pale(0.75), soffit: pale(0.6), plinth: pale(0.5), pillar: pale(0.75), head: pale(0.6), head_t: pale(0.6), parapet: pale(0.8), rim_r: pale(0.5) };
const F = 3.1417, nsAll = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...v, noShell: true }]));
export const BAKES_TOWER = [
  { id: 't_round', src: R('6b28adf2a3b94beba78465abe74c67d8'), cut: [5.25 + 4 * F, 5.25 + 12 * F], stack: [5.25, 5.25 + 4 * F, 6], tris: 260, res: 1024, realHeight: 9, weather: WT, dOut: 0.035, mats: { ...OV, ...nsAll({ slab: OV.slab, bal_d: OV.bal_d, material: OV.material, soffit: OV.soffit, frame: {}, glass_b: {}, joint: OV.joint }) } },
  { id: 't_slab', src: R('d96380fb001345cca9a9be121f3e43d5'), cut: [65.65, 164.25], stack: [34.85, 65.65, 4], shellBox: [0.012, 0, 0.012], dIn: 0.05, dOut: 0.03, tris: 1300, res: 1024, realHeight: 11, weather: WT,
    mats: { Billboard: X, Bulb: X, 'Cube.008__0': X, Lobby_Interior_Trimsheet: X, Lobby_Interior_Baked: { alpha: false }, Windows: { alpha: false }, Glass: { alpha: false }, Glass_Lobby: { alpha: false }, Emmisive: { color: 0x3a3a38 }, Material: { sat: 0.25, lift: 0.6 } } },
  { id: 't_taper', src: R('ccbc9d3f2a89441a9722ba8fde74d771'), keep: (x, y, z, m) => m !== 'Zoya_279' || y > 1395 || Math.floor(y / 20) % 2 === 0, taper: 0.66, tris: 1900, res: 1024, realHeight: 28, weather: WT, mats: { Zoya_279: pale(0.6, 0xeae6dc) },
    far: { res: 512, dIn: 0.045, dOut: 0.02, crease: 30, maxNy: 0.7, maxNyBelow: 1395, shells: [{ twist: [104, 0, 1408, Math.PI / 4, 0, 14] }] } },
  { id: 't_curve', src: R('b3e16399830045a7b67ec8e02447fd27'), cut: [5148, 14283], stack: [1683, 3888, 4], tris: 1700, res: 1024, realHeight: 11, weather: WT, mats: { '*': { tint: [1.12, 1.1, 1.06] } }, far: { res: 512, dIn: 0.06, dOut: 0.02, shells: [[-3333, 0, -2430, 3333, 1309, 2025], [-3216, 1200, -225, 3216, 6362, 2025], [-2690, 6300, -225, 2690, 7113, 1890], [-3333, 0, 1900, 3333, 60, 2700]] } },
  { id: 't_glass', src: R('333910f2d3fa44f0958a2b3b598a4bfa'), tris: 2200, res: 1024, realHeight: 25, weather: WT, mats: { material: X, vraymm: { color: 0xc9c7c0 } }, far: { tris: 300, res: 512 } },
  { id: 't_hotel', src: R('a2fb8e4065ce470296d6d801daa37f18'), cut: [20, 32, 65, 77], shells: [[0.9, 0, -30, 15.7, 14.1, -0.2], [15.6, 0, -30.1, 45.6, 25, -0.1], [20.6, 24, -30.1, 40.6, 60, -0.1], [15.6, 24, -25.1, 45.6, 48, -5.1], [15.65, 47, -20.5, 45.55, 66, -9.7], [18.7, 24, -27, 42.5, 48, -3.2], [20.9, 59, -25.6, 40.3, 70.5, -4.6], [25.5, 70, -21, 35.7, 73.5, -9.1]], res: 1024, realHeight: 19, weather: WT, dIn: 0.05, dOut: 0.02,
    mats: { palm_014: X, palm_08: X, wanddeko_palmen_1168: X, Wood_Wicker: X, Metal_Aluminum_Anodized: X, Metal_Aluminum_Anodized_1: X, CoolGray8: X, Cut_out_pot_plant_3__8: X, Metal_Silver: X } },
];
