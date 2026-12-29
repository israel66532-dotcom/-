// "Land of Israel in miniature": geography of the grand theatre. Map units 0..240, x east, z south.
// Until every module supports mission.size the large map is only on when globalThis.__isrBig is set (tests and previews).
export const BIG = !!globalThis.__isrBig, ISR_SIZE = BIG ? 720 : 240;
// Projected from real longitude/latitude, with the Negev shortened so that the whole country fits one battlefield.
const S = ISR_SIZE / 240;
const LAT = [[33.62, 0], [33.09, 46], [32.0, 120], [31.3, 168], [30.6, 200], [29.5, 234], [29.3, 240]];
export const geoX = lon => (lon - 34) * 109 * S;
export function geoZ(lat) { for (let i = 1; i < LAT.length; i++) if (lat >= LAT[i][0] || i === LAT.length - 1) { const [a, p] = LAT[i - 1], [b, q] = LAT[i]; return (p + (a - lat) / (a - b) * (q - p)) * S; } }
const P = a => a.map(([lon, lat]) => [+geoX(lon).toFixed(1), +geoZ(lat).toFixed(1)]);
const ISR240 = {
  coast: P([[35.33, 33.62], [35.2, 33.29], [35.1, 33.09], [35.08, 32.93], [35.04, 32.83], [34.96, 32.83], [34.94, 32.6], [34.87, 32.35], [34.77, 32.06], [34.64, 31.8], [34.54, 31.66], [34.34, 31.54], [34.1, 31.4], [33.8, 31.32]]),
  redSea: P([[34.9, 29.5], [34.97, 29.55], [35.0, 29.5]]),
  kinneret: P([[35.55, 32.88], [35.62, 32.88], [35.65, 32.8], [35.59, 32.71], [35.55, 32.76], [35.52, 32.82]]),
  deadSea: P([[35.53, 31.77], [35.58, 31.7], [35.57, 31.45], [35.52, 31.3], [35.44, 31.2], [35.4, 31.3], [35.43, 31.5], [35.47, 31.7]]),
  jordan: P([[35.62, 33.2], [35.62, 32.88], [35.59, 32.71], [35.56, 32.5], [35.55, 32.1], [35.54, 31.77]]),
  borders: {
    lebanon: P([[35.1, 33.09], [35.32, 33.07], [35.43, 33.07], [35.5, 33.12], [35.56, 33.28], [35.62, 33.28]]),
    syria: P([[35.62, 33.28], [35.82, 33.31], [35.86, 33.1], [35.87, 32.93], [35.76, 32.74], [35.65, 32.69]]),
    jordan: P([[35.65, 32.69], [35.56, 32.5], [35.55, 32.1], [35.54, 31.77], [35.47, 31.45], [35.4, 31.2], [35.4, 31.0], [35.17, 30.5], [35.1, 30.0], [34.97, 29.55]]),
    egypt: P([[34.9, 29.5], [34.6, 30.3], [34.27, 31.22], [34.22, 31.32]]),
    gaza: P([[34.49, 31.6], [34.56, 31.54], [34.37, 31.36], [34.27, 31.22]]),
  },
  hills: [['הגליל', 35.35, 32.95], ['החרמון', 35.78, 33.38], ['הכרמל', 35.03, 32.7], ['הגולן', 35.77, 33.0], ['הרי השומרון', 35.27, 32.2], ['הרי יהודה', 35.1, 31.58], ['הר הנגב', 34.75, 30.6]].map(([n, a, b]) => [n, ...P([[a, b]])[0]]),
  cities: [['קריית שמונה', 35.47, 32.99], ['חיפה', 35.12, 32.72], ['תל אביב', 34.93, 32.2], ['ירושלים', 35.27, 31.78], ['אשקלון', 34.72, 31.68], ['באר שבע', 34.8, 31.25], ['אילת', 34.961, 30.018]].map(([n, a, b]) => [n, ...P([[a, b]])[0]]),
  bases: [['בסיס הצפון', 35.24, 32.56], ['המפקדה', 35.01, 31.9], ['בסיס הדרום', 34.97, 30.9]].map(([n, a, b]) => [n, ...P([[a, b]])[0]]),
  // Judea and Samaria: an open hill region inside the map (no line drawn through it), with towns, neutral villages and hidden armed cells
  yosh: {
    towns: [['אריאל', 35.2, 32.12], ['קריית ארבע', 35.16, 31.5]].map(([n, a, b]) => [n, ...P([[a, b]])[0]]),
    // map units, placed by hand so that they clear the towns and the airfields
    villages: [[153, 121.25], [137, 175.5]],
    cells: [[150, 145], [160, 130], [141.7, 159.8]],
  },
  airfields: [[110, 150], [152, 98], [72, 192]],   // reserved 26x18 rectangles: headquarters, north, south
  // fighting fronts on the map, and launches that arrive from beyond its edge. Egypt and Jordan are at peace: quiet, closed borders.
  fronts: [['לבנון', 35.4, 33.4], ['סוריה', 36.05, 33.0], ['עזה', 34.35, 31.44]].map(([n, a, b]) => [n, ...P([[a, b]])[0]]),
  offmap: { irq: [238, 104], irn: [238, 128], yem: [128, 238] },
};
// The 720 x 720 country. Water, borders and hills are the same projection; towns, bases and fronts are placed by hand in map units:
// true places relative to each other, moved a little so that every city (about 100 x 65) and every base (level ground, 70 x 70) has room.
const ISR720 = {
  ...ISR240, size: 720,
  cities: [['קריית שמונה', 466, 152], ['חיפה', 350, 222], ['תל אביב', 286, 348], ['ירושלים', 440, 408], ['אשקלון', 228, 440], ['באר שבע', 262, 536], ['אילת', 312, 652]],
  // building areas: centre, and the side of the level square
  areas: [['north', 430, 236, 70], ['hq', 360, 392, 70], ['south', 356, 580, 70]],
  bases: [['בסיס הצפון', 424, 226], ['המפקדה', 356, 384], ['בסיס הדרום', 350, 568]],
  yosh: { towns: [['אריאל', 414, 312], ['קריית ארבע', 392, 504]], villages: [[480, 316], [316, 456]], cells: [[484, 352], [486, 392], [416, 556]] },
  airfields: [[360, 414], [430, 256], [356, 602]],
  fronts: [['לבנון', 460, 62], ['סוריה', 660, 140], ['עזה', 110, 480]],
  offmap: { irq: [714, 312], irn: [714, 384], yem: [384, 714] },
};
export const ISRAEL = BIG ? ISR720 : ISR240;
