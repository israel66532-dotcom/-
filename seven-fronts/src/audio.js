// Seven Fronts — audio engine (WebAudio, no dependencies).
// Effects and ambiences are real recordings (audio-bank.js, credits in public/CREDITS.txt [Sounds]); each one has a
// synthesised version here that is used when its recording is missing. The siren and the interface tones are generated here.
// The music is recorded too and streams from files of its own: score.js.
//
// Public API: talkLoad, talkVolume, talkAt, talk (voices in the street), initAudio, setVolumes, setListener, setListenerYaw, setPace, sfx, engines,
// silence, siren, ambient, music, setIntensity, pauseAudio, audioReady, SFX_NAMES, _test (hooks for the harness).
//
// How a battle is mixed: big sounds come late from far away (LATE), turn into their distant recordings with distance and height, and push the
// small ones (SMALL) down for a moment, so that an interception, an alert or a tank gun is heard through any amount of rifle fire.

import { BANK, BANK_DATA } from './audio-bank.js';
import * as score from './score.js';

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;

let ctx = null;          // realtime AudioContext
let G = null;            // realtime graph
let paused = false;
let timer = null;
const vol = { master: 0.8, sfx: 0.8, music: 0.6, siren: 0.8 };
const listener = { x: 0, z: 0, h: 60, yaw: 0 };
const SMP = Object.create(null);      // name -> [AudioBuffer]
let allReady = false;
let readyResolve; const readyPromise = new Promise((r) => { readyResolve = r; });
let genStats = { total: 0, maxSlice: 0, jobs: 0 };
let limiterComp = 0.6, sfxCompComp = 0.45;   // make-up compensation of the compressors (measured at init)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function mkRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ───────────────────────────── offline DSP toolkit (plain arrays) ─────────────────────────────

// enveloped white noise; dens<1 gives sparse crackle
function nz(sr, rnd, dur, a, d, hold = 0, dens = 1) {
  const n = Math.max(1, (dur * sr) | 0), o = new Float32Array(n), an = Math.max(1, a * sr), k = Math.exp(-1 / (d * sr)), hn = (a + hold) * sr;
  let e = 1;
  for (let i = 0; i < n; i++) {
    let x = rnd() * 2 - 1;
    if (dens < 1 && rnd() > dens) x = 0;
    if (i > hn) e *= k;
    o[i] = x * (i < an ? i / an : 1) * e;
  }
  return o;
}
// enveloped tone; frequency glides f0→f1 with time constant ft (ft<=0: exponential interpolation over dur)
// wave: 0 sine, 1 saw, 2 square, 3 triangle
function tn(sr, dur, f0, f1, ft, a, d, hold = 0, wave = 0) {
  const n = Math.max(1, (dur * sr) | 0), o = new Float32Array(n), an = Math.max(1, a * sr), k = Math.exp(-1 / (d * sr)), hn = (a + hold) * sr;
  const fk = ft > 0 ? Math.exp(-1 / (ft * sr)) : 0, ratio = f1 / f0;
  let e = 1, ph = 0, fd = f0 - f1;
  for (let i = 0; i < n; i++) {
    const f = ft > 0 ? f1 + fd : f0 * Math.pow(ratio, i / n);
    fd *= fk;
    ph += f / sr; if (ph >= 1) ph -= 1;
    let x;
    if (wave === 0) x = Math.sin(6.283185307 * ph);
    else if (wave === 1) x = 2 * ph - 1;
    else if (wave === 2) x = ph < 0.5 ? 1 : -1;
    else x = 4 * Math.abs(ph - 0.5) - 1;
    if (i > hn) e *= k;
    o[i] = x * (i < an ? i / an : 1) * e;
  }
  return o;
}
// in-place state-variable filter with swept cutoff (f0→f1; ft>0: exponential glide with that time constant)
function flt(b, sr, type, f0, f1 = f0, q = 0.707, ft = 0) {
  const n = b.length, k = 1 / q, lim = sr * 0.45;
  let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
  const ratio = f1 / f0;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) {
      const fc = ft > 0 ? f1 + (f0 - f1) * Math.exp(-i / (ft * sr)) : f0 * Math.pow(ratio, i / n);
      const g = Math.tan(Math.PI * Math.min(fc, lim) / sr);
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    }
    const x = b[i], v3 = x - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    b[i] = type === 'lp' ? v2 : type === 'bp' ? k * v1 : x - k * v1 - v2;
  }
  return b;
}
function mix(out, src, g = 1, t0 = 0, sr = 0) {
  const o = (t0 * sr) | 0, n = Math.min(src.length, out.length - o);
  for (let i = 0; i < n; i++) out[o + i] += src[i] * g;
  return out;
}
function sat(b, drive) { norm(b, 1); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * drive); return b; }
function norm(b, peak) {
  let m = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  if (m > 1e-9) { const g = peak / m; for (let i = 0; i < b.length; i++) b[i] *= g; }
  return b;
}
function fade(b, sr, tIn, tOut) {
  const ni = Math.min(b.length, (tIn * sr) | 0), no = Math.min(b.length, (tOut * sr) | 0);
  for (let i = 0; i < ni; i++) b[i] *= i / ni;
  for (let i = 0; i < no; i++) { const w = i / no; b[b.length - 1 - i] *= w * w; }
  return b;
}
function echo(b, sr, delay, g, lpHz) { // adds a delayed, low-passed copy of the (dry) signal
  const d = (delay * sr) | 0, c = 1 - Math.exp(-6.2832 * lpHz / sr); let y = 0;
  const dry = b.slice(0, Math.max(0, b.length - d));
  for (let i = 0; i < dry.length; i++) { y += c * (dry[i] - y); b[i + d] += y * g; }
  return b;
}
function amNoise(b, sr, rnd, rate, depth) { // multiply by smoothed random modulation (roughness / gusts)
  const c = 1 - Math.exp(-6.2832 * rate / sr); let y = 0, y2 = 0; const sc = 2.5 / Math.sqrt(Math.max(1e-6, c));
  for (let i = 0; i < b.length; i++) { y += c * ((rnd() * 2 - 1) - y); y2 += c * (y - y2); b[i] *= clamp(1 - depth + depth * (0.5 + y2 * sc * 0.6), 0, 1.6); }
  return b;
}
function loopify(b, sr, xf = 0.5) {
  const x = (xf * sr) | 0, n = b.length - x, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = b[i];
  for (let i = 0; i < x; i++) { const w = i / x; o[i] = b[i] * Math.sin(w * 1.5708) + b[n + i] * Math.cos(w * 1.5708); }
  return o;
}
const buf = (sr, sec) => new Float32Array(Math.ceil(sr * sec));

function brassTone(out, sr, t0, dur, f, g, fc = 2000) {
  const L = dur + 0.25, b = tn(sr, L, f * 0.997, f * 0.997, 0, 0.035, 0.09, dur - 0.035, 1);
  mix(b, tn(sr, L, f * 1.004, f * 1.004, 0, 0.035, 0.09, dur - 0.035, 1), 1, 0, sr);
  flt(b, sr, 'lp', fc, fc * 0.45, 0.9, 0.3);
  mix(out, b, g * 0.5, t0, sr);
}
function bellTone(out, sr, t0, f, g, d) {
  mix(out, tn(sr, d * 5, f, f, 0, 0.002, d), g, t0, sr);
  mix(out, tn(sr, d * 4, f * 2, f * 2, 0, 0.002, d * 0.6), g * 0.3, t0, sr);
  mix(out, tn(sr, d * 3, f * 3.01, f * 3.01, 0, 0.002, d * 0.35), g * 0.12, t0, sr);
}
function boom(sr, rnd, s) { // layered explosion of size s (0.6 small … 1.7 large)
  const L = 0.9 + 1.2 * s, o = buf(sr, L), v = 0.9 + 0.2 * rnd();
  mix(o, flt(nz(sr, rnd, 0.05, 0.0003, 0.008), sr, 'hp', 1500), 0.7, 0, sr);
  mix(o, flt(nz(sr, rnd, 0.8 * s, 0.001, 0.12 * s), sr, 'lp', 3500 / s * v, 220 / s, 0.7, 0.05 * s), 1.2, 0, sr);
  mix(o, tn(sr, 1.2 * s, 95 / s * v, 34 / s, 0.07 * s, 0.001, 0.25 * s), 1.2, 0, sr);
  mix(o, flt(nz(sr, rnd, 0.9 * s, 0.002, 0.2 * s), sr, 'bp', 350 / s * v, 200 / s, 0.8), 0.6, 0, sr);
  if (s > 0.8) mix(o, flt(nz(sr, rnd, 1.2 * s, 0.05, 0.35 * s, 0, 0.02), sr, 'bp', 2600, 1400, 0.7), 2.2, 0.08, sr);
  mix(o, flt(nz(sr, rnd, L - 0.1, 0.05, 0.5 * s), sr, 'lp', 700, 140, 0.7), 0.3, 0, sr);
  echo(o, sr, 0.21 * s + 0.05 * rnd(), 0.2, 600);
  return sat(o, 2.2);
}

