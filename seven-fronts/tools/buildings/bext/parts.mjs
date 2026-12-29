// Part specifications for the building asset build (tools/build.mjs). Sizes in game units (infantry is 1.7 tall).
// credit = Sketchfab uid / Poly Haven id of the source (provenance in prov/, licences in credits.json).
const R = u => `raw/${u}/model.glb`;
const thin = w => c => c.width < w;                                   // wires, ropes
const tiny = d => c => c.dims[2] < d;                                 // loose knobs
export const PARTS = [
  // frame tent, olive canvas. Guy ropes, stakes and frame knobs removed (they overhang the footprint and alias at game distance)
  { id: 'tent_a', src: R('979c0784868b4fdeb2b4563f65e0b5b4'), credit: '979c0784868b4fdeb2b4563f65e0b5b4', cls: 'big', res: 1024, tris: 2200, tris1: 800,
    xf: { scale: 0.01 }, drop: (c, g) => (g.name.startsWith('balki') && c.width < 0.0125) || c.dims[2] < 0.085, fitAfter: { x: 4.1 },
    grade: { lum: 0.095, sat: 1.0, lum_max_gain: 9 }, mats: { 'virezka.003': { grade: { lum: 0.05 } }, 'balki.003': { grade: { lum: 0.12 } } } },
  // open-fronted shelter tent on a timber frame
  { id: 'tent_b', src: R('bd3d3d8afa3c4a5097d3d22911d6a921'), credit: 'bd3d3d8afa3c4a5097d3d22911d6a921', cls: 'big', res: 1024, tris: 2400, tris1: 900,
    xf: { scale: 1 }, drop: (c, g) => g.name === 'Ropes', fitAfter: { x: 5.0 },
    grade: { lum: 0.12, sat: 0.9, tint: [1.08, 1.0, 0.8] }, mats: { Base: { grade: { lum: 0.2, sat: 0.6 } }, Woodsupport: { grade: { lum: 0.11 }, w: 0.5 }, Pillar: { grade: { lum: 0.11 }, w: 0.5 } } },
  // earth-filled gabion cell (wire mesh removed, the fabric print smoothed away)
  { id: 'hesco', src: R('ab21217481094e9a84f989e71fd56a59'), credit: 'ab21217481094e9a84f989e71fd56a59', cls: 'small', res: 512, tris: 300, tris1: 110,
    xf: { fit: { y: 1.3 } }, drop: thin(0.012), fitAfter: { y: 1.3 }, grade: { despeckle: { k: 17, thr: 0.86, grow: 5 }, lum: 0.29, sat: 0.85, tint: [1.09, 1.0, 0.8], grid: { rect: [0.342, 0.163, 1, 1], period: [0.0206, 0.0206], width: 0.8, dark: 0.16, mix: 0.5 } } },
  { id: 'gtower', src: R('963071f5fe404970a40b166bcee430b8'), credit: '963071f5fe404970a40b166bcee430b8', cls: 'big', res: 1024, tris: 2300, tris1: 1100, alpha: 'OPAQUE',
    xf: { fit: { y: 5.6 } }, grade: { lum: 0.2 } },
  { id: 'container', src: R('772f4be391a245f699c54e6cf157c58d'), credit: '772f4be391a245f699c54e6cf157c58d', cls: 'big', res: 512, tris: 900, tris1: 300,
    xf: { fit: { x: 5.0 } }, grade: { lum: 0.3, sat: 0.3, rough_min: 0.55 },
    mats: { BODY: { fix: [{ to: [0.398, 0.47, 0.578, 0.86], from: [0.2, 0.47] }] } } },
  { id: 'crates', src: R('5ae3c72285474862a89d69c2f2ad2246'), credit: '5ae3c72285474862a89d69c2f2ad2246', cls: 'small', res: 512, tris: 1700, tris1: 650,
    xf: { scale: 1 }, grade: { lum: 0.14 } },
  { id: 'sandbags', src: R('3e814da0420b4ccf941e405edb104778'), credit: '3e814da0420b4ccf941e405edb104778', cls: 'small', res: 512, tris: 700, tris1: 550,
    xf: { scale: 0.8 }, grade: { lum: 0.21, sat: 0.55, tint: [0.97, 1.0, 0.86] } },
  { id: 'wtower', src: R('042f327a0f4c4fc9bf458903666bb257'), credit: '042f327a0f4c4fc9bf458903666bb257', cls: 'big', res: 1024, tris: 3000, tris1: 1300,
    xf: { fit: { y: 5.2 } }, grade: { lum: 0.14 } },
];

