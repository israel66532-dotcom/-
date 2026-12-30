// Seven Fronts — audio engine (WebAudio, no dependencies).
// Effects and ambiences are real recordings (audio-bank.js, credits in public/CREDITS.txt [Sounds]); each one has a
// synthesised version here that is used when its recording is missing. The siren, the interface tones and every note
// of the score are generated here; the music is an original composition.
//
// Public API: talkLoad, talkVolume, talkAt, talk (voices in the street), initAudio, setVolumes, setListener, setListenerYaw, sfx, siren, ambient, music,
// setIntensity, pauseAudio, audioReady, SFX_NAMES, _test (offline render hooks for the harness).

import { BANK, BANK_DATA } from './audio-bank.js';

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;

let ctx = null;          // realtime AudioContext
let G = null;            // realtime graph
let paused = false;
let timer = null;
const vol = { master: 0.8, sfx: 0.8, music: 0.6, siren: 0.8 };
const listener = { x: 0, z: 0, h: 60, yaw: 0 };
const SMP = Object.create(null);      // name -> [AudioBuffer]
let musicReady = false, allReady = false;
let readyResolve; const readyPromise = new Promise((r) => { readyResolve = r; });
let genStats = { total: 0, maxSlice: 0, jobs: 0 };
let limiterComp = 0.6, sfxCompComp = 0.45;   // make-up compensation of the compressors (measured at init)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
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

