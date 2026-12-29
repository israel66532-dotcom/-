// Bake jobs (tools/bake.mjs): library models that are too heavy, badly unwrapped or spread over many materials become a low-poly
// shell with one new texture set in baked/<id>.glb. Sizes are fractions of the model diagonal; realHeight is the height the part
// has in the game (scale of the weathering). The part specs in parts.mjs point at the results and carry the credit.
const R = u => `raw/${u}/model.glb`, X = { drop: true };
const W1 = { streak: 0.4, damp: 0.55, grime: 0.55, macro: 0.16, dust: 0.3 };            // clean models: full weathering
const W0 = { streak: 0.12, damp: 0.25, grime: 0.25, macro: 0.06, dust: 0.15 };          // models that come weathered
const WL = { streak: 0.14, damp: 0.22, grime: 0.3, macro: 0.08, dust: 0.12 };          // lived-in, well kept
const PIPE = { color: 0xb3b0a6, noShell: true };
const PT = { tris: 1500, res: 1024, realHeight: 4.0, weather: W1, mats: { Telha: { sat: 0.5, tint: [0.74, 0.7, 0.68], weather: 0.7 }, Madeira: { sat: 0.3, tint: [0.66, 0.66, 0.66] }, Pedra: { tint: [0.95, 0.93, 0.88] }, material: { tint: [0.95, 0.93, 0.88] } } };
export const BAKES = [
  // houses
  { id: 'h_cas', src: R('cf1685b4715e46c9a2ce431d8c1a9a8a'), tris: 2000, res: 1024, realHeight: 5.0, weather: W0, mats: { PrincipledMaterial: { lift: 0.62, sat: 0.8, mix: [0xb6ab97, 0.14] } } },
  { id: 'h_med', src: R('4409e375e67b42e38ff77f08d961023e'), tris: 2400, res: 1024, realHeight: 6.0, weather: W0, mats: { '*': { sat: 0.55, mix: [0xb9ae9a, 0.12], tint: [0.94, 0.93, 0.92] } } },
  { id: 'h_des', src: R('c50babb583374543b34f9cc2a122c243'), tris: 2200, res: 1024, realHeight: 4.1, weather: W0 },
  { id: 'h_pt1', src: R('28262619cb304134830b4ebeafdf090b'), ...PT },
  { id: 'h_pt2', src: R('4e2355f65bf942879113dd3640bba962'), ...PT },
  { id: 'h_pt3', src: R('994e1e752ac04d02a8918763fbaf3651'), ...PT },
  { id: 'h_ar2', src: R('da4172d66b144acbadd9b9e86c39469d'), tris: 900, res: 1024, realHeight: 2.7, weather: W0, mats: { screuw: X, 'Material.019': X, MASASAGE: X, 'Material.002': PIPE } },
  { id: 'h_ar1', src: R('83ba2c68075d4d0f862b0069edadb83b'), tris: 900, res: 1024, realHeight: 3.4, weather: W0, mats: { material_0: X, KHRBA: X, MASASAGE: X, screuw: X, 'Material.002': PIPE } },
  { id: 'h_ar4', src: R('e4069e94d7b64f8da969b2c1adb3e7b3'), tris: 1500, res: 1024, realHeight: 3.1, weather: W1, mats: { 'Material.001': { sat: 0.4, lift: 0.8, mix: [0xe0d8c6, 0.5] } } },
  { id: 'h_ar6', src: R('f7e01dfac3e746e698d62c84fd9a546d'), tris: 1600, res: 1024, realHeight: 3.4, weather: W1, mats: { Material: { sat: 0.4, lift: 0.8, mix: [0xe0d8c6, 0.5] } } },
  { id: 'h_gr', src: R('33f73662ea104a08b37d3fd79ae25ef9'), cut: [7.7, 13.2], tris: 3000, res: 1024, realHeight: 6.4, weather: W0 },                      // town block, two of five storeys taken out
  { id: 'h_cy', src: R('349957e5bafe43138399981aee224f42'), crop: [-9.3, -5.75, -9.6, 6.1, 3.2, 8.2], tris: 2600, res: 1024, realHeight: 4.2, weather: { streak: 0.1, damp: 0.2, grime: 0.2, macro: 0.05, dust: 0.2 }, mats: { '*': { sat: 0.65, tint: [1.12, 1.07, 0.98] } } },   // drone scan of a two-storey villa with its solar heater
  // homes and city kinds: light plaster and stone, gently weathered
  { id: 'c_stone', src: R('ec516ba32f03403f97954472c5d4b2cf'), tris: 2600, res: 1024, realHeight: 4.6, weather: WL, mats: { Site_Foundation001: X, Tubo: X, wire_000000000: X, Stoffa: X, Material__592: X, LR_Water_Tank: X, Rubber: X, Roof1: { notex: false, sat: 0, tint: [2.0, 1.25, 0.95] }, VetriLamp: X, Structure001: { sat: 0.8, tint: [1.12, 1.06, 0.95] } } },
  { id: 'h_mac', src: R('c9d13217f4cc4f098d8c221a9dbbbc27'), tris: 3000, res: 1024, realHeight: 5.4, weather: WL, mats: { cut_out_Trees_pack_3__2: X, palm_calif_fan: X, bark_palm4: X, '*': { sat: 0.55, lift: 0.75 } } },
  { id: 'h_vil', src: R('4958b4ac23eb445aaa6115278676d5df'), tris: 3000, res: 1024, realHeight: 3.8, weather: WL, mats: { '01_-_Default': { mix: [0xd8cfbc, 0.92] }, '24_-_Default': { mix: [0xb8ab92, 0.9] } } },
  { id: 'h_lui', src: R('df02805252a24ce29507468e1a472ab4'), tris: 2600, res: 1024, realHeight: 4.4, weather: W1 },
  { id: 'c_blk', src: R('f33d988dbfd84bbf9b610f3848203058'), tris: 1500, res: 1024, realHeight: 8, weather: WL, mats: { '*': { sat: 0.8, tint: [1.3, 1.24, 1.12] } } },
  { id: 'c_bal', src: R('b7b6b67c0038403c8ddc2232cfecef49'), cut: [13.25, 44.25], tris: 2600, res: 1024, realHeight: 9, weather: WL, mats: { podium: { mix: [0xc9b994, 0.9] }, dark_glass: { mix: [0xcbbd9c, 0.9] } } },
  { id: 'c_gr', src: R('33f73662ea104a08b37d3fd79ae25ef9'), cut: [7.7, 13.2], tris: 2600, res: 1024, realHeight: 6.4, weather: W0, mats: { '*': { sat: 0.6, lift: 0.5, mix: [0xcfc6b4, 0.25] } } },
  { id: 'c_off', src: R('be7583ca46f5411d8921ac85d8c33f3f'), tris: 1900, res: 1024, realHeight: 9, weather: WL, mats: { '*': { tint: [1.5, 1.5, 1.45] } } },
  { id: 'c_clin', wall: [196, 184, 166], back: (x, y, z, nx, nz) => (nz > -0.5 ? null : y > 1 && y < 6.7 && (y - 1) % 1.95 > 0.5 && (y - 1) % 1.95 < 1.5 && Math.abs(x) % 1.6 < 1.05 ? 1 : 0), src: R('06ef9c5578aa4fd4814986b31d2165f1'), tris: 2200, res: 1024, realHeight: 5.6, weather: WL, mats: { '*': { sat: 0.8 } } },
  { id: 'c_bal2', src: R('b7b6b67c0038403c8ddc2232cfecef49'), cut: [16.25, 41.0], tris: 2600, res: 1024, realHeight: 11, weather: WL, mats: { '*': { sat: 0.45, tint: [1.05, 1.08, 1.12] }, podium: { mix: [0xb9b4a8, 0.9] }, dark_glass: { mix: [0xd4d0c4, 0.9] } } },
  { id: 'c_work', src: R('f220479855da4aa0a5bbfda99e5a86e4'), crop: [-8.05, 0.02, -5.9, 6.5, 9, 5.65], tris: 900, res: 1024, realHeight: 3.6, weather: W0, mats: { '*': { sat: 0.5, lift: 0.4, tint: [1.12, 1.04, 0.92] } } },
  { id: 'c_long', src: R('6262f1ce17c64b2f9207ba24147b52fd'), cut: [19, 34], tris: 3000, res: 1024, realHeight: 13, weather: WL, mats: { '*': { sat: 0.75, tint: [1.25, 1.24, 1.2] } } },
  { id: 'c_tower', src: R('1a6c022545fd43d7a1237263a28b6a4a'), cut: [13.75, 23], tris: 3600, res: 1024, realHeight: 18, weather: WL },
  { id: 'c_mall', shells: [[-17.6, 0, -37.6, 15.25, 18.3, 12.3], [-10.1, 0, 12.2, 17.6, 21.2, 37.4], [-9.2, 18, -24, -1, 21.5, -12], [3, 18, 2, 11, 20.8, 10]], wall: [200, 193, 178],
    back: (x, y, z, nx, nz) => (y > 18.2 && z < 12.1 ? 0 : nx > 0.5 && z < 12.1 || nz < -0.5 && z < -37 ? (y > 1.4 && y % 4.5 > 1.5 && y % 4.5 < 3.6 && Math.abs(nx > 0.5 ? z : x) % 4.2 < 2.9 && y < 17.4 ? 1 : 0) : null), src: R('de1261d7bd444f4593b61027748e28b4'), tris: 1300, res: 1024, realHeight: 5.6, weather: WL, mats: { white: X, yellow: X, material_19: X, anth: { mix: [0xb9b2a2, 0.85] }, anth_l: { mix: [0xc9c2b2, 0.85] }, grey: { mix: [0xc2bcae, 0.6] }, grey_l: { mix: [0xd0cabc, 0.6] }, orange: { mix: [0xa8713f, 0.6] } } },
  // glazed shop fronts for promenades (a toy-like kit: colours taken back to plaster and glass)
  { id: 's_front', src: R('9095f8bcff1e4c9088ea98a306d5887d'), only: 'Cube\\.002_Plate\\.003', tris: 264, res: 512, realHeight: 2, noShell: true, weather: WL, mats: { '*': { sat: 0.3, lift: 0.8, mix: [0xe6e0d2, 0.2] } } },
  { id: 's_front2', src: R('9095f8bcff1e4c9088ea98a306d5887d'), only: 'Cube\\.002_Plate\\.004', tris: 272, res: 512, realHeight: 2, noShell: true, weather: WL, mats: { '*': { sat: 0.25, lift: 0.8, mix: [0xdfe2e2, 0.2] } } },
  // parked cars, common paint colours
  { id: 'car_a', src: R('20f9af9b8a404d5cb022ac6fe87f21f5'), only: 'Sedan Body|Wheel_A', crop: [-1.2, -0.1, 4.3, 1.2, 2, 9.1], tris: 900, res: 256, realHeight: 1, weather: null, mats: { '*': { sat: 0.08, lift: 0.8 } } },
  { id: 'car_b', src: R('20f9af9b8a404d5cb022ac6fe87f21f5'), only: 'Compact Body|Wheel_C', tris: 900, res: 256, realHeight: 1, weather: null, mats: { '*': { sat: 0.1, lift: 0.6 } } },
  { id: 'car_c', src: R('20f9af9b8a404d5cb022ac6fe87f21f5'), only: 'Hatchback Body|Wheel_B', tris: 900, res: 256, realHeight: 1, weather: null, mats: { '*': { sat: 0.22 } } },
  // garden green out of the villa scan
  { id: 'hedge', src: R('349957e5bafe43138399981aee224f42'), crop: [-12.4, -4.9, -12.5, 5.5, 0, -10.7], shellBox: [0.01, 0.04, 0.16], dIn: 0.06, dOut: 0.05, tris: 90, res: 512, realHeight: 0.9, weather: null, mats: { '*': { sat: 0.8 } } },
  { id: 'bush_a', src: R('349957e5bafe43138399981aee224f42'), crop: [-3.4, -4.6, 20.2, 0.0, 0, 24.6], tris: 150, err: 0.1, res: 256, realHeight: 1.6, weather: null, mats: { '*': { sat: 0.8 } } },
  { id: 'bush_b', src: R('349957e5bafe43138399981aee224f42'), crop: [1.0, -4.6, 20.0, 4.4, 0, 24.0], tris: 150, err: 0.1, res: 256, realHeight: 1.6, weather: null, mats: { '*': { sat: 0.8 } } },
  { id: 'bush_c', src: R('349957e5bafe43138399981aee224f42'), crop: [-10.6, -5, 20.0, -7, 0, 24.0], tris: 150, err: 0.1, res: 256, realHeight: 1.6, weather: null, mats: { '*': { sat: 0.8 } } },
  // street and yard pieces
  { id: 'gwall', src: R('53b1128497e34d4b9766dcde10df230b'), only: 'wall_Stone|trim_Pillar', shellBox: [0.08, 0.02, 0], dIn: 0.05, dOut: 0.03, mats: { '*': { sat: 0.7, mix: [0x9c9382, 0.35] } }, tris: 90, res: 512, realHeight: 0.9, weather: W0 },
  { id: 'gpost', src: R('53b1128497e34d4b9766dcde10df230b'), only: 'Pillar_Pillar', mats: { '*': { sat: 0.7, mix: [0x9c9382, 0.35] } }, tris: 60, res: 256, realHeight: 1.1, weather: W0 },
  { id: 'dump', src: R('337b3a4424b745699cda776545070e04'), tris: 420, res: 512, realHeight: 1.0, weather: W0 },
  // roof clutter
  { id: 'wt_a', src: R('1745c92e50b441c6bf6588e11cdba538'), crop: [-9, -9, -99, -5.455, 9, 99], tris: 220, res: 256, realHeight: 1.1, aoDist: 0.2 },
  { id: 'wt_b', src: R('1745c92e50b441c6bf6588e11cdba538'), crop: [-5.455, -9, -99, 0, 9, 99], tris: 220, res: 256, realHeight: 1.1, aoDist: 0.2 },
];
