# python3 -I tools/userlist.py <username> [pages]
import json, sys, time, urllib.request as U, urllib.parse as P, urllib.error
u = 'https://api.sketchfab.com/v3/models?' + P.urlencode({'user': sys.argv[1], 'count': 24, 'sort_by': '-publishedAt'})
for i in range(int(sys.argv[2]) if len(sys.argv) > 2 else 6):
    try: r = json.loads(U.urlopen(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=40).read())
    except urllib.error.HTTPError as e:
        if e.code == 429: time.sleep(40); continue
        print('ERR', e.code); break
    for m in r['results']: print(m['uid'], '|', m['name'][:80], '|', m.get('faceCount'), '| dl', m.get('isDownloadable'), '|', (m.get('license') or {}).get('label') if isinstance(m.get('license'), dict) else '')
    u = r.get('next')
    if not u: break
    time.sleep(3)
