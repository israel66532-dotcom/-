// Seven Fronts — combat FX, the view transform the effects are seen through.
//
// The game renders in linear HDR and then shows the picture through
//     exposure -> AgX -> saturation -> contrast (pivot 0.36) -> lift / gain -> sRGB        (world-post.js)
// AgX keeps hues where they are and squeezes the gamut hard on the way in: a bright pure red comes out
// salmon, a bright orange comes out peach, and the night grade takes more colour away still. Fire tuned as
// "orange, and bright" therefore looks like fire through one grade and like pastel smoke through another.
//
// So fire is designed here as colours ON THE SCREEN, one for each temperature, and the chain is inverted
// numerically for the grade in use: the result is the scene-linear colour that lands on the wanted screen
// colour. For the dark, desaturated night grade that colour lies outside sRGB (a negative blue, almost no
// green), which the float scene target carries without trouble. The table is rebuilt whenever the grade
// changes, so a retuned exposure or saturation in the world needs no retuning here.
import * as THREE from 'three';

export const RAMP_N = 128;          // texels of the incandescence table
export const RAMP_TMAX = 2.0;       // temperature at the last texel

// ---- three r188 AgX, column-major 3x3 as in the GLSL ----
const S2R = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956];
const R2S = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const INSET = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const OUTSET = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const MIN_EV = -12.47393, MAX_EV = 4.026069;

