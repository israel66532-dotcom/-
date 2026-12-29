// Seven Fronts — models v2: infantry. One man per geometry (the view draws three per squad): a standing
// frame and two stride frames, built from a small skeleton with lofted torso, tapered limbs and real kit.
import { G, M, C, mix, sh, V, fbm3 } from './models-core.js';
import { pal } from './models-kit.js';

export const INF = {};
const SKIN = M(0xb98a66, 5);
// superellipse ring in the XZ plane at height y
const ringY = (y, rx, rz, cz = 0, n = 8, e = 2.5, cx = 0) => {
  const r = [];
  for (let i = 0; i < n; i++) { const t = i * 2 * Math.PI / n + Math.PI / n, c = Math.cos(t), s = Math.sin(t); r.push([cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rx, y, cz + Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * rz]); }
  return r;
};
// two-bone IK: elbow position for shoulder S and hand H
function ik(S, H, l1, l2, pole) {
  let d = V.sub(H, S), L = V.len(d);
  const mx = (l1 + l2) * 0.995;
  if (L > mx) { H = V.add(S, V.mul(d, mx / L)); d = V.sub(H, S); L = mx; }
  const dir = V.mul(d, 1 / L), a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pp = V.norm(V.sub(pole, V.mul(dir, V.dot(pole, dir))));
  return [V.add(V.add(S, V.mul(dir, a)), V.mul(pp, h)), H];
}
const POSES = {
  stand: { L: [0.2, 0.16], R: [-0.14, 0.08], lean: 0.04, fl: 0.0, fr: 0.0, sway: 0.02 },
  w0: { L: [0.56, 0.3], R: [-0.44, 0.22], lean: 0.12, fl: 0.18, fr: -0.55, sway: 0 },
  w1: { L: [-0.44, 0.22], R: [0.56, 0.3], lean: 0.12, fl: -0.55, fr: 0.18, sway: 0 },
};

