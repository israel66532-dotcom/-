// The country beyond the edge of the map: a coarse ring of land that runs on to the horizon, below the water where the real sea goes on.
// farField(T) is pure (generator, node); createFar builds the one mesh. The haze of the common materials (world-glsl.js) takes care of the rest.
import * as THREE from 'three';
import { fbm, gnoise, smoothstep, clamp, lerp } from './world-noise.js';
import { EXT } from './world-terrain.js';
import { patchMaterial } from './world-glsl.js';

const REACH = 1400;      // how far the ring goes beyond the map
const colorAt = (T) => {      // sRGB 0..1: the picture of the map at its edge, fading into the general colour of the land there
  const mm = T.mm, px = T.minimap, MAP = T.size, at = (x, z) => { const i = clamp(Math.round(x / MAP * mm), 1, mm - 2), j = clamp(Math.round(z / MAP * mm), 1, mm - 2), k = (j * mm + i) * 4; return [px[k] / 255, px[k + 1] / 255, px[k + 2] / 255]; };
  const land = []; const N = 24; for (let j = 0; j < N; j++) { let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < 40; i++) { const x = (i + 0.5) / 40 * MAP, z = (j + 0.5) / N * MAP; if (T.heightAt(x, z) < 0.5) continue; const c = at(x, z); r += c[0]; g += c[1]; b += c[2]; n++; } land.push(n ? [r / n, g / n, b / n] : null); }
  let last = land.find(Boolean) || [0.6, 0.52, 0.38]; for (let j = 0; j < N; j++) if (land[j]) last = land[j]; else land[j] = last;
  return (x, z) => { const c = land[clamp(Math.floor(z / MAP * N), 0, N - 1)], v = 0.86 + 0.34 * fbm(x / 140, z / 140, 3, T.seed + 9001), w = 0.08 * gnoise(x / 60, z / 60, T.seed + 9002); return [clamp(c[0] * v + w * 0.4, 0, 1), clamp(c[1] * v + w * 0.1, 0, 1), clamp(c[2] * v - w * 0.2, 0, 1)]; };
};

/** heights of the land around the map: T.far = { n, x0, size, h, at(x, z) } */
export function farField(T) {
  const MAP = T.size, geo = T.geo, hills = (T.hills || 4) * 0.9, seed = T.seed + 9100, edge = MAP + EXT;
  let sea = () => 999;      // distance to the shore, negative in the water
  if (geo) {
    const m = geo.farShore; sea = (x, z) => {
      const a = z < m.north[1] ? x - (m.north[0] + (m.north[1] - z) * 0.42) : x < m.west[0] ? z - (m.west[1] + (m.west[0] - x) * 0.06) : 999;
      const r = z > edge - 4 ? Math.abs(x - (m.red[0] - (z - edge) * 0.24)) - (m.red[1] + (z - edge) * 0.05) : 999; return Math.min(a, r) + 9 * gnoise(x / 90, z / 90, seed + 3);
    };
  } else if (T.coastDist) sea = (x, z) => T.coastDist(x, z);
  const far = (x, z) => { const d = sea(x, z); if (d < 0) return -5.3 * (1 - Math.exp(-Math.pow(-d / 27, 1.35))) - 0.05; return Math.min(1.6, 0.12 * d + 0.1) + hills * Math.max(0, 0.42 + 1.25 * fbm(x / 230, z / 230, 4, seed)) * smoothstep(10, 160, d); };
  const at = (x, z) => { const o = Math.max(-EXT - x, x - edge, -EXT - z, z - edge); if (o <= 0) return T.heightAt(x, z); const e = T.heightAt(clamp(x, -EXT, edge), clamp(z, -EXT, edge)); return lerp(e, far(x, z), smoothstep(0, 110, o)); };
  const n = 256, size = MAP + 2 * REACH + 40, x0 = MAP / 2 - size / 2, h = new Float32Array(n * n), s = size / (n - 1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = at(x0 + i * s, x0 + j * s);
  return { n, x0, size, h, at };
}

/** the ring itself, one draw call. low: half as many points */
export function createFar(T, U, low) {
  const F = T.far; if (!F) return null; const MAP = T.size, off = [-7, 0, 12, 28, 50, 80, 125, 190, 280, 410, 600, 870, 1180, REACH].filter((v, i) => !low || i < 3 || i & 1), M = Math.round((MAP + 2 * EXT) / (low ? 16 : 8)), per = M * 4, R = off.length;
  const pos = new Float32Array(R * per * 3), col = new Float32Array(R * per * 3), idx = [], c = new THREE.Color(), paint = colorAt(T);
  for (let r = 0; r < R; r++) for (let k = 0; k < per; k++) {
    const a = -EXT - off[r], b = MAP + EXT + off[r], sd = k / M | 0, t = (k % M) / M, x = sd === 0 ? lerp(a, b, t) : sd === 1 ? b : sd === 2 ? lerp(b, a, t) : a, z = sd === 0 ? a : sd === 1 ? lerp(a, b, t) : sd === 2 ? b : lerp(b, a, t), o = (r * per + k) * 3;
    pos[o] = x; pos[o + 1] = F.at(x, z) - (r === 0 ? 0.8 : 0); pos[o + 2] = z;
    const p = paint(x, z), w = pos[o + 1] < 0.3 ? 0.75 : 1; c.setRGB(p[0] * w, p[1] * w, p[2] * w, THREE.SRGBColorSpace); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
    if (r) { const q = r * per, n = (k + 1) % per; idx.push(q - per + k, q - per + n, q + k, q - per + n, q + n, q + k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(per * 4) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  const mat = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), U, { key: 'farland', fragSun: 'float wSunK = wCloud( vWPos );', fragColor: '{ float fa = texture2D( wNoiseTex, vWPos.xz * ( 1.0 / 211.0 ) ).r, fb = texture2D( wNoiseTex, vWPos.zx * ( 1.0 / 57.0 ) ).g; diffuseColor.rgb *= 0.62 + 0.5 * fa + 0.28 * fb; }' });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'far-land'; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 0;
  return { mesh, dispose() { g.dispose(); mat.dispose(); } };
}
