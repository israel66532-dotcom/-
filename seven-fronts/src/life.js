// Civil life around the camera: cars and buses between homes and work, lorries between port, industry and markets, tractors, small craft and people
// on foot. Only a picture: nothing here is known to the rules, blocks a unit or takes a click. All models come from assets/life (instanced).
//   createLife(scene, world, sim, quality) -> { update(dt, cam), dispose(), stats }
// Traffic runs on a graph made of world.roads and the city streets. A fixed number of travellers lives near the camera; whoever is left behind out of
// sight appears again elsewhere. While an area is under alert its traffic stands at the kerb and people are indoors; nobody goes where fighting is.
import * as THREE from 'three';
import { Batches } from './models-ext-draw.js';
import { extModel, extStore } from './models-ext.js';
import { CAR_SCALE, LORRY_SCALE, CAR_PAINTS } from './life-files.js';
import { cityPlans } from './cities.js';

const TIERS = { low: { cars: 36, folk: 0, boats: 4, farm: 3, lod: 1, far: 130, kinds: 3 }, med: { cars: 70, folk: 14, boats: 7, farm: 4, lod: 1, far: 170, kinds: 5 }, high: { cars: 120, folk: 34, boats: 10, farm: 6, lod: 0, far: 210, kinds: 7 }, ultra: { cars: 160, folk: 48, boats: 14, farm: 6, lod: 0, far: 240, kinds: 7 } };
const CARS = [['sedan', 22], ['hatch', 24], ['suv', 18], ['compact', 14], ['wagon', 8], ['minivan', 8], ['pickup', 6]];
const YACHT = 0.65, SAIL = 0.85, hyp = Math.hypot, PI2 = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), R = Math.random;
const angd = (a, b) => { let d = (b - a) % PI2; if (d > Math.PI) d -= PI2; if (d < -Math.PI) d += PI2; return d; };
const pickW = L => { let s = 0; for (const q of L) s += q[1]; let r = R() * s; for (const q of L) if ((r -= q[1]) <= 0) return q[0]; return L[0][0]; };
const bump = (h, a, b, c, d) => clamp(Math.min((h - a) / (b - a), (d - h) / (d - c)), 0, 1);

// ---------- the road graph: nodes where roads meet or end, edges with their polyline ----------
function graphOf(world, sim) {
  const lines = []; for (const r of world.roads || []) if (r.kind !== 'patrol' && r.pts.length > 1) lines.push({ pts: r.pts, w: r.w, k: r.kind });
  const S = world.size, own = lines.some(l => l.k === 'street');
  if (!own) for (const c of cityPlans(sim.m)) if (c) for (const s of c.streets) { const p = [s.pts[0]]; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i], n = Math.max(1, Math.round(hyp(b[0] - a[0], b[1] - a[1]) / 2)); for (let j = 1; j <= n; j++) p.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } lines.push({ pts: p, w: s.w, k: 'street' }); }
  // a road ends at the fence of a site or building, not in its yard
  const yard = sim.ents.filter(e => e.isB && !e.dead && e.team === 0 && e.def.s && (e.def.econ || !e.def.civ)).map(e => [e.x, e.z, Math.cos(e.h || 0), Math.sin(e.h || 0), e.def.s[0] / 2 + 1.6, e.def.s[1] / 2 + 1.6]), inYard = (x, z) => { for (const y of yard) { const a = x - y[0], b = z - y[1]; if (a * a + b * b < 260 && Math.abs(a * y[2] - b * y[3]) < y[4] && Math.abs(a * y[3] + b * y[2]) < y[5]) return true; } return false; };
  for (let q = lines.length - 1; q >= 0; q--) { const l = lines[q]; if (!l.pts.some(p => inYard(p[0], p[1]))) continue; const runs = []; let run = []; for (const p of l.pts) if (inYard(p[0], p[1])) { if (run.length > 1) runs.push(run); run = []; } else run.push(p); if (run.length > 1) runs.push(run); lines.splice(q, 1, ...runs.map(pts => ({ pts, w: l.w, k: l.k }))); }
  // points of all lines in a coarse grid; lines that meet or cross share a node there
  const G = 6, cells = new Map(), key = (x, z) => (Math.floor(x / G) + 500) * 4096 + Math.floor(z / G) + 500, cut = lines.map(l => new Map([[0, -1], [l.pts.length - 1, -1]])), nodes = [];
  lines.forEach((l, q) => l.pts.forEach((p, i) => { const k = key(p[0], p[1]); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push([q, i, p]); }));
  const near = (x, z, r, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of cells.get(key(x + a * G, z + b * G)) || []) { const d = hyp(c[2][0] - x, c[2][1] - z); if (d <= r) f(c, d); } };
  const join = (q, i, x, z) => { if (cut[q].has(i) && cut[q].get(i) >= 0) return cut[q].get(i); let n = nodes.findIndex(n => hyp(n.x - x, n.z - z) < 1.6); if (n < 0) { n = nodes.length; nodes.push({ x, z, out: [] }); } cut[q].set(i, n); return n; };
  lines.forEach((l, q) => l.pts.forEach((p, i) => {
    const end = i === 0 || i === l.pts.length - 1, best = new Map(); near(p[0], p[1], end ? Math.max(3.2, l.w / 2 + 2.4) : 1.15, (c, d) => { if (c[0] !== q && (!best.has(c[0]) || best.get(c[0])[1] > d)) best.set(c[0], [c, d]); });
    for (const [c] of best.values()) { let j = c[1]; for (const k of cut[c[0]].keys()) if (Math.abs(k - j) < 3 && (cut[c[0]].get(k) >= 0 || k === 0 || k === lines[c[0]].pts.length - 1)) { j = k; break; } const P = lines[c[0]].pts[j], n = join(c[0], j, P[0], P[1]); if (!cut[q].has(i) || cut[q].get(i) < 0) cut[q].set(i, n); }
  }));
  const edges = [];
  lines.forEach((l, q) => { const at = [...cut[q].keys()].sort((a, b) => a - b); for (const i of at) join(q, i, l.pts[i][0], l.pts[i][1]);
    for (let k = 1; k < at.length; k++) { const a = cut[q].get(at[k - 1]), b = cut[q].get(at[k]); if (a === b) continue; const pts = l.pts.slice(at[k - 1], at[k] + 1).map(p => [p[0], p[1]]); pts[0] = [nodes[a].x, nodes[a].z]; pts[pts.length - 1] = [nodes[b].x, nodes[b].z];
      const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = D[D.length - 1]; if (len < 0.5) continue;
      const m = pts[pts.length >> 1], e = { i: edges.length, a, b, pts, D, len, w: l.w, k: l.k, x: m[0], z: m[1], hot: 0, calm: 0 }; edges.push(e); nodes[a].out.push(e); nodes[b].out.push(e); } });
  // small islands of road that lead nowhere carry no traffic
  const seen = new Int32Array(nodes.length).fill(-1), sum = []; nodes.forEach((n, i) => { if (seen[i] >= 0) return; const g = sum.length, st = [i]; let L = 0; seen[i] = g; while (st.length) for (const e of nodes[st.pop()].out) { L += e.len / 2; for (const o of [e.a, e.b]) if (seen[o] < 0) { seen[o] = g; st.push(o); } } sum.push(L); });
  for (const e of edges) e.dead = sum[seen[e.a]] < 45 || e.x < 2 || e.z < 2 || e.x > S - 2 || e.z > S - 2;
  return { nodes, edges, near: (x, z) => { let b = -1, bd = 1e9; nodes.forEach((n, i) => { const d = hyp(n.x - x, n.z - z); if (d < bd && n.out.length && sum[seen[i]] >= 45) { bd = d; b = i; } }); return bd < 60 ? b : -1; } };
}
/** driving distance of every node to one node */
function field(g, from) {
  const D = new Float32Array(g.nodes.length).fill(1e9), H = [[0, from]]; D[from] = 0;
  const up = i => { while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, down = () => { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } };
  while (H.length) { const [d, n] = H[0], l = H.pop(); if (H.length) { H[0] = l; down(); } if (d > D[n]) continue; for (const e of g.nodes[n].out) { if (e.cut) continue; const o = e.a === n ? e.b : e.a, v = d + e.len * (e.k === 'highway' ? 0.8 : 1.1); if (v < D[o]) { D[o] = v; H.push([v, o]); up(H.length - 1); } } }
  return D;
}

