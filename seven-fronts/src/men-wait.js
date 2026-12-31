// What soldiers do while nothing happens. A squad that waits is three men, not a monument: they spread out, each squad in a way of its own, put their weapons
// down, shift their weight, look round, turn, walk some steps and come back, kneel down for a while, two of them talk. Every man has a clock of his own.
// As soon as an enemy is known, one of them is hit or friends nearby are fighting, all take their weapons up where they stand.
// Only a picture: the sim knows nothing of it, and chance comes from the number of the squad and of the man, never from the sim.
const TAU = Math.PI * 2, near = a => a - TAU * Math.round(a / TAU), hash = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
const SPEED = 1.9, NEAR = 1.25;                                                    // units a second at a stroll ; closer than this no two men stand

// where the men of a waiting squad stand, x to its right, z ahead; the whole is turned and pulled out of shape afterwards. `pair`: these two stand together and talk
const WAYS = [{ at: [[.2, 2], [-2.1, -.5], [1.8, -1.3]] }, { at: [[-2.3, .3], [0, -.4], [2.4, .2]] }, { at: [[-.7, .9], [.7, 1], [.5, -2.2]], pair: [0, 1] }, { at: [[0, 2.4], [.5, .2], [-.6, -2.2]] }, { at: [[2.2, .9], [-1, -1.2], [-2.1, -.4]], pair: [1, 2] }, { at: [[-1.6, 1.7], [1.7, 1.2], [.3, -1.9]] }];

const dice = (q, m) => hash(q.no * 3.7 + m.i * 1.31, ++m.rolls);
// a man at a tripod or a radio does not leave it, and what he holds is not changed for something else
const own = (q, P, m) => P.rest[q.look[m.slot] ?? m.slot], tied = (q, P, m) => P.rig.set[own(q, P, m)] !== P.rig.set.stand;
const calmPose = (q, P, m) => (P.rig.set.stand !== undefined && !tied(q, P, m) && P.rest.includes('stand') ? 'stand' : own(q, P, m));

