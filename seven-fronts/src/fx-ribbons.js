// Seven Fronts — combat FX: ribbon trails.
// Every trail is a chain of cubic Hermite spans. A span is one instance carrying its four control
// points, so the curve, its camera-facing extrusion, the growth of the smoke, wind drift and the
// slow meander that twists old trails are all evaluated in the vertex shader from the age of each
// point. The CPU only writes a span when a trail actually advances.
// Spans that are complete live in one global ring; the two youngest spans of each trail (whose
// tangents still depend on where the head goes next) live in per-trail "live" slots.
// Joints are watertight by construction: both neighbours evaluate identical expressions there.
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

const STRIDE = 20;

// kind table ------------------------------------------------------------------------------
//   w0, w1      half width at birth / after spreading
//   grow        spreading rate (1/s)
//   life        seconds until the smoke is gone
//   hot         seconds of incandescent exhaust glow, hotI its brightness, hotC tint
//   op          smoke opacity, alb albedo
//   turb        meander amplitude, rise buoyancy (u/s), wind coupling
//   space       distance between control points
export const TRAIL_KINDS = {
  interceptor: { w0: 0.15, w1: 1.1,  grow: 0.4,  life: 9.5, hot: 1.9,  hotI: 1.15, hotC: [1.0, 0.88, 0.74], op: 0.5,  alb: [0.78, 0.78, 0.80], turb: 1.25, rise: 0.25, wind: 1.0, space: 2.2 },
  missile:     { w0: 0.09, w1: 0.68, grow: 0.75, life: 3.6, hot: 0.45, hotI: 0.9, hotC: [1.0, 0.8, 0.58], op: 0.5,  alb: [0.64, 0.64, 0.65], turb: 0.5,  rise: 0.3,  wind: 1.0, space: 1.5 },
  rocket:      { w0: 0.11, w1: 0.92, grow: 0.6,  life: 5.0, hot: 0.7,  hotI: 1.0, hotC: [1.0, 0.6, 0.28], op: 0.52, alb: [0.54, 0.52, 0.50], turb: 0.75, rise: 0.25, wind: 1.0, space: 2.0 },
  ballistic:   { w0: 0.26, w1: 1.7,  grow: 0.33, life: 12.0, hot: 1.7, hotI: 1.15, hotC: [1.0, 0.68, 0.38], op: 0.54,  alb: [0.72, 0.70, 0.68], turb: 1.6,  rise: 0.2,  wind: 1.0, space: 3.0 },
  drone:       { w0: 0.05, w1: 0.36, grow: 0.9,  life: 1.7, hot: 0.0,  hotI: 0.0, hotC: [1.0, 0.7, 0.4],    op: 0.14, alb: [0.5, 0.5, 0.52],    turb: 0.25, rise: 0.1,  wind: 1.0, space: 1.2 },
  cruise:      { w0: 0.07, w1: 0.54, grow: 0.8,  life: 2.8, hot: 0.18, hotI: 1.0, hotC: [1.0, 0.7, 0.45],   op: 0.26, alb: [0.7, 0.7, 0.72],    turb: 0.4,  rise: 0.15, wind: 1.0, space: 2.0 },
  jet:         { w0: 0.09, w1: 0.75, grow: 0.5,  life: 4.6, hot: 0.14, hotI: 1.1, hotC: [1.0, 0.62, 0.36],  op: 0.24, alb: [0.86, 0.87, 0.9],   turb: 0.5,  rise: 0.0,  wind: 1.0, space: 3.0 },
  shell:       { w0: 0.12, w1: 0.5,  grow: 0.8,  life: 0.95, hot: 0.13, hotI: 1.6, hotC: [1.0, 0.72, 0.36], op: 0.42, alb: [0.7, 0.67, 0.62],   turb: 0.04, rise: 0.05, wind: 0.6, space: 2.2 },      // the line a tank shell leaves: who shot whom
  // the soft core inside the puffs of a burning booster (fx.js, Trail), the thin line of an S-75 after its booster, what is left of a rocket and
  // of a ballistic missile when the motor is out: a glowing point with a short tail
  boost:       { w0: 0.2, w1: 1.3, grow: 1.4, life: 3.0, hot: 0.1, hotI: 1.5, hotC: [1.0, 0.95, 0.86], op: 0.5, alb: [0.95, 0.94, 0.92], turb: 0.35, rise: 0.3, wind: 1.0, space: 1.2 },
  sustain:     { w0: 0.08, w1: 0.5, grow: 0.7, life: 4.0, hot: 0.2, hotI: 1.4, hotC: [1.0, 0.8, 0.55], op: 0.42, alb: [0.9, 0.88, 0.84], turb: 0.8, rise: 0.2, wind: 1.0, space: 2.0 },
  coast:       { w0: 0.07, w1: 0.13, grow: 1.0, life: 0.5, hot: 0.3, hotI: 1.5, hotC: [1.0, 0.62, 0.3], op: 0.25, alb: [0.8, 0.74, 0.66], turb: 0.05, rise: 0.0, wind: 0.5, space: 1.6 },
  entry:       { w0: 0.16, w1: 0.3, grow: 1.0, life: 0.6, hot: 0.42, hotI: 2.2, hotC: [1.0, 0.66, 0.34], op: 0.25, alb: [0.9, 0.8, 0.7], turb: 0.05, rise: 0.0, wind: 0.5, space: 2.0 },
  // internal kinds
  debris:      { w0: 0.04, w1: 0.36, grow: 1.1,  life: 1.7, hot: 0.1,  hotI: 0.9, hotC: [1.0, 0.6, 0.3],    op: 0.42, alb: [0.10, 0.095, 0.09], turb: 0.3, rise: 0.4,  wind: 0.8, space: 0.6 },
  debris2:     { w0: 0.07, w1: 0.8,  grow: 0.8,  life: 2.8, hot: 0.14, hotI: 1.0, hotC: [1.0, 0.6, 0.3],    op: 0.46, alb: [0.11, 0.105, 0.10], turb: 0.6, rise: 0.5,  wind: 0.9, space: 1.1 },
  frag:        { w0: 0.05, w1: 0.45, grow: 0.9,  life: 3.4, hot: 0.4,  hotI: 1.2, hotC: [1.0, 0.7, 0.4],    op: 0.3,  alb: [0.5, 0.48, 0.47],  turb: 0.6,  rise: 0.2,  wind: 1.0, space: 1.0 },
  // aircraft: the thin white line off a wing tip in a hard turn, the dense twisted smoke of a falling flare, a hairline behind a bomb so that the eye can follow it
  vapour:      { w0: 0.035, w1: 0.13, grow: 1.2, life: 0.75, hot: 0.0, hotI: 0.0, hotC: [1.0, 1.0, 1.0],    op: 0.55, alb: [1.1, 1.12, 1.15],   turb: 0.08, rise: 0.0, wind: 0.5, space: 1.6 },
  flare:       { w0: 0.06, w1: 0.3, grow: 1.4,   life: 1.7, hot: 0.12, hotI: 1.6, hotC: [1.0, 0.86, 0.6],   op: 0.7,  alb: [1.15, 1.12, 1.06],  turb: 0.35, rise: 0.0, wind: 1.0, space: 0.9 },
  bomb:        { w0: 0.03, w1: 0.09, grow: 1.0,  life: 0.5, hot: 0.0,  hotI: 0.0, hotC: [1.0, 1.0, 1.0],    op: 0.4,  alb: [0.8, 0.82, 0.85],   turb: 0.03, rise: 0.0, wind: 0.3, space: 1.6 },
};
// with the library smoke strip: thin, bright only right behind the motor, then grey smoke that spreads, drifts and tears
// by type: an interceptor is a thin bright arc that glows for a while, a ballistic missile a thick column, a rocket a brown
// rope, a guided missile a short white thread, a cruise missile a low pale line, a drone a wisp of exhaust
const LIB_KINDS = {
  interceptor: { w0: 0.1, w1: 0.72, grow: 0.55, life: 7.5, hot: 0.26, hotI: 2.0, hotC: [1.0, 0.9, 0.74], alb: [1.0, 1.0, 1.02], op: 0.74, turb: 1.35 },
  missile:     { w0: 0.085, w1: 0.34, grow: 0.9,  life: 2.1, hot: 0.4, hotI: 1.5, hotC: [1.0, 0.86, 0.6], alb: [1.22, 1.12, 0.94], op: 0.95, turb: 0.3 },
  rocket:      { w0: 0.08, w1: 0.82, grow: 0.8,  life: 5.2, hot: 0.2, hotI: 1.4, alb: [0.82, 0.78, 0.72], op: 0.88, turb: 0.7 },
  ballistic:   { w0: 0.15, w1: 1.4, grow: 0.55,  life: 7.5, hot: 0.3, hotI: 1.5, alb: [1.0, 0.98, 0.95], op: 0.9, turb: 1.2 },
  drone:       { w0: 0.05, w1: 0.32, life: 2.6, alb: [0.42, 0.42, 0.43], op: 0.5 }, cruise: { w0: 0.07, w1: 0.5, hot: 0.09, life: 3.8, alb: [1.0, 1.0, 1.02], op: 0.62 }, jet: { w1: 0.5, hot: 0.05, life: 3.2, op: 0.16 },
  debris:      { w0: 0.05, w1: 0.34, hot: 0.05, life: 1.3, op: 0.5 }, debris2: { w0: 0.08, w1: 0.65, hot: 0.06, life: 2.1, op: 0.5 },
  frag:        { w0: 0.03, w1: 0.26, hot: 0.1, life: 1.8, op: 0.26 },
  vapour:      { op: 0.7 }, flare: { w1: 0.42, life: 2.0, op: 0.9 }, bomb: { op: 0.5 },
};
// whose it is: a slight tint of the smoke, cool white for ours, brown for theirs (0 not told, 1 ours, 2 theirs)
const SIDE = 32;
export const TRAIL_KIND_LIST = Object.keys(TRAIL_KINDS);
const NK = TRAIL_KIND_LIST.length;

