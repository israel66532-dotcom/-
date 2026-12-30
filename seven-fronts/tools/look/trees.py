import json,sys
T=[('pine_a','pine',4.8,.8,.078),('pine_b','pine',4.3,.8,.078),('pine_c','umbrella',4.7,.6,.078),('cyp_a','cypress',5.4,.5,.055),('cyp_b','cypress',4.8,.5,.055),('olive_a','olive',3.2,.7,.08),('olive_b','olive',2.6,.7,.075),('olive_c','olive',2.9,.7,.085),('palm_a','palm',5.4,1,.09),('palm_b','palm',5.0,1,.09),
('jaca','oak',3.7,.5,.064),('oak_a','oak',3.5,.7,.075),('euca','euca',6.0,1,.088),('acacia','acacia',2.8,.6,.085),('citrus','citrus',2.0,.5,.066)]
W=sys.argv[1]
if len(sys.argv)>2:   # second pass: tints that bring every kind to its brightness
    d=json.load(open(W+'/assets/trees.json'))
    for l,t in zip(d['layers'],T):
        m=l['mean']; L=.2126*m[0]+.7152*m[1]+.0722*m[2]; k=t[4]/L; l['tint']=[round(k,3)]*3
        if t[0]=='olive_c': l['tint']=[round(k,3),round(k*1.04,3),round(k,3)]
        print(l['key'],round(L,4),l['tint'][0])
    json.dump(d,open(W+'/assets/trees.json','w'),indent=1)
else: json.dump([dict(key='T_'+k,kind=n,h=h,flex=f) for k,n,h,f,_ in T],open('pl/bake/trees.json','w'))
