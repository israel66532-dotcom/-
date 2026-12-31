// What the ground takes from src/borders.js: the closed fence with its gates, the soft band of side colour along it (ground and minimap), and the
// dressing of the small maps' towns (world-towns.js). placeBorder and dressTown run in the generator (no three.js); the rest only needs the numbers.
import { toBorder } from './borders.js';
import { BLDS, PALS } from './data.js';
import { fillBlocks, halfRoad, halfStreet, local, yardAreas } from './world-streets.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** fence, guard towers, lights and gates, exactly on the lines of src/borders.js. The fence itself blocks nothing here: src/sim.js closes the ground. */
export function placeBorder(G, F, A) {
  const { BR, GATES, FENCE, FSIDE, heightAt, lane, MAP, geo } = G, { emit, stamp, path, lamp, reserve, ok, rng, dark, COOL, WARM } = A; if (!BR) return;
  for (const l of BR.lines) {
    const pts = l.pts, open = GATES.filter((g) => g.line === l);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L; let from = 0; const runs = [];
      const cuts = open.map((g) => [(g.x - ax) * tx + (g.z - az) * tz, Math.abs((g.x - ax) * tz - (g.z - az) * tx), g.w / 2 + 0.7]).filter((q) => q[1] < 0.8 && q[0] > -q[2] && q[0] < L + q[2]).sort((p, q) => p[0] - q[0]);
      for (const q of cuts) { if (q[0] - q[2] > from) runs.push([from, q[0] - q[2]]); from = Math.max(from, q[0] + q[2]); } if (from < L) runs.push([from, L]);
      for (const [a, b] of runs) { const n = Math.max(1, Math.round((b - a) / 4)), w = (b - a) / n; for (let k = 0; k < n; k++) { const s = a + (k + 0.5) * w, x = ax + tx * s, z = az + tz * s; if (x < -1 || z < -1 || x > MAP + 1 || z > MAP + 1 || heightAt(x, z) < 0.12) continue; emit('border', x, z, Math.atan2(-tz, tx), { sx: w / 4, rank: 0 }); reserve(x, z, 2.4); } }
    }
    const f = FENCE[l.id], sd = FSIDE[l.id], off = (k, d) => { const a = Math.max(0, k - 2), b = Math.min(f.length - 2, k + 2), nx = -(f[b + 1] - f[a + 1]), nz = f[b] - f[a], q = Math.hypot(nx, nz) || 1; return [f[k] + nx / q * sd * d, f[k + 1] + nz / q * sd * d, nx / q * sd, nz / q * sd]; };
    const strip = []; for (let k = 0; k < f.length; k += 2) { const p = off(k, 2); if (heightAt(p[0], p[1]) > 0.3) strip.push(p[0], p[1]); } if (strip.length > 4) path(strip);      // the smoothed track along our side
    for (let k = 10; k + 11 < f.length; k += 2) { const i = k >> 1;
      if (i % 24 === 12) { const p = off(k, 7.6); if (lane(p[0], p[1]) > 9 && ok(p[0], p[1], 1.6, 16)) { emit('guard', p[0], p[1], Math.atan2(-p[2], -p[3]), { block: 1, rank: 0 }); stamp(3, p[0], p[1], 2.6, 0.3); } }
      if (dark && i % 12 === 5) { const p = off(k, 3.4); if (lane(p[0], p[1]) > 3 && heightAt(p[0], p[1]) > 0.4) { emit('flood', p[0], p[1], Math.atan2(-p[2], -p[3]), { rank: 0.05 }); lamp(f[k], f[k + 1], 9, COOL, 0.6); } } }
  }
  for (const g of GATES) {      // the gate: portal with the barrier arms up, a guard's booth and concrete blocks beside the road, lights
    const tx = Math.cos(g.yaw), tz = -Math.sin(g.yaw), at = (along, across) => [g.x + tx * along + g.nx * across, g.z + tz * along + g.nz * across], face = Math.atan2(g.nx, g.nz);
    // (+z of the portal looks home: its yaw is the one that turns +z onto n)
    emit('bgate', g.x, g.z, face, { rank: 0, y: heightAt(g.x, g.z) }); reserve(g.x, g.z, 8);
    { const [x, z] = at(6.9, 2.6); emit('booth', x, z, Math.atan2(-tx, -tz), { rank: 0 }); lamp(x, z, 7, WARM, 0.6); }
    for (const s of [-1, 1]) { for (const d of [-3.4, 3.4]) { const [x, z] = at(s * 5.9, d); emit('cblock', x, z, face, { rank: 0.02 }); } const [x, z] = at(s * 7.8, s * 3.2); emit('flood', x, z, Math.atan2(g.x - x, g.z - z), { rank: 0 }); }
    lamp(g.x, g.z, 14, COOL, 0.95); if (rng() < 2) stamp(1, g.x + g.nx * 5, g.z + g.nz * 5, 2.4, 0.2);
  }
}

