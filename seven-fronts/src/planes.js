// What stands where on each aircraft, in its own units (nose +z, left wing +x): nozzles, half span, tips, tail light, refuelling port.
// lean: how far it banks in a full turn (1 = about sixty degrees); long wings and heavy loads turn shallow. flame: length of the burner.
export const PLANE = {
  f15: { jets: [[.52, .52, -4.75], [-.52, .52, -4.75]], tip: 2.85, tz: -2.4, ty: .62, tail: [0, 1.7, -4.4], port: [.3, .92, .35], nose: [0, .1, 3.2], lean: 1, flame: 3.2, foot: .95 },
  f35: { jets: [[0, .62, -4.0]], tip: 2.85, tz: -1.6, ty: .75, tail: [0, 1.7, -3.7], port: [0, 1.2, .35], nose: [0, .2, 2.7], lean: 1, flame: 3.4, foot: .9 },
  b2: { jets: [], tip: 8.4, tz: -1.7, ty: .35, tail: [0, .5, -2.2], port: [0, .82, .4], nose: [0, .1, 2.6], lean: .5 },
  c130: { jets: [], lean: .42 }, hermes: { jets: [], lean: .4 },
};
export const leanOf = m => PLANE[m]?.lean ?? 1;
