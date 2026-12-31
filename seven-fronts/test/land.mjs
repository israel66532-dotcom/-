// The land of every map: hills are where they belong, and nobody is cut off by them. node test/land.mjs [maps]
import { realWorld } from './terrain.mjs'; import { Nav } from '../src/nav.js'; import { MISSIONS } from '../src/data.js';
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t); };
for (const m of MISSIONS.filter(q => !process.argv[2] || process.argv[2].includes(q.id))) {
  const w = realWorld(m.id)(), n = new Nav(w.land, w.sea, m.size), N = m.size / 2, at = (x, z) => (z / 2 | 0) * N + (x / 2 | 0);
  const T = [...m.foes.map(f => [f.x, f.z]), ...(m.towns || []), ...(m.vill || []), ...(m.piles || []), ...(m.edge || [])]; let lost = 0, len = 0;
  for (const [x, z] of T) { const p = n.path(...m.player, x, z); if (!p || p.partial) lost++; else { let l = 0, [a, b] = m.player; for (const q of p) { l += Math.hypot(q[0] - a, q[1] - b); [a, b] = q; } len += l; } }
  ok(!lost, `${m.id}: ${T.length} places reached, mean way ${(len / (T.length - lost)).toFixed(0)}`);
  const seen = new Uint8Array(N * N), st = [at(...m.player)]; let all = 0, got = 0; seen[st[0]] = 1; while (st.length) { const c = st.pop(), x = c % N; got++; for (const q of [x ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (q >= 0 && q < N * N && w.land[q] && !seen[q]) { seen[q] = 1; st.push(q); } } for (const v of w.land) all += v;
  ok(got === all, `${m.id}: no pocket without a way (${got} of ${all} cells)`);
  if (m.id === 'isr') {
    const mean = (x0, x1, z0, z1) => { let s = 0, k = 0; for (let z = z0; z < z1; z += 3) for (let x = x0; x < x1; x += 3) { const h = w.heightAt(x, z); if (h > .3) { s += h; k++; } } return s / k; };
    const ridge = mean(400, 465, 250, 560), plain = mean(290, 350, 280, 380), valley = mean(498, 512, 250, 390); ok(ridge > plain + 7 && ridge > valley + 8, `isr: the ridge ${ridge.toFixed(1)} stands over the coastal plain ${plain.toFixed(1)} and the Jordan valley ${valley.toFixed(1)}`);
  }
}
if (bad) { console.log(bad, 'failed'); process.exit(1); } console.log('land ok');
