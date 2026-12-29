// Prints the bounds / pivots / muzzle of every procedural unit model: the targets for the external replacements.
import * as THREE from '/home/user/-/seven-fronts/node_modules/three/build/three.module.js';
const { buildModel, MODEL_KEYS } = await import('/home/user/-/seven-fronts/src/models.js');
const { UNITS, PALS } = await import('/home/user/-/seven-fronts/src/data.js');
const keys = process.argv.length > 2 ? process.argv.slice(2) : [...Object.keys(UNITS), 'c130', 'b2', 'tomahawk', 'missile', 'rocket', 'interceptor', 'ballistic', 'bomb', 'shahed', 'fpv', 'irondome', 'esam'];
const out = {};
for (const k of keys) {
  let m; try { m = buildModel(k, PALS.il); } catch (e) { console.log(k, 'ERR', e.message); continue; }
  const o = { nodes: {}, muzzle: m.muzzle, height: +m.height.toFixed(2), walk: m.walk ? m.walk.length : 0 };
  const all = new THREE.Box3();
  for (const n of m.nodes) { n.geo.computeBoundingBox(); const b = n.geo.boundingBox.clone(); const tr = n.geo.attributes.position.count / 3; o.nodes[n.name] = { pos: n.pos.map(v => +v.toFixed(2)), min: b.min.toArray().map(v => +v.toFixed(2)), max: b.max.toArray().map(v => +v.toFixed(2)), tris: tr }; b.translate(new THREE.Vector3(...n.pos)); all.union(b); }
  o.size = all.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2)); o.min = all.min.toArray().map(v => +v.toFixed(2)); o.max = all.max.toArray().map(v => +v.toFixed(2));
  out[k] = o;
  console.log(k.padEnd(11), 'size', o.size.join(' x ').padEnd(20), 'y', o.min[1], '..', o.max[1], 'z', o.min[2], '..', o.max[2], '| h', o.height, '| muzzle', (m.muzzle || []).map(v => +v.toFixed(2)).join(','), '|', Object.entries(o.nodes).map(([n, v]) => `${n}@${v.pos.join(',')}(${v.tris})`).join(' '), UNITS[k] ? '| r ' + UNITS[k].r + ' ' + UNITS[k].kind : '');
}
import('node:fs').then(fs => fs.writeFileSync(new URL('../procdims.json', import.meta.url), JSON.stringify(out, null, 1)));
