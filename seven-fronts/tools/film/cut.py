#!/usr/bin/env python3
"""cut.py <film dir> <out.webm> [--width 1920] [--fps 24] [--rate kbit/s] [--draft] [--sound-only]
Cuts the film: pictures of <film dir>/<shot>/NNNNN.jpg, cards and score of <film dir>/cut (cards.cjs, music.cjs), sound from the
game's own recordings at the moments the battle asked for them (sound.json of every shot). 2.39:1 picture inside 16:9.
--draft: H.264-free quick VP9 pass. Final: VP9 in two passes with Opus 160k."""
import argparse, glob, json, math, os, subprocess, sys
import numpy as np, cv2
P = argparse.ArgumentParser(); P.add_argument('dir'); P.add_argument('out'); P.add_argument('--width', type=int, default=1920); P.add_argument('--fps', type=int, default=24); P.add_argument('--rate', type=int, default=3300); P.add_argument('--draft', action='store_true'); P.add_argument('--sound-only', action='store_true')
A = P.parse_args(); HERE = os.path.dirname(os.path.abspath(__file__)); CUT = os.path.join(A.dir, 'cut'); SR = 48000; BAR = 240 / 104; W = A.width; H = round(W / 2.39 / 2) * 2; FH = round(W * 9 / 16 / 2) * 2
SHOTS = json.loads(subprocess.check_output(['node', '-e', "eval(require('fs').readFileSync(process.argv[1],'utf8')+';console.log(JSON.stringify(SHOTS.map(s=>({id:s.id,bars:s.bars,tail:s.tail}))))')", os.path.join(HERE, 'shots.js')]))
t = 0
for s in SHOTS: s['t'] = t * BAR; t += s['bars']; s['e'] = t * BAR
TITLE = SHOTS[-1]['t']; END = SHOTS[-1]['e'] + SHOTS[-1].get('tail', 0); N = round(END * A.fps); at = {s['id']: s for s in SHOTS}
# cards: name, first and last second
CARDS = [('land', .9, at['dawn']['e'] - .25), ('all', at['jets']['t'] + .1, at['strike']['e'] - .1), ('you', at['battle']['t'] + .5, at['battle']['e'] - .5)]
rng = np.random.default_rng(7)

# ------------------------------------------------------------------ sound
def ogg(f):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(np.float64)
BANK = {}
def bank(n):
    if n not in BANK:
        L = [ogg(f) for f in sorted(glob.glob(f'{CUT}/snd/{glob.escape(n)}.*.ogg'))]
        for f in sorted(glob.glob(f'{CUT}/snd/{n}.*.json')): r, d = json.load(open(f)); d = np.array(d); L.append(np.interp(np.arange(int(len(d) * SR / r)) * r / SR, np.arange(len(d)), d))
        BANK[n] = L
    return BANK[n]
def rate(x, r): return x if abs(r - 1) < .003 else np.interp(np.arange(int(len(x) / r)) * r, np.arange(len(x)), x)
def low(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 4), len(x))
def horn(sec):     # the game's own alert (src/audio.js): two horns a minor third apart whose sweep opens and closes
    t = np.arange(int(sec * SR)) / SR; out = np.zeros((len(t), 2)); tri = lambda q: 2 * np.abs(2 * ((q + .25) % 1) - 1) - 1
    for f, lag, lv, pan in ((430, 0, .6, .35), (511, 1.7, .4, .65)):
        c = -500 + 520 * -tri(np.maximum(0, t + .9 - lag * .3) / 4.2); ph = np.cumsum(f * 2 ** (c / 1200)) / SR; o = sum(np.sin(2 * np.pi * ph * k) / k for k in range(1, 9)); out += (o * lv)[:, None] * [1 - pan, pan]
    out = np.stack([low(out[:, i], 1700) for i in (0, 1)], 1) * (1 + .1 * np.sin(2 * np.pi * 5.3 * t))[:, None]; env = np.minimum(1, t / .5) * np.minimum(1, (sec - t) / .8); return out * env[:, None]
