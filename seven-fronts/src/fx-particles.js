// Seven Fronts — combat FX: camera-facing sprite particles.
// One instanced draw call. Every particle is uploaded once when it is spawned; position, size,
// temperature, erosion and fading are all evaluated in the vertex shader from its age.
// Blending is premultiplied "over", so one particle can be anything between a purely additive
// flame and an opaque lit smoke puff — fireballs cool from one into the other.
import * as THREE from 'three';
import { RingUpload, GLSL_COMMON, GLSL_VERT, GLSL_TONE } from './fx-core.js';

export const P_FIRE = 0, P_SMOKE = 1, P_DUST = 2, P_FLAME = 3, P_CLOD = 4, P_MIST = 5, P_GLOW = 6, P_FLARE = 7, P_RING = 8, P_TWINKLE = 9;
export const P_BOOK = 10;         // + index of the book: a sprite playing a simulated sequence (fx-books.js)

const STRIDE = 24;

const VERT = /* glsl */`
attribute vec4 aP;   // spawn position, birth time
attribute vec4 aV;   // initial velocity, life
attribute vec4 aS;   // radius at birth, radius at death, rotation, spin
attribute vec4 aQ;   // drag, vertical acceleration (buoyancy + / gravity -), seed, type
attribute vec4 aC;   // colour (smoke albedo or emissive tint), opacity
attribute vec4 aX;   // temperature at birth, cooling rate, stretch, emissive gain
#ifdef FX_BOOKS
uniform vec4 uBk[FX_BOOKS];   // first layer, frames, motion scale, kind of playback
#endif
uniform vec4 uRingS; uniform vec4 uRingN; uniform vec4 uRingC;
varying vec2 vUv;
varying float vGnd;
varying vec3 vW;
flat varying vec4 vCol;
flat varying vec4 vA;     // life fraction, age, seed, type
flat varying vec4 vB;     // temperature, emissive gain, erosion threshold, erosion softness
flat varying vec4 vD;     // noise scale, noise depth coordinate, normal strength, envelope
flat varying vec4 vR;     // noise rotation (cos, sin), sprite axis (cos, sin) relative to the camera
flat varying vec3 vFl;
flat varying vec3 vFlDir;
flat varying float vFog;
flat varying vec2 vH;     // opacity of the incandescent gas, edge softness

#define NT 10
//                         wind  turb  growth noise
const vec4 PT[NT] = vec4[NT](
  vec4(0.50, 0.16, 5.5, 0.34),   // fire ball puff that cools into smoke
  vec4(1.00, 0.34, 2.3, 0.33),   // lingering smoke
  vec4(0.85, 0.18, 3.4, 0.30),   // dust
  vec4(0.35, 0.04, 1.4, 0.40),   // flame lick
  vec4(0.00, 0.00, 1.2, 0.55),   // dirt clod / ejecta
  vec4(0.45, 0.10, 3.0, 0.58),   // water spray, steam
  vec4(0.0, 0.0, 3.0, 0.0), vec4(0.0, 0.0, 3.0, 0.0), vec4(0.0, 0.0, 4.5, 0.0), vec4(0.3, 0.3, 1.0, 0.0));
//                         erode0 erode1 ragged boil
const vec4 PE[NT] = vec4[NT](
  vec4(0.08, 0.50, 0.74, 0.30),
  vec4(0.00, 0.55, 0.66, 0.12),
  vec4(0.00, 0.50, 0.60, 0.10),
  vec4(0.04, 0.55, 0.70, 0.55),
  vec4(0.10, 0.30, 0.80, 0.00),
  vec4(0.02, 0.50, 0.66, 0.25),
  vec4(0.0), vec4(0.0), vec4(0.0), vec4(0.0));
//                         fadeIn fadeOut normal groundSoft
const vec4 PF[NT] = vec4[NT](
  vec4(0.015, 0.50, 1.25, 0.45),
  vec4(0.070, 0.42, 1.15, 0.45),
  vec4(0.050, 0.30, 0.90, 0.40),
  vec4(0.100, 0.45, 0.00, 0.30),
  vec4(0.000, 0.72, 0.90, 0.25),
  vec4(0.030, 0.30, 0.45, 0.35),
  vec4(0.0, 0.0, 0.0, 0.6), vec4(0.0, 0.0, 0.0, 0.3), vec4(0.0, 0.0, 0.0, 0.1), vec4(0.0, 0.0, 0.0, 0.0));
//                         hot opacity, edge softness
const vec2 PH[NT] = vec2[NT](
  vec2(0.96, 0.30), vec2(0.80, 0.36), vec2(0.0, 0.50), vec2(0.62, 0.34), vec2(0.0, 0.22), vec2(0.0, 0.6),
  vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0));

void main() {
  float age = uTime - aP.w;
  float t = age / aV.w;
  if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  int type = int(aQ.w + 0.5);
  bool book = type >= 10;
  int bk = type - 10;
  if (book) type = 1;
  vec4 K = PT[type], E = PE[type], F = PF[type];

  // how soon will this slot be recycled? fade out gracefully ahead of the write cursor
  float id = float(gl_InstanceID);
  float rs = uRingS.x, rn = uRingN.x, rc = uRingC.x;
  if (id >= uRingS.w) { rs = uRingS.w; rn = uRingN.w; rc = uRingC.w; }
  else if (id >= uRingS.z) { rs = uRingS.z; rn = uRingN.z; rc = uRingC.z; }
  else if (id >= uRingS.y) { rs = uRingS.y; rn = uRingN.y; rc = uRingC.y; }
  float ahead = mod(id - rs - rc + rn, rn);
  float press = clamp(ahead / (rn * 0.09), 0.0, 1.0);

  // closed-form motion: initial impulse bleeding off against drag, then terminal drift (wind + buoyancy / fall)
  float k = max(aQ.x, 0.002);
  float ek = exp(-k * age);
  float e = (1.0 - ek) / k;
  vec3 vt = vec3(uWind.x * K.x * 0.3, aQ.y / k, uWind.z * K.x * 0.3);
  vec3 v0 = aV.xyz - vt;
  vec3 c = aP.xyz + v0 * e + vt * age;
  // near the ground there is little wind, higher up more: what rises is taken along faster and faster, so a column bends
  c.xz += uWind.xz * (K.x * age * 0.5 * min(age / 3.5, 1.5));
  float gr = (1.0 - exp(-K.z * t)) / (1.0 - exp(-K.z));
  // fireballs: an explosive first burst of expansion (tied to the drag time scale), then the slow billowing
  if (type == 0) gr = mix(gr, 1.0 - exp(-age * k * 2.6), 0.5);
  float size = mix(aS.x, aS.y, gr);
  // slow wander, proportional to the size of the puff: clouds deform instead of drifting as one rigid lump
  float ph = aQ.z * 6.2831853;
  float tw = K.y * size * (1.0 - exp(-age * 0.7));
  c += vec3(sin(age * 0.83 + ph * 3.0), 0.5 * sin(age * 0.61 + ph * 5.0), cos(age * 0.74 + ph * 7.0)) * tw;

  vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 cb = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 ax = cr, ay = cu; float sy = size; vec2 axis = vec2(1.0, 0.0);
  if (aX.z > 0.0) {
    vec3 d = type == 3 ? vec3(0.0, 1.0, 0.0) : v0 * ek + vt;       // flames stand up, ejecta follows its velocity
    vec3 dp = d - cb * dot(d, cb);
    float sp = length(dp);
    if (sp > 1e-3) {
      ay = dp / sp; ax = cross(ay, cb);
      axis = vec2(dot(ax, cr), dot(ax, cu));
      sy = size * (1.0 + aX.z * (type == 3 ? 1.0 : min(sp * 0.11, 3.0)));
    }
  }
#ifdef FX_BOOKS
  float play = book ? uBk[bk].w : 0.0;
  if (book) {
    if (aX.z > 0.0) {
      // jets and flames: the picture's up axis follows the motion, its foot sits on the spawn point
      vec3 d = aV.xyz; float dl = length(d); d = dl > 1e-4 ? d / dl : vec3(0.0, 1.0, 0.0);
      vec3 dp = d - cb * dot(d, cb); float sp = length(dp);
      ay = sp > 1e-3 ? dp / sp : cu; ax = cross(ay, cb);
      sy = size * aX.z * (0.4 + 0.6 * sp);
      c += ay * (sy * 0.86);
    } else {
      float a = aS.z + aS.w * age; ax = cr * cos(a) + cu * sin(a); ay = cross(cb, ax); sy = size;
    }
    axis = vec2(dot(ax, cr), dot(ax, cu));
  }
#endif
  vec2 q = position.xy;
  vec3 P = c + ax * (q.x * size) + ay * (q.y * sy);
  // lift the flame so that its base stays where it was spawned
  if (type == 3 && !book) P += ay * (sy - size) * 0.8;

  float soft = max(size, 0.25) * F.w;
  vGnd = F.w > 0.0 ? (P.y - max(groundH(P.xz), uWaterY)) / soft : 1.0;

  vec4 mv = viewMatrix * vec4(P, 1.0);
  vec4 clip = projectionMatrix * mv;
  // (flames reach further: a fire set inside a hull or a building still shows through it)
  float bias = type == 3 ? min(1.2 + size * 2.2, 3.2) : min(size * 0.55, 2.2);
  if (mv.z + bias < -0.3) { vec4 cz = projectionMatrix * vec4(mv.xy, mv.z + bias, 1.0); clip.z = cz.z * clip.w / cz.w; }
  gl_Position = clip;

  float depth = -mv.z;
  float fin = F.x > 0.0 ? smoothstep(0.0, F.x, t) : 1.0;
  float fout = F.y > 0.0 ? 1.0 - smoothstep(F.y, 1.0, t) : 1.0;
  float env = fin * fout * press * smoothstep(0.5, 3.0 + 1.5 * size, depth);

  float rot = aS.z + aS.w * age;
  vUv = q;
  vW = P;
  vCol = aC;
  if (type == 2 || type == 4) vCol.rgb *= uView.z;               // dust and clods off wet ground are dark
  vA = vec4(t, age, aQ.z, aQ.w);
  vB = vec4(aX.x * exp(-aX.y * age), aX.w, E.x + (E.y - E.x) * t * sqrt(t), type > 5 ? aX.z : E.z);
  vD = vec4(K.w * (0.72 + 0.28 * sqrt(size)), aQ.z * 5.0 + age * E.w, F.z, env);
  vR = vec4(cos(rot), sin(rot), axis);
  vH = PH[type];
#ifdef FX_BOOKS
  if (book) {
    float n = uBk[bk].y, r1 = fract(aQ.z * 13.71), fr;
    // one burst: the frames are packed denser at the start. A cloud of dust stops before the late ones, where the picture falls apart into threads
    if (play < 0.5) fr = (n - 1.0) * (aX.x < 0.0 ? 0.13 + 0.44 * pow(t, 0.6) : pow(t, 0.6667));
    else if (play < 1.5) { float o = r1 * 0.3; fr = (n - 1.0) * (o + (1.0 - o) * t); }  // smoke: unfolds over its life
    else if (play < 2.5) { float len = min(age * 26.0 * n / 32.0, n - 1.0), all = min(aV.w * 26.0 * n / 32.0, n - 1.0); fr = r1 * (n - 1.0 - all) + len; }   // flames
    else fr = floor(r1 * n * 0.9999);                                                   // stills
    float f0 = min(floor(fr), n - 1.0), f1 = min(f0 + 1.0, n - 1.0);
    bool dusty = aX.x < 0.0;
    if (dusty) vCol.rgb *= uView.z * mix(0.66, 1.0, smoothstep(0.0, 0.3, t));      // fresh dust is thick with soil and darker, it pales as it thins
    float T = dusty ? 0.0 : aX.x * exp(-aX.y * age);
    if (play > 1.5 && play < 2.5) env = press * smoothstep(0.0, 0.16, t) * (1.0 - smoothstep(0.62, 1.0, t));
    else if (play < 0.5) env = press * (1.0 - smoothstep(dusty ? 0.3 : 0.55, 1.0, t));
    else if (play < 1.5) env = press * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.25, 1.0, t));
    else env = press * (1.0 - t * t);
    env *= smoothstep(0.5, 3.0 + 1.0 * size, depth);
    if (aX.x <= 0.0 && play < 1.5) {
      // smoke and dust carry no heat, so the two free numbers say how they thin (fx-veil.js): a column (gain = how high it is dense) keeps the share cool above
      // that height; everything else loses the share cool after its first moment (the cloud of a large burst takes longer to thin)
      env *= aX.w > 0.0 ? mix(1.0, aX.y, smoothstep(0.55, 1.35, (c.y - aP.y) / aX.w)) : 1.0 - clamp(aX.y, 0.0, 1.0) * smoothstep(0.3, mix(0.75, 2.4, smoothstep(5.0, 10.0, aS.y)), age);
      // what hangs high stands between the camera and the field, the more so the lower the camera: it gives way, and so does anything that fills much of the picture
      float gy = max(groundH(c.xz), uWaterY), hr = (c.y - gy) / max(cameraPosition.y - gy, 1.0);
      env *= 1.0 - (aP.y - gy > 9.0 ? 0.45 : 0.75) * smoothstep(0.28, 0.62, hr);
      env *= 1.0 - 0.6 * smoothstep(0.11, 0.3, size / max(depth, 1.0)) * smoothstep(0.3, 0.9, age);
    }
    vA = vec4(fract(aQ.z * 5.13) > 0.5 ? 1.0 : -1.0, uBk[bk].z, play, 10.0);
    vB = vec4(T, aX.w, 0.0, 0.0);
    vD = vec4(uBk[bk].x + f0, uBk[bk].x + f1, fr - f0, env);
    vR = vec4(1.0, 0.0, axis);
  }
#endif
  flashLight(c, vFl, vFlDir);
  vFog = fogFactor(depth);
}
`;

