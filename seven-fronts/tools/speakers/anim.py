"""Turns a voice clip into a talking picture: the fine Blender pictures of each mouth are carried along the moving geometry
(position of every vertex in the picture and in the wanted pose), so every frame keeps the full render quality.
python anim.py <renders dir> <stage dir> <voice.json> <wav> <clip id> <who> <out.webm|png dir>"""
import sys, os, json, math, subprocess, numpy as np, cv2, soundfile as sf
from scipy.spatial import Delaunay
from scipy.ndimage import gaussian_filter1d
cv2.setNumThreads(1); FPS = 25; OW, OH = 760, 464
V = dict(a='aa', e='e', i='i', o='o', u='u', p='pp', b='pp', m='pp', f='ff', v='ff', t='dd', d='dd', n='dd', l='dd', s='ss', z='ss', ts='ss', j='i', w='u',
         ɑ='aa', æ='aa', ʌ='a2', ə='a2', ɛ='e', ɪ='i', ɔ='o', ʊ='u', ɝ='u', ɜ='u', ɹ='u', θ='dd', ð='dd', ŋ='a2', aɪ='aa', eɪ='e', oʊ='o', aʊ='aa', ɔɪ='o')
V.update({'ʃ': 'ch', 'ʒ': 'ch', 'tʃ': 'ch', 'dʒ': 'ch', 'k': 'a2', 'ɡ': 'a2', 'χ': 'a2', 'h': 'a2', 'ʔ': 'a2', 'ʁ': 'a2', 'ɾ': 'dd'})
VOW = {'aa', 'a2', 'e', 'i', 'o', 'u'}; MOU = ['sil', 'pp', 'ff', 'dd', 'ch', 'ss', 'aa', 'a2', 'e', 'i', 'o', 'u']
STYLE = {'pm': dict(yaw=3.4, nod=1.0, brow=.5, amp=.95), 'usa': dict(yaw=3.0, nod=1.1, brow=.25, amp=1.), 'spox': dict(yaw=3.0, nod=.9, brow=.45, amp=.95, smile=.06), 'ops': dict(yaw=3.6, nod=1.1, brow=.6, amp=1., look=1), 'anchor': dict(yaw=3.6, nod=1.0, brow=.7, amp=.95, smile=.12), 'arab': dict(yaw=3.3, nod=1.0, brow=.55, amp=.95), 'man': dict(yaw=3.4, nod=1.1, brow=.55, amp=.97, smile=.04), 'field': dict(yaw=3.0, nod=1.0, brow=.6, amp=.97), 'enemy': dict(yaw=4.4, nod=1.2, brow=-.7, amp=1., low=1)}
def rot(yaw, pitch, roll):
    y, p, r = map(math.radians, (yaw, pitch, roll)); cy, sy, cp, sp, cr, sr = math.cos(y), math.sin(y), math.cos(p), math.sin(p), math.cos(r), math.sin(r)
    return np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]])
