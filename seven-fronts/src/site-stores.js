// What lies and walks beside a building site, ours or theirs: sand, blocks and steel that are used up while the walls grow, so the stage can be read from
// far above, and at our sites a few engineers who carry on with it (the other side has a crew of its own, src/foe-works.js). Only a picture: the simulation
// knows nothing of it. Places come from the number of the building, so they are the same after loading.
import * as THREE from 'three';
import { muster, drill } from './men.js';
import { known } from './foe-works.js';
const WHITE = new THREE.Color(1, 1, 1), HEAPS = [['hsand', .96, 1.25], ['hblock', .84, 1.15], ['hsteel', .55, 1.1]];      // model, how far the building is when it has been used up, size
const frac = (id, i) => Math.abs(Math.sin(id * 12.9898 + i * 78.233) * 43758.5453) % 1;

function lay(v, e) {
  const [w, d] = e.def.s, a = w / 2 + 2.2, b = d / 2 + 2.2, s = v.sim, L = [[w * .28, b], [a, d * .24], [a, -d * .3], [-w * .24, b], [w * .3, -b], [-a, d * .25], [-a, -d * .3], [-w * .3, -b]], heaps = [], all = s.ents.filter(o => o.isB && o !== e && !o.dead);
  for (const [x, z] of L) { if (heaps.length > 2) break; const X = e.x + x, Z = e.z + z; if (!s.nav.free(X, Z) || all.some(o => Math.abs(o.x - X) < o.def.s[0] / 2 + 1.6 && Math.abs(o.z - Z) < o.def.s[1] / 2 + 1.6)) continue; const [k, end, size] = HEAPS[heaps.length], rm = v.bmodel(k, e.pal), o = v.spawn(rm), g = new THREE.Group(); g.add(o.g); g.position.set(X, v.world.heightAt(X, Z), Z); g.rotation.y = (Math.abs(x) > w / 2 ? Math.PI / 2 : 0) + (frac(e.id, heaps.length) - .5) * .7; v.world.clearDecor?.(X, Z, 2.4); heaps.push({ g, rm, body: o, lod: 1, end, size, k: 1 }); }
  return { heaps, men: null, out: 0 };
}
// three men between the stores and the wall: they walk, work for a while, walk back. When the building stands they go inside
function crew(v, e, S, f, dt) {
  if (!S.men) { if (f < .01 || f >= 1 || !S.heaps.length) return; const rm = v.rmodel('engineer', e.pal); if (!rm.pose) return; const p = S.heaps[0].g.position, m = { id: e.id * 11 + 3, def: { sp: 3 }, x: p.x + 1.5, z: p.z + 1.8, y: 0, h: 0, hp: 1, mhp: 1, sp: 0, kind: 'inf' }, q = muster(m, rm.pose), g = new THREE.Group(); S.men = { g, rm, e: m, squad: q, men: q.men, lod: 1, n: 0, wait: 2, to: null }; }
  const M = S.men, m = M.e, [w, d] = e.def.s; if (M.gone) return;
  if (!M.to && ((M.wait -= dt) < 0 || f >= 1)) {
    if (f >= 1) M.to = [e.x + w * .1, e.z + d / 2 - .4]; else { const h = S.heaps[M.n++ % S.heaps.length].g.position, wall = M.n & 1, k = wall ? .82 : 1.12, x = h.x - e.x, z = h.z - e.z; M.to = [e.x + x * k + (Math.abs(x) > w / 2 ? 0 : (frac(e.id, M.n) - .5) * w * .3 + (wall ? 0 : 2.4)), e.z + z * k + (Math.abs(x) > w / 2 ? (frac(e.id, M.n) - .5) * d * .3 + (wall ? 0 : 2.4) : 0)]; }
  }
  if (M.to) { const x = M.to[0] - m.x, z = M.to[1] - m.z, l = Math.hypot(x, z), st = 2.6 * dt; m.sp = 2.6; m.h = Math.atan2(x, z); if (l <= st || l < .1) { [m.x, m.z] = M.to; M.to = null; m.sp = 0; M.wait = 4 + frac(e.id, M.n + 9) * 5; m.h = Math.atan2(e.x - m.x, e.z - m.z); if (f >= 1) M.gone = true; } else { m.x += x / l * st; m.z += z / l * st; } }
  m.y = v.world.heightAt(m.x, m.z); M.g.position.set(m.x, m.y, m.z); if (!v.inView(M.g.position, 4)) return; drill(M.squad, m, M.rm.pose, dt, v.ground, v.frame); const k = v.grow(M.g.position, 1); for (const q of M.men) q.big = k; v.draw(M, M.rm.tint);
}
/** once a frame for a visible army building that is not finished, and a little longer; o: what the view keeps for it */
export function stores(v, e, o, dt) {
  const f = known(e); if (!o.stores) { if (f >= 1) return; o.stores = lay(v, e); } const S = o.stores; let left = 0;
  for (const h of S.heaps) { const to = Math.max(0, 1 - f / h.end); h.k += (to - h.k) * Math.min(1, dt * 1.5); if (h.k < .02) continue; left = 1; const q = Math.cbrt(h.k); h.g.scale.set(h.size * (.35 + .65 * q), h.size * Math.min(1, h.k * 1.15 + .04 * q), h.size * (.35 + .65 * q)); v.draw(h, WHITE); }
  if (e.team === 0) crew(v, e, S, f, dt); if (f >= 1 && !left && (!S.men || S.men.gone)) o.stores = null;
}
