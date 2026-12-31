"""A fast hand and eye for the virtual phones (ANDROID_SERIAL says which). The finger goes through the emulator's console, pictures are
taken from outside the phone (0.1 s), and a step waits only until the picture stands still.
vp.py name step…  one sheet of pictures in snap/<name>.png. Steps, places in dp:
  tap:x:y[:label[:most seconds]]   hold:x:y[:label]   drag:x0:y0:x1:y1:ms[:label]   key:BACK[:label]   sh:command   wait:seconds   see:label
  film:seconds:pictures[:label]    pictures of what moves now
  stay:x0:y0:x1:y1:ms:label        a drag whose finger stays down for the picture; then let:label or drag on with to:x:y:ms:label"""
import os, socket, subprocess, sys, time, glob, shutil
from PIL import Image, ImageChops, ImageDraw
S=os.environ['S']; SER=os.environ.get('ANDROID_SERIAL','emulator-5554'); ADB=[S+'/sdk/platform-tools/adb','-s',SER]; D=3; TOP=13; T0=time.time()
SHOTS=f'{S}/host/{SER[-4:]}'; os.makedirs(SHOTS,exist_ok=True)
class Console:
    def __init__(s):
        s.s=socket.create_connection(('127.0.0.1',int(SER[-4:])),5); s.s.settimeout(20); time.sleep(.05); s.s.recv(4096)
        p=os.path.expanduser('~/.emulator_console_auth_token'); t=open(p).read().strip() if os.path.exists(p) else ''
        if t: s.do(f'auth {t}')
    def do(s,c):
        s.s.sendall((c+'\n').encode()); r=b''
        while not (r.rstrip().endswith(b'OK') or b'KO' in r): r+=s.s.recv(65536)
        return r.decode(errors='replace')
C=Console(); at=[0,0]
def sh(c,t=120):
    try: return subprocess.run(ADB+['shell',c],capture_output=True,text=True,errors='replace',timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: print('slow:',c[:70]); return ''
def look():
    for f in glob.glob(SHOTS+'/*.png'): os.remove(f)
    C.do(f'screenrecord screenshot {SHOTS}/'); f=glob.glob(SHOTS+'/*.png')[0]; im=Image.open(f).convert('RGB'); im.load(); return im.crop((0,TOP,1080,TOP+2374))
def small(im): return im.crop((0,140,1080,2300)).resize((135,270)).convert('L')
def far(a,b): return max(ImageChops.difference(small(a),small(b)).getdata())>14
def moves(before,most=9):
    """Waits until something changes: a busy phone answers late."""
    t0=time.time()
    while time.time()-t0<most:
        if far(before,look()): return True
        time.sleep(.15)
    return False
def still(most=25,quiet=1.2,before=None,start=9):
    """Waits until nothing moves any more (after it began to, when given the picture before); the last picture."""
    if before is not None: moves(before,start)
    t0=time.time(); a=look(); since=time.time()
    while time.time()-t0<most:
        time.sleep(.25); b=look()
        if far(a,b): since=time.time()
        a=b
        if time.time()-since>quiet: break
    return a
def put(x,y,down=1): at[:]=[x,y]; C.do(f'event mouse {round(x*D)} {round(y*D)+TOP} 0 {down}')
def up():
    """Told twice: a phone that is very busy drops a touch now and then, and the finger would lie on for good. Told of what it knows, it does nothing."""
    put(*at,0); time.sleep(.05); put(*at,0)
def tap(x,y,go=False,start=9,most=25):
    """go: waits for what it does, and gives the picture then."""
    a=look() if go else None; put(x,y); time.sleep(.06); put(x,y); time.sleep(.06); up(); return still(most,before=a,start=start) if go else None
def hold(x,y,most=9):
    """Until something answers; the picture when all is still again."""
    a=look(); put(x,y); time.sleep(.9); moves(a,most); up(); return still()
def move(x1,y1,ms,x0=None,y0=None):
    if x0 is not None: put(x0,y0)
    x0,y0=at; n=max(4,ms//14); t0=time.time()
    for k in range(1,n+1):
        while (time.time()-t0)*1000<ms*k/n: time.sleep(.001)
        put(x0+(x1-x0)*k/n,y0+(y1-y0)*k/n)
def drag(x0,y0,x1,y1,ms,rest=0): move(x1,y1,ms,x0,y0); time.sleep(rest/1000); up()
def film(seconds,n):
    r=[]; t0=time.time()
    for k in range(n):
        while time.time()-t0<seconds*k/n: time.sleep(.004)
        t=time.time()-t0; r.append((t,look()))
    return r
def changes(most=25,rest=2.5,every=.12,cut=None):
    """Films until all has been still for `rest` seconds (after the first change); only the pictures that differ from the one before."""
    t0=time.time(); r=[(0,look())]; last=time.time(); began=False
    while time.time()-t0<most:
        time.sleep(every); im=look(); a,b=(small(r[-1][1]),small(im)) if cut is None else (r[-1][1].crop(cut),im.crop(cut))
        if max(ImageChops.difference(a.convert('L'),b.convert('L')).getdata())>6: r.append((time.time()-t0,im)); last=time.time(); began=True
        elif began and time.time()-last>rest: break
    return r
def pick(r,n):
    """At most n of them, evenly, the first and the last with them."""
    return r if len(r)<=n else [r[round(i*(len(r)-1)/(n-1))] for i in range(n)]
class Sheet:
    def __init__(s,name,cols=6): s.name,s.cols,s.p=name,cols,[]
    def add(s,im,label): s.p.append((label,im.resize((270,594)))); return im
    def save(s):
        r=(len(s.p)-1)//s.cols+1; o=Image.new('RGB',(s.cols*276,r*620),'white'); g=ImageDraw.Draw(o)
        for i,(l,im) in enumerate(s.p): x,y=(i%s.cols)*276,(i//s.cols)*620; o.paste(im,(x,y+22)); g.text((x+4,y+3),l[:34],fill='black',font_size=15)
        p=f'{S}/snap/{s.name}.png'; o.save(p); print(f'{time.time()-T0:.0f}s {p} {o.size}'); return p
def log(pat,n=12,cut=220): return sh(f"logcat -d | grep -E '{pat}' | cut -c1-{cut} | tail -{n}")
def run(name,steps,cols=6):
    b=Sheet(name,cols)
    for s in steps:
        k,_,r=s.partition(':'); t=time.time()
        if k=='sh': o=sh(r); o and print(o); continue
        if k=='wait': time.sleep(float(r)); continue
        if k=='see': b.add(still(),r); continue
        a=r.split(':')
        if k=='film':
            for q,im in film(float(a[0]),int(a[1])): b.add(im,f'{a[2] if len(a)>2 else ""} {q:.2f}s')
            continue
        was=look()
        n={'tap':2,'hold':2,'drag':5,'stay':5,'to':3,'key':1,'let':0}[k]; v=[float(x) for x in a[:n]] if k!='key' else a[:1]; l=a[n] if len(a)>n else ''; most=float(a[n+1]) if len(a)>n+1 else 25
        if k=='tap': tap(*v)
        elif k=='hold': hold(*v)
        elif k=='drag': drag(*v)
        elif k=='stay': move(v[2],v[3],v[4],v[0],v[1])
        elif k=='to': move(*v)
        elif k=='let': up()
        elif k=='key': sh(f'input keyevent KEYCODE_{v[0]}')
        if l: b.add(still(most,before=was,start=6),f'{l} {time.time()-t:.0f}s')
    return b.save() if b.p else None
if __name__=='__main__': run(sys.argv[1],sys.argv[2:])
