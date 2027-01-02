"""Recent apps by a finger at the foot, and the recording's two keys: t_foot.py part…; the phone by ANDROID_SERIAL. PASS or FAIL for each, and one sheet of pictures."""
from t_rec import *
APP='com.google.android.documentsui'
def lines(pat='recents|recorder',n=8): return sh(f"logcat -d -s PhoneThemes RECFAKE | grep -E '{pat}|RECFAKE' | cut -c32-230 | tail -{n}")
def clear():
    """Nothing of the list before is left."""
    sh('input keyevent KEYCODE_HOME'); until(lambda: not ours() and 'MainActivity' in top(),40); time.sleep(2)
def openapp(a='com.android.settings/.Settings'):
    clear(); sh(f'cmd activity start-activity -n {a} >/dev/null'); front(a.split('/')[0]); until(lambda: layers('PhoneThemesFoot'),40); until(lambda: a.split('/')[0] in top(),30); time.sleep(4)
def frames(sheet,name,secs,n):
    r=changes(secs,2.5); [sheet.add(im,f'{name} {t:.1f}s') for t,im in pick(r,n)]; return r
def phonelist(): return 'RecentsActivity' in top() or 'Launcher' in top()
# This phone is some thirty times slower than a real one: 0.6 s on the line are 20 thousandths there, as with any finger.
def swipeup(to,ms,rest=0): put(X,H-5); time.sleep(.6); move(X,to,ms); time.sleep(rest)
def app():
    """Out of an app: pushed up and held, the picture goes with the finger and the theme's cards come; the phone's list never first."""
    b=Sheet('foot-app',8); openapp(); b.add(look(),'the app'); note('app: up and hold'); swipeup(470,900,.2); frames(b,'held',14,6)
    t=lines(); up(); im=opened(); b.add(im,'lifted'); t=lines(); print(t)
    says('finger is ours' in t,'the finger was taken from the phone'); says(ours() and ' cards ' in t,'the cards are there')
    i=t.find(' cards '); j=t.find("phone's own is open"); says(j<0 or i<j,"the phone's own list never came first"); time.sleep(10); print(lines(n=4)); b.add(look(),'10 s later'); says(ours(),'the list stays while the phone opens its own beneath')
    a=look(); tap(X,MID); frames(b,'its card',12,3); until(lambda: not ours(),30); says('settings' in top().lower(),'a tap on its card: the app is there again',top()); b.save()
def ready_strip():
    """Over the app now, by the launcher's own word."""
    return until(lambda: 'the strip lies over' in lines(n=20),40,1)
def flick():
    """A flick goes home; a small push back leaves the app; a tap at the foot reaches the app."""
    b=Sheet('foot-flick',10); note('to the app'); openapp(); says(ready_strip(),'the strip lies ready over the app'); note('app: flick'); swipeup(330,170); up(); r=frames(b,'flick',14,6); black=[t for t,im in r if max(im.convert('L').crop((100,900,900,1500)).tobytes())<8]; says(not black,'never black on the way home',black); until(lambda: 'MainActivity' in top() and not ours(),40); says('MainActivity' in top() and not ours(),'a flick goes home',top()); print(lines())
    note('to the app'); openapp(); ready_strip(); note('app: a little up and back'); swipeup(690,400,1.2); b.add(look(),'a little up'); move(X,770,350); time.sleep(.3); up(); time.sleep(1); t=lines(); print(t); until(lambda: not ours(),25); time.sleep(3); b.add(look(),'and back'); says('up from the foot' in t and 'settings' in top().lower() and not ours(),'a small push back: the app stays',top())
    note('sideways'); put(110,H-5); time.sleep(.02); move(260,H-6,250); up(); time.sleep(6); b.add(look(),'sideways'); t=lines(); print(t); says('up from the foot' not in t,"sideways is no list",top()); b.save()
def again2():
    """Quickly one after the other, ten times: always the list, never stuck."""
    n=0; bad=[]
    for k in range(6):
        openapp('com.android.settings/.Settings' if k%2 else 'com.example.pillbox/.Front'); note(f'round {k+1}'); swipeup(450,500,.2); time.sleep(4); up(); im=opened(16); ok=ours() and ' cards ' in lines(); n+=ok
        if not ok: bad.append(k+1); print(lines()); im.resize((360,791)).save(f'{S}/snap/foot-miss-{SER[-4:]}-{k+1}.png')
        says(True,f'round {k+1}') if ok else None
    says(n==6,f'six times in a row out of apps: {n} of 6',bad)
