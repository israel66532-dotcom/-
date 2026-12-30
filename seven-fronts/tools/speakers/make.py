"""From takes to clips: chooses the clearest take, treats the sound of each speaker, times the subtitles, renders and writes the manifest.
python make.py <work dir> <repo> sound|render|manifest|all [ids]      (work: voice/, hear.json, r/, st/)"""
import sys, os, re, json, math, subprocess, numpy as np, soundfile as sf, pyloudnorm; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.signal import butter, sosfilt, fftconvolve; from lines import L, SCENE, WALL, BULLETIN, WHO; import align
work, repo, what = sys.argv[1:4]; only = sys.argv[4:]; SR = 48000; OUT = f'{repo}/assets/speakers'; os.makedirs(OUT, exist_ok=True); os.makedirs(f'{work}/snd', exist_ok=True)
# semitones, band, room (seconds, share), drive, presence in dB
TONE = {'pm': (-.6, 70, 15000, .30, .07, 1.0, 1.5), 'usa': (-1.2, 70, 14000, .34, .08, 1.0, 1.5), 'spox': (0, 110, 14000, .38, .09, 1.0, 1), 'ops': (-.4, 190, 6800, .22, .05, 1.8, 3), 'anchor': (0, 110, 15500, .16, .035, 1.1, 2), 'man': (-.4, 80, 15500, .16, .035, 1.1, 1.5), 'field': (0, 120, 12500, .10, .015, 1.25, 2), 'arab': (0, 90, 15000, .18, .04, 1.1, 1.5), 'enemy': (-2.6, 95, 5600, .7, .16, 2.2, 1.5)}
def treat(a, sr, who, seed):
    st, lo, hi, room, mix, drive, pres = TONE[who]; rng = np.random.default_rng(seed); k = 2 ** (st / 12)
    f = f'asetrate={int(sr * k)},aresample={SR},atempo={1 / k:.6f}' if st else f'aresample={SR}'
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', f, '-f', 'f32le', '-'], input=a.astype('f4').tobytes(), capture_output=True, check=True).stdout, 'f4').astype('f8')
    a = sosfilt(butter(3, lo, 'hp', fs=SR, output='sos'), a); a = sosfilt(butter(4, hi, 'lp', fs=SR, output='sos'), a); a += sosfilt(butter(2, (2200, 4800), 'bp', fs=SR, output='sos'), a) * (10 ** (pres / 20) - 1)
    e = np.sqrt(np.convolve(a ** 2, np.ones(1440) / 1440, 'same')) + 1e-6; r = np.percentile(e, 80); g = np.where(e > r * .5, (e / (r * .5)) ** -.35, 1); a = a * g / (np.abs(a * g).max() + 1e-9) * .8; a = np.tanh(a * drive) / math.tanh(drive)
    n = int(room * SR); ir = rng.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 6)); ir = sosfilt(butter(2, (250, 5200), 'bp', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum()); ir[:int(.006 * SR)] = 0; a = np.append(a, np.zeros(int(.30 * SR))); a = a + fftconvolve(a, ir)[:len(a)] * mix * 2.2
    if who in ('enemy', 'ops'): nz = sosfilt(butter(2, (300, 4000), 'bp', fs=SR, output='sos'), rng.normal(0, 1, len(a))); a = a + nz * (.006 if who == 'enemy' else .0035)
    if who == 'enemy': a += np.sin(np.arange(len(a)) / SR * math.tau * 50) * .004
    for _ in range(3): a = a * 10 ** ((-18 - pyloudnorm.Meter(SR).integrated_loudness(a)) / 20); a = np.where(np.abs(a) > .7, np.sign(a) * (.7 + .22 * np.tanh((np.abs(a) - .7) / .22)), a)
    m = int(.03 * SR); a[:m] *= np.linspace(0, 1, m); m = int(.18 * SR); a[-m:] *= np.linspace(1, 0, m); return a
def sting(n):
    """own opening sound: a low hit, a sweep of air with the beam, three plucked notes"""
    t = np.arange(n) / SR; rng = np.random.default_rng(5); a = .55 * np.sin(math.tau * (52 * t + 26 * (1 - np.exp(-t * 14)) / 14 * 2)) * np.exp(-t * 5); w = sosfilt(butter(2, (500, 6500), 'bp', fs=SR, output='sos'), rng.normal(0, 1, n)); a += w * .20 * np.exp(-((t - .52) / .24) ** 2) + w * .28 * np.exp(-((t - 1.24) / .10) ** 2)
    for t0, f, g in ((.10, 293.66, .30), (.34, 440.0, .30), (.58, 392.0, .20), (.58, 587.33, .34)):
        u = np.maximum(t - t0, 0); on = (t >= t0) * np.minimum(1, u / .004); a += g * on * np.exp(-u * 3.6) * (np.sin(math.tau * f * u) + .45 * np.sin(math.tau * 2 * f * u) * np.exp(-u * 6) + .25 * np.sin(math.tau * 3 * f * u) * np.exp(-u * 10) + .3 * np.sin(math.tau * f / 2 * u))
    m = int(.12 * SR); a[-m:] *= np.linspace(1, 0, m); return a / np.abs(a).max() * .42
def best(id):
    H = json.load(open(f'{work}/hear.json')); c = sorted((v['cer'], k) for k, v in H.items() if re.fullmatch(re.escape(id) + r'\.\d+', k)); lo = c[0][0]; c = [k for e, k in c if e <= lo + .002]; return sorted(c, key=lambda k: H[k]['dur'])[len(c) // 2]
has = lambda id: any(k.startswith(id + '.') for k in json.load(open(f'{work}/hear.json')))
LEAD = .12; OPEN = 36
if what in ('sound', 'all'):
    align.main(f'{work}/voice', f'{work}/al.json', {best(l[0]) for l in L if has(l[0])}); AL = json.load(open(f'{work}/al.json')); ipa = json.load(open(f'{work}/voice/ipa.json')); I = json.load(open(f'{work}/info.json')) if os.path.exists(f'{work}/info.json') else {}
    for i, (id, ev, who, text, sub, when) in enumerate(L):
        if only and id not in only or not has(id): continue
        k = best(id); a, sr = sf.read(f'{work}/voice/{k}.wav'); al = AL[k]; t0 = max(0, al[0][2] - LEAD); t1 = min(len(a) / sr, al[-1][3] + .12); a = a[int(t0 * sr):int(t1 * sr)]; al = [[q, s, round(x - t0, 3), round(y - t0, 3)] for q, s, x, y in al]
        a = treat(a, sr, who, i)
        if id == 'nb_demo' and os.path.exists(f'{work}/pack/demo.wav'): bed, _ = sf.read(f'{work}/pack/demo.wav'); bed = np.resize(bed if bed.ndim == 1 else bed.mean(1), len(a)); m = int(.4 * SR); bed[:m] *= np.linspace(0, 1, m); a = a + sosfilt(butter(2, 3000, 'lp', fs=SR, output='sos'), bed) * .16       # the crowd behind the reporter
        T0 = OPEN / 25 if id in BULLETIN else 0
        if T0: a = np.concatenate([sting(int(T0 * SR)), a]); al = [[q, s, round(x + T0, 3), round(y + T0, 3)] for q, s, x, y in al]
        sf.write(f'{work}/snd/{id}.wav', a, SR); sen = [s for s in re.split(r'(?<=[.!?])\s+', ipa[id]) if align.phones(s)]; txt = re.split(r'(?<=[.!?])\s+', sub or text); st, n = [], 0
        for s in sen: st.append(al[min(n, len(al) - 1)][2]); n += len(align.phones(s))
        cues = [[round(max(0, st[min(j, len(st) - 1)] - .12), 2), s] for j, s in enumerate(txt)]; cues[0][0] = 0 if not T0 else T0; j = 0
        while j < len(cues) - 1:                       # very short sentences share a line
            if len(cues[j][1]) + len(cues[j + 1][1]) < 46: cues[j][1] += ' ' + cues.pop(j + 1)[1]
            else: j += 1
        if T0: cues.insert(0, [0, ''])
        I[id] = dict(take=k, al=al, cues=cues, dur=round(len(a) / SR, 2)); print(id, k, I[id]['dur'], cues)
    json.dump(I, open(f'{work}/info.json', 'w'), ensure_ascii=False)
if what in ('render', 'all'):
    import anim; I = json.load(open(f'{work}/info.json'))
    for id, ev, who, *_ in L:
        if only and id not in only and who not in only: continue
        anim.render(f'{work}/r', f'{work}/st', {id: I[id]['al']}, f'{work}/snd/{id}.wav', id, who, f'{OUT}/{id}.webm', scene=SCENE.get(id), wall=WALL.get(id), bulletin=id in BULLETIN); print(id, os.path.getsize(f'{OUT}/{id}.webm') // 1000, 'KB', flush=True)
if what in ('manifest', 'render', 'all'):
    I = json.load(open(f'{work}/info.json')); C = []
    for id, ev, who, text, sub, when in L:
        if os.path.exists(f'{OUT}/{id}.webm') and id in I: c = dict(id=id, ev=ev, who=who, dur=I[id]['dur'], subs=I[id]['cues']); c |= {'when': when} if when else {}; c |= {'head': BULLETIN[id]} if id in BULLETIN else {}; C.append(c)
    json.dump(dict(who={k: {q: v[q] for q in ('name', 'role', 'place', 'tr') if q in v} for k, v in WHO.items()}, clips=C), open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=0); print(len(C), 'clips', sum(os.path.getsize(f'{OUT}/{c["id"]}.webm') for c in C) / 1e6, 'MB')
