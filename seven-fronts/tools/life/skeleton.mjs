// human skeleton (JoseGP3D, CC BY 4.0) -> assets/models/skeleton.bin   lying on its back as a man falls backwards: feet at the origin, head to -Z, face up
import { loadSoup, bounds, applyM, scaleM, transM, mul, orient } from '../tools/kit.mjs'; import { boxPaint, sourceTextures } from '../tools/boxpaint.mjs'; import { finish } from '../tools/pipe.mjs';
const s = await loadSoup('raw/skeleton/skeleton.glb'), T = await sourceTextures(s, 1024), D = Math.PI / 180;
// the T pose is given up: arms at the side, one a little further out, legs slightly apart
const bend = (test, px, py, a) => { const c = Math.cos(a), n = Math.sin(a), seen = new Set(); for (const v of s.idx) { if (seen.has(v)) continue; seen.add(v); const i = v * 3, x = s.pos[i], y = s.pos[i + 1]; if (!test(x, y)) continue; const dx = x - px, dy = y - py; s.pos[i] = px + dx * c - dy * n; s.pos[i + 1] = py + dx * n + dy * c; const p = s.nrm[i], q = s.nrm[i + 1]; s.nrm[i] = p * c - q * n; s.nrm[i + 1] = p * n + q * c; } };
const SX = +(process.env.SX || .2), SY = +(process.env.SY || 1.6);
bend((x, y) => x > SX && y > 1.3, SX, SY, -62 * D); bend((x, y) => x < -SX && y > 1.3, -SX, SY, 48 * D);
bend((x, y) => x > .01 && y < .98, .1, .98, 7 * D); bend((x, y) => x < -.01 && y < .98, -.1, .98, -10 * D);
orient(s, [['x', -90]]); let b = bounds(s.pos, s.idx); applyM(s, mul(scaleM(1.38), transM(0, -b.min[1], 0))); b = bounds(s.pos, s.idx); console.log(b.min, b.size);
const P = boxPaint([{ name: 'bones', pos: [0, 0, 0], soup: s }], { size: 512, rebake: { tex: T, ss: 3 }, lowY: [-1, 0], dust: [150, 138, 116], cls: () => 'bone', classes: { bone: { noise: 0, dustTop: 0, dustLow: 0.1 } } });
await finish({ key: 'skeleton', ds: 1, noCull: true, lods: [3600, 1300, 420], tex: { a: P.a, o: P.o }, texSize: 512, fixLod: (ni, li, m) => P.reproject(ni, m), nodes: [{ name: 'bones', pos: [0, 0, 0], noCull: true, soup: P.nodes[0].soup }],
  header: { kind: 'prop', credit: { title: 'Human skeleton asset', author: 'JoseGP3D', url: 'https://sketchfab.com/3d-models/human-skeleton-asset-9bf40875ede942a9b990099b3489f683', license: 'CC BY 4.0', note: 'laid down, simplified, picture re-baked' } } });
