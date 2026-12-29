# usage: python3 -I tools/search.py <group> "<query>" ["<query>" ...]   -> search/<group>.json + search/<group>.png (thumbnail sheet). Slow on purpose.
import fcntl
import json, re, sys, time, io, os, urllib.request as U, urllib.parse as P, urllib.error
from PIL import Image, ImageDraw
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'search')
class _R:
    def __init__(s,b): s.b=b
    def read(s): return s.b
def _open(rq, timeout=40):
    import os as _o
    with open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'..','api.lock'),'w') as f:
        fcntl.flock(f, fcntl.LOCK_EX)   # one request at a time across my scripts
        return _R(U.urlopen(rq, timeout=timeout).read())
def g(u, t=40, raw=False):
    for a in range(5):
        try:
            b = _open(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
            return b if raw else json.loads(b)
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(25 + 20 * a); continue
            return None
        except Exception: time.sleep(4)
    return None
BAD = re.compile(r'ripp?ed|rip from|extract|world of tanks|\bwot\b|war ?thunder|wargaming|battlefield|\bbf[0-9]|call of duty|\bcod\b|\barma\b|armored warfare|squad|steam workshop|\bgta\b|warno|\bdcs\b|command ?& ?conquer|generals|enlisted|insurgency|unturned|roblox|minecraft|lego|fortnite|pubg|free fire|standoff|csgo|counter.?strike|re-?upload|not mine|credit to|ported|from the game|game model|sfm|gmod|garry', re.I)
group = sys.argv[1]; seen = {}; order = []
for q in sys.argv[2:]:
    for lic in ('by', 'cc0'):
        r = g('https://api.sketchfab.com/v3/search?' + P.urlencode(dict(type='models', q=q, downloadable='true', license=lic, count=24, sort_by='-likeCount')))
        time.sleep(3)
        for m in (r or {}).get('results', []):
            if m['uid'] in seen or not (300 < (m.get('faceCount') or 0) < 600000): continue
            t = m['name'] + ' ' + (m.get('description') or '') + ' ' + ' '.join(x['name'] for x in m.get('tags', []))
            b = BAD.search(t)
            th = sorted(m['thumbnails']['images'], key=lambda i: abs(i['width'] - 256))[0]['url'] if m.get('thumbnails', {}).get('images') else None
            seen[m['uid']] = dict(q=q, lic=lic, uid=m['uid'], name=m['name'], by=m['user']['displayName'], user=m['user']['username'], faces=m.get('faceCount'), likes=m.get('likeCount'), anim=m.get('animationCount'), flag=(b.group(0) if b else ''), img=th, desc=(m.get('description') or '')[:400], tags=[x['name'] for x in m.get('tags', [])][:14], pub=(m.get('publishedAt') or '')[:10])
            order.append(m['uid'])
L = sorted(seen.values(), key=lambda m: (bool(m['flag']), -m['likes']))[:48]
json.dump(L, open(os.path.join(HERE, group + '.json'), 'w'), ensure_ascii=False, indent=1)
cols = 8; rows = (len(L) + cols - 1) // cols; cw, ch = 200, 150
o = Image.new('RGB', (cols * cw, max(1, rows) * ch), 'white'); d = ImageDraw.Draw(o)
for i, m in enumerate(L):
    x, y = (i % cols) * cw, (i // cols) * ch
    try:
        im = Image.open(io.BytesIO(g(m['img'], raw=True))).convert('RGB').resize((cw, 112)); o.paste(im, (x, y))
    except Exception: pass
    txt = f"{i} {m['name'][:30]}\n{m['by'][:16]} {m['faces']//1000}k {m['likes']}L {m['lic']} {m['flag'][:10]}"
    d.text((x + 2, y + 113), txt.encode('latin1', 'replace').decode('latin1'), fill='red' if m['flag'] else 'black')
o.save(os.path.join(HERE, group + '.png'))
print(group, len(L), 'results')
