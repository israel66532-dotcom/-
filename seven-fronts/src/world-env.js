// Look-development data: light rigs per time of day, weather modifiers, biome palettes and per-mission grades.
// Pure data + tiny helpers (no three.js) so the CPU terrain generator can share it.

const D2R = Math.PI / 180;
// azimuth clockwise from north (-z); x east, z south, y up. Returns the direction TOWARDS the light.
export function dirFromAzEl(azDeg, elDeg) {
  const az = azDeg * D2R, el = elDeg * D2R;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
}

// All colours are LINEAR rgb triplets (scene-referred). Light intensities are tuned for ACES with exposure 1.
const TIMES = {
  day: {
    az: 228, el: 47,
    sun: [1.0, 0.925, 0.80], sunI: 3.25,
    skyTop: [0.20, 0.42, 0.80], skyHorizon: [0.62, 0.76, 0.90], ground: [0.42, 0.36, 0.28],
    hemiSky: [0.52, 0.70, 1.0], hemiGround: [0.52, 0.44, 0.33], hemiI: 1.05,
    haze: [0.62, 0.74, 0.88], hazeSun: [1.0, 0.86, 0.66],
    fogDensity: 0.0016, fogHeight: 0.045, fogBase: 0.0, fogMax: 0.86,
    cloud: 0.42, cloudCover: 0.47, stars: 0, glow: 1.25,
    shadowI: 0.92, exposure: 1.1,
    grade: { lift: [0.0, 0.0, 0.004], gain: [1.02, 1.0, 0.975], sat: 1.1, contrast: 1.05, vig: 0.24 },
    water: { deep: [0.012, 0.105, 0.20], shallow: [0.07, 0.42, 0.44], foam: [0.95, 0.97, 1.0] },
    envI: 0.85,
  },
  dusk: {
    az: 264, el: 13.5,
    sun: [1.0, 0.58, 0.28], sunI: 4.3,
    skyTop: [0.13, 0.20, 0.46], skyHorizon: [0.98, 0.52, 0.30], ground: [0.26, 0.20, 0.18],
    hemiSky: [0.46, 0.52, 0.90], hemiGround: [0.52, 0.36, 0.30], hemiI: 1.3,
    haze: [0.72, 0.52, 0.48], hazeSun: [1.0, 0.56, 0.24],
    fogDensity: 0.0021, fogHeight: 0.06, fogBase: 0.0, fogMax: 0.9,
    cloud: 0.36, cloudCover: 0.5, stars: 0.12, glow: 1.9,
    shadowI: 0.9, exposure: 1.0,
    grade: { lift: [0.006, 0.0, 0.012], gain: [1.05, 0.99, 0.93], sat: 1.1, contrast: 1.06, vig: 0.3 },
    water: { deep: [0.02, 0.07, 0.16], shallow: [0.10, 0.30, 0.36], foam: [1.0, 0.86, 0.78] },
    envI: 0.9,
  },
  night: {
    az: 152, el: 50,
    sun: [0.56, 0.72, 1.0], sunI: 2.5,   // the moon: readable, clearly blue
    skyTop: [0.012, 0.022, 0.058], skyHorizon: [0.045, 0.075, 0.15], ground: [0.02, 0.028, 0.045],
    hemiSky: [0.22, 0.36, 0.72], hemiGround: [0.11, 0.15, 0.26], hemiI: 1.4,
    haze: [0.05, 0.085, 0.165], hazeSun: [0.14, 0.2, 0.34],
    fogDensity: 0.0017, fogHeight: 0.06, fogBase: 0.0, fogMax: 0.9,
    cloud: 0.3, cloudCover: 0.45, stars: 1.0, glow: 3.2,
    shadowI: 0.85, exposure: 1.0,
    grade: { lift: [0.0, 0.004, 0.016], gain: [0.95, 1.0, 1.1], sat: 0.98, contrast: 1.03, vig: 0.36 },
    water: { deep: [0.006, 0.018, 0.045], shallow: [0.02, 0.07, 0.11], foam: [0.6, 0.72, 0.9] },
    envI: 0.8,
  },
};

