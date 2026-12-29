// Loader for the scanned CC0 assets (Poly Haven, see public/CREDITS.txt).
//   await loadAssets(renderer, quality, onProgress)   once before the first createWorld (calling it again with another quality reloads)
// Everything is bundled by esbuild (dataurl / binary loaders, see build.mjs) because WebGL refuses file:// images; pictures are
// decoded with createImageBitmap from a Blob, resized for the quality tier, packed on the CPU and uploaded as texture arrays.
import * as THREE from 'three';
import { getAssets, setAssets, assetLoaders } from './assets-state.js';
import { GROUND_FILES, SURF_FILES, PLANT_FILES, ROCK_FILES, SKY_FILES } from './assets-manifest.js';
import { GROUND_META, SURF_META, PLANT_META, ROCK_META, SKY_META } from './assets-meta.js';

// Texture budgets per tier (GPU memory of everything loaded here, RGBA8 with mips):
//   low   ground 256  surf 128  plants 512   ->  ~35 MB      (integrated graphics)
//   med   ground 512  surf 256  plants 1024  -> ~120 MB
//   high  ground 1024 surf 512  plants 2048  -> ~330 MB      (mid-range card, 4 GB+)
//   ultra as high (the tiers differ in shading, shadows and post instead)
export const ASSET_TIERS = {
  low: { ground: 256, surf: 128, plant: 512, rock: 256, aniso: 2 },
  med: { ground: 512, surf: 256, plant: 1024, rock: 512, aniso: 4 },
  high: { ground: 1024, surf: 512, plant: 2048, rock: 1024, aniso: 8 },
  ultra: { ground: 1024, surf: 512, plant: 2048, rock: 1024, aniso: 16 },
};

function bytesOf(src) {
  if (src instanceof Uint8Array) return src;
  const s = String(src), b64 = atob(s.slice(s.indexOf(',') + 1)), n = b64.length, out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = b64.charCodeAt(i);
  return out;
}
async function blobOf(src, type) {
  if (typeof src === 'string' && src.startsWith('data:')) { try { const r = await fetch(src); if (r.ok) return await r.blob(); } catch (e) { /* fall through */ } }
  return new Blob([bytesOf(src)], { type });
}
let scratch = null;
// decode -> (optionally resized) RGBA bytes. Sources carry no alpha, so the 2D canvas round trip is exact.
async function pixelsOf(src, w, h) {
  const blob = await blobOf(src, 'image/webp');
  const opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  if (w && h) { opt.resizeWidth = w; opt.resizeHeight = h; opt.resizeQuality = 'high'; }
  const bmp = await createImageBitmap(blob, opt);
  const cw = bmp.width, ch = bmp.height;
  if (!scratch) scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : document.createElement('canvas');
  if (scratch.width !== cw || scratch.height !== ch) { scratch.width = cw; scratch.height = ch; }
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  ctx.globalCompositeOperation = 'copy'; ctx.drawImage(bmp, 0, 0); bmp.close();
  return { data: ctx.getImageData(0, 0, cw, ch).data, width: cw, height: ch };
}
async function bitmapOf(src, w, h, premultiply) {
  const blob = await blobOf(src, 'image/webp');
  const opt = { colorSpaceConversion: 'none', premultiplyAlpha: premultiply ? 'premultiply' : 'none' };
  if (w && h) { opt.resizeWidth = w; opt.resizeHeight = h; opt.resizeQuality = 'high'; }
  return createImageBitmap(blob, opt);
}

