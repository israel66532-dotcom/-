// node tools/info.mjs <glb> : materials, nodes with bounds
import { loadSoup } from './lib.mjs';
for (const f of process.argv.slice(2)) { const s = await loadSoup(f), by = {}, bs = {}; const add = (o, k, t) => { const b = o[k] ??= { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], x: new Set() }; b.n++; for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const v = s.pos[s.idx[t * 3 + j] * 3 + a]; if (v < b.min[a]) b.min[a] = v; if (v > b.max[a]) b.max[a] = v; } return b; };
  for (let t = 0; t < s.idx.length / 3; t++) { const m = s.mats[s.triMat[t]]?.name || s.triMat[t], n = s.srcs[s.triSrc[t]]; add(by, m, t); add(bs, n, t).x.add(m); }
  const F = b => b.min.map(v => v.toFixed(2)).join() + ' .. ' + b.max.map(v => v.toFixed(2)).join();
  console.log('###', f, s.idx.length / 3); for (const m of s.mats) if (by[m.name]) console.log(' M', m.name, 'bc', m.bc, m.base.map(v => +v.toFixed(2)).join(), by[m.name].n, F(by[m.name]));
  for (const k of Object.keys(bs).slice(0, +(process.env.N || 60))) console.log(' N', k.slice(-70), bs[k].n, F(bs[k]), [...bs[k].x].join('|').slice(0, 90)); }
