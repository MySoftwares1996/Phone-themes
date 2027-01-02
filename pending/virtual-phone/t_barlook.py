"""The status bar over the theme's own home screen, as it is seen (owner, 2 Jan: "not matching with wallpaper").
home: Home pressed on the home screen. back: Home from an app. Each takes a picture of the top of the home screen, asks
whether the bar's top is lighter than the wallpaper just under it (a gleam of its own), and how long it stayed solid, a
picture of what was there a moment before, after the home screen came. t_barlook.py home back"""
import os,subprocess,struct,time,sys,zlib,re
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'; T=time.time()
CLEAR_MS=1800  # 950 ms of cover as any own screen comes, and some for a slow phone
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def grab():
    d=subprocess.run([A,'exec-out','screencap'],capture_output=True,timeout=60).stdout
    if len(d)<16: return None
    w,h,_,_=struct.unpack('<4I',d[:16]); return w,h,d
def px(g,x,y):
    w,h,d=g; i=16+(y*w+x)*4; return sum(d[i:i+3])
def keep(g,path,rows):
    w,h,d=g; rows=min(rows,h); raw=b''.join(b'\0'+d[16+y*w*4:16+(y+1)*w*4] for y in range(rows))
    part=lambda k,b: struct.pack('>I',len(b))+k+b+struct.pack('>I',zlib.crc32(k+b)&0xffffffff)
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+part(b'IHDR',struct.pack('>IIBBBBB',w,rows,8,6,0,0,0))+part(b'IDAT',zlib.compress(raw,6))+part(b'IEND',b''))
def says(ok,what,more=''): print(f'{time.time()-T:5.0f}s','PASS' if ok else 'FAIL',what,more,flush=True); return ok
def bar():
    m=re.search(r'PhoneThemesStatusBar[\s\S]{0,2000}?[fF]rame=\[\d+,(\d+)\]\[\d+,(\d+)\]',sh('dumpsys window windows'))
    if m and int(m.group(2))>int(m.group(1)): return int(m.group(2))
    n=re.search(r'statusBars[^\n]*?frame=\[\d+,\d+\]\[\d+,(\d+)\]',sh('dumpsys window')); return int(n.group(1)) if n else 0
def lines():
    out=[]
    for l in sh('logcat -d -s PhoneThemes').splitlines():
        m=re.match(r'\d+-\d+ (\d+):(\d+):([\d.]+)\s',l)
        if m and ('Status bar' in l or 'Bar:' in l): out.append((int(m.group(1))*3600+int(m.group(2))*60+float(m.group(3)),l[l.find('PhoneThemes:')+13:]))
    return out
def mode_now():
    m=[w for _,w in lines() if w.startswith('Status bar: clear') or w.startswith('Status bar: solid') or w.startswith('Status bar: away')]
    return m[-1] if m else '?'
def watch(what,name):
    """After Home: the time from the home screen's coming to the bar being clear, the picture, and the gleam."""
    before=mode_now(); sh('logcat -c'); sh('input keyevent KEYCODE_HOME'); time.sleep(9)
    got=lines()
    for t,w in got: print('   ',w[:200],flush=True)
    came=[t for t,w in got if w.startswith('Status bar: MainActivity came')]
    if not came: return says(False,f'{what}: the home screen came','not told of by the bar')
    told=[w for t,w in got if w.startswith('Status bar: MainActivity came')][0]
    says('said null' not in told,f'{what}: the home screen hears from Android whether it has the say over its bar',told[told.find('said'):])
    after=[(t,w) for t,w in got if t>=came[0] and (w.startswith('Status bar: clear') or w.startswith('Status bar: solid') or w.startswith('Status bar: away'))]
    clear=[t for t,w in after if w.startswith('Status bar: clear')]
    if clear: ms=int((clear[0]-came[0])*1000)
    elif not after and before.startswith('Status bar: clear'): ms=0
    else: ms=None
    says(ms is not None and ms<=CLEAR_MS,f'{what}: the bar is clear glass soon after the home screen comes',f'after {ms} ms' if ms is not None else 'still solid after 9 s')
    g=grab(); b=bar()
    if not g or b<=8: return says(False,f'{what}: a picture of the bar','no picture or no height of the bar')
    keep(g,f'{S}/snap/barlook-{name}.png',b+300)
    # The left edge, left of the time: the wallpaper there is even on GitHub's phone, so a lighter top is the bar's own.
    xs=(12,24,40); top=[sum(px(g,x,y) for y in (4,6,8))//3 for x in xs]; under=[sum(px(g,x,y) for y in (b+6,b+8,b+10))//3 for x in xs]
    lift=max(t-u for t,u in zip(top,under)); print('    bar',b,'top',top,'under',under,flush=True)
    says(lift<=24,f'{what}: no lighter band at the top of the bar',f'lighter by {lift} (red, green and blue summed)')
def home(): watch('Home pressed on the home screen','home')
def back():
    sh('am start -n com.google.android.calculator/com.android.calculator2.Calculator'); time.sleep(6)
    watch('Home from an app','back')
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}')
    print('done',flush=True)
