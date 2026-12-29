// Campaign world map: a relief-map globe in an operations-room palette.
// createGlobe(renderer, container, { onPick, onHover }) ->
//   { setMissions, select, update, render, resize, setActive, dispose, offsetX }
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-50m.json';

const DEG = Math.PI / 180;
const BG = 0x12150f;
const ORANGE = 0xff7a2f;
const FOV = 38;
const HOME = { lat: 31.9, lon: 34.95 }; // arc origin
const DIST_MIN = 1.16, DIST_MAX = 4.3;
const PANEL_W = 420, NARROW = 900;

// lat/lon (degrees) -> unit vector, matching THREE.SphereGeometry uv mapping
function ll(lat, lon, r = 1, out = new THREE.Vector3()) {
  const phi = (lon + 180) * DEG, c = Math.cos(lat * DEG);
  return out.set(-Math.cos(phi) * c * r, Math.sin(lat * DEG) * r, Math.sin(phi) * c * r);
}

/* ------------------------------------------------------------------ CSS */
const CSS = `
.gl-root{position:absolute;inset:0;overflow:hidden;font-family:'Rubik',system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none;cursor:grab}
.gl-root.gl-drag{cursor:grabbing}
.gl-root.gl-off{display:none}
.gl-root::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 75% 80% at var(--gl-cx,50%) 50%,rgba(18,21,15,0) 55%,rgba(10,12,8,.62) 100%)}
.gl-leaders{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible;filter:drop-shadow(0 0 1.5px rgba(10,12,8,.95))}
.gl-leaders line{stroke:#efe6c8;stroke-opacity:.85;stroke-width:1.25;shape-rendering:geometricPrecision}
.gl-leaders line.gl-open{stroke:#ff9a5c;stroke-opacity:1}
.gl-leaders line.gl-locked{stroke-opacity:.55}
.gl-leaders line.gl-hot{stroke:#ffb07a;stroke-opacity:1;stroke-width:1.5}
.gl-c{position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;direction:rtl;font-size:13px;font-weight:500;letter-spacing:.05em;color:#f1e9cf;opacity:0;transition:opacity .35s;text-shadow:0 0 3px #12150f,0 1px 2px #12150f,0 0 8px rgba(18,21,15,.9);will-change:transform}
.gl-c.gl-on{opacity:.66}
.gl-c.gl-sea{font-style:italic;font-weight:400;color:#8fb5b8;letter-spacing:.1em}
.gl-c.gl-sea.gl-on{opacity:.7}
.gl-c.gl-il{color:#eaf6ff;font-weight:600}
.gl-c.gl-il.gl-on{opacity:.85}
.gl-m{position:absolute;left:0;top:0;margin:0;display:flex;flex-direction:row;align-items:stretch;gap:0;padding:0;direction:rtl;text-align:right;font:inherit;color:#ece5cf;background:rgba(18,21,15,.88);border:1px solid rgba(217,207,176,.3);border-radius:3px;box-shadow:0 2px 10px rgba(0,0,0,.45);cursor:pointer;opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s,border-color .15s,background-color .15s,box-shadow .15s;will-change:transform;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.gl-m.gl-on{opacity:1;visibility:visible}
.gl-m .gl-n{display:flex;align-items:center;justify-content:center;min-width:30px;padding:0 6px;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em;color:#12150f;background:#d9cfb0;border-radius:0 2px 2px 0;direction:ltr}
.gl-m .gl-t{display:flex;flex-direction:column;justify-content:center;padding:5px 10px 6px 10px;line-height:1.2}
.gl-m .gl-name{font-size:15px;font-weight:600}
.gl-m .gl-place{font-size:13px;font-weight:400;color:#a9a58f}
.gl-m .gl-s{display:flex;align-items:center;padding:0 9px 0 0;margin-inline-start:-2px;font-size:13px;letter-spacing:.08em;direction:ltr;color:#5a5d4c}
.gl-m .gl-s b{font-weight:400;color:#e8c96a}
.gl-m .gl-s svg{width:13px;height:14px;display:block;fill:#8d907f}
.gl-m.gl-open{border-color:rgba(255,122,47,.75)}
.gl-m.gl-open .gl-n{background:#ff7a2f}
.gl-m.gl-done .gl-n{background:#a9bf86}
.gl-m.gl-done{border-color:rgba(169,191,134,.5)}
.gl-m.gl-locked{color:#a5a392;background:rgba(18,21,15,.8);border-color:rgba(217,207,176,.18)}
.gl-m.gl-locked .gl-n{background:#55584a;color:#c8c5b2}
.gl-m.gl-locked .gl-place{color:#85836f}
.gl-m:hover,.gl-m:focus-visible,.gl-m.gl-hot{background:rgba(30,34,24,.96);border-color:#ffb07a;box-shadow:0 0 0 1px rgba(255,122,47,.35),0 4px 16px rgba(0,0,0,.55);z-index:3}
.gl-m:focus{outline:none}
.gl-m:focus-visible{outline:2px solid #ffd2b0;outline-offset:2px}
.gl-m.gl-sel{color:#fff6e6;background:rgba(44,30,18,.97);border-color:#ff7a2f;box-shadow:0 0 0 2px #ff7a2f,0 4px 18px rgba(255,122,47,.3);z-index:2}
`;
let styleEl = null, styleRefs = 0;
function addStyle() {
  if (!styleRefs++) {
    styleEl = document.createElement('style');
    styleEl.setAttribute('data-gl', '');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }
}
function dropStyle() {
  if (!--styleRefs && styleEl) { styleEl.remove(); styleEl = null; }
}

