// usage: node tools/explore.mjs file.glb [minTris]  -> prints connected components (biggest first)
import { loadSoup, components, bounds } from './lib.mjs';
const s = await loadSoup(process.argv[2]); const b = bounds(s.pos, s.idx);
console.log('verts', s.pos.length / 3, 'tris', s.idx.length / 3, 'bounds', b.min.map(v => +v.toFixed(3)), b.max.map(v => +v.toFixed(3)));
const { list } = components(s); const minT = +(process.argv[3] || 200);
console.log('components', list.length, '(showing >=', minT, 'tris)');
list.map((c, i) => ({ i, ...c })).sort((a, b2) => b2.tris.length - a.tris.length).filter(c => c.tris.length >= minT).slice(0, 80).forEach(c => console.log(String(c.i).padStart(5), 'tris', String(c.tris.length).padStart(6), 'min', c.min.map(v => v.toFixed(2).padStart(6)).join(' '), 'max', c.max.map(v => v.toFixed(2).padStart(6)).join(' '), 'cen', c.cen.map(v => v.toFixed(2)).join(' '), 'area', c.area.toFixed(2), 'src', s.srcs[s.triSrc[c.tris[0]]].split('/').pop().slice(0, 30), 'mat', s.mats[s.triMat[c.tris[0]]].name));
