"""Recent apps on a phone that takes the finger at the foot for itself, as ColorOS does (grab/Grab.java stands in for it): the phone's own list is never seen.
t_grab.py part…; "kind=…" before the parts says what the launcher hears of the finger: all (as it is), deaf (its strips are not there), mute (nor any
word of the phone's), old (as on Android 11 to 13). Every picture of a gesture is compared with one of the phone's own list."""
from t_rec import *
import t_rec
GR=None; KIND='all'; OUT=f'{S}/snap/grab-{SER[-4:]}.txt'; OWN=f'{S}/snap/own-{SER[-4:]}.png'
KINDS={'all':{},'ears':dict(listen=True),'deaf':dict(strip=False,apps=False),'mute':dict(strip=False,apps=False,sign=False),'old':dict(take=False,listen=False,appsFrom=30)}
# patience: a window that takes 0.1 to 0.4 s on a real phone took 13 to 32 s here (seen in the log): as many times longer all of the launcher's own waits have to be.
# listen: as src/support/tune.ts sets it from Android 15 on (the first touch after such a finger was lost else).
BASE=dict(listen=False,hold=2600,wait=250,most=26000,late=26000,patience=20,cover=26000)
def control():
    """The theme keeps out of it: how often and how late this phone opens its own list after the same gestures. What fails here says nothing of the theme."""
    setting(False); subprocess.run(['bash',S+'/on.sh'],capture_output=True); n=0
    for name,go in (('home',leave),('app',openapp),('key at home',leave),('key in an app',openapp)):
        for k in range(2):
            sh('input keyevent KEYCODE_HOME'); time.sleep(6); go() if go is openapp else None; sh('logcat -b events -c'); t=time.time()
            if name.startswith('key'): sh('input keyevent KEYCODE_APP_SWITCH')
            else: rests(X,H-3,X,560,260)
            ok=until(came,70,2); late=time.time()-t; name.startswith('key') or lift(); time.sleep(3); n+=bool(ok); print(f'{time.time()-T0:5.0f}s control {name} {k+1}: own list started {bool(ok)} after {late:.0f}s, front {top()[-40:]}, {grabs(1)[-60:]}',flush=True)
    setting(True); ready(); print('control',n,'of 8')
def ungrab(): sh("su 0 pkill -f 'app_process / Grab'; true")
def grab(low=24,after=0,rest=4800):
    """rest: 0.4 s on a real phone. This one is a dozen times slower (`patience`), and so is the maker's launcher on it: anything shorter would be no fair race."""
    global GR
    ungrab(); subprocess.run(ADB+['push',S+'/grab/grab.dex','/data/local/tmp/grab.dex'],capture_output=True)
    GR=subprocess.Popen(ADB+['shell',f"su 0 sh -c 'CLASSPATH=/data/local/tmp/grab.dex exec app_process / Grab {low} {after} {rest}'"],stdout=open(OUT,'w'),stderr=subprocess.STDOUT)
    ok=until(lambda: 'ready' in open(OUT).read(),90); print(open(OUT).read().strip()[-200:])
    # The phone may end it as it starts: once more, for without it nothing is tested.
    if not ok:
        time.sleep(5); GR=subprocess.Popen(ADB+['shell',f"su 0 sh -c 'CLASSPATH=/data/local/tmp/grab.dex exec app_process / Grab {low} {after} {rest}'"],stdout=open(OUT,'w'),stderr=subprocess.STDOUT)
        ok=until(lambda: 'ready' in open(OUT).read(),120); print('once more',ok,open(OUT).read().strip()[-200:])
        if not ok: print('Error: no stand-in finger program'); sys.exit(1)
    return ok
def grabs(n=4): return ' / '.join(open(OUT).read().strip().splitlines()[-n:])
def ready(kind=None):
    """The list in the place of the phone's own, hearing as this kind of phone lets it."""
    global KIND
    KIND=kind or KIND; tune(**{**BASE,**KINDS[KIND]}); subprocess.run(['bash',S+'/on.sh'],capture_output=True); home(); time.sleep(6); print('kind',KIND,listed('recentsTune'))
