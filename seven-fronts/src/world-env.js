// Look-development data: light rigs per time of day, weather modifiers, biome palettes and per-mission grades.
// Pure data + tiny helpers (no three.js) so the CPU terrain generator can share it.

const D2R = Math.PI / 180;
// azimuth clockwise from north (-z); x east, z south, y up. Returns the direction TOWARDS the light.
export function dirFromAzEl(azDeg, elDeg) {
  const az = azDeg * D2R, el = elDeg * D2R;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
}

// All colours are LINEAR rgb triplets (scene-referred). Intensities follow daylight ratios: on clear noon ground the sun delivers
// about five times the light of the sky, so shadows are deep and blue and lit surfaces carry the picture; hemiGround (the light
// bounced back up by the land) is derived from the biome palette in envFor. The view transform is AgX (world-post.js) with a
// natural exposure: sunlit mid-albedo ground lands about a stop above mid grey.
const TIMES = {
  day: {
    az: 228, el: 47,
    sun: [1.0, 0.895, 0.715], sunI: 6.0,
    skyTop: [0.10, 0.30, 0.80], skyHorizon: [0.50, 0.70, 0.94], ground: [0.42, 0.36, 0.28],
    hemiSky: [0.46, 0.66, 1.0], hemiGround: [0.9, 0.75, 0.45], hemiI: 1.0,
    haze: [0.60, 0.75, 0.93], hazeSun: [1.0, 0.88, 0.70],
    fogDensity: 0.0007, fogHeight: 0.045, fogBase: 0.0, fogMax: 0.86,
    cloud: 0.32, cloudCover: 0.45, stars: 0, glow: 1.25, bloom: 0.07,
    shadowI: 0.92, exposure: 1.02, bounce: 0.85,
    grade: { lift: [0.0, 0.0, 0.002], gain: [1.01, 1.0, 0.985], sat: 1.38, contrast: 1.38, vig: 0.05 },
    water: { deep: [0.004, 0.05, 0.135], shallow: [0.02, 0.27, 0.31], foam: [0.92, 0.94, 0.95], bed: 1, amp: 0.42 }, fow: [0.9, 0.64, 0.3],
    envI: 0.85, land: 0.75,
    unit: { gain: 1.0, rim: [0, 0, 0] }, lights: 0,
  },
  dusk: {
    az: 264, el: 16,
    sun: [1.0, 0.66, 0.36], sunI: 6.6,     // golden hour: the camera opens up, so flat ground stays as bright as at noon
    skyTop: [0.13, 0.20, 0.46], skyHorizon: [0.98, 0.52, 0.30], ground: [0.26, 0.20, 0.18],
    hemiSky: [0.42, 0.55, 0.88], hemiGround: [0.5, 0.36, 0.3], hemiI: 0.98, bloom: 0.1,
    haze: [0.78, 0.58, 0.44], hazeSun: [1.0, 0.60, 0.26],
    fogDensity: 0.0011, fogHeight: 0.06, fogBase: 0.0, fogMax: 0.9,
    cloud: 0.36, cloudCover: 0.5, stars: 0.12, glow: 1.9,
    shadowI: 0.93, exposure: 1.44, bounce: 0.9,
    grade: { lift: [0.002, 0.0, 0.006], gain: [1.05, 0.995, 0.92], sat: 1.28, contrast: 1.33, vig: 0.08 },
    water: { deep: [0.010, 0.040, 0.115], shallow: [0.035, 0.17, 0.22], foam: [0.84, 0.74, 0.68], bed: 0.8, amp: 0.34 }, fow: [0.88, 0.62, 0.3],
    envI: 0.9, land: 0.7,
    unit: { gain: 1.2, rim: [0.46, 0.60, 0.92] }, lights: 0.5,
  },
  night: {
    az: 312, el: 44,                       // the moon stands behind the scene: lit tops, shadows thrown towards the eye
    sun: [0.54, 0.72, 1.0], sunI: 1.55,    // the moon: dim, cool, soft shadows; lamps and windows carry the colour
    skyTop: [0.006, 0.011, 0.03], skyHorizon: [0.022, 0.036, 0.075], ground: [0.01, 0.014, 0.022],
    hemiSky: [0.17, 0.32, 0.82], hemiGround: [0.05, 0.065, 0.11], hemiI: 0.56, bloom: 0.17,
    haze: [0.024, 0.04, 0.08], hazeSun: [0.07, 0.10, 0.17],
    fogDensity: 0.0017, fogHeight: 0.06, fogBase: 0.0, fogMax: 0.9,
    cloud: 0.3, cloudCover: 0.45, stars: 1.0, glow: 3.2,
    shadowI: 0.88, exposure: 1.35, bounce: 0.6,
    grade: { lift: [0.0, 0.002, 0.008], gain: [0.97, 1.0, 1.05], sat: 1.12, contrast: 1.14, vig: 0.2 },
    water: { deep: [0.004, 0.012, 0.03], shallow: [0.012, 0.035, 0.05], foam: [0.42, 0.5, 0.62], bed: 0.25, amp: 0.22 }, fow: [0.6, 0.32, 0.6],
    envI: 0.8, land: 0.6,
    unit: { gain: 2.1, rim: [0.55, 0.68, 0.95] }, lights: 1,
  },
};

