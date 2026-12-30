"""Voices of the street: people, running steps, the crowd of the demonstration -> assets/speakers/street.bin and street.json (Ogg Opus, mono).
python street.py chant <blue dir> <out dir>             the call "meri ezrahi" and "hey" in many blended voices
python street.py pack <street takes> <hear.json> <chant dir> <speaker takes> <repo> <work>"""
import sys, os, re, json, glob, math, subprocess, numpy as np, soundfile as sf; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from lines import S
SR = 48000; BEAT = 60 / 106; BAR = 4 * BEAT; BARS = 12
MEN, WOMEN = ['adam', 'ariel', 'daniel', 'david', 'ethan', 'jonathan', 'michael'], ['emma', 'lily', 'maya', 'noa', 'sara', 'shira', 'tamar', 'yael']
if sys.argv[1] == 'chant':
    blue, out = sys.argv[2:4]; os.makedirs(out, exist_ok=True); sys.argv = ['voice', blue, out]; import voice
    from blue_onnx import BlueTTS; tts = BlueTTS(f'{blue}/onnx', f'{blue}/voices/adam.json', precision='fp32', renikud_path=f'{blue}/renikud/model.onnx'); rng = np.random.default_rng(5)
    for i in range(22):
        g = MEN if i % 2 else WOMEN; a, b = rng.choice(g, 2, replace=False); w = float(rng.uniform(.45, .75)); st = voice.style({a: w, b: 1 - w})
        for n, p, sp in (('meri', 'mˈeʁi ʔezʁaχˈi!', 1.0), ('hey', 'hˈej!', .8)): np.random.seed(i); x, sr = tts.synthesize(p, lang='he', style=st, speed=sp, text_is_phonemes=True, total_step=10); sf.write(f'{out}/{n}.{i}.wav', x, sr)
        print(i, a, b, flush=True)
    sys.exit()
