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
export const CAR_PAINTS = [[0xf6f6f2, 30], [0xc4c9cc, 12], [0x4b5157, 5], [0x1f5fc0, 12], [0xd0281f, 13], [0xf2b417, 7], [0x4fa6dc, 8], [0x1d8f7c, 5], [0xe87a22, 4]];