// Karplus-Strong string
function ksString(out, sr, f, g, rnd, t60, bright, pick, t0 = 0) {
  const s = clamp(90 / f, 0.04, 0.5), D = sr / f - s, M = Math.ceil(D) + 3, dl = new Float32Array(M);
  const N = Math.round(D), exc = new Float32Array(N), pk = Math.max(1, Math.round(pick * N));
  // plucked-string excitation: harmonic k has amplitude sin(k·pi·pick)/k^p (deterministic body) plus a little noise
  const H = Math.min(48, (N / 2) | 0), pw = 1.55 - bright, beta = pick;
  for (let k = 1; k <= H; k++) {
    const a = Math.sin(k * Math.PI * beta) / Math.pow(k, pw) * (0.8 + 0.4 * rnd()), ph = rnd() * 0.6, w = 6.283185307 * k / N;
    for (let i = 0; i < N; i++) exc[i] += a * Math.sin(w * i + ph);
  }
  for (let i = 0; i < N; i++) exc[i] += (rnd() * 2 - 1) * 0.05;
  for (let i = 0; i < Math.min(N, 8); i++) exc[i] *= i / 8;
  let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(exc[i]));
  const rho = Math.pow(10, -3 / (f * t60)), o0 = (t0 * sr) | 0, n = out.length - o0;
  let w = 0, y1 = 0;
  for (let i = 0; i < n; i++) {
    let rp = w - D; if (rp < 0) rp += M;
    const i0 = rp | 0, fr = rp - i0, a = dl[i0], b = dl[i0 + 1 >= M ? 0 : i0 + 1];
    const v = a + (b - a) * fr, lp = (1 - s) * v + s * y1; y1 = v;
    dl[w] = (i < N ? exc[i] / (m || 1) : 0) + rho * lp;
    if (++w >= M) w = 0;
    out[o0 + i] += (v + (i < N ? exc[i] / (m || 1) : 0)) * g;
  }
}
function oudNote(sr, rnd, midi) {
  const f = mtof(midi), t60 = 3.0 - ((midi - 36) / 52) * 1.3, dur = Math.min(2.6, t60 * 0.85), o = buf(sr, dur);
  const br = 0.45 + 0.15 * rnd();
  ksString(o, sr, f * 0.9988, 0.5, rnd, t60, br, 0.11);
  ksString(o, sr, f * 1.0012, 0.45, rnd, t60 * 0.92, br * 0.9, 0.14, 0.004);   // paired course
  mix(o, flt(nz(sr, rnd, 0.03, 0.0005, 0.006), sr, 'bp', 2400, 1500, 1.2), 0.3, 0, sr); // plectrum
  const body = o.slice();
  mix(o, flt(body.slice(), sr, 'bp', 185, 185, 3), 0.55, 0, sr);
  mix(o, flt(body, sr, 'bp', 410, 410, 3.5), 0.3, 0, sr);
  flt(o, sr, 'hp', 60); flt(o, sr, 'lp', 8000, 3600, 0.6, 0.5);
  return norm(fade(o, sr, 0.0005, 0.25), 0.9);
}
function stabNote(sr, rnd, midi) { // short spiccato / muted pluck for the 16th ostinato
  const f = mtof(midi), o = buf(sr, 0.42);
  mix(o, tn(sr, 0.42, f * 0.996, f * 0.996, 0, 0.004, 0.1, 0.02, 1), 0.5, 0, sr);
  mix(o, tn(sr, 0.42, f * 1.004, f * 1.004, 0, 0.004, 0.1, 0.02, 1), 0.5, 0, sr);
  mix(o, tn(sr, 0.42, f * 0.5, f * 0.5, 0, 0.004, 0.12, 0.02, 3), 0.35, 0, sr);
  mix(o, nz(sr, rnd, 0.05, 0.002, 0.012), 0.25, 0, sr);
  flt(o, sr, 'lp', 5000, 650, 1.3, 0.07);
  flt(o, sr, 'hp', 45);
  return norm(fade(sat(o, 1.6), sr, 0.001, 0.08), 0.9);
}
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
  victory(sr, r) {
    const o = buf(sr, 4.6), q = 0.125;
    const ph = [[0, 69, 6], [6, 71, 2], [8, 69, 2], [10, 66, 2], [12, 67, 4], [16, 69, 2], [18, 74, 15]];
    for (const [s, m, d] of ph) { brassTone(o, sr, s * q, d * q * 0.92, mtof(m), 0.8, 2800); brassTone(o, sr, s * q, d * q * 0.92, mtof(m - 12), 0.6, 1600); }
    brassTone(o, sr, 0, 2.2, mtof(38), 0.6, 700); brassTone(o, sr, 0, 2.2, mtof(45), 0.4, 800);
    for (const m of [38, 50, 57, 66]) brassTone(o, sr, 2.25, 1.85, mtof(m), 0.5, 1800);
    for (const t of [0, 2.25]) { mix(o, tn(sr, 1.2, 80, 42, 0.07, 0.001, 0.4), 1, t, sr); mix(o, flt(nz(sr, r, 0.5, 0.001, 0.12), sr, 'lp', 900, 200), 0.6, t, sr); }
    return norm(fade(sat(o, 1.1), sr, 0, 0.5), 0.8);
  },
  defeat(sr, r) {
    const o = buf(sr, 4.8);
    const ph = [[0, 69, 0.9], [0.9, 67, 0.45], [1.35, 66, 0.45], [1.8, 63, 0.9], [2.7, 62, 1.7]];
    for (const [t, m, d] of ph) { brassTone(o, sr, t, d, mtof(m - 12), 0.8, 900); brassTone(o, sr, t, d, mtof(m - 24), 0.6, 600); }
    brassTone(o, sr, 0, 1.8, mtof(38), 0.5, 500); brassTone(o, sr, 1.8, 0.9, mtof(39), 0.5, 500); brassTone(o, sr, 2.7, 1.7, mtof(26), 0.7, 400);
    for (const t of [0, 2.7]) { mix(o, tn(sr, 1.4, 70, 36, 0.09, 0.001, 0.5), 0.9, t, sr); mix(o, flt(nz(sr, r, 0.5, 0.002, 0.15), sr, 'lp', 500, 150), 0.5, t, sr); }
    return norm(fade(sat(o, 1.1), sr, 0, 0.7), 0.8);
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

  // ── music instruments ──
  dum(sr, r) {
    const o = buf(sr, 0.6), v = 0.97 + 0.06 * r();
    mix(o, tn(sr, 0.6, 128 * v, 80 * v, 0.04, 0.001, 0.17), 1, 0, sr);
    mix(o, flt(nz(sr, r, 0.12, 0.0005, 0.028), sr, 'bp', 320, 220, 1), 0.8, 0, sr);
    mix(o, flt(nz(sr, r, 0.02, 0.0002, 0.004), sr, 'bp', 1500, 1500, 1), 0.3, 0, sr);
    return norm(fade(sat(o, 1.3), sr, 0, 0.1), 0.9);
  },
  tek(sr, r) {
    const o = buf(sr, 0.22), v = 0.95 + 0.1 * r();
    mix(o, flt(nz(sr, r, 0.15, 0.0002, 0.03), sr, 'bp', 2700 * v, 2300 * v, 4), 1, 0, sr);
    mix(o, tn(sr, 0.2, 1120 * v, 1080 * v, 0, 0.0003, 0.04), 0.35, 0, sr);
    mix(o, tn(sr, 0.2, 430 * v, 410 * v, 0, 0.0003, 0.05), 0.2, 0, sr);
    return norm(fade(o, sr, 0, 0.05), 0.9);
  },
  ka(sr, r) {
    const o = buf(sr, 0.12), v = 0.95 + 0.1 * r();
    mix(o, flt(nz(sr, r, 0.1, 0.0002, 0.016), sr, 'bp', 1800 * v, 1600 * v, 3), 1, 0, sr);
    mix(o, tn(sr, 0.1, 760 * v, 740 * v, 0, 0.0003, 0.02), 0.25, 0, sr);
    return norm(fade(o, sr, 0, 0.03), 0.9);
  },
  taiko(sr, r) {
    const o = buf(sr, 1.3), v = 0.96 + 0.08 * r();
    mix(o, tn(sr, 1.3, 104 * v, 56 * v, 0.06, 0.001, 0.28), 1.1, 0, sr);
    mix(o, flt(nz(sr, r, 0.6, 0.0005, 0.16), sr, 'lp', 700, 150, 0.8, 0.08), 0.9, 0, sr);
    mix(o, flt(nz(sr, r, 0.03, 0.0002, 0.006), sr, 'bp', 1900, 1900, 1), 0.5, 0, sr);
    return norm(fade(sat(o, 1.8), sr, 0, 0.3), 0.92);
  },
  riq(sr, r) {
    const o = buf(sr, 0.16), v = 0.95 + 0.1 * r();
    mix(o, flt(nz(sr, r, 0.15, 0.0005, 0.035), sr, 'hp', 6000), 0.8, 0, sr);
    mix(o, tn(sr, 0.15, 5300 * v, 5300 * v, 0, 0.0005, 0.03), 0.25, 0, sr);
    mix(o, tn(sr, 0.15, 7900 * v, 7900 * v, 0, 0.0005, 0.025), 0.2, 0, sr);
    return norm(fade(o, sr, 0, 0.04), 0.8);
  },
  snare(sr, r) {
    const o = buf(sr, 0.28), v = 0.95 + 0.1 * r();
    mix(o, flt(nz(sr, r, 0.25, 0.0005, 0.07), sr, 'bp', 2100 * v, 1500, 0.7), 1, 0, sr);
    mix(o, tn(sr, 0.15, 205 * v, 180 * v, 0.02, 0.0005, 0.05), 0.6, 0, sr);
    return norm(fade(sat(o, 1.5), sr, 0, 0.06), 0.9);
  },
  riser(sr, r) {
    const L = 2.3077, o = flt(nz(sr, r, L, L * 0.98, 0.02), sr, 'bp', 300, 5200, 1.6), n = o.length;
    for (let i = 0; i < n; i++) { const w = i / n; o[i] *= w * w; }
    mix(o, tn(sr, L, 60, 240, 0, L * 0.98, 0.02), 0.03, 0, sr);
    return norm(fade(o, sr, 0.01, 0.012), 0.8);
  },
  impact(sr, r) {
    const o = buf(sr, 3.2);
    mix(o, tn(sr, 2.6, 62, 27, 0.25, 0.002, 0.8), 1.2, 0, sr);
    mix(o, flt(nz(sr, r, 3.0, 0.002, 0.6), sr, 'lp', 1400, 130, 0.7, 0.25), 0.8, 0, sr);
    mix(o, flt(nz(sr, r, 0.05, 0.0003, 0.01), sr, 'bp', 1200, 1200, 0.8), 0.5, 0, sr);
    return norm(fade(sat(o, 1.6), sr, 0, 0.8), 0.92);
  },

  // ── ambience ──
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
  cannon: [3, 0.07, 5, 0.05, 1.8, 0.85], artillery: [2, 0.1, 4, 0.05, 2.4, 0.9], missile: [3, 0.08, 4, 0.06, 1.4, 0.45],
  rocket: [3, 0.07, 5, 0.07, 1.5, 0.5], interceptor: [3, 0.1, 4, 0.05, 2.0, 0.6], intercept: [3, 0.1, 4, 0.06, 3.0, 0.7],
  laser: [2, 0.08, 3, 0.03, 1.2, 0.4], bomb: [2, 0.12, 3, 0.04, 2.4, 0.9], explosion_s: [3, 0.06, 5, 0.08, 1.3, 0.6],
  explosion_m: [3, 0.08, 4, 0.07, 1.8, 0.8], explosion_l: [2, 0.12, 3, 0.06, 2.6, 1.0], collapse: [2, 0.25, 2, 0.06, 2.2, 0.85],
  jet: [2, 0.4, 2, 0.06, 2.5, 0.6], drone: [3, 0.15, 3, 0.08, 1.0, 0.35], build: [1, 0.15, 2, 0.04, 1, 0.5],
  ready: [1, 0.2, 2, 0, 1, 0.6], place: [1, 0.05, 2, 0.03, 1, 0.6], click: [1, 0.02, 3, 0.02, 1, 0.6], hover: [1, 0.03, 2, 0.02, 1, 0.6],
  error: [1, 0.15, 1, 0, 1, 0.6], select: [1, 0.05, 2, 0.02, 1, 0.5], move: [1, 0.06, 2, 0.02, 1, 0.5], attack: [1, 0.06, 2, 0.02, 1, 0.5],
  cash: [1, 0.08, 2, 0.03, 1, 0.5], alert: [1, 7, 1, 0, 1, 0.6], rank: [1, 0.4, 1, 0, 1, 0.7], victory: [1, 2, 1, 0, 1, 0.9],
  defeat: [1, 2, 1, 0, 1, 0.9], thunder: [2, 0.6, 2, 0.08, 4, 0.8],
  // recordings only (no synthesised version). Engines last about 5 s with soft ends: call again every 2.5–4 s while the unit moves.
  metal: [0, 0.07, 3, 0.1, 1, 0.45], tank: [0, 2.2, 3, 0.07, 0.9, 0.35], truck: [0, 2.2, 3, 0.08, 0.7, 0.3], dozer: [0, 2.2, 2, 0.05, 0.8, 0.3],
  heli: [0, 2.2, 3, 0.04, 1.6, 0.4], uav: [0, 2.0, 3, 0.08, 0.9, 0.25],
};
export const SFX_NAMES = Object.keys(SFX);
const UI_FIRST = ['click', 'hover', 'select', 'move', 'attack', 'error', 'place', 'ready', 'cash', 'alert', 'build'];
const OUD_LO = 36, OUD_HI = 88, STAB_LO = 36, STAB_HI = 66;
const sfxState = Object.create(null);
let voices = [];
const MAX_VOICES = 32;