function arrayTexture(data, size, layers, srgb, aniso) {
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Material layers stored as three lossy RGB pictures each: a = albedo (sRGB), m = height / roughness / AO, n = grey [nx | ny].
// Packed into  A: rgb albedo (sRGB), a height      N: r roughness, g nx, b AO, a ny   (0.5 = flat)
async function loadLayers(renderer, files, meta, size, aniso, tick) {
  const n = files.length, S = Math.min(size, meta.size), px = S * S;
  const A = new Uint8Array(px * 4 * n), N = new Uint8Array(px * 4 * n);
  // sequential: the scratch canvas is shared and the peak memory stays low
  for (let i = 0; i < n; i++) {
    const [fa, fm, fn] = files[i];
    const a = (await pixelsOf(fa, S, S)).data, o = i * px * 4;
    for (let p = 0, q = o; p < px * 4; p += 4, q += 4) { A[q] = a[p]; A[q + 1] = a[p + 1]; A[q + 2] = a[p + 2]; }
    const m = (await pixelsOf(fm, S, S)).data;
    for (let p = 0, q = o; p < px * 4; p += 4, q += 4) { A[q + 3] = m[p]; N[q] = m[p + 1]; N[q + 2] = m[p + 2]; }
    const nn = (await pixelsOf(fn, S * 2, S)).data;
    for (let y = 0; y < S; y++) { const row = y * S * 2 * 4; for (let x = 0, q = o + y * S * 4; x < S; x++, q += 4) { N[q + 1] = nn[row + x * 4]; N[q + 3] = nn[row + (x + S) * 4]; } }
    tick();
  }
  const texA = arrayTexture(A, S, n, true, aniso), texN = arrayTexture(N, S, n, false, aniso);
  // upload now (so the first frame of a battle does not stall) and let go of the CPU copies
  renderer.initTexture(texA); renderer.initTexture(texN);
  texA.image.data = null; texN.image.data = null; texA.source.dataReady = false; texN.source.dataReady = false;
  return { texA, texN, size: S, layers: n, meta, dispose() { texA.dispose(); texN.dispose(); } };
}

let loading = null;
export function loadAssets(renderer, quality = 'high', onProgress) {
  const q = ASSET_TIERS[quality] ? quality : 'high';
  const cur = getAssets();
  if (cur && cur.quality === q && cur.renderer === renderer) return Promise.resolve(cur);
  if (loading && loading.q === q && loading.renderer === renderer) return loading.p;
  const p = (async () => {
    const tier = ASSET_TIERS[q];
    const old = getAssets(); if (old) { setAssets(null); old.dispose(); }
    const caps = renderer.capabilities, aniso = Math.min(tier.aniso, caps.getMaxAnisotropy ? caps.getMaxAnisotropy() : 1);
    let total = 0, done = 0;
    if (GROUND_FILES) total += GROUND_FILES.length;
    if (SURF_FILES) total += SURF_FILES.length;
    const tick = () => { done++; if (onProgress) { try { onProgress(Math.min(1, done / Math.max(1, total))); } catch (e) { /* ignore */ } } };
    const out = { quality: q, renderer, tier, ground: null, surf: null, plants: null, rocks: null, sky: null, errors: [] };
    const owned = ['ground', 'surf', 'plants', 'rocks', 'sky'];
    const part = async (name, fn) => { try { out[name] = await fn(); } catch (e) { out[name] = null; out.errors.push(name + ': ' + (e && e.message || e)); console.warn('assets: ' + name + ' failed', e); } };
    if (GROUND_FILES && GROUND_META) await part('ground', () => loadLayers(renderer, GROUND_FILES, GROUND_META, tier.ground, aniso, tick));
    if (SURF_FILES && SURF_META) await part('surf', () => loadLayers(renderer, SURF_FILES, SURF_META, tier.surf, aniso, tick));
    // loaders registered by the other asset owners (vehicle models, building parts)
    const ctx = { tier, aniso, tick: () => {}, loadLayers: (files, meta, size) => loadLayers(renderer, files, meta, size, aniso, () => {}) };
    for (const l of assetLoaders()) { if (owned.indexOf(l.name) >= 0 || l.name in { quality: 1, renderer: 1, tier: 1, errors: 1, dispose: 1 }) continue; owned.push(l.name); await part(l.name, () => l.fn(renderer, q, ctx)); }
    out.dispose = () => { for (const k of owned) { try { if (out[k] && out[k].dispose) out[k].dispose(); } catch (e) { /* keep going */ } } };
    scratch = null;
    setAssets(out);
    if (onProgress) { try { onProgress(1); } catch (e) { /* ignore */ } }
    return out;
  })();
  loading = { q, renderer, p };
  p.finally(() => { if (loading && loading.p === p) loading = null; });
  return p;
}
export { getAssets };
