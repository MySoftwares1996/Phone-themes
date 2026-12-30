# wsheet.py n n n…: those pages of the browser's sheet side by side in $S/snap/x.png
import os,sys
from PIL import Image
S=os.environ['S']; ims=[Image.open(f'{S}/web/w/{int(k):02d}.png').convert('RGB') for k in sys.argv[1:]]
H=max(i.size[1] for i in ims); W=sum(i.size[0] for i in ims)+16*(len(ims)-1); o=Image.new('RGB',(W,H),'white'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.size[0]+16
if W>2300: o=o.resize((2300,int(H*2300/W)),Image.LANCZOS)
o.save(S+'/snap/x.png'); print(o.size)
