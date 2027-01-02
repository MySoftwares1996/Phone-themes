"""Recent apps, the opening of apps and the centres, all in one go: t_rec.py part… (none: all). One sheet of pictures and PASS or FAIL for each."""
from t_fix import *
from t_pill import box
P='com.phonethemes.launcher'; W,H=360,791; CW,CH=W*.68,H*.68; TOPY=H*.134; MID=TOPY+CH/2; PILL=TOPY+CH+(H-TOPY-CH)*.44; X=W/2
XML=f'/data/data/{P}/shared_prefs/launcher_kit.xml'
def says(ok,what,more=''): print(f'{time.time()-T0:5.0f}s','PASS' if ok else 'FAIL',what,more,flush=True); return ok
from eyes import top, layers
def windows():
    l=sh('dumpsys -t 60 SurfaceFlinger --list'); return [x for n in ('PhoneThemesRecents','PhoneThemesStatusBar') for x in [str(len(re.findall(r'\{[0-9a-f]+ '+n+'#',l)))] if x!='0' for x in (x,n)]
def ours(): return 'PhoneThemesRecents' in windows()
def listed(key):
    import json; m=re.search(rf'setting:{key}">([^<]*)',sh('cat '+XML)); return json.loads(m.group(1).replace('&quot;','"')) if m else None
def note(what): sh('logcat -c'); print('--',what,flush=True)
def said(pat='recents|opening',n=14): print(log(pat,n,240),flush=True)
def light(im,x,y,r=5): return mean(im,x,y,r)
def tune(**k):
    """What the list reads anew each time it opens: longer waits for a phone this slow. And the list in the place of the phone's own."""
    import json, html
    esc=lambda v: html.escape(json.dumps(v),quote=True).replace("'",'&apos;')
    sh(f'am force-stop {P}'); f=SHOTS+'/prefs.xml'; subprocess.run(ADB+['pull',XML,f],capture_output=True); s=open(f).read()
    s=re.sub(r'\s*<string name="setting:recentsTune">[^<]*</string>','',s); s=re.sub(r'\s*<string name="setting:recentsLocked">[^<]*</string>','',s); m=re.search(r'(<string name="setting:launcherSettings">)([^<]*)',s); own=json.loads(html.unescape(m.group(2))) if m else {}
    own.update(replaceRecents=True,recentApps=True,appsOpen='icon')
    if m: s=s[:m.start(2)]+esc(own)+s[m.end(2):]
    else: s=s.replace('</map>',f'    <string name="setting:launcherSettings">{esc(own)}</string>\n</map>')
    s=s.replace('</map>',f'    <string name="setting:recentsTune">{esc(k)}</string>\n</map>'); open(f,'w').write(s)
    g=f'/data/data/{P}/shared_prefs/launcherkit_recents.xml'; open(SHOTS+'/on.xml','w').write("<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <boolean name=\"on\" value=\"true\" />\n</map>\n")
    subprocess.run(ADB+['push',f,XML],capture_output=True); subprocess.run(ADB+['push',SHOTS+'/on.xml',g],capture_output=True)
    sh(f'u=$(stat -c %u:%g /data/data/{P}); chown $u {XML} {g}; chmod 660 {XML} {g}; restorecon {XML} {g}')
def setup():
    """The list in the place of the phone's own, slower for this phone, some apps used, its accesses on."""
    sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural; settings put secure immersive_mode_confirmations confirmed; settings put system accelerometer_rotation 0')
    tune(hold=2600,wait=250,most=15000,late=20000,patience=12,cover=15000)
    subprocess.run(['bash',S+'/on.sh'],capture_output=True); sh(f'cmd appops set {P} GET_USAGE_STATS allow')
    for a in ('com.android.settings/.Settings','com.example.pillbox/.Front','com.google.android.documentsui/com.android.documentsui.LauncherActivity'):
        sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0]); time.sleep(5); sh('input keyevent KEYCODE_HOME'); front(P); time.sleep(2)
    # A phone this busy takes the access away minutes after the stop: looked at once more, when all has settled.
    for _ in range(3):
        if 'phonethemes' in sh('settings get secure enabled_accessibility_services') and until(lambda: 'PhoneThemesStatusBar' in str(windows()),40): break
        subprocess.run(['bash',S+'/on.sh'],capture_output=True)
    print(windows(),listed('recentsTune'))
