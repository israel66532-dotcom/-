# fetch full metadata for candidate models (data only): python3 tools/detail.py <uid> ...   -> prov/<uid>.json, prints a review summary
import json, sys, os, time, re, urllib.request as U, urllib.error
def g(u, t=40):
    for a in range(5):
        try: return U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(25 * (a + 1)); continue
            raise
    raise RuntimeError('rate limited')
for uid in sys.argv[1:]:
    p = f'prov/{uid}.json'
    if not os.path.exists(p):
        d = json.loads(g('https://api.sketchfab.com/v3/models/' + uid)); time.sleep(1.2)
        keep = {k: d.get(k) for k in ('uid', 'name', 'description', 'viewerUrl', 'publishedAt', 'createdAt', 'faceCount', 'vertexCount', 'animationCount', 'isDownloadable', 'viewCount', 'likeCount', 'downloadCount', 'source', 'isAgeRestricted')}
        keep['license'] = d.get('license'); keep['tags'] = [t['name'] for t in d.get('tags', [])]; keep['categories'] = [c['name'] for c in d.get('categories', [])]
        u = d.get('user') or {}; keep['user'] = {k: u.get(k) for k in ('username', 'displayName', 'profileUrl', 'account')}
        keep['archives'] = {k: {kk: v.get(kk) for kk in ('size', 'faceCount', 'textureCount', 'textureMaxResolution', 'vertexCount')} for k, v in (d.get('archives') or {}).items() if isinstance(v, dict)}
        json.dump(keep, open(p, 'w'), ensure_ascii=False, indent=1)
    k = json.load(open(p))
    desc = re.sub(r'\s+', ' ', k.get('description') or '')
    print('==', k['name'], '|', k['user']['displayName'], '(' + str(k['user']['username']) + ')', '|', (k.get('license') or {}).get('label'), '|', k['faceCount'], 'faces |', (k.get('publishedAt') or '')[:10], '| dl', k.get('downloadCount'), '| src', k.get('source'))
    print('   url:', k['viewerUrl']); print('   tags:', ', '.join(k['tags'][:25])); print('   arch:', json.dumps(k['archives'])[:300]); print('   desc:', desc[:900])