// ───────────────────────────── sample generation queue (time-sliced) ─────────────────────────────
function startGeneration(sr) {
  const jobs = [];
  const add = (name, fn, n = 1) => { for (let i = 0; i < n; i++) jobs.push({ name, i, n, fn }); };
  for (const k of UI_FIRST) add(k, R[k], SFX[k][0]);
  for (const k of ['dum', 'tek', 'ka']) add(k, R[k], 2);
  for (const k of ['taiko', 'riq', 'snare', 'riser', 'impact']) add(k, R[k], k === 'taiko' ? 2 : 1);
  for (let m = OUD_LO; m <= OUD_HI; m += 2) add('oud' + m, (s, r) => oudNote(s, r, m));
  for (let m = STAB_LO; m <= STAB_HI; m += 3) add('stab' + m, (s, r) => stabNote(s, r, m));
  jobs.push({ mark: 'music' }, { mark: 'bank' });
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
      if (j.mark === 'music') { musicReady = true; continue; }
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
    if (idx < jobs.length) next(); else { musicReady = true; allReady = true; readyResolve(true); }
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
function buildGraph(c, raw = false) {
  const g = { ctx: c, sr: c.sampleRate };
  const gn = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
  g.master = gn(vol.master);
  g.sfxVol = gn(vol.sfx); g.musicVol = gn(vol.music); g.sirenVol = gn(vol.siren);
  g.sfxIn = gn(1); g.uiIn = gn(1); g.ambIn = gn(1); g.musicIn = gn(1); g.sirenIn = gn(1);
  g.revIn = gn(1); g.rev = c.createConvolver(); g.rev.buffer = makeImpulse(c, g.sr); g.revOut = gn(0.9);
  g.revIn.connect(g.rev); g.rev.connect(g.revOut);
  g.sfxComp = c.createDynamicsCompressor();
  setupSfxComp(c, g.sfxComp);
  g.sfxPost = gn(sfxCompComp);     // undo the compressor's automatic make-up gain
  g.sfxSend = gn(0.1);
  g.sfxIn.connect(g.sfxComp); g.sfxComp.connect(g.sfxPost); g.sfxPost.connect(g.sfxVol); g.sfxIn.connect(g.sfxSend); g.sfxSend.connect(g.revIn);
  g.uiIn.connect(g.sfxVol); g.ambIn.connect(g.sfxVol);
  g.musicIn.connect(g.musicVol); g.sirenIn.connect(g.sirenVol);
  g.sfxVol.connect(g.master); g.musicVol.connect(g.master); g.sirenVol.connect(g.master);
  g.revOut.connect(g.master);     // reverb returns follow master only (sends are post source level)
  if (raw) { g.master.connect(c.destination); } else {
    g.limiter = c.createDynamicsCompressor(); setupLimiter(c, g.limiter);
    g.limPost = gn(0.5 * limiterComp);
    g.clip = c.createWaveShaper(); g.clip.curve = softClipCurve();
    g.master.connect(g.limiter); g.limiter.connect(g.limPost); g.limPost.connect(g.clip); g.clip.connect(c.destination);
  }
  const nb = c.createBuffer(1, g.sr * 2, g.sr), nd = nb.getChannelData(0), r = mkRng(99);
  for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;
  g.noise = nb;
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
  G.musicVol.gain.setTargetAtTime(vol.music, t, 0.03); G.sirenVol.gain.setTargetAtTime(vol.siren, t, 0.03);
}
export function setListener(x, z, height) {
  if (isFinite(x)) listener.x = x; if (isFinite(z)) listener.z = z; if (isFinite(height)) listener.h = Math.max(1, height);
}
// yaw: rotation of the camera about +Y in radians (three.js convention: at yaw 0 the view looks along -Z and +X is to the right)
export function setListenerYaw(yaw) { if (isFinite(yaw)) listener.yaw = yaw; }
export function pauseAudio(p) {
  paused = !!p;
  if (!ctx) return;
  try { const r = paused ? ctx.suspend() : ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ }
}

// ───────────────────────────── sfx ─────────────────────────────
export function sfx(name, x, z, gain = 1) {
  if (!G || paused) return;
  const def = SFX[name]; let bufs = SMP[name];
  if (!def || !bufs || ctx.state !== 'running') return;
  const now = ctx.currentTime, st = sfxState[name] || (sfxState[name] = { last: -1, v: 0 });
  if (now - st.last < def[1]) return;
  let g = def[5] * clamp(gain, 0, 2) * (def[3] ? 0.85 + 0.3 * Math.random() : 1), pan = 0, fc = 0;
  const positional = typeof x === 'number' && typeof z === 'number' && isFinite(x) && isFinite(z);
  if (positional) {
    const dx = x - listener.x, dz = z - listener.z, d = Math.hypot(dx, dz), Rr = (30 + 0.9 * listener.h) * def[4], q = d / Rr;
    g *= clamp(1.15 - listener.h / 260, 0.5, 1) / (1 + 1.5 * q * q);
    if (g < 0.012) return;
    const cs = Math.cos(listener.yaw), sn = Math.sin(listener.yaw);
    pan = clamp((dx * cs - dz * sn) / ((30 + 0.9 * listener.h) * 0.9), -1, 1) * 0.85;
    if (q > 0.45) fc = Math.max(700, 18000 / (1 + 3 * q * q));                    // air absorption
    if (q > 0.8 + 0.3 * Math.random() && SMP[name + '~']) bufs = SMP[name + '~'];   // recorded from far away
  }
  // voice bookkeeping
  let same = 0, oldestSame = null;
  for (let i = voices.length - 1; i >= 0; i--) {
    const v = voices[i];
    if (v.end <= now) { voices.splice(i, 1); continue; }
    if (v.name === name) { same++; if (!oldestSame || v.start < oldestSame.start) oldestSame = v; }
    v.eg = v.g * clamp((v.end - now) / (v.end - v.start), 0.05, 1);      // a dying tail gives way first
  }
  if (same >= def[2]) { if (oldestSame && oldestSame.eg <= g * 1.5) killVoice(oldestSame, now); else return; same--; }
  if (voices.length >= MAX_VOICES) {
    let q = null; for (const v of voices) if (!q || v.eg < q.eg) q = v;
    if (q && q.eg < g) killVoice(q, now); else return;
  }
  g /= Math.sqrt(1 + 0.5 * same);
  st.last = now; st.v = (st.v + 1 + ((Math.random() * (bufs.length - 1)) | 0)) % bufs.length;
  const b = bufs[st.v], src = ctx.createBufferSource(), gn = ctx.createGain();
  src.buffer = b; src.playbackRate.value = 1 + (Math.random() * 2 - 1) * def[3];
  gn.gain.value = g;
  let node = src;
  if (fc) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = fc; f.Q.value = 0.5; node.connect(f); node = f; }
  node.connect(gn); node = gn;
  if (pan && G.pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
  node.connect(positional ? G.sfxIn : G.uiIn);
  if (!positional && (name === 'victory' || name === 'defeat' || name === 'rank' || name === 'thunder')) { const s = ctx.createGain(); s.gain.value = 0.25; gn.connect(s); s.connect(G.revIn); }
  const v = { name, g, eg: g, start: now, end: now + b.duration / src.playbackRate.value, src, gn, out: node };
  src.onended = () => { try { v.out.disconnect(); } catch (e) { /* */ } v.end = 0; };
  src.start(now);
  voices.push(v);
}
function killVoice(v, now) {
  try { v.gn.gain.cancelScheduledValues(now); v.gn.gain.setTargetAtTime(0, now, 0.035); v.src.stop(now + 0.2); } catch (e) { /* */ }
  v.end = 0; const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1);
}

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
    if (sirenNodes) { clearTimeout(sirenNodes.to); sirenNodes.out.gain.cancelScheduledValues(t); sirenNodes.out.gain.setTargetAtTime(1, t, 0.4); return; }
    const out = ctx.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1, t, 0.45);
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

