# shared helpers for the asset crunch scripts (run with python3 -I, never from inside raw/)
import os, glob, json
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RAW = os.path.join(ROOT, 'raw')
OLD = '/tmp/claude-0/s/259554362446/scratchpad/ph'
ASSETS = '/home/user/-/seven-fronts/assets'

def tex_path(name, kind, res='1k'):
    c = glob.glob(f'{RAW}/tex/{name}/{kind}_{res}.*') + (glob.glob(f'{OLD}/tex/{name}/{kind}.*') if res == '1k' else [])
    if not c: raise FileNotFoundError(f'{name}/{kind}_{res}')
    return c[0]
def load(name, kind, size=None, res='1k', mode='RGB'):
    im = Image.open(tex_path(name, kind, res)).convert(mode)
    if size and im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def pblur(a, sigma):
    """periodic gaussian blur (sigma in pixels) via FFT; a is HxW or HxWxC"""
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.fftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
    if a.ndim == 2: return np.real(np.fft.ifft2(np.fft.fft2(a) * g)).astype(np.float32)
    return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[..., i]) * g)) for i in range(a.shape[2])], -1).astype(np.float32)
def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
def save_webp(path, rgba, q=88, aq=92, lossless=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = Image.fromarray(u8(rgba), 'RGBA' if rgba.shape[2] == 4 else 'RGB')
    if lossless: im.save(path, 'WEBP', lossless=True, quality=80, method=6, exact=True)
    else: im.save(path, 'WEBP', quality=q, method=6, exact=True, alpha_quality=aq)
    return os.path.getsize(path)
def write_json(path, obj):
    with open(path, 'w') as f: json.dump(obj, f, indent=1)
