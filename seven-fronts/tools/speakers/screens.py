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
q.polygon([(1290, 620), (1318, 250), (1362, 250), (1390, 620)], fill=(243, 226, 190, 255)); q.rectangle((1306, 205, 1374, 250), fill=(255, 190, 80, 255)); q.polygon([(1300, 205), (1340, 160), (1380, 205)], fill=(255, 176, 62, 255)); q.polygon([(1306, 230), (700, 90), (700, 330)], fill=(255, 220, 150, 60)); q.polygon([(1374, 230), (1800, 130), (1800, 310)], fill=(255, 220, 150, 60))
for i in range(3): q.rectangle((1296 + i * 4, 320 + i * 100, 1384 - i * 4 + i * 8 - 8, 356 + i * 100), fill=(255, 176, 62, 255))
d = d.transform(d.size, Image.AFFINE, (1, 0, 150, 0, 1, -95)); im.alpha_composite(d); im.convert('RGB').save(f'{out}/news.png')
c = Image.open(f'{repo}/assets/ui/crest.webp').convert('RGBA'); c.save(f'{out}/crest.png')
# press backdrop: the crest in rows on a two-tone cloth
im = Image.new('RGBA', (1800, 1000), (48, 60, 52, 255)); q = ImageDraw.Draw(im); q.polygon([(0, 0), (700, 0), (300, 1000), (0, 1000)], fill=(40, 52, 47, 255)); k = c.resize((150, 150)); g = Image.new('RGBA', (150, 150), (208, 190, 140, 255)); g.putalpha(k.convert('L').point(lambda v: min(255, int(v * 1.3))).filter(ImageFilter.GaussianBlur(.6)))
a = k.getchannel('A'); from PIL import ImageChops; g.putalpha(ImageChops.multiply(g.getchannel('A'), a))
for r in range(4):
    for x in range(-1, 6): im.alpha_composite(g, (max(0, x * 330 + (r % 2) * 165 + 30), 40 + r * 250))
im.convert('RGB').save(f'{out}/press.png')

# the Arabic-language channel "the Anchor" (invented): calm sea in the evening, a plain anchor in a ring
im = Image.new('RGB', (W, H)); p = im.load(); hz = 430
for y in range(H):
    t = y / hz if y < hz else (y - hz) / (H - hz); a, b = ((8, 34, 56), (74, 148, 158)) if y < hz else ((30, 88, 104), (6, 28, 44)); c = tuple(int(i + (j - i) * t ** (1.6 if y < hz else .7)) for i, j in zip(a, b))
    for x in range(W): p[x, y] = c
im = im.convert('RGBA'); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d)
for i in range(260): y = hz + 6 + int((random.random() ** 1.6) * (H - hz)); w = random.randint(20, 60) + (y - hz) // 3; x = random.randint(0, W); q.rectangle((x, y, x + w, y + 1 + (y - hz) // 90), fill=(190, 240, 240, random.randint(20, 90)))
for x0, hh in ((120, 60), (420, 34), (1380, 48)): q.polygon([(x0 - 260, hz), (x0 - 90, hz - hh), (x0, hz - hh * .7), (x0 + 120, hz - hh * 1.2), (x0 + 330, hz)], fill=(14, 52, 70, 255))
im.alpha_composite(d); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d); cx, cy = 1300, 350; k = (215, 236, 236, 255)
q.ellipse((cx - 150, cy - 150, cx + 150, cy + 150), fill=(10, 60, 78, 235), outline=k, width=9); q.ellipse((cx - 22, cy - 112, cx + 22, cy - 68), outline=k, width=11); q.rectangle((cx - 8, cy - 70, cx + 8, cy + 92), fill=k); q.rectangle((cx - 48, cy - 46, cx + 48, cy - 30), fill=k); q.arc((cx - 88, cy - 80, cx + 88, cy + 96), 18, 162, fill=k, width=16)
for sg in (-1, 1): q.polygon([(cx + sg * 100, cy + 12), (cx + sg * 60, cy + 44), (cx + sg * 104, cy + 62)], fill=k)
d = d.transform(d.size, Image.AFFINE, (1.3, 0, 1300 - 1.3 * 1235, 0, 1.3, 350 - 1.3 * 350), Image.BICUBIC); glow(im, d, 5); im.convert('RGB').save(f'{out}/news_ar.png')