def up_hold(to=600,ms=350,x=X): put(x,H-2); time.sleep(.05); move(x,to,ms)
def opened(most=45):
    """The cards are there: the first one's middle is no longer the home screen, and the words Close all are on their pill."""
    t=time.time()
    while time.time()-t<most:
        im=look()
        if ours() and pill(im): return still(6,1)
        time.sleep(.3)
    return look()
def pill(im):
    """The cards are open, by the launcher's own word since the last note(), and Close all stands on its pill."""
    said=sh("logcat -d -s PhoneThemes | grep 'recents:' | tail -4")  # over another app it stands on the phone's own list: that one's window is the word
    if ' cards ' not in said and 'asked for on the home screen' not in said and not ('RecentsActivity' in said and 'up from the edge' not in said): return False  # the recents key over the home screen says only that it was asked for
    c=im.crop((int((X-34)*3),int((PILL-9)*3),int((X+34)*3),int((PILL+9)*3))).convert('L').tobytes(); return max(c)-min(c)>90
def until(what,most=60,every=.5):
    """Waits for it: this phone answers when it can. Never less than a minute: that costs time only where something is really wrong."""
    t=time.time(); most=max(most,60)
    while time.time()-t<most:
        v=what()
        if v: return v
        time.sleep(every)
    return what()
def edge(b=None,name='up and hold',film=12,tries=3):
    """The finger comes up from the bottom edge and rests: filmed from its first millimetre. Every time has to open the list."""
    for n in range(tries):
        home(); time.sleep(1); note(name); up_hold(); r=changes(film,3); up()
        if b and n==0: [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,7)]
        im=opened()
        if ours() and pill(im): break
        said('recents',4); MISSED.append(name); im.resize((360,791)).save(f'{S}/snap/missed-{len(MISSED)}.png')
    return im
MISSED=[]
def again():
    b=Sheet('rec-again',4); home(); edge()
    # Again, as soon as this slow phone has taken in the first way home (0.6 s on a real one).
    sh('input keyevent KEYCODE_HOME'); time.sleep(5); note('up and hold again, at once'); up_hold(); time.sleep(5); b.add(look(),'again, still held'); up(); im=opened(); b.add(im,'again, lifted'); said(); says(ours() and pill(im),'a second one, straight after the first'); b.save()
def recents():
    b=Sheet('rec-open',8); im=edge(b); b.add(im,'lifted'); said(); says(ours() and pill(im),'swipe up and hold opens the list')
    # Never a moment without the home screen, the cards or something between the two: a bare or black picture has no spread.
    b.save(); return im
def cards():
    b=Sheet('rec-cards',8); im=edge(); b.add(im,'open'); n=listed('recentsLocked') or []
    a=look(); drag(X-60,MID,X+150,MID,260); b.add(still(before=a),'to the older one'); a=look(); drag(X+60,MID,X-150,MID,260); b.add(still(before=a),'back again')
    move(X,MID+100,700,X,MID-60); time.sleep(1.2); b.add(look(),'pulled down, held'); up(); l=until(lambda: (lambda l: len(l)==len(n)+1 and l)(listed('recentsLocked') or [])) or []; b.add(look(),'let go: locked'); says(len(l)==len(n)+1,'pulled down: locked',l)
    move(X,MID-140,500,X,MID+60); time.sleep(1); b.add(look(),'locked, pulled up'); up(); time.sleep(2); b.add(look(),'comes back'); c0=dict(listed('recentsClosedAt') or {}); says(l and l[-1] not in c0 or c0.get(l[-1] if l else '',0)<time.time()*1000-9e4,'a locked one is not closed')
    drag(X,MID-60,X,MID+100,600,300); says(until(lambda: len(listed('recentsLocked') or [])==len(n)),'pulled down again: unlocked')
    move(X,MID-150,450,X,MID+100); time.sleep(1); b.add(look(),'pulled up, held'); up(); time.sleep(.4); b.add(look(),'let go'); new=until(lambda: [k for k,v in (listed('recentsClosedAt') or {}).items() if v!=c0.get(k)]); time.sleep(1.5); b.add(look(),'closed'); says(len(new)==1,'thrown up: closed',new); said(n=8)
    b.save()