def used():
    """Three apps, so that both lists have cards."""
    for a in ('com.google.android.documentsui/com.android.documentsui.LauncherActivity','com.example.pillbox/.Front','com.android.settings/.Settings'):
        sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0]); time.sleep(4)
def reference():
    """The phone's own list, on purpose: how it looks. Called up out of an app: over a home screen that is not its own, this Android shuts it again by itself."""
    b=Sheet('grab-own',4); sh('settings put secure navigation_mode 2'); setting(False); subprocess.run(['bash',S+'/on.sh'],capture_output=True); tied(); there=lambda: 'Recents' in top() or 'nexus' in top()
    for k in range(3):
        used() if k==0 else (sh('cmd activity start-activity -n com.example.pillbox/.Front >/dev/null'),front('pillbox'))
        time.sleep(4); sh('input keyevent KEYCODE_APP_SWITCH'); until(there,90,1); time.sleep(9); im=still(20); ok=there(); b.add(im,f'{k+1}. {top()[-30:]}')
        if ok: break
        print('not there',top(),flush=True)
    ok and im.save(OWN); says(ok,"the phone's own list was there for its picture",top()); b.save(); sh('input keyevent KEYCODE_HOME'); front(P)
    if not ok: raise RuntimeError('no reference')
    open(OWN+'.ok','w').write(top()); setting(True); ready()
def tied():
    """The phone's own launcher is connected to Android's system screens, or neither its list nor its gestures come at all."""
    # Asked of Android itself: a question to the system screens keeps them busy for a minute on this slow phone.
    c=lambda: 'received=true' in sh('dumpsys -t 60 activity services com.google.android.apps.nexuslauncher | grep -A40 TouchInteractionService')
    if until(c,40,3): return True
    sh('pm enable com.google.android.apps.nexuslauncher; kill $(pidof com.android.systemui)'); time.sleep(40); ok=until(c,240,6); print('connected',ok,flush=True); return ok
def setting(on):
    import json,html
    sh(f'am force-stop {P}'); f=SHOTS+'/prefs.xml'; subprocess.run(ADB+['pull',XML,f],capture_output=True); s=open(f).read(); m=re.search(r'(<string name="setting:launcherSettings">)([^<]*)',s); own=json.loads(html.unescape(m.group(2))) if m else {}; own.update(replaceRecents=on,recentApps=on)
    esc=lambda v: html.escape(json.dumps(v),quote=True).replace("'",'&apos;'); s=(s[:m.start(2)]+esc(own)+s[m.end(2):]) if m else s.replace('</map>',f'    <string name="setting:launcherSettings">{esc(own)}</string>\n</map>'); open(f,'w').write(s)
    g=f'/data/data/{P}/shared_prefs/launcherkit_recents.xml'; open(SHOTS+'/on.xml','w').write(f"<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <boolean name=\"on\" value=\"{'true' if on else 'false'}\" />\n</map>\n")
    subprocess.run(ADB+['push',f,XML],capture_output=True); subprocess.run(ADB+['push',SHOTS+'/on.xml',g],capture_output=True); sh(f'u=$(stat -c %u:%g /data/data/{P}); chown $u {XML} {g}; chmod 660 {XML} {g}; restorecon {XML} {g}')
_ref=[None]
def like(im):
    """How near a picture is to that of the phone's own list, 0 (the same) to 255: by its bare ground at the edges, where no card ever lies. Five places of eight are enough: it may be on its way in."""
    if _ref[0] is None: open(OWN+'.ok').close(); r=Image.open(OWN).convert('RGB'); _ref[0]=r.getpixel((18,300))
    w,h=im.size[0]/3,im.size[1]/3; g=_ref[0]; p=im if im.mode=='RGB' else im.convert('RGB')
    d=sorted(max(abs(a-b) for a,b in zip(p.getpixel((int(x*3),int(y*3))),g)) for x,y in ((6,100),(w-6,100),(6,h-51),(w-6,h-51),(20,60),(w-20,60),(20,h-31),(w-20,h-31)))
    return d[4]
def seen(r): return [(round(t,1),round(like(im))) for t,im in r if like(im)<14]
def came():
    """Whether the phone's own list was started at all since the gesture began (Android's own log of pages): without it there was nothing to hide or to replace."""
    return bool(sh("logcat -b events -d | grep -E 'wm_.*(quickstep.RecentsActivity|NexusLauncherActivity)' | tail -3"))
