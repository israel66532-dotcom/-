# decode one image to raw RGBA for the baker (data only): python3 -I tools/img2raw.py <in> <out> [max side]
# output: width, height as two little-endian uint32, then width*height*4 bytes
import sys
from PIL import Image
im = Image.open(sys.argv[1])
if im.mode in ('I;16', 'I;16B', 'I'):
    im = im.point(lambda v: v / 256).convert('L')
im = im.convert('RGBA')
mx = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
if max(im.size) > mx:
    im.thumbnail((mx, mx), Image.LANCZOS)
with open(sys.argv[2], 'wb') as f:
    f.write(im.size[0].to_bytes(4, 'little') + im.size[1].to_bytes(4, 'little') + im.tobytes())
