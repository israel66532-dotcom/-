// How far everybody sees. One table and one curve for both sides: km is the distance at which the eyes and sensors of the unit find a
// vehicle in open country by day (sources: notes of the project), and the game shortens all of them in the same way, far ones most:
//   sight = 64.5 * km ^ 0.2     (1 km: 64, 1.5 km: 70, 6 km: 92, 10 km: 102, 20 km: 117)
// So the order and the relation are the real ones: a rifleman, a machine gun crew, a crew with optics, a tank with a thermal panoramic
// sight, a scout with a mast, a drone. Guns and rocket launchers have no eyes of their own for their range: somebody has to see for them.
export const EYES = {
  // ours, on foot: eyes and rifle sights; crews with optics; the scouts' spotting scope and thermal camera
  medic: 1.2, rifle: 1.5, engineer: 1.5, matador: 1.5, negev: 2, spike: 4, commando: 5,
  // vehicles: a closed cab or periscopes; gun crews; day and thermal sights; the scout's long range camera on a mast
  truck: 1.2, d9: 1.5, roem: .5, lahak: .5, puma: 3, namer: 4, merkava: 6, abrams: 6, ew: 6, jeep: 10,
  // in the air: height helps, a wide camera on a small drone does not
  quad: 3, harop: 5, apache: 8, hermes: 20, f15: 15, f35: 20,
  // ships: what their cameras find ashore. Their radar reaches the horizon, but it sees ships and aircraft, not a launcher among trees
  patrol: 3, saar: 8,
  // army buildings with a mast, cameras or a control tower. The others keep their table value
  hq: 5, airbase: 3, tower: 4,
  // the other side: older sights, few thermal ones
  militant: 1.2, rpg: 1.2, bomber: 1, pkm: 1.5, esniper: 2, kornet: 5, mortar: .5, fpvteam: 5, moto: 1, technical: 1.5, carbomb: 1, bmp: 2.5, t62: 2, t72: 3, shilka: 4, grad: .5, boat: 2.5, dboat: 1.5, mship: 8, etower: 2, esam: 5, ehq: 4,
};
const S = Object.fromEntries(Object.entries(EYES).map(([k, km]) => [k, Math.round(64.5 * km ** .2)]));
/** what a unit or building uncovers around itself, in map units. Not in the table: army buildings twice their table value, civil ones and ships of trade as it stands */
export const sightOf = (k, d) => S[k] || (d.sight || 14) * (d.civ || d.econ || d.trade || d.neutral ? 1 : d.alt ? 1.5 : 2);
/** how far beyond its weapon a unit takes notice of the other side, waiting or on an attack move: a part of what it sees */
export const notice = (k, d, team, o) => { const s = sightOf(k, d); return o === 'idle' ? (team === 1 ? .21 : d.alt || d.stealth || d.w?.min ? 0 : .1) * s : o === 'amove' ? (team === 1 ? .13 : .075) * s : 0; };
