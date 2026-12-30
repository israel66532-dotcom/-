// Seven Fronts — houses for the background of the towns (world.js createTownBuildings asks buildProp for these names): one library house
// each at its light level, stretched to the size the map reserves for it.
import { PROPS } from './models-bext.js';

// far (buildProp(name, { far: true })): the lightest body, without what stands on the roof
const put = (id, sx, sy, sz, w, h, d, tint) => (g, o) => g.part(o && o.far ? FAR[id] || id : id, [0, 0, 0], null, [w / sx, h / sy, d / sz], { lod: 1, tint });
const FAR = { c_work: 'c_work_f', c_bal: 'c_bal_f', c_blk: 'c_blk_f' };
// a pavilion glazed on both long sides: two shop fronts back to back
const pair = (id, sx, sy, sz, w, h, d) => g => { for (const k of [1, -1]) g.part(id, [0, 0, k * d / 4], [0, k > 0 ? 0 : Math.PI, 0], [w / sx, h / sy, d / 2 / sz], { lod: 1 }); };
const roof = (body, y, ...items) => (g, o) => { body(g, o); if (!(o && o.far)) for (const [id, x, z, a, s] of items) g.part(id, [x, y, z], [0, a, 0], s, { lod: 1 }); };
// the civil airport (src/life-air.js): an airliner of an invented company, white with a turquoise tail, and the pieces of the hall and the tower
PROPS.air_plane = g => { g.part('e_plane', [0, 0, 0]); };
PROPS.air_hall = g => { g.part('e_terminal', [0, 0, 0], [0, Math.PI / 2, 0], [.6, .72, 1.4]); }; PROPS.air_tower = g => { g.part('e_ctower', [0, 0, 0]); };
Object.assign(PROPS, {
  bg_house_a: roof(put('h_ar4', 4.76, 3.05, 4.34, 5.8, 3.4, 5.6), 2.85, ['wt_b', 1.5, -1.4, 0.3, 1.25], ['wt_b', 0.2, -1.6, 1.9, 1.1], ['dish_r', -1.7, 0.6, -0.5, 1.2]), bg_house_b: roof(put('h_ar1', 4.8, 3.95, 4.7, 6.4, 3.9, 5.7), 3.6, ['wt_b', -1.7, -1.3, 0.6, 1.25], ['heater', 1.2, 0.2, 0, 1.35], ['dish_r', 1.9, -1.8, 0.5, 1.1]), bg_house_c: put('h_des', 5.7, 4.05, 4.3, 5.8, 5.2, 6.4), bg_house_d: put('h_des', 5.7, 4.05, 4.3, 6.8, 5.6, 6.6, [1, 0.96, 0.9]),
  bg_apt_a: put('c_blk_f', 7.6, 7.9, 4.9, 7.8, 8.0, 6.4), bg_apt_b: put('c_bal', 6.6, 8.6, 4.8, 9.4, 10.6, 6.5), bg_apt_c: put('c_blk', 7.6, 7.9, 4.9, 6.8, 11.2, 6.4),
  bg_shop_a: put('c_work', 7, 3.4, 5.4, 7.8, 4.0, 5.8), bg_shop_b: put('c_clin_f', 9.2, 4.7, 6, 9.6, 6.0, 6.6),
  // clean low fronts for the coast: a glazed shop / cafe row and a white house
  bg_kiosk: roof(pair('s_front', 7.4, 3.9, 4.6, 7.8, 4.4, 5.8), 4.0, ['ac', 1.8, -1.4, 0, 1.3]), bg_cafe: roof(pair('s_front2', 7.6, 3.7, 4.9, 7.8, 4.2, 5.8), 3.8, ['ac', -2, -1.4, 0, 1.3]), bg_villa: put('h_lui_f', 5.8, 4.3, 5.7, 6.4, 4.4, 5.8), bg_shed_a: put('shed', 7.6, 3.1, 5.6, 7.6, 3.3, 5.8, [0.82, 0.8, 0.74]),
});
