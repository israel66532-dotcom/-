// The hill country of every map: broad rises, rolling hills with a net of valleys between them, and single landmarks (volcanoes, table mountains).
// Laid on after the erosion, so the forms stay large, round and calm; they give way to towns, bases and roads (src/world-terrain.js). No three.js.
import { gnoise, smoothstep, clamp } from './world-noise.js';
import { LAND } from './world-hills-data.js';

const cosine = (t) => 0.5 + 0.5 * Math.cos(Math.PI * t);
const PROF = {
  dome: cosine,
  cone: (t) => cosine(Math.pow(t, 0.8)) - 0.26 * (1 - smoothstep(0, 0.26, t)),          // a volcano with its bowl
  mesa: (t) => 1 - smoothstep(0.62, 0.9, t) * 0.8 - 0.2 * smoothstep(0.8, 1, t),         // level top, a wall, a skirt of scree
};
// The zero lines of a slow noise are a connected net of winding lines: there lie the valleys, between them the hills. `v` = width of the valley floor.
const roll = (n, v) => { const a = Math.max(0, Math.sqrt(n * n + v * v) - v) * 2.1, q = Math.min(1, a); return q * (2 - q); };

/** at(x, z) -> [rise of the whole country, hills on top of it, share of bare rock 0..1]; the array is used again by the next call */
export function makeHills(id, seed) {
  const L = LAND[id]; if (!L) return null;
  const turn = (a) => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
  const R = (L.country || []).map(([x, z, rx, rz, deg, rise, amp, wl, o = {}], i) => { const [c, s] = turn(deg), [fc, fs] = turn(o.dir || 0); return { x, z, rx, rz, c, s, rise, amp, wl, long: o.long || 1, fc, fs, v: o.floor ?? 0.1, rock: o.rock || 0, seed: seed + 6100 + (o.same ?? i) * 17, reach: Math.max(rx, rz) * 1.3 }; });
  const F = (L.forms || []).map(([kind, x, z, r, h]) => ({ f: PROF[kind], x, z, r, h, rock: kind === 'mesa' ? 1 : kind === 'cone' ? 0.45 : 0 }));
  // wadis cut across a ridge: from the head near its crest down to the mouth in the plain, wider and deeper on the way
  const W = (L.wadis || []).map(([w, ...p]) => { let len = 0; const at = [0]; for (let i = 2; i < p.length; i += 2) at.push(len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); return { w, p, at, len, x0: Math.min(...p.filter((_, i) => !(i & 1))) - w * 2 - 6, x1: Math.max(...p.filter((_, i) => !(i & 1))) + w * 2 + 6 }; });
  const cut = (x, z) => { let k = 0; for (const { w, p, at, len, x0, x1 } of W) { if (x < x0 || x > x1) continue; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L2 = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), d = Math.hypot(x - ax - t * dx, z - az - t * dz), s = (at[i / 2] + t * Math.sqrt(L2)) / len, v = (1 - smoothstep(0.15 * w, w * (0.75 + 0.5 * s), d)) * smoothstep(-0.1, 0.55, s) * 0.88; if (v > k) k = v; } } return k; };
  const out = [0, 0, 0];
  return (x, z) => {
    let up = 0, h = 0, rock = 0; const wx = gnoise(x / 37, z / 37, seed + 6001) * 7, wz = gnoise(x / 37, z / 37, seed + 6002) * 7, rim = 0.16 * gnoise(x / 29, z / 29, seed + 6003);
    for (const q of R) {
      const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > q.reach || Math.abs(dz) > q.reach) continue;
      const t = Math.hypot((dx * q.c + dz * q.s) / q.rx, (-dx * q.s + dz * q.c) / q.rz) + rim; if (t >= 1.12) continue;
      const w = 1 - smoothstep(0.76, 1.12, t), a = x + wx, b = z + wz, u = (a * q.fc + b * q.fs) / q.wl / q.long, v = (-a * q.fs + b * q.fc) / q.wl;
      const n = gnoise(u, v, q.seed) + 0.28 * gnoise(u * 2.1 + 5.3, v * 2.1, q.seed + 1), f = roll(n, q.v) * (0.72 + 0.4 * gnoise(x / 61, z / 61, q.seed + 2));
      const r = q.rise * (1 - smoothstep(0.5, 1.12, t)); if (r > up) up = r; if (q.amp * w * f > h) { h = q.amp * w * f; rock = q.rock * w * smoothstep(0.35, 0.9, f); }
    }
    for (const q of F) { const t = Math.hypot(x - q.x + 0.5 * wx, z - q.z + 0.5 * wz) / q.r * (1 + (q.f === PROF.mesa ? 0.5 : 0.12) * gnoise(x / 15, z / 15, seed + 6004)); if (t >= 1) continue; const v = q.h * q.f(t); if (v > h) { h = v; rock = q.rock * smoothstep(1, 0.8, t); } }
    if (W.length) { const k = 1 - cut(x + 0.6 * wx, z + 0.6 * wz); up *= k; h *= k; }
    out[0] = up; out[1] = h; out[2] = clamp(rock, 0, 1); return out;
  };
}