// ── weapons: built along local +Z from the butt ──
function wpn(g, butt, dir, fn) { g.at(butt, [-Math.asin(dir[1]), Math.atan2(dir[0], dir[2]), 0], fn); }
function carbine(g, P, o = {}) {
  const dk = M(0x232426, 1), body = o.body || M(0x2c2e2b, 0), L = o.L ?? 0.8;
  g.box(0, -0.055, 0.1, 0.04, 0.1, 0.2, body, { b: 0, t: [1, 0.9] });                 // stock
  g.box(0, -0.05, 0.34, 0.05, 0.1, 0.3, dk, { b: 0 });                                  // receiver
  g.box(0, -0.035, 0.6, 0.05, 0.065, 0.24, body, { b: 0 });                             // handguard
  g.tube([0, 0, 0.7], [0, 0, L + 0.04], 0.014, dk, { n: 4, cap0: false });
  if (o.sup) g.tube([0, 0, L - 0.14], [0, 0, L + 0.1], 0.026, dk, { n: 6 });
  g.box(0, -0.2, 0.4, 0.03, 0.16, 0.07, o.mag || dk, { b: 0, r: [0.2, 0, 0] });       // magazine
  g.box(0, -0.145, 0.24, 0.03, 0.1, 0.045, dk, { b: 0, r: [0.25, 0, 0] });             // grip
  g.box(0, 0.05, 0.36, 0.035, 0.05, 0.13, dk, { b: 0 });                               // optic
  g.quad([-0.014, 0.06, 0.426], [0.014, 0.06, 0.426], [0.014, 0.09, 0.426], [-0.014, 0.09, 0.426], P.glass);
}
function ak(g, P) {
  const dk = M(0x26272a, 1), wd = M(0x7a4f2a, 8);
  g.box(0, -0.06, 0.11, 0.04, 0.09, 0.22, wd, { b: 0, t: [1, 0.75], s: [0, 0.02] });
  g.box(0, -0.045, 0.35, 0.045, 0.085, 0.28, dk, { b: 0 });
  g.box(0, -0.035, 0.6, 0.045, 0.06, 0.22, wd, { b: 0 });
  g.tube([0, 0, 0.7], [0, 0, 0.92], 0.014, dk, { n: 4, cap0: false });
  g.box(0, 0.0, 0.86, 0.016, 0.05, 0.02, dk, { b: 0 });
  g.box(0, -0.165, 0.455, 0.03, 0.13, 0.065, dk, { b: 0, r: [-0.3, 0, 0] });
  g.box(0, -0.25, 0.51, 0.03, 0.1, 0.06, dk, { b: 0, r: [-0.6, 0, 0] });
  g.box(0, -0.135, 0.25, 0.03, 0.1, 0.04, wd, { b: 0, r: [0.25, 0, 0] });
}
// shoulder-fired missile tube: local +Z forward, origin at the shoulder rest
function launcher(g, P, o = {}) {
  const c = o.c || M(0x4a4f3a, 0), dk = M(0x232426, 1), r = o.r ?? 0.062, z0 = o.z0 ?? -0.5, L = o.L ?? 1.2;
  g.lathe([[0, 0], [r * 1.25, 0], [r * 1.25, 0.07], [r, 0.09], [r, L - 0.12], [r * 1.3, L - 0.1], [r * 1.3, L], [r * 0.8, L], [r * 0.8, L - 0.05], [0, L - 0.05]], c,
    { at: [0, 0, z0], ax: 'z', n: 8, cs: [dk, dk, dk, c, c, dk, dk, dk, sh(dk, 0.5)] });
  g.box(0.085, -0.02, 0.2, 0.09, 0.13, 0.2, dk, { b: 0 });                               // sight unit
  g.quad([0.05, 0.02, 0.302], [0.12, 0.02, 0.302], [0.12, 0.09, 0.302], [0.05, 0.09, 0.302], P.glass);
  g.box(0, -0.17, 0.22, 0.03, 0.11, 0.04, dk, { b: 0, r: [-0.2, 0, 0] });
  if (o.band) g.keep(() => g.tube([0, 0, z0 + L * 0.42], [0, 0, z0 + L * 0.42 + 0.06], r * 1.04, o.band, { n: 8, caps: false }));
}