const VERT = /* glsl */`
attribute vec4 aA;   // P0, birth time of P1
attribute vec4 aB;   // P1, birth time of P2
attribute vec4 aC;   // P2, arc length at P1
attribute vec4 aD;   // P3, arc length at P2
attribute vec4 aK;   // kind, seed, start cap, end cap
uniform vec4 uK0[NK]; uniform vec4 uK1[NK]; uniform vec4 uK2[NK]; uniform vec4 uK3[NK];
uniform float uRingS; uniform float uRingN; uniform float uRingC;
uniform float uCrowd;   // how full of trails the sky is: in a dense salvo the older smoke goes sooner
varying vec4 vU;      // across, arc length, age, half width
varying vec3 vS;      // side vector
varying vec3 vT;      // tangent
varying vec3 vFl;
varying vec3 vFlDir;
varying vec3 vW;
varying float vEnv;
varying float vFog;
varying float vPxw;   // half width in pixels (before the minimum-width clamp)
flat varying vec4 vK;     // life, hot life, hot intensity, opacity
flat varying vec4 vHotC;  // exhaust tint, flame core half width
flat varying vec4 vAlb;   // albedo, seed
flat varying float vPer;  // length of one turn of the smoke strip

vec3 drift(vec3 p, float age, float turb, float rise, float wind, float seed) {
  float a = 1.0 - exp(-age * 0.4);
  vec3 o = uWind * (wind * age * 0.55);
  o.y += rise * (1.0 - exp(-age * 0.25)) * 4.0;
  vec3 q = p * 0.105 + seed * 17.0;
  o += (turb * a) * vec3(sin(q.y + q.z * 0.7 + age * 0.23), 0.55 * sin(q.x * 0.9 + q.z + 1.7), cos(q.x * 0.8 + q.y * 0.6 - age * 0.19));
  q = p * 0.36 + seed * 31.0;
  o += (turb * 0.3 * a) * vec3(sin(q.y * 1.1 + q.z), sin(q.x + q.z * 1.3), cos(q.x * 1.2 + q.y));
  return o;
}

void main() {
  int kv = int(aK.x + 0.5), kind = kv % 32, side = kv / 32;      // see SIDE
  vec4 k0 = uK0[kind], k1 = uK1[kind], k2 = uK2[kind], k3 = uK3[kind];
  vec3 P1 = aB.xyz, P2 = aC.xyz;
  vec3 sg = P2 - P1; float L = length(sg);
  float tOld = aA.w, tNew = aB.w, life = k0.w / (1.0 + uCrowd);
  if (uTime - tNew >= life || L < 1e-5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 m1 = P2 - aA.xyz, m2 = aD.xyz - P1;
  m1 *= L / max(length(m1), 1e-5); m2 *= L / max(length(m2), 1e-5);
  float s = position.x, s2 = s * s, s3 = s2 * s;
  vec3 C = P1 * (2.0 * s3 - 3.0 * s2 + 1.0) + m1 * (s3 - 2.0 * s2 + s) + P2 * (3.0 * s2 - 2.0 * s3) + m2 * (s3 - s2);
  vec3 dC = (P1 - P2) * (6.0 * s2 - 6.0 * s) + m1 * (3.0 * s2 - 4.0 * s + 1.0) + m2 * (3.0 * s2 - 2.0 * s);
  vec3 tau = dC / max(length(dC), 1e-5);
  float age = uTime - mix(tOld, tNew, s);
  float seed = aK.y;
  float turb = k1.w, rise = k2.w, wind = k3.w;
  vec3 Cd = C + drift(C, age, turb, rise, wind, seed);
  vec3 Tn = normalize(tau + (drift(C + tau * 0.5, age, turb, rise, wind, seed) - drift(C - tau * 0.5, age, turb, rise, wind, seed)));

  vec3 toCam = cameraPosition - Cd; float dist = length(toCam); toCam /= dist;
  vec3 S = cross(Tn, toCam); float sl = length(S);
  S /= max(sl, 1e-4);
  float w = k0.x + (k0.y - k0.x) * (1.0 - exp(-age * k0.z));
  float pxw = w * uPx / dist, thin = 1.0;
  if (pxw < 0.8) { thin = max(pxw / 0.8, 0.05); w = 0.8 * dist / uPx; }
  vec3 P = Cd + S * (position.y * w);

  float id = float(gl_InstanceID);
  float press = id < uRingS ? 1.0 : clamp(mod(id - uRingS - uRingC + uRingN, uRingN) / (uRingN * 0.07), 0.0, 1.0);
  float cap = 1.0;
  if (aK.z > 0.5) cap *= smoothstep(0.0, 1.0, s);
  if (aK.w > 0.5) cap *= 1.0 - smoothstep(0.0, 1.0, s);

  vec4 mv = viewMatrix * vec4(P, 1.0);
  gl_Position = projectionMatrix * mv;
  vU = vec4(position.y, mix(aC.w, aD.w, s), age, w);
  vS = S; vT = Tn; vW = P;
  // (smoke dissolves as it comes up to the lens: a trail crossing right in front of the camera must not wall off the view)
  vEnv = press * cap * thin * smoothstep(0.02, 0.2, sl) * smoothstep(0.6, 5.0 + 4.0 * w, -mv.z);
  vFog = fogFactor(-mv.z);
  vK = vec4(life, k1.x, k1.y, k1.z / (1.0 + 0.3 * uCrowd));
  vHotC = vec4(k2.rgb, k0.x * 1.5 + 0.02);
  vPxw = pxw; vPer = 30.0 * k0.y;
  vAlb = vec4(k3.rgb * (side == 1 ? vec3(0.94, 1.02, 1.12) : side == 2 ? vec3(0.96, 0.8, 0.64) : vec3(1.0)), seed);
  flashLight(Cd, vFl, vFlDir);
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
#ifdef FX_STRIP
uniform sampler2D uStrip;
#endif
varying vec4 vU;
varying vec3 vS;
varying vec3 vT;
varying vec3 vFl;
varying vec3 vFlDir;
varying vec3 vW;
varying float vEnv;
varying float vFog;
varying float vPxw;
flat varying vec4 vK;
flat varying vec4 vHotC;
flat varying vec4 vAlb;
flat varying float vPer;

void main() {
  float v = vU.x, age = vU.z, w = vU.w, life = vK.x;
  float av = abs(v);
  if (av >= 1.0) discard;
  float t = clamp(age / life, 0.0, 1.0);
  float seed = vAlb.w;
#ifdef FX_STRIP
  // library smoke laid along the trail: a dense rope at first, torn wisps later
  vec2 st = vec2(vU.y / vPer + seed * 7.0, 0.5 + 0.5 * v * (seed > 0.5 ? 1.0 : -1.0));
  vec4 sm = texture(uStrip, st);
  float old = smoothstep(0.12, 0.7, t);
  float ds = mix(sm.r, sm.b, old);
  float b = mix(sm.g, sm.a, old) * 1.05;
  float young = 1.0 - smoothstep(0.0, 0.55, age);
  float e = av;
  ds = max(ds, young * (1.0 - av * av) * 0.8);
  ds = max(ds, (1.0 - av * av) * (0.62 - 0.35 * t));           // torn, but still one line to the eye
  float thick = sqrt(1.0 - e * e);
  float d = smoothstep(0.35 * t, 0.35 * t + 0.75, ds);
  vec2 g = vec2(0.0);
  vec4 n1 = vec4(0.5, 0.5, 0.5, sm.r);
  float fade = pow(1.0 - t, 1.15);
#else
  // noise that sticks to the smoke: arc length along the trail, physical width across it
  float f = 0.15 / sqrt(max(w, 0.12));
  vec3 nc = vec3(vU.y * f * 0.62, v * w * f, seed * 9.0 + age * 0.05);
  vec4 n1 = texture(uNoise, nc);
#ifdef FX_DETAIL
  vec4 n2 = texture(uNoise, nc * 2.6 + vec3(0.21, 0.4, 0.13));
  float b = n1.r * 0.64 + n2.r * 0.36;
  vec2 g = (n1.gb - 0.5) + (n2.gb - 0.5) * 0.9;
#else
  float b = n1.r; vec2 g = (n1.gb - 0.5) * 1.3;
#endif
  // billowing silhouette: the edge is pushed in and out by the billows. Fresh exhaust is a tight
  // rope, old smoke is ragged and finally breaks up into separate puffs.
  float rag = mix(0.22, 0.62, smoothstep(0.0, 0.3, t)) * smoothstep(0.6, 2.5, vPxw);
  float e = av * (1.0 + 0.3 * rag) + (0.62 - b) * rag;
  if (e >= 1.0) discard;
  float thick = sqrt(1.0 - e * e);
  float body = thick * (0.42 + 0.9 * b);
  float er = 0.86 * t * sqrt(t);
  float d = smoothstep(er, er + 0.4, body);
  float fade = 1.0 - smoothstep(0.5, 1.0, t);
#endif
  float fadeIn = smoothstep(0.0, 0.05, age);

  vec3 S = normalize(vS), T = normalize(vT);
  vec3 F = cross(S, T);
  vec3 N = normalize(S * (v * 1.1 - g.y * 1.25) - T * (g.x * 1.25) + F * (thick * 0.85 + 0.2));
  float ndl = dot(N, uSunDir);
  float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
  float ao = 0.4 + 0.6 * b;
  vec3 Vd = normalize(vW - cameraPosition);
  float fwd = pow(max(dot(Vd, uSunDir), 0.0), 4.0) * (1.0 - d * 0.75);
  vec3 amb = mix(uAmbGnd, uAmbSky, N.y * 0.5 + 0.5);
  vec3 light = amb * (0.5 + 0.5 * ao) + uSunCol * (wrap * wrap * ao + fwd * 0.5);
  light += vFl * (0.35 + 0.65 * max(dot(N, normalize(vFlDir)), 0.0));

  // exhaust: a thin incandescent core, white-hot at the nozzle and cooling through orange along the
  // arc; it also lights the young smoke around it from the inside
  vec3 em = vec3(0.0);
  float hot = vK.y;
  if (hot > 0.0 && age < hot * 2.0) {
    float x = age / hot;
    // a white-hot plume right behind the nozzle, then a long afterglow that reddens as it dies:
    // the luminous arc that hangs in the sky behind every interceptor
    float Tm = 0.62 * exp(-age * 16.0) + 0.64 * exp(-x * 1.7);
    float cw = min(max(vHotC.w / max(w, 1e-3), 0.9 / max(vPxw, 0.05)), 1.0);
    float q = v / cw;
    float prof = exp(-q * q * 2.2);
    float flick = 0.8 + 0.4 * n1.a;
    float Tx = Tm * (0.6 + 0.4 * prof) * flick;
    // the afterglow dies by thinning out, not by turning red: a dull red over pale smoke would read as pink
    float Tc = max(Tx, 0.56), dim = Tx / Tc;
    vec3 fr = fireRamp(Tc);
    // the kind's own tint where it is hottest, plain incandescence as it cools
    vec3 hue = mix(fr / max(fr.r, 1e-4), fxTint(vHotC.rgb), smoothstep(hot > 0.5 ? 0.3 : 0.75, hot > 0.5 ? 0.75 : 1.15, Tx));     // (an interceptor's arc stays white)
    // the table stops near what a screen can show; exhaust right behind the nozzle is far brighter than that
    float hI = fr.r * dim * dim * (1.0 + 2.5 * smoothstep(0.55, 1.2, Tx));
    em = hue * (hI * vK.z * prof * uGain);
    light += mix(vec3(1.0, 0.45, 0.16), vHotC.rgb, 0.3) * (vK.z * exp(-x * 2.2) * (0.3 + 0.7 * prof) * 0.8);
  }
  vec3 lit = vAlb.rgb * light;
  float alpha = d * vK.w * fade * fadeIn * vEnv;
  vec3 rgb = mix(lit, uFogCol, vFog) * alpha + em * (vEnv * (1.0 - vFog));
  if (alpha + rgb.r + rgb.g + rgb.b < 0.0012) discard;
  gl_FragColor = vec4(rgb, alpha);
  ${GLSL_TONE}
}
`;

