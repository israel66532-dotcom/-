import json,sys,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','search')
for g in sys.argv[1:]:
    print('##',g)
    for i,m in enumerate(json.load(open(D+'/'+g+'.json'))): print(i,m['uid'],m['name'][:44],'|',m['by'][:20],m['faces'],m['likes'],m['lic'],m['flag'])
