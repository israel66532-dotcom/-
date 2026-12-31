// Units behind trees: a crown that stands between the camera and a unit the player sees thins out (world-decor.js draws it: W_VEIL).
// Here is only the choice of the units: ground units on the screen with a tall plant in front of them, at most as many as the shader looks at.
// Every one has a weight that eases in and out, so nothing pops when a unit appears, dies or gives up its place. A unit that the player loses from
// sight keeps the place where it was last seen while its weight runs out: the trees never tell where a hidden enemy went.
const EASE = .3;
export class Crowns {
  constructor(view) { this.v = view; this.m = new Map(); this.id = 0; }
  update(dt) {
    const v = this.v, C = v.world.crowns; if (!C || !v.K) return; const s = v.sim, P = v.cp, T = v.tgt, M = this.m, k = (dt > 0 ? Math.min(dt, .1) : 1 / 60) / EASE, id = ++this.id;      // while the game is paused the camera still moves
    const L = [];
    for (const e of s.ents) {
      if (e.dead || e.kind !== 'inf' && e.kind !== 'veh') continue; const o = v.obs.get(e.id); if (!o || !o.g.visible) continue;
      const p = o.g.position, r = e.kind === 'inf' ? 1.5 : e.r || 1.5; if (!v.inView(p, r)) continue;
      const dx = P.x - p.x, dz = P.z - p.z, h = Math.hypot(dx, dz) || 1, dy = Math.max(1, P.y - p.y);
      if (C.before(p.x, p.y, p.z, dx / h, dz / h, dy / h, r)) L.push([(p.x - T.x) ** 2 + (p.z - T.z) ** 2 - (M.has(e.id) ? 60 : 0), e.id, p, r]);
    }
    if (L.length > C.max) { L.sort((a, b) => a[0] - b[0]); L.length = C.max; }
    for (const [, i, p, r] of L) { let q = M.get(i); if (!q) { if (M.size >= C.max) continue; M.set(i, q = { w: 0 }); } q.id = id; q.x = p.x; q.y = p.y; q.z = p.z; q.r = r; }
    let n = 0;
    for (const [i, q] of M) { q.w = q.id === id ? Math.min(1, q.w + k) : q.w - k; if (q.w <= 0) { M.delete(i); continue; } C.set(n++, q.x, q.y, q.z, q.r, q.w * q.w * (3 - 2 * q.w)); }
    C.count.value = n;
  }
}