HOME=[None]
def menu():
    home(); HOME[0]=still(); b=Sheet('rec-menu',8); im=edge(); a=look(); put(X,MID); time.sleep(2.2); up(); m=b.add(still(before=a),'held: menu'); sh('input keyevent KEYCODE_BACK'); b.add(still(before=m),'Back: menu shut'); says(ours(),'Back shuts only the menu')
    def dots(): a=look(); tap(X+CW/2-14,TOPY-32); return still(before=a)
    m=b.add(dots(),'three dots')
    
    y0=menu_top(m); print('menu from',y0); rows={n:y0+8+50*i+25+(9 if i>1 else 0) for i,n in enumerate(('float','split','lock','hide','info','manage'))}
    tap(X,rows['hide']); h=until(lambda: listed('recentsHidden')) or []; b.add(still(),'Hide content'); says(len(h)==1,'Hide content',h)
    dots(); tap(X,rows['hide']); ok=until(lambda: not listed('recentsHidden')); b.add(still(),'Show content'); says(ok,'Show content')
    dots(); tap(X,rows['lock']); l=until(lambda: listed('recentsLocked')) or []; b.add(still(),'Lock'); says(len(l)==1,'Lock',l); dots(); tap(X,rows['lock']); says(until(lambda: not listed('recentsLocked')),'Unlock'); still()
    dots(); tap(X,rows['info']); ok=front('SpaActivity',70); until(lambda: not ours(),20); time.sleep(4); b.add(look(),'App info'); says(ok and not ours(),'App info opens',top()); said(n=6)
    im=edge(); dots(); tap(X,rows['manage']); until(lambda: not ours()); time.sleep(6); m=b.add(still(),'Manage'); says(not ours() and 'MainActivity' in top() and far(m,HOME[0]),'Manage opens the page in Settings',top())
    home(); edge(); dots(); tap(X,rows['float']); time.sleep(7); b.add(look(),'Floating window'); time.sleep(8); b.add(look(),'8 s later'); said(n=8); print(sh("dumpsys -t 60 activity activities | grep -E 'mode=freeform|windowingMode=5|mWindowingMode=freeform' | head -4"))
    home(); time.sleep(2); edge(); dots(); tap(X,rows['split']); b.add(still(),'Split View: choose'); tap(X,MID); time.sleep(12); b.add(look(),'the two'); said(n=8); print(sh("dumpsys -t 60 activity activities | grep -oE 'mode=multi-window|split-screen[a-z-]*' | sort | uniq -c | head -4")); home(); b.save()
def menu_top(im):
    """The menu's upper edge, by its light or dark box beside the middle of the card."""
    col=[mean(im,X+20,y,2) for y in range(90,420,3)]; best=max(range(1,len(col)),key=lambda i:abs(col[i]-col[i-1])); return 90+3*best
