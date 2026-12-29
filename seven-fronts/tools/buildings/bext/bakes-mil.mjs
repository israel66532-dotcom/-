// Bake jobs of the military and enemy buildings (loaded by tools/bake.mjs next to bakes.mjs).
const R = u => `raw/${u}/model.glb`, X = { drop: true };
const PAT = R('c02eb6f436074d62a6d24ac8dc79f04b'), HWK = R('c9e32f76f45440ebbb57e1231d45aac1'), SEN = R('b76ef9d61c604521aba7387385761497'), POST = R('fea336419bc34d43be69f5e01384f988');
const CITY = R('5be5fac574704d65ac0707aa2f4874f7'), LAS = R('33bc7f989ef84f0da8c6295437dbea99'), CROW = R('7e3e7713876749ed97c24866776e1019'), AMMO = R('977c9860b6684739be3b1dbcbc5319f4'), GORGE = R('c323833ab1af4811bbfb3487f69ad7b6'), SCUD = R('c96467e15eb94e818cd9b35ac2a0de98'), TOWN = R('1d49ab0efbe24239bc0be055433e0c1e'), FUEL = R('11b27ac432ed4c00af4d8ceb65e221ab'), S75 = R('69a6b347d2ff4f4e921bf9a4ac6cad0e'), STAL = R('ba5ba5088d53438388851c7a7665ab01');
const SAND = { sat: 0.55, lift: 0.85, mix: [0x8d8463, 0.62] };       // woodland camouflage pulled to dusty olive sand
const FOE = { mats: { '*': { nored: 1, sat: 0.75, tint: [0.8, 0.76, 0.66] } } };   // darker, dustier walls than either the army or the towns
const WM = { streak: 0.16, damp: 0.15, grime: 0.3, macro: 0.08, dust: 0.3 };
export const BAKES_MIL = [
  { id: 'm_pack', src: PAT, only: '^/?.*(pack_|lid_c)', tris: 1300, res: 512, realHeight: 2.3, weather: WM, mats: { '*': SAND } },
  { id: 'm_truck', src: PAT, only: '/(body_(?!clutter)|jack_\\d|mast_s)', tris: 4200, res: 1024, realHeight: 3, weather: WM, mats: { PT_A: SAND, PT_C: SAND } },
  { id: 'm_rbase', src: HWK, only: '/(body_|turret_)', not: 'cradle_|msl_', tris: 1500, res: 512, realHeight: 2, weather: WM, mats: { '*': SAND } },
  { id: 'm_rdeck', src: HWK, only: '/body_', tris: 1000, res: 512, realHeight: 2, weather: WM, mats: { '*': SAND } },
  { id: 'm_sradar', src: SEN, only: '(body_pedestal|body_shelter|body_trailer|radar_)', tris: 1800, res: 512, realHeight: 3.8, weather: WM, mats: { '*': SAND } },
  { id: 'm_house', src: POST, only: 'b_house_10', tris: 1800, res: 1024, realHeight: 6, weather: null },
  { id: 'm_dome', src: POST, only: 'b_dome1_0', tris: 1600, res: 512, realHeight: 6, weather: null },
  { id: 'm_dome2', src: POST, only: 'b_dome2_2', tris: 1100, res: 512, realHeight: 6, weather: null },
  { id: 'm_garage', src: POST, only: 'b_garage_6', tris: 900, res: 512, realHeight: 4, weather: null },
  { id: 'm_gen', src: POST, only: 'b_gen_8', tris: 700, res: 256, realHeight: 3, weather: null },
  { id: 'r_house', src: POST, only: 'b_house_ruin', tris: 2400, res: 1024, realHeight: 6, weather: null },
  { id: 'r_garage', src: POST, only: 'b_garage_ruin', tris: 1500, res: 512, realHeight: 4, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'r_dome2', src: POST, only: 'b_dome2_ruin', tris: 1500, res: 512, realHeight: 5, weather: null, mats: { '*': { nored: 1 } } },
  // laser turret and the remote weapon station
  { id: 'm_laser', src: LAS, only: '(body|platform|glass|cable)', tris: 2600, res: 512, realHeight: 3, weather: WM, mats: { '*': { sat: 0.6, mix: [0x8d8463, 0.45] } } },
  { id: 'm_crows', src: CROW, tris: 2200, res: 512, realHeight: 1.2, weather: WM, mats: { '*': { sat: 0.6, mix: [0x5c5a48, 0.6] } } },
  // enemy sites
  { id: 'e_hq', src: TOWN, only: 'b_hq_16', keep: (x, y, z) => !(x > 79 && x < 81 && y > 9 && y < 10.75 && z > -153.2 && z < -152.9) && z < -147.4, tris: 2600, res: 1024, realHeight: 13, weather: null, ...FOE },
  { id: 'e_shop', src: AMMO, only: 'b_shop_22', tris: 2400, res: 1024, realHeight: 9, weather: null, ...FOE },
  { id: 'e_box', src: TOWN, only: 'b_box1_4', tris: 1536, res: 1024, realHeight: 7, weather: null, ...FOE },
  { id: 'e_shel', src: TOWN, only: 'b_shelter1_24', tris: 3000, res: 512, realHeight: 5, weather: null, ...FOE },
  { id: 'e_mag', src: AMMO, only: 'b_mag2_8', tris: 2400, res: 1024, realHeight: 13, weather: null, ...FOE },
  { id: 'e_adit', src: GORGE, only: 'b_adit1_0', tris: 734, res: 512, realHeight: 9, weather: null, ...FOE },
  { id: 'e_guard', src: AMMO, only: 'b_guard_2', tris: 1280, res: 512, realHeight: 7, weather: null, ...FOE },
  { id: 'e_kpp', src: AMMO, only: 'b_kpp_4', crop: [-3, -1, -400, 1.8, 20, 400], tris: 400, res: 256, realHeight: 4.5, weather: null, ...FOE },
  { id: 'e_stack', src: AMMO, only: 'b_stack1_24', tris: 1400, res: 512, realHeight: 2.2, weather: null },
  { id: 'e_barr', src: TOWN, only: 'b_barracks1_0', tris: 2600, res: 1024, realHeight: 12, weather: null, ...FOE },
  { id: 'e_bunk', src: CITY, only: 'b_bunker1_4', tris: 2400, res: 1024, realHeight: 10, weather: null, ...FOE },
  { id: 'e_kung', src: CITY, only: 'b_kung2_18', tris: 1500, res: 512, realHeight: 4.4, weather: null, ...FOE },
  { id: 'e_store', src: FUEL, only: 'b_drums_2', tris: 1800, res: 512, realHeight: 7, weather: null, ...FOE },
  { id: 'e_scud', src: SCUD, not: '(tbm|clamp|boom|cyl_|det_body_(tread|hubs|under))', tris: 4200, res: 1024, realHeight: 3.2, weather: WM },
  { id: 'e_boom', src: SCUD, only: '/(boom_|det_boom|clamp_)', tris: 1000, res: 512, realHeight: 2, weather: WM },
  { id: 'e_tbm', src: SCUD, only: '/(tbm_|det_tbm)', tris: 1100, res: 512, realHeight: 2, weather: WM },
  { id: 'e_s75', src: S75, tris: 3200, res: 1024, realHeight: 4, weather: WM },
  // the same kinds of building after a hit
  { id: 'r_hq', src: TOWN, only: 'b_hq_ruin', tris: 1450, res: 1024, realHeight: 11, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'r_barr', src: TOWN, only: 'b_barracks1_ruin', tris: 1870, res: 1024, realHeight: 11, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'r_box', src: TOWN, only: 'b_box1_ruin', tris: 1800, res: 1024, realHeight: 6, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'r_mag', src: AMMO, only: 'b_mag2_ruin', tris: 2200, res: 1024, realHeight: 6, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'rub_a', src: R('5986d1487d9443b883d67b121c2c903c'), only: 'LOD3/', tris: 1300, res: 1024, realHeight: 2, weather: null },
  { id: 'r_city', src: CITY, only: 'b_barracks_ruin', tris: 2200, res: 1024, realHeight: 6, weather: null, mats: { '*': { nored: 1 } } },
  { id: 'e_t63', src: R('c74cc81f8c684ed6b65d6e5eff766179'), not: '(BezierCurve_transformer|backstand|conect3|dirtcutch|tire)', tris: 2200, res: 512, realHeight: 1, weather: WM },
  { id: 'e_t63b', src: R('c74cc81f8c684ed6b65d6e5eff766179'), only: '(BezierCurve_transformer|backstand|conect3|dirtcutch|tire)', tris: 1400, res: 512, realHeight: 1, weather: WM },
  { id: 'e_uav', src: R('bc8754128c9d48c48baadeff1db8f0c7'), tris: 1100, res: 512, realHeight: 0.6, weather: WM, mats: { '*': { sat: 0.5, tint: [0.75, 0.74, 0.7] } } },
  { id: 'e_s75b', src: S75, only: '/body_', tris: 1000, res: 512, realHeight: 1, weather: WM },
  { id: 'e_s75t', src: S75, not: '/body_', tris: 3000, res: 1024, realHeight: 4, weather: WM, mats: { '*': { nored: 1, tint: [0.8, 0.79, 0.72] } } },
  { id: 'm_rhead', src: SEN, only: '/radar_', tris: 1100, res: 512, realHeight: 1.6, weather: WM, mats: { '*': SAND } },
  { id: 'm_uav', src: R('3ae0e923b50f4885a2317eba199043cd'), tris: 1100, res: 512, realHeight: 0.8, weather: WM, mats: { '*': { sat: 0.5, mix: [0x8f9086, 0.5] } } },
  { id: 'm_atc', src: R('84f215391662453680e646649d42b264'), only: '(Cylinder|Icosphere|Tower|TowerWindows|ObservationDeck|Platforms|Cube|Fins|Windows)', cut: [8, 46], tris: 2600, res: 1024, realHeight: 8, weather: WM },
  { id: 'm_tent', src: R('dd53c69aa57b4c048d32363149b9966c'), tris: 1100, res: 512, realHeight: 3, weather: WM, mats: { '*': { sat: 0.5, mix: [0x6b6a4e, 0.62] } } },
  { id: 'm_has', src: R('ccc398978c0f4bb3955ada9d9a1dcf3c'), not: '(Floor|si15tm)', tris: 2600, res: 1024, realHeight: 3, weather: { streak: 0.5, damp: 0.5, grime: 0.6, macro: 0.2, dust: 0.4 }, mats: { '*': { sat: 0.2, mix: [0x9a9482, 0.75] } } },
  { id: 'm_wt', src: R('33bbf3553e464270867f70bede244982'), tris: 2600, res: 1024, realHeight: 4.7, weather: WM, mats: { '*': { sat: 0.6, mix: [0x77735a, 0.35] } } },
];