// ── one man ──
// o: uniform colours, kit options (helmet: 'cover' | 'bare' | 'wrap' | 'cap', pack, roll, pads, vest), weapon: fn(g, hands)
function man(P, o, poseName) {
  const g = new G(), ps = POSES[poseName];
  const TH = 0.405, SH = 0.4, hipX = 0.1;
  // legs (world space): hip swing a, knee bend b
  const leg = (sx, [a, b]) => {
    const K = [sx * (hipX + 0.022), -TH * Math.cos(a), TH * Math.sin(a)], c = a - b;
    return { K, A: [sx * (hipX + 0.05), K[1] - SH * Math.cos(c), K[2] + SH * Math.sin(c)], c };
  };
  const lL = leg(1, ps.L), lR = leg(-1, ps.R);
  // hip height so that the lower foot stands on the ground
  const soleL = lL.A[1] - 0.085 - Math.max(0, Math.sin(-ps.fl)) * 0.13, soleR = lR.A[1] - 0.085 - Math.max(0, Math.sin(-ps.fr)) * 0.13;
  const hipY = -Math.min(soleL, soleR), zc = -(lL.A[2] + lR.A[2]) / 2 * 0.5;
  const tr = o.trousers, boot = o.boot || M(0x2a2420, 5);
  for (const [l, sx, fp] of [[lL, 1, ps.fl], [lR, -1, ps.fr]]) {
    const H = [sx * hipX, hipY, zc], K = [l.K[0], hipY + l.K[1], zc + l.K[2]], A = [l.A[0], hipY + l.A[1], zc + l.A[2]];
    g.pipe([H, K, A], [0.104, 0.08, 0.062], tr, { n: 6, caps: false });
    g.at(A, [-fp, sx * 0.14, 0], () => g.box(0, -0.085, 0.055, 0.115, 0.13, 0.28, boot, { b: 0.03, t: [0.86, 0.8], s: [0, -0.02] }));
  }
  // upper body leans from the hips
  g.at([ps.sway, hipY, zc], [ps.lean, ps.sway * 2, 0], () => {
    const u = o.uniform, vest = o.vest, belt = M(0x2b2a24, 5);
    g.loft([ringY(-0.1, 0.15, 0.105), ringY(0.0, 0.168, 0.118), ringY(0.11, 0.152, 0.108), ringY(0.15, 0.156, 0.11), ringY(0.3, 0.178, 0.122, 0.008), ringY(0.43, 0.186, 0.118), ringY(0.5, 0.135, 0.092), ringY(0.545, 0.056, 0.056)], u,
      { crease: 62, cf: i => (i < 2 ? tr : i === 2 ? belt : u), cap1: false });
    if (vest) {
      // plate carrier with pouches
      g.loft([ringY(0.13, 0.172, 0.128, 0.004), ringY(0.3, 0.196, 0.142, 0.01), ringY(0.44, 0.186, 0.134, 0.006), ringY(0.485, 0.13, 0.1)], vest, { crease: 62, caps: false });
      for (const dx of [-0.1, 0, 0.1]) g.box(dx, 0.15, 0.142, 0.085, 0.13, 0.05, sh(vest, dx ? 0.9 : 0.82), { b: 0 });
      g.box(0.185, 0.14, 0.02, 0.05, 0.12, 0.1, sh(vest, 0.85), { b: 0 });
      g.box(-0.185, 0.16, -0.02, 0.05, 0.1, 0.09, sh(vest, 0.85), { b: 0 });
      if (o.radio) { g.box(0.12, 0.36, -0.15, 0.07, 0.14, 0.05, M(0x25272a, 0), { b: 0 }); g.thin(() => g.tube([0.14, 0.5, -0.15], [0.16, 0.86, -0.2], 0.008, M(0x1a1a1a, 1), { n: 3, caps: false })); }
    } else {
      // chest rig: magazine row and shoulder straps
      const rig = o.rig || M(0x2e2d26, 5);
      for (const dx of [-0.11, 0, 0.11]) g.box(dx, 0.17, 0.125, 0.09, 0.15, 0.045, rig, { b: 0 });
      g.box(0, 0.2, 0, 0.385, 0.05, 0.255, rig, { b: 0 });
    }
    if (o.pack) {
      g.box(0, 0.14, -0.2, 0.27, 0.34, 0.15, o.pack, { b: 0.035 });
      g.box(0, 0.2, -0.29, 0.18, 0.16, 0.05, sh(o.pack, 0.88), { b: 0 });
      if (o.roll) g.tube([-0.16, 0.52, -0.19], [0.16, 0.52, -0.19], 0.058, o.roll, { n: 6 });
    }
    // head
    g.tube([0, 0.52, 0], [0, 0.6, 0.004], 0.05, o.face || SKIN, { n: 6, caps: false });
    const hy = 0.675, face = o.face || SKIN;
    g.sph(0, hy, 0.008, 0.088, 0.108, 0.098, face, { n: 7, m: 5 });
    if (o.helmet === 'cover') {
      // helmet under a loose floppy fabric cover
      g.blob(0, hy + 0.05, -0.012, 0.158, 0.118, 0.172, o.hat, { lv: 1, crease: 80, d: (x, y, z) => (y < -0.25 ? 0.5 : 1 + (fbm3(x * 2.2 + 3, y * 2.2, z * 2.2 + 9) - 0.5) * 0.34 + (y < 0.1 ? 0.1 : 0)) });
    } else if (o.helmet === 'bare') {
      g.sph(0, hy + 0.022, -0.004, 0.118, 0.115, 0.13, o.hat, { hemi: true, n: 8, m: 3 });
      g.lathe([[0.118, 0], [0.122, -0.035]], o.hat, { at: [0, hy + 0.022, -0.004], n: 8 });
      g.box(0, hy + 0.085, 0.118, 0.07, 0.05, 0.05, M(0x1c1d1f, 1), { b: 0 });               // night vision mount
      g.sym(() => g.box(0.108, hy - 0.03, -0.005, 0.035, 0.075, 0.07, M(0x24262a, 0), { b: 0 }));   // ear protection
    } else if (o.helmet === 'wrap') {
      // head wrap: cloth over the head and face, band in the team colour
      g.sph(0, hy + 0.012, -0.004, 0.102, 0.112, 0.112, o.hat, { n: 7, m: 4 });
      g.keep(() => g.lathe([[0.104, 0], [0.108, 0.035]], o.band, { at: [0, hy + 0.03, -0.004], n: 8 }));
      g.box(0, hy - 0.035, 0.07, 0.11, 0.035, 0.05, SKIN, { b: 0 });
      g.box(-0.03, hy - 0.12, -0.085, 0.07, 0.12, 0.03, o.hat, { b: 0, r: [0.25, 0, 0.1] });   // loose tail
    } else {
      g.sph(0, hy + 0.05, -0.006, 0.096, 0.06, 0.104, o.hat, { hemi: true, n: 8, m: 2 });
      g.box(0, hy + 0.042, 0.1, 0.13, 0.014, 0.08, o.hat, { b: 0 });
      g.keep(() => g.lathe([[0.097, 0], [0.097, 0.03]], o.band, { at: [0, hy + 0.05, -0.006], n: 8 }));
    }
    // arms: hands placed by the weapon
    const w = o.weapon(g, P), u2 = o.sleeve || u;
    for (const [sx, hand] of [[-1, w.rh], [1, w.lh]]) {
      const S = [sx * 0.19, 0.44, 0], [E, H] = ik(S, hand, 0.28, 0.26, [sx * 0.7, -1, -0.35]);
      g.pipe([[sx * 0.13, 0.45, 0], S, E, H], [0.07, 0.076, 0.058, 0.046], u2, { n: 6, caps: false });
      g.sph(H[0], H[1], H[2], 0.042, 0.045, 0.05, o.glove || SKIN, { n: 5, m: 3 });
      if (o.patch) g.keep(() => g.at([S[0] + sx * 0.07, S[1] - 0.1, S[2]], [0, sx * Math.PI / 2, 0], () => g.quad([-0.035, -0.04, 0.004], [0.035, -0.04, 0.004], [0.035, 0.04, 0.004], [-0.035, 0.04, 0.004], o.patch)));
    }
  });
  return g;
}