VOID=[0]
def judge(name,r,want,void=False):
    s=seen(r); w={'ours':lambda: ours() and pill(look()),'home':lambda: not ours() and 'MainActivity' in top()}.get(want,lambda: not ours() and want in top())
    ok=until(w,60,1); time.sleep(1); im=look(); again=seen([(99,im)]); VOID[0]=want=='ours' and not ok and not s and not again and not came()
    if VOID[0] and void: print(f'{time.time()-T0:5.0f}s void {KIND}: {name}: this phone never opened its own list, once more',flush=True); return im
    says(ok and not s and not again,f'{KIND}: {name}',f'want {want}, front {top()[-38:]}, theme’s list {ours()}, own list in {s+again} of {len(r)} pictures, grab: {grabs(2)}'); 
    print(sh("logcat -d -s PhoneThemes | grep -E 'recents|foot|Film' | tail -9 | cut -c7-240") if not ok or s or again else '',flush=True)
    return im
class Tremble:
    """A real finger never lies dead still: while it rests it goes by a hair, again and again, and the phone hears of that."""
    con=None; on=False
    def start(s):
        import threading, vp
        if s.con is None: s.con=vp.Console()
        s.on=True; s.t=threading.Thread(target=s.run,daemon=True); s.t.start()
    def run(s):
        import vp
        k=0
        while s.on: k+=1; x,y=vp.at; s.con.do(f'event mouse {round(x*3)+(k%3-1)*2} {round(y*3)+vp.TOP+(k%2)*2} 0 1'); time.sleep(.05)
    def stop(s):
        if s.on: s.on=False; s.t.join()
SHAKES=Tremble()
def lift(): SHAKES.stop(); up()
def rests(x0,y0,x1,y1,ms): put(x0,y0); time.sleep(.12); move(x1,y1,ms); SHAKES.start()
def film(b,name,most=26,rest=6,n=6): r=changes(most,rest,every=.03); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,n)]; return r
def hold_(b,name,want='ours',to=560,ms=260,x=X,n=6):
    """Up from the very edge and rest; the finger goes up when all is still."""
    for k in range(3):
        note(name); sh('logcat -b events -c'); was=top(); rests(x,H-3,x,to,ms); r=film(b,name,n=n); lift(); time.sleep(.6); r+=[(50,look())]; im=judge(name,r,want,void=k<2); b.add(im,f'{name}: lifted')
        if not VOID[0]: return r
        # Once more from where that began.
        leave(); 'MainActivity' in was or openapp('com.android.settings/.Settings' if 'settings' in was else 'com.example.pillbox/.Front')
    return r
def flick_(b,name,want,to=420,ms=130):
    note(name); put(X,H-3); time.sleep(.05); move(X,to,ms); up(); r=film(b,name,n=5); im=judge(name,r,want); b.add(im,f'{name}: at the end')
def leave(): sh('input keyevent KEYCODE_HOME'); until(lambda: not ours() and 'MainActivity' in top(),60); time.sleep(3)
def openapp(a='com.example.pillbox/.Front'):
    # A large app goes on loading for a while: on a real phone that is over before a finger is back at the foot.
    leave()
    for k in range(4):
        sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0],60); time.sleep(20 if 'settings' in a else 6)
        # A key for Home that this slow phone kept back while nothing had the focus takes it away again.
        if a.split('/')[0] in top(): return
        print('not in front any more',a,top()[-40:],flush=True)
def home_():
    b=Sheet(f'grab-{KIND}-home',9); leave(); hold_(b,'home, up and rest'); leave(); hold_(b,'home again, at once'); flick_(b,'a flick in the list','home'); leave(); flick_(b,'home, a flick','home'); b.save()
def app_():
    b=Sheet(f'grab-{KIND}-app',9); openapp(); b.add(look(),'the app'); hold_(b,'app, up and rest'); a=look(); tap(X,MID); r=film(b,'its card'); b.add(judge('a card opens its app',r,'pillbox'),'its app')
    hold_(b,'out of the app again, at once'); leave(); openapp(); flick_(b,'app, a flick','home'); openapp('com.android.settings/.Settings'); hold_(b,'another app, up and rest'); leave(); b.save()
