// Every weapon that names the look of its hit names one that exists, with a size; and the looks reach the picture with the shot. usage: node test/blasts.mjs
import { LOOK } from '../src/fx-blasts.js';
import { UNITS, BLDS } from '../src/data.js';
let bad = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'BAD ', t); if (!c) bad++; };
const all = []; const see = (n, w) => { if (w && w.look !== undefined) all.push([n, w]); };
for (const [k, d] of [...Object.entries(UNITS), ...Object.entries(BLDS)]) { for (const n in d) if (d[n]?.type && d[n]?.vs) see(k + ' ' + n, d[n]); see(k + ' launch', d.launch); see(k + ' suicide', d.suicide); }
const wrong = all.filter(([, w]) => !LOOK[w.look] || !(w.boom > .5 && w.boom < 15)).map(([n]) => n);
ok(all.length >= 25, `${all.length} weapons have their own look`); ok(!wrong.length, 'all of them known, with a size ' + wrong);
const heavy = Object.entries({ ...UNITS, ...BLDS }).flatMap(([k, d]) => Object.entries(d).filter(([, w]) => w?.vs && /shell|bomb|rocket|missile/.test(w.type) && !w.look && w.gnd !== 0).map(([n]) => k + '.' + n));
ok(!heavy.length, 'no shell, rocket or bomb without one ' + heavy);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
