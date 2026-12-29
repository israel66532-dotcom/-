import sys;from PIL import Image,ImageDraw
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);fs=sys.argv[4:]
ims=[]
for f in fs:
  i=Image.open(f).convert('RGB');i=i.resize((w,i.height*w//i.width));ImageDraw.Draw(i).text((5,4),f.split('/')[-1],fill='yellow',stroke_width=2,stroke_fill='black');ims.append(i)
h=max(i.height for i in ims);C=Image.new('RGB',(c*w,-(-len(ims)//c)*h))
for n,i in enumerate(ims):C.paste(i,(n%c*w,n//c*h))
C.save(o,quality=86)
