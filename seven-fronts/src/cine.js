// Short films inside the running battle: a raid that is shown while the battle stands still, and the last shot before the result.
// The battle itself is never touched. A raid is played on a shadow of the simulation (its own list of things to draw, its own clock, its own
// random numbers); the real one is not stepped and not written to. Whatever goes wrong here ends the film and gives the battle back.
import * as THREE from 'three';
import { UNITS } from './data.js';
import * as audio from './audio.js';
import { createGlows, createClouds, createRunway, createBoom, createRocks } from './cine-props.js';
import { raidShots, closingLine } from './cine-shots.js';

const GAP = 240, WAIT = 20, LEAD = .35, DEAF = .35;      // seconds: between two raids; how long one waits for a quiet moment; black before the first shot; keys are not heard yet
const CAST = ['f15', 'f35', 'b2', 'c130', 'commando', 'bomb'];
const FAR = new Set(['f15', 'b2']), DEEP = new Set(['tunnel', 'ebunker']);
const CSS = `.cine{position:fixed;inset:0;z-index:800;direction:rtl;overflow:hidden;cursor:none;font-family:Rubik,Arial,sans-serif;color:#fff}.cine>*{position:absolute;pointer-events:none}
.cine .b{left:0;right:0;height:11%;background:#000;transition:transform .32s cubic-bezier(.3,.7,.2,1)}.cine .t{top:0;transform:translateY(-101%)}.cine .l{bottom:0;transform:translateY(101%)}.cine.in .b{transform:none}
.cine .k,.cine .w{inset:0;opacity:0}.cine .k{background:#000}.cine .w{background:#fff}
.cine .c{left:8%;right:8%;bottom:0;height:11%;display:grid;place-items:center;text-align:center;font-weight:500;font-size:max(16px,2.6vh);line-height:1.25;opacity:0}.cine .c.on{opacity:1;transition:opacity .18s}
.cine .h{left:1.6%;bottom:0;height:11%;display:grid;place-items:center;font-size:max(13px,1.7vh);color:#d9c79c;opacity:0;transition:opacity .6s}.cine .h.on{opacity:.8}
.cine .d{inset:11% 0;opacity:0;font-size:max(14px,1.9vh);font-weight:500;text-shadow:0 1px 3px #000,0 0 2px #000}.cine .d>*{position:absolute}.cine .d::before{content:'';position:absolute;inset:0;opacity:.16;mix-blend-mode:overlay;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E");animation:cine-n .4s steps(5) infinite}@keyframes cine-n{to{background-position:97px 61px}}.cine .d i{width:3.4vh;height:3.4vh;border:0 solid #ffffffc0}
.cine .d i:nth-child(1){top:7%;left:5%;border-width:1.5px 0 0 1.5px}.cine .d i:nth-child(2){top:7%;right:5%;border-width:1.5px 1.5px 0 0}.cine .d i:nth-child(3){bottom:7%;left:5%;border-width:0 0 1.5px 1.5px}.cine .d i:nth-child(4){bottom:7%;right:5%;border-width:0 1.5px 1.5px 0}
.cine .d u{left:50%;top:50%;background:#ffffffc8}.cine .d u:nth-of-type(1){width:5vh;height:1.5px;margin:0 0 0 -2.5vh}.cine .d u:nth-of-type(2){height:5vh;width:1.5px;margin:-2.5vh 0 0}.cine .d b{font-weight:500;top:9%;right:9%}.cine .d em{font-style:normal;top:9%;left:9%;direction:ltr;font-variant-numeric:tabular-nums}
.cine .g{left:0;right:0;top:15%;text-align:center;text-shadow:0 2px 14px #000c,0 1px 3px #000}.cine .g b,.cine .g span{display:block;opacity:0;transition:opacity .5s}.cine .g b{font:700 max(44px,9vh)/1.05 Karantina,Rubik,sans-serif}.cine .g span{font-size:max(17px,2.9vh);margin-top:.5em;color:#f1ead2}.cine .g .on{opacity:1}`;
const el = (h) => { const t = document.createElement('div'); t.innerHTML = h; return t.firstElementChild; };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class Cine {
  /** g: the game (main.js); hush(k): turns the whole sound down to k (0..1); ui: the element with the panels, ov: the canvas with the bars and names. */
  constructor(g, { hush, ui, ov }) { this.g = g; this.hush = hush; this.ui = ui; this.ov = ov; this.mode = null; this.want = null; this.last = -1e9; this.shown = 0; this.clock = 0; this.fallen = null; this.log = null; }
  get on() { return this.mode === 'raid'; }
  get closing() { return this.mode === 'close'; }

  // ---------------------------------------------------------------- when
  /** A thing died. src: who did it. Remembers the last building of the enemy, and asks for the film of a long-range strike. */
  died(t, src) {
    if (t.isB && t.team === 1) this.fallen = { x: t.x, y: t.y, z: t.z, r: t.r, k: t.k, h: t.vh || 6 };
    const s = this.g.sim; if (!s?.op || s.m.id !== 'irn' || this.g.cfg.cine === 'off' || this.want || this.mode || s.ended) return;
    if (!t.isB || t.team !== 1 || !src || src.kind !== 'jet' || src.team !== 0) return; const m = src.def.model;
    if (!(DEEP.has(t.k) || FAR.has(m))) return;
    if (this.clock - this.last < GAP) return; this.want = { T: t, jet: m, at: this.clock }; this.g.view?.store?.prewarm?.(CAST);
  }
  /** No film while people are under fire, while something else is open, or while the player is in the middle of a gesture. */
  quiet() { const g = this.g, s = g.sim; return !g.paused && !s.ended && !s.alerts?.length && !s.op?.volley?.length && !s.siren && !(s.op?.siren > s.t) && !g.drag && !g.orb && !g.mode && !this.ui.querySelector('.veil') && !document.hidden; }
  /** Called in every picture of the battle. */
  tick(dt) {
    this.clock += dt; if (!this.warm && this.clock > 15) { this.warm = 1; if (this.g.sim.m.id === 'irn' && this.g.cfg.cine !== 'off') this.g.view.store?.prewarm?.(CAST); } const w = this.want; if (!w) return; const u = this.clock - w.at; if (this.g.sim.ended || u > WAIT + 1.4) { this.want = null; return; }
    if (u < 1.4 || !this.quiet()) return; this.want = null; this.play({ ...w, short: this.g.cfg.cine === 'short' || this.shown > 0 });
  }

  // ---------------------------------------------------------------- the layer over the picture
  layer(black) {
    if (!this.style) { this.style = document.createElement('style'); this.style.textContent = CSS; document.head.append(this.style); }
    const b = this.box = el('<div class="cine"><div class="d"><i></i><i></i><i></i><i></i><u></u><u></u><b>מל"ט · צפייה חיה</b><em></em></div><div class="w"></div><div class="g"><b></b><span></span></div><div class="k"></div><div class="b t"></div><div class="b l"></div><div class="c"></div><div class="h">לחיצה או מקש כלשהו לדילוג</div></div>');
    this.q = {}; for (const k of ['d', 'w', 'k', 'c', 'h', 'g']) this.q[k] = b.querySelector('.' + k); this.q.clock = b.querySelector('.d em'); document.body.append(b); void b.offsetWidth; b.classList.add('in'); this.black = black ? 0 : null;
    this.uiWas = [this.ui.style.opacity, this.ui.style.transition, this.ui.style.visibility, this.ov.style.visibility]; this.ui.style.transition = 'opacity .2s'; this.ui.style.opacity = 0; this.ov.style.visibility = 'hidden';
    this.age = 0; this.born = performance.now(); const un = this.un = [], on = (e, f) => { window.addEventListener(e, f, { capture: true, passive: false }); un.push(() => window.removeEventListener(e, f, { capture: true })); };
    const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
    const skip = e => { if (e.type === 'keydown' && /^(F\d+|Control|Shift|Alt|Meta|AudioVolume.*|Media.*)$/.test(e.key)) { e.stopImmediatePropagation(); return; } eat(e); if (e.repeat || performance.now() - this.born < DEAF * 1000) return; this.stop('skip'); };
    on('keydown', skip); on('pointerdown', skip); for (const e of ['click', 'dblclick', 'contextmenu', 'wheel', 'mousedown', 'mouseup']) on(e, eat);
  }
  /** Takes the layer away: the state of the game is back already, only the black goes softly. */
  lift(fade) {
    const b = this.box; if (!b) return; this.box = null; for (const f of this.un) f(); this.un = [];
    // the release of the button or key that skipped belongs to the film as well
    const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, E = ['click', 'contextmenu', 'dblclick']; for (const e of E) window.addEventListener(e, eat, true); setTimeout(() => { for (const e of E) window.removeEventListener(e, eat, true); }, 260);
    const [o, t, v, w] = this.uiWas; this.ui.style.opacity = o; this.ui.style.visibility = v; this.ov.style.visibility = w; setTimeout(() => { if (!this.box) this.ui.style.transition = t; }, 260);
    b.style.pointerEvents = 'none'; b.classList.remove('in'); for (const k of ['c', 'h', 'd', 'w', 'g']) b.querySelector('.' + k).style.display = 'none'; const k = b.querySelector('.k'); if (fade) { k.style.opacity = 1; void k.offsetWidth; k.style.transition = 'opacity .3s'; k.style.opacity = 0; } else k.style.opacity = 0; setTimeout(() => b.remove(), 400);
  }
  caption(t) { if (this.capT === t) return; this.capT = t; const c = this.q.c; if (t) c.textContent = t; c.classList.toggle('on', !!t); }

  // ---------------------------------------------------------------- a raid
  play({ T, jet = 'f15', short = false }) {
    if (this.mode) return false; const g = this.g; this.mode = 'raid'; this.last = this.clock; this.shown++; this.job = { T, jet, short }; this.i = -1; this.S = null; this.err = null; this.why = '';
    try { g.keys = {}; g.drag = g.orb = null; this.spkWas = g.spk; g.spk?.pause?.(true); audio.siren(false); audio.silence(true); this.layer(true); } catch (e) { this.fail(e); return false; }
    return true;
  }
  fail(e) { console.error('cine', e); this.err = e; this.stop('error'); }
  /** One picture of the film in place of one of the battle. */
  frame(dt) {
    try {
      this.age += dt; const S = this.S; if (!S) { this.black = smooth(0, .25, this.age); this.q.k.style.opacity = this.black; if (this.age < LEAD) return; const v = this.g.view; if (!this.asked) { this.asked = 1; this.g.view.store?.prewarm?.(CAST); (v.ready?.(2500) || Promise.resolve()).then(() => { this.asked = 2; }, () => { this.asked = 2; }); } if (this.asked < 2 && this.age < 3.5) return; this.open(); return this.next(); }
      const sh = S.list[this.i]; S.t += dt; if (S.t >= sh.len) { this.next(); return; } this.shot(sh, dt);
    } catch (e) { this.fail(e); }
  }
  next() { const S = this.S; for (;;) { this.i++; const sh = S.list[this.i]; if (!sh) return this.stop('end'); S.t = 0; S.clear(); S.sh = sh; if (sh.setup(S) === false) { S.left.push(sh.id); continue; } S.fresh = true; this.shot(sh, 1e-3); S.fresh = false; return; } }
  shot(sh, dt) {
    const S = this.S, g = this.g, t = S.t, w = S.world, v = g.view, cam = S.cam; S.dt = dt; S.time += dt; S.sim.t += dt; S.wall += dt;
    S.flash = 0; S.hush = 1; sh.each?.(S, t, dt); sh.cam(S, t); const sk = g.cfg.shake ? (g.fx.shake?.() || 0) * .5 + S.jolt(t) : 0;
    if (S.ground) { const p = cam.position, y = w.heightAt(p.x, p.z) + .6; if (p.y < y) p.y = y; }
    if (sk > .0005) { cam.rotation.x += (S.rnd() - .5) * sk * .05; cam.rotation.y += (S.rnd() - .5) * sk * .05; cam.rotation.z += (S.rnd() - .5) * sk * .03; } cam.updateMatrixWorld();
    for (const q of S.late) if (!q.done && (q.t -= dt) <= 0) { q.done = 1; S.now(q.n, q.g, q.p); } S.late = S.late.filter(q => !q.done);
    audio.setListener(cam.position.x, cam.position.z, 14); cam.getWorldDirection(S.v); audio.setListenerYaw?.(Math.atan2(-S.v.x, -S.v.z)); audio.setIntensity(.75);
    v.update(dt, cam); v.begin(); v.end(); if (S.clouds.deck.visible) S.clouds.update(cam, S.time, S.sun); if (!sh.drone) { const c = cam.position, m = S.sun; S.glow.add(c.x + m.x * 1900, c.y + m.y * 1900, c.z + m.z * 1900, 560, .5, .64, 1, S.halo, 0, -1); S.glow.add(c.x + m.x * 1900, c.y + m.y * 1900, c.z + m.z * 1900, 150, .86, .92, 1, .62); } S.glow.flush(); g.fx.update(dt, cam); S.focus.y = S.ground ? S.focus.y : S.O[1] - 20; w.update(dt, cam, S.focus, S.time); w.render(cam);
    // the layer: black between the lead and the first shot and at the very end, flash, words
    const last = this.i === S.list.length - 1, first = this.i === 0; this.black = first ? 1 - smooth(0, .3, t) : last ? smooth(sh.len - .4, sh.len - .02, t) : 0; const q = this.q; q.k.style.opacity = this.black; q.w.style.opacity = g.cfg.shake && !S.calm ? Math.min(.7, S.flash) : 0;
    const c = sh.cap && t > (sh.capAt ?? .2) && t < sh.len - .08 ? sh.cap : ''; this.caption(c); q.h.classList.toggle('on', this.age > .8 + LEAD && this.age < 7); q.d.style.opacity = sh.drone ? 1 : 0; if (sh.drone) { const n = 7663 + S.wall; q.clock.textContent = [n / 3600 | 0, (n / 60 | 0) % 60, (n | 0) % 60].map(x => String(x).padStart(2, '0')).join(':'); }
    const h = S.hush * (1 - (last ? this.black : 0)); if (Math.abs(h - S.hushed) > .02) this.hush(S.hushed = h);
  }
  /** Puts the battle aside and builds the stage. */
  open() {
    const g = this.g, v = g.view, w = g.world, D = w._debug, sc = w.scene, U = D.U, P = D.post.uniforms, R = this.job; const hemi = sc.getObjectByName('sky-light'), r = g.renderer;
    const keep = this.keep = { kids: sc.children.map(o => [o, o.visible]), view: [v.sim, v.cam, v.wrecks, v.ruins, v.after, v.fallen], sun: U.wSunDir.value.clone(), sunI: w.sun.intensity, sunC: w.sun.color.clone(), sh: w.sun.shadow.intensity, hemi, hemiI: hemi.intensity, hemiC: hemi.color.clone(), fow: U.wFowP.value.w, cloud: U.wCloudQ.value.z, cl: U.wCloudP.value.w, haze: U.wHazeP.value.clone(), fog: sc.fog.density, sky: D.sky.uniforms.wSkyP.value.clone(), skyC: ['wSkyTop', 'wSkyHor', 'wSunDisc'].map(k => D.sky.uniforms[k].value.clone()), hzC: [U.wHazeCol.value.clone(), U.wHazeSunCol.value.clone()], uA: P.uA.value.clone(), uB: P.uB.value.clone(), exp: r.toneMappingExposure, lift: P.uLift.value.clone(), gain: P.uGain.value.clone(), decal: null };
    let seed = 1234577 + (R.T.id | 0) * 7919; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 3; i++) rnd();
    // what is left of the explosion the player has just seen burns out while the picture is black; its mark on the ground waits for the film to come to it
    for (let i = 0; i < 220; i++) g.fx.update(.1, null);
    const acts = new Map(), real = g.sim, id0 = 1e9, shadow = Object.create(real, { ents: { value: [], writable: true }, byId: { value: { has: i => i < id0 || acts.has(i), get: i => acts.get(i) || real.byId.get(i) } }, proj: { value: [], writable: true }, flys: { value: [], writable: true }, t: { value: real.t, writable: true }, sea: { value: null }, see: { value: () => true } });
    let nid = id0; const mat = w.unitMat, S = this.S = { g, world: w, fx: g.fx, sim: shadow, T: R.T, jet: R.jet, low: w.quality === 'low', O: [-300, 300, 0], t: 0, time: g.t, wall: 0, cam: new THREE.PerspectiveCamera(30, g.cam.aspect, .25, 2400), rnd, late: [], left: [], hushed: 1, calm: matchMedia?.('(prefers-reduced-motion: reduce)').matches, focus: new THREE.Vector3(), v: new THREE.Vector3(), sun: U.wSunDir.value, ground: false, ruins: v.ruins, jolts: [],
      glow: createGlows(sc), clouds: createClouds(sc, U.wNoiseTex.value, { puffs: w.quality === 'low' ? 46 : 80 }), runway: createRunway(sc, U.wNoiseTex.value), boom: createBoom(sc, mat), rocks: createRocks(sc, mat) };
    const land = new Set([D.terrain.group, D.decor.group]), mine = new Set([S.glow.mesh, S.clouds.deck, S.clouds.puffs, S.runway.mesh, S.runway.houses, S.boom.obj, ...S.rocks.list]), always = new Set([w.sun, w.sun.target, hemi, D.sky.mesh, v.bat.root, v.probe, v.root, g.fx.group]);
    const lands = o => land.has(o) || o === keep.water || /water|canal|far/i.test(o.name || ''), HALF = o => mine.has(o) || always.has(o);
    S.trails = new Set(); const obj = new THREE.Object3D(); obj.rotation.order = 'YXZ';
    /** Something to look at: a flying model (kind jet), a squad, or a copy of a building. It exists only for the picture. */
    S.actor = (o) => { const e = { def: UNITS.f15, k: 'cine', team: 0, kind: 'jet', isB: false, x: 0, y: 0, z: 0, h: 0, sp: 0, hp: 1, mhp: 1, r: 3, pal: 'il', off: 0, hitT: -99, vet: 0, born: 0, ...o, id: ++nid }; if (o.model) e.def = { ...UNITS.f15, model: o.model }; acts.set(e.id, e); shadow.ents.push(e); return e; };
    S.drop = (e) => { acts.delete(e.id); shadow.ents = shadow.ents.filter(q => q !== e); };
    S.bomb = (x, y, z, vx, vy, vz) => { const p = { model: 'bomb', pal: 'us', x, y, z, vx, vy, vz }; shadow.proj.push(p); return p; };
    S.at = (e, x, y, z) => { obj.position.set(e.x, e.y, e.z); obj.rotation.set(e.pitch || 0, e.h, (e.bank || 0) * 1.1); obj.updateMatrix(); return S.p.set(x, y, z).applyMatrix4(obj.matrix); }; S.p = new THREE.Vector3();
    S.look = (x, y, z, X, Y, Z, fov, roll = 0) => { const c = S.cam; c.position.set(x, y, z); c.up.set(0, 1, 0); c.lookAt(X, Y, Z); if (roll) c.rotateZ(roll); if (Math.abs(c.fov - fov) > .001) { c.fov = fov; } c.updateProjectionMatrix(); };
    S.jolt = (t) => { let k = 0; for (const [a, p, l] of S.jolts) if (t >= a && t < a + l) k += p * (1 - (t - a) / l) ** 2; return k; };
    S.now = (n, gain, p) => { this.log?.push([+(S.wall).toFixed(3), n, gain, p ? +(p[0] - S.cam.position.x).toFixed(1) : null, p ? +(p[1] - S.cam.position.z).toFixed(1) : null, +Math.atan2(-S.v.x, -S.v.z).toFixed(3)]); p ? audio.sfx(n, p[0], p[1], gain, { film: 1 }) : audio.sfx(n, undefined, undefined, gain); };
    /** A sound, now or late; with a place it comes from there. */
    S.snd = (n, gain = 1, late = 0, p = null) => { late > 0 ? S.late.push({ n, g: gain, p, t: late }) : S.now(n, gain, p); };
    /** The light of a shot. moon: [heading it stands at, height in radians, strength]; stage: 'air', 'runway' or 'land'. */
    S.light = ({ stage = 'land', moon = [0, .4, 1], hemi: hm = 1, sat, con, exp = 1, stars, disc, haze = 1, tint, lift, dim = .55 }) => {
      S.ground = stage === 'land'; for (const [o, was] of keep.kids) o.visible = always.has(o) ? was : S.ground && lands(o) ? was : false;
      if (S.ground) g.fx.group.visible = true; const [az, h, k] = moon; S.sun.set(Math.sin(az) * Math.cos(h), Math.sin(h), Math.cos(az) * Math.cos(h)).normalize(); w.sun.intensity = keep.sunI * k; w.sun.color.copy(keep.sunC); if (tint) w.sun.color.setRGB(...tint); hemi.intensity = keep.hemiI * hm; w.sun.shadow.intensity = S.ground ? keep.sh : 0;
      U.wFowP.value.w = 0; U.wCloudQ.value.z = S.ground ? keep.cloud * .3 : 0; U.wCloudP.value.w = S.ground ? keep.cl : 0; U.wHazeP.value.copy(keep.haze); U.wHazeP.value.x *= S.ground ? haze : 0; sc.fog.density = S.ground ? keep.fog * haze : 0; const q = D.sky.uniforms.wSkyP.value; q.copy(keep.sky); if (stars !== undefined) q.x = stars; if (disc !== undefined) q.z = disc; ['wSkyTop', 'wSkyHor', 'wSunDisc'].forEach((k, i) => D.sky.uniforms[k].value.copy(keep.skyC[i]).multiplyScalar(i === 2 ? 0 : dim)); [U.wHazeCol, U.wHazeSunCol].forEach((u, i) => u.value.copy(keep.hzC[i]).multiplyScalar(dim)); S.halo = stage === 'land' ? .16 : .3;
      P.uA.value.copy(keep.uA); P.uB.value.x = sat ?? keep.uB.x; P.uB.value.y = con ?? keep.uB.y; P.uLift.value.copy(keep.lift); if (lift) P.uLift.value.addScalar(lift); r.toneMappingExposure = keep.exp * exp;
      S.clouds.show(stage === 'air'); S.runway.mesh.visible = S.runway.houses.visible = stage === 'runway'; };
    S.horizon = (c) => { D.sky.uniforms.wSkyHor.value.setRGB(...c); U.wHazeCol.value.setRGB(...c); U.wHazeSunCol.value.setRGB(...c); };
    S.clear = () => { for (const p of shadow.proj) p.dead = true; for (const q of S.trails) q.end?.(); S.trails.clear(); shadow.proj = []; shadow.ents = []; acts.clear(); S.boom.obj.visible = false; S.rocks.hide(); S.jolts = []; S.set = {}; };
    S.known = () => real.ents.filter(e => e.isB && !e.dead && e !== R.T && (e.team === 0 || e.spot) && !(Math.hypot(e.x - R.T.x, e.z - R.T.z) < 1));
    S.trail = (kind) => { const q = g.fx.trail(kind, 0); if (q) S.trails.add(q); return q || { add() {}, end() {} }; };
    v.sim = shadow; v.wrecks = []; v.ruins = []; v.after = v.fallen = { draw() {}, watch() {}, fall() {}, all() {} };
    S.list = raidShots(S, R); S.clear();
    // shaders of the stage are made while it is still dark
    S.light({ stage: 'air' }); S.boom.obj.visible = true; S.runway.mesh.visible = S.runway.houses.visible = true; for (const o of S.rocks.list) o.visible = true; try { r.compile(sc, S.cam); } catch { /* they are made at first sight */ } S.boom.obj.visible = false; S.rocks.hide();
  }
  /** Gives the battle back exactly as it was. */
  close() {
    const S = this.S, K = this.keep, g = this.g; this.S = null; this.keep = null; this.asked = 0; if (!K) return;
    const step = f => { try { f(); } catch (e) { console.error('cine close', e); } }, v = g.view, w = g.world, D = w._debug, U = D.U, P = D.post.uniforms;
    step(() => S.clear?.()); step(() => v.projectiles([])); [v.sim, v.cam, v.wrecks, v.ruins, v.after, v.fallen] = K.view; for (const id of [...v.obs.keys()]) if (id > 1e9) v.obs.delete(id);
    step(() => { for (const k of ['glow', 'clouds', 'runway', 'boom', 'rocks']) S[k]?.dispose(); }); for (const [o, was] of K.kids) o.visible = was;
    U.wSunDir.value.copy(K.sun); w.sun.intensity = K.sunI; w.sun.color.copy(K.sunC); w.sun.shadow.intensity = K.sh; K.hemi.intensity = K.hemiI; K.hemi.color.copy(K.hemiC); U.wFowP.value.w = K.fow; U.wCloudQ.value.z = K.cloud; U.wCloudP.value.w = K.cl; U.wHazeP.value.copy(K.haze); w.scene.fog.density = K.fog; D.sky.uniforms.wSkyP.value.copy(K.sky); ['wSkyTop', 'wSkyHor', 'wSunDisc'].forEach((k, i) => D.sky.uniforms[k].value.copy(K.skyC[i])); U.wHazeCol.value.copy(K.hzC[0]); U.wHazeSunCol.value.copy(K.hzC[1]); P.uA.value.copy(K.uA); P.uB.value.copy(K.uB); P.uLift.value.copy(K.lift); P.uGain.value.copy(K.gain); g.renderer.toneMappingExposure = K.exp;
  }
  /** Ends whatever is running, now. */
  stop(why = 'stop') {
    const m = this.mode; if (!m) return; this.mode = null; this.why = why; const seen = this.S || m === 'close';
    if (m === 'raid') { try { this.close(); } catch (e) { console.error('cine', e); } this.g.spk?.pause?.(false); try { this.lift(why !== 'stop' && !!seen); } catch (e) { console.error('cine', e); } }
    else { try { if (this.yaw !== null && why !== 'stop' && why !== 'error') this.held = true; else { this.g.cam.fov = this.fov; this.g.cam.updateProjectionMatrix(); } this.lift(false); } catch (e) { console.error('cine', e); } }
    this.capT = undefined; this.hush(1); if (m === 'close') { const f = this.done; this.done = null; f?.(); }
  }

  // ---------------------------------------------------------------- the last shot
  /** The battle is decided: slowly round the place where it was decided, then done() opens the table. The battle goes on in the picture. */
  finale(r, done) {
    if (this.mode === 'raid') this.stop('stop'); this.want = null; if (this.mode || this.g.cfg.cine === 'off') return false; const g = this.g, s = g.sim, win = !!r.win; this.mode = 'close'; this.done = done; this.win = win; this.fov = g.cam.fov;
    try {
      const hq = s.hq && !s.op ? s.hq : null, F = win ? this.fallen : hq ? { x: hq.x, y: hq.y, z: hq.z, r: 8, h: 8 } : null; this.C = F || { x: g.c.x, z: g.c.z, y: g.world.heightAt(g.c.x, g.c.z), r: 4, h: 5 }; if (F) g.view.empty = { x: F.x, z: F.z, r: F.r + 22 };      // no people in the fire: men near the place, standing or fallen, are left out of the picture (only of the picture)
      this.line = win ? closingLine(this.fallen, s) : ''; this.dist = win ? [34, 28, 13] : [40, 38, 22]; const k = Math.max(0, this.C.r - 7) * 1.1; this.dist[0] += k; this.dist[1] += k; this.yaw = null; this.slow = win ? 1.2 : 0;
      g.keys = {}; g.drag = g.orb = null; g.setMode?.(null); this.layer(false);
    } catch (e) { console.error('cine', e); this.mode = null; this.done = null; try { this.lift(false); } catch { /* nothing to take away */ } return false; }
    return true;
  }
  /** How fast the battle runs in the picture; null: as the player has set it. */
  rate() { if (this.mode !== 'close') return null; return this.age < this.slow ? .35 : 1; }
  /** The camera of the last shot. Returns false when the game steers it. */
  view(dt) {
    if (this.held) return true;      // behind the table the last picture stays
    if (this.mode !== 'close') return false;
    try {
      this.age += dt; const g = this.g, q = this.q, C = this.C, a = this.age - this.slow, L = 4.5; if (a >= L) { this.stop('end'); return !!this.held; }
      const say = this.win ? [this.age > 1.4, this.age > 2] : [a > .8, false]; const [b, sp] = q.g.children; if (!b.textContent) { b.textContent = this.win ? 'המשימה הושלמה' : 'הקרב אבד'; sp.textContent = this.line || ''; } b.classList.toggle('on', say[0]); sp.classList.toggle('on', say[1]); q.h.classList.toggle('on', this.age > .8); if (!this.win) { const h = 1 - .45 * smooth(0, 1.5, a); if (Math.abs(h - (this.hk ?? 1)) > .03) this.hush(this.hk = h); }
      if (a < 0) return false;
      if (this.yaw === null) { this.yaw = this.clear(C, this.dist[0], this.dist[2], g.c.yaw); this.snap = true; }
      const u = a / L, d = this.dist[0] + (this.dist[1] - this.dist[0]) * smooth(0, 1, u), y = this.yaw + a * 7 * Math.PI / 180, x = C.x + Math.sin(y) * d, z = C.z + Math.cos(y) * d, H = g.world.heightAt(x, z), cam = g.cam; cam.position.set(x, Math.max(C.y + this.dist[2], H + 3), z);
      const sh = g.cfg.shake ? g.fx.shake?.() || 0 : 0; cam.position.x += (Math.random() - .5) * sh * .5; cam.position.y += (Math.random() - .5) * sh * .5; if (cam.fov !== 32) { cam.fov = 32; cam.updateProjectionMatrix(); } cam.lookAt(C.x, C.y + 4.6, C.z); cam.updateMatrixWorld(); g.f.set(C.x, C.y, C.z); return true;
    } catch (e) { console.error('cine', e); this.stop('error'); return false; }
  }
  /** A heading from which the place can be seen: no hill and no house between, as near as possible to where the player looks from. */
  clear(C, d, h, yaw) {
    const w = this.g.world, E = this.g.sim.ents; let best = yaw, bs = -1e9;
    for (let i = 0; i < 24; i++) { const y0 = yaw + i * Math.PI / 12; let s = -Math.abs(Math.atan2(Math.sin(y0 - yaw), Math.cos(y0 - yaw))) * .6; for (const da of [0, .28, .55]) { const y = y0 + da, sx = Math.sin(y), sz = Math.cos(y); for (let k = 1; k <= 8; k++) { const f = k / 8, x = C.x + sx * d * f, z = C.z + sz * d * f, ly = C.y + 3 + (h - 3) * f; if (w.heightAt(x, z) > ly - 1) s -= 3; if (f > .4) for (const e of E) if (e.isB && !e.dead && Math.abs(e.x - x) < e.r + 1.5 && Math.abs(e.z - z) < e.r + 1.5 && e.y + (e.vh || 6) > ly - 1) s -= 2; } } if (s > bs) { bs = s; best = y0; } }
    return best;
  }
  dispose() { this.want = null; this.done = null; if (this.mode) this.stop('stop'); this.box?.remove(); this.style?.remove(); this.style = null; }
}