// ───────────────────────────── sample recipes ─────────────────────────────
// each returns a mono Float32Array; (sr, rnd, variantIndex)
const R = {
  rifle(sr, r) {
    const o = buf(sr, 0.5), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 0.06, 0.0003, 0.012), sr, 'hp', 1800), 1, 0, sr);
    mix(o, flt(nz(sr, r, 0.2, 0.0005, 0.035), sr, 'bp', 700 * v, 350, 1.2), 0.9, 0, sr);
    mix(o, tn(sr, 0.15, 180 * v, 70, 0.02, 0.0005, 0.04), 0.7, 0, sr);
    mix(o, flt(nz(sr, r, 0.48, 0.01, 0.12), sr, 'lp', 2500, 500), 0.12, 0, sr);
    return norm(fade(sat(o, 1.5), sr, 0, 0.1), 0.9);
  },
  mg(sr, r) {
    const o = buf(sr, 0.75), n = 3 + ((r() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const t = i * (0.082 + 0.008 * r()), v = 0.92 + 0.16 * r(), a = 0.85 + 0.15 * r();
      mix(o, flt(nz(sr, r, 0.05, 0.0003, 0.01), sr, 'hp', 1400), a, t, sr);
      mix(o, flt(nz(sr, r, 0.16, 0.0005, 0.03), sr, 'bp', 520 * v, 280, 1.1), a, t, sr);
      mix(o, tn(sr, 0.12, 150 * v, 60, 0.02, 0.0005, 0.035), 0.8 * a, t, sr);
    }
    mix(o, flt(nz(sr, r, 0.7, 0.05, 0.16), sr, 'lp', 1800, 400), 0.14, 0, sr);
    return norm(fade(sat(o, 1.5), sr, 0, 0.12), 0.9);
  },
  autocannon(sr, r) {
    const o = buf(sr, 0.9);
    for (let i = 0; i < 2; i++) {
      const t = i * (0.135 + 0.01 * r()), v = 0.93 + 0.14 * r();
      mix(o, flt(nz(sr, r, 0.06, 0.0003, 0.015), sr, 'hp', 1200), 0.8, t, sr);
      mix(o, flt(nz(sr, r, 0.25, 0.0005, 0.06), sr, 'bp', 400 * v, 200, 1), 1, t, sr);
      mix(o, tn(sr, 0.3, 110 * v, 45, 0.03, 0.0005, 0.09), 1, t, sr);
    }
    mix(o, flt(nz(sr, r, 0.85, 0.02, 0.2), sr, 'lp', 1500, 300), 0.2, 0, sr);
    return norm(fade(sat(o, 1.8), sr, 0, 0.15), 0.9);
  },
  cannon(sr, r) {
    const o = buf(sr, 2.0), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 0.08, 0.0003, 0.02), sr, 'hp', 900), 0.8, 0, sr);
    mix(o, flt(nz(sr, r, 0.9, 0.0005, 0.18), sr, 'lp', 4000 * v, 250, 0.7, 0.06), 1.2, 0, sr);
    mix(o, tn(sr, 1.4, 85 * v, 32, 0.08, 0.0005, 0.35), 1.3, 0, sr);
    mix(o, flt(nz(sr, r, 1.9, 0.03, 0.6), sr, 'lp', 900, 150), 0.3, 0, sr);
    echo(o, sr, 0.19, 0.25, 800); echo(o, sr, 0.43, 0.15, 500);
    return norm(fade(sat(o, 2), sr, 0, 0.3), 0.92);
  },
  artillery(sr, r) {
    const o = buf(sr, 2.9), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 0.1, 0.0005, 0.025), sr, 'hp', 700), 0.6, 0, sr);
    mix(o, flt(nz(sr, r, 1.3, 0.001, 0.3), sr, 'lp', 2500 * v, 180, 0.7, 0.09), 1.2, 0, sr);
    mix(o, tn(sr, 2.0, 65 * v, 26, 0.11, 0.001, 0.5), 1.4, 0, sr);
    mix(o, flt(nz(sr, r, 2.8, 0.05, 0.9), sr, 'lp', 600, 110), 0.35, 0, sr);
    echo(o, sr, 0.3, 0.28, 600); echo(o, sr, 0.7, 0.18, 400); echo(o, sr, 1.2, 0.1, 300);
    return norm(fade(sat(o, 2), sr, 0, 0.4), 0.92);
  },
  missile(sr, r) {
    const o = buf(sr, 1.8), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 0.12, 0.001, 0.03), sr, 'lp', 2000), 0.6, 0, sr);
    mix(o, flt(nz(sr, r, 1.8, 0.04, 0.55), sr, 'bp', 500 * v, 2200 * v, 1.5), 1.6, 0, sr);
    mix(o, flt(nz(sr, r, 1.5, 0.03, 0.4), sr, 'lp', 300), 0.5, 0, sr);
    mix(o, flt(nz(sr, r, 1.0, 0.02, 0.3), sr, 'hp', 4000), 0.2, 0, sr);
    return norm(fade(sat(o, 1.3), sr, 0.002, 0.3), 0.85);
  },
  rocket(sr, r) {
    const o = buf(sr, 1.3), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 0.2, 0.0005, 0.05), sr, 'lp', 1200), 0.8, 0, sr);
    mix(o, tn(sr, 0.25, 120 * v, 50, 0.03, 0.001, 0.08), 0.5, 0, sr);
    mix(o, amNoise(flt(nz(sr, r, 1.3, 0.01, 0.35), sr, 'bp', 350 * v, 1400 * v, 1), sr, r, 45, 0.7), 1.8, 0, sr);
    mix(o, flt(nz(sr, r, 0.9, 0.01, 0.25), sr, 'hp', 3000), 0.18, 0, sr);
    return norm(fade(sat(o, 1.6), sr, 0.001, 0.25), 0.85);
  },
  interceptor(sr, r) {
    const o = buf(sr, 2.0), v = 0.92 + 0.16 * r();
    mix(o, flt(nz(sr, r, 0.08, 0.0003, 0.02), sr, 'hp', 1000), 0.9, 0, sr);
    mix(o, tn(sr, 0.2, 150 * v, 60, 0.025, 0.0005, 0.06), 0.7, 0, sr);
    mix(o, flt(nz(sr, r, 1.9, 0.03, 0.5), sr, 'bp', 700 * v, 3800 * v, 2.2), 1.6, 0, sr);
    mix(o, flt(nz(sr, r, 1.5, 0.05, 0.4), sr, 'bp', 1500, 6000, 3), 0.6, 0.02, sr);
    mix(o, flt(nz(sr, r, 1.7, 0.02, 0.7, 0, 0.012), sr, 'hp', 2500), 2.4, 0.15, sr); // motor crackle
    mix(o, flt(nz(sr, r, 1.4, 0.03, 0.5), sr, 'lp', 250), 0.4, 0, sr);
    return norm(fade(sat(o, 1.4), sr, 0, 0.3), 0.85);
  },
  intercept(sr, r) {
    const o = buf(sr, 3.0), v = 0.9 + 0.2 * r(), p = buf(sr, 0.9);
    mix(p, flt(nz(sr, r, 0.5, 0.0005, 0.07), sr, 'lp', 1800 * v, 400, 0.7, 0.05), 1, 0, sr);
    mix(p, tn(sr, 0.5, 110 * v, 50, 0.04, 0.001, 0.1), 0.8, 0, sr);
    mix(p, flt(nz(sr, r, 0.3, 0.0005, 0.04), sr, 'lp', 1400, 400, 0.7, 0.04), 0.5, 0.055 + 0.03 * r(), sr);
    mix(o, p, 1, 0.03, sr);
    echo(o, sr, 0.35, 0.45, 900); echo(o, sr, 0.62, 0.3, 600); echo(o, sr, 1.05, 0.2, 450); echo(o, sr, 1.6, 0.12, 350);
    mix(o, flt(nz(sr, r, 2.9, 0.3, 0.9), sr, 'lp', 300, 120), 0.25, 0.05, sr);
    flt(o, sr, 'lp', 5000);
    return norm(fade(sat(o, 1.6), sr, 0, 0.5), 0.85);
  },
  laser(sr, r) {
    const o = buf(sr, 0.7), v = 0.96 + 0.08 * r();
    mix(o, flt(tn(sr, 0.7, 1400 * v, 900 * v, 0.25, 0.005, 0.2, 0.2, 1), sr, 'bp', 1800, 1800, 2), 0.8, 0, sr);
    mix(o, tn(sr, 0.7, 2800 * v, 2100 * v, 0.25, 0.005, 0.2, 0.2), 0.3, 0, sr);
    mix(o, flt(tn(sr, 0.7, 190 * v, 190 * v, 0, 0.005, 0.2, 0.25, 1), sr, 'lp', 1200), 0.3, 0, sr);
    mix(o, flt(nz(sr, r, 0.7, 0.005, 0.2, 0.2), sr, 'hp', 5000), 0.15, 0, sr);
    return norm(fade(o, sr, 0.002, 0.1), 0.6);
  },
  bomb(sr, r) {
    const o = buf(sr, 3.0), v = 0.92 + 0.16 * r(), w = tn(sr, 0.47, 1900 * v, 700 * v, 0, 0.3, 0.03, 0.15);
    mix(w, tn(sr, 0.47, 2850 * v, 1050 * v, 0, 0.3, 0.03, 0.15), 0.3, 0, sr);
    mix(o, w, 0.1, 0, sr);
    mix(o, boom(sr, r, 1.45), 1, 0.45, sr);
    return norm(fade(o, sr, 0.01, 0.4), 0.92);
  },
  explosion_s(sr, r) { return norm(fade(boom(sr, r, 0.6), sr, 0, 0.3), 0.88); },
  crush(sr, r) { const o = buf(sr, .5); mix(o, tn(sr, .3, 90 + 20 * r(), 45, 0, .004, .07), .9, 0, sr); mix(o, flt(nz(sr, r, .28, .002, .07), sr, 'lp', 1100), .6, .02, sr); return norm(fade(o, sr, 0, .15), .8); },   // a dull thud under the tracks
  explosion_m(sr, r) { return norm(fade(boom(sr, r, 1.0), sr, 0, 0.4), 0.92); },
  explosion_l(sr, r) { return norm(fade(boom(sr, r, 1.65), sr, 0, 0.5), 0.95); },
  collapse(sr, r) {
    const o = buf(sr, 3.2);
    mix(o, flt(nz(sr, r, 3.2, 0.5, 1.0, 0.5), sr, 'lp', 400, 120), 1.5, 0, sr);
    const n = 6 + ((r() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const t = 0.1 + r() * 2.1, g = 0.5 + 0.4 * r();
      mix(o, tn(sr, 0.4, 70 + 60 * r(), 40, 0.04, 0.001, 0.12), g, t, sr);
      mix(o, flt(nz(sr, r, 0.25, 0.001, 0.08), sr, 'lp', 900), g * 0.8, t, sr);
    }
    mix(o, flt(nz(sr, r, 3.0, 0.3, 0.8, 1.0, 0.03), sr, 'bp', 1800, 1200, 0.8), 2.0, 0.1, sr);
    mix(o, flt(nz(sr, r, 3.0, 0.6, 0.9), sr, 'hp', 3000), 0.12, 0.1, sr);
    return norm(fade(sat(o, 1.5), sr, 0.02, 0.6), 0.9);
  },
  jet(sr, r) {
    const o = buf(sr, 3.2), v = 0.9 + 0.2 * r();
    mix(o, flt(nz(sr, r, 3.2, 1.3, 0.7), sr, 'bp', 2400 * v, 650 * v, 1.2), 1.5, 0, sr);
    mix(o, flt(nz(sr, r, 3.2, 1.4, 0.8), sr, 'lp', 420), 0.8, 0, sr);
    mix(o, flt(tn(sr, 3.2, 3300 * v, 1700 * v, 0, 1.3, 0.5, 0, 1), sr, 'bp', 2800, 1700, 3), 0.05, 0, sr);
    amNoise(o, sr, r, 30, 0.25);
    return norm(fade(sat(o, 1.2), sr, 0.05, 0.6), 0.8);
  },
  drone(sr, r) {
    const o = buf(sr, 0.9), f = 128 + 20 * r();
    mix(o, tn(sr, 0.9, f * 0.96, f * 1.04, 0, 0.12, 0.12, 0.5, 1), 0.6, 0, sr);
    mix(o, tn(sr, 0.9, f * 2.02 * 0.96, f * 2.02 * 1.04, 0, 0.12, 0.12, 0.5, 1), 0.4, 0, sr);
    mix(o, tn(sr, 0.9, f * 3.01, f * 3.03, 0, 0.12, 0.12, 0.5, 2), 0.15, 0, sr);
    const am = tn(sr, 0.9, f / 2, f / 2, 0, 0.001, 9, 0.9, 2);
    for (let i = 0; i < o.length; i++) o[i] *= 0.7 + 0.3 * am[i];
    flt(o, sr, 'bp', 950, 950, 0.9);
    return norm(fade(sat(o, 2), sr, 0.01, 0.1), 0.6);
  },
  build(sr, r) {
    const o = buf(sr, 0.75), ts = [0, 0.18, 0.33];
    for (let j = 0; j < 3; j++) {
      const v = 0.9 + 0.25 * r(), t = ts[j];
      for (const [f, d, g] of [[820, 0.07, 0.5], [1340, 0.06, 0.4], [2170, 0.05, 0.3], [3110, 0.035, 0.2]]) mix(o, tn(sr, d * 5, f * v, f * v, 0, 0.0005, d), g, t, sr);
      mix(o, flt(nz(sr, r, 0.04, 0.0003, 0.008), sr, 'bp', 3000, 3000, 1), 0.6, t, sr);
      mix(o, tn(sr, 0.2, 120, 60, 0.02, 0.001, 0.05), 0.6, t, sr);
    }
    for (let j = 0; j < 5; j++) mix(o, flt(nz(sr, r, 0.02, 0.0003, 0.004), sr, 'hp', 2500), 0.35, 0.47 + j * 0.045, sr);
    return norm(fade(o, sr, 0, 0.05), 0.7);
  },
  ready(sr) {
    const o = buf(sr, 1.3);
    bellTone(o, sr, 0, 587.33, 0.6, 0.18); bellTone(o, sr, 0.13, 880, 0.6, 0.2); bellTone(o, sr, 0.26, 1174.66, 0.45, 0.24);
    return norm(fade(o, sr, 0, 0.2), 0.6);
  },
  place(sr, r) {
    const o = buf(sr, 0.3);
    mix(o, tn(sr, 0.25, 150, 70, 0.02, 0.001, 0.05), 1, 0, sr);
    mix(o, flt(nz(sr, r, 0.03, 0.0003, 0.006), sr, 'bp', 2200, 2200, 1), 0.4, 0, sr);
    mix(o, flt(nz(sr, r, 0.2, 0.001, 0.04), sr, 'lp', 500), 0.5, 0, sr);
    return norm(fade(o, sr, 0, 0.05), 0.75);
  },
  click(sr, r) {
    const o = buf(sr, 0.06);
    mix(o, flt(nz(sr, r, 0.03, 0.0002, 0.004), sr, 'bp', 3200, 3200, 2), 1, 0, sr);
    mix(o, tn(sr, 0.04, 1800, 1500, 0, 0.0005, 0.006), 0.5, 0, sr);
    return norm(fade(o, sr, 0, 0.01), 0.55);
  },
  hover(sr, r) {
    const o = buf(sr, 0.05);
    mix(o, tn(sr, 0.04, 2600, 2400, 0, 0.001, 0.007), 0.6, 0, sr);
    mix(o, flt(nz(sr, r, 0.02, 0.0002, 0.002), sr, 'bp', 5000, 5000, 2), 0.3, 0, sr);
    return norm(fade(o, sr, 0, 0.01), 0.22);
  },
  error(sr) {
    const o = buf(sr, 0.38);
    mix(o, tn(sr, 0.13, 196, 196, 0, 0.004, 0.02, 0.1, 2), 0.6, 0, sr);
    mix(o, tn(sr, 0.2, 155.6, 155.6, 0, 0.004, 0.03, 0.14, 2), 0.6, 0.15, sr);
    flt(o, sr, 'lp', 1500);
    return norm(fade(o, sr, 0, 0.02), 0.5);
  },
  select(sr, r) {
    const o = buf(sr, 0.18);
    mix(o, tn(sr, 0.07, 880, 880, 0, 0.002, 0.02, 0.03), 0.6, 0, sr);
    mix(o, tn(sr, 0.1, 1320, 1320, 0, 0.002, 0.03, 0.03), 0.6, 0.06, sr);
    mix(o, flt(nz(sr, r, 0.03, 0.001, 0.008), sr, 'bp', 3000, 3000, 1.5), 0.15, 0.13, sr);
    return norm(fade(o, sr, 0, 0.02), 0.45);
  },
  move(sr, r) {
    const o = buf(sr, 0.24);
    mix(o, tn(sr, 0.12, 660, 660, 0, 0.003, 0.03, 0.03), 0.6, 0, sr);
    mix(o, tn(sr, 0.16, 990, 990, 0, 0.003, 0.04, 0.03), 0.5, 0.07, sr);
    mix(o, flt(nz(sr, r, 0.03, 0.001, 0.008), sr, 'bp', 2600, 2600, 1.5), 0.12, 0.17, sr);
    return norm(fade(o, sr, 0, 0.03), 0.45);
  },
  attack(sr, r) {
    const o = buf(sr, 0.28);
    for (const [t, f] of [[0, 784], [0.06, 784], [0.12, 932.3]]) mix(o, tn(sr, 0.09, f, f, 0, 0.002, 0.025, t > 0.1 ? 0.05 : 0.015, 1), 0.5, t, sr);
    flt(o, sr, 'lp', 3200);
    mix(o, flt(nz(sr, r, 0.03, 0.001, 0.008), sr, 'bp', 3400, 3400, 1.5), 0.12, 0.22, sr);
    return norm(fade(o, sr, 0, 0.03), 0.45);
  },
  cash(sr) {
    const o = buf(sr, 0.5);
    for (const [f, g] of [[2637, 0.5], [3951, 0.35], [5274, 0.2]]) { mix(o, tn(sr, 0.2, f, f, 0, 0.0005, 0.03), g, 0, sr); mix(o, tn(sr, 0.45, f * 1.189, f * 1.189, 0, 0.0005, 0.09), g, 0.07, sr); }
    return norm(fade(o, sr, 0, 0.05), 0.4);
  },
  alert(sr) {
    const o = buf(sr, 0.9);
    for (const [t, f] of [[0, 1046.5], [0.2, 1046.5], [0.4, 1318.5]]) {
      mix(o, tn(sr, 0.2, f, f, 0, 0.004, 0.03, 0.1), 0.7, t, sr); mix(o, tn(sr, 0.2, f * 2, f * 2, 0, 0.004, 0.03, 0.1), 0.2, t, sr);
      mix(o, tn(sr, 0.2, f / 2, f / 2, 0, 0.004, 0.03, 0.1, 3), 0.3, t, sr);
    }
    return norm(fade(o, sr, 0, 0.05), 0.6);
  },
  rank(sr, r) {
    const o = buf(sr, 1.5);
    for (let i = 0; i < 4; i++) mix(o, flt(nz(sr, r, 0.08, 0.0005, 0.02), sr, 'bp', 1800, 1500, 0.9), 0.25 + i * 0.12, i * 0.05, sr);
    const ns = [[0.2, 62, 0.11], [0.32, 66, 0.11], [0.44, 69, 0.11], [0.56, 74, 0.6]];
    for (const [t, m, d] of ns) { brassTone(o, sr, t, d, mtof(m), 0.8, 2600); brassTone(o, sr, t, d, mtof(m - 12), 0.5, 1500); }
    return norm(fade(o, sr, 0, 0.2), 0.65);
  },
  thunder(sr, r, vi) {
    const o = buf(sr, 5.0);
    if (vi !== 1) mix(o, flt(nz(sr, r, 0.25, 0.0005, 0.04), sr, 'hp', 700), 0.7, 0, sr);
    const n = 4 + ((r() * 3) | 0);
    for (let i = 0; i < n; i++) { const d = 1 + r(); mix(o, flt(nz(sr, r, d + 1, 0.05 + 0.25 * r(), 0.5 + 0.4 * r()), sr, 'lp', 500 + 300 * r(), 90), 0.5 + 0.5 * r(), i === 0 ? 0.02 : r() * 2.4, sr); }
    mix(o, tn(sr, 2.5, 55, 30, 0.2, 0.01, 0.6), 0.5, 0.03, sr);
    amNoise(o, sr, r, 9, 0.5);
    return norm(fade(sat(o, 1.5), sr, 0, 1.0), 0.9);
  },

  _bird(sr, r) {
    const o = buf(sr, 0.7), n = 2 + ((r() * 4) | 0), base = 2800 + 1800 * r(); let t = 0.01;
    for (let i = 0; i < n; i++) { const d = 0.04 + 0.07 * r(), f = base * (0.85 + 0.4 * r()); mix(o, tn(sr, d, f, f * (r() < 0.5 ? 1.35 : 0.75), 0, d * 0.3, d * 0.25), 0.7, t, sr); t += d + 0.02 + 0.06 * r(); if (t > 0.55) break; }
    return norm(fade(o, sr, 0, 0.05), 0.5);
  },
  amb_wind(sr, r) {
    const L = 8.5, o = flt(nz(sr, r, L, 0.001, 1e6), sr, 'lp', 380);
    mix(o, flt(nz(sr, r, L, 0.001, 1e6), sr, 'bp', 900, 900, 0.8), 0.07, 0, sr);
    amNoise(o, sr, r, 0.6, 0.6);
    return norm(loopify(o, sr), 0.6);
  },
  amb_night(sr, r) {
    const L = 8.5, o = flt(nz(sr, r, L, 0.001, 1e6), sr, 'lp', 220), n = o.length; norm(o, 0.25);
    for (const [f, per, off, g] of [[4300, 0.5, 0, 0.1], [4720, 0.8, 0.21, 0.06], [3900, 1.6, 0.9, 0.04]]) {
      for (let i = 0; i < n; i++) {
        const t = i / sr, ph = ((t + off) % per);
        if (ph < 0.11) { const p3 = (ph % 0.037) / 0.037; o[i] += Math.sin(6.2832 * f * t) * Math.sin(Math.PI * p3) * Math.sin(Math.PI * p3) * g; }
      }
    }
    return loopify(o, sr, 0.5);
  },
  amb_sea(sr, r) {
    const L = 8.5, o = flt(nz(sr, r, L, 0.001, 1e6), sr, 'lp', 1100), hs = flt(nz(sr, r, L, 0.001, 1e6), sr, 'bp', 2600, 2600, 0.6), n = o.length;
    flt(o, sr, 'hp', 90);
    for (let i = 0; i < n; i++) { const ph = ((i / sr) % 4) / 4, sw = ph < 0.6 ? Math.pow(ph / 0.6, 2.2) : Math.pow(1 - (ph - 0.6) / 0.4, 1.4); o[i] = o[i] * (0.25 + 0.75 * sw) + hs[i] * 0.25 * sw * sw; }
    return norm(loopify(o, sr), 0.6);
  },
  amb_rain(sr, r) {
    const L = 8.5, o = flt(nz(sr, r, L, 0.001, 1e6), sr, 'hp', 2600);
    for (let i = 0; i < o.length; i++) o[i] *= 0.3;
    mix(o, flt(nz(sr, r, L, 0.001, 1e6), sr, 'bp', 1200, 1200, 0.5), 0.25, 0, sr);
    mix(o, flt(nz(sr, r, L, 0.001, 1e6, 0, 0.003), sr, 'bp', 3600, 3600, 3), 2.5, 0, sr);
    mix(o, flt(nz(sr, r, L, 0.001, 1e6), sr, 'lp', 300), 0.35, 0, sr);
    amNoise(o, sr, r, 0.8, 0.25);
    return norm(loopify(o, sr), 0.6);
  },
};