def noise(rng, n, f): t = np.arange(n) / FPS; return sum(a * np.sin(t * math.tau * f * k + rng.random() * math.tau) for k, a in ((.5, .6), (1, .5), (1.7, .3), (2.9, .14)))
sm = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
class Face:
    def __init__(s, d):
        g = np.load(f'{d}/geo.npz'); s.g = {k: g[k] for k in g.files}; s.names = [str(n) for n in g['names']]; s.B = json.load(open(f'{d}/bases.json')); s.W, s.H = map(int, g['size'])
        s.img = {k: cv2.imread(f'{d}/b_{k}.png', cv2.IMREAD_UNCHANGED).astype('f4') for k in s.B}
        for k, v in s.img.items(): v[..., :3] *= v[..., 3:] / 255                                      # premultiplied
        s.base = s.g['base'].astype('f8'); s.D = s.g['D'].astype('f8'); p = s.proj(s.base); on = s.g['vis'] & (p[:, 0] > -60) & (p[:, 0] < s.W + 60) & (p[:, 1] > -60) & (p[:, 1] < s.H + 60)
        _, u = np.unique(np.round(p[on] * 1.5), axis=0, return_index=True); s.i = np.where(on)[0][u]; s.nr = nr = int(g['rim']) if 'rim' in g.files else 0
        if nr: k = np.arange(len(s.base)) >= len(s.base) - nr; r = p[k & on]; a, b = np.sort(r[:, 0])[[4, -5]]; near = np.array([np.hypot(*(r - q).T).min() < (5 if a < q[0] < b else 17) for q in p[s.i]]); s.i = np.concatenate([s.i[~near & ~k[s.i]], np.where(k & on)[0]])   # the glasses are stiff: no skin points beside them
        s.bv = {k: s.base[s.i] + s.shape(v)[s.i] for k, v in s.B.items()}; s.bp = {k: s.proj(v) for k, v in s.bv.items()}
        s.wh = np.clip(s.g['wh'] + s.g['wn'] * .45, 0, 1)[s.i, None]; s.we = s.g['we'][s.i, None]; s.eyeL = s.g['le']; s.eyeR = s.g['re']; e = (s.eyeL + s.eyeR) / 2; s.ez = e[2]; s.fixlids(); bx = np.linspace(-40, s.W + 40, 14); by = np.linspace(-40, s.H + 40, 10)
        s.edge = np.array([(x, -40) for x in bx] + [(x, s.H + 40) for x in bx] + [(-40, y) for y in by[1:-1]] + [(s.W + 40, y) for y in by[1:-1]], 'f8'); s.gx, s.gy = np.meshgrid(np.arange(0, s.W + 5, 5.), np.arange(0, s.H + 5, 5.)); s.gp = np.stack([s.gx.ravel(), s.gy.ravel()], 1); s.mg = np.mgrid[0:s.H, 0:s.W].astype('f4'); s.full = (0, 0, s.W // 5, s.H // 5); s.img8 = {k: np.clip(v + .5, 0, 255).astype('u1') for k, v in s.img.items()}
    def proj(s, v): c = v @ s.g['cam'][:3, :3].T + s.g['cam'][:3, 3]; return np.stack([s.W / 2 + s.g['f'] * c[:, 0] / -c[:, 2], s.H / 2 - s.g['f'] * c[:, 1] / -c[:, 2]], 1)
    def shape(s, d): return sum((s.D[s.names.index(n)] * w for n, w in d.items()), np.zeros_like(s.base))
    def fixlids(s):
        """closed lids take the colour of the skin around them"""
        for c in (s.eyeL, s.eyeR):
            x, y = s.proj(c[None])[0]; yy, xx = np.mgrid[0:s.H, 0:s.W]; m = np.clip(1.5 - np.hypot((xx - x) / 23, (yy - y - 1) / 12), 0, 1) ; ck = s.img['sil'][int(y + 34):int(y + 46), int(x - 10):int(x + 10), :3].reshape(-1, 3).mean(0); s.lid = ck
            for k, am in (('bl', 1.), ('bl5', .9)):
                im = s.img[k][..., :3]; sat = 1 - im.min(-1) / (im.max(-1) + 1); up = np.clip((y + (7 if k == 'bl' else 1) - yy) / 3, 0, 1); w = cv2.GaussianBlur((m * am * up * np.clip((.46 - sat) / .14, 0, 1) * (im.max(-1) > 60)).astype('f4'), (0, 0), 1.1)[..., None]
                l = cv2.GaussianBlur(im, (0, 0), 1.6).mean(-1, keepdims=True) * .5 + im.mean(-1, keepdims=True) * .5; shade = np.clip(.98 + (yy - y) / 60, .80, 1.05)[..., None]; im[...] = im * (1 - w) + l * np.array([.70, .84, 1.14], 'f4') * .90 * shade * w
    def frame(s, mouth, blink, ex, R, body, gaze):
        """mouth: {base: weight}"""
        d = {}
        for k, w in mouth.items():
            for n, v in s.B[k].items(): d[n] = d.get(n, 0) + v * w
        for n, v in ex.items(): d[n] = d.get(n, 0) + v
        d['AU_45_Blink'] = blink; i = s.i; v = s.base[i] + sum((s.D[s.names.index(n)][i] * w for n, w in d.items() if abs(w) > 1e-3), 0.)
        for c in (s.eyeL, s.eyeR):                                                                        # the eyes stay on the camera
            m = (s.we[:, 0] > .5) & (np.abs(v[:, 0] - c[0]) < .025); q = v[m]; v[m] = (q - c) @ (R.T @ gaze).T * 1. + c
        pv = s.g['hd'] + np.array([0, .01, .0]); w = s.wh; v = v * (1 - w) + ((v - pv) @ R.T + pv) * w; ch = s.g['chest']; lift = np.clip((v[:, 2:3] - ch[2]) / .3, 0, 1.4); v = v + np.array([body[0], 0, body[1]]) * lift
        t = s.proj(v); kp = np.ones(len(t), bool)
        if s.nr: r = t[-s.nr:]; kp[:-s.nr] = np.hypot(t[:-s.nr, None, 0] - r[None, :, 0], t[:-s.nr, None, 1] - r[None, :, 1]).min(1) > 5; i, t = i[kp], t[kp]
        lo = sorted(mouth, key=lambda k: -mouth[k])[:3]; tot = sum(mouth[k] for k in lo); lo = [(k, mouth[k] / tot) for k in lo if mouth[k] / tot > .02]; up = [('sil', 1 - blink * 2), ('bl5', blink * 2)] if blink < .5 else [('bl5', 2 - 2 * blink), ('bl', blink * 2 - 1)]; up = [u for u in up if u[1] > .01]
        ks = list(dict.fromkeys(['sil'] + [k for k, _ in lo + up])); val = np.hstack([s.bp[k][kp] - t for k in ks] + [s.base[i][:, 2:3]]); val = np.vstack([val, np.zeros((len(s.edge), 2 * len(ks) + 1))]); P = np.vstack([t, s.edge]); tri = Delaunay(P); fs = tri.find_simplex(s.gp); tm = tri.transform[fs]; bc = np.einsum('nij,nj->ni', tm[:, :2], s.gp - tm[:, 2]); bc = np.concatenate([bc, 1 - bc.sum(1, keepdims=True)], 1); I = np.nan_to_num(np.einsum('nk,nkc->nc', bc, val[tri.simplices[fs]])).astype('f4').reshape(*s.gx.shape, -1)
        # the whole person once (lips closed); the other mouths and the lids only where they are seen
        z = val[:len(t), -1]; f = (s.base[i][:, 1] < s.eyeL[1] + .05) & (np.abs(s.base[i][:, 0]) < .085); q = t[f & (z < s.ez - .012) & (z > s.ez - .15)]; e = t[f & (np.abs(z - s.ez) < .045)]
        def box(q, m): a, b = q.min(0) - m, q.max(0) + m; return max(0, int(a[0]) // 5), max(0, int(a[1]) // 5), min(s.gx.shape[1] - 2, int(b[0]) // 5 + 1), min(s.gx.shape[0] - 2, int(b[1]) // 5 + 1)
        def warp(k, b):
            n = ks.index(k); x0, y0, x1, y1 = b; w, h = (x1 - x0) * 5, (y1 - y0) * 5; g = I[y0:y1 + 1, x0:x1 + 1]; M = np.float32([[.2, 0, 0], [0, .2, 0]]); up_ = lambda c: cv2.warpAffine(g[..., c], M, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE); yy, xx = s.mg[0][y0 * 5:y1 * 5, x0 * 5:x1 * 5], s.mg[1][y0 * 5:y1 * 5, x0 * 5:x1 * 5]
            return cv2.remap(s.img8[k], xx + up_(2 * n), yy + up_(2 * n + 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype('f4'), up_(2 * len(ks)) if k != 'sil' or b is not s.full else None, (slice(y0 * 5, y1 * 5), slice(x0 * 5, x1 * 5))
        out, _, _ = warp('sil', s.full)
        def soft(sh, r=14): h, w = sh[:2]; a = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / r, 0, 1); b = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / r, 0, 1); return (np.minimum(a, 1)[None] * b[:, None])[..., None].astype('f4')
        for ws, b, low in ((lo, box(q, 16), 1), (up, box(e, 10), 0)):
            if [k for k, _ in ws] == ['sil']: continue
            acc, tt = 0, sum(w for _, w in ws)
            for k, w in ws: im, zz, sl = warp(k, b); acc = acc + im * (w / tt)
            m = sm(zz, s.ez - .036, s.ez - .018)[..., None]; m = ((1 - m) if low else m * (1 - sm(zz, s.ez + .03, s.ez + .042)[..., None])) * soft(acc.shape); out[sl] = out[sl] * (1 - m) + acc * m
        return np.clip(out, 0, 255)
def tracks(al, wav, n, who, rng):
    """mouth weights, blinks, head and brows for every frame"""
    S = STYLE[who] if n < 9 * FPS or who not in ('pm', 'usa') else {**STYLE[who], 'nod': 1.35, 'brow': STYLE[who]['brow'] * 1.1, 'amp': 1.04}; T = np.arange(n) / FPS; a, sr = sf.read(wav); a = a.mean(1) if a.ndim > 1 else a; e = np.sqrt(np.convolve(a ** 2, np.ones(sr // 25) / (sr // 25), 'same')); e = np.interp(T, np.arange(len(e)) / sr, e); e = e / (np.percentile(e, 92) + 1e-6)
    W = np.zeros((n, len(MOU))); W[:, 0] = .06; ph = [[V.get(q, 'a2'), s, t0, t1, q] for q, s, t0, t1 in al]; fine = (np.arange(n * 4) + .5) / (4 * FPS); F = np.zeros((n * 4, len(MOU))); F[:, 0] = .05
    for k, (v, s, t0, t1, q) in enumerate(ph):
        if v == 'a2' and q not in 'ʌə':                                                                    # back consonants take the mouth of their neighbour
            nx = next((p[0] for p in ph[k + 1:k + 2] if p[0] in VOW), None) or next((p[0] for p in ph[k - 1:k] if k and p[0] in VOW), None); v = {'aa': 'a2'}.get(nx, nx) or 'a2'; am = .55
        else: am = {'pp': 3.2, 'ff': 2.4, 'ch': 1.5, 'ss': 1.25, 'dd': .7}.get(v, 1.25 if s else .85)
        if v == 'aa' and not s: v = 'a2'
        c, h = (t0 + t1) / 2 - .015, max((t1 - t0) / 2, .02); x = np.abs(fine - c); r = .055 if v in VOW else .04; F[:, MOU.index(v)] += am * np.exp(-(np.maximum(0, x - h * .55) / r) ** 2)
    on = np.zeros(n * 4)
    for v, s, t0, t1, q in ph: on[(fine > t0 - .07) & (fine < t1 + .10)] = 1
    on = gaussian_filter1d(on, 3); F[:, 1:] *= on[:, None]; F[:, 0] += (1 - on) * 1.5; F /= F.sum(1, keepdims=True); W = F.reshape(n, 4, -1).mean(1); amp = np.clip(.62 + .42 * gaussian_filter1d(e, 1.6), .6, 1.06) * S['amp']; op = [MOU.index(k) for k in ('aa', 'a2', 'e', 'o', 'i', 'u', 'dd', 'ss', 'ch')]; W[:, op] *= amp[:, None]; W[:, 0] += 1 - W.sum(1)
    W = np.clip(W, 0, None); W /= W.sum(1, keepdims=True)
    bl = np.zeros(n); t = .5 + rng.random() * .9
    while t < T[-1] - .2:
        k = int(t * FPS)
        for j, v in enumerate((.45, 1, .85, .4, .12)):
            if k + j < n: bl[k + j] = max(bl[k + j], v)
        t += rng.uniform(1.7, 3.9)
    beat = np.zeros(n)
    for v, s, t0, t1, q in ph:
        if s: beat += np.exp(-((T - (t0 + t1) / 2) / .10) ** 2) * (.5 + .5 * np.interp((t0 + t1) / 2, T, e)) * rng.choice([1, .4, .15], p=[.34, .33, .33])
    beat = gaussian_filter1d(beat, 1.2); start = np.zeros(n); last = -1
    for v, s, t0, t1, q in ph:
        if last < 0 or t0 - last > .16: start += np.exp(-(np.maximum(0, np.abs(T - t0 - .22) - .16) / .16) ** 2) * rng.uniform(.6, 1)
        last = t1
    yaw = gaussian_filter1d(noise(rng, n, .32) * S['yaw'], 3); pit = noise(rng, n, .36) * 1.1 + beat * 2.6 * S['nod'] - start * 1.2 + (3 if S.get('low') else .6); rol = noise(rng, n, .24) * 1.5 + yaw * .22; bx = noise(rng, n, .17) * .0035; bz = np.sin(T * math.tau * .27 + rng.random() * 6) * .0016 + beat * -.0008; gz = np.zeros((n, 2)); g = np.zeros(2); t = 0
    for k in range(n):
        if T[k] >= t: g = rng.normal(0, 1, 2) * [1.1, .6]; t += rng.uniform(.5, 1.7); 
        gz[k] = g
    if who == 'usa': yaw = np.tanh(yaw / 3.2) * 3.2
    if S.get('look'): a0 = int(rng.uniform(.0, .2) * n); w = np.exp(-((np.arange(n) - 4) / 5.) ** 4); gz[:, 0] += w * 9; yaw += gaussian_filter1d(w, 3) * 6; pit += gaussian_filter1d(w, 3) * 3
    return W, bl, yaw, pit, rol, bx, bz, start, beat, gz
PC = {}
def post(who, im, k, n, rng, st):
    """grade, vignette, grain; the field feeds get lines and small faults"""
    h, w = im.shape[:2]
    if (h, w) not in PC: yy, xx = np.mgrid[0:h, 0:w].astype('f4'); r = np.hypot((xx / w - .5) * 1.05, (yy / h - .5)) * 1.5; PC[h, w] = yy, (1 - .36 * np.clip(r - .35, 0, 1) ** 1.5)[..., None], [cv2.resize(rng.normal(0, 1, (h // 2 + 1, w // 2 + 1)).astype('f4'), (w, h))[..., None] for _ in range(11)]
    yy, vig, gr = PC[h, w]; sml = cv2.resize(im, (w // 4, h // 4), interpolation=cv2.INTER_AREA); b = cv2.resize(cv2.GaussianBlur(np.maximum(sml - 165, 0), (0, 0), 2.3), (w, h)); im = (im + b * .35) * vig; g = gr[int(rng.integers(0, 11))]; g = g[:, ::-1] if k % 2 else g
    if who in ('enemy', 'ops'):
        im = im * (1 - (.07 if who == 'ops' else .13) * (yy.astype(int) % 4 < 2))[..., None].astype('f4'); s = 1 if who == 'ops' else 2; im[:, s:, 2] = im[:, :-s, 2].copy(); im[:, :-s, 0] = im[:, s:, 0].copy()
    if who == 'enemy':
        im = 255 * (1 - np.exp(-im / 255 * 1.75)) / .826; l = im.mean(-1, keepdims=True); im = im * .62 + l * .38 * np.array([.95, 1.0, 1.02], 'f4'); im *= 1 + .05 * math.sin(k * 1.7) * (rng.random() < .3); q = (k * 5) % (h + 90) - 90; im *= (1 + .10 * np.exp(-((yy - q) / 30) ** 2))[..., None]
        if k in st['gl']:
            for _ in range(4): y0 = rng.integers(0, h - 20); im[y0:y0 + 14] = np.roll(im[y0:y0 + 14], int(rng.integers(-26, 26)), 1)
    return np.clip(im + g * (3.4 if who == 'enemy' else 2.2 if who == 'ops' else 1.3), 0, 255)
def radar(bg, k, c=(526.5, 177), r=182):
    """the sweep on the big screen turns"""
    M = cv2.getRotationMatrix2D(c, -k * 1.7, 1); q = cv2.warpAffine(bg, M, bg.shape[1::-1], flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); yy, xx = np.ogrid[0:bg.shape[0], 0:bg.shape[1]]; m = np.clip((r - np.hypot(xx - c[0], yy - c[1])) / 10, 0, 1)[..., None].astype('f4'); return bg * (1 - m) + q * m
# the wide rooms: how far the speaker stands from the middle (as in stage.py), zoom at the start and at the end
CAM = {'pm2': (0, 1.01, 1.31), 'usa2': (0, 1.01, 1.31), 'anchor2': (230, 1.015, 1.075), 'man2': (-230, 1.015, 1.075), 'field2': (150, 1.27, 1.38)}
OPEN = 36                                              # frames of the opening of a bulletin
def opening(scr):
    """the opening of Migdalor: the beam of the lighthouse sweeps over the word 'bulletin' and uncovers the studio. Returns f(frame, studio picture)"""
    from PIL import Image, ImageDraw, ImageFont
    yy, xx = np.mgrid[0:OH, 0:OW].astype('f4'); lx, ly = 560., 150.; r = np.hypot(xx - lx, yy - ly); base = np.array([44, 14, 52], 'f4') * (1.25 - .75 * np.clip(r / 620, 0, 1))[..., None]                                        # BGR
    S = 4; art = Image.new('RGBA', (OW * S, OH * S)); q = ImageDraw.Draw(art); P = lambda *a: [((lx if i % 2 == 0 else ly) + v) * S for i, v in enumerate(a)]; iv, am = (250, 238, 214, 255), (255, 176, 62, 255)
    q.polygon(P(-34, 330, -19, 32, 19, 32, 34, 330), fill=iv)
    for a, b in ((92, 148), (204, 262)): w0, w1 = 19 + 15 * (a - 32) / 298, 19 + 15 * (b - 32) / 298; q.polygon(P(-w0, a, w0, a, w1, b, -w1, b), fill=am)
    q.rectangle(P(-28, 24, 28, 33), fill=iv); q.rectangle(P(-15, -14, 15, 24), fill=am); q.polygon(P(-21, -14, 0, -40, 21, -14), fill=iv); art = np.asarray(art.resize((OW, OH), Image.LANCZOS)).astype('f4')
    tx = Image.new('L', (OW * 2, OH * 2)); q = ImageDraw.Draw(tx); f = ImageFont.truetype(f'{scr}/karantina.ttf', 330); g = ImageFont.truetype(f'{scr}/rubik.ttf', 58); w = 'מבזק'; b = q.textbbox((0, 0), w, font=f); q.text((560 - (b[0] + b[2]) / 2, 470 - (b[1] + b[3]) / 2), w, font=f, fill=255); w = 'מגדלור חדשות'; b = q.textbbox((0, 0), w, font=g); q.text((560 - (b[0] + b[2]) / 2, 690 - (b[1] + b[3]) / 2), w, font=g, fill=255); q.rectangle((330, 636, 790, 643), fill=255); tx = np.asarray(tx.resize((OW, OH), Image.LANCZOS)).astype('f4') / 255
    ang = np.arctan2(yy - ly, xx - lx); warm = np.array([98, 190, 255], 'f4')
    def f(k, studio):
        t = k / (OPEN - 1); e = t * t * (3 - 2 * t); a0 = math.radians(262 - 108 * min(1, t / .50)) ; im = base.copy()
        d = np.angle(np.exp(1j * (ang - a0))); beam = np.exp(-(d / .13) ** 2) * np.clip(1.15 - r / 760, 0, 1) * np.clip(r / 30, 0, 1); back = np.exp(-(np.angle(np.exp(1j * (ang - a0 - math.pi))) / .13) ** 2) * np.clip(1 - r / 420, 0, 1) * np.clip(r / 30, 0, 1); im += warm * (.62 * (beam + back) + .5 * np.exp(-(r / 46) ** 2))[..., None]
        seen = np.clip(((262 - 108 * min(1, t / .50)) - np.degrees(ang) % 360) / -14 + .0, 0, 1) if t < .50 else np.ones_like(r); seen = np.maximum(seen, np.clip((t - .42) / .08, 0, 1)); m = (tx * seen)[..., None]; im = im * (1 - m) + (np.array([214, 238, 250], 'f4') + 40 * beam[..., None]) * m; al = art[..., 3:] / 255; im = im * (1 - al) + art[..., 2::-1] * al
        u = np.clip((t - .74) / .26, 0, 1)
        if u > 0: edge = OW + 130 - (OW + 260) * u; w = np.clip((xx + (yy - OH / 2) * .22 - edge) / 26 + .5, 0, 1)[..., None]; im = im * (1 - w) + studio * w; im += warm * (np.exp(-((xx + (yy - OH / 2) * .22 - edge) / 38) ** 2) * .95)[..., None]
        return np.clip(im, 0, 255)
    return f
def render(rd, sd, al, wav, id, who, out, only=None, scene=None, wall=None, bulletin=False):
    """scene: a wider room (1235 x 754) in which the speaker stands behind a desk and the camera moves in slowly. wall: name of the picture on the studio wall (or behind the reporter)"""
    F = Face(f'{rd}/{who}'); a, sr = sf.read(wav); n = int(math.ceil(len(a) / sr * FPS)); rng = np.random.default_rng(sum(ord(c) * 31 ** i for i, c in enumerate(id)) % 2 ** 32); W, bl, yaw, pit, rol, bx, bz, start, beat, gz = tracks(al[id], wav, n, who, rng); S = STYLE[who]; off, z0, z1 = CAM.get(scene, (0, 1, 1)); PX, PY = (142 - off, 174 if scene == 'field2' else 52) if scene else (0, 0); scr = f'{sd}/../scr'; intro = opening(scr) if bulletin else None
    bg = cv2.imread(f'{sd}/{scene or who}/bg.png').astype('f4'); fg = cv2.imread(f'{sd}/{scene or who}/fg.png', cv2.IMREAD_UNCHANGED).astype('f4') if os.path.exists(f'{sd}/{scene or who}/fg.png') else None; st = {'gl': set(int(x) + j for x in rng.uniform(0, n, 3) for j in range(3)) | {0, 1, 2}}; hx, hy = noise(rng, n, .35), noise(rng, n, .41); gn = np.random.default_rng(1); shake = 5 if who == 'enemy' else 1.2; ff = None
    if scene == 'field2' and wall != 'street': bg = cv2.GaussianBlur(cv2.resize(cv2.imread(f'{scr}/bg_{wall}.png'), (bg.shape[1], bg.shape[0]), interpolation=cv2.INTER_AREA), (0, 0), 3.2).astype('f4')
    if scene == 'field2': fg = np.vstack([np.zeros((14, fg.shape[1], 4), 'f4'), fg[:-14]])       # out in the street the picture reaches the lower edge: no desk
    pic = cv2.imread(f'{scr}/w_{wall}.png').astype('f4') if wall and scene in ('anchor2', 'man2') else None
    if pic is not None: quad = np.float32(json.load(open(f'{sd}/{scene}/wall.json'))); pic = cv2.GaussianBlur(pic, (0, 0), 1.2); hole = cv2.GaussianBlur(cv2.fillPoly(np.zeros(bg.shape[:2], 'f4'), [np.int32(quad)], 1.), (0, 0), .9)[..., None]; room = bg
    if only is None: ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-', '-i', wav, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', {'ops': '28', 'enemy': '35'}.get(who, '26'), '-row-mt', '1', '-threads', '2', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-c:a', 'libopus', '-b:a', '64k', '-ac', '1', out], stdin=subprocess.PIPE)
    for k in range(n) if only is None else only:
        mouth = {m: float(w) for m, w in zip(MOU, W[k]) if w > .012}; b = S['brow']; up, dn = max(0, b) * start[k] * .8 + .12 * max(0, noise0(k)), max(0, -b); ex = {'AK_03_BrowInnerUp': up * .8, 'AK_04_BrowOuterUpLeft': up * .6, 'AK_05_BrowOuterUpRight': up * .6, 'AK_01_BrowDownLeft': dn + beat[k] * .15, 'AK_02_BrowDownRight': dn + beat[k] * .15, 'AK_44_MouthSmileLeft': S.get('smile', 0), 'AK_45_MouthSmileRight': S.get('smile', 0), 'AK_19_EyeSquintLeft': dn * .5, 'AK_20_EyeSquintRight': dn * .5}
        c = F.frame(mouth, float(bl[k]), ex, rot(yaw[k], pit[k], rol[k]), (bx[k], bz[k]), rot(gz[k, 0], gz[k, 1], 0)); 
        if pic is not None:                            # the picture on the wall moves slowly as well
            g_ = 1.02 + .10 * k / max(n, 1); ph, pw = pic.shape[:2]; r_ = np.float32([[pw / 2 + sx * pw / 2 / g_, ph / 2 + sy * ph / 2 / g_] for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); bg = room * (1 - hole) + (room * .5 + cv2.warpPerspective(pic, cv2.getPerspectiveTransform(r_, quad), (bg.shape[1], bg.shape[0]), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE) * .90) * hole
        if scene: q = np.zeros((*bg.shape[:2], 4), 'f4'); a0, a1 = max(0, PX), min(bg.shape[1], PX + F.W); q[PY:PY + F.H, a0:a1] = c[:, a0 - PX:a1 - PX]; c = q
        al_ = c[..., 3:] / 255; im = (radar(bg, k) if who == 'ops' else bg) * (1 - al_) + c[..., :3]
        if fg is not None: f = fg[..., 3:] / 255; im = im * (1 - f) + fg[..., :3] * f
        CH, CW = im.shape[:2]
        if scene: u = k / max(n, 1); z = OW / CW * (z0 + (z1 - z0) * u); fx, fy = CW / 2 + (PX + F.W / 2 - CW / 2) * u * ({230: 0, -230: 0, 150: .3}.get(off, 1)), CH / 2 + (PY + F.H * .47 - CH / 2) * min(1, u * 1.1); fy = max(CH / 2 - (CH - OH / z) / 2, min(CH / 2 + (CH - OH / z) / 2, fy)); M = np.float32([[z, 0, OW / 2 - z * fx + hx[k] * 1.0], [0, z, OH / 2 - z * fy + hy[k] * 1.0]])
        else: z = OW / F.W * (1 + .035 * k / max(n, 1) + (.03 if who == 'enemy' else .008)); M = np.float32([[z, 0, OW / 2 - z * F.W / 2 + hx[k] * shake], [0, z, OH / 2 - z * F.H / 2 + hy[k] * shake]])
        im = cv2.warpAffine(im, M, (OW, OH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); im = post(who, im, k, n, gn, st)
        if intro and k < OPEN: im = intro(k, im)
        im = im.astype('u1')
        if ff: ff.stdin.write(im.tobytes())
        else: cv2.imwrite(f'{out}/{id}_{k:03d}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 93])
    if ff: ff.stdin.close(); ff.wait()
def noise0(k): return math.sin(k * .11) * math.sin(k * .037 + 1)
if __name__ == '__main__':
    rd, sd, aj, wav, id, who, out = sys.argv[1:8]; only = [int(x) for x in sys.argv[8].split(',')] if len(sys.argv) > 8 else None; render(rd, sd, json.load(open(aj)), wav, id, who, out, only)
