# Pictures of the campaign map from NASA GIBS (public domain): city lights, relief, clouds -> assets/globe/{lights,lightsw,relief,clouds}.webp
# usage: python3 -I globe.py <folder with the WMS pictures> <assets/globe>
#   night_m.png / night_w.png  VIIRS_Black_Marble 2016   (24,10,66,42 at 4032x3072; world at 4096x2048)
#   relief_m.jpg               ASTER_GDEM_Greyscale_Shaded_Relief, same box
#   tc_2023-01-14.jpg          VIIRS_SNPP_CorrectedReflectance_TrueColor of that day; bm_w.jpg BlueMarble_NextGeneration (what is under the clouds)
import sys, numpy as np
from PIL import Image, ImageFilter
R, O = sys.argv[1], sys.argv[2]
rd = lambda f: np.asarray(Image.open(f'{R}/{f}').convert('RGB')).astype(np.float32) / 255
def save(a, name, size, q): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize(size, Image.LANCZOS).convert('RGB').save(f'{O}/{name}.webp', quality=q, method=6); 
def lights(f): c = rd(f); return np.clip((c[..., 0] * 1.0 - c[..., 2] * .62 - .05) * 1.35, 0, 1)      # warm light only, the blue land of the picture is dropped
save(lights('night_m.png') ** 1.1, 'lights', (2016, 1536), 80)
save(lights('night_w.png') ** 1.1, 'lightsw', (2048, 1024), 74)
save(np.clip(.5 + (rd('relief_m.jpg')[..., 1] - .565) * 3.4, 0, 1), 'relief', (2016, 1536), 72)
t, b = rd('tc_2023-01-14.jpg'), rd('bm_w.jpg'); w = t.min(-1) - .75 * b.min(-1); s = t.max(-1) - t.min(-1)
c = np.clip((w - .2) / .72, 0, 1); c = c ** 1.15 * np.clip(1.25 - s * 3, 0, 1)
H = c.shape[0]; lat = 90 - (np.arange(H) + .5) / H * 180; c *= (np.clip((58 - lat) / 8, 0, 1) * np.clip((lat + 62) / 8, 0, 1))[:, None]
# the seam at 180 degrees: blend the two edges
n = 60; k = np.linspace(.5, 0, n); L, Rr = c[:, :n].copy(), c[:, -n:].copy(); c[:, :n] = L * (1 - k) + Rr[:, ::-1] * k; c[:, -n:] = Rr * (1 - k[::-1]) + L[:, ::-1] * k[::-1]
save(c, 'clouds', (3072, 1536), 70)
