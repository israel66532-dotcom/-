// The borders between the sides: one source for the rules (src/sim.js), the ground and its fences (src/world*.js) and the maps.
// borders(mission) -> null | { lines: [{ id, foe, pts: [[x, z], ...], gates: [{ x, z, yaw, w, nx, nz, road }] }], seal, side(x, z) }
//   lines: straight from point to point, exactly as given: this is where the ground is closed. The ends lie in the sea, on the edge of the
//          map or on a quiet frontier that nobody crosses.
//   gates: x, z on the line; yaw: rotation about y that turns the +x axis along the fence; w: opening along the fence;
//          nx, nz: unit vector across the fence, towards our side; road: a road to lay through this gate, [[x, z], ...] (absent: the road net
//          of the map already crosses here).
//   seal:  polylines that close the way round the end of a line across a quiet frontier. For navigation only: nothing is drawn there.
//   side:  'il' | 'gaza' | 'leb' | 'syr' | null (sea is not told apart; null: quiet neighbours)
// The fence can be neither crossed nor destroyed by ground units. Everything that flies is free. Judea and Samaria have no line at all.
import { ISRAEL } from './israel.js';
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [e, f] = P[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; };

const W = 10, DEF = {
  gaza: { lines: [{ id: 'gaza', foe: 'gaza', pts: [[153, -2], [153, 60], [151, 86], [151, 168], [153, 194], [153, 242]],
    gates: [[151, 94.4], [151, 126, [[96, 126], [118, 128], [151, 126], [172, 127], [184, 128]]], [151, 158]] }], far: [[-9, 242], [-9, -2]] },
  leb: { lines: [{ id: 'lebanon', foe: 'leb', pts: [[18, 140], [84, 138], [112, 128], [148, 127], [154, 138], [155, 152.6], [178, 156], [242, 150]],
    gates: [[90, 135.9, [[89, 119], [90, 136], [92, 158], [94, 182]]], [140, 127.2], [164, 153.8]] }], far: [[242, -9], [-9, -9], [-9, 140]] },
  syr: { lines: [{ id: 'syria', foe: 'syr', pts: [[127, -2], [127, 150], [123, 172], [123, 242]],
    gates: [[127, 82, [[70, 86], [98, 84], [127, 82], [146, 84]]], [127, 126.6], [123, 198, [[74, 170], [98, 188], [123, 198], [146, 194], [166, 172]]]] }], far: [[249, 242], [249, -2]] },
};
const ISR = {
  lines: [
    { id: 'lebanon', foe: 'leb', pts: [[350, 138], [408, 138], [425, 121], [462, 119], [482, 117], [500, 104], [514, 92], [530, 90], [546, 96], [592, 97], [607, 102], [615, 112]], gates: [[401, 138.4], [489, 112.7], [523, 91]] },
    { id: 'syria', foe: 'syr', pts: [[615, 112], [615, 206], [602, 213], [574, 217], [538, 218]], gates: [[615, 151], [615, 198]] },
    { id: 'gaza', foe: 'gaza', pts: [[172, 420], [167, 440], [167, 470], [171, 492], [167, 509], [136, 534], [112, 554]], gates: [[169.5, 484, [[153, 472], [169.5, 484], [184, 494], [187, 507]]], [169, 501.4], [146, 523]] },
  ],
  seal: [[[538, 218], [545, 272], [722, 284]], [[112, 554], [60, 566], [-4, 566]]],
};
const nearest = (pts, x, z) => { let b = null, bd = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(x - X, z - Z); if (d < bd) { bd = d; const l = Math.hypot(dx, dz) || 1; b = { x: X, z: Z, tx: dx / l, tz: dz / l, d }; } } return b; };
/** distance from x, z to the nearest border line: { d, x, z, tx, tz, line } */
export function toBorder(B, x, z) { let b = null; for (const line of B.lines) { const q = nearest(line.pts, x, z); if (!b || q.d < b.d) b = { ...q, line }; } return b; }

// the small maps are written down at 240 and played at 360: lines, gates and gate roads move, the opening of a gate keeps its width
const widen = (d, k) => { const p = q => [q[0] * k, q[1] * k]; return { lines: d.lines.map(l => ({ ...l, pts: l.pts.map(p), gates: l.gates.map(([x, z, r]) => [x * k, z * k, r && r.map(p)]) })), far: d.far.map(p) }; };
const memo = {};
export function borders(mission) {
  const id = mission?.id; if (memo[id] !== undefined) return memo[id]; const src = id === 'isr' ? ISR : DEF[id] && widen(DEF[id], mission.wide || 1); if (!src) return memo[id] = null;
  let side;
  if (id === 'isr') {
    const [L, S, G] = src.lines.map(l => l.pts), J = ISRAEL.borders, e = 740;
    const leb = [...L, [628, 0], [628, -20], [340, -20], [360, 138]], syr = [...S, ...src.seal[0].slice(1), [e, 284], [e, -20], [628, -20], [628, 0]], gaza = [...G, ...src.seal[1].slice(1), [-20, 566], [-20, 424]];
    const jordan = [[538, 218], ...J.jordan.slice(1), [J.jordan[J.jordan.length - 1][0] + 8, e], [e, e], [e, 218]], egypt = [...J.egypt, [-20, 500], [-20, e], [J.egypt[0][0], e]];
    const home = [...ISRAEL.cities.map(c => [c[1], c[2], 54]), ...ISRAEL.yosh.towns.map(c => [c[1], c[2], 54]), ...(mission.econ || []).map(e => [e.x, e.z, 26])];   // our towns and plants reach over the simplified quiet borders
    side = (x, z) => inside(leb, x, z) ? 'leb' : inside(syr, x, z) ? x < 615 && z > 218 || z > 262 ? null : 'syr' : inside(gaza, x, z) ? inside(egypt, x, z) && z > 530 ? null : 'gaza' : (inside(jordan, x, z) || inside(egypt, x, z)) && !home.some(h => Math.hypot(h[0] - x, h[1] - z) < h[2]) ? null : 'il';
  } else { const P = [...src.lines[0].pts, ...src.far], foe = src.lines[0].foe; side = (x, z) => inside(P, x, z) ? foe : 'il'; }
  const lines = src.lines.map(l => ({ id: l.id, foe: l.foe, pts: l.pts, gates: l.gates.map(([gx, gz, road]) => {
    const q = nearest(l.pts, gx, gz); let nx = -q.tz, nz = q.tx; if (side(q.x + nx * 3, q.z + nz * 3) !== 'il') { nx = -nx; nz = -nz; }
    return { x: +q.x.toFixed(2), z: +q.z.toFixed(2), yaw: Math.atan2(-q.tz, q.tx), w: W, nx, nz, ...(road && { road }) };
  }) }));
  return memo[id] = { lines, seal: src.seal || [], side };
}
