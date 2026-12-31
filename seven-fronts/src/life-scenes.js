// What an answer to a card (src/society.js) looks like on the map: buses at the kerb, people with bags or crates between a bus and a door.
// Only a picture. The rules put { k, x, z, c, t0, until } into sim.econ.soc.scenes; the place on the nearest open road is looked for here.
// The army and the civil world stay apart: the buses stop on the road before the fence, at a small booth, and nobody walks into the base.
const hyp = Math.hypot, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random;
const COACH = [[1, 1, 1], [.95, .97, 1]];

/** x: what life-town.js lends: { sim, live, group, groups, who, wake, free, hit, H, inBase, dry, shelterAt, things, folk, at, bus(p), clearDecor } */
export function createScenes(x) {
  const { sim, live, group, groups, who, H } = x, shows = new Map(), forts = new Set();
  const on = (e, s, o) => { s = clamp(s, 0, e.len); let i = 1; while (i < e.D.length - 1 && e.D[i] < s) i++; const p = e.pts[i - 1], q = e.pts[i], l = e.D[i] - e.D[i - 1] || 1, k = (s - e.D[i - 1]) / l, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; return [p[0] + (q[0] - p[0]) * k - dz * o, p[1] + (q[1] - p[1]) * k + dx * o, Math.atan2(dx, dz)]; };
  /** the nearest stretch of road with open ground beside it: seen from the usual side the people stand in front of the buses, not behind them */
  function spot(X, Z, deep, reach, street) {
    let b = null, bv = 1e9; for (const e of live) { if (e.len < 30 || hyp(e.x - X, e.z - Z) > reach + e.len / 2 || !street && e.k === 'street') continue;
      for (let s = 13; s < e.len - 13; s += 3) { const p = on(e, s, 0), d = hyp(p[0] - X, p[1] - Z); if (d > reach || d > bv + 14) continue; if (e.cut && s > e.cut[0] - 12 && s < e.cut[1] + 12) continue;
        for (const sd of [1, -1]) { let v = d, o = e.w / 2; for (let a = -10; a <= 10 && v < bv; a += 5) for (let q = o + 1.4; q < o + deep; q += 2.6) { const g = on(e, s + a, q * sd); if (!x.free(g[0], g[1], .5) || Math.abs(H(g[0], g[1]) - H(p[0], p[1])) > 1.3) v += Math.abs(a) < 6 ? 9 : 4; }
          const n = on(e, s, sd * 5); v += (n[0] - p[0] + n[1] - p[1]) > 0 ? 0 : 8; if (v < bv) { bv = v; b = { e, s, sd }; } } } }
    return b;
  }
  const put = (g, p, pose, kind, o, face) => who(g, p[0] - g.x, p[1] - g.z, face ?? R() * 6.28, pose, kind, o);
  function make(q) {
    const S = { q, buses: [], props: [], g: null, flow: null }; if (q.k === 'forts') { fort(q); return S; }
    const town = q.k === 'leave', b = spot(q.x, q.z, town ? 7 : 11, town ? 60 : 95, town || q.k === 'help'); if (!b) return S; const { e, s, sd } = b, w = e.w / 2, P = (a, o) => on(e, s + a, (w + o) * sd), c = P(0, 5), g = S.g = group('scene', c[0], c[1], { keep: true });
    // buses stand on the shoulder, half off the road; they come and go along it
    const back = sd > 0 ? 1 : -1; for (const a of [-5.2, 5.2]) S.buses.push({ a: s + a, o: (w + .5) * sd, e, dir: back, k: 'bus', c: COACH[S.buses.length] }); const door = P(2.2, 2.1), out = P(-1, 2.6);
    if (q.k === 'help') { // crates from the bus to the place where hands are needed
      const L = [door, P(1.4, 5), P(-2, 8.6)]; for (let i = 0; i < 9; i++) put(g, door, 'stream', i % 5 === 4 ? 'kid' : 'town', { way: L, back: true, n: i / 9, load: i % 2 ? 'crate' : 'crate2' }); for (let i = 0; i < 8; i++) { const p = P(-6 + i * 1.5, 8 + (i % 3) * 1.3); put(g, p, 'work', 'town', null, p[2] + PI / 2 * sd + (i % 2 ? .5 : -.4)); } for (let i = 0; i < 6; i++) { const p = P(-4.4 + (i % 3) * 1.1, 9.8 + (i / 3 | 0) * 1.05); S.props.push([i % 2 ? 'crate' : 'crate2', p[0], p[1], p[2] + i, 0]); } S.props.push(['crate', ...P(-3.8, 9.9).slice(0, 2), .4, .55]);
    } else if (town) { // people of the town with their bags; the same buses bring them back at the end
      const L = [P(-3, 7), P(1.6, 5.4), door]; for (let i = 0; i < 13; i++) put(g, L[0], 'stream', i % 4 === 3 ? 'kid' : 'town', { way: L, n: i / 13, load: i % 3 ? 'bag' : '' }); for (let i = 0; i < 5; i++) put(g, P(-7 + i * 1.1, 4.6 + (i % 2)), 'talk', i === 2 ? 'kid' : 'town', { load: i % 2 ? 'bag' : '' });
    } else { // the booth beside the road; its sign says what it is
      const h = P(-1.5, 9.4), f = h[2] + (sd > 0 ? -PI / 2 : PI / 2), fx = Math.sin(f), fz = Math.cos(f), new1 = q.k === 'intake'; x.clearDecor?.(h[0], h[1], 4); S.props.push(['booth', h[0], h[1], f, 0]); S.sign = [h[0] + fx * 1.75, h[1] + fz * 1.75, f, new1 ? 'intake' : 'collect']; const gateway = [h[0] + fx * 1.5, h[1] + fz * 1.5], step = [h[0] + fx * 3, h[1] + fz * 3];
      const kind = i => !new1 ? 'army' : ['town', 'haredi', 'town', 'kippa', 'town', 'haredi', 'kippa', 'town'][i % 8], into = [door, step, gateway]; if (q.k === 'home') into.reverse();
      if (new1) { // a line before the door that moves up, everybody alike; two soldiers welcome them
        for (let i = 0; i < 8; i++) put(g, door, 'stream', kind(i), { way: into, n: i / 8, load: 'bag', men: true }); for (let i = 0; i < 9; i++) { const p = P(3.4 + i * 1.02, 6.9 + (i % 2) * .16); put(g, p, 'line', kind(i + 1), { load: 'bag', men: true }, p[2] + PI); } for (const a of [-3.1, .3]) { const p = [step[0] + Math.sin(f + PI / 2) * a, step[1] + Math.cos(f + PI / 2) * a]; put(g, p, 'talk', 'army', null, f); } }
      else { for (let i = 0; i < 10; i++) put(g, into[0], 'stream', kind(i), { way: into, n: i / 10, load: 'bag' }); }
      if (q.k === 'stay' || q.k === 'home') for (let i = 0; i < 3; i++) { const p = P(4.5 + i * 2.6, 5.4 + (i % 2) * 1.6); put(g, p, 'talk', 'army', { load: 'bag' }, 0); put(g, [p[0] + .75, p[1] + .3], 'talk', 'town', null, -PI / 2); put(g, [p[0] + .1, p[1] + .95], 'talk', 'kid', null, PI); }
    }
    return S;
  }
  // more shelters beside the houses: they stay, and people run to them like to all the others
  function fort(q) { if (forts.has(q.c)) return; forts.add(q.c); let n = 0; const st = live.filter(e => e.k === 'street' && hyp(e.x - q.x, e.z - q.z) < 46); for (let i = 0; i < 400 && n < 6 && st.length; i++) { const e = st[i % st.length], sd = i & 1 ? 1 : -1, p = on(e, (i * 7.3) % e.len, sd * (Math.max(e.hs || 0, e.w / 2) + 1.8)); if (x.free(p[0], p[1], 2.2) && !x.shelters.some(s => hyp(s.x - p[0], s.z - p[1]) < 9)) { x.shelterAt(p[0], p[1], p[2] + (sd > 0 ? -PI / 2 : PI / 2)); n++; } } }
  function end(S) { const g = S.g; if (!g) return; for (const f of g.list || []) { if (f.st === 'in' || f.hid) f.off = true; else if (f.st !== 'run' && f.st !== 'lie') { f.st = 'leave'; f.door = null; f.leg = 0; f.t = 0; } else f.gone = true; } g.defs = []; g.list = null; groups.splice(groups.indexOf(g), 1); }

  /** is this town empty for the moment? then nobody stands in its squares */
  const away = (X, Z) => { const S = sim.econ?.soc, c = S && S.outT > sim.t && sim.t > S.outT - 280 && sim.m.cities[S.outC]; return !!c && hyp(c.x - X, c.z - Z) < 62; };
  function look() {
    const L = sim.econ?.soc?.scenes; if (!L) return; for (const q of L) if (!shows.has(q.id)) shows.set(q.id, make(q)); for (const [id, S] of shows) if (!L.some(q => q.id === id)) { end(S); shows.delete(id); }
    for (const S of shows.values()) if (S.g) { const t = sim.t - S.q.t0, left = S.q.until - sim.t, quiet = S.q.k === 'leave' && t > 84 && left > 60; S.home = S.q.k === 'leave' && left <= 60; S.quiet = quiet; S.g.shut = quiet; if (quiet && S.g.list) { for (const f of S.g.list) f.off = true; S.g.list = null; } for (const f of S.g.list || []) f.rev = S.home; }
  }
  /** one step of somebody who goes along a way, from a door to a bus or the other way, again and again */
  function stream(f, dt, go) {
    const d = f.d, W = f.rev ? [...d.way].reverse() : d.way, L = W.slice(1).map((p, i) => hyp(p[0] - W[i][0], p[1] - W[i][1])), all = L.reduce((a, b) => a + b, 0), one = all * (d.back ? 2 : 1) + 5; if (f.u === undefined) { f.u = d.n * one; f.jump = true; } f.u = (f.u + dt * 1.25) % one; f.hid = f.u > one - 5;
    let u = d.back && f.u > all ? Math.max(0, 2 * all - f.u) : Math.min(all, f.u), i = 0; f.full = !(d.back && f.u > all); while (i < L.length - 1 && u > L[i]) u -= L[i++]; const k = u / (L[i] || 1), X = W[i][0] + (W[i + 1][0] - W[i][0]) * k, Z = W[i][1] + (W[i + 1][1] - W[i][1]) * k; if (f.hid || f.jump) { f.x = X; f.z = Z; f.jump = f.hid; f.sp = 0; return; } if (go(f, X, Z, 1.7, dt) > 1.5) f.u -= dt * 1.25;
  }
  function draw(t, seen) {
    for (const S of shows.values()) { if (!S.g || !seen(S.g.x, S.g.z, 26)) continue; const a = sim.t - S.q.t0, left = S.q.until - sim.t, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
      let far = (1 - ease(a / 7)) * -46 + ease((9 - left) / 9) * 60; if (S.q.k === 'leave') { if (left > 70) far += ease((a - 76) / 9) * 60; else if (left > 60) far = (1 - ease((70 - left) / 9)) * -46; } const gone = S.quiet && a > 88 && left > 70;
      if (!gone) for (const b of S.buses) { const s = b.a + far * b.dir; if (s < 3 || s > b.e.len - 3) continue; const p = on(b.e, s, b.o); x.bus({ x: p[0], z: p[1], h: p[2] + (b.dir > 0 ? 0 : PI), k: 'bus', c: b.c }); }
      for (const [k, X, Z, h, y] of S.props) x.things(k, x.at(X, H(X, Z) - .05 + (y || 0), Z, h)); if (S.sign) { const [X, Z, h, k] = S.sign; x.folk.board(x.at(X, H(X, Z) + 3.0, Z, h, 3.4, 1.18, 1), k); } }
  }
  return { look, stream, draw, away, shows, dispose() { shows.clear(); } };
}
