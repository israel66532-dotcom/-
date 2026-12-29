// Seven Fronts — houses for the background of the towns (world.js createTownBuildings asks buildProp for these names): one library house
// each at its light level, stretched to the size the map reserves for it.
import { PROPS } from './models-bext.js';

const put = (id, sx, sy, sz, w, h, d, tint) => g => g.part(id, [0, 0, 0], null, [w / sx, h / sy, d / sz], { lod: 1, tint });
Object.assign(PROPS, {
  bg_house_a: put('h_ar4', 4.76, 3.05, 4.34, 5.8, 3.4, 5.6), bg_house_b: put('h_ar1', 4.8, 3.95, 4.7, 6.4, 3.9, 5.7), bg_house_c: put('c_stone', 5.2, 4.5, 5.6, 5.8, 5.4, 6.6), bg_house_d: put('h_mac', 5.9, 5.3, 5.9, 6.7, 5.8, 6.7),
  bg_apt_a: put('c_gr', 7.3, 5.6, 5.2, 7.8, 8.0, 6.6), bg_apt_b: put('c_bal2', 7.6, 10.6, 5.6, 9.6, 10.8, 6.7), bg_apt_c: put('c_bal', 6.6, 8.6, 4.8, 6.8, 11.2, 6.4),
  bg_shop_a: put('c_work', 7, 3.4, 5.4, 7.8, 4.0, 5.8), bg_shop_b: put('c_blk', 7.6, 7.9, 4.9, 9.4, 7.4, 6.6), bg_shed_a: put('shed', 7.6, 3.1, 5.6, 7.6, 3.3, 5.8, [0.82, 0.8, 0.74]),
});
