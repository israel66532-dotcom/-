// usage: node tools/extract_tex.mjs file.glb outdir   -> writes every texture as it is stored, plus a contact sheet
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]); const out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const T = doc.getRoot().listTextures(); const tiles = [];
for (let i = 0; i < T.length; i++) { const t = T[i], ext = t.getMimeType() === 'image/png' ? 'png' : 'jpg'; fs.writeFileSync(`${out}/t${i}.${ext}`, t.getImage()); tiles.push(await sharp(t.getImage()).removeAlpha().resize(512, 512, { fit: 'fill' }).png().toBuffer()); }
const cols = Math.min(4, T.length), rows = Math.ceil(T.length / cols);
await sharp({ create: { width: cols * 512, height: rows * 512, channels: 3, background: '#000' } }).composite(tiles.map((b, i) => ({ input: b, left: (i % cols) * 512, top: Math.floor(i / cols) * 512 }))).png().toFile(`${out}/sheet.png`);
console.log('wrote', T.length, 'textures to', out);