def sound():
    n = int((END + .2) * SR); fx = np.zeros((n, 2)); amb = np.zeros((n, 2)); mus = np.zeros((n, 2))
    def put(bus, x, t0, g=1, pan=0, cut=None, fade=.3, fin=0):
        x = x if x.ndim == 2 else x[:, None] * [math.cos((pan + 1) * math.pi / 4) * 1.2, math.sin((pan + 1) * math.pi / 4) * 1.2]; x = x * g
        if fin: k = min(len(x), int(fin * SR)); x[:k] *= np.linspace(0, 1, k)[:, None]
        if cut is not None:
            m = int((cut - t0 + fade) * SR)
            if m <= 0: return
            if m < len(x): x = x[:m]; k = min(m, int(fade * SR)); x[-k:] *= np.linspace(1, 0, k)[:, None]
        i = int(t0 * SR)
        if i < 0: x = x[-i:]; i = 0
        x = x[:n - i]; bus[i:i + len(x)] += x
    def loop(name, t0, t1, g, fi=.4, fo=.5):
        x = bank(name)[0]; m = int((t1 - t0 + fo) * SR); y = np.tile(x, m // len(x) + 1)[:m]; put(amb, y, t0, g, 0, t1, fo, fi)
    KEEP = {'explosion_s', 'explosion_m', 'explosion_l', 'collapse', 'intercept', 'bomb', 'cannon', 'artillery'}      # these ring on over the cut
    GAIN = {'siren': 0, 'ready': 0, 'explosion_l': 1.15, 'explosion_m': .8, 'explosion_s': .4, 'intercept': .75, 'interceptor': .55, 'rocket': .6, 'cannon': .85, 'artillery': .95, 'jet': .9, 'laser': .9, 'collapse': .7, 'drone': 1, 'missile': .6, 'heli': .9, 'tank': .8, 'bomb': 1, 'mg': .35, 'rifle': .3, 'autocannon': .4}
    for s in SHOTS:
        f = f"{A.dir}/{s['id']}/sound.json"
        if not os.path.exists(f): print('no sound for', s['id']); continue
        last = {}
        for t, name, x, z, g, px, py, pz, qx, qy, qz in json.load(open(f)):
            if name == 'siren': put(fx, horn(3.4), s['t'] + t, .3); continue
            if t < -.35 and name not in ('drone', 'tank', 'heli', 'jet') or t > s['bars'] * BAR or name not in GAIN: continue
            if t - last.get(name, -9) < (.05 if name in ('interceptor', 'intercept', 'cannon', 'artillery', 'rocket') else .09): continue
            last[name] = t; d = math.hypot(x - px, z - pz); a = math.atan2(x - px, z - pz) - math.atan2(qx - px, qz - pz); far = d > 85 and bank(name + '~'); v = bank(name + '~') if far else bank(name)
            if not v: continue
            y = rate(v[rng.integers(len(v))], rng.uniform(.93, 1.07)); g2 = GAIN[name] * min(1.5, g) / (1 + (d / 70) ** 1.4) * (1.7 if far else 1); delay = min(.25, d / 700)
            put(fx, y, s['t'] + t + delay, g2, -math.sin(a) * .7, None if name in KEEP else s['e'], .35, .15 if t < 0 else 0)
    S = lambda k: (at[k]['t'], at[k]['e'])
    loop('amb_sea', 0, S('dawn')[1], .55, 1.5); put(amb, bank('_bird')[0], .6, .12, -.4); put(amb, bank('_bird')[1], 2.6, .1, .5); loop('amb_wind', *S('wake'), .3); put(amb, bank('_bird')[2], S('wake')[0] + .3, .14, .4); loop('truck', *S('wake'), .22); loop('tank', *S('wake'), .3)
    loop('amb_night', S('dome1')[0], S('inter')[1], .25); loop('amb_wind', S('refuel')[0], S('mount')[1], .45); loop('amb_desert', S('drones')[0], S('laser')[1], .3); loop('uav', *S('drones'), .5, .15, .25); loop('uav', *S('laser'), .25, .1, .3); loop('tank', *S('tanks'), .55, .05, .2); loop('amb_sea', *S('sea'), .5, .1, .3); loop('heli', *S('helis'), .7, .05, .3); loop('amb_sea', TITLE, END, .25, 1.5, 1)
    b = bank('battle_far'); [put(amb, b[i % len(b)], S('battle')[0] + i * .8, .5, (-1) ** i * .4) for i in range(6)]
    put(fx, bank('explosion_l')[0], at['inter']['t'], .75); put(fx, bank('explosion_l')[1], TITLE, 1.0); put(fx, rate(bank('explosion_l')[2], .6), TITLE, .9)
    # the score: bars of the game's "Watch" (0 to 6 and its last), all of "Siege", the last two of "Advance", and the theme again for the title
    M = np.fromfile(f'{CUT}/music.f32', np.float32).reshape(-1, 2).astype(np.float64); info = json.load(open(f'{CUT}/music.json')); r = info['rate']; k = np.arange(int(len(M) * SR / r)) * r / SR; M = np.stack([np.interp(k, np.arange(len(M)), M[:, i]) for i in (0, 1)], 1)
    B = lambda b: int((.05 + b * BAR) * SR); X = int(.012 * SR); pos = 0
    for a, c in ((0, 6), (7, 8), (40, 48), (14, 16), (16, 18.6)):
        x = M[max(0, B(a) - X):B(c) + X].copy(); w = np.linspace(0, 1, 2 * X)[:, None]
        if a: x[:2 * X] *= np.sqrt(w)
        x[-2 * X:] *= np.sqrt(1 - w); i = int(pos * BAR * SR) - (X if a else 0); x = x[:n - i]; mus[i:i + len(x)] += x; pos += c - a
    e = np.arange(n) / SR; mus *= np.clip((END - e) / 2.6, 0, 1)[:, None] ** 1.3
    if os.environ.get('STEMS'): print({k: [round(float(np.sqrt((b[int(s['t'] * SR):int(s['e'] * SR)] ** 2).mean())), 3) for s in SHOTS] for k, b in (('fx', fx), ('amb', amb), ('mus', mus))})
    mus *= .14 / np.sqrt((mus ** 2).mean()); amb *= .5; f = np.abs(fx).max(1); m = int(.03 * SR); env = np.convolve(f, np.ones(m) / m, 'same'); mus *= (1 - .38 * np.clip(env / .35, 0, 1))[:, None]   # the score makes room for loud effects
    mix = mus + fx * .62 + amb; mix = np.tanh(mix * 1.25) * .89; mix *= np.clip((END - e) / .9, 0, 1)[:, None]; mix[:int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))[:, None]
    import wave; w = wave.open(f'{CUT}/film.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()); w.close(); print('sound', round(END, 2), 's, peak', round(np.abs(mix).max(), 2))
sound()
if A.sound_only: sys.exit()

# ------------------------------------------------------------------ picture
def card(k):
    c = cv2.imread(f'{CUT}/cards/{k}.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; return cv2.resize(c, (W, H), interpolation=cv2.INTER_AREA)
C = {k: card(k) for k in [c[0] for c in CARDS] + ['title']}
def lay(im, c, a, zoom=1):
    if zoom != 1: c = cv2.warpAffine(c, np.float32([[zoom, 0, W / 2 * (1 - zoom)], [0, zoom, H / 2 * (1 - zoom)]]), (W, H), flags=cv2.INTER_LINEAR)
    k = c[..., 3:] * a; return im * (1 - k) + c[..., :3] * k
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); VIG = (1 - .2 * np.clip((np.hypot((xx / W - .5) * 1.05, (yy / H - .5) * .9) - .3) / .35, 0, 1) ** 2)[..., None]
smooth = lambda k: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, k)))
def picture(i):
    t = i / A.fps; s = next((s for s in SHOTS if round(s['t'] * A.fps) <= i < round(s['e'] * A.fps)), SHOTS[-1]); k = i - round(s['t'] * A.fps); f = f"{A.dir}/{s['id']}/{k:05d}.jpg"
    im = cv2.imread(f)
    if im is None: miss.append(f); L = sorted(glob.glob(f"{A.dir}/{s['id']}/*.jpg")); im = cv2.imread(L[-1]) if L else np.zeros((H, W, 3), np.uint8)
    if im.shape[1] != W: im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA if im.shape[1] > W else cv2.INTER_CUBIC)
    im = im.astype(np.float32) / 255 * VIG
    if s['id'] == 'title':
        q = smooth((t - TITLE - .15) / .8); b = cv2.GaussianBlur(cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), W / 700); im = im * (1 - q) + cv2.resize(b, (W, H)) * (.52 * q); a = smooth((t - TITLE - .1) / .45)
        if a > 0: im = lay(im, C['title'], a, 1.09 - .09 * (1 - (1 - min(1, (t - TITLE) / 1.2)) ** 3) + .004 * (t - TITLE))
    for n, a, b in CARDS:
        if a < t < b: im = lay(im, C[n], min(smooth((t - a) / .4), smooth((b - t) / .35)))
    for t0, g in ((at['inter']['t'], .5), (TITLE, .8)):
        if 0 <= t - t0 < .3: im = im + g * math.exp(-(t - t0) * 14)
    im = im * smooth(t / 1.1) * smooth((END - .15 - t) / 1.1); im = im + rng.normal(0, .0052, (H, W, 1)).astype(np.float32) * np.clip(im.mean(2, keepdims=True) * 14, 0, 1)
    o = np.zeros((FH, W, 3), np.uint8); y = (FH - H) // 2; o[y:y + H] = np.clip(im * 255 + .5, 0, 255).astype(np.uint8); return o
