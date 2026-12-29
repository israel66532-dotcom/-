// Part specifications of the military and enemy buildings (loaded by tools/build.mjs next to parts.mjs). Bodies are baked (bakes-mil.mjs).
const BK = (id, credit, o) => Object.assign({ id, ds: false, src: `baked/${id}.glb`, credit, cls: 'big', res: 512 }, o);
const CITY = '5be5fac574704d65ac0707aa2f4874f7', LAS = '33bc7f989ef84f0da8c6295437dbea99', CROW = '7e3e7713876749ed97c24866776e1019', AMMO = '977c9860b6684739be3b1dbcbc5319f4', GORGE = 'c323833ab1af4811bbfb3487f69ad7b6', SCUD = 'c96467e15eb94e818cd9b35ac2a0de98', TOWN = '1d49ab0efbe24239bc0be055433e0c1e', FUEL = '11b27ac432ed4c00af4d8ceb65e221ab', S75 = '69a6b347d2ff4f4e921bf9a4ac6cad0e', T63 = 'c74cc81f8c684ed6b65d6e5eff766179';
const PAT = 'c02eb6f436074d62a6d24ac8dc79f04b', HWK = 'c9e32f76f45440ebbb57e1231d45aac1', SEN = 'b76ef9d61c604521aba7387385761497', POST = 'fea336419bc34d43be69f5e01384f988';
export const PARTS_MIL = [
  BK('m_pack', PAT, { cls: 'small', tris: 940, tris1: 300, xf: { rotY: 180, box: [1.0, 1.0, 3.0] } }),        // four launch canisters in a frame, mouths to +z
  BK('m_truck', PAT, { res: 512, tris: 2700, tris1: 1300, xf: { rotY: 180, fit: { z: 7.0 } } }),                // launcher truck without its canisters, cab to +z
  BK('m_rbase', HWK, { cls: 'small', tris: 1500, tris1: 500, xf: { fit: { x: 2.9 } } }),                        // launcher trailer on outriggers with its turntable
  BK('m_rdeck', HWK, { cls: 'small', tris: 1000, tris1: 380, xf: { fit: { x: 2.9 } } }),                        // the same without the turntable
  BK('m_sradar', SEN, { cls: 'small', tris: 1700, tris1: 600, xf: { fit: { y: 2.7 } } }),                       // search radar on its trailer
  BK('m_house', POST, { res: 512, tris: 1750, tris1: 650, xf: { box: [8.2, 5.6, 4.7] } }),                      // flat-roofed operations block
  BK('m_dome', POST, { cls: 'small', tris: 1500, tris1: 500, xf: { fit: { y: 4.6 } } }),                         // radome on a concrete drum
  BK('m_dome2', POST, { cls: 'small', tris: 1090, tris1: 400, xf: { fit: { y: 5.4 } } }),                        // radome on a clad cabin
  BK('m_garage', POST, { res: 512, tris: 890, tris1: 350, xf: { fit: { y: 3.2 } } }),                            // two-door vehicle shed
  BK('m_gen', POST, { cls: 'small', res: 256, tris: 690, tris1: 260, xf: { fit: { y: 2.4 } } }),                 // generator house
  BK('r_garage', POST, { res: 512, tris: 1240, tris1: 500, xf: { fit: { x: 6 } } }),
  BK('m_laser', LAS, { cls: 'small', tris: 2500, tris1: 1300, xf: { fit: { z: 2.5 } } }),   // laser turret on its ring
  BK('m_crows', CROW, { cls: 'small', tris: 2170, tris1: 1100, xf: { rotY: 180, fit: { z: 2.6 } } }),   // remote weapon station
  BK('m_rhead', SEN, { cls: 'small', tris: 1090, tris1: 500, xf: { fit: { y: 1.4 } } }),   // radar antenna on its mount
  BK('m_uav', '3ae0e923b50f4885a2317eba199043cd', { cls: 'small', tris: 800, tris1: 500, xf: { fit: { x: 2.3 } } }),   // long-range drone
  BK('e_hq', TOWN, { tris: 2560, tris1: 1000, ds: true, xf: { box: [9.6, 4.8, 4.9] } }),   // three-storey staff building
  BK('e_shop', AMMO, { tris: 2270, tris1: 900, ds: true, xf: { box: [10.0, 3.6, 5.9] } }),   // vehicle workshop
  BK('e_shop_f', AMMO, { res: 512, tris: 1700, tris1: 0, ds: true, xf: { box: [10.0, 3.6, 5.9] } }),   // its own far shell
  BK('e_box', TOWN, { tris: 1420, tris1: 700, ds: true, xf: { box: [9.0, 2.6, 3.4] } }),   // row of garages
  BK('e_shel', TOWN, { cls: 'small', tris: 1800, tris1: 1100, ds: true, xf: { box: [7.4, 2.4, 2.9] } }),   // open vehicle shelter
  BK('e_adit', GORGE, { cls: 'small', tris: 686, tris1: 300, ds: true, xf: { box: [3.7, 2.1, 2.4] } }),   // tunnel portal with its apron
  BK('e_guard', AMMO, { cls: 'small', tris: 1240, tris1: 560, ds: true, xf: { box: [5.8, 2.8, 3.1] } }),   // guard house
  BK('e_kpp', AMMO, { cls: 'small', res: 256, tris: 386, tris1: 180, ds: true, xf: { fit: { y: 2.5 } } }),   // checkpoint booth
  BK('e_stack', AMMO, { cls: 'small', tris: 700, tris1: 500, ds: true, xf: { box: [4.4, 1.1, 3.4] } }),   // ammunition stacks under tarpaulins
  BK('e_barr', TOWN, { tris: 2570, tris1: 1000, ds: true, xf: { box: [9.4, 3.6, 2.9] } }),   // long barrack block
  BK('e_bunk', CITY, { tris: 1700, tris1: 900, ds: true, xf: { box: [12.8, 4.6, 11.6] } }),   // earth-covered command bunker
  BK('e_kung', CITY, { cls: 'small', tris: 950, tris1: 650, ds: true, xf: { box: [3.6, 1.9, 4.2] } }),   // signals truck under a net
  BK('e_store', FUEL, { cls: 'small', tris: 1000, tris1: 700, ds: true, xf: { box: [5.0, 1.9, 2.3] } }),   // open drum store
  BK('e_scud', SCUD, { tris: 2800, tris1: 1800, xf: { rotY: 180, fit: { z: 7.4 } } }),   // missile carrier, cab to +z
  BK('e_boom', SCUD, { cls: 'small', tris: 990, tris1: 500, xf: { rotY: 180, fit: { z: 6.17 } } }),   // missile on its erector, nose to +z
  BK('e_t63', T63, { cls: 'small', tris: 1500, tris1: 1000, xf: { fit: { z: 2.2 } } }),   // twelve launch tubes
  BK('e_t63b', T63, { cls: 'small', tris: 900, tris1: 600, xf: { fit: { x: 2.4 } } }),   // carriage of the same launcher
  BK('e_uav', 'bc8754128c9d48c48baadeff1db8f0c7', { cls: 'small', tris: 750, tris1: 500, xf: { fit: { x: 1.6 } } }),   // delta-wing drone, nose to +z
  BK('e_s75b', S75, { cls: 'small', res: 256, tris: 1000, tris1: 450, xf: { rotY: 180, fit: { x: 2.7 } } }),   // ground frame of the launcher
  BK('e_s75t', S75, { tris: 2400, tris1: 1400, xf: { rotY: 180, fit: { z: 4.4 } } }),   // turning launcher with its missile
  BK('rub_a', '5986d1487d9443b883d67b121c2c903c', { cls: 'small', res: 512, tris: 1200, tris1: 500, tris2: 130, ds: true, xf: { fit: { x: 3 } }, grade: { lum: 0.25, sat: 0.4, tint: [1.04, 0.98, 0.88] } }),   // scanned heap of broken concrete
  BK('r_box', TOWN, { tris: 1580, tris1: 700, tris2: 260, ds: true, xf: { fit: { x: 9 } } }),   // ruins
  BK('r_mag', AMMO, { tris: 1740, tris1: 800, tris2: 260, ds: true, xf: { fit: { x: 7 } } }),   // ruins
  BK('r_city', CITY, { tris: 1840, tris1: 800, tris2: 260, ds: true, xf: { fit: { x: 8 } } }),   // ruins
  BK('m_atc', '84f215391662453680e646649d42b264', { tris: 2000, tris1: 1200, xf: { fit: { y: 7.8 } } }),   // control tower
  BK('m_tent', 'dd53c69aa57b4c048d32363149b9966c', { cls: 'small', tris: 700, tris1: 500, ds: true, xf: { box: [4.4, 2.5, 3.6] } }),   // open cloth hangar
  BK('m_has', 'ccc398978c0f4bb3955ada9d9a1dcf3c', { tris: 1700, tris1: 1100, xf: { box: [5.5, 2.7, 4.8] } }),   // hardened aircraft shelter
  BK('m_wt', '33bbf3553e464270867f70bede244982', { cls: 'small', tris: 1700, tris1: 1200, ds: true, xf: { fit: { y: 5.5 } } }),   // steel watchtower with stairs
];
