# python3 -I sbs.py out.png a.png b.png ... [cols]   grid, half size
import sys
from PIL import Image
a=sys.argv[1:]; cols=2
if a[-1].isdigit(): cols=int(a.pop())
im=[Image.open(f).convert('RGB').resize((1000,562),Image.LANCZOS) for f in a[1:]]
r=(len(im)+cols-1)//cols; o=Image.new('RGB',(1000*cols,562*r))
for i,m in enumerate(im): o.paste(m,((i%cols)*1000,(i//cols)*562))
o.save(a[0])
