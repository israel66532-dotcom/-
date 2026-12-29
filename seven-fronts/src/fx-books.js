// Simulated fire, explosion and smoke sequences (CC0, see public/CREDITS.txt [Effects]) packed for the effects in fx.js.
// Each book is a run of frames; frame = layer of one texture array. Pictures are grey sheets stacked top to bottom:
//   <name>_a  heat (temperature / 1.6 on the fire table of fx-view.js), shade (light on the smoke / 1.1), density
//   <name>_b  half size: normal x, normal y (image axes), motion to the next frame x, y (0.5 = none, +-flow in frame widths)
// trail.webp: a tileable strip of torn smoke for the ribbons: density, shade (dense rope), density, shade (old wisps).
import * as THREE from 'three';
import * as AS from './assets-state.js';
import ex0a from '../assets/fx/ex0_a.webp';
import ex0b from '../assets/fx/ex0_b.webp';
import ex1a from '../assets/fx/ex1_a.webp';
import ex1b from '../assets/fx/ex1_b.webp';
import ex2a from '../assets/fx/ex2_a.webp';
import ex2b from '../assets/fx/ex2_b.webp';
import fl0a from '../assets/fx/fl0_a.webp';
import fl0b from '../assets/fx/fl0_b.webp';
import fl1a from '../assets/fx/fl1_a.webp';
import fl1b from '../assets/fx/fl1_b.webp';
import sm0a from '../assets/fx/sm0_a.webp';
import sm0b from '../assets/fx/sm0_b.webp';
import sm1a from '../assets/fx/sm1_a.webp';
import sm1b from '../assets/fx/sm1_b.webp';
import cl0a from '../assets/fx/cl0_a.webp';
import cl0b from '../assets/fx/cl0_b.webp';
import mz0a from '../assets/fx/mz0_a.webp';
import mz0b from '../assets/fx/mz0_b.webp';
import dt0a from '../assets/fx/dt0_a.webp';
import dt0b from '../assets/fx/dt0_b.webp';
import sc0a from '../assets/fx/sc0_a.webp';
import sc0b from '../assets/fx/sc0_b.webp';
import trailStrip from '../assets/fx/trail.webp';

const CELL = 256;
const FILES = [
  { name: 'ex0', a: ex0a, b: ex0b, n: 28, cols: 8, rows: 4, flow: 0.01453, aspect: 1 },
  { name: 'ex1', a: ex1a, b: ex1b, n: 28, cols: 8, rows: 4, flow: 0.01858, aspect: 1 },
  { name: 'ex2', a: ex2a, b: ex2b, n: 28, cols: 8, rows: 4, flow: 0.01491, aspect: 1 },
  { name: 'fl0', a: fl0a, b: fl0b, n: 32, cols: 8, rows: 4, flow: 0.08622, aspect: 2 },
  { name: 'fl1', a: fl1a, b: fl1b, n: 32, cols: 8, rows: 4, flow: 0.09591, aspect: 2 },
  { name: 'sm0', a: sm0a, b: sm0b, n: 32, cols: 8, rows: 4, flow: 0.05267, aspect: 1 },
  { name: 'sm1', a: sm1a, b: sm1b, n: 32, cols: 8, rows: 4, flow: 0.0493, aspect: 1 },
  { name: 'cl0', a: cl0a, b: cl0b, n: 24, cols: 8, rows: 3, flow: 0.02702, aspect: 1 },
  { name: 'mz0', a: mz0a, b: mz0b, n: 5, cols: 5, rows: 1, flow: 0, aspect: 1 },
  { name: 'dt0', a: dt0a, b: dt0b, n: 3, cols: 3, rows: 1, flow: 0, aspect: 1 },
  { name: 'sc0', a: sc0a, b: sc0b, n: 3, cols: 3, rows: 1, flow: 0, aspect: 1 },
];
// order of the books in the texture array; particle type of a book = P_BOOK + index
export const BOOK = {}; FILES.forEach((f, i) => { BOOK[f.name] = i; });
export const BOOK_COUNT = FILES.length;

// cell size in the array, and whether every second frame is skipped (GPU memory of everything here, with mips:
// low ~14 MB, med ~42 MB, high and ultra ~107 MB)
const BOOK_TIERS = { low: { cell: 128, skip: 2 }, med: { cell: 160, skip: 1 }, high: { cell: 256, skip: 1 }, ultra: { cell: 256, skip: 1 } };