// multiplicative / override tweaks by weather
const WEATHER = {
  rain: {
    sunMul: 0.2, sunTint: [0.95, 0.97, 1.0], hemiMul: 2.0, hemiTint: [1.4, 1.12, 0.86],
    haze: [0.47, 0.53, 0.60], hazeSun: [0.60, 0.64, 0.68], fogDensityMul: 2.0, fogHeightMul: 1.5,
    skyTop: [0.28, 0.32, 0.38], skyHorizon: [0.50, 0.55, 0.60],
    cloud: 0.25, cloudCover: 0.8, shadowI: 0.7, wet: 1.0, exposureMul: 1.45,
    unitGain: 1.34, unitRim: [0.52, 0.57, 0.64], lights: 0.3,
    grade: { lift: [0.0, 0.002, 0.006], gain: [0.97, 1.0, 1.03], sat: 0.92, contrast: 1.08, vig: 0.18 },
  },
  sand: {
    sunMul: 0.84, sunTint: [1.0, 0.86, 0.64], hemiMul: 1.05, hemiTint: [1.0, 0.86, 0.66],
    haze: [0.80, 0.63, 0.41], hazeSun: [1.0, 0.80, 0.50], fogDensityMul: 1.35, fogHeightMul: 1.4,
    skyTop: [0.60, 0.52, 0.38], skyHorizon: [0.84, 0.68, 0.45],
    cloud: 0.07, cloudCover: 0.3, shadowI: 0.92, wet: 0, exposureMul: 1.14,
    grade: { lift: [0.008, 0.004, 0.0], gain: [1.04, 0.995, 0.9], sat: 1.05, contrast: 1.26, vig: 0.12 },
  },
};

