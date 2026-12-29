// Part specifications of the civil economy sites (same format as parts.mjs). Library sources only; credits through the uid.
const R = u => `raw/${u}/model.glb`, K = (id, credit, o) => Object.assign({ id, ds: false, src: `baked/${id}.glb`, credit, cls: 'big', res: 512 }, o);
const IND = 'e0b0d0342be24e6c923319991a2a4d3d', RIG = '9bbb61d0e1434d9f8dba7a0ecf28a2fe', SILO = 'a7814afddf2b4736a65e551a4e8ff1ed', GREEN = '110c19a88e45480e80029d6689fbef32', CONV = '0819b51c59c3407cb98f0e2c75029e30';
export const PARTS_ECON = [
  K('e_pplant', IND, { res: 1024, tris: 3000, tris1: 1100, tris2: 400, xf: { fit: { z: 13.2 } } }),        // power station with four stacks
  K('e_factory', IND, { tris: 1500, tris1: 600, tris2: 220, xf: { fit: { z: 9.4 } } }),                     // plant hall with a raised roof
  K('e_hall', IND, { tris: 700, tris1: 320, xf: { fit: { z: 6.6 } } }),                                     // steel warehouse
  K('e_terminal', 'b9771e5fed0e4b08abd96fd9aae7d379', { tris: 1600, tris1: 600, xf: { fit: { z: 11 } } }),   // glass building on a canopy
  K('e_ctower', '84f215391662453680e646649d42b264', { res: 512, tris: 1400, tris1: 500, xf: { fit: { y: 9 } } }),
  K('e_office', '2dd3bdd5e0724eb1b1025a922fa754cf', { tris: 1500, tris1: 520, tris2: 200, xf: { fit: { x: 4.6 } } }),
  K('e_tank', 'bd3ac97071104b64bc388a155b64f79e', { tris: 2600, tris1: 900, xf: { fit: { z: 6.6 } } }),
  K('e_basin', '9d6775bf625f46c1bfe000319392b8f0', { tris: 2600, tris1: 900, xf: { fit: { z: 10 } } }),
  { id: 'e_plane', src: R('c078f9af15884a6b820c7e778831b110'), credit: 'c078f9af15884a6b820c7e778831b110', tris: 4200, tris1: 1300, tris2: 450, xf: { fit: { z: 9.6 } }, simp: { err: 0.02, flags: ['Prune'] }, simp1: { err: 0.08, flags: ['Prune'] },
    mats: { '*': { surf: 1, color: 0x55585b }, material_0: { surf: 0, color: 0xdcdcd8 }, 'Material.001': { surf: 3, color: 0x15191d }, 'Material.030': { surf: 3, color: 0x15191d }, 'Material.015': { surf: 0, color: 0xdcdcd8 }, 'Material.036': { surf: 0, color: 0xdcdcd8 }, 'Material.010': { surf: 0, color: 0xdcdcd8 }, 'Material.049': { surf: 0, color: 0xcfcfcb } } },
  K('e_stall', 'fa330c8f231d42ef933e420eb08fe8c8', { res: 512, tris: 520, tris1: 300, xf: { fit: { x: 6.6 } } }),
  K('e_crane', '4964eaa7634e47c9bac4c2a74fa91c20', { tris: 3400, tris1: 1300, tris2: 500, xf: { fit: { y: 11 } } }),
  K('e_rig', RIG, { res: 1024, tris: 6500, tris1: 2400, tris2: 800, xf: { fit: { x: 7.6 } } }),
  K('e_wtank', 'bd3ac97071104b64bc388a155b64f79e', { res: 256, tris: 500, tris1: 200, xf: { fit: { x: 3 } } }),
  { id: 'e_lettuce', src: R('1dfd949d61ae4d378d7c65571746f693'), credit: '1dfd949d61ae4d378d7c65571746f693', cls: 'small', res: 128, tris: 80, tris1: 36, xf: { fit: { x: 0.5 } }, simp: { err: 0.3 }, simp1: { err: 0.5 } },
  { id: 'e_pepper', src: R('690b5725419e4b05938f9a00ce818e78'), credit: '690b5725419e4b05938f9a00ce818e78', cls: 'small', res: 128, tris: 260, tris1: 120, xf: { fit: { x: 0.6 } }, simp: { err: 0.1 }, simp1: { err: 0.25 } },
  { id: 'e_pear', src: R('f4c3ab39ce8b429082a6f0f598e6b2cf'), credit: 'f4c3ab39ce8b429082a6f0f598e6b2cf', cls: 'small', res: 128, tris: 260, tris1: 120, xf: { fit: { x: 0.6 } }, simp: { err: 0.1 }, simp1: { err: 0.25 } },
  { id: 'e_silo', src: R(SILO), credit: SILO, tris: 900, tris1: 320, xf: { fit: { y: 5.2 } }, mats: { 'Material.003': { surf: 0, color: 0xb9bab6 }, 'Material.001': { surf: 0, color: 0xc9c8c2 }, 'Material.002': { surf: 1, color: 0x7e8387 } } },
  { id: 'e_green', src: R(GREEN), credit: GREEN, tris: 1500, tris1: 420, xf: { fit: { z: 6 } }, mats: { GreenhouseSuperstructure__0: { surf: 0, color: 0xc9d2cf }, Material_24: { surf: 3, color: 0x9fb4b2, ds: true } } },
  { id: 'e_conv', src: R(CONV), credit: CONV, tris: 700, tris1: 260, xf: { fit: { z: 4 } }, mats: { '*': { surf: 1, color: 0x6b7074 } } },
];
