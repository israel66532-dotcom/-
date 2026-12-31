// A battle in the middle: the whole state of the simulation as plain data, and back. Objects are written once and referred to by number, so rings and
// shared references survive. What belongs to the program (tables, terrain, effects, functions) is never written, only pointed at.
import * as D from './data.js';
export const SAVE = 2;                                  // format; a save of another format or another version of the game is not offered (2: new land: the ways and blocked cells of an old battle no longer fit)
const SKIP = new Set(['mesh', 'tr']), SIM = new Set(['mesh', 'tr', 'snd', 'on', 'world', 'fx', 'jobs', 'flys']);      // the second set: fields of the simulation itself
const roots = extra => { const S = new Map(), seen = new Set(); const walk = (o, p) => { if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o)) return; seen.add(o); S.set(o, p); for (const k of Object.keys(o)) walk(o[k], p + '\u0001' + k); }; for (const k of Object.keys(D)) walk(D[k], k); return S; };
const at = p => p.split('\u0001').reduce((o, k) => o?.[k], D);
const plain = o => { const p = Object.getPrototypeOf(o); return p === Object.prototype || p === null; };

/** nothing in the air that only a function could finish (a drop, a supply plane, a strike still under way) */
export const quiet = s => !s.ended && !s.jobs.length && !s.flys.length;

export function pack(sim) {
  const S = roots(), ids = new Map(), out = [], todo = []; let odd = null;
  const ref = v => {
    if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v === undefined ? undefined : v;
    if (S.has(v)) return { s: S.get(v) }; let i = ids.get(v); if (i === undefined) { ids.set(v, i = out.length); out.push(null); todo.push(v); } return { i };
  };
  ref(sim);
  while (todo.length) {
    const o = todo.pop(), i = ids.get(o); let n;
    if (ArrayBuffer.isView(o)) n = { t: o.slice() }; else if (Array.isArray(o)) { n = { a: o.map(ref) }; const x = Object.keys(o).filter(k => !/^\d+$/.test(k)); if (x.length) n.x = x.map(k => [k, ref(o[k])]); }
    else if (o instanceof Map) n = { m: [...o].map(([k, v]) => [ref(k), ref(v)]) }; else if (o instanceof Set) n = { e: [...o].map(ref) };
    else { const cls = plain(o) ? 0 : o.constructor.name; if (cls && !Object.values(kin(sim)).includes(o)) { odd = cls; n = { z: 1 }; } else { n = { o: {} }; if (cls) n.c = cls; for (const k of Object.keys(o)) { if ((cls ? SIM : SKIP).has(k)) { if (k === 'tr' && o[k]) n.o.trail = 1; continue; } if (typeof o[k] === 'function') continue; n.o[k] = ref(o[k]); } } }
    out[i] = n;
  }
  return { nodes: out, odd };
}
// the parts of the simulation that are objects with methods of their own: one of each, found by the name of their class
function kin(sim) { const r = { Sim: sim }, go = o => { for (const k of Object.keys(o)) { const v = o[k]; if (!v || typeof v !== 'object' || k === 'world' || k === 'fx' || Array.isArray(v) || ArrayBuffer.isView(v) || v instanceof Map || v instanceof Set || plain(v)) continue; const n = v.constructor.name; if (!r[n]) { r[n] = v; go(v); } } }; go(sim); return r; }

/** puts a packed state into a freshly made simulation of the same mission, level and seed */
export function unpack(sim, data) {
  const N = data.nodes, K = kin(sim), made = N.map(n => n.t ? n.t.slice() : n.a ? [] : n.m ? new Map() : n.e ? new Set() : n.c ? K[n.c] : {}); if (made.some(q => !q)) throw Error('save: part missing');
  const val = v => v && typeof v === 'object' ? 's' in v ? at(v.s) : made[v.i] : v;
  N.forEach((n, i) => {
    const o = made[i]; if (n.t || n.z) return; if (n.a) { for (let k = 0; k < n.a.length; k++) o[k] = val(n.a[k]); for (const [k, v] of n.x || []) o[k] = val(v); return; }
    if (n.m) { for (const [k, v] of n.m) o.set(val(k), val(v)); return; } if (n.e) { for (const v of n.e) o.add(val(v)); return; }
    if (n.c) for (const k of Object.keys(o)) if (!(k in n.o) && !SIM.has(k) && typeof o[k] !== 'function') delete o[k];
    for (const k in n.o) if (k !== 'trail') { const v = val(n.o[k]), old = o[k]; if (n.c && old && typeof old === 'object' && v && plain(v) && !Array.isArray(v)) for (const f of Object.keys(old)) if (typeof old[f] === 'function') v[f] = old[f]; o[k] = v; }
    if (n.o.trail) o.tr = sim.fx.trail(o.type === 'bomb' ? 'bomb' : o.type === 'int' ? 'interceptor' : o.cls === 'drone' ? 'drone' : o.cls === 'cruise' ? 'cruise' : o.cls === 'ballistic' ? 'ballistic' : o.sam ? 'interceptor' : o.cls === 'rocket' ? 'rocket' : 'missile', o.team);
  });
  sim.jobs.length = 0; sim.flys.length = 0; return sim;
}

// ---------- the drawer: one saved battle per place, on this computer only ----------
const open = () => new Promise((ok, no) => { const q = indexedDB.open('seven-fronts-saves', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
export const drawer = { put: (k, v) => tx('readwrite', s => { s.put(v, k); }), get: k => tx('readonly', s => s.get(k)), del: k => tx('readwrite', s => { s.delete(k); }) };