def homefoot():
    """From the home screen: the page goes back with the finger, the cards rise; a flick leaves it alone."""
    b=Sheet('foot-home',8); clear(); time.sleep(3); note('home: up and hold'); swipeup(470,900,.2); frames(b,'held',14,6); up(); im=opened(); b.add(im,'lifted'); t=lines(); print(t)
    says('finger is ours' in t,'home: the finger was taken'); says(ours() and ' cards ' in t,'home: the cards are there'); i=t.find(' cards '); j=t.find("phone's own is open"); says(j<0 or i<j,"home: the phone's own list never came first")
    time.sleep(9); c0=dict(listed('recentsClosedAt') or {}); move(X,MID-190,350,X,MID+100); up(); time.sleep(5); new=[k for k,v in (listed('recentsClosedAt') or {}).items() if v!=c0.get(k)]; print(lines()); b.add(look(),'one closed'); says(len(new)==1,'a card thrown up is closed',new)
    sh('input keyevent KEYCODE_BACK'); until(lambda: not ours(),25); says('MainActivity' in top() and not ours(),'Back: home again',top()); b.save()
def said_(word,most=30): return until(lambda: word in lines(n=14),most,.8)
def record():
    """The pill's card: Pause, Resume, Stop, with the recorder's toolbar drawn in to a capsule."""
    b=Sheet('foot-rec',8); sh('cmd appops set com.probe.screenrecorder SYSTEM_ALERT_WINDOW allow; logcat -c; cmd activity start-activity -n com.probe.screenrecorder/.Rec >/dev/null'); said_('screenrecorder is on'); home(); time.sleep(6); b.add(look(),'recording: the pill')
    def dark(im): return max(im.crop((60,250,1020,262)).convert('L').tobytes())<30
    def card():
        for k in range(4):
            if dark(look()): return look()
            tap(X,20); until(lambda: dark(look()),10,.5)
        time.sleep(1); return look()
    b.add(card(),'its card'); time.sleep(1.5); put(100,CARDY); time.sleep(.08); up(); ok=said_('PAUSED'); time.sleep(2); b.add(look(),'Pause pressed'); says(ok,'Pause pauses the recording')
    b.add(card(),'the card again'); time.sleep(1.5); put(100,CARDY); time.sleep(.08); up(); ok=said_('GOES ON'); time.sleep(2); b.add(look(),'Resume pressed'); says(ok,'Resume goes on')
    b.add(card(),'and again'); time.sleep(1.5); put(260,CARDY); time.sleep(.08); up(); ok=said_('STOPPED') and said_('stopped by'); time.sleep(3); b.add(look(),'Stop pressed'); print(lines(n=14)); says(ok,'Stop stops it'); b.save()
CARDY=104
def record2():
    """As record(), with every picture after the tap on the pill, and one tap only: a second one on the open card leads into the recorder."""
    b=Sheet('foot-rec2',8); R='com.probe.screenrecorder'
    sh(f'cmd appops set {R} SYSTEM_ALERT_WINDOW allow; pm grant {R} android.permission.POST_NOTIFICATIONS; logcat -c; cmd activity start-activity -n {R}/.Rec >/dev/null'); until(lambda: 'RECORDING' in lines(n=14),90,1)
    home(); until(lambda: 'MainActivity' in top(),60,1); time.sleep(20); b.add(look(),'recording: the pill')
    def black(im): a=im.crop((60,120,1020,390)).convert('L').tobytes(); return sum(v<26 for v in a)/len(a)
    def card(first=False):
        if black(look())>.45: return look()
        tap(X,24); r=changes(24,2.5); im=r[-1][1]
        if first: [b.add(i,f'tapped {t:.1f}s {black(i):.2f}') for t,i in pick(r,5)]
        for _ in range(20):
            if black(im)>.45: time.sleep(2); return look()
            time.sleep(2); im=look()
        return im
    def press(x,words,name,says_):
        im=card(not frames2); frames2.append(1); b.add(im,f'its card {black(im):.2f}'); says(black(im)>.45,f'recorder: the card is open ({name})',top()); put(x,CARDY); time.sleep(.08); up(); ok=all(said_(w,90) for w in words); time.sleep(2); b.add(look(),name+' pressed'); says(ok,says_,lines(n=6))
    frames2=[]
    press(100,['PAUSED'],'Pause','Pause pauses the recording'); press(100,['GOES ON'],'Resume','Resume goes on'); press(260,['STOPPED'],'Stop','Stop stops it'); print(lines(n=30)); b.save()
import t_rec
def ready():
    """As setup(), with the stand-in recorder told to the launcher."""
    old=t_rec.tune; t_rec.tune=lambda **k: old(recorder='com.probe.screenrecorder',**k); t_rec.setup(); t_rec.tune=old
if __name__=='__main__':
    for p in sys.argv[1:]:
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}')
