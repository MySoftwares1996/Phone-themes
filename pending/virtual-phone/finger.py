"""A real finger through the emulator's console: quick swipes keep their speed. finger.swipe(x0,y0,x1,y1,ms) in the phone's pixels."""
import os,socket,time
W,H=1080,2374
def _open():
    s=socket.create_connection(('127.0.0.1',int(os.environ.get('ANDROID_SERIAL','emulator-5554')[-4:])),5); s.settimeout(5); time.sleep(.05); s.recv(4096)
    p=os.path.expanduser('~/.emulator_console_auth_token'); t=open(p).read().strip() if os.path.exists(p) else ''
    if t: s.sendall(f'auth {t}\n'.encode()); time.sleep(.05); s.recv(4096)
    return s
def path(points,rest=0):
    """points: (x, y, ms after the first)"""
    s=_open(); t0=time.time()
    for i,(x,y,ms) in enumerate(points):
        while (time.time()-t0)*1000<ms: time.sleep(.001)
        s.sendall(f'event mouse {int(x)} {int(y)} 0 1\n'.encode())
    if rest: time.sleep(rest/1000)
    x,y,_=points[-1]; s.sendall(f'event mouse {int(x)} {int(y)} 0 0\n'.encode()); time.sleep(.05)
    try: r=s.recv(65536).decode(errors='replace')
    except Exception as e: r=str(e)
    s.sendall(b'quit\n'); s.close(); return r
def swipe(x0,y0,x1,y1,ms,steps=None,rest=0):
    n=steps or max(3,ms//12)
    return path([(x0+(x1-x0)*k/n,y0+(y1-y0)*k/n,ms*k/n) for k in range(n+1)],rest)
if __name__=='__main__':
    import sys
    a=[int(v) for v in sys.argv[1:]]; print(swipe(*a)[-200:])