// multiplicative / override tweaks by weather
const WEATHER = {
  rain: {
    sunMul: 0.8, sunTint: [0.92, 0.95, 1.0], hemiMul: 2.0, hemiTint: [0.86, 0.92, 1.0],
    haze: [0.47, 0.53, 0.60], hazeSun: [0.60, 0.64, 0.68], fogDensityMul: 2.0, fogHeightMul: 1.5,
    skyTop: [0.28, 0.32, 0.38], skyHorizon: [0.50, 0.55, 0.60],
    cloud: 0.25, cloudCover: 0.8, shadowI: 0.62, wet: 1.0,
    grade: { lift: [0.0, 0.004, 0.01], gain: [0.96, 1.0, 1.04], sat: 0.84, contrast: 1.04, vig: 0.32 },
  },
  sand: {
    sunMul: 0.74, sunTint: [1.0, 0.86, 0.64], hemiMul: 1.08, hemiTint: [1.0, 0.88, 0.70],
    haze: [0.80, 0.63, 0.41], hazeSun: [1.0, 0.80, 0.50], fogDensityMul: 1.9, fogHeightMul: 1.6,
    skyTop: [0.60, 0.52, 0.38], skyHorizon: [0.84, 0.68, 0.45],
    cloud: 0.07, cloudCover: 0.3, shadowI: 0.72, wet: 0,
    grade: { lift: [0.012, 0.006, 0.0], gain: [1.06, 0.99, 0.88], sat: 0.9, contrast: 0.98, vig: 0.3 },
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
    lush: [0.11, 0.13, 0.045], dry: [0.40, 0.29, 0.18], soil: [0.36, 0.215, 0.13], sand: [0.55, 0.40, 0.25],
    gravel: [0.36, 0.245, 0.17], rock: [0.33, 0.175, 0.115], rock2: [0.46, 0.265, 0.16], track: [0.47, 0.335, 0.215], alt: [0.30, 0.20, 0.145],
    snow: 99, strata: 0.6, crops: [[0.07, 0.125, 0.03], [0.30, 0.19, 0.115], [0.45, 0.36, 0.17], [0.055, 0.1, 0.03], [0.32, 0.26, 0.14], [0.06, 0.11, 0.03]],
    rockTint: [1.0, 0.62, 0.44], treeTint: [0.95, 0.98, 0.74], bushTint: [1.0, 0.9, 0.62],
  },
  // coastal plain: hamra loam, citrus green, dunes, kurkar
  coast: {
    lush: [0.062, 0.108, 0.03], dry: [0.24, 0.215, 0.10], soil: [0.25, 0.15, 0.085], sand: [0.52, 0.43, 0.285],
    gravel: [0.33, 0.29, 0.225], rock: [0.36, 0.32, 0.25], rock2: [0.44, 0.39, 0.30], track: [0.38, 0.30, 0.195], alt: [0.30, 0.25, 0.165],
    snow: 99, strata: 0.2, crops: CROPS_MED,
    rockTint: [0.9, 0.84, 0.72], treeTint: [0.9, 1.0, 0.85], bushTint: [0.9, 1.0, 0.78],
  },
  // "Land of Israel in miniature": Mediterranean palette, drifting to the arid one where the region map says desert
  isr: {
    lush: [0.062, 0.108, 0.03], dry: [0.26, 0.225, 0.105], soil: [0.235, 0.14, 0.08], sand: [0.52, 0.43, 0.285],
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

const MISSION_TWEAK = {
  // id: partial overrides merged on top (after weather)
  gaza: { az: 232, el: 49 },
  leb: { az: 262, el: 14.5 },
  syr: { az: 205, el: 44 },
  irq: { az: 236, el: 40 },
  yem: { az: 268, el: 12.5, sun: [1.0, 0.50, 0.22], hazeSun: [1.0, 0.50, 0.2] },
  home: { az: 150, el: 52 },
  irn: { az: 208, el: 46, sunI: 1.12 },
};

function mul3(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
// the environment of the world being built (createWorld is synchronous: envFor runs first, the material factories read it)
let last = null;
export function lastEnv() { return last; }

export function envFor(mission) {
  const t = TIMES[mission.time] || TIMES.day;
  const e = JSON.parse(JSON.stringify(t));
  e.time = TIMES[mission.time] ? mission.time : 'day';
  e.weather = WEATHER[mission.weather] ? mission.weather : 'clear';
  e.wet = 0;
  const w = WEATHER[mission.weather];
  if (w) {
    e.sunI *= w.sunMul; e.sun = mul3(e.sun, w.sunTint);
    e.hemiI *= w.hemiMul; e.hemiSky = mul3(e.hemiSky, w.hemiTint); e.hemiGround = mul3(e.hemiGround, w.hemiTint);
    e.haze = w.haze; e.hazeSun = w.hazeSun; e.fogDensity *= w.fogDensityMul; e.fogHeight *= w.fogHeightMul;
    e.skyTop = w.skyTop; e.skyHorizon = w.skyHorizon;
    e.cloud = w.cloud; e.cloudCover = w.cloudCover; e.shadowI = w.shadowI; e.wet = w.wet;
    e.grade = w.grade;
  }
  const tw = MISSION_TWEAK[mission.id];
  if (tw) for (const k in tw) e[k] = tw[k];
  e.sunDir = dirFromAzEl(e.az, e.el);
  const bk = mission.geo ? 'isr' : mission.biome;
  e.look = BIOME_LOOK[bk] || BIOME_LOOK.steppe;
  e.biome = BIOME_LOOK[bk] ? bk : 'steppe';
  last = e;
  return e;
}