let canvas = null;
async function grey(src, w, h) {
  let blob;
  if (typeof src === 'string') {
    const s = atob(src.slice(src.indexOf(',') + 1)), u = new Uint8Array(s.length);
    for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    blob = new Blob([u], { type: 'image/webp' });
  } else blob = new Blob([src], { type: 'image/webp' });
  const opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  if (w) { opt.resizeWidth = w; opt.resizeHeight = h; opt.resizeQuality = 'high'; }
  const bmp = await createImageBitmap(blob, opt), cw = bmp.width, ch = bmp.height;
  if (!canvas) canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0); bmp.close();
  return g.getImageData(0, 0, cw, ch).data;
}
// copies one frame of one panel of a sheet into channel c of an array layer
function blit(px, sheetW, x0, y0, S, out, o, c) {
  for (let y = 0; y < S; y++) for (let x = 0, s = ((y0 + y) * sheetW + x0) * 4, d = o + y * S * 4 + c; x < S; x++, s += 4, d += 4) out[d] = px[s];
}
function arrayTex(data, S, n, aniso) {
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

export async function loadBooks(renderer, quality) {
  const T = BOOK_TIERS[quality] || BOOK_TIERS.high, S = T.cell, H = S >> 1, table = [];
  let layers = 0;
  for (const f of FILES) { const skip = f.n > 8 ? T.skip : 1, n = Math.ceil(f.n / skip); table.push({ first: layers, n, skip, flow: f.flow * skip, aspect: f.aspect }); layers += n; }
  const A = new Uint8Array(S * S * 4 * layers), B = new Uint8Array(H * H * 4 * layers);
  // one sheet at a time: the scratch canvas is shared and the peak memory stays low
  for (let k = 0; k < FILES.length; k++) {
    const f = FILES[k], t = table[k], full = S === CELL;
    const a = await grey(f.a, full ? 0 : f.cols * S, f.rows * S * 3), aw = f.cols * S;
    for (let i = 0; i < t.n; i++) { const j = i * t.skip, x = (j % f.cols) * S, y = ((j / f.cols) | 0) * S, o = (t.first + i) * S * S * 4; for (let c = 0; c < 3; c++) blit(a, aw, x, y + c * f.rows * S, S, A, o, c); }
    const b = await grey(f.b, full ? 0 : f.cols * H, f.rows * H * 4), bw = f.cols * H;
    for (let i = 0; i < t.n; i++) { const j = i * t.skip, x = (j % f.cols) * H, y = ((j / f.cols) | 0) * H, o = (t.first + i) * H * H * 4; for (let c = 0; c < 4; c++) blit(b, bw, x, y + c * f.rows * H, H, B, o, c); }
  }
  const low = quality === 'low', W = low ? 512 : 1024, h = low ? 64 : 128, p = await grey(trailStrip, W, h * 4), tr = new Uint8Array(W * h * 4);
  for (let c = 0; c < 4; c++) for (let i = 0, s = c * h * W * 4; i < W * h; i++) tr[i * 4 + c] = p[s + i * 4];
  canvas = null;
  const texA = arrayTex(A, S, layers, 2), texB = arrayTex(B, H, layers, 1);
  const strip = new THREE.DataTexture(tr, W, h, THREE.RGBAFormat);
  strip.colorSpace = THREE.NoColorSpace; strip.wrapS = THREE.RepeatWrapping; strip.wrapT = THREE.ClampToEdgeWrapping;
  strip.magFilter = THREE.LinearFilter; strip.minFilter = THREE.LinearMipmapLinearFilter; strip.generateMipmaps = true; strip.anisotropy = low ? 2 : 4; strip.needsUpdate = true;
  // upload now, so that the first explosion does not stall, and let go of the CPU copies
  for (const t of [texA, texB]) { renderer.initTexture(t); t.image.data = null; t.source.dataReady = false; }
  renderer.initTexture(strip);
  return { texA, texB, strip, table, layers, cell: S, dispose() { texA.dispose(); texB.dispose(); strip.dispose(); } };
}
AS.registerAssetLoader('fx', (renderer, quality) => loadBooks(renderer, quality));
// the loaded books, or null (then the effects fall back to their procedural puffs)
export function getBooks() { const a = AS.getAssets(); return a && a.fx && a.fx.texA ? a.fx : null; }
