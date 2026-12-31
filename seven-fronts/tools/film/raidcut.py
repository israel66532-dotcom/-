#!/usr/bin/env python3
"""raidcut.py <raid.cjs out dir> <snd dir> <music file> <out.mp4> [fps]
Puts the pictures of raid.cjs together and mixes the sound from the game's own recordings (snd: *.ogg, unpacked from assets/audio/sounds.bin) at the
moments the film asked for them. Placeless sounds, as in the game, are heard in the middle; the wind and engine beds follow the shots."""
import glob, json, math, os, subprocess, sys, wave
import numpy as np
D, SND, MUS, OUT = sys.argv[1:5]; FPS = int(sys.argv[5]) if len(sys.argv) > 5 else 30; SR = 48000; J = json.load(open(D + '/sound.json')); at = {}; t = 0
for i, l in J['L']: at[i] = (t, t + round(l * FPS) / FPS); t = at[i][1]
END = t; n = int(END * SR); rng = np.random.default_rng(5)
def ogg(f, ch=1): x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float); return x.reshape(-1, ch)
bank = lambda k: [ogg(f) for f in sorted(glob.glob(f'{SND}/{glob.escape(k)}.*.ogg'))]
B = {}; fx = np.zeros((n, 2)); bed = np.zeros((n, 2))
def put(bus, x, t0, g): i = int(t0 * SR); x = x[:max(0, n - i)]; bus[i:i + len(x)] += x * g
GAIN = {'explosion_l': 1.15, 'explosion_m': .8, 'explosion_s': .6, 'jet': .9, 'collapse': .8, 'bomb': .9, 'metal': .7, 'click': .5, 'select': .35, 'uav': .3, 'heli': .3, 'drone': .3, 'laser': .3}; miss = set()
for s in J['log']:
    v = B.setdefault(s[1], bank(s[1]))
    if not v: miss.add(s[1]); continue
    put(fx, v[rng.integers(len(v))], s[0], GAIN.get(s[1], .6) * min(1.6, s[2]))
def loop(k, a, b, g):
    v = B.setdefault(k, bank(k))
    if not v: miss.add(k); return
    x = v[0]; m = int((b - a) * SR); y = np.tile(x, (m // len(x) + 1, 1))[:m].copy(); f = min(m // 2, int(.12 * SR)); y[:f] *= np.linspace(0, 1, f)[:, None]; y[-f:] *= np.linspace(1, 0, f)[:, None]; put(bed, y, a, g)
for i in (2, 3, 4, 6, 9): loop('amb_wind', *at[i], .5)
for i in (1, 5, 8): loop('amb_night', *at[i], .35)
for i in (2, 3): loop('uav', *at[i], .22)
loop('uav', *at[7], .16)
m = ogg(MUS, 2); m = m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0))); m = m * (.085 / max(1e-6, np.sqrt((m ** 2).mean())))
e = np.arange(n) / SR; hush = np.ones(n); a, b = at[7]; k = (e > b - .5) & (e < b + .2); hush[k] = np.clip(1 - (e[k] - (b - .5)) / .12, .25, 1)    # nearly silent before the hit, until its sound arrives
env = np.convolve(np.abs(fx).max(1), np.ones(1440) / 1440, 'same'); mix = (m * (1 - .4 * np.clip(env / .35, 0, 1))[:, None] + fx * .62 + bed * .5) * hush[:, None]; mix = np.tanh(mix * 1.25) * .89 * np.clip((END - e) / .6, 0, 1)[:, None] * np.clip(e / .05, 0, 1)[:, None]
w = wave.open(D + '/mix.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()); w.close(); print('sound', round(END, 2), 's, peak', round(float(np.abs(mix).max()), 2), 'not in the bank:', sorted(miss) or 'none')
L = [f'{D}/{i}/{k:04d}.jpg' for i, l in J['L'] for k in range(round(l * FPS))]; gone = [f for f in L if not os.path.exists(f)]; print(len(L), 'pictures, missing', len(gone), gone[:3])
if gone: sys.exit(1)
open(D + '/list.txt', 'w').write(''.join(f"file '{os.path.abspath(f)}'\nduration {1 / FPS:.6f}\n" for f in L))
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-r', str(FPS), '-f', 'concat', '-safe', '0', '-i', D + '/list.txt', '-i', D + '/mix.wav', '-r', str(FPS), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '7M', '-bufsize', '14M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT]); print(OUT, round(os.path.getsize(OUT) / 1e6, 1), 'MB')
