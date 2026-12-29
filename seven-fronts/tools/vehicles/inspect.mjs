// usage: node tools/inspect.mjs file.glb [depth]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { getBounds } from '@gltf-transform/functions';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const f = process.argv[2], maxD = +(process.argv[3] || 3);
const doc = await io.read(f); const root = doc.getRoot();
const tris = p => { const i = p.getIndices(), n = i ? i.getCount() : p.getAttribute('POSITION').getCount(); return p.getMode() === 4 ? n / 3 : 0; };
let T = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) T += tris(p);
console.log('==', f.split('/').pop(), '| ext', root.listExtensionsUsed().map(e => e.extensionName).join(','), '| scenes', root.listScenes().length, 'nodes', root.listNodes().length, 'meshes', root.listMeshes().length, 'mats', root.listMaterials().length, 'tex', root.listTextures().length, 'anims', root.listAnimations().length, 'skins', root.listSkins().length, 'tris', T);
for (const s of root.listScenes()) { const b = getBounds(s); console.log(' bounds min', b.min.map(v => +v.toFixed(2)), 'max', b.max.map(v => +v.toFixed(2)), 'size', b.max.map((v, i) => +(v - b.min[i]).toFixed(2))); }
for (const m of root.listMaterials()) { const t = k => { const x = m['get' + k](); return x ? root.listTextures().indexOf(x) : '-'; }; console.log(' mat', JSON.stringify(m.getName()), 'bc', m.getBaseColorFactor().map(v => +v.toFixed(2)).join(','), 'alpha', m.getAlphaMode(), 'ds', m.getDoubleSided(), 'tex bc/n/orm/occ/em', t('BaseColorTexture'), t('NormalTexture'), t('MetallicRoughnessTexture'), t('OcclusionTexture'), t('EmissiveTexture'), 'mr', m.getMetallicFactor(), m.getRoughnessFactor(), 'ext', m.listExtensions().map(e => e.extensionName).join(',')); }
root.listTextures().forEach((t, i) => { const s = t.getSize(); console.log(' tex', i, JSON.stringify(t.getName()), t.getMimeType(), s ? s.join('x') : '?', (t.getImage()?.byteLength / 1024 | 0) + 'KB'); });
for (const a of root.listAnimations()) { let mx = 0; for (const s of a.listSamplers()) { const inp = s.getInput(); mx = Math.max(mx, inp.getMax([])[0]); } console.log(' anim', JSON.stringify(a.getName()), 'channels', a.listChannels().length, 'dur', mx.toFixed(2)); }
for (const s of root.listSkins()) console.log(' skin', JSON.stringify(s.getName()), 'joints', s.listJoints().length);
const pr = (n, d) => { const m = n.getMesh(); let s = ''; if (m) { let t = 0; const mats = new Set(); for (const p of m.listPrimitives()) { t += tris(p); mats.add(p.getMaterial()?.getName()); } s = ` [mesh ${JSON.stringify(m.getName())} prims ${m.listPrimitives().length} tris ${t} mats ${[...mats].join('|')}]`; } const tr = n.getTranslation().map(v => +v.toFixed(2)), sc = n.getScale().map(v => +v.toFixed(3)), ro = n.getRotation().map(v => +v.toFixed(2)); if (d <= maxD) console.log(' ' + '  '.repeat(d) + JSON.stringify(n.getName()) + s + (tr.some(v => v) ? ' t' + tr : '') + (ro[3] !== 1 ? ' r' + ro : '') + (sc.some(v => v !== 1) ? ' s' + sc : '') + (n.getSkin() ? ' SKIN' : '') + (d === maxD && n.listChildren().length ? ' (+' + n.listChildren().length + ' children)' : '')); for (const c of n.listChildren()) pr(c, d + 1); };
for (const s of root.listScenes()) for (const n of s.listChildren()) pr(n, 0);
