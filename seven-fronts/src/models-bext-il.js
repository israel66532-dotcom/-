// Seven Fronts — base buildings composed from library parts (see models-bext.js). Layouts are our own; every part is
// credited in public/CREDITS.txt. Each entry keeps the footprint, node names, pivots, muzzle and height of the procedural model.
import { G, M, C, mix, sh, rng } from './models-core.js';
import { T, bpal, slab, stripe, dashes, flag, lampPost, rail, acUnit, dish, pipeRun, vent, flood, bollards, camoNet } from './models-bkit.js';
import { BX } from './models-bext.js';
import { mast } from './models-bext-il2.js';
import './models-bext-hq.js';
import './models-bext-base.js';

const BAKE = { dust: { a: 0.22, h: 0.7 } };

// supply depot in the open: container, tarpaulin stacks, pallets and drums on packed ground
BX.pile = p => { const g = new G(), DRY = { tint: [0.9, 0.84, 0.7] };
  g.part('container', [-0.9, 0, -1.35], [0, 0.05, 0], [0.6, 0.95, 0.8], { tint: [0.62, 0.7, 0.62] }); g.part('container', [-0.7, 1.9, -1.35], [0, -0.04, 0], [0.3, 0.38, 0.7], { tint: [0.8, 0.6, 0.45] });
  g.part('crates', [1.55, 0, -0.9], null, [0.75, 1.0, 0.6], DRY); g.part('crates', [-1.35, 0, 1.1], [0, 1.45, 0], [0.7, 0.9, 0.5], { ...DRY, lod: 1 });
  for (const [x, z, a] of [[0.55, 1.5, 0.1], [1.75, 1.35, -0.2]]) { g.part('pallet', [x, 0, z], [0, a, 0], 0.95); g.part('barrels', [x, 0.16, z], [0, a + 0.6, 0], 0.85); }
  g.part('tyres', [2.1, 0, 0.45], null, 0.75); g.part('hesco', [-2.1, 0, -0.1], null, [0.55, 0.6, 0.55]);
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 2.7, bake: { dust: { a: 0.3, h: 0.7 } } }; };

// building site: truss frame over the prepared slab, stores beside it; view.js stretches it to the footprint while something is built
BX.site = p => { const B = bpal(p), g = new G(), R = rng(77);
  slab(g, 10, 10, { top: B.slab, panel: 2.5, stain: 0.4 });
  g.part('scaf', [0, T, 0]);
  for (let i = 0; i < 3; i++) g.part('pallet', [-3.6, T + i * 0.16, 3.7], [0, 0.1 + (R() - 0.5) * 0.12, 0], 0.95); g.part('crates', [3.4, T, 3.6], [0, Math.PI / 2, 0], 0.5); g.part('cbar_s', [-1.2, T, 4.5]); 
  return { nodes: [['hull', [0, 0, 0], g]], muzzle: [0, 1, 0], height: 5, bake: BAKE }; };
