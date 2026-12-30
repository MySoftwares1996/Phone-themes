"""allwfast.py: goes on turning the sheet of all widgets by pictures alone (no names are read), from the page that is on the screen."""
from eyes import *
import io
from PIL import Image
D_=S+'/allw/p'; os.makedirs(D_,exist_ok=True)
def raw():
    b=subprocess.run(ADB+['exec-out','screencap'],capture_output=True).stdout; w,h=struct.unpack('<II',b[:8]); return Image.frombuffer('RGBA',(w,h),b[16:16+w*h*4],'raw','RGBA',0,1).convert('RGB')
small=lambda im: im.crop((0,130,1080,1700)).resize((108,157)).convert('L').tobytes()
def far(a,b): return sum(1 for x,y in zip(a,b) if abs(x-y)>14)
def at():
    n=find('~^sheet \\d+ of'); return n and (int(n.name.split()[1]),int(n.name.split()[3].rstrip(':')),n.name.split(': ',1)[1])
import struct
k,n,_=until(at,60,1); im=raw(); s0=small(im)
while True:
    im.save(f'{D_}/{k:02d}.png',compress_level=1); print(f'{time.time()-T0:5.0f}s {k} of {n}',flush=True)
    if k==n: break
    R.tap(180,560); t=time.time(); last=None
    while time.time()-t<25:
        im=raw(); q=small(im)
        if far(q,s0)>60 and last is not None and far(q,last)<4: break
        last=q
    else: print('page did not turn after',k); 
    s0=q; k+=1
p=at(); says(p and p[0]==k==n,'sheet of all widgets',p); print('done',FAILS)
