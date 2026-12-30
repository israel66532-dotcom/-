// The real generated terrain of a mission as a headless world (land, sea and heights), for tests that need the true coast and slopes.
import { build } from 'esbuild'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { mkdtempSync } from 'node:fs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(mkdtempSync(join(tmpdir(), 'sf-')), 'terrain.mjs');
await build({ stdin: { contents: `export { generateTerrain } from './src/world-terrain.js'; export { envFor } from './src/world-env.js'; export { MISSIONS } from './src/data.js';`, resolveDir: root, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const M = await import(pathToFileURL(out));
export function terrain(id) { const m = M.MISSIONS.find(q => q.id === id), T = M.generateTerrain(m, M.envFor(m).sunDir), HN = Math.round(Math.sqrt(T.H.length)), EXT = 104; return { m, T, HN, EXT }; }
export function realWorld(id) {
  const { m, T, HN, EXT } = terrain(id), H = T.H, HS = ((m.size || 240) + 2 * EXT) / (HN - 1), land0 = new Uint8Array(T.land), sea0 = new Uint8Array(T.sea_);
  const heightAt = (x, z) => { const c = v => Math.min(HN - 1.001, Math.max(0, (v + EXT) / HS)), fx = c(x), fz = c(z), ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * HN + ix; return (H[i] + (H[i + 1] - H[i]) * tx) * (1 - tz) + (H[i + HN] + (H[i + HN + 1] - H[i + HN]) * tx) * tz; };
  return () => ({ land: new Uint8Array(land0), sea: new Uint8Array(sea0), waterY: T.waterY, heightAt });
}