const FRAG = /* glsl */`
uniform highp sampler3D uNoise;
#ifdef FX_BOOKS
uniform highp sampler2DArray uBookA;
uniform highp sampler2DArray uBookB;
#endif
varying vec2 vUv;
varying float vGnd;
varying vec3 vW;
flat varying vec4 vCol;
flat varying vec4 vA;
flat varying vec4 vB;
flat varying vec4 vD;
flat varying vec4 vR;
flat varying vec3 vFl;
flat varying vec3 vFlDir;
flat varying float vFog;
flat varying vec2 vH;

void main() {
  vec2 uv = vUv;
  float r2 = dot(uv, uv);
  float type = vA.w, t = vA.x, env = vD.w;
  if (r2 >= 1.0 && type < 9.5) discard;
  vec3 rgb; float alpha = 0.0;

#ifdef FX_BOOKS
  if (type > 9.5) {
    // ---------------- library sequence: two frames, each moved along the motion between them, cross-faded ----------------
    vec2 st = vec2(0.5 + 0.5 * vA.x * uv.x, 0.5 - 0.5 * uv.y);
    vec4 m = texture(uBookB, vec3(st, vD.x));
    vec2 mv = (m.zw * 2.0 - 1.0) * vA.y;
    vec4 a = mix(texture(uBookA, vec3(st - mv * vD.z, vD.x)), texture(uBookA, vec3(st + mv * (1.0 - vD.z), vD.y)), vD.z);
    float heat = a.r * 1.6 * vB.x, shade = a.g * 1.1, d = a.b;
    if (vB.x <= 0.0 && vA.z < 1.5) d *= mix(d, 1.0, 0.7) * (1.0 - smoothstep(0.5, 1.0, sqrt(r2)));   // plain smoke and dust: no hard outline
    float g = clamp(vGnd, 0.0, 1.0); g *= g * (3.0 - 2.0 * g);
    float cover = d * env * g;
    if (cover < 0.004) discard;
    vec2 nn = (m.xy * 2.0 - 1.0) * vec2(vA.x, -1.0);
    vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 cb = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 ax = cr * vR.z + cu * vR.w, ay = cross(cb, ax);
    vec3 Nw = normalize(nn.x * ax + nn.y * ay + sqrt(max(1.0 - dot(nn, nn), 0.04)) * cb);
    float wrap = clamp((dot(Nw, uSunDir) + 0.35) / 1.35, 0.0, 1.0);
    float fwd = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 4.0) * (1.0 - d * 0.75);
    vec3 light = mix(uAmbGnd, uAmbSky, Nw.y * 0.5 + 0.5) * (0.4 + 0.75 * shade) + uSunCol * (wrap * (0.2 + 0.95 * shade * shade) + fwd * 0.4);
    light += vFl * (0.3 + 0.7 * max(dot(Nw, normalize(vFlDir)), 0.0)) * (0.4 + 0.6 * shade);
    vec3 lit = mix(vCol.rgb * light, uFogCol, vFog);
    vec3 em = vec3(0.0); float hotA = 0.0;
    if (heat > 0.03) {
      em = fireRamp(heat) * (vB.y * uGain * (1.0 - vFog));
      hotA = smoothstep(0.08, 0.5, heat);
    }
    float aS = vCol.a;
    alpha = cover * (aS + hotA * 0.9 * (1.0 - aS));
    rgb = (lit * (aS * (1.0 - hotA)) + em) * cover;
  } else
#endif
  if (type < 5.5) {
    // ---------------- volumetric puff: smoke, dust, fire, flame, ejecta, spray ----------------
    float hs = sqrt(1.0 - r2);
    vec2 ruv = vec2(vR.x * uv.x - vR.y * uv.y, vR.y * uv.x + vR.x * uv.y);
    vec3 nc = vec3(ruv * vD.x + vA.z * vec2(13.7, 7.3), vD.y);
    float flame = step(2.5, type) * step(type, 3.5);
    nc.y -= flame * vA.y * 0.9;                                  // flames: detail streams upwards
    vec4 n1 = texture(uNoise, nc);
#ifdef FX_DETAIL
    vec4 n2 = texture(uNoise, nc * 2.83 + vec3(0.37, 0.11, 0.6));
    float b = n1.r * 0.66 + n2.r * 0.34;
    vec2 g = (n1.gb - 0.5) + (n2.gb - 0.5) * 0.95;
#else
    float b = n1.r;
    vec2 g = (n1.gb - 0.5) * 1.3;
#endif
    g = vec2(vR.x * g.x + vR.y * g.y, -vR.y * g.x + vR.x * g.y);
    // density: a soft ball whose rim is eaten away by the billows, more and more as it ages
    float shape = 1.0 - r2;
    float body = shape - (1.0 - b) * vB.w;
    float er = vB.z + flame * (uv.y * 0.5 + 0.5) * 0.5;           // flames taper into tongues
    float d = smoothstep(er, er + vH.y, body + 0.08);
    float gfade = clamp(vGnd, 0.0, 1.0);
    gfade *= gfade * (3.0 - 2.0 * gfade);

    // fake volume normal: sphere bulge + billow relief, turned into world space
    vec3 N = normalize(vec3(uv * 1.05 - g * vD.z, hs * 0.85 + 0.22));
    vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 cb = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 ax = cr * vR.z + cu * vR.w, ay = cross(cb, ax);
    vec3 Nw = N.x * ax + N.y * ay + N.z * cb;
    float ndl = dot(Nw, uSunDir);
    float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
    float ao = 0.42 + 0.58 * b;
    vec3 Vd = normalize(vW - cameraPosition);
    float fwd = pow(max(dot(Vd, uSunDir), 0.0), 4.0) * (1.0 - d * 0.75);    // light bleeding through thin edges
    vec3 amb = mix(uAmbGnd, uAmbSky, Nw.y * 0.5 + 0.5);
    vec3 light = amb * (0.55 + 0.45 * ao) + uSunCol * (wrap * wrap * ao + fwd * 0.5);
    light += vFl * (0.4 + 0.6 * max(dot(Nw, normalize(vFlDir)), 0.0));
    vec3 lit = vCol.rgb * light;

    // incandescence. Hot gas is optically thick: it is composited as a glowing surface that hides what is
    // behind it (so overlapping puffs do not add up to white) and shows through the creases between the
    // sooty billows as it cools.
    float temp = vB.x;
    vec3 em = vec3(0.0);
    float hotA = 0.0;
    if (temp > 0.015) {
      float core = smoothstep(0.0, 0.8, body);
      // young fire: the billows themselves blaze; cooling fire: sooty billows, glowing creases between them
      float pat = mix(1.42 - b, 0.5 + 0.8 * b, smoothstep(0.6, 1.05, temp));
      pat *= (0.62 + 0.45 * core) * (0.85 + 0.3 * n1.a);
      float heat = temp * pat;
      heat *= 1.0 - flame * (uv.y * 0.5 + 0.5) * 0.5;
      em = fireRamp(heat) * (vB.y * uGain);
      hotA = smoothstep(0.1, 0.5, heat) * vH.x;
      // a dying fire inside pale smoke would tint it pink: there the last dull red is dropped and the smoke
      // stays dark until the glow has gone (dark smoke keeps its embers)
      float pale = smoothstep(0.18, 0.42, max(vCol.r, max(vCol.g, vCol.b)));
      em *= 1.0 - pale * (1.0 - smoothstep(0.14, 0.5, heat));
      lit *= 1.0 - 0.6 * smoothstep(0.03, 0.4, temp);
      lit += vCol.rgb * fireRamp(temp * 0.6) * 0.5;                  // soot lit from inside by its own fire
    }
    float cover = d * env * gfade;
    float aS = vCol.a;
    alpha = cover * (aS + hotA - aS * hotA);
    rgb = (mix(lit, uFogCol, vFog) * (aS * (1.0 - hotA)) + em * (1.0 - vFog)) * cover;
  } else if (type < 6.5) {
    // ---------------- additive glow ----------------
    // vB.w > 0: photographic flash, a small burnt-out core with a long soft skirt; otherwise a broad warm blob
    float f = 1.0 - r2;
    float I = vB.w > 0.0 ? f * f / (1.0 + vB.w * r2) : f * f * f * 0.55 + exp(-r2 * 14.0) * 0.9 * f;
    float gfade = clamp(vGnd + 0.5, 0.0, 1.0);
    float dec = pow(1.0 - t, vB.x > 0.0 ? vB.x : 2.0);
    rgb = vCol.rgb * (I * dec * vB.y * env * gfade * uGain * (1.0 - vFog));
  } else if (type < 7.5) {
    // ---------------- star flare ----------------
    vec2 u = vec2(vR.x * uv.x - vR.y * uv.y, vR.y * uv.x + vR.x * uv.y);
    vec2 a = abs(u);
    float h = exp(-a.y * 46.0) * pow(max(0.0, 1.0 - a.x), 2.5);
    float v = exp(-a.x * 46.0) * pow(max(0.0, 1.0 - a.y), 2.5);
    vec2 dg = abs(vec2(u.x + u.y, u.x - u.y)) * 0.7071;
    float x1 = exp(-dg.y * 60.0) * pow(max(0.0, 1.0 - dg.x * 1.6), 3.0);
    float x2 = exp(-dg.x * 60.0) * pow(max(0.0, 1.0 - dg.y * 1.6), 3.0);
    float I = h * 1.0 + v * 0.65 + (x1 + x2) * 0.35 + exp(-r2 * 60.0) * 0.8;
    float dec = (1.0 - t); dec *= dec;
    rgb = vCol.rgb * (I * dec * vB.y * env * uGain * (1.0 - r2) * (1.0 - vFog) * clamp(vGnd + 0.7, 0.0, 1.0));
  } else if (type < 8.5) {
    // ---------------- expanding pressure halo ----------------
    float rr = sqrt(r2);
    float w = max(vB.x, 0.02);
    float x = (rr - 0.9 + w) / w;
    float I = exp(-x * x * 2.2) * smoothstep(1.0, 0.93, rr);
    float rn = texture(uNoise, vec3(atan(uv.y, uv.x) * 0.477, vA.z * 7.0, vA.y * 0.6)).a;
    I *= 0.45 + 1.2 * rn;                                            // an uneven front, not a drawn circle
    float dec = pow(1.0 - t, 1.6);
    rgb = vCol.rgb * (I * dec * vB.y * env * uGain * (1.0 - vFog) * clamp(vGnd, 0.0, 1.0));
  } else {
    // ---------------- twinkling point ----------------
    float f = 1.0 - r2;
    float tw = 0.35 + 0.65 * step(0.45, fract(sin(floor(vA.y * 24.0 + vA.z * 91.0) * 12.9898) * 43758.5453));
    rgb = vCol.rgb * (f * f * exp(-r2 * 5.0) * tw * (1.0 - t) * vB.y * env * uGain * (1.0 - vFog));
  }
  if (alpha + rgb.r + rgb.g + rgb.b < 0.0012) discard;
  if (type > 5.5 && type < 9.5) rgb = fxEmit(rgb);                               // glows, flares, halos, twinkles
  gl_FragColor = vec4(rgb, alpha);
  ${GLSL_TONE}
}
`;