const lin = (hex) => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map((v) => Math.pow(v / 255, 2.2)), lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** what the ground and the minimap mark: our bases [x, z, half side], enemy positions [x, z, half x, half z, colour key], towns [polygon] */
function marks(T) {
  const M = T.mission, B = T.border; return { bases: yardAreas(M).map((a) => [a[1], a[2], a[3] / 2 + 2.6]),
    foes: (M.foes || []).filter((f) => BLDS[f.k] && f.k !== 'tunnel').map((f) => [f.x, f.z, BLDS[f.k].s[0] / 2, BLDS[f.k].s[1] / 2, B && B.side(f.x, f.z) !== 'il' && B.side(f.x, f.z) || M.pal || 'cells']),
    towns: T.geo ? T.homeZones.filter((q) => !q.vill).map((q) => ({ x: q.x, z: q.z, r: q.r, in: (x, z) => q.e.every((e) => x * e[0] + z * e[1] - e[2] > 8.5) })) : T.plans.map((p) => { const H = Math.max(...p.zone.map((a) => a[0])) - p.x + 2.4; return { x: p.x, z: p.z, r: H * 1.2, in: (x, z) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z), (Math.abs(x - p.x) + Math.abs(z - p.z)) / 1.5) < H }; }) };
}
const edgeOf = (q, x, z) => Math.max(Math.abs(x - q[0]), Math.abs(z - q[1])) - q[2];      // over a base's fence: positive outside
/** the side colours as a map of n x n texels: rgb a colour of luminance 1 divided by four, a its strength: a wide, faint tint that grows towards
 *  the border (never a strip: a strip of blue reads as water), our bases by their blue and white kerbs (world.js), a strip in the enemy's colour round his positions */
export function territory(T, n) {
  const B = T.border, K = marks(T), px = new Uint8Array(n * n * 4), U = T.size / n, col = {}; for (const k in PALS) { const c = lin(PALS[k].accent), l = lumOf(c); const w = 1 - 0.4 * sstep(1.6, 4, Math.max(c[0], c[2]) / l) * (c[0] > c[2] ? 1 : 0.35); col[k] = c.map((v) => clamp((v / l * w + 1 - w) * 63.75, 0, 255)); }      // (a pure red is softened)
  const set = (o, c, a) => { if (a * 255 <= px[o + 3]) return; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = Math.round(255 * a); };
  if (B) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * U, z = (j + 0.5) * U, c = col[B.side(x, z)]; if (c) set((j * n + i) * 4, c, 0.05 + 0.1 * (1 - sstep(2, 24, toBorder(B, x, z).d))); }
  const area = (x, z, r, f) => { for (let j = Math.max(0, (z - r) / U | 0); j <= Math.min(n - 1, (z + r) / U | 0); j++) for (let i = Math.max(0, (x - r) / U | 0); i <= Math.min(n - 1, (x + r) / U | 0); i++) f((i + 0.5) * U, (j + 0.5) * U, (j * n + i) * 4); };
  for (const q of K.bases) area(q[0], q[1], q[2] + 1, (x, z, o) => { const d = -edgeOf(q, x, z); if (d > -0.3) set(o, col.il, 0.05); });
  const gap = (q, x, z) => Math.hypot(Math.max(Math.abs(x - q[0]) - q[2], 0), Math.max(Math.abs(z - q[1]) - q[3], 0));
  for (const q of K.foes) area(q[0], q[1], Math.max(q[2], q[3]) + 10, (x, z, o) => { let d = 99; for (const p of K.foes) if (Math.abs(p[0] - x) < 26 && Math.abs(p[1] - z) < 26) d = Math.min(d, gap(p, x, z)); set(o, col[q[4]] || col.cells, 0.2 * sstep(4.6, 6.4, d) * (1 - sstep(7.6, 9, d))); });
  return px;
}
/** side colours, the border, our bases (blue squares with a bright edge) and the towns (pale, rounded) on the minimap: RGBA pixels of T.minimap, n x n.
 *  Enemy positions are not marked: the player has to find them. */
