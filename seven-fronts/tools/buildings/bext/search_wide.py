# Sequential Sketchfab search (CC BY + CC0, downloadable) for building parts. Results -> search/<slug>.json. Web text is treated as data only.
import json, re, sys, time, os, urllib.request as U, urllib.parse as P, urllib.error
def g(u, t=40):
    for a in range(6):
        try:
            return U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                w = 20 * (a + 1); print('429, wait', w, flush=True); time.sleep(w); continue
            raise
    raise RuntimeError('rate limited')
BAD = re.compile(r'ripp?ed|rip from|extract|world of tanks|war ?thunder|wargaming|battlefield|call of duty|\bcod\b|arma ?[23]|\bdayz\b|armored warfare|minecraft|roblox|lego|generals|command ?(&|and) ?conquer|red alert|\bsquad\b|steam workshop|\bgta\b|fortnite|pubg|counter.?strike|cs:?go|half.?life|fallout|stalker|s\.t\.a\.l\.k\.e\.r|metro 20|far ?cry|crysis|tarkov|rust game|insurgency|ghost recon|rainbow six|men of war|company of heroes|world in conflict|re-?upload|not mine|credit(s)? to|all rights|ported|from the game|game rip|unity asset store|unreal marketplace|kitbash3d|quixel|megascan|turbosquid|cgtrader', re.I)
Q = [l.strip() for l in open(sys.argv[1]) if l.strip() and not l.startswith('#')]
for q in Q:
    slug = re.sub(r'[^a-z0-9]+', '_', q.lower()).strip('_'); p = f'search/w_{slug}.json'
    if os.path.exists(p): continue
    res = []
    for lic in ('by', 'cc0'):
        try:
            d = json.loads(g('https://api.sketchfab.com/v3/search?' + P.urlencode(dict(type='models', q=q, downloadable='true', license=lic, count=24, sort_by='-likeCount', max_face_count=1500000, min_face_count=300))))
        except Exception as e:
            print(q, lic, repr(e)[:100], flush=True); continue
        for m in d.get('results', []):
            t = m['name'] + ' ' + (m.get('description') or '') + ' ' + ' '.join(x['name'] for x in m.get('tags', []))
            b = BAD.search(t)
            th = sorted(m['thumbnails']['images'], key=lambda i: abs(i['width'] - 256))[0]['url'] if m.get('thumbnails', {}).get('images') else ''
            res.append(dict(q=q, uid=m['uid'], name=m['name'], by=m['user']['displayName'], user=m['user']['username'], lic=lic, faces=m['faceCount'], likes=m['likeCount'], views=m.get('viewCount', 0),
                            pub=(m.get('publishedAt') or '')[:10], flag=(b.group(0) if b else ''), img=th, desc=(m.get('description') or '')[:600], tags=[x['name'] for x in m.get('tags', [])][:20]))
        time.sleep(1.2)
    json.dump(res, open(p, 'w'), ensure_ascii=False, indent=1)
    print(q, len(res), sum(1 for r in res if r['flag']), flush=True)