function settle(q, e, P, w, now) {
  const n = q.men.length, W = WAYS[hash(q.no, 31) * WAYS.length | 0], a = q.h + hash(q.no, 32) * TAU, s = Math.sin(a), c = Math.cos(a), S = Math.sin(q.h), C = Math.cos(q.h), k = 1.2 + .28 * hash(q.no, 33), done = [];
  for (const m of [...q.men].sort((a, b) => tied(q, P, b) - tied(q, P, a))) {
    const [ox, oz] = q.S[m.slot], hx = C * ox + S * oz, hz = C * oz - S * ox; let x = hx, z = hz;
    if (n > 2 && !tied(q, P, m)) for (const f of [1, .75, -1, -.75]) {
      const p = W.at[m.i], X = (p[0] + (hash(q.no, 34 + m.i) - .5) * .7) * k * f, Z = (p[1] + (hash(q.no, 38 + m.i) - .5) * .7) * k * f, u = c * X + s * Z, v = c * Z - s * X;
      if (done.every(d => (d[0] - u) ** 2 + (d[1] - v) ** 2 > NEAR * NEAR) && w.room(q.ax + u, q.az + v, q)) { x = u; z = v; break; }
    }
    done.push([x, z]); m.hx = m.gx = x; m.hz = m.gz = z;
    // men who guard a place look outwards, each his own way; the man at the tripod where it points
    m.way = tied(q, P, m) || n < 2 ? q.h : n < 3 ? q.h : near(Math.atan2(x, z) + (hash(q.no, 42 + m.i) - .5) * 1.4); m.face = m.way; m.act = ''; m.pose = calmPose(q, P, m); m.lx = m.ly = m.ln = 0;
    // he does not set out at the same moment as the others; whoever comes into sight is already in the middle of something
    m.until = w.t + (now ? .2 + dice(q, m) * 2.4 : .2 + m.i * .5 + dice(q, m)); if (now) { m.ix = x; m.iz = z; } else { m.ix = m.x - q.ax; m.iz = m.z - q.az; }
  }
  if (W.pair && n > 2 && now) talk(q, P, w, q.men[W.pair[0]], q.men[W.pair[1]]);
}
// may he walk from where he is to x, z without coming near another one, who may be on his way himself
function clear(q, m, x, z, but) {
  for (const o of q.men) if (o !== m && o !== but && o.visible) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j += o.gx === o.ix && o.gz === o.iz ? 6 : 1) {
    const a = m.ix + (x - m.ix) * i / 6 - o.ix - (o.gx - o.ix) * j / 6, b = m.iz + (z - m.iz) * i / 6 - o.iz - (o.gz - o.iz) * j / 6; if (a * a + b * b < 1.21) return false;
  } return true;
}
function talk(q, P, w, a, b) {
  if (!a.visible || !b.visible || tied(q, P, b)) return false; const x = a.gx, z = a.gz, d = Math.hypot(b.gx - x, b.gz - z) || 1, u = (b.gx - x) / d, v = (b.gz - z) / d;
  if (d > 1.7) { const X = x + u * 1.45, Z = z + v * 1.45; if (!w.room(q.ax + X, q.az + Z, q) || !clear(q, b, X, Z, a)) return false; b.gx = X; b.gz = Z; }
  const t = w.t + 5 + dice(q, a) * 5; for (const m of [a, b]) { m.act = 'talk'; m.until = t + m.seed * .6; m.pose = calmPose(q, P, m); m.lx = m.ln = 0; } a.face = tied(q, P, a) ? a.face : Math.atan2(u, v); b.face = Math.atan2(-u, -v); a.other = b.i; b.other = a.i; return true;
}
// what he does next
function choose(q, P, w, m) {
  const one = q.men.length < 3, r = dice(q, m), r2 = dice(q, m), sg = dice(q, m) < .5 ? -1 : 1, fix = tied(q, P, m) || q.men.length < 3; m.lx = m.ly = m.ln = 0; m.pose = calmPose(q, P, m); m.other = -1;
  const away = Math.abs(m.gx - m.hx) + Math.abs(m.gz - m.hz) > .3;
  if (away && r < .75 && clear(q, m, m.hx, m.hz)) { m.gx = m.hx; m.gz = m.hz; m.face = near(m.way + (r2 - .5)); m.act = 'back'; m.until = w.t + 2.2 + r2 * 1.5; return; }
  if (!fix && r < .36) {
    // a few steps to look at something
    for (let i = 0; i < 4; i++) {
      const a = dice(q, m) * TAU, d = 1.7 + dice(q, m) * 1.3, x = m.hx + Math.sin(a) * d, z = m.hz + Math.cos(a) * d; if (x * x + z * z > 14) continue;
      if (!clear(q, m, x, z) || !w.room(q.ax + x, q.az + z, q) || !w.room(q.ax + (x + m.gx) / 2, q.az + (z + m.gz) / 2, q)) continue;
      m.gx = x; m.gz = z; m.face = a; m.act = 'walk'; m.until = w.t + d / SPEED + 1 + r2 * 2.4; return;
    }
  }
  if (!fix && r < .5) { const o = q.men[(m.i + 1 + (r2 * 2 | 0)) % q.men.length]; if (o.act !== 'walk' && o.act !== 'talk' && o !== m && talk(q, P, w, o, m)) return; }
  if (!fix && r < .63 && P.rig.set.kneel === P.rig.set.stand) { m.pose = 'kneel'; m.ln = .3; m.ly = sg * .5; m.act = 'kneel'; m.until = w.t + 5 + r2 * 6; return; }
  if ((!fix || one && P.rig.set[m.pose] === P.rig.set.stand) && r < (one ? .55 : .82)) { m.face = near(m.face + sg * (.9 + r2 * 1.5)); m.act = 'turn'; m.until = w.t + 1.8 + r2 * 2; return; }
  m.lx = sg * (fix && !one ? .16 : .5) * (.7 + r2 * .5); m.ly = sg * (.6 + r2 * .5); m.act = 'look'; m.until = w.t + 1.3 + r2 * 1.5;
}
/** once a frame, before the men move. q.idle: they wait, their places are q.ax + m.ix, their pose m.pose, their direction m.face ; q.ready: they are awake, q.ready.x, z is where the danger is.
 *  w.eyes(e): the nearest known danger { x, z } or null ; w.room(x, z, q): may one more man of q stand there ; calm: the squad stands and has nothing to do ; march: it goes somewhere */
