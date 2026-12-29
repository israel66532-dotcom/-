import fs from 'node:fs'; const b = fs.readFileSync(process.argv[2]); const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
console.log('nodes', j.nodes.length, 'skins', j.skins?.length, 'anims', j.animations?.map(a => [a.name, a.channels.length, j.accessors[a.samplers[0].input].max, j.accessors[a.samplers[0].input].count]));
j.nodes.forEach((n, i) => { if (n.mesh !== undefined) console.log(i, n.name, 'mesh', n.mesh, 'skin', n.skin, j.skins[n.skin]?.joints.length, 'root', j.nodes[j.skins[n.skin]?.joints[0]]?.name); });
const c = j.animations[0].channels.slice(0, 12).map(c => [j.nodes[c.target.node].name, c.target.path, j.accessors[j.animations[0].samplers[c.sampler].input].count, j.animations[0].samplers[c.sampler].interpolation]); console.log(c);