class TrailHandle {
  constructor(sys, id, gen) { this.s = sys; this.i = id; this.g = gen; }
  add(x, y, z) { const s = this.s; if (s.gen[this.i] === this.g && x - x === 0 && y - y === 0 && z - z === 0) { const q = s.q; q[17] = x; q[18] = y; q[19] = z; s._add(this.i); } }
  end() { const s = this.s; if (s.gen[this.i] === this.g) s.end(this.i); }
}
const NULL_HANDLE = { add() {}, end() {} };

export const kindOf = (k) => k & (SIDE - 1);

export class Ribbons {
  constructor(tier, common, renderOrder, strip) {
    const T = this.maxTrails = tier.trails, S = tier.seg, live = this.live = T * 2, n = live + S;
    this.array = new Float32Array(n * STRIDE);
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.ring = new RingUpload(ib, STRIDE, live, S);
    this.liveRange = { start: 0, count: 0 };
    this.liveLo = 1e9; this.liveHi = -1; this.liveVer = 0; this.liveQueued = -1;
    // the dirty span of live slots is only forgotten once an upload that covered all of it has happened
    ib.onUpload(() => { this.ring.uploaded(); if (this.liveQueued === this.liveVer) { this.liveLo = 1e9; this.liveHi = -1; } });

    const K = tier.ribK, pos = new Float32Array((K + 1) * 2 * 3), idx = new Uint16Array(K * 6);
    for (let i = 0; i <= K; i++) { pos[i * 6] = i / K; pos[i * 6 + 1] = -1; pos[i * 6 + 3] = i / K; pos[i * 6 + 4] = 1; }
    for (let i = 0; i < K; i++) { const a = i * 2, o = i * 6; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 3; idx[o + 3] = a; idx[o + 4] = a + 3; idx[o + 5] = a + 2; }
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const names = ['aA', 'aB', 'aC', 'aD', 'aK'];
    for (let i = 0; i < 5; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;

    const k0 = [], k1 = [], k2 = [], k3 = [];
    this.spacing = new Float32Array(NK); this.kindLife = new Float32Array(NK);
    TRAIL_KIND_LIST.forEach((name, i) => {
      const k = strip && LIB_KINDS[name] ? { ...TRAIL_KINDS[name], ...LIB_KINDS[name] } : TRAIL_KINDS[name], life = k.life * tier.life;
      k0.push(new THREE.Vector4(k.w0, k.w1, k.grow, life));
      k1.push(new THREE.Vector4(k.hot, k.hotI, k.op, k.turb));
      k2.push(new THREE.Vector4(k.hotC[0], k.hotC[1], k.hotC[2], k.rise));
      k3.push(new THREE.Vector4(k.alb[0], k.alb[1], k.alb[2], k.wind));
      this.spacing[i] = k.space * tier.spacing; this.kindLife[i] = life;
    });
    this.uRingC = { value: 0 }; this.uCrowd = { value: 0 }; this.recent = 0; this.heavy = TRAIL_KIND_LIST.map((k) => (k === 'interceptor' || k === 'ballistic' || k === 'rocket' ? 1 : k === 'missile' || k === 'boost' ? 0.4 : 0)); this.crowds = strip ? 1 : 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...common, uK0: { value: k0 }, uK1: { value: k1 }, uK2: { value: k2 }, uK3: { value: k3 }, uRingS: { value: live }, uRingN: { value: S }, uRingC: this.uRingC, uCrowd: this.uCrowd },
      defines: { NFL: tier.nfl, NK, ...(tier.detail ? { FX_DETAIL: 1 } : {}), ...(strip ? { FX_STRIP: 1 } : {}) },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; mesh.name = 'fx-ribbons';

    // per-trail state: A, B, C = last three committed points, H = head
    this.pts = new Float32Array(T * 12);
    this.tB = new Float32Array(T); this.tC = new Float32Array(T); this.tH = new Float32Array(T);
    this.uB = new Float32Array(T); this.uC = new Float32Array(T);
    this.n = new Int32Array(T); this.kind = new Uint8Array(T); this.seed = new Float32Array(T);
    this.active = new Uint8Array(T); this.gen = new Uint32Array(T); this.last = new Float32Array(T);
    this.free = new Int32Array(T); this.freeN = T; for (let i = 0; i < T; i++) this.free[i] = T - 1 - i;
    this.time = 0; this.activeCount = 0; this.seedState = 0.23;
    this.q = new Float64Array(20);    // staging area of the span writer, see _put
  }