// name: [variants, minGap s, maxVoices, pitchVar, range, level]
const SFX = {
  rifle: [3, 0.045, 7, 0.05, 1, 0.5], mg: [3, 0.09, 5, 0.04, 1.1, 0.55], autocannon: [3, 0.1, 5, 0.04, 1.3, 0.65],
  sniper: [0, 0.06, 3, 0.04, 1.4, 0.66], hmg: [0, 0.06, 4, 0.04, 1.3, 0.65], salvo: [0, 0.07, 5, 0.05, 1.8, 0.55], navgun: [0, 0.1, 3, 0.04, 1.9, 0.8], mortar: [0, 0.1, 3, 0.05, 1.5, 0.7],
  cannon: [3, 0.07, 5, 0.05, 1.8, 0.85], artillery: [2, 0.1, 4, 0.05, 2.4, 0.9], missile: [3, 0.08, 4, 0.06, 1.4, 0.45],
  rocket: [3, 0.07, 5, 0.07, 1.5, 0.5], interceptor: [3, 0.1, 4, 0.05, 2.8, 0.85], intercept: [3, 0.1, 4, 0.06, 3.0, 0.95],
  laser: [2, 0.08, 3, 0.03, 1.2, 0.4], bomb: [2, 0.12, 3, 0.04, 2.4, 0.9], explosion_s: [3, 0.06, 5, 0.08, 1.3, 0.6], crush: [2, 0.12, 2, 0.08, 0.9, 0.5],
  explosion_m: [3, 0.08, 4, 0.07, 1.8, 0.8], explosion_l: [2, 0.12, 3, 0.06, 2.6, 1.0], collapse: [2, 0.25, 2, 0.06, 2.2, 0.85],
  jet: [2, 0.4, 2, 0.06, 2.5, 0.6], drone: [3, 0.15, 3, 0.08, 1.0, 0.35], build: [1, 0.15, 2, 0.04, 1, 0.5],
  ready: [1, 0.2, 2, 0, 1, 0.6], place: [1, 0.05, 2, 0.03, 1, 0.6], click: [1, 0.02, 3, 0.02, 1, 0.6], hover: [1, 0.03, 2, 0.02, 1, 0.6],
  error: [1, 0.15, 1, 0, 1, 0.6], select: [1, 0.05, 2, 0.02, 1, 0.5], move: [1, 0.06, 2, 0.02, 1, 0.5], attack: [1, 0.06, 2, 0.02, 1, 0.5],
  cash: [1, 0.08, 2, 0.03, 1, 0.5], alert: [1, 7, 1, 0, 1, 0.9], rank: [1, 0.4, 1, 0, 1, 0.7],
  thunder: [2, 0.6, 2, 0.08, 4, 0.8],
  // recordings only (no synthesised version). In the battle the engines run as loops (engines()); the films play them once.
  metal: [0, 0.07, 3, 0.1, 1, 0.45], tank: [0, 2.2, 3, 0.07, 0.9, 0.35], truck: [0, 2.2, 3, 0.08, 0.7, 0.3], dozer: [0, 2.2, 2, 0.05, 0.8, 0.3],
  heli: [0, 2.2, 3, 0.04, 1.6, 0.4], uav: [0, 2.0, 3, 0.08, 0.9, 0.25],
};
export const SFX_NAMES = Object.keys(SFX);
const UI_FIRST = ['click', 'hover', 'select', 'move', 'attack', 'error', 'place', 'ready', 'cash', 'alert', 'build'];
const sfxState = Object.create(null);
let voices = [];
const MAX_VOICES = 32, MAX_SMALL = 16, MAX_ARMS = 8;
const RATE = { salvo: 0.85 };                                                       // borrows the clips of another sound
const FIRST = new Set(['interceptor', 'intercept', 'alert', 'ready']);              // what the player must hear
const HEAVY = new Set(['cannon', 'navgun', 'artillery', 'bomb', 'explosion_m', 'explosion_l', 'collapse', 'thunder', 'jet']);
const ARMS = new Set(['rifle', 'sniper', 'mg', 'hmg', 'autocannon']);
const SMALL = new Set([...ARMS, 'explosion_s', 'crush', 'metal', 'build', 'place', 'cash', 'tank', 'truck', 'dozer', 'heli', 'uav']);
const LATE = new Set(['cannon', 'navgun', 'artillery', 'bomb', 'explosion_m', 'explosion_l', 'intercept', 'collapse', 'thunder']);
const BLEND = new Set(['cannon', 'navgun', 'artillery', 'explosion_m', 'explosion_l']);  // near and distant recording together in between
const SOUND = 200;      // units per second. True would be 300 (a unit is 1.15 m); a little slower, so that it is noticed
let pace = 1, salvo = { t: -9, n: 0 }, musicDip = 0;