// Headlights and tail lights in the dark: per vehicle a beam on the ground, two white and two red glows; one draw call for all of them
function carLights(scene, max) {
  const g = new THREE.InstancedBufferGeometry(), Q = [], I = []; for (let k = 0; k < 5; k++) { const o = k * 4; Q.push(-1, -1, k, 1, -1, k, -1, 1, k, 1, 1, k); I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Q), 3)); g.setIndex(I); const mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = mk('aP'), B = mk('aS'); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    // aP: place, heading; aS: half length, half width, height of the ground ahead, strength
    vertexShader: `attribute vec4 aP, aS; varying vec2 vQ; varying float vK, vB;
      void main() { vec2 d = vec2(sin(aP.w), cos(aP.w)), r = vec2(d.y, -d.x), q = position.xy; vQ = q; vK = position.z; vB = aS.w; vec4 mv;
        if (vK < .5) { float t = q.y * .5 + .5; vec2 p = aP.xz + d * (aS.x + t * 8.5) + r * q.x * (aS.y + t * 2.1); mv = viewMatrix * vec4(p.x, mix(aP.y, aS.z, t) + .1, p.y, 1.); }
        else { bool f = vK < 2.5; float sd = mod(vK, 2.) < .5 ? -1. : 1.; vec2 p = aP.xz + d * aS.x * (f ? 1. : -1.) + r * sd * aS.y * .72; mv = viewMatrix * vec4(p.x, aP.y + .48, p.y, 1.); mv.xy += q * (f ? .5 : .36); mv.z += .25; }
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying float vK, vB;
      void main() { vec3 c; if (vK < .5) { float t = vQ.y * .5 + .5, e = 1. - vQ.x * vQ.x; c = vec3(1., .88, .66) * e * e * smoothstep(0., .1, t) * (1. - t) * (1. - t) * .5; }
        else { float r = length(vQ); if (r >= 1.) discard; float h = (1. - r) * (1. - r); c = (vK < 2.5 ? vec3(1., .92, .74) : vec3(1., .07, .03)) * (h * h * .8 + (1. - smoothstep(0., .24, r)) * (vK < 2.5 ? 2.6 : 1.3)); }
        gl_FragColor = vec4(c * vB, 0.); }` }); m.toneMapped = false;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; o.visible = false; o.name = 'car-lights'; scene.add(o); let n = 0;
  return { begin() { n = 0; }, add(x, y, z, h, half, wide, ahead, k) { if (n >= max) return; A.setXYZW(n, x, y, z, h); B.setXYZW(n, half, wide, ahead, k); n++; }, end() { g.instanceCount = n; o.visible = n > 0; A.needsUpdate = B.needsUpdate = n > 0; return n; }, dispose() { scene.remove(o); g.dispose(); m.dispose(); } };
}

