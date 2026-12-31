// Seven Fronts — combat FX. See CONTRACT.md "src/fx.js".
// createFx(scene, world, quality) -> { explosion, intercept, muzzle, tracer, impact, laser, smokePuff, fire, dust,
//   trail, debris, ring, foam, spray, steam, path, shake, update, dispose, ... }
// Six instanced meshes (decals, debris, sprites, ribbons, streaks, beams), every pool fixed in size, all
// particle motion evaluated on the GPU from spawn data. Colours are linear HDR, tuned for ACES + bloom.
import * as THREE from 'three';
import { TIERS, makeRng, makeNoiseTexture, makeHeightField, makeCommonUniforms } from './fx-core.js';
import { RAMP_N, VIEW_LEN, guessView, readView, buildRamp, chromaFor } from './fx-view.js';
import { Particles, P_FIRE, P_SMOKE, P_DUST, P_FLAME, P_CLOD, P_MIST, P_GLOW, P_FLARE, P_RING, P_TWINKLE } from './fx-particles.js';
import { Streaks, S_SPARK, S_TRACER, S_FRAG } from './fx-streaks.js';
import { Ribbons, TRAIL_KIND_LIST, kindOf } from './fx-ribbons.js';
import { Decals, D_SCORCH, D_SHOCK, D_GLOW, D_PULSE, D_FOAM, D_DUST, D_TRACK } from './fx-decals.js';
import { Debris } from './fx-debris.js';
import { Beams } from './fx-beams.js';
import { BOOK, getBooks } from './fx-books.js';
import { makeLibraryFx } from './fx-library.js';
import { makeHeliFx } from './fx-heli.js';
import { makeSeaFx } from './fx-sea.js';
import { Plumes } from './fx-plume.js';
import { LOOK } from './fx-blasts.js';

const TAU = Math.PI * 2, DRAPE = -1e5;
const MAX_FLASH = 40, MAX_BEAMS = 8, IMM_DOTS = 192;

// engine glow at the head of each trail kind: radius, r, g, b, intensity
const HEAD_GLOW = {
  interceptor: [1.1, 1.0, 0.86, 0.66, 5.0, 2.6, 0.62], missile: [0.65, 1.0, 0.78, 0.5, 3.6], rocket: [0.8, 1.0, 0.72, 0.42, 4.0],
  ballistic: [1.7, 1.0, 0.8, 0.56, 6.0], cruise: [0.4, 1.0, 0.74, 0.5, 2.4], jet: null,      // an aircraft's flame sits at its nozzles, see burner()
  boost: [1.4, 1.0, 0.86, 0.62, 6.0, 3.6, 2.3], sustain: [0.8, 1.0, 0.8, 0.52, 4.0], coast: [0.62, 1.0, 0.66, 0.34, 4.2, 1.7, 0.42], entry: [1.2, 1.0, 0.72, 0.42, 6.0, 3.6, 0.8],
  drone: null, debris: null, frag: [0.3, 1.0, 0.7, 0.4, 2.6],
};

