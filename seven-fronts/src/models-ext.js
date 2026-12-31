// Downloaded (CC BY / CC0) vehicle, aircraft, drone and soldier models: assets/models/<key>.bin, written by the offline asset
// pipeline (normalised to +Z front, game scale, split into the nodes the view animates, three levels of detail, one picture set).
// Nothing here is required: a key without a file, or a file that fails to parse, simply keeps its procedural model.
//   extModel(key)                 -> { key, header, nodes:[{ name, pos, parent, lods:[BufferGeometry x5] }], poses, radius, height } | null
//   loadExtModels(renderer, q)    -> picture store for one quality tier (registered as asset loader 'models', see assets-state.js)
//   store.textures(key)           -> { map, normalMap, ormMap, bind(material), unbind(material) }   pictures decode on first use
import { findWheels } from './hubs.js';
import * as THREE from 'three';
import * as AS from './assets-state.js';
import { EXT_FILES } from './models-ext-files.js';
import { parseModelFile, decodeMesh, textureBytes } from './models-ext-parse.js';

const files = new Map(), models = new Map();
function fileOf(key) {
  if (files.has(key)) return files.get(key);
  let f = null;
  try { if (EXT_FILES[key]) { f = parseModelFile(EXT_FILES[key]); if (!f.header || f.header.v !== 1 || !Array.isArray(f.header.nodes) || !f.header.nodes.length) f = null; } }
  catch (e) { console.warn('models-ext: ' + key + ' unreadable, using the built-in model', e); f = null; }
  files.set(key, f); return f;
}
/** Adds model files from another list ({ key: Uint8Array }); keys that already exist are kept. Call before the first extModel(key). */
export function addExtFiles(map) { for (const k of Object.keys(map)) if (!EXT_FILES[k]) { EXT_FILES[k] = map[k]; files.delete(k); models.delete(k); } }
export function extKeys() { return Object.keys(EXT_FILES).filter(k => fileOf(k)); }
export function extHas(key) { return !!fileOf(key); }