// ───────────────────────────── sample generation queue (time-sliced) ─────────────────────────────
function startGeneration(sr) {
  const jobs = [];
  const add = (name, fn, n = 1) => { for (let i = 0; i < n; i++) jobs.push({ name, i, n, fn }); };
  for (const k of UI_FIRST) add(k, R[k], SFX[k][0]);
  jobs.push({ mark: 'bank' });
  for (const k of SFX_NAMES) if (R[k] && !UI_FIRST.includes(k)) add(k, R[k], SFX[k][0]);
  for (const k of ['_bird']) add(k, R[k], 3);
  for (const k of ['amb_wind', 'amb_night', 'amb_sea', 'amb_rain']) add(k, R[k]);
  let idx = 0; const pending = Object.create(null);
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let chan = null;
  const next = () => { if (chan) chan.port2.postMessage(0); else setTimeout(run, 0); };
  function run() {
    const t0 = now();
    while (idx < jobs.length) {
      const j = jobs[idx++];
      if (j.mark) { bankDone.then(next); return; }          // from here on only what has no recording is synthesised
      if (recorded[j.name]) continue;
      let h = 2166136261; for (let c = 0; c < j.name.length; c++) h = Math.imul(h ^ j.name.charCodeAt(c), 16777619);
      const data = j.fn(sr, mkRng(h + j.i * 7919), j.i);
      const ab = ctx.createBuffer(1, data.length, sr); ab.getChannelData(0).set(data);
      (pending[j.name] || (pending[j.name] = [])).push(ab);
      if (pending[j.name].length === j.n && !recorded[j.name]) SMP[j.name] = pending[j.name];
      genStats.jobs++;
      if (now() - t0 > 7) break;
    }
    const dt = now() - t0; genStats.total += dt; if (dt > genStats.maxSlice) genStats.maxSlice = dt;
    if (idx < jobs.length) next(); else { allReady = true; readyResolve(true); }
  }
  if (typeof MessageChannel !== 'undefined') { chan = new MessageChannel(); chan.port1.onmessage = run; }
  next();
}