// Biome palettes: LINEAR albedo targets of the land (what a grey card would measure, not what looks nice on a flat fill).
// The ground shader multiplies a scan normalised to mean 1 by these, so they set the colour of whole fields and hillsides.
// alt = the biome's second kind of open ground (see SCANS in world-ground.js), arid = the same palette where a region map says desert.
const CROPS_MED = [[0.062, 0.115, 0.027], [0.185, 0.122, 0.07], [0.43, 0.35, 0.165], [0.045, 0.088, 0.028], [0.26, 0.22, 0.115], [0.05, 0.105, 0.028]];
export const BIOME_LOOK = {
  // north-western Negev: loess fields, dry grass, pale sandy tracks
  steppe: {
    lush: [0.074, 0.112, 0.032], dry: [0.285, 0.24, 0.128], soil: [0.225, 0.158, 0.094], sand: [0.50, 0.41, 0.27],
    gravel: [0.32, 0.275, 0.205], rock: [0.36, 0.32, 0.25], rock2: [0.45, 0.40, 0.31], track: [0.40, 0.33, 0.22], alt: [0.36, 0.295, 0.195],
    snow: 99, strata: 0.25, crops: CROPS_MED,
    rockTint: [0.92, 0.84, 0.70], treeTint: [0.95, 1.0, 0.82], bushTint: [1.0, 0.97, 0.72],
  },
  // Galilee / south Lebanon: terra rossa, limestone, garrigue
  green: {
    lush: [0.06, 0.105, 0.028], dry: [0.20, 0.19, 0.085], soil: [0.21, 0.115, 0.066], sand: [0.46, 0.38, 0.25],
    gravel: [0.33, 0.30, 0.245], rock: [0.37, 0.355, 0.31], rock2: [0.48, 0.455, 0.385], track: [0.34, 0.26, 0.17], alt: [0.27, 0.25, 0.17],
    snow: 99, strata: 0.3, crops: [[0.055, 0.115, 0.026], [0.19, 0.105, 0.06], [0.38, 0.32, 0.13], [0.04, 0.085, 0.026], [0.18, 0.2, 0.075], [0.045, 0.1, 0.026]],
    rockTint: [1.0, 0.98, 0.9], treeTint: [0.9, 1.0, 0.85], bushTint: [0.88, 1.0, 0.75],
  },
  // Golan / Hauran: black basalt, dark soil, straw-yellow grass
  basalt: {
    lush: [0.085, 0.118, 0.036], dry: [0.30, 0.265, 0.12], soil: [0.125, 0.092, 0.066], sand: [0.28, 0.235, 0.17],
    gravel: [0.115, 0.108, 0.10], rock: [0.07, 0.068, 0.07], rock2: [0.125, 0.115, 0.108], track: [0.19, 0.152, 0.112], alt: [0.105, 0.098, 0.092],
    snow: 99, strata: 0.15, crops: [[0.07, 0.12, 0.03], [0.12, 0.085, 0.06], [0.36, 0.31, 0.13], [0.05, 0.09, 0.03], [0.24, 0.225, 0.1], [0.055, 0.105, 0.03]],
    rockTint: [0.42, 0.41, 0.43], treeTint: [0.86, 0.96, 0.8], bushTint: [0.9, 0.95, 0.7],
  },
  // Mesopotamian plain: pale alluvium, cracked mud flats, sand sheets
  desert: {
    lush: [0.115, 0.14, 0.048], dry: [0.42, 0.345, 0.225], soil: [0.37, 0.285, 0.18], sand: [0.56, 0.44, 0.275],
    gravel: [0.39, 0.32, 0.225], rock: [0.40, 0.31, 0.21], rock2: [0.52, 0.41, 0.27], track: [0.50, 0.40, 0.265], alt: [0.46, 0.385, 0.265],
    snow: 99, strata: 0.55, crops: [[0.07, 0.125, 0.03], [0.30, 0.225, 0.14], [0.46, 0.38, 0.19], [0.055, 0.1, 0.03], [0.34, 0.29, 0.16], [0.06, 0.11, 0.03]],
    rockTint: [1.0, 0.80, 0.56], treeTint: [0.92, 0.95, 0.70], bushTint: [1.0, 0.92, 0.62],
  },
  // Red Sea coast: red sandstone, dark volcanics, pale sand
  redsand: {
    lush: [0.11, 0.13, 0.045], dry: [0.38, 0.29, 0.19], soil: [0.33, 0.215, 0.14], sand: [0.52, 0.40, 0.27],
    gravel: [0.34, 0.25, 0.18], rock: [0.31, 0.19, 0.13], rock2: [0.43, 0.27, 0.175], track: [0.45, 0.335, 0.225], alt: [0.29, 0.205, 0.15],
    snow: 99, strata: 0.6, crops: [[0.07, 0.125, 0.03], [0.30, 0.19, 0.115], [0.45, 0.36, 0.17], [0.055, 0.1, 0.03], [0.32, 0.26, 0.14], [0.06, 0.11, 0.03]],
    rockTint: [1.0, 0.62, 0.44], treeTint: [0.95, 0.98, 0.74], bushTint: [1.0, 0.9, 0.62],
  },
  // coastal plain: hamra loam, citrus green, dunes, kurkar
  coast: {
    lush: [0.062, 0.108, 0.03], dry: [0.24, 0.215, 0.10], soil: [0.25, 0.15, 0.085], sand: [0.64, 0.455, 0.225],
    gravel: [0.33, 0.29, 0.225], rock: [0.36, 0.32, 0.25], rock2: [0.44, 0.39, 0.30], track: [0.38, 0.30, 0.195], alt: [0.30, 0.25, 0.165],
    snow: 99, strata: 0.2, crops: CROPS_MED,
    rockTint: [0.9, 0.84, 0.72], treeTint: [0.9, 1.0, 0.85], bushTint: [0.9, 1.0, 0.78],
  },
  // "Land of Israel in miniature": Mediterranean palette, drifting to the arid one where the region map says desert
  isr: {
    lush: [0.062, 0.108, 0.03], dry: [0.26, 0.225, 0.105], soil: [0.235, 0.14, 0.08], sand: [0.64, 0.455, 0.225],
    gravel: [0.34, 0.31, 0.25], rock: [0.38, 0.36, 0.305], rock2: [0.49, 0.455, 0.375], track: [0.40, 0.32, 0.21], alt: [0.31, 0.285, 0.215],
    arid: { dry: [0.43, 0.355, 0.235], soil: [0.40, 0.315, 0.205], gravel: [0.40, 0.335, 0.245], rock: [0.42, 0.345, 0.25], rock2: [0.53, 0.43, 0.305], track: [0.49, 0.405, 0.275], alt: [0.39, 0.325, 0.24] },
    snow: 1.35, strata: 0.35, crops: CROPS_MED,
    rockTint: [0.95, 0.9, 0.78], treeTint: [0.92, 1.0, 0.84], bushTint: [0.95, 1.0, 0.75],
  },
  // high arid ranges: bare grey-tan rock, scree, snow on the summits
  mount: {
    lush: [0.10, 0.118, 0.048], dry: [0.30, 0.255, 0.155], soil: [0.26, 0.20, 0.14], sand: [0.42, 0.355, 0.26],
    gravel: [0.30, 0.275, 0.24], rock: [0.265, 0.24, 0.215], rock2: [0.40, 0.355, 0.31], track: [0.37, 0.30, 0.22], alt: [0.31, 0.28, 0.245],
    snow: 0.64, strata: 0.45, crops: [[0.07, 0.12, 0.032], [0.24, 0.185, 0.12], [0.40, 0.34, 0.16], [0.05, 0.095, 0.03], [0.26, 0.24, 0.115], [0.055, 0.105, 0.03]],
    rockTint: [0.78, 0.74, 0.70], treeTint: [0.82, 0.92, 0.80], bushTint: [0.95, 0.95, 0.72],
  },
};

