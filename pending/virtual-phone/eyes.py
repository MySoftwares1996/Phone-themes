"""Works the phone by the names on its screen (Eyes.java reads them, a second a time) with the finger and the eye of vp.py.
eyes.py                      prints what is on the screen, one line each: place, what it is, its name
eyes.py press:Name wait:Name hold:Name back home see:label …   does these steps, one picture after each step with a label"""
import os, re, select, subprocess, sys, time
import vp
from vp import *
P='com.phonethemes.launcher'
class Node:
    def __init__(s,f):
        s.l,s.t,s.r,s.b=map(int,f[1:5]); s.flags,s.cls,s.state,s.desc,s.text=f[5:10]; s.x,s.y=(s.l+s.r)/2/D,(s.t+s.b)/2/D
    name=property(lambda s: s.desc or s.text); on=property(lambda s: 'X' in s.flags or 'on' in s.state.lower().split()); can=property(lambda s: 'c' in s.flags or 'l' in s.flags or 'e' in s.flags)
    off=property(lambda s: 'd' in s.flags)
    def __repr__(s): return f"{s.l//3:4d} {s.t//3:4d} {s.r//3:4d} {s.b//3:4d} {s.flags} {s.cls:10.10s} {s.state} | {s.desc} | {s.text}"
class Reader:
    p=None; got=b''
    def start(s):
        if s.p: s.p.kill()
        # One that was left behind holds the only place there is.
        sh("pkill -f 'process / Eye[s]'",20)
        s.p=subprocess.Popen(ADB+['shell','CLASSPATH=/data/local/tmp/eyes.dex app_process / Eyes 2>/dev/null'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0); s.got=b''; s.line(110)
    def line(s,most):
        """The next line. (Read by hand: what lies in Python's own buffer, `select` does not see.)"""
        end=time.time()+most
        while b'\n' not in s.got:
            if not select.select([s.p.stdout],[],[],max(0,end-time.time()))[0]: raise TimeoutError('the eye does not answer')
            more=os.read(s.p.stdout.fileno(),65536)
            if not more: raise EOFError('the eye is gone')
            s.got+=more
        r,s.got=s.got.split(b'\n',1); return r.decode(errors='replace').rstrip('\r')
    def read(s,which='all'):
        t0=time.time()
        for go in range(8):
            # A phone that is busy lets nobody in at first: later it does.
            if go: time.sleep(min(2+3*go,15))
            try:
                if not s.p or s.p.poll() is not None: s.start()
                s.p.stdin.write((which+'\n').encode()); w,n=[],[]
                while True:
                    f=s.line(60).split('\t')
                    if f[0]=='end':
                        # A reader that has only just begun does not know the windows yet, nor does a busy phone.
                        if w or time.time()-t0>25: return w,n
                        time.sleep(.5); w,n=[],[]; s.p.stdin.write((which+'\n').encode()); s.p.stdin.flush(); continue
                    if f[0]=='w': w.append(f[1:])
                    elif f[0]=='n' and len(f)>=10: n.append(Node(f))
            except (TimeoutError,EOFError,BrokenPipeError,ValueError) as e: print('eye:',e,flush=True); s.p.kill(); s.p=None
        return [],[]
    def tap(s,x,y):
        """A tap in dp: down and up in one go."""
        for go in range(6):
            if go: time.sleep(min(2+3*go,15))
            try:
                if not s.p or s.p.poll() is not None: s.start()
                s.p.stdin.write(f'tap {x*D} {y*D}\n'.encode()); s.p.stdin.flush()
                while not s.line(60).startswith('end'): pass
                return
            except (TimeoutError,EOFError,BrokenPipeError) as e: print('eye:',e,flush=True); s.p.kill(); s.p=None
R=Reader()
def names(which='all'): return R.read(which)[1]
def is_it(n,what):
    """'Name': one of its names is that. '~words': a pattern somewhere in them."""
    if what.startswith('~'): return any(re.search(what[1:],v) for v in (n.desc,n.text))
    return what in (n.desc,n.text)
def find(what,ns=None,last=True):
    """The one that can be pressed before one that only says it, the topmost window first, the last drawn first."""
    ns=names() if ns is None else ns; h=[n for n in ns if is_it(n,what) and n.r>n.l and n.b>n.t]; c=[n for n in h if n.can]
    return (c or h)[-1 if last else 0] if h else None
def wait(what,most=40):
    """Until one of these names (a list, or one) is there: its node, else None."""
    t=time.time(); w=[what] if isinstance(what,str) else what
    while True:
        ns=names()
        for x in w:
            n=find(x,ns)
            if n: return n
        if time.time()-t>most: return None
        time.sleep(.3)
def gone(what,most=25):
    t=time.time()
    while time.time()-t<most:
        if not find(what): return True
        time.sleep(.3)
    return False
def rested(what,most=40):
    """As wait, but where it stands still."""
    n=wait(what,most)
    for _ in range(12):
        if not n: return None
        time.sleep(.25); m=find(what)
        if m and (m.l,m.t)==(n.l,n.t): return m
        n=m or wait(what,5)
    return n
def press(what,then=None,most=40,tries=3):
    """A finger on the thing of that name; with `then`: until that is there (a busy phone misses a tap now and then)."""
    n=rested(what,most)
    if not n: raise LookupError(f'not there: {what}')
    for go in range(tries):
        R.tap(min(max(n.x,2),358),min(max(n.y,2),788))
        if then is None: return n
        g=wait(then,18)
        if g: return g
        n=find(what) or n
    raise LookupError(f'{what} does not lead to {then}')
def free_spot(n,ns):
    """A place (in dp) inside a large one (the home screen itself) where nothing smaller lies, as a widget: its middle may be covered.
    Searched from the foot up, as the widgets stand at the top. Its middle where nothing is free, or for a small one."""
    area=lambda m: (m.r-m.l)*(m.b-m.t)
    if area(n)<0.3*max((m.r-m.l)*(m.b-m.t) for m in ns if m.r>m.l and m.b>m.t): return n.x,n.y
    small=[m for m in ns if m is not n and m.name and m.r>m.l and m.b>m.t and area(m)<0.6*area(n)]
    h=n.b-n.t; w=n.r-n.l
    for fy in [i/20 for i in range(17,2,-1)]:
        for fx in (0.5,0.25,0.75):
            x,y=n.l+w*fx,n.t+h*fy
            if not any(m.l-8<=x<=m.r+8 and m.t-8<=y<=m.b+8 for m in small): return x/D,y/D
    return n.x,n.y
def hold_on(what,then=None,most=40,tries=3):
    n=rested(what,most)
    if not n: raise LookupError(f'not there: {what}')
    for go in range(tries):
        x,y=free_spot(n,names()); put(x,y); time.sleep(3.2); up()
        if then is None: return n
        g=wait(then,18)
        if g: return g
    raise LookupError(f'{what} held does not lead to {then}')
def scroll_to(what,turns=18,y0=600,y1=250,top=90,foot=700):
    """Moves the page until that is on it, clear of its edges: down to its foot, and from there up again (it may stand above)."""
    way=1; was=None
    for k in range(turns):
        ns=names(); n=find(what,ns)
        if n and top<n.y<foot: return n
        if n: way=1 if n.y>=foot else -1
        now=sorted((x.name,x.t//20) for x in ns if x.name)
        if not n and now==was:
            if way<0: break
            way=-1
        was=now; drag(180,y0 if way>0 else y1,180,y1 if way>0 else y0,500,200); time.sleep(.9)
    return find(what)
# Since 1 January Settings are sorted by app: these stand behind "Themes".
UNDER={'Wallpaper','Ready themes','Movement and touch','Home screen','Widgets','Lock screen','iPhone status bar','Notification Center','Control Center','Focus','Screen time','Charging'}
def go_to(*way,most=40):
    """Rows of the pages of Settings one after another, wherever they stand on the page."""
    ns=names()
    if way and way[0] in UNDER and find('Search settings',ns) and not find('Back',ns): way=('Themes',)+way
    for w in way:
        wait(w,4); scroll_to(w); press(w,most=most)
        # The page is there when its name stands at the top, beside the arrow.
        there=lambda: any((n.text==w or n.text.startswith(w+' ')) and n.t<100*D and n.l>50*D and n.cls!='EditText' for n in names())
        if not until(there,9,.2): press(w,most=most); until(there,9,.2)
        time.sleep(.6)
def back(): sh('input keyevent KEYCODE_BACK')
def go_home():
    sh('input keyevent KEYCODE_WAKEUP; input keyevent KEYCODE_HOME')
    # Android asks which home app, where the phone forgot the theme (GitHub, 2 Jan): the theme, always. Only the theme's screens.
    if 'ResolverActivity' in sh('dumpsys window | grep -m1 mCurrentFocus'):
        sh('cmd role add-role-holder android.app.role.HOME com.phonethemes.launcher; cmd package set-home-activity com.phonethemes.launcher/.MainActivity')
        t=find('Phone Themes Launcher'); t and R.tap(t.x,t.y); time.sleep(1); a=find('Always'); a and R.tap(a.x,a.y); time.sleep(3)
        print('home app: the theme chosen again',flush=True)
def says(ok,what,more=''): print(f'{time.time()-T0:5.0f}s','PASS' if ok else 'FAIL',what,more,flush=True); FAILS.append(what) if not ok else None; return ok
FAILS=[]
def top():
    """The window that has the keys, out of Android's own log: a question to its windows keeps a slow phone busy for up to 40 s."""
    for t in ('-t 1500',''):
        m=re.findall(r'Focus (entering|leaving) \w+ (.+?) \(server\)',sh(f"logcat -b events -d {t} -s input_focus | grep -aE 'Focus (entering|leaving)' | tail -1"))
        if m: return m[-1][1] if m[-1][0]=='entering' else ''
    return sh('dumpsys -t 60 window displays | grep -m1 mCurrentFocus').split('u0 ')[-1].rstrip('}')
def layers(name):
    """How many windows of that name there are, asked of the part that draws them."""
    return len(re.findall(r'\{[0-9a-f]+ '+re.escape(name)+'#',sh('dumpsys -t 60 SurfaceFlinger --list')))
def kept(key):
    """What the launcher has stored under that name."""
    import html, json
    m=re.search(rf'name="setting:{re.escape(key)}">([^<]*)<',sh(f'cat /data/data/{P}/shared_prefs/launcher_kit.xml'))
    if not m: return None
    v=html.unescape(m.group(1))
    try: return json.loads(v)
    except ValueError: return v
def until(what,most=45,every=.5):
    t=time.time()
    while time.time()-t<most:
        v=what()
        if v: return v
        time.sleep(every)
    return what()
if __name__=='__main__':
    if len(sys.argv)<2:
        w,ns=R.read(); [print('window',x) for x in w]; [print(n) for n in ns]; sys.exit()
    b=Sheet('eyes',6)
    for a in sys.argv[1:]:
        k,_,v=a.partition(':')
        if k=='press': press(v)
        elif k=='hold': hold_on(v)
        elif k=='wait': print(wait(v))
        elif k=='go': go_to(*v.split('>'))
        elif k=='back': back()
        elif k=='home': go_home()
        elif k=='see': b.add(still(),v)
        elif k=='names': [print(n) for n in names() if n.name]
        elif k=='sleep': time.sleep(float(v))
    b.p and b.save()