// ───────────────────────────── recordings ─────────────────────────────
const recorded = Object.create(null);   // name -> true once its recording plays
let bankDone = Promise.resolve();
const BANK_ORDER = ['click', 'select', 'move', 'attack', 'place', 'cash', 'rifle', 'mg', 'explosion_s', 'explosion_m', 'cannon', 'autocannon', 'missile', 'rocket', 'amb_wind', 'amb_desert'];
function loadBank() {
  const names = Object.keys(BANK || {}), rank = (n) => { const i = BANK_ORDER.indexOf(n); return i < 0 ? 99 : i; };
  names.sort((a, b) => rank(a) - rank(b));
  const decode = ([off, len]) => new Promise((ok) => {
    const done = (b) => ok(b && b.length ? b : null);
    try { const p = ctx.decodeAudioData(BANK_DATA.slice(off, off + len).buffer, done, () => ok(null)); if (p && p.catch) p.catch(() => {}); } catch (e) { ok(null); }
  });
  const one = async (name) => {
    let list = (await Promise.all(BANK[name].map(decode))).filter(Boolean);
    if (!list.length) return;
    if (name.startsWith('amb_')) list = list.map((b) => {   // cross-fade the ends here, after decoding, so that the loop point is exact
      const d = loopify(b.getChannelData(0), b.sampleRate, 1.2), o = ctx.createBuffer(1, d.length, b.sampleRate); o.getChannelData(0).set(d); return o;
    });
    SMP[name] = list; recorded[name] = true;
  };
  const worker = async () => { while (names.length) { try { await one(names.shift()); } catch (e) { /* the synthesised version stays */ } } };
  bankDone = Promise.race([Promise.all([worker(), worker(), worker()]), new Promise((r) => setTimeout(r, 15000))]);
}