def quick_():
    """A card tapped as soon as it is there, and Close all just after opening. Without the list on the screen a tap says nothing: then once more."""
    b=Sheet(f'grab-{KIND}-quick',12); openapp()
    def there(name):
        for k in range(3):
            note(name); rests(X,H-3,X,560,220); until(ours,60,.3); lift(); ok=carded(40,.2)
            if ok: return True
            print('   no list, try',k+1,top()[-40:],ours()); said('recents',14); leave(); openapp()
        return False
    for k in range(2):
        t=there(f'tapped at once {k+1}'); tap(X,MID); r=film(b,f'at once {k+1}',n=4); says(t,f'{KIND}: the list was there {k+1}'); judge(f'a card tapped as soon as it is there {k+1}',r,'pillbox')
    t=there('Close all at once'); tap(X,PILL); r=film(b,'Close all',n=6); says(t,f'{KIND}: the list was there, Close all'); ok=judge('Close all at once',r,'home'); said('recents',14); used(); leave(); b.save()
def carded(most=40,every=.5):
    """The cards are on the screen and Android gives them the finger. This phone is twenty times slower than a real one: what takes one
    picture there takes half a second here, and a tap in between says nothing of the app."""
    def ready():
        # A list that comes over the phone's own one (no finger heard) writes no line with "cards".
        l=sh("logcat -d -s PhoneThemes | grep 'recents:'")
        if not (ours() and (' cards ' in l or "over the phone's own list" in l)): return False
        w=[l for l in sh("dumpsys -t 20 input | grep -a PhoneThemesRecents").split('\n') if 'inputConfig' in l]
        return bool(w) and not any('NOT_TOUCHABLE' in l for l in w)
    return until(ready,most,every)
def middle(most=40):
    """The card in the middle, by what opens when it is tapped. (The eye cannot look while Grab is there: Android lets one such helper in at a time.)"""
    if not until(lambda: ours(),most,1): return None
    c=carded(); time.sleep(1.5); t0=time.time(); print('   tapped at',sh('date +%T').strip(),'cards',c); tap(X,MID); gone=until(lambda: not ours(),40,.5); print('   gone after %.1f s'%(time.time()-t0),bool(gone))
    if not gone:
        look().save(S+'/snap/grab-stays.png'); print('   in front of Android:',sh("dumpsys activity activities | grep -m3 -E 'ResumedActivity|topResumed'")); said('recents',30); until(lambda: not ours(),60,1); print('   gone in the end after %.1f s'%(time.time()-t0),top()[-50:])
    until(lambda: any(p in top() for p in ('android.settings','pillbox','documentsui','MainActivity')),60,1); time.sleep(3); t=top(); print('   in front %.1f s after the tap:'%(time.time()-t0),t[-50:])
    return next((n for p,n in (('android.settings','Settings'),('pillbox','Pill Box'),('documentsui','Files')) if p in t),t[-50:])
def first_():
    """The card in the middle is the app that was left just now: after another one, a moment after it came, and never one that was closed."""
    A,B_,C='com.android.settings/.Settings','com.example.pillbox/.Front','com.google.android.documentsui/com.android.documentsui.LauncherActivity'; say={A:'Settings',B_:'Pill Box',C:'Files'}
    b=Sheet(f'grab-{KIND}-first',9); leave(); press()
    def go(a,gap,l):
        sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0],60); time.sleep(gap); note(l); rests(X,H-3,X,560,260); until(ours,60,1); time.sleep(1); lift(); b.add(look(),l); m=middle(); ok=say[a]==m; says(ok,f'{KIND}: first card, {l}',f'want {say[a]}, opened {m}'); ok or said('recents',8); return m
    go(A,20,'Settings'); leave(); go(B_,6,'Pill Box after Settings'); time.sleep(3)
    go(A,0,'Settings, a moment after it came'); leave(); go(B_,0,'Pill Box, a moment after it came'); go(C,3,'Files, out of the list')
    # Closed: never the first again.
    press(); until(ours,60,1); time.sleep(4); drag(X,MID,X,40,260); time.sleep(4); leave(); press(); until(ours,60,1); time.sleep(3); b.add(look(),'closed'); m=middle(); says(bool(m) and m!='Files',f'{KIND}: a closed app is not the first card again',f'opened {m}'); leave(); b.save(); KEYS[0].stdin.close(); KEYS[0]=None