// ───────────────────────────── the score ─────────────────────────────
// Key centre D. Pitches are MIDI numbers; chord roots are semitone offsets from D.
// Melodies: per bar, [start16th, midi, length16ths].
// The "Seven Fronts" motif = bars 1-2 of section A (long A, turn through Bb, fall to F#-G, then Eb-F#-D).
const HIJAZ = [0, 1, 4, 5, 7, 8, 10], NAHAWAND = [0, 2, 3, 5, 7, 8, 10, 11], KURD = [0, 1, 3, 5, 7, 8, 10];
const CH = { // quality: pad intervals, third (for ostinato), neighbour tone
  5: [[0, 7, 12, 19], 5, 2], k: [[0, 7, 12, 19], 5, 1], h: [[0, 7, 12, 16], 4, 1], m: [[0, 7, 12, 15], 3, 2], M: [[0, 7, 12, 16], 4, 2],
  s: [[0, 7, 12, 17], 5, 2], d: [[0, 7, 10, 16], 4, 1], n: [[0, 4, 12, 19], 4, 2],
};
const SECTIONS = {
  A: { // "Watch" — D Hijaz, the theme
    bars: 8, scale: HIJAZ, lead: 'oud',
    chords: [[0, 'h'], [0, 'h'], [0, 'd'], [5, 'm'], [-2, 'm'], [0, 'h'], [0, 'd'], [0, '5']],
    mel: [
      [[0, 69, 6], [6, 70, 2], [8, 69, 2], [10, 66, 2], [12, 67, 4]],
      [[0, 63, 3], [3, 66, 3], [6, 62, 8], [14, 57, 2]],
      [[0, 62, 6], [6, 63, 2], [8, 66, 2], [10, 69, 2], [12, 72, 4]],
      [[0, 70, 3], [3, 69, 3], [6, 67, 2], [8, 69, 8]],
      [[0, 74, 6], [6, 75, 2], [8, 74, 2], [10, 72, 2], [12, 70, 4]],
      [[0, 69, 3], [3, 70, 3], [6, 67, 6], [12, 66, 2], [14, 63, 2]],
      [[0, 62, 4], [4, 63, 2], [6, 66, 2], [8, 67, 2], [10, 66, 2], [12, 63, 4]],
      [[0, 62, 12], [14, 57, 2]],
    ],
  },
  B: { // "Advance" — G minor (same pitch set, new centre), call and response
    bars: 8, scale: HIJAZ, lead: 'oud',
    chords: [[5, 'm'], [5, 'm'], [1, 'M'], [0, 'h'], [5, 'm'], [-2, 'm'], [0, 'd'], [0, 'h']],
    mel: [
      [[0, 67, 2], [2, 70, 2], [4, 74, 4], [8, 72, 2], [10, 70, 2], [12, 69, 2], [14, 70, 2]],
      [[0, 67, 8], [10, 62, 2], [12, 67, 2], [14, 69, 2]],
      [[0, 70, 3], [3, 72, 3], [6, 75, 6], [12, 74, 2], [14, 72, 2]],
      [[0, 74, 3], [3, 72, 1], [4, 70, 2], [6, 69, 10]],
      [[0, 67, 2], [2, 70, 2], [4, 74, 4], [8, 75, 2], [10, 74, 2], [12, 72, 2], [14, 70, 2]],
      [[0, 72, 6], [6, 75, 2], [8, 79, 6], [14, 77, 2]],
      [[0, 78, 3], [3, 75, 3], [6, 74, 2], [8, 72, 2], [10, 70, 2], [12, 69, 2], [14, 66, 2]],
      [[0, 62, 4], [4, 66, 2], [6, 69, 2], [8, 74, 8]],
    ],
  },
  C: { // "Fronts" — D Nahawand, broad and lyrical; the motif returns in minor at bar 9
    bars: 16, scale: NAHAWAND, lead: 'ney',
    chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-4, 'M'], [5, 'm'], [5, 'm'], [-5, 's'], [-5, 'M'],
      [0, 'm'], [3, 'M'], [-4, 'M'], [5, 'm'], [1, 'M'], [1, 'M'], [-5, 'M'], [-5, 'M']],
    mel: [
      [[0, 69, 8], [8, 74, 4], [12, 72, 2], [14, 70, 2]],
      [[0, 69, 6], [6, 67, 2], [8, 65, 4], [12, 64, 2], [14, 65, 2]],
      [[0, 62, 8], [8, 65, 4], [12, 70, 4]],
      [[0, 69, 3], [3, 67, 3], [6, 65, 10]],
      [[0, 67, 8], [8, 70, 4], [12, 74, 4]],
      [[0, 72, 3], [3, 70, 3], [6, 69, 2], [8, 67, 8]],
      [[0, 69, 6], [6, 74, 2], [8, 76, 6], [14, 74, 2]],
      [[0, 73, 4], [4, 70, 2], [6, 69, 10]],
      [[0, 69, 6], [6, 70, 2], [8, 69, 2], [10, 65, 2], [12, 67, 4]],
      [[0, 64, 3], [3, 65, 3], [6, 62, 8], [14, 69, 2]],
      [[0, 74, 6], [6, 77, 2], [8, 74, 2], [10, 72, 2], [12, 70, 4]],
      [[0, 70, 3], [3, 69, 3], [6, 67, 6], [12, 70, 2], [14, 74, 2]],
      [[0, 75, 8], [8, 74, 2], [10, 72, 2], [12, 70, 2], [14, 67, 2]],
      [[0, 70, 4], [4, 75, 4], [8, 79, 8]],
      [[0, 76, 6], [6, 74, 2], [8, 73, 4], [12, 70, 2], [14, 73, 2]],
      [[0, 69, 12], [14, 57, 2]],
    ],
  },
  D: { // "Dust" — breakdown: drone, drums, improvised taqsim-like oud phrases
    bars: 8, scale: HIJAZ, lead: 'oud', taqsim: true,
    chords: [[0, '5'], [0, '5'], [0, '5'], [0, '5'], [1, 'M'], [1, 'M'], [0, 'h'], [0, '5']],
    mel: [[], [], [], [], [], [], [], []],
  },
  E: { // "Siege" — D Kurd, low unison riff with a sparse counter-line above
    bars: 8, scale: KURD, lead: 'oud', riff: true,
    chords: [[0, 'k'], [0, 'k'], [3, 'M'], [1, 'M'], [0, 'k'], [0, 'k'], [-4, 'M'], [-2, 'M']],
    mel: [
      [],
      [[8, 74, 2], [10, 75, 2], [12, 74, 4]],
      [[0, 72, 6], [6, 69, 2], [8, 65, 8]],
      [[0, 67, 3], [3, 70, 3], [6, 75, 6], [12, 74, 2], [14, 72, 2]],
      [[0, 74, 8]],
      [[8, 74, 2], [10, 75, 2], [12, 77, 2], [14, 75, 2]],
      [[0, 74, 6], [6, 70, 2], [8, 77, 8]],
      [[0, 76, 4], [4, 72, 4], [8, 79, 8]],
    ],
  },
};
const RIFF = [[0, null, null, 0, 1, null, 0, null, null, 3, null, 1, 0, null, -2, null], [0, null, null, 0, 1, null, 0, null, 5, null, 3, null, 1, 0, null, null]];
// menu sections reuse the same material, slower and more spacious
const cut = (s, a, b, extra) => Object.assign({}, s, { bars: b - a, chords: s.chords.slice(a, b), mel: s.mel.slice(a, b) }, extra);
const MENU = {
  MA: cut(SECTIONS.A, 0, 8, { I: 0.14, lead: 'oud' }),
  MB: cut(SECTIONS.B, 0, 8, { I: 0.24, lead: 'ney' }),
  MC: cut(SECTIONS.A, 0, 8, { I: 0.4, lead: 'ney', brassLead: true }),
  MD: cut(SECTIONS.D, 0, 4, { I: 0.08 }),
  ME: cut(SECTIONS.C, 8, 16, { I: 0.3, lead: 'ney' }),
};
const FORM = {
  game: ['A', 'B', 'A', 'C', 'E', 'D', 'B', 'C', 'A', 'E', 'B', 'D'],
  menu: ['MA', 'MB', 'MA', 'ME', 'MC', 'MD'],
};
const KEYS = [0, 0, 5, 0, -2, 3];
const PERC = {
  calm: ['D-----T---D-T---', 'D--k--T---D---Tk', 'D-----T-k-D-----'],
  mid: ['D-kT-kD-D-T-k-Tk', 'D--T-kD-k-T-D-Tk', 'D-kk-T-kD-D-T-kk'],
  battle: ['DkkTkkDkDkTkkkTk', 'D-kTkkD-DkT-kTkk', 'DkTkDkkTkkDkTkTk'],
  taiko: ['X--x--X---x-X---', 'X--X--X-X--X--X-', 'X-----X---X-xxX-', 'X--x--X--x--X-x-'],
  fill: { calm: ['--Tk', '-k-T'], mid: ['TkTT', 'kTkD', 'TTkk'], battle: ['SSSS', 'SsSS', 'TSTS'] },
};
const OST = [ // r root, f fifth, o octave, t third, n neighbour, s seventh
  'rrfrnrfrrrfrtfof', 'rorfrornrorftnrf', 'rrrrorrrrrnrorfr', 'rfofrfnfrfofsfof',
];
const ACC = [[1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0]];