function geometry(file, m, key) {
  const d = key ? findWheels(key, decodeMesh(file, m)) : decodeMesh(file, m), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  if (d.hub) g.setAttribute('aHub', new THREE.BufferAttribute(d.hub, 1));
  g.setIndex(new THREE.BufferAttribute(d.index, 1)); if (d.bones) { g.setAttribute('aJ', new THREE.BufferAttribute(d.bones, 4)); g.setAttribute('aW', new THREE.BufferAttribute(d.weights, 4, true)); }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(m.bmin[0], m.bmin[1], m.bmin[2]), new THREE.Vector3(m.bmin[0] + m.bsize[0], m.bmin[1] + m.bsize[1], m.bmin[2] + m.bsize[2]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
/** Geometry of one downloaded model (shared by every renderer), or null when the key has none. */
export function extModel(key) {
  if (models.has(key)) return models.get(key);
  const f = fileOf(key); let m = null;
  if (f) {
    try {
      const h = f.header, names = h.nodes.map(n => n.name);
      const nodes = h.nodes.map(n => {
        const lods = [null, null, null, null, null]; let last = null;
        for (let i = 0; i < 3; i++) { const r = n.lods && n.lods[i]; if (r) last = lods[i] = geometry(f, r, n.name === 'hull' && key); }
        { const r = n.lods && n.lods[3], q = n.lods && n.lods[2]; lods[3] = r ? (q && r.i === q.i ? lods[2] : geometry(f, r)) : lods[2]; const z = n.lods && n.lods[4]; lods[4] = z ? (r && z.i === r.i ? lods[3] : geometry(f, z)) : lods[3]; }   // the lightest two, for units that are small on screen
        // a level that was dropped offline (too small to matter) stays empty; a missing fine level falls back to the next coarser one
        for (let i = 1; i >= 0; i--) if (!lods[i] && n.lods && n.lods[i] === undefined) lods[i] = lods[i + 1];
        return { name: n.name, pos: n.pos || [0, 0, 0], parent: n.parent ? names.indexOf(n.parent) : -1, lods, spin: n.spin || null, any: !!last, mark: n.name === 'mark' };
      });
      m = { key, header: h, nodes, poses: h.poses || null, radius: h.radius || 3, height: h.height || 2, muzzle: h.muzzle || [0, 1, 2], home: h.home || null, side: h.side || 0, ds: !!h.ds, texSize: h.tex && h.tex.size || 1024 };
    } catch (e) { console.warn('models-ext: ' + key + ' failed to build, using the built-in model', e); m = null; }
  }
  models.set(key, m); return m;
}

function pixel(c, srgb) { const t = new THREE.DataTexture(new Uint8Array([c[0], c[1], c[2], c[3] ?? 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
async function bitmap(bytes, size) {
  const blob = new Blob([bytes], { type: 'image/webp' }), opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  if (size) { opt.resizeWidth = size; opt.resizeHeight = size; opt.resizeQuality = 'high'; }
  return createImageBitmap(blob, opt);
}
function texture(bmp, srgb, aniso) {
  const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso || 1; t.needsUpdate = true; return t;
}
/** Decode the three pictures of a model at `size` (0 = as stored). -> { map, normalMap, ormMap } (the last two may be null) */
export async function decodeTextures(key, size, aniso) {
  const f = fileOf(key); if (!f) return null; const near = f.header.tex && f.header.tex.near;   // finely painted models: colours one step larger than the tier gives, relief and gloss smaller
  const half = near ? (!size || size > 1024 ? 1024 : Math.min(512, size)) : 0, fine = !size || size > 512; if (near) size = size ? Math.min(2048, size * 2) : 2048;
  const S = Math.min(size || 4096, f.header.tex && f.header.tex.size || 1024), a = textureBytes(f, 'a'), n = textureBytes(f, 'n'), o = textureBytes(f, 'o');
  if (!a) return null;
  const [ba, bn, bo] = await Promise.all([bitmap(a, S), n ? bitmap(n, half || S).catch(() => null) : null, o ? bitmap(o, near && !fine ? 256 : half || S).catch(() => null) : null]);   // relief and gloss may be missing, the colours not
  return { map: texture(ba, true, aniso), normalMap: bn ? texture(bn, false, aniso) : null, ormMap: bo ? texture(bo, false, aniso) : null };
}

const TEX_SIZE = { low: 256, med: 512, high: 1024, ultra: 2048 };
/** Picture store for one renderer and quality tier. Pictures are decoded when a model is first shown; until then a 1x1 picture of
 *  the model's mean colour stands in, so nothing flashes white. */
export function loadExtModels(renderer, quality, ctx) {
  const size = TEX_SIZE[quality] || 1024, aniso = ctx && ctx.aniso || 4, entries = new Map(), wait = []; let dead = false, busy = 0;
  // a few models at a time, in the order they were asked for: the pictures arrive over several frames instead of all in one. A decoder that
  // does not answer gives its place free after a while (its picture is still taken when it comes)
  const next = () => { while (busy < 6 && wait.length) { let held = true; const free = () => { if (held) { held = false; busy--; next(); } }; busy++; setTimeout(free, 8000); wait.shift().run().finally(free); } };
  const flatN = pixel([128, 128, 255], false), flatO = pixel([255, 215, 0], false);
  function textures(key, ahead = false) {
    let e = entries.get(key); if (e) { const i = ahead ? -1 : wait.findIndex(w => w.key === key); if (i > 0) wait.unshift(wait.splice(i, 1)[0]); return e; }   // shown now: before what is only prepared
    const f = fileOf(key); if (!f) return null;
    const mats = new Set(), avg = f.header.tex && f.header.tex.near && f.header.paint || f.header.avg || [128, 128, 128];
    // alpha 120: the stand-in is painted as well (see sidePaint), a unit is never seen without the colour of its side
    e = { map: pixel(f.header.side ? [avg[0], avg[1], avg[2], f.header.tex.near ? 240 : 120] : avg, true), normalMap: flatN, ormMap: flatO, ready: false, failed: false,
      bind(m) { mats.add(m); apply(m); }, unbind(m) { mats.delete(m); } };
    const apply = m => { m.map = e.map; m.normalMap = e.normalMap; m.aoMap = m.roughnessMap = m.metalnessMap = e.ormMap; };
    entries.set(key, e);
    // small things and soldiers carry 512 pictures; the low tier halves everything once more
    const take = t => {
      if (!t) { e.failed = true; return; }
      if (dead) { t.map.dispose(); if (t.normalMap) t.normalMap.dispose(); if (t.ormMap) t.ormMap.dispose(); return; }
      const old = e.map; e.map = t.map; if (t.normalMap) e.normalMap = t.normalMap; if (t.ormMap) e.ormMap = t.ormMap; e.ready = true; e.failed = false; e.own = t;
      try { renderer.initTexture(e.map); if (t.normalMap) renderer.initTexture(t.normalMap); if (t.ormMap) renderer.initTexture(t.ormMap); } catch (err) { /* uploaded on first draw instead */ }
      for (const m of mats) apply(m);
      old.dispose();
    };
    let tries = 0; const S = Math.min(size, quality === 'low' ? 256 : 4096);
    e.done = new Promise(ok => {
      const run = () => dead ? Promise.resolve(ok()) : decodeTextures(key, S, aniso).then(t => { take(t); ok(); }).catch(err => {
        if (dead) return ok(); e.failed = true; if (++tries === 5) console.warn('models-ext: pictures of ' + key + ' do not decode, trying on', err);
        setTimeout(() => { wait.push({ key, run }); next(); }, Math.min(10000, 300 * 2 ** tries));   // short of memory, most likely: again a little later
      });
      wait.push({ key, run }); next(); });
    return e;
  }
  return {
    quality, size, textures,
    /** start decoding ahead of time (the units a mission will show) */
    prewarm(keys) { for (const k of keys) if (fileOf(k)) textures(k, true); },
    /** pictures asked for, there, failed */
    state() { const a = [...entries]; return { all: a.length, ready: a.filter(x => x[1].ready).length, missing: a.filter(x => !x[1].ready).map(x => x[0]) }; },
    /** resolves when every picture asked for so far (or those of `keys`) is there, or after ms milliseconds */
    ready(ms = 2000, keys) { return Promise.race([Promise.all([...entries].filter(q => !keys || keys.has(q[0])).map(q => q[1].done)), new Promise(ok => setTimeout(ok, ms))]); },
    dispose() { dead = true; for (const e of entries.values()) { e.map.dispose(); if (e.own) { if (e.own.normalMap) e.own.normalMap.dispose(); if (e.own.ormMap) e.own.ormMap.dispose(); } } entries.clear(); flatN.dispose(); flatO.dispose(); },
  };
}
if (typeof AS.registerAssetLoader === 'function') AS.registerAssetLoader('models', (renderer, quality, ctx) => Promise.resolve(loadExtModels(renderer, quality, ctx)));
export function extStore() { const a = typeof AS.getAssets === 'function' ? AS.getAssets() : null; return a && a.models && a.models.textures ? a.models : null; }