// ───────────────────────────── graph ─────────────────────────────
function makeImpulse(c, sr) {
  const len = (sr * 2.6) | 0, ir = c.createBuffer(2, len, sr), rnd = mkRng(4242);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let y = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, cf = 0.08 + 0.75 * Math.exp(-t * 2.2);
      y += cf * ((rnd() * 2 - 1) - y);
      d[i] = y * Math.exp(-t * 2.9) * (t < 0.012 ? t / 0.012 : 1);
    }
    for (let k = 0; k < 7; k++) { const p = ((0.011 + 0.071 * rnd()) * sr) | 0; d[p] += (rnd() < 0.5 ? -1 : 1) * (0.6 - k * 0.06); }
  }
  return ir;
}
function softClipCurve() {
  const n = 4097, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
  return c;
}
function setupLimiter(c, node) {
  node.threshold.value = -9; node.knee.value = 6; node.ratio.value = 14; node.attack.value = 0.003; node.release.value = 0.16;
}
function buildGraph(c) {
  const g = { ctx: c, sr: c.sampleRate };
  const gn = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
  g.master = gn(vol.master);
  g.sfxVol = gn(vol.sfx); g.sirenVol = gn(vol.siren);
  g.sfxIn = gn(1); g.small = gn(1); g.battle = gn(1); g.first = gn(1); g.small.connect(g.battle); g.battle.connect(g.first); g.first.connect(g.sfxIn); g.uiIn = gn(1); g.ambIn = gn(1); g.sirenIn = gn(1);
  g.revIn = gn(1); g.rev = c.createConvolver(); g.rev.buffer = makeImpulse(c, g.sr); g.revOut = gn(0.9);
  g.revIn.connect(g.rev); g.rev.connect(g.revOut);
  g.sfxComp = c.createDynamicsCompressor();
  setupSfxComp(c, g.sfxComp);
  g.sfxPost = gn(sfxCompComp);     // undo the compressor's automatic make-up gain
  g.sfxSend = gn(0.1);
  g.sfxIn.connect(g.sfxComp); g.sfxComp.connect(g.sfxPost); g.sfxPost.connect(g.sfxVol); g.sfxIn.connect(g.sfxSend); g.sfxSend.connect(g.revIn);
  g.uiIn.connect(g.sfxVol); g.ambIn.connect(g.sfxVol);
  g.sirenIn.connect(g.sirenVol);
  g.sfxVol.connect(g.master); g.sirenVol.connect(g.master);
  g.revOut.connect(g.master);     // reverb returns follow master only (sends are post source level)
  g.limiter = c.createDynamicsCompressor(); setupLimiter(c, g.limiter);
  g.limPost = gn(0.5 * limiterComp);
  g.clip = c.createWaveShaper(); g.clip.curve = softClipCurve();
  g.master.connect(g.limiter); g.limiter.connect(g.limPost); g.limPost.connect(g.clip); g.clip.connect(c.destination);
  g.pan = typeof c.createStereoPanner === 'function';
  return g;
}
// measure a DynamicsCompressor's automatic make-up gain so quiet material passes at unity
function calibrate(sr, setup, cb) {
  if (!OAC) return;
  try {
    const o = new OAC(1, (sr * 0.4) | 0, sr), osc = o.createOscillator(), g = o.createGain(), l = o.createDynamicsCompressor();
    setup(o, l); g.gain.value = 0.02; osc.frequency.value = 440; osc.connect(g); g.connect(l); l.connect(o.destination); osc.start();
    o.startRendering().then((b) => {
      const d = b.getChannelData(0); let s = 0, n = 0;
      for (let i = (d.length * 0.6) | 0; i < d.length; i++) { s += d[i] * d[i]; n++; }
      const gain = Math.sqrt(s / n) / (0.02 * Math.SQRT1_2);
      if (gain > 0.5 && gain < 8) cb(1 / gain);
    }).catch(() => {});
  } catch (e) { /* ignore */ }
}
function setupSfxComp(c, n) { n.threshold.value = -16; n.knee.value = 10; n.ratio.value = 5; n.attack.value = 0.004; n.release.value = 0.2; }
// ───────────────────────────── public: init / volumes / listener ─────────────────────────────
export function initAudio() {
  if (!AC) return false;
  try {
    if (!ctx) {
      ctx = new AC({ latencyHint: 'interactive' });
      G = buildGraph(ctx);
      calibrate(ctx.sampleRate, setupLimiter, (k) => { limiterComp = k; if (G) G.limPost.gain.value = 0.5 * k; });
      calibrate(ctx.sampleRate, setupSfxComp, (k) => { sfxCompComp = k; if (G) G.sfxPost.gain.value = k; });
      if (paused) ctx.suspend();
      loadBank();
      startGeneration(ctx.sampleRate);
      timer = setInterval(tick, 60);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', tick);
    }
    if (!paused && ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { ctx = null; G = null; return false; }
  return true;
}
export function audioReady() { return readyPromise; }
export function setVolumes(v) {
  if (!v) return;
  for (const k of ['master', 'sfx', 'music', 'siren']) if (typeof v[k] === 'number' && isFinite(v[k])) vol[k] = clamp(v[k], 0, 1);
  if (!G) return;
  const t = ctx.currentTime;
  G.master.gain.setTargetAtTime(vol.master, t, 0.03); G.sfxVol.gain.setTargetAtTime(vol.sfx, t, 0.03);
  G.sirenVol.gain.setTargetAtTime(vol.siren, t, 0.03);
}
export function setListener(x, z, height) {
  if (isFinite(x)) listener.x = x; if (isFinite(z)) listener.z = z; if (isFinite(height)) listener.h = Math.max(1, height);
}
// yaw: rotation of the camera about +Y in radians (three.js convention: at yaw 0 the view looks along -Z and +X is to the right)
export function setListenerYaw(yaw) { if (isFinite(yaw)) listener.yaw = yaw; }
/** How fast the battle runs: what is timed to it (delay, a jet passing over) keeps up. Slow motion does not stretch the delay. */
export function setPace(v) { if (v > 0) pace = clamp(v, 1, 4); }
export function pauseAudio(p) {
  paused = !!p; score.pause(paused);
  if (!ctx) return;
  try { const r = paused ? ctx.suspend() : ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ }
}

// ───────────────────────────── sfx ─────────────────────────────
// Seconds to the loudest moment of a clip, found once.
const peaks = new WeakMap();
function peakOf(b) {
  let p = peaks.get(b); if (p !== undefined) return p;
  const d = b.getChannelData(0), w = (b.sampleRate * 0.1) | 0; let m = 0, s = 0; p = 0;
  for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; if (i % w === w - 1) { if (s > m) { m = s; p = (i - w / 2) / b.sampleRate; } s = 0; } }
  peaks.set(b, p); return p;
}
const reachOf = (k) => (30 + 0.9 * listener.h) * k;
const panOf = (dx, dz) => clamp((dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / (reachOf(1) * 0.9), -1, 1) * 0.85;
const heightGain = () => clamp(1.15 - listener.h / 260, 0.5, 1);
// The rest of the battle steps back for a moment for what the player must hear (first), the small sounds for big guns and bombs (small). Pushes come late and out of order (a far bomb
// is planned before a near one), so the plan is laid out again each time: joined where they overlap.
const push = { first: { to: 0.33, hold: 0.4, back: 0.2, L: [] }, small: { to: 0.63, hold: 0.15, back: 0.13, L: [] } };
function duck(kind, t, now) {
  const d = push[kind], P = G[kind].gain; d.L = d.L.filter((x) => x > now - 1); d.L.push(t); d.L.sort((a, b) => a - b);
  P.cancelScheduledValues(now);
  for (let i = 0; i < d.L.length;) {
    const a = d.L[i]; let e = a + d.hold; while (++i < d.L.length && d.L[i] <= e) e = d.L[i] + d.hold;
    if (a >= now) P.setTargetAtTime(d.to, a, 0.006); else if (e > now) P.setTargetAtTime(d.to, now, 0.006);
    P.setTargetAtTime(1, Math.max(now, e), d.back);
  }
}
/** Plays a sound, at a place if x and z are given. o: { film: no delay, the picture is cut to it;
 *  pass, vx, vz, burner: an aircraft that is over x, z in that many seconds: the roar comes just after it and moves with it }.
 *  Returns what was started (for tests), or undefined. */
export function sfx(name, x, z, gain = 1, o = null) {
  if (!G || paused) return;
  const def = SFX[name]; const bufs = SMP[name];
  if (!def || !bufs || ctx.state !== 'running') return;
  const now = ctx.currentTime, st = sfxState[name] || (sfxState[name] = { last: -1, v: 0 }), small = SMALL.has(name), first = FIRST.has(name);
  if (now - st.last < def[1]) return;
  let g = def[5] * clamp(gain, 0, 2) * (def[3] ? 0.85 + 0.3 * Math.random() : 1), pan = 0, fc = 0, wait = 0, far = 0;
  const positional = typeof x === 'number' && typeof z === 'number' && isFinite(x) && isFinite(z);
  if (positional) {
    // loudness follows the distance on the ground; tone and delay also count how high the camera is
    const dx = x - listener.x, dz = z - listener.z, d = Math.hypot(dx, dz), D = Math.hypot(d, listener.h * 0.5), Rr = reachOf(def[4]), q = d / Rr, Q = D / Rr;
    g *= heightGain() / (1 + 1.5 * q * q);
    if (g < 0.012 || small && q > 1.2 && voices.length > 20) return;
    pan = panOf(dx, dz);
    if (Q > 0.3) fc = Math.max(d < 40 ? 5000 : 900, 18000 / (1 + 4 * Q * Q));     // air absorption
    if (SMP[name + '~']) far = BLEND.has(name) ? clamp((Q - 0.4) / 0.3, 0, 1) : Q > 0.5 + 0.1 * Math.random() ? 1 : 0;   // recorded from far away
    if (LATE.has(name) && !(o && o.film)) wait = (clamp((D - 30) / SOUND, 0, 0.8) + (name === 'intercept' ? 0.25 : 0)) / pace;   // an interception is high up
  }
  // voice bookkeeping
  let same = 0, oldestSame = null, smalls = 0, arms = 0, weak = null, weakSmall = null, weakArm = null;
  const arm = ARMS.has(name), less = (a, v) => (!a || v.eg < a.eg ? v : a);
  for (let i = voices.length - 1; i >= 0; i--) {
    const v = voices[i];
    if (v.end <= now) { voices.splice(i, 1); continue; }
    if (v.name === name) { same++; if (!oldestSame || v.start < oldestSame.start) oldestSame = v; }
    v.eg = v.g * clamp((v.end - now) / (v.end - v.start), 0.05, 1);      // a dying tail gives way first
    weak = less(weak, v);
    if (v.small) { smalls++; weakSmall = less(weakSmall, v); if (ARMS.has(v.name)) { arms++; weakArm = less(weakArm, v); } }
  }
  if (same >= def[2]) { if (oldestSame && oldestSame.eg <= g * 1.5) killVoice(oldestSame, now); else return; same--; }
  else if (arm && arms >= MAX_ARMS) { if (weakArm.eg < g) killVoice(weakArm, now); else return; }
  else if (small && smalls >= MAX_SMALL) { if (weakSmall.eg < g) killVoice(weakSmall, now); else return; }
  else if (voices.length >= MAX_VOICES) {      // the small ones make room for the others whatever their loudness
    if (!small && weakSmall) killVoice(weakSmall, now); else if (weak.eg < g || first) killVoice(weak, now); else return;
  }
  let rate = (RATE[name] || 1) * (1 + (Math.random() * 2 - 1) * def[3]);
  if (name === 'interceptor') {      // a salvo: each launch a little different and a little softer than the one before
    salvo.n = now - salvo.t < 0.6 ? salvo.n + 1 : 0; salvo.t = now; rate = 1 + [0, 0.06, -0.06, 0.03, -0.035][salvo.n % 5]; g *= [1, 0.8, 0.64, 0.5][Math.min(3, salvo.n)];
  } else g /= Math.sqrt(1 + 0.5 * same);
  st.last = now; st.v = (st.v + 1 + ((Math.random() * (bufs.length - 1)) | 0)) % bufs.length;
  // what sounds: { b: clip, r: rate, g: share, at: seconds after the start, off: seconds left out at its beginning, lp: tone }
  const L = [], other = far > 0 ? SMP[name + '~'] : null, b = bufs[st.v];
  if (far < 1) L.push({ b, r: rate, g: Math.cos(far * Math.PI / 2), at: 0, off: 0 });
  if (other) L.push({ b: other[(Math.random() * other.length) | 0], r: rate, g: Math.sin(far * Math.PI / 2), at: 0, off: 0 });
  if (name === 'intercept' && positional && !(o && o.film) && SMP['intercept~'] && Math.random() < 0.6) L.push({ b: SMP['intercept~'][(Math.random() * SMP['intercept~'].length) | 0], r: rate * 0.94, g: 0.56, at: 0.18 + 0.14 * Math.random(), off: 0, lp: 900 });   // a second, duller boom
  let move = null;
  if (o && o.pass >= 0 && positional) {      // the noise of a fast jet is behind it: loudest a third of a second after it has gone over
    const over = o.pass / pace, lead = over + 0.35 - peakOf(b) / rate; wait = Math.max(0, lead); L[0].off = Math.max(0, -lead) * rate;
    move = { x, z, vx: (o.vx || 0) * pace, vz: (o.vz || 0) * pace, t: now + over };
    if (o.burner && SMP.jetburn) { const low = SMP.jetburn[0], r2 = rate, at = over + 1.15 - peakOf(low) / r2 - wait; L.push({ b: low, r: r2, g: 0.7, at: Math.max(0, at), off: Math.max(0, -at) * r2 }); }
    pan = panOf(x - move.vx * over - listener.x, z - move.vz * over - listener.z);
  }
  const start = now + wait, gn = ctx.createGain(), srcs = []; let end = start, node = gn, p = null;
  gn.gain.value = g;
  if (fc) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = fc; f.Q.value = 0.5; node.connect(f); node = f; }
  if ((pan || move) && G.pan) { p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
  node.connect(!positional ? G.uiIn : first ? G.sfxIn : small ? G.small : G.battle);
  if (!positional && (name === 'rank' || name === 'thunder')) { const s = ctx.createGain(); s.gain.value = 0.25; gn.connect(s); s.connect(G.revIn); }
  const v = { name, g, eg: g, start, end, small, placed: positional, srcs, gn, p, move, out: node, layers: L, wait, far, fc, pan };
  let live = L.length;
  for (const l of L) {
    const src = ctx.createBufferSource(), t = start + l.at, lg = ctx.createGain(); src.buffer = l.b; src.playbackRate.value = l.r; let n = src;
    if (l.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = l.lp; f.Q.value = 0.5; n.connect(f); n = f; }
    if (l.off) { lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(l.g, t + 0.15); } else lg.gain.value = l.g;
    n.connect(lg); lg.connect(gn); src.start(t, l.off); srcs.push(src); end = Math.max(end, t + (l.b.duration - l.off) / l.r);
    src.onended = () => { if (--live) return; try { v.out.disconnect(); } catch (e) { /* */ } v.end = 0; };
  }
  // in a dense battle every shot of a big gun lies over the tails of those before it, instead of all of them making one long rumble
  if (BLEND.has(name)) for (const j of voices) if (HEAVY.has(j.name) && !j.move && start - j.start > 0.35 && !j.low) { j.low = true; j.gn.gain.setTargetAtTime(j.g * 0.5, start, 0.08); }
  v.end = end; voices.push(v);
  if (name === 'bomb') for (const j of voices) if (j.name === 'jet' && !j.dip) { j.dip = true; j.gn.gain.setTargetAtTime(j.g * 0.7, start, 0.03); }   // the bombs of a strike are heard through its engines
  if (first ? !positional || g >= 0.15 : HEAVY.has(name) && positional && g >= 0.3) duck(first ? 'first' : 'small', start, now);
  if (first) musicDip = Math.max(musicDip, start + 0.5);
  return v;
}
function killVoice(v, now) {
  try { v.gn.gain.cancelScheduledValues(now); v.gn.gain.setTargetAtTime(0, now, 0.035); } catch (e) { /* */ }
  for (const s of v.srcs) try { s.stop(now + 0.2); } catch (e) { /* */ }
  v.end = 0; const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1);
}
/** The battle is left (or a film begins: waiting = true, only what has not been heard yet): nothing of it may sound later. The interface goes on. */
export function silence(waiting = false) {
  if (!G) return; const now = ctx.currentTime;
  for (const v of [...voices]) if (v.placed && (!waiting || v.start > now + 0.01)) killVoice(v, now);
  engines([]);
}

// ───────────────────────────── engines ─────────────────────────────
// A few loops that follow the units nearest to the view, instead of clips that go on after their unit has stopped. slot: [recording, which, level, reach]
const LOOP = {
  heavy: ['tank', 0, 0.35, 0.9], heavy2: ['tank', 0, 0.3, 0.9], light: ['truck', 0, 0.3, 0.7], dozer: ['dozer', 0, 0.3, 0.8],
  heli: ['heli', 1, 0.4, 1.6], uav: ['uav', 0, 0.25, 0.9], drone: ['uav', 0, 0.4, 1.6], ship: ['ship', 0, 0.34, 1.3],
};
const MAX_LOOPS = 5, loops = Object.create(null), loopBufs = Object.create(null); let enginesAt = -9;
// the clips fade in and out over 0.7 s: laid over each other at equal power they make a loop without a seam
function loopOf(name, i) {
  const k = name + i; if (loopBufs[k]) return loopBufs[k];
  const b = SMP[name] && SMP[name][Math.min(i, SMP[name].length - 1)]; if (!b) return null;
  const s = b.getChannelData(0), sr = b.sampleRate, x = (0.7 * sr) | 0, n = s.length - x, o = ctx.createBuffer(1, n, sr), d = o.getChannelData(0);
  d.set(s.subarray(0, n)); for (let j = 0; j < x; j++) { const w = j / x, c = Math.cos(w * Math.PI / 2) ** 2; d[j] = (s[j] + s[n + j]) / Math.max(0.3, Math.hypot(w, c)); }
  return (loopBufs[k] = o);
}
/** What runs near the view now: { slot: { x, z, rate, gain } }. Call it several times a second; a slot that is missing falls silent within 0.4 s. */
export function engines(list) {
  if (!G) return; const t = ctx.currentTime, on = []; enginesAt = t;
  if (!paused && ctx.state === 'running' && !Array.isArray(list)) for (const k in list) {
    const def = LOOP[k], e = list[k]; if (!def) continue; const dx = e.x - listener.x, dz = e.z - listener.z, Rr = reachOf(def[3]), q = Math.hypot(dx, dz) / Rr, Q = Math.hypot(dx, dz, listener.h * 0.5) / Rr;
    const g = def[2] * (e.gain ?? 1) * heightGain() / (1 + 1.5 * q * q); if (g > 0.006) on.push({ k, def, g, rate: e.rate || 1, pan: panOf(dx, dz), fc: Math.max(900, 18000 / (1 + 3 * Q * Q)), sort: k === 'drone' ? 9 : g });
  }
  on.sort((a, b) => b.sort - a.sort); if (on.length > MAX_LOOPS) on.length = MAX_LOOPS;
  for (const o of on) {
    let l = loops[o.k];
    if (!l) {
      const b = loopOf(o.def[0], o.def[1]); if (!b) continue; const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = G.pan ? ctx.createStereoPanner() : ctx.createGain();
      src.buffer = b; src.loop = true; f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = o.fc; g.gain.value = 0; src.playbackRate.value = o.rate; if (p.pan) p.pan.value = o.pan;
      src.connect(f); f.connect(g); g.connect(p); p.connect(G.small); src.start(t, Math.random() * b.duration); l = loops[o.k] = { src, f, g, p, off: 0 };
    }
    l.off = 0; l.want = o.g; l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(o.g, t, 0.2); l.f.frequency.setTargetAtTime(o.fc, t, 0.15); l.src.playbackRate.setTargetAtTime(o.rate, t, 0.25); if (l.p.pan) l.p.pan.setTargetAtTime(o.pan, t, 0.15);
  }
  for (const k in loops) if (!on.some((o) => o.k === k)) hushLoop(k, t);
}
function hushLoop(k, t) {
  const l = loops[k]; if (!l.off) { l.off = t; l.want = 0; l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.09); }
  else if (t - l.off > 1) { try { l.src.stop(); l.p.disconnect(); } catch (e) { /* */ } delete loops[k]; }
}
function engineTick(t) { if (t - enginesAt > 1) for (const k in loops) hushLoop(k, t); }      // nobody steers them any more: a film, the table at the end

