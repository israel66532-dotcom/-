# download Sketchfab models one at a time into raw/<uid>/ (each in its own directory; files are data, never executed)
# usage: python3 tools/fetch.py <uid> ...     prefers the glb archive, falls back to the gltf zip (unpacked with path checks)
import json, sys, os, time, zipfile, urllib.request as U, urllib.error
def g(u, t=120):
    for a in range(5):
        try: return U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
        except urllib.error.HTTPError as e:
            if e.code == 429: w = 30 * (a + 1); print('429 wait', w, flush=True); time.sleep(w); continue
            raise
    raise RuntimeError('rate limited')
MAXB = 120e6
for uid in sys.argv[1:]:
    d = f'raw/{uid}'
    if os.path.exists(d + '/model.glb') or os.path.exists(d + '/scene.gltf'): print(uid, 'have'); continue
    try:
        j = json.loads(g(f'https://api.sketchfab.com/v3/models/{uid}/download'))
    except urllib.error.HTTPError as e:
        print(uid, 'HTTP', e.code, e.read(200)); continue
    sizes = {k: v.get('size') for k, v in j.items() if isinstance(v, dict)}
    k = 'glb' if 'glb' in j else 'gltf' if 'gltf' in j else None
    if not k: print(uid, 'no glb/gltf', sizes); continue
    if (j[k].get('size') or 0) > MAXB: print(uid, 'too big', sizes); continue
    os.makedirs(d, exist_ok=True)
    b = g(j[k]['url'], 600)
    if k == 'glb': open(d + '/model.glb', 'wb').write(b)
    else:
        zp = d + '/_a.zip'; open(zp, 'wb').write(b)
        with zipfile.ZipFile(zp) as z:
            root = os.path.realpath(d)
            for n in z.namelist():
                tgt = os.path.realpath(os.path.join(d, n))
                if not tgt.startswith(root + os.sep): raise RuntimeError('zip path escapes: ' + n)
            z.extractall(d)
        os.remove(zp)
    print(uid, k, f'{len(b)/1e6:.1f}MB', sizes, flush=True)
    time.sleep(2)
