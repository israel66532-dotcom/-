# peek into a downloaded-model file (assets/models/<key>.bin): header summary + the albedo picture as PNG. Data only.
import sys, json, struct, io
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read()
assert b[:4] == b'SFX1'
hl = struct.unpack('<I', b[4:8])[0]
h = json.loads(b[8:8 + hl].decode('utf-8'))
base = 8 + hl + (4 - (8 + hl) % 4) % 4
print({k: (v if k not in ('nodes', 'poses') else '...') for k, v in h.items()})
for w in ('a', 'n', 'o'):
    t = h.get('tex', {}).get(w)
    if not t: continue
    im = Image.open(io.BytesIO(b[base + t[0]: base + t[0] + t[1]])); im.load()
    print(w, im.size, im.mode)
    im.convert('RGB').resize((512, 512)).save(f'{out}-{w}.png')
