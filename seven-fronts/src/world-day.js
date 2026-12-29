// The course of a day over a theatre with `cycle: true`: sun and moon wander, and light, sky, haze, water and grade go from morning
// to noon, evening and night. Everything is changed through uniforms and lights that exist anyway: no shader is built again.
// env (the object the world publishes) is changed in place, so effects that read it follow by themselves.
import { envAt, dirFromAzEl } from './world-env.js';

// hour -> what the light looks like; between two entries it is blended
const KEYS = [[0, 'night'], [4.7, 'night'], [5.8, 'dawn'], [7.6, 'day'], [15.6, 'day'], [17.5, 'dusk'], [18.2, 'dusk'], [19.5, 'night'], [24, 'night']];
export const HOUR0 = 6.5;      // the battle begins in the morning (econ.js has the clock)
const RISE = 5.1, SET = 18.9, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const mix = (a, b, k, out) => { for (const q in out) { const v = out[q]; if (typeof v === 'number') { if (typeof a[q] === 'number' && typeof b[q] === 'number') out[q] = a[q] + (b[q] - a[q]) * k; } else if (v && typeof v === 'object' && a[q] && b[q] && q !== 'look') mix(a[q], b[q], k, v); } return out; };

// weather of the first days: [from hour, to hour, what] counted from midnight before the battle. Rain in the first afternoon, a hot dusty morning after it
const FRONTS = [[13.2, 16.9, 'rain'], [32.4, 36.6, 'sand'], [62, 65, 'rain']];

export function createDay(mission, env) {
  const day = envAt(mission, 'day'), dusk = envAt(mission, 'dusk'), night = envAt(mission, 'night'), dawn = envAt(mission, 'dusk');
  // morning light: paler and cooler than the evening
  dawn.sun = [1, 0.8, 0.6]; dawn.skyTop = [0.14, 0.25, 0.55]; dawn.skyHorizon = [0.92, 0.66, 0.50]; dawn.haze = [0.70, 0.62, 0.60]; dawn.hazeSun = [1, 0.74, 0.5]; dawn.lights = 0.35;
  // the evening is golden, with cool but not violet shade
  Object.assign(dusk, { sun: [1, 0.66, 0.36], sunI: 6.6, hemiSky: [0.44, 0.56, 0.86], hemiI: 0.95, haze: [0.80, 0.60, 0.43], hazeSun: [1, 0.62, 0.27], exposure: 1.42, lights: 0.4 }); dusk.grade.gain = [1.05, 0.995, 0.91]; dusk.grade.sat = 1.3; dusk.grade.contrast = 1.36;
  // the base must stay readable by night: a clear moonlit night, not a dark one
  night.sunI *= 1.25; night.hemiI *= 1.12;
  const over = { rain: envAt({ ...mission, weather: 'rain' }, 'day'), sand: envAt({ ...mission, weather: 'sand' }, 'day') }; for (const k in over) { delete over[k].lights; delete over[k].fow; delete over[k].glow; delete over[k].water; } env.veil = 0;
  over.rain.exposure *= 1.06; const SET_OF = { day, dusk, night, dawn };
  return {
    envs: [day, dusk, night],
    /** Writes the light of that hour into env. Returns which of envs is the nearest (for the reflections). */
    at(h) {
      const abs = h; h = ((h % 24) + 24) % 24; let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
      const A = SET_OF[KEYS[i][1]], B = SET_OF[KEYS[i + 1][1]], k = step(KEYS[i][0], KEYS[i + 1][0], h); mix(A, B, k, env); env.wet = env.veil = 0; env.front = null;
      for (const [a, b, w] of FRONTS) if (abs > a && abs < b) { const f = step(a, a + 1.1, abs) * (1 - step(b - 1.1, b, abs)) * (w === 'rain' ? .8 : .85); mix(env, over[w], f, env); env.front = w; if (w === 'rain') { env.wet = f; env.lights = Math.max(env.lights, .3 * f); } else { env.wet = 0; env.veil = f; } }
      // the sun goes down, it is dark for a moment, the moon comes up from elsewhere: the light changes its place while it is out
      const up = h >= RISE && h < SET, p = (h - RISE) / (SET - RISE), fade = up ? Math.min(step(RISE, RISE + 0.7, h), 1 - step(SET - 0.6, SET, h)) : h >= SET ? step(SET, SET + 0.9, h) : 1 - step(RISE - 0.8, RISE, h);
      env.az = up ? 104 + p * 166 : 312; env.el = up ? 13 + Math.sin(Math.PI * p) * 38 : 44; env.sunI *= fade; env.hemiI *= 1 + 0.22 * (1 - fade); env.sunDir = dirFromAzEl(env.az, env.el);
      const near = k < 0.5 ? KEYS[i][1] : KEYS[i + 1][1]; return near === 'night' ? 2 : near === 'day' ? 0 : 1;
    },
  };
}