// ───────────────────────────── voices in the street ─────────────────────────────
// People near the camera and the crowd of a demonstration (src/street.js). They have their own volume, the one of the speakers, and close ears:
// what is said is heard from a low camera only. bank: { name: [offset, length, loopStart?, loopEnd?] } in one block of Ogg Opus.
const TALK = Object.create(null); let talkVol = 0, talkBus = null, talkBank = null;
export function talkLoad(bank, data) {
  if (!G || talkBank === bank) return; talkBank = bank;
  talkBus = ctx.createGain(); talkBus.gain.value = talkVol; talkBus.connect(G.limiter); const send = ctx.createGain(); send.gain.value = 0.07; talkBus.connect(send); send.connect(G.rev);
  for (const [name, [off, len, a, b]] of Object.entries(bank)) try { const p = ctx.decodeAudioData(data.slice(off, off + len).buffer, (buf) => { TALK[name] = { buf, a, b }; }, () => {}); if (p && p.catch) p.catch(() => {}); } catch (e) { /* stays silent */ }
}
export function talkVolume(v) { v = clamp(+v || 0, 0, 1); if (v === talkVol) return; talkVol = v; if (talkBus) talkBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }
/** how loud, where and how dull something at x, z sounds from the camera; reach: 1 for a voice, more for a crowd */
export function talkAt(x, z, reach = 1) {
  const dx = x - listener.x, dz = z - listener.z, d = Math.hypot(dx, dz), q = Math.hypot(d, listener.h * 0.5) / (26 * reach), cs = Math.cos(listener.yaw), sn = Math.sin(listener.yaw);
  return { g: clamp(1.35 / (1 + 0.9 * q * q * q), 0, 1), pan: clamp((dx * cs - dz * sn) / (24 + 0.7 * listener.h), -1, 1) * 0.8, fc: Math.max(900, 16000 / (1 + 0.8 * q * q)) };
}
/** plays a clip of the bank at a place; returns { dur, move(), stop(fade) } or null when it cannot be heard */
export function talk(name, x, z, { gain = 1, reach = 1, loop = false, fade = 0.02 } = {}) {
  const T = TALK[name]; if (!T || !talkBus || paused || !talkVol || ctx.state !== 'running') return null; const w = talkAt(x, z, reach); if (w.g < 0.05 && !loop) return null;
  const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = G.pan ? ctx.createStereoPanner() : ctx.createGain(); src.buffer = T.buf; f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = w.fc; g.gain.value = 0; g.gain.setTargetAtTime(gain * w.g, t, fade); if (p.pan) p.pan.value = w.pan;
  src.connect(f); f.connect(g); g.connect(p); p.connect(talkBus); if (loop) { src.loop = true; src.loopStart = T.a || 0; src.loopEnd = T.b || T.buf.duration; } let on = true; src.onended = () => { on = false; try { p.disconnect(); } catch (e) { /* */ } }; src.start(t);
  return { dur: T.buf.duration, get on() { return on; }, get pos() { const l = (T.b || T.buf.duration) - (T.a || 0), e = ctx.currentTime - t; return loop && e > (T.b || 0) ? (T.a || 0) + (e - (T.a || 0)) % l : e; },
    move() { if (!on) return; const w = talkAt(x, z, reach), n = ctx.currentTime; g.gain.setTargetAtTime(gain * w.g, n, 0.15); f.frequency.setTargetAtTime(w.fc, n, 0.15); if (p.pan) p.pan.setTargetAtTime(w.pan, n, 0.15); },
    stop(s = 0.4) { if (!on) return; const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, s / 3); try { src.stop(n + s * 1.6); } catch (e) { /* */ } } };
}