export function tintMinimap(T, px, n) {
  const B = T.border, K = marks(T), U = T.size / n, mix = (o, c, a) => { for (let k = 0; k < 3; k++) px[o + k] = px[o + k] * (1 - a) + c[k] * a; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * U, z = (j + 0.5) * U, o = (j * n + i) * 4; if (T.heightAt(x, z) < 0.1) continue;
    const s = B && B.side(x, z); if (s) { const h = PALS[s].accent, d = toBorder(B, x, z).d / U, line = d < 0.75 && !T.gates.some((g) => Math.hypot(g.x - x, g.z - z) < g.w * 0.45); mix(o, line ? [240, 240, 236] : [h >> 16 & 255, h >> 8 & 255, h & 255], line ? 1 : 0.13 + 0.42 * (1 - sstep(1, 9, d))); }
    for (const q of K.towns) if (Math.abs(x - q.x) < q.r && Math.abs(z - q.z) < q.r && q.in(x, z)) mix(o, [236, 220, 184], 0.42);
    const R = T.air; if (R && R.on(x, z)) mix(o, Math.abs(z - (R.z - R.hz + 3.5)) < 1.2 ? [48, 50, 54] : R.on(x, z, -U) ? [150, 164, 132] : [236, 240, 244], 0.8);
    for (const q of K.bases) { const d = -edgeOf(q, x, z) / U; if (d > 0) mix(o, d < 1.1 ? [120, 184, 255] : [28, 62, 124], d < 1.1 ? 1 : 0.5); } }
}