def centre_():
    b=Sheet(f'grab-{KIND}-centre',9); leave()
    for side,x in (('notes',66),('controls',294)): move(x,200,500,x,3); up(); until(lambda: 'PanelActivity' in top(),40); time.sleep(5); b.add(look(),side); hold_(b,f'out of the centre ({side})'); leave()
    b.save()
def turned_():
    """The phone lies on its side in an app."""
    b=Sheet(f'grab-{KIND}-turned',9); openapp('com.android.settings/.Settings'); sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); time.sleep(10); b.add(look(),'lies'); note('lying, up and rest')
    # The foot of the lying screen is the left edge of the upright one.
    rests(3,395,170,395,260); r=film(b,'lying'); lift(); im=judge('lying on its side, up and rest',r,'ours'); b.add(im,'lifted'); leave(); sh('settings put system user_rotation 0'); time.sleep(8); b.add(look(),'upright again'); b.save()
def pip_():
    """A small window with a film over the home screen."""
    b=Sheet(f'grab-{KIND}-pip',9); leave(); sh('cmd activity start-activity -n com.example.films/.Player --es mode hint >/dev/null'); front('films',60); time.sleep(6); sh('input keyevent KEYCODE_HOME'); until(lambda: 'MainActivity' in top(),60); time.sleep(6); b.add(look(),'small film'); hold_(b,'home with a small film, up and rest'); leave(); openapp('com.android.settings/.Settings'); hold_(b,'app with a small film, up and rest'); leave(); sh('am force-stop com.example.films'); b.save()
def film_():
    """Out of a film that lies on its side."""
    b=Sheet(f'grab-{KIND}-film',9); leave(); sh('cmd activity start-activity -n com.example.films/.Player --es mode hint >/dev/null'); front('films',60); time.sleep(8); b.add(look(),'film'); note('film')
    for k in range(2):
        rests(3,395,170,395,260); r=film(b,f'film {k+1}'); lift(); time.sleep(4); b.add(look(),f'lifted {k+1}'); s=seen(r); says(not s,f'{KIND}: film, {k+1}. swipe: the phone’s own list is never seen',f'{s} front {top()[-38:]} theme’s list {ours()} {grabs(2)}')
        if ours(): break
    says(ours(),f'{KIND}: out of a film: the theme’s list'); leave(); sh('am force-stop com.example.films'); b.save()
def three_():
    """With the three buttons: the square one, at home and over an app, once and twice."""
    b=Sheet(f'grab-{KIND}-three',9); sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton'); time.sleep(45); leave(); until(lambda: 'threebutton' in sh('cmd overlay list | grep "\\[x\\].*navbar"'),30,2); time.sleep(5)
    sq=(W*.79,H-24)
    for name,go in (('home',leave),('app',openapp)):
        go(); b.add(look(),name); note('three buttons, '+name); tap(*sq); r=film(b,name); im=judge(f'three buttons, {name}: the square one',r,'ours'); b.add(im,'there'); note('again'); tap(*sq); r=film(b,'again',n=4); judge(f'three buttons, {name}: once more shuts it',r,'home' if name=='home' else 'pillbox'); leave()
    sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural'); time.sleep(12); leave(); b.save()
