# map contact-sheet positions to model ids: python3 tools/pick.py <slug>:<i>[,<i>...] ...   (same order as tools/sheet.py)
import json, sys
for a in sys.argv[1:]:
    s, idx = a.split(':')
    R = json.load(open(f'search/{s}.json')); seen = set(); L = []
    for m in sorted(R, key=lambda m: (bool(m['flag']), -m['likes'])):
        if m['uid'] in seen: continue
        seen.add(m['uid']); L.append(m)
    for i in idx.split(','):
        m = L[int(i)]
        print(m['uid'], '|', m['name'][:50], '|', m['by'], '|', m['lic'], '|', m['faces'], 'f |', m['likes'], 'L |', m['pub'], '|', m['flag'])
