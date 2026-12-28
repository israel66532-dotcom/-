// Wraps public/icon.png (256+ px PNG) in a .ico container for the installer.
import { readFileSync, writeFileSync } from 'node:fs';
const png = readFileSync('public/icon.png'), h = Buffer.alloc(22);
h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
writeFileSync('release/icon.ico', Buffer.concat([h, png]));
