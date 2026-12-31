// Seven Fronts — building sites. siteParts(key, n) gives what stands round and inside a building that is going up: n = 0 fence, footings, piles and
// the tower crane; 1 and 2 the body up to a cut height with a scaffold; 3 only the scaffold and the crane, the finished body is drawn as it is.
// models-bext.js cuts the finished body (clipBody) and joins both. All positions are in the building's own frame and true size.
import { G, M, sh, rng } from './models-core.js';
import { T, bpal, rail } from './models-bkit.js';
import { gateSign } from './models-bext-sign.js';
import { sideMat } from './models-bext-paint.js';

export const CUT = [0, 0.42, 0.78, 1];
const HP = Math.PI / 2, EARTH = M(0x5d5038, 20), CONC = M(0xa9a598, 2), REBAR = M(0x6b4430, 1), STEEL = M(0x8b9093, 0), BRICK = M(0x9c6a4c, 2);
const up = (q, y) => [q[0], y, q[1]];
const TOP = (m, n) => T + m[4] * CUT[n];

export function siteParts(pal, m, n, key) {
  const B = bpal(pal), g = new G(), jib = new G(), R = rng(31), hull = m.nodes[0][2], W = hull.slabW || 10, D = hull.slabD || 10, body = !!m.mass, mass = m.mass || [[0, -D * 0.1, W * 0.6, D * 0.5, 2.6]], weld = [];
  const big = mass.filter(q => q[2] * q[3] > 12), all = big.length ? big : mass;
  // fence of steel panels, open at the gate
  const nx = Math.round(W / 3.2), nz = Math.round(D / 3.2), sx = W / nx / 2.4, sz = D / nz / 2.4;
  for (let i = 0; i < nx; i++) { const x = -W / 2 + (i + 0.5) * W / nx; g.part('q_fence', [x, T, -D / 2 + 0.12], null, [sx, 1, 1], { ao: 0, lod: 1 }); if (Math.abs(x) > W * 0.16) g.part('q_fence', [x, T, D / 2 - 0.12], null, [sx, 1, 1], { ao: 0, lod: 1 }); }
  for (let i = 0; i < nz; i++) for (const s of [-1, 1]) g.part('q_fence', [s * (W / 2 - 0.12), T, -D / 2 + (i + 0.5) * D / nz], [0, HP, 0], [sz, 1, 1], { ao: 0, lod: 1 });
  for (const q of all) {
    const [x, z, w, d] = q, y = TOP(q, n);
    if (body || n < 3) g.box(x, T - 0.1, z, w + 1.3, 0.12, d + 1.3, EARTH, { b: 0, nb: true });
    if (n === 0) {                                            // footings with starter bars
      for (const s of [-1, 1]) { g.box(x, T, z + s * (d / 2 - 0.25), w, 0.55, 0.5, CONC, { b: 0.02 }); g.box(x + s * (w / 2 - 0.25), T, z, 0.5, 0.55, d, CONC, { b: 0.02 }); }
      g.box(x, T, z, w - 1, 0.2, d - 1, sh(CONC, 0.8), { b: 0 });
    } else if (n < 3) g.box(x, y - 0.35, z, w - 0.5, 0.22, d - 0.5, sh(CONC, 0.85), { b: 0 });    // deck of the storey in work
    if (n < 3) {                                              // columns and bars above the working level
      const y0 = n ? y - 0.14 : T + 0.5, kx = Math.max(2, Math.round(w / 3)), kz = Math.max(2, Math.round(d / 3));
      for (let i = 0; i <= kx; i++) for (let j = 0; j <= kz; j++) { if (i && j && i < kx && j < kz) continue; const u = x + (i / kx - 0.5) * (w - 0.6), v = z + (j / kz - 0.5) * (d - 0.6), h = 0.5 + R() * 0.7;
        g.box(u, y0, v, 0.34, h, 0.34, CONC, { b: 0 }); g.thin(() => { for (const [a, b] of [[-1, -1], [1, 1]]) g.tube([u + a * 0.1, y0 + h, v + b * 0.1], [u + a * 0.1, y0 + h + 0.7, v + b * 0.1], 0.025, REBAR, { n: 4, caps: false }); });
        if (weld.length < 14) weld.push([u, y0 + h + 0.3, v]); }
      if (n) { g.box(x - w * 0.2, y - 0.13, z + d * 0.1, 1.1, 0.6, 0.8, BRICK, { b: 0.02 }); g.box(x + w * 0.22, y - 0.13, z - d * 0.15, 1.0, 0.45, 0.7, BRICK, { b: 0.02 }); }
    }
    if (n && (body || n < 3)) {                               // scaffold on the two sides the camera sees
      const H = Math.min(n === 3 ? q[4] : y - T + 1.0, 9.2), L = Math.max(1, Math.round(H / 6)), k = H / L / 4.6, run = (len, f) => { const c = Math.max(1, Math.round(len / 7)), s = len / c / 5.6; for (let i = 0; i < c; i++) for (let l = 0; l < L; l++) f(-len / 2 + (i + 0.5) * len / c, T + l * H / L, [s, k, 1]); };
      run(w, (u, v, s) => g.part('q_scaf', [x + u, v, z + d / 2 + 0.7], null, s, { ao: 0, lod: 1 })); run(d, (u, v, s) => g.part('q_scaf', [x + w / 2 + 0.7, v, z + u], [0, HP, 0], s, { ao: 0, lod: 1 }));
      // standards and rails of tube: they keep the frame closed where the light level of the scaffold has lost its thin bars
      const tubes = (len, at) => { const c = Math.max(1, Math.round(len / 3)); for (let i = 0; i <= c; i++) for (const o of [0.3, 1.1]) g.tube(up(at((i / c - 0.5) * len, o), T), up(at((i / c - 0.5) * len, o), T + H + 0.5), 0.035, STEEL, { n: 3, caps: false }); for (let l = 1; l <= L * 2; l++) g.tube(up(at(-len / 2, 1.1), T + l * H / L / 2 + 0.45), up(at(len / 2, 1.1), T + l * H / L / 2 + 0.45), 0.03, STEEL, { n: 3, caps: false }); };
      g.thin(() => { tubes(w, (u, o) => [x + u, z + d / 2 + o]); tubes(d, (u, o) => [x + w / 2 + o, z + u]); });
      if (n === 3) for (let i = 0; i < 6; i++) weld.push([x + (i / 5 - 0.5) * w, T + q[4] * (0.5 + 0.08 * i), z + d / 2 + 0.3]);
    }
  }
  // stores on the free ground in front
  const fz = Math.max(...all.map(q => q[1] + q[3] / 2)), room = D / 2 - fz;
  if (room > 2.2) { const z = D / 2 - Math.min(1.7, room / 2); g.part('pallet', [W * 0.12, T, z], null, 1.1); g.box(W * 0.12, T + 0.18, z, 1.1, 0.8, 1.2, BRICK, { b: 0.02 }); g.part('x_tarp', [W * 0.3, T, z], [0, 0.2, 0], 0.8, { lod: 1 }); if (W > 12) { g.part('crates', [-W * 0.18, T, z], [0, HP, 0], 0.55, { lod: 2 }); for (let i = 0; i < 5; i++) g.tube([W * 0.36 - 0 + 1.2, T + 0.12 + (i > 2 ? 0.2 : 0), z - 0.4 + (i % 3) * 0.22 + (i > 2 ? 0.11 : 0)], [W * 0.36 + 3.4 > W / 2 - 0.5 ? W / 2 - 0.5 : W * 0.36 + 3.4, T + 0.12 + (i > 2 ? 0.2 : 0), z - 0.4 + (i % 3) * 0.22 + (i > 2 ? 0.11 : 0)], 0.1, REBAR, { n: 6 }); } }
  if (n < 3) gateSign(g, key, sideMat(pal), W, D);
  // tower crane in the front left corner
  const hy = Math.max(...mass.map(q => q[4])) + 3.2, k = Math.min(1, Math.max(0.5, W / 16)), cx = -W / 2 + 1.5 * k + 0.2, cz = D / 2 - 1.5 * k - 0.2, sy = hy / 13.2;
  g.box(cx, T, cz, 2.0 * k, 0.3, 2.0 * k, CONC, { b: 0.03 }); g.part('q_tmast', [cx, T + 0.25, cz], null, [k, sy, k], { ao: 0, lod: 1 }); jib.part('q_tjib', [0, 0, 0], null, k, { ao: 0, lod: 1 });
  jib.box(8 * k, -4.8, 0, 2.4, 0.3, 0.9, STEEL, { b: 0 }); for (const s of [-1, 1]) jib.tube([8 * k + s, -4.5, 0], [8 * k, 0, 0], 0.035, REBAR, { n: 3, caps: false });   // a bundle on the hook
  const a0 = 0.9;
  return { nodes: [['hull', [0, 0, 0], g], ['jib', [cx, T + 0.25 + 13.2 * sy, cz], jib]], muzzle: [0, 1, 0], height: hy, bake: { ao: 0, refine: false }, weld, anim: (o, t) => { if (o.jib) o.jib.rotation.y = a0 + Math.sin(t * 0.11) * 0.75; } };
}

