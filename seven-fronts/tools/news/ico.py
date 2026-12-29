import re,sys
d='/tmp/claude-0/s/259554362446/scratchpad/news/ico/package/icons/outline/'
m=dict(lighthouse='building-lighthouse',warn='alert-triangle',urgent='urgent',clear='shield-check',shelter='home-shield',ship='ship',anchor='anchor',plane='plane',factory='building-factory-2',farm='tractor',store='building-store',chip='cpu',bolt='bolt',drop='droplet',flame='flame',mine='mountain',coins='coins',x='x',lock='lock',ban='ban',tool='tool',door='door-enter',clock='clock',fish='fish-hook',check='check',boat='sailboat',go='chevron-left')
print('// Icons: Tabler Icons (MIT), outline set, path data only.\nconst ICO = {')
for k,f in m.items():
    s=open(d+f+'.svg').read(); p=[x for x in re.findall(r'<path[^>]*?\sd="([^"]+)"',s) if x!='M0 0h24v24H0z']
    print("  %s: '%s',"%(k,''.join(p)))
print('};')
