// Seven Fronts — combat FX. See CONTRACT.md "src/fx.js".
// createFx(scene, world, quality) -> { explosion, intercept, muzzle, tracer, impact, laser, smokePuff, fire, dust,
//   trail, debris, ring, wake, shake, update, dispose, ... }
// Six instanced meshes (decals, debris, sprites, ribbons, streaks, beams), every pool fixed in size, all
// particle motion evaluated on the GPU from spawn data. Colours are linear HDR, tuned for ACES + bloom.
import * as THREE from 'three';
import { TIERS, makeRng, makeNoiseTexture, makeHeightField, makeCommonUniforms } from './fx-core.js';
import { Particles, P_FIRE, P_SMOKE, P_DUST, P_FLAME, P_CLOD, P_MIST, P_GLOW, P_FLARE, P_RING, P_TWINKLE } from './fx-particles.js';
import { Streaks, S_SPARK, S_TRACER, S_FRAG } from './fx-streaks.js';
import { Ribbons, TRAIL_KIND_LIST } from './fx-ribbons.js';
import { Decals, D_SCORCH, D_SHOCK, D_GLOW, D_PULSE, D_FOAM, D_DUST } from './fx-decals.js';
import { Debris } from './fx-debris.js';
import { Beams } from './fx-beams.js';

const TAU = Math.PI * 2, DRAPE = -1e5;
const MAX_FLASH = 40, MAX_BEAMS = 8, IMM_DOTS = 192;