def ways_out():
    b=Sheet('rec-out',8)
    for name,do in (('Back',lambda: sh('input keyevent KEYCODE_BACK')),('Home',lambda: sh('input keyevent KEYCODE_HOME')),('beside',lambda: tap(X,TOPY-70))):
        edge(); a=look(); do(); r=changes(10,2.5); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,4)]; until(lambda: not ours(),25); says(not ours() and 'MainActivity' in top(),f'{name}: home again',top())
    edge(); sh('input keyevent KEYCODE_SLEEP; sleep 3; input keyevent KEYCODE_WAKEUP; sleep 3'); says(not ours(),'screen off: gone'); b.add(look(),'screen off and on'); sh('wm dismiss-keyguard; input keyevent KEYCODE_HOME'); time.sleep(5)
    note('a flick'); up_hold(560,120); up(); r=changes(8,2.5); [b.add(im,f'flick {t:.1f}s') for t,im in pick(r,5)]; until(lambda: not ours(),25); says(not ours(),'a flick leaves the home screen alone',windows()); said(n=6)
    im=edge(); tap(X,PILL); r=changes(12,2.5); [b.add(im,f'Close all {t:.1f}s') for t,im in pick(r,5)]; until(lambda: not ours(),25); said(n=8); b.save(); says(not ours(),'Close all: home again',list((listed('recentsClosedAt') or {}).keys()))
def keeps():
    """Close all with a locked app in the list: that one stays, the others go."""
    b=Sheet('rec-keeps',6); setup_apps(); im=edge()
    for _ in range(2):
        # On a phone busier than usual it may not have come: pulling at the home screen then would prove nothing.
        if ours() and pill(im): break
        print('the list did not open: once more'); home(); time.sleep(4); im=edge()
    b.add(im,'open'); n=len(listed('recentsLocked') or []); move(X,MID+100,700,X,MID-60); time.sleep(1.2); up()
    l=until(lambda: (lambda l: len(l)>n and l)(listed('recentsLocked') or []),20) or []; b.add(still(),'the first one locked'); c0=dict(listed('recentsClosedAt') or {}); note('Close all'); tap(X,PILL); time.sleep(6); b.add(look(),'Close all')
    gone=until(lambda: [k for k,v in (listed('recentsClosedAt') or {}).items() if v!=c0.get(k)],20) or []; says(l and gone and not set(l)&set(gone),'Close all leaves the locked one',f'locked {l}, closed {gone}'); said(n=6)
    home(); im=edge(); b.add(im,'opened again'); drag(X,MID-60,X,MID+100,600,300); until(lambda: len(listed('recentsLocked') or [])==n); home(); b.save()
def split():
    """Split View alone: two apps, one above the other."""
    b=Sheet('rec-split',6); setup_apps(); edge(); a=look(); tap(X+CW/2-14,TOPY-32); m=b.add(still(before=a),'menu'); y=menu_top(m)+8+50+25; tap(X,y); b.add(still(),'choose'); tap(X,MID); halves=lambda: int(sh("dumpsys -t 60 activity activities | grep -c 'mode=multi-window'").strip() or 0)>1
    told=lambda: 'recents: split screen' in sh('logcat -d -s PhoneThemes -t 300'); r=changes(40,3); [b.add(im,f'{t:.0f}s') for t,im in pick(r,3)]; until(told,420,3); until(halves,60); ok=halves(); time.sleep(8); b.add(look(),'the two'); t=log('recents',40,240); print(t); says(ok and 'split screen by way of' in t,'Split View: two apps at once',top()); home(); b.add(still(),'home again'); b.save()
def from_app():
    b=Sheet('rec-app',14); setup_apps(); sh('cmd activity start-activity -n com.example.pillbox/.Front >/dev/null'); front('.Front'); time.sleep(4); note('from another app'); up_hold(560,500); r=changes(12,3); up(); [b.add(im,f'{t:.1f}s') for t,im in pick(r+changes(9,3),13)]
    im=opened(); b.add(im,'at rest'); said(); says(ours() and pill(im),'over another app: the list takes the place of the phone’s own',windows())
    a=look(); tap(X,MID); r=changes(14,3); [b.add(im,f'tap {t:.1f}s') for t,im in pick(r,8)]; until(lambda: not ours(),25); r=changes(12,4); [b.add(im,f'the list has gone {t:.1f}s') for t,im in pick(r,4)]; said(); ok=front('.Front',60); im=look(); b.add(im,'at the end'); says(not ours() and ok,'a card opens its app',top()); b.save()
