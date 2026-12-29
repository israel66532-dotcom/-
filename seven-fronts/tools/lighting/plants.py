# Impostor atlases from the baker output (bake/out/<key>/a<f>.png + n<f>.png, 4 yaw x 2 elevation views):
#   assets/p/<i>a.webp albedo (sRGB, colours bled into the empty texels)
#   assets/p/<i>m.webp R coverage, G occlusion, B depth
#   assets/p/<i>n.webp grey 2W x H [nx | ny], view space of the baked view (+y up)
# usage: python3 -I tools/plants.py  -> also assets/plants.json and bake/atlas-sheet.png
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from common import *

# two atlases: bushes 4 yaw x 2 elevation tiles of 256 (assets/p, plants.json); trees 2 yaw x 2 elevation tiles of 512 (assets/t, trees.json)
TREES = len(sys.argv) > 1 and sys.argv[1] == 'trees'
T = 512 if TREES else 256
NYAW = 2 if TREES else 4
DIR = 't' if TREES else 'p'
BAKE = os.path.join(ROOT, 'bake', 'out')
# key (bake name), kind (decor type), base height in world units at scale 1, flex (wind), tint
PLANTS = json.load(open(os.path.join(ROOT, 'bake', 'trees.json' if TREES else 'plants.json')))
if not TREES: PLANTS = [p for p in PLANTS if p['kind'] in ('bush', 'rock')]

def box(a, k):
    h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, -1).mean((1, 3))
def blur(a, s):
    # separable gaussian, edge clamped
    r = int(s * 3 + 0.5); x = np.arange(-r, r + 1); g = np.exp(-x * x / (2 * s * s)); g /= g.sum()
    p = np.pad(a, ((r, r), (0, 0)) + ((0, 0),) * (a.ndim - 2), mode='edge'); a = sum(p[i:i + a.shape[0]] * g[i] for i in range(2 * r + 1))
    p = np.pad(a, ((0, 0), (r, r)) + ((0, 0),) * (a.ndim - 2), mode='edge'); a = sum(p[:, i:i + a.shape[1]] * g[i] for i in range(2 * r + 1))
    return a
def bleed(v, cov):
    """fill texels without coverage from their covered neighbours (several widening passes)"""
    out = v.copy(); m = (cov > 0.02).astype(np.float32)
    for s in (1.0, 2.0, 4.0, 8.0, 16.0):
        bm = blur(m, s); bv = blur(out * m[..., None], s)
        fill = bv / np.maximum(bm[..., None], 1e-5); take = (m < 0.5) & (bm > 1e-3)
        out[take] = fill[take]; m = np.maximum(m, take.astype(np.float32))
    return out

out = {'size': NYAW * T, 'h': 2 * T, 'tiles': [NYAW, 2], 'layers': []}
total = 0; thumbs = []
os.makedirs(f'{ASSETS}/{DIR}', exist_ok=True)
for old in os.listdir(f'{ASSETS}/{DIR}'): os.remove(f'{ASSETS}/{DIR}/{old}')
for i, pl in enumerate(PLANTS):
    key = pl['key']; meta = json.load(open(f'{BAKE}/{key}/meta.json'))
    W = NYAW * T; A = np.zeros((2 * T, W, 3), np.float32); M = np.zeros((2 * T, W, 3), np.float32); NX = np.zeros((2 * T, W), np.float32); NY = np.zeros((2 * T, W), np.float32)
    covs = []
    for f in range(NYAW * 2):
        a = np.asarray(Image.open(f'{BAKE}/{key}/a{f}.png').convert('RGBA')).astype(np.float32) / 255
        n = np.asarray(Image.open(f'{BAKE}/{key}/n{f}.png').convert('RGBA')).astype(np.float32) / 255
        k = a.shape[0] // T
        cov = box(a[..., 3:4], k)[..., 0]
        rgb = box(s2l(a[..., :3]) * a[..., 3:4], k) / np.maximum(cov[..., None], 1e-4)
        nrm = box((n[..., :2] * 2 - 1) * a[..., 3:4], k) / np.maximum(cov[..., None], 1e-4)
        dep = box(n[..., 2:3] * a[..., 3:4], k)[..., 0] / np.maximum(cov, 1e-4)
        rgb = bleed(rgb, cov); nrm = bleed(nrm, cov); dep = bleed(dep[..., None], cov)[..., 0]
        ln = np.sqrt((nrm ** 2).sum(-1, keepdims=True)); nrm = nrm / np.maximum(ln, 1.0)
        # occlusion: texels that lie deeper than their surroundings sit inside the crown
        hull = blur(dep, T / 28.0); occ = np.clip((dep - hull) * 9.0, 0, 1)
        wide = blur(dep, T / 9.0); occ = np.clip(occ + np.clip((dep - wide) * 5.0, 0, 1) * 0.6, 0, 1)
        ao = 1.0 - 0.62 * occ
        # coverage: slightly fattened so thin twigs survive the mip chain
        cv = np.clip(cov * (1.0 if pl.get('solid') else 1.35), 0, 1)
        y, x = (f // NYAW) * T, (f % NYAW) * T
        A[y:y + T, x:x + T] = rgb; M[y:y + T, x:x + T, 0] = cv; M[y:y + T, x:x + T, 1] = ao; M[y:y + T, x:x + T, 2] = dep
        NX[y:y + T, x:x + T] = nrm[..., 0] * 0.5 + 0.5; NY[y:y + T, x:x + T] = nrm[..., 1] * 0.5 + 0.5
        covs.append(float(cov.mean()))
    mean = (A * M[..., :1]).reshape(-1, 3).sum(0) / max(M[..., 0].sum(), 1e-3)
    nn = np.concatenate([NX, NY], 1)
    sa = save_webp(f'{ASSETS}/{DIR}/{i}a.webp', l2s(A), q=84); sm = save_webp(f'{ASSETS}/{DIR}/{i}m.webp', M, q=86); sn = save_webp(f'{ASSETS}/{DIR}/{i}n.webp', np.dstack([nn, nn, nn]), q=80)
    total += sa + sm + sn
    out['layers'].append({'key': key[2:] if key.startswith('T_') else key, 'kind': pl['kind'], 'h': pl['h'], 'flex': pl.get('flex', 1), 'tint': pl.get('tint', [1, 1, 1]), 'solid': pl.get('solid', 0), 'roh': round(meta['R'] / meta['H'], 4),
                          'rhoh': round(meta['rh'] / meta['H'], 4), 'mean': [round(float(v), 4) for v in mean], 'cov': round(float(np.mean(covs)), 3)})
    print(f"{i:2d} {key:12s} {pl['kind']:8s} {(sa + sm + sn) / 1024:6.0f} KB  R/H {meta['R'] / meta['H']:.2f}  cover {np.mean(covs):.2f}  mean {np.round(mean, 3)}")
    th = (l2s(A) * M[..., :1] + (1 - M[..., :1]) * 0.25) * M[..., 1:2]; thumbs.append(Image.fromarray(u8(th)))
out['elev'] = [35, 65]
write_json(f"{ASSETS}/{'trees' if TREES else 'plants'}.json", out)
sheet = Image.new('RGB', (NYAW * T * 2, 2 * T * ((len(thumbs) + 1) // 2)))
for i, t in enumerate(thumbs): sheet.paste(t, ((i % 2) * NYAW * T, (i // 2) * 2 * T))
sheet.save(os.path.join(ROOT, 'bake', 'atlas-trees.png' if TREES else 'atlas-sheet.png'))
print('total', round(total / 1e6, 2), 'MB')
