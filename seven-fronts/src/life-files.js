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
export const CAR_SCALE = 0.75, LORRY_SCALE = 0.8;
/** car paints (sRGB) with their share, as seen on the roads here: mostly white and silver */
export const CAR_PAINTS = [[0xf2f2ee, 32], [0xb9bcbe, 20], [0x74787c, 12], [0x34363a, 12], [0x2f4a78, 6], [0x8e2420, 5], [0xb3a78c, 4], [0x6f96b8, 3], [0x5b3a2c, 2], [0xd9a21a, 1]];