export function wait(q, e, P, dt, w, snap, calm, march) {
  const t = w.t; if (!(t < q.lookAt)) { q.lookAt = t + .3 + hash(q.no, 5) * .1; const r = w.eyes(e); if (r || t > q.awake) q.ready = r; if (r) q.awake = t + 3; }
  if (!calm || t - (e.hitT ?? -99) < 6) { if (q.idle) wake(q, !march); q.since = t; if (calm) return; q.ready = null; return; }
  if (q.ready) { if (q.idle) wake(q, true); q.since = t; return; }
  if (!q.idle) { if (!snap && t - q.since < 1.2 + hash(q.no, 6) * 1.6) return; q.idle = true; settle(q, e, P, w, snap); }
  else if (snap) for (const m of q.men) { m.ix = m.gx; m.iz = m.gz; }
  // nobody walks through another one: who is on his way steps aside
  for (const a of q.men) for (const b of q.men) if (a.i < b.i && a.visible && b.visible) {
    const x = b.ix - a.ix, z = b.iz - a.iz, d = Math.hypot(x, z) || .01; if (d > 1.15) continue; const A = Math.hypot(a.gx - a.ix, a.gz - a.iz) > .05, B = Math.hypot(b.gx - b.ix, b.gz - b.iz) > .05, s = (1.15 - d) * Math.min(1, dt * 9), u = (x - z * .8) / d * s, v = (z + x * .8) / d * s;
    if (A || !B) { a.ix -= u; a.iz -= v; } if (B || !A) { b.ix += u; b.iz += v; }
  }
  for (const m of q.men) {
    if (!m.visible && !snap) { m.ix = m.x - q.ax; m.iz = m.z - q.az; continue; }
    // while they spread out one lets the other pass
    const dx = m.gx - m.ix, dz = m.gz - m.iz, d = Math.hypot(dx, dz), s = Math.min(d, SPEED * (.9 + m.seed * .2) * dt); if (d > 1e-4 && !(m.act === '' && t < m.until && !clear(q, m, m.gx, m.gz))) { m.ix += dx / d * s; m.iz += dz / d * s; }
    if (t > m.until) choose(q, P, w, m);
    let lx = m.lx, ly = m.ly, ln = m.ln;
    if (m.act === 'look' && m.until - t < .75) { lx = -lx * .8; ly = -ly * .8; }                                    // then to the other side
    if (m.act === 'talk') { const p = t * .55 + m.seed * 3, me = Math.sin(t * .8 + (m.other > m.i ? 0 : Math.PI)) > 0; ly = Math.sin(p) * .12; ln = me ? Math.sin(t * 5.2 + m.seed * 9) * .05 : .03; lx = me ? Math.sin(t * 2.3 + m.seed * 20) * .2 : 0; }      // one speaks, with his whole body, the other listens
    const k = 1 - Math.exp(-dt * 4.5); m.tw += (lx - m.tw) * k; m.hd += (ly - m.hd) * k; m.nod += (ln - m.nod) * k;
    m.low += ((tied(q, P, m) ? 0 : m.pose === 'kneel' ? .42 : .45 + m.seed * .3) - m.low) * (1 - Math.exp(-dt * 3));      // the weapon hangs down
    m.sw += ((m.pose === 'kneel' ? 0 : Math.sin(t * (.5 + m.seed * .35) + m.seed * 40) > 0 ? .05 : -.05) - m.sw) * (1 - Math.exp(-dt * 3));      // the weight from one leg to the other
  }
}
/** the end of it: stay: they keep the places they have (an alarm), else they fall in (an order to march) */
function wake(q, stay) { q.idle = false; for (const m of q.men) { m.stay = stay; m.act = ''; m.haste = .7; } }
/** after wake(): the body straightens fast; watch: weapon up, but nobody to fire at yet: he searches the ground before him */
export function rouse(m, dt, t, watch) {
  const k = Math.exp(-dt * (m.haste > 0 || !watch ? 14 : 3)), a = watch && !(m.haste > 0) ? Math.sin(t * (.6 + m.seed * .5) + m.seed * 40) : 0; m.tw = a * .22 + (m.tw - a * .22) * k; m.hd = a * .4 + (m.hd - a * .4) * k; m.nod *= k; m.sw *= k; m.low *= k; if (m.haste > 0) m.haste -= dt;
}
