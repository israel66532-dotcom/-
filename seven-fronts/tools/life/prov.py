# usage: python3 -I tools/prov.py <uid> [<uid> ...]   -> prov/<uid>.json + printed summary. Slow on purpose (API rate limit).
import fcntl
import json, sys, time, urllib.request as U, urllib.error, urllib.parse as P, os
class _R:
    def __init__(s,b): s.b=b
    def read(s): return s.b
def _open(rq, timeout=40):
    import os as _o
    with open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'..','api.lock'),'w') as f:
        fcntl.flock(f, fcntl.LOCK_EX)   # one request at a time across my scripts
        return _R(U.urlopen(rq, timeout=timeout).read())
def g(u, t=40):
    for a in range(5):
        try:
            return json.loads(_open(U.Request(u, headers={'User-Agent': 'asset-client'}), timeout=t).read())
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(20 + 20 * a); continue
            return {'_err': e.code, '_body': e.read(300).decode(errors='replace')}
        except Exception as e:
            time.sleep(5); last = repr(e)
    return {'_err': 'fail'}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'prov')
for uid in sys.argv[1:]:
    p = os.path.join(out, uid + '.json')
    if os.path.exists(p):
        d = json.load(open(p))
    else:
        m = g('https://api.sketchfab.com/v3/models/' + uid); time.sleep(2.5)
        if '_err' in m: print(uid, 'ERR', m); continue
        c = g('https://api.sketchfab.com/v3/comments?' + P.urlencode({'model': uid, 'count': 24})); time.sleep(2.5)
        un = m['user']['username']
        o = g('https://api.sketchfab.com/v3/models?' + P.urlencode({'user': un, 'count': 24, 'sort_by': '-likeCount'})); time.sleep(2.5)
        d = {'m': m, 'c': c, 'o': o}
        json.dump(d, open(p, 'w'), ensure_ascii=False)
    m, c, o = d['m'], d['c'], d['o']
    print('=' * 100)
    print(m['name'], '| by', m['user']['displayName'], '(' + m['user']['username'] + ')', '| lic', (m.get('license') or {}).get('label'), '| dl', m.get('isDownloadable'), '| faces', m.get('faceCount'), '| pub', (m.get('publishedAt') or '')[:10], '| views', m.get('viewCount'), 'likes', m.get('likeCount'))
    print(' url', m.get('viewerUrl'))
    print(' tags:', ', '.join(t['name'] for t in m.get('tags', [])), '| cats:', ', '.join(t['name'] for t in m.get('categories', [])))
    print(' desc:', (m.get('description') or '').replace('\n', ' / ')[:1200])
    print(' account:', m['user'].get('account'), '| profile', m['user'].get('profileUrl'))
    for x in (c.get('results') or [])[:14]: print('  comment by', x.get('user', {}).get('displayName'), ':', (x.get('body') or '').replace('\n', ' ')[:260])
    print(' other uploads (' + str(len(o.get('results') or [])) + '):', ' | '.join(x['name'][:38] + (' [dl]' if x.get('isDownloadable') else '') for x in (o.get('results') or [])[:24]))
