// High-rise parts: near body and far shell share one box
const BK = (id, credit, o) => Object.assign({ id, ds: false, src: `baked/${id}.glb`, credit, cls: 'big', res: 1024, tris1: 0 }, o);
const T = [
  ['t_round', '6b28adf2a3b94beba78465abe74c67d8', 1200, [9.4, 30, 7.4], 1],
  ['t_slab', 'd96380fb001345cca9a9be121f3e43d5', 1200, [6.6, 29.5, 9.4], 1],
  ['t_taper', 'ccbc9d3f2a89441a9722ba8fde74d771', 2600, [9.4, 28, 9.4]],
  ['t_curve', 'b3e16399830045a7b67ec8e02447fd27', 4200, [10.2, 25, 7.4]],
  ['t_glass', '333910f2d3fa44f0958a2b3b598a4bfa', 2400, [8.0, 26, 9.4], 0, [8.0, 21.93, 9.4]],
  ['t_hotel', 'a2fb8e4065ce470296d6d801daa37f18', 1200, [11.2, 19.5, 7.4], 1],
];
export const PARTS_TOWER = T.flatMap(([id, credit, tris, box, one, fbox]) => [BK(id, credit, { tris, metal: id === 't_slab' ? 0.62 : 0, xf: { box } }), ...(one ? [] : [BK(id + '_f', credit, { res: 512, tris: 1200, xf: { box: fbox || box } })])]);   // one: flat body, the same part near and far
