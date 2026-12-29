# Ground layers, three lossy RGB images each (no alpha: WebP alpha is near-lossless and huge for noisy data):
#   assets/g/<i>a.webp albedo (sRGB)   assets/g/<i>m.webp R height, G roughness, B AO   assets/g/<i>n.webp grey, 2S x S: [nx | ny]
# The loader packs them into two RGBA texture arrays: A = albedo + height, N = rough, nx, ao, ny.
# usage: python3 -I tools/ground.py [size]     -> also assets/ground.json (means, tiles) and out/ground-sheet.png
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from common import *

S = int(sys.argv[1]) if len(sys.argv) > 1 else 1024
# key, source, tile size in world units (1 u ~ 1.5 m), flatten (0..1 how much of the low-frequency tone is removed), normal gain
LAYERS = [
    ('grass',    'rocky_terrain_02',   24, 0.6, 1.0),
    ('drygrass', 'aerial_grass_rock',  12, 0.5, 1.0),
    ('soil',     'dirt_aerial_03',     16, 0.6, 1.0),
    ('sand',     'aerial_beach_01',    20, 0.5, 1.0),
    ('gravel',   'coast_sand_01',      10, 0.5, 1.0),
    ('rock',     'aerial_rocks_02',    26, 0.4, 1.0),
    ('asphalt',  'aerial_asphalt_01',  18, 0.5, 1.0),
    ('track',    'aerial_sand',        12, 0.5, 1.0),
    ('cracked',  'dry_ground_01',       6, 0.6, 1.0),
    ('cliff',    'marble_cliff_05',    22, 0.5, 1.0),
    ('slabs',    'rocky_terrain',      30, 0.4, 1.0),
    ('concrete', 'dirty_concrete',      6, 0.5, 1.0),
    ('stony',    'aerial_ground_rock', 14, 0.6, 1.0),
    ('straw',    'withered_grass',      5, 0.6, 1.0),
    ('snow',     'snow_field_aerial',  30, 0.5, 1.0),
    ('ploughed', 'farm_soil',           5, 0.6, 1.0),
    ('rubble',   'rocks_ground_06',     9, 0.5, 1.0),
]
out = {'size': S, 'layers': []}
thumbs = []
total = 0
for i, (key, src, tile, flat, ngain) in enumerate(LAYERS):
    alb = s2l(load(src, 'diff', S))
    nor = load(src, 'nor', S)
    arm = load(src, 'arm', S)
    try: disp = load(src, 'disp', S, mode='L')
    except FileNotFoundError: disp = alb.mean(-1)
    # remove part of the low-frequency tone so that the tile does not read as a repeating blotch pattern
    lum = alb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    low = pblur(lum, S / 5.0)
    k = (lum.mean() / np.maximum(low, 1e-4)) ** flat
    alb = alb * k[..., None]
    mean = alb.reshape(-1, 3).mean(0)
    # height: robust normalisation
    lo, hi = np.percentile(disp, [1.5, 98.5]); h = np.clip((disp - lo) / max(hi - lo, 1e-4), 0, 1)
    h = h - pblur(h, S / 4.0) * 0.5; lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    nx = (nor[..., 0] * 2 - 1) * ngain; ny = -(nor[..., 1] * 2 - 1) * ngain       # flipped: +v is down the image (unflipped upload)
    rough = arm[..., 1]; ao = arm[..., 0]
    gx = (np.roll(disp, -1, 1) - np.roll(disp, 1, 1)); gy = (np.roll(disp, -1, 0) - np.roll(disp, 1, 0))
    cx = float(np.corrcoef(pblur(nx, 2).ravel(), -pblur(gx, 2).ravel())[0, 1]); cy = float(np.corrcoef(pblur(ny, 2).ravel(), -pblur(gy, 2).ravel())[0, 1])
    nn = np.concatenate([nx, ny], 1) * 0.5 + 0.5
    sa = save_webp(f'{ASSETS}/g/{i}a.webp', l2s(alb), q=82)
    sm = save_webp(f'{ASSETS}/g/{i}m.webp', np.dstack([h, rough, ao]), q=76)
    sn = save_webp(f'{ASSETS}/g/{i}n.webp', np.dstack([nn, nn, nn]), q=78)
    total += sa + sm + sn
    out['layers'].append({'key': key, 'src': src, 'tile': tile, 'mean': [round(float(x), 4) for x in mean],
                          'rough': round(float(rough.mean()), 3), 'hstd': round(float(h.std()), 3)})
    print(f'{i:2d} {key:9s} {src:22s} tile {tile:3d}u  mean {mean.round(3)}  rough {rough.mean():.2f} nrm~h {cx:+.2f} {cy:+.2f}  a {sa//1024} m {sm//1024} n {sn//1024} KB')
    t = Image.fromarray(u8(l2s(alb))).resize((256, 256), Image.LANCZOS); thumbs.append((key, t))
write_json(f'{ASSETS}/ground.json', out)
print('total', total // 1024, 'KB')
sh = Image.new('RGB', (9 * 256, 2 * 272), 'white'); d = ImageDraw.Draw(sh)
for i, (k, t) in enumerate(thumbs):
    x, y = (i % 9) * 256, (i // 9) * 272; sh.paste(t, (x, y)); d.text((x + 4, y + 258), f'{i} {k}', fill='black')
sh.save(f'{ROOT}/out/ground-sheet.png')
