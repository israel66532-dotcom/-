#!/usr/bin/env python3
"""resound.py <film.webm with the old score> <music.f32 of music.cjs> <goliath.mp3> <out.webm>
Gives a finished film another music without the work files of its shots: undoes the last steps of cut.py, subtracts the old score, which
music.cjs makes again sample for sample, and mixes the new piece under what is left (effects and ambience). The picture is copied bit for bit."""
import json, os, subprocess, sys, wave
import numpy as np
from goliath import piece, BAR
film, old, src, out = sys.argv[1:5]; SR = 48000; END = 19 * BAR + 1.6; n = int((END + .2) * SR); e = np.arange(n) / SR
X = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', film, '-map', '0:a', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
X = np.concatenate([X, np.zeros((max(0, n - len(X)), 2))])[:n]
# the old score exactly as cut.py laid it
M = np.fromfile(old, np.float32).reshape(-1, 2).astype(np.float64); r = json.load(open(os.path.splitext(old)[0] + '.json'))['rate']; k = np.arange(int(len(M) * SR / r)) * r / SR; M = np.stack([np.interp(k, np.arange(len(M)), M[:, i]) for i in (0, 1)], 1); mus = np.zeros((n, 2))
B = lambda b: int((.05 + b * BAR) * SR); x0 = int(.012 * SR); pos = 0
for a, c in ((0, 6), (7, 8), (40, 48), (14, 16), (16, 18.6)):
    x = M[max(0, B(a) - x0):B(c) + x0].copy(); w = np.linspace(0, 1, 2 * x0)[:, None]
    if a: x[:2 * x0] *= np.sqrt(w)
    x[-2 * x0:] *= np.sqrt(1 - w); i = int(pos * BAR * SR) - (x0 if a else 0); x = x[:n - i]; mus[i:i + len(x)] += x; pos += c - a
mus *= np.clip((END - e) / 2.6, 0, 1)[:, None] ** 1.3; mus *= .14 / np.sqrt((mus ** 2).mean())
fade = np.clip((END - e) / .9, 0, 1); pre = np.arctanh(np.clip(X / .89 / np.maximum(fade, .05)[:, None], -.995, .995)) / 1.25
f = np.fft.irfft(np.fft.rfft(pre[:, 0], 2 * n) * np.conj(np.fft.rfft(mus[:, 0], 2 * n))); lag = int(np.argmax(f)); lag -= 2 * n if lag > n else 0; print('lag of the old score', lag, 'samples')
mus = np.roll(mus, lag, 0); m = int(.03 * SR); box = np.ones(m) / m
duck = lambda fx: (1 - .38 * np.clip(np.convolve(np.abs(fx).max(1), box, 'same') / .35, 0, 1))[:, None]
g = np.ones((n, 1))
for i in range(60): g = .5 * g + .5 * duck((pre - mus * g) / .62)
rest = pre - mus * g; c = lambda a, b: float((a * b).sum() / np.sqrt((a ** 2).sum() * (b ** 2).sum())); rms = lambda a: float(np.sqrt((a ** 2).mean()))
print('level of the old score', round(rms(mus * g), 3), 'rest', round(rms(rest), 3), 'likeness to the old score: before', round(c(pre, mus), 3), 'after', round(c(rest, mus), 4))
for a, b in ((0, 4.6), (4.6, 6.9), (6.9, 9.2), (16, 19.6), (34.6, 39.2), (40, 44)): q = slice(int(a * SR), int(b * SR)); print(f'  {a}-{b} s: old score {rms((mus * g)[q]):.3f} rest {rms(rest[q]):.3f} likeness {c(rest[q], mus[q]):.3f}')
new = piece(src, n); new *= .14 / np.sqrt((new ** 2).mean())
wav = lambda p, y: (lambda w: (w.setnchannels(2), w.setsampwidth(2), w.setframerate(SR), w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()), w.close()))(wave.open(p, 'wb'))
level = float(os.environ.get('LEVEL', 1)); mix = new * level * duck(rest / .62) + rest; mix = np.tanh(mix * 1.25) * .89 * fade[:, None]; mix[:int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))[:, None]
d = os.path.dirname(out) or '.'; wav(d + '/film.wav', mix); wav(d + '/rest.wav', rest); wav(d + '/new.wav', new)
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', film, '-i', d + '/film.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'libopus', '-b:a', '160k', '-t', '45.654', out]); print(out)
