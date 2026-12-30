# allwsheet.py <first> <last>: those pages of the sheet of all widgets side by side in $S/snap/x.png, cut below the last card.
import os,sys
from PIL import Image
S=os.environ['S']; a,b=int(sys.argv[1]),int(sys.argv[2]); ims=[]
for k in range(a,b+1):
    f=f'{S}/allw/p/{k:02d}.png'
    if not os.path.exists(f): continue
    im=Image.open(f); g=im.convert('L'); w,h=im.size; bg=g.getpixel((w-6,h-300)); low=h-90
    while low>300 and max(abs(p-bg) for p in g.crop((0,low-12,w,low)).resize((180,2)).getdata())<6: low-=12
    ims.append(im.crop((0,130,w,min(h,low+10))))
H=max(i.size[1] for i in ims); W=sum(i.size[0] for i in ims)+20*(len(ims)-1); o=Image.new('RGB',(W,H),'white'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.size[0]+20
if W>2200: o=o.resize((2200,int(H*2200/W)),Image.LANCZOS)
o.save(S+'/snap/x.png'); print(o.size,len(ims))
