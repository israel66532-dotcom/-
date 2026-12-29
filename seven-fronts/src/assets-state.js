// Registry of the photoreal assets loaded by assets.js. The world modules read it through getAssets(); this file imports no
// binary data, so anything that only builds a world (tests, harnesses) stays light. No assets loaded -> the world modules
// fall back to flat-colour layers and the old procedural scenery.
let current = null;
export function getAssets() { return current; }
export function setAssets(a) { current = a || null; }
