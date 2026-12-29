cd /tmp/claude-0/s/259554362446/scratchpad/audit
B=$(python3 -I -c "
import json;e=json.load(open('out/irq-ents.json'));b=e.get('hq') or [[60,180]];x,z=b[0]
k='dronebase airbase tech tower irondome beam sling arrow'.split()
print(json.dumps([[n,x-16+11*(i%4),z+14+11*(i//4)] for i,n in enumerate(k)]));open('out/bpos','w').write(f'blds:{x},{z+17},52,0 blds2:{x},{z+17},52,3.1')")
ADD="$B" node tools/shots2.cjs irq med $(cat out/bpos)
for m in isr leb yem; do node tools/shots2.cjs $m med $(cat out/v_$m.txt); done
echo DONE