function createPlayer(g, mode, t0, seed) {
  const c = g.ctx, p = {
    g, mode, bpm: mode === 'menu' ? 72 : 104, t: t0, step: 0, bar: 0, form: FORM[mode], fi: -1, cycle: 0, key: 0,
    rng: mkRng(seed), I: 0, passes: Object.create(null), L: {}, padUntil: 0, padChord: '', cur: {}, alive: true, rr: 0, lastApplied: -1,
  };
  p.stepDur = 60 / p.bpm / 4;
  p.out = c.createGain(); p.out.gain.value = 0; p.out.gain.setTargetAtTime(0.72, t0, 0.25); p.out.connect(g.musicIn);
  p.send = c.createGain(); p.send.gain.value = 1; p.send.connect(g.revIn);
  const sends = { pad: 0.25, sub: 0, oud: 0.3, ney: 0.5, perc: 0.16, heavy: 0.22, ost: 0.12, brass: 0.35 };
  for (const k in sends) {
    const n = c.createGain(); n.gain.value = 0; n.connect(p.out); p.L[k] = n;
    if (sends[k]) { const s = c.createGain(); s.gain.value = sends[k]; n.connect(s); s.connect(p.send); }
  }
  // sub: one permanent oscillator, enveloped per pulse
  p.subOsc = c.createOscillator(); p.subOsc.type = 'sine'; p.subOsc.frequency.value = mtof(38);
  p.subEnv = c.createGain(); p.subEnv.gain.value = 0;
  const ws = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.2) * 0.8; } ws.curve = cv;
  p.subOsc.connect(p.subEnv); p.subEnv.connect(ws); ws.connect(p.L.sub); p.subOsc.start(t0);
  nextSection(p);
  return p;
}
function disposePlayer(p, t) {
  p.alive = false;
  p.out.gain.cancelScheduledValues(t); p.out.gain.setTargetAtTime(0, t, 0.5);
  try { p.subOsc.stop(t + 3.5); } catch (e) { /* */ }
  if (p.g === G) setTimeout(() => { try { p.out.disconnect(); p.send.disconnect(); } catch (e) { /* */ } }, 4000);
}
function nextSection(p) {
  p.fi++;
  if (p.fi >= p.form.length) { p.fi = 0; p.cycle++; }
  if (p.mode === 'game') p.key = KEYS[p.cycle % KEYS.length]; else p.key = (p.cycle % 3 === 2) ? 5 : 0;
  const name = p.form[p.fi], sec = (p.mode === 'menu' ? MENU : SECTIONS)[name], r = p.rng;
  const v = p.passes[name] = (p.passes[name] || 0) + 1;
  p.sec = sec; p.secName = name; p.bar = 0; p.step = 0;
  const leadNey = (sec.lead === 'ney') !== (v % 2 === 0 && !sec.taqsim && p.mode === 'game');
  const tacet = p.mode === 'game' && v % 4 === 0 && !sec.taqsim;
  const orn = 0.12 + 0.3 * r(), tremP = 0.4 + 0.5 * r();
  let top = 0; for (const b of sec.mel) for (const n of b) top = Math.max(top, n[1]);
  const octUp = r() < 0.3 && top + 12 + p.key <= 86;
  const ev = new Array(sec.bars * 16);
  const push = (s, o) => { if (s >= 0 && s < ev.length) (ev[s] || (ev[s] = [])).push(o); };
  const scalePcs = sec.scale;
  const upper = (m) => { for (let k = 1; k <= 3; k++) if (scalePcs.includes((((m + k - 2 - p.key) % 12) + 12) % 12)) return m + k; return m + 2; };
  let mel = sec.mel;
  if (sec.taqsim) { // generated modal improvisation
    const notes = []; for (let m = 55; m <= 82; m++) if (scalePcs.includes((((m - 2 - p.key) % 12) + 12) % 12)) notes.push(m);
    const near = (t) => { let bi = 0; for (let i = 0; i < notes.length; i++) if (Math.abs(notes[i] - t) < Math.abs(notes[bi] - t)) bi = i; return bi; };
    const rests = [2, 5];
    mel = []; let pos = near(69 + p.key);
    for (let b = 0; b < sec.bars; b++) {
      const bn = []; mel.push(bn);
      if (rests.includes(b % 8) && r() < 0.7) continue;
      let s = r() < 0.5 ? 0 : 2; const lim = 8 + ((r() * 5) | 0);
      while (s < lim) {
        const d = [1, 1, 2, 2, 2, 3, 4][(r() * 7) | 0];
        bn.push([s, notes[pos] - p.key, d]);
        pos = clamp(pos + [-2, -1, -1, -1, 1, 1, 1, 2][(r() * 8) | 0], 1, notes.length - 2); s += d;
      }
      const tgt = [62, 69, 62, 74, 57][(r() * 5) | 0] + p.key; pos = near(tgt);
      bn.push([s, notes[pos] - p.key, 16 - s]);
    }
  }
  for (let b = 0; b < sec.bars; b++) {
    if (tacet && b < sec.bars / 2) continue;
    for (const [s, m0, d] of mel[b]) {
      const m = m0 + p.key + (octUp && b >= sec.bars / 2 ? 12 : 0), abs = b * 16 + s;
      if (d >= 4 && s >= 1 && r() < orn) push(abs - 1, { m: upper(m), d: 1, v: 0.55, gr: 1 });
      push(abs, { m, d, v: (s % 4 === 0 ? 0.92 : 0.78) + 0.08 * r(), trem: d >= 6 && r() < tremP });
    }
  }
  p.ev = ev; p.leadNey = leadNey; p.v = v;
  p.ostTpl = OST[(v + ((r() * 2) | 0)) % OST.length]; p.accTpl = ACC[v % 2];
}
function getBuf(name, p) { const a = SMP[name]; return a ? a[a.length > 1 ? (p.rr++ % a.length) : 0] : null; }
function playBuf(p, dest, name, t, gain, rate = 1, pan = 0) {
  const b = getBuf(name, p); if (!b) return;
  const c = p.g.ctx, s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g);
  let n = g;
  if (pan && p.g.pan) { const pn = c.createStereoPanner(); pn.pan.value = pan; g.connect(pn); n = pn; }
  n.connect(dest); s.onended = () => { try { n.disconnect(); } catch (e) { /* */ } };
  s.start(t);
}
function oud(p, t, midi, vel, pan = -0.18) {
  let m = midi; while (m < OUD_LO) m += 12; while (m > OUD_HI) m -= 12;
  const base = OUD_LO + Math.round((m - OUD_LO) / 2) * 2;
  playBuf(p, p.L.oud, 'oud' + base, t, 0.6 * vel, Math.pow(2, (m - base) / 12), pan);
}
function stab(p, t, midi, vel, pan) {
  let m = midi; while (m < STAB_LO - 1) m += 12; while (m > STAB_HI + 1) m -= 12;
  const base = clamp(STAB_LO + Math.round((m - STAB_LO) / 3) * 3, STAB_LO, STAB_HI);
  playBuf(p, p.L.ost, 'stab' + base, t, 0.4 * vel, Math.pow(2, (m - base) / 12), pan);
}
function padNote(p, t, dur, midis, I) {
  const c = p.g.ctx, f = c.createBiquadFilter(), g = c.createGain(), fc = 420 + 1300 * I, att = 0.6 - 0.4 * I, peak = 0.115;
  f.type = 'lowpass'; f.Q.value = 0.6;
  f.frequency.setValueAtTime(fc * 0.65, t); f.frequency.linearRampToValueAtTime(fc, t + dur * 0.5); f.frequency.linearRampToValueAtTime(fc * 0.8, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(0, t + dur, 0.35);
  f.connect(g); g.connect(p.L.pad);
  let l = f, r = f;
  if (p.g.pan) { l = c.createStereoPanner(); l.pan.value = -0.6; r = c.createStereoPanner(); r.pan.value = 0.6; l.connect(f); r.connect(f); }
  const end = t + dur + 1.8;
  midis.forEach((m, i) => {
    const w = i === 0 ? 1 : i === 1 ? 0.8 : 0.55, a = c.createGain(); a.gain.value = w; const b = c.createGain(); b.gain.value = w;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = o2.type = 'sawtooth'; o1.frequency.value = o2.frequency.value = mtof(m); o1.detune.value = -7; o2.detune.value = 7;
    o1.connect(a); a.connect(l); o2.connect(b); b.connect(r); o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
    if (i === 0) o1.onended = () => { try { g.disconnect(); } catch (e) { /* */ } };
  });
}
function brassNote(p, t, dur, midi, vel, bright) {
  const c = p.g.ctx, f = c.createBiquadFilter(), g = c.createGain(), fr = mtof(midi);
  const pk = Math.min(5000, 500 + 2800 * bright * vel + fr * 2);
  f.type = 'lowpass'; f.Q.value = 1.1;
  f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(pk, t + 0.055); f.frequency.setTargetAtTime(pk * 0.55, t + 0.055, 0.22);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11 * vel, t + 0.04); g.gain.setTargetAtTime(0, t + Math.max(0.06, dur - 0.03), 0.07);
  f.connect(g); g.connect(p.L.brass);
  for (const d of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.5); if (d < 0) o.onended = () => { try { g.disconnect(); } catch (e) { /* */ } }; }
}
function neyNote(p, t, dur, midi, vel) {
  const c = p.g.ctx, fr = mtof(midi), g = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain();
  const end = t + dur + 0.4, rel = t + Math.max(0.08, dur - 0.04);
  o.type = 'triangle'; o2.type = 'sine'; g2.gain.value = 0.22;
  o.frequency.setValueAtTime(fr * 0.965, t); o.frequency.exponentialRampToValueAtTime(fr, t + 0.07);
  o2.frequency.setValueAtTime(fr * 2 * 0.965, t); o2.frequency.exponentialRampToValueAtTime(fr * 2, t + 0.07);
  const lfo = c.createOscillator(), lg = c.createGain(), lg2 = c.createGain(); lfo.frequency.value = 5.1 + 0.6 * p.rng();
  lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.18); lg.gain.linearRampToValueAtTime(fr * 0.007, t + 0.5);
  lg2.gain.value = 2; lfo.connect(lg); lg.connect(o.frequency); lg.connect(lg2); lg2.connect(o2.frequency);
  const ns = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
  ns.buffer = p.g.noise; ns.loop = true; nf.type = 'bandpass'; nf.frequency.value = Math.min(9000, fr * 2.02); nf.Q.value = 2.5;
  ng.gain.setValueAtTime(1.4, t); ng.gain.setTargetAtTime(0.5, t + 0.03, 0.08);
  ns.connect(nf); nf.connect(ng); ng.connect(g);
  o.connect(g); o2.connect(g2); g2.connect(g);
  const lvl = 0.2 * vel;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.07); g.gain.setTargetAtTime(lvl * 0.8, t + 0.07, 0.3); g.gain.setTargetAtTime(0, rel, 0.06);
  let n = g; if (p.g.pan) { n = c.createStereoPanner(); n.pan.value = 0.22; g.connect(n); }
  n.connect(p.L.ney);
  o.start(t); o2.start(t); lfo.start(t); ns.start(t, p.rng() * 1.5); o.stop(end); o2.stop(end); lfo.stop(end); ns.stop(end);
  o.onended = () => { try { n.disconnect(); } catch (e) { /* */ } };
}
function subPulse(p, t, midi, vel, tau) {
  p.subOsc.frequency.setValueAtTime(mtof(midi), t);
  p.subEnv.gain.setTargetAtTime(0.31 * vel, t, 0.006); p.subEnv.gain.setTargetAtTime(0, t + 0.03, tau);
}
function layerTargets(I, sec) {
  return {
    pad: 0.85 + 0.15 * I, sub: 0.5 + 0.5 * I, oud: 1 - 0.25 * sm(0.6, 0.95, I), ney: 1 - 0.85 * sm(0.45, 0.8, I),
    perc: 0.5 + 0.5 * sm(0.1, 0.5, I), heavy: sm(0.5, 0.85, I), ost: sm(0.4, 0.75, I), brass: Math.max(sm(0.5, 0.8, I), sec.brassLead ? 0.6 : 0),
  };
}
function applyLayers(p, t, tau) {
  const T = layerTargets(p.I, p.sec), m = p.mute;
  for (const k in T) p.L[k].gain.setTargetAtTime(m && !m.includes(k) ? 0 : T[k], t, tau);
}
function chordOf(p, bar) { const [root, q] = p.sec.chords[bar]; return { root: root + p.key, q, def: CH[q] }; }

