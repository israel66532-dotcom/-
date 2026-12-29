# copy the built parts into the game; only lists files that are no longer used
import re,shutil,os
S='/tmp/claude-0/s/259554362446/scratchpad/props/dist/'; R='/home/user/-/seven-fronts/'
js=open(S+'props-data.js').read(); fs=sorted(set(re.findall(r'[bs]\d+[amn]\.webp',js)))+['parts.bin']
for f in fs: shutil.copyfile(S+f,R+'assets/props/'+f)
shutil.copyfile(S+'props-data.js',R+'src/props-data.js')
print('installed',len(fs),'files',round(sum(os.path.getsize(R+'assets/props/'+f) for f in fs)/1e6,2),'MB; unused:',[f for f in os.listdir(R+'assets/props') if f not in fs])