miss = []; mez = f'{CUT}/mezzanine.mkv'
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{FH}', '-r', str(A.fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', mez], stdin=subprocess.PIPE)
for i in range(N): p.stdin.write(picture(i).tobytes())
p.stdin.close(); p.wait(); print('pictures', N, 'missing', len(miss), miss[:4])
V = ['-c:v', 'libvpx-vp9', '-row-mt', '1', '-tile-columns', '2', '-g', '120', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']; T = ['-map', '0:v', '-map', '1:a', '-c:a', 'libopus', '-b:a', '160k']; I = ['ffmpeg', '-v', 'error', '-y', '-i', mez, '-i', f'{CUT}/film.wav']
if A.draft: subprocess.check_call(I + V + ['-b:v', '0', '-crf', '30', '-deadline', 'realtime', '-cpu-used', '6'] + T + [A.out])
else:
    R = ['-b:v', f'{A.rate}k', '-maxrate', f'{A.rate * 2}k', '-minrate', '0', '-passlogfile', f'{CUT}/vp9']; subprocess.check_call(I + V + R + ['-pass', '1', '-deadline', 'good', '-cpu-used', '4', '-an', '-map', '0:v', '-f', 'null', '-']); subprocess.check_call(I + V + R + ['-pass', '2', '-deadline', 'good', '-cpu-used', '2', '-auto-alt-ref', '1', '-lag-in-frames', '25'] + T + [A.out])
print(A.out, round(os.path.getsize(A.out) / 1e6, 1), 'MB')