# two flags with the crest of the game (seven arrows), for the big desks
for n, base, bars in (('flag_a', (222, 224, 226), [(.10, .20, (28, 62, 140)), (.80, .90, (28, 62, 140))]), ('flag_b', (16, 28, 66), [(.0, .03, (196, 160, 84)), (.97, 1., (196, 160, 84))])):
    im = Image.new('RGBA', (900, 1500), base + (255,)); q = ImageDraw.Draw(im)
    for a, b, col in bars: q.rectangle((int(900 * a), 0, int(900 * b), 1500), fill=col + (255,))
    k = Image.open(f'{repo}/assets/ui/crest.webp').convert('RGBA').resize((560, 560), Image.LANCZOS); im.alpha_composite(k, (170, 330)); im.convert('RGB').save(f'{out}/{n}.png')

# ---- the news channel "Migdalor": emblem, street behind the reporter, pictures for the wall. The pictures named g_*.png come from the game itself (page.mjs <dist> <out> shots)
import os, numpy as np, cv2
S4 = 4; E = Image.new('RGBA', (512 * S4, 512 * S4)); q = ImageDraw.Draw(E); k = lambda *a: [v * S4 for v in a]; ivory, amber = (250, 238, 214, 255), (255, 176, 62, 255)
q.ellipse(k(4, 4, 508, 508), fill=(58, 18, 50, 255)); q.pieslice(k(-250, -60, 762, 420), 168, 194, fill=(255, 176, 62, 120)); q.pieslice(k(-250, -60, 762, 420), -14, 12, fill=(255, 176, 62, 120))
q.polygon(k(206, 400, 226, 214, 286, 214, 306, 400), fill=ivory); q.polygon(k(211.5, 348, 217.5, 292, 294.5, 292, 300.5, 348), fill=amber); q.rectangle(k(216, 200, 296, 214), fill=ivory); q.rectangle(k(232, 158, 280, 200), fill=amber); q.polygon(k(222, 158, 256, 118, 290, 158), fill=ivory); q.rectangle(k(176, 400, 336, 414), fill=ivory)
E = E.resize((512, 512), Image.LANCZOS); a = Image.new('L', (2048, 2048)); ImageDraw.Draw(a).ellipse((16, 16, 2032, 2032), fill=255); E.putalpha(a.resize((512, 512), Image.LANCZOS)); E.save(f'{out}/light.png')
hd = sys.argv[3] if len(sys.argv) > 3 else None
if hd:                                                 # a piece of the panorama as a camera sees it: yaw, width of view in degrees
    P = cv2.imread(hd); H_, W_ = P.shape[:2]; w, h, yaw, fov = 1600, 800, float(os.environ.get('YAW', 0)), 62; f = w / 2 / math.tan(math.radians(fov / 2)); y, x = np.mgrid[0:h, 0:w].astype('f4'); lon = np.arctan2(x - w / 2, f) + math.radians(yaw); lat = np.arctan2(h * .62 - y, np.hypot(x - w / 2, f))
    im = cv2.remap(P, ((lon / math.tau + .5) % 1 * W_).astype('f4'), ((.5 - lat / math.pi) * H_).astype('f4'), cv2.INTER_AREA if False else cv2.INTER_LINEAR); cv2.imwrite(f'{out}/street.png', im)
def wall(name, im): im.convert('RGB').resize((1008, 704), Image.LANCZOS).save(f'{out}/w_{name}.png')
def coastmap(box):
    m = Image.open(f'{repo}/assets/map/sat.webp').convert('L'); m = m.resize((1800, 1800), Image.LANCZOS); g = Image.merge('RGB', (m.point(lambda v: int(min(255, v * .78 + 10))), m.point(lambda v: int(min(255, v * .50))), m.point(lambda v: int(min(255, v * .44 + 14))))); q = ImageDraw.Draw(g)
    sea = [(0, 0), (600, 0), (565, 80), (520, 150), (480, 215), (445, 280), (410, 320), (385, 390), (345, 450), (290, 515), (205, 575), (0, 600)]; k = Image.new('L', g.size, 0); ImageDraw.Draw(k).polygon([(x * 2, y * 2) for x, y in sea], fill=255); k = k.filter(ImageFilter.GaussianBlur(3)); g.paste((40, 22, 58), (0, 0), k)
    return g.crop([int(v * 2) for v in box]).resize((1008, 704), Image.LANCZOS).convert('RGBA')
