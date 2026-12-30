"""Phoneme times: a small HMM aligner trained on our own clips (flat start, the reading is known exactly).
python align.py <voice dir> <out.json>   ->  { clip: [[phoneme, stressed, t0, t1], ...] }"""
import sys, os, re, json, glob, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from scipy.fft import dct
HOP = 160
def feats(path):
    a, sr = sf.read(path); a = resample_poly(a, 160, 441) if sr == 44100 else resample_poly(a, 2, 3); a = a / (np.sqrt((a ** 2).mean()) + 1e-9) * .05; a = np.append(a[0], a[1:] - .95 * a[:-1]); n = (len(a) - 400) // HOP
    F = np.lib.stride_tricks.sliding_window_view(a, 400)[::HOP][:n] * np.hamming(400); S = np.abs(np.fft.rfft(F, 512)) ** 2
    mel = lambda f: 2595 * np.log10(1 + f / 700); pts = 700 * (10 ** (np.linspace(mel(60), mel(7800), 34) / 2595) - 1); b = pts / 16000 * 512; k = np.arange(257); fb = np.maximum(0, np.minimum((k - b[:-2, None]) / (b[1:-1] - b[:-2])[:, None], (b[2:, None] - k) / (b[2:] - b[1:-1])[:, None]))
    c = dct(np.log(S @ fb.T + 1e-7), norm='ortho')[:, :13]; c0 = c[:, 0].copy(); c -= c.mean(0); c[:, 0] = c0 - np.percentile(c0, 95); d = np.gradient(c, axis=0); return np.hstack([c, d * 2.5])
TWO = {'tʃ', 'dʒ', 'aɪ', 'eɪ', 'oʊ', 'aʊ', 'ɔɪ'}
def phones(p):
    """[[symbol, stressed, word], ...]"""
    out = []; p = re.sub(r'<[^>]+>', '', p).replace('ː', '').replace('ˌ', '')
    for w, word in enumerate(re.findall(r"[^\s.,!?:;\"'-]+", p)):
        i, s = 0, 0
        while i < len(word):
            if word[i] == 'ˈ': s = 1; i += 1; continue
            q = word[i:i + 2]
            if q in TWO: n = 2
            elif q == 'ts': n = 2
            else: q = word[i]; n = 1
            i += n; q = {'ʦ': 'ts', 'ʧ': 'tʃ', 'ʤ': 'dʒ', 'g': 'ɡ', 'r': 'ɹ', 'ɚ': 'ɝ'}.get(q, q)
            v = q[0] in 'aeiouɑæʌəɛɪɔʊɝɜ'; out.append([q, int(s and v), w]); s = 0 if v else s
    return out
def states(ph):
    """[(symbol, part)], optional silence between words"""
    S = [('sil', 0, -1)]; last = None
    for i, (q, s, w) in enumerate(ph):
        if last is not None and w != last: S.append(('sil', 0, -1))
        last = w; S += [(q, 0, i), (q, 1, i)]
    return S + [('sil', 0, -1)]
def viterbi(X, S, G, skip=-2.0):
    mu = np.array([G[s[:2]][0] for s in S]); iv = 1 / np.array([G[s[:2]][1] for s in S]); L = -.5 * (((X[:, None] - mu) ** 2 * iv).sum(-1) - np.log(iv).sum(-1)); T, N = L.shape
    opt = np.array([s[0] == 'sil' for s in S]); D = np.full(N, -1e18); D[0] = L[0, 0]; D[1] = L[0, 1]; B = np.zeros((T, N), 'i4')
    for t in range(1, T):
        c = np.stack([D, np.append(-1e18, D[:-1]), np.append([-1e18, -1e18], np.where(opt[1:-1], D[:-2], -1e18))]); k = c.argmax(0); D = c[k, np.arange(N)] + L[t]; B[t] = k
    j = N - 1 if D[-1] > D[-2] else N - 2; P = np.zeros(T, 'i4')
    for t in range(T - 1, -1, -1): P[t] = j; j -= B[t, j]
    return P
def main(src, out, take=None):
    ipa = json.load(open(f'{src}/ipa.json')); U = []
    for f in sorted(glob.glob(f'{src}/*.wav')):
        id = os.path.basename(f)[:-4]; k = re.sub(r'\.\d+$', '', id)
        if k in ipa and (take is None or id in take): ph = phones(ipa[k]); U.append((id, feats(f), ph, states(ph)))
    seg = []
    for id, X, ph, S in U:                              # flat start: silence where it is quiet, the rest shared evenly
        q = X[:, 0] < -9; T = len(X); a = next((t for t in range(T) if not q[t]), 0); b = T - next((t for t in range(T) if not q[T - 1 - t]), 0); n = len(S); P = np.zeros(T, 'i4'); P[a:b] = 1 + np.arange(b - a) * (n - 2) // max(1, b - a); P[b:] = n - 1; seg.append(P)
    for it in range(22):
        acc = {}
        for (id, X, ph, S), P in zip(U, seg):
            for t, j in enumerate(P): acc.setdefault(S[j][:2], []).append(X[t])
        gv = np.concatenate([np.array(v) for v in acc.values()]).var(0); G = {}
        for k, v in acc.items(): v = np.array(v); G[k] = (v.mean(0), (v.var(0) * len(v) + gv * 8) / (len(v) + 8) + gv * .05)
        for (id, X, ph, S) in U:
            for s in S:
                if s[:2] not in G: G[s[:2]] = (np.concatenate([np.array(v) for v in acc.values()]).mean(0), gv)
        seg = [viterbi(X, S, G) for (id, X, ph, S) in U]
    R = {}
    for (id, X, ph, S), P in zip(U, seg):
        r = []
        for i, (q, s, w) in enumerate(ph):
            t = [k for k, j in enumerate(P) if S[j][2] == i]
            if t: r.append([q, s, round(t[0] * .01 + .008, 3), round((t[-1] + 1) * .01 + .008, 3)])
        R[id] = r
    json.dump(R, open(out, 'w'), ensure_ascii=False); print(len(R), 'aligned')
if __name__ == '__main__': main(*sys.argv[1:3])
