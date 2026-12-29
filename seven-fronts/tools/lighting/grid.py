# contact sheet of screenshots: python3 tools/grid.py out.png cols cellw file...
import sys
from PIL import Image, ImageDraw
out, cols, cw, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
ch = int(cw * ims[0].height / ims[0].width)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), 'black'); d = ImageDraw.Draw(sheet)
for i, im in enumerate(ims):
    x, y = (i % cols) * cw, (i // cols) * ch
    sheet.paste(im.resize((cw, ch), Image.LANCZOS), (x, y))
    d.text((x + 6, y + 4), files[i].split('/')[-1], fill=(255, 255, 0))
sheet.save(out)