takes, hear, chant, spoken, repo, work = sys.argv[2:8]; rng = np.random.default_rng(11); os.makedirs(work, exist_ok=True)
bp = lambda a, lo, hi, o=2: sosfilt(butter(o, (lo, hi), 'bp', fs=SR, output='sos'), a)
def ff(a, f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f, '-f', 'f32le', '-'], input=a.astype('f4').tobytes(), capture_output=True, check=True).stdout, 'f4').astype('f8')
def load(f): a, sr = sf.read(f); a = resample_poly(a, 160, 147) if sr == 44100 else a; e = np.sqrt(np.convolve(a ** 2, np.ones(960) / 960, 'same')); k = np.where(e > e.max() * .06)[0]; return a[max(0, k[0] - 700):k[-1] + 1500]
def shift(a, semi, tempo=1): k = 2 ** (semi / 12); return ff(a, f'asetrate={int(SR * k)},aresample={SR},atempo={tempo / k:.5f}')
def level(a, rms): e = np.sqrt((a[np.abs(a) > np.abs(a).max() * .05] ** 2).mean()); return a * rms / e
def room(a, s, mix, seed=1): n = int(s * SR); r = np.random.default_rng(seed); ir = bp(r.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 6)), 250, 4500); ir /= np.sqrt((ir ** 2).sum()); return np.append(a, np.zeros(n // 2)) + fftconvolve(np.append(a, np.zeros(n // 2)), ir)[:len(a) + n // 2] * mix
def lim(a, p=.8): return np.where(np.abs(a) > p * .8, np.sign(a) * (p * .8 + p * .2 * np.tanh((np.abs(a) - p * .8) / (p * .2))), a)
out, bank, blob = {}, {}, b''
def add(name, a, kbps, loop=None):
    global blob; m = int(.01 * SR)
    if not loop: a[:m] *= np.linspace(0, 1, m); a[-m * 4:] *= np.linspace(1, 0, m * 4)
    sf.write(f'{work}/{name}.wav', a, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{work}/{name}.wav', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-application', 'audio', '-map_metadata', '-1', f'{work}/{name}.ogg'], check=True); d = open(f'{work}/{name}.ogg', 'rb').read(); bank[name] = [len(blob), len(d)] + (list(loop) if loop else []); blob += d
# ---- people
H = json.load(open(hear)); lines = {}
for i, (id, place, mix, speed, semi, text) in enumerate(S):
    c = sorted((v['cer'], k) for k, v in H.items() if re.fullmatch(re.escape(id) + r'\.\d', k)); k = c[0][1]; a = shift(load(f'{takes}/{k}.wav'), semi); a = bp(a, 130, 9000); a = level(a, .15); far = {'alert': (.7, .16), 'market': (.35, .10)}.get(place, (.3, .07)); a = lim(room(a, *far, seed=i)); add(id, a, 40); lines[id] = dict(k=place, t=text); print(id, k, c[0][0], round(len(a) / SR, 2), len(blob))
# ---- running: several people on asphalt, each with an own pace
def steps(sec, n):
    a = np.zeros(int(sec * SR))
    for j in range(n):
        t = rng.uniform(0, .35); pace = rng.uniform(.29, .37); g0 = rng.uniform(.4, 1); hue = rng.uniform(.7, 1.4); come = rng.uniform(-.2, 1.2) * sec
        while t < sec - .15:
            m = int(.11 * SR); x = np.arange(m) / SR; heel = np.sin(math.tau * (95 * hue) * x * (1 - x * 2.5)) * np.exp(-x * 60) * .8; grit = bp(rng.normal(0, 1, m), 700 * hue, 5200) * np.exp(-x * rng.uniform(38, 60)) * .55; k = int((t + rng.normal(0, .012)) * SR); k = max(0, k); s = heel + grit; e = min(m, len(a) - k); a[k:k + e] += s[:e] * g0 * rng.uniform(.6, 1) * math.exp(-((t - come) / (sec * .45)) ** 2); t += pace
    return a
for q in (1, 2): a = steps(4.2, 6); a = room(a, .3, .12, q); add(f'run_{q}', lim(level(a, .12), .7), 36)
# ---- the demonstration: a loop of 12 bars, cut exactly on the bar (a piece before and after hides the seam of the coding)
N = int(round(BAR * BARS * SR)); L = np.zeros(N)
def put(a, t, g=1): k = (np.arange(len(a)) + int(t * SR)) % N; np.add.at(L, k, a * g)
def fit(a, sec): return ff(a, f'atempo={max(.6, min(1.9, len(a) / SR / sec)):.5f}')
V = [load(f) for f in sorted(glob.glob(f'{chant}/meri.*.wav'))]; Y = [load(f) for f in sorted(glob.glob(f'{chant}/hey.*.wav'))]; crowd = []
for i, a in enumerate(V):
    for r in range(2): b = fit(shift(a, rng.uniform(-1.6, 1.8) + r * .7), BEAT * 2.75 * rng.uniform(.96, 1.05)); crowd.append(level(bp(b, 160, 7000), .03) * rng.uniform(.5, 1.1))
def shout(bar, g=1):
    for b in crowd: put(b, bar * BAR + max(-.05, rng.normal(.02, .018)), g * rng.uniform(.75, 1.1))
for bar in (0, 1, 2, 3, 5, 7): shout(bar)
lead = fit(shift(V[1], .8), BEAT * 2.7); lead = np.tanh(bp(lead, 480, 3300, 3) * 9) * .05; lead = room(lead, .5, .25, 9)          # through a megaphone
for bar in (4, 6): put(lead, bar * BAR, 2.6)
for i, a in enumerate(Y): put(level(bp(shift(a, rng.uniform(-1, 2.5)), 180, 7000), .028), 8 * BAR + abs(rng.normal(0, .12)), rng.uniform(.4, 1))
talk = [load(f) for f in sorted(glob.glob(f'{spoken}/*.1.wav') + glob.glob(f'{takes}/*.0.wav')) if not os.path.basename(f).startswith(('ar_', 'threat', 'lose', 'base', 'alert'))]
for j in range(110): a = talk[rng.integers(len(talk))]; put(level(bp(shift(a, rng.uniform(-2.5, 2.5)), 180, 2900), .014), rng.uniform(0, N / SR), rng.uniform(.4, 1.1))
def hit(f, d, nz, g): m = int(.5 * SR); x = np.arange(m) / SR; return (np.sin(math.tau * (f * x + f * .35 * (1 - np.exp(-x * 28)) / 28 * 6)) * np.exp(-x * d) + bp(rng.normal(0, 1, m), 900, 6000) * np.exp(-x * 70) * nz) * g
for bar in range(BARS):
    for b, k in ((0, 'D'), (.75, 't'), (1, 't'), (1.5, 'D'), (2, 'D'), (2.75, 't'), (3, 't'), (3.5, 't')):
        for who in range(2): x = hit(74 + who * 9, 9, .25, .085) if k == 'D' else hit(205 + who * 30, 24, .8, .045); put(x, (bar * 4 + b) * BEAT + rng.normal(0, .006) + who * .011, rng.uniform(.75, 1.05) * (.9 if bar < 8 else 1.5))
    for b in (1, 3):
        for j in range(16): m = int(.05 * SR); x = np.arange(m) / SR; put(bp(rng.normal(0, 1, m), rng.uniform(800, 1500), 5000) * np.exp(-x * 110) * .022, (bar * 4 + b) * BEAT + rng.normal(0, .022) + .02, rng.uniform(.3, 1))
n = int(.9 * SR); ir = bp(rng.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 6)), 200, 4200); ir /= np.sqrt((ir ** 2).sum()); wet = fftconvolve(np.concatenate([L[-n:], L]), ir)[n:n + N]; L = L + wet * .30; L = lim(L / np.percentile(np.abs(L), 99.7) * .62, .85)
P = int(.25 * SR); add('demo', np.concatenate([L[-P:], L, L[:P]]), 56, (round(P / SR, 5), round((P + N) / SR, 5)))
chants = [[round(.25 + b * BAR, 2), round(.25 + b * BAR + BEAT * 3.2, 2)] for b in (0, 2, 4, 6)]; chants[0][1] = round(.25 + BAR * 1 + BEAT * 3, 2)
open(f'{repo}/assets/speakers/street.bin', 'wb').write(blob); json.dump(dict(at=bank, lines=lines, chant=chants), open(f'{repo}/assets/speakers/street.json', 'w'), ensure_ascii=False, indent=0); print(len(blob) // 1000, 'KB')
