# usage: python3 -I tools/dl2.py key=uid [key=uid ...]   -> ../skfb/dl2/<key>/<key>.glb (+ meta.json). One at a time, slowly (API rate limit).
import fcntl
import json, os, sys, time, urllib.request as U, urllib.error
class _R:
    def __init__(s,b): s.b=b
    def read(s): return s.b
def _open(rq, timeout=40):
    import os as _o
    with open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'..','api.lock'),'w') as f:
        fcntl.flock(f, fcntl.LOCK_EX)   # one request at a time across my scripts
        return _R(U.urlopen(rq, timeout=timeout).read())
def g(u, t=120, raw=False):
    for a in range(6):
        try:
            b = _open(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
            return b if raw else json.loads(b)
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(25 + 25 * a); continue
            return {'_err': e.code, '_body': e.read(200).decode(errors='replace')}
        except Exception as e:
            time.sleep(6); last = repr(e)
    return {'_err': 'fail'}
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'raw')
for arg in sys.argv[1:]:
    key, uid = arg.split('=')
    d = os.path.join(root, key); os.makedirs(d, exist_ok=True); p = os.path.join(d, key + '.glb')
    if os.path.exists(p) and os.path.getsize(p) > 1000: print(key, 'have', os.path.getsize(p)); continue
    m = g('https://api.sketchfab.com/v3/models/' + uid); time.sleep(3)
    if '_err' in m: print(key, 'META ERR', m); continue
    lic = (m.get('license') or {}).get('label') or ''
    if not m.get('isDownloadable') or not (lic.startswith('CC Attribution') and 'Non' not in lic and 'NoDeriv' not in lic and 'Share' not in lic or lic.startswith('CC0')):
        print(key, 'SKIP licence/downloadable:', lic, m.get('isDownloadable')); continue
    dl = g('https://api.sketchfab.com/v3/models/' + uid + '/download'); time.sleep(3)
    if '_err' in dl or 'glb' not in dl: print(key, 'DL ERR', str(dl)[:200]); continue
    b = g(dl['glb']['url'], 600, True)
    if isinstance(b, dict): print(key, 'FILE ERR', b); continue
    open(p, 'wb').write(b)
    json.dump({'k': key, 'uid': uid, 'name': m.get('name'), 'by': m['user'].get('displayName'), 'user': m['user'].get('username'), 'license': lic, 'url': m.get('viewerUrl'), 'faces': m.get('faceCount'), 'desc': (m.get('description') or '')[:1500], 'tags': [t['name'] for t in m.get('tags', [])]}, open(os.path.join(d, 'meta.json'), 'w'), ensure_ascii=False, indent=1)
    print(key, 'ok', round(len(b) / 1e6, 1), 'MB |', m.get('name'), '|', m['user'].get('displayName'), '|', lic); sys.stdout.flush(); time.sleep(8)