function inv3(m) {
  const a = m[0], b = m[3], c = m[6], d = m[1], e = m[4], f = m[7], g = m[2], h = m[5], i = m[8];   // rows: [a b c; d e f; g h i]
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  // inverse, written back column-major
  return [A * k, B * k, C * k, (c * h - b * i) * k, (a * i - c * g) * k, (b * g - a * h) * k, (b * f - c * e) * k, (c * d - a * f) * k, (a * e - b * d) * k];
}
const I_S2R = inv3(S2R), I_R2S = inv3(R2S), I_INSET = inv3(INSET), I_OUTSET = inv3(OUTSET);
function mul(m, v) {
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0] * x + m[3] * y + m[6] * z; v[1] = m[1] * x + m[4] * y + m[7] * z; v[2] = m[2] * x + m[5] * y + m[8] * z;
}
function sig(x) {
  const x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
const SIG0 = sig(0), SIG1 = sig(1);
function isig(y) {
  if (y <= SIG0) return 0; if (y >= SIG1) return 1;
  let lo = 0, hi = 1;
  for (let k = 0; k < 44; k++) { const mid = (lo + hi) * 0.5; if (sig(mid) < y) lo = mid; else hi = mid; }
  return (lo + hi) * 0.5;
}
const eotf = (v) => (v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const oetf = (v) => (v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

// ---- the view: [exposure, saturation, contrast, lift rgb, gain rgb] ----
export const VIEW_LEN = 9;
const clampN = (v, lo, hi, def) => { v = +v; return v >= lo ? (v <= hi ? v : hi) : v < lo ? lo : def; };

// The grade for a scene that says nothing about itself: judged from how much of a daylight scene it is
// (0 night .. 1 day), between the game's own night and day grades.
export function guessView(dayK, out) {
  const k = dayK < 0 ? 0 : dayK > 1 ? 1 : dayK;
  out[0] = 1.0 - 0.1 * k; out[1] = 0.88 + 0.36 * k; out[2] = 1.18 + 0.12 * k;
  out[3] = 0; out[4] = 0.002 * (1 - k); out[5] = 0.008 - 0.006 * k;
  out[6] = 0.96 + 0.05 * k; out[7] = 1; out[8] = 1.06 - 0.075 * k;
  return out;
}
// A grade given explicitly: { exposure, sat, contrast, lift: [r, g, b], gain: [r, g, b] } (missing parts keep the
// values already in out). Returns false when nothing usable was given.
export function readView(src, out) {
  if (!src || typeof src !== 'object') return false;
  const g = src.grade && typeof src.grade === 'object' ? src.grade : src;
  let any = false;
  if (src.exposure > 0) { out[0] = clampN(src.exposure, 0.2, 6, 1); any = true; }
  if (g.sat > 0) { out[1] = clampN(g.sat, 0.3, 2.5, 1); any = true; }
  if (g.contrast > 0) { out[2] = clampN(g.contrast, 0.5, 2.5, 1); any = true; }
  if (g.lift && g.lift.length >= 3) for (let i = 0; i < 3; i++) out[3 + i] = clampN(g.lift[i], -0.05, 0.2, 0);
  if (g.gain && g.gain.length >= 3) for (let i = 0; i < 3; i++) out[6 + i] = clampN(g.gain[i], 0.5, 1.6, 1);
  return any;
}

const _c = [0, 0, 0];
// screen colour (sRGB 0..1, in c) -> scene-linear colour that shows as it; may leave sRGB (negative components)
function unview(c, view) {
  for (let i = 0; i < 3; i++) {
    let v = eotf(c[i]);
    v = (v - view[3 + i]) / Math.max(view[6 + i] - view[3 + i], 0.2);                 // lift / gain
    c[i] = Math.pow(Math.max(v, 1e-6) / 0.36, 1 / view[2]) * 0.36;                    // contrast
  }
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], is = 1 / view[1];
  // saturation. The shoulder of the tone curve is very long: the last few percent of white cost a tenfold brighter
  // scene, and a white through a tinted gain cannot be reached at all. Such colours are asked for only up to 0.88,
  // where every channel meets: the hot end of the table tends to a neutral white in the scene, at a sane level.
  for (let i = 0; i < 3; i++) { const v = l + (c[i] - l) * is; c[i] = v < 0 ? 0 : v > 0.88 ? 0.88 : v; }
  mul(I_R2S, c);
  for (let i = 0; i < 3; i++) c[i] = Math.pow(Math.max(c[i], 0), 1 / 2.2);
  mul(I_OUTSET, c);
  for (let i = 0; i < 3; i++) c[i] = Math.pow(2, isig(c[i]) * (MAX_EV - MIN_EV) + MIN_EV);
  mul(I_INSET, c); mul(I_S2R, c);
  const ie = 1 / view[0];
  c[0] *= ie; c[1] *= ie; c[2] *= ie;
  return c;
}
// the forward chain, for tests and tools: scene-linear (in c) -> sRGB 0..1
export function viewColor(c, view) {
  c[0] *= view[0]; c[1] *= view[0]; c[2] *= view[0];
  mul(S2R, c); mul(INSET, c);
  for (let i = 0; i < 3; i++) { const x = (Math.log2(Math.max(c[i], 1e-10)) - MIN_EV) / (MAX_EV - MIN_EV); c[i] = sig(x < 0 ? 0 : x > 1 ? 1 : x); }
  mul(OUTSET, c);
  for (let i = 0; i < 3; i++) c[i] = Math.pow(Math.max(c[i], 0), 2.2);
  mul(R2S, c);
  for (let i = 0; i < 3; i++) c[i] = c[i] < 0 ? 0 : c[i] > 1 ? 1 : c[i];
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (let i = 0; i < 3; i++) {
    let v = l + (c[i] - l) * view[1];
    v = Math.pow(Math.max(v, 0) / 0.36, view[2]) * 0.36;
    v = v * view[6 + i] + view[3 + i] * (1 - v);
    c[i] = oetf(v < 0 ? 0 : v > 1 ? 1 : v);
  }
  return c;
}

// ---- incandescence as it should look on the screen: temperature -> sRGB (0..255) ----
// 0.15 a dying ember .. 0.3 dull red .. 0.45 orange .. 0.55 bright orange .. 0.75 yellow .. 1.0+ white hot
const KT = [0.0, 0.10, 0.15, 0.20, 0.25, 0.30, 0.38, 0.45, 0.55, 0.65, 0.75, 0.85, 1.00, 1.15, 1.30, 1.50, 2.00];
const KR = [0, 6, 22, 58, 98, 142, 200, 232, 252, 255, 255, 255, 255, 255, 255, 255, 255];
const KG = [0, 0, 1, 6, 19, 41, 84, 123, 166, 198, 220, 233, 242, 247, 250, 252, 253];
const KB = [0, 0, 0, 0, 2, 6, 19, 36, 60, 98, 140, 175, 208, 228, 240, 247, 250];
// monotone cubic through the keys (Fritsch-Carlson): no overshoot, no kinks in a gradient of fire
function tangents(y) {
  const n = KT.length, d = new Float64Array(n - 1), m = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (KT[i + 1] - KT[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) * 0.5;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return m;
}
const MR = tangents(KR), MG = tangents(KG), MB = tangents(KB);
function key(y, m, T) {
  let i = 0; const n = KT.length;
  while (i < n - 2 && T > KT[i + 1]) i++;
  const h = KT[i + 1] - KT[i], t = Math.min(Math.max((T - KT[i]) / h, 0), 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h * m[i + 1];
}
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Fills half (Uint16Array, RAMP_N x RGBA half floats) with the scene-linear incandescence table for this view.
export function buildRamp(view, half) {
  const toHalf = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < RAMP_N; i++) {
    const T = (i / (RAMP_N - 1)) * RAMP_TMAX;
    _c[0] = key(KR, MR, T) / 255; _c[1] = key(KG, MG, T) / 255; _c[2] = key(KB, MB, T) / 255;
    unview(_c, view);
    // nothing at all below a dull glow (the inverse of "black" is not exactly zero through a lifted grade),
    // and real headroom above white for what is hotter than the screen can show: bloom feeds on it
    const k = sstep(0.03, 0.13, T) * (1 + 2 * sstep(1.0, 1.8, T));
    for (let j = 0; j < 3; j++) { let v = _c[j] * k; v = v > -2 ? (v < 24 ? v : 24) : v < -2 ? -2 : 0; half[i * 4 + j] = toHalf(v); }
    half[i * 4 + 3] = toHalf(1);
  }
  return half;
}

// How far emitters with a colour of their own (tracers, glows, beams, pulses) are pushed away from grey in the
// scene so that they keep, through this grade, the colour they have through the daylight one.
export function chromaFor(view) {
  const s = 1 + 1.2 * (1.24 - view[1]) + 0.6 * (1.3 - view[2]);
  return s < 1 ? 1 : s > 1.8 ? 1.8 : s;
}
