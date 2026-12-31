// The units of round 0.11: attackers with a charge (civilians never hurt, killed early = no blast, zones never entered), and that the others do
// what their descriptions say.     node test/newunits.mjs
import { Sim } from '../src/sim.js'; import { MISSIONS, UNITS } from '../src/data.js'; import { flatWorld } from './sim.mjs';
let bad = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'FAIL', t); if (!c) bad++; };
const mission = id => MISSIONS.find(m => m.id === id);
// a battlefield without an enemy commander and without units; log: what was said, booms: explosions drawn
function mk(id = 'gaza', seed = 5) {
  const m = mission(id), log = [], booms = [], fx = new Proxy({}, { get: (_, k) => k === 'trail' ? () => ({ add() {}, end() {} }) : k === 'explosion' ? (...a) => { booms.push(a); } : () => 0 });
  const s = new Sim({ mission: m, diff: 'normal', world: flatWorld(m), seed, fx, on: (n, ...a) => log.push([n, ...a]) }); for (const e of s.ents) if (!e.isB && !e.def.trade || e.k?.startsWith('etower')) s.remove(e); s.ents = s.ents.filter(e => !e.dead); s.enemy = () => {}; s.goals = () => {}; s.rehash(); log.length = booms.length = 0; return { s, log, booms };
}
const run = (s, sec, f) => { for (let i = 0; i < sec * 20; i++) { s.step(.05); if (f && f()) return true; } return false; }, D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const open = (s, x, z) => s.nav.near(x, z), said = (log, t) => log.some(l => l[0] === 'msg' && l[1].includes(t));
const civil = e => e.def.civ || e.def.econ || e.def.trade || e.def.neutral;
for (const k of ['bomber', 'carbomb'].filter(k => UNITS[k])) {
  const S = UNITS[k].suicide;
  { // reaches a tank: hurts it, is gone, was announced, and what is civil beside it stays whole
    const { s, log, booms } = mk(), [px, pz] = s.m.player, p = open(s, px + 40, pz), t = s.addU('merkava', ...p, 0), home = s.addB('house0', t.x + 7, t.z, 0), vill = s.addB('vill0', t.x - 7, t.z, 2), u = s.addU(k, ...open(s, t.x, t.z - 30), 1); u.res = 0; s.stop([t], true); t.def = { ...t.def, w: { ...t.def.w, range: 0 } };
    s.go(u, t.x, t.z, 'amove'); run(s, 12, () => u.dead); ok(u.dead && t.hp < t.mhp && !t.dead, `${k}: reaches a tank and hurts it, ${Math.round(t.mhp - t.hp)} of ${t.mhp}, and one alone does not destroy it`);
    ok(home.hp === home.mhp && vill.hp === vill.mhp, `${k}: homes beside the tank are not hurt`); ok(booms.length === 1, `${k}: one flash`); ok(said(log, S.say), `${k}: announced: ${S.say}`); ok(s.stats.kills === 0, `${k}: no reward for the one who got through`); }
  { // killed before contact, or run over: no blast
    const { s, booms } = mk(), [px, pz] = s.m.player, p = open(s, px + 40, pz), t = s.addU('rifle', ...p, 0), u = s.addU(k, t.x, t.z - 6, 1); u.o = 'attack'; u.tgt = t; s.step(.05); s.kill(u, t); run(s, 2); ok(t.hp === t.mhp && booms.length === 0, `${k}: killed before contact, no explosion and nobody hurt`);
    if (UNITS[k].kind === 'inf') { const v = s.addU(k, ...open(s, px + 60, pz + 20), 1), m = s.addU('merkava', v.x, v.z - 3, 0); s.kill(v, m, true); run(s, 1); ok(m.hp === m.mhp && booms.length === 0, `${k}: run over, no explosion`); } }
  { // never a civil goal: with only civil things and aircraft around he does nothing
    const { s } = mk('isr'); let n = 0; const u = s.addU(k, ...open(s, 300, 300), 1); for (const e of s.ents) if (civil(e) || e.def.sea) n += s.prey(e); ok(n === 0, `${k}: no home, site of the economy, ship or village is a goal (${s.ents.filter(civil).length} looked at)`); const a = s.addU('apache', u.x, u.z, 0); ok(!s.prey(a), `${k}: aircraft are no goal`); }
  { // a goal that goes into a residential zone is given up, and no step is made into the zone
    const { s } = mk('isr'), z = s.zones.find(z => !z.air), X = z.poly.map(p => p[0]), Z = z.poly.map(p => p[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cz = (Math.min(...Z) + Math.max(...Z)) / 2, out = s.outside(cx, cz, 14), t = s.addU('merkava', ...out, 0), u = s.addU(k, ...open(s, out[0] + (out[0] - cx) / D({ x: cx, z: cz }, { x: out[0], z: out[1] }) * 14, out[1] + (out[1] - cz) / D({ x: cx, z: cz }, { x: out[0], z: out[1] }) * 14), 1);
    for (const e of s.ents) if (e.team === 0 && e !== t && !civil(e) && D(e, t) < 90) s.remove(e); s.ents = s.ents.filter(e => !e.dead); u.o = 'attack'; u.tgt = t; s.step(.05); t.x = cx; t.z = cz; t.o = 'hold'; let inside = 0; run(s, 15, () => { if (s.zoneAt(u.x, u.z)) inside++; t.x = cx; t.z = cz; return u.dead; }); ok(!inside && !u.dead && t.hp === t.mhp, `${k}: the goal went into a residential zone: given up, zone not entered`); }
  // the commander: not too early, not too many, not one after the other
  { const { s } = mk(); s.t = S.from - 1; const early = s.mayCharge(k); s.t = S.from + 1; const now = s.mayCharge(k); (s.ai.sent ||= {})[k] = s.t; const soon = s.mayCharge(k); s.t += S.gap + 1; const later = s.mayCharge(k); for (let i = 0; i < S.max; i++) s.addU(k, ...open(s, 100 + i * 5, 100), 1); ok(!early && now && !soon && later && !s.mayCharge(k), `${k}: from minute ${S.from / 60}, ${S.gap} s apart, ${S.max} at most`); }
}
{ // whole battles: every charge that goes off leaves everything civil as it was, and zones stay empty of them
  let n = 0, hurt = 0, zone = 0, max = {}, sent = 0;
  for (const [id, seed] of [['gaza', 1], ['gaza', 3], ['isr', 3], ['irq', 2]]) { const m = mission(id), s = new Sim({ mission: m, diff: 'normal', world: flatWorld(m), seed, on: (e, u) => { if (e === 'add' && u.team === 1 && u.def.suicide) sent++; } }), det = s.detonate; s.hq.mhp = s.hq.hp = 1e6;
    s.detonate = function (u, t) { const C = this.ents.filter(civil).map(e => [e, e.hp]), M = this.stats.civ; det.call(this, u, t); n++; if (civil(t) || this.stats.civ !== M || C.some(([e, h]) => e.hp !== h)) hurt++; };
    while (s.t < 1400 && !s.ended) { s.step(.05); const c = {}; for (const e of s.ents) if (!e.dead && e.def.suicide && e.team === 1) { c[e.k] = (c[e.k] || 0) + 1; if (s.zoneAt(e.x, e.z)) zone++; } for (const k in c) max[k] = Math.max(max[k] || 0, c[k]); } }
  ok(sent > 2 && n > 0, `four battles: ${sent} sent, ${n} got through`); ok(!hurt, 'nothing civil was ever hurt by them'); ok(!zone, 'none was ever inside a residential zone'); ok(Object.entries(max).every(([k, v]) => v <= UNITS[k].suicide.max), 'never more at once than allowed: ' + JSON.stringify(max)); }
{ // engineers: shaft, position, site, repair
  const { s, log } = mk(), b = s.ents.find(e => e.k === 'tunnel') || s.addB('tunnel', ...open(s, 200, 200), 1), at = (e, d = 3) => open(s, e.x + e.r + d, e.z), u = s.addU('engineer', ...at(b), 0), r = s.addU('rifle', ...at(b, 6), 0); ok(!s.canCapture([r], b) && s.canCapture([u], b), 'engineers can fill a shaft, riflemen cannot'); s.capture([u, r], b); const t0 = s.t; run(s, 30, () => b.dead); ok(b.dead && s.t - t0 < 16, `the shaft is filled after ${(s.t - t0).toFixed(1)} s with the way there`); ok(said(log, 'נסתם'), 'and it is said');
  const w = s.addB('etower', ...open(s, 220, 230), 1), e2 = s.addU('engineer', ...at(w), 0); w.off = 1e9; s.capture([e2], w); run(s, 60, () => w.dead); ok(w.dead, 'charges destroy a gun position');
  const time = k => { const { s } = mk(), c = s.ents.find(e => e.k === 'ecamp'), u = s.addU(k, ...open(s, c.x + c.r + 3, c.z), 0); s.capture([u], c); let t = 0; run(s, 60, () => { if (c.cap) t += .05; return c.dead; }); return t; }, a = time('rifle'), c = time('engineer'); ok(c < a * .7, `a camp is taken in ${c.toFixed(1)} s instead of ${a.toFixed(1)}`);
  const h = s.hq; h.hp = h.mhp * .5; const m0 = s.money, e3 = s.addU('engineer', ...open(s, h.x, h.z + h.def.s[1] / 2 + 3), 0); run(s, 10); ok(h.hp > h.mhp * .55 && s.money < m0, `standing engineers mend a building: ${Math.round(h.hp / h.mhp * 100)}% after 10 s`); }
{ // matador: strong against a position close by, weak against a tank; rpg the other way round
  const { s } = mk(), hit = (k, foe, team) => { const u = s.addU(k, ...open(s, 150, 250), team), t = foe[0] === 'e' ? s.addB(foe, ...open(s, u.x + 14, u.z), 1 - team) : s.addU(foe, ...open(s, u.x + 12, u.z), 1 - team); t.off = 1e9; t.aps = undefined; s.fog = () => {}; s.vis.fill(2); s.seen.fill(1); u.o = 'attack'; u.tgt = t; const h = t.hp; run(s, 12); const d = h - t.hp; s.remove(u); if (!t.dead) s.remove(t); return d; }, a = hit('matador', 'etower', 0), b = hit('matador', 't72', 0), c = hit('rpg', 'merkava', 1); ok(a > b * 1.8 && b > 0, `matador in 12 s: position ${a | 0}, tank ${b | 0}`); ok(c > 250, `rpg in 12 s: tank ${c | 0}`); }
{ // vehicles of step B: a duel each way
  const duel = (a, b, gap = 14) => { const { s } = mk(), p = open(s, 160, 250), u = s.addU(a, ...p, 0), v = s.addU(b, ...open(s, p[0] + gap, p[1]), 1); s.fog = () => {}; s.vis.fill(2); s.seen.fill(1); u.o = 'attack'; u.tgt = v; if (v.def.w) { v.o = 'attack'; v.tgt = u; } run(s, 90, () => u.dead || v.dead); return u.dead ? -v.hp / v.mhp : u.hp / u.mhp; };
  for (const [a, b, win] of [['jeep', 'militant', 1], ['jeep', 't62', 0], ['merkava', 't62', 1], ['rifle', 'shilka', 0], ['merkava', 'shilka', 1]]) { const r = duel(a, b, 14); ok(win ? r > 0 : r < 0, `${a} against ${b}: ${r > 0 ? 'wins' : 'loses'}, ${Math.round(Math.abs(r) * 100)}% left`); }
  const { s } = mk(), p = open(s, 160, 250), h = s.addU('apache', ...p, 0), z = s.addU('shilka', ...open(s, p[0] + 16, p[1]), 1), h0 = h.hp; s.vis.fill(2); h.o = 'hold'; run(s, 6); ok(h.hp < h0, `shilka shoots at helicopters: ${Math.round(h0 - h.hp)} in 6 s`); }
{ const names = Object.values(UNITS).filter(d => !d.e && !d.op && !d.trade && d.from).filter(d => !d.d || !d.n); ok(!names.length, 'every unit that can be built has a description'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
