# list nodes / meshes / materials / images of a glTF (data only)
import sys, json
for f in sys.argv[1:]:
    g = json.load(open(f))
    print(f.split('/')[-1], 'nodes', [(n.get('name'), n.get('mesh'), n.get('translation'), n.get('scale')) for n in g.get('nodes', [])][:8])
    for m in g.get('meshes', []):
        for p in m['primitives']:
            a = g['accessors'][p['attributes']['POSITION']]; print('   mesh', m.get('name'), 'verts', a['count'], 'min', [round(v, 2) for v in a['min']], 'max', [round(v, 2) for v in a['max']], 'mat', g['materials'][p['material']].get('name') if 'material' in p else None)
    print('   images', [i.get('uri') for i in g.get('images', [])])