def setup_apps():
    for a in ('com.android.settings/.Settings','com.google.android.documentsui/com.android.documentsui.LauncherActivity'): sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0]); time.sleep(4)
def opening():
    """An app out of its icon, filmed; the launcher's own phone app; and the bar on the way."""
    b=Sheet('rec-grow',9)
    for name,x,y,who in (('phone app',58,722,'DialerActivity'),):
        home(); time.sleep(1.5); note(name); tap(x,y); r=changes(26,4); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,13)]; until(lambda: who in top() and 'MainActivity' not in top() and not ours(),90); said(); says(who in top() and 'MainActivity' not in top() and not ours(),f'{name} opens',top())
        if who: im=look(); says(light(im,X,420,20)>150,'the phone app is light, as the phone is',round(light(im,X,420,20)))
    # Out of the App Library.
    home(); time.sleep(3); a=look()
    for _ in range(3):
        # `input swipe` sends no way at all when the app is slow with the first touch.
        sh(f'input swipe {180*3} {600*3} {180*3} {200*3} 900')
        if until(lambda: far(a,look()),15): break
    im=b.add(still(20,2),'App Library'); note('App Library'); a=look(); tap(61,157); r=changes(26,4); [b.add(im,f'library {t:.1f}s') for t,im in pick(r,9)]; until(lambda: 'MainActivity' not in top() and not ours(),90); said(); says('MainActivity' not in top() and not ours(),'an app opens out of the App Library',top())
    home(); b.save()
def centres():
    b=Sheet('rec-centre',9); home(); time.sleep(1); note('centres')
    for side in ('notes','controls'):
        r=centre(side); [b.add(im,f'{side} {t:.1f}s') for t,im in pick(r,9)]; im=still(8,1.5); a=apart(im); says(a<26,f'{side}: the bar is one with the page',a)
        if side=='controls':
            sh('cmd statusbar expand-settings'); time.sleep(6); b.add(look(),"the phone's own over it"); sh('cmd statusbar collapse'); time.sleep(6); im=b.add(look(),'and away'); a=apart(im); says(a<26,'after the phone’s own panel: no band',a)
        home(); time.sleep(1)
    said('PhoneThemes',8); b.save()
def quick(x,y):
    """Down and up in one go: a busy phone hears of the finger's lifting late, and takes a tap for a press that is held."""
    sh(f'input tap {int(x*3)} {int(y*3)}')
def covered():
    """The picture over the phone's own panel is up: a press is still being done."""
    # Two of that name are the strips a centre is pulled from.
    return layers('com.phonethemes.launcher')>2
def switch():
    """Flight mode, pressed in the phone's own panel under a picture of the page: that panel is never seen, the button is lit at once and says how it stands."""
    b=Sheet('rec-switch',9); home(); until(lambda: not covered(),60,2); sh('cmd connectivity airplane-mode disable'); time.sleep(8); home(); a=look(); centre('controls'); until(lambda: 'PanelActivity' in top(),30); until(lambda: light(look(),204,375)>180,60); im=still(30,2.5); b.add(im,'open'); on=lambda: sh('settings get global airplane_mode_on').strip()
    for name,want in (('on','1'),('off','0')):
        note('flight mode '+name); a=look(); quick(*FLIGHT); r=changes(26,6); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,12)]
        says(until(lambda: on()==want,45),f'flight mode {name}',on()); said('Quick tap',12)
        # The lower half of the page never changes: the panel under the picture would show there.
        low=lambda im: im.crop((60,1900,1020,2200)).resize((48,15)).convert('L'); worst=max((max(ImageChops.difference(low(a),low(im)).getdata()) for _,im in r),default=0); says(worst<40,'the phone’s own panel is never seen',worst)
        until(lambda: not covered(),90,2); says(until(lambda: 'PanelActivity' in top(),30),'the centre is in front again',top()[-40:]); says(until(lambda: light(look(),204,375)>180,40),'it is still the Control Center'); b.add(look(),'at rest')
    home(); b.save()
