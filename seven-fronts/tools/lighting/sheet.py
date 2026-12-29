# contact sheet of diffuse maps: python3 -I tools/sheet.py out.png cell name...
import sys, os, glob
from PIL import Image, ImageDraw
out, cell, names = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'raw', 'tex')
OLD = '/tmp/claude-0/s/259554362446/scratchpad/ph/tex'
def find(n):
    c = glob.glob(f'{R}/{n}/diff_*') + glob.glob(f'{OLD}/{n}/diff.*')
    return c[0] if c else None
cols = min(len(names), 6); rows = (len(names) + cols - 1) // cols
im = Image.new('RGB', (cols * cell, rows * (cell + 16)), 'white'); d = ImageDraw.Draw(im)
for i, n in enumerate(names):
    p = find(n)
    if not p: continue
    t = Image.open(p).convert('RGB').resize((cell, cell), Image.LANCZOS)
    x, y = (i % cols) * cell, (i // cols) * (cell + 16)
    im.paste(t, (x, y)); d.text((x + 3, y + cell + 2), n, fill='black')
im.save(out)
