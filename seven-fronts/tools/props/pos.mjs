// node pos.mjs <mission> [name...]   counts and sample positions of the scenery props of a mission (current sources)
import { createRequire } from 'node:module'; const R='/home/user/-/seven-fronts', es=createRequire(R+'/package.json')('esbuild'); import fs from 'node:fs';
const out='/tmp/claude-0/s/259554362446/scratchpad/props/work/terrain.mjs';
await es.build({stdin:{contents:`export { generateTerrain } from './src/world-terrain.js'; export { envFor } from './src/world-env.js'; export { MISSIONS } from './src/data.js';`,resolveDir:R,loader:'js'},bundle:true,format:'esm',platform:'node',outfile:out,logLevel:'error',loader:{'.webp':'dataurl','.bin':'binary','.jpg':'dataurl','.png':'dataurl'}});
const M=await import(out); const [id,...names]=process.argv.slice(2);
for(const i of id.split(',')){const m=M.MISSIONS.find(q=>q.id===i),T=M.generateTerrain(m,M.envFor(m).sunDir),c={};for(const n in T.props)c[n]=T.props[n].length/13;console.log(i,JSON.stringify(c));
for(const n of names){const a=T.props[n]||[],o=[];for(let k=0;k<a.length&&o.length<14;k+=13*Math.max(1,Math.floor(a.length/13/14)))o.push(a[k].toFixed(0)+','+a[k+2].toFixed(0));console.log('  ',n,o.join(' '));}}