function barStart(p, t, sound) {
  const sec = p.sec, r = p.rng, I = p.I, bar = p.bar, cur = p.cur, ch = chordOf(p, bar);
  cur.ch = ch; cur.I = I;
  cur.padRoot = 38 + ((((ch.root + 5) % 12) + 12) % 12) - 5;                 // A1 … G#2
  let sb = 26 + ch.root; while (sb < 31) sb += 12; while (sb > 42) sb -= 12; cur.sub = sb;
  let ob = 38 + ch.root; while (ob < 43) ob += 12; while (ob > 54) ob -= 12; cur.ost = ob;
  const lastOfPhrase = bar % 4 === 3, lastOfSec = bar === sec.bars - 1;
  const lvl = I < 0.35 ? 'calm' : I < 0.66 ? 'mid' : 'battle';
  cur.lvl = lvl;
  const set = PERC[lvl]; let pat = set[(p.v + (bar >> 1) + (bar % 4 === 2 ? 1 : 0)) % set.length];
  if (lvl === 'calm' && ((bar % 8 === 6 && r() < 0.6) || (p.mode === 'menu' && sec.I < 0.1))) pat = '----------------';
  if (lvl === 'calm' && p.mode === 'game' && I < 0.08 && bar % 4 === 1) pat = '----------------';
  if (lastOfPhrase && (lvl !== 'calm' || lastOfSec)) { const fl = PERC.fill[lvl], f = fl[(r() * fl.length) | 0]; pat = pat.slice(0, 12) + f; if (lastOfSec && lvl !== 'calm') pat = pat.slice(0, 8) + (lvl === 'battle' ? 'TkTk' : 'D-k-') + f; }
  cur.fill = lastOfPhrase && (lvl !== 'calm' || lastOfSec);
  cur.perc = pat;
  cur.taiko = I > 0.5 ? PERC.taiko[(p.v + (bar >> 1)) % PERC.taiko.length] : null;
  cur.riff = sec.riff && ch.q === 'k' ? RIFF[bar % 2] : null;
  cur.trans = lastOfSec;
  if (!sound) return;
  const barDur = p.stepDur * 16, key = ch.root + ch.q;
  if (!(key === p.padChord && p.padUntil > t + 0.05)) {
    let run = 1; while (bar + run < sec.bars && run < 4 && sec.chords[bar + run][0] + p.key + sec.chords[bar + run][1] === key) run++;
    const dur = run * barDur; p.padChord = key; p.padUntil = t + dur;
    padNote(p, t, dur, ch.def[0].map((iv) => cur.padRoot + iv), I);
    if (I > 0.6 && bar % 4 === 0) { brassNote(p, t, barDur * 0.45, cur.padRoot, 0.9, 0.5); brassNote(p, t, barDur * 0.45, cur.padRoot + 12, 0.7, 0.6); }
  }
  if (lastOfSec && I > 0.55 && p.mode === 'game') playBuf(p, p.L.heavy, 'riser', t + Math.max(0, barDur - 2.3077), 0.3, 1, 0);
  if (bar === 0 && p.fi + p.cycle > 0) {
    if (I > 0.5) playBuf(p, p.L.heavy, 'impact', t, 0.4, 1, 0);
    else { playBuf(p, p.L.perc, 'dum', t, 0.5, 0.8, 0); playBuf(p, p.L.perc, 'riq', t, 0.12, 0.9, 0.3); }
  }
  // quiet oud accompaniment on the low strings
  if (I < 0.75 && !sec.riff) {
    oud(p, t + 0.004, cur.padRoot + (cur.padRoot < 40 ? 12 : 0), 0.5 + 0.1 * r(), -0.05);
    if (bar % 2 === 1 || I > 0.3) oud(p, t + p.stepDur * 10, cur.padRoot + 7 + (cur.padRoot < 40 ? 12 : 0), 0.36, -0.05);
  }
}

