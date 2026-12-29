# author statements about AI for every used model: python3 -I aicheck.py
import json, glob, re, struct, time, urllib.request as U
urls = {}
for f in glob.glob('/home/user/-/seven-fronts/assets/models/*.bin'):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; c = json.loads(b[8:8 + n]).get('credit') or {}
    for x in [c] + (c.get('also') or []): urls.setdefault(x.get('url', '?'), []).append(f.split('/')[-1][:-4])
seen_user = {}
for u, k in urls.items():
    m = re.search(r'([0-9a-f]{32})', u)
    if not m: print('NOUID', u, k); continue
    for a in range(5):
        try: d = json.loads(U.urlopen(U.Request('https://api.sketchfab.com/v3/models/' + m[1], headers={'User-Agent': 'asset-client'}), timeout=60).read()); break
        except Exception as e: d = None; time.sleep(20)
    if not d: print('ERR', u); continue
    t = ' '.join(x['name'] for x in d.get('tags', [])); s = (d.get('description') or '')
    keys = [q for q in d if 'ai' in q.lower() and q.lower() not in ('embedurl',) ]
    hit = re.findall(r'.{0,60}(?:\bai\b|\bA\.I|generat|claude|gpt|llm|meshy|tripo|hunyuan|rodin|midjourney|prompt|procedural|script|python).{0,80}', (t + ' | ' + s).replace('\n', ' '), re.I)
    print(','.join(k), '|', d['name'], '|', d['user']['username'], '| AIFIELDS', {q: d[q] for q in keys if not isinstance(d[q], (dict, list))}, '| HIT', hit[:6]); time.sleep(2.5)