export class Particles {
  constructor(tier, common, renderOrder, books) {
    // Four rings, drawn in this order (painter's layers for a camera that looks down): dust hugging the
    // ground, then short-lived things (flashes, flames, spray), then the smoke and fire that rise above them.
    const sizes = tier.part, n = sizes[0] + sizes[1] + sizes[2] + sizes[3];
    this.count = n;
    this.array = new Float32Array(n * STRIDE);
    for (let i = 0; i < n; i++) { this.array[i * STRIDE + 3] = -1e6; this.array[i * STRIDE + 7] = 1; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(this.array, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    const st = [0, sizes[0], sizes[0] + sizes[1], sizes[0] + sizes[1] + sizes[2]];
    this.rings = [0, 1, 2, 3].map((i) => new RingUpload(ib, STRIDE, st[i], sizes[i]));
    ib.onUpload(() => { for (let i = 0; i < 4; i++) this.rings[i].uploaded(); });

    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const names = ['aP', 'aV', 'aS', 'aQ', 'aC', 'aX'];
    for (let i = 0; i < 6; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = n;

    this.uRingC = new THREE.Vector4();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...common,
        uRingS: { value: new THREE.Vector4(st[0], st[1], st[2], st[3]) },
        uRingN: { value: new THREE.Vector4(sizes[0], sizes[1], sizes[2], sizes[3]) },
        uRingC: { value: this.uRingC },
        ...(books ? { uBk: { value: books.table.map((b, i) => new THREE.Vector4(b.first, b.n, b.flow, books.play[i])) } } : {}),
      },
      defines: { NFL: tier.nfl, ...(tier.detail ? { FX_DETAIL: 1 } : {}), ...(books ? { FX_BOOKS: books.table.length } : {}) },
      vertexShader: GLSL_COMMON + GLSL_VERT + VERT,
      fragmentShader: GLSL_COMMON + FRAG,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending,
      depthWrite: false, depthTest: true,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false;
    mesh.name = 'fx-particles';
    this.time = 0;
    this.seedState = 0.37;
  }

  // Everything a particle will ever need, written once.
  // delay: seconds until birth (particles may be scheduled ahead — whole effects are uploaded in one go)
  spawn(type, x, y, z, vx, vy, vz, delay, life, s0, s1, drag, grav, r, g, b, a, temp, cool, stretch, glow, rot, spin) {
    const span = life + delay;
    // flames are drawn with the last layer: a fire stays visible through its own smoke
    const ring = this.rings[type === P_FLAME || stretch > 0 && type >= P_BOOK && span > 0.3 ? 3 : type === P_DUST && grav > -5 || type >= P_BOOK && temp < 0 ? 0 : span < 1.25 ? 1 : span < 4.2 ? 2 : 3];
    const o = ring.alloc() * STRIDE, A = this.array;
    let s = this.seedState + 0.6180339887; if (s >= 1) s -= 1; this.seedState = s;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.time + delay;
    A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
    A[o + 8] = s0; A[o + 9] = s1; A[o + 10] = rot; A[o + 11] = spin;
    A[o + 12] = drag; A[o + 13] = grav; A[o + 14] = s; A[o + 15] = type;
    A[o + 16] = r; A[o + 17] = g; A[o + 18] = b; A[o + 19] = a;
    A[o + 20] = temp; A[o + 21] = cool; A[o + 22] = stretch; A[o + 23] = glow;
  }

  flush() {
    const R = this.rings;
    // every flush describes all data that has not reached the GPU yet, so ranges queued by an earlier
    // flush that was never rendered are dropped first (the list must not grow while nothing is drawn)
    this.ib.updateRanges.length = 0;
    let any = false;
    for (let i = 0; i < 4; i++) if (R[i].flush()) any = true;
    if (any) this.ib.needsUpdate = true;
    this.uRingC.set(R[0].cursor, R[1].cursor, R[2].cursor, R[3].cursor);
  }

  // shift every stored birth time (keeps float precision over very long sessions)
  rebase(dt) {
    const A = this.array;
    for (let i = 3, n = A.length; i < n; i += STRIDE) A[i] = A[i] < -1e5 ? -1e6 : A[i] - dt;
    for (let i = 0; i < 4; i++) { this.rings[i].pending = this.rings[i].size; }
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
