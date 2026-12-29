# Building / vehicle surface layers, same packing as the ground layers (see ground.py): assets/s/<i>{a,m,n}.webp + assets/surf.json
# usage: python3 -I tools/surf.py [size]
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from common import *

S = int(sys.argv[1]) if len(sys.argv) > 1 else 512
# key, source, tile size in object units (1 u ~ 1.5 m), flatten
LAYERS = [
    ('paint',      'green_metal_rust',     1.6, 0.8),
    ('concrete',   'concrete_wall_007',    2.2, 0.7),
    ('fabric',     'hessian_230',          0.5, 0.7),
    ('asphalt',    'asphalt_02',           2.0, 0.7),
    ('stucco',     'plastered_wall_04',    2.4, 0.7),
    ('corrugated', 'corrugated_iron_02',   1.5, 0.6),
    ('tiles',      'clay_roof_tiles_02',   2.2, 0.6),
    ('felt',       'bitumen',              2.0, 0.7),
    ('rust',       'rusty_painted_metal',  1.8, 0.6),
    ('masonry',    'defense_wall',         2.6, 0.6),
    ('floor',      'hangar_concrete_floor', 3.0, 0.7),
]
out = {'size': S, 'layers': []}; total = 0; thumbs = []
for i, (key, src, tile, flat) in enumerate(LAYERS):
    alb = s2l(load(src, 'diff', S)); nor = load(src, 'nor', S); arm = load(src, 'arm', S)
    try: disp = load(src, 'disp', S, mode='L')
    except FileNotFoundError: disp = alb.mean(-1)
    lum = alb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    low = pblur(lum, S / 4.0); k = (lum.mean() / np.maximum(low, 1e-4)) ** flat; alb = alb * k[..., None]
    mean = alb.reshape(-1, 3).mean(0)
    lo, hi = np.percentile(disp, [1.5, 98.5]); h = np.clip((disp - lo) / max(hi - lo, 1e-4), 0, 1)
    h = h - pblur(h, S / 4.0) * 0.5; lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    nx = nor[..., 0] * 2 - 1; ny = -(nor[..., 1] * 2 - 1)
    rough = arm[..., 1]; ao = arm[..., 0]; metal = float(arm[..., 2].mean())
    nn = np.concatenate([nx, ny], 1) * 0.5 + 0.5
    sa = save_webp(f'{ASSETS}/s/{i}a.webp', l2s(alb), q=84); sm = save_webp(f'{ASSETS}/s/{i}m.webp', np.dstack([h, rough, ao]), q=80); sn = save_webp(f'{ASSETS}/s/{i}n.webp', np.dstack([nn, nn, nn]), q=80)
    total += sa + sm + sn
    out['layers'].append({'key': key, 'src': src, 'tile': tile, 'mean': [round(float(x), 4) for x in mean], 'rough': round(float(rough.mean()), 3), 'metal': round(metal, 3), 'hstd': round(float(h.std()), 3)})
    print(f'{i:2d} {key:11s} {src:24s} {(sa + sm + sn) / 1024:5.0f} KB mean {np.round(mean, 3)} rough {rough.mean():.2f} metal {metal:.2f}')
    thumbs.append(Image.fromarray(u8(l2s(alb))).resize((192, 192)))
write_json(f'{ASSETS}/surf.json', out)
sheet = Image.new('RGB', (192 * 6, 192 * ((len(thumbs) + 5) // 6)))
for i, t in enumerate(thumbs): sheet.paste(t, ((i % 6) * 192, (i // 6) * 192))
sheet.save(os.path.join(ROOT, 'out', 'surf-sheet.png')); print('total', round(total / 1e6, 2), 'MB')
