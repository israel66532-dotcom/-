// Models of the civil traffic (CC BY, see public/CREDITS.txt [Civil life]): several vehicles per file, one node each, all standing on their own origin
// with the front to +Z. Light grey paint is meant to be tinted per instance. Imported once, shared by life.js and the parked cars of the scenery.
import { addExtFiles } from './models-ext.js';
import lcars from '../assets/life/lcars.bin';
import lfolk from '../assets/life/lfolk.bin';
import lmisc from '../assets/life/lmisc.bin';
import lwork from '../assets/life/lwork.bin';

export const LIFE_FILES = { lcars, lfolk, lmisc, lwork };
addExtFiles(LIFE_FILES);
/** common draw scale of cars, parked and moving, and of buses and lorries */
export const CAR_SCALE = 0.84, LORRY_SCALE = 0.86;
/** car paints (sRGB) with their share: white and silver as on the roads here, and enough clear colours to be seen at once */
export const CAR_PAINTS = [[0xf2f2ee, 44], [0xc4c9cc, 20], [0x7c8287, 12], [0x3b4045, 8], [0xa03a32, 7], [0x3f5f86, 6], [0xb9a98a, 3]];
