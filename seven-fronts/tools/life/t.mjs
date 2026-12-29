import { posed } from './pose.mjs'; import { bounds } from './lib.mjs'; const R = await posed('raw/crowd/crowd.glb', [0, 0.3, 0.6]);
R.forEach((men, f) => men.forEach((m, i) => { const b = bounds(m.pos, m.idx); console.log(f, i, b.size.map(v => v.toFixed(3)).join(), 'at', b.min.map(v => v.toFixed(2)).join()); }));