// One gain on the mineral ground of every biome (soil, sand, rock, stubble; living green keeps its value). The palettes above were
// tuned by eye while a fault in the occlusion pass shaded open ground by about a third; this keeps that balance, with buildings
// and vehicles reading a little lighter than the land they stand on, now that open ground is no longer darkened.
const MINERAL = 0.8;
{
  const seen = new Set(), lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sc = (c, always) => { if (!Array.isArray(c) || c.length !== 3 || seen.has(c)) return; seen.add(c); if (always || lum(c) > 0.13) for (let i = 0; i < 3; i++) c[i] = Math.round(c[i] * MINERAL * 1000) / 1000; };
  const KEYS = ['dry', 'soil', 'sand', 'gravel', 'rock', 'rock2', 'track', 'alt'];
  for (const k in BIOME_LOOK) {
    const L = BIOME_LOOK[k];
    for (const n of KEYS) sc(L[n], true);
    if (L.arid) for (const n of KEYS) sc(L.arid[n], true);
    if (L.crops) for (const c of L.crops) sc(c, false);
  }
}

const MISSION_TWEAK = {
  // id: partial overrides merged on top (after weather)
  isr: { sun: [1.0, 0.875, 0.67], sunI: 6.5, hemiSky: [0.42, 0.63, 1.04], hemiI: 0.8, bounce: 0.7, shadowI: 0.96, land: 0.5, exposure: 1.09,
    grade: { lift: [0.002, 0.003, 0.007], gain: [1.012, 1.0, 0.985], sat: 1.3, contrast: 1.46, vig: 0.05 } },
  gaza: { shade: [0.95, 1.0, 1.07], light: [1.035, 1.0, 0.945], az: 232, el: 49, sun: [1.0, 0.875, 0.67], sunI: 6.5, hemiSky: [0.42, 0.63, 1.04], hemiI: 0.8, bounce: 0.7, shadowI: 0.96, land: 0.5, exposure: 1.09,
    grade: { lift: [0.002, 0.003, 0.007], gain: [1.012, 1.0, 0.985], sat: 1.3, contrast: 1.46, vig: 0.05 } },
  leb: { shade: [0.93, 1.02, 1.05], az: 256, el: 21 },
  // the shower is passing: a low warm sun under broken cloud, wet ground, cool shade
  syr: { shade: [0.94, 0.99, 1.08], light: [1.03, 1.0, 0.95], az: 252, el: 19, sun: [1.0, 0.76, 0.50], sunI: 4.8, hemiSky: [0.50, 0.66, 1.0], hemiI: 1.15, haze: [0.52, 0.57, 0.66], hazeSun: [1.0, 0.76, 0.52], fogDensity: 0.0009,
    skyTop: [0.17, 0.27, 0.46], skyHorizon: [0.80, 0.66, 0.54], cloud: 0.42, cloudCover: 0.5, shadowI: 0.92, exposure: 1.7, land: 1.0,
    grade: { lift: [0.0, 0.0, 0.004], gain: [1.02, 1.0, 0.975], sat: 1.26, contrast: 1.3, vig: 0.08 } },
  irq: { shade: [1.03, 0.99, 0.95], light: [1.03, 1.0, 0.94], az: 236, el: 40 },
  yem: { shade: [0.95, 0.98, 1.08], light: [1.04, 1.0, 0.95], az: 268, el: 15, sun: [1.0, 0.64, 0.38], hazeSun: [1.0, 0.56, 0.26] },
  home: { shade: [0.88, 0.99, 1.12], light: [1.06, 1.0, 0.92], az: 318, el: 46 },
  irn: { shade: [0.86, 0.98, 1.14], light: [1.06, 1.0, 0.92], az: 38, el: 42, sunI: 1.6 },
};

