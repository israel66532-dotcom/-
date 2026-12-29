# Texture layer builder for library building parts (data only). usage: python3 tools/tex.py <job.json>
# Per layer writes <out>/<key>a.webp (albedo sRGB), <key>m.webp (r opacity, g roughness, b AO), <key>n.webp (grey 2S x S: [nx | ny], +v down)
import json, sys, os, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = 400_000_000
job = json.load(open(sys.argv[1])); out = job['out']; os.makedirs(out, exist_ok=True)
s2l = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
l2s = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
cache = {}
def load(f, mode, size):
    k = (f, mode, size)
    if k not in cache:
        im = Image.open(f)
        if im.mode in ('I;16', 'I'): im = im.point(lambda v: v / 256).convert('L')
        im = im.convert(mode)
        if im.size != size: im = im.resize(size, Image.LANCZOS if im.size[0] >= size[0] else Image.BICUBIC)
        cache[k] = np.asarray(im, np.float32) / 255
    return cache[k]
def fixed(a, fixes):
    # clone-stamp: copy a clean rectangle over an unwanted one (uv fractions, v down); all maps get the same edit
    if not fixes: return a
    a = a.copy(); h, w = a.shape[:2]
    for f in fixes:
        x0, y0, x1, y1 = f['to']; X0, Y0, X1, Y1 = int(round(x0 * w)), int(round(y0 * h)), int(round(x1 * w)), int(round(y1 * h))
        if 'from' in f:
            sx, sy = int(round(f['from'][0] * w)), int(round(f['from'][1] * h))
            src = a[sy:sy + (Y1 - Y0), sx:sx + (X1 - X0)]
            if f.get('flip'): src = src[:, ::-1]
            a[Y0:Y1, X0:X1] = src
        elif 'fill' in f:
            a[Y0:Y1, X0:X1] = np.array(f['fill'], np.float32)[:a.shape[2]] if a.ndim == 3 else f['fill'][0]
        elif f.get('mean'):
            a[Y0:Y1, X0:X1] = a[Y0:Y1, X0:X1].mean((0, 1))
    return a
