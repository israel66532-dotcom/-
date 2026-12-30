// The shots of the opening film, in the order of the cut. `bars` = length on screen in bars of the score (2.3077 s), hour = time of day.
// setup places the actors, each(F, t) runs once per picture, cam(F, t) holds the camera. x runs east, z runs south, heading 0 = south, PI/2 = east.
const PI = Math.PI, E_ = PI / 2, N_ = PI, W_ = -PI / 2;
const SHOTS = [
  { id: 'dawn', hide: 'folk|umbrella', cloud: 0.9, bars: 2, hour: 6.05, pre: 1, setup(F) {
      F.moved = F.s.ents.filter(e => !e.isB && Math.hypot(e.x - 130, e.z - 372) < 26).map(e => { e.x = 60; e.z = 560; e.off = 1e9; return e.k; }); F.pup('tcontainer', F.line(206, 262, -2.7, 5)); F.pup('tfishing', F.line(172, 352, .6, 2.4)); F.pup('tfishing', F.line(160, 372, 2.2, 2)); F.pup('patrol', F.line(158, 326, 2.45, 9)); },
    cam(F, t) { const k = t / F.dur, y = F.w.waterY; F.look([F.lerp(136, 168, k), y + F.lerp(2.4, 8, F.ease(k)), F.lerp(370, 352, k)], [300, y + F.lerp(15, 17, k), 328], F.lerp(25, 23, k)); } },
  { id: 'wake', cloud: 0.95, bars: 1, hour: 7.2, setup(F) {
      F.clear(330, 480, 60, e => !e.isB); F.prune([346, 512, 9], [336, 506, 9], [326, 504, 9], [316, 504, 8], [340, 498, 8]); F.b('barracks', 352, 462); F.b('tower', 300, 486);
      for (let i = 0; i < 6; i++) F.pup('merkava', F.still(300 + i * 8.5, 488, 0));
      for (let i = 0; i < 8; i++) F.pup('rifle', F.line(300 + (i >> 1) * 9, 503 + (i & 1) * 3.4, E_, 5.6)); F.pup('namer', F.line(318, 511, E_, 6)); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(351, 344, k), F.H(348, 510) + F.lerp(1.9, 3.4, k), 510.5], [316, F.H(320, 486) + 4.6, 484], 32); } },
  { id: 'radar', cloud: 0.9, bars: 1, hour: 18.25, setup(F) {
      F.clear(330, 480, 60, e => !e.isB); F.prune([326, 508, 9], [336, 506, 9], [322, 514, 6]); F.A = F.b('arrow', 340, 492); F.D = F.b('irondome', 324, 494); for (let i = 0; i < 4; i++) F.pup('rifle', F.line(318 + i * 6, 507 + (i % 2) * 3, E_, 6.4)); },
    each(F, t) { F.cue(t, [.55], () => F.sfx('siren', 330, 490)); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(320, 326, k), F.H(322, 510) + 2.2, 514], [F.lerp(334, 338, k), F.H(335, 492) + 7, 492], 36); } },
  { id: 'rockets', foe: 1, cloud: 0.9, bars: 1, hour: 18.45, pre: 1.2, setup(F) { F.clear(110, 480, 80, e => !e.isB); F.prune([140, 484, 12], [128, 490, 10], [170, 488, 9], [160, 486, 9], [150, 485, 8], [166, 496, 6], [164, 478, 7]); },
    each(F, t, d) { F.cue(t, [-1, -.8, -.62, -.4, -.2, 0, .1, .25, .42, .55, .7, .85, 1, 1.2, 1.35, 1.5, 1.7, 1.9], i => { const P = [[67, 469], [119, 453], [99, 519]][i % 3], x = P[0] + Math.sin(i * 7) * 3, z = P[1] + Math.cos(i * 5) * 3, y = F.H(x, z) + 3; F.threat('rocket', x, y, z, 250 + Math.sin(i * 3) * 26, 420 + Math.cos(i * 4) * 30, { speed: 40, arc: .3 }); F.fx.muzzle(x, y, z, E_, 3); F.fx.smokePuff(x, y, z, 3, .35, 3, 1.5); F.sfx('rocket', x, z); }); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(168, 165, k), F.H(168, 486) + F.lerp(5, 6.5, k), F.lerp(491, 488, k)], [100, F.H(100, 480) + F.lerp(11, 22, F.ease(k)), 480], 38); } },
  { id: 'dome1', hide: 'folk|umbrella|lamps', cloud: 0.5, bars: 1, hour: 20.4, pre: 1.6, setup(F) { F.D = [[352, 352], [366, 358], [340, 358]].map(([x, z]) => F.b('irondome', x, z)); F.D.forEach(e => { e.th = -1.1; e.gap = 1e9; }); F.prune([376, 356, 8], [372, 368, 8], [364, 368, 6]); for (let i = 0; i < 3; i++) F.pup('rifle', F.line(356 + i * 4, 369 + (i % 2) * 2, W_, 5)); },
    each(F, t) { F.cue(t, [-1.2, -1, -.8, -.6, -.45, -.3, -.15, 0, .15, .3, .45, .6, .75, .9, 1.05, 1.2], i => { F.threat('rocket', 200 + i * 5, 118 + (i % 3) * 12, 400 - i * 5, 300 + (i % 5) * 9, 330 + (i % 3) * 7, { speed: 22, arc: .4 }); });
      F.cue(t, [.1, .3, .46, .62, .74, .92, 1.08, 1.22, 1.34, 1.5, 1.7, 1.86], i => F.icpt(F.D[[0, 1, 2, 1, 0, 2][i % 6]], null, { high: 1 })); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(379, 375, k), F.H(376, 372) + 2.2, F.lerp(377, 375, k)], [348, F.H(350, 350) + F.lerp(8, 17, F.ease(k)), 346], 44); } },
  { id: 'dome2', hide: 'folk|umbrella|lamps', cloud: 0.5, bars: 1, hour: 20.5, pre: 1.6, setup(F) { F.D = [F.b('irondome', 352, 352)]; F.D[0].th = -1.1; F.D[0].gap = 1e9; F.prune([335, 362, 9], [342, 358, 7], [330, 366, 8], [344, 366, 8]); },
    each(F, t) { F.cue(t, [-1.2, -1, -.8, -.6, -.45, -.3, -.15, 0, .15, .3, .45, .6, .75, .9, 1.05, 1.2], i => { F.threat('rocket', 236 + i * 5, 126 + (i % 3) * 12, 392 - i * 5, 290 + (i % 5) * 9, 340 + (i % 3) * 7, { speed: 20, arc: .4 }); });
      F.cue(t, [-.15, .15, .38, .58, .75, .95, 1.15, 1.35, 1.6, 1.85], () => F.icpt(F.D[0], null, { high: 1, up: .9 })); },
    cam(F, t) { const k = t / F.dur, D = F.D[0]; F.look([D.x - 17, D.y + 1.6, D.z + 17], [D.x + 1, D.y + F.lerp(4.6, 11, F.ease(k * 1.2)), D.z], 38); } },
  { id: 'inter', hide: 'folk|umbrella|lamps', cloud: 0.5, bars: 1.5, hour: 21.2, pre: 2.4, setup(F) { F.D = [[352, 352], [364, 358], [344, 372], [330, 384]].map(([x, z]) => F.b('irondome', x, z)); F.D.forEach(e => { e.gap = 1e9; }); },
    each(F, t) { const L = [], M = []; for (let i = 0; i < 30; i++) { L.push(-1.9 + i * .2); M.push(-1.35 + i * .2); }
      F.cue(t, L, i => { const x = 336 + Math.sin(i * 2.4) * 26, z = 338 + Math.cos(i * 1.9) * 44; F.threat('rocket', x, 100 + (i % 3) * 8, z, x - 36, z - 6 + (i % 5) * 4, { speed: 12, arc: .05 }); }); F.cue(t, M, i => F.icpt(F.D[i % 4])); },
    cam(F, t) { const k = t / F.dur, y = F.w.waterY; F.look([F.lerp(206, 214, k), y + 5, F.lerp(330, 322, k)], [304, y + F.lerp(30, 38, k), 340], 40); } },
  // Iran is far away: only aircraft with a tanker, missiles and covert teams reach it. Never show ground forces there
  { id: 'refuel', cloud: 0.7, moon: 2.6, bars: .75, map: 'irn', hour: 1, pre: 1, setup(F) { for (const e of F.s.ents) if (e.team === 1) e.off = 1e9; const Y = F.Y = Math.max(...[40, 60, 80, 100].map(x => F.H(x, 200))) + 62; F.TK = F.pup('f15', F.line(60, 200, E_, 15, { alt: Y, bob: .15 }), { model: 'c130' });
      F.J = [[-12.6, 0, -3], [-18.5, -7.5, -2.6], [-27, 13, -.4]].map(([a, b, c]) => F.pup('f35', F.line(60 + a, 200 - b, E_, 15, { alt: Y + c, bob: .15 }))); F.rod = F.pipe(.13); },
    each(F, t) { const a = F.TK, b = F.J[0]; F.rod([a.x - 3.8, a.y + 1.1, a.z], [b.x + 2.4, b.y + 1.1, b.z]); F.cue(t, [-.8], () => F.sfx('jet', 60, 200)); },
    cam(F, t) { const k = t / F.dur, x = 60 + 15 * t; F.look([x - F.lerp(5, 8, k), F.Y - F.lerp(4.4, 3.4, k), 200 + F.lerp(17, 15.5, k)], [x - 8, F.Y + .4, 200], 56); } },
  { id: 'mount', cloud: 0.6, bars: .5, map: 'irn', hour: 1, pre: 1.1, setup(F) { F.T = F.s.ents.find(e => e.k === 'ebunker' && e.z > 100) || F.b('ebunker', 218, 144, { team: 1 }); const T = F.T; for (const e of F.s.ents) if (e.team === 1) e.off = 1e9; F.clear(T.x, T.z, 60, e => !e.isB); F.prune([T.x - 18, T.z + 18, 14], [T.x - 26, T.z + 26, 12]);
      F.J = [0, 1].map(i => { const u = F.pup('f35', F.line(T.x - 62 - i * 13, T.z - 6 + i * 11, E_, 52, { alt: F.H(T.x, T.z) + 26, bank: -.12 })); u.tr = F.fx.trail('jet', 0); return u; }); },
    each(F, t) { const T = F.T; for (const j of F.J) j.tr.add(j.x - 3, j.y, j.z); F.cue(t, [.12, .26, .42], i => F.fx.explosion(T.x - 5 + i * 5, T.y + 1, T.z + (i - 1) * 4, [7, 8, 13][i], 'ground', 'metal')); F.cue(t, [-.4], () => F.sfx('jet', T.x, T.z)); F.cue(t, [.12, .42], () => F.sfx('explosion_l', T.x, T.z)); },
    cam(F, t) { const k = t / F.dur, T = F.T; F.look([T.x - 24, F.H(T.x - 24, T.z + 19) + F.lerp(5, 6, k), T.z + 20], [T.x + 1, T.y + 9, T.z - 3], 46); } },
  { id: 'drones', cloud: 0.9, bars: .75, hour: 5.32, pre: 1, setup(F) { F.P = [[0, 0], [-7, -8], [8, -10], [-15, -17], [2, -20], [17, -22], [-4, -31]].map(([a, b], i) => ({ a, b })); },
    each(F, t) { F.cue(t, [-1], () => F.P.forEach((p, i) => { p.p = F.threat('drone', 540 + p.a, F.H(540 + p.a, 665 - p.b) + 9, Math.min(712, 665 - p.b), 540 + p.a, 440, { speed: 17, pal: 'yem', locks: 9 }); p.p.wob = i; F.sfx('drone', 540, 665); })); },
    cam(F, t) { const k = t / F.dur, z = 665 - 17 * (t + 1), p = F.P[0].p || { y: F.H(540, z) + 9 }; F.look([540 + F.lerp(8, 4, k), p.y - F.lerp(2.6, .4, k), z - 14], [539, p.y + .6, z + 8], 40); } },
  { id: 'laser', cloud: 0.8, bars: .75, hour: 5.1, pre: 1.7, setup(F) { F.B = F.b('beam', 196, 570); F.b('tower', 214, 578); F.prune([200, 582, 12], [190, 566, 10]); },
    each(F, t) { F.cue(t, [-1.7], () => [[0, 0], [7, -11], [-8, -15], [16, -24]].forEach(([a, b], i) => { const p = F.threat('drone', 200 + a, F.H(200, 530) + 13, 512 + b, 206, 596, { speed: 15, pal: 'yem' }); p.wob = i; })); },
    cam(F, t) { const k = t / F.dur, B = F.B; F.look([B.x - F.lerp(6, 5, k), B.y + 2, B.z + 12.5], [B.x + 5, B.y + 8.4, B.z - 12], 40); } },
  { id: 'jets', cloud: 0.95, bars: .75, hour: 6.6, pre: .4, setup(F) { F.clear(332, 494, 40, e => !e.isB); F.prune([350, 500, 9], [344, 506, 8], [336, 508, 8], [356, 494, 7], [326, 508, 8]); const jet = (k, z, t0) => { const u = F.pup(k, t => { const T = t - t0, v = 30, x = 300 + v * T + 3 * T * T, up = Math.max(0, x - 336); return { x, z, h: E_, sp: v, y: F.H(332, 494) + .5 + up * up * .012, bank: 0 }; }); u.tr = F.fx.trail('jet', 0); return u; }; F.J = [jet('f35', 491, -0.70), jet('f15', 499, -0.15)]; },
    each(F, t) { for (const j of F.J) { j.tr.add(j.x - 3, j.y + .3, j.z); F.fx.muzzle(j.x - 3.4, j.y + .4, j.z, W_, .7); } F.cue(t, [-.3, .4], i => F.sfx('jet', 340, 494)); },
    cam(F, t) { const k = t / F.dur, j = F.J[0]; F.look([356, F.H(356, 503) + 1.8, 505], [F.lerp(326, Math.min(j.x, 372), F.ease(k * 1.1)), F.lerp(F.H(332, 494) + 2.5, j.y, F.ease(k)), j.z], 34); } },
  { id: 'strike', foe: 1, cloud: 0.95, bars: .75, hour: 8, pre: .9, setup(F) { F.T = F.b('eballistic', 508, 92, { team: 1, side: 'leb' }); F.prune([500, 104, 12], [494, 110, 11], [508, 106, 11], [488, 116, 9], [512, 98, 9], [486, 104, 11], [518, 108, 9], [480, 112, 9], [496, 98, 10]); F.J = [0, 1].map(i => { const u = F.pup('f15', F.line(438 - i * 14, 84 + i * 12, E_, 62, { alt: F.H(508, 92) + 24, bank: -.15 })); u.tr = F.fx.trail('jet', 0); return u; }); },
    each(F, t) { for (const j of F.J) j.tr.add(j.x - 3, j.y, j.z); F.cue(t, [-.62, -.5, -.38], i => { const j = F.J[0], T = 1.35, y = F.T.y; F.s.proj.push({ type: 'bomb', team: 0, src: j, x: j.x, y: j.y - 1, z: j.z, vx: (F.T.x - 4 + i * 4 - j.x) / T, vz: (F.T.z + (i - 1) * 3 - j.z) / T, vy: (y - j.y + 11 * T * T) / T, dmg: 900, vs: 'bomb', splash: 9, boom: 6, model: 'bomb', t: 0 }); }); F.cue(t, [.9], () => { F.s.kill(F.T, null); F.fx.explosion(F.T.x, F.T.y + 1, F.T.z, 12, 'ground', 'metal'); }); F.cue(t, [-.2], () => F.sfx('jet', 480, 90)); },
    cam(F, t) { const k = t / F.dur; F.look([488, F.H(488, 116) + F.lerp(4, 5, k), 116], [507.5, F.T.y + F.lerp(7.5, 9, k), 92], 38); } },
  { id: 'tanks', cloud: 1, bars: .75, hour: 6.9, pre: 1.6, setup(F) { F.U = []; const X = 566, Z = 612; F.prune([586, 630, 8], [590, 626, 10], [580, 624, 8], [594, 620, 14], [600, 606, 12], [588, 606, 10], [X, Z, 14], [X + 4, Z + 20, 14], [X + 14, Z + 34, 10], [X + 10, Z + 26, 10], [X - 12, Z, 12]); for (let i = 0; i < 21; i++) F.U.push(F.pup(i % 5 === 4 ? 'namer' : 'merkava', F.line(X - 6 + (i % 3) * 10 - (i / 3 | 0) * 4, Z - 6 - (i / 3 | 0) * 14 - (i % 3) * 5, .2, 9, { wob: .03 }))); },
    each(F, t) { if (!F.cut) { F.cut = 1; for (const u of F.U) for (let q = -2; q < 2; q += .4) { const p = u.fn(q); F.prune([p.x, p.z, 3]); } } F.cue(t, [.12, .38, .62, .9, 1.15, 1.42], i => F.fire(F.U[[1, 3, 0, 5, 2, 4][i]], [640 + i * 6, 690])); F.cue(t, [-.7, .3, .8, 1.3], i => { const x = [552, 588, 560, 578][i], z = [560, 552, 566, 558][i]; F.fx.explosion(x, F.H(x, z) + .3, z, 3.6, 'ground', 'earth'); }); F.cue(t, [-1], () => F.sfx('tank', 560, 620)); F.N = (F.N || 0) + 1; F.U.forEach((u, i) => { if ((F.N + i) % 2 === 0) F.fx.dust(u.x + (F.N % 4 < 2 ? 1.3 : -1.3), u.y + .3, u.z - 3.6, 3.4); }); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(581, 578, k), F.H(580, 637) + 1.9, F.lerp(638, 636, k)], [567, F.H(567, 612) + 3.4, 612], 33); } },
  { id: 'arty', cloud: 1, bars: .5, hour: 11.5, pre: .5, setup(F) { F.U = []; for (let i = 0; i < 5; i++) F.U.push(F.pup('roem', F.still(410 + i * 9, 610 + i * 2, 2.6))); F.prune([404, 596, 9], [416, 598, 9], [428, 600, 9], [440, 600, 9]); },
    each(F, t) { F.cue(t, [.04, .18, .32, .46, .6], i => F.fire(F.U[4 - i], [450 - i * 4, 530], { scatter: 0 })); },
    cam(F, t) { const k = t / F.dur; F.look([F.lerp(401, 402.5, k), F.H(402, 598) + 2.4, 597], [430, F.H(430, 611) + 4.6, 611], 34); } },
  { id: 'sea', cloud: 1, bars: .5, hour: 11, pre: 1, setup(F) { F.S = F.pup('saar', F.line(176, 268, -.9, 7)); F.pup('patrol', F.line(192, 262, -.95, 9)); },
    each(F, t) { F.cue(t, [.35, .75, 1.15], i => F.fire(F.S, [120, 330])); },
    cam(F, t) { const k = t / F.dur, y = F.w.waterY; F.look([F.lerp(192, 186, k), y + F.lerp(2, 3, k), F.lerp(292, 290, k)], [168, y + 6.5, 256], 34); } },
  { id: 'helis', cloud: 0.9, bars: .5, hour: 17.2, pre: .8, setup(F) { F.U = [[0, 0], [-11, 9], [-13, -10], [-25, 2]].map(([a, b]) => F.pup('apache', F.line(460 + a, 130 + b, E_ + .12, 17, { alt: F.H(470, 130) + 12, bob: .5 }))); },
    each(F, t) { F.cue(t, [.3, .42, .62, .74], i => F.fire(F.U[i >> 1], [540, 112 + i * 5], { free: 1 })); F.cue(t, [-.7], () => F.sfx('heli', 470, 130)); },
    cam(F, t) { const k = t / F.dur, x = 460 + 17 * t; F.look([x + F.lerp(20, 13, k), F.H(480, 145) + 9, 147], [x - 4, F.H(470, 130) + 12.5, 130], 36); } },
  { id: 'battle', foe: 1, cloud: 0.95, bars: 2, hour: 17.5, pre: 2, setup(F) { battle(F); }, each(F, t) { F.B(t); },
    cam(F, t) { const k = F.ease(t / F.dur), a = F.lerp(.5, .2, k), R = F.lerp(54, 70, k), x = 646, z = 150; F.look([x - Math.cos(a) * R, F.H(x, z) + F.lerp(13, 27, k), z + Math.sin(a) * R], [x + 8, F.H(x, z) + F.lerp(3, 9, k), z - 4], 44); } },
  { id: 'title', hide: 'folk|umbrella', cloud: 0.8, bars: 2, tail: 1.6, hour: 19, pre: .5, setup(F) { F.pup('saar', F.line(186, 322, -.7, 4)); F.pup('tcontainer', F.line(176, 292, 2.45, 4)); },
    cam(F, t) { const k = t / F.dur, y = F.w.waterY; F.look([F.lerp(176, 164, k), y + F.lerp(26, 34, k), F.lerp(392, 400, k)], [292, y + 14, 330], 32); } },
];
function battle(F) {
  F.clear(645, 133, 8, e => e.isB); F.clear(625, 161, 8, e => e.isB); F.prune([640, 130, 14], [634, 150, 14], [656, 146, 14], [640, 170, 14], [660, 166, 12], [660, 126, 12]);
  const U = [], X = [], r = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * .5 + .5;
  for (let i = 0; i < 14; i++) U.push(F.pup(i % 5 === 4 ? 'namer' : 'merkava', F.line(630 + (i / 5 | 0) * -15 + r(i, 1) * 5, 118 + (i % 5) * 15 + r(i, 2) * 5, E_, 6.5, { wob: .05 })));
  for (let i = 0; i < 6; i++) F.pup('rifle', F.line(616 - r(i, 5) * 14, 126 + i * 11, E_, 5.4));
  for (let i = 0; i < 11; i++) X.push(F.pup(i % 3 === 2 ? 'bmp' : 't72', F.line(690 + r(i, 3) * 22, 112 + (i % 6) * 14 + r(i, 4) * 6, W_, 4, { wob: .05 }), { team: 1, side: 'syr', hp: .16 }));
  const J = [0, 1, 2].map(i => { const u = F.pup('f15', F.line(560 - i * 10, 128 + i * 13, E_, 60, { t0: 1.5, alt: F.H(646, 150) + 34 })); u.tr = F.fx.trail('jet', 0); return u; });
  const live = a => a.filter(e => !e.dead), L = [], M = [], A = [], R = []; for (let t = -1.8; t < 5; t += .13) L.push(t); for (let t = -1.4; t < 5; t += .25) M.push(t); for (let t = -1; t < 5; t += .3) A.push(t); for (let t = -1.9; t < 1.6; t += .3) R.push(t);   // the rockets rise behind the enemy and cross the horizon, never towards the camera
  for (const u of [...U, ...X]) for (let t = -2; t < 5.2; t += .4) { const p = u.fn(t); F.prune([p.x, p.z, 3.2]); }   // no tank drives through a tree
  F.B = t => {
    F.cue(t, L, i => { const u = U[i * 5 % U.length], E = live(X), e = E[i * 3 % (E.length || 1)]; if (e) F.fire(u, e); }); F.cue(t, M, i => { const E = live(X), e = E[i * 2 % (E.length || 1)]; if (e) F.fire(e, [U[i * 3 % U.length].x + 6, U[i * 3 % U.length].z + 4]); });
    F.cue(t, A, i => { const x = 672 + r(i, 7) * 40, z = 105 + r(i, 8) * 90; F.fx.explosion(x, F.H(x, z) + .3, z, 3.4 + r(i, 9) * 2.4, 'ground'); F.sfx('explosion_m', x, z); }); F.cue(t, R, i => F.threat('rocket', 714, F.H(714, 170) + 3, 205 - i * 9, 716, -70 + r(i, 2) * 12, { speed: 26, arc: .6, pal: 'syr' }));
    for (const j of J) if (t > 1.5) j.tr.add(j.x - 3, j.y, j.z); F.cue(t, [1.5], () => F.sfx('jet', 640, 150)); F.cue(t, [3.2, 3.38, 3.56, 3.74], i => { const x = 676 + i * 7, z = 124 + i * 17; F.fx.explosion(x, F.H(x, z) + 1, z, 11, 'ground', 'concrete'); F.sfx('explosion_l', x, z); });
  };
}