  // how long the fresh trail of a kind glows, how brightly, and how wide it starts
  glowing(name, seconds, power, w0) { const i = this.kindIndex(name), u = this.mat.uniforms, k = u.uK1.value[i]; k.x = seconds; k.y = power; u.uK0.value[i].x = w0; }

  kindIndex(name) { const i = TRAIL_KIND_LIST.indexOf(name); return i < 0 ? 1 : i; }

  // side: 0 not told, 1 ours, 2 the enemy's
  // reserve: keep this many trail slots for more important trails (debris streamers pass > 0)
  begin(kindIdx, reserve, side) {
    if (this.freeN <= (reserve | 0)) return -1;
    const id = this.free[--this.freeN];
    this.active[id] = 1; this.n[id] = 0; this.kind[id] = kindIdx + SIDE * (side | 0); this.last[id] = this.time; this.gen[id]++;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s; this.seed[id] = s;
    this.activeCount++; this.recent += this.heavy[kindIdx];
    return id;
  }
  handle(kindName, side) {
    const id = this.begin(this.kindIndex(kindName), 0, side);
    return id < 0 ? NULL_HANDLE : new TrailHandle(this, id, this.gen[id]);
  }

  // The span being written is staged in this.q (A, B, C, D control points, t1, t2, u1, u2, seed) and the
  // helpers below only take integers: floats passed through calls would each be boxed on the heap.
  _put(slot, kind, cap0, cap1) {
    const o = slot * STRIDE, A = this.array, q = this.q;
    A[o] = q[0]; A[o + 1] = q[1]; A[o + 2] = q[2]; A[o + 3] = q[12];
    A[o + 4] = q[3]; A[o + 5] = q[4]; A[o + 6] = q[5]; A[o + 7] = q[13];
    A[o + 8] = q[6]; A[o + 9] = q[7]; A[o + 10] = q[8]; A[o + 11] = q[14];
    A[o + 12] = q[9]; A[o + 13] = q[10]; A[o + 14] = q[11]; A[o + 15] = q[15];
    A[o + 16] = kind; A[o + 17] = q[16]; A[o + 18] = cap0; A[o + 19] = cap1;
  }
  // stage the span B -> C of a trail with n committed points (the caller fills in the far control point D)
  _stageBC(id, n) {
    const p = this.pts, o = id * 12, q = this.q;
    const bx = p[o + 3], by = p[o + 4], bz = p[o + 5], cx = p[o + 6], cy = p[o + 7], cz = p[o + 8];
    if (n >= 3) { q[0] = p[o]; q[1] = p[o + 1]; q[2] = p[o + 2]; } else { q[0] = 2 * bx - cx; q[1] = 2 * by - cy; q[2] = 2 * bz - cz; }
    q[3] = bx; q[4] = by; q[5] = bz; q[6] = cx; q[7] = cy; q[8] = cz;
    q[12] = this.tB[id]; q[13] = this.tC[id]; q[14] = this.uB[id]; q[15] = this.uC[id];
  }
  _kill(slot) { const o = slot * STRIDE, A = this.array; A[o + 4] = A[o + 8]; A[o + 5] = A[o + 9]; A[o + 6] = A[o + 10]; A[o + 7] = -1e6; }
  _touch(slot) { if (slot < this.liveLo) this.liveLo = slot; if (slot > this.liveHi) this.liveHi = slot; this.liveVer++; }

