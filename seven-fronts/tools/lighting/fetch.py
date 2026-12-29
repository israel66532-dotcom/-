# usage: python3 -I tools/fetch.py tex|hdr|mod <res> name...   -> raw/<kind>/<name>/...
import json, os, sys, urllib.request as U, concurrent.futures as F
RAW = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'raw')
def g(u):
    x = None
    for i in range(4):
        try: return U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=60).read()
        except Exception as e: x = e
    raise x
def save(p, u):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p):
        d = g(u); open(p + '.part', 'wb').write(d); os.replace(p + '.part', p)
def tex(k, res):
    f = json.loads(g('https://api.polyhaven.com/files/' + k)); r = []
    for a, b in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
        if a in f and res in f[a]: 
            fm = f[a][res]; ext = 'jpg' if 'jpg' in fm else 'png'
            save(f'{RAW}/tex/{k}/{b}_{res}.{ext}', fm[ext]['url'])
        else: r.append(a)
    return k, ('missing ' + str(r)) if r else 'ok'
def hdr(k, res):
    f = json.loads(g('https://api.polyhaven.com/files/' + k)); save(f'{RAW}/hdr/{k}_{res}.hdr', f['hdri'][res]['hdr']['url']); return k, 'ok'
def mod(k, res):
    f = json.loads(g('https://api.polyhaven.com/files/' + k))['gltf'][res]['gltf']; save(f'{RAW}/mod/{k}/{k}.gltf', f['url'])
    for p, v in f.get('include', {}).items():
        assert '..' not in p and not p.startswith('/'); save(f'{RAW}/mod/{k}/{p}', v['url'])
    return k, 'ok'
kind, res, names = sys.argv[1], sys.argv[2], sys.argv[3:]
fn = {'tex': tex, 'hdr': hdr, 'mod': mod}[kind]
with F.ThreadPoolExecutor(8) as x:
    for k, j in [(k, x.submit(fn, k, res)) for k in names]:
        try: print(*j.result())
        except Exception as e: print('FAIL', k, repr(e)[:200])
