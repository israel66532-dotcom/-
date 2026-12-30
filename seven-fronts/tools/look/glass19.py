# Cleans the window strips of library layer 19 (the slab tower): dark and green blotches baked into the panes become glass like their neighbours.
#   python3 -I tools/look/glass19.py <repo>      (run once; works on assets/buildings/b19a.webp and b19m.webp)
import sys, numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter as box, binary_dilation
D = sys.argv[1] + '/assets/buildings/b19'
a = np.asarray(Image.open(D + 'a.webp').convert('RGB')).astype(float); m = np.asarray(Image.open(D + 'm.webp').convert('RGB')).astype(float)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
blue = (b - r > 22) & (b - g > 8) & (b < 160); W = (9, 41)
f = box(blue.astype(float), W); lum = a.mean(-1)
bad = ~blue & (f > .3) & ((lum < 62) | (g - r > 12)); bad = binary_dilation(bad, iterations=1) & (f > .3) & (lum < 125)
mean = lambda c: box(np.where(blue, c, 0), W) / np.maximum(f, 1e-3)
for c in range(3): a[..., c] = np.where(bad, mean(a[..., c]), a[..., c])
pane = (blue | bad) & (f > .3); clear = blue & (m[..., 1] < 60); W2 = (9, 81); fc = box(clear.astype(float), W2)      # occlusion, roughness, metal: like the clear panes near by
for c in range(3): m[..., c] = np.where(pane & (fc > .04), box(np.where(clear, m[..., c], 0), W2) / np.maximum(fc, 1e-3), m[..., c])
print('cleaned', bad.mean())
Image.fromarray(a.clip(0, 255).astype('uint8')).save(D + 'a.webp', quality=88, method=6); Image.fromarray(m.clip(0, 255).astype('uint8')).save(D + 'm.webp', quality=88, method=6)
