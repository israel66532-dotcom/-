// What the player sees of the operation mission (src/op.js): the twelve packages in the command area, the two gauges, ranges and marks.
import { PACK } from './op.js'; import { ico } from './news.js';
/** Short names under the pictures: aircraft and missiles look alike. */
const TAG = { f35: 'F-35', f15: 'F-15', lrm: 'טילים', b2: 'B-2', tanker: 'מתדלק', hermes: 'כטב"ם', team: 'צוות', cache: 'רחפנים', charge: 'מטען', cyber: 'סייבר', sat: 'לוויין', shield: 'חץ' };
/** The twelve cards of the command area. */
export function opCards(hud) {
  const G = hud.g, O = G.sim.op; return Object.entries(PACK).map(([k, p]) => {
    const err = O.err(k), lack = Math.max(1, Math.ceil(p.cost - O.pts)), more = lack === 1 ? 'חסרה נקודת מבצע אחת' : `חסרות ${lack} נקודות מבצע`, short = O.pts < p.cost, cool = O.cool(k), q = O.sq[k], turn = q && q.all && !O.free(k), back = k === 'tanker' && O.tanker(), busy = err && (cool > 0 || turn), st = back ? '' : busy ? 'cool' : err ? 'lock' : short ? 'poor' : '';
    return { k, tag: TAG[k], ask: O.todo?.k === k && !err && !short, icon: hud.ic[p.icon], n: p.n, off: err, st, have: Math.min(1, Math.max(0, O.pts / (p.cost || 1))), on: G.mode?.t === 'op' && G.mode.p === k || !!back, p: cool > 0 && p.cd ? 1 - cool / p.cd : turn ? Math.max(0, 1 - O.wait(k) / 46) : -1, q: q ? O.free(k) : k === 'b2' ? O.b2 : k === 'team' ? O.spare : 0,
      fn: () => { if (!back && O.pts < p.cost) return more; if (p.aim) G.setMode({ t: 'op', p: k }); else return O.send(k) || undefined; },
      tip: { n: p.n, d: p.d, rows: [['star', p.cost === 1 ? 'נקודת מבצע אחת' : p.cost ? `${p.cost} נקודות מבצע` : 'בלי עלות'], ...(p.cd ? [['clock', p.cd + ' שניות']] : [])], q: q ? `${O.free(k)} מוכנים, ${O.out(k)} באוויר, ${q.back.length} בטיפול` : k === 'team' ? `צוותים מוכנים: ${O.spare}` : '', need: [err, !err && short && more].filter(Boolean) } };
  });
}
/** The gauge along the console: how the home front holds. The plate shows the operation points. */
export function opBar(hud) {
  const O = hud.g.sim.op, q = hud.q('.pwr'), h = Math.ceil(O.home), R = hud.g.groups; for (const u of O.crew()) if (u.num < 10 && !R[u.num]?.some(e => !e.dead)) R[u.num] = [u];   // the number on a team is its key
  if (!hud.opOn) {
    hud.opOn = 1; hud.root.classList.add('op'); q.title = 'חוסן העורף. כל טיל שפוגע בישראל מוריד אותו, ובאפס המבצע נכשל'; hud.q('.mny').title = 'נקודות מבצע: מצטברות עם הזמן, ועם כל הצלחה בשטח'; hud.q('.mny').disabled = true; hud.q('.arm').title = 'כל הצוותים (F2)'; hud.q('.arm').innerHTML = ico('target'); hud.q('.pwr span').firstChild.replaceWith(document.createTextNode('העורף'));
  }
  if (q._v !== h) { q._v = h; hud.q('.pwr b').textContent = h + '%'; hud.q('.pwr u').style.width = h + '%'; hud.q('.pwr s').style.display = 'none'; q.classList.toggle('low', h < 30); q.classList.toggle('tight', h >= 30 && h < 60); }
}
/** Minimap: the ranges of the batteries, marked targets, the refuelling aircraft. */
export function opMap(c, s, z) {
  const O = s.op, on = O.sams(); c.save(); c.beginPath(); for (const b of on) { const r = b.def.w.range; c.moveTo(b.x + r, b.z); c.arc(b.x, b.z, r, 0, 6.2832); } c.fillStyle = '#ff403024'; c.fill('nonzero'); c.fillStyle = '#ff7a5ad0'; for (const b of on) { const r = b.def.w.range; for (let i = 0; i < 80; i++) { const a = i / 80 * 6.2832, x = b.x + Math.sin(a) * r, y = b.z + Math.cos(a) * r; if (!on.some(o => o !== b && Math.hypot(o.x - x, o.z - y) < r)) c.fillRect(x - .6 * z, y - .6 * z, 1.2 * z, 1.2 * z); } }
  for (const e of s.ents) if (e.team === 1 && !e.dead && O.marked(e)) { const r = 5.5 * z; c.strokeStyle = '#ffe08a'; c.lineWidth = 1.6 * z; c.strokeRect(e.x - r, e.z - r, r * 2, r * 2); }
  { const T = O.todo?.T; if (T && !T.dead) { const k = s.t * 1.2 % 1; c.strokeStyle = '#ffe08a'; c.globalAlpha = 1 - k * .8; c.lineWidth = 2.4 * z; c.beginPath(); c.arc(T.x, T.z, (5 + 9 * k) * z, 0, 7); c.stroke(); c.globalAlpha = 1; } }
  for (const c0 of O.pads) if (c0.tel && !c0.tel.dead && (s.t * 3 | 0) % 2) { c.strokeStyle = '#fff'; c.lineWidth = 2 * z; c.beginPath(); c.arc(c0.tel.x, c0.tel.z, 8 * z, 0, 7); c.stroke(); } c.restore();
}
/** Rings on the ground. */
export function opMarks(g, v, C) {
  const s = g.sim, O = s.op, m = g.mode?.t === 'op' ? g.mode.p : null, air = m && !['team', 'cache', 'charge', 'sat', 'shield'].includes(m);
  // air defence: one outline round all the batteries that cover each other; for the F-35 the short range at which it is seen
  const S = O.sams(), k = m === 'f35' ? .45 : m === 'b2' ? .36 : 1; for (const b of S) { const r = b.def.w.range * k, n = r * 1.6 | 0, w = air ? .8 : .45; for (let i = 0; i < n; i += 1) { if (i % 3 === 0) continue; const p = i / n * 6.2832, q = (i + 1) / n * 6.2832, x = b.x + Math.sin(p) * r, z = b.z + Math.cos(p) * r, X = b.x + Math.sin(q) * r, Z = b.z + Math.cos(q) * r; if (x < 0 || z < 0 || x > g.S || z > g.S || S.some(o => o !== b && Math.hypot(o.x - x, o.z - z) < o.def.w.range * k)) continue; const f = 1 + w / r; v.quad(x, z, X, Z, b.x + (X - b.x) * f, b.z + (Z - b.z) * f, b.x + (x - b.x) * f, b.z + (z - b.z) * f, C.r, air ? .85 : .4); } }
  { const T = O.todo?.T; if (T && !T.dead) { const k = s.t * 1.1 % 1; v.ring(T.x, T.z, (T.r || 2) + 3 + k * 5, .55 * (1 - k) + .2, C.y, .95 - k * .6); } }      // what the hint speaks of
  for (const e of s.ents) { if (e.dead) continue; if (e.team === 1 && O.marked(e)) v.ring(e.x, e.z, e.r + 2.4, .5, C.y, .95, 2); if (e.k === 'tel' && g.view.visible(e)) v.ring(e.x, e.z, 5 + (s.t * 3 % 1) * 3, .5, C.r, .9); if (e.k === 'pilot') v.ring(e.x, e.z, 3 + (s.t % 1) * 2, .4, C.b, .9); if (e.k === 'cache' && !e.used) v.ring(e.x, e.z, 3.4, .35, C.b, .8, 2);
    if (e.k === 'mossad') { if (e.o !== 'idle' && e.goal && !e.goal.dead && g.sel.includes(e)) v.line(e.x, e.z, e.goal.x, e.goal.z, .3, C.y, .6, 1); if (!(e.drop > 0) && (g.sel.includes(e) || !e.hid)) v.ring(e.x, e.z, e.eye || 8, .4, e.hid ? C.g : C.r, .8, 2); } }
  if (g.sel.some(e => e.k === 'cache') || m === 'cache') { const e = g.sel.find(e => e.k === 'cache'), p = m === 'cache' && g.mouse.over ? g.ground(g.mouse.x, g.mouse.y) : e && [e.x, e.z]; if (p) v.ring(p[0], p[1], 85, .5, C.b, .5, 3); }
  if (m && g.mouse.over) { const p = g.ground(g.mouse.x, g.mouse.y); if (!p) return; const T = PACK[m].aim === 'ground' ? null : O.aimAt(m, ...p), q = T ? [T.x, T.z] : p, f = O.forecast(m, ...p), col = f && !f[1] ? C.o : C.g; v.ring(...q, PACK[m].r || (T ? T.r + 3 : m === 'hermes' ? 34 : 5), .6, col, .95); if (T && !['charge', 'cyber', 'sat'].includes(m)) v.line(1, O.lane(q[1]), q[0], q[1], .5, col, .6, 1); }
}
/** Text over the field: what a click would mean, seconds until a launcher fires, how far a team has been noticed. */
export function opOverlay(g, c, Z) {
  const s = g.sim, O = s.op, txt = (t, x, y, col, px = 15) => { c.font = `700 ${px * Z}px Rubik`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4 * Z; c.strokeStyle = '#0b0d09d8'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }, W = c.canvas.clientWidth || innerWidth, H = innerHeight;
  for (const e of s.ents) {
    if (e.dead || !(e.k === 'tel' || e.k === 'mossad' || e.k === 'pilot' || e.k === 'cache') || !g.view.visible(e)) continue; const p = g.proj(e.x, e.y + (e.vh || 2) + 2.4, e.z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue;
    if (e.k === 'tel') txt(e.left > 0 ? `שיגור בעוד ${Math.ceil(e.left)}` : 'משגר', p[0], p[1], e.left > 0 && e.left < 6 ? '#ff7a62' : '#ffd0a0', 16); if (e.k === 'pilot') txt(`טייס, ${Math.max(0, Math.ceil(e.until - s.t))}`, p[0], p[1], '#9fd8ff'); if (e.k === 'cache' && !e.used && (g.hover === e || s.t < 40)) txt('מחסן רחפנים', p[0], p[1], '#9fd8ff');
    if (e.k === 'mossad') { const n = e.num, w = 46 * Z, y = p[1] - 4 * Z; if (e.drop > 0) continue; const k = { mark: 'מסמן', open: 'פותח', charge: 'מטמין' }[e.o]; txt(!e.hid ? 'נחשף' : e.ctl === 'low' ? 'שוכב, סיור קרוב' : e.work > 0 && k ? k : `צוות ${n}`, p[0], y - 4 * Z, !e.hid ? '#ff7a62' : e.ctl === 'low' ? '#ffd98a' : '#dff3d8'); const f = e.work > 0 && k ? [e.work, '#ffe08a'] : e.sus > .02 ? [e.sus, e.sus > .6 ? '#ff7a62' : '#ffb25a'] : null; if (f) { c.fillStyle = '#000b'; c.fillRect(p[0] - w / 2 - 1, y, w + 2, 6 * Z); c.fillStyle = f[1]; c.fillRect(p[0] - w / 2, y + Z, w * Math.min(1, f[0]), 4 * Z); } }
  }
  if (g.mode?.t === 'op' && g.mouse.over) { const p = g.ground(g.mouse.x, g.mouse.y), f = p && O.forecast(g.mode.p, ...p); if (f) txt(f[0], g.mouse.x, g.mouse.y - 26 * Z, f[1] ? '#a8f0ae' : '#ffb27a', 16); }
}
/** Rows of the result table. */
export const opRows = O => [['סוללות נ"מ שהושמדו', O.dead.esam || 0], ['משגרים שניצודו', O.dead.tel || 0], ['טילים שיורטו בישראל', O.inter], ['פגיעות בעורף', O.leaked], ['מטוסים שאבדו', O.lostJets], ['טייסים שחולצו', O.rescued || 0], ['חוסן העורף', Math.ceil(O.home) + '%']];
export const opHelp = '<p>במבצע באיראן אין בסיס. בחר צוות, ולחץ לחיצה ימנית על אתר כדי לסמן אותו. אחר כך בחר בלוח מטוסים או טילים, ולחץ על המטרה. טבעת אדומה היא טווח של סוללת נ"מ, וטבעת ירוקה סביב צוות מראה מאיפה יבחינו בו.</p>';
export const opTips = ['צוות שעומד במקום קשה יותר לגילוי מצוות שזז.', 'ה-F-35 מתביית על סוללות נ"מ גם בלי סימון. ה-F-15 והטילים צריכים סימון.', 'כל עוד המתדלק באוויר, המטוסים חוזרים לגיחה הבאה מהר יותר.', 'משגר שיצא מהמנהרה חשוף לכמה שניות בלבד. השאר נקודות לזוג F-35.', 'ה-B-2 איטי ויקר. פנה לו מסדרון לפני שהוא נכנס.'];