// engine glow at the head of each trail kind: radius, r, g, b, intensity
const HEAD_GLOW = {
  interceptor: [0.85, 1.0, 0.86, 0.66, 5.0], missile: [0.5, 1.0, 0.78, 0.5, 3.4], rocket: [0.62, 1.0, 0.72, 0.42, 4.0],
  ballistic: [1.5, 1.0, 0.8, 0.56, 6.5], cruise: [0.4, 1.0, 0.74, 0.5, 2.4], jet: [0.42, 1.0, 0.62, 0.36, 1.8],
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

  const root = new THREE.Group(); root.name = 'fx'; root.matrixAutoUpdate = false;
  const decals = new Decals(tier, common, 900);
  const debris = new Debris(tier, common, rnd, groundAt, waterY);
  const parts = new Particles(tier, common, 910);
  const ribbons = new Ribbons(tier, common, 911);
  const streaks = new Streaks(tier, common, 920, IMM_DOTS);
  const beams = new Beams(tier, common, 921, MAX_BEAMS);
  root.add(decals.mesh, debris.mesh, parts.mesh, ribbons.mesh, streaks.mesh, beams.mesh);

  // constant set of real lights (terrain / unit illumination by the strongest flashes)
  const lights = [];
  for (let i = 0; i < tier.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 40, 2); l.name = 'fx-light'; l.position.set(0, -1e3, 0); lights.push(l); root.add(l); }
  scene.add(root);

  const config = { emissive: 1, light: 1, shake: 1 };
  const dustCol = new THREE.Color(0.40, 0.33, 0.24), dirtCol = new THREE.Color(0.115, 0.09, 0.062);
  const _c = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v4 = new THREE.Vector4();
  let time = 0, disposed = false, load = 1, loadTimer = 0, probeTimer = 0, shakeAmt = 0;
  let camX = 120, camY = 60, camZ = 160;
  const lastTotals = new Float64Array(3);
  let dX = 0, dY = 1, dZ = 0;

  // the sprite mesh also reports the viewport height (for pixel-accurate minimum widths)
  parts.mesh.onBeforeRender = (renderer, sc, camera) => {
    renderer.getCurrentViewport(_v4);
    const h = _v4.w > 1 ? _v4.w : 1080;
    common.uPx.value = 0.5 * h * camera.projectionMatrix.elements[5];
  };

  // ----------------------------------------------------------------------------------------
  // small helpers
  // ----------------------------------------------------------------------------------------
  const dens = () => tier.dens * load;
  const cnt = (v) => { const f = v * tier.dens * load, n = f | 0; return rnd() < f - n ? n + 1 : n; };
  function dirSphere() { const u = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - u * u); dX = s * Math.cos(a); dY = u; dZ = s * Math.sin(a); }
  function dirHemi(minY) { const u = minY + rnd() * (1 - minY), a = rnd() * TAU, s = Math.sqrt(1 - u * u); dX = s * Math.cos(a); dY = u; dZ = s * Math.sin(a); }
  function dirCone(elMin, elMax) { const el = (elMin + rnd() * (elMax - elMin)) * 0.0174533, a = rnd() * TAU, c = Math.cos(el); dX = c * Math.cos(a); dY = Math.sin(el); dZ = c * Math.sin(a); }
  const ok = (x, y, z) => x === x && y === y && z === z && Math.abs(x) < 1e5 && Math.abs(y) < 1e5 && Math.abs(z) < 1e5;

  function glow(x, y, z, radius, r, g, b, intensity, life, decay, delay) {
    parts.spawn(P_GLOW, x, y, z, 0, 0, 0, delay || 0, life, radius * 0.7, radius, 1, 0, r, g, b, 0, decay, 0, 0, intensity, 0, 0);
  }
  function flare(x, y, z, radius, r, g, b, intensity, life, delay) {
    parts.spawn(P_FLARE, x, y, z, 0, 0, 0, delay || 0, life, radius * 0.6, radius, 1, 0, r, g, b, 0, 0, 0, 0, intensity, rnd() * TAU, 0);
  }
  function halo(x, y, z, r0, r1, r, g, b, intensity, life, width, delay) {
    parts.spawn(P_RING, x, y, z, 0, 0, 0, delay || 0, life, r0, r1, 1, 0, r, g, b, 0, width, 0, 0, intensity, 0, 0);
  }
  function addShake(x, y, z, amount) {
    const dx = x - camX, dy = y - camY, dz = z - camZ, d2 = dx * dx + dy * dy + dz * dz;
    const a = amount / (1 + d2 / 8100);
    shakeAmt = Math.min(1.8, shakeAmt + a);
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
    const P = common.uFlP.value, C = common.uFlC.value, nfl = tier.nfl, nl = lights.length;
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
      const s = fl.cur[i] * fl.peak[i];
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
      L.intensity = bv * config.light; L.distance = fl.rad[best] * 1.6 + 6;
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
    const fog = scene.fog;
    if (fog && fog.color) {
      common.uFogCol.value.set(fog.color.r, fog.color.g, fog.color.b);
      if (fog.isFogExp2) common.uFogP.value.set(2, fog.density, 0, 0); else common.uFogP.value.set(1, fog.near, fog.far, 0);
    } else common.uFogP.value.set(0, 0, 1, 0);
  }

  // ----------------------------------------------------------------------------------------
  // debris hooks
  // ----------------------------------------------------------------------------------------
  debris.trailAdd = (id, x, y, z) => ribbons.add(id, x, y, z);
  debris.trailEnd = (id) => ribbons.end(id);
  debris.onBounce = (x, y, z, speed, size, wet) => {
    if (wet) { splash(x, y, z, 0.35 + size * 0.8); return; }
    if (speed < 2.5 || rnd() > load) return;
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
    debris.spawn(x + dX * 0.3, y + dY * 0.3, z + dZ * 0.3, dX * sp, dY * sp, dZ * sp, s * (0.6 + rnd() * 0.9), s * (0.4 + rnd() * 0.7), s * (0.6 + rnd() * 0.9), r, g, b, life, heat, tid, 0.9 + rnd() * 0.9);
  }

  // ----------------------------------------------------------------------------------------
  // water
  // ----------------------------------------------------------------------------------------
  function splash(x, y, z, s) {
    const n = cnt(3 + s * 2.2);
    for (let i = 0; i < n; i++) {
      dirCone(62, 88);
      const sp = (3 + rnd() * 5.5) * Math.sqrt(s);
      parts.spawn(P_MIST, x + dX * s * 0.2, y + 0.1, z + dZ * s * 0.2, dX * sp, dY * sp, dZ * sp, rnd() * 0.05, 0.7 + rnd() * 0.6, s * 0.16, s * (0.42 + rnd() * 0.3), 0.9, -9.5, 0.82, 0.88, 0.92, 0.55, 0, 0, 1.4, 0, rnd() * TAU, 0);
    }
    const m = cnt(2 + s);
    for (let i = 0; i < m; i++) {
      const a = rnd() * TAU, sp = (1.5 + rnd() * 2) * Math.sqrt(s);
      parts.spawn(P_MIST, x, y + s * 0.2, z, Math.cos(a) * sp, 0.6 + rnd(), Math.sin(a) * sp, 0, 1.0 + rnd() * 0.8, s * 0.3, s * (0.8 + rnd() * 0.5), 2.2, 0.3, 0.8, 0.86, 0.9, 0.3, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    }
    decals.spawn(D_FOAM, false, x, z, s * 0.3, s * 1.9, 0, 1.9, rnd() * TAU, 0.86, 0.9, 0.93, 0.7, waterY + 0.02, 1, 0);
    decals.spawn(D_FOAM, false, x, z, s * 0.2, s * 1.1, 0.1, 2.6, rnd() * TAU, 0.86, 0.9, 0.93, 0.6, waterY + 0.02, 0, 0);
  }

  // ----------------------------------------------------------------------------------------
  // explosions
  // ----------------------------------------------------------------------------------------
  function sparks(x, y, z, n, speed, minY, size, kind, lifeK) {
    for (let i = 0; i < n; i++) {
      dirHemi(minY);
      const q = rnd(), sp = speed * (0.25 + 0.75 * q * q + 0.15 * rnd());
      streaks.spawn(kind, x + dX * size * 0.25, y + dY * size * 0.25, z + dZ * size * 0.25, dX * sp, dY * sp + 1.5, dZ * sp, rnd() * 0.05,
        (0.45 + 1.0 * rnd()) * lifeK, 0.7 + rnd() * 0.7, -12.5, (0.03 + 0.03 * rnd()) * (0.8 + size * 0.12), 0.04 + 0.035 * rnd(), 1, 0.92, 0.8, 1.0, 1.1 + 0.35 * rnd(), 0);
    }
  }

  // a delayed secondary burst (used by the big explosion)
  function pop(x, y, z, r, delay) {
    glow(x, y, z, r * 3, 1, 0.8, 0.5, 16, 0.12, 3, delay);
    const n = cnt(3);
    for (let i = 0; i < n; i++) {
      dirHemi(0);
      const sp = 3.5 * r * (0.4 + 0.6 * rnd());
      parts.spawn(P_FIRE, x + dX * r * 0.2, y + dY * r * 0.2, z + dZ * r * 0.2, dX * sp, dY * sp + r, dZ * sp, delay + rnd() * 0.04, 2.2 + rnd() * 1.4, r * 0.3, r * (0.9 + 0.4 * rnd()), 3.2, 3.2 * (0.8 + rnd()), 0.055, 0.05, 0.045, 0.75, 1.45, 2.2, 0, 1, rnd() * TAU, (rnd() - 0.5));
    }
    const m = cnt(8);
    for (let i = 0; i < m; i++) {
      dirHemi(0.1); const sp = 6 + 12 * rnd();
      streaks.spawn(S_SPARK, x, y, z, dX * sp, dY * sp, dZ * sp, delay, 0.5 + rnd() * 0.7, 0.9, -12.5, 0.04, 0.05, 1, 0.9, 0.8, 1, 1.2, 0);
    }
    flash(x, y + r, z, 1, 0.62, 0.3, 4, 8 + r * 7, 0.02, 0.2, 60 * r * r, delay);
  }

  function explosion(x, y, z, size, kind) {
    if (disposed || !ok(x, y, z)) return;
    size = +size > 0 ? Math.min(+size, 24) : 1;
    const air = kind === 'air';
    const big = !air && ((typeof kind === 'string' && kind.indexOf('big') >= 0) || size >= 11);
    const g = groundAt(x, z), wet = g < waterY, surf = wet ? waterY : g;
    if (!air && y < surf + 0.05) y = surf + 0.05;
    const onGround = !air && y - surf < 1.3 + size * 0.3;
    if (size < 0.8) { smallHit(x, y, z, size, onGround, surf, wet); return; }
    const R = 0.78 * Math.pow(size, 0.9), tau = 0.62 + 0.2 * Math.pow(size, 0.62);
    const LIFE = tier.life, p08 = Math.pow(size, 0.8), sq = Math.sqrt(size);
    const cy = y + (onGround ? R * 0.32 : 0);

    // --- flash, heat glow, light -------------------------------------------------------
    glow(x, cy, z, R * 3.3, 1, 0.84, 0.58, 24 + size * 2, 0.1 + 0.018 * size, 3, 0);
    glow(x, cy, z, R * 1.5, 1, 0.95, 0.8, 34 + size * 2, 0.07 + 0.012 * size, 2, 0);
    if (size >= 1.5) flare(x, cy, z, R * (5 + size * 0.25), 1, 0.82, 0.6, 3.5 + size * 0.4, 0.13 + 0.01 * size, 0);
    glow(x, cy + R * 0.3, z, R * 2.2, 1, 0.42, 0.12, 2.3, 1.25 * tau, 1.7, 0.04);
    flash(x, cy + R * 0.55 + 0.4, z, 1, 0.62, 0.3, 4.2 * sq + 1.5, 9 + R * 10, 0.02, 0.2 * tau + 0.04, 52 * size * size, 0);
    flash(x, cy + R * 0.8, z, 1, 0.42, 0.14, 1.4 * sq, 5 + R * 6, 0.08, 0.9 * tau, 0, 0.05);
    addShake(x, y, z, 0.1 * Math.pow(size, 1.15) * (air ? 0.5 : 1));

    // --- fireball that cools into the smoke cloud -----------------------------------------
    const nf = cnt(5 + 4.2 * p08);
    for (let i = 0; i < nf; i++) {
      dirHemi(onGround ? -0.08 : -1);
      const sp = (0.35 + 0.65 * rnd()) * 5.4 * R / tau, o = R * 0.3 * rnd();
      const k = 3.4 / tau, rise = (0.7 + 0.9 * rnd()) * R / tau * (air ? 0.45 : 1), tint = 0.8 + 0.5 * rnd();
      parts.spawn(P_FIRE, x + dX * o, cy + dY * o, z + dZ * o, dX * sp, dY * sp * 0.85 + (air ? 0 : R * 0.5 / tau), dZ * sp, rnd() * 0.04 * tau,
        (2.3 + 1.8 * rnd()) * tau * LIFE, R * (0.28 + 0.14 * rnd()), R * (0.85 + 0.5 * rnd()), k, rise * k,
        0.055 * tint, 0.05 * tint, 0.046 * tint, 0.74 + 0.2 * rnd(), 1.32 + 0.38 * rnd(), (1.65 + 0.95 * rnd()) / tau, 0, 1, rnd() * TAU, (rnd() - 0.5) * 1.3);
    }
    // white-hot heart
    const nh = cnt(1.5 + size * 0.7);
    for (let i = 0; i < nh; i++) {
      dirHemi(onGround ? 0 : -1); const sp = rnd() * 2.2 * R / tau;
      parts.spawn(P_FIRE, x + dX * R * 0.15, cy + dY * R * 0.15, z + dZ * R * 0.15, dX * sp, dY * sp + R * 0.4 / tau, dZ * sp, 0, (0.55 + 0.3 * rnd()) * tau, R * 0.4, R * (0.8 + 0.3 * rnd()), 3 / tau, R * 1.5 / tau,
        0.06, 0.05, 0.045, 0, 1.7, 2.6 / tau, 0, 1.15, rnd() * TAU, (rnd() - 0.5) * 2);
    }

    // --- smoke that keeps rising after the fire is gone ---------------------------------------
    const ns = cnt(2.5 + 2.6 * p08);
    for (let i = 0; i < ns; i++) {
      const a = rnd() * TAU, rr = R * 0.55 * Math.sqrt(rnd()), k = 1.15, tint = 0.7 + 0.8 * rnd();
      parts.spawn(P_SMOKE, x + Math.cos(a) * rr, cy + R * (0.1 + 0.6 * rnd()), z + Math.sin(a) * rr, (rnd() - 0.5) * R * 0.6, R * (0.5 + 0.9 * rnd()) / tau, (rnd() - 0.5) * R * 0.6,
        (0.12 + 1.15 * rnd()) * tau, (3.4 + 3.2 * rnd()) * (0.7 + 0.3 * sq) * LIFE, R * 0.42, R * (1.25 + 0.85 * rnd()), k, (air ? 0.25 : 0.7 + 1.1 * rnd()) * k,
        0.075 * tint, 0.07 * tint, 0.066 * tint, 0.55 + 0.25 * rnd(), 0.5, 2.6 / tau, 0, 0.8, rnd() * TAU, (rnd() - 0.5) * 0.7);
    }

    // --- sparks -----------------------------------------------------------------------------
    sparks(x, cy, z, Math.min(150, cnt(9 + 12 * Math.pow(size, 0.9))), (15 + 5 * rnd()) * Math.pow(size, 0.36), onGround ? 0.05 : -1, size, S_SPARK, 0.85 + 0.12 * sq);

    if (onGround) {
      if (wet) splash(x, surf, z, R * 1.6);
      else {
        // --- dust skirt racing outwards along the ground ---------------------------------
        const nd = cnt(5 + 3.4 * p08);
        for (let i = 0; i < nd; i++) {
          const a = (i + rnd()) / nd * TAU, sp = (2.2 + 2.4 * rnd()) * 1.7 * R / tau, k = 2.7 / tau;
          parts.spawn(P_DUST, x + Math.cos(a) * R * 0.4, surf + R * 0.2, z + Math.sin(a) * R * 0.4, Math.cos(a) * sp, 0.25 + rnd() * 0.9, Math.sin(a) * sp, 0.02,
            (1.5 + 1.4 * rnd()) * tau * LIFE, R * 0.28, R * (0.75 + 0.55 * rnd()), k, 0.12 * k, dustCol.r, dustCol.g, dustCol.b, 0.4 + 0.2 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.8);
        }
        // --- dirt fountain: spikes of ejecta with a dusty wake -----------------------------
        const nj = cnt(2.5 + 1.7 * Math.pow(size, 0.7));
        for (let j = 0; j < nj; j++) {
          dirCone(48, 86);
          const cx = dX, cyy = dY, cz = dZ, v0 = (5.5 + 5.5 * rnd()) * sq;
          for (let k = 0; k < 4; k++) {
            const sp = v0 * (0.42 + 0.19 * k + 0.1 * rnd());
            parts.spawn(P_CLOD, x + cx * R * 0.25, surf + 0.1, z + cz * R * 0.25, cx * sp, cyy * sp, cz * sp, 0, Math.min(2.6, 2 * cyy * sp / 14 + 0.25), R * (0.09 + 0.035 * k), R * (0.17 + 0.06 * k), 0.35, -14,
              dirtCol.r, dirtCol.g, dirtCol.b, 0.92, 0, 0, 1.5, 0, rnd() * TAU, 0);
          }
          parts.spawn(P_DUST, x + cx * R * 0.3, surf + R * 0.3, z + cz * R * 0.3, cx * v0 * 1.25, cyy * v0 * 1.25, cz * v0 * 1.25, 0, (1.0 + 0.7 * rnd()) * tau, R * 0.2, R * (0.55 + 0.3 * rnd()), 3.4, -1.2,
            dustCol.r * 0.7, dustCol.g * 0.68, dustCol.b * 0.64, 0.5, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
        }
        const nc = cnt(4 + 4.5 * p08);
        for (let i = 0; i < nc; i++) {
          dirCone(32, 82);
          const sp = (3.2 + 8.5 * rnd()) * Math.pow(size, 0.45);
          parts.spawn(P_CLOD, x + dX * R * 0.3, surf + 0.1, z + dZ * R * 0.3, dX * sp, dY * sp, dZ * sp, rnd() * 0.03, Math.min(2.8, 2 * dY * sp / 14 + 0.2), R * (0.035 + 0.05 * rnd()), R * (0.06 + 0.07 * rnd()), 0.3, -14,
            dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1.1, 0, rnd() * TAU, 0);
        }
        // --- marks on the ground ----------------------------------------------------------
        const sr = R * 1.6 * (0.9 + 0.25 * rnd());
        decals.spawn(D_DUST, true, x, z, sr * 1.9, sr * 1.9, 0.1, (40 + 25 * rnd()) * LIFE, rnd() * TAU, dustCol.r * 1.15, dustCol.g * 1.12, dustCol.b * 1.08, 0.3, DRAPE, 0, 0);
        decals.spawn(D_SCORCH, true, x, z, sr, sr, 0.04, (55 + 30 * rnd()) * LIFE, rnd() * TAU, 0.02, 0.017, 0.015, 0.88, DRAPE, 2.5 + size * 0.9, 0);
      }
      decals.spawn(D_SHOCK, false, x, z, R * 0.9, R * (5.2 + size * 0.12), 0, 0.42 * tau + 0.12, rnd() * TAU, dustCol.r * 1.2, dustCol.g * 1.2, dustCol.b * 1.2, 0.5, wet ? waterY + 0.03 : DRAPE, 0, 0);
      decals.spawn(D_GLOW, false, x, z, R * 6.5, R * 6.5, 0, 0.5 * tau, 0, 1, 0.56, 0.24, 2.0, wet ? waterY + 0.03 : DRAPE, 2.2, 0);
    } else {
      halo(x, cy, z, R * 0.9, R * 5, 1, 0.9, 0.76, 1.0, 0.26 * tau, 0.16, 0);
    }
    if (size >= 2.2) halo(x, cy, z, R * 0.8, R * 6.5, 1, 0.92, 0.82, 0.5, 0.24 * tau, 0.1, 0);

    // --- burning chunks trailing smoke -----------------------------------------------------
    if (size >= 1.7) {
      const n = Math.min(9, cnt(1.2 + size * 0.65));
      for (let i = 0; i < n; i++) chunk(x, cy + 0.2, z, 5 + 2 * sq, 9 + 5 * sq, onGround ? 0.3 : -0.4, 0.1, 0.16 + 0.03 * size, 0.05, 0.045, 0.04, 2.6 + rnd() * 2, 1.15, trailKindIdx.debris + 1);
    }

    if (big) bigColumn(x, y, z, size, R, tau, surf, wet);
  }

  function bigColumn(x, y, z, size, R, tau, surf, wet) {
    const LIFE = tier.life;
    addShake(x, y, z, 0.6);
    glow(x, y + R * 0.6, z, R * 5, 1, 0.86, 0.62, 40, 0.22, 2.5, 0);
    flare(x, y + R * 0.5, z, R * 9, 1, 0.85, 0.65, 8, 0.25, 0);
    flash(x, y + R * 1.2, z, 1, 0.66, 0.34, 16, 30 + R * 12, 0.03, 0.5, 90 * size * size, 0);
    // rising stem
    const nst = cnt(9);
    for (let i = 0; i < nst; i++) {
      const f = (i + rnd()) / nst, k = 1.5 / tau, a = rnd() * TAU, rr = R * 0.25 * rnd();
      parts.spawn(P_FIRE, x + Math.cos(a) * rr, y + R * (0.3 + f * 1.4), z + Math.sin(a) * rr, (rnd() - 0.5) * R * 0.4, R * (2.6 + 1.6 * rnd()) / tau, (rnd() - 0.5) * R * 0.4, (0.05 + 0.55 * f) * tau,
        (3.2 + 2 * rnd()) * tau * LIFE, R * 0.3, R * (0.62 + 0.25 * rnd()), k, R * 0.75 / tau * k, 0.05, 0.045, 0.042, 0.82, 1.5, 1.25 / tau, 0, 1, rnd() * TAU, (rnd() - 0.5));
    }
    // rolling cap
    const ncap = cnt(13);
    for (let i = 0; i < ncap; i++) {
      const a = (i + rnd()) / ncap * TAU, k = 1.25 / tau, out = R * (0.5 + 0.9 * rnd()) / tau;
      parts.spawn(P_FIRE, x + Math.cos(a) * R * 0.3, y + R * (0.7 + 0.6 * rnd()), z + Math.sin(a) * R * 0.3, Math.cos(a) * out, R * (3.6 + 1.3 * rnd()) / tau, Math.sin(a) * out, 0.04 * tau + rnd() * 0.1,
        (4 + 2.2 * rnd()) * tau * LIFE, R * 0.42, R * (1.0 + 0.45 * rnd()), k, R * 0.8 / tau * k, 0.05, 0.045, 0.042, 0.85, 1.65, 1.05 / tau, 0, 1, rnd() * TAU, (rnd() - 0.5) * 0.9);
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
    const nl = cnt(12);
    for (let i = 0; i < nl; i++) {
      const a = rnd() * TAU, rr = R * 0.6 * Math.sqrt(rnd()), k = 0.9, tint = 0.7 + 0.7 * rnd();
      parts.spawn(P_SMOKE, x + Math.cos(a) * rr, y + R * (0.3 + rnd()), z + Math.sin(a) * rr, (rnd() - 0.5) * 2, 2 + rnd() * 2.5, (rnd() - 0.5) * 2, 0.4 + rnd() * 3.4, (7 + 4.5 * rnd()) * LIFE, R * 0.5, R * (1.2 + 0.7 * rnd()), k, (1.6 + 1.4 * rnd()) * k,
        0.07 * tint, 0.066 * tint, 0.062 * tint, 0.7, 0.45, 1.6, 0, 0.8, rnd() * TAU, (rnd() - 0.5) * 0.5);
    }
    sparks(x, y + R * 0.4, z, cnt(60), 34, 0.15, size, S_FRAG, 1.5);
    decals.spawn(D_SHOCK, false, x, z, R * 1.2, R * 9, 0.02, 0.9, rnd() * TAU, dustCol.r * 1.25, dustCol.g * 1.25, dustCol.b * 1.25, 0.55, wet ? waterY + 0.03 : DRAPE, 0, 0);
    halo(x, y + R * 0.5, z, R, R * 9, 1, 0.94, 0.86, 0.7, 0.42, 0.08, 0);
    const n = Math.min(8, cnt(6));
    for (let i = 0; i < n; i++) chunk(x, y + 1, z, 12, 24, 0.35, 0.2, 0.5, 0.06, 0.055, 0.05, 3.5 + rnd() * 2.5, 1.3, trailKindIdx.debris + 1);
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
  function intercept(x, y, z) {
    if (disposed || !ok(x, y, z)) return;
    const LIFE = tier.life;
    // blinding blue-white pop, warm after-glow, star and pressure halo
    glow(x, y, z, 7.5, 0.86, 0.93, 1.0, 34, 0.13, 2.2, 0);
    glow(x, y, z, 3.0, 1.0, 0.98, 0.94, 60, 0.09, 2, 0);
    glow(x, y, z, 4.8, 1.0, 0.62, 0.3, 5.5, 0.55, 1.8, 0.03);
    flare(x, y, z, 15, 0.9, 0.94, 1.0, 9, 0.24, 0);
    halo(x, y, z, 1.4, 12.5, 0.85, 0.92, 1.0, 1.25, 0.34, 0.11, 0);
    halo(x, y, z, 1.0, 7, 1.0, 0.8, 0.55, 0.8, 0.5, 0.2, 0.02);
    flash(x, y, z, 0.86, 0.92, 1.0, 9, 62, 0.015, 0.15, 3000, 0);
    flash(x, y, z, 1.0, 0.6, 0.3, 2.6, 30, 0.05, 0.65, 0, 0.04);
    addShake(x, y, z, 0.16);

    // fireball -> hanging brown-grey puff
    const nf = cnt(7);
    for (let i = 0; i < nf; i++) {
      dirSphere(); const sp = 3 + 6 * rnd(), tint = 0.8 + 0.5 * rnd();
      parts.spawn(P_FIRE, x + dX * 0.3, y + dY * 0.3, z + dZ * 0.3, dX * sp, dY * sp, dZ * sp, rnd() * 0.03, (5 + 3.5 * rnd()) * LIFE, 0.5, 1.5 + 0.8 * rnd(), 3.6, 0.15 * 3.6,
        0.19 * tint, 0.17 * tint, 0.155 * tint, 0.62, 1.5 + 0.3 * rnd(), 3.0 + rnd(), 0, 1.1, rnd() * TAU, (rnd() - 0.5) * 1.2);
    }
    // smoke fingers thrown out along the debris paths
    const arms = 4 + (cnt(2) | 0);
    for (let a = 0; a < arms; a++) {
      dirSphere(); const ax = dX, ay = dY * 0.75, az = dZ, v0 = 9 + 9 * rnd();
      for (let k = 0; k < 4; k++) {
        const sp = v0 * (0.3 + 0.23 * k), tint = 0.8 + 0.4 * rnd();
        parts.spawn(P_SMOKE, x, y, z, ax * sp, ay * sp, az * sp, 0.02, (3.6 + 3 * rnd()) * LIFE, 0.3, 0.75 + 0.5 * rnd() + (3 - k) * 0.18, 2.3, -0.35 * 2.3,
          0.3 * tint, 0.285 * tint, 0.27 * tint, 0.42, 0.7, 4.5, 0, 0.7, rnd() * TAU, (rnd() - 0.5));
      }
    }
    // streaking fragments
    const nfr = cnt(44);
    for (let i = 0; i < nfr; i++) {
      dirSphere(); const q = rnd(), sp = 12 + 36 * q * q;
      streaks.spawn(S_FRAG, x + dX * 0.4, y + dY * 0.4, z + dZ * 0.4, dX * sp, dY * sp, dZ * sp, 0, 0.55 + 1.35 * rnd(), 1.0 + rnd() * 1.1, -8.5, 0.05 + 0.045 * rnd(), 0.055 + 0.04 * rnd(), 1, 0.93, 0.84, 1.25, 1.3 + 0.35 * rnd(), 0);
    }
    // glitter sinking through the smoke
    const nt = cnt(22);
    for (let i = 0; i < nt; i++) {
      dirSphere(); const sp = 2 + 9 * rnd();
      parts.spawn(P_TWINKLE, x, y, z, dX * sp, dY * sp, dZ * sp, rnd() * 0.1, 1.0 + 1.6 * rnd(), 0.14 + 0.1 * rnd(), 0.1, 1.6, -3.5 * 1.6, 1, 0.84, 0.6, 0, 0, 0, 0, 5.5, 0, 0);
    }
    // a few heavy burning pieces that fall all the way down, trailing smoke
    const nh = Math.min(5, cnt(3));
    for (let i = 0; i < nh; i++) chunk(x, y, z, 6, 17, -0.6, 0.1, 0.2, 0.06, 0.055, 0.05, 5 + rnd() * 2.5, 1.5, trailKindIdx.frag + 1);
  }

  // ----------------------------------------------------------------------------------------
  // weapons
  // ----------------------------------------------------------------------------------------
  function muzzle(x, y, z, yaw, scale, pitch) {
    if (disposed || !ok(x, y, z)) return;
    scale = +scale > 0 ? +scale : 1; yaw = +yaw || 0; pitch = +pitch || 0;
    const cp = Math.cos(pitch), fx_ = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = Math.cos(yaw) * cp;
    const sx = Math.cos(yaw), sz = -Math.sin(yaw), ss = Math.sqrt(scale);
    if (scale < 0.85) {
      glow(x + fx_ * 0.15, y + fy * 0.15, z + fz * 0.15, 0.32 + scale * 0.5, 1, 0.8, 0.5, 11, 0.055, 2, 0);
      streaks.spawn(S_TRACER, x, y, z, fx_ * 55, fy * 55, fz * 55, 0, 0.045, 0, 0, 0.07 + 0.05 * scale, 0.02, 1, 0.72, 0.36, 5, 0, 0.5 + scale);
      if (rnd() < 0.6 * load) parts.spawn(P_SMOKE, x + fx_ * 0.3, y + fy * 0.3, z + fz * 0.3, fx_ * 2.2, fy * 2.2 + 0.3, fz * 2.2, 0, 0.5 + rnd() * 0.3, 0.12, 0.42 * (0.6 + scale), 4, 1.2, 0.55, 0.55, 0.56, 0.2, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 2);
      flash(x, y + 0.2, z, 1, 0.72, 0.4, 1.1, 5, 0.008, 0.045, 14 * scale, 0);
      return;
    }
    glow(x + fx_ * 0.4, y + fy * 0.4, z + fz * 0.4, 0.95 * scale, 1, 0.82, 0.54, 24, 0.07 + 0.008 * scale, 2.4, 0);
    glow(x + fx_ * 0.2, y + fy * 0.2, z + fz * 0.2, 0.45 * scale, 1, 0.96, 0.85, 42, 0.05, 2, 0);
    if (scale >= 2) flare(x + fx_ * 0.3, y + fy * 0.3, z + fz * 0.3, 2.1 * scale, 1, 0.84, 0.6, 3.2, 0.085, 0);
    // tongue of flame down the line of fire
    const nt = cnt(2.5 + scale * 0.6);
    for (let i = 0; i < nt; i++) {
      const sp = (7 + 10 * rnd()) * ss, j = 0.16;
      parts.spawn(P_FIRE, x + fx_ * 0.3, y + fy * 0.3, z + fz * 0.3, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp, (fz + (rnd() - 0.5) * j) * sp, 0, 0.8 + rnd() * 0.6, 0.14 * scale, (0.42 + 0.25 * rnd()) * scale, 6.5, 0.5 * 6.5,
        0.42, 0.41, 0.4, 0.3, 1.55, 8.5, 0, 1, rnd() * TAU, (rnd() - 0.5) * 3);
    }
    if (scale >= 2) for (let s = -1; s <= 1; s += 2) {
      // muzzle-brake side jets
      const sp = 5.5 * ss;
      parts.spawn(P_FIRE, x + fx_ * 0.1, y, z + fz * 0.1, sx * s * sp, 0.4, sz * s * sp, 0, 0.7 + rnd() * 0.4, 0.1 * scale, 0.32 * scale, 7, 0.4 * 7, 0.45, 0.44, 0.43, 0.26, 1.4, 10, 0, 0.9, rnd() * TAU, (rnd() - 0.5) * 3);
    }
    const nsm = cnt(1.5 + scale * 0.7);
    for (let i = 0; i < nsm; i++) {
      const sp = (3 + 6 * rnd()) * ss, j = 0.3;
      parts.spawn(P_SMOKE, x + fx_ * 0.4, y + fy * 0.4, z + fz * 0.4, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp + 0.3, (fz + (rnd() - 0.5) * j) * sp, 0.03, 1.0 + rnd() * 0.9, 0.2 * scale, (0.6 + 0.4 * rnd()) * scale, 3.4, 0.5 * 3.4,
        0.5, 0.5, 0.51, 0.3, 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
    }
    const nsp = cnt(2 + scale * 1.6);
    for (let i = 0; i < nsp; i++) {
      const sp = 12 + 22 * rnd(), j = 0.24;
      streaks.spawn(S_SPARK, x, y, z, (fx_ + (rnd() - 0.5) * j) * sp, (fy + (rnd() - 0.5) * j) * sp, (fz + (rnd() - 0.5) * j) * sp, 0, 0.12 + rnd() * 0.22, 2.5, -6, 0.03 + 0.012 * scale, 0.035, 1, 0.9, 0.78, 1, 1.25, 0);
    }
    // blast wave kicking dust off the ground under the barrel
    const gh = groundAt(x, z);
    if (scale >= 1.5 && gh >= waterY && y - gh < 4.5) {
      const nd = cnt(3 + scale * 1.5), gx = x + fx_ * scale * 0.5, gz = z + fz * scale * 0.5;
      for (let i = 0; i < nd; i++) {
        const a = rnd() * TAU, sp = (1.6 + 2.6 * rnd()) * ss, k = 2.4;
        parts.spawn(P_DUST, gx + Math.cos(a) * 0.4, gh + 0.2 * scale, gz + Math.sin(a) * 0.4, Math.cos(a) * sp + fx_ * 2.5 * ss, 0.2 + rnd() * 0.5, Math.sin(a) * sp + fz * 2.5 * ss, 0.03, 1.1 + rnd() * 1.0, 0.22 * scale, (0.5 + 0.35 * rnd()) * scale, k, 0.2 * k,
          dustCol.r, dustCol.g, dustCol.b, 0.3 + 0.12 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5));
      }
      decals.spawn(D_SHOCK, false, gx, gz, 0.4 * scale, 1.9 * scale, 0, 0.32, rnd() * TAU, dustCol.r * 1.2, dustCol.g * 1.2, dustCol.b * 1.2, 0.34, DRAPE, 0, 0);
      decals.spawn(D_GLOW, false, gx, gz, 2.6 * scale, 2.6 * scale, 0, 0.12, 0, 1, 0.6, 0.3, 1.3, DRAPE, 2, 0);
    }
    flash(x + fx_ * 0.5, y + 0.3, z + fz * 0.5, 1, 0.74, 0.44, 3.2 * ss, 7 + 5 * scale, 0.01, 0.065, 58 * scale * scale, 0);
    if (scale >= 2.4) addShake(x, y, z, 0.022 * scale);
  }

  function tracer(ax, ay, az, bx, by, bz, colorHex, heavy) {
    if (disposed || !ok(ax, ay, az) || !ok(bx, by, bz)) return;
    const dx = bx - ax, dy = by - ay, dz = bz - az, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.05) return;
    _c.setHex(colorHex === undefined || colorHex === null ? 0xffc070 : colorHex);
    const speed = heavy ? 185 : 250, len = Math.min(heavy ? 7.5 : 4.6, dist * 0.9), inv = speed / dist;
    // push the hue towards a saturated version of itself; the shader adds the white-hot core
    const m = Math.max(_c.r, _c.g, _c.b, 1e-3), r = Math.pow(_c.r / m, 1.6), g = Math.pow(_c.g / m, 1.6), b = Math.pow(_c.b / m, 1.6);
    streaks.spawn(S_TRACER, ax, ay, az, dx * inv, dy * inv, dz * inv, 0, (dist + len) / speed, 0, 0, heavy ? 0.105 : 0.06, len / speed, r, g, b, heavy ? 7.5 : 5.2, 0, dist);
  }

  function impact(x, y, z, type) {
    if (disposed || !ok(x, y, z)) return;
    if (type === 'water') { splash(x, Math.max(y, waterY), z, 1.5); return; }
    if (type === 'metal') {
      glow(x, y, z, 0.42, 1, 0.86, 0.6, 12, 0.06, 2, 0);
      const n = cnt(6);
      for (let i = 0; i < n; i++) {
        dirHemi(-0.2); const sp = 4 + 13 * rnd();
        streaks.spawn(S_SPARK, x, y, z, dX * sp, dY * sp + 1, dZ * sp, 0, 0.18 + rnd() * 0.4, 1.2, -12, 0.026 + 0.012 * rnd(), 0.035, 1, 0.92, 0.82, 1, 1.25 + 0.3 * rnd(), 0);
      }
      if (rnd() < 0.5 * load) parts.spawn(P_SMOKE, x, y, z, (rnd() - 0.5), 0.5, (rnd() - 0.5), 0, 0.45 + rnd() * 0.3, 0.1, 0.36, 3, 1.5, 0.3, 0.3, 0.3, 0.25, 0, 0, 0, 0, rnd() * TAU, 0);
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
      parts.spawn(P_CLOD, x, y, z, dX * sp, dY * sp, dZ * sp, 0, 2 * dY * sp / 14 + 0.12, 0.03 + rnd() * 0.03, 0.05 + rnd() * 0.03, 0.3, -14, dirtCol.r, dirtCol.g, dirtCol.b, 0.95, 0, 0, 1, 0, rnd() * TAU, 0);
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
      beams.put(0, ax, ay, az, bx, by, bz, pw, bm.seed[i], r, g, b, 0.6, bm.ton[i]);
      beams.put(1, bx, by, bz, bx, by, bz, pw, bm.seed[i], r, g, b, 1.9, bm.ton[i]);
      beams.put(1, ax, ay, az, ax, ay, az, pw * 0.45, bm.seed[i] + 0.37, r, g, b, 0.8, 0);
      if (dt > 0) {
        // the target cooks: molten spatter, a wisp of smoke, light on everything nearby
        let acc = bm.acc[i] + dt * 55 * pw * dens();
        while (acc >= 1) {
          acc -= 1; dirSphere(); const sp = 3 + 9 * rnd();
          streaks.spawn(S_SPARK, bx, by, bz, dX * sp, dY * sp + 1.5, dZ * sp, 0, 0.25 + rnd() * 0.5, 1.4, -11, 0.024 + 0.014 * rnd(), 0.04, 1, 0.9, 0.78, 1, 1.2 + 0.3 * rnd(), 0);
          if (rnd() < 0.16) parts.spawn(P_SMOKE, bx, by, bz, (rnd() - 0.5) * 1.5, 0.6 + rnd(), (rnd() - 0.5) * 1.5, 0, 0.8 + rnd() * 0.7, 0.15, 0.6 + rnd() * 0.4, 2, 1.6, 0.2, 0.2, 0.21, 0.32, 0.6, 5, 0, 0.6, rnd() * TAU, (rnd() - 0.5));
        }
        bm.acc[i] = acc;
      }
      const f = FREE_FLASH + i;
      fl.used[f] = 1; fl.tag[f] = 2; fl.x[f] = bx; fl.y[f] = by; fl.z[f] = bz; fl.r[f] = 0.55 + r * 0.45; fl.g[f] = 0.55 + g * 0.45; fl.b[f] = 0.55 + b * 0.45;
      fl.peak[f] = 2.6 * pw; fl.rad[f] = 16; fl.att[f] = 0.01; fl.dec[f] = 0.06; fl.age[f] = 0.01; fl.cd[f] = 130 * pw;
    }
    beams.flush();
  }

  // ----------------------------------------------------------------------------------------
  // ambient emitters driven by the caller
  // ----------------------------------------------------------------------------------------
  function smokePuff(x, y, z, size, darkness, life, rise) {
    if (disposed || !ok(x, y, z)) return;
    if (load < 1 && rnd() > load) return;
    size = +size > 0 ? +size : 1; darkness = darkness === undefined ? 0.5 : Math.min(1, Math.max(0, +darkness || 0));
    life = (+life > 0 ? +life : 2) * (0.9 + 0.35 * rnd()); rise = rise === undefined ? 1 : +rise || 0;
    const a = 0.62 - 0.57 * darkness, k = 1.1, tint = 0.85 + 0.3 * rnd();
    parts.spawn(P_SMOKE, x + (rnd() - 0.5) * size * 0.25, y, z + (rnd() - 0.5) * size * 0.25, (rnd() - 0.5) * 0.5 * size, rise * 0.7, (rnd() - 0.5) * 0.5 * size, 0, life,
      size * 0.3, size * (0.85 + 0.35 * rnd()), k, rise * k, a * tint * (1 + darkness * 0.08), a * tint, a * tint * (1 - darkness * 0.06), 0.34 + 0.42 * darkness,
      darkness > 0.65 ? 0.5 : 0, 3.5, 0, 0.8, rnd() * TAU, (rnd() - 0.5) * 0.8);
  }

  function fire(x, y, z, size) {
    if (disposed || !ok(x, y, z)) return;
    size = +size > 0 ? +size : 1;
    const ss = Math.sqrt(size), n = cnt(2.2);
    for (let i = 0; i < n; i++) {
      parts.spawn(P_FLAME, x + (rnd() - 0.5) * size * 0.5, y + (rnd() - 0.2) * size * 0.2, z + (rnd() - 0.5) * size * 0.5, (rnd() - 0.5) * 0.5, (1.3 + 1.4 * rnd()) * ss, (rnd() - 0.5) * 0.5, rnd() * 0.16,
        0.5 + 0.45 * rnd(), size * (0.24 + 0.1 * rnd()), size * (0.4 + 0.2 * rnd()), 1, 1.6, 0.05, 0.045, 0.04, 0, 1.3 + 0.22 * rnd(), 1.5 + rnd() * 0.8, 0.9, 1, rnd() * TAU, (rnd() - 0.5) * 2);
    }
    glow(x, y + size * 0.3, z, size * 1.25, 1, 0.5, 0.16, 2.0, 0.32, 1.4, 0);
    if (rnd() < 0.45) streaks.spawn(S_SPARK, x + (rnd() - 0.5) * size * 0.4, y + size * 0.3, z + (rnd() - 0.5) * size * 0.4, (rnd() - 0.5) * 2.5, 2 + 3 * rnd(), (rnd() - 0.5) * 2.5, rnd() * 0.1, 0.7 + rnd() * 0.9, 1.3, 1.6, 0.022 + 0.012 * rnd(), 0.035, 1, 0.9, 0.8, 1, 1.0 + 0.2 * rnd(), 0);
    flashKeep(x, y + size * 0.5, z, 1, 0.52, 0.18, (1.5 + 0.9 * rnd()) * ss, 5 + size * 4, 0.28, 15 * size * size);
  }

  function dust(x, y, z, size, colorHex) {
    if (disposed || !ok(x, y, z)) return;
    if (load < 1 && rnd() > load) return;
    size = +size > 0 ? +size : 1;
    let r = dustCol.r, g = dustCol.g, b = dustCol.b;
    if (colorHex !== undefined && colorHex !== null) { _c.setHex(colorHex); r = _c.r; g = _c.g; b = _c.b; }
    const gh = groundAt(x, z); if (gh < waterY - 0.05) return; if (y < gh) y = gh;
    const n = size > 2.4 ? cnt(2 + size) : 1;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, sp = (0.3 + 0.7 * rnd()) * (size > 2.4 ? size * 0.9 : size * 0.45), k = 1.7, tint = 0.9 + 0.2 * rnd();
      parts.spawn(P_DUST, x + Math.cos(a) * size * 0.2, y + size * 0.22, z + Math.sin(a) * size * 0.2, Math.cos(a) * sp, 0.25 + rnd() * 0.5, Math.sin(a) * sp, 0, (1.2 + 0.9 * rnd()) * (0.8 + 0.15 * size),
        size * 0.28, size * (0.8 + 0.45 * rnd()), k, 0.22 * k, r * tint, g * tint, b * tint, 0.26 + 0.14 * rnd(), 0, 0, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.8);
    }
  }

  function debrisBurst(x, y, z, n, colorHex, power) {
    if (disposed || !ok(x, y, z)) return;
    n = Math.max(0, Math.min(60, n | 0)); power = +power > 0 ? +power : 8;
    _c.setHex(colorHex === undefined || colorHex === null ? 0x4a4a44 : colorHex);
    const k = Math.min(1, 0.45 + 0.55 * dens()), m = Math.max(1, Math.round(n * k));
    let smoking = Math.min(6, 2 + (m >> 2));
    for (let i = 0; i < m; i++) {
      const sh = 0.55 + 0.6 * rnd(), hot = rnd() < 0.4;
      chunk(x, y, z, power * 0.3, power * 1.05, 0.2, 0.12, 0.42, _c.r * sh, _c.g * sh, _c.b * sh, 3.4 + rnd() * 3.2, hot ? 0.9 + rnd() * 0.4 : 0, smoking-- > 0 ? trailKindIdx.debris + 1 : 0);
    }
  }

  function ring(x, y, z, r, colorHex, life) {
    if (disposed || !ok(x, y, z)) return;
    r = +r > 0 ? +r : 2; life = +life > 0 ? +life : 0.8;
    _c.setHex(colorHex === undefined || colorHex === null ? 0x8ccbe8 : colorHex);
    const surf = Math.max(groundAt(x, z), waterY), flat = y - surf > 2.2 ? y : (surf <= waterY ? waterY + 0.03 : DRAPE);
    decals.spawn(D_PULSE, false, x, z, r * 0.1, r, 0, life, 0, _c.r, _c.g, _c.b, 3.0, flat, Math.min(0.42, 0.09 + r * 0.02), 0);
  }

  function wake(x, z, yaw, size) {
    if (disposed || !(x === x && z === z)) return;
    size = +size > 0 ? +size : 2; yaw = +yaw || 0;
    const sx = Math.sin(yaw), cz = Math.cos(yaw), bx = x - sx * size * 0.85, bz = z - cz * size * 0.85;
    decals.spawn(D_FOAM, false, bx, bz, size * 0.34, size * 1.15, 0, 3.0 + rnd(), yaw + rnd() * 0.6, 0.86, 0.9, 0.93, 0.6, waterY + 0.02, 0, 0);
    if (rnd() < 0.55 * load) {
      const s = rnd() < 0.5 ? 1 : -1, fx_ = x + sx * size * 0.8 + cz * s * size * 0.25, fz = z + cz * size * 0.8 - sx * s * size * 0.25;
      parts.spawn(P_MIST, fx_, waterY + 0.15, fz, cz * s * 1.6 - sx * 0.5, 1.1 + rnd(), -sx * s * 1.6 - cz * 0.5, 0, 0.6 + rnd() * 0.4, size * 0.1, size * 0.3, 1.5, -5, 0.85, 0.9, 0.93, 0.4, 0, 0, 0, 0, rnd() * TAU, 0);
    }
  }

  function trail(kind) {
    if (disposed) return { add() {}, end() {} };
    return ribbons.handle(trailKindIdx[kind] === undefined ? 'missile' : kind);
  }

  // ----------------------------------------------------------------------------------------
  // per frame
  // ----------------------------------------------------------------------------------------
  const head = { x: 0, y: 0, z: 0 };
  function update(dt, camera) {
    if (disposed) return;
    dt = dt > 0 ? (dt > 0.1 ? 0.1 : dt) : 0;
    time += dt;
    if (time > 1500) rebase(1000);
    common.uTime.value = time; common.uGain.value = config.emissive;
    parts.time = streaks.time = ribbons.time = decals.time = time;
    if (camera) { const e = camera.matrixWorld.elements; camX = e[12]; camY = e[13]; camZ = e[14]; }
    if ((probeTimer -= dt) <= 0 || lightsScanned < 0) { probeTimer = 0.25; probeScene(); }
    shakeAmt *= Math.exp(-dt * 4.2); if (shakeAmt < 0.002) shakeAmt = 0;

    // pool pressure -> emission density
    if ((loadTimer += dt) >= 0.5) {
      let l = 1;
      for (let i = 0; i < 3; i++) {
        const ring = parts.rings[i], rate = (ring.total - lastTotals[i]) / loadTimer; lastTotals[i] = ring.total;
        const cycle = ring.size / Math.max(rate, 1), want = i === 0 ? 1.1 : i === 1 ? 3.6 : 8.5;
        if (cycle < want) l = Math.min(l, cycle / want);
      }
      load += (Math.max(0.3, l) - load) * (l < load ? 0.7 : 0.25);
      loadTimer = 0;
    }

    debris.update(dt);
    updateBeams(dt);
    // engine glows ride the trail heads
    if (ribbons.activeCount > 0) {
      const T = ribbons.maxTrails;
      for (let i = 0; i < T; i++) {
        if (!ribbons.active[i]) continue;
        const hg = headGlowByIdx[ribbons.kind[i]];
        if (hg && ribbons.headInto(i, head)) {
          const f = 0.86 + 0.28 * rnd();
          streaks.dot(head.x, head.y, head.z, hg[0] * f, hg[1], hg[2], hg[3], hg[4] * f);
        }
      }
    }
    updateFlashes(dt);
    decals.flush(); parts.flush(); ribbons.flush(); streaks.flush();
  }

  function rebase(d) {
    time -= d;
    parts.rebase(d); streaks.rebase(d); ribbons.rebase(d); decals.rebase(d);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(root);
    for (const l of lights) { root.remove(l); if (l.dispose) l.dispose(); }
    decals.dispose(); debris.dispose(); parts.dispose(); ribbons.dispose(); streaks.dispose(); beams.dispose();
    noiseTex.dispose(); hf.tex.dispose();
    parts.mesh.onBeforeRender = () => {};
    common.uNoise.value = null; common.uHTex.value = null;
  }

  return {
    explosion, intercept, muzzle, tracer, impact, laser, smokePuff, fire, dust, trail,
    debris: debrisBurst, ring, wake,
    shake: () => shakeAmt * config.shake,
    update, dispose,
    // extras
    flash: (x, y, z, colorHex, intensity, radius, seconds) => { if (disposed || !ok(x, y, z)) return; _c.setHex(colorHex === undefined ? 0xffffff : colorHex); const i = +intensity > 0 ? +intensity : 4, r = +radius > 0 ? +radius : 20; glow(x, y, z, r * 0.25, _c.r, _c.g, _c.b, i * 4, Math.max(0.08, (+seconds || 0.3) * 0.5), 2, 0); flash(x, y, z, _c.r, _c.g, _c.b, i, r, 0.02, +seconds > 0 ? +seconds : 0.3, i * r * r * 0.5, 0); },
    paraFlash: (x, y, z) => { if (disposed || !ok(x, y, z)) return; glow(x, y, z, 1.2, 0.8, 0.9, 1, 6, 0.25, 2, 0); },
    setWind: (wx, wz) => { common.uWind.value.set(+wx || 0, 0, +wz || 0); },
    config,
    stats: () => ({
      quality: TIERS[quality] ? quality : 'high', time, load, drawCalls: 6, lights: lights.length,
      particles: parts.count, streaks: streaks.count, ribbonSpans: ribbons.array.length / 20, decals: decals.count,
      debris: debris.count, trails: ribbons.activeCount, heightStep: hf.step, heightBakeMs: hf.bakeMs,
    }),
    group: root,
  };
}
