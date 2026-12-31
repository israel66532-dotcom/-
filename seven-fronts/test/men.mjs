// The soldiers' walk (src/men.js) without a browser: a squad marches, rounds a corner, stops, rests and goes back.
// Fails when feet slide over the ground, a man jumps, or a model file does not fit the code.     usage: node test/men.mjs
import fs from 'node:fs';
import { Vector3 } from 'three';
import { parseModelFile, decodeMesh } from '../src/models-ext-parse.js';
import { squadPose, muster, drill, pose } from '../src/men.js'; import { GEAR } from '../src/men-fire.js'; import { solve, skin } from '../src/men-rig.js';
const DT = 1 / 60, TOES = ['lToeBase', 'rToeBase'], SPEED = { rifle: 5.6, spike: 5.2, commando: 6.6, militant: 5.4, kornet: 4.8, engineer: 5.4, matador: 5.4, rpg: 5.4, bomber: 7.2, pkm: 4.8, esniper: 5, mortar: 4.2, fpvteam: 5, negev: 4.8, medic: 6 }; let bad = 0;
const files = {}; for (const k in SPEED) files[k] = parseModelFile(new Uint8Array(fs.readFileSync(new URL(`../assets/models/${k}.bin`, import.meta.url))));
function march(k, sp) {
  const F = files[k], H = F.header, P = squadPose(H.nodes, H.rig), B = { a: new Float32Array(168), take: () => 0, at: () => 0 }, V = new Vector3(), toe = TOES.map(n => H.rig.b.indexOf(n));
  for (const n of H.nodes) for (const l of n.lods) { const d = decodeMesh(F, l); for (let v = 0; v < d.nv; v++) { let s = 0; for (let i = 0; i < 4; i++) { s += d.weights[v * 4 + i]; if (d.bones[v * 4 + i] >= P.rig.nb) throw Error(k + ': bone'); } if (s !== 255) throw Error(k + ': weights ' + s); } }
  const e = { id: 7, x: 0, z: 0, h: 0, sp: 0, hp: 100, mhp: 100, def: { sp }, tgt: null, th: 0 }, q = muster(e, P), way = [[0, 40], [40, 40], null, [10, 40]]; let i = 0, wait = 0, f = 0, slip = 0, on = 0, all = 0, allOn = 0, jump = 0, far = 0, back = 0, steps = 0, quick = 0, last = null; const ph = q.men.map(m => m.ph), pace = [0, 0, 0];
  while (i < way.length) {
    const p = way[i]; f++; if (!p) { e.sp = 0; if ((wait += DT) > 1.5) i++; } else { const dx = p[0] - e.x, dz = p[1] - e.z, d = Math.hypot(dx, dz); if (d < .5 + e.sp * DT) { i++; if (!way[i]) e.sp = 0; } else { const a = Math.atan2(dx, dz), t = Math.atan2(Math.sin(a - e.h), Math.cos(a - e.h)); e.h += Math.max(-9 * DT, Math.min(9 * DT, t)); e.sp = Math.min(sp, e.sp + sp * 6 * DT); e.x += Math.sin(a) * e.sp * DT; e.z += Math.cos(a) * e.sp * DT; } }
    const was = q.men.map(m => [m.x, m.z]); drill(q, e, P, DT, () => 0, f); const now = [];
    q.men.forEach((m, j) => {
      // steps a minute (over a quarter of a second), and the way he glides while he looks somewhere else
      const u = Math.hypot(m.vx, m.vz), n = Math.abs((m.ph - ph[j] + 1.5) % 1 - .5) / DT * 120; ph[j] = m.ph; pace[j] += (n - pace[j]) * DT / .25; if (u > 1) { steps = Math.max(steps, pace[j]); if (pace[j] > 215) quick += DT; if (Math.cos(Math.atan2(m.vx, m.vz) - m.h) < .5) back += u * DT; }
      if (f > 1) jump = Math.max(jump, Math.hypot(m.x - was[j][0], m.z - was[j][1]) / DT); far = Math.max(far, Math.hypot(m.x - e.x, m.z - e.z)); pose(B, P, m, f * DT); const feet = toe.map(b => { const a = B.a, o = b * 8, r = H.rig.r[b]; V.set(...r); const x = a[o], y = a[o + 1], z = a[o + 2], w = a[o + 3], X = 2 * (y * r[2] - z * r[1]), Y = 2 * (z * r[0] - x * r[2]), Z = 2 * (x * r[1] - y * r[0]); V.set(r[0] + w * X + y * Z - z * Y + a[o + 4], r[1] + w * Y + z * X - x * Z + a[o + 5], r[2] + w * Z + x * Y - y * X + a[o + 6]).applyMatrix4(m.matrixWorld); if (!Number.isFinite(V.x + V.y + V.z)) throw Error(k + ': not a number'); return [V.x, V.z, V.y - r[1] * m.s]; });
      const s = feet[0][2] <= feet[1][2] ? 0 : 1, c = [s, feet[s], Math.hypot(m.vx, m.vz), m.g > .98 && Math.abs(m.yr) < .6]; now.push(c); const l = last && last[j]; if (!l || l[0] !== s || c[1][2] > .02 || l[1][2] > .02 || c[2] < .5) return; const d = Math.hypot(c[1][0] - l[1][0], c[1][1] - l[1][1]); all += d; allOn += c[2] * DT; if (c[3]) { slip += d; on += c[2] * DT; }
    }); last = now;
  }
  return { straight: slip / on, all: all / allOn, top: jump, far, steps, quick, back: back / q.men.length };
}
for (const k in SPEED) for (const sp of [SPEED[k], 2.5]) { const r = march(k, sp), ok = r.straight < .05 && r.all < .1 && r.top < sp * 1.6 + 2 && r.far < 4.2 && r.steps < 240 && r.quick < 3 && r.back < .8; if (!ok) bad++; console.log((ok ? 'ok   ' : 'BAD  ') + k.padEnd(9), 'speed', sp, ' feet slide', (r.straight * 100).toFixed(1) + '% of the way,', (r.all * 100).toFixed(1) + '% with corner, start and stop;  fastest man', r.top.toFixed(1), ' farthest from the squad', r.far.toFixed(1), ' most steps a minute', r.steps.toFixed(0), ' backwards', r.back.toFixed(1)); }
// the table of barrels (src/men-fire.js) against the models: the point of the weapon that is furthest ahead, or highest for the mortar
for (const k in GEAR) {
  const F = files[k], P = squadPose(F.header.nodes, F.header.rig), R = P.rig, G = GEAR[k]; for (const name in G.at) {
    const i = R.pose[name], M = new Float32Array(R.nb * 8), d = decodeMesh(F, F.header.nodes[R.set[name]].lods[0]); solve(R, R.q.subarray(i * R.nq), R.t.subarray(i * 9), 1, 1, 0, M, 0); const p = skin(d.position, d.position, d.bones, d.weights, M).position; const a = k === 'mortar' ? 1 : 2, L = [];
    for (let v = 0; v < d.nv; v++) if (d.weights[v * 4] >= 200 && (d.bones[v * 4] === R.gun || d.bones[v * 4] === R.heavy)) L.push([p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]); const top = Math.max(...L.map(q => q[a])), E = L.filter(q => q[a] > top - .04), b = [0, 1, 2].map(j => j === a ? top : (Math.min(...E.map(q => q[j])) + Math.max(...E.map(q => q[j]))) / 2);
    if (!L.length || Math.hypot(b[0] - G.at[name][0], b[1] - G.at[name][1], b[2] - G.at[name][2]) > .2) { bad++; console.log('BAD ', k, name, 'the barrel ends at', b.map(v => v.toFixed(2)).join(' '), 'and not at', G.at[name].join(' ')); }
  }
  for (let s = 0; s < P.S.length; s++) if (G.slots.includes(s) && !G.at[P.act[s]]) { bad++; console.log('BAD ', k, 'no barrel for', P.act[s]); }
}

