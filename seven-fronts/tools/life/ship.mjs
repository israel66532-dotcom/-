// shared steps for the trade ships: orientation, water line at y = 0, removal of what is deep under water, containers coloured one by one
import { subSoup, bounds, applyM, scaleM, transM, orient, pick, r3 } from './kit.mjs';
export const RAW = '/tmp/claude-0/s/259554362446/scratchpad/life/raw';
/** rots: turns the bow to +Z; wl: water line in source units above the lowest point (after the turn); len: final length; beam/high: extra factors; keep: depth kept below the water line (units) */
export function shipShape(s, { rots = [], wl, len, beam = 1, high = 1, keep = 0.35 }) {
  orient(s, rots); const b = bounds(s.pos, s.idx), K = len / b.size[2];
  applyM(s, transM(-b.ctr[0], -(b.min[1] + wl), -b.ctr[2])); applyM(s, scaleM(K * beam, K * high, K));
  const o = subSoup(s, pick(s, c => c.mx[1] > -keep)); for (let i = 1; i < o.pos.length; i += 3) if (o.pos[i] < -keep) o.pos[i] = -keep;   // the rest of the hull never shows
  const e = bounds(o.pos, o.idx); console.log('ship', r3(e.min), r3(e.max), 'tris', o.idx.length / 3); return o;
}
export const BOXES = [[142, 62, 48], [52, 78, 112], [128, 130, 128], [178, 98, 48], [66, 96, 88], [186, 182, 170], [104, 44, 44], [84, 112, 136], [168, 146, 84], [62, 66, 72]];
/** paints the texels of a rectangle (fractions of the picture) that satisfy pred with the median colour of the others there */
export function scrub(im, [x0, y0, x1, y1], pred, grow = 1) {
  const X0 = Math.round(x0 * im.w), X1 = Math.round(x1 * im.w), Y0 = Math.round(y0 * im.h), Y1 = Math.round(y1 * im.h), W = X1 - X0, H = Y1 - Y0; let m = new Uint8Array(W * H); const ch = [[], [], []];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((y + Y0) * im.w + x + X0) * 3; if (pred(im.d[i], im.d[i + 1], im.d[i + 2])) m[y * W + x] = 1; else for (let k = 0; k < 3; k++) ch[k].push(im.d[i + k]); }
  for (let g = 0; g < grow; g++) { const o = m.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m[i - 1] || m[i + 1] || m[i - W] || m[i + W]) o[i] = 1; } m = o; }
  const med = ch.map(c => c.sort((a, b) => a - b)[c.length >> 1] ?? 30); let n = 0;
  for (let i = 0; i < m.length; i++) if (m[i]) { const j = (((i / W | 0) + Y0) * im.w + i % W + X0) * 3; for (let k = 0; k < 3; k++) im.d[j + k] = med[k]; n++; } return n;
}
export const l2s = c => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
