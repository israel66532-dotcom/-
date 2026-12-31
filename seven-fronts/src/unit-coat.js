// The body colour of every army: what tells two sides apart before the coloured band is seen. Ours is a light olive sand, the enemies' are cooler, greyer
// and clearly darker (a deck about 40 % less bright in the picture: the light of the tops and the tone curve eat half of the step, hence the low numbers), each in the tone of its real vehicles and chosen so that the band of its side stands out: yellow needs a cool body, green one without
// green in it. The camouflage of the model stays: its whole paint is moved, light and dark patches alike.
import * as THREE from 'three';
/** side: [body colour, how far the paint goes there (0 own colour .. 1), how light] and the same for soldiers */
export const COAT = {
  il: { veh: [0x8a8a74, .8, 1.04], inf: [0x8f9a68, .6, 1.2] }, us: { veh: [0xac9877, .4, 1.06], inf: [0xa89a70, .6, 1.15] },
  gaza: { veh: [0x706f6b, .85, .33], inf: [0x706b64, .65, .68] }, leb: { veh: [0x676d68, .85, .33], inf: [0x686c66, .65, .68] },
  syr: { veh: [0x6f7466, .85, .33], inf: [0x6e6c62, .65, .68] }, cells: { veh: [0x6b706a, .85, .33], inf: [0x666a66, .65, .68] },
  irq: { veh: [0x7b766a, .85, .33], inf: [0x6e6a62, .65, .68] }, yem: { veh: [0x7b726a, .85, .33], inf: [0x726a62, .65, .68] }, irn: { veh: [0x78766a, .85, .33], inf: [0x6e6c60, .65, .68] },
};
// what keeps more of its own paint: civil cars and engines that are known by it, the older tank (darker than the T-72 beside it)
const OWN = { d9: [0, 1.1], carbomb: [.35, 1.05], technical: [.6, .98], bmp: [1, .9], moto: [.5, 1], quad: [.3, 1], t62: [1, .88], rpg: [.45, 1.05] };
const W = [.2126, .7152, .0722], lum = c => c.r * W[0] + c.g * W[1] + c.b * W[2], A = new THREE.Color(), T = new THREE.Color();
/** multiplier (linear) that gives a downloaded model (its header: avg = mean paint, kind) the coat of a side */
export function coatOf(key, header, pal) {
  const s = COAT[pal]; if (!s || !header?.avg) return new THREE.Color(1, 1, 1);
  const craft = header.kind !== 'veh' && header.kind !== 'inf'; if (craft && (!header.home || header.home === pal)) return new THREE.Color(1, 1, 1);      // aircraft and ships of their own side keep their grey
  const [hex, k0, v0] = header.kind === 'inf' ? s.inf : s.veh, o = OWN[key], k = o ? Math.min(1, k0 * o[0]) : k0, v = v0 * (o ? o[1] : 1);
  A.setRGB(header.avg[0] / 255, header.avg[1] / 255, header.avg[2] / 255, THREE.SRGBColorSpace); T.setHex(hex); const a = lum(A), t = lum(T);
  const f = (x, y) => Math.min(1.8, Math.max(.2, v * (1 + ((x / t) / Math.max(y / a, .05) - 1) * k)));
  return new THREE.Color(f(T.r, A.r), f(T.g, A.g), f(T.b, A.b));
}
