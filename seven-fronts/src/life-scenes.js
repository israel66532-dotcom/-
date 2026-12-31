// What an answer to a card (src/society.js) looks like on the map: buses at the kerb, people with bags or crates between a bus and a door.
// Only a picture. The rules put { k, x, z, c, t0, until } into sim.econ.soc.scenes; the place on the nearest open road is looked for here.
// The army and the civil world stay apart: the buses stop on the road before the fence, at a small booth, and nobody walks into the base.
import { AIRPORT } from './life-air.js';
const hyp = Math.hypot, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random, VIEW = PI / 4;   // VIEW: signs turn to the usual side of the map, whichever way the road runs
const COACH = [[1, 1, 1], [.95, .97, 1]], TOUR = [[1, .3, .24], [1, 1, 1]];   // town: the hired coaches that fetched people were bright ones

/** x: what life-town.js lends: { sim, live, group, groups, who, wake, free, hit, H, inBase, dry, shelterAt, things, folk, at, bus(p), clearDecor } */
export function createScenes(x) {
  const { sim, live, group, groups, who, H } = x, shows = new Map(), forts = new Set();
  const on = (e, s, o) => { s = clamp(s, 0, e.len); let i = 1; while (i < e.D.length - 1 && e.D[i] < s) i++; const p = e.pts[i - 1], q = e.pts[i], l = e.D[i] - e.D[i - 1] || 1, k = (s - e.D[i - 1]) / l, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; return [p[0] + (q[0] - p[0]) * k - dz * o, p[1] + (q[1] - p[1]) * k + dx * o, Math.atan2(dx, dz)]; };
  /** the nearest straight stretch of road with open ground on its far side, as seen from the usual side of the map: the booth and its people face the road and the player */
  function spot(X, Z, deep, reach, street) {
    let b = null, bv = 1e9; for (const e of live) { if (e.len < 34 || hyp(e.x - X, e.z - Z) > reach + e.len / 2 || !street && e.k === 'street') continue;
      for (let s = 12; s < e.len - 20; s += 3) { const p = on(e, s, 0), d = hyp(p[0] - X, p[1] - Z); if (d > reach || d > bv + 14) continue; if (e.cut && s > e.cut[0] - 26 && s < e.cut[1] + 26) continue;
        if (hyp(clamp(p[0], AIRPORT.x0, AIRPORT.x1) - p[0], clamp(p[1], AIRPORT.z0, AIRPORT.z1) - p[1]) < deep + 6) continue;   // not on the apron
        for (const sd of [1, -1]) { let v = d, o = e.w / 2; for (let a = -9; a <= 16 && v < bv; a += 5) for (let q = o + 1.4; q < o + deep; q += 2.6) { const g = on(e, s + a, q * sd); if (!x.free(g[0], g[1], .5) || sim.fence?.hits?.(g[0], g[1], 1, 1) || Math.abs(H(g[0], g[1]) - H(p[0], p[1])) > 1.3) v += a < 7 ? 9 : 4; }
          const n = on(e, s, sd * 5), up = (p[0] - n[0] + p[1] - n[1]) / 7.07; v += (1 - up) * 16; { const h0 = p[2], q = a => { const d = on(e, s + a, 0)[2] - h0; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }; v += (q(-9) + q(6) + q(15)) * 16; } if (v < bv) { bv = v; b = { e, s, sd }; } } } }
    return b;
  }
  const put = (g, p, pose, kind, o, face) => who(g, p[0] - g.x, p[1] - g.z, face ?? R() * 6.28, pose, kind, o);
  function make(q) {
    const S = { q, buses: [], props: [], g: null, flow: null }; if (q.k === 'forts') { fort(q); return S; }
    const town = q.k === 'leave', b = spot(q.x, q.z, town ? 7 : 11, town ? 60 : 95, town || q.k === 'help'); if (!b) return S; const { e, s, sd } = b, w = e.w / 2, P = (a, o) => on(e, s + a, (w + o) * sd), c = P(0, 5), g = S.g = group('scene', c[0], c[1], { keep: true });
    // the buses stand on the shoulder, beside the booth and not before it, clear of the traffic; they come and go along the road
    const back = sd > 0 ? 1 : -1; for (const a of [4.6, 14.4]) S.buses.push({ a: s + a, o: (w + 1.75) * sd, e, dir: back, k: 'bus', c: (town ? TOUR : COACH)[S.buses.length] }); const door = P(3.2, 3.6);
    if (q.k === 'help') { // crates from the bus to the place where hands are needed
      const F = P(-3.5, 9.4), f = F[2] + (sd > 0 ? PI / 2 : -PI / 2), fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f), Q = (a, b) => [F[0] + rx * a + fx * b, F[1] + rz * a + fz * b]; for (let a = -9; a < 6; a += 3) for (const o of [5, 9]) { const p = P(a, o); x.clearDecor?.(p[0], p[1], 2.6); }
      // an open tent with two long tables: crates come from the bus, are filled, and stand in stacks in front
      S.props.push(['marquee', ...Q(0, 0), f, 0]); for (const o of [-1.9, 1.9]) { S.props.push(['desk', ...Q(o, .7), f, 0], ['desk', ...Q(o, -1), f, 0]); for (const h of [-.7, .1, .8]) S.props.push([(h > 0) === (o > 0) ? 'crate' : 'crate2', ...Q(o + h, .7), f, .94]); }
      for (let i = 0; i < 8; i++) put(g, Q(-2.9 + (i % 4) * 1.9, i < 4 ? 1.55 : -.15), 'work', 'town', null, f + PI + (i % 2 ? .2 : -.2)); for (let i = 0; i < 12; i++) { const y = i < 6 ? 0 : i < 10 ? .48 : .96; S.props.push([i % 3 ? 'crate' : 'crate2', ...Q(-6.2 + (i < 6 ? i % 3 : i % 2 + .3) * .72, 1.6 + (i < 6 ? (i / 3 | 0) : (i / 2 | 0) % 2) * .56), f + (i % 4 - 1.5) * .06, y]); }
      const L = [door, Q(4.6, 4), Q(.4, 2.9)]; for (let i = 0; i < 9; i++) put(g, door, 'stream', i % 5 === 4 ? 'kid' : 'town', { way: L, back: true, n: i / 9, load: i % 2 ? 'crate' : 'crate2' });
    } else if (town) { // people of the town with their bags; the same buses bring them back at the end
      const L = [P(-9, 7), P(-2, 5.4), door], f = c[2] + (sd > 0 ? PI / 2 : -PI / 2), G = P(-4, 9.4); S.f = f; S.sign = [G[0], G[1], VIEW, 'collect']; S.props.push(['gantry', G[0], G[1], VIEW, 0]);
      for (let i = 0; i < 10; i++) put(g, L[0], 'stream', i % 4 === 3 ? 'kid' : 'town', { way: L, n: i / 10, load: i % 3 ? 'bag' : '' });
      // families who wait with their cases, not in a row
      for (let k = 0; k < 4; k++) { const p = P(-8 + k * 2.7, 7.6 + (k % 2) * 1.5); for (const [a, b, d, h] of [[0, 0, 'town', 1.2], [.85, .25, 'town', -1.7], [.4, .95, 'kid', 3], [-.3, .9, 'kid', 2.2]].slice(0, k % 2 ? 4 : 3)) put(g, [p[0] + a, p[1] + b], 'talk', d, null, h + k * 1.7); for (let j = 0; j < 3; j++) S.props.push(['case' + (j + k) % 3, p[0] - .7 - (j % 2) * .1, p[1] + j * .45, k + j * .5, 0]); }
      for (let j = 0; j < 7; j++) { const p = P(5.6 + j * .62, 2.95 + (j % 2) * .42); S.props.push(['case' + j % 3, p[0], p[1], p[2] + j * .35, 0]); }   // beside the open hold
    } else { // a reception point beside the road: two booths, behind them above the roofs one big sign that says what it is, flags, a line of people
      const F = P(-5, 9.6), f = F[2] + (sd > 0 ? PI / 2 : -PI / 2), fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f), Q = (a, b) => [F[0] + rx * a + fx * b, F[1] + rz * a + fz * b], new1 = q.k === 'intake'; x.clearDecor?.(F[0], F[1], 8);
      for (const o of [-3.6, 3.6]) S.props.push(['booth', ...Q(o, 0), f, 0]); S.props.push(['gantry', ...Q(0, -5.2), VIEW, 0]); S.sign = [...Q(0, -5.2), VIEW, new1 ? 'intake' : 'collect']; S.flags = [Q(-5.4, 2.4), Q(5.4, 2.4)]; S.f = f;
      const sg = Math.sign((door[0] - F[0]) * rx + (door[1] - F[1]) * rz) || 1, gateway = Q(0, 1.5), step = Q(0, 4.2), into = [door, step, gateway], kind = i => !new1 ? 'army' : ['town', 'haredi', 'town', 'kippa', 'town', 'haredi', 'kippa', 'town'][i % 8]; if (q.k === 'home') into.reverse();
      S.props.push(['desk', ...Q(-sg * 3.4, 3.1), f, 0]); put(g, Q(-sg * 3.4, 2.3), 'talk', 'army', null, f); put(g, Q(-sg * 2.5, 2.3), 'talk', 'army', null, f);
      if (new1) for (let i = 0; i < 3; i++) { S.props.push(['rail', ...Q(-sg * 2.5, 4.9 + i * 2.15), f + PI / 2, 0]); S.props.push(['rail', ...Q(-sg * (5 + i * 2.15), 7.8), f, 0]); }
      if (new1) { // everybody stands in the same line, and it moves up to the desk
        for (let i = 0; i < 7; i++) put(g, door, 'stream', kind(i), { way: into, n: i / 7, load: 'bag' }); for (let i = 0; i < 12; i++) put(g, Q(-sg * (3.4 + (i > 5 ? i - 5.6 : 0) * 1.05), 4.1 + Math.min(i, 5.4) * 1.0), 'line', kind(i + 1), { load: 'bag' }, i > 5 ? Math.atan2(rx * sg, rz * sg) : f + PI); }
      else for (let i = 0; i < 12; i++) put(g, into[0], 'stream', 'army', { way: into, n: i / 12, load: 'bag' });
      // families who came along, to welcome or to say goodbye
      for (let i = 0; i < (q.k === 'come' ? 2 : 4); i++) { const p = Q(sg * (4.2 + (i % 2) * 2.6), 4.4 + (i / 2 | 0) * 2.4); put(g, p, 'talk', new1 ? kind(i * 3) : 'army', { load: 'bag' }, 0); put(g, [p[0] + .8, p[1] + .3], 'talk', 'town', null, -PI / 2); if (i % 2 || !new1) put(g, [p[0] + .1, p[1] + .95], 'talk', 'kid', null, PI); }
    }
    return S;
  }
  // more shelters beside the houses: they stay, and people run to them like to all the others
  function fort(q) { if (forts.has(q.c)) return; forts.add(q.c); let n = 0; const st = live.filter(e => e.k === 'street' && hyp(e.x - q.x, e.z - q.z) < 46); for (let i = 0; i < 400 && n < 6 && st.length; i++) { const e = st[i % st.length], sd = i & 1 ? 1 : -1, p = on(e, (i * 7.3) % e.len, sd * (Math.max(e.hs || 0, e.w / 2) + 1.8)); if (x.free(p[0], p[1], 2.2) && !x.shelters.some(s => hyp(s.x - p[0], s.z - p[1]) < 9)) { x.shelterAt(p[0], p[1], p[2] + (sd > 0 ? PI / 2 : -PI / 2)); n++; } } }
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
    escort(t, seen);
    for (const S of shows.values()) { if (!S.g || !seen(S.g.x, S.g.z, 26)) continue; const a = sim.t - S.q.t0, left = S.q.until - sim.t, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
      let far = (1 - ease(a / 7)) * -46 + ease((9 - left) / 9) * 60; if (S.q.k === 'leave') { if (left > 70) far += ease((a - 76) / 9) * 60; else if (left > 60) far = (1 - ease((70 - left) / 9)) * -46; } const gone = S.quiet && a > 88 && left > 70;
      if (!gone) for (const b of S.buses) { const s = b.a + far * b.dir; if (s < 3 || s > b.e.len - 3) continue; const p = on(b.e, s, b.o); x.bus({ x: p[0], z: p[1], h: p[2] + (b.dir > 0 ? 0 : PI), k: 'bus', c: b.c }); }
      for (const [k, X, Z, h, y] of S.props) x.things(k, x.at(X, H(X, Z) - .05 + (y || 0), Z, h)); if (S.sign) { const [X, Z, h, k] = S.sign; for (const o of [.1, -.1]) x.folk.board(x.at(X + Math.sin(h) * o, H(X, Z) + 4.75, Z + Math.cos(h) * o, o > 0 ? h : h + PI, 7, 2.1, 1), k); }
      for (const [X, Z] of S.flags || []) { const y = H(X, Z); x.things('pole', x.at(X, y, Z, S.f, 1.6, 6, 1.6)); x.folk.board(x.at(X + 1.3, y + 5.1, Z, S.f, 2.4, 1.6, 1), 'flag', .22, t * 4 + X); } }
  }
  // the trade of Eilat: under escort a grey ship keeps beside every merchant on that lane
  const south = () => { const E = sim.econ, S = E?.soc; return S && S.escortT > sim.t ? E.ships.filter(q => q.lane?.astern && q.state !== 'leave' && q.d > 14 && q.on.len - q.d > 40) : []; };
  function escort(t, seen) {
    for (const q of south()) { const e = q.e, s = Math.sin(e.h), c = Math.cos(e.h); for (const o of [-11, 11]) { const X = e.x + c * o + s * 5, Z = e.z - s * o + c * 5; if (!seen(X, Z, 9) || H(X, Z) > x.wy - .6) continue; x.things('escort', x.at(X, x.wy + Math.sin(t * .9 + o) * .07, Z, e.h, 1, 1, 1, Math.sin(t * .8 + o) * .012, Math.sin(t * .7 + o) * .025)); if (e.sp > .5) x.things('foam', x.at(X - s * 9, x.wy + .06, Z - c * 9, e.h, 1, 1, Math.min(1.5, e.sp / 4))); } }
  }
  /** what is going on there, for the names on the map (main.js) */
  const TAG = { help: 'מתנדבים בעבודה', stay: 'מילואים ומשפחות', home: 'מילואים בדרך הביתה', come: 'מילואים מתייצבים', intake: 'מתגייסים חדשים', leave: 'פינוי זמני' };
  const tags = () => [...shows.values()].filter(S => S.g && !S.quiet).map(S => ({ x: S.g.x, z: S.g.z, y: S.sign ? 8.4 : 5.6, t: S.home ? 'התושבים חוזרים הביתה' : TAG[S.q.k] })).concat(south().map(q => ({ x: q.e.x, z: q.e.z, y: 9, t: 'בליווי בין־לאומי' })));
  return { look, tags, stream, draw, away, shows, dispose() { shows.clear(); } };
}
