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
    shadowI: 0.92, exposure: 1.0,
    grade: { lift: [0.0, 0.0, 0.004], gain: [1.02, 1.0, 0.975], sat: 1.06, contrast: 1.045, vig: 0.24 },
    water: { deep: [0.012, 0.105, 0.20], shallow: [0.07, 0.42, 0.44], foam: [0.95, 0.97, 1.0] },
    envI: 0.85,
  },
  dusk: {
    az: 264, el: 13.5,
    sun: [1.0, 0.56, 0.26], sunI: 3.6,
    skyTop: [0.13, 0.20, 0.46], skyHorizon: [0.98, 0.52, 0.30], ground: [0.26, 0.20, 0.18],
    hemiSky: [0.42, 0.48, 0.86], hemiGround: [0.50, 0.33, 0.27], hemiI: 0.92,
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
    sun: [0.60, 0.74, 1.0], sunI: 1.05,   // the moon: readable, clearly blue
    skyTop: [0.012, 0.022, 0.058], skyHorizon: [0.045, 0.075, 0.15], ground: [0.02, 0.028, 0.045],
    hemiSky: [0.20, 0.33, 0.66], hemiGround: [0.10, 0.13, 0.22], hemiI: 0.62,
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
    sunMul: 0.42, sunTint: [0.86, 0.92, 1.0], hemiMul: 1.12, hemiTint: [0.86, 0.92, 1.0],
    haze: [0.47, 0.53, 0.60], hazeSun: [0.60, 0.64, 0.68], fogDensityMul: 2.0, fogHeightMul: 1.5,
    skyTop: [0.28, 0.32, 0.38], skyHorizon: [0.50, 0.55, 0.60],
    cloud: 0.25, cloudCover: 0.8, shadowI: 0.62, wet: 1.0,
    grade: { lift: [0.0, 0.004, 0.01], gain: [0.96, 1.0, 1.04], sat: 0.84, contrast: 1.04, vig: 0.32 },
  },
  sand: {
    sunMul: 0.74, sunTint: [1.0, 0.86, 0.64], hemiMul: 1.08, hemiTint: [1.0, 0.88, 0.70],
    haze: [0.80, 0.63, 0.41], hazeSun: [1.0, 0.80, 0.50], fogDensityMul: 1.9, fogHeightMul: 1.6,
    skyTop: [0.60, 0.52, 0.38], skyHorizon: [0.84, 0.68, 0.45],
    cloud: 0.18, cloudCover: 0.3, shadowI: 0.7, wet: 0,
    grade: { lift: [0.012, 0.006, 0.0], gain: [1.06, 0.99, 0.88], sat: 0.9, contrast: 0.98, vig: 0.3 },
  },
};