/* --------------------------------------------------------- map content */
// [lat, lon, name, kind, priority]  kind: 0 country, 1 sea, 2 Israel
const PLACES = [
  [30.55, 34.95, 'ישראל', 2, 0],
  [26.6, 29.5, 'מצרים', 0, 1], [23.6, 45.2, 'ערב הסעודית', 0, 1], [32.3, 54.6, 'איראן', 0, 1],
  [32.6, 43.6, 'עיראק', 0, 1], [35.1, 38.6, 'סוריה', 0, 1], [39.0, 33.5, 'טורקיה', 0, 1],
  [30.9, 36.9, 'ירדן', 0, 2], [15.9, 47.4, 'תימן', 0, 1], [21.2, 56.6, 'עומאן', 0, 2],
  [15.6, 30.2, 'סודאן', 0, 2], [8.8, 39.6, 'אתיופיה', 0, 2], [27.3, 17.6, 'לוב', 0, 2],
  [33.9, 65.5, 'אפגניסטן', 0, 2], [29.2, 68.6, 'פקיסטן', 0, 3], [39.3, 59.2, 'טורקמניסטן', 0, 3],
  [39.3, 22.3, 'יוון', 0, 3], [34.0, 35.85, 'לבנון', 0, 3], [35.0, 33.2, 'קפריסין', 0, 3],
  [23.7, 54.2, 'איחוד האמירויות', 0, 3], [29.3, 47.6, 'כווית', 0, 4], [15.4, 38.9, 'אריתריאה', 0, 4],
  [34.3, 26.5, 'הים התיכון', 1, 1], [20.6, 38.3, 'ים סוף', 1, 2], [26.9, 51.4, 'המפרץ הפרסי', 1, 2],
  [41.6, 50.8, 'הים הכספי', 1, 3], [15.5, 62.5, 'הים הערבי', 1, 3], [43.3, 34.5, 'הים השחור', 1, 3],
];
// climate / relief hints for the procedural shader: [lat, lon, radiusDeg, weight]
const DESERT = [
  [24, -6, 13, 1], [23, 9, 13, 1], [24, 24, 12, 1], [19, 12, 9, .8], [26, 30, 7, 1], [21, 31, 6, 1],
  [23.5, 45.5, 11, 1.1], [19.5, 50, 7, 1.1], [29.3, 40, 6, 1], [33.2, 40.2, 4.2, .9], [30.2, 34.4, 2.4, 1], [30.3, 37.5, 3.5, 1],
  [33, 55.5, 6, 1], [29, 60, 5, .9], [40.5, 61, 7, .9], [44, 62, 6, .7], [27.5, 68, 5.5, .9], [40, 86, 11, .9], [43, 104, 9, .8],
  [-24.5, 132, 13, 1], [-23, 19, 7, .9], [-22, -69, 3.5, 1], [32, -111, 6.5, .9], [8.5, 47, 6, .8], [16, 44.5, 5, .6], [14.5, 20, 9, .45], [13, 0, 9, .35],
];
const GREEN = [
  [32.7, 35.3, 1.1, 1.1], [34.3, 36.0, 1.0, 1.2], [36.2, 36.6, 1.6, 1], [41, 34, 5, 1], [38, 29, 3.5, .9], [42.3, 43.5, 3.2, 1.1],
  [37, 51, 1.5, 1.6], [33.3, 44.4, 1.3, .7], [31.3, 47.2, 1.2, .7], [30.9, 31.1, 1.0, 1.6], [28.3, 30.9, .55, 1.5], [25.6, 32.5, .5, 1.3],
  [9.5, 37.5, 5, 1.2], [15.2, 44.1, .9, .8], [18.3, 42.6, .8, .6], [45, 15, 12, 1], [52, 30, 14, 1], [20, 79, 9, .9], [25, 91, 7, 1.1],
  [0, 22, 13, 1.2], [5, -3, 7, 1], [-5, -60, 17, 1.3], [16, 103, 10, 1], [0, 113, 10, 1], [35, -85, 11, .9], [55, -105, 16, .7],
  [60, 90, 22, .8], [-20, 32, 9, .7], [-38, 145, 6, .9], [-40, -72, 5, 1], [33, 112, 12, .9], [36, 138, 5, 1], [34.5, 71, 2.5, .5],
];
const RUG = [
  [36.4, 45.6, 1.9, 1], [34.6, 47.2, 1.9, 1], [32.8, 49.4, 1.9, 1], [31, 51.3, 1.9, 1], [29.2, 53.2, 1.9, .9], [27.7, 55.6, 1.6, .8],
  [36.2, 52, 1.5, 1.1], [36.7, 49.2, 1.2, .9], [37.2, 31.5, 1.8, 1], [37.4, 35.6, 1.7, 1], [38.4, 40.4, 2.2, 1], [39.6, 43.6, 2.3, 1.1],
  [42.8, 43.6, 1.6, 1.3], [41.9, 46.6, 1.4, 1.1], [40.6, 38, 2, .8], [34.0, 36.0, .5, 1], [33.4, 35.85, .35, .8],
  [27, 37.2, 1.5, .8], [23.5, 39.8, 1.5, .8], [20.6, 41.4, 1.4, .9], [17.8, 43.2, 1.3, 1], [15.3, 44.1, 1.3, 1.1], [14.2, 46, 1.2, .6],
  [23.2, 57.6, 1.1, 1], [28.6, 33.95, .65, 1], [9.5, 38.8, 4.2, .9], [13.3, 38.6, 2, .9], [26.5, 33.5, 1.2, .6],
  [35.8, 70.5, 3.4, 1.2], [33.5, 76.5, 3.2, 1.3], [29.6, 83.5, 3.2, 1.3], [28, 90.5, 3.2, 1.3], [33.5, 88, 7, .6], [30.5, 67.5, 2.4, .8],
  [37.6, 57.6, 1.6, .8], [33.5, 59.5, 2.6, .5], [42, 77, 3.8, 1], [48.5, 89, 3.6, .9], [46.5, 10, 2.4, 1.2], [43.4, 18.5, 2.2, .8],
  [42, 23.5, 1.8, .7], [45.6, 25, 1.6, .7], [42.7, 0.5, 1.3, .9], [32, -5.5, 2.6, .9], [35.3, 3.5, 2.2, .7], [39, 22, 1.6, .7],
  [-15, -72, 4, 1.2], [-28, -68, 4, 1.2], [-2, -78, 3, 1.1], [-40, -71.5, 3.2, 1], [8, -74, 2.5, .8],
  [40, -107, 5, 1], [50, -118, 5, 1], [61, -145, 5, 1], [37, -119, 2, .9], [19, -99, 3.5, .7],
  [64, 14, 3.6, .8], [58, 59.5, 2, .6], [-2, 35.5, 4.2, .6], [-29.5, 29, 2.6, .8], [36.5, 138, 2.2, .8], [-43.5, 170.5, 1.6, 1], [-5.5, 141, 3, .9],
];
function glslBlobs(name, list) {
  let s = `float ${name}(vec3 p){float a=0.;\n`;
  for (const [la, lo, r, w] of list) {
    const v = ll(la, lo), k = 2 / (r * DEG * r * DEG);
    s += `a+=${w.toFixed(2)}*exp((dot(p,vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}))-1.)*${k.toFixed(1)});\n`;
  }
  return s + 'return a;}\n';
}

/* ------------------------------------------------------------ geodata */
let GEO = null;
function geo() {
  if (GEO) return GEO;
  const land = feature(world, world.objects.land);
  const coast = mesh(world, world.objects.land);
  const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
  const il = feature(world, world.objects.countries).features.find((f) => f.id === '376' || (f.properties && f.properties.name === 'Israel'));
  // the highlight marks the playable Land of Israel theatre, which includes Judea and Samaria
  const polys = (f) => (f ? (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) : []);
  const js = polys(feature(world, world.objects.countries).features.find((f) => f.id === '275')).filter((p) => p[0][0][0] > 34.8);
  const area = il && { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [...polys(il), ...js] } };
  return (GEO = { land, coast, borders, il: area });
}

// R = land, G = blurred land (distance-to-coast cue). Canvas fills only, no pixel loops.
function buildMask(maxSize) {
  const W = Math.min(4096, maxSize || 4096), H = W / 2;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const sx = W / 360, sy = H / 180;
  const path = new Path2D();
  const g = geo().land.geometry || geo().land.features[0].geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  // world-atlas rings are stitched across the antimeridian: unwrap the longitudes, close
  // pole-circling rings (Antarctica) through the pole, and repeat wrapped rings at +-360
  for (const poly of polys) for (const ring of poly) {
    const pts = [];
    let off = 0, lo0 = Infinity, lo1 = -Infinity, sumLat = 0;
    for (let i = 0; i < ring.length; i++) {
      if (i) { const d = ring[i][0] - ring[i - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360; }
      const lo = ring[i][0] + off;
      pts.push(lo, ring[i][1]);
      lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); sumLat += ring[i][1];
    }
    if (Math.abs(off) >= 360) {
      const pole = sumLat < 0 ? -90 : 90;
      pts.push(pts[pts.length - 2], pole, pts[0], pole);
    }
    for (let sh = -360; sh <= 360; sh += 360) {
      if (lo1 + sh < -180 || lo0 + sh > 180) continue;
      for (let i = 0; i < pts.length; i += 2) {
        const x = (pts[i] + sh + 180) * sx, y = (90 - pts[i + 1]) * sy;
        if (i) path.lineTo(x, y); else path.moveTo(x, y);
      }
      path.closePath();
    }
  }
  c.fillStyle = '#f00';
  c.fill(path, 'evenodd');
  if ('filter' in c) {
    c.globalCompositeOperation = 'lighter';
    c.filter = `blur(${(W / 4096 * 14).toFixed(1)}px)`;
    c.fillStyle = '#0f0';
    c.fill(path, 'evenodd');
    c.filter = 'none';
    c.globalCompositeOperation = 'source-over';
  }
  return cv;
}

