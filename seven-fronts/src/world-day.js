// The course of a day over a theatre with `cycle: true`: sun and moon wander, and light, sky, haze, water and grade go from morning
// to noon, evening and night. Everything is changed through uniforms and lights that exist anyway: no shader is built again.
// env (the object the world publishes) is changed in place, so effects that read it follow by themselves.
import { envAt, dirFromAzEl } from './world-env.js';

// hour -> what the light looks like; between two entries it is blended
const KEYS = [[0, 'night'], [4.7, 'night'], [5.9, 'dawn'], [8, 'day'], [16.6, 'day'], [18.1, 'dusk'], [19.5, 'night'], [24, 'night']];
export const HOUR0 = 6.5;      // the battle begins in the morning (econ.js has the clock)
const RISE = 5.1, SET = 18.9, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const mix = (a, b, k, out) => { for (const q in out) { const v = out[q]; if (typeof v === 'number') { if (typeof a[q] === 'number' && typeof b[q] === 'number') out[q] = a[q] + (b[q] - a[q]) * k; } else if (v && typeof v === 'object' && a[q] && b[q] && q !== 'look') mix(a[q], b[q], k, v); } return out; };

export function createDay(mission, env) {
  const day = envAt(mission, 'day'), dusk = envAt(mission, 'dusk'), night = envAt(mission, 'night'), dawn = envAt(mission, 'dusk');
  // morning light: paler and cooler than the evening
  dawn.sun = [1, 0.8, 0.6]; dawn.skyTop = [0.14, 0.25, 0.55]; dawn.skyHorizon = [0.92, 0.66, 0.50]; dawn.haze = [0.70, 0.62, 0.60]; dawn.hazeSun = [1, 0.74, 0.5]; dawn.lights = 0.35;
  // the base must stay readable by night: a clear moonlit night, not a dark one
  night.sunI *= 1.25; night.hemiI *= 1.12;
  const SET_OF = { day, dusk, night, dawn };
  return {
    envs: [day, dusk, night],
    /** Writes the light of that hour into env. Returns which of envs is the nearest (for the reflections). */
    at(h) {
      h = ((h % 24) + 24) % 24; let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
      const A = SET_OF[KEYS[i][1]], B = SET_OF[KEYS[i + 1][1]], k = step(KEYS[i][0], KEYS[i + 1][0], h); mix(A, B, k, env);
      // the sun goes down, it is dark for a moment, the moon comes up from elsewhere: the light changes its place while it is out
      const up = h >= RISE && h < SET, p = (h - RISE) / (SET - RISE), fade = up ? Math.min(step(RISE, RISE + 0.7, h), 1 - step(SET - 0.6, SET, h)) : h >= SET ? step(SET, SET + 0.9, h) : 1 - step(RISE - 0.8, RISE, h);
      env.az = up ? 104 + p * 166 : 312; env.el = up ? 13 + Math.sin(Math.PI * p) * 38 : 44; env.sunI *= fade; env.hemiI *= 1 + 0.22 * (1 - fade); env.sunDir = dirFromAzEl(env.az, env.el);
      const near = k < 0.5 ? KEYS[i][1] : KEYS[i + 1][1]; return near === 'night' ? 2 : near === 'day' ? 0 : 1;
    },
  };
}