// ---------------------------------------------------------------- batch A: command post, power, supply, factory
const KIT = '010dc4f0a73a48e7a53598c6f24fe9cf', CAB = '8d3bac9c63cf471caeddbf124b7337ef', SHED = '320c272513a94c0482dbb3c4e79d61f5';
const X = { drop: true };
PARTS.push(
  // site cabin: flat-colour source, so the panels take the game's own scanned surfaces (no texture layer)
  { id: 'cabin', ds: false, src: R(CAB), credit: CAB, tris: 900, tris1: 380, simp: { strict: true, err: 0.01 }, simp1: { strict: true, err: 0.03, flags: ['Prune'] }, xf: { box: [null, 2.5, 6.4] }, dropIn: { material_0: c => c.tris < 500 },   // window frames (they collapse into slivers)
    mats: { Color_001: X, material_2: X, Wood: X, Metal_steel_stainless: X, Charcoal_2: X, Gray: X, wall_interior: { surf: 0, color: 0x2b2b29 }, Floor: X,   // the lining stays: it stops light leaking round the panes
      material_0: { surf: 13, color: 0xbdb8a9 }, material: X, Paint: { surf: 0, color: 0x4b5147 }, Paint_1: { surf: 0, color: 0x8d8a7c }, wall_exterior: { surf: 0, color: 0x5b6251 },
      Color_008: X, Color_009: X, Translucent_Glass_Gray: { surf: 3, color: 0x1d252e, ds: true, keep: true }, roof: { surf: 15, color: 0x57544e } } },
  // precast blast wall and barriers (flat-colour kit)
  { id: 'twall', src: R(KIT), credit: KIT, only: 'concretebarrier_tall', tris: 140, tris1: 0, xf: { fit: { y: 2.7 } }, mats: { concrete: { surf: 2, color: 0xaaa79d }, rusty_rebar: { surf: 16, color: 0x6c4b36 } } },
  { id: 'cbar', src: R(KIT), credit: KIT, only: 'concretebarrier_wide', tris: 120, tris1: 0, xf: { fit: { y: 1.15 } }, mats: { concrete: { surf: 2, color: 0xaeaba1 }, rusty_rebar: { surf: 16, color: 0x6c4b36 } } },
  { id: 'cbar_s', src: R(KIT), credit: KIT, only: 'concretebarrier_small', tris: 110, tris1: 0, xf: { fit: { y: 1.15 } }, mats: { concrete: { surf: 2, color: 0xa6a399 }, rusty_rebar: { surf: 16, color: 0x6c4b36 } } },
  { id: 'genset_m', src: R(KIT), credit: KIT, only: '/generator_', tris: 700, tris1: 280, xf: { fit: { x: 2.3 } }, mats: { worn_green_paint: { surf: 0, color: 0x596048 } } },
  { id: 'flood', ds: false, src: R(KIT), credit: KIT, only: 'floodlight', tris: 600, tris1: 260, xf: { fit: { y: 4.3 } },
    mats: { aluminium: { surf: 1, color: 0xa3a5a3 }, black_plastic: { surf: 4, color: 0x1c1d1e }, spot_light_glass: { surf: 3, color: 0xdfe6ea }, worn_green_paint: { surf: 0, color: 0x596048 } } },
  // canopy diesel generator
  { id: 'genset', ds: false, src: R('03db834f3fd94212a6a07d3127630b3b'), credit: '03db834f3fd94212a6a07d3127630b3b', cls: 'small', res: 256, tris: 500, tris1: 200, xf: { fit: { z: 2.3 } }, grade: { lum: 0.22, sat: 0.18 } },
  { id: 'transformer', ds: false, src: R('3a033547daaa4ec8b7b0426a3ecac987'), credit: '3a033547daaa4ec8b7b0426a3ecac987', cls: 'small', res: 256, tris: 900, tris1: 350, xf: { fit: { z: 2.5 } }, grade: { lum: 0.2, sat: 0.55 } },
  { id: 'tank_r', ds: false, src: R('57be2eaf4d6b4d2980bcee4ccb35f780'), credit: '57be2eaf4d6b4d2980bcee4ccb35f780', cls: 'small', res: 256, tris: 700, tris1: 280, xf: { fit: { y: 3.0 } }, grade: { lum: 0.16, sat: 0.8 } },
  { id: 'pylon', src: R('2b0d1feb52474d808ae6999c81d42e89'), credit: '2b0d1feb52474d808ae6999c81d42e89', tris: 2944, tris1: 0, xf: { fit: { y: 5.5 } }, mats: { Material: { surf: 1, color: 0x9b9d99 } } },
  { id: 'rmast', src: R('b179114c6b104b0a86fed9c88795b6eb'), credit: 'b179114c6b104b0a86fed9c88795b6eb', cls: 'small', res: 256, tris: 2156, tris1: 0, xf: { fit: { y: 8.0 } }, grade: { lum: 0.3, sat: 0.7 } },
  { id: 'forklift', ds: false, src: R('8ab650b3982243f8b661142de50f79c9'), credit: '8ab650b3982243f8b661142de50f79c9', cls: 'small', res: 256, tris: 900, tris1: 350, xf: { fit: { z: 3.0 } }, grade: { lum: 0.13, sat: 0.8 } },
  { id: 'pallet', ds: false, src: R('18fbfb830f294b44aa8dff530cc2ea12'), credit: '18fbfb830f294b44aa8dff530cc2ea12', only: 'Pallet_01', cls: 'small', res: 128, tris: 228, tris1: 0, xf: { scale: 1.1 }, grade: { lum: 0.2, sat: 0.6 } },
  { id: 'tyres', src: R('f9d64bd1fdde49fe8571f83f59114663'), credit: 'f9d64bd1fdde49fe8571f83f59114663', cls: 'small', res: 128, tris: 420, tris1: 0, xf: { fit: { y: 1.25 } }, grade: { lum: 0.07 } },
  { id: 'barrels', src: R('ec37cc2a844f4f0ca0873d85a8b3b976'), credit: 'ec37cc2a844f4f0ca0873d85a8b3b976', cls: 'small', res: 128, tris: 520, tris1: 0, xf: { fit: { y: 1.05 } }, grade: { lum: 0.14, sat: 0.6 } },
  // steel shed (tiling source materials -> the game's scanned corrugated sheet, concrete and paint)
  { id: 'shed', src: R(SHED), credit: SHED, tris: 700, tris1: 0, ds: false, xf: { scale: 1 }, crop: [-3.6, -1, -9, 10.3, 9, 9], boxAfter: [7.6, 3.1, 5.6],
    mats: { SU_WALL: { surf: 13, color: 0xc9c7bd }, SU_ROOF_01: { surf: 13, color: 0x8e8f8b }, SU_WALL_02: { surf: 2, color: 0x9e9b92 }, SU_WALL_03: { surf: 0, color: 0x3b3d3d }, SU_DOOR_01: { surf: 0, color: 0x7d8284 }, SU_WINDOW_01: { surf: 3, color: 0x1b2026 } } },
  // industrial hall with two vehicle doors
  { id: 'hall', ds: false, src: R('c1c431c2ee324a1a9a130ad36ca5377d'), credit: 'c1c431c2ee324a1a9a130ad36ca5377d', cls: 'big', res: 1024, tris: 255, tris1: 0, xf: { box: [7.4, 4.7, 9.4] }, grade: { lum: 0.24, sat: 0.8 } },
);