  add(id, x, y, z) {
    if (!(x - x === 0 && y - y === 0 && z - z === 0)) return;
    const q = this.q; q[17] = x; q[18] = y; q[19] = z;
    this._add(id);
  }
  // the new head position is taken from q[17..19]
  _add(id) {
    const p = this.pts, q = this.q, o = id * 12, now = this.time, kind = this.kind[id];
    const x = q[17], y = q[18], z = q[19];
    q[16] = this.seed[id];
    this.last[id] = now;
    let n = this.n[id];
    if (n === 0) {
      p[o + 6] = p[o + 9] = x; p[o + 7] = p[o + 10] = y; p[o + 8] = p[o + 11] = z;
      this.tC[id] = this.tH[id] = now; this.uC[id] = 0; this.n[id] = 1; return;
    }
    let dx = x - p[o + 6], dy = y - p[o + 7], dz = z - p[o + 8], dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > 70) {                     // teleported: close this ribbon and start a new one in place
      this._finish(id); this.n[id] = 0; this._add(id); return;
    }
    p[o + 9] = x; p[o + 10] = y; p[o + 11] = z; this.tH[id] = now;
    if (dist >= this.spacing[kind & (SIDE - 1)]) {
      if (n >= 2) { this._stageBC(id, n); q[9] = x; q[10] = y; q[11] = z; this._put(this.ring.alloc(), kind, n === 2 ? 1 : 0, 0); }
      p[o] = p[o + 3]; p[o + 1] = p[o + 4]; p[o + 2] = p[o + 5];
      p[o + 3] = p[o + 6]; p[o + 4] = p[o + 7]; p[o + 5] = p[o + 8];
      p[o + 6] = x; p[o + 7] = y; p[o + 8] = z;
      this.tB[id] = this.tC[id]; this.tC[id] = now; this.uB[id] = this.uC[id]; this.uC[id] += dist;
      n = this.n[id] = n + 1; dx = dy = dz = dist = 0;
    }
    const sa = id * 2, sb = sa + 1;
    // live span B -> C (its far tangent still follows the head)
    if (n >= 2) {
      this._stageBC(id, n);
      if (dist > 0) { q[9] = x; q[10] = y; q[11] = z; } else { q[9] = 2 * q[6] - q[3]; q[10] = 2 * q[7] - q[4]; q[11] = 2 * q[8] - q[5]; }
      this._put(sa, kind, n === 2 ? 1 : 0, 0);
    } else this._kill(sa);
    // live span C -> head
    if (dist > 0) {
      const cx = p[o + 6], cy = p[o + 7], cz = p[o + 8];
      if (n >= 2) { q[0] = p[o + 3]; q[1] = p[o + 4]; q[2] = p[o + 5]; } else { q[0] = cx - dx; q[1] = cy - dy; q[2] = cz - dz; }
      q[3] = cx; q[4] = cy; q[5] = cz; q[6] = x; q[7] = y; q[8] = z; q[9] = x + dx; q[10] = y + dy; q[11] = z + dz;
      q[12] = this.tC[id]; q[13] = now; q[14] = this.uC[id]; q[15] = this.uC[id] + dist;
      this._put(sb, kind, n === 1 ? 1 : 0, 0);
    } else this._kill(sb);
    this._touch(sa); this._touch(sb);
  }

  _finish(id) {
    const p = this.pts, q = this.q, o = id * 12, n = this.n[id], kind = this.kind[id];
    q[16] = this.seed[id];
    if (n >= 1) {
      const bx = p[o + 3], by = p[o + 4], bz = p[o + 5], cx = p[o + 6], cy = p[o + 7], cz = p[o + 8], hx = p[o + 9], hy = p[o + 10], hz = p[o + 11];
      const dx = hx - cx, dy = hy - cy, dz = hz - cz, dist = Math.sqrt(dx * dx + dy * dy + dz * dz), moved = dist > 1e-4;
      if (n >= 2) {
        this._stageBC(id, n);
        if (moved) { q[9] = hx; q[10] = hy; q[11] = hz; this._put(this.ring.alloc(), kind, n === 2 ? 1 : 0, 0); }
        else { q[9] = 2 * cx - bx; q[10] = 2 * cy - by; q[11] = 2 * cz - bz; this._put(this.ring.alloc(), kind, n === 2 ? 1 : 0, 1); }
      }
      if (moved) {
        if (n >= 2) { q[0] = bx; q[1] = by; q[2] = bz; } else { q[0] = cx - dx; q[1] = cy - dy; q[2] = cz - dz; }
        q[3] = cx; q[4] = cy; q[5] = cz; q[6] = hx; q[7] = hy; q[8] = hz; q[9] = hx + dx; q[10] = hy + dy; q[11] = hz + dz;
        q[12] = this.tC[id]; q[13] = this.tH[id]; q[14] = this.uC[id]; q[15] = this.uC[id] + dist;
        this._put(this.ring.alloc(), kind, n === 1 ? 1 : 0, 1);
      }
    }
    this._kill(id * 2); this._kill(id * 2 + 1); this._touch(id * 2); this._touch(id * 2 + 1);
  }

  end(id) {
    if (!this.active[id]) return;
    this._finish(id);
    this.active[id] = 0; this.gen[id]++; this.free[this.freeN++] = id; this.activeCount--;
  }

  // a few trails keep their full life; from about five in as many seconds on, old smoke thins out faster
  tick(dt) { this.recent *= Math.exp(-dt * 0.22); const c = Math.min(1.1, Math.max(0, (this.recent - 5) / 10)) * this.crowds; this.uCrowd.value += (c - this.uCrowd.value) * Math.min(1, dt * 1.5); }

  // position of a trail's head and the way it flies (for engine glows); returns false if the trail has no point yet
  headInto(id, out) { if (!this.active[id] || this.n[id] === 0) return false; const o = id * 12; out.x = this.pts[o + 9]; out.y = this.pts[o + 10]; out.z = this.pts[o + 11]; const k = this.n[id] > 1 ? 3 : 6; out.dx = out.x - this.pts[o + k]; out.dy = out.y - this.pts[o + k + 1]; out.dz = out.z - this.pts[o + k + 2]; return true; }

  flush() {
    // trails whose owner went silent are closed so their slots return to the pool
    if (this.activeCount > 0) { const T = this.maxTrails, now = this.time; for (let i = 0; i < T; i++) if (this.active[i] && now - this.last[i] > 1.5) this.end(i); }
    this.ib.updateRanges.length = 0;     // see Particles.flush
    let any = this.ring.flush();
    if (this.liveHi >= this.liveLo) {
      this.liveRange.start = this.liveLo * STRIDE; this.liveRange.count = (this.liveHi - this.liveLo + 1) * STRIDE;
      this.ib.updateRanges.push(this.liveRange); any = true;
      this.liveQueued = this.liveVer;
    }
    if (any) this.ib.needsUpdate = true;
    this.uRingC.value = this.ring.cursor;
  }

  rebase(dt) {
    const A = this.array;
    for (let i = 0, n = A.length; i < n; i += STRIDE) { A[i + 3] -= dt; A[i + 7] = A[i + 7] < -1e5 ? -1e6 : A[i + 7] - dt; }
    const T = this.maxTrails;
    for (let i = 0; i < T; i++) { this.tB[i] -= dt; this.tC[i] -= dt; this.tH[i] -= dt; this.last[i] -= dt; }
    this.ring.pending = this.ring.size; this.liveLo = 0; this.liveHi = this.live - 1; this.liveVer++;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