export function createLife(scene, world, sim, quality = 'high') {
  // the country is at war: nobody walks or drives between the fighting forces (the player's decision). Ships still sail: they bring money
  const Q = { ...(TIERS[quality] || TIERS.high), cars: 0, folk: 0, farm: 0 }, store = extStore(), S = world.size; if (!store) return null;
  const lean = quality === 'low' || quality === 'med', bat = new Batches(scene, lean), mats = [], kinds = {};
  const load = (file, key, names, scale) => { const m = extModel(file), t = m && store.textures(file); if (!t) return; const mat = world.makeUnitMat({ map: t.map, normalMap: t.normalMap, ormMap: t.ormMap, side: m.ds ? THREE.DoubleSide : THREE.FrontSide }); if (!mat || !mat.map) return; t.bind(mat); mats.push([t, mat]);
    for (const n of m.nodes) if (!names || names.includes(n.name)) { const L = n.lods, bb = (L[0] || L[1] || L[2])?.boundingBox; if (bb) kinds[key(n.name)] = { L, mat, scale, half: bb.max.z * scale, wide: bb.max.x * scale, rad: (L[0] || L[1] || L[2]).boundingSphere.radius, b: [null, null, null], cb: null }; } };
  if (Q.cars) load('lcars', n => n, CARS.slice(0, Q.kinds).map(c => c[0]), CAR_SCALE); load('lwork', n => n, null, LORRY_SCALE); load('lmisc', n => n, null, 1); if (Q.folk) load('lfolk', n => 'p' + n, null, 1);
  if (kinds.yacht) kinds.yacht.scale = YACHT; if (kinds.sail) kinds.sail.scale = SAIL;
  // detail from the size on screen (radius in pixels, eye.k: pixels per unit at distance 1); under two pixels nothing is drawn. On weak graphics
  // chips the shadow comes from the coarsest level, and only around the point the camera looks at
  const eye = { x: 0, y: 0, z: 0, k: 0 };
  const put = (k, M, c) => { const K = kinds[k]; if (!K) return; const e = M.elements, px = K.rad * Math.hypot(e[0], e[1], e[2]) * eye.k / Math.max(1, Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z)); if (px < 2) return;
    const w = px > 52 ? Q.lod : px > 21 ? 1 : 2, l = K.L[w] ? w : K.L[1] ? 1 : 0, b = K.b[l] ||= bat.make(K.L[l], K.mat, 8); bat.push(b, M, c[0], c[1], c[2]);
    if (lean && hyp(e[12] - C.x, e[14] - C.z) < clamp(C.h * 0.95, 48, 120)) bat.push(K.cb ||= bat.make(K.L[2] || K.L[1] || K.L[0], K.mat, 8, true), M, 1, 1, 1); };
  const col = new THREE.Color(), lin = (h, k = 1.12) => { col.setHex(h); return [col.r * k, col.g * k, col.b * k]; }, ONE = [1, 1, 1], PALE = [1.7, 1.66, 1.55], PAINT = CAR_PAINTS.map(([h, w]) => [lin(h), w]), BOXES = [0xa84a38, 0x3d6288, 0xd8d5cc, 0x4d7a5c, 0xc58a3a, 0x7b8086].map(h => lin(h));

  const dark = world.env?.lights || 0, lamps = dark > 0 ? carLights(scene, Q.cars) : null, sun = dark > 0.8 ? 0.15 : dark > 0 ? 0.6 : 1;   // sun: how much goes on in the streets of a theatre without a clock
  const G = graphOf(world, sim), live = G.edges.filter(e => !e.dead), econ = sim.econ || null, civil = !!econ || (sim.m.cities || []).length > 0;
  // where people go: places of work, homes, and the stations of freight. The distance fields are worked out when first asked for
  const goals = [], goal = (x, z, t, w) => { const n = G.near(x, z); if (n >= 0) goals.push({ x, z, t, w, n, D: null }); };
  for (const q of econ ? econ.sites : []) { if (q.k === 'crig') continue; const w = { chitech: 5, cindustry: 3, cairport: 3, cport: 2, cmarket: 2 }[q.k] || 1; goal(q.e.x, q.e.z, 'work', w); if (/cport|cindustry|cmarket|cfarm|cminerals|cairport/.test(q.k)) goal(q.e.x, q.e.z, 'freight', w); }
  const plans = cityPlans(sim.m).filter(Boolean), towns = plans.length ? plans.map(p => [p.x, p.z]) : (sim.m.towns || []); for (const t of towns) {   // several addresses in every town, so that nobody queues for one crossing
    const L = G.nodes.filter(n => n.out.length && hyp(n.x - t[0], n.z - t[1]) < 52), st = Math.max(1, L.length / 7); if (!L.length) { goal(t[0], t[1], 'home', 3); goal(t[0], t[1], 'work', 2); } for (let i = 0; i < L.length; i += st) { const n = L[i | 0]; goal(n.x, n.z, 'home', 0.6); if ((i / st | 0) % 2) goal(n.x, n.z, 'work', 0.7); } }
  const goalFor = (t, x, z) => { let L = goals.filter(g => g.t === t).map(g => [g, g.w / (30 + hyp(g.x - x, g.z - z))]); return L.length ? pickW(L) : null; };
  const hour = () => (econ ? econ.hour : 11);

  // ---------- state of the surroundings, a few times a second ----------
  let warm = 0, tick = 0, mob = [], foes = [], total = civil ? Q.cars : Math.min(26, Q.cars >> 1);
  const C = { x: S / 2, z: S / 2, r: 90, h: 60 }, fr = new THREE.Frustum(), PM = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 3), seen = (x, z, r = 3) => { sph.center.set(x, world.heightAt(x, z), z); sph.radius = r; return fr.intersectsSphere(sph); };
  const alert = (x, z) => { for (const a of sim.alerts || []) if (hyp(a.x - x, a.z - z) < 62) return true; return false; };
  const war = (x, z) => { for (const f of foes) if (hyp(f[0] - x, f[1] - z) < f[2]) return true; return false; };
  // roads that run into a base or under a building are closed there, also when it is built later: e.cut = [from, to] along the road
  let built = -1; const HQ = 9, WALL = 2.6;
  function closeRoads() {
    let sig = 0; const B = []; for (const e of sim.ents) if (e.isB && !e.dead && e.def.s && !e.def.civ && !e.def.econ && !e.def.neutral && (e.team === 0 || e.spot)) { sig = (sig * 31 + e.id + 1) | 0; B.push([e.x, e.z, Math.cos(e.h || 0), Math.sin(e.h || 0), e.def.s[0] / 2 + (e.k === 'hq' ? HQ : WALL), e.def.s[1] / 2 + (e.k === 'hq' ? HQ : WALL)]); }
    if (sig === built) return; built = sig;
    for (const e of G.edges) { let a = -1, b = -1; for (const y of B) { if (hyp(y[0] - e.x, y[1] - e.z) > e.len / 2 + 30) continue; for (let i = 0; i < e.pts.length; i++) { const dx = e.pts[i][0] - y[0], dz = e.pts[i][1] - y[1]; if (Math.abs(dx * y[2] - dz * y[3]) < y[4] && Math.abs(dx * y[3] + dz * y[2]) < y[5]) { if (a < 0 || e.D[i] < a) a = e.D[i]; if (e.D[i] > b) b = e.D[i]; } } } e.cut = a < 0 ? null : [a - 1.5, b + 1.5]; }
    for (const g of goals) g.D = null; for (const c of cars) if (c.on) { const s = c.f ? c.s : c.e.len - c.s; if (c.e.cut && s > c.e.cut[0] && s < c.e.cut[1]) c.on = false; else aim(c); } for (const f of folk) if (f.on && f.e.cut) f.on = false;
  }
  function look() {
    mob = []; foes = []; for (const e of sim.ents) { if (e.dead) continue; if (e.team === 1) { if (!e.def.fly && (e.isB ? e.spot : sim.see(e.x, e.z))) foes.push([e.x, e.z, e.isB ? 26 : 34]); }   // (only what the player sees: an empty street must not give a hidden cell away)
      if (!e.isB && !e.def.fly && e.kind !== 'ship' && hyp(e.x - C.x, e.z - C.z) < C.r + 20 && (e.team !== 1 || sim.see(e.x, e.z))) mob.push(e); }
    closeRoads();
    for (const e of live) if (hyp(e.x - C.x, e.z - C.z) < C.r * 1.5 + e.len / 2) { e.hot = war(e.x, e.z); e.calm = alert(e.x, e.z); }
  }

  // ---------- road traffic ----------
  const cars = [], lane = e => Math.max(0.85, e.w / 4), P = [0, 0, 0, 0];
  const along = (e, s) => { const D = e.D, n = D.length; let a = 0, b = n - 1; s = clamp(s, 0, e.len); while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= s) a = m; else b = m; } const p = e.pts[a], q = e.pts[b], l = D[b] - D[a] || 1, f = (s - D[a]) / l; P[0] = p[0] + (q[0] - p[0]) * f; P[1] = p[1] + (q[1] - p[1]) * f; P[2] = (q[0] - p[0]) / l; P[3] = (q[1] - p[1]) / l; return P; };
  // point of a traveller: s runs in his own direction, he keeps to the right (seen along +dir the right side is (-dz, dx))
  const spot = (c, s, o) => { const e = c.e, p = along(e, c.f ? s : e.len - s), k = c.f ? 1 : -1, dx = p[2] * k, dz = p[3] * k; c.tx = p[0] - dz * o; c.tz = p[1] + dx * o; c.dx = dx; c.dz = dz; };
  function kindOf() { const h = hour(), f = goals.some(g => g.t === 'freight') ? 0.1 : 0.04, r = R(); if (r < 0.035) return 'bus'; if (r < 0.035 + f) return h > 5 && h < 21 ? 'flat' : 'van'; if (r < 0.085 + f) return 'van'; if (r < 0.1 + f) return 'refuse'; return null; }
  function aim(c) { const h = hour(); c.g = c.k === 'flat' || c.k === 'van' ? goalFor('freight', c.x, c.z) || goalFor('work', c.x, c.z) : goalFor(c.k === 'bus' || c.k === 'refuse' ? (R() < 0.5 ? 'home' : 'work') : h > 4.5 && h < 11 ? (R() < 0.85 ? 'work' : 'home') : h > 15 ? (R() < 0.88 ? 'home' : 'work') : R() < 0.5 ? 'home' : 'work', c.x, c.z); if (c.g && !c.g.D) c.g.D = field(G, c.g.n); }
  function spawn(c, any) {
    for (let t = 0; t < 14; t++) { const e = near[R() * near.length | 0]; if (!e) return false; if (e.hot || e.cut || R() * 9 > e.w * (e.k === 'road' ? 1 : 1.3)) continue; const s = R() * e.len, p = along(e, s), x = p[0], z = p[1]; if (hyp(x - C.x, z - C.z) > C.r || !any && seen(x, z, 4)) continue;
      if (cars.some(o => o.on && o.e === e && hyp(o.x - x, o.z - z) < 7)) continue; const k = kindOf(); c.k = k && kinds[k] ? k : pickW(CARS.slice(0, Q.kinds)); if (!kinds[c.k]) return false;
      c.e = e; c.f = R() < 0.5; c.s = c.f ? s : e.len - s; c.x = x; c.z = z; c.on = true; c.v = 0; c.o = lane(e); c.tin = c.k === 'flat' || c.k === 'bus' || c.k === 'refuse' ? ONE : c.k === 'van' ? PAINT[R() < 0.7 ? 0 : 1][0] : pickW(PAINT); c.load = c.k === 'flat' && R() < 0.8 ? BOXES[R() * BOXES.length | 0] : null; c.top = 0.85 + R() * 0.35; aim(c);
      if (c.g) { const D = c.g.D, A = D[e.a], B = D[e.b]; c.f = B < A; c.s = c.f ? s : e.len - s; } spot(c, c.s, c.o); c.x = c.tx; c.z = c.tz; c.h = Math.atan2(c.dx, c.dz); c.v = 3; c.stop = c.jam = 0; return true; }
    return false;
  }
  function turn(c) {   // the next road at a crossing: mostly the way to the goal
    const n = c.f ? c.e.b : c.e.a, N = G.nodes[n]; let L = N.out.filter(e => e !== c.e && !e.dead && !e.cut && !e.hot); if (!L.length) L = N.out.filter(e => e !== c.e && !e.dead && !e.cut); if (!L.length || c.g && c.g.D[n] < 1) { if (!L.length && !seen(c.x, c.z, 4)) { c.on = false; return; } aim(c); if (!L.length) { c.f = !c.f; c.s = 0; return; } }
    let b = L[R() * L.length | 0]; if (c.g && R() < 0.85) { const v = e => c.g.D[e.a === n ? e.b : e.a] + e.len + (full.has(e.i * 2 + (e.a === n ? 1 : 0)) ? 40 : 0); for (const e of L) if (v(e) < v(b)) b = e; } c.s = 0; c.f = b.a === n; c.e = b;
  }
  let near = [], full = new Set();   // full: road sides with a queue at their beginning
 
  const folk = [];
  function drive(dt) {
    const h = hour(); let want = Math.round(total * (econ ? 0.14 + 0.5 * bump(h, 5.5, 8, 18, 22) + 0.36 * Math.max(bump(h, 6, 7, 8.5, 10), bump(h, 15.5, 16.5, 18, 19.5)) : 0.35 + 0.35 * sun) * Math.min(1, near.sum / 420 + 0.1)); want = Math.min(want, near.sum / 13 | 0); let n = 0; C.want = want;
    while (cars.length < want) cars.push({ on: false, h: 0, x: 0, z: 0 });
    const by = new Map(); for (const c of cars) if (c.on) { const k = c.e.i * 2 + (c.f ? 1 : 0); let l = by.get(k); if (!l) by.set(k, l = []); l.push(c); } full.clear(); for (const [k, l] of by) { l.sort((a, b) => a.s - b.s); if (l[0].s < 4 && l[0].v < 1.5 || l.length * 6.5 > l[0].e.len) full.add(k); }
    for (const c of cars) {
      if (!c.on) { if (n < want && (warm < 3 || R() < dt * 2.5)) spawn(c, warm < 3); if (c.on) n++; continue; }
      n++; const far = hyp(c.x - C.x, c.z - C.z) > C.r * 1.25; if (far && !seen(c.x, c.z, 4) || n > want && !seen(c.x, c.z, 4) || (c.e.hot || c.jam > 3.5) && !seen(c.x, c.z, 4)) { c.on = false; c.jam = 0; continue; }
      const e = c.e, K = kinds[c.k], l = by.get(e.i * 2 + (c.f ? 1 : 0)), big = c.k === 'bus' || c.k === 'flat' || c.k === 'refuse'; let v = (e.k === 'highway' ? 11 : e.k === 'road' ? 6.5 : 5.5) * c.top * (big ? 0.8 : 1), o = lane(e);
      if (e.cut) { const a = c.f ? e.cut[0] : e.len - e.cut[1]; if (c.s < a + 1 && a - c.s < 5) { c.f = !c.f; c.s = e.len - c.s; aim(c); spot(c, c.s, c.o); continue; } }   // road closed: turn round
      const i = l.indexOf(c), q = i >= 0 && l[i + 1]; if (q) { const gap = q.s - c.s - K.half - kinds[q.k].half - 1; if (gap < v * 1.1) v = Math.max(0, Math.min(v, gap * 0.9)); }
      else { const left = e.len - c.s; if (left < 7) v = Math.min(v, 4.5 + left * 0.4); }
      // units have the right of way: slow down for them and give them room
      c.hold = false; for (const u of mob) { const dx = u.x - c.x, dz = u.z - c.z, f = dx * c.dx + dz * c.dz, r = Math.abs(-dx * c.dz + dz * c.dx); if (f > -2 && f < 9 && r < 3.2) { o += 0.9; v = Math.min(v, f < 5 ? 0 : 2); if (f < 3.4 && r < 2.2) c.hold = true; } }
      // at crossings: whoever has somebody close in front of him waits, but not for ever
      if (!q && v > 0.5 && c.jam < 2.2) for (const a of cars) if (a.on && a !== c && a.e !== e) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 81) continue; const s = Math.sin(c.h), t = Math.cos(c.h), f = dx * s + dz * t, w = Math.abs(dx * t - dz * s); if (f > 0.3 && f < K.half + kinds[a.k].half + 1.6 && w < 1.5) { v = 0; break; } }
      // people on the crossing go first
      if (v > 0.5 && c.jam < 2.2) for (const a of folk) if (a.on && !a.gone) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 40) continue; const s = Math.sin(c.h), t = Math.cos(c.h), f = dx * s + dz * t; if (f > 0.3 && f < K.half + 2.6 && Math.abs(dx * t - dz * s) < K.wide + 0.9) { v = 0; break; } }
      c.jam = clamp((c.jam || 0) + (c.v < 0.4 && !e.calm ? dt : -dt * 0.8), 0, 4);
      if (c.hold && !seen(c.x, c.z, 4)) { c.on = false; continue; }
      if (e.calm) { o = e.w / 2 + 0.35; const mid = e.len < 14 || c.s > 6 && e.len - c.s > 6; v = c.stop > 0.8 && mid ? 0 : Math.min(v, 3); if (c.stop < 0.8 || mid) c.stop += dt * (0.6 + c.top * 0.4); } else if (c.stop > 0) { c.stop = c.stop > 1 ? 1 : c.stop - dt * 0.5 * c.top; v = 0; }
      c.v += clamp(v - c.v, -9 * dt, 3.2 * dt); if (c.v < 0) c.v = 0; c.o += clamp(o - c.o, -1.2 * dt, 1.2 * dt); c.s += c.v * dt; if (c.s >= e.len) { turn(c); if (!c.on) continue; }
      spot(c, c.s, c.o); const k = 1 - Math.exp(-dt * (2.5 + c.v * 0.55)), ox = c.x, oz = c.z; c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k; const mx = c.x - ox, mz = c.z - oz;
      for (const u of mob) { const dx = c.x - u.x, dz = c.z - u.z, d = hyp(dx, dz), m = (u.def.r || 1.4) + (u.kind === 'inf' ? 0.4 : 0.95); if (d < m) { const k = (m - d) / (d || 1); c.x += (dx || 0.01) * k; c.z += dz * k; c.v = Math.min(c.v, 1); } }
      if (mx * mx + mz * mz > 1e-7) { const w = mx * c.dx + mz * c.dz < 0 ? Math.atan2(c.dx, c.dz) : Math.atan2(mx, mz); c.h += clamp(angd(c.h, w), -3.4 * dt, 3.4 * dt); }
    }
    C.cars = n;
  }

  // ---------- people on foot: along the kerbs of streets and round the market ----------
  // (a market has its own round: `loop`, a closed path that is no part of the road graph)
  const loops = (econ ? econ.sites : []).filter(q => q.k === 'cmarket').map(q => { const c = Math.cos(q.e.h || 0), n = Math.sin(q.e.h || 0), pts = [[-4.7, -4.9], [4.7, -4.9], [4.7, 4.9], [-4.7, 4.9], [-4.7, -4.9]].map(([a, b]) => [q.e.x + a * c + b * n, q.e.z - a * n + b * c]), D = [0, 9.4, 19.2, 28.6, 38.4]; return { pts, D, len: 38.4, w: 0, k: 'street', x: q.e.x, z: q.e.z, loop: true, site: q }; });
  if (!civil) for (const e of sim.ents) if (e.isB && e.team === 0 && /^house|^capt|^cstone/.test(e.k) && e.def.s) { const w = e.def.s[0] / 2 + 1.1, d = e.def.s[1] / 2 + 1.1, c = Math.cos(e.h || 0), n = Math.sin(e.h || 0), pts = [[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]].map(([a, b]) => [e.x + a * c + b * n, e.z - a * n + b * c]), D = [0, 2 * w, 2 * w + 2 * d, 4 * w + 2 * d, 4 * w + 4 * d]; loops.push({ pts, D, len: D[4], w: 0, k: 'street', x: e.x, z: e.z, loop: true, one: true, site: e }); }
  const FK = [['a', 3], ['b', 4], ['c', 4]]; let kerbs = [];
  const doors = []; for (const e of sim.ents) if (e.def && (e.def.civ || e.k === 'cmarket')) doors.push(e);
  function walk(dt) {
    if (!Q.folk || !kinds.pa0) return; const h = hour(), want = C.h > 95 || !kerbs.length ? 0 : Math.round(Q.folk * (econ ? 0.1 + 0.9 * bump(h, 6, 8, 19, 22.5) : sun) * clamp(kerbs.length / 7, 0.2, civil ? 1 : 0.45)); while (folk.length < want) folk.push({ on: false }); let n = 0, round = 0; for (const f of folk) if (f.on && f.e.loop) round++;
    for (const f of folk) {
      if (!f.on) { if (n >= want || !(warm < 3 || R() < dt * 1.5)) continue; const e = kerbs[R() * kerbs.length | 0]; if (e.hot || e.calm) continue; f.e = e; f.f = R() < 0.5; f.s = R() * e.len; spot(f, f.s, e.w / 2 + 0.6); if (hyp(f.tx - C.x, f.tz - C.z) > C.fr || e.loop && !e.one && ++round > want / 3 || folk.some(o => o.on && hyp(o.x - f.tx, o.z - f.tz) < (e.loop ? 2.4 : 5))) continue;
        let px = f.tx, pz = f.tz; if (warm >= 3 && seen(px, pz, 2)) { let b = null, bd = 15; for (const d of doors) if (!d.dead) { const q = hyp(d.x - px, d.z - pz); if (q < bd) { bd = q; b = d; } } if (!b) continue; px = b.x; pz = b.z; }   // in sight of the player they come out of a house
        f.on = true; f.g = pickW(FK); f.v = 1.15 + R() * 0.35; f.p = R() * 4; f.x = px; f.z = pz; f.o = f.e.w / 2 + 0.55 + R() * 0.3; f.h = Math.atan2(f.dx, f.dz); f.in = 0; f.gone = false; n++; continue; }
      n++; if ((n > want || hyp(f.x - C.x, f.z - C.z) > C.fr * 1.15 || f.e.hot) && !seen(f.x, f.z, 2)) { f.on = false; continue; }
      let v = f.v, x, z;
      if (alert(f.x, f.z)) {   // into the nearest house, at a run
        if (f.gone) continue; if (!f.door) { f.run = 0; let b = null, bd = 30; for (const d of doors) if (!d.dead) { const q = hyp(d.x - f.x, d.z - f.z); if (q < bd) { bd = q; b = d; } } f.door = b || { x: f.x - f.dz * 3, z: f.z + f.dx * 3, def: { s: [1, 1] } }; }
        x = f.door.x; z = f.door.z; v *= 2.3; if ((f.run += dt) > 7 || hyp(x - f.x, z - f.z) < Math.min(f.door.def.s[0], f.door.def.s[1]) / 2 + 0.4) { f.gone = true; continue; }
      } else { if (f.gone) { f.gone = false; } f.door = null; f.s += v * dt; if (f.s >= f.e.len && f.e.loop) f.s = 0; else if (f.s >= f.e.len) { const N = f.f ? f.e.b : f.e.a, L = G.nodes[N].out.filter(e => e !== f.e && e.k === 'street' && !e.dead && !e.cut); if (L.length) { f.e = L[R() * L.length | 0]; f.f = f.e.a === N; } else f.f = !f.f; f.s = 0; } spot(f, f.s, f.o); x = f.tx; z = f.tz; if (hyp(x - f.x, z - f.z) > 2) f.s -= v * dt; }
      const dx = x - f.x, dz = z - f.z, d = hyp(dx, dz) || 1; let st = Math.min(d, v * 1.25 * dt);
      for (const c of cars) if (c.on) { const ax = c.x - f.x, az = c.z - f.z; if (ax * ax + az * az > 30) continue; const K = kinds[c.k], s = Math.sin(c.h), t = Math.cos(c.h), al = -(ax * s + az * t), si = -(ax * t - az * s);   // place of the walkers seen from the car
        if (c.v > 1 && !f.door && al > 0 && Math.abs(si) > K.wide + 0.5 && Math.abs(si) < 3.4 && (ax * dx + az * dz) > 0.3 * d) { st = 0; f.s = Math.max(0, f.s - v * dt); } else if (Math.abs(al) < K.half + 0.4 && Math.abs(si) < K.wide + 0.6) { const o = (K.wide + 0.6 - Math.abs(si)) * Math.min(1, dt * 5) * (si < 0 ? -1 : 1); f.x += t * o; f.z -= s * o; } } f.x += dx / d * st; f.z += dz / d * st; if (d > 0.02) f.h += clamp(angd(f.h, Math.atan2(dx, dz)), -5 * dt, 5 * dt); f.p = (f.p + v * dt * 2.6) % 4;
    }
    C.folk = n;
  }

  // ---------- small craft: they wander over open water not far from the shore ----------
  const boats = [], sea = sim.nav.base.sea, wet = (x, z) => x > 4 && z > 4 && x < S - 4 && z < S - 4 && !!sea[sim.nav.cell(x, z)], open = (x, z, r) => { for (let a = 0; a < 8; a++) if (!wet(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r)) return false; return wet(x, z); };
  const ships = () => sim.ents.filter(e => e.kind === 'ship' && !e.dead); let big = [];
  function sail(dt) {
    if (!kinds.yacht && !kinds.sail) return; const h = hour(), want = Math.round(Q.boats * (econ ? 0.15 + 0.85 * bump(h, 6, 9, 17, 20) : 0.5)); if (!C.wet && !boats.length) return; while (boats.length < want) boats.push({ on: false }); let n = 0;
    for (const b of boats) {
      if (!b.on) { if (n >= want || !C.wet || !(warm < 3 || R() < dt)) continue; const a = R() * PI2, r = Math.sqrt(R()) * C.r, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r; if (!open(x, z, 9) || open(x, z, 60) || warm >= 3 && seen(x, z, 8) || war(x, z) || big.some(s => hyp(s.x - x, s.z - z) < 22)) continue; Object.assign(b, { on: true, k: R() < 0.55 && kinds.sail || !kinds.yacht ? 'sail' : 'yacht', x, z, h: R() * PI2, t: R() * 9, w: 0, v: 0 }); n++; continue; }
      n++; if ((n > want || hyp(b.x - C.x, b.z - C.z) > C.r * 1.4 || war(b.x, b.z)) && !seen(b.x, b.z, 8)) { b.on = false; continue; }
      b.t += dt; let w = Math.sin(b.t * 0.13 + b.x * 0.01) * 0.12; const f = (a, d) => wet(b.x + Math.sin(b.h + a) * d, b.z + Math.cos(b.h + a) * d); if (!f(0, 13) || !f(0.5, 9) || !f(-0.5, 9)) { if (!b.w) b.w = f(0.9, 12) ? 1 : -1; w = b.w * 0.75; } else b.w = 0;
      for (const s of big) { const dx = s.x - b.x, dz = s.z - b.z; if (hyp(dx, dz) < 20) { w = angd(b.h, Math.atan2(dx, dz)) > 0 ? -0.7 : 0.7; break; } }
      const v = (b.k === 'sail' ? 1.5 : 3.6) * (wet(b.x + Math.sin(b.h) * 6, b.z + Math.cos(b.h) * 6) ? 1 : 0.15); b.v += clamp(v - b.v, -2 * dt, 0.8 * dt); b.roll = (b.roll || 0) + (clamp(w, -1, 1) * (b.k === 'sail' ? 0.12 : -0.14) - (b.roll || 0)) * Math.min(1, dt); b.h += w * dt * 0.6; b.x += Math.sin(b.h) * b.v * dt; b.z += Math.cos(b.h) * b.v * dt;
    }
    C.boats = n;
  }

  // ---------- tractors: up and down the rows of the land beside a farm ----------
  const farms = []; if (econ && kinds.tractor) for (const q of econ.sites) if (q.k === 'cfarm') {
    const land = (x, z) => x > 6 && z > 6 && x < S - 6 && z < S - 6 && sim.nav.land[sim.nav.cell(x, z)] && !live.some(e => hyp(e.x - x, e.z - z) < e.len / 2 + 4 && e.pts.some(p => hyp(p[0] - x, p[1] - z) < e.w / 2 + 2)); let best = null, low = 6;
    for (let i = 0; i < 36; i++) { const a = i * 2.4, d = 16 + i * 0.5, cx = q.e.x + Math.cos(a) * d, cz = q.e.z + Math.sin(a) * d; let miss = i * 0.12; for (let u = -8; u <= 8; u += 4) for (let w = -6; w <= 6; w += 3) if (!land(cx + u, cz + w)) miss++; if (miss < low) { low = miss; best = [cx, cz]; } }
    if (best && farms.length < Q.farm) farms.push({ q, cx: best[0], cz: best[1], s: R() * 90, h: 0, x: best[0], z: best[1], v: 0 }); }
  function plough(dt) {
    const h = hour(); for (const t of farms) { t.on = h > 5.5 && h < 17 && t.q.state !== 'closed' && !war(t.x, t.z); if (!t.on || hyp(t.x - C.x, t.z - C.z) > C.r * 1.3) continue; const v = alert(t.x, t.z) ? 0 : 1.7; t.v += clamp(v - t.v, -3 * dt, dt); t.s += t.v * dt;
      // five rows of 14 units, joined by half circles, and back again
      const row = 14, gap = 2.6, arc = Math.PI * gap / 2, one = row + arc, all = one * 5, m = t.s % (all * 2), back = m >= all, u = back ? all * 2 - m : m, i = Math.min(4, u / one | 0), k = u - i * one, sg = i % 2 ? -1 : 1; let x, z; if (k < row || i === 4) { x = sg * (Math.min(k, row) - row / 2); z = (i - 2) * gap; } else { const a = (k - row) / arc * Math.PI; x = sg * (row / 2 + Math.sin(a) * gap / 2); z = (i - 2) * gap + (1 - Math.cos(a)) * gap / 2; }
      const nx = t.cx + x, nz = t.cz + z, dx = nx - t.x, dz = nz - t.z; if (hyp(dx, dz) > 0.002) t.h += clamp(angd(t.h, Math.atan2(dx, dz)), -1.6 * dt, 1.6 * dt); t.x = nx; t.z = nz; }
  }

  // ---------- drawing ----------
  const M = new THREE.Matrix4(), O = new THREE.Object3D(); O.rotation.order = 'YXZ';
  const stand = (x, z, h, sc, half) => { const s = Math.sin(h) * half, c = Math.cos(h) * half, a = world.heightAt(x + s, z + c), b = world.heightAt(x - s, z - c), sx = Math.cos(h) * half * 0.5, cz = -Math.sin(h) * half * 0.5, l = world.heightAt(x + sx, z + cz), r = world.heightAt(x - sx, z - cz); O.position.set(x, Math.max((a + b) / 2, world.heightAt(x, z) - 0.05) + 0.03, z); O.rotation.set(-Math.atan2(a - b, half * 2), h, Math.atan2(l - r, half)); O.scale.setScalar(sc); O.updateMatrix(); return O.matrix; };
  function draw(t) {
    bat.begin(); lamps?.begin(); const d = C.h; if (d < Q.far) for (const c of cars) if (c.on && seen(c.x, c.z, 3)) { const K = kinds[c.k], m = stand(c.x, c.z, c.h, K.scale, K.half); put(c.k, m, c.tin); if (lamps && d < 125) lamps.add(c.x, m.elements[13], c.z, c.h, K.half, K.wide, world.heightAt(c.x + Math.sin(c.h) * (K.half + 8), c.z + Math.cos(c.h) * (K.half + 8)), Math.min(1, dark) * (sim.see(c.x, c.z) ? 1 : 0.25) * (c.stop > 0.8 ? 0.35 : 1)); if (c.load) { M.copy(m); M.elements[12] += m.elements[4] * BED[1] + m.elements[8] * BED[2]; M.elements[13] += m.elements[5] * BED[1] + m.elements[9] * BED[2]; M.elements[14] += m.elements[6] * BED[1] + m.elements[10] * BED[2]; put('box', M, c.load); } }
    if (d < 95) for (const f of folk) if (f.on && !f.gone && seen(f.x, f.z, 2)) { O.position.set(f.x, world.heightAt(f.x, f.z) + 0.02, f.z); O.rotation.set(0, f.h, 0); O.scale.setScalar(1); O.updateMatrix(); put('p' + f.g + (f.p | 0), O.matrix, ONE); }
    if (d < Q.far) for (const b of boats) if (b.on && seen(b.x, b.z, 6)) { O.position.set(b.x, world.waterY + Math.sin(t * 1.3 + b.x) * 0.05, b.z); O.rotation.set(Math.sin(t * 1.1 + b.z) * 0.02, b.h, (b.roll || 0) + Math.sin(t * 0.9 + b.x) * 0.025); O.scale.setScalar(kinds[b.k].scale); O.updateMatrix(); put(b.k, O.matrix, b.k === 'sail' ? PALE : ONE); }
    for (const f of farms) if (f.on && d < 130 && seen(f.x, f.z, 3)) put('tractor', stand(f.x, f.z, f.h, 0.8, 1.2), ONE);
    bat.end(); C.lit = lamps ? lamps.end() : 0;
  }
  const BED = [0, 0.92, -0.55];   // where the freight box stands on the lorry (model units)

  let T = 0; const dir = new THREE.Vector3(); const out = { stats: C, graph: G, cars, folk, boats, farms, bat,
    update(dt, cam) {
      T += dt; cam.updateMatrixWorld(); fr.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); cam.getWorldDirection(dir); eye.x = cam.position.x; eye.y = cam.position.y; eye.z = cam.position.z; eye.k = cam.projectionMatrix.elements[5] * (typeof innerHeight === 'number' && innerHeight || 900) * 0.5; const y = Math.max(5, cam.position.y - world.heightAt(clamp(cam.position.x, 0, S), clamp(cam.position.z, 0, S))), k = Math.min(y / Math.max(0.2, -dir.y), 260);
      const x = clamp(cam.position.x + dir.x * k, 0, S), z = clamp(cam.position.z + dir.z * k, 0, S); if (hyp(x - C.x, z - C.z) > C.r * 0.9) warm = Math.min(warm, 1); C.x = x; C.z = z; C.h = k; C.r = clamp(k * 1.05 + 25, 60, 190); C.fr = clamp(k * 0.62 + 4, 22, 56);
      if ((tick -= dt) <= 0 || warm < 3) { tick = 0.3; near = live.filter(e => hyp(e.x - C.x, e.z - C.z) < C.r + e.len / 2); near.sum = near.reduce((a, e) => a + e.len, 0); look(); kerbs = near.filter(e => (e.k === 'street' || !civil && towns.some(t => hyp(e.x - t[0], e.z - t[1]) < 30)) && !e.cut && hyp(e.x - C.x, e.z - C.z) < C.fr + e.len / 2); for (const e of loops) if (hyp(e.x - C.x, e.z - C.z) < 80) { e.calm = alert(e.x, e.z); e.hot = war(e.x, e.z); if (e.one) { if (!e.site.dead) kerbs.push(e); } else if (e.site.state !== 'closed') kerbs.push(e, e, e); } big = ships(); C.wet = false; for (let i = 0; i < 24 && !C.wet; i++) { const a = i * 2.4, r = C.r * Math.sqrt(i / 24); C.wet = wet(C.x + Math.cos(a) * r, C.z + Math.sin(a) * r); } }
      for (let left = Math.min(dt, 0.5); left > 0; left -= 0.1) { const d = Math.min(left, 0.1); drive(d); walk(d); sail(d); plough(d); if (warm < 3) warm++; } draw(T); C.calls = bat.calls + (C.lit ? 1 : 0); C.tris = bat.tris;
    },
    dispose() { lamps?.dispose(); bat.dispose(); for (const [t, m] of mats) { t.unbind?.(m); m.dispose(); } mats.length = 0; } };
  return out;
}
