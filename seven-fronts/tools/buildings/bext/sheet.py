# contact sheet of search results: python3 tools/sheet.py <out.png> <slug> [<slug> ...]   (thumbnails are data, shown for visual review only)
import json, sys, io, os, hashlib, time, urllib.request as U
from PIL import Image, ImageDraw
def g(u, t=30): return U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
os.makedirs('search/thumbs', exist_ok=True)
def thumb(m):
    p = 'search/thumbs/' + m['uid'] + '.jpg'
    if not os.path.exists(p):
        try: open(p, 'wb').write(g(m['img'])); time.sleep(0.15)
        except Exception as e: return Image.new('RGB', (240, 135), 'gray')
    try: return Image.open(p).convert('RGB').resize((240, 135))
    except Exception: return Image.new('RGB', (240, 135), 'gray')
out, slugs = sys.argv[1], sys.argv[2:]
N = int(os.environ.get("N", "8"))
rows = []
for s in slugs:
    R = json.load(open(f'search/{s}.json'))
    seen = set(); L = []
    for m in sorted(R, key=lambda m: (bool(m['flag']), -m['likes'])):
        if m['uid'] in seen: continue
        seen.add(m['uid']); L.append(m)
    rows.append((s, L[:N]))
W = N * 242 + 4; H = len(rows) * 180
o = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(o)
for i, (s, L) in enumerate(rows):
    d.text((2, i * 180), s, fill='blue')
    for j, m in enumerate(L):
        o.paste(thumb(m), (2 + j * 242, i * 180 + 12))
        t = f"{j} {m['name'][:34]}\n{m['by'][:16]} {m['faces']//1000}k {m['likes']}L {m['lic']} {m['flag'][:10]}"
        d.text((4 + j * 242, i * 180 + 149), t.encode('latin1', 'replace').decode('latin1'), fill='red' if m['flag'] else 'black')
o.save(out)
print(out, o.size)
