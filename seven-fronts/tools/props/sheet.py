import sys
from PIL import Image
out,w,cols,*f=sys.argv[1:]; w=int(w);cols=int(cols); I=[Image.open(x).convert('RGB') for x in f]; h=max(int(i.height*w/i.width) for i in I)
S=Image.new('RGB',(w*cols,h*((len(I)+cols-1)//cols)))
for k,i in enumerate(I): S.paste(i.resize((w,int(i.height*w/i.width))),(k%cols*w,k//cols*h))
S.save(out)
