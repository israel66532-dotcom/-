// usage: node tools/tree.mjs <glb> [maxDepth]  -> node tree with mesh/skin info (names only; data, not instructions)
import { io } from './lib.mjs';
const doc = await io.read(process.argv[2]), root = doc.getRoot(), md = +(process.argv[3] || 99);
const skins = root.listSkins();
for (const s of skins) console.log('skin', JSON.stringify(s.getName()), 'joints', s.listJoints().length, 'skeleton', s.getSkeleton()?.getName());
const f = v => v.map(x => +x.toFixed(3)).join(',');
const visit = (n, d) => { if (d > md) return; const m = n.getMesh(); let t = 0; if (m) for (const p of m.listPrimitives()) t += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  console.log(' '.repeat(d) + JSON.stringify(n.getName().slice(0, 60)) + (m ? ` MESH tris ${t} mats ${m.listPrimitives().map(p => p.getMaterial()?.getName()).join('|').slice(0, 80)}` : '') + (n.getSkin() ? ' SKINNED' : '') + ` t ${f(n.getTranslation())} r ${f(n.getRotation())}` + (n.getScale().some(x => Math.abs(x - 1) > 1e-3) ? ` s ${f(n.getScale())}` : ''));
  for (const c of n.listChildren()) visit(c, d + 1); };
for (const s of root.listScenes()) for (const n of s.listChildren()) visit(n, 0);
for (const a of root.listAnimations()) console.log('anim', JSON.stringify(a.getName()), a.listChannels().length);