def ring(q, x, y, r, c, w=6): q.ellipse((x - r, y - r, x + r, y + r), outline=c, width=w)
AM, RE, IV = (255, 184, 70, 255), (255, 92, 62, 255), (250, 238, 214, 255)
# war: the map with seven marks, arcs coming in, rings of defence;  front: one of the marks is ticked
for name in ('war', 'front'):
    b = (150, 60, 790, 507); im = coastmap(b); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d); at = lambda x, y: ((x - b[0]) * 1008 / 640, (y - b[1]) * 704 / 447)
    P7 = [(300, 500), (560, 110), (650, 200), (690, 330), (640, 430), (520, 420), (470, 180)]
    for i, (x, y) in enumerate(P7):
        x, y = at(x, y); done = name == 'front' and i == 2; c = AM if done else RE; ring(q, x, y, 26, c, 7); q.ellipse((x - 9, y - 9, x + 9, y + 9), fill=c)
        if done: ring(q, x, y, 62, AM, 9); q.line([(x - 26, y + 2), (x - 6, y + 24), (x + 32, y - 24)], fill=IV, width=15, joint='curve')
    if name == 'war':
        for (x0, y0), (x1, y1) in (((690, 330), (440, 330)), ((560, 110), (470, 250)), ((760, 160), (520, 200)), ((760, 480), (420, 400))):
            (x0, y0), (x1, y1) = at(x0, y0), at(x1, y1); q.line([(x0 + (x1 - x0) * t / 40, y0 + (y1 - y0) * t / 40 - 95 * math.sin(math.pi * t / 40)) for t in range(41)], fill=(255, 130, 70, 235), width=7)
        for x, y in ((440, 330), (470, 250), (420, 400)): x, y = at(x, y); ring(q, x, y, 74, (255, 214, 140, 170), 4)
    else:
        for (x0, y0), (x1, y1) in (((470, 250), (640, 205)), ((500, 290), (650, 235))): (x0, y0), (x1, y1) = at(x0, y0), at(x1, y1); q.line((x0, y0, x1 - 40, y1), fill=AM, width=16); q.polygon([(x1 - 48, y1 - 26), (x1, y1), (x1 - 48, y1 + 26)], fill=AM)
    glow(im, d, 7); wall(name, im)
# economy: a falling line over bars, no text
im = Image.new('RGBA', (1008, 704), (38, 14, 36, 255)); d = Image.new('RGBA', im.size); q = ImageDraw.Draw(d); hs = [.62, .70, .66, .78, .84, .80, .86, .72, .55, .46, .34, .28]
for y in range(120, 640, 86): q.line((50, y, 958, y), fill=(255, 200, 150, 46), width=2)
for i, h in enumerate(hs): x = 74 + i * 74; c = (226, 160, 74, 210) if i < 7 else (222, 78, 56, 225); q.rectangle((x, 636 - h * 480, x + 46, 636), fill=c)
pts = [(97 + i * 74, 590 - h * 520) for i, h in enumerate(hs)]; q.line(pts, fill=IV, width=11, joint='curve'); x, y = pts[-1]; q.polygon([(x + 46, y + 62), (x - 24, y + 34), (x + 30, y - 18)], fill=IV); glow(im, d, 6); wall('econ', im)
for g in ('town', 'rig', 'ship', 'crowd'):
    p = f'{out}/g_{g}.png'
    if os.path.exists(p): im = Image.open(p).convert('RGB'); w, h = im.size; k = min(w / 1008, h / 704); im = im.crop((int(w / 2 - 504 * k), int(h / 2 - 352 * k), int(w / 2 + 504 * k), int(h / 2 + 352 * k))); g != 'town' or (lambda q: [q.ellipse((im.width * .43 - r, im.height * .5 - r, im.width * .43 + r, im.height * .5 + r), outline=(255, 92, 62), width=5) for r in (54, 84)])(ImageDraw.Draw(im)); wall(g, im); g != 'crowd' or Image.open(p).convert('RGB').resize((1400, 788), Image.LANCZOS).save(f'{out}/bg_crowd.png')
im = Image.open(f'{out}/news.png'); wall('news', im.crop((560, 0, 1705, 800)))
