// Scenery parts (tools/build.mjs). Units = game units (infantry 1.7 tall). src absolute; credit = folder of provenance.json
const A = '/tmp/claude-0/s/259554362446/scratchpad/audit/assets/', B = '/tmp/claude-0/s/259554362446/scratchpad/bext/raw/';
const a = k => ({ src: A + k + '/model.glb', credit: k }), g = (k) => ({ src: A + k + '/' + k.split('/')[1] + '.gltf', credit: k }), b = u => ({ src: B + u + '/model.glb', credit: 'bext/' + u });
const bk = (id, k) => ({ src: '/tmp/claude-0/s/259554362446/scratchpad/props/baked/' + id + '.glb', credit: k });
const X = { drop: true };
export const PARTS = [
  // ---- wrecks of cars
  { id: 'wr_a', ...a('carwreck/701066df'), only: 'default001', cls: 'small', res: 512, tris: 1500, tris1: 520, tris2: 150, xf: { fit: { z: 2.7 } }, grade: { lum: 0.10, sat: 0.7, tint: [1.12, 0.98, 0.84] } },
  { id: 'wr_b', ...a('carwreck/701066df'), only: 'default002', cls: 'small', res: 512, tris: 1400, tris1: 500, tris2: 150, xf: { fit: { z: 2.65 } }, grade: { lum: 0.11, sat: 0.7, tint: [1.1, 0.98, 0.86] } },
  { id: 'wr_c', ...a('carwreck/66ef51a8'), cls: 'small', res: 512, tris: 2000, tris1: 600, tris2: 160, xf: { fit: { z: 2.9 } }, grade: { lum: 0.075, sat: 0.8 } },
  // ---- ruined houses: burnt-out shell; broken wall pieces
  { id: 'bw_l', ...a('rubble/284ab0ce'), only: 'wall_001', cls: 'small', res: 512, tris: 700, tris1: 260, tris2: 60, xf: { fit: { y: 2.1 } }, grade: { lum: 0.3, sat: 0.35, tint: [1.08, 1, 0.86] } },
  { id: 'bw_c', ...a('rubble/284ab0ce'), only: 'cornor_001', cls: 'small', res: 512, tris: 1100, tris1: 420, tris2: 100, xf: { fit: { y: 2.1 } }, grade: { lum: 0.3, sat: 0.35, tint: [1.08, 1, 0.86] } },
  { id: 'bw_p', ...a('rubble/284ab0ce'), only: 'pillar_002.002', cls: 'small', res: 256, tris: 360, tris1: 140, tris2: 40, xf: { fit: { y: 1.5 } }, grade: { lum: 0.28, sat: 0.35, tint: [1.08, 1, 0.86] } },
  // ---- rubble
  { id: 'rb_a', ...bk('rba', 'rubble/5986d148'), ds: false, cls: 'small', res: 512, tris: 1300, tris1: 420, tris2: 110, xf: { fit: { x: 3.0 }, sink: 0.22 }, grade: { lum: 0.15, sat: 0.5, tint: [1.08, 1, 0.86] } },
  { id: 'rb_b', ...bk('rbb', 'rubble/87687f31'), ds: false, cls: 'small', res: 512, tris: 1300, tris1: 420, tris2: 110, xf: { fit: { x: 2.8 }, sink: 0.1 }, grade: { lum: 0.14, sat: 0.6, tint: [1.05, 1, 0.9] }, crop: [-1.2, -1, -1.05, 1.2, 9, 1.05] },
  // ---- fences (4 u along x)
  { id: 'fe_p', ...a('fence/777e50cd'), only: 'Fence_Straight/', cls: 'big', res: 512, tris: 220, tris1: 100, tris2: 40, xf: { box: [4, 1.15, 0.07] }, mats: { Fence_Barbwire_shader: { keep: true, ds: true, alpha: 'MASK', grade: { lum: 0.42, lum_max_gain: 400 } } } },
  { id: 'coil', ...a('bfence/b51abfa0'), cls: 'small', res: 128, tris: 900, tris1: 330, drop: c => c.tris >= 30, simp: { strict: true, err: 0.2 }, simp1: { strict: true, err: 0.5 }, xf: { rotY: 90, box: [2.0, 0.42, 0.42] }, grade: { lum: 0.3, sat: 0.3 } },
  // ---- walls
  { id: 'fw_a', ...bk('fw1', 'wall/1d625891'), ds: false, cls: 'small', res: 512, tris: 900, tris1: 300, tris2: 70, xf: { box: [4.1, 0.9, 1.25], sink: 0.3 }, grade: { lum: 0.27, sat: 0.5, tint: [1.06, 1, 0.88] } },
  { id: 'fw_b', ...bk('fw2', 'wall/1d625891'), ds: false, cls: 'small', res: 512, tris: 900, tris1: 300, tris2: 70, xf: { box: [4.1, 0.9, 1.25], sink: 0.3 }, grade: { lum: 0.27, sat: 0.5, tint: [1.06, 1, 0.88] } },
  // ---- boats
  { id: 'bo_row', ...a('boat/a9ce4ca0'), cls: 'small', res: 512, tris: 1500, tris1: 480, tris2: 110, xf: { fit: { z: 3.0 }, sink: 0.14 }, grade: { lum: 0.25, sat: 1.15, tint: [1.08, 1.06, 0.55] } },
  { id: 'bo_f', ...a('boat/649c006b'), cls: 'big', res: 512, tris: 3200, tris1: 1000, tris2: 260, xf: { rotY: -90, fit: { z: 4.6 }, sink: 0.35 } },
  // ---- ruined houses: collapsed concrete house, three-storey stone house with shell holes
  { id: 'ru_des', ...a('ruinset/5be5fac5'), only: 'b_des_ruin_9/Object_24', crop: [-99, -9, -99, 5.2, 99, 99], cls: 'big', res: 1024, tris: 2800, tris1: 1100, tris2: 360, xf: { scale: 1 }, fitAfter: { x: 4.3 }, grade: { sat: 0.8, lum: 0.17, tint: [1.12, 1.0, 0.84] } },
  { id: 'ru_h3', ...a('ruin/4e5b3acd'), cls: 'big', res: 512, tris: 560, tris1: 300, tris2: 120, xf: { fit: { y: 4.7 } }, mats: { Material: { grade: { lum: 0.3, sat: 0.45, tint: [1.12, 1, 0.84] } }, 'Material.001': { grade: { lum: 0.27, sat: 0.4, tint: [1.08, 1, 0.88] } }, Windows: { drop: true }, Marcos: { surf: 0, color: 0x2a2826 } } },
  // ---- street furniture
  { id: 'lamp', ...a('lamp/21964142'), tris: 420, tris1: 130, tris2: 40, xf: { rotY: 90, fit: { y: 2.75 } }, mats: { lambert1: { surf: 0, color: 0x8d9396 }, lambert2: { surf: 3, color: 0xd9d6cc } } },
  { id: 'stop', ...a('street/367bdb5c'), not: 'Ads_0', cls: 'small', res: 512, tris: 1500, tris1: 520, tris2: 130, xf: { rotY: -90, box: [4.4, 2.15, 1.75] }, grade: { sat: 0.55 }, mats: { Roof: { grade: { sat: 0.25, lum: 0.2 } } } },
  { id: 'bench', ...b('01a5b64427984632bb44242da3813bb1'), cls: 'small', res: 128, tris: 700, tris1: 220, tris2: 50, xf: { fit: { x: 1.5 } } },
  { id: 'bin', ...b('9121cd7f2023446eb48c399bfb772f1b'), cls: 'small', res: 128, tris: 420, tris1: 150, tris2: 30, xf: { fit: { y: 0.95 } }, mats: { Material: { surf: 4, color: 0x222222 }, 'Material.003': { surf: 1, color: 0x777777 } } },
  { id: 'cone', ...a('street/23c4dfca'), only: 'Object_2/Object_13(#|$)', cls: 'small', res: 64, tris: 200, tris1: 60, tris2: 20, xf: { fit: { y: 0.55 } } },
  { id: 'board', ...a('street/23c4dfca'), only: 'Object_2/Object_19(#|$)', cls: 'small', res: 128, tris: 320, tris1: 120, tris2: 30, xf: { fit: { y: 0.95 } } },
  { id: 'ubox1', ...g('street/utility_box_01'), cls: 'small', res: 128, tris: 260, tris1: 80, tris2: 12, xf: { fit: { y: 1.15 } } },
  { id: 'ubox2', ...g('street/utility_box_02'), cls: 'small', res: 128, tris: 260, tris1: 80, tris2: 12, xf: { fit: { y: 1.1 } } },
  { id: 'umb_b', ...a('umbrella/258d0f6f'), only: 'Cylinder/', cls: 'small', res: 256, tris: 300, tris1: 110, tris2: 36, xf: { fit: { y: 1.4 } } },
  { id: 'umb_r', ...a('umbrella/258d0f6f'), only: 'Cylinder.001/', cls: 'small', res: 256, tris: 300, tris1: 110, tris2: 36, xf: { fit: { y: 1.4 } } },
  { id: 'rail', ...a('rail/76e85683'), cls: 'small', res: 128, tris: 420, tris1: 140, tris2: 40, xf: { rotY: 90, box: [4, 0.62, 0.16] }, grade: { lum: 0.3 } },
  { id: 'pole', ...a('pole/9dd9b47a'), only: '(POST_1|CONCRETE_1|INSULATOR_1|METAL_1|WINDING_1)_LOW_POLY[^/]*/.*mat_1_0', cls: 'small', res: 256, tris: 420, tris1: 150, tris2: 40, xf: { fit: { y: 3.5 } } },
  { id: 'goal', ...a('goal/e9ecf5e1'), only: 'post_low', cls: 'small', res: 64, tris: 420, tris1: 160, tris2: 40, xf: { box: [1.3, 0.5, 0.42] } },
  { id: 'gtow', ...b('33bbf3553e464270867f70bede244982'), cls: 'small', res: 512, tris: 2100, tris1: 800, tris2: 240, xf: { fit: { y: 4.6 } }, grade: { lum: 0.13, sat: 0.8 } },
  { id: 'drum', ...g('barrel/barrel_03'), cls: 'small', res: 128, tris: 240, tris1: 80, tris2: 24, xf: { fit: { y: 0.62 } } },
  { id: 'sock', ...a('sock/3b99ba8b'), cls: 'small', res: 128, tris: 300, tris1: 110, tris2: 40, xf: { rotY: 90, fit: { y: 3.5 } } },
  // ---- energy and port
  { id: 'pump', ...a('pumpjack/73e9e419'), cls: 'small', res: 512, tris: 1500, tris1: 520, tris2: 140, xf: { rotY: 90, fit: { y: 2.3 } }, grade: { lum: 0.1 } },
  { id: 'pipe', ...g('pipe/modular_industrial_pipes_01'), only: 'pipe02', cls: 'small', res: 128, tris: 200, tris1: 70, tris2: 24, xf: { rotZ: 90, box: [4, 0.34, 0.34] }, grade: { lum: 0.24 } },
  { id: 'turb', ...a('turbine/28503240'), only: 'Support', cls: 'small', res: 64, tris: 128, tris1: 80, tris2: 30, xf: { scale: 0.684 } },
  { id: 'blades', ...a('turbine/28503240'), only: 'Blades', tris: 700, tris1: 260, tris2: 70, xf: { scale: 0.684 }, mats: { Windmill: { surf: 11, color: 0xe4e6e6 } } },
  { id: 'lhouse', ...a('lhouse/dab98033'), cls: 'small', res: 256, ds: false, tris: 14000, tris1: 5000, tris2: 1600, xf: { fit: { y: 8.2 } }, grade: { sat: 0.4 } },
  { id: 'vent', ...bk('vent', 'vent/d776892b'), cls: 'small', res: 256, tris: 420, tris1: 150, tris2: 40, xf: { fit: { y: 1.5 } }, grade: { sat: 0.4 } },
  { id: 'pyl', ...a('pylon/675553d3'), tris: 5200, tris1: 2400, tris2: 900, ds: false, xf: { rotY: 90, fit: { y: 10 } }, mats: { 'Iron.001': { surf: 1, color: 0x9aa1a4 } } },
  { id: 'solp', ...a('solar/83483a66'), cls: 'small', res: 512, tris: 420, tris1: 160, tris2: 40, xf: { box: [1.95, 0.8, 1.05] }, grade: { lum: 0.05, sat: 0.55 } },
  // ---- grass and reeds: crossed cards with pictures rendered from the grass scan (tools/sprite.cjs, tools/cards.py)
  { id: 'gr_a', ...bk('gr_a', 'grass/grass_medium_02'), cls: 'small', res: 512, tris: 6, mats: { plant: { keep: true, ds: true, alpha: 'MASK', grade: { lum: 0.25, sat: 1.15, tint: [1.08, 1.06, 0.55] } } } },
  { id: 'gr_b', ...bk('gr_b', 'grass/grass_medium_02'), cls: 'small', res: 512, tris: 6, mats: { plant: { keep: true, ds: true, alpha: 'MASK', grade: { lum: 0.25, sat: 1.15, tint: [1.08, 1.06, 0.55] } } } },
  { id: 'rd_a', ...bk('rd_a', 'grass/grass_medium_02'), cls: 'small', res: 512, tris: 6, mats: { plant: { keep: true, ds: true, alpha: 'MASK', grade: { lum: 0.25, sat: 1.15, tint: [1.08, 1.06, 0.55] } } } },
];