function lineGeometry(multi, r, maxStepDeg) {
  const out = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const line of multi.coordinates) {
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1], q = line[i];
      let dLon = q[0] - p[0];
      if (dLon > 180) dLon -= 360; else if (dLon < -180) dLon += 360; // stitched antimeridian
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dLon), Math.abs(q[1] - p[1])) / maxStepDeg));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        ll(p[1] + (q[1] - p[1]) * t0, p[0] + dLon * t0, r, a);
        ll(p[1] + (q[1] - p[1]) * t1, p[0] + dLon * t1, r, b);
        out.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}

function graticuleGeometry(r) {
  const out = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const seg = (la0, lo0, la1, lo1) => { ll(la0, lo0, r, a); ll(la1, lo1, r, b); out.push(a.x, a.y, a.z, b.x, b.y, b.z); };
  for (let lon = -180; lon < 180; lon += 15) for (let la = -80; la < 80; la += 4) seg(la, lon, la + 4, lon);
  for (let la = -75; la <= 75; la += 15) for (let lon = -180; lon < 180; lon += 4) seg(la, lon, la, lon + 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}

function polygonGeometries(feat, rFill, rLine) {
  const pos = [], idx = [], lines = [];
  const g = feat.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const v = new THREE.Vector3(), u = new THREE.Vector3();
  for (const poly of polys) {
    const rings = poly.map((ring) => ring.slice(0, -1).map((p) => new THREE.Vector2(p[0], p[1])));
    const contour = rings[0], holes = rings.slice(1);
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    for (const h of holes) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
    const base = pos.length / 3;
    for (const p of contour.concat(...holes)) { ll(p.y, p.x, rFill, v); pos.push(v.x, v.y, v.z); }
    for (const t of tris) idx.push(base + t[0], base + t[1], base + t[2]);
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      ll(p.y, p.x, rLine, v); ll(q.y, q.x, rLine, u);
      lines.push(v.x, v.y, v.z, u.x, u.y, u.z);
    }
  }
  const fill = new THREE.BufferGeometry();
  fill.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fill.setIndex(idx);
  const line = new THREE.BufferGeometry();
  line.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  return { fill, line };
}

/* ------------------------------------------------------------- shaders */
const GLOBE_VS = `
varying vec3 vP; varying vec2 vUv;
void main(){ vP = normalize(position); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;

const GLOBE_FS = `
precision highp float;
uniform sampler2D uMask; uniform vec3 uL; uniform vec3 uCam; uniform float uDetail;
varying vec3 vP; varying vec2 vUv;
vec3 h3(vec3 p){
  p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6)));
  return -1. + 2.*fract(sin(p)*43758.5453123);
}
float gn(vec3 p){
  vec3 i=floor(p), f=fract(p); vec3 u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(dot(h3(i),f), dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
                 mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)), dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)), dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
                 mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)), dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}
