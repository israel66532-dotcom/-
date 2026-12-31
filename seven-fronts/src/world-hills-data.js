// Where the hill country lies (src/world-hills.js), in map units.
// country: [x, z, half axes of an ellipse, its turn in degrees, rise of the whole country, height of the hills, distance from valley to valley, options]
//   options: long = hills drawn out into ridges along `dir` (degrees from +x towards +z), floor = width of the valley floors, rock = bare rock on the crests
// forms: [kind, x, z, radius, height]
// groves: [x, z, radius] slopes with stone terraces and rows of olives along them
// wadis: [width, x, z, x, z ...] from the head on the crest to the mouth
// stone: how pale and limy the hills are, terrace: how far their slopes are terraced (0..1; isr takes both from its region map)
export const LAND = {
  isr: {
    country: [
      [435, 296, 60, 70, 0, 15, 14, 28, { same: 1 }],                                       // Samaria
      [434, 408, 60, 72, 0, 15.5, 14, 28, { same: 1 }],                                           // Judea, two overlapping masses
      [428, 520, 58, 70, 0, 14, 13, 28, { same: 1 }],
      [486, 420, 26, 110, 0, 0, 9, 18, { floor: 0.06, rock: 0.5, long: 1.7 }],                // the Judean desert falls to the Jordan and the Dead Sea in spurs
      [360, 350, 32, 110, 0, 0.8, 3.4, 24, { floor: 0.16 }],                                  // the low hills west of the ridge
      [456, 172, 70, 62, 0, 3.5, 7, 25],                                                      // Galilee
      [376, 232, 16, 52, -38, 3, 5, 24, { long: 1.8, dir: 52 }],                              // Carmel
      [492, 62, 112, 62, 0, 3, 7.5, 27, { long: 1.7, dir: 20 }],                              // southern Lebanon
      [290, 640, 90, 62, 0, 2.5, 6, 27, { long: 1.9, dir: 30, rock: 0.35 }],                  // Negev
      [400, 640, 50, 60, 0, 1, 5.5, 22, { rock: 0.4 }],
    ],
    groves: [[401, 327, 13], [395, 350, 11], [453, 338, 13], [414, 252, 12], [385, 408, 13], [409, 457, 13], [437, 479, 13], [385, 488, 12]],
    wadis: [[13, 456, 326, 480, 346, 503, 364], [12, 458, 396, 482, 388, 505, 392], [11, 416, 350, 392, 340, 364, 344], [12, 412, 456, 390, 448, 366, 446], [10, 398, 502, 376, 510, 362, 520]],      // Far'a, Qelt, Kana, Soreq, Lachish
    forms: [['cone', 662, 190, 15, 6], ['cone', 703, 128, 16, 6.5], ['cone', 628, 200, 12, 4.5], ['cone', 700, 208, 14, 5.5], ['cone', 660, 100, 13, 5]],
  },
  gaza: {
    stone: 0.35, terrace: 0,
    country: [
      [92, 180, 46, 210, 0, 0.6, 3.4, 20, { long: 2.4, dir: 88, floor: 0.14 }],               // kurkar ridges along the shore
      [205, 180, 60, 210, 0, 0, 2.6, 34, { floor: 0.2 }],
      [312, 180, 70, 210, 0, 0.6, 4.2, 36, { floor: 0.16 }],                                  // loess hills
    ],
  },
  leb: {
    stone: 0.8, terrace: 1,
    country: [
      [200, 60, 190, 90, 0, 3, 8, 34, { long: 1.6, dir: 15, rock: 0.3 }],
      [200, 175, 180, 80, 0, 1.5, 6.5, 32, { long: 1.5, dir: 170 }],
      [200, 310, 180, 90, 0, 0, 5.5, 32],
    ],
  },
  syr: {
    stone: 0, terrace: 0,
    country: [[180, 180, 230, 230, 0, 0, 3.2, 40, { floor: 0.2 }], [300, 180, 90, 200, 0, 1.5, 4.5, 32, { floor: 0.14, rock: 0.3 }]],
    forms: [['cone', 147, 228, 24, 9], ['cone', 129, 66, 23, 8.5], ['cone', 257, 340, 22, 8], ['cone', 128, 328, 21, 7.5], ['cone', 222, 80, 20, 7.5], ['cone', 306, 18, 24, 9]],
  },
  irq: {
    stone: 0.2, terrace: 0,
    country: [[180, 180, 240, 240, 0, 0, 2.6, 44, { floor: 0.22 }]],
    forms: [['mesa', 153, 165, 24, 6.5], ['mesa', 59, 115, 24, 6.5], ['mesa', 265, 217, 20, 6], ['mesa', 115, 45, 24, 7], ['mesa', 277, 315, 26, 7], ['mesa', 125, 225, 18, 5.5]],
  },
  yem: {
    stone: 0.25, terrace: 0.7,
    country: [
      [320, 180, 80, 230, 0, 2, 9, 34, { long: 1.7, dir: 80, rock: 0.5 }],
      [225, 180, 75, 220, 0, 0.5, 6, 31, { long: 1.4, dir: 95, rock: 0.3 }],
      [130, 160, 50, 200, 0, 0, 2.6, 30, { floor: 0.2 }],
    ],
  },
  home: {
    stone: 0.6, terrace: 0.5,
    country: [
      [98, 180, 36, 210, 0, 0.5, 3, 20, { long: 2.4, dir: 88, floor: 0.14 }],
      [205, 180, 60, 210, 0, 0, 2, 34, { floor: 0.22 }],
      [318, 180, 72, 210, 0, 1.5, 5, 32, { floor: 0.14 }],                                    // the first hills inland
    ],
  },
  irn: {
    stone: 0.45, terrace: 0,
    country: [[180, 180, 250, 250, 0, 0, 5, 36, { long: 2.6, dir: 38, floor: 0.12, rock: 0.35 }]],      // long parallel folds
  },
};