res = {}
for L in job['layers']:
    S = L['size']
    A = np.full((S, S, 3), 0.35, np.float32); M = np.zeros((S, S, 3), np.float32); M[..., 0] = 1; M[..., 1] = 0.85; M[..., 2] = 1; N = np.full((S, S, 2), 0.5, np.float32)
    stats = []
    for c in L['cells']:
        x, y, w, h = c['rect']; pad = c['pad']; iw, ih = w - 2 * pad, h - 2 * pad; sz = (iw, ih)
        # albedo + opacity
        f = c.get('factor', [1, 1, 1, 1])
        if c.get('base'):
            b = fixed(load(c['base'], 'RGBA', sz), c.get('fix')); rgb = s2l(b[..., :3]) * np.array(f[:3], np.float32); al = b[..., 3] * f[3]
        else:
            rgb = np.ones((ih, iw, 3), np.float32) * np.array(f[:3], np.float32); al = np.ones((ih, iw), np.float32) * f[3]
        g0 = c.get('grade') or {}
        if g0.get('median'):                              # removes fine print (lettering, stamps) from the base colour
            from PIL import ImageFilter
            k = max(3, int(round(g0['median'] * iw / 512)) | 1)
            im8 = Image.fromarray((np.clip(l2s(rgb), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').filter(ImageFilter.MedianFilter(k))
            sm = s2l(np.asarray(im8, np.float32) / 255); rs = np.random.default_rng(7)
            rgb = sm * (1 + (rs.random((ih, iw, 1), dtype=np.float32) - 0.5) * 0.08)
        if g0.get('despeckle'):                           # paints out dark print (stamps, lettering) but keeps the faint weave and shading
            from PIL import ImageFilter
            d = g0['despeckle']; k = max(3, int(round(d.get('k', 15) * iw / 512)) | 1)
            im8 = Image.fromarray((np.clip(l2s(rgb), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
            med = s2l(np.asarray(im8.filter(ImageFilter.MedianFilter(k)), np.float32) / 255)
            W3 = np.array([0.2126, 0.7152, 0.0722], np.float32); l0 = (rgb * W3).sum(-1); l1 = (med * W3).sum(-1)
            mk = Image.fromarray(((l0 < l1 * d.get('thr', 0.84)) * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(int(d.get('grow', 3)) | 1)).filter(ImageFilter.GaussianBlur(d.get('blur', 0.8)))
            a = (np.asarray(mk, np.float32) / 255)[..., None]
            rgb = rgb * (1 - a) + med * a
        mode = c.get('alpha', 'OPAQUE')
        if mode == 'OPAQUE': op = np.ones((ih, iw), np.float32)
        else:
            cut = c.get('cutoff', 0.5); op = np.clip(0.5 + (al - cut) * (0.5 / max(1e-3, min(cut, 1 - cut))), 0, 1)
        g = c.get('grade') or {}
        if g.get('ao2alb') and c.get('ao'): rgb = rgb * (1 - g['ao2alb'] * (1 - load(c['ao'], 'RGB', sz)[..., :1]))
        lum = (rgb * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
        if 'sat' in g: rgb = lum + (rgb - lum) * g['sat']
        if 'lum' in g:                                    # bring the mean luminance of the opaque texels to a target (linear)
            wgt0 = op > 0.5; cur = float((rgb * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1)[wgt0].mean()) if wgt0.any() else 0
            if cur > 1e-4: rgb = rgb * min(g.get('lum_max_gain', 12), g['lum'] / cur)
        if 'contrast' in g:
            l2 = (rgb * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True); m2 = float(l2.mean()) + 1e-5
            rgb = rgb * ((l2 / m2 + 1e-5) ** (g['contrast'] - 1))
        if 'gamma' in g: rgb = np.clip(rgb, 0, None) ** g['gamma']
        if 'gain' in g: rgb = rgb * (np.array(g['gain'], np.float32) if isinstance(g['gain'], list) else g['gain'])
        if 'lift' in g: rgb = rgb + g['lift']
        if 'tint' in g: rgb = rgb * np.array(g['tint'], np.float32)
        if 'max' in g: rgb = np.minimum(rgb, g['max'])
        if g.get('grid'):                                 # welded wire mesh drawn over a fabric panel (uv rectangle, periods in uv)
            for q in (g['grid'] if isinstance(g['grid'], list) else [g['grid']]):
                x0, y0, x1, y1 = q['rect']; X0, Y0, X1, Y1 = int(x0 * iw), int(y0 * ih), int(x1 * iw), int(y1 * ih)
                uu = (np.arange(X0, X1, dtype=np.float32) + 0.5) / iw; vv = (np.arange(Y0, Y1, dtype=np.float32) + 0.5) / ih
                du = np.abs(((uu - x0) / q['period'][0] + 0.5) % 1 - 0.5) * q['period'][0] * iw; dv = np.abs(((vv - y0) / q['period'][1] + 0.5) % 1 - 0.5) * q['period'][1] * ih
                wpx = q.get('width', 0.9); line = np.maximum(np.clip(1 - du / wpx, 0, 1)[None, :], np.clip(1 - dv / wpx, 0, 1)[:, None])[..., None]
                sh2 = np.maximum(np.clip(1 - np.abs(du - 1.2) / 1.2, 0, 1)[None, :], np.clip(1 - np.abs(dv - 1.2) / 1.2, 0, 1)[:, None])[..., None]
                reg = rgb[Y0:Y1, X0:X1]; reg = reg * (1 - q.get('dark', 0.18) * sh2); reg = reg * (1 - line * q.get('mix', 0.6)) + np.array(q.get('wire', [0.42, 0.43, 0.42]), np.float32) * line * q.get('mix', 0.6)
                rgb[Y0:Y1, X0:X1] = reg
        rgb = np.clip(rgb, 0, 1)
        wgt = op > 0.5; mlum = float((rgb * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1)[wgt].mean()) if wgt.any() else 0
        # roughness / metal / ao
        if c.get('mr'):
            mr = fixed(load(c['mr'], 'RGB', sz), c.get('fix')); rough = mr[..., 1] * c.get('rough', 1); metal = mr[..., 2] * c.get('metal', 1)
        elif c.get('sg'):
            sg = load(c['sg'], 'RGBA', sz); rough = 1 - sg[..., 3] * c.get('gloss', 1); metal = np.zeros((ih, iw), np.float32)
        else:
            rough = np.full((ih, iw), c.get('rough', 0.8), np.float32); metal = np.full((ih, iw), c.get('metal', 0.0) if c.get('metalConst') else 0.0, np.float32)
        if 'rough_min' in g: rough = np.maximum(rough, g['rough_min'])
        if 'rough_mul' in g: rough = np.clip(rough * g['rough_mul'], 0, 1)
        ao = np.ones((ih, iw), np.float32)
        if c.get('ao'): ao = 1 + c.get('aoStrength', 1) * (fixed(load(c['ao'], 'RGB', sz), c.get('fix'))[..., 0] - 1)
        # normal (GL convention in the source: +Y up; stored with +v down)
        if c.get('normal'):
            nm = fixed(load(c['normal'], 'RGB', sz), c.get('fix')); sc = c.get('normalScale', 1) * g.get('normal', 1)
            nx = np.clip(0.5 + (nm[..., 0] - 0.5) * sc, 0, 1); ny = np.clip(0.5 - (nm[..., 1] - 0.5) * sc * (-1 if c.get('normalDx') else 1), 0, 1)
        else:
            nx = np.full((ih, iw), 0.5, np.float32); ny = np.full((ih, iw), 0.5, np.float32)
        P = lambda a: np.pad(a, ((pad, pad), (pad, pad)) + (((0, 0),) if a.ndim == 3 else ()), mode='edge') if pad else a
        A[y:y + h, x:x + w] = P(l2s(rgb)); M[y:y + h, x:x + w, 0] = P(op); M[y:y + h, x:x + w, 1] = P(np.clip(rough, 0.04, 1)); M[y:y + h, x:x + w, 2] = P(np.clip(ao, 0, 1))
        N[y:y + h, x:x + w, 0] = P(nx); N[y:y + h, x:x + w, 1] = P(ny)
        stats.append(dict(id=c['id'], lum=round(mlum, 4), metal=round(float(metal[wgt].mean()) if wgt.any() else 0, 3), rough=round(float(rough[wgt].mean()) if wgt.any() else 0, 3), opaque=round(float(wgt.mean()), 3), rgb=[round(float(v), 3) for v in rgb[wgt].mean(0)] if wgt.any() else [0, 0, 0]))
    k = L['key']
    to8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(to8(A), 'RGB').save(f'{out}/{k}a.webp', quality=job.get('qa', 86), method=6)
    Image.fromarray(to8(M), 'RGB').save(f'{out}/{k}m.webp', quality=job.get('qm', 84), method=6)
    nn = np.concatenate([N[..., 0], N[..., 1]], axis=1)
    Image.fromarray(to8(nn), 'L').convert('RGB').save(f'{out}/{k}n.webp', quality=job.get('qn', 88), method=6)
    # small preview picture for vertex colours (linear means stored as sRGB bytes)
    pv = max(8, S // 8); lin = s2l(np.asarray(Image.fromarray(to8(A), 'RGB'), np.float32) / 255)
    lin = lin.reshape(pv, S // pv, pv, S // pv, 3).mean((1, 3))
    open(f"{job['work']}/{k}p.rgb", 'wb').write(to8(l2s(lin)).tobytes())
    res[k] = stats
    print(k, S, len(L['cells']), 'cells', [os.path.getsize(f'{out}/{k}{c}.webp') // 1024 for c in 'amn'], 'KB', flush=True)
json.dump(res, open(job['result'], 'w'), indent=1)
