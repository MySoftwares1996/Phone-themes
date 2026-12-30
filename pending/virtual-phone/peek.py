# peek.py [w]: both phones' screens beside each other in snap/peek.png, taken through the emulators' consoles (disturbs no running test)
import socket,os,time,glob,sys
from PIL import Image
S=os.environ['S']; o=Image.new('RGB',(740,800),'white')
for i,p in enumerate((5556,5558)):
    d=f'{S}/host/peek{p}'; os.makedirs(d,exist_ok=True); [os.remove(f) for f in glob.glob(d+'/*')]
    try:
        s=socket.create_connection(('127.0.0.1',p),5); s.settimeout(15); time.sleep(.1); s.recv(4096); t=open(os.path.expanduser('~/.emulator_console_auth_token')).read().strip()
        def do(c):
            s.sendall((c+'\n').encode()); r=b''
            while not (r.rstrip().endswith(b'OK') or b'KO' in r): r+=s.recv(65536)
        do('auth '+t); do(f'screenrecord screenshot {d}/'); im=Image.open(glob.glob(d+'/*.png')[0]).convert('RGB').crop((0,13,1080,2387)).resize((364,800)); o.paste(im,(i*370,0))
    except Exception as e: print(p,type(e).__name__,e)
o.save(S+'/snap/peek.png')
