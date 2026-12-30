"""The music of the film: 'Goliath' by Scott Buckley (CC BY 4.0, public/CREDITS.txt [Opening film]), cut to the picture.
The piece runs at 102.84 beats a minute, the film is cut to 104: played 1.1 % faster, every bar line of the piece falls on a cut."""
import subprocess
import numpy as np
BAR = 240 / 104; BEAT1, PIECE = .94, 4 * 60 / 102.84      # first bar line of the piece and length of its bar, in seconds
# film bar, piece bar at that moment. Pieces join on beats: quiet pulse with a stop at the siren (film bar 3), the slam at the rockets (4),
# the strongest entry at the interceptions (7), the last chorus from the jets on; its final chord falls on the title (17) and rings out.
PARTS = [(0, 13), (3.75, 19.75), (7, 52), (11, 146)]
def piece(src, n, sr=48000):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '2', '-af', f'aresample=192000,asetrate={round(192000 * PIECE / BAR)},aresample={sr}', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
    out = np.zeros((n, 2)); X = int(.02 * sr); s = lambda k: int(((BEAT1 + k * PIECE) * BAR / PIECE - .012) * sr)     # a hair early: the attack belongs to the new part
    for i, (f, k) in enumerate(PARTS):
        a = int(f * BAR * sr - .012 * sr); b = int(PARTS[i + 1][0] * BAR * sr - .012 * sr) if i + 1 < len(PARTS) else n - X
        lo, hi = max(0, a - X), min(n, b + X); y = x[s(k) + lo - a:s(k) + hi - a].copy(); hi = lo + len(y)
        if i: y[:2 * X] *= np.sin(np.linspace(0, np.pi / 2, 2 * X))[:, None]
        if i + 1 < len(PARTS): y[-2 * X:] *= np.cos(np.linspace(0, np.pi / 2, 2 * X))[:, None]
        out[lo:hi] += y
    e = np.arange(n) / sr; return out * np.clip(e / 3, .15, 1)[:, None] * np.clip(e / .3, 0, 1)[:, None]