def keysee_():
    """What the theme knows of the square button: its window over it, its own words, and where each tap goes."""
    b=Sheet(f'grab-{KIND}-keysee',9); note('three buttons come'); sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton')
    lies=lambda: sh("dumpsys window windows | grep -A3 'PhoneThemesKey}:' | head -4; dumpsys window windows | grep -E 'Window #.*(Key|NavigationBar|Taskbar|PhoneThemesFoot|PhoneThemesRecents)'")
    for k in range(6):
        time.sleep(10); print(f'   {10*k+10} s: mode',sh('settings get secure navigation_mode').strip(),'|',log("phone's button|nothing over",3).strip()[-200:],'|',' '.join(re.findall(r'PhoneThemesKey|NavigationBar0|Taskbar',lies())),flush=True)
    print(lies())
    sq=(W*.79,H-24)
    for name,go in (('home',leave),('app',openapp)):
        go(); time.sleep(8); note('tap, '+name); tap(*sq); until(ours,40,1); time.sleep(12); b.add(look(),name+' 1'); print(log('PhoneThemes|wm_|own list',40,240)); print('   list',ours(),top()[-50:]); print(lies())
        note('once more, '+name); tap(*sq); time.sleep(20); b.add(look(),name+' 2'); print(log('PhoneThemes',40,240)); print('   list',ours(),top()[-50:]); leave()
    sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural'); time.sleep(12); leave(); b.save()
def other_():
    """Something else comes to the front while the list is open, as a call does: the list goes and that is seen. And the home screen out of the phone's own list opens none."""
    b=Sheet(f'grab-{KIND}-other',9); openapp(); hold_(b,'the list is open',n=3); note('another page comes'); sh('cmd activity start-activity -n com.google.android.documentsui/com.android.documentsui.LauncherActivity >/dev/null'); r=film(b,'another page',n=5)
    ok=until(lambda: not ours() and 'documentsui' in top(),60,1); b.add(look(),'it is seen'); says(ok,f'{KIND}: another page comes to the front: the list gives way',top()+' '+str(ours())); leave()
    b.save()
def update_():
    """The launcher is put on anew, as with every new version: the list does not open by itself after it."""
    b=Sheet(f'grab-{KIND}-update',6); leave(); note('put on anew'); path=sh(f'pm path {P}').strip().split(':')[-1]; print(sh(f'cp {path} /data/local/tmp/again.apk; pm install -r -g /data/local/tmp/again.apk',240).strip()[-60:]); subprocess.run(['bash',S+'/on.sh'],capture_output=True)
    until(lambda: 'MainActivity' in top(),120,2); time.sleep(25); im=look(); b.add(im,'a while after'); t=log('recents',30,240); says(not ours() and ' cards ' not in t,f'{KIND}: after a new version the list does not open by itself',top()); ' cards ' in t and print(t); leave(); b.save()
KEYS=[None]
def press():
    """A key of the phone itself: it goes through Android's own way for keys, where the service may keep it. (`input keyevent` comes in behind that, as no real key does.)"""
    if not KEYS[0]:
        KEYS[0]=subprocess.Popen(ADB+['shell','su 0 uinput -'],stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT,text=True)
        KEYS[0].stdin.write('{"id":1,"command":"register","name":"Phone key","vid":6353,"pid":1,"bus":"usb","configuration":[{"type":100,"data":[1]},{"type":101,"data":[580]}]}\n'); KEYS[0].stdin.flush(); return time.sleep(12)
    for v in (1,0): KEYS[0].stdin.write('{"id":1,"command":"inject","events":[1,580,%d,0,0,0]}\n'%v); KEYS[0].stdin.flush(); time.sleep(.08)
def key_():
    """The recents key of the phone. realkey: false in front of it, as another program would press it: only Android's own word for it is left then."""
    b=Sheet(f'grab-{KIND}-key',9); press()
    for name,go in (('home',leave),('app',openapp)):
        for k in range(3):
            go(); note('key, '+name); sh('logcat -b events -c'); press(); r=film(b,'key '+name); judge(f'the recents key, {name}',r,'ours',void=False); leave()
            if not VOID[0]: break
    b.save(); KEYS[0].stdin.close(); KEYS[0]=None
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        if p.startswith('kind='): ready(p[5:]); continue
        if p.startswith('grab'): grab(*[int(v) for v in p.split(':')[1:]]); continue
        try: (globals().get(p+'_') or globals()[p])()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); lift()
    print('done',flush=True)
# the helper goes: left there it keeps every finger at the foot, and the eye out, from the tests that follow.
for l in sh("ps -A -o PID,NAME,ARGS | grep 'Grab 24' | grep app_process | grep -v ' sh '").split('\n'):
    if l.split() and l.split()[0].isdigit(): sh('su 0 kill '+l.split()[0])
