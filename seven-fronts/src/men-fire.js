// Which man of a squad fires, and where the end of his weapon is. The sim knows a squad as one point; the picture has three men with
// weapons of their own, and a shot is only believed (and only seen from above) when it leaves the barrel of a man who is there.
// Measured on the model files, seen from the man, for size 1: [to his left, up, ahead]. test/men.mjs measures again and complains when a model has changed.
const near = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const gun = (f, k, g) => ({ slots: [0, 1, 2], at: { fire: f, kneel: k, guard: g } }), AK = [-.16, 2.36, 2.05], AK3 = [-.17, 2.38, 2.04];
/** slots: the places of a squad whose men can fire its weapon ; at: end of the barrel in each pose ; tube: length of a launcher in each pose (what comes out behind starts at its rear) ;
 *  hold: stays where he is while he fights (heavy or hidden) ; kind: the signature of a launcher in the effects */
export const GEAR = {
  rifle: gun([-.18, 2.46, 1.53], [-.18, 1.93, 1.53], [-.19, 2.48, 1.52]),
  commando: { ...gun([-.18, 2.34, 2.41], [-.18, 1.81, 2.41], [-.19, 2.36, 2.4]), hold: 1 },
  negev: { ...gun([-.2, 2.4, 1.99], [-.2, 1.87, 1.99], [-.21, 2.42, 1.98]), hold: 1 },
  engineer: { slots: [0, 2], at: { fire: [-.18, 2.46, 1.53] } },
  matador: { ...gun([-.26, 2.55, 1.27], [-.26, 2.03, 1.27], [-.27, 2.57, 1.26]), kind: 'matador', tube: { fire: 2.14, kneel: 2.14, guard: 2.14 } },
  spike: { slots: [1, 0], at: { fire: [-.27, 2.56, 1.47], kneel: [.16, 1.76, 2.56] }, kind: 'spike', tube: { fire: 3.04, kneel: 2.33 } },
  militant: { slots: [0, 2], at: { fire: AK, guard: AK3 } },
  rpg: { ...gun([-.28, 2.57, 1.93], [-.29, 2.04, 1.93], [-.29, 2.59, 1.92]), kind: 'rpg', tube: { fire: 3.19, kneel: 3.19, guard: 3.19 } },
  kornet: { slots: [1], at: { kneel: [.16, 1.76, 2.56] }, kind: 'kornet', tube: { kneel: 2.33 }, hold: 1 },
  pkm: { ...gun([-.27, 2.41, 2.04], [-.06, 1.16, 2.32], [-.28, 2.43, 2.03]), hold: 1 },
  esniper: { slots: [0], at: { kneel: [-.19, 1.97, 2.42] }, hold: 1 },
  mortar: { slots: [1], at: { kneel: [.21, 1.86, 1.37] }, hold: 1 },
  fpvteam: { slots: [1], at: { kneel: [.25, .14, 2.37] }, hold: 1 },
};
const POOL = [], READY = [];
/** The barrel a shot of squad o leaves: number n of those who can fire, towards direction a. { x, y, z, tail: rear of the tube, m, of: how many can fire } or null */
export function barrel(o, n, a) {
  const G = o.squad?.gear, P = o.rm.pose; if (!G || !P?.rig || o.squad.f < 0) return null; POOL.length = READY.length = 0;
  for (const m of o.men) if (m.visible && G.slots.includes(m.slot)) { POOL.push(m); if (!m.going && !m.gait && Math.abs(near(a - m.h)) < .5) READY.push(m); }
  const L = READY.length ? READY : POOL; if (!L.length) return null; const m = L[n % L.length], name = G.at[m.name] ? m.name : Object.keys(G.at)[0], p = G.at[name], k = m.s * (m.big || 1), s = Math.sin(m.h), c = Math.cos(m.h);
  const put = d => ({ x: m.x + (c * p[0] + s * d) * k, y: m.y + p[1] * k, z: m.z + (c * d - s * p[0]) * k }), r = put(p[2]); r.m = m; r.of = L.length; r.kind = G.kind; r.tail = G.tube ? put(p[2] - G.tube[name]) : null; return r;
}