def twice():
    """Two quick presses: both are done one after the other, nothing is left over the screen, and Back closes the centre."""
    b=Sheet('rec-twice',9); home(); until(lambda: not covered(),60,2); sh('cmd connectivity airplane-mode disable'); time.sleep(8); on=lambda: sh('settings get global airplane_mode_on').strip()
    centre('controls'); until(lambda: 'PanelActivity' in top(),30); until(lambda: light(look(),204,375)>180,60); b.add(still(30,2.5),'open')
    note('two presses one after the other'); quick(*FLIGHT); time.sleep(.4); quick(*FLIGHT); r=changes(30,8); [b.add(im,f'twice {t:.1f}s') for t,im in pick(r,6)]
    # The second one waits for the first: only then is the phone at rest, and hears of Back in time.
    says(until(lambda: on()=='1',90,2) and until(lambda: on()=='0',120,2),'both presses are done, one after the other',on()); said('Quick tap',12)
    until(lambda: not covered(),90,2); time.sleep(6); says(until(lambda: 'PanelActivity' in top(),45),'after two quick presses the centre is in front',top()[-40:]); b.add(look(),'after two')
    sh('input keyevent KEYCODE_BACK'); says(until(lambda: 'MainActivity' in top(),45),'and Back closes it',top()[-40:]); b.add(look(),'closed'); sh('cmd connectivity airplane-mode disable'); home(); b.save()
FLIGHT=(52,137); CALC=(127,579)
def buttons():
    """The calculator without its category; a message over the page, which stays where it is."""
    b=Sheet('rec-buttons',7); home(); centre('controls'); a=still(8,1.5); b.add(a,'open'); note('calculator'); tap(*CALC); ok=until(lambda: 'calculator' in top(),25); time.sleep(3); m=b.add(look(),'Calculator'); says(ok,'the calculator opens',top()); home()
    subprocess.run(ADB+['uninstall','com.coloros.calculator'],capture_output=True); centre('controls'); a=still(8,1.5); tap(*CALC); r=changes(9,2.5); [b.add(im,f'none: {t:.1f}s') for t,im in pick(r,4)]; m=r[-1][1] if r else look()
    low=lambda im: im.crop((0,900,1080,2200)).resize((108,130)).convert('L'); says(max(ImageChops.difference(low(a),low(m)).getdata())<30,'a message moves nothing'); time.sleep(6); b.add(look(),'later'); home(); b.save()
Q='com.example.quiet'
def quiet(cmd,n=0): sh(f'cmd activity start-foreground-service -n {Q}/com.example.pillbox.Box --es do {cmd} --es n {n} >/dev/null 2>&1')
def signs():
    """An app without an icon on the home screen that tells something, with every kind of sign; also after the launcher started anew."""
    b=Strips('rec-signs',4,700); home()
    for kind in ('blank','colour','none'): quiet('clear'); time.sleep(1); quiet(kind,40); time.sleep(7); b.add(f'{kind}: bar and pill'); tap(X,24); time.sleep(4); b.add(f'{kind}: its card'); tap(X,500); time.sleep(3)
    quiet('blank',40); quiet('colour',40); time.sleep(4); c=Sheet('rec-signs-nc',4); centre('notes'); c.add(still(8,1.5),'Notification Center'); home(); sh(f'am force-stop {P}'); subprocess.run(['bash',S+'/on.sh'],capture_output=True); time.sleep(8); b.add('launcher started anew'); centre('notes'); c.add(still(8,1.5),'and the centre'); home()
    sh('input keyevent KEYCODE_SLEEP; sleep 3; input keyevent KEYCODE_WAKEUP; sleep 6'); c.add(look(),'lock screen'); sh('wm dismiss-keyguard'); home(); quiet('clear'); c.save(); b.save()
