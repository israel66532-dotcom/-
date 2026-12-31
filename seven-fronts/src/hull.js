// How long and wide the vehicles are as drawn, for the rules: nobody stands or drives in the picture of another one. Plain numbers, checked against the
// model files by test/traffic.mjs. World units from the middle of the vehicle.
const T = {      // hull ahead of the middle, behind it, half the width (turret included), and how far the gun reaches ahead
  d9: [2.8, 2.65, 2.26, 0], truck: [3.25, 3.35, 1.33, 0], namer: [3.8, 3.8, 1.77, 0], merkava: [3.8, 3.87, 2.08, 5.75], roem: [2.9, 3.45, 1.8, 6.36], lahak: [3.25, 3.6, 1.33, 0], puma: [5.57, 3.8, 2.34, 0],
  jeep: [3.2, 3.55, 1.35, 0], ew: [3.25, 3.35, 1.5, 0], abrams: [3.8, 3.75, 1.75, 6.52], moto: [1.65, 2.4, .85, 0], technical: [2.8, 2.8, 1.23, 0], bmp: [3.55, 3.15, 1.51, 0], t72: [3.15, 3.15, 1.66, 6.2],
  t62: [3.72, 2.85, 1.75, 5.38], shilka: [3.1, 3.42, 1.54, 0], carbomb: [2.6, 3.1, 1.05, 0], grad: [3.4, 3.55, 1.3, 0],
};
// seen from high above the units are drawn up to an eighth larger (View.grow): a little air on every side
const AIR = .3, SIDE = .2, H = new Map();
/** { f, b: ahead and behind, l: half the length, m: the middle of the hull ahead of the middle of the vehicle, w: half the width, R: farthest corner, nose: with the gun } */
export function hull(d) {
  let h = H.get(d); if (h) return h; const q = T[d.model || d.k] || T[d.k] || [d.r * 1.3, d.r * 1.3, d.r * .75, 0], f = q[0] + AIR, b = q[1] + AIR, w = q[2] + SIDE;
  H.set(d, h = { f, b, l: (f + b) / 2, m: (f - b) / 2, w, R: Math.hypot(Math.max(f, b), w), nose: Math.max(f, q[3] + .1) }); return h;
}
/** Two hulls in one another: the shortest way out for a, written to OUT; false when they are clear of each other. */
export const OUT = [0, 0];
export function meet(a, b, A = hull(a.def), B = hull(b.def)) {
  const s = Math.sin(a.h), c = Math.cos(a.h), S = Math.sin(b.h), C = Math.cos(b.h), dx = a.x + s * A.m - b.x - S * B.m, dz = a.z + c * A.m - b.z - C * B.m, p = Math.abs(s * S + c * C), q = Math.abs(s * C - c * S); let o, best, x, z, d;
  d = dx * s + dz * c; o = A.l + B.l * p + B.w * q - Math.abs(d); if (o <= 0) return false; best = o; x = d < 0 ? -s : s; z = d < 0 ? -c : c;
  d = dx * c - dz * s; o = A.w + B.l * q + B.w * p - Math.abs(d); if (o <= 0) return false; if (o < best) { best = o; x = d < 0 ? -c : c; z = d < 0 ? s : -s; }
  d = dx * S + dz * C; o = B.l + A.l * p + A.w * q - Math.abs(d); if (o <= 0) return false; if (o < best) { best = o; x = d < 0 ? -S : S; z = d < 0 ? -C : C; }
  d = dx * C - dz * S; o = B.w + A.l * q + A.w * p - Math.abs(d); if (o <= 0) return false; if (o < best) { best = o; x = d < 0 ? -C : C; z = d < 0 ? S : -S; }
  OUT[0] = x * best; OUT[1] = z * best; return true;
}