// ---- batch B: houses. Bodies are baked shells (tools/bake.mjs, bakes.mjs): one clean texture set each, weathering added in the bake ----
const BK = (id, credit, o) => Object.assign({ id, ds: false, src: `baked/${id}.glb`, credit, cls: 'big', res: 512 }, o);
PARTS.push(
  BK('h_pt1', '28262619cb304134830b4ebeafdf090b', { tris: 1600, tris1: 520, xf: { box: [5.6, 3.95, 3.0] } }),      // plastered village house, tiled gable roofs, annex
  BK('h_pt2', '4e2355f65bf942879113dd3640bba962', { tris: 1600, tris1: 520, xf: { box: [3.7, 3.65, 5.6] } }),      // the same family, L plan
  BK('h_ar2', 'da4172d66b144acbadd9b9e86c39469d', { tris: 1000, tris1: 360, xf: { box: [3.0, 2.65, 5.7] } }),      // low flat-roofed house, door on +x
  BK('h_ar4', 'e4069e94d7b64f8da969b2c1adb3e7b3', { tris: 1600, tris1: 520, xf: { fit: { y: 3.05 } } }),           // parapet house with an arched door
  BK('h_des', 'c50babb583374543b34f9cc2a122c243', { tris: 2300, tris1: 800, xf: { fit: { y: 4.05 } } }),           // two levels, outside stair, roof terrace
  BK('h_ar1', '83ba2c68075d4d0f862b0069edadb83b', { tris: 1000, tris1: 360, xf: { box: [4.8, 3.95, 4.7] } }),           // bare block with a brick upper course, door on -x
  BK('s_front', '9095f8bcff1e4c9088ea98a306d5887d', { cls: 'small', res: 512, tris: 264, tris1: 0, xf: { box: [7.4, 3.9, 4.6] } }),        // glazed shop front
  BK('s_front2', '9095f8bcff1e4c9088ea98a306d5887d', { cls: 'small', res: 512, tris: 272, tris1: 0, xf: { box: [7.6, 3.7, 4.9] } }),       // the same with a wide cornice
  { id: 'scaf', src: 'raw/256b7c9e92d54a49af295be120b5ec59/model.glb', credit: '256b7c9e92d54a49af295be120b5ec59', ds: false, cls: 'small', res: 256, tris: 1900, tris1: 0, drop: c => c.tris === 64, xf: { box: [9.3, 5, 9.3] }, grade: { lum: 0.42, sat: 0.2 } },   // truss frame over a building site, its canvas removed
  BK('wt_a', '1745c92e50b441c6bf6588e11cdba538', { cls: 'small', res: 128, tris: 240, tris1: 90, xf: { fit: { y: 1.0 } }, grade: { lum: 0.5 } }),   // roof water tank, white
  BK('wt_b', '1745c92e50b441c6bf6588e11cdba538', { cls: 'small', res: 128, tris: 240, tris1: 90, xf: { fit: { y: 1.0 } }, grade: { lum: 0.04 } }),   // roof water tank, black
  BK('h_cy', '349957e5bafe43138399981aee224f42', { res: 1024, tris: 2600, tris1: 0, xf: { box: [5.75, 3.95, 5.85] } }),   // scanned two-storey villa with its heater on the roof
  // homes and city kinds
  BK('h_lui', 'df02805252a24ce29507468e1a472ab4', { res: 1024, tris: 2400, tris1: 0, xf: { box: [5.8, 4.3, 5.7] } }),        // white two-storey house: heater, roof tanks, walled front yard
  BK('h_mac', 'c9d13217f4cc4f098d8c221a9dbbbc27', { res: 1024, tris: 2200, tris1: 0, xf: { box: [5.9, 5.3, 5.9] } }),        // three-storey sandstone apartments with a lawn
  BK('h_vil', '4958b4ac23eb445aaa6115278676d5df', { res: 1024, tris: 2700, tris1: 0, xf: { box: [5.95, 3.7, 5.95] } }),      // villa with garden
  BK('c_stone', 'ec516ba32f03403f97954472c5d4b2cf', { res: 1024, tris: 2300, tris1: 0, drop: c => c.dims[2] < 0.16, xf: { box: [5.2, 4.5, 5.6] } }),      // stone house, tiled roof, balconies
  BK('c_blk', 'f33d988dbfd84bbf9b610f3848203058', { res: 1024, tris: 1500, tris1: 0, xf: { box: [7.6, 7.9, 4.9] } }),         // five-storey block, windows on both fronts
  BK('c_bal', 'b7b6b67c0038403c8ddc2232cfecef49', { res: 1024, tris: 1900, tris1: 0, xf: { rotY: -41.5, box: [6.6, 8.6, 4.8] } }),        // apartment block, balcony bands
  BK('c_bal2', 'b7b6b67c0038403c8ddc2232cfecef49', { res: 1024, tris: 2200, tris1: 0, xf: { rotY: -41.5, box: [7.6, 10.6, 5.6] } }),
  BK('c_gr', '33f73662ea104a08b37d3fd79ae25ef9', { res: 1024, tris: 2500, tris1: 0, xf: { box: [7.3, 5.6, 5.2] } }),         // shops with flats above
  BK('c_off', 'be7583ca46f5411d8921ac85d8c33f3f', { res: 1024, tris: 1900, tris1: 0, xf: { box: [7.4, 10.6, 7.3] } }),       // office block
  BK('c_clin', '06ef9c5578aa4fd4814986b31d2165f1', { res: 1024, tris: 2100, tris1: 0, xf: { box: [9.2, 4.7, 6.0] } }),       // school / clinic
  BK('c_work', 'f220479855da4aa0a5bbfda99e5a86e4', { res: 1024, tris: 900, tris1: 0, xf: { box: [7.0, 3.4, 5.4] } }),        // workshop, brick and sheet doors
  BK('c_long', '6262f1ce17c64b2f9207ba24147b52fd', { drop: c => c.bb[1] > 11.2 && c.bb[4] > 12 && Math.abs(c.bb[0] + c.bb[3]) > 1, res: 1024, tris: 2800, tris1: 0, xf: { rotY: -58.5, box: [9.4, 12.6, 5.4] } }),      // long apartment block, five entrances
  BK('c_tower', '1a6c022545fd43d7a1237263a28b6a4a', { res: 1024, tris: 3500, tris1: 0, xf: { rotY: -77, box: [7.6, 14.8, 8.8] } }),     // tall block, balconies all round
  BK('c_mall', 'de1261d7bd444f4593b61027748e28b4', { res: 1024, tris: 1200, tris1: 0, xf: { rotY: 84.5, box: [11.2, 5.4, 5.8] } }),      // shopping centre, two floors of shop fronts
  BK('car_a', '20f9af9b8a404d5cb022ac6fe87f21f5', { cls: 'small', res: 128, tris: 860, tris1: 260, xf: { fit: { z: 2.9 } } }),             // parked cars, nose to +z
  BK('car_b', '20f9af9b8a404d5cb022ac6fe87f21f5', { cls: 'small', res: 128, tris: 860, tris1: 260, xf: { rotY: 36, fit: { z: 2.5 } } }),
  BK('car_c', '20f9af9b8a404d5cb022ac6fe87f21f5', { cls: 'small', res: 128, tris: 860, tris1: 260, xf: { rotY: -36, fit: { z: 2.6 } } }),
  BK('hedge', '349957e5bafe43138399981aee224f42', { cls: 'small', res: 256, tris: 90, tris1: 30, xf: { box: [2.0, 0.8, 0.5] } }),
  BK('bush_a', '349957e5bafe43138399981aee224f42', { cls: 'small', res: 128, tris: 140, tris1: 50, xf: { fit: { y: 1.3 } } }),
  BK('bush_c', '349957e5bafe43138399981aee224f42', { cls: 'small', res: 128, tris: 140, tris1: 50, xf: { fit: { y: 1.1 } } }),
  // roof heater: flat-colour source, its bolts dropped
  { id: 'heater', src: R('7cef30aeac9c49e6867f4fad18488026'), credit: '7cef30aeac9c49e6867f4fad18488026', not: '^Bolt|Cylinder\\.005|Torus|let/', tris: 620, tris1: 200, ds: false, simp: { err: 0.02 }, simp1: { err: 0.08, flags: ['Prune'] }, xf: { fit: { x: 1.25 } },
    mats: { Steel_Body: { surf: 0, color: 0xbfbbb0 }, Blue: { surf: 1, color: 0x8c8f8c }, Blk_rubber: { surf: 4, color: 0x222324 }, Steel_pipe: { surf: 1, color: 0x8f9290 }, Glass_Tube: { surf: 0, color: 0x10151f }, material: X } },
  { id: 'dish_r', src: R('f01a91e9773e4622b25c4d27903e85c6'), credit: 'f01a91e9773e4622b25c4d27903e85c6', cls: 'small', res: 128, tris: 420, tris1: 140, xf: { fit: { y: 1.15 } }, grade: { lum: 0.3 } },
  { id: 'ac', src: R('940781484cb64c6db6c615473bee996a'), credit: '940781484cb64c6db6c615473bee996a', cls: 'small', res: 128, tris: 260, tris1: 60, xf: { fit: { y: 0.75 } }, grade: { lum: 0.25, sat: 0.7 } },
  BK('gwall', '53b1128497e34d4b9766dcde10df230b', { cls: 'small', res: 256, tris: 100, tris1: 24, xf: { box: [0.34, 0.8, 2.0] }, grade: { lum: 0.3 } }),   // garden wall, 2 long on z
  BK('gpost', '53b1128497e34d4b9766dcde10df230b', { cls: 'small', res: 128, tris: 70, tris1: 24, xf: { box: [0.4, 1.0, 0.4] }, grade: { lum: 0.3 } }),
  BK('dump', '337b3a4424b745699cda776545070e04', { cls: 'small', res: 256, tris: 430, tris1: 120, xf: { fit: { z: 1.6 } } }),
);
// far levels of the city bodies (buildCity(key, true)): own light shells, same box as the near part
for (const id of ['h_cy', 'h_lui', 'h_mac', 'h_vil', 'c_stone', 'c_blk', 'c_bal', 'c_bal2', 'c_gr', 'c_off', 'c_clin', 'c_work', 'c_long', 'c_tower', 'c_mall']) {
  const p = PARTS.find(q => q.id === id); PARTS.push(BK(id + '_f', p.credit, { cls: 'big', res: 512, tris: 1000, tris1: 0, xf: p.xf, drop: id === 'c_long' ? p.drop : undefined }));
}
