// Marks above buildings (repair, no power, construction, capture), drawn on the overlay canvas, and the pick test for buildings.
import { ico } from './news.js';
import { known } from './foe-works.js';
const TAU = Math.PI * 2, FLAG = 'M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0zM5 21v-7', shape = k => new Path2D(k === 'flag' ? FLAG : /d="([^"]+)"/.exec(ico(k))[1]);
export const flag = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${FLAG}"/></svg>`;

/** Has this building no electricity? Ours: it needs power and the grid is short (sim.lowPower). Any side: switched off by a cyber attack (e.off). */
export const noPower = (e, s) => e.isB && !e.dead && e.built >= 1 && (e.off > s.t || e.team === 0 && s.lowPower && e.def.pw < 0);
/** The buildings under repair: by their own crew (e.rep) or by a bulldozer that has arrived. */
export function repairs(s) {
  const R = new Set(); for (const e of s.ents) {
    if (e.dead) continue; if (e.isB) { if (e.rep && e.hp < e.mhp) R.add(e); continue; }
    const b = e.jobs?.[0]; if (b && !b.dead && b.built >= 1 && b.hp < b.mhp && !(e.sp > .1) && Math.hypot(b.x - e.x, b.z - e.z) < b.r * 1.5 + 6) R.add(b);
  }
  for (const C of s.works?.crews || []) { const b = s.byId.get(C.site), u = s.byId.get(C.u[2]) || s.byId.get(C.u[0]); if (b && u && b.built >= 1 && s.see(b.x, b.z) && !u.job && Math.hypot(b.x - u.x, b.z - u.z) < b.r * 1.45 + 7) R.add(b); }      // the engineers of the other side, while we see them
  return R;
}