def signs_in():
    """The same messages in the Notification Center and on the lock screen, given the time to load."""
    c=Sheet('rec-signs-in',4); home(); quiet('clear'); time.sleep(1); quiet('blank',40); quiet('colour',40); time.sleep(4); centre('notes'); time.sleep(20); c.add(still(20,2),'Notification Center'); home(); time.sleep(3)
    sh('input keyevent KEYCODE_SLEEP; sleep 4; input keyevent KEYCODE_WAKEUP'); time.sleep(25); c.add(still(20,2),'lock screen'); print('front',top()); sh('wm dismiss-keyguard'); home(); quiet('clear'); c.save()
def running():
    """Something that runs with a whole picture for its sign and a long sentence for its name."""
    b=Strips('rec-solid',4,700); home(); box('clear'); time.sleep(2); box('solid',47); time.sleep(6); b.add('pill'); tap(X,24); time.sleep(4); b.add('its card'); tap(X,500); time.sleep(3); im=centre('notes')[-1][1]; time.sleep(3); b.add('in the centre'); a=look(); tap(328,NOTE); time.sleep(4); b.add('opened by its arrow'); says(far(a,look()),'the arrow shows more'); home(); box('clear'); b.save()
NOTE=262
def at_rest(most=60):
    """The screen once the weather and the suggestions are on it: two pictures some seconds apart that are the same."""
    was=look(); end=time.time()+most
    while time.time()<end:
        time.sleep(6); now=look()
        if not far(was,now): return now
        was=now
    return was
def all_there(quiet=45,most=480):
    """After a start this phone draws its icons and widgets one by one for minutes: the picture once nothing came for `quiet` seconds."""
    was=look(); t=e=time.time()
    while time.time()-t<quiet and time.time()-e<most:
        time.sleep(5); now=look()
        if far(was,now): t=time.time(); was=now
    print(f'   all there after {time.time()-e:.0f}s',flush=True); return was
def library():
    """The App Library, a group in it, Back, and the Home key: each once the one before is really there (a swipe takes this phone half a minute)."""
    b=Sheet('rec-library',9); home(); tap(180,600); a0=all_there(); b.add(a0,'before')
    sh(f'input swipe {180*3} {600*3} {180*3} {200*3} 300'); says(until(lambda: far(a0,look()),150,1),'a swipe up opens the App Library'); time.sleep(6); lib=all_there(20,200); b.add(lib,'App Library')
    tap(95,290); says(until(lambda: far(lib,look()),150,1),'group opens'); time.sleep(4); im=all_there(12,120); b.add(im,'group')
    sh('input keyevent KEYCODE_BACK'); ok=until(lambda: not far(lib,look()),150,1.5); b.add(look(),'group closed'); says(ok,'group closes to what was there before')
    sh('input keyevent KEYCODE_HOME'); ok=until(lambda: not far(a0,look()),150,1.5); b.add(look(),'home again'); says(ok,'home is as it was',top()); b.save()
def soft():
    """Search, a group, an app's menu and Settings: each opens, and closes to the very same home screen."""
    b=Sheet('rec-soft',9); home(); tap(180,600); a0=all_there(); b.add(a0,'before'); bk=lambda: sh('input keyevent KEYCODE_BACK')
    def there_and_back(name,go,out=bk,back=a0,first=None):
        a=look(); go(); r=changes(24,2.5); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,6)]; says(far(a,r[-1][1]),name+' opens'); out(); im=still(20,2,r[-1][1]); b.add(im,name+' closed'); says(not far(back,im),name+' closes to what was there before')
    there_and_back('Search',lambda: tap(180,658),lambda: (bk(),time.sleep(3),far(a0,look()) and bk()))
    there_and_back('app menu',lambda: hold(300,722)); there_and_back('Settings',lambda: hold(180,560))
    sh(f'input swipe {180*3} {600*3} {180*3} {200*3} 300'); im=b.add(still(20,2,a0),'App Library'); there_and_back('group',lambda: tap(95,290),back=im)
    im=home(); time.sleep(4); im=b.add(look(),'home again'); says(not far(a0,im),'home is as it was'); b.save()
