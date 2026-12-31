// The skeleton of a soldier: poses, the walk and the run of a downloaded squad model, and the place of every bone for one man.
// Plain arrays, no three.js (the asset pipeline checks its files with the same code).
// A bone's turn is stored against its parent, with the mesh as it lies in the file as zero. Bone 0 (hip), the rifle and the heavy
// weapon also have a place of their own: t = [hip, rifle (seen from the chest), heavy weapon (seen from the ground)].
export function readRig(h) {
  const nb = h.b.length, step = nb * 4 + 9, s = atob(h.data), D = new DataView(new ArrayBuffer(s.length)); for (let i = 0; i < s.length; i++) D.setUint8(i, s.charCodeAt(i));
  const n = s.length / 2 / step, q = new Float32Array(n * nb * 4), t = new Float32Array(n * 9), r = new Float32Array(nb * 3);
  for (let f = 0, i = 0; f < n; f++) { for (let k = 0; k < nb * 4; k++, i += 2) q[f * nb * 4 + k] = D.getInt16(i, true) / 32767; for (let k = 0; k < 9; k++, i += 2) t[f * 9 + k] = D.getInt16(i, true) / 32767 * h.ts; }
  h.r.forEach((v, i) => r.set(v, i * 3)); const pose = {}, set = {}; h.poses.forEach((p, i) => { pose[p] = i; set[p] = h.poseSet[i]; });
  return { nb, nq: nb * 4, parent: Int8Array.from(h.p), r, q, t, pose, set, walk: h.clips.walk, run: h.clips.run, chest: h.b.indexOf('chest'), head: h.b.indexOf('head'), toes: ['lToeBase', 'rToeBase'].map(b => h.b.indexOf(b)), arms: ['lUpperarm', 'rUpperarm'].map(b => h.b.indexOf(b)), gun: h.b.indexOf('gun'), heavy: h.b.indexOf('heavy') };
}
/** Q, T <- between a (arrays, first frame) and b */
export function mixPose(Q, T, qa, ta, a, qb, tb, b, k, nq) {
  let i = a * nq, j = b * nq; const u = 1 - k;
  for (let o = 0; o < nq; o += 4, i += 4, j += 4) {
    const d = qa[i] * qb[j] + qa[i + 1] * qb[j + 1] + qa[i + 2] * qb[j + 2] + qa[i + 3] * qb[j + 3], v = d < 0 ? -k : k;
    const x = qa[i] * u + qb[j] * v, y = qa[i + 1] * u + qb[j + 1] * v, z = qa[i + 2] * u + qb[j + 2] * v, w = qa[i + 3] * u + qb[j + 3] * v, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
    Q[o] = x * l; Q[o + 1] = y * l; Q[o + 2] = z * l; Q[o + 3] = w * l;
  }
  i = a * 9; j = b * 9; for (let o = 0; o < 9; o++) T[o] = ta[i + o] * u + tb[j + o] * k;
}
/** a frame of a clip at phase 0..1 */
export function clipPose(R, Q, T, c, ph) { const f = (ph - Math.floor(ph)) * c.n, a = f | 0, k = f - a; mixPose(Q, T, R.q, R.t, c.at + a % c.n, R.q, R.t, c.at + (a + 1) % c.n, k, R.nq); }
const W = new Float32Array(64 * 4), P = new Float32Array(64 * 3);
/** writes 8 numbers per bone from out[o]: turn (x, y, z, w), then what to add after it (x, y, z) and the size. gun, heavy: size of the weapons, 0 hides them.
 *  sway: small extra nod of the chest (breathing) */
export function solve(R, Q, T, gun, heavy, sway, out, o) {
  const nb = R.nb, r = R.r, par = R.parent;
  for (let b = 0; b < nb; b++) {
    const i = b * 4, j = b * 3, p = par[b]; let x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3], tx, ty, tz;
    if (sway && b === R.chest) { const X = x + sway * w, Y0 = y - sway * z, Z0 = z + sway * y, W0 = w - sway * x; x = X; y = Y0; z = Z0; w = W0; }
    if (p < 0) { const k = b ? 6 : 0; tx = T[k]; ty = T[k + 1]; tz = T[k + 2]; }
    else {
      const a = p * 4, px = W[a], py = W[a + 1], pz = W[a + 2], pw = W[a + 3], c = p * 3, g = b === R.gun, ox = g ? T[3] : r[j] - r[c], oy = g ? T[4] : r[j + 1] - r[c + 1], oz = g ? T[5] : r[j + 2] - r[c + 2];
      const ax = 2 * (py * oz - pz * oy), ay = 2 * (pz * ox - px * oz), az = 2 * (px * oy - py * ox);
      tx = P[c] + ox + pw * ax + py * az - pz * ay; ty = P[c + 1] + oy + pw * ay + pz * ax - px * az; tz = P[c + 2] + oz + pw * az + px * ay - py * ax;
      const X = pw * x + px * w + py * z - pz * y, Y = pw * y - px * z + py * w + pz * x, Z = pw * z + px * y - py * x + pz * w, V = pw * w - px * x - py * y - pz * z; x = X; y = Y; z = Z; w = V;
    }
    W[i] = x; W[i + 1] = y; W[i + 2] = z; W[i + 3] = w; P[j] = tx; P[j + 1] = ty; P[j + 2] = tz;
    const s = b === R.gun ? gun : b === R.heavy ? heavy : 1, rx = r[j], ry = r[j + 1], rz = r[j + 2], ax = 2 * (y * rz - z * ry), ay = 2 * (z * rx - x * rz), az = 2 * (x * ry - y * rx), e = o + b * 8;
    out[e] = x; out[e + 1] = y; out[e + 2] = z; out[e + 3] = w;
    out[e + 4] = tx - s * (rx + w * ax + y * az - z * ay); out[e + 5] = ty - s * (ry + w * ay + z * ax - x * az); out[e + 6] = tz - s * (rz + w * az + x * ay - y * ax); out[e + 7] = s;
  }
}
/** the mesh (position, normal, four bones and weights a vertex) put into the pose that solve() wrote -> { position, normal } */
export function skin(pos, nrm, jnt, wgt, M, nScale = 1) {
  const n = pos.length / 3, A = new Float32Array(n * 3), B = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) {
    const g = wgt[v * 4 + k]; if (!g) continue; const e = jnt[v * 4 + k] * 8, x = M[e], y = M[e + 1], z = M[e + 2], w = M[e + 3], s = M[e + 7], h = g / 255;
    for (const [S, D, m, q] of [[pos, A, s, 1], [nrm, B, nScale, 0]]) { const a = S[v * 3], b = S[v * 3 + 1], c = S[v * 3 + 2], ax = 2 * (y * c - z * b), ay = 2 * (z * a - x * c), az = 2 * (x * b - y * a); D[v * 3] += h * (m * (a + w * ax + y * az - z * ay) + q * M[e + 4]); D[v * 3 + 1] += h * (m * (b + w * ay + z * ax - x * az) + q * M[e + 5]); D[v * 3 + 2] += h * (m * (c + w * az + x * ay - y * ax) + q * M[e + 6]); }
  }
  return { position: A, normal: B };
}