// the finished body below the cut height of the mass it belongs to, with the slab; one non-indexed geometry in, one out
export function clipBody(geo, attrs, make, mass, n) {
  const P = geo.getAttribute('position').array, names = attrs.filter(a => geo.getAttribute(a)), src = names.map(a => [geo.getAttribute(a).array, geo.getAttribute(a).itemSize]), out = names.map(() => []);
  const put = (i, j, f) => src.forEach(([A, s], k) => { for (let c = 0; c < s; c++) out[k].push(j < 0 ? A[i * s + c] : A[i * s + c] + (A[j * s + c] - A[i * s + c]) * f); });
  for (let t = 0; t < P.length / 3; t += 3) {
    const y = [P[t * 3 + 1], P[t * 3 + 4], P[t * 3 + 7]], hi = Math.max(...y), x = (P[t * 3] + P[t * 3 + 3] + P[t * 3 + 6]) / 3, z = (P[t * 3 + 2] + P[t * 3 + 5] + P[t * 3 + 8]) / 3;
    if (hi < T + 0.05) { for (let k = 0; k < 3; k++) put(t + k, -1); continue; }
    let c = -1; for (const q of mass) if (Math.abs(x - q[0]) < q[2] / 2 + 0.45 && Math.abs(z - q[1]) < q[3] / 2 + 0.45) c = Math.max(c, TOP(q, n));
    if (c < 0 || Math.min(...y) >= c) continue;
    if (hi <= c) { for (let k = 0; k < 3; k++) put(t + k, -1); continue; }
    const poly = []; for (let k = 0; k < 3; k++) { const i = t + k, j = t + (k + 1) % 3, a = y[k], b = y[(k + 1) % 3]; if (a <= c) poly.push([i, -1, 0]); if ((a < c && b > c) || (a > c && b < c)) poly.push([i, j, (c - a) / (b - a)]); }
    for (let k = 1; k + 1 < poly.length; k++) for (const q of [poly[0], poly[k], poly[k + 1]]) put(...q);
  }
  return make(names.map((a, k) => [a, new Float32Array(out[k]), src[k][1]]));
}
