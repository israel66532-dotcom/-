# usage: get.sh id...   downloads FSD50K clips
S=/tmp/claude-0/s/259554362446/scratchpad/sound; mkdir -p $S/dl/fsd
python3 -I -c "
import sys;sys.path.insert(0,'$S/tools')
import fsd
for k in sys.argv[1:]:
  if k in fsd.db: print(k,fsd.db[k]['sp'])
  else: print('missing',k,file=sys.stderr)" "$@" | while read k sp; do [ -s $S/dl/fsd/$k.wav ] || echo "$k $sp"; done | xargs -P4 -n2 sh -c 'curl -sSfL -A asset-client -m 100 -o '$S'/dl/fsd/$0.wav "https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/$1/$0.wav" || echo fail $0'