${glslBlobs('desertB', DESERT)}${glslBlobs('greenB', GREEN)}${glslBlobs('rugB', RUG)}
float lod(float f, float fw){ return 1. - smoothstep(.16,.5,f*fw); }
// ridged relief height, octaves faded by pixel footprint
float height(vec3 p, float rug, float fw){
  float s=0., a=.55, f=26.;
  for(int i=0;i<5;i++){
    float w = lod(f,fw);
    if(w>0.){ float n = 1.-abs(gn(p*f+float(i)*7.3)); s += a*n*n*w; }
    f*=2.07; a*=.52;
  }
  float roll = gn(p*17.+3.)*lod(17.,fw);
  return s*rug + roll*.26*(.10+rug);
}
void main(){
  vec3 p = normalize(vP);
  float fw = max(length(fwidth(vP)), 1e-5);
  vec3 m = texture2D(uMask, vUv).rgb;
  float land = smoothstep(.42,.58,m.r);
  vec3 V = normalize(uCam - p);
  float ndv = max(dot(p,V),0.);
  float sunW = dot(p,uL);
  float lat = asin(clamp(p.y,-1.,1.));
  float alat = abs(lat)*57.29578;
  vec3 col;
  if(land > .003){
    float low = gn(p*5.+11.)*.6 + gn(p*13.+2.)*.4;
    float rugRaw = rugB(p);
    float rug = clamp(.075 + .11*max(low+.15,0.) + rugRaw*.95, .04, 1.25);
    vec3 pw = p + .006*vec3(gn(p*34.), gn(p*34.+9.1), gn(p*34.+17.7))*lod(34.,fw);
    vec3 t1 = normalize(cross(vec3(0.,1.,0.), p));
    vec3 t2 = cross(p,t1);
    float e = max(.0011, fw*1.2);
    float h0 = height(pw,rug,fw);
    float h1 = height(pw+t1*e,rug,fw);
    float h2 = height(pw+t2*e,rug,fw);
    vec3 nb = normalize(p - uDetail*.021*((h1-h0)/e*t1 + (h2-h0)/e*t2));
    // climate
    float al2 = alat + low*7. + gn(p*11.+50.)*4.;
    float belt = smoothstep(8.,20.,al2)*(1.-smoothstep(30.,42.,al2));
    float fine = gn(p*90.)*lod(90.,fw);
    float mid = gn(p*38.+5.)*lod(38.,fw);
    float arid = belt*.42 + desertB(p) - greenB(p)*1.15 + low*.26 + mid*.10 + gn(p*19.+23.)*.12;
    arid = smoothstep(.02,.86,arid);
    vec3 veg = mix(vec3(.243,.290,.165), vec3(.376,.408,.224), clamp(.5+low*.8+mid*.35,0.,1.));
    vec3 steppe = vec3(.482,.455,.290);
    vec3 sand = mix(vec3(.624,.541,.369), vec3(.757,.678,.490), clamp(.5+low*.7+mid*.5+fine*.25,0.,1.));
    vec3 red = vec3(.655,.455,.302);
    col = mix(veg, steppe, smoothstep(0.,.55,arid));
    col = mix(col, sand, smoothstep(.4,1.,arid));
    col = mix(col, red, arid*smoothstep(.1,.55,gn(p*7.+31.))*.5);
    // rock on high ground, pale crests
    vec3 rock = mix(vec3(.39,.35,.27), vec3(.56,.49,.37), arid);
    float hi = smoothstep(.25,.85,h0);
    col = mix(col, rock, hi*smoothstep(.25,.9,rug)*.75);
    col = mix(col, vec3(.74,.72,.64), smoothstep(.7,1.1,h0)*smoothstep(.85,1.25,rug)*(1.-arid*.7)*.5);
    // cold latitudes
    float cold = smoothstep(56.,68.,alat + low*6.);
    col = mix(col, vec3(.40,.43,.35), cold*.8);
    col = mix(col, vec3(.70,.72,.66), smoothstep(69.,77.,alat + low*5.));
    col *= 1. + fine*.07;
    // light: soft globe falloff + hill shading
    float hill = dot(nb,uL) - sunW;
    float sh = .60 + .40*smoothstep(-.35,.75,sunW);
    col *= sh*(1. + clamp(hill*2.1,-.52,.75));
    col += vec3(.10,.08,.04)*max(hill,0.)*1.0;
    // inland coast edge darkening for a printed-map look
    col *= mix(.8, 1., smoothstep(.5,.92,m.g));
  }
  vec3 sea;
  {
    float c = m.g*(1.-smoothstep(56.,70.,alat));
    float sn = gn(p*9.+40.)*.5 + gn(p*23.)*.25*lod(23.,fw);
    sea = vec3(.090,.149,.165) * (1. + sn*.10);
    sea = mix(sea, vec3(.118,.220,.239), smoothstep(.02,.5,c));
    sea += vec3(.02,.045,.05)*step(.06,c)*floor(c*5.)*.14;
    sea = mix(sea, vec3(.42,.49,.48), smoothstep(74.,82.,alat + sn*10.)*.8);
    sea *= .78 + .30*smoothstep(-.4,.8,sunW);
    float spec = pow(max(dot(reflect(-uL,p),V),0.), 18.);
    sea += vec3(.16,.22,.22)*spec*.22;
  }
  col = mix(sea, col, land);
  // atmosphere on the limb
  float fr = pow(1.-ndv, 3.2);
  col = mix(col, vec3(.60,.72,.64), fr*(.26+.34*smoothstep(-.3,.6,sunW)));
  col *= 1. - .35*pow(1.-ndv, 7.);
  gl_FragColor = vec4(col,1.);
}`;

const ATMO_VS = `
varying vec3 vW;
void main(){ vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const ATMO_FS = `
precision highp float;
uniform vec3 uCam; uniform vec3 uL; varying vec3 vW;
void main(){
  vec3 rd = normalize(vW-uCam);
  float tca = -dot(uCam,rd);
  vec3 cp = uCam + rd*tca;
  float d = length(cp);
  float a = 1.-smoothstep(1.,1.075,d);
  a = a*a*a*step(1.,d) ;
  float lit = .30 + .70*smoothstep(-.5,.7,dot(normalize(cp),uL));
  gl_FragColor = vec4(vec3(.56,.70,.62), a*.62*lit);
}`;

const LINE_VS = `
uniform vec3 uCam; varying float vF;
void main(){ vec3 n = normalize(position); vF = dot(n, normalize(uCam-position)); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const LINE_FS = `
precision highp float;
uniform vec3 uColor; uniform float uAlpha; varying float vF;
void main(){ gl_FragColor = vec4(uColor, uAlpha*smoothstep(.02,.32,vF)); }`;

const STAR_VS = `
attribute float aS; uniform float uPx; varying float vA;
void main(){ vA = aS; gl_PointSize = (1.1 + aS*1.5)*uPx; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const STAR_FS = `
precision highp float; varying float vA;
void main(){ float r = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(.86,.83,.72, (1.-smoothstep(.35,1.,r))*(.16+.5*vA)); }`;

const MARK_VS = `
attribute vec3 aColor; attribute vec3 aInfo; // state, phase, selected
uniform vec3 uCam; uniform float uPx; uniform float uSize;
varying vec3 vC; varying vec3 vI; varying float vVis;
void main(){
  vC = aColor; vI = aInfo;
  vVis = smoothstep(.02,.14,(dot(position,uCam)-1.)/max(length(uCam)-1.,.01));
  gl_PointSize = uSize*uPx*(1.+.25*aInfo.z);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const MARK_FS = `
precision highp float;
uniform float uT; varying vec3 vC; varying vec3 vI; varying float vVis;
float band(float r,float c,float w){ return 1.-smoothstep(w*.5,w*.5+.045,abs(r-c)); }
void main(){
  float r = length(gl_PointCoord-.5)*2.;
  float a = 0.;
  vec3 c = vC;
  if(vI.x < .5){ // locked: hollow
    a = band(r,.25,.07) + (1.-smoothstep(.07,.12,r));
  } else if(vI.x < 1.5){ // open: pulsing
    float core = 1.-smoothstep(.15,.2,r);
    float pr = fract(uT*.5+vI.y);
    float pr2 = fract(uT*.5+vI.y+.5);
    a = core + band(r,.3,.05)*.9 + band(r,.3+pr*.62,.05)*(1.-pr)*.8 + band(r,.3+pr2*.62,.05)*(1.-pr2)*.8;
    a += (1.-smoothstep(.0,.55,r))*.22;
    c = mix(c, vec3(1.,.93,.82), core*.55);
  } else if(vI.x < 2.5){ // done
    a = (1.-smoothstep(.15,.2,r)) + band(r,.3,.05)*.9;
  } else { // home
    a = (1.-smoothstep(.07,.11,r)) + band(r,.19,.035)*.7;
  }
  a += vI.z*band(r,.44,.05)*(.6+.4*sin(uT*5.));
  // dark halo for legibility on sand
  float halo = (1.-smoothstep(.22,.52,r))*.5*step(vI.x,2.5);
  vec3 outc = mix(vec3(.07,.08,.06), c, clamp(a,0.,1.));
  gl_FragColor = vec4(outc, clamp(max(a,halo),0.,1.)*vVis);
}`;

const ARC_VS = `
uniform float uR; varying float vU;
void main(){ vU = uv.x; vec3 p = position + normal*(uR-0.001); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const ARC_FS = `
precision highp float;
uniform float uT; uniform float uPhase; uniform float uSpeed; uniform vec3 uColor; varying float vU;
void main(){
  float d = fract(uT*uSpeed + uPhase - vU);
  float trail = exp(-d*4.5);
  float head = exp(-d*60.);
  float ends = smoothstep(0.,.05,vU)*smoothstep(1.,.97,vU);
  vec3 c = mix(uColor, vec3(1.,.9,.74), head*.8);
  gl_FragColor = vec4(c, (.46+.54*trail)*ends);
}`;

/* --------------------------------------------------------------- utils */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap180 = (d) => ((d + 540) % 360 + 360) % 360 - 180;
function rectsOverlap(a, b, pad) {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
}
function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
function segSeg(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
}
function segRect(ax, ay, bx, by, r, pad) {
  const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad;
  if ((ax > x0 && ax < x1 && ay > y0 && ay < y1) || (bx > x0 && bx < x1 && by > y0 && by < y1)) return true;
  return segSeg(ax, ay, bx, by, x0, y0, x1, y0) || segSeg(ax, ay, bx, by, x1, y0, x1, y1) ||
    segSeg(ax, ay, bx, by, x1, y1, x0, y1) || segSeg(ax, ay, bx, by, x0, y1, x0, y0);
}
const LOCK_SVG = '<svg viewBox="0 0 13 14" aria-hidden="true"><path d="M3.2 6V4.3a3.3 3.3 0 0 1 6.6 0V6h.7c.6 0 1 .4 1 1v5.5c0 .6-.4 1-1 1h-8c-.6 0-1-.4-1-1V7c0-.6.4-1 1-1h.7zm1.5 0h3.6V4.3a1.8 1.8 0 0 0-3.6 0V6z"/></svg>';
const STATE_HE = { locked: 'נעול', open: 'פתוח', done: 'הושלם' };

// candidate slots for label placement
const ANGLES = 16, RADII = [24, 46, 74, 108, 148, 194, 248, 310];
const DIRS = [];
for (let i = 0; i < ANGLES; i++) { const a = (i / ANGLES) * Math.PI * 2; DIRS.push([Math.cos(a), Math.sin(a)]); }

/* ================================================================ main */
export function createGlobe(renderer, container, { onPick, onHover } = {}) {
  addStyle();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 120);
  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };
  const uCam = { value: new THREE.Vector3(0, 0, 5) }, uL = { value: new THREE.Vector3(-0.5, 0.6, 0.6).normalize() };
  const uT = { value: 0 }, uPx = { value: 1 };

  /* ---- globe */
  const caps = renderer.capabilities;
  const maskTex = keep(new THREE.CanvasTexture(buildMask(caps.maxTextureSize)));
  maskTex.colorSpace = THREE.NoColorSpace;
  maskTex.wrapS = THREE.RepeatWrapping;
  maskTex.minFilter = THREE.LinearMipmapLinearFilter;
  maskTex.anisotropy = Math.min(8, caps.getMaxAnisotropy ? caps.getMaxAnisotropy() : 1);
  const globeMat = keep(new THREE.ShaderMaterial({
    vertexShader: GLOBE_VS, fragmentShader: GLOBE_FS,
    uniforms: { uMask: { value: maskTex }, uL, uCam, uDetail: { value: 1 } },
  }));
  const globe = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 192, 96)), globeMat);
  scene.add(globe);

  const atmo = new THREE.Mesh(keep(new THREE.SphereGeometry(1.09, 96, 48)), keep(new THREE.ShaderMaterial({
    vertexShader: ATMO_VS, fragmentShader: ATMO_FS, uniforms: { uCam, uL },
    side: THREE.BackSide, transparent: true, depthWrite: false,
  })));
  scene.add(atmo);

  const lineMat = (color, alpha) => keep(new THREE.ShaderMaterial({
    vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, depthWrite: false,
    uniforms: { uCam, uColor: { value: new THREE.Vector3(...color) }, uAlpha: { value: alpha } },
  }));
  const g = geo();
  const grat = new THREE.LineSegments(keep(graticuleGeometry(1.0006)), lineMat([0.85, 0.86, 0.74], 0.055));
  const borders = new THREE.LineSegments(keep(lineGeometry(g.borders, 1.0012, 1.5)), lineMat([0.10, 0.10, 0.07], 0.62));
  const coast = new THREE.LineSegments(keep(lineGeometry(g.coast, 1.0014, 1.5)), lineMat([0.93, 0.89, 0.76], 0.62));
  grat.renderOrder = 1; borders.renderOrder = 2; coast.renderOrder = 3;
  scene.add(grat, borders, coast);

  if (g.il) {
    const ig = polygonGeometries(g.il, 1.0016, 1.002);
    const fill = new THREE.Mesh(keep(ig.fill), keep(new THREE.MeshBasicMaterial({
      color: 0xd4ecfa, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    })));
    const outline = new THREE.LineSegments(keep(ig.line), lineMat([0.93, 0.98, 1.0], 1));
    fill.renderOrder = 4; outline.renderOrder = 5;
    scene.add(fill, outline);
  }

  /* ---- stars */
  {
    const n = 420, pos = new Float32Array(n * 3), s = new Float32Array(n);
    let seed = 1337;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      pos[i * 3] = r * Math.cos(a) * 60; pos[i * 3 + 1] = z * 60; pos[i * 3 + 2] = r * Math.sin(a) * 60;
      s[i] = Math.pow(rnd(), 3);
    }
    const sg = keep(new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const stars = new THREE.Points(sg, keep(new THREE.ShaderMaterial({
      vertexShader: STAR_VS, fragmentShader: STAR_FS, uniforms: { uPx }, transparent: true, depthWrite: false, depthTest: false,
    })));
    stars.renderOrder = -1;
    stars.frustumCulled = false;
    scene.add(stars);
  }

  /* ---- markers + arcs (rebuilt in setMissions) */
  const markMat = keep(new THREE.ShaderMaterial({
    vertexShader: MARK_VS, fragmentShader: MARK_FS, uniforms: { uCam, uPx, uT, uSize: { value: 38 } },
    transparent: true, depthWrite: false, depthTest: false,
  }));
  let markPts = null;
  const arcGroup = new THREE.Group();
  scene.add(arcGroup);
  const arcMats = [];
  const uArcR = { value: 0.002 };

  /* ---- DOM */
  const root = document.createElement('div');
  root.className = 'gl-root';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'gl-leaders');
  const placeLayer = document.createElement('div');
  const labelLayer = document.createElement('div');
  root.append(placeLayer, svg, labelLayer);
  container.appendChild(root);

  const places = PLACES.map(([lat, lon, text, kind, pri]) => {
    const el = document.createElement('div');
    el.className = 'gl-c' + (kind === 1 ? ' gl-sea' : kind === 2 ? ' gl-il' : '');
    el.textContent = text;
    el.setAttribute('aria-hidden', 'true');
    placeLayer.appendChild(el);
    return { el, v: ll(lat, lon), pri, kind, w: 0, h: 0, on: false, tx: NaN, ty: NaN };
  });
  places.sort((a, b) => a.pri - b.pri);

  /* ---- state */
  let W = container.clientWidth || 1280, H = container.clientHeight || 720;
  let active = true, disposed = false;
  let offsetX = PANEL_W, offCur = -1;
  let missions = [], order = []; // { m, v, el, line, ... }; order = label placement priority
  let selected = null, hot = null;
  let needMeasure = true, layoutDirty = true;
  const cam = { lat: 12, lon: -20, dist: 6.2 };
  let tween = null, vLon = 0, vLat = 0, introDone = false, labelsOn = false, time = 0;
  let overview = { lat: 25, lon: 43, dist: 2.1 };
  let hadMissions = false;

  const effOffset = () => (W < NARROW ? 0 : Math.min(offsetX, W * 0.5));

  function computeOverview() {
    if (!missions.length) return;
    let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
    for (const it of missions) { la0 = Math.min(la0, it.m.lat); la1 = Math.max(la1, it.m.lat); lo0 = Math.min(lo0, it.m.lon); lo1 = Math.max(lo1, it.m.lon); }
    // bounding-box centre, nudged towards the crowded part so its labels get room
    let mla = 0, mlo = 0;
    for (const it of missions) { mla += it.m.lat / missions.length; mlo += it.m.lon / missions.length; }
    const lat = (la0 + la1) / 2 * 0.72 + mla * 0.28, lon = (lo0 + lo1) / 2 * 0.72 + mlo * 0.28;
    const c = ll(lat, lon);
    let R = 0.05;
    for (const it of missions) R = Math.max(R, c.angleTo(it.v));
    const uw = W - effOffset();
    const frac = 0.70 * Math.min(uw, H) / H; // share of the half-height the cluster may use
    const dist = Math.cos(R) + Math.sin(R) / (Math.tan(FOV * DEG / 2) * frac);
    overview = { lat, lon, dist: clamp(dist, 1.5, 3.4) };
  }

  function flyTo(to, dur) {
    tween = { t: 0, dur, a: { lat: cam.lat, lon: cam.lon, dist: cam.dist }, b: { lat: to.lat, lon: cam.lon + wrap180(to.lon - cam.lon), dist: to.dist } };
    vLon = vLat = 0;
  }

  /* ---- missions */
  const stateColor = { locked: new THREE.Color(0xe4dfc8), open: new THREE.Color(ORANGE), done: new THREE.Color(0xb7cf8e) };

  function fillLabel(it) {
    const { m, el } = it;
    el.className = 'gl-m gl-' + m.state + (it.on ? ' gl-on' : '') + (selected === m.id ? ' gl-sel' : '');
    el.setAttribute('aria-label', `${m.n}. ${m.name} – ${m.place} (${STATE_HE[m.state] || ''}${m.state === 'done' ? `, ${m.stars | 0}/3` : ''})`);
    if (m.state === 'locked') el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    let extra = '';
    if (m.state === 'done') {
      const s = clamp(m.stars | 0, 0, 3);
      extra = `<span class="gl-s"><b>${'★'.repeat(s)}</b>${'★'.repeat(3 - s)}</span>`;
    } else if (m.state === 'locked') extra = `<span class="gl-s">${LOCK_SVG}</span>`;
    el.innerHTML = `<span class="gl-n"></span><span class="gl-t"><span class="gl-name"></span><span class="gl-place"></span></span>${extra}`;
    el.children[0].textContent = String(m.n).padStart(2, '0');
    el.children[1].children[0].textContent = m.name;
    el.children[1].children[1].textContent = m.place;
    it.line.setAttribute('class', 'gl-' + m.state);
  }

  function setMissions(list) {
    const old = new Map(missions.map((it) => [it.m.id, it]));
    const next = [];
    for (const m of [...(list || [])].sort((a, b) => a.n - b.n)) {
      let it = old.get(m.id);
      if (it) old.delete(m.id);
      else {
        const el = document.createElement('button');
        el.type = 'button';
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.style.display = 'none';
        svg.appendChild(line);
        it = { el, line, on: false, slot: -1, ox: 0, oy: 0, has: false, w: 150, h: 46, px: 0, py: 0, vis: false, rect: { x: 0, y: 0, w: 0, h: 0 }, tx: NaN, ty: NaN, lineOn: false };
        const self = it;
        el.addEventListener('click', () => { if (active && !dragMoved && onPick) onPick(self.m.id); });
        el.addEventListener('pointerenter', () => setHot(self.m.id));
        el.addEventListener('pointerleave', () => { if (hot === self.m.id) setHot(null); });
        el.addEventListener('focus', () => setHot(self.m.id));
        el.addEventListener('blur', () => { if (hot === self.m.id) setHot(null); });
      }
      it.m = { ...m };
      it.v = ll(m.lat, m.lon);
      fillLabel(it);
      next.push(it);
    }
    for (const it of old.values()) { it.el.remove(); it.line.remove(); }
    missions = next;
    for (const it of missions) labelLayer.appendChild(it.el); // DOM (tab) order by n
    // placement order: most hemmed-in point first (camera independent, so it never flickers)
    for (const it of missions) {
      it.crowd = 0;
      for (const o of missions) if (o !== it) { const a = it.v.angleTo(o.v) / DEG; it.crowd += 1 / (a * a + 0.25); }
    }
    order = [...missions].sort((a, b) => b.crowd - a.crowd || a.m.n - b.m.n);
    if (selected && !missions.some((it) => it.m.id === selected)) selected = null;
    buildMarkers();
    buildArcs();
    computeOverview();
    needMeasure = true; layoutDirty = true;
    if (!hadMissions && missions.length) {
      hadMissions = true;
      if (!introDone) startIntro();
    }
  }

  function buildMarkers() {
    if (markPts) { scene.remove(markPts); markPts.geometry.dispose(); markPts = null; }
    const n = missions.length + 1;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), info = new Float32Array(n * 3);
    missions.forEach((it, i) => {
      it.v.toArray(pos, i * 3);
      const c = stateColor[it.m.state] || stateColor.locked;
      col[i * 3] = Math.pow(c.r, 1 / 2.2); col[i * 3 + 1] = Math.pow(c.g, 1 / 2.2); col[i * 3 + 2] = Math.pow(c.b, 1 / 2.2);
      info[i * 3] = it.m.state === 'open' ? 1 : it.m.state === 'done' ? 2 : 0;
      info[i * 3 + 1] = (i * 0.37) % 1;
      info[i * 3 + 2] = selected === it.m.id ? 1 : 0;
    });
    const h = missions.length;
    ll(HOME.lat, HOME.lon).toArray(pos, h * 3);
    col[h * 3] = 0.93; col[h * 3 + 1] = 0.98; col[h * 3 + 2] = 1; info[h * 3] = 3;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    markPts = new THREE.Points(geom, markMat);
    markPts.frustumCulled = false;
    markPts.renderOrder = 10;
    scene.add(markPts);
  }

  function clearArcs() {
    for (const c of [...arcGroup.children]) { arcGroup.remove(c); c.geometry.dispose(); c.material.dispose(); }
    arcMats.length = 0;
  }
  function buildArcs() {
    clearArcs();
    const a = ll(HOME.lat, HOME.lon);
    let k = 0;
    for (const it of missions) {
      if (it.m.state !== 'open') continue;
      const ang = a.angleTo(it.v);
      if (ang < 0.4 * DEG) continue;
      const pts = [], N = 40, hgt = 0.006 + ang * 0.26;
      const axis = new THREE.Vector3().crossVectors(a, it.v).normalize();
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push(a.clone().applyAxisAngle(axis, ang * t).multiplyScalar(1.003 + hgt * Math.sin(Math.PI * t)));
      }
      const mat = new THREE.ShaderMaterial({
        vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false,
        uniforms: { uT, uR: uArcR, uPhase: { value: k * 0.31 }, uSpeed: { value: clamp(0.05 / ang, 0.16, 0.42) }, uColor: { value: new THREE.Vector3(1, 0.478, 0.184) } },
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.001, 5, false), mat);
      tube.renderOrder = 8;
      tube.frustumCulled = false;
      arcGroup.add(tube);
      arcMats.push(mat);
      k++;
    }
  }

  function setHot(id) {
    if (hot === id) return;
    hot = id;
    for (const it of missions) {
      it.el.classList.toggle('gl-hot', it.m.id === id);
      it.line.classList.toggle('gl-hot', it.m.id === id);
    }
    if (onHover) onHover(id);
  }

  function select(id) {
    const it = missions.find((x) => x.m.id === id);
    selected = it ? id : null;
    for (const x of missions) x.el.classList.toggle('gl-sel', x.m.id === selected);
    if (markPts) {
      const info = markPts.geometry.attributes.aInfo;
      missions.forEach((x, i) => info.setZ(i, x.m.id === selected ? 1 : 0));
      info.needsUpdate = true;
    }
    introDone = true;
    if (it) {
      // crowded neighbours pull the camera closer
      let near = 0;
      for (const x of missions) if (x !== it && x.v.angleTo(it.v) < 3 * DEG) near++;
      flyTo({ lat: clamp(it.m.lat - 0.6, -80, 80), lon: it.m.lon, dist: near ? 1.3 : 1.48 }, 1.5);
    } else flyTo(overview, 1.6);
    layoutDirty = true;
  }

  function startIntro() {
    cam.lat = overview.lat * 0.35 + 6; cam.lon = overview.lon - 78; cam.dist = 6.2;
    tween = { t: -0.35, dur: 3.6, intro: true, a: { ...cam }, b: { ...overview } };
  }

  /* ---- input */
  let pid = null, lastX = 0, lastY = 0, downX = 0, downY = 0, dragging = false, dragMoved = false, lastMoveT = 0;
  const pointers = new Map();
  let pinch = 0;
  const degPerPx = () => (2 * Math.tan(FOV * DEG / 2) * (cam.dist - 1) / H) / DEG * 1.05;

  function onDown(e) {
    if (!active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) { const p = [...pointers.values()]; pinch = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); }
    if (pid !== null) return;
    pid = e.pointerId; lastX = downX = e.clientX; lastY = downY = e.clientY;
    dragging = false; dragMoved = false;
  }
  function onMove(e) {
    if (!active) return;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2 && pinch > 0) {
      const p = [...pointers.values()], d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
      if (d > 0) { zoomBy(pinch / d); pinch = d; }
      dragMoved = true;
      return;
    }
    if (e.pointerId !== pid) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) return;
      dragging = true; dragMoved = true;
      root.classList.add('gl-drag');
      try { container.setPointerCapture(pid); } catch (_) { /* ignore */ }
      tween = null; introDone = true;
      lastX = e.clientX; lastY = e.clientY;
    }
    const k = degPerPx(), dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    const cl = Math.max(0.3, Math.cos(cam.lat * DEG));
    cam.lon -= dx * k / cl; cam.lat = clamp(cam.lat + dy * k, -78, 78);
    const now = performance.now(), dtm = Math.max(8, now - lastMoveT) / 1000;
    lastMoveT = now;
    vLon = vLon * 0.5 + (-dx * k / cl / dtm) * 0.5; vLat = vLat * 0.5 + (dy * k / dtm) * 0.5;
    layoutDirty = true;
  }
  function onUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (e.pointerId !== pid) return;
    pid = null;
    if (dragging) {
      dragging = false;
      root.classList.remove('gl-drag');
      try { container.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (performance.now() - lastMoveT > 90) vLon = vLat = 0;
      // the click that follows a drag must not pick
      setTimeout(() => { dragMoved = false; }, 0);
    }
  }
  function zoomBy(f) {
    tween = null; introDone = true;
    cam.dist = clamp(1 + (cam.dist - 1) * f, DIST_MIN, DIST_MAX);
    layoutDirty = true;
  }
  function onWheel(e) {
    if (!active) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    zoomBy(Math.exp(clamp(d, -240, 240) * 0.0016));
  }
  container.addEventListener('pointerdown', onDown);
  container.addEventListener('pointermove', onMove);
  container.addEventListener('pointerup', onUp);
  container.addEventListener('pointercancel', onUp);
  container.addEventListener('wheel', onWheel, { passive: false });
  const onFonts = () => { needMeasure = true; layoutDirty = true; };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!disposed) onFonts(); });

  /* ---- camera */
  const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), tmp = new THREE.Vector3();
  let lastOff = -1, lastW = 0, lastH = 0;
  function applyCamera() {
    ll(cam.lat, cam.lon, cam.dist, camera.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    if (offCur !== lastOff || W !== lastW || H !== lastH) {
      lastOff = offCur; lastW = W; lastH = H;
      camera.aspect = W / H;
      if (offCur > 0.5) camera.setViewOffset(W, H, offCur / 2, 0, W, H); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      root.style.setProperty('--gl-cx', ((W - offCur) / 2 / W * 100).toFixed(2) + '%');
    }
    camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    uCam.value.copy(camera.position);
    camera.matrixWorld.extractBasis(vx, vy, vz);
    uL.value.copy(vz).multiplyScalar(0.62).addScaledVector(vx, -0.56).addScaledVector(vy, 0.55).normalize();
    uArcR.value = 1.5 * 2 * Math.tan(FOV * DEG / 2) * Math.max(0.12, cam.dist - 1) / H;
  }

  /* ---- label layout */
  function measure() {
    if (!active) return;
    for (const it of missions) { const w = it.el.offsetWidth, h = it.el.offsetHeight; if (w) { it.w = w; it.h = h; } }
    for (const p of places) { const w = p.el.offsetWidth; if (w) { p.w = w; p.h = p.el.offsetHeight; } }
    needMeasure = false;
  }
  function project(v, out) {
    tmp.copy(v).project(camera);
    out.px = (tmp.x * 0.5 + 0.5) * W; out.py = (-tmp.y * 0.5 + 0.5) * H;
    return (v.dot(camera.position) - 1) / Math.max(cam.dist - 1, 0.01); // > 0 on the near side
  }
  const cand = { x: 0, y: 0, w: 0, h: 0 };
  function anchorOn(r, px, py, out) { out[0] = clamp(px, r.x, r.x + r.w); out[1] = clamp(py, r.y, r.y + r.h); return out; }
  const aTmp = [0, 0], bTmp = [0, 0];

  function layout(dt) {
    const bx0 = 14, by0 = 14, bx1 = W - offCur - 14, by1 = H - 14;
    const show = labelsOn;
    // 1. project
    for (const it of missions) {
      const f = project(it.v, it);
      it.vis = show && f > 0.07 && it.px > 6 && it.px < W - offCur - 6 && it.py > 6 && it.py < H - 6;
    }
    // 2. preferred direction: away from the other points
    for (const it of missions) {
      if (!it.vis) continue;
      let dx = 0, dy = 0;
      for (const o of missions) {
        if (o === it || !o.vis) continue;
        const ex = it.px - o.px, ey = it.py - o.py, d2 = ex * ex + ey * ey + 4;
        dx += ex / d2; dy += ey / d2;
      }
      // mild pull towards the centre of the free area keeps labels on screen
      const cx = (bx0 + bx1) / 2 - it.px, cy = (by0 + by1) / 2 - it.py, cl = Math.hypot(cx, cy) + 1;
      const dl = Math.hypot(dx, dy);
      if (dl > 1e-6) { dx /= dl; dy /= dl; } else { dx = -1; dy = 0; }
      const edge = clamp(cl / (Math.min(bx1 - bx0, by1 - by0) * 0.5) - 0.55, 0, 1) * 1.6;
      dx += cx / cl * edge; dy += cy / cl * edge;
      const l2 = Math.hypot(dx, dy) || 1;
      it.pdx = dx / l2; it.pdy = dy / l2;
    }
    // 3. greedy slot assignment in fixed order, with hysteresis
    const placed = [];
    for (const it of order) {
      if (!it.vis) { it.slot = -1; continue; }
      let best = -1, bestCost = Infinity, bx = 0, by = 0, bestHard = Infinity;
      const hw = it.w / 2, hh = it.h / 2;
      for (let ri = 0; ri < RADII.length; ri++) {
        for (let ai = 0; ai < ANGLES; ai++) {
          const d = DIRS[ai], gapv = RADII[ri];
          const ext = Math.min(hw / Math.max(Math.abs(d[0]), 1e-6), hh / Math.max(Math.abs(d[1]), 1e-6));
          const ccx = it.px + d[0] * (gapv + ext), ccy = it.py + d[1] * (gapv + ext);
          cand.x = ccx - hw; cand.y = ccy - hh; cand.w = it.w; cand.h = it.h;
          let hard = 0;
          if (cand.x < bx0) hard += (bx0 - cand.x) * it.h;
          if (cand.y < by0) hard += (by0 - cand.y) * it.w;
          if (cand.x + cand.w > bx1) hard += (cand.x + cand.w - bx1) * it.h;
          if (cand.y + cand.h > by1) hard += (cand.y + cand.h - by1) * it.w;
          for (const o of placed) if (rectsOverlap(cand, o.rect, 7)) hard += 400 + overlapArea(cand, o.rect);
          for (const o of missions) {
            if (o === it || !o.vis) continue;
            if (o.px > cand.x - 11 && o.px < cand.x + cand.w + 11 && o.py > cand.y - 11 && o.py < cand.y + cand.h + 11) hard += 300;
          }
          if (hard >= bestHard && bestHard > 0 && hard > 0) continue;
          const dot = d[0] * it.pdx + d[1] * it.pdy;
          let cost = gapv * 1.0 + Math.acos(clamp(dot, -1, 1)) / DEG * 0.75;
          // leaders
          anchorOn(cand, it.px, it.py, aTmp);
          for (const o of placed) {
            anchorOn(o.rect, o.px, o.py, bTmp);
            if (segSeg(it.px, it.py, aTmp[0], aTmp[1], o.px, o.py, bTmp[0], bTmp[1])) cost += 260;
            if (segRect(it.px, it.py, aTmp[0], aTmp[1], o.rect, 3)) cost += 900;
            if (segRect(o.px, o.py, bTmp[0], bTmp[1], cand, 3)) cost += 900;
          }
          const key = ri * ANGLES + ai;
          if (key === it.slot) cost -= 90;
          if (hard < bestHard - 1e-6 || (hard === 0 && bestHard === 0 && cost < bestCost) || (hard === bestHard && cost < bestCost)) {
            if (hard < bestHard) bestHard = hard;
            best = key; bestCost = cost; bx = ccx; by = ccy;
          }
        }
      }
      it.slot = best;
      it.tox = bx - it.px; it.toy = by - it.py; // target offset of label centre from point
      it.rect.x = bx - hw; it.rect.y = by - hh; it.rect.w = it.w; it.rect.h = it.h;
      placed.push(it);
    }
    // 4. smooth the offsets (labels track their point rigidly; only slot changes glide).
    //    A glide that would pass over another label is skipped: both snap to their slots.
    const k = 1 - Math.exp(-dt * 11);
    let moving = false;
    for (const it of missions) {
      if (it.vis !== it.on) { it.on = it.vis; it.el.classList.toggle('gl-on', it.on); if (!it.on) it.has = false; }
      if (!it.vis) continue;
      if (!it.has) { it.ox = it.tox; it.oy = it.toy; it.has = true; }
      else if (it.ox !== it.tox || it.oy !== it.toy) {
        it.ox += (it.tox - it.ox) * k; it.oy += (it.toy - it.oy) * k;
        if (Math.abs(it.tox - it.ox) + Math.abs(it.toy - it.oy) < 0.4) { it.ox = it.tox; it.oy = it.toy; }
      }
    }
    const setRect = (it) => { it.rect.x = Math.round(it.px + it.ox - it.w / 2); it.rect.y = Math.round(it.py + it.oy - it.h / 2); };
    for (const it of placed) setRect(it);
    for (let pass = 0; pass < 4; pass++) {
      let hit = false;
      for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j];
        if ((a.ox === a.tox && a.oy === a.toy && b.ox === b.tox && b.oy === b.toy) || !rectsOverlap(a.rect, b.rect, 2)) continue;
        a.ox = a.tox; a.oy = a.toy; b.ox = b.tox; b.oy = b.toy;
        setRect(a); setRect(b); hit = true;
      }
      if (!hit) break;
    }
    for (const it of missions) {
      if (!it.vis) { if (it.lineOn) { it.line.style.display = 'none'; it.lineOn = false; } continue; }
      if (it.ox !== it.tox || it.oy !== it.toy) moving = true;
      const x = it.rect.x, y = it.rect.y;
      if (x !== it.tx || y !== it.ty) { it.tx = x; it.ty = y; it.el.style.transform = `translate3d(${x}px,${y}px,0)`; }
      anchorOn(it.rect, it.px, it.py, aTmp);
      const len = Math.hypot(aTmp[0] - it.px, aTmp[1] - it.py);
      if (len > 12) {
        // start a little off the marker core
        const sx = it.px + (aTmp[0] - it.px) / len * 8, sy = it.py + (aTmp[1] - it.py) / len * 8;
        it.line.setAttribute('x1', sx.toFixed(1)); it.line.setAttribute('y1', sy.toFixed(1));
        it.line.setAttribute('x2', aTmp[0].toFixed(1)); it.line.setAttribute('y2', aTmp[1].toFixed(1));
        if (!it.lineOn) { it.line.style.display = ''; it.lineOn = true; }
      } else if (it.lineOn) { it.line.style.display = 'none'; it.lineOn = false; }
    }
    // 5. quiet map lettering, hidden wherever it would touch a mission label / leader / marker
    const zoomOk = cam.dist < 3.05;
    const shown = [];
    const pr = { px: 0, py: 0 };
    for (const p of places) {
      let ok = show && zoomOk && p.w > 0;
      if (ok && p.pri >= 3 && cam.dist > 2.1) ok = false;
      if (ok && p.pri >= 4 && cam.dist > 1.6) ok = false;
      let x = 0, y = 0;
      if (ok) {
        const f = project(p.v, pr);
        x = pr.px - p.w / 2; y = pr.py - p.h / 2;
        ok = f > 0.16 && x > 8 && x + p.w < W - offCur - 8 && y > 8 && y + p.h < H - 8;
      }
      if (ok) {
        const pad = p.on ? 5 : 12; // hysteresis
        cand.x = x; cand.y = y; cand.w = p.w; cand.h = p.h;
        for (const it of missions) {
          if (!it.vis) continue;
          if (rectsOverlap(cand, it.rect, pad)) { ok = false; break; }
          if (it.px > x - pad - 12 && it.px < x + p.w + pad + 12 && it.py > y - pad - 12 && it.py < y + p.h + pad + 12) { ok = false; break; }
          anchorOn(it.rect, it.px, it.py, aTmp);
          if (segRect(it.px, it.py, aTmp[0], aTmp[1], cand, pad - 2)) { ok = false; break; }
        }
        if (ok) for (const o of shown) if (rectsOverlap(cand, o, pad + 4)) { ok = false; break; }
      }
      if (ok) {
        shown.push({ x, y, w: p.w, h: p.h });
        const rx = Math.round(x), ry = Math.round(y);
        if (rx !== p.tx || ry !== p.ty) { p.tx = rx; p.ty = ry; p.el.style.transform = `translate3d(${rx}px,${ry}px,0)`; }
      }
      if (ok !== p.on) { p.on = ok; p.el.classList.toggle('gl-on', ok); }
    }
    return moving;
  }

  /* ---- frame */
  function update(dt) {
    if (disposed) return;
    dt = clamp(dt || 0, 0, 0.1);
    time += dt;
    uT.value = time;
    let moved = false;
    // panel offset eases in
    const eo = effOffset();
    if (offCur < 0) offCur = eo;
    if (Math.abs(offCur - eo) > 0.5) { offCur += (eo - offCur) * (1 - Math.exp(-dt * 8)); moved = true; } else if (offCur !== eo) { offCur = eo; moved = true; }
    if (tween) {
      tween.t += dt / tween.dur;
      const t = ease(clamp(tween.t, 0, 1)), a = tween.a, b = tween.b;
      cam.lat = a.lat + (b.lat - a.lat) * t;
      cam.lon = a.lon + (b.lon - a.lon) * t;
      // zoom in log space; the intro holds back the zoom a little so the Earth is seen turning first
      const tz = tween.intro ? Math.pow(t, 1.35) : t;
      cam.dist = 1 + Math.exp(Math.log(a.dist - 1) + (Math.log(b.dist - 1) - Math.log(a.dist - 1)) * tz);
      if (tween.intro && !labelsOn && tween.t > 0.8) { labelsOn = true; }
      if (tween.t >= 1) { if (tween.intro) introDone = true; tween = null; }
      moved = true;
    } else if (!dragging && (Math.abs(vLon) > 0.02 || Math.abs(vLat) > 0.02)) {
      cam.lon += vLon * dt; cam.lat = clamp(cam.lat + vLat * dt, -78, 78);
      const d = Math.exp(-dt * 3.6);
      vLon *= d; vLat *= d;
      moved = true;
    }
    if (introDone && !labelsOn) { labelsOn = true; moved = true; }
    cam.lon = wrap180(cam.lon);
    uPx.value = renderer.getPixelRatio();
    applyCamera();
    if (!active) return;
    if (needMeasure) { measure(); moved = true; }
    if (moved || layoutDirty) layoutDirty = layout(dt);
  }

  const savedClear = new THREE.Color();
  function render() {
    if (disposed) return;
    const a = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.getClearColor(savedClear);
    renderer.setClearColor(BG, 1);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.autoClear = auto;
    renderer.setClearColor(savedClear, a);
  }

  function resize(w, h) {
    W = Math.max(1, w | 0); H = Math.max(1, h | 0);
    const prev = overview;
    computeOverview();
    if (tween && tween.intro) tween.b = { ...overview, lon: tween.a.lon + wrap180(overview.lon - tween.a.lon) };
    else if (!selected && introDone && !tween && Math.abs(cam.dist - prev.dist) < 0.02 && Math.abs(cam.lat - prev.lat) < 0.5 && Math.abs(wrap180(cam.lon - prev.lon)) < 0.5) {
      cam.dist = overview.dist; cam.lat = overview.lat; cam.lon = overview.lon; // still on the default framing: keep it fitted
    }
    needMeasure = true; layoutDirty = true;
  }

  function setActive(on) {
    active = !!on;
    root.classList.toggle('gl-off', !active);
    if (!active) {
      if (dragging) { dragging = false; root.classList.remove('gl-drag'); }
      pid = null; pointers.clear(); pinch = 0; vLon = vLat = 0;
      if (hot !== null) setHot(null);
    } else { needMeasure = true; layoutDirty = true; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    container.removeEventListener('pointerdown', onDown);
    container.removeEventListener('pointermove', onMove);
    container.removeEventListener('pointerup', onUp);
    container.removeEventListener('pointercancel', onUp);
    container.removeEventListener('wheel', onWheel);
    clearArcs();
    if (markPts) { scene.remove(markPts); markPts.geometry.dispose(); markPts = null; }
    for (const d of disposables) d.dispose();
    scene.clear();
    root.remove();
    missions = []; order = [];
    dropStyle();
  }

  applyCamera();
  return {
    setMissions, select, update, render, resize, setActive, dispose,
    /** width in CSS px of the UI panel covering the right side; the globe is centred in what is left (ignored below 900px) */
    get offsetX() { return offsetX; },
    set offsetX(v) { offsetX = Math.max(0, +v || 0); computeOverview(); layoutDirty = true; },
    /** camera, for the caller's own overlays */
    camera,
  };
}
