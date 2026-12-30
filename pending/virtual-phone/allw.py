"""allw.py: turns over the sheet of all widgets (allw/index.sheet.tsx), one full picture a page: $S/allw/p/NN.png."""
from eyes import *
import io
from PIL import Image
D_=S+'/allw/p'; os.makedirs(D_,exist_ok=True)
def full(): return Image.open(io.BytesIO(subprocess.run(ADB+['exec-out','screencap','-p'],capture_output=True).stdout)).convert('RGB')
def at():
    n=find('~^sheet \\d+ of'); return n and (int(n.name.split()[1]),int(n.name.split()[3].rstrip(':')),n.name.split(': ',1)[1])
go_home(); p=until(at,60,1); print(p); last=None
for k in range(80):
    p=until(lambda: (lambda q: q if q and q[0]!=last else None)(at()),20,.3)
    if not p: print('no next page after',last); break
    still(5); full().save(f'{D_}/{p[0]:02d}.png'); print(f'{time.time()-T0:5.0f}s',*p,flush=True); last=p[0]
    if p[0]==p[1]: break
    R.tap(180,500)
says(last and p and p[0]==p[1],'sheet of all widgets',f'{last} pages'); print('done',FAILS)
