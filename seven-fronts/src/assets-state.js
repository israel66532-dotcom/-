// Registry of the photoreal assets loaded by assets.js. The world modules read it through getAssets(); this file imports no
// binary data, so anything that only builds a world (tests, harnesses) stays light. No assets loaded -> the world modules
// fall back to flat-colour layers and the old procedural scenery.
let current = null;
export function getAssets() { return current; }
export function setAssets(a) { current = a || null; }

// Other asset owners (vehicle models, building parts) hook their own loading into loadAssets without being imported by it:
//   registerAssetLoader('models', async (renderer, quality, ctx) => ({ ..., dispose() {} }))
// ctx = { tier, aniso, tick(), loadLayers(files, meta, size) }. The result is stored as getAssets()[name]; a loader that throws
// is logged and skipped. Registering the same name again replaces the earlier loader.
const loaders = [];
export function registerAssetLoader(name, fn) {
  if (typeof name !== 'string' || typeof fn !== 'function') return;
  const i = loaders.findIndex((l) => l.name === name);
  if (i >= 0) loaders[i] = { name, fn }; else loaders.push({ name, fn });
}
export function assetLoaders() { return loaders.slice(); }