// ───────────────────────────── siren ─────────────────────────────
let sirenNodes = null, sirenOn = false;
export function siren(on) {
  on = !!on;
  if (!G) { sirenOn = false; return; }
  if (on === sirenOn) return;
  sirenOn = on;
  const t = ctx.currentTime;
  if (on) {
    for (let i = 0; i < 8; i++) duck('first', t + 0.2 + i * 0.35, t);      // its first three seconds are heard over any battle
    if (sirenNodes) { clearTimeout(sirenNodes.to); sirenNodes.out.gain.cancelScheduledValues(t); sirenNodes.out.gain.setTargetAtTime(1.7, t, 0.4); return; }
    const out = ctx.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1.7, t, 0.45);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 850; pk.Q.value = 1.2; pk.gain.value = 7;
    const trem = ctx.createGain(); trem.gain.value = 0.85;
    const tl = ctx.createOscillator(); tl.frequency.value = 5.3; const tg = ctx.createGain(); tg.gain.value = 0.1; tl.connect(tg); tg.connect(trem.gain);
    lp.connect(pk); pk.connect(trem); trem.connect(out); out.connect(G.sirenIn);
    const send = ctx.createGain(); send.gain.value = 0.35; out.connect(send); send.connect(G.revIn);
    const all = [tl];
    // two horns a minor third apart; the second one's sweep lags behind, so the interval keeps opening and closing
    for (const [f, lag, lvl, pn] of [[430, 0, 0.115, -0.35], [430 * 1.189, 1.7, 0.078, 0.35]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = -500;
      const l = ctx.createOscillator(); l.type = 'triangle'; l.frequency.value = 1 / 7.5;
      const lg = ctx.createGain(); lg.gain.value = 520; l.connect(lg); lg.connect(o.detune);
      const g = ctx.createGain(); g.gain.value = lvl; o.connect(g);
      if (G.pan) { const p = ctx.createStereoPanner(); p.pan.value = pn; g.connect(p); p.connect(lp); } else g.connect(lp);
      o.start(t); l.start(t + lag); all.push(o, l);
    }
    tl.start(t);
    sirenNodes = { out, all, to: 0 };
  } else if (sirenNodes) {
    const sn = sirenNodes;
    sn.out.gain.cancelScheduledValues(t); sn.out.gain.setTargetAtTime(0, t, 0.7);
    sn.to = setTimeout(() => { if (sirenNodes === sn && !sirenOn) { for (const o of sn.all) { try { o.stop(); } catch (e) { /* */ } } try { sn.out.disconnect(); } catch (e) { /* */ } sirenNodes = null; } }, 4500);
  }
}

// ───────────────────────────── ambient ─────────────────────────────
const AMB = {
  day: { buf: 'amb_wind', g: 0.15, lfo: [0.07, 0.3], birds: true },
  night: { buf: 'amb_night', g: 0.13, lfo: [0.05, 0.15] },
  desert: { buf: 'amb_wind', g: 0.26, lfo: [0.09, 0.45], bp: [650, 1.6, 0.045, 320], rec: 'amb_desert', recG: 0.17 },
  sea: { buf: 'amb_sea', g: 0.28, lfo: [0.06, 0.2] },
  rain: { buf: 'amb_rain', g: 0.12, lfo: [0.11, 0.15] },
};
let ambWant = null, ambCur = null, ambKind = null, nextBird = 0, nextFar = 0;
export function ambient(kind) { ambWant = AMB[kind] ? kind : null; if (G) updateAmbient(); }
function updateAmbient() {
  if (ambWant === ambKind) return;
  const t = ctx.currentTime;
  if (ambWant && !SMP[AMB[ambWant].rec] && !SMP[AMB[ambWant].buf]) return;      // buffer not rendered yet: retried from tick()
  if (ambCur) {
    const old = ambCur; old.out.gain.cancelScheduledValues(t); old.out.gain.setTargetAtTime(0, t, 0.8);
    setTimeout(() => { for (const n of old.all) { try { n.stop(); } catch (e) { /* */ } } try { old.out.disconnect(); } catch (e) { /* */ } }, 5000);
    ambCur = null;
  }
  ambKind = ambWant;
  if (!ambKind) return;
  const d = AMB[ambKind], rec = !!SMP[d.rec], b = SMP[rec ? d.rec : d.buf][0], out = ctx.createGain(), all = [];
  out.gain.value = 0; out.gain.setTargetAtTime(rec ? d.recG : d.g, t, 0.9);
  let dest = out;
  if (d.bp && !rec) {
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = d.bp[0]; f.Q.value = d.bp[1];
    const l = ctx.createOscillator(); l.frequency.value = d.bp[2]; const lg = ctx.createGain(); lg.gain.value = d.bp[3]; l.connect(lg); lg.connect(f.frequency); l.start(t); all.push(l);
    const dry = ctx.createGain(); dry.gain.value = 0.35; const mixIn = ctx.createGain(); mixIn.connect(f); mixIn.connect(dry); f.connect(out); dry.connect(out); dest = mixIn;
  }
  const lv = ctx.createGain(); lv.gain.value = 1 - d.lfo[1]; lv.connect(dest);
  const lo = ctx.createOscillator(); lo.frequency.value = d.lfo[0]; const lg2 = ctx.createGain(); lg2.gain.value = d.lfo[1]; lo.connect(lg2); lg2.connect(lv.gain); lo.start(t); all.push(lo);
  for (const [off, pn] of [[0, -0.7], [b.duration * 0.46, 0.7]]) {
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
    if (G.pan) { const p = ctx.createStereoPanner(); p.pan.value = pn; s.connect(p); p.connect(lv); } else s.connect(lv);
    s.start(t, off); all.push(s);
  }
  out.connect(G.ambIn);
  ambCur = { out, all }; nextBird = t + 2;
}
function ambientTick(t) {
  if (ambWant !== ambKind) updateAmbient();
  if (ambKind && AMB[ambKind].birds && t >= nextBird && SMP._bird) {
    nextBird = t + 1.5 + Math.random() * 8;
    const bs = SMP._bird, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bs[(Math.random() * bs.length) | 0]; s.playbackRate.value = recorded._bird ? 0.94 + Math.random() * 0.14 : 0.85 + Math.random() * 0.4; g.gain.value = (0.03 + Math.random() * 0.05) * (recorded._bird ? 1.4 : 1);
    s.connect(g); let n = g;
    if (G.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); n = p; }
    n.connect(G.ambIn); const sd = ctx.createGain(); sd.gain.value = 0.5; g.connect(sd); sd.connect(G.revIn);
    s.onended = () => { try { n.disconnect(); sd.disconnect(); } catch (e) { /* */ } };
    s.start(t + 0.02); if (Math.random() < 0.4 && !recorded._bird) nextBird = t + 0.35 + Math.random() * 0.3;
  }
  if (ambKind && intensity > 0.12 && t >= nextFar && SMP.battle_far) {      // fighting beyond the horizon
    nextFar = t + 2.5 + Math.random() * (9 - 5 * intensity);
    const bs = SMP.battle_far, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bs[(Math.random() * bs.length) | 0]; s.playbackRate.value = 0.88 + Math.random() * 0.2; g.gain.value = (0.08 + 0.14 * intensity) * (0.6 + Math.random() * 0.4);
    s.connect(g); let n = g;
    if (G.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); n = p; }
    n.connect(G.ambIn); s.onended = () => { try { n.disconnect(); } catch (e) { /* */ } }; s.start(t + 0.02);
  }
}

/** One far rumble in a quiet minute, from the side where the enemy stands. late: seconds until it is heard, after its light. */
export function farWar(gain, pan, late = 0) {
  if (!G || paused || ctx.state !== 'running' || !SMP.battle_far) return;
  const bs = SMP.battle_far, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bs[(Math.random() * bs.length) | 0]; s.playbackRate.value = 0.82 + Math.random() * 0.2; g.gain.value = gain;
  s.connect(g); let n = g; if (G.pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
  n.connect(G.ambIn); s.onended = () => { try { n.disconnect(); } catch (e) { /* */ } }; s.start(ctx.currentTime + late);
}

// ───────────────────────────── public: music (recorded score, src/score.js) ─────────────────────────────
let intensity = 0;
// 'menu' | 'game' (calm, tension and battle follow setIntensity) | 'victory' | 'defeat' | null
export function music(mode) { score.play(mode); }
export function setIntensity(v) { if (isFinite(v)) intensity = clamp(v, 0, 1); }
function tick() {
  if (!G) return;
  const t = ctx.currentTime;
  score.update(vol.master * vol.music * (t < musicDip ? 0.7 : 1), intensity, paused);      // the music leaves a little room for launches and interceptions
  if (ctx.state !== 'running') return;
  engineTick(t);
  for (const v of voices) if (v.move && v.p && v.end > t) { const m = v.move, s = t - m.t; v.p.pan.setTargetAtTime(panOf(m.x + m.vx * s - listener.x, m.z + m.vz * s - listener.z), t, 0.05); }
  ambientTick(t);
  if (voices.length > 24) voices = voices.filter((v) => v.end > t);
}

// ───────────────────────────── test hooks (harmless in production) ─────────────────────────────
export const _test = {
  stats: () => ({ gen: genStats, voices: voices.length, allReady, limiterComp, sfxCompComp, recorded: Object.keys(recorded), state: ctx ? ctx.state : 'none', sr: ctx ? ctx.sampleRate : 0 }),
  buffers: () => SMP,
  context: () => ctx,
  voices: () => voices, loops: () => loops, table: () => SFX, tick,
  graph: () => G,
  music: () => score.state(),
};