function squad(P, o, muzzle) {
  const mk = pose => man(P, o, pose);
  return { nodes: [['hull', [0, 0, 0], mk('stand')]], walk: [mk('w0'), mk('w1')], muzzle, height: 1.7, bake: { vs: 0.045, dust: { h: 0.45, a: 0.3, top: 0.02 } } };
}
// weapon holders: return hand targets in torso space after drawing the weapon
const rifleHold = (draw, o = {}) => (g, P) => {
  const butt = [-0.13, 0.4, 0.06], dir = V.norm(o.dir || [0.1, -0.22, 0.9]);
  wpn(g, butt, dir, () => draw(g, P));
  const at = (t, dy) => [butt[0] + dir[0] * t, butt[1] + dir[1] * t + dy, butt[2] + dir[2] * t];
  return { rh: at(0.27, -0.09), lh: at(0.62, -0.05) };
};
const tubeHold = (draw, sling) => (g, P) => {
  const rest = [-0.215, 0.56, 0.0], dir = V.norm([0.02, 0.06, 1]);
  wpn(g, rest, dir, () => draw(g, P));
  if (sling) g.at([0.06, 0.3, -0.3], [1.2, 0.2, 1.57], () => sling(g, P));          // rifle slung across the pack
  return { rh: [rest[0] + 0.0, rest[1] - 0.14, rest[2] + 0.24], lh: [rest[0] + 0.1, rest[1] - 0.1, rest[2] + 0.42] };
};

