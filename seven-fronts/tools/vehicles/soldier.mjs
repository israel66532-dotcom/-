// Poses for the rigged soldier (buh, "Polish soldier"): stand (as stored), walk cycle, firing stance.
import { loadRig, Pose, qmul, qaxis, qarc, qrot, qmat, qinv, inv4, xf, vsub, vadd, vmul, vnorm, vdot, vcross, vlen } from './rig.mjs';
import { mul, trs, bounds } from './lib.mjs';
const B = n => (n === '' ? 'Bone_base_soldier1' : `Bone.${n}_base_soldier1`);
export const BONES = { root: B(''), pelvis: B('001'), spine: B('002'), chest: B('003'), neck: B('004'), head: B('005'),
  lThigh: B('007'), lCalf: B('008'), lFoot: B('009'), rThigh: B('010'), rCalf: B('011'), rFoot: B('012'),
  lClav: B('006'), lArm: B('013'), lFore: B('014'), lHand: B('015'), rClav: B('035'), rArm: B('036'), rFore: B('037'), rHand: B('038'), rifle: 'WZ96 Beryl' };
const D = Math.PI / 180, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// the character faces +Z; his left is +X. A leg swings forward by turning about -X.
function leg(P, side, thigh, knee, footLift = 0) {
  const T = BONES[side + 'Thigh'], C = BONES[side + 'Calf'], F = BONES[side + 'Foot'], foot0 = P.rot(F);
  P.turn(T, X, -thigh * D); P.turn(C, X, knee * D); P.setRot(F, qmul(qaxis(X, -footLift * D), foot0));
}
/** put the lowest boot vertex on the ground and return the soup */
function ground(P, rig) { const s = P.soup(); let lo = 1e9; for (let v = 1; v < s.pos.length; v += 3) if (s.pos[v] < lo) lo = s.pos[v]; for (let v = 1; v < s.pos.length; v += 3) s.pos[v] -= lo; return s; }
export function standPose(rig) { return ground(new Pose(rig), rig); }
/** phase 0..1 of a walk cycle */
export function walkPose(rig, ph, amp = 1) {
  const P = new Pose(rig), a = ph * Math.PI * 2, sw = Math.sin(a);
  // thigh swing, knee bend peaks while the leg comes forward, foot lift at the same time
  const kneeOf = x => 8 + 52 * Math.max(0, Math.sin(x)) ** 1.5 * amp;
  leg(P, 'l', 27 * sw * amp, kneeOf(a + Math.PI * 0.62), 10 * Math.max(0, Math.sin(a + Math.PI * 0.62)));
  leg(P, 'r', -27 * sw * amp, kneeOf(a + Math.PI * 1.62), 10 * Math.max(0, Math.sin(a + Math.PI * 1.62)));
  P.turn(BONES.spine, X, 4 * D * amp);                         // lean into the walk
  P.turn(BONES.chest, Y, -5 * sw * D * amp);                   // shoulders counter the hips
  const h0 = P.rot(BONES.head); P.setRot(BONES.head, qmul(qaxis(Y, 5 * sw * D * amp), h0)); P.turn(BONES.head, X, -3 * D);
  return ground(P, rig);
}
/** rifle geometry facts in the stored pose: axis (butt -> muzzle), butt point, up direction */
export function rifleFacts(rig) {
  const r = rig.rigid.find(x => rig.nodes[x.node].name === 'WZ96 Beryl_0'), W = rig.rest[r.node], pts = [];
  for (let v = r.v0; v < r.v1; v++) pts.push(xf(W, [rig.pos[v * 3], rig.pos[v * 3 + 1], rig.pos[v * 3 + 2]]));
  let c = [0, 0, 0]; for (const p of pts) c = vadd(c, p); c = vmul(c, 1 / pts.length);
  // principal axis by power iteration
  let ax = [1, 0, 0]; for (let it = 0; it < 40; it++) { let n = [0, 0, 0]; for (const p of pts) { const d = vsub(p, c), k = vdot(d, ax); n = vadd(n, vmul(d, k)); } ax = vnorm(n); }
  if (ax[0] < 0) ax = vmul(ax, -1);   // muzzle is on his left in the stored pose
  let lo = 1e9, hi = -1e9; for (const p of pts) { const k = vdot(vsub(p, c), ax); lo = Math.min(lo, k); hi = Math.max(hi, k); }
  let butt = [0, 0, 0], nb = 0; for (const p of pts) { const k = vdot(vsub(p, c), ax); if (k < lo + 0.03) { butt = vadd(butt, p); nb++; } } butt = vmul(butt, 1 / nb);
  // "down": where the grip and magazine are (mass away from the bore line, in the middle of the weapon)
  let dn = [0, 0, 0]; for (const p of pts) { const d = vsub(p, c), k = vdot(d, ax), off = vsub(d, vmul(ax, k)); if (vlen(off) > 0.06) dn = vadd(dn, off); } dn = vnorm(vsub(dn, vmul(ax, vdot(dn, ax))));
  return { node: r.node, parent: rig.nodes[r.node].parent, c, ax, butt, len: hi - lo, dn, lo, hi };
}
/** firing stance: rifle shouldered and level, pointing +Z. opts: { yaw (torso blade, deg), lean, height, launcher } */
export function firePose(rig, opts = {}) {
  const P = new Pose(rig), F = rifleFacts(rig), yaw = (opts.yaw ?? 28) * D;
  leg(P, 'l', 16, 14); leg(P, 'r', -12, 12);                           // left foot forward, knees soft
  const h0 = P.rot(BONES.head);
  P.turn(BONES.spine, Y, -yaw * 0.6); P.turn(BONES.chest, Y, -yaw * 0.4); P.turn(BONES.spine, X, (opts.lean ?? 7) * D);
  // rifle: world transform in the stored pose -> wanted transform
  const Wr0 = rig.rest[F.node], q0 = qmat(Wr0), sc = Math.hypot(Wr0[0], Wr0[1], Wr0[2]);
  const aim = vnorm(opts.aim || [0, -0.03, 1]); let q1 = qmul(qarc(F.ax, aim), q0);
  // roll so that grip and magazine hang straight down
  const d1 = qrot(qarc(F.ax, aim), F.dn), want = vnorm(vsub([0, -1, 0], vmul(aim, vdot([0, -1, 0], aim)))), sgn = vdot(vcross(d1, want), aim) < 0 ? -1 : 1, ang = Math.acos(Math.max(-1, Math.min(1, vdot(vnorm(vsub(d1, vmul(aim, vdot(d1, aim)))), want)))) * sgn;
  q1 = qmul(qaxis(aim, ang), q1);
  const sh = P.at(BONES.rArm), buttAt = vadd(sh, opts.butt || [0.045, 0.0, 0.07]);
  // translation: the butt point (given in world of the stored pose) must land on buttAt
  const loc = (() => { const m = inv4(Wr0); return xf(m, F.butt); })(), rb = qrot(q1, vmul(loc, sc)), tr = vsub(buttAt, rb);
  const Wr1 = trs(tr, q1, [sc, sc, sc]);
  const hands = n => mul(Wr1, mul(inv4(Wr0), rig.rest[rig.byName.get(n)]));
  const Wh = hands(BONES.rHand), Wl = hands(BONES.lHand);
  const o1 = P.reach(BONES.rArm, BONES.rFore, BONES.rHand, [Wh[12], Wh[13], Wh[14]], [-0.7, -1, -0.2], qmat(Wh));
  const o2 = P.reach(BONES.lArm, BONES.lFore, BONES.lHand, [Wl[12], Wl[13], Wl[14]], [0.25, -1, 0], qmat(Wl));
  // the rifle hangs on the right hand, which now has the wanted transform up to the reach error
  P.setRot(BONES.head, qmul(qaxis(Z, -7 * D), qmul(qaxis(X, 6 * D), h0)));
  return { soup: ground(P, rig), over: [o1, o2], P };
}