def lock():
    """The launcher's own lock screen on a phone with a PIN: it lights up part by part, and the home screen comes forward after the PIN."""
    b=Sheet('rec-lock',9); home(); a0=at_rest(); sh(f'am force-stop {P}'); f=SHOTS+'/prefs.xml'; subprocess.run(ADB+['pull',XML,f],capture_output=True); s=open(f).read()
    s=re.sub(r'\s*<string name="setting:lockScreenOn">[^<]*</string>','',s).replace('</map>','    <string name="setting:lockScreenOn">on</string>\n</map>'); open(f,'w').write(s); subprocess.run(ADB+['push',f,XML],capture_output=True)
    sh(f'u=$(stat -c %u:%g /data/data/{P}); chown $u {XML}; chmod 660 {XML}; restorecon {XML}; locksettings set-pin 1234'); subprocess.run(['bash',S+'/on.sh'],capture_output=True); home(); time.sleep(6)
    try:
        for turn in (1,2):
            tap(X,600); time.sleep(1); sh('input keyevent KEYCODE_SLEEP'); time.sleep(12); sh('input keyevent KEYCODE_WAKEUP'); r=changes(30,4); [b.add(im,f'{turn}. wake {t:.1f}s') for t,im in pick(r,7)]; says('LockScreenActivity' in top(),f'{turn}. the lock screen is in front',top()); im=until(lambda: (lambda i: light(i,X,130,60)>8 and i)(look()),60) or look(); time.sleep(6); says(light(im,X,130,60)>8,'its clock is there',round(light(im,X,130,60)))
            im=look(); sh('input motionevent DOWN %d %d; input motionevent MOVE %d %d; input motionevent UP %d %d'%(X*3,650*3,X*3,200*3,X*3,200*3)); asked=until(lambda: far(im,look()) and 'ouncerShowing=true' in sh('dumpsys -t 60 window | grep -i bouncer; dumpsys -t 60 activity service SystemUIService 2>/dev/null | grep -i BouncerShowing'),40); says(asked,f'{turn}. one quick swipe up asks for the PIN'); time.sleep(14); b.add(look(),'swiped up'); sh('input text 1234; input keyevent KEYCODE_ENTER'); r=changes(26,5); [b.add(im,f'unlocked {t:.1f}s') for t,im in pick(r,6)]
            until(lambda: 'MainActivity' in top(),25); until(lambda: not far(a0,look()),40); im=b.add(look(),'home'); says('MainActivity' in top() and not far(a0,im),f'{turn}. home comes forward, as bright as before',top())
    finally:
        # The parts after this one need a phone that is open.
        sh('locksettings clear --old 1234; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard'); locked=lambda: 'isKeyguardShowing=true' in sh('dumpsys -t 60 window | grep isKeyguardShowing')
        for _ in range(3):
            if until(lambda: not locked(),20): break
            sh(f'input swipe {X*3} {650*3} {X*3} {200*3} 250; wm dismiss-keyguard')
        says(not locked(),'the phone is open again'); b.save()
PARTS=(setup,soft,library,lock,recents,again,cards,menu,ways_out,keeps,split,from_app,opening,centres,switch,twice,buttons,signs,signs_in,running)
if __name__=='__main__':
    want=sys.argv[1:] or [p.__name__ for p in PARTS]
    for p in PARTS:
        if p.__name__ in want:
            try: p()
            except Exception as e: says(False,p.__name__,f'{type(e).__name__}: {e}'); up()