// ── Israeli infantry ──
INF.rifle = p => {
  const P = pal(p), u = M(mix(C(p.dark), C(p.main), 0.32), 5);
  return squad(P, { uniform: u, trousers: sh(u, 0.94), vest: M(mix(C(p.dark), C(0x57533c), 0.6), 5), pads: M(0x34352c, 5), helmet: 'cover', hat: M(mix(C(p.main), C(p.dark), 0.25), 5),
    pack: M(mix(C(p.dark), C(0x4c4a36), 0.5), 5), roll: M(mix(C(p.main), C(0x6a6a50), 0.5), 5), radio: true, patch: P.acc, weapon: rifleHold((g, PP) => carbine(g, PP, { body: M(0x30332c, 0) })) }, [0.1, 1, 0.94]);
};
INF.spike = p => {
  const P = pal(p), u = M(mix(C(p.dark), C(p.main), 0.32), 5);
  return squad(P, { uniform: u, trousers: sh(u, 0.94), vest: M(mix(C(p.dark), C(0x57533c), 0.6), 5), pads: M(0x34352c, 5), helmet: 'cover', hat: M(mix(C(p.main), C(p.dark), 0.25), 5),
    pack: M(mix(C(p.dark), C(0x4c4a36), 0.5), 5), patch: P.acc,
    weapon: tubeHold((g, PP) => launcher(g, PP, { c: M(mix(C(p.main), C(p.dark), 0.45), 0), band: P.acc }), (g, PP) => carbine(g, PP, { body: M(0x30332c, 0), L: 0.7 })) }, [0.3, 1.36, 0.6775000000000001]);
};
INF.commando = p => {
  const P = pal(p), u = M(mix(C(p.dark), C(0x33382c), 0.55), 5);
  return squad(P, { uniform: u, trousers: sh(u, 0.92), vest: M(0x2f3027, 5), pads: M(0x1f201c, 5), helmet: 'bare', hat: M(mix(C(p.dark), C(0x3a3d30), 0.5), 0), face: M(0x2a2b28, 5), glove: M(0x25261f, 5),
    pack: M(0x34352b, 5), radio: true, patch: P.acc, weapon: rifleHold((g, PP) => carbine(g, PP, { body: M(0x2a2b28, 0), sup: true, L: 0.74 }), { dir: [0.06, -0.1, 0.95] }) }, [0.1, 1, 1]);
};
// ── militia ──
INF.militant = p => {
  const P = pal(p), u = M(mix(C(p.main), C(p.light), 0.35), 5);
  return squad(P, { uniform: u, trousers: M(mix(C(p.dark), C(0x2a2a26), 0.5), 5), rig: M(0x2c2b25, 5), helmet: 'wrap', hat: M(0x1f1f1f, 5), band: P.acc, sleeve: sh(u, 1.06), boot: M(0x33291f, 5),
    weapon: rifleHold((g, PP) => ak(g, PP), { dir: [0.12, -0.28, 0.9] }) }, [0.1, 1, 0.94]);
};
INF.kornet = p => {
  const P = pal(p), u = M(mix(C(p.main), C(p.dark), 0.55), 5);
  return squad(P, { uniform: u, trousers: M(mix(C(p.dark), C(0x2a2a26), 0.45), 5), rig: M(0x2c2b25, 5), helmet: 'cap', hat: M(mix(C(p.dark), C(0x24241f), 0.4), 5), band: P.acc, boot: M(0x33291f, 5),
    pack: M(0x3a372c, 5), weapon: tubeHold((g, PP) => launcher(g, PP, { c: M(0x4f5340, 0), r: 0.075, L: 1.3, z0: -0.55, band: P.acc })) }, [0.3, 1.36, 0.7875]);
};
