// Bake jobs of the civil economy sites (same format as bakes.mjs)
const R = u => `raw/${u}/model.glb`, X = { drop: true };
const SET = R('e0b0d0342be24e6c923319991a2a4d3d'), W = { streak: 0.2, damp: 0.25, grime: 0.3, macro: 0.08, dust: 0.15 };
export const BAKES_ECON = [
  { id: 'e_pplant', src: SET, only: 'Powerplant_1', tris: 3000, res: 1024, realHeight: 6.2, weather: W, mats: { '*': { sat: 0.75, tint: [1.12, 1.1, 1.06] } } },
  { id: 'e_factory', src: SET, only: 'FactoryPlant_1', tris: 1500, res: 1024, realHeight: 2.6, weather: W, mats: { '*': { sat: 0.7, tint: [1.25, 1.25, 1.2] } } },
  { id: 'e_hall', src: SET, only: 'Industrial_Warehouse_5', tris: 700, res: 1024, realHeight: 2.6, weather: W, mats: { '*': { sat: 0.7 } } },
  { id: 'e_terminal', src: R('b9771e5fed0e4b08abd96fd9aae7d379'), tris: 1600, res: 1024, realHeight: 4.4, weather: W, mats: { '*': { lift: 0.25, sat: 0.7 } } },
  { id: 'e_ctower', src: R('84f215391662453680e646649d42b264'), tris: 1400, res: 512, realHeight: 9, weather: W },
  { id: 'e_stall', src: R('fa330c8f231d42ef933e420eb08fe8c8'), tris: 900, res: 512, realHeight: 2.2, mats: { '*': { sat: 0.55, tint: [0.9, 0.87, 0.8] } } },
  { id: 'e_crane', src: R('4964eaa7634e47c9bac4c2a74fa91c20'), tris: 3400, res: 1024, realHeight: 13, mats: { Decor: X, '*': { sat: 0.95, tint: [1.15, 1.12, 1.05] } } },
  { id: 'e_office', src: R('2dd3bdd5e0724eb1b1025a922fa754cf'), tris: 1500, res: 1024, realHeight: 6, weather: { streak: 0.1, damp: 0.1, grime: 0.1, macro: 0.04, dust: 0.1 }, mats: { '*': { tint: [1.35, 1.4, 1.45] } } },
  { id: 'e_tank', src: R('bd3ac97071104b64bc388a155b64f79e'), crop: null, tris: 2600, res: 1024, realHeight: 4, weather: { streak: 0, damp: 0, grime: 0.1, macro: 0.04, dust: 0.1 }, mats: { '*': { sat: 0.6, lift: 0.4 } } },
  { id: 'e_wtank', src: R('bd3ac97071104b64bc388a155b64f79e'), crop: [-24, -1, -9.2, -5, 15, 9], tris: 500, res: 512, realHeight: 3, weather: { streak: 0.1, damp: 0.1, grime: 0.1, macro: 0.04, dust: 0.1 }, mats: { '*': { sat: 0.5, lift: 0.4 } } },
  { id: 'e_rig', src: R('9bbb61d0e1434d9f8dba7a0ecf28a2fe'), crop: [-200, -100, -200, 200, 73, 200], tris: 6500, res: 1024, realHeight: 10, weather: { streak: 0.2, damp: 0.1, grime: 0.2, macro: 0.06, dust: 0 }, dropBottom: false },
  { id: 'e_basin', src: R('9d6775bf625f46c1bfe000319392b8f0'), tris: 2600, res: 1024, realHeight: 2.4, weather: W },
];
