// Ground detail layers. They used to be generated on the GPU; the ground now uses scanned aerial materials loaded by assets.js
// (see world-ground.js). This module only keeps the old entry point alive for world.js: it hands back the arrays the ground
// material samples (the scans, or flat stand-ins when assets were not loaded) and owns nothing.
import { groundTextures } from './world-ground.js';

export const DETAIL_LAYERS = 8;

export function createDetailTextures() {
  const g = groundTextures();
  return { texA: g.texA, texN: g.texN, size: g.size || 1, dispose() {} };
}