function mul3(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
// the environment of the world being built (createWorld is synchronous: envFor runs first, the material factories read it)
let last = null;
export function lastEnv() { return last; }

export function envFor(mission) { return last = envAt(mission, mission.time); }
/** The environment of a mission at another time of day than its own. */
export function envAt(mission, time) {
  const t = TIMES[time] || TIMES.day;
  const e = JSON.parse(JSON.stringify(t));
  e.time = TIMES[time] ? time : 'day';
  e.weather = WEATHER[mission.weather] ? mission.weather : 'clear';
  e.wet = 0; e.shade = { day: [0.96, 1, 1.06], dusk: [0.92, 0.98, 1.12], night: [0.88, 0.99, 1.12] }[e.time]; e.light = { day: [1.02, 1, 0.965], dusk: [1.04, 1, 0.94], night: [1.06, 1, 0.92] }[e.time];
  const w = WEATHER[mission.weather];
  if (w) {
    e.sunI *= w.sunMul; e.sun = mul3(e.sun, w.sunTint);
    e.hemiI *= w.hemiMul; e.hemiSky = mul3(e.hemiSky, w.hemiTint); e.hemiGround = mul3(e.hemiGround, w.hemiTint);
    e.haze = w.haze; e.hazeSun = w.hazeSun; e.fogDensity *= w.fogDensityMul; e.fogHeight *= w.fogHeightMul;
    e.skyTop = w.skyTop; e.skyHorizon = w.skyHorizon;
    e.cloud = w.cloud; e.cloudCover = w.cloudCover; e.shadowI = w.shadowI; e.wet = w.wet;
    e.grade = w.grade; e.exposure *= w.exposureMul || 1;
    e.unit = { gain: e.unit.gain * (w.unitGain || 1), rim: e.unit.rim.map((v, i) => Math.max(v, (w.unitRim || [0, 0, 0])[i])) };
    e.lights = Math.max(e.lights, w.lights || 0);
  }
  const tw = MISSION_TWEAK[mission.id];
  if (tw && (time === mission.time || !(mission.cycle && time !== 'day'))) for (const k in tw) e[k] = tw[k];
  e.sunDir = dirFromAzEl(e.az, e.el);
  const bk = mission.geo ? 'isr' : mission.biome;
  e.look = BIOME_LOOK[bk] || BIOME_LOOK.steppe;
  e.biome = BIOME_LOOK[bk] ? bk : 'steppe';
  // light bounced back up by the land: mean ground albedo x everything that reaches the ground
  {
    const L = e.look, sinEl = Math.sin(e.el * D2R), k = (e.bounce || 0.8) / e.hemiI;
    e.hemiGround = [0, 1, 2].map((i) => (L.dry[i] * 1.2 + L.soil[i] + L.track[i] + L.lush[i] * 0.6) / 3.8 * (e.sunI * e.sun[i] * sinEl * (1 - 0.5 * e.cloud * e.cloudCover) + e.hemiI * e.hemiSky[i]) * k);
  }
  return e;
}
