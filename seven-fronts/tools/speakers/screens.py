"""Pictures for the screens behind the speakers (Pillow). python screens.py <repo> <out>"""
import sys, math, random; from PIL import Image, ImageDraw, ImageFont, ImageFilter
repo, out = sys.argv[1:3]; random.seed(4)
def glow(im, d, r=6):
    b = d.filter(ImageFilter.GaussianBlur(r)); im.alpha_composite(b); im.alpha_composite(b); im.alpha_composite(d)
# operations map: the game's own satellite picture, darkened, with rings and tracks
m = Image.open(f'{repo}/assets/map/sat.webp').convert('L'); s = min(m.size); m = m.resize((900, int(900 * m.size[1] / m.size[0]))).crop((0, 100, 900, 700)); im = Image.merge('RGB', (m.point(lambda v: v * .10), m.point(lambda v: v * .42 + 6), m.point(lambda v: v * .50 + 12))).convert('RGBA')
d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
for x in range(0, 900, 60): q.line((x, 0, x, 600), fill=(60, 200, 220, 40))
for y in range(0, 600, 60): q.line((0, y, 900, y), fill=(60, 200, 220, 40))
for x, y, r in ((300, 260, 90), (430, 400, 120), (360, 120, 70), (560, 300, 80)): q.ellipse((x - r, y - r, x + r, y + r), outline=(90, 230, 255, 220), width=4); q.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(120, 240, 255, 255))
for a, b in (((820, 60), (430, 400)), ((760, 180), (360, 120)), ((60, 520), (300, 260))):
    pts = [(a[0] + (b[0] - a[0]) * t / 30, a[1] + (b[1] - a[1]) * t / 30 - 90 * math.sin(math.pi * t / 30)) for t in range(31)]; q.line(pts, fill=(255, 120, 50, 255), width=5); q.ellipse((a[0] - 9, a[1] - 9, a[0] + 9, a[1] + 9), fill=(255, 90, 40, 255))
glow(im, d); im.convert('RGB').save(f'{out}/ops1.png')
# table of lines
im = Image.new('RGBA', (600, 800), (4, 16, 22, 255)); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
for i in range(20): c = random.choice([(90, 230, 255), (90, 230, 255), (255, 170, 60), (130, 240, 150)]); q.rectangle((30, 30 + i * 38, 60, 52 + i * 38), fill=c + (230,)); q.rectangle((80, 34 + i * 38, 80 + random.randint(120, 460), 48 + i * 38), fill=c + (150,))
glow(im, d, 4); im.convert('RGB').save(f'{out}/ops2.png')
# radar
im = Image.new('RGBA', (700, 700), (3, 18, 20, 255)); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
for r in (100, 200, 300): q.ellipse((350 - r, 350 - r, 350 + r, 350 + r), outline=(80, 240, 190, 200), width=4)
q.pieslice((50, 50, 650, 650), -70, -30, fill=(80, 240, 190, 90))
for _ in range(9): x, y = random.randint(150, 550), random.randint(150, 550); q.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(255, 190, 80, 255))
glow(im, d); im.convert('RGB').save(f'{out}/ops3.png')
# news wall: sand and orange dawn over an invented skyline, with the lighthouse of the channel
W, H = 1800, 800; im = Image.new('RGB', (W, H)); p = im.load()
for y in range(H):
    t = y / H; c = [int(a + (b - a) * t ** 1.4) for a, b in zip((12, 24, 46), (214, 128, 62))]
    for x in range(W): p[x, y] = tuple(c)
im = im.convert('RGBA'); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
for k, (hh, col) in enumerate((((120, 330), (70, 58, 72, 255)), ((60, 240), (32, 32, 48, 255)))):
    x = 0
    while x < W:
        w = random.randint(40, 110); h = random.randint(*hh); q.rectangle((x, H - h, x + w, H), fill=col)
        for yy in range(H - h + 12, H, 22):
            for xx in range(x + 8, x + w - 8, 16):
                if random.random() < .3: q.rectangle((xx, yy, xx + 6, yy + 9), fill=(255, 214, 140, 220))
        x += w + random.randint(0, 14)
im.alpha_composite(d); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
q.polygon([(1290, 620), (1318, 250), (1362, 250), (1390, 620)], fill=(243, 226, 190, 255)); q.rectangle((1306, 205, 1374, 250), fill=(255, 190, 80, 255)); q.polygon([(1300, 205), (1340, 160), (1380, 205)], fill=(180, 60, 34, 255)); q.polygon([(1306, 230), (700, 90), (700, 330)], fill=(255, 220, 150, 60)); q.polygon([(1374, 230), (1800, 130), (1800, 310)], fill=(255, 220, 150, 60))
for i in range(3): q.rectangle((1296 + i * 4, 320 + i * 100, 1384 - i * 4 + i * 8 - 8, 356 + i * 100), fill=(180, 60, 34, 255))
d = d.transform(d.size, Image.AFFINE, (1, 0, 150, 0, 1, -95)); im.alpha_composite(d); im.convert('RGB').save(f'{out}/news.png')
c = Image.open(f'{repo}/assets/ui/crest.webp').convert('RGBA'); c.save(f'{out}/crest.png')
# press backdrop: the crest in rows on a two-tone cloth
im = Image.new('RGBA', (1800, 1000), (48, 60, 52, 255)); q = ImageDraw.Draw(im); q.polygon([(0, 0), (700, 0), (300, 1000), (0, 1000)], fill=(40, 52, 47, 255)); k = c.resize((150, 150)); g = Image.new('RGBA', (150, 150), (208, 190, 140, 255)); g.putalpha(k.convert('L').point(lambda v: min(255, int(v * 1.3))).filter(ImageFilter.GaussianBlur(.6)))
a = k.getchannel('A'); from PIL import ImageChops; g.putalpha(ImageChops.multiply(g.getchannel('A'), a))
for r in range(4):
    for x in range(-1, 6): im.alpha_composite(g, (max(0, x * 330 + (r % 2) * 165 + 30), 40 + r * 250))
im.convert('RGB').save(f'{out}/press.png')
