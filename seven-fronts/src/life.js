// Civil life around the camera: cars and buses between homes and work, lorries between port, industry and markets, tractors, small craft and people
// on foot (life-town.js). Only a picture: nothing here is known to the rules, blocks a unit or takes a click. Models come from assets/life (instanced).
//   createLife(scene, world, sim, quality) -> { update(dt, cam), dispose(), stats }
// Traffic runs on a graph made of world.roads and the city streets. A fixed number of travellers lives near the camera; whoever is left behind out of
// sight appears again elsewhere. While an area is under alert its traffic stands at the kerb and people are indoors; nobody goes where fighting is.
import * as THREE from 'three';
import { Batches } from './models-ext-draw.js';
import { extModel, extStore } from './models-ext.js';
import { CAR_SCALE, LORRY_SCALE, CAR_PAINTS } from './life-files.js';
import { cityPlans } from './cities.js';
import { createTown } from './life-town.js';
import { createAirport, AIRPORT } from './life-air.js';
import { halfRoad, halfStreet, wide, yardAreas } from './world-streets.js';

const TIERS = { low: { cars: 40, boats: 4, farm: 3, lod: 1, far: 140, kinds: 4 }, med: { cars: 76, boats: 7, farm: 4, lod: 1, far: 180, kinds: 5 }, high: { cars: 125, boats: 10, farm: 6, lod: 0, far: 220, kinds: 7 }, ultra: { cars: 165, boats: 14, farm: 6, lod: 0, far: 250, kinds: 7 } };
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
  // towns live on during the war: people and cars in the streets, all inside when the sirens sound. No traffic goes where the armies fight
  const Q = TIERS[quality] || TIERS.high, store = extStore(), S = world.size; if (!store) return null;
  const lean = quality === 'low' || quality === 'med', bat = new Batches(scene, lean), mats = [], kinds = {};
  const load = (file, key, names, scale) => { const m = extModel(file), t = m && store.textures(file); if (!t) return; const mat = world.makeUnitMat({ map: t.map, normalMap: t.normalMap, ormMap: t.ormMap, side: m.ds ? THREE.DoubleSide : THREE.FrontSide }); if (!mat || !mat.map) return; t.bind(mat); mats.push([t, mat]);
    for (const n of m.nodes) if (!names || names.includes(n.name)) { const L = n.lods, bb = (L[0] || L[1] || L[2])?.boundingBox; if (bb) kinds[key(n.name)] = { L, mat, scale, half: bb.max.z * scale, wide: bb.max.x * scale, rad: (L[0] || L[1] || L[2]).boundingSphere.radius, b: [null, null, null], cb: null }; } };
  load('lcars', n => n, CARS.slice(0, Q.kinds).map(c => c[0]), CAR_SCALE); load('lwork', n => n, null, LORRY_SCALE); load('lmisc', n => n, null, 1);
  if (kinds.yacht) kinds.yacht.scale = YACHT; if (kinds.sail) kinds.sail.scale = SAIL;
  // detail from the size on screen (radius in pixels, eye.k: pixels per unit at distance 1); under two pixels nothing is drawn. On weak graphics
  // chips the shadow comes from the coarsest level, and only around the point the camera looks at
  const eye = { x: 0, y: 0, z: 0, k: 0 };
  const put = (k, M, c) => { const K = kinds[k]; if (!K) return; const e = M.elements, px = K.rad * Math.hypot(e[0], e[1], e[2]) * eye.k / Math.max(1, Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z)); if (px < 2) return;
    const w = px > 52 ? Q.lod : px > 21 ? 1 : 2, l = K.L[w] ? w : K.L[1] ? 1 : 0, b = K.b[l] ||= bat.make(K.L[l], K.mat, 8); bat.push(b, M, c[0], c[1], c[2]);
    if (lean && hyp(e[12] - C.x, e[14] - C.z) < clamp(C.h * 0.95, 48, 120)) bat.push(K.cb ||= bat.make(K.L[2] || K.L[1] || K.L[0], K.mat, 8, true), M, 1, 1, 1); };
  const col = new THREE.Color(), lin = (h, k = 1.12) => { col.setHex(h); return [col.r * k, col.g * k, col.b * k]; }, ONE = [1, 1, 1], PALE = [1.7, 1.66, 1.55], PAINT = CAR_PAINTS.map(([h, w]) => [lin(h), w]), BOXES = [0xa84a38, 0x3d6288, 0xd8d5cc, 0x4d7a5c, 0xc58a3a, 0x7b8086].map(h => lin(h));

  const dark = world.env?.lights || 0, lamps = dark > 0 ? carLights(scene, Q.cars) : null, sun = dark > 0.8 ? 0.15 : dark > 0 ? 0.6 : 1;   // sun: how much goes on in the streets of a theatre without a clock
  const G = graphOf(world, sim), live = G.edges.filter(e => !e.dead || e.k === 'street'), econ = sim.econ || null, civil = !!econ || (sim.m.cities || []).length > 0;
  // where people go: places of work, homes, and the stations of freight. The distance fields are worked out when first asked for
  const goals = [], goal = (x, z, t, w) => { const n = G.near(x, z); if (n >= 0) goals.push({ x, z, t, w, n, D: null }); };
  for (const q of econ ? econ.sites : []) { if (q.k === 'crig') continue; const w = { chitech: 5, cindustry: 3, cairport: 3, cport: 2, cmarket: 2 }[q.k] || 1; goal(q.e.x, q.e.z, 'work', w); if (/cport|cindustry|cmarket|cfarm|cminerals|cairport/.test(q.k)) goal(q.e.x, q.e.z, 'freight', w); }
  const plans = cityPlans(sim.m).filter(Boolean), towns = plans.length ? plans.map(p => [p.x, p.z]) : (sim.m.towns || []); for (const t of towns) {   // several addresses in every town, so that nobody queues for one crossing
    const L = G.nodes.filter(n => n.out.length && hyp(n.x - t[0], n.z - t[1]) < 52), st = Math.max(1, L.length / 7); if (!L.length) { goal(t[0], t[1], 'home', 3); goal(t[0], t[1], 'work', 2); } for (let i = 0; i < L.length; i += st) { const n = L[i | 0]; goal(n.x, n.z, 'home', 0.6); if ((i / st | 0) % 2) goal(n.x, n.z, 'work', 0.7); } }
  const goalFor = (t, x, z) => { let L = goals.filter(g => g.t === t).map(g => [g, g.w / (30 + hyp(g.x - x, g.z - z))]); return L.length ? pickW(L) : null; };
  const hour = () => (econ ? econ.hour : 11);

  // ---------- state of the surroundings, a few times a second ----------
  let warm = 0, tick = 0, mob = [], foes = [], total = civil ? Q.cars : Math.min(48, Q.cars * 0.7 | 0);
  const C = { x: S / 2, z: S / 2, r: 90, h: 60 }, fr = new THREE.Frustum(), PM = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 3), seen = (x, z, r = 3) => { sph.center.set(x, world.heightAt(x, z), z); sph.radius = r; return fr.intersectsSphere(sph); };
  const alert = (x, z) => { for (const a of sim.alerts || []) if (hyp(a.x - x, a.z - z) < 62) return true; return false; };
  const war = (x, z) => { for (const f of foes) if (hyp(f[0] - x, f[1] - z) < f[2]) return true; return false; };
  // roads that run into a base or under a building are closed there, also when it is built later: e.cut = [from, to] along the road
  // bases are closed to civilians: no car, no walker and no group inside their fence, nor near a building of the enemy
  const yards = yardAreas(sim.m).map(a => [a[1], a[2], a[3] / 2]), foeB = (sim.m.foes || []).map(f => [f.x, f.z]);
  const inBase = (x, z, m = 0) => { for (const y of yards) if (Math.abs(x - y[0]) < y[2] + m && Math.abs(z - y[1]) < y[2] + m) return true; for (const f of foeB) if (hyp(x - f[0], z - f[1]) < 12 + m) return true; return false; };
  for (const e of G.edges) { let a = -1, b = -1; e.pts.forEach((p, i) => { if (inBase(p[0], p[1], 2)) { if (a < 0) a = e.D[i]; b = e.D[i]; } }); if (a >= 0) e.yard = [a - 3, b + 3]; }
  let built = -1; const HQ = 9, WALL = 2.6;
  function closeRoads() {
    let sig = 0; const B = []; for (const e of sim.ents) if (e.isB && !e.dead && e.def.s && !e.def.civ && !e.def.econ && !e.def.neutral && (e.team === 0 || e.spot)) { sig = (sig * 31 + e.id + 1) | 0; B.push([e.x, e.z, Math.cos(e.h || 0), Math.sin(e.h || 0), e.def.s[0] / 2 + (e.k === 'hq' ? HQ : WALL), e.def.s[1] / 2 + (e.k === 'hq' ? HQ : WALL)]); }
    if (sig === built) return; built = sig;
    for (const e of G.edges) { let a = -1, b = -1; for (const y of B) { if (hyp(y[0] - e.x, y[1] - e.z) > e.len / 2 + 30) continue; for (let i = 0; i < e.pts.length; i++) { const dx = e.pts[i][0] - y[0], dz = e.pts[i][1] - y[1]; if (Math.abs(dx * y[2] - dz * y[3]) < y[4] && Math.abs(dx * y[3] + dz * y[2]) < y[5]) { if (a < 0 || e.D[i] < a) a = e.D[i]; if (e.D[i] > b) b = e.D[i]; } } } e.cut = a < 0 ? null : [a - 1.5, b + 1.5]; if (e.yard) e.cut = e.cut ? [Math.min(e.cut[0], e.yard[0]), Math.max(e.cut[1], e.yard[1])] : e.yard; if (e.k === 'street' && e.w < 3.5) e.cut = [0, e.len]; }      // (the short lanes of a village: on foot only)
    for (const g of goals) g.D = null; for (const c of cars) if (c.on) { const s = c.f ? c.s : c.e.len - c.s; if (c.e.cut && s > c.e.cut[0] && s < c.e.cut[1]) c.on = false; else aim(c); }
  }
  function look() {
    mob = []; foes = []; for (const e of sim.ents) { if (e.dead) continue; if (e.team === 1) { if (!e.def.fly && (e.isB ? e.spot : sim.sees(e))) foes.push([e.x, e.z, e.isB ? 26 : 34]); }   // (only what the player sees: an empty street must not give a hidden cell away)
      if (!e.isB && !e.def.fly && e.kind !== 'ship' && hyp(e.x - C.x, e.z - C.z) < C.r + 20 && (e.team !== 1 || sim.see(e.x, e.z))) mob.push(e); }
    closeRoads();
    for (const e of live) if (hyp(e.x - C.x, e.z - C.z) < C.r * 1.5 + e.len / 2) { e.hot = war(e.x, e.z); e.calm = alert(e.x, e.z); }
  }

  // ---------- road traffic ----------
  const cars = [], lane = e => e.k === 'street' ? (wide(e.w) ? 1.15 : e.w < 4.2 ? 0.8 : 0.92) : Math.max(0.85, e.w / 4), P = [0, 0, 0, 0];
  const along = (e, s) => { const D = e.D, n = D.length; let a = 0, b = n - 1; s = clamp(s, 0, e.len); while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= s) a = m; else b = m; } const p = e.pts[a], q = e.pts[b], l = D[b] - D[a] || 1, f = (s - D[a]) / l; P[0] = p[0] + (q[0] - p[0]) * f; P[1] = p[1] + (q[1] - p[1]) * f; P[2] = (q[0] - p[0]) / l; P[3] = (q[1] - p[1]) / l; return P; };
  // point of a traveller: s runs in his own direction, he keeps to the right (seen along +dir the right side is (-dz, dx))
  const spot = (c, s, o) => { const e = c.e, p = along(e, c.f ? s : e.len - s), k = c.f ? 1 : -1, dx = p[2] * k, dz = p[3] * k; c.tx = p[0] - dz * o; c.tz = p[1] + dx * o; c.dx = dx; c.dz = dz; };
  function kindOf() { const h = hour(), f = goals.some(g => g.t === 'freight') ? 0.1 : 0.04, r = R(); if (r < 0.07) return 'bus'; if (r < 0.07 + f) return h > 5 && h < 21 ? 'flat' : 'van'; if (r < 0.13 + f) return 'van'; if (r < 0.145 + f) return 'refuse'; return null; }
  function aim(c) { const h = hour(); c.g = c.k === 'flat' || c.k === 'van' ? goalFor('freight', c.x, c.z) || goalFor('work', c.x, c.z) : goalFor(c.k === 'bus' || c.k === 'refuse' ? (R() < 0.5 ? 'home' : 'work') : h > 4.5 && h < 11 ? (R() < 0.85 ? 'work' : 'home') : h > 15 ? (R() < 0.88 ? 'home' : 'work') : R() < 0.5 ? 'home' : 'work', c.x, c.z); if (c.g && !c.g.D) c.g.D = field(G, c.g.n); }
  const touching = (c, ahead, pad) => { const K = kinds[c.k]; for (const a of cars) if (a.on && a !== c && Math.abs(a.x - c.x) < 14 && Math.abs(a.z - c.z) < 14 && meets(c.x, c.z, c.h, K, ahead, a, kinds[a.k].half, kinds[a.k].wide, pad)) return a; return null; };
  function spawn(c, any) {
    for (let t = 0; t < 14; t++) { const e = near[R() * near.length | 0]; if (!e) return false; if (e.hot || e.cut || e.block || R() * 9 > e.w * (e.k === 'road' ? 1 : 1.3)) continue; const s = R() * e.len, p = along(e, s), x = p[0], z = p[1]; if (hyp(x - C.x, z - C.z) > C.r || !any && seen(x, z, 4)) continue;
      if (cars.some(o => o.on && o.e === e && hyp(o.x - x, o.z - z) < 7)) continue; const k = kindOf(); c.k = k && kinds[k] ? k : pickW(CARS.slice(0, Q.kinds)); if (!kinds[c.k]) return false; if ((c.k === 'bus' || c.k === 'refuse' || c.k === 'flat') && narrow(e)) continue;
      c.e = e; c.f = R() < 0.5; c.s = c.f ? s : e.len - s; c.x = x; c.z = z; c.on = true; c.v = 0; c.o = lane(e); c.tin = c.k === 'flat' || c.k === 'bus' || c.k === 'refuse' ? ONE : c.k === 'van' ? PAINT[R() < 0.7 ? 0 : 1][0] : pickW(PAINT); c.load = c.k === 'flat' && R() < 0.8 ? BOXES[R() * BOXES.length | 0] : null; c.top = 0.85 + R() * 0.35; aim(c);
      if (c.g) { const D = c.g.D, A = D[e.a], B = D[e.b]; c.f = B < A; c.s = c.f ? s : e.len - s; } spot(c, c.s, c.o); c.x = c.tx; c.z = c.tz; c.h = Math.atan2(c.dx, c.dz); if (touching(c, 0, .5)) { c.on = false; continue; } leave(c); c.v = 3; c.stop = c.jam = 0; c.wide = kinds[c.k].wide; c.big = c.k === 'bus' || c.k === 'refuse'; c.man = null; return true; }
    return false;
  }
  function turn(c) {   // the next road at a crossing: mostly the way to the goal; chosen before he drives in (see drive)
    const n = c.f ? c.e.b : c.e.a, N = G.nodes[n], q = c.next; c.next = null; if (q && q.at === c.e && !q.e.dead && !q.e.cut) { c.s = Math.max(0, c.s - c.e.len); c.e = q.e; c.f = q.f; return; } choose(c, n, N); }
  function choose(c, n, N, no) {
    let L = N.out.filter(e => e !== c.e && !e.dead && !e.cut && !e.hot); if (!L.length) L = N.out.filter(e => e !== c.e && !e.dead && !e.cut); if (!L.length || c.g && c.g.D[n] < 1) { if (!L.length && !seen(c.x, c.z, 4)) { c.on = false; return; } aim(c); if (!L.length) { c.f = !c.f; c.s = 0; return; } }
    if (c.big || c.k === 'flat') { const W = L.filter(e => !narrow(e)); if (W.length) L = W; }
    if (no && L.length > 1) L = L.filter(e => e !== no);
    let b = L[R() * L.length | 0]; if (c.g && R() < 0.85) { const v = e => c.g.D[e.a === n ? e.b : e.a] + e.len + (full.has(e.i * 2 + (e.a === n ? 1 : 0)) ? 40 : 0) + (e.block ? 60 : 0); for (const e of L) if (v(e) < v(b)) b = e; } c.s = 0; c.f = b.a === n; c.e = b;
  }
  // two vehicles as three circles each: does c, moved on by `ahead` and with its middle at (x, z), touch a?
  const meets = (x, z, h, K, ahead, a, H2, W2, pad) => { const s = Math.sin(h), t = Math.cos(h), u = Math.sin(a.h), w = Math.cos(a.h), m = K.wide + W2 + pad, g = Math.max(0, K.half - K.wide), G = Math.max(0, H2 - W2); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const dx = x + s * (ahead + i * g) - a.x - u * j * G, dz = z + t * (ahead + i * g) - a.z - w * j * G; if (dx * dx + dz * dz < m * m) return true; } return false; };
  // how deep a vehicle at (x, z, h) would lie in another one (0: free)
  const deep = (x, z, h, K, a, A) => { const s = Math.sin(h), t = Math.cos(h), u = Math.sin(a.h), w = Math.cos(a.h), m = K.wide + A.wide + .04, g = Math.max(0, K.half - K.wide), G = Math.max(0, A.half - A.wide); let p = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) p = Math.max(p, m - hyp(x + s * i * g - a.x - u * j * G, z + t * i * g - a.z - w * j * G)); return p; };
  // is there room for him behind the crossing? (otherwise he would stand on it and block everybody)
  const room = (c, q, K, N) => { for (const a of cars) if (a.on && a !== c) { const A = kinds[a.k]; if (a.e === q.e && a.f === q.f && a.s - A.half < K.half * 2 + 1.2) return false; if (hyp(a.x - N.x, a.z - N.z) < 2.1 + A.wide && a.node === N) return false; } return true; };
  const ahead = (c, n, N, no) => { const e = c.e, f = c.f, s = c.s; choose(c, n, N, no); const q = c.on && c.e !== e ? { e: c.e, f: c.f, at: e } : null; c.e = e; c.f = f; c.s = s; return q; };
  const passing = (c, a) => a.e === c.e && a.f !== c.f && Math.cos(a.h - c.h) < -0.8 && Math.abs((a.x - c.x) * Math.cos(c.h) - (a.z - c.z) * Math.sin(c.h)) > 1.3;
  /** A step of a vehicle: only forwards, the way it points, and never into the place of another one. It steers for a point of its lane a little ahead. */
  function roll(c, K, dt) {
    const L = Math.max(1.6, K.half * 1.1) + c.v * .18, over = c.s + L - c.e.len, q = c.next;
    if (over > 0 && q && q.at === c.e && !q.e.cut) { const e = c.e, f = c.f; c.e = q.e; c.f = q.f; spot(c, Math.min(over, q.e.len), lane(q.e)); c.e = e; c.f = f; }      // round the corner within his own lane
    else { spot(c, Math.min(c.s + L, c.e.len), c.o); if (over > 0) { c.tx += c.dx * over; c.tz += c.dz * over; } }
    const dx = c.tx - c.x, dz = c.tz - c.z, d = hyp(dx, dz), off = angd(c.h, Math.atan2(dx, dz)), sharp = Math.abs(off), v = Math.min(c.v, sharp > 1 ? 1.6 : sharp > .5 ? 2.8 : 99), dh = d > .3 ? clamp(off * 4, -1, 1) * Math.min(3.2, v * 1.5) * dt : 0;
    let h = c.h + dh, st = v * dt; if (d < .5) st *= .5; const x = c.x + Math.sin(h) * st, z = c.z + Math.cos(h) * st;
    for (const a of cars) if (a !== c && a.on && Math.abs(a.x - x) < 8 && Math.abs(a.z - z) < 8 && !passing(c, a)) { const A = kinds[a.k], n = deep(x, z, h, K, a, A); if (n > 0 && n > deep(c.x, c.z, c.h, K, a, A) - 1e-4) { c.v = 0; return; } }
    c.h = h; c.x = x; c.z = z; c.v = Math.min(c.v, v + 1); c.s += st * clamp(1 + (L - d) * .7, 0, 1.5);      // the place on the road follows the vehicle, not the other way round
  }
  // streets with a house close to the kerb are no way for a bus or a lorry
  const narrow = e => e.k === 'street' && (e.slim ??= (() => { for (let s = 0; s <= e.len; s += 2) { const p = along(e, s); if (town.hit(p[0], p[1], 2.9)) return true; } return false; })());
  let clock = 0; const leave = c => { if (c.node) { if (c.node.hold === c) c.node.hold = null; c.node = null; } };      // crossings: one vehicle at a time, the others wait at the line
  let near = [], full = new Set();   // full: road sides with a queue at their beginning
 
  function drive(dt) {
    clock += dt;
    const h = hour(); let want = Math.round(total * (econ ? 0.14 + 0.5 * bump(h, 5.5, 8, 18, 22) + 0.36 * Math.max(bump(h, 6, 7, 8.5, 10), bump(h, 15.5, 16.5, 18, 19.5)) : 0.55 + 0.35 * sun) * Math.min(1, near.sum / 420 + 0.1)); want = Math.min(want, near.sum / (civil ? 13 : 19) | 0); let n = 0; C.want = want;
    while (cars.length < want) cars.push({ on: false, h: 0, x: 0, z: 0, n: cars.length });
    const by = new Map(); for (const c of cars) if (c.on) { const k = c.e.i * 2 + (c.f ? 1 : 0); let l = by.get(k); if (!l) by.set(k, l = []); l.push(c); } full.clear(); for (const [k, l] of by) { l.sort((a, b) => a.s - b.s); if (l[0].s < 4 && l[0].v < 1.5 || l.length * 6.5 > l[0].e.len) full.add(k); }
    for (const c of cars) {
      if (!c.on) { if (n < want && (warm < 3 || R() < dt * 2.5)) spawn(c, warm < 3); if (c.on) n++; continue; }
      n++; const far = hyp(c.x - C.x, c.z - C.z) > C.r * 1.25; if (far && !seen(c.x, c.z, 4) || n > want && !seen(c.x, c.z, 4) || (c.e.hot || c.jam > 3.5) && !seen(c.x, c.z, 4)) { c.on = false; c.jam = 0; continue; }
      const e = c.e, K = kinds[c.k], l = by.get(e.i * 2 + (c.f ? 1 : 0)), big = c.k === 'bus' || c.k === 'flat' || c.k === 'refuse'; let v = (e.k === 'highway' ? 11 : e.k === 'road' ? 6.5 : 5.5) * c.top * (big ? 0.8 : 1), o = lane(e);
      if (e.cut) { const a = c.f ? e.cut[0] : e.len - e.cut[1]; if (c.s < a + 1 && a - c.s < 5) { c.f = !c.f; c.s = e.len - c.s; aim(c); continue; } }   // road closed: turn round
      const i = l.indexOf(c), q = i >= 0 && l[i + 1]; if (q) { const gap = q.s - c.s - K.half - kinds[q.k].half - 1; if (gap < v * 1.1) v = Math.max(0, Math.min(v, gap * 0.9)); }
      else { const left = e.len - c.s; if (left < 7) v = Math.min(v, 4.5 + left * 0.4); }
      if (e.block) { const a = c.f ? e.block[0] : e.len - e.block[1], b = c.f ? e.block[1] : e.len - e.block[0]; if (c.s < a && a - c.s < 7 + K.half) v = Math.max(0, Math.min(v, a - c.s - K.half - 0.8)); else if (c.s >= a && c.s <= b && !seen(c.x, c.z, 4)) { c.on = false; continue; } }   // the demonstration: a queue forms before it
      { const n = c.f ? e.b : e.a, N = G.nodes[n], left = e.len - c.s; if (c.node && c.node !== N && c.s > K.half + 2.2) leave(c);
        if (N.out.length === 2 && left < K.half + 6 && (!c.next || c.next.at !== e || c.next.e.cut)) { c.next = ahead(c, n, N); if (!c.on) continue; }
        if (N.out.length > 2 && !e.calm && left < K.half + 8 && N.hold !== c) {
          if (!c.next || c.next.at !== e || c.next.e.cut) c.next = ahead(c, n, N); if (!c.on) continue;
          const h = N.hold, free = !h || !h.on || h.node !== N || hyp(h.x - N.x, h.z - N.z) > kinds[h.k].half + 7; let go = false;
          if (free && left < K.half + 5) { go = !c.next || room(c, c.next, K, N); if (!go && c.v < .3 && (c.pick = (c.pick || 0) + dt) > 3) { c.pick = 0; c.next = ahead(c, n, N, c.next && c.next.e); } }
          if (go) { leave(c); N.hold = c; N.since = clock; c.node = N; } else if (left > K.half + 1.2) v = Math.min(v, Math.max(0, (left - K.half - 3.8) * 1.1)); } }
      // units have the right of way: slow down for them and give them room
      c.hold = false; for (const u of mob) { const dx = u.x - c.x, dz = u.z - c.z, f = dx * c.dx + dz * c.dz, r = Math.abs(-dx * c.dz + dz * c.dx); if (f > -2 && f < 9 && r < 3.2) { o += 0.9; v = Math.min(v, f < 5 ? 0 : 2); if (f < 3.4 && r < 2.2) c.hold = true; } }
      // at crossings: whoever has somebody close in front of him waits, but not for ever
      if (v > 0.3) for (const a of cars) if (a.on && a !== c) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 170) continue; const s = Math.sin(c.h), t = Math.cos(c.h), A = kinds[a.k]; if (dx * s + dz * t < 0.4 || passing(c, a)) continue; const go = 0.7 + c.v * 0.4; const pad = Math.cos(a.h - c.h) < -0.5 ? 0.03 : 0.12; if (!meets(c.x, c.z, c.h, K, go, a, A.half, A.wide, pad) && !meets(c.x, c.z, c.h, K, go / 2, a, A.half, A.wide, pad)) continue;
        if (c.v < 0.5 && a.v < 0.5 && c.n < a.n && meets(a.x, a.z, a.h, A, 1, c, K.half, K.wide, 0.12) && !meets(c.x, c.z, c.h, K, 0.5, a, A.half, A.wide, -0.05)) continue; v = 0; break; }      // both wait for each other: the first of the two goes
      // people on the crossing go first
      if (c.jam > 1.2) c.go = clock + 3; if (v > 0.5) for (const a of town.all) if (a.st !== 'in' && !a.car) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 40) continue; const s = Math.sin(c.h), t = Math.cos(c.h), f = dx * s + dz * t; if (f > 0.3 && f < K.half + 2.6 && Math.abs(dx * t - dz * s) < K.wide + 0.22) { if (clock < c.go) { const k = (dx * t - dz * s < 0 ? -1 : 1) * 1.6 * dt; a.x += t * k; a.z -= s * k; v = Math.min(v, 1.2); continue; } v = 0; break; } }
      c.jam = clamp((c.jam || 0) + (c.v < 0.4 && !e.calm ? dt : -dt * 0.8), 0, 6);
      if (c.hold && !seen(c.x, c.z, 4)) { c.on = false; continue; }
      if ((c.held = c.v < .3 && !e.calm && !c.hold && !e.block ? (c.held || 0) + dt : 0) > 9 + c.n % 7) { c.held = 0; leave(c); c.f = !c.f; c.s = clamp(e.len - c.s, 0, e.len); aim(c); }      // a long jam: out of it the other way
      if (e.calm) { o = e.k === 'street' ? e.hr - (big ? 0.9 : 0.3) : e.w / 2 + (big ? 0 : 0.35); for (const p of town.parked) if (!p.hide && Math.abs(p.x - c.x) < 8 && Math.abs(p.z - c.z) < 8 && kinds[p.k] && meets(c.x - c.dz * (o - c.o), c.z + c.dx * (o - c.o), Math.atan2(c.dx, c.dz), K, 0.5, p, kinds[p.k].half, kinds[p.k].wide, 0.1)) { o = lane(e); break; } const mid = e.len < 14 || c.s > 6 && e.len - c.s > 6; v = c.stop > 0.8 && mid ? 0 : Math.min(v, 3); if (c.stop < 0.8 || mid) c.stop += dt * (0.6 + c.top * 0.4); } else if (c.stop > 0) { c.stop = c.man ? 1 : c.stop > 1 ? 1 : c.stop - dt * 0.5 * c.top; v = 0; }
      c.v += clamp(v - c.v, -9 * dt, 3.2 * dt); if (c.v < 0) c.v = 0; c.o += clamp(o - c.o, -1.2 * dt, 1.2 * dt); roll(c, K, dt); if (dt > 0) { const q = Math.min(1, dt * 5), m = big ? 2 : 1, y = c.ph === undefined ? 0 : Math.atan2(Math.sin(c.h - c.ph), Math.cos(c.h - c.ph)) / dt; c.lr = (c.lr || 0) + (clamp(y * c.v / 12, -1, 1) * .035 * m - (c.lr || 0)) * q; c.lp = (c.lp || 0) + (clamp((c.pv ?? c.v) - c.v, -5 * dt, 5 * dt) / dt * .005 * m - (c.lp || 0)) * q; c.ph = c.h; c.pv = c.v; }      // the body leans in curves and dives at the brake
      if (c.s >= e.len) { turn(c); if (!c.on) continue; }
      for (const u of mob) { const dx = c.x - u.x, dz = c.z - u.z, d = hyp(dx, dz), m = (u.def.r || 1.4) + (u.kind === 'inf' ? 0.4 : 0.95); if (d < m) { const k = (m - d) / (d || 1); c.x += (dx || 0.01) * k; c.z += dz * k; c.v = Math.min(c.v, 1); } }
    }
    C.cars = n;
  }

  // ---------- people on foot: along the kerbs of streets and round the market ----------
  // (a market has its own round: `loop`, a closed path that is no part of the road graph)
  const loops = (econ ? econ.sites : []).filter(q => q.k === 'cmarket').map(q => { const c = Math.cos(q.e.h || 0), n = Math.sin(q.e.h || 0), pts = [[-4.7, -4.9], [4.7, -4.9], [4.7, 4.9], [-4.7, 4.9], [-4.7, -4.9]].map(([a, b]) => [q.e.x + a * c + b * n, q.e.z - a * n + b * c]), D = [0, 9.4, 19.2, 28.6, 38.4]; return { pts, D, len: 38.4, w: 0, k: 'street', x: q.e.x, z: q.e.z, loop: true, site: q }; });
  if (!civil) for (const e of sim.ents) if (e.isB && e.team === 0 && /^house|^capt|^cstone/.test(e.k) && e.def.s) { const w = e.def.s[0] / 2 + 1.1, d = e.def.s[1] / 2 + 1.1, c = Math.cos(e.h || 0), n = Math.sin(e.h || 0), pts = [[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]].map(([a, b]) => [e.x + a * c + b * n, e.z - a * n + b * c]), D = [0, 2 * w, 2 * w + 2 * d, 4 * w + 2 * d, 4 * w + 4 * d]; loops.push({ pts, D, len: D[4], w: 0, k: 'street', x: e.x, z: e.z, loop: true, one: true, site: e }); }
  // ---------- people of the towns (life-town.js) ----------
  const foes0 = sim.m.foes || [], base = sim.m.player || [S / 2, S / 2], villages = sim.m.vill || [];
  const inTown = e => towns.some(t => hyp(e.x - t[0], e.z - t[1]) < 34); const paved = live.some(e => e.k === 'street'); for (const e of live) { e.foot = !paved && !civil && inTown(e); e.hr = e.k === 'street' ? halfRoad(e.w) : e.w / 2; e.hs = e.k === 'street' ? halfStreet(e.w) : e.w / 2 + 1.2; }
  const home = (x, z) => { let a = hyp(x - base[0], z - base[1]); for (const t of towns) a = Math.min(a, hyp(x - t[0], z - t[1])); for (const f of foes0) { const d = hyp(f.x - x, f.z - z); if (d < 42 || d < a) return false; } return true; };
  // the airport near Tel Aviv: its planes belong to the life of the country, not to the rules
  const air = sim.m.id === 'isr' ? createAirport({ world, sim, bat, C, seen, board: (...a) => town.board(...a) }) : null; if (air) air.A = AIRPORT;
  let kerbs = []; const town = createTown({ air, scene, world, sim, quality, plans, squares: world._debug?.T?.cities || [], sun, live, C, seen, alert, war, put: (k, M, c) => put(k, M, c), stand: (...a) => stand(...a), bat, cars, nodes: G.nodes, inBase, towns: [...towns, ...villages], home,
    beach: towns.map(t => [t[0], t[1], civil ? (plans.find(p => p.x === t[0] && p.z === t[1])?.r || 40) + 34 : 84]), mob: () => mob,
    car: () => [pickW(CARS.slice(0, Q.kinds)), pickW(PAINT)], car2: p => { const K = kinds[p.k]; if (K) { p.m ||= stand(p.x, p.z, p.h, K.scale, K.half).clone(); put(p.k, p.m, p.c); } } });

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
  const stand = (x, z, h, sc, half, lp = 0, lr = 0) => { const s = Math.sin(h) * half, c = Math.cos(h) * half, a = world.heightAt(x + s, z + c), b = world.heightAt(x - s, z - c), sx = Math.cos(h) * half * 0.5, cz = -Math.sin(h) * half * 0.5, l = world.heightAt(x + sx, z + cz), r = world.heightAt(x - sx, z - cz); O.position.set(x, Math.max((a + b) / 2, world.heightAt(x, z) - 0.05) + 0.03, z); O.rotation.set(lp - Math.atan2(a - b, half * 2), h, lr + Math.atan2(l - r, half)); O.scale.setScalar(sc); O.updateMatrix(); return O.matrix; };
  function draw(t) {
    bat.begin(); lamps?.begin(); const d = C.h; if (d < Q.far) for (const c of cars) if (c.on && seen(c.x, c.z, 3)) { const K = kinds[c.k], m = stand(c.x, c.z, c.h, K.scale, K.half, c.lp, c.lr); put(c.k, m, c.tin); if (lamps && d < 125) lamps.add(c.x, m.elements[13], c.z, c.h, K.half, K.wide, world.heightAt(c.x + Math.sin(c.h) * (K.half + 8), c.z + Math.cos(c.h) * (K.half + 8)), Math.min(1, dark) * (sim.see(c.x, c.z) ? 1 : 0.25) * (c.stop > 0.8 ? 0.35 : 1)); if (c.load) { M.copy(m); M.elements[12] += m.elements[4] * BED[1] + m.elements[8] * BED[2]; M.elements[13] += m.elements[5] * BED[1] + m.elements[9] * BED[2]; M.elements[14] += m.elements[6] * BED[1] + m.elements[10] * BED[2]; put('box', M, c.load); } }
    town.draw(t);
    if (d < Q.far) for (const b of boats) if (b.on && seen(b.x, b.z, 6)) { O.position.set(b.x, world.waterY + Math.sin(t * 1.3 + b.x) * 0.05, b.z); O.rotation.set(Math.sin(t * 1.1 + b.z) * 0.02, b.h, (b.roll || 0) + Math.sin(t * 0.9 + b.x) * 0.025); O.scale.setScalar(kinds[b.k].scale); O.updateMatrix(); put(b.k, O.matrix, b.k === 'sail' ? PALE : ONE); }
    for (const f of farms) if (f.on && d < 130 && seen(f.x, f.z, 3)) put('tractor', stand(f.x, f.z, f.h, 0.8, 1.2), ONE);
    bat.end(); C.lit = lamps ? lamps.end() : 0;
  }
  const BED = [0, 0.92, -0.55];   // where the freight box stands on the lorry (model units)

  let T = 0; const dir = new THREE.Vector3(); const out = { stats: C, graph: G, cars, kinds, town, air, spots: town.spots, boats, farms, bat,
    update(dt, cam) {
      T += dt; cam.updateMatrixWorld(); fr.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); cam.getWorldDirection(dir); eye.x = cam.position.x; eye.y = cam.position.y; eye.z = cam.position.z; eye.k = cam.projectionMatrix.elements[5] * (typeof innerHeight === 'number' && innerHeight || 900) * 0.5; const y = Math.max(5, cam.position.y - world.heightAt(clamp(cam.position.x, 0, S), clamp(cam.position.z, 0, S))), k = Math.min(y / Math.max(0.2, -dir.y), 260);
      const x = clamp(cam.position.x + dir.x * k, 0, S), z = clamp(cam.position.z + dir.z * k, 0, S); if (hyp(x - C.x, z - C.z) > Math.min(45, C.r * 0.6)) warm = 0; C.x = x; C.z = z; C.h = k; C.r = clamp(k * 1.05 + 25, 60, 190); C.fr = clamp(k * 0.62 + 4, 22, 56);
      if ((tick -= dt) <= 0 || warm < 3) { tick = 0.3; near = live.filter(e => hyp(e.x - C.x, e.z - C.z) < C.r + e.len / 2 && (civil || towns.some(t => hyp(e.x - t[0], e.z - t[1]) < 66 + e.len / 2))); near.sum = near.reduce((a, e) => a + e.len, 0); look(); kerbs = near.filter(e => (e.k === 'street' || e.foot) && !e.cut && hyp(e.x - C.x, e.z - C.z) < C.fr + e.len / 2); for (const e of loops) if (hyp(e.x - C.x, e.z - C.z) < 80) { e.calm = alert(e.x, e.z); e.hot = war(e.x, e.z); if (e.one) { if (!e.site.dead) kerbs.push(e); } else if (e.site.state !== 'closed') kerbs.push(e, e, e); } big = ships(); C.wet = false; for (let i = 0; i < 24 && !C.wet; i++) { const a = i * 2.4, r = C.r * Math.sqrt(i / 24); C.wet = wet(C.x + Math.cos(a) * r, C.z + Math.sin(a) * r); } }
      for (let left = Math.min(dt, 0.5); left > 0; left -= 0.1) { const d = Math.min(left, 0.1); drive(d); town.update(d, kerbs, warm, econ ? 0.42 + 0.58 * bump(econ.hour, 4.4, 5.8, 20.5, 23) : Math.max(0.45, sun)); sail(d); plough(d); air?.update(d); if (warm < 3) warm++; } draw(T); C.calls = bat.calls + (C.lit ? 1 : 0) + C.fcalls; C.tris = bat.tris + C.ftris;
    },
    dispose() { lamps?.dispose(); town.dispose(); air?.dispose(); bat.dispose(); for (const [t, m] of mats) { t.unbind?.(m); m.dispose(); } mats.length = 0; } };
  return out;
}