// a squad with nothing to do lives (src/men-wait.js), and an alarm finds all with the weapon up within half a second
{
  const st = { hang: 0, hold: 0, low: 9, quiet: 0, win: 0, near: 9, far: 0, late: 0, glide: 0, sec: 0, ns: 0, men: 0, up: 0, kinds: {} }, gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (const k in SPEED) for (let id = 1; id <= 12; id++) {
    const F = files[k], P = squadPose(F.header.nodes, F.header.rig), e = { id: id * 7, team: 1, k, x: 0, z: 0, h: id, sp: 0, hp: 100, mhp: 100, def: { sp: SPEED[k], model: k }, tgt: null, th: id }, q = muster(e, P), w = { t: 0, free: () => true, room: () => true, help: () => null, eyes: () => null }; let mark = null; const T = 40;
    for (let f = 1; f < T * 30; f++) {
      const old = q.men.map(m => [m.x, m.z]); w.t = f / 30; const t0 = performance.now(); drill(q, e, P, 1 / 30, () => 0, f, w); st.ns += performance.now() - t0; st.men += q.men.length;
      q.men.forEach((m, i) => { const u = Math.hypot(m.vx, m.vz); st.sec += 1 / 30; if (u > .5 && gap(Math.atan2(m.vx, m.vz), m.h) > 1.2) st.glide += u / 30; st.far = Math.max(st.far, Math.hypot(m.x, m.z)); st.kinds[m.act] = (st.kinds[m.act] || 0) + 1 / 30; if (f > 60 && Math.hypot(m.x - old[i][0], m.z - old[i][1]) * 30 > 3.2) { bad++; console.log('BAD ', k, 'a man who waits runs or jumps'); } for (const o of q.men) if (o !== m && f > 60) st.near = Math.min(st.near, Math.hypot(o.x - m.x, o.z - m.z)); });
      // every three seconds: has anybody done something that is seen from high up?
      if (f > 60) { if (!mark || w.t - mark.t >= 3) { if (mark) { st.win++; if (!mark.seen) st.quiet++; } mark = { t: w.t, seen: false, m: q.men.map(m => [m.x, m.z, m.h + m.tw, m.name]) }; } q.men.forEach((m, i) => { const o = mark.m[i]; if (Math.hypot(m.x - o[0], m.z - o[1]) > .5 || gap(m.h + m.tw, o[2]) > .45 || m.name !== o[3]) mark.seen = true; }); }
    }
    // the weapon hangs, and the hands are still on it
    { const R = P.rig, B = { a: new Float32Array(400), take: () => 0, at: () => 0 }, hand = R.nb > 10 ? F.header.rig.b.indexOf('rHand') : 0, at = b => { const o = b * 8, a = B.a, r = [0, 1, 2].map(i => F.header.rig.r[b][i]), [x, y, z, w] = a.slice(o, o + 4), X = 2 * (y * r[2] - z * r[1]), Y = 2 * (z * r[0] - x * r[2]), Z = 2 * (x * r[1] - y * r[0]); return [r[0] + w * X + y * Z - z * Y + a[o + 4], r[1] + w * Y + z * X - x * Z + a[o + 5], r[2] + w * Z + x * Y - y * X + a[o + 6]]; };
      for (const m of q.men) if (!m.gait && m.k >= 1 && m.low > .3) { const s = [m.g, m.low, m.size], d = l => { m.low = l; m.size = 1; pose(B, P, m, 0); return Math.hypot(...at(hand).map((v, i) => v - at(R.gun)[i])); }; m.g = 0; st.hold = Math.max(st.hold, Math.abs(d(s[1]) - d(0))); [m.g, m.low, m.size] = s; st.low = Math.min(st.low, m.low); } }
    // the alarm
    e.tgt = { x: 20, z: 5, dead: false }; e.th = Math.atan2(20, 5); let done = 0; for (let f = 1; f <= 45; f++) { w.t = 40 + f / 30; drill(q, e, P, 1 / 30, () => 0, 1200 + f, w); if (!done && q.men.every(m => gap(m.h + m.tw, e.th) < .35 && m.k >= .8 && !m.gait && P.act.includes(m.name))) done = f / 30; } for (const m of q.men) st.hang = Math.max(st.hang, m.low); st.up = Math.max(st.up, done || 9); if (!done || done > .5) { st.late++; if (process.env.SAY) console.log(k, id, done, q.men.map(m => [gap(m.h + m.tw, e.th).toFixed(2), m.k.toFixed(2), m.gait, m.name].join())); }
  }
  // .74 is the width of a man's shoulders
  const ok = st.quiet / st.win < .1 && st.near > .74 && st.far < 4.2 && st.glide / st.sec < .03 && !st.late && st.hold < .02 && st.low < 9 && st.hang < .1; if (!ok) bad++; console.log((ok ? 'ok   ' : 'BAD  ') + `waiting: nothing seen in ${(100 * st.quiet / st.win).toFixed(1)} % of 3 s, closest ${st.near.toFixed(2)}, furthest ${st.far.toFixed(2)}, glides ${(st.glide / st.sec).toFixed(4)} u/s, weapons up after ${st.up.toFixed(2)} s at most (${st.late} late), hand moves ${st.hold.toFixed(3)} on the hanging weapon, ${(st.ns / st.men * 1000).toFixed(1)} us a man, ` + Object.entries(st.kinds).map(([k, v]) => (k || '-') + ' ' + (100 * v / st.sec).toFixed(0) + '%').join(' '));
}
process.exit(bad ? 1 : 0);
