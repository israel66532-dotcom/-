# contact sheet of the images in one or more directories: python3 -I tools/texsheet.py <out.png> <cell> <cols> <dir>...
import sys, os
from PIL import Image, ImageDraw
out, cell, cols, dirs = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
files = []
for d in dirs:
    for f in sorted(os.listdir(d)):
        if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')): files.append((os.path.basename(d) + '/' + f, os.path.join(d, f)))
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * cell), (40, 40, 40))
dr = ImageDraw.Draw(sheet)
for i, (label, p) in enumerate(files):
    try:
        im = Image.open(p); im.load()
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, (255, 0, 255, 255)); im = Image.alpha_composite(bg, im)
        im = im.convert('RGB').resize((cell - 4, cell - 4), Image.LANCZOS)
    except Exception as e:
        im = Image.new('RGB', (cell - 4, cell - 4), (90, 0, 0))
    x, y = (i % cols) * cell, (i // cols) * cell
    sheet.paste(im, (x + 2, y + 2)); dr.rectangle([x + 2, y + 2, x + 8 + 6 * len(label), y + 14], fill=(0, 0, 0)); dr.text((x + 4, y + 2), label, fill=(255, 255, 0))
sheet.save(out); print(out, len(files))