// a plate with seven corners, like the seven arrows of the crest: gunmetal, brass rim. Drawn once for each picture and size
const plates = new Map();
function plate(kind, col, R) {
  const id = kind + col + R; let p = plates.get(id); if (p) return p; if (plates.size > 40) plates.clear();
  const s = Math.ceil(R * 2.5), c = (p = document.createElement('canvas')).getContext('2d'); p.width = p.height = s; plates.set(id, p); c.translate(s / 2, s / 2);
  const seven = r => { c.beginPath(); for (let i = 0; i < 7; i++) c.lineTo(Math.sin(i / 7 * TAU) * r, -Math.cos(i / 7 * TAU) * r); c.closePath(); };
  c.lineJoin = c.lineCap = 'round'; seven(R); c.lineWidth = R * .3; c.strokeStyle = '#0a0c08'; c.stroke(); const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, '#4a5148'); g.addColorStop(.5, '#2a3029'); g.addColorStop(1, '#171b16'); c.fillStyle = g; c.fill();
  const b = c.createLinearGradient(0, -R, 0, R); b.addColorStop(0, '#ffe0a0'); b.addColorStop(.5, '#c08a34'); b.addColorStop(1, '#7a5118'); c.lineWidth = R * .13; c.strokeStyle = b; c.stroke();
  if (kind) { const k = R * 1.24 / 24; c.scale(k, k); c.translate(-12, -12); const P = shape(kind); c.strokeStyle = '#000'; c.lineWidth = 5; c.stroke(P); if (kind === 'bolt' || kind === 'flag') { c.fillStyle = col; c.fill(P); } c.strokeStyle = col; c.lineWidth = 2.6; c.stroke(P); }
  return p;
}
function ring(c, x, y, r, w, f, col) {
  c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.lineWidth = w + 3; c.strokeStyle = '#0a0c08'; c.stroke(); c.lineWidth = w; c.strokeStyle = '#3b4238'; c.stroke();
  if (f > 0) { c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, f)); c.strokeStyle = col; c.stroke(); }
}
// what is being built, from the first moment: the picture of the build button in a round frame, the progress around it, the name below
const faces = new Map();
function face(src) { if (!src) return null; let i = faces.get(src); if (!i) { faces.set(src, i = new Image()); i.src = src; } return i.complete && i.naturalWidth ? i : null; }
function picture(c, x, y, r, e, im, Z) {
  const h = 21 * Z, Y = y - h - r - 7 * Z, f = Math.min(1, known(e)), k = Math.max(r * 2 / im.naturalWidth, r * 2 / im.naturalHeight); c.save();
  c.shadowColor = '#000a'; c.shadowBlur = 9 * Z; c.shadowOffsetY = 2 * Z; c.beginPath(); c.arc(x, Y, r + 3.4 * Z, 0, TAU); c.fillStyle = '#11150f'; c.fill(); c.shadowColor = 'transparent';
  c.save(); c.beginPath(); c.arc(x, Y, r, 0, TAU); c.clip(); c.drawImage(im, x - im.naturalWidth * k / 2, Y - im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); c.restore();
  c.lineWidth = 3 * Z; c.beginPath(); c.arc(x, Y, r + 1.6 * Z, 0, TAU); c.strokeStyle = '#4c5347'; c.stroke(); c.beginPath(); c.arc(x, Y, r + 1.6 * Z, -Math.PI / 2, -Math.PI / 2 + TAU * f); c.strokeStyle = '#ffc56a'; c.stroke();
  const n = e.def.n, p = Math.floor(f * 100) + '%'; c.font = `600 ${Math.round(13 * Z)}px Rubik`; c.textBaseline = 'middle'; const a = c.measureText(n).width, b = c.measureText(p).width, w = a + b + 26 * Z, X = x - w / 2, T = y - h;
  c.beginPath(); c.roundRect(X, T, w, h, 3 * Z); c.fillStyle = '#12160fe6'; c.fill(); c.textAlign = 'right'; c.fillStyle = '#f3ecd8'; c.fillText(n, X + w - 9 * Z, T + h / 2 + 1); c.textAlign = 'left'; c.fillStyle = '#ffc56a'; c.fillText(p, X + 9 * Z, T + h / 2 + 1); c.restore();
}
/** Draws the marks of building e in a row whose lower edge is y. t: seconds, for the movement. Returns the height used. */
export function drawMarks(c, x, y, e, { s, fix, Z, t, capCol, d, icons }) {
  const L = []; if (e.cap?.k >= 0 && e.cap.team !== e.team) L.push('cap'); if (known(e) < 1) L.push('build'); else { if (noPower(e, s)) L.push('bolt'); if (fix.has(e)) L.push('tool'); }
  if (!L.length) return 0; const R = Math.round(Z * (d > 80 ? 14 : 16)), step = R * 2.9; let X = x - (L.length - 1) * step / 2; const Y = y - R * 1.4;
  for (const k of L) {
    if (k === 'cap') { ring(c, X, Y, R * 1.12, R * .32, e.cap.k, capCol); put(c, plate('flag', capCol, R * .82), X, Y); }
    else if (k === 'build' && face(icons?.[e.def.icon || e.k])) picture(c, X, y, R * 1.7, e, face(icons[e.def.icon || e.k]), Z);
    else if (k === 'build') { ring(c, X, Y, R * 1.12, R * .32, known(e), '#ffb545'); c.fillStyle = '#1b201bf0'; c.beginPath(); c.arc(X, Y, R * .92, 0, TAU); c.fill(); c.font = `700 ${Math.round(R * .82)}px Rubik`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(Math.floor(known(e) * 100), X, Y + 1); c.textBaseline = 'alphabetic'; }
    else if (k === 'bolt') put(c, plate('bolt', '#ffd23f', R), X, Y - (still ? 0 : Math.abs(Math.sin(t * 2.4)) * R * .18));
    else put(c, plate('tool', '#f3ead0', R), X, Y, still ? 0 : Math.sin(t * 5) * .22);   // the wrench works
    X += step;
  }
  return R * 2.8;
}
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function put(c, p, x, y, a = 0) { if (!a) { c.drawImage(p, Math.round(x - p.width / 2), Math.round(y - p.height / 2)); return; } c.save(); c.translate(x, y); c.rotate(a); c.drawImage(p, -p.width / 2, -p.height / 2); c.restore(); }

/** Distance along the sight line (from o in direction v) to building e, taken as a box turned with it; Infinity beside it. */
export function hitBox(e, o, v) {
  const s = Math.sin(e.h || 0), k = Math.cos(e.h || 0), X = o.x - e.x, Z = o.z - e.z, ox = X * k - Z * s, oz = X * s + Z * k, vx = v.x * k - v.z * s, vz = v.x * s + v.z * k;
  let a = 0, b = Infinity; const h = Math.min(e.vh || 4, e.r * 1.2) * (known(e) < 1 ? .5 : 1);   // a mast does not make the whole box tall
  for (const [p, q, lo, hi] of [[ox, vx, -e.def.s[0] / 2, e.def.s[0] / 2], [oz, vz, -e.def.s[1] / 2, e.def.s[1] / 2], [o.y - e.y, v.y, -1, Math.max(2, h)]]) { if (Math.abs(q) < 1e-6) { if (p < lo || p > hi) return Infinity; continue; } const m = (lo - p) / q, n = (hi - p) / q; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)); }
  return a <= b ? a : Infinity;
}