// Biome palettes. Every colour is linear albedo. `layers` indexes the detail-texture array:
// 0 grass, 1 dry grass, 2 soil, 3 sand, 4 gravel, 5 rock, 6 asphalt, 7 litter
export const BIOME_LOOK = {
  steppe: {
    lush: [0.165, 0.215, 0.062], dry: [0.36, 0.30, 0.135], soil: [0.30, 0.205, 0.115], sand: [0.60, 0.47, 0.285],
    gravel: [0.36, 0.30, 0.22], rock: [0.42, 0.37, 0.29], rock2: [0.52, 0.45, 0.33], track: [0.40, 0.31, 0.19],
    snow: 99, strata: 0.25, crops: [[0.19, 0.27, 0.06], [0.30, 0.20, 0.11], [0.50, 0.40, 0.17], [0.13, 0.19, 0.06], [0.33, 0.29, 0.13], [0.10, 0.17, 0.05]],
    rockTint: [0.92, 0.84, 0.70], treeTint: [0.95, 1.0, 0.82], bushTint: [1.0, 0.97, 0.72],
  },
  green: {
    lush: [0.105, 0.20, 0.048], dry: [0.26, 0.27, 0.095], soil: [0.25, 0.16, 0.09], sand: [0.55, 0.45, 0.29],
    gravel: [0.36, 0.33, 0.27], rock: [0.44, 0.42, 0.37], rock2: [0.58, 0.54, 0.45], track: [0.36, 0.27, 0.17],
    snow: 99, strata: 0.3, crops: [[0.12, 0.25, 0.05], [0.26, 0.16, 0.09], [0.42, 0.36, 0.13], [0.09, 0.17, 0.05], [0.22, 0.27, 0.08], [0.07, 0.15, 0.04]],
    rockTint: [1.0, 0.98, 0.9], treeTint: [0.9, 1.0, 0.85], bushTint: [0.88, 1.0, 0.75],
  },
  basalt: {
    lush: [0.15, 0.21, 0.06], dry: [0.30, 0.28, 0.11], soil: [0.16, 0.11, 0.075], sand: [0.30, 0.25, 0.18],
    gravel: [0.14, 0.13, 0.12], rock: [0.085, 0.082, 0.085], rock2: [0.17, 0.15, 0.14], track: [0.21, 0.165, 0.12],
    snow: 99, strata: 0.15, crops: [[0.17, 0.25, 0.07], [0.15, 0.10, 0.07], [0.36, 0.33, 0.13], [0.11, 0.18, 0.06], [0.26, 0.26, 0.10], [0.10, 0.16, 0.05]],
    rockTint: [0.42, 0.41, 0.43], treeTint: [0.86, 0.96, 0.8], bushTint: [0.9, 0.95, 0.7],
  },
  desert: {
    lush: [0.30, 0.29, 0.13], dry: [0.50, 0.40, 0.235], soil: [0.47, 0.345, 0.20], sand: [0.72, 0.53, 0.30],
    gravel: [0.44, 0.35, 0.235], rock: [0.46, 0.33, 0.21], rock2: [0.62, 0.46, 0.28], track: [0.58, 0.44, 0.27],
    snow: 99, strata: 0.55, crops: [[0.22, 0.28, 0.08], [0.40, 0.29, 0.17], [0.52, 0.43, 0.2], [0.15, 0.2, 0.06], [0.4, 0.34, 0.17], [0.12, 0.18, 0.05]],
    rockTint: [1.0, 0.80, 0.56], treeTint: [0.92, 0.95, 0.70], bushTint: [1.0, 0.92, 0.62],
  },
  redsand: {
    lush: [0.26, 0.25, 0.10], dry: [0.47, 0.33, 0.19], soil: [0.44, 0.255, 0.15], sand: [0.70, 0.49, 0.30],
    gravel: [0.42, 0.28, 0.19], rock: [0.40, 0.205, 0.13], rock2: [0.56, 0.31, 0.18], track: [0.55, 0.38, 0.24],
    snow: 99, strata: 0.6, crops: [[0.2, 0.27, 0.07], [0.38, 0.23, 0.14], [0.5, 0.4, 0.18], [0.13, 0.2, 0.06], [0.38, 0.30, 0.15], [0.1, 0.18, 0.05]],
    rockTint: [1.0, 0.62, 0.44], treeTint: [0.95, 0.98, 0.74], bushTint: [1.0, 0.9, 0.62],
  },
  coast: {
    lush: [0.115, 0.20, 0.055], dry: [0.30, 0.28, 0.11], soil: [0.31, 0.20, 0.11], sand: [0.62, 0.50, 0.32],
    gravel: [0.37, 0.32, 0.25], rock: [0.42, 0.37, 0.29], rock2: [0.5, 0.44, 0.33], track: [0.40, 0.30, 0.19],
    snow: 99, strata: 0.2, crops: [[0.14, 0.26, 0.05], [0.31, 0.20, 0.11], [0.46, 0.39, 0.15], [0.08, 0.17, 0.045], [0.25, 0.28, 0.09], [0.07, 0.16, 0.04]],
    rockTint: [0.9, 0.84, 0.72], treeTint: [0.9, 1.0, 0.85], bushTint: [0.9, 1.0, 0.78],
  },
  mount: {
    lush: [0.19, 0.21, 0.085], dry: [0.37, 0.31, 0.19], soil: [0.31, 0.24, 0.165], sand: [0.50, 0.42, 0.31],
    gravel: [0.34, 0.31, 0.27], rock: [0.30, 0.27, 0.245], rock2: [0.46, 0.41, 0.36], track: [0.42, 0.34, 0.25],
    snow: 0.64, strata: 0.45, crops: [[0.18, 0.25, 0.07], [0.3, 0.23, 0.15], [0.44, 0.38, 0.17], [0.12, 0.19, 0.06], [0.3, 0.28, 0.13], [0.1, 0.17, 0.05]],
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
  e.look = BIOME_LOOK[mission.biome] || BIOME_LOOK.steppe;
  e.biome = BIOME_LOOK[mission.biome] ? mission.biome : 'steppe';
  return e;
}