function stepPlayer(p, t, sound) {
  if (p.step === 0) barStart(p, t, sound);
  const st = p.step, cur = p.cur, I = p.I, r = p.rng, sd = p.stepDur, L = p.L;
  if (sound) {
    if ((st & 3) === 0) applyLayers(p, t, 0.3);
    const jit = () => t + r() * 0.005;
    // percussion
    const pc = cur.perc.charCodeAt(st), hv = 0.85 + 0.15 * r(), late = cur.fill && st >= 12 ? 0.7 + (st - 12) * 0.1 : 1;
    if (pc === 68) playBuf(p, L.perc, 'dum', jit(), 0.4 * hv, 1 + (r() - 0.5) * 0.02, 0);
    else if (pc === 84) playBuf(p, L.perc, 'tek', jit(), 0.42 * hv * late, 1 + (r() - 0.5) * 0.03, 0.25);
    else if (pc === 107) playBuf(p, L.perc, 'ka', jit(), 0.27 * hv * late, 1 + (r() - 0.5) * 0.04, -0.25);
    else if (pc === 83 || pc === 115) {
      const a = (pc === 83 ? 0.3 : 0.18) * late;
      playBuf(p, L.heavy, 'snare', jit(), a, 1 + (r() - 0.5) * 0.03, 0.1); playBuf(p, L.heavy, 'snare', t + sd * 0.5, a * 0.6, 1.03, 0.1);
      playBuf(p, L.perc, 'tek', jit(), 0.2 * late, 1, 0.25);
    }
    if (cur.lvl !== 'calm') {
      if (cur.lvl === 'battle') playBuf(p, L.perc, 'riq', jit(), (st & 3) === 0 ? 0.32 : (st & 1) ? 0.12 : 0.2, 1 + (r() - 0.5) * 0.04, 0.4);
      else if ((st & 1) === 0) playBuf(p, L.perc, 'riq', jit(), (st & 7) === 4 ? 0.26 : 0.14, 1 + (r() - 0.5) * 0.04, 0.4);
    }
    if (cur.taiko) {
      const tc = cur.taiko.charCodeAt(st);
      if (tc === 88) playBuf(p, L.heavy, 'taiko', jit(), 0.3 * hv, 1 + (r() - 0.5) * 0.02, -0.1);
      else if (tc === 120) playBuf(p, L.heavy, 'taiko', jit(), 0.17 * hv, 1.12, 0.15);
    }
    // sub pulse
    if (I < 0.35) { if (st === 0) subPulse(p, t, cur.sub, 0.8, 0.7); else if (st === 10 && I > 0.15) subPulse(p, t, cur.sub, 0.45, 0.3); }
    else if (I < 0.66) { if (st === 0 || st === 6 || st === 10) subPulse(p, t, cur.sub, st === 0 ? 0.9 : 0.6, 0.22); }
    else if ((st & 1) === 0) subPulse(p, t, cur.sub, p.accTpl[st] ? 1 : 0.55, 0.085);
    // ostinato
    if (I > 0.38) {
      const acc = p.accTpl[st]; let m, v = acc ? 1 : 0.55 + 0.1 * r();
      if (cur.riff) { const o = cur.riff[st]; if (o === null) { m = cur.ost; v = 0.38; } else { m = cur.ost + o; v = 1; if (I > 0.6) brassNote(p, t, sd * 1.6, 38 + cur.ch.root + o + (cur.ch.root + o < -3 ? 12 : 0), 0.85, 0.7); } }
      else {
        const d = cur.ch.def, ch = p.ostTpl.charCodeAt(st);
        m = cur.ost + (ch === 114 ? 0 : ch === 102 ? 7 : ch === 111 ? 12 : ch === 116 ? d[1] : ch === 110 ? d[2] : 10);
      }
      stab(p, t, m, v, (st & 1) ? 0.22 : -0.22);
      if (I > 0.8 && acc) stab(p, t, m + 12, 0.45, 0);
    }
    // melody
    const evs = p.ev[p.bar * 16 + st];
    if (evs) for (const e of evs) {
      const dur = e.d * sd;
      if (p.leadNey && !e.gr) neyNote(p, t, dur * 0.96, e.m, e.v);
      if (!p.leadNey || I > 0.5 || e.gr) {
        const ov = p.leadNey ? e.v * 0.7 : e.v;
        oud(p, t + r() * 0.004, e.m, ov);
        if (e.trem) { const stp = I > 0.5 || p.mode === 'menu' ? 1 : 2; for (let k = stp; k < e.d - 1; k += stp) oud(p, t + k * sd + r() * 0.004, e.m, ov * (0.5 + 0.12 * ((k / stp) & 1))); }
      }
      if ((I > 0.55 || p.sec.brassLead) && e.d >= 3 && !e.gr) brassNote(p, t, dur * 0.92, e.m - 12, e.v, 0.45 + 0.5 * I);
    }
  }
  p.step++; p.t += p.stepDur;
  if (p.step >= 16) { p.step = 0; p.bar++; if (p.bar >= p.sec.bars) nextSection(p); }
}
// advance a player up to `until`; steps that are already in the past are skipped silently (no late-note bursts)
function schedulePlayer(p, now, until, intensityAt) {
  let guard = 0;
  while (p.t < until && guard++ < 4000) {
    const tgt = p.mode === 'menu' ? (p.sec.I || 0.2) : intensityAt(p.t);
    p.I += (tgt - p.I) * (1 - Math.exp(-p.stepDur / (tgt > p.I ? 0.9 : 2.2)));
    stepPlayer(p, p.t, p.t >= now - 0.005);
  }
}

