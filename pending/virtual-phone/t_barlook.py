"""The status bar over the theme's own home screen, as it is seen: a picture of the top of the screen, and whether the bar's
upper rows are lighter than the wallpaper just under it (the gleam that the owner saw as a band, 2 Jan). t_barlook.py home"""
import os,subprocess,struct,time,sys,zlib,re
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'; T=time.time()
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def grab():
    d=subprocess.run([A,'exec-out','screencap'],capture_output=True,timeout=60).stdout
    if len(d)<16: return None
    w,h,_,_=struct.unpack('<4I',d[:16]); return w,h,d
def px(g,x,y):
    w,h,d=g; i=16+(y*w+x)*4; return tuple(d[i:i+3])
def keep(g,path,rows):
    w,h,d=g; rows=min(rows,h); raw=b''.join(b'\0'+d[16+y*w*4:16+(y+1)*w*4] for y in range(rows))
    part=lambda k,b: struct.pack('>I',len(b))+k+b+struct.pack('>I',zlib.crc32(k+b)&0xffffffff)
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+part(b'IHDR',struct.pack('>IIBBBBB',w,rows,8,6,0,0,0))+part(b'IDAT',zlib.compress(raw,6))+part(b'IEND',b''))
def says(ok,what,more=''): print(f'{time.time()-T:5.0f}s','PASS' if ok else 'FAIL',what,more,flush=True); return ok
def bar():
    m=re.search(r'PhoneThemesStatusBar[\s\S]{0,2000}?[fF]rame=\[\d+,(\d+)\]\[\d+,(\d+)\]',sh('dumpsys window windows'))
    if m and int(m.group(2))>int(m.group(1)): return int(m.group(2))
    n=re.search(r'statusBars[^\n]*?frame=\[\d+,\d+\]\[\d+,(\d+)\]',sh('dumpsys window')); return int(n.group(1)) if n else 0
def home():
    sh('input keyevent KEYCODE_HOME'); time.sleep(8)
    g=grab(); b=bar()
    if not g or b<=8: return says(False,'the bar over the home screen','no picture or no height of the bar')
    keep(g,f'{S}/snap/barlook-home.png',b+300)
    # Left and right edges only: the time and the battery stand between. Light added over the wallpaper shows as a higher sum.
    xs=(12,40,g[0]-40,g[0]-12); top=[sum(px(g,x,6)) for x in xs]; under=[sum(px(g,x,b+8)) for x in xs]
    lift=max(t-u for t,u in zip(top,under))
    print('bar',b,'top',top,'under',under,flush=True)
    print(sh('logcat -d -s PhoneThemes | grep "Status bar" | tail -4'),flush=True)
    says(lift<=24,'the bar over the home screen is clear glass, no lighter band at its top',f'lighter by {lift} (sum of red, green, blue)')
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}')
    print('done',flush=True)
