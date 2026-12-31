// Seven Fronts — models (v2): procedural units, buildings composed from library parts with a procedural fallback.
// Geometry only (runs in plain node).
// buildModel(key, pal) -> { nodes:[{name,pos,geo}], muzzle, height, walk? } ; +Z is front, +Y up.
// Geometry attributes: position, normal, color (linear), glow, surf (+ uv on composed buildings). See CONTRACT.md.
import { bake } from './models-core.js';
import { LEGACY_KEYS, LEGACY_DECOR, legacyBuild } from './models-legacy.js';
import { VEH } from './models-veh.js';
import { INF } from './models-inf.js';
import { BLD } from './models-bld.js';
import { AIR } from './models-air.js';
import { EVEH } from './models-eveh.js';
import { WVEH } from './models-wveh.js';
import { SEA } from './models-sea.js';
import { EBLD } from './models-ebld.js';
import { EBLD2 } from './models-ebld2.js';
import { buildExt, buildProp, buildCity, PROP_KEYS, bextReady, bextTextured } from './models-bext.js';
import './models-bext-il.js';
import './models-bext-il2.js';
import './models-bext-foe.js';
import './models-bext-heaps.js';
import './models-bext-town.js';
import { ruinOf, RUIN_KEYS } from './models-bext-ruin.js';
import { ECON } from './models-bext-econ.js';
import './models-bext-civ.js';

SEA.dboat = SEA.boat;                            // the boat without a crew: the plain hull
const V2 = Object.assign({}, VEH, INF, BLD, AIR, EVEH, WVEH, SEA, EBLD, EBLD2, ECON);
const V2_DECOR = {};

// city building kinds: without the library data an old house stands in
const CITY_STANDIN = { cstone: 'house1', capt0: 'house2', capt1: 'house2', capt2: 'house2', cshop: 'house2', cschool: 'house1', coffice: 'house2', cwork: 'house1', capt3: 'house2', ctower: 'house2', cmall: 'house3', ctowerr: 'house2', ctowerg: 'house2', ctowert: 'house2', ctowerb: 'house2', ctowerk: 'house2', ctowerh: 'house2' };
export const CITY_KEYS = ['house0', 'house1', 'house2', 'house3', ...Object.keys(CITY_STANDIN)];

export const MODEL_KEYS = LEGACY_KEYS;
export const DECOR = Object.assign({}, LEGACY_DECOR, V2_DECOR);
export const V2_KEYS = Object.keys(V2);          // which keys already use the second-pass models (tools only)

// triangle budgets per class (AO refinement stops there)
const C_INF = new Set(['rifle', 'spike', 'commando', 'militant', 'kornet', 'engineer', 'matador', 'rpg', 'bomber']);
const C_AIR = new Set(['f35', 'f15', 'apache', 'hermes', 'harop', 'shahed', 'c130', 'b2']);
const C_SMALL = new Set(['quad', 'fpv', 'tomahawk', 'missile', 'rocket', 'interceptor', 'ballistic', 'bomb', 'charge']);
const C_VEH = new Set(['truck', 'merkava', 'abrams', 't72', 'bmp', 'namer', 'd9', 'roem', 'lahak', 'ew', 'technical', 'moto', 'puma', 'jeep', 'carbomb', 'shilka', 't62', 'grad', 'saar', 'boat', 'dboat']);
const BIG = { hq: 45000, supply: 24000, power: 24000, barracks: 20000, factory: 24000, airbase: 34000, dronebase: 24000, tech: 26000, irondome: 20000, sling: 20000, arrow: 22000, ehq: 30000, ecamp: 24000, eworkshop: 24000, edrone: 22000, eballistic: 20000, ebunker: 30000 };       // the largest sites, one or two on a map
export const budgetOf = k => k.includes('@') ? budgetOf(k.split('@')[0]) : BIG[k] || (C_INF.has(k) ? 1500 : C_AIR.has(k) ? 6000 : C_SMALL.has(k) ? 500 : C_VEH.has(k) ? 7000 : 14000);

// units that only exist as downloaded models: what is drawn when the file is missing
const STANDIN = { uh60: 'apache', engineer: 'rifle', matador: 'spike', rpg: 'militant', bomber: 'militant', pkm: 'militant', esniper: 'militant', mortar: 'kornet', fpvteam: 'militant', moto: 'technical', negev: 'rifle', medic: 'rifle', puma: 'namer', jeep: 'technical', carbomb: 'technical', shilka: 'bmp', t62: 't72' };
const FALLBACK_PAL = { main: 0x8a8a68, dark: 0x4c4f3c, light: 0xb9b48f, accent: 0x3f78c9 };
// Buildings and props composed from library parts (models-bext*.js) take over when their data is bundled; without it
// (plain node, missing files) the procedural models below are used. Same return shape either way.
export { buildProp, buildCity, PROP_KEYS, bextReady, bextTextured, ruinOf, RUIN_KEYS };
export function buildModel(key, pal) {
  const x = buildExt(key, pal || FALLBACK_PAL, budgetOf(key) - 40);
  if (x) return x;
  if (key.includes('@')) key = key.split('@')[0];
  key = STANDIN[key] || key;
  const f = V2[key];
  if (!f) return legacyBuild(CITY_STANDIN[key] || key, pal);
  const m = f(pal || FALLBACK_PAL);
  const parts = m.nodes.map(([, pos, g, o]) => ({ g, pos, ...(o || {}) }));
  const geos = bake(parts, { key, maxTris: budgetOf(key) - 40, ...(m.bake || {}) });
  const out = { nodes: m.nodes.map(([name, pos], i) => ({ name, pos, geo: geos[i] })), muzzle: m.muzzle, height: m.height };
  if (m.walk) out.walk = m.walk.map((g, i) => bake([{ g, pos: [0, 0, 0] }], { key: key + '#' + i, maxTris: budgetOf(key) - 40, ...(m.bake || {}) })[0]);
  return out;
}