/** a town of a small map: car parks, gardens and trees between houses and streets, lamps along the pavements. The street net itself is in T.cities. */
export function dressTown(G, F, A, s) {
  const { heightAt, rDist, rHw, coastDist, wall, sites, biome, put, slopeN, NAV } = G, { emit, lamp, rng, carTint, stamp, reserve, WARM, wIdx } = A;
  const ct = G.cities.find((q) => q.plan === s.plan), pl = s.plan, dry = biome === 'desert' || biome === 'redsand', stony = biome === 'basalt' || biome === 'steppe', green = [0.9, 1, 0.88]; ct.dry = dry; ct.bare = dry || stony; ct.zone = pl.zone; const vill = !!pl.vill;
  const far = (x, z) => Math.max(Math.abs(x - pl.x), Math.abs(z - pl.z)), H = Math.max(...pl.zone.map((p) => p[0])) - pl.x;
  const camp = yardAreas(G.mission).map((q) => [q[1], q[2], q[3] / 2]);
  const busy = (x, z) => { if (heightAt(x, z) < 0.6 || (coastDist && coastDist(x, z) < 6) || wall(x, z) < 7 || far(x, z) > H + 11 || camp.some((q) => edgeOf(q, x, z) < 5)) return true; const c = (z >> 1) * NAV + (x >> 1); if (slopeN[c] > 0.2) return true; for (const q of sites) if (q !== s && q.kind !== 'edge' && Math.hypot(q.x - x, q.z - z) < q.r0 + 2) return true;
    let own = 99; for (const st of ct.streets) for (let i = 0; i < st.pts.length; i += 2) own = Math.min(own, Math.hypot(st.pts[i] - x, st.pts[i + 1] - z)); const wi = wIdx(x, z); return own > 4 && rDist[wi] < rHw[wi] + 1.6; };
  ct.fill = fillBlocks(pl, ct.streets, busy, rng); let n = 0; for (const f of ct.fill) if (f.t === 'square') { f.t = 'plaza'; let m = 99; for (const st of ct.streets) for (let i = 0; i < st.pts.length; i += 2) { const d = Math.hypot(st.pts[i] - f.x, st.pts[i + 1] - f.z); if (d < m) { m = d; f.rot = Math.atan2(st.pts[i] - f.x, st.pts[i + 1] - f.z); } } } else if (f.t === 'park' && (dry || n++ % 2)) f.t = f.w > 7 ? 'cars' : 'garden';
  if (vill) for (const f of ct.fill) if (f.t === 'garden' && f.w > 7 && !ct.fill.some((q) => q.t === 'cars')) f.t = 'cars';      // (one yard with cars in a village)
  { let left = Math.floor(pl.lots.length / (vill ? 4 : 3)), cars = vill ? 1 : 2; ct.fill = ct.fill.filter((f) => f.t !== 'cars' || cars-- > 0).filter((f) => f.t === 'plaza' || f.w > 5.5); const keep = new Set(ct.fill.filter((f) => f.t !== 'plaza').sort((p, q) => (p.t === 'garden') - (q.t === 'garden')).slice(0, left)); ct.fill = ct.fill.filter((f) => f.t === 'plaza' || keep.has(f)); }      // three of four plots are built, the rest stays open grass
  // country roads that run in across the pavement
  for (const rd of G.roads) { if (rd.plan || rd.strip) continue; const p = rd.pts; let run = []; const cut = () => { if (run.length > 2) ct.links.push(run); run = []; }; for (let i = 0; i < p.length; i += 2) { let d = 99; if (far(p[i], p[i + 1]) < H + 8) for (const st of ct.streets) { const h = halfStreet(st.w); for (let k = 0; k < st.pts.length; k += 2) d = Math.min(d, Math.hypot(st.pts[k] - p[i], st.pts[k + 1] - p[i + 1]) - h); } if (d < 0.8) run.push(p[i], p[i + 1]); else cut(); } cut(); }
  const tree = (x, z, sc, rank) => put(dry ? 3 : biome === 'coast' && rng() < 0.5 ? 3 : rng() < 0.5 ? 1 : 2, x, z, sc, rng() * TAU, green, rank, 0), bush = (x, z) => put(4, x, z, 0.55 + 0.3 * rng(), rng() * TAU, green, 0.2 + 0.7 * rng(), 0);
  const row = (name, f, u0, v0, u1, v1) => { const L = Math.hypot(u1 - u0, v1 - v0), k = Math.max(1, Math.round(L / 4)); if (L < 1.5) return; const a = local(f, u0, v0), b = local(f, u1, v1); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k; emit(name, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), { sx: L / k / 4, rank: 0.05 + 0.5 * rng() }); } };
  // one plot for the hall of the community, and the gate where the country road comes in
  if (!vill) { const f = ct.fill.filter((q) => (q.t === 'park' || q.t === 'garden') && q.w > 9 && q.d > 7.5)[0]; if (f) { f.t = 'hall'; emit('hall', f.x, f.z, f.rot, { rank: 0.01, s: Math.min(0.92, (f.d - 1) / 6.8) }); }
    let g = null; for (const rd of G.roads) { if (rd.plan || rd.strip) continue; const L = rd.pts; for (let i = 2; i + 3 < L.length; i += 2) { const x = L[i], z = L[i + 1], d = Math.hypot(x - pl.x, z - pl.z); if (d > 46 || (g && d >= g.d) || heightAt(x, z) < 0.6) continue; const a = Math.atan2(L[i + 2] - L[i - 2], L[i + 3] - L[i - 1]), c = Math.cos(a), n = Math.sin(a);
      // (the gate leaf and the hut need room on both sides: -4.9 .. 6.6 across the road)
      if (![-5, -2.5, 0, 2.6, 4.6, 6.8].every((u) => { const X = x + u * c, Z = z - u * n; return !pl.lots.some((l) => Math.max(Math.abs(l.x - X), Math.abs(l.z - Z)) < 4.6) && ct.fill.every((q) => Math.hypot(q.x - X, q.z - Z) > Math.hypot(q.w, q.d) / 2 + 0.6) && Math.abs(heightAt(X, Z) - heightAt(x, z)) < 0.5 && !ct.streets.some((st) => { for (let k = 0; k < st.pts.length; k += 2) if (Math.hypot(st.pts[k] - X, st.pts[k + 1] - Z) < halfStreet(st.w) + 0.4) return true; return false; }); })) continue; g = { d, x, z, a }; } } if (g) { emit('vgate', g.x, g.z, g.a, { rank: 0.01 }); ct.gate = g; } }
  for (const f of ct.fill) { const w = f.w / 2, d = f.d / 2, edge = vill || dry || stony ? 'gwall' : 'hedge';
    if (f.t === 'hall') continue;
    if (f.t === 'cars') { for (let u = -w + 1.42; u < w - 0.7; u += 1.45) if (rng() < 0.75) { const p = local(f, u, -d + 1.55); if (vill) (ct.stand ||= []).push([p[0], p[1], f.rot + (rng() < 0.5 ? Math.PI : 0)]); else emit(rng() < 0.14 ? 'van' : 'car', p[0], p[1], f.rot + (rng() < 0.5 ? Math.PI : 0), { tint: carTint(), s: 0.92, rank: 0.04 + 0.6 * rng() }); } row(edge, f, -w, -d - 0.45, w, -d - 0.45); continue; }
    if (f.t === 'plaza' && !vill) { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = local(f, u * w * 0.62, v * d * 0.62); tree(p[0], p[1], 0.5 + 0.1 * rng(), 0.05); if (v < 0) { const b = local(f, u * w * 0.78, 0.9); emit('bench', b[0], b[1], f.rot - u * Math.PI / 2, { rank: 0.1 }); } } emit('playground', f.x, f.z, f.rot, { rank: 0.02, s: Math.min(1, w / 3) }); continue; }
    if (f.t === 'plaza') { for (let k = 0; k < 4; k += 2) { const a = k * Math.PI / 2 + Math.PI / 4, r = f.w / 3.4 * 1.5, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, wi = 0; if (ct.streets.some((st) => { for (let i = 0; i < st.pts.length; i += 2) if (Math.hypot(st.pts[i] - x, st.pts[i + 1] - z) < halfStreet(st.w)) return true; return wi; })) continue; k % 2 ? emit('bench', x, z, -a - Math.PI / 2, { rank: 0.1 }) : tree(x, z, 0.62, 0.05); } continue; }
    for (let k = 0, m = 1 + (f.w * f.d / 30 | 0); k < m; k++) { const u = (rng() * 2 - 1) * (w - 0.9), v = (rng() * 2 - 1) * (d - 0.9); if (Math.abs(u) < 1) continue; const p = local(f, u, v); rng() < 0.55 ? tree(p[0], p[1], 0.55 + 0.3 * rng(), 0.1 + 0.6 * rng()) : bush(p[0], p[1]); }
    row(edge, f, -w + 0.2, -d + 0.3, w - 0.2, -d + 0.3); row(edge, f, -w + 0.2, -d + 0.6, -w + 0.2, d - 0.4); row(edge, f, w - 0.2, -d + 0.6, w - 0.2, d - 0.4); // closed in front as well, with a gap for the path: one clear shape instead of three loose bars
    row(edge, f, -w + 0.2, d - 0.2, -0.8, d - 0.2); row(edge, f, 0.8, d - 0.2, w - 0.2, d - 0.2); }
  // the car of the house stands beside it on a paved strip that runs to the street: nothing is parked at the kerb
  ct.drives = []; if (!vill) for (const l of pl.lots) { let best = null; for (const [u, v] of [[4.3, 0], [-4.3, 0], [0, 4.3], [0, -4.3]]) { const x = l.x + u, z = l.z + v, rot = u ? 0 : Math.PI / 2, f = { x, z, rot }; let ok = true; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const p = local(f, a * 0.95, b * 2.1); if (pl.lots.some((o) => Math.abs(o.x - p[0]) < 3.15 && Math.abs(o.z - p[1]) < 3.15) || heightAt(p[0], p[1]) < 0.6 || ct.fill.some((q) => Math.hypot(q.x - p[0], q.z - p[1]) < Math.max(q.w, q.d) / 2 + 0.4) || ct.streets.some((st) => { for (let i = 0; i < st.pts.length; i += 2) if (Math.hypot(st.pts[i] - p[0], st.pts[i + 1] - p[1]) < halfStreet(st.w) + 0.1) return true; return false; })) ok = false; }
      if (!ok) continue; for (const st of ct.streets) for (let i = 0; i < st.pts.length; i += 2) { const d = Math.hypot(st.pts[i] - x, st.pts[i + 1] - z); if (d < 8 && (!best || d < best.d)) best = { x, z, rot, d, tx: st.pts[i], tz: st.pts[i + 1] }; } }
    if (best && rng() < 0.7) { ct.drives.push(best); emit(rng() < 0.12 ? 'van' : 'car', best.x, best.z, best.rot + (rng() < 0.5 ? Math.PI : 0), { tint: carTint(), s: 0.92, rank: 0.04 + 0.4 * rng() }); } }
  // every house stands in a closed plot: a hedge or a wall at the distance the neighbours and the pavement allow, open where the path and the car go in.
  // From above this is what makes a row of houses a street: clear shapes side by side instead of boxes on a meadow
  { const lots = pl.lots, side = [[-1, 0], [1, 0], [0, -1], [0, 1]]; ct.plots = [];
    const near = (x, z) => { let b = null, m = 99; for (const st of ct.streets) for (let i = 0; i < st.pts.length; i += 2) { const d = Math.hypot(st.pts[i] - x, st.pts[i + 1] - z); if (d < m) { m = d; b = [st.pts[i], st.pts[i + 1]]; } } return [m, b]; };
    const ok = (l, x, z) => { if (heightAt(x, z) < 0.6) return false; const wi = wIdx(x, z); if (rDist[wi] < rHw[wi] + (rHw[wi] > 2.3 ? 0.4 : 0.8)) return false; for (const st of ct.streets) { const h = (vill ? halfRoad(st.w) + 0.75 : halfStreet(st.w)) + 0.2; for (let i = 0; i < st.pts.length; i += 2) if (Math.hypot(st.pts[i] - x, st.pts[i + 1] - z) < h) return false; }
      for (const o of lots) if (o !== l && Math.max(Math.abs(o.x - x), Math.abs(o.z - z)) < Math.max(3.4, Math.max(Math.abs(o.x - l.x), Math.abs(o.z - l.z)) / 2)) return false; for (const f of ct.fill) if (f.t === 'plaza' ? Math.hypot(f.x - x, f.z - z) < f.w / 1.7 + 0.3 : Math.hypot(f.x - x, f.z - z) < Math.min(f.w, f.d) / 2 + 0.4) return false; return true; };
    for (const l of lots) { const e0 = rng(), edge = vill ? (e0 < 0.65 ? 'gwall' : 'fence') : e0 < (dry || stony ? 0.35 : 0.5) ? 'hedge' : e0 < 0.75 ? 'fence' : 'gwall', car = ct.drives.find((q) => Math.hypot(q.x - l.x, q.z - l.z) < 4.6), d = side.map(([a, b]) => { const need = car && (a ? (car.x - l.x) * a > 3 : (car.z - l.z) * b > 3) ? 5.5 : 3.7; for (let q = vill ? 6.6 : 6.2; q >= need; q -= 0.5) { let n = 0; for (let t = -3; t <= 3; t += 1) if (ok(l, l.x + a * q + (a ? 0 : t), l.z + b * q + (b ? 0 : t))) n++; if (n === 7) return q; } return 0; });
      ct.plots.push({ l, d: d.map((q) => q || 3.3) }); const [, st] = near(l.x, l.z), cut = [[l.x, l.z, st[0], st[1]]]; if (car) cut.push([car.x, car.z, car.tx, car.tz]);
      const gate = (x, z) => cut.some(([a, b, c, e], i) => { const X = c - a, Z = e - b, t = clamp(((x - a) * X + (z - b) * Z) / (X * X + Z * Z || 1), 0, 1); return Math.hypot(a + X * t - x, b + Z * t - z) < (i ? 2.3 : 1.7); });
      side.forEach(([a, b], k) => { if (!d[k] || rng() < (vill ? 0.3 : 0.16)) return; const u0 = -(a ? d[2] || 3.3 : d[0] || 3.3), u1 = a ? d[3] || 3.3 : d[1] || 3.3, n = Math.round((u1 - u0) / 1), P = (u) => [a ? a * d[k] : u, a ? u : b * d[k]]; let from = -1; for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * (i + 0.5) / n, p = P(u), free = i < n && !gate(l.x + p[0], l.z + p[1]) && ok(l, l.x + p[0], l.z + p[1]); if (free) { if (from < 0) from = i; } else if (from >= 0) { if (i - from > 1) { const p0 = P(u0 + (u1 - u0) * from / n), p1 = P(u0 + (u1 - u0) * i / n); row(edge, l, p0[0], p0[1], p1[0], p1[1]); } from = -1; } } });
      // one or two small trees in the corner away from the street: enough to place the garden, not enough to hide anything
      for (const [i, j] of [[0, 2], [1, 2], [0, 3], [1, 3]].sort(() => rng() - 0.5).slice(0, vill ? 1 : 2)) { if (d[i] < 4.6 || d[j] < 4.6) continue; const x = l.x + (i ? 1 : -1) * (d[i] - 0.9), z = l.z + (j > 2 ? 1 : -1) * (d[j] - 0.9); if (gate(x, z) || (car && Math.hypot(car.x - x, car.z - z) < 2.8) || !ok(l, x, z)) continue; rng() < 0.6 ? tree(x, z, 0.42 + 0.16 * rng(), 0.05 + 0.5 * rng()) : bush(x, z); } } }
  for (const rd of ct.streets) { const p = rd.pts, m = p.length >> 1, hw = halfRoad(rd.w), js = ct.meets.flatMap((J) => J.arms.filter((r) => r[0] === rd).map((r) => [r[1], halfStreet(J.arms.find((o) => o[0] !== rd)[0].w)]));
    for (let i = 2; i < m - 2; i++) { const e = Math.min(99, ...js.map(([q, h]) => Math.abs(q - i) - h)); if (e < 0.6) continue; const tx0 = p[i * 2 + 2] - p[i * 2 - 2], tz0 = p[i * 2 + 3] - p[i * 2 - 1], tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl;
      for (const sd of [-1, 1]) { const ph = (i + (sd > 0 ? 10 : 0)) % 20, nx = -tz * sd, nz = tx * sd, q = [p[i * 2] + nx * (hw + 0.5), p[i * 2 + 1] + nz * (hw + 0.5)]; if (pl.lots.some((l) => Math.abs(l.x - q[0]) < 3.3 && Math.abs(l.z - q[1]) < 3.3)) continue;
        if (rd.w < 3.5) continue; if (ph === 2 && !(vill && sd > 0)) { emit('lamp', q[0], q[1], Math.atan2(tx * sd, tz * sd), { rank: 0.1 }); lamp(q[0] - nx * 0.6, q[1] - nz * 0.6, 10, WARM, 0.8); } else if (ph === 9 && !vill && sd * (far(q[0], q[1]) - H) >= 0 && rng() < 0.6) tree(q[0], q[1], 0.48 + 0.16 * rng(), 0.1 + 0.6 * rng()); } } }
  for (const l of pl.lots) { stamp(3, l.x, l.z, 6, 0.08); reserve(l.x, l.z, 3); } for (const f of ct.fill) reserve(f.x, f.z, Math.max(f.w, f.d) / 2);
  void F;
}
