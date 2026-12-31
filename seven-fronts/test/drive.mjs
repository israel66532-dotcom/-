// How vehicles drive in the picture (drive.js, hubs.js): node test/drive.mjs
import fs from 'node:fs'; import * as THREE from 'three';
import { Drive, RIDE } from '../src/drive.js'; import { HUBS, findWheels } from '../src/hubs.js'; import { UNITS } from '../src/data.js'; import { parseModelFile, decodeMesh } from '../src/models-ext-parse.js';
let bad = 0; const ok = (c, t, x = '') => { console.log(c ? 'ok  ' : 'FAIL', t, x); if (!c) bad++; };
const calls = { plume: 0, scar: 0 }, view = { frame: 0, world: { quality: 'med', surfaceAt: () => 1 }, sim: { m: {}, ents: [] }, fx: { plume(...a) { calls.plume++; if (!a.slice(0, 7).every(Number.isFinite)) calls.nan = 1; }, scar(...a) { calls.scar++; if (!a.every(Number.isFinite)) calls.nan = 1; } } };
const car = k => ({ k, id: 1, x: 0, y: 0, z: 0, h: 0, th: 0, sp: 0, fireT: 0, def: UNITS[k], kind: 'veh' }), pic = () => ({ g: new THREE.Group(), body: {} });
const lean = (o, e) => { const v = new THREE.Vector3(0, 1, 0).applyQuaternion(o.g.quaternion); return [v.x, v.z]; };
const frame = (D, o, e, dt) => { view.frame++; const y = D.yaw(o, e, dt); o.g.position.set(e.x, e.y, e.z); o.g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), y); D.body(o, e, dt, o.g); D.ground(o, e, dt); };
for (const k of ['jeep', 'merkava']) for (const a of [0, 1.57, 3.14]) {      // a push tips the hull the way it is pushed: at its peak after .22 s, at rest again soon
  const D = new Drive(view), e = car(k), o = pic(); D.yaw(o, e, 0, true); frame(D, o, e, 1 / 60); D.kick(o, a, .05); let peak = 0, at = 0, late = 0; for (let t = 0; t < 3; t += 1 / 60) { frame(D, o, e, 1 / 60); const [x, z] = lean(o, e), q = x * Math.sin(a) + z * Math.cos(a); if (q > peak) { peak = q; at = t; } if (t > 1.6) late = Math.max(late, Math.abs(q)); }
  ok(Math.abs(peak - .05) < .012 && Math.abs(at - .22) < .06 && late < .004, `${k}: pushed towards ${a}`, `peak ${peak.toFixed(3)} at ${at.toFixed(2)} s, later ${late.toFixed(4)}`);
}
for (const k in RIDE) {      // a round of curves with stops: no wild angle, no NaN, the tail stays behind the nose
  const D = new Drive(view), e = car(k), o = pic(), top = e.def.sp; D.yaw(o, e, 0, true); let lag = 0, tilt = 0; calls.plume = calls.scar = 0;
  for (let i = 0; i < 900; i++) { const t = i / 45, dt = i % 97 ? 1 / 45 : .3; e.sp = Math.max(0, Math.min(top, e.sp + (t % 6 < 4.5 ? 6 : -14) * dt)); e.h += Math.sin(t) * 1.6 * dt * Math.min(1, e.sp); e.x += Math.sin(e.h) * e.sp * dt; e.z += Math.cos(e.h) * e.sp * dt; if (i % 200 === 199) e.fireT = t; frame(D, o, e, dt); lag = Math.max(lag, Math.abs(Math.atan2(Math.sin(e.h - o.ride.yaw), Math.cos(e.h - o.ride.yaw)))); const [x, z] = lean(o, e); tilt = Math.max(tilt, Math.hypot(x, z)); }
  ok(lag <= .51 && tilt < (k === 'moto' ? .6 : .3) && calls.plume > 20 && calls.scar > 5 && !calls.nan, `${k}: a round`, `tail ${lag.toFixed(2)}, tilt ${tilt.toFixed(2)}, dust ${calls.plume}, marks ${calls.scar}`);
}
for (const k in HUBS) {
  const f = parseModelFile(new Uint8Array(fs.readFileSync(new URL(`../assets/models/${k}.bin`, import.meta.url)))), n = f.header.nodes.find(q => q.name === 'hull') || f.header.nodes[0], d = decodeMesh(f, n.lods[0]), w = findWheels(k, d), num = new Set(w.hub), want = HUBS[k].ax.length * (HUBS[k].x ? 2 : 1); let mix = 0; for (let t = 0; t < w.index.length; t += 3) if (w.hub[w.index[t]] !== w.hub[w.index[t + 1]] || w.hub[w.index[t]] !== w.hub[w.index[t + 2]]) mix++;
  ok(num.size - (num.has(0) ? 1 : 0) >= want && !mix && w.index.length === d.index.length, `${k}: every wheel found, no triangle torn`, `${num.size - 1} wheels, ${w.nv - d.nv} corners doubled`);
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