export function createFx(scene, world, quality) {
  const tier = TIERS[quality] || TIERS.high;
  const rnd = makeRng(0x7f4a7c15);
  const common = makeCommonUniforms(tier.nfl);
  const noiseTex = makeNoiseTexture(tier.noise, 0x51f15e);
  const hf = makeHeightField(world);
  common.uNoise.value = noiseTex;
  common.uHTex.value = hf.tex;
  common.uHX.value.set(hf.x0, hf.z0, 1 / hf.step, hf.n);
  const waterY = world && Number.isFinite(world.waterY) ? world.waterY : -1e4;
  common.uWaterY.value = waterY;
  const groundAt = hf.at;
  // incandescence table for the view transform the picture goes through (rebuilt when the grade changes)
  const rampHalf = new Uint16Array(RAMP_N * 4);
  const rampTex = new THREE.DataTexture(rampHalf, RAMP_N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  rampTex.minFilter = rampTex.magFilter = THREE.LinearFilter; rampTex.wrapS = rampTex.wrapT = THREE.ClampToEdgeWrapping;
  rampTex.generateMipmaps = false; rampTex.colorSpace = THREE.NoColorSpace;
  common.uRamp.value = rampTex;
  const view = new Float64Array(VIEW_LEN), viewNow = new Float64Array(VIEW_LEN);

  // library sequences (loaded with the other assets); without them the procedural puffs below do the whole job
  const books = getBooks();
  let bookSet = null;
  if (books) {
    common.uBookA.value = books.texA; common.uBookB.value = books.texB; common.uStrip.value = books.strip;
    const play = books.table.map(() => 1);                    // 0 burst, 1 smoke, 2 flame, 3 still
    play[BOOK.ex0] = play[BOOK.ex1] = play[BOOK.ex2] = 0; play[BOOK.fl0] = play[BOOK.fl1] = 2; play[BOOK.mz0] = play[BOOK.dt0] = play[BOOK.sc0] = 3;
    bookSet = { table: books.table, play };
  }

  const root = new THREE.Group(); root.name = 'fx'; root.matrixAutoUpdate = false;
  const decals = new Decals(tier, common, 900, books ? books.table[BOOK.sc0].first : -1);
  const debris = new Debris(tier, common, rnd, groundAt, waterY);
  const parts = new Particles(tier, common, 910, bookSet);
  const ribbons = new Ribbons(tier, common, 911, !!books);
  const streaks = new Streaks(tier, common, 920, IMM_DOTS);
  const beams = new Beams(tier, common, 921, MAX_BEAMS);
  const plumes = new Plumes(tier, common, 909);
  root.add(plumes.mesh, decals.mesh, debris.mesh, parts.mesh, ribbons.mesh, streaks.mesh, beams.mesh);

  // constant set of real lights (terrain / unit illumination by the strongest flashes)
  const lights = [];
  for (let i = 0; i < tier.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 40, 2); l.name = 'fx-light'; l.position.set(0, -1e3, 0); lights.push(l); root.add(l); }
  scene.add(root);

  // view: the grade of the picture, { exposure, sat, contrast, lift: [r, g, b], gain: [r, g, b] }, when the caller wants to
  // state it; otherwise it is taken from world.env if the world publishes one, else judged from the scene
  const config = { emissive: 1, light: 1, shake: 1, view: null };
  const dustCol = new THREE.Color(0.40, 0.33, 0.24), dirtCol = new THREE.Color(0.085, 0.068, 0.05);
  // dust has the colour of the land it comes from: red earth in the north, black basalt in the east, sand in the south
  { const L = world && world.env && world.env.look; if (L && L.track && L.soil) { const t = L.track, o = L.soil, q = 0.5 * (0.4 + 0.33 + 0.24) / Math.max(0.2, t[0] + t[1] + t[2]) + 0.5; dustCol.lerp(new THREE.Color(t[0] * q, t[1] * q, t[2] * q), 0.65); dirtCol.lerp(new THREE.Color(o[0] * 0.4, o[1] * 0.4, o[2] * 0.4), 0.6);
    const m = (dustCol.r + dustCol.g + dustCol.b) / 3; for (const k of ['r', 'g', 'b']) dustCol[k] = Math.max(0.02, m + (dustCol[k] - m) * 1.45); } }      // (the blue of the sky takes away much of it again)
  if (world && world.wind) common.uWind.value.set(world.wind.x * 1.8, 0, world.wind.y * 1.8);
  const _c = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v4 = new THREE.Vector4();
  // scalar state lives in typed arrays: numbers kept in closure variables are boxed on the heap at every write
  const TIME = 0, LOAD = 1, LOAD_T = 2, PROBE_T = 3, SHAKE = 4, CAM_X = 5, CAM_Y = 6, CAM_Z = 7, SCENE_L = 8, ADAPT = 9, FLASH_E = 10, EXPK = 11, VIEW_SRC = 12, TREMOR = 13, LOOK_X = 14, LOOK_Z = 15;
  const st = new Float64Array(16); st[SCENE_L] = 0.5; st[ADAPT] = 1; st[EXPK] = 1; st[LOAD] = 1; const MAP = world && world.size > 0 ? +world.size : 240; st[CAM_X] = MAP / 2; st[CAM_Y] = 60; st[CAM_Z] = MAP / 2 + 40;
  const D = new Float64Array(3); D[1] = 1;       // scratch direction written by dirSphere / dirHemi / dirCone
  const lastTotals = new Float64Array(4);
  let disposed = false;

  // the sprite mesh also reports the viewport height (for pixel-accurate minimum widths)
  parts.mesh.onBeforeRender = (renderer, sc, camera) => {
    renderer.getCurrentViewport(_v4);
    const h = _v4.w > 1 ? _v4.w : 1080;
    common.uPx.value = 0.5 * h * camera.projectionMatrix.elements[5];
  };

  // ----------------------------------------------------------------------------------------
  // small helpers
  // ----------------------------------------------------------------------------------------
  // What the camera cannot see is not started at all. The frustum is last frame's, so every caller adds a margin; before the
  // first frame everything counts as seen. far: small things are dropped earlier than smoke and blasts.
  const fr = new Float64Array(25), _pm = new THREE.Matrix4();      // six planes, then a flag: known
  function readFrustum(camera) {
    const e = _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    for (let i = 0; i < 6; i++) {
      const r = i >> 1, s = i & 1 ? 1 : -1, o = i * 4;
      const a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r], l = 1 / Math.max(1e-9, Math.sqrt(a * a + b * b + c * c));
      fr[o] = a * l; fr[o + 1] = b * l; fr[o + 2] = c * l; fr[o + 3] = d * l;
    }
    fr[24] = fr[0] === fr[0] ? 1 : 0;
  }
  function seen(x, y, z, r, far) {
    if (!fr[24]) return true;
    const dx = x - st[CAM_X], dy = y - st[CAM_Y], dz = z - st[CAM_Z];
    if (dx * dx + dy * dy + dz * dz > far * far) return false;
    for (let o = 0; o < 24; o += 4) if (fr[o] * x + fr[o + 1] * y + fr[o + 2] * z + fr[o + 3] < -r) return false;
    return true;
  }
  const FINE = 260, WIDE = 420;
  // The battle is watched from above: small arms, their hits and their light grow with the distance of the eye, so that a firefight reads the same from every height
  const high = (x, y, z) => Math.min(3.4, Math.max(1, Math.hypot(x - st[CAM_X], y - st[CAM_Y], z - st[CAM_Z]) / 30));
  const dens = () => tier.dens * st[LOAD];
  const cnt = (v) => { const f = v * tier.dens * st[LOAD], n = f | 0; return rnd() < f - n ? n + 1 : n; };
  function dirSphere() { const u = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - u * u); D[0] = s * Math.cos(a); D[1] = u; D[2] = s * Math.sin(a); }
  function dirHemi(minY) { const u = minY + rnd() * (1 - minY), a = rnd() * TAU, s = Math.sqrt(1 - u * u); D[0] = s * Math.cos(a); D[1] = u; D[2] = s * Math.sin(a); }
  function dirCone(elMin, elMax) { const el = (elMin + rnd() * (elMax - elMin)) * 0.0174533, a = rnd() * TAU, c = Math.cos(el); D[0] = c * Math.cos(a); D[1] = Math.sin(el); D[2] = c * Math.sin(a); }
  const ok = (x, y, z) => x === x && y === y && z === z && Math.abs(x) < 1e5 && Math.abs(y) < 1e5 && Math.abs(z) < 1e5;
  // argument hygiene: a positive number capped at hi (anything else -> def), and a finite number within +-lim
  const pos = (v, hi, def) => { v = +v; return v > 0 ? (v < hi ? v : hi) : def; };
  const fin = (v, lim, def) => { v = +v; return v > -lim && v < lim ? v : def; };

  // sharp > 0: flash profile (burnt-out core, long skirt; pass ~40), 0: broad soft blob
  function glow(x, y, z, radius, r, g, b, intensity, life, decay, delay, sharp) {
    parts.spawn(P_GLOW, x, y, z, 0, 0, 0, delay || 0, life, radius * 0.7, radius, 1, 0, r, g, b, 0, decay, 0, sharp || 0, intensity, 0, 0);
  }
  function flare(x, y, z, radius, r, g, b, intensity, life, delay) {
    parts.spawn(P_FLARE, x, y, z, 0, 0, 0, delay || 0, life, radius * 0.6, radius, 1, 0, r, g, b, 0, 0, 0, 0, intensity, rnd() * TAU, 0);
  }
  function halo(x, y, z, r0, r1, r, g, b, intensity, life, width, delay) {
    parts.spawn(P_RING, x, y, z, 0, 0, 0, delay || 0, life, r0, r1, 1, 0, r, g, b, 0, width, 0, 0, intensity, 0, 0);
  }
  function addShake(x, y, z, amount) {
    const dx = x - st[CAM_X], dy = y - st[CAM_Y], dz = z - st[CAM_Z], d2 = dx * dx + dy * dy + dz * dz;
    const a = amount / (1 + d2 / 8100);
    if (a > 0) st[SHAKE] = Math.min(1.8, st[SHAKE] + a);
    // for the battle: what counts is how near it is to the place the camera looks at, and many small ones never add up to a constant tremble
    const c = Math.min(0.9, amount * 0.55) / (1 + ((x - st[LOOK_X]) ** 2 + (z - st[LOOK_Z]) ** 2) / 1444);
    if (c > 0) st[TREMOR] = c < 0.15 ? Math.max(st[TREMOR], Math.min(0.35, st[TREMOR] + c)) : Math.min(1, st[TREMOR] + c);
  }

  // ----------------------------------------------------------------------------------------
  // transient lights: every flash lights the smoke (shader uniforms); the strongest few also
  // drive the fixed pool of real point lights
  // ----------------------------------------------------------------------------------------
  const fl = {
    n: 0, x: new Float32Array(MAX_FLASH), y: new Float32Array(MAX_FLASH), z: new Float32Array(MAX_FLASH),
    r: new Float32Array(MAX_FLASH), g: new Float32Array(MAX_FLASH), b: new Float32Array(MAX_FLASH),
    peak: new Float32Array(MAX_FLASH), rad: new Float32Array(MAX_FLASH), age: new Float32Array(MAX_FLASH),
    att: new Float32Array(MAX_FLASH), dec: new Float32Array(MAX_FLASH), cd: new Float32Array(MAX_FLASH), cur: new Float32Array(MAX_FLASH),
    used: new Uint8Array(MAX_FLASH), tag: new Uint8Array(MAX_FLASH),
  };
  const FREE_FLASH = MAX_FLASH - MAX_BEAMS;      // the last slots belong to the laser beams
  // intensity: brightness on smoke; radius: reach; candela: strength of the real light (0 = none)
  function flash(x, y, z, r, g, b, intensity, radius, attack, decay, candela, delay) {
    let i = -1, weakest = 1e9;
    for (let j = 0; j < FREE_FLASH; j++) { if (!fl.used[j]) { i = j; break; } const c = fl.cur[j] * fl.peak[j] * fl.rad[j]; if (c < weakest) { weakest = c; i = j; } }
    fl.used[i] = 1; fl.tag[i] = 0; fl.x[i] = x; fl.y[i] = y; fl.z[i] = z; fl.r[i] = r; fl.g[i] = g; fl.b[i] = b;
    fl.peak[i] = intensity; fl.rad[i] = radius; fl.age[i] = -(delay || 0); fl.att[i] = attack; fl.dec[i] = decay; fl.cd[i] = candela; fl.cur[i] = 0;
    return i;
  }
  // a flickering light that is refreshed by repeated calls from (roughly) the same place
  function flashKeep(x, y, z, r, g, b, intensity, radius, decay, candela) {
    for (let j = 0; j < FREE_FLASH; j++) {
      if (!fl.used[j] || fl.tag[j] !== 1) continue;
      const dx = fl.x[j] - x, dy = fl.y[j] - y, dz = fl.z[j] - z;
      if (dx * dx + dy * dy + dz * dz < 9) {
        fl.x[j] += (x - fl.x[j]) * 0.5; fl.y[j] += (y - fl.y[j]) * 0.5; fl.z[j] += (z - fl.z[j]) * 0.5;
        const cur = fl.cur[j] * fl.peak[j];
        fl.peak[j] = Math.max(intensity, cur); fl.age[j] = fl.att[j]; fl.cur[j] = 1; fl.dec[j] = decay; fl.rad[j] = radius; fl.cd[j] = candela;
        return;
      }
    }
    const i = flash(x, y, z, r, g, b, intensity, radius, 0.05, decay, candela, 0);
    fl.tag[i] = 1;
  }
  const pickIdx = new Int32Array(8), pickVal = new Float32Array(8), litIdx = new Int32Array(8);
  function updateFlashes(dt) {
    const P = common.uFlP.value, C = common.uFlC.value, nfl = tier.nfl, nl = lights.length, ek = st[EXPK];
    for (let k = 0; k < nfl; k++) { pickIdx[k] = -1; pickVal[k] = 0; }
    for (let i = 0; i < MAX_FLASH; i++) {
      if (!fl.used[i]) continue;
      const age = fl.age[i] += dt;
      let c = 0;
      if (age >= 0) {
        c = age < fl.att[i] ? age / fl.att[i] : Math.exp(-(age - fl.att[i]) / fl.dec[i]);
        if (age > fl.att[i] + fl.dec[i] * 5) { fl.used[i] = 0; fl.cur[i] = 0; continue; }
      }
      fl.cur[i] = c;
      // keep the strongest nfl (by influence)
      const v = c * fl.peak[i] * fl.rad[i];
      let slot = -1, low = v;
      for (let k = 0; k < nfl; k++) if (pickVal[k] < low) { low = pickVal[k]; slot = k; }
      if (slot >= 0) { pickVal[slot] = v; pickIdx[slot] = i; }
    }
    for (let k = 0; k < nfl; k++) {
      const i = pickIdx[k];
      if (i < 0) { P[k].set(0, -1e4, 0, 1); C[k].set(0, 0, 0); continue; }
      const s = fl.cur[i] * fl.peak[i] * ek;
      P[k].set(fl.x[i], fl.y[i], fl.z[i], fl.rad[i]); C[k].set(fl.r[i] * s, fl.g[i] * s, fl.b[i] * s);
    }
    // real lights: strongest by candela
    for (let k = 0; k < nl; k++) {
      let best = -1, bv = 0.5;
      for (let i = 0; i < MAX_FLASH; i++) {
        if (!fl.used[i] || fl.cd[i] <= 0) continue;
        let taken = false; for (let q = 0; q < k; q++) if (litIdx[q] === i) taken = true;
        if (taken) continue;
        const v = fl.cur[i] * fl.cd[i]; if (v > bv) { bv = v; best = i; }
      }
      litIdx[k] = best;
      const L = lights[k];
      if (best < 0) { if (L.intensity !== 0) { L.intensity = 0; L.position.set(0, -1e3, 0); } continue; }
      L.position.set(fl.x[best], fl.y[best], fl.z[best]);
      L.color.setRGB(fl.r[best], fl.g[best], fl.b[best]);
      L.intensity = bv * config.light * ek; L.distance = fl.rad[best] * 1.6 + 6;
    }
  }

  // ----------------------------------------------------------------------------------------
  // scene lighting probe (sun, sky, fog) — re-read a few times per second, no allocation
  // ----------------------------------------------------------------------------------------
  let sunRef = null, hemiRefs = [], lightsScanned = -1;
  function scanLights() {
    sunRef = null; hemiRefs.length = 0;
    const visit = (o) => {
      if (o.isDirectionalLight) { if (!sunRef || o.intensity > sunRef.intensity) sunRef = o; }
      else if (o.isHemisphereLight || o.isAmbientLight) hemiRefs.push(o);
    };
    const ch = scene.children;
    for (let i = 0; i < ch.length; i++) { const o = ch[i]; if (o === root) continue; visit(o); const cc = o.children; if (cc && cc.length < 64) for (let j = 0; j < cc.length; j++) visit(cc[j]); }
    if (world && world.sun && world.sun.isDirectionalLight) sunRef = world.sun;
    lightsScanned = ch.length;
  }
  function probeScene() {
    if (lightsScanned !== scene.children.length) scanLights();
    const INV_PI = 0.31831;
    let sunLum = 0;
    if (sunRef) {
      _v.setFromMatrixPosition(sunRef.matrixWorld);
      if (sunRef.target) _v2.setFromMatrixPosition(sunRef.target.matrixWorld); else _v2.set(0, 0, 0);
      _v.sub(_v2); if (_v.lengthSq() < 1e-6) _v.copy(sunRef.position);
      if (_v.lengthSq() > 1e-6) common.uSunDir.value.copy(_v.normalize());
      const k = sunRef.visible === false ? 0 : sunRef.intensity * INV_PI, c = sunRef.color;
      common.uSunCol.value.set(c.r * k, c.g * k, c.b * k);
      sunLum = (c.r * 0.3 + c.g * 0.5 + c.b * 0.2) * k;
    } else common.uSunCol.value.set(0.95, 0.9, 0.82);
    const sky = common.uAmbSky.value, gnd = common.uAmbGnd.value;
    if (hemiRefs.length) {
      sky.set(0, 0, 0); gnd.set(0, 0, 0);
      for (let i = 0; i < hemiRefs.length; i++) {
        const h = hemiRefs[i]; if (h.visible === false) continue;
        const k = h.intensity * INV_PI, c = h.color, c2 = h.isHemisphereLight ? h.groundColor : h.color;
        sky.x += c.r * k; sky.y += c.g * k; sky.z += c.b * k; gnd.x += c2.r * k; gnd.y += c2.g * k; gnd.z += c2.b * k;
      }
    } else {
      // image-based ambient only: estimate from the sun
      const a = sunRef ? sunLum : 0.9;
      sky.set(0.16 * a + 0.006, 0.22 * a + 0.008, 0.32 * a + 0.012); gnd.set(0.1 * a + 0.004, 0.085 * a + 0.004, 0.07 * a + 0.004);
    }
    // how much of a daylight scene this is (0 night .. 1 day), judged by the haze colour when there is one and
    // by the lights otherwise: a burst that floods a night landscape with light must not bleach a sunlit one
    st[SCENE_L] = sunLum * Math.max(common.uSunDir.value.y, 0) + sky.x * 0.3 + sky.y * 0.5 + sky.z * 0.2;
    let dayK = (st[SCENE_L] - 0.5) * 2.5;
    const fog = scene.fog;
    if (fog && fog.color) {
      common.uFogCol.value.set(fog.color.r, fog.color.g, fog.color.b);
      if (fog.isFogExp2) common.uFogP.value.set(2, fog.density, 0, 0); else common.uFogP.value.set(1, fog.near, fog.far, 0);
      dayK = (fog.color.r * 0.3 + fog.color.g * 0.5 + fog.color.b * 0.2 - 0.1) * 2.5;
    } else common.uFogP.value.set(0, 0, 1, 0);
    dayK = dayK < 0 ? 0 : dayK > 1 ? 1 : dayK;
    st[ADAPT] = 1 - 0.7 * dayK * dayK * (3 - 2 * dayK);
    const nk = Math.max(0, (st[ADAPT] - 0.3) / 0.7); if (lib) { ribbons.glowing('boost', 0.15 + 0.4 * nk, 1.5 + 1.7 * nk, 0.2 + 0.16 * nk); ribbons.glowing('interceptor', 0.26 + 0.28 * nk, 2 + 0.6 * nk, 0.1 + 0.12 * nk); }      // to a night eye the way of a booster stays a white shaft for a moment
    applyView(dayK);
  }
  // The grade the picture is shown through: stated by the caller, published by the world, or judged from the scene.
  // Fire is tabulated for it, coloured emitters are compensated for it, lights are set against its exposure.
  function applyView(dayK) {
    guessView(dayK, view);
    st[VIEW_SRC] = config.view && readView(config.view, view) ? 2 : readView(world && world.env, view) ? 1 : 0;
    // rain: what is thrown up from soaked ground is mud, not pale dust
    const wet = world && world.env ? +world.env.wet : 0;
    common.uView.value.z = wet > 0 ? 1 - 0.5 * (wet < 1 ? wet : 1) : 1;
    let same = true;
    for (let i = 0; i < VIEW_LEN; i++) if (Math.abs(view[i] - viewNow[i]) > 2e-4) same = false;
    if (same) return;
    viewNow.set(view);
    buildRamp(view, rampHalf); rampTex.needsUpdate = true;
    st[EXPK] = 1 / view[0];
    common.uView.value.set(chromaFor(view), st[EXPK], common.uView.value.z, 0);
  }
  {
    const f = scene.fog && scene.fog.color;
    applyView(f ? (f.r * 0.3 + f.g * 0.5 + f.b * 0.2 - 0.1) * 2.5 : 1);
  }

  // ----------------------------------------------------------------------------------------
  // debris hooks
  // ----------------------------------------------------------------------------------------
  debris.trailAdd = (id, x, y, z) => ribbons.add(id, x, y, z);
  debris.trailEnd = (id) => ribbons.end(id);
  debris.onBounce = (x, y, z, speed, size, wet) => {
    if (wet) { splash(x, y, z, 0.35 + size * 0.8); return; }
    if (speed < 2.5 || rnd() > st[LOAD]) return;
    const s = 0.35 + size * 0.9;
    parts.spawn(P_DUST, x, y + s * 0.3, z, (rnd() - 0.5) * 1.2, 0.5 + rnd() * 0.6, (rnd() - 0.5) * 1.2, 0, 0.7 + rnd() * 0.5, s * 0.35, s * (0.9 + rnd() * 0.4), 2, 0.4, dustCol.r, dustCol.g, dustCol.b, 0.34, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
  };
  const trailKindIdx = {}; TRAIL_KIND_LIST.forEach((k, i) => { trailKindIdx[k] = i; });
  const headGlowByIdx = TRAIL_KIND_LIST.map((k) => HEAD_GLOW[k] || null);

  function chunk(x, y, z, speedMin, speedMax, minY, sizeMin, sizeMax, r, g, b, life, heat, smoking) {
    dirHemi(minY);
    const sp = speedMin + rnd() * (speedMax - speedMin), s = sizeMin + rnd() * (sizeMax - sizeMin);
    let tid = -1;
    if (smoking) tid = ribbons.begin(smoking - 1, 14);
    debris.spawn(x + D[0] * 0.3, y + D[1] * 0.3, z + D[2] * 0.3, D[0] * sp, D[1] * sp, D[2] * sp, s * (0.6 + rnd() * 0.9), s * (0.4 + rnd() * 0.7), s * (0.6 + rnd() * 0.9), r, g, b, life, heat, tid, 0.9 + rnd() * 0.9);
  }

  // the goods of a store, thrown out whole: crates and tubes tumbling, most of them towards the player
  function cargo(x, y, z, n, v) {
    const cx = st[CAM_X] - x, cz = st[CAM_Z] - z, a0 = Math.atan2(cz, cx);
    for (let i = 0; i < n; i++) {
      const a = i % 3 ? a0 + (rnd() - 0.5) * 2.4 : rnd() * TAU, el = 0.75 + 0.55 * rnd(), sp = v * (0.7 + 0.5 * rnd()), h = Math.cos(el) * sp, tube = i % 3 === 1, s = 0.8 + 0.5 * rnd(), k = 0.8 + 0.4 * rnd();
      const c = tube ? [0.16, 0.18, 0.12] : i & 1 ? [0.3, 0.2, 0.105] : [0.17, 0.19, 0.1];
      debris.spawn(x + Math.cos(a), y, z + Math.sin(a), Math.cos(a) * h, Math.sin(el) * sp, Math.sin(a) * h, tube ? 0.34 : s * 1.25, tube ? 0.34 : s * 0.8, tube ? 2.6 : s * 0.9, c[0] * k, c[1] * k, c[2] * k, 9 + 4 * rnd(), i % 4 ? 0 : 0.7, i % 4 ? -1 : ribbons.begin(trailKindIdx.debris, 14), 0.9 + 0.5 * rnd(), 1);
    }
  }

  // ----------------------------------------------------------------------------------------
  // water
  // ----------------------------------------------------------------------------------------
  function splash(x, y, z, s) {
    const q = Math.sqrt(s);
    // column of spray punched straight up
    const n = cnt(4 + s * 2.6);
    for (let i = 0; i < n; i++) {
      dirCone(72, 89);
      const sp = (3.5 + 7.5 * rnd()) * q;
      parts.spawn(P_MIST, x + D[0] * s * 0.15, y + 0.1, z + D[2] * s * 0.15, D[0] * sp, D[1] * sp, D[2] * sp, rnd() * 0.06, 0.75 + rnd() * 0.7, s * 0.1, s * (0.26 + rnd() * 0.22), 0.9, -9.5, 0.84, 0.9, 0.95, 0.4, 0, 0, 1.7, 0, rnd() * TAU, 0);
    }
    // crown thrown outwards at a low angle
    const m = cnt(4 + s * 2.2);
    for (let i = 0; i < m; i++) {
      dirCone(28, 58);
      const sp = (2.2 + 3.6 * rnd()) * q;
      parts.spawn(P_MIST, x + D[0] * s * 0.3, y + 0.1, z + D[2] * s * 0.3, D[0] * sp, D[1] * sp, D[2] * sp, rnd() * 0.04, 0.45 + rnd() * 0.45, s * 0.07, s * (0.16 + rnd() * 0.14), 0.8, -9.5, 0.84, 0.9, 0.95, 0.34, 0, 0, 1.3, 0, rnd() * TAU, 0);
    }
    // fine mist left hanging over the spot
    const k = cnt(1.5 + s * 0.9);
    for (let i = 0; i < k; i++) {
      const a = rnd() * TAU, sp = (0.8 + 1.6 * rnd()) * q;
      parts.spawn(P_MIST, x, y + s * 0.25, z, Math.cos(a) * sp, 0.8 + rnd() * 1.2, Math.sin(a) * sp, 0.05 + rnd() * 0.1, 1.3 + rnd() * 1.2, s * 0.3, s * (0.9 + rnd() * 0.6), 2.2, 0.25, 0.82, 0.88, 0.93, 0.13, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    }
    decals.spawn(D_FOAM, false, x, z, s * 0.35, s * 2.1, 0, 2.2 + rnd() * 0.5, rnd() * TAU, 0.9, 0.94, 0.97, lib ? 0.36 : 0.6, waterY + 0.02, 1, 0);
    decals.spawn(D_FOAM, false, x, z, s * 0.25, s * 1.15, 0.08, 3.0 + rnd() * 0.8, rnd() * TAU, 0.9, 0.94, 0.97, 0.55, waterY + 0.02, 0, 0);
  }

  // ----------------------------------------------------------------------------------------
  // explosions
  // ----------------------------------------------------------------------------------------
  function sparks(x, y, z, n, speed, minY, size, kind, lifeK) {
    for (let i = 0; i < n; i++) {
      dirHemi(minY);
      const q = rnd(), sp = speed * (0.25 + 0.75 * q * q + 0.15 * rnd());
      streaks.spawn(kind, x + D[0] * size * 0.25, y + D[1] * size * 0.25, z + D[2] * size * 0.25, D[0] * sp, D[1] * sp + 1.5, D[2] * sp, rnd() * 0.05,
        (0.45 + 1.0 * rnd()) * lifeK, 0.7 + rnd() * 0.7, -12.5, (0.03 + 0.03 * rnd()) * (0.8 + size * 0.12), 0.04 + 0.035 * rnd(), 1, 0.92, 0.8, 1.0, 1.1 + 0.35 * rnd(), 0);
    }
  }

  // a delayed secondary burst (used by the big explosion)
  function pop(x, y, z, r, delay) {
    glow(x, y, z, r * 3.4, 1, 0.8, 0.5, 9, 0.12, 2.6, delay, 24);
    const n = cnt(3);
    for (let i = 0; i < n; i++) {
      dirHemi(0);
      const sp = 3.5 * r * (0.4 + 0.6 * rnd());
      parts.spawn(P_FIRE, x + D[0] * r * 0.2, y + D[1] * r * 0.2, z + D[2] * r * 0.2, D[0] * sp, D[1] * sp + r, D[2] * sp, delay + rnd() * 0.04, 2.2 + rnd() * 1.4, r * 0.3, r * (0.9 + 0.4 * rnd()), 3.2, 3.2 * (0.8 + rnd()), 0.055, 0.05, 0.045, 0.75, 1.45, 2.2, 0, 1, rnd() * TAU, (rnd() - 0.5));
    }
    const m = cnt(8);
    for (let i = 0; i < m; i++) {
      dirHemi(0.1); const sp = 6 + 12 * rnd();
      streaks.spawn(S_SPARK, x, y, z, D[0] * sp, D[1] * sp, D[2] * sp, delay, 0.5 + rnd() * 0.7, 0.9, -12.5, 0.04, 0.05, 1, 0.9, 0.8, 1, 1.2, 0);
    }
    flash(x, y + r, z, 1, 0.62, 0.3, 4, 8 + r * 7, 0.02, 0.2, 60 * r * r, delay);
  }

  // burn mark of a hit, with a crater where a heavy one lands in open ground. Craters last the whole battle, the lighter burn of a hit without one
  // fades within a minute, or a tank battle would leave the ground black. A place that is
  // already burnt does not take a new one unless the new one is clearly larger
  const MK = tier.decalLong, mk = new Float32Array(MK * 3), mkT = new Float64Array(MK), mkn = new Int32Array(1);
  function mark(x, z, R, size, crater) {
    const sr = R * 1.6 * (0.9 + 0.25 * rnd());
    let n = 0;
    for (let i = 0; i < MK; i++) { const o = i * 3, r = mk[o + 2]; if (r < sr * 0.72 || mkT[i] < st[TIME]) continue; const dx = mk[o] - x, dz = mk[o + 1] - z, q = r * 0.45; if (dx * dx + dz * dz < q * q && ++n > 1) return; }
    const o = (mkn[0]++ % MK) * 3; mk[o] = x; mk[o + 1] = z; mk[o + 2] = sr; const life = crater ? 1e6 : 34 + 9 * size; mkT[o / 3] = st[TIME] + life;
    decals.spawn(D_SCORCH, 1, x, z, sr * 1.5, sr * 1.5, 0.04, life, rnd() * TAU, dustCol.r, dustCol.g, dustCol.b, crater ? 0.8 : 0.6, DRAPE, 2 + size * 0.7, crater ? +crater + 0.25 * rnd() : 0);
  }
  /** A strip of marks in the ground from (ax, az) to (bx, bz); hw: half its width, tread: 0 tracks, 1 car, 2 lorry, 3 one wheel, a: how clear, secs: how long it stays, dark: rubber on asphalt */
  function scar(ax, az, bx, bz, hw, tread, a, secs, dark) {
    if (disposed || !ok(ax, 0, az) || !ok(bx, 0, bz) || groundAt(bx, bz) <= waterY + 0.05) return; const lx = bx - ax, lz = bz - az, l = Math.sqrt(lx * lx + lz * lz), h = l * 0.5 + (dark ? 0 : 0.5), k = dark ? 0.04 : 0.75;
    decals.spawn(D_TRACK, 2, ax + lx * 0.5, az + lz * 0.5, h, h, 0.1, secs, Math.atan2(-lx, lz), dark ? k : dirtCol.r * k, dark ? k : dirtCol.g * k, dark ? k : dirtCol.b * k, a, DRAPE, hw / h, tread);
  }
  /** One cloud of the trail behind a vehicle, at its rear wheels; vx, vz: where it is thrown, k: how thick (1: open ground, full speed), wet: spray instead of dust */
  function plume(x, y, z, vx, vz, size, k, wet) {
    if (disposed || !ok(x, y, z) || st[LOAD] < 1 && rnd() > st[LOAD] || !seen(x, y, z, 6 + size * 2, FINE)) return; const g = groundAt(x, z); if (g < waterY - 0.05) return;
    if (lib) lib.plume(x, Math.max(y, g), z, vx, vz, size, k, wet); else dust(x, y, z, size * 1.1);
  }

  // Things that go on after the call: the stages of a building's fall and wrecks that keep smoking
  const JOBS = 96, jb = new Float32Array(JOBS * 7);     // seconds left, what, x, y, z, size, spare
  function later(t, what, x, y, z, s, q) { for (let i = 0; i < JOBS; i++) { const o = i * 7; if (jb[o + 1]) continue; jb[o] = t; jb[o + 1] = what; jb[o + 2] = x; jb[o + 3] = y; jb[o + 4] = z; jb[o + 5] = s; jb[o + 6] = q; return; } }
  const SM = 20, sm = new Float32Array(SM * 7);         // x, y, z, size, seconds left, seconds in all, next puff
  function smoulder(x, y, z, size, secs) { let b = 0; for (let i = 0; i < SM; i++) if (sm[i * 7 + 4] < sm[b * 7 + 4]) b = i; const o = b * 7; sm[o] = x; sm[o + 1] = y; sm[o + 2] = z; sm[o + 3] = size; sm[o + 4] = sm[o + 5] = secs; sm[o + 6] = 0; }
  function runLater(dt) {
    for (let o = 0; o < JOBS * 7; o += 7) if (jb[o + 1] && (jb[o] -= dt) <= 0) { const w = jb[o + 1]; jb[o + 1] = 0; if (w === 8) runaway(jb[o + 2], jb[o + 3], jb[o + 4]); else if (lib) lib.stage(w, jb[o + 2], jb[o + 3], jb[o + 4], jb[o + 5], jb[o + 6]); }
    for (let o = 0; o < SM * 7; o += 7) {
      if (sm[o + 4] <= 0) continue; sm[o + 4] -= dt; if ((sm[o + 6] -= dt) > 0) continue; sm[o + 6] = 0.4 + 0.3 * rnd();
      const k = sm[o + 4] / sm[o + 5], s = sm[o + 3]; if (k > 0.97) continue;
      smokePuff(sm[o] + (rnd() - 0.5) * s * 1.2, sm[o + 1], sm[o + 2] + (rnd() - 0.5) * s * 1.2, s * (0.5 + 0.5 * k), 0.62 + 0.2 * k, 2.4, 2);
    }
  }

  // A store of rockets or shells goes on burning after the first blast: bursts of all sizes for some ten seconds, and now and
  // then a rocket that flies off by itself, turning over in a white spiral. Picture only: it hits nothing.
  // r: half the side of the place, k: 1 a launching site, 0.5 a loaded vehicle
  const POPS = [0.9, 1.7, 3.1, 4.4, 6.8, 9.5], RUN = 5, rn = new Float32Array(RUN * 9), rt = [null, null, null, null, null];
  function cookoff(x, y, z, r, k = 1) {
    if (disposed || !lib || !ok(x, y, z) || !seen(x, y, z, 30, WIDE)) return;
    const n = Math.round(POPS.length * k), R = Math.max(1, r * 0.55);
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = R * Math.sqrt(rnd()); later(POPS[i] + 0.4 * rnd(), 7, x + Math.cos(a) * q, y + 0.8, z + Math.sin(a) * q, 1.4 + rnd() * (i < 3 ? 1.4 : 0.9), 0); }
    for (let i = 0; i < Math.round(3 * k + 0.4); i++) later(1.2 + 1.9 * i + 0.5 * rnd(), 8, x + (rnd() - 0.5) * R, y + 1.4, z + (rnd() - 0.5) * R, 0, 0);
  }
  function runaway(x, y, z) {
    for (let i = 0; i < RUN; i++) {
      if (rt[i]) continue; const o = i * 9, a = rnd() * TAU, el = 0.7 + 0.4 * rnd(), v = 13 + 5 * rnd(); rt[i] = trail('missile');
      rn[o] = x; rn[o + 1] = y; rn[o + 2] = z; rn[o + 3] = Math.cos(a) * Math.cos(el) * v; rn[o + 4] = Math.sin(el) * v; rn[o + 5] = Math.sin(a) * Math.cos(el) * v; rn[o + 6] = 0; rn[o + 7] = 1.1 + 0.6 * rnd(); rn[o + 8] = rnd() < 0.5 ? 14 : -14; return;
    }
  }
  function stepRunaways(dt) {
    for (let i = 0; i < RUN; i++) {
      const T = rt[i]; if (!T) continue; const o = i * 9, t = rn[o + 6] += dt, q = Math.min(1, t * 1.4) * 0.95, a = t * rn[o + 8], l = Math.hypot(rn[o + 3], rn[o + 5]) || 1, sx = -rn[o + 5] / l, sz = rn[o + 3] / l;
      rn[o] += rn[o + 3] * dt; rn[o + 1] += rn[o + 4] * dt; rn[o + 2] += rn[o + 5] * dt; rn[o + 4] -= 9 * dt;
      const X = rn[o] + sx * Math.cos(a) * q, Y = rn[o + 1] + Math.sin(a) * q, Z = rn[o + 2] + sz * Math.cos(a) * q;
      T.add(X, Y, Z); glint(X, Y, Z, 1.1);
      if (t > rn[o + 7] || Y < groundAt(X, Z) + 0.2) { T.end(); rt[i] = null; explosion(X, Y, Z, 1.1, 'air'); }
    }
  }

  // A salvo landing in a single tick is started over the next few frames (EX_FRAME blasts per frame):
  // forty simultaneous explosions become a ripple a tenth of a second long instead of one long frame.
  const CRATER = [1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0];      // by look: what leaves a hole in open ground
  const MATTER = { earth: 1, concrete: 2, metal: 3 }, last = new Float64Array(4);      // what was hit; the latest blast (see debrisBurst)
  const EX_FRAME = 6, EX_MAX = 64, exq = new Float32Array(EX_MAX * 7), exs = new Int32Array(3);   // exs: head, queued, started this frame
  function explosion(x, y, z, size, kind, target, look, dx, dz) {
    if (disposed || !ok(x, y, z)) return;
    size = +size > 0 ? Math.min(+size, 24) : 1;
    const code = (kind === 'air' ? 1 : (typeof kind === 'string' && kind.indexOf('big') >= 0) ? 2 : 0) + 4 * (MATTER[target] || 0) + 16 * (LOOK[look] || 0);
    const dl = Math.hypot(dx || 0, dz || 0); if (dl > 1e-3 && dl < 1e5) { dx /= dl; dz /= dl; } else dx = dz = 0;      // the way it flew
    last[0] = x; last[1] = z; last[2] = size; last[3] = st[TIME];
    if (!seen(x, y + size, z, 14 + size * 3, WIDE)) {
      // out of sight: only the mark it leaves on the ground
      addShake(x, y, z, 0.1 * Math.pow(size, 1.15));
      if (size >= 1.4 && (code & 3) !== 1 && y - groundAt(x, z) < 1.3 + size * 0.3 && groundAt(x, z) > waterY) mark(x, z, 1.0 * Math.pow(size, 0.88), size, size >= 2.2 && (code & 12) < 8 && CRATER[code >> 4] ? 0.75 + 0.05 * size : 0);
      return;
    }
    if (size >= 0.8) {
      if (exs[2] >= EX_FRAME && exs[1] < EX_MAX) {
        const o = ((exs[0] + exs[1]++) % EX_MAX) * 7;
        exq[o + 5] = dx; exq[o + 6] = dz; exq[o] = x; exq[o + 1] = y; exq[o + 2] = z; exq[o + 3] = size; exq[o + 4] = code;
        return;
      }
      exs[2]++;
    }
    explode(x, y, z, size, code, dx, dz);
  }
  function explode(x, y, z, size, code, dx, dz) {
    if (size >= 5 && (code & 3) !== 1) world.fell?.(x, z, 1.3 * Math.pow(size, 0.88));      // the trees round a large bomb fall away from it
    if (lib) { lib.explode(x, y, z, size, code & 3, (code >> 2) & 3, code >> 4, dx, dz); return; }
    code &= 3;
    const air = code === 1;
    const big = !air && (code === 2 || size >= 11);
    const g = groundAt(x, z), wet = g < waterY, surf = wet ? waterY : g;
    if (!air && y < surf + 0.05) y = surf + 0.05;
    const onGround = !air && y - surf < 1.3 + size * 0.3;
    if (size < 0.8) { smallHit(x, y, z, size, onGround, surf, wet); return; }
    const R = 0.98 * Math.pow(size, 0.9), tau = 0.62 + 0.2 * Math.pow(size, 0.62);
    const LIFE = tier.life, p08 = Math.pow(size, 0.8), sq = Math.sqrt(size);
    const cy = y + (onGround ? R * 0.32 : 0);

    // --- flash, heat glow, light -------------------------------------------------------
    const Rf = R / (1 + R * 0.07);                 // the flash does not scale all the way up with the blast
    // a salvo landing within a few frames: every further flash is dimmer, the sum must not bleach the screen
    const fk = 1 / (1 + 0.3 * Math.max(0, st[FLASH_E] - 2)); st[FLASH_E] += 1;
    glow(x, cy, z, Rf * 5.5, 1, 0.76, 0.44, (3 + size * 0.1) * fk, Math.min(0.18, 0.1 + 0.008 * size), 2.4, 0, 30);
    glow(x, cy, z, Rf * 3.2, 1, 0.9, 0.7, (22 + size * 0.5) * fk, Math.min(0.11, 0.05 + 0.005 * size), 2.5, 0, 50);
    if (size >= 1.5) flare(x, cy, z, Rf * (4.6 + size * 0.1), 1, 0.82, 0.6, (1.3 + size * 0.1) * fk, 0.09 + 0.004 * size, 0);
    glow(x, cy + R * 0.3, z, R * 2.3, 1, 0.42, 0.11, 0.4, 1.0 * tau, 1.6, 0.03);
    flash(x, cy + R * 0.55 + 0.4, z, 1, 0.62, 0.3, 3.2 * sq + 1, 8 + R * 9, 0.02, 0.18 * tau + 0.04, 30 * R * R, 0);
    flash(x, cy + R * 0.8, z, 1, 0.45, 0.15, 1.1 * sq, 5 + R * 6, 0.08, 0.8 * tau, 6 * R * R, 0.05);
    addShake(x, y, z, 0.1 * Math.pow(size, 1.15) * (air ? 0.5 : 1));

    // --- fireball that cools into the smoke cloud -----------------------------------------
    const nf = cnt(5 + 4.2 * p08), kf = 5.2 / tau, eg = 1 / (1 + 0.035 * size);     // big fireballs: richer, less blinding
    for (let i = 0; i < nf; i++) {
      dirHemi(onGround ? -0.08 : -1);
      const sp = (0.3 + 0.7 * rnd()) * 1.55 * R * kf, o = R * 0.3 * rnd();
      const rise = (0.7 + 0.9 * rnd()) * R / tau * (air ? 0.45 : 1), tint = 0.8 + 0.5 * rnd();
      parts.spawn(P_FIRE, x + D[0] * o, cy + D[1] * o, z + D[2] * o, D[0] * sp, D[1] * sp * 0.85 + (air ? 0 : R * 0.5 / tau), D[2] * sp, rnd() * 0.03 * tau,
        (2.3 + 1.8 * rnd()) * tau * LIFE, R * (0.3 + 0.14 * rnd()), R * (0.85 + 0.5 * rnd()), kf, rise * kf,
        0.06 * tint, 0.054 * tint, 0.05 * tint, 0.74 + 0.2 * rnd(), 0.9 + 0.26 * rnd(), (1.15 + 0.85 * rnd()) / tau, 0, eg, rnd() * TAU, (rnd() - 0.5) * 1.3);
    }
    // white-hot heart
    const nh = cnt(1.5 + size * 0.7);
    for (let i = 0; i < nh; i++) {
      dirHemi(onGround ? 0 : -1); const sp = rnd() * 2.2 * R / tau;
      parts.spawn(P_FIRE, x + D[0] * R * 0.15, cy + D[1] * R * 0.15, z + D[2] * R * 0.15, D[0] * sp, D[1] * sp + R * 0.4 / tau, D[2] * sp, 0, (0.55 + 0.3 * rnd()) * tau, R * 0.4, R * (0.8 + 0.3 * rnd()), 3 / tau, R * 1.5 / tau,
        0.06, 0.05, 0.045, 0, 1.6, 2.6 / tau + 1.2, 0, eg, rnd() * TAU, (rnd() - 0.5) * 2);
    }

    // --- smoke that keeps rising after the fire is gone ---------------------------------------
    const ns = cnt(4 + 3.6 * p08);
    for (let i = 0; i < ns; i++) {
      const a = rnd() * TAU, rr = R * 0.7 * Math.sqrt(rnd()), k = 1.0, q = rnd(), tint = 0.6 + 1.5 * q * q;
      parts.spawn(P_SMOKE, x + Math.cos(a) * rr, cy + R * (0.1 + 0.7 * rnd()), z + Math.sin(a) * rr, (rnd() - 0.5) * R, R * (0.5 + 0.9 * rnd()) / tau, (rnd() - 0.5) * R,
        (0.12 + 1.15 * rnd()) * tau, (3.4 + 3.2 * rnd()) * (0.7 + 0.3 * sq) * LIFE, R * 0.36, R * (0.85 + 0.65 * rnd()), k, (air ? 0.25 : 0.6 + 1.3 * rnd()) * k,
        0.082 * tint, 0.076 * tint, 0.07 * tint, 0.5 + 0.25 * rnd(), 0.5, 2.6 / tau, 0, 0.8, rnd() * TAU, (rnd() - 0.5) * 0.7);
    }

    // --- sparks -----------------------------------------------------------------------------
    sparks(x, cy, z, Math.min(150, cnt(9 + 12 * Math.pow(size, 0.9))), (15 + 5 * rnd()) * Math.pow(size, 0.36), onGround ? 0.05 : -1, size, S_SPARK, 0.85 + 0.12 * sq);

    if (onGround) {
      if (wet) splash(x, surf, z, R * 1.6);
      else {
        // --- dust skirt racing outwards along the ground ---------------------------------
        const nd = cnt(7 + 4.2 * p08);
        for (let i = 0; i < nd; i++) {
          const a = (i + rnd()) / nd * TAU, sp = (2.2 + 2.4 * rnd()) * 1.7 * R / tau, k = 2.7 / tau;
          parts.spawn(P_DUST, x + Math.cos(a) * R * 0.4, surf + R * 0.2, z + Math.sin(a) * R * 0.4, Math.cos(a) * sp, 0.25 + rnd() * 0.9, Math.sin(a) * sp, 0.02,
            (1.5 + 1.4 * rnd()) * tau * LIFE, R * 0.26, R * (0.8 + 0.6 * rnd()), k, 0.12 * k, dustCol.r, dustCol.g, dustCol.b, 0.3 + 0.16 * rnd(), 0, 0, 0.45, 0, rnd() * TAU, (rnd() - 0.5) * 0.8);
        }
        // --- dirt fountain: fingers of soil thrown up, falling back under gravity ----------------
        const nj = cnt(3 + 2.2 * Math.pow(size, 0.7));
        for (let j = 0; j < nj; j++) {
          dirCone(50, 86);
          const cx = D[0], cyy = D[1], cz = D[2], v0 = (6.5 + 6 * rnd()) * sq, fl_ = 0.6 + 0.5 * rnd();
          for (let k = 0; k < 6; k++) {
            const sp = v0 * (0.28 + 0.145 * k + 0.07 * rnd()), sh = 1.2 + 0.9 * rnd();
            parts.spawn(P_DUST, x + cx * R * 0.25, surf + 0.1, z + cz * R * 0.25, cx * sp, cyy * sp, cz * sp, 0.01 * k, Math.min(2.6, (1.25 * cyy * sp / 12 + 0.3) * fl_ + 0.35), R * (0.1 - 0.006 * k), R * (0.24 - 0.018 * k), 0.8, -10.5,
              dirtCol.r * sh, dirtCol.g * sh, dirtCol.b * sh, 0.62, 0, 0, 1.7, 0, rnd() * TAU, (rnd() - 0.5) * 2);
          }
        }
        // small stones on long ballistic arcs
        const nc = cnt(9 + 9 * p08);
        for (let i = 0; i < nc; i++) {
          dirCone(28, 82);
          const sp = (4 + 10 * rnd()) * Math.pow(size, 0.42), cs = (0.035 + 0.05 * rnd()) * Math.pow(size, 0.25);
          parts.spawn(P_CLOD, x + D[0] * R * 0.3, surf + 0.1, z + D[2] * R * 0.3, D[0] * sp, D[1] * sp, D[2] * sp, rnd() * 0.03, Math.min(3.2, 2 * D[1] * sp / 14 + 0.2), cs, cs * 1.15, 0.3, -14,
            dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1.2, 0, rnd() * TAU, 0);
        }
        // --- marks on the ground ----------------------------------------------------------
        mark(x, z, R, size, size >= 2.2 && size < 8);
      }
      if (wet) decals.spawn(D_SHOCK, false, x, z, R * 1.2, R * (5.4 + size * 0.12), 0, 0.3 * tau + 0.1, rnd() * TAU, 0.8, 0.86, 0.9, 0.22, waterY + 0.03, 0, 0);
      else decals.spawn(D_SHOCK, false, x, z, R * 1.2, R * (5.4 + size * 0.12), 0, 0.3 * tau + 0.1, rnd() * TAU, dustCol.r * 1.2, dustCol.g * 1.2, dustCol.b * 1.2, 0.3, DRAPE, 0, 0);
      decals.spawn(D_GLOW, false, x, z, R * 5, R * 5, 0, 0.5 * tau, 0, 1, 0.56, 0.24, 0.38, wet ? waterY + 0.03 : DRAPE, 2.2, 0);
    } else {
      // pressure wave visible as a faint expanding shell
      halo(x, cy, z, R * 1.1, R * 5.5, 1, 0.9, 0.76, 0.16, 0.24 * tau, 0.045, 0.01);
    }

    // --- burning chunks trailing smoke -----------------------------------------------------
    if (size >= 1.7) {
      const n = Math.min(9, cnt(1.2 + size * 0.65));
      for (let i = 0; i < n; i++) chunk(x, cy + 0.2, z, 5 + 2 * sq, 9 + 5 * sq, onGround ? 0.3 : -0.4, 0.1, 0.16 + 0.03 * size, 0.05, 0.045, 0.04, 2.6 + rnd() * 2, 1.15, (size >= 6 ? trailKindIdx.debris2 : trailKindIdx.debris) + 1);
    }

    if (big) bigColumn(x, y, z, size, R, tau, surf, wet);
  }

  function bigColumn(x, y, z, size, R, tau, surf, wet) {
    const LIFE = tier.life;
    addShake(x, y, z, 0.6);
    const Rf = R / (1 + R * 0.07);
    glow(x, y + R * 0.6, z, Rf * 7, 1, 0.86, 0.62, 16, 0.2, 2.5, 0, 40);
    flare(x, y + R * 0.5, z, Rf * 11, 1, 0.85, 0.65, 4, 0.22, 0);
    flash(x, y + R * 1.2, z, 1, 0.66, 0.34, 9, 30 + R * 12, 0.03, 0.4, 34 * R * R, 0);
    // rising stem
    const nst = cnt(9);
    for (let i = 0; i < nst; i++) {
      const f = (i + rnd()) / nst, k = 1.5 / tau, a = rnd() * TAU, rr = R * 0.25 * rnd();
      parts.spawn(P_FIRE, x + Math.cos(a) * rr, y + R * (0.3 + f * 1.4), z + Math.sin(a) * rr, (rnd() - 0.5) * R * 0.4, R * (2.6 + 1.6 * rnd()) / tau, (rnd() - 0.5) * R * 0.4, (0.05 + 0.55 * f) * tau,
        (3.2 + 2 * rnd()) * tau * LIFE, R * 0.3, R * (0.62 + 0.25 * rnd()), k, R * 0.75 / tau * k, 0.05, 0.045, 0.042, 0.82, 1.1 + 0.15 * rnd(), 1.3 / tau, 0, 0.6, rnd() * TAU, (rnd() - 0.5));
    }
    // rolling cap
    const ncap = cnt(13);
    for (let i = 0; i < ncap; i++) {
      const a = (i + rnd()) / ncap * TAU, k = 1.25 / tau, out = R * (0.5 + 0.9 * rnd()) / tau;
      parts.spawn(P_FIRE, x + Math.cos(a) * R * 0.3, y + R * (0.7 + 0.6 * rnd()), z + Math.sin(a) * R * 0.3, Math.cos(a) * out, R * (2.3 + 1.0 * rnd()) / tau, Math.sin(a) * out, 0.04 * tau + rnd() * 0.1,
        (4 + 2.2 * rnd()) * tau * LIFE, R * 0.42, R * (1.0 + 0.45 * rnd()), k, R * 0.55 / tau * k, 0.05, 0.045, 0.042, 0.85, 1.12 + 0.2 * rnd(), 1.1 / tau, 0, 0.6, rnd() * TAU, (rnd() - 0.5) * 0.9);
    }
    // base surge
    if (!wet) {
      const nb = cnt(24);
      for (let i = 0; i < nb; i++) {
        const a = (i + rnd()) / nb * TAU, sp = (5.5 + 3 * rnd()) * R / tau, k = 2.1 / tau;
        parts.spawn(P_DUST, x + Math.cos(a) * R * 0.6, surf + R * 0.16, z + Math.sin(a) * R * 0.6, Math.cos(a) * sp, 0.4 + rnd(), Math.sin(a) * sp, 0.03, (2.6 + 2 * rnd()) * tau * LIFE, R * 0.3, R * (0.8 + 0.5 * rnd()), k, 0.15 * k,
          dustCol.r, dustCol.g, dustCol.b, 0.5, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.6);
      }
    }
    // secondary detonations cooking off around the crater
    const np = 3 + (cnt(3) | 0);
    for (let i = 0; i < np; i++) {
      const a = rnd() * TAU, rr = R * (0.5 + 1.3 * rnd()), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      pop(px, Math.max(groundAt(px, pz), waterY) + 0.6 + rnd() * R * 0.5, pz, R * (0.22 + 0.16 * rnd()), 0.18 + rnd() * 1.1);
    }
    // long column of smoke
    const nl = cnt(18);
    for (let i = 0; i < nl; i++) {
      const a = rnd() * TAU, rr = R * 0.6 * Math.sqrt(rnd()), k = 0.9, q = rnd(), tint = 0.6 + 1.4 * q * q;
      parts.spawn(P_SMOKE, x + Math.cos(a) * rr, y + R * (0.3 + 1.6 * rnd()), z + Math.sin(a) * rr, (rnd() - 0.5) * 2, 2 + rnd() * 3.5, (rnd() - 0.5) * 2, 0.4 + rnd() * 3.4, (7 + 4.5 * rnd()) * LIFE, R * 0.45, R * (0.95 + 0.6 * rnd()), k, (1.6 + 2.2 * rnd()) * k,
        0.07 * tint, 0.066 * tint, 0.062 * tint, 0.7, 0.45, 1.6, 0, 0.8, rnd() * TAU, (rnd() - 0.5) * 0.5);
    }
    sparks(x, y + R * 0.4, z, cnt(60), 34, 0.15, size, S_FRAG, 1.5);
    decals.spawn(D_SHOCK, false, x, z, R * 1.2, R * 9, 0.02, 0.9, rnd() * TAU, dustCol.r * 1.25, dustCol.g * 1.25, dustCol.b * 1.25, 0.55, wet ? waterY + 0.03 : DRAPE, 0, 0);
    const n = Math.min(8, cnt(6));
    for (let i = 0; i < n; i++) chunk(x, y + 1, z, 12, 24, 0.35, 0.2, 0.5, 0.06, 0.055, 0.05, 3.5 + rnd() * 2.5, 1.3, trailKindIdx.debris2 + 1);
  }

  function smallHit(x, y, z, size, onGround, surf, wet) {
    const s = size * 1.2;
    glow(x, y, z, 0.5 + s * 0.6, 1, 0.82, 0.55, 9, 0.07, 2.5, 0);
    sparks(x, y, z, cnt(3 + size * 5), 9, onGround ? 0.1 : -1, size, S_SPARK, 0.6);
    if (onGround && wet) { splash(x, surf, z, 0.5 + size); return; }
    const c = onGround ? dustCol : null;
    parts.spawn(onGround ? P_DUST : P_SMOKE, x, y + s * 0.25, z, (rnd() - 0.5), 0.6 + rnd() * 0.6, (rnd() - 0.5), 0, 0.6 + rnd() * 0.5, s * 0.3, s * (0.9 + 0.3 * rnd()), 2.2, 0.6,
      c ? c.r : 0.2, c ? c.g : 0.19, c ? c.b : 0.18, 0.4, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    flash(x, y + 0.3, z, 1, 0.7, 0.4, 1.2, 4 + s * 3, 0.01, 0.06, 10 * size, 0);
  }

  // ----------------------------------------------------------------------------------------
  // air-defence interception: the signature moment
  // ----------------------------------------------------------------------------------------
  /** The laser has burnt through: a drone or cruise missile breaks up and falls burning, a rocket bursts in a small ball of fire. (vx, vy, vz): its flight. */
  function burnt(x, y, z, vx, vy, vz, cls) {
    if (disposed || !ok(x, y, z) || !seen(x, y, z, 30, WIDE)) return;
    if (lib) lib.burnt(x, y, z, vx, vy, vz, cls); else intercept(x, y, z);
  }
  function intercept(x, y, z) {
    if (disposed || !ok(x, y, z)) return;
    if (!seen(x, y, z, 30, WIDE)) return;
    if (lib) { lib.intercept(x, y, z); return; }
    const LIFE = tier.life;
    // close to the ground (active protection knocking down a missile) the burst is a smaller cousin
    const alt = y - Math.max(groundAt(x, z), waterY), ka = Math.min(1, Math.max(0, (alt - 2.5) / 6.5));
    const S = 0.42 + 0.58 * ka, V = 0.6 + 0.4 * ka, N = 0.45 + 0.55 * ka;
    // blinding blue-white pop with a long star, a warm after-glow and a thin pressure shell.  Interceptions
    // happen between the ground and a camera that looks down from above, often a few dozen units from the
    // lens: the flash is sized by that distance so that it dazzles without blanking the whole view
    const cdx = x - st[CAM_X], cdy = y - st[CAM_Y], cdz = z - st[CAM_Z];
    const F = S * Math.min(1, Math.max(0.42, Math.sqrt(cdx * cdx + cdy * cdy + cdz * cdz) / 62));
    const fk = 1 / (1 + 0.3 * Math.max(0, st[FLASH_E] - 2)); st[FLASH_E] += 1;      // see explode(): salvos
    glow(x, y, z, 10 * F, 0.78, 0.87, 1.0, 3.2 * fk, 0.11, 2.4, 0, 30);
    glow(x, y, z, 5.5 * F, 1.0, 0.97, 0.92, 40 * fk, 0.07, 2.2, 0, 60);
    glow(x, y, z, 6 * S, 1.0, 0.58, 0.26, 1.5, 0.65, 1.8, 0.03);
    flare(x, y, z, 15 * F, 0.84, 0.91, 1.0, 4.5 * fk, 0.18, 0);
    halo(x, y, z, 2.5 * S, 17 * S, 0.8, 0.9, 1.0, 0.09, 0.3, 0.035, 0.02);
    // the real light is strong enough to sweep over the ground far below a burst high in the sky
    flash(x, y, z, 0.86, 0.92, 1.0, 5, 60 * S, 0.015, 0.14, 1800 * S * S * (0.3 + 0.7 * ka) * st[ADAPT], 0);
    flash(x, y, z, 1.0, 0.6, 0.3, 1.6, 34 * S, 0.05, 0.6, 380 * S * S * ka * st[ADAPT], 0.04);
    addShake(x, y, z, 0.16 * S);

    // fireball: burns out in a third of a second and leaves a knot of grey-brown smoke hanging in the sky
    const nf = cnt(10 * N);
    for (let i = 0; i < nf; i++) {
      dirSphere(); const sp = (8 + 13 * rnd()) * V, tint = 0.8 + 0.45 * rnd();
      parts.spawn(P_FIRE, x + D[0] * 0.3, y + D[1] * 0.3, z + D[2] * 0.3, D[0] * sp, D[1] * sp, D[2] * sp, rnd() * 0.03, (6 + 4 * rnd()) * LIFE * (0.6 + 0.4 * ka), 0.75 * S, (2.3 + 1.2 * rnd()) * S, 5, -0.05 * 5,
        0.4 * tint, 0.375 * tint, 0.35 * tint, 0.56, 1.25 + 0.3 * rnd(), 3.2 + 1.2 * rnd(), 0, 1.1, rnd() * TAU, (rnd() - 0.5) * 1.2);
    }
    // paler smoke that keeps unfolding after the flash
    const ns = cnt(7 * N);
    for (let i = 0; i < ns; i++) {
      dirSphere(); const sp = (2.5 + 6 * rnd()) * V, tint = 0.8 + 0.4 * rnd();
      parts.spawn(P_SMOKE, x + D[0] * 0.6 * S, y + D[1] * 0.6 * S, z + D[2] * 0.6 * S, D[0] * sp, D[1] * sp * 0.8, D[2] * sp, 0.04 + rnd() * 0.25, (7 + 4 * rnd()) * LIFE * (0.6 + 0.4 * ka), 0.6 * S, (2.4 + 1.5 * rnd()) * S, 1.7, -0.08 * 1.7,
        0.55 * tint, 0.54 * tint, 0.535 * tint, 0.36 + 0.14 * rnd(), 0.5, 4.5, 0, 0.7, rnd() * TAU, (rnd() - 0.5) * 0.8);
    }
    // the target cooking off: a couple of smaller pops around the first
    const np = ka > 0.5 ? 1 + (cnt(1.6) | 0) : (cnt(0.8) | 0);
    for (let i = 0; i < np; i++) {
      dirSphere(); const d = (1.0 + 2.0 * rnd()) * S, px = x + D[0] * d, py = y + D[1] * d, pz = z + D[2] * d, dl = 0.07 + rnd() * 0.2;
      glow(px, py, pz, 2.4 * S, 1, 0.86, 0.6, 10, 0.09, 2.2, dl, 20);
      parts.spawn(P_FIRE, px, py, pz, D[0] * 2, D[1] * 2, D[2] * 2, dl, (3 + 2 * rnd()) * LIFE, 0.4 * S, (1.2 + 0.6 * rnd()) * S, 4, 0, 0.4, 0.375, 0.35, 0.5, 1.3, 4.5, 0, 1, rnd() * TAU, (rnd() - 0.5));
      const m = cnt(8);
      for (let k = 0; k < m; k++) { dirSphere(); const sp = (8 + 18 * rnd()) * V; streaks.spawn(S_SPARK, px, py, pz, D[0] * sp, D[1] * sp, D[2] * sp, dl, 0.3 + 0.5 * rnd(), 1.4, -9, 0.04, 0.05, 1, 0.92, 0.8, 1, 1.2, 0); }
    }
    // streaking fragments: a fast shell and a slower, longer-burning core
    const nfr = cnt(64 * N);
    for (let i = 0; i < nfr; i++) {
      dirSphere(); const q = rnd(), sp = (12 + 50 * q * q) * V, slow = q < 0.5;
      streaks.spawn(S_FRAG, x + D[0] * 0.4 * S, y + D[1] * 0.4 * S, z + D[2] * 0.4 * S, D[0] * sp, D[1] * sp, D[2] * sp, 0, slow ? 1.1 + 1.6 * rnd() : 0.5 + 0.9 * rnd(), 0.9 + rnd() * 1.1, -8.5,
        (0.05 + 0.045 * rnd()) * (0.7 + 0.3 * ka), 0.05 + 0.05 * rnd(), 1, 0.93, 0.84, 1.2, 1.25 + 0.4 * rnd(), 0);
    }
    // glitter sinking through the smoke
    const nt = cnt(26 * N);
    for (let i = 0; i < nt; i++) {
      dirSphere(); const sp = (2 + 10 * rnd()) * V;
      parts.spawn(P_TWINKLE, x, y, z, D[0] * sp, D[1] * sp, D[2] * sp, rnd() * 0.1, 1.0 + 2.0 * rnd(), (0.13 + 0.1 * rnd()) * (0.7 + 0.3 * ka), 0.09, 1.6, -3.5 * 1.6, 1, 0.82, 0.56, 0, 0, 0, 0, 4.5, 0, 0);
    }
    // heavy burning pieces that fall all the way to the ground on smoking arcs
    const nh = Math.min(7, cnt(5 * N));
    for (let i = 0; i < nh; i++) chunk(x, y, z, 7 * V, 19 * V, -0.5, 0.1, 0.2, 0.06, 0.055, 0.05, 5 + rnd() * 2.5, 1.5, trailKindIdx.frag + 1);
  }

  // ----------------------------------------------------------------------------------------
  // weapons
  // ----------------------------------------------------------------------------------------
  function muzzle(x, y, z, yaw, scale, pitch, cal) {
    if (disposed || !ok(x, y, z)) return;
    scale = pos(scale, 8, 1); if (!seen(x, y, z, 6 + scale * 4, scale < 1.15 ? FINE : WIDE)) return;
    yaw = fin(yaw, 1e6, 0); pitch = fin(pitch, 1e6, 0);
    const cp = Math.cos(pitch), fx_ = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = Math.cos(yaw) * cp;
    const sx = Math.cos(yaw), sz = -Math.sin(yaw), ss = Math.sqrt(scale);
    if (lib) { lib.muzzle(x, y, z, fx_, fy, fz, scale, high(x, y, z), cal); return; }
    if (scale < 0.85) {
      glow(x + fx_ * 0.15, y + fy * 0.15, z + fz * 0.15, 0.32 + scale * 0.5, 1, 0.8, 0.5, 11, 0.055, 2, 0);
      streaks.spawn(S_TRACER, x, y, z, fx_ * 55, fy * 55, fz * 55, 0, 0.045, 0, 0, 0.07 + 0.05 * scale, 0.02, 1, 0.72, 0.36, 5, 0, 0.5 + scale);
      if (rnd() < 0.5 * st[LOAD]) parts.spawn(P_SMOKE, x + fx_ * 0.3, y + fy * 0.3, z + fz * 0.3, fx_ * 3.2, fy * 3.2 + 0.3, fz * 3.2, 0, 0.55 + rnd() * 0.4, 0.12, 0.5 * (0.6 + scale), 4, 1.2, 0.5, 0.5, 0.51, 0.11, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 2);
      flash(x, y + 0.2, z, 1, 0.72, 0.4, 1.1, 5, 0.008, 0.045, 14 * scale, 0);
      return;
    }
    // a hard white pop at the muzzle and a longer, warmer lobe thrown down the line of fire
    glow(x + fx_ * 0.35 * scale, y + fy * 0.35 * scale, z + fz * 0.35 * scale, 1.05 * scale, 1, 0.8, 0.5, 15, 0.06 + 0.006 * scale, 2.2, 0, 26);
    glow(x + fx_ * 0.9 * scale, y + fy * 0.9 * scale, z + fz * 0.9 * scale, 0.7 * scale, 1, 0.66, 0.3, 7, 0.075 + 0.006 * scale, 2.0, 0.005, 16);
    if (scale >= 2) flare(x + fx_ * 0.3, y + fy * 0.3, z + fz * 0.3, 1.5 * scale, 1, 0.84, 0.6, 2.4, 0.07, 0);
    // tongue of flame: a dense string of small puffs along the line of fire (they overlap into one jet, not
    // a row of balls), burnt out within a tenth of a second
    const nt = cnt(2.6 + scale * 2.4);
    for (let i = 0; i < nt; i++) {
      const f = (i + rnd()) / nt, sp = (5 + 15 * f) * ss, j = 0.07 + 0.09 * (1 - f), o = (0.08 + 0.42 * f) * scale;
      parts.spawn(P_FIRE, x + fx_ * o, y + fy * o, z + fz * o, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp, (fz + (rnd() - 0.5) * j) * sp, 0, 0.7 + rnd() * 0.7, (0.13 + 0.06 * (1 - f)) * scale, (0.26 + 0.2 * rnd()) * scale, 9, 0.4 * 9,
        0.46, 0.45, 0.44, 0.15 + 0.08 * rnd(), 1.6, 9 + 5 * rnd() + 5 * f, 0.8, 1, rnd() * TAU, (rnd() - 0.5) * 3);
    }
    if (scale >= 2) for (let s = -1; s <= 1; s += 2) {
      // muzzle-brake side jets
      const sp = 7.5 * ss;
      parts.spawn(P_FIRE, x + fx_ * 0.1, y, z + fz * 0.1, sx * s * sp, 0.4, sz * s * sp, 0, 0.6 + rnd() * 0.4, 0.07 * scale, 0.2 * scale, 9, 0.4 * 9, 0.46, 0.45, 0.44, 0.15, 1.35, 24, 0, 0.9, rnd() * TAU, (rnd() - 0.5) * 3);
    }
    // grey propellant smoke rolling out after the flash
    const nsm = cnt(1.6 + scale * 0.8);
    for (let i = 0; i < nsm; i++) {
      const sp = (3 + 9 * rnd()) * ss, j = 0.3, tint = 0.85 + 0.3 * rnd();
      parts.spawn(P_SMOKE, x + fx_ * 0.4, y + fy * 0.4, z + fz * 0.4, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp + 0.3, (fz + (rnd() - 0.5) * j) * sp, 0.03 + rnd() * 0.05, 1.0 + rnd() * 1.1, 0.16 * scale, (0.5 + 0.45 * rnd()) * scale, 3.4, 0.5 * 3.4,
        0.4 * tint, 0.4 * tint, 0.41 * tint, 0.2 + 0.1 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    }
    const nsp = cnt(2 + scale * 1.6);
    for (let i = 0; i < nsp; i++) {
      const sp = 14 + 26 * rnd(), j = 0.22;
      streaks.spawn(S_SPARK, x, y, z, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp, (fz + (rnd() - 0.5) * j) * sp, 0, 0.1 + rnd() * 0.2, 2.5, -6, 0.03 + 0.012 * scale, 0.035, 1, 0.9, 0.78, 1, 1.25, 0);
    }
    // blast wave kicking dust off the ground under the barrel
    const gh = groundAt(x, z);
    if (scale >= 1.5 && gh >= waterY && y - gh < 4.5) {
      const nd = cnt(3 + scale * 1.6), gx = x + fx_ * scale * 0.6, gz = z + fz * scale * 0.6;
      for (let i = 0; i < nd; i++) {
        const a = rnd() * TAU, sp = (1.4 + 2.4 * rnd()) * ss, k = 2.4;
        parts.spawn(P_DUST, gx + Math.cos(a) * 0.4, gh + 0.16 * scale, gz + Math.sin(a) * 0.4, Math.cos(a) * sp + fx_ * 3.2 * ss, 0.2 + rnd() * 0.5, Math.sin(a) * sp + fz * 3.2 * ss, 0.03 + rnd() * 0.04, 1.2 + rnd() * 1.2, 0.2 * scale, (0.5 + 0.4 * rnd()) * scale, k, 0.2 * k,
          dustCol.r, dustCol.g, dustCol.b, 0.2 + 0.12 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
      }
      decals.spawn(D_SHOCK, false, gx, gz, 0.4 * scale, 1.7 * scale, 0, 0.3, rnd() * TAU, dustCol.r * 1.2, dustCol.g * 1.2, dustCol.b * 1.2, 0.16, DRAPE, 0, 0.8);
      decals.spawn(D_GLOW, false, gx, gz, 2.2 * scale, 2.2 * scale, 0, 0.1, 0, 1, 0.6, 0.3, 0.5, DRAPE, 2, 0);
    }
    flash(x + fx_ * 0.5, y + 0.3, z + fz * 0.5, 1, 0.74, 0.44, 2.2 * ss, 6 + 4 * scale, 0.01, 0.06, 6 * scale * scale, 0);
    if (scale >= 2.4) addShake(x, y, z, 0.022 * scale);
  }

  /** a launcher on a man's shoulder or on a tripod: r = { x, y, z: its mouth, tail: { x, y, z } its rear end }, kind rpg | kornet | spike | matador */
  function backblast(r, yaw, kind) {
    if (disposed || !ok(r.x, r.y, r.z)) return; if (!lib || !r.tail) { muzzle(r.x, r.y, r.z, yaw, 1.2); return; } if (!seen(r.x, r.y, r.z, 12, WIDE)) return;
    yaw = fin(yaw, 1e6, 0); lib.backblast(r.x, r.y, r.z, r.tail.x, r.tail.y, r.tail.z, Math.sin(yaw), 0, Math.cos(yaw), kind, high(r.x, r.y, r.z));
  }
  function ignite(x, y, z) { if (!disposed && lib && ok(x, y, z) && seen(x, y, z, 5, WIDE)) lib.ignite(x, y, z, high(x, y, z)); }
  function mortar(x, y, z, yaw) { if (disposed || !ok(x, y, z)) return; if (!lib) { muzzle(x, y, z, yaw, 1.4, 1.3); return; } if (!seen(x, y, z, 12, WIDE)) return; yaw = fin(yaw, 1e6, 0); lib.mortar(x, y, z, Math.sin(yaw), Math.cos(yaw), high(x, y, z)); }
  /** what a machine gun or a sniper's rifle does to the ground under its muzzle; first: first round of a burst */
  function under(x, y, z, yaw, first, power = 1) { if (disposed || !lib || !ok(x, y, z) || !seen(x, y, z, 6, FINE)) return; yaw = fin(yaw, 1e6, 0); lib.under(x, y, z, Math.sin(yaw), Math.cos(yaw), first, power, high(x, y, z)); }

  // heavy vehicles (fx-tanks.js): active protection, a blow on the armour, burning ammunition, exhaust, flak. Without the library only the first one is drawn
  const tk4 = (x, y, z, r, f) => { if (!disposed && lib && ok(x, y, z) && seen(x, y, z, r, WIDE)) f(lib.tank); };
  const aps = (tx, ty, tz, x, y, z, vx, vz) => { if (!lib) { intercept(x, y, z); return; } tk4(x, y, z, 14, t => t.aps(tx, ty, tz, x, y, z, fin(vx, 1e3, 0), fin(vz, 1e3, 0))); };
  const jolt = (x, y, z, r, ux, uz, ap) => tk4(x, y, z, 8, t => t.jolt(x, y, z, r, ux, uz, ap));
  const roofJet = (x, y, z, k) => tk4(x, y, z, 12, t => { t.roofJet(x, y, z, k); flashKeep(x, y + 1, z, 1, 0.66, 0.3, 2.2 * k, 14, 0.2, 60 * k); });
  const exhaust = (x, y, z, dx, dz, dark, size) => { if (st[LOAD] > 0.6) tk4(x, y, z, 4, t => t.exhaust(x, y, z, dx, dz, dark, size)); };
  const flak = (x, y, z) => { if (st[LOAD] > 0.5) tk4(x, y, z, 4, t => t.flak(x, y, z)); };

  function tracer(ax, ay, az, bx, by, bz, colorHex, heavy) {
    if (disposed || !ok(ax, ay, az) || !ok(bx, by, bz)) return;
    const dx = bx - ax, dy = by - ay, dz = bz - az, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.05 || !seen(ax + dx * 0.5, ay + dy * 0.5, az + dz * 0.5, dist * 0.5 + 2, FINE + dist)) return;
    _c.setHex(colorHex === undefined || colorHex === null ? 0xffc070 : colorHex);
    // every round is drawn, slow enough for the eye to follow it from the shooter to the hit
    const kv = high(ax, ay, az), speed = heavy ? 120 : 105, len = Math.min((heavy ? 4.6 : 3.0) * (0.8 + 0.2 * kv), dist * 0.6), inv = speed / dist;
    // push the hue towards a saturated version of itself; the shader adds the white-hot core
    const m = Math.max(_c.r, _c.g, _c.b, 1e-3), r = Math.pow(_c.r / m, 1.6), g = Math.pow(_c.g / m, 1.6), b = Math.pow(_c.b / m, 1.6);
    streaks.spawn(S_TRACER, ax, ay, az, dx * inv, dy * inv, dz * inv, 0, (dist + len) / speed, 0, 0, (heavy ? 0.085 : 0.055) * kv, len / speed, r, g, b, heavy ? 9 : 7, 0, dist);
  }

  function impact(x, y, z, type, k = 2.3) {
    if (disposed || !ok(x, y, z)) return;
    if (!seen(x, y, z, 5, type === 'water' ? WIDE : FINE)) return;
    if (type === 'water') {
      sea.hit(x, z, k); if (k > 1) glow(x, waterY + 0.35, z, k, 0.8, 0.9, 1.0, 1.6, 0.12, 2, 0);
      return;
    }
    if (lib) { lib.impact(x, y, z, type, high(x, y, z)); return; }
    if (type === 'metal') {
      glow(x, y, z, 0.42, 1, 0.86, 0.6, 12, 0.06, 2, 0);
      const n = cnt(6);
      for (let i = 0; i < n; i++) {
        dirHemi(-0.2); const sp = 4 + 13 * rnd();
        streaks.spawn(S_SPARK, x, y, z, D[0] * sp, D[1] * sp + 1, D[2] * sp, 0, 0.18 + rnd() * 0.4, 1.2, -12, 0.026 + 0.012 * rnd(), 0.035, 1, 0.92, 0.82, 1, 1.25 + 0.3 * rnd(), 0);
      }
      if (rnd() < 0.5 * st[LOAD]) parts.spawn(P_SMOKE, x, y, z, (rnd() - 0.5), 0.5, (rnd() - 0.5), 0, 0.45 + rnd() * 0.3, 0.1, 0.36, 3, 1.5, 0.3, 0.3, 0.3, 0.25, 0, 0, 0, 0, rnd() * TAU, 0);
      flash(x, y, z, 1, 0.8, 0.5, 0.9, 3.5, 0.008, 0.045, 0, 0);
      return;
    }
    // dirt
    const gh = groundAt(x, z); if (y < gh + 0.05) y = gh + 0.05;
    const n = cnt(1.6);
    for (let i = 0; i < n; i++)
      parts.spawn(P_DUST, x + (rnd() - 0.5) * 0.2, y + 0.15, z + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 1.4, 0.8 + rnd() * 1.2, (rnd() - 0.5) * 1.4, 0, 0.5 + rnd() * 0.45, 0.1, 0.4 + rnd() * 0.25, 3, 0.3, dustCol.r, dustCol.g, dustCol.b, 0.42, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    const m = cnt(2.4);
    for (let i = 0; i < m; i++) {
      dirCone(45, 85); const sp = 2 + 3.5 * rnd();
      parts.spawn(P_CLOD, x, y, z, D[0] * sp, D[1] * sp, D[2] * sp, 0, 2 * D[1] * sp / 14 + 0.12, 0.03 + rnd() * 0.03, 0.05 + rnd() * 0.03, 0.3, -14, dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1, 0, rnd() * TAU, 0);
    }
  }

  // laser: persistent slots keyed by the emitter position, so a beam ramps up, shimmers coherently
  // and fades out for a moment after the last call
  const bm = {
    on: new Uint8Array(MAX_BEAMS), fresh: new Uint8Array(MAX_BEAMS), p: new Float32Array(MAX_BEAMS * 6), power: new Float32Array(MAX_BEAMS),
    seed: new Float32Array(MAX_BEAMS), ton: new Float32Array(MAX_BEAMS), col: new Float32Array(MAX_BEAMS * 3), acc: new Float32Array(MAX_BEAMS),
  };
  function laser(ax, ay, az, bx, by, bz, colorHex) {
    if (disposed || !ok(ax, ay, az) || !ok(bx, by, bz)) return;
    let slot = -1, free = -1;
    for (let i = 0; i < MAX_BEAMS; i++) {
      if (!bm.on[i]) { if (free < 0) free = i; continue; }
      const o = i * 6, dx = bm.p[o] - ax, dy = bm.p[o + 1] - ay, dz = bm.p[o + 2] - az;
      if (dx * dx + dy * dy + dz * dz < 2.5 && !bm.fresh[i]) { slot = i; break; }
    }
    if (slot < 0) { if (free < 0) return; slot = free; bm.on[slot] = 1; bm.power[slot] = 0; bm.ton[slot] = 0; bm.seed[slot] = rnd(); bm.acc[slot] = 0; }
    const o = slot * 6;
    bm.p[o] = ax; bm.p[o + 1] = ay; bm.p[o + 2] = az; bm.p[o + 3] = bx; bm.p[o + 4] = by; bm.p[o + 5] = bz;
    _c.setHex(colorHex === undefined || colorHex === null ? 0x5fd2ff : colorHex);
    bm.col[slot * 3] = _c.r; bm.col[slot * 3 + 1] = _c.g; bm.col[slot * 3 + 2] = _c.b;
    bm.fresh[slot] = 1;
  }
  function updateBeams(dt) {
    beams.begin();
    for (let i = 0; i < MAX_BEAMS; i++) {
      if (!bm.on[i]) continue;
      if (bm.fresh[i]) { bm.power[i] = Math.min(1, bm.power[i] + dt * 16 + 0.02); bm.ton[i] += dt; }
      else { bm.power[i] -= dt * 9; if (bm.power[i] <= 0) { bm.on[i] = 0; continue; } }
      bm.fresh[i] = 0;
      const o = i * 6, p = bm.p, pw = bm.power[i], r = bm.col[i * 3], g = bm.col[i * 3 + 1], b = bm.col[i * 3 + 2];
      const ax = p[o], ay = p[o + 1], az = p[o + 2], bx = p[o + 3], by = p[o + 4], bz = p[o + 5];
      beams.put(0, ax, ay, az, bx, by, bz, pw, bm.seed[i], r, g, b, lib ? 0.2 : 0.6, bm.ton[i]);
      beams.put(1, bx, by, bz, bx, by, bz, pw, bm.seed[i], r, g, b, lib ? 0.55 + 0.75 * Math.min(1, bm.ton[i] / 0.5) : 1.9, bm.ton[i]);
      beams.put(1, ax, ay, az, ax, ay, az, pw * 0.45, bm.seed[i] + 0.37, r, g, b, lib ? 0.4 : 0.8, 0);
      if (dt > 0) {
        // the target cooks: molten spatter, a wisp of smoke, light on everything nearby
        let acc = bm.acc[i] + dt * 55 * pw * dens();
        while (acc >= 1) {
          acc -= 1; dirSphere(); const sp = 3 + 9 * rnd();
          streaks.spawn(S_SPARK, bx, by, bz, D[0] * sp, D[1] * sp + 1.5, D[2] * sp, 0, 0.25 + rnd() * 0.5, 1.4, -11, 0.024 + 0.014 * rnd(), 0.04, 1, 0.9, 0.78, 1, 1.2 + 0.3 * rnd(), 0);
          if (rnd() < 0.16) parts.spawn(P_SMOKE, bx, by, bz, (rnd() - 0.5) * 1.5, 0.6 + rnd(), (rnd() - 0.5) * 1.5, 0, 0.8 + rnd() * 0.7, 0.15, 0.6 + rnd() * 0.4, 2, 1.6, 0.2, 0.2, 0.21, 0.32, 0.6, 5, 0, 0.6, rnd() * TAU, (rnd() - 0.5));
        }
        bm.acc[i] = acc;
      }
      const f = FREE_FLASH + i;
      fl.used[f] = 1; fl.tag[f] = 2; fl.x[f] = bx; fl.y[f] = by; fl.z[f] = bz; fl.r[f] = 0.55 + r * 0.45; fl.g[f] = 0.55 + g * 0.45; fl.b[f] = 0.55 + b * 0.45;
      fl.peak[f] = 2.0 * pw; fl.rad[f] = 14; fl.att[f] = 0.01; fl.dec[f] = 0.06; fl.age[f] = 0.01; fl.cd[f] = 36 * pw;
    }
    beams.flush();
  }

  // ----------------------------------------------------------------------------------------
  // ambient emitters driven by the caller
  // ----------------------------------------------------------------------------------------
  function smokePuff(x, y, z, size, darkness, life, rise) {
    if (disposed || !ok(x, y, z)) return;
    if (st[LOAD] < 1 && !(lib && darkness > 0.6) && rnd() > st[LOAD]) return;      // (the columns keep their own pace)
    size = pos(size, 30, 1); if (!seen(x, y + 9, z, 16 + size * 2, WIDE)) return;
    darkness = darkness === undefined ? 0.5 : Math.min(1, Math.max(0, +darkness || 0));
    life = pos(life, 30, 2) * (1.15 + 0.45 * rnd()); rise = rise === undefined ? 1 : fin(rise, 50, 0);
    if (lib) { lib.smokePuff(x, y, z, size, darkness, life, rise); return; }
    // size is the radius the puff visibly reaches (the billows eat about a third of the sprite)
    if (darkness > 0.6) { size = Math.min(1.6, size * 0.6); life *= 0.75; }      // narrow, soon gone: it shows the fire, not a wall
    const a = 0.62 - 0.57 * darkness, k = 1.1, tint = 0.85 + 0.3 * rnd(), R = size * 1.5;
    parts.spawn(P_SMOKE, x + (rnd() - 0.5) * size * 0.3, y + size * 0.1, z + (rnd() - 0.5) * size * 0.3, (rnd() - 0.5) * 0.5 * size, rise * 0.7, (rnd() - 0.5) * 0.5 * size, 0, life,
      R * 0.28, R * (0.85 + 0.4 * rnd()), k, rise * k, a * tint * (1 + darkness * 0.08), a * tint, a * tint * (1 - darkness * 0.06), 0.3 + 0.42 * darkness,
      darkness > 0.65 ? 0.36 : 0, 5, 0, 0.7, rnd() * TAU, (rnd() - 0.5) * 0.8);
  }

  function fire(x, y, z, size) {
    if (disposed || !ok(x, y, z)) return;
    size = pos(size, 12, 1); if (!seen(x, y + 9, z, 16 + size * 2, WIDE)) return;
    if (lib) { lib.fire(x, y, z, size); return; }
    const ss = Math.sqrt(size), n = cnt(2.6);
    for (let i = 0; i < n; i++) {
      // tongues of flame: born wide at the base, stretched upwards, torn off as they cool
      const big = rnd() < 0.35 ? 1.35 : 1;
      parts.spawn(P_FLAME, x + (rnd() - 0.5) * size * 0.6, y + (rnd() - 0.3) * size * 0.2, z + (rnd() - 0.5) * size * 0.6, (rnd() - 0.5) * 0.6, (1.5 + 1.6 * rnd()) * ss, (rnd() - 0.5) * 0.6, rnd() * 0.14,
        0.5 + 0.5 * rnd(), size * (0.3 + 0.12 * rnd()) * big, size * (0.42 + 0.22 * rnd()) * big, 1, 1.6, 0.05, 0.045, 0.04, 0, 1.04 + 0.2 * rnd(), 1.25 + rnd() * 0.9, 1.0, 0.8, rnd() * TAU, (rnd() - 0.5) * 2);
    }
    glow(x, y + size * 0.35, z, size * 1.5, 1, 0.5, 0.16, 1.5, 0.42, 1.2, 0);
    if (rnd() < 0.5) streaks.spawn(S_SPARK, x + (rnd() - 0.5) * size * 0.4, y + size * 0.3, z + (rnd() - 0.5) * size * 0.4, (rnd() - 0.5) * 2.5, 2 + 3.5 * rnd(), (rnd() - 0.5) * 2.5, rnd() * 0.1, 0.7 + rnd() * 1.1, 1.3, 1.6, 0.022 + 0.012 * rnd(), 0.035, 1, 0.9, 0.8, 1, 1.0 + 0.2 * rnd(), 0);
    flashKeep(x, y + size * 0.5, z, 1, 0.52, 0.18, (0.7 + 0.5 * rnd()) * ss, 5 + size * 4, 0.3, 12 * size * size);
  }

  function dust(x, y, z, size, colorHex) {
    if (disposed || !ok(x, y, z)) return;
    size = pos(size, 20, 1);
    if (st[LOAD] < 1 && rnd() > st[LOAD]) return;
    if (!seen(x, y, z, 6 + size * 2, size > 2.4 ? WIDE : FINE)) return;
    let r = dustCol.r, g = dustCol.g, b = dustCol.b;
    if (colorHex !== undefined && colorHex !== null) { _c.setHex(colorHex); r = _c.r; g = _c.g; b = _c.b; }
    const gh = groundAt(x, z); if (gh < waterY - 0.05) return; if (y < gh) y = gh;
    if (lib) { lib.dust(x, y, z, size, r, g, b); return; }
    // small sizes are the steady trickle behind moving vehicles (two soft overlapping puffs make a continuous
    // trail at one call every fifth of a second); big ones are a burst
    const burst = size > 2.4, n = burst ? cnt(2 + size) : 2, R = size * (burst ? 1 : 1.5);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, sp = (0.3 + 0.7 * rnd()) * (burst ? size * 0.9 : size * 0.7), k = 1.7, tint = 0.9 + 0.2 * rnd();
      parts.spawn(P_DUST, x + Math.cos(a) * size * 0.35, y + size * 0.25, z + Math.sin(a) * size * 0.35, Math.cos(a) * sp, 0.3 + rnd() * 0.6, Math.sin(a) * sp, burst ? 0 : i * 0.08, (1.6 + 1.3 * rnd()) * (0.8 + 0.15 * size),
        R * 0.3, R * (0.85 + 0.5 * rnd()), k, 0.24 * k, r * tint, g * tint, b * tint, burst ? 0.26 + 0.14 * rnd() : 0.15 + 0.08 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.8);
    }
  }

  // colour and amount tell what broke: pale and many is a building, dark a vehicle. A building goes down in stages after the
  // first blast (its size is that of the explosion just before, at the same place); a wreck keeps smoking.
  function debrisBurst(x, y, z, n, colorHex, power) {
    if (disposed || !ok(x, y, z)) return;
    n = Math.max(0, Math.min(60, n | 0)); power = pos(power, 40, 8);
    _c.setHex(colorHex === undefined || colorHex === null ? 0x4a4a44 : colorHex);
    const stone = _c.r + _c.g + _c.b > 0.35, gy = groundAt(x, z), low = y - gy < 4 && gy > waterY - 0.05;
    if (low && n >= 5) {
      const mine = st[TIME] - last[3] < 0.2 && Math.abs(last[0] - x) + Math.abs(last[1] - z) < 1, big = mine ? last[2] : 8;
      if (stone && n >= 18) {
        const F = Math.min(9, Math.max(3, (big - 5) * 1.25));          // about half the building's side
        smoulder(x, gy + 0.6, z, Math.min(3.4, 1.5 + F * 0.22), 75);
        if (seen(x, y, z, 30, WIDE)) {
          for (let i = 0; i < 4; i++) { const a = rnd() * TAU, o = F * (0.15 + 0.45 * rnd()); later(0.18 + 0.3 * i + 0.15 * rnd(), 1, x + Math.cos(a) * o, gy + 1.2 + 2.4 * rnd(), z + Math.sin(a) * o, F, i); }
          later(0.55, 2, x, gy, z, F, 0); later(1.25, 2, x, gy, z, F, 1); later(2.1, 3, x, gy, z, F, 0); later(2.75, 2, x, gy, z, F * 1.15, 2);
        }
      } else if (!stone) smoulder(x, gy + 0.5, z, 1.25, 48);
    }
    if (!seen(x, y, z, 25, WIDE)) return;
    const k = Math.min(1, 0.45 + 0.55 * dens()), m = Math.max(1, Math.round(n * k));
    let smoking = Math.min(5, 2 + (m >> 2));
    for (let i = 0; i < m; i++) shard(x, y, z, power, stone, smoking-- > 0);
  }
  // the heavy pieces of a vehicle: plates, a wheel, a hatch. Dark, thrown to all sides, they turn over, bounce and lie about for a while
  function scrap(x, y, z, n, power) {
    if (disposed || !ok(x, y, z) || !seen(x, y, z, 25, WIDE)) return;
    for (let i = Math.max(2, Math.round(n * Math.min(1, 0.5 + 0.5 * dens()))); i > 0; i--) {
      const a = (i + rnd()) / n * TAU, el = i % 4 === 0 ? 1.4 : 0.5 + 0.6 * rnd(), sp = power * (0.6 + 0.5 * rnd()), c = Math.cos(el) * sp, s = 0.45 + 0.55 * rnd(), k = 0.035 + 0.05 * rnd(), wheel = i % 5 === 1;
      debris.spawn(x, y, z, Math.cos(a) * c, Math.sin(el) * sp, Math.sin(a) * c, wheel ? 0.7 : s * 1.3, wheel ? 0.7 : s * 0.22, wheel ? 0.3 : s, k, k * 0.96, k * 0.9, 6 + 4 * rnd(), i % 3 ? 0 : 1, i % 3 ? -1 : ribbons.begin(trailKindIdx.debris, 14), 0.8 + rnd() * 0.8);
    }
  }
  // a burning flare: small, white-hot, with a short warm halo
  function decoy(x, y, z, k) {
    if (disposed || !ok(x, y, z) || !seen(x, y, z, 4, WIDE)) return;
    const d = 0.35 + 0.65 * (1 - st[ADAPT]); glow(x, y, z, 0.6, 1, 0.92, 0.78, 17 * k * d, 0.09, 1, 0, 44); glow(x, y, z, 1.05, 1, 0.55, 0.2, 1.6 * k * d, 0.09, 2, 0, 10);
  }
  // the bright point at the head of a guided missile, drawn anew every frame
  function glint(x, y, z, size) {
    if (disposed || !ok(x, y, z) || !seen(x, y, z, 4, WIDE)) return;
    glow(x, y, z, 0.7 * size, 1, 0.86, 0.62, 4.5, 0.07, 1.5, 0, 24);
  }
  /** The flame of a jet engine for this frame: from the nozzle at (x, y, z) backwards, away from the unit direction the aircraft flies in. k 1 is the full
   *  burner, a pale tongue with a row of bright knots in it; near 0 only the dull glow inside the nozzle is left. */
  function burner(x, y, z, dx, dy, dz, len, k) {
    if (disposed || !(k > 0.02) || !ok(x, y, z) || !seen(x, y, z, 6, WIDE)) return;
    const f = 0.86 + 0.28 * rnd(), dim = 0.62 + 0.6 * (1 - st[ADAPT]), q = k * f * dim;
    streaks.dot(x - dx * 0.05, y - dy * 0.05, z - dz * 0.05, 0.46, 1, 0.5, 0.16, (1.2 + 2.6 * k) * dim * f);
    if (k < 0.3) return;
    // in the dark the flame lights the ground it passes over
    if (st[ADAPT] > 0.45) { const h = y - groundAt(x, z); if (h < 12) flashKeep(x - dx * 1.6, y + 0.5 - Math.min(0, h - 1), z - dz * 1.6, 1, 0.52, 0.2, 0.9 * k, 13, 0.12, 150 * k * f * st[ADAPT] * (1 - h / 13)); }
    const l = len * 1.2 * (0.55 + 0.45 * k) * (0.94 + 0.12 * rnd());
    streaks.flame(x, y, z, dx, dy, dz, l, 2.4, 1, 0.55, 0.24, 2.3 * q);
    streaks.flame(x, y, z, dx, dy, dz, l * 0.62, 1.25, 1, 0.84, 0.72, 2.6 * q);
    for (let i = 0; i < 3; i++) { const s = l * (0.24 + 0.2 * i); streaks.dot(x - dx * s, y - dy * s, z - dz * s, 0.3 - 0.04 * i, 1, 0.8, 0.78, (3.4 - 0.7 * i) * q); }
  }
  // one piece: a slab of concrete or a bent plate of metal, in the colour set in _c
  function shard(x, y, z, power, stone, smoking) {
    dirHemi(0.2);
    const sp = power * (0.3 + 0.75 * rnd()), sh = 0.55 + 0.6 * rnd(), q = rnd(), s = stone ? 0.22 + 0.6 * q * q : 0.2 + 0.42 * q, hot = !stone && rnd() < 0.6 ? 0.9 + rnd() * 0.4 : 0;
    const tid = smoking ? ribbons.begin(trailKindIdx.debris, 14) : -1;
    debris.spawn(x + D[0] * 0.3, y + D[1] * 0.3, z + D[2] * 0.3, D[0] * sp, D[1] * sp, D[2] * sp, s * (0.7 + rnd() * 0.9), stone ? s * (0.45 + rnd() * 0.5) : s * 0.16, s * (0.7 + rnd() * 0.7), _c.r * sh, _c.g * sh, _c.b * sh, 3.8 + rnd() * 3.6, hot, tid, 0.9 + rnd() * 0.9);
  }
  function bits(x, y, z, n, stone, power) {
    if (stone) _c.setRGB(0.3, 0.27, 0.23); else _c.setRGB(0.05, 0.05, 0.045);
    for (let i = cnt(n); i > 0; i--) shard(x, y, z, power, stone, false);
  }

  // Welding on a building site: call it about ten times a second while the arc burns (a second or two, then a pause)
  function weld(x, y, z) {
    if (disposed || !ok(x, y, z) || !seen(x, y, z, 6, FINE)) return;
    const f = 0.5 + 0.5 * rnd();
    glow(x, y, z, 0.2, 0.9, 0.96, 1, 13 * f, 0.09, 1.2, 0, 24); glow(x, y, z, 1.1, 0.42, 0.62, 1, 0.7 * f, 0.13, 1.4, 0);
    for (let i = cnt(5 * f + 1); i > 0; i--) { dirSphere(); const sp = 1.5 + 3.5 * rnd(); streaks.spawn(S_SPARK, x, y, z, D[0] * sp, D[1] * sp * 0.7 + 0.8, D[2] * sp, rnd() * 0.08, 0.35 + 0.55 * rnd(), 0.6, -11, 0.018 + 0.01 * rnd(), 0.05, 1, 0.9, 0.72, 1, 1.15, 0); }
    if (rnd() < 0.12) smokePuff(x, y + 0.2, z, 0.5, 0.15, 1.2, 1.2);
    flashKeep(x, y, z, 0.6, 0.78, 1, 1.1 * f, 6, 0.08, 7 * f);
  }

  function ring(x, y, z, r, colorHex, life) {
    if (disposed || !ok(x, y, z)) return;
    r = pos(r, 500, 2); life = pos(life, 30, 0.8);
    _c.setHex(colorHex === undefined || colorHex === null ? 0x8ccbe8 : colorHex);
    const surf = Math.max(groundAt(x, z), waterY), flat = y - surf > 2.2 ? y : (surf <= waterY ? waterY + 0.03 : DRAPE);
    decals.spawn(D_PULSE, false, x, z, r * 0.1, r, 0, life, 0, _c.r, _c.g, _c.b, 3.0, flat, Math.min(0.42, 0.09 + r * 0.02), 0);
  }

  // effects on water (fx-sea.js); the ones the view calls are held back when they lie off the screen
  const sea = makeSeaFx({ plumes, parts, decals, rnd, cnt, glow, waterY, D, dirCone, load: () => st[LOAD], smoke: (...a) => smokePuff(...a), eye: () => [st[CAM_X], st[CAM_Y], st[CAM_Z]] });
  const wet = (f, r) => (x, z, ...a) => { if (!disposed && ok(x, 0, z) && seen(x, waterY, z, r, WIDE)) f(x, z, ...a); };

  // team: 0 ours, 1 the enemy's; left out, the types only one side flies are told by themselves
  const SIDE_OF = { interceptor: 1, jet: 1, ballistic: 2, drone: 2 };
  function trail(kind, team) {
    if (disposed) return { add() {}, end() {} };
    if (trailKindIdx[kind] === undefined) kind = 'missile';
    return new Trail(kind, team === 0 ? 1 : team === 1 ? 2 : SIDE_OF[kind] || 0);
  }
  /** An interceptor leaves its launcher at (x, y, z), scale 1 for a small one; its trail starts as a thick white column. */
  // o.look: whose launch it is (LOOK in fx-library.js), else told by the trail. A site the player cannot see shows nothing but the rising trail.
  const LOOK_OF = { rocket: 'rocket', ballistic: 'ballistic', cruise: 'sling' };
  function launch(x, y, z, yaw, pitch, scale = 1, tr, o) {
    if (disposed || !ok(x, y, z) || api.hides && api.hides(x, z)) return;
    const look = o && o.look || (tr && tr.k ? LOOK_OF[tr.k] || (tr.s === 2 ? 'sam' : 'dome') : 'drone');
    if (!lib) { muzzle(x, y, z, yaw, 2.4 * scale, pitch); smokePuff(x, y - 1.5, z, 3, 0.25, 2.4, 1.4); return; }
    if (tr) tr.fire(x, y, z, lib.reach(look) * scale, look);
    if (!seen(x, y, z, 16, WIDE)) return; const cp = Math.cos(pitch); lib.launch(x, y, z, Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp, scale, look);
  }
  /** A rocket leaves a pack of tubes: (x, y, z) their mouth, len their length; the flame comes out of the rear end and strikes the ground behind the lorry */
  function ripple(x, y, z, yaw, pitch, len, scale = 1) {
    if (disposed || !ok(x, y, z)) return; if (!lib) { muzzle(x, y, z, yaw, 1.2 * scale, pitch); return; }
    if (!seen(x, y, z, 16, WIDE)) return; const cp = Math.cos(pitch); lib.ripple(x, y, z, Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp, len, scale);
  }
  /** A rocket or ballistic missile leaves a launcher on the ground: dust and flame at the site; then burn() every frame at its nozzle while the motor works, tail() for the smoke behind it. */
  function blast(x, y, z, dx, dz, s) { if (!disposed && lib && ok(x, y, z) && seen(x, y, z, 26, WIDE)) { lib.blast(x, y, z, dx, dz, s); addShake(x, y, z, 0.1 * s); } }
  function burn(x, y, z, dx, dy, dz, s, k, dt) { if (!disposed && lib && ok(x, y, z) && seen(x, y, z, 10, WIDE)) lib.burn(x, y, z, dx, dy, dz, s, k, dt); }
  function tail(x, y, z, s, k) { if (!disposed && lib && ok(x, y, z) && seen(x, y, z, 10, WIDE)) lib.tail(x, y, z, s, k); }
  // a missile's trail exists only while the missile is in (or near) the picture: it is cut on the way out and begun anew on the way in
  class Trail {
    constructor(kind, side) { this.k = kind; this.s = side; this.h = null; this.boost = 0; }
    // the booster burns for the next n units of the way
    fire(x, y, z, n, look) { this.boost = this.b0 = n; this.look = look; this.x = x; this.y = y; this.z = z; this.add(x, y, z); }
    // the motor is out: no more smoke, a glowing point goes on
    coast() { if (this.out) return; const k = this.k0 || this.k; this.out = 1; this.boost = 0; this.k0 = null; this.turn(k === 'ballistic' ? 'entry' : 'coast'); }
    // goes on as another kind of ribbon from the same point
    turn(kind) { const q = this.last; this.end(); this.k = kind; if (q && ribbons.time - this.lt < 0.3) (this.h = ribbons.handle(kind, this.s)).add(q[0], q[1], q[2]); }
    add(x, y, z) {
      if (disposed || !ok(x, y, z)) return;
      if (!seen(x, y, z, 28, WIDE)) { this.end(); return; }
      const on = this.boost > 0 && lib;
      if (on && !this.k0 && this.k === 'interceptor') { this.k0 = this.k; this.turn('boost'); } else if (!on && this.k0) { const k = this.k0; this.k0 = null; if (this.k === 'boost') this.turn(this.look === 'sam' ? 'sustain' : k); }
      (this.h || (this.h = ribbons.handle(this.k, this.s))).add(x, y, z);
      const q = this.last || (this.last = [0, 0, 0]); q[0] = x; q[1] = y; q[2] = z; this.lt = ribbons.time;
      if (on) {
        // the burning motor lights its own smoke, and by night the ground below
        const f = this.f, a = st[ADAPT];
        if (f !== undefined && fl.used[f] && fl.tag[f] === 3 && fl.x[f] === this.fx) { fl.x[f] = this.fx = Math.fround(x); fl.y[f] = y; fl.z[f] = z; fl.age[f] = fl.att[f]; }
        else { const j = this.f = flash(x, y, z, 1, 0.74, 0.42, 1.2 + 2.6 * a, 11, 0.001, 0.14, 44 * a, 0); fl.tag[j] = 3; this.fx = fl.x[j]; }
        // evenly spaced along the way, however long a step is; the puffs of one step were born one after the other
        const d0 = Math.hypot(x - this.x, y - this.y, z - this.z); let d;
        while (this.boost > 0 && (d = Math.hypot(x - this.x, y - this.y, z - this.z)) > 1e-3) {
          const step = lib.gap(this.boost / this.b0) / Math.max(0.35, st[LOAD]); if (d < step) break;
          const q = step / d; this.x += (x - this.x) * q; this.y += (y - this.y) * q; this.z += (z - this.z) * q; this.boost -= step; lib.column(this.x, this.y, this.z, Math.max(0, this.boost / this.b0), (d - step) / Math.max(d0, 1e-3) * stepT, this.look);
        }
      }
    }
    end() { if (this.h) { this.h.end(); this.h = null; } }
  }
  let stepT = 0.016;      // length of the last frame

  const lib = books ? makeLibraryFx({ cargo, uTime: common.uTime, flare, halo, later, BOOK, tier, parts, streaks, decals, rnd, cnt, glow, flash, flashKeep, addShake, sparks, chunk, splash, groundAt, waterY, dustCol, dirtCol, trailKindIdx, ribbons, debris, D, wind: common.uWind.value, dirHemi, dirCone, dirSphere, mark, bits, sun: common.uSunDir.value, load: () => st[LOAD], eye: (o) => { o[0] = st[CAM_X]; o[1] = st[CAM_Y]; o[2] = st[CAM_Z]; }, flashE: () => (st[FLASH_E] += 1), dayAdapt: () => st[ADAPT], camDist: (x, y, z) => Math.hypot(x - st[CAM_X], y - st[CAM_Y], z - st[CAM_Z]) }) : null;

  const heli = makeHeliFx({ books, BOOK, tier, parts, decals, debris, rnd, cnt, glow, flash, groundAt, waterY, dustCol, dirtCol, seen, high, muzzle, load: () => st[LOAD], wet: () => (1 - common.uView.value.z) * 2 });
  const guard = (f) => (x, y, z, ...a) => { if (!disposed && ok(x, y, z)) f(x, y, z, ...a); };

  // ----------------------------------------------------------------------------------------
  // per frame
  // ----------------------------------------------------------------------------------------
  const head = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
  function update(dt, camera) {
    if (disposed) return;
    dt = dt > 0 ? (dt > 0.1 ? 0.1 : dt) : 0; if (dt > 0) stepT = dt;
    st[TIME] += dt;
    if (st[TIME] > 1500) rebase(1000);
    common.uTime.value = st[TIME]; common.uGain.value = config.emissive;
    parts.time = plumes.time = streaks.time = ribbons.time = decals.time = st[TIME];
    if (camera && camera.matrixWorld) { const e = camera.matrixWorld.elements; st[CAM_X] = e[12]; st[CAM_Y] = e[13]; st[CAM_Z] = e[14]; const k = e[9] > 0.15 ? Math.min(150, st[CAM_Y] / e[9]) : 40; st[LOOK_X] = e[12] - e[8] * k; st[LOOK_Z] = e[14] - e[10] * k; if (camera.projectionMatrix && camera.matrixWorldInverse) readFrustum(camera); }
    ribbons.tick(dt);
    if ((st[PROBE_T] -= dt) <= 0 || lightsScanned < 0) { st[PROBE_T] = 0.25; probeScene(); }
    st[TREMOR] = Math.max(0, st[TREMOR] - dt * 1.3); st[SHAKE] *= Math.exp(-dt * 4.2); if (st[SHAKE] < 0.002) st[SHAKE] = 0;
    st[FLASH_E] *= Math.exp(-dt * 7);
    if (lib) lib.tick(dt);

    // pool pressure -> emission density
    if ((st[LOAD_T] += dt) >= 0.5) {
      let l = 1;
      for (let i = 0; i < 4; i++) {
        const ring = parts.rings[i], rate = (ring.total - lastTotals[i]) / st[LOAD_T]; lastTotals[i] = ring.total;
        const cycle = ring.size / Math.max(rate, 1), want = i === 0 ? 3.2 : i === 1 ? 1.1 : i === 2 ? 3.6 : 8.5;
        if (cycle < want) l = Math.min(l, cycle / want);
      }
      st[LOAD] += (Math.max(0.3, l) - st[LOAD]) * (l < st[LOAD] ? 0.7 : 0.25);
      st[LOAD_T] = 0;
    }

    // explosions held back from an overfull frame
    exs[2] = 0;
    while (exs[1] > 0 && exs[2] < EX_FRAME) {
      const o = exs[0] * 7; exs[0] = (exs[0] + 1) % EX_MAX; exs[1]--; exs[2]++;
      explode(exq[o], exq[o + 1], exq[o + 2], exq[o + 3], exq[o + 4], exq[o + 5], exq[o + 6]);
    }

    debris.update(dt);
    updateBeams(dt);
    runLater(dt); stepRunaways(dt);
    // engine glows ride the trail heads
    if (ribbons.activeCount > 0) {
      const T = ribbons.maxTrails;
      for (let i = 0; i < T; i++) {
        if (!ribbons.active[i]) continue;
        const hg = headGlowByIdx[kindOf(ribbons.kind[i])];
        if (hg && ribbons.headInto(i, head)) {
          const f = 0.86 + 0.28 * rnd();
          // the farther the eye, the larger the flame against its missile, or it would be lost among the pixels
          const far = Math.min(1.75, Math.max(1, Math.hypot(head.x - st[CAM_X], head.y - st[CAM_Y], head.z - st[CAM_Z]) / 46));
          const l = lib ? Math.sqrt(head.dx * head.dx + head.dy * head.dy + head.dz * head.dz) : 0;
          if (l > 1e-3) streaks.flame(head.x, head.y, head.z, head.dx / l, head.dy / l, head.dz / l, (hg[5] || hg[0] * 1.1) * f * far, (hg[6] || hg[0] * 0.8) * far, hg[1], hg[2], hg[3], hg[4] * 0.8 * f);
          else if (!lib) streaks.dot(head.x, head.y, head.z, hg[0] * f, hg[1], hg[2], hg[3], hg[4] * f);
        }
      }
    }
    updateFlashes(dt);
    decals.flush(); plumes.flush(); parts.flush(); ribbons.flush(); streaks.flush();
  }

  function rebase(d) {
    st[TIME] -= d; for (let i = 0; i < MK; i++) mkT[i] -= d; last[3] -= d;
    parts.rebase(d); plumes.rebase(d); streaks.rebase(d); ribbons.rebase(d); decals.rebase(d);
  }

  function dispose() {
    if (disposed) return;
    disposed = true; st[SHAKE] = 0; exs[1] = 0;
    scene.remove(root);
    for (const l of lights) { root.remove(l); if (l.dispose) l.dispose(); }
    decals.dispose(); debris.dispose(); plumes.dispose(); parts.dispose(); ribbons.dispose(); streaks.dispose(); beams.dispose();
    noiseTex.dispose(); hf.tex.dispose(); rampTex.dispose();
    parts.mesh.onBeforeRender = () => {};
    common.uNoise.value = null; common.uHTex.value = null; common.uRamp.value = null;
    common.uBookA.value = null; common.uBookB.value = null; common.uStrip.value = null;       // owned by the asset registry
  }

  const shaft = (x, y, z) => { if (disposed || !ok(x, y, z)) return; if (lib && seen(x, y, z, 20, WIDE)) lib.shaft(x, y, z); else if (!lib) explosion(x, y + 0.5, z, 2.4, 'ground'); };
  const torch = (x, y, z, size) => { if (disposed || !ok(x, y, z) || !seen(x, y, z, 14, WIDE)) return; if (lib) lib.torch(x, y, z, size); else fire(x, y, z, size); };
  const collapse = (x, y, z, half, phase = 1, step = 0) => { if (disposed || !ok(x, y, z) || !lib || !seen(x, y, z, 30, WIDE)) return; lib.stage(phase ? 3 : 2, x, y, z, Math.min(9, Math.max(2, half)), Math.min(2, step)); };
  const api = {
    explosion, intercept, burnt, launch, ripple, muzzle, backblast, ignite, mortar, under, tracer, impact, laser, smokePuff, fire, dust, plume, scar, trail,
    debris: debrisBurst, scrap, glint, decoy, burner, crowd: () => ribbons.activeCount, ring, weld, foam: wet(sea.foam, 9), splash: wet(sea.hit, 6), spray: wet(sea.spray, 3), steam: wet(sea.steam, 6), path: wet(sea.path, 26), aps, jolt, roofJet, exhaust, flak,
    wash: guard(heli.wash), chain: guard(heli.chain), hellfire: guard(heli.hellfire), blades: guard(heli.blades), // helicopters: fx-heli.js,
    blast, burn, tail,
    cookoff, shaft, torch, collapse,
    fall: (what, x, y, z, F, q) => { if (disposed || !ok(x, y, z) || !seen(x, y, z, 30, WIDE)) return; if (lib) lib.stage(what, x, y, z, F, q); else if (what === 11) explode(x, y, z, F, 0, 0, 0); else for (let i = 0; i < 6; i++) { const w = (i + rnd()) * 1.05; dust(x + Math.cos(w) * (q.w + 0.6), y, z + Math.sin(w) * (q.d + 0.6), 2.2); } },      // a building that breaks (breakup.js): 11 the flash at its foot, 12 a wave of dust
    shake: () => st[SHAKE] * config.shake,                       // the films
    tremor: () => st[TREMOR] * st[TREMOR] * config.shake,        // the battle, 0 to 1
    update, dispose,
    // extras
    flash: (x, y, z, colorHex, intensity, radius, seconds) => { if (disposed || !ok(x, y, z)) return; _c.setHex(colorHex === undefined ? 0xffffff : colorHex); const i = pos(intensity, 100, 4), r = pos(radius, 400, 20), sec = pos(seconds, 10, 0.3); glow(x, y, z, r * 0.25, _c.r, _c.g, _c.b, i * 4, Math.max(0.08, sec * 0.5), 2, 0); flash(x, y, z, _c.r, _c.g, _c.b, i, r, 0.02, sec, i * r * r * 0.5, 0); },
    paraFlash: (x, y, z) => { if (disposed || !ok(x, y, z)) return; glow(x, y, z, 1.2, 0.8, 0.9, 1, 6, 0.25, 2, 0); },
    setWind: (wx, wz) => { common.uWind.value.set(fin(wx, 100, 0), 0, fin(wz, 100, 0)); },
    config,
    stats: () => ({
      quality: TIERS[quality] ? quality : 'high', time: st[TIME], load: st[LOAD], sceneLum: st[SCENE_L], lightAdapt: st[ADAPT], drawCalls: 6, library: !!books, lights: lights.length,
      particles: parts.count, streaks: streaks.count, ribbonSpans: ribbons.array.length / 20, decals: decals.count,
      debris: debris.count, trails: ribbons.activeCount, heightStep: hf.step, heightBakeMs: hf.bakeMs,
      view: Array.from(viewNow), viewSource: ['scene', 'world.env', 'config.view'][st[VIEW_SRC]], chroma: common.uView.value.x,
    }),
    group: root,
  };
  return api;
}
