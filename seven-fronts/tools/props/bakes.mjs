// Bake jobs of the scenery parts (tools/bake.mjs): scans become light shells with one picture set
const A = '/tmp/claude-0/s/259554362446/scratchpad/audit/assets/';
const W0 = { streak: 0, damp: 0, grime: 0.15, macro: 0.04, dust: 0.1 };
export const BAKES = [
  { id: 'fw1', src: A + 'wall/1d625891/model.glb', rotY: 47, crop: [-10.4, -3, -9, 0.2, 3, 9], tris: 1100, res: 512, realHeight: 0.6, weather: W0, dropBottom: false, minComp: 0.05, mats: { '*': { sat: 0.35 } } },
  { id: 'fw2', src: A + 'wall/1d625891/model.glb', rotY: 47, crop: [-0.2, -3, -9, 10.4, 3, 9], tris: 1100, res: 512, realHeight: 0.6, weather: W0, dropBottom: false, minComp: 0.05, mats: { '*': { sat: 0.35 } } },
  { id: 'rba', src: A + 'rubble/5986d148/model.glb', tris: 1300, res: 512, realHeight: 1, weather: W0, dropBottom: false },
  { id: 'rbb', src: A + 'rubble/87687f31/model.glb', tris: 1300, res: 512, realHeight: 0.5, weather: W0, dropBottom: false },
];
BAKES.push(
  { id: 'vent', src: A + 'vent/d776892b/model.glb', crop: [-14, -1.5, -15, 17, 28, 18], tris: 420, res: 256, realHeight: 1.4, weather: W0, dropBottom: false, minComp: 0.2 },
);