// ───────────────────────────── public: music ─────────────────────────────
let musicWant = null, player = null, intensity = 0;
export function music(mode) {
  musicWant = mode === 'menu' || mode === 'game' ? mode : null;
  if (G) updateMusic();
}
export function setIntensity(v) { if (isFinite(v)) intensity = clamp(v, 0, 1); }
function updateMusic() {
  const cur = player ? player.mode : null;
  if (cur === musicWant) return;
  const t = ctx.currentTime;
  if (player) { disposePlayer(player, t); player = null; }
  if (musicWant && musicReady && ctx.state === 'running') player = createPlayer(G, musicWant, t + 0.12, (Date.now() & 0x7fffffff) ^ 0x5f3759df);
}
function tick() {
  if (!G || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  updateMusic();
  if (player) {
    const hidden = typeof document !== 'undefined' && document.hidden;
    schedulePlayer(player, t, t + (hidden ? 2.4 : 0.5), () => intensity);
  }
  ambientTick(t);
  if (voices.length > 24) voices = voices.filter((v) => v.end > t);
}

// ───────────────────────────── test hooks (used by the offline harness, harmless in production) ─────────────────────────────
export const _test = {
  stats: () => ({ gen: genStats, voices: voices.length, musicReady, allReady, limiterComp, sfxCompComp, recorded: Object.keys(recorded), state: ctx ? ctx.state : 'none', sr: ctx ? ctx.sampleRate : 0 }),
  buffers: () => SMP,
  context: () => ctx,
  graph: () => G,
  player: () => player,
  // Renders the score offline. opts: { mode, seconds, intensity: number | [[t, v], …], solo: [layer names], raw: bool, seed }
  async renderMusic(opts = {}) {
    if (!OAC || !ctx) throw new Error('audio not initialised');
    await readyPromise;
    const sr = ctx.sampleRate, secs = opts.seconds || 60, oc = new OAC(2, Math.ceil(secs * sr), sr);
    const sv = Object.assign({}, vol); vol.master = 1; vol.music = 1; vol.sfx = 1; vol.siren = 1;
    const g = buildGraph(oc, !!opts.raw); Object.assign(vol, sv);
    const p = createPlayer(g, opts.mode || 'game', 0.05, opts.seed || 12345);
    if (opts.solo) p.mute = opts.solo;
    const iv = opts.intensity === undefined ? 0 : opts.intensity;
    const at = typeof iv === 'number' ? () => iv : (t) => { let v = iv[0][1]; for (const [tt, vv] of iv) if (t >= tt) v = vv; return v; };
    if (typeof iv === 'number') p.I = iv;
    // schedule in 1 s slices while rendering (keeps the offline graph as small as the realtime one)
    const slice = (t) => { schedulePlayer(p, t, Math.min(secs, t + 1.3), at); if (t + 1 < secs) oc.suspend(t + 1).then(() => { slice(t + 1); oc.resume(); }); };
    slice(0);
    const b = await oc.startRendering();
    return { sampleRate: sr, left: b.getChannelData(0), right: b.getChannelData(1), sections: p.cycle * p.form.length + p.fi };
  },
};
