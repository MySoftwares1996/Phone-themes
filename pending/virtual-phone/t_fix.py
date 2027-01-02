# The repairs of 29 Dec, evening, tried on the virtual phone. Parts: film, note, again, icon, back, keys, feel, speed, dark
import os
from t_adv import *
from eyes import top
from t_pill import Strips, box
TOPCUT=(0,0,1080,136)
def front(what,most=40):
    t=time.time()
    while time.time()-t<most:
        if what in top(): return True
        time.sleep(.3)
    return False
def which(im):
    """notes: its title is there; controls: the power sign at the right top, and no title. As the two look since the clock is gone (1 Jan)."""
    s=im.convert('RGB').resize((360,791)); n=lambda box,least: sum(1 for p in s.crop(box).get_flattened_data() if min(p)>least)
    title=n((16,60,200,86),190); power=n((288,60,344,84),150)
    return 'notes' if title>450 and power<25 else 'controls' if power>55 and title<400 else '?'
def page(im):
    """Which page of the Control Center: the lit one of its signs at the top."""
    s=im.convert('RGB').resize((360,791)); lit=[sum(sum(p) for p in s.crop((x-20,58,x-14,62)).get_flattened_data())/72 for x in (130,180,229)]
    return max(range(3),key=lambda i: lit[i])+1
def there(most=45):
    """The centre that was pulled down is drawn, and at rest."""
    front('PanelActivity'); t=time.time()
    while time.time()-t<most and which(look())=='?': time.sleep(.4)
    return still(most,2)
def tint(im):
    """The bar's own ground, beside its words, and the page just under it."""
    p=lambda x,y: im.getpixel((x,y)); a=[p(x,124) for x in (20,380,700,1060)]; b=[p(x,150) for x in (20,380,700,1060)]; return a,b
def apart(im):
    """How far the bar's lowest row is from the row of the page under it, at four places."""
    a,b=tint(im); return max(max(abs(u-v) for u,v in zip(p,q)) for p,q in zip(a,b))
def film():
    """Home from an app that fills the whole screen: never that app's colour in the bar."""
    b=Strips('fix-film',4,260); home(); sh('cmd activity start-activity --activity-clear-task -n com.example.pillbox/.Front >/dev/null'); front('.Front'); time.sleep(3); b.add('bright app'); sh('cmd activity start-activity -n com.example.pillbox/.Film >/dev/null'); front('.Film'); time.sleep(4); b.add('film: no bar'); sh('logcat -c; input keyevent KEYCODE_HOME')
    r=changes(25,4,cut=(0,0,1080,300)); 
    for t,im in pick(r,10): b.add(f'home {t:.1f}s apart {apart(im)}',im)
    b.save(); print(log('PhoneThemes',8)); end=look(); print('PASS' if apart(end)<40 else 'FAIL','at rest the bar is one with the page',apart(end))
def note():
    """A notification tapped in the centre: the bar keeps the centre's look until the app is there."""
    b=Strips('fix-note',5,2374); home(); box('clear'); time.sleep(2); box('plain'); time.sleep(2); a=look(); move(66,200,500,66,3); up(); b.add('centre',there()); sh('logcat -c'); 
    y=float(os.environ.get('Y','290'))
    tap(180,y); r=changes(45,13,cut=(0,0,1080,400))
    for t,im in pick(r,9): b.add(f'tapped {t:.1f}s',im)
    b.save(); print(log('PhoneThemes',8)); print(top())
def icon():
    """An app grows out of its icon, and the bar goes with it. Twice: the first time its colour is not known yet."""
    for k in range(2):
        b=Strips(f'fix-icon{k}',6,2374); home(); im=still(12,2); sh('logcat -c'); tap(230,378); r=changes(45,13,cut=(0,0,1080,2300))
        for t,im in pick(r,12): b.add(f'{t:.1f}s apart {apart(im)}',im)
        b.save(); print(log('start default transition',1,300)); print(log('PhoneThemes: Status bar',5))
def edge(y0=400,x1=200,ms=500): put(1,y0); move(x1,y0,ms)
def back():
    b=Sheet('fix-back',7); home(); move(294,200,500,294,3); up(); b.add(there(),'Control Center'); sh('logcat -c')
    put(1,400); move(40,400,400); time.sleep(1.5); b.add(look(),'finger 40 dp'); move(110,400,400); time.sleep(1.5); b.add(look(),'110 dp'); move(200,400,400); time.sleep(1.5); b.add(look(),'200 dp'); move(3,400,700); time.sleep(.5); up(); b.add(still(12,2.5),'taken back'); print('still open' if 'Panel' in top() else 'CLOSED',flush=True)
    put(1,400); move(200,400,400); time.sleep(1); b.add(look(),'again'); up()
    for t,im in pick(changes(20,4),6): b.add(im,f'let go {t:.1f}s')
    b.save(); print('PASS' if 'MainActivity' in top() else 'FAIL','let go closes it'); print(log('PhoneThemes|ReactNativeJS',6))
def keys():
    """The Back key: closes a centre; in the editor it only leaves the editor."""
    b=Sheet('fix-keys',6); home(); move(294,200,500,294,3); up(); there(); b.add(tap(34,73,True),'editor'); b.add(still(15,3),'editor at rest'); sh('input keyevent KEYCODE_BACK'); b.add(still(20,3),'Back: editor left'); print('PASS' if 'Panel' in top() else 'FAIL','Back leaves only the editor',flush=True); sh('input keyevent KEYCODE_BACK'); b.add(still(20,3),'Back: closed'); print('PASS' if 'MainActivity' in top() else 'FAIL','Back closes the centre'); b.save()
def feel():
    print(sh("dumpsys vibrator_manager | grep -iE 'phonethemes' | tail -12 | cut -c1-260"))
def speed(): print(sh("dumpsys window windows | grep -E 'Window #|preferredRefreshRate' | grep -B1 preferredRefreshRate | cut -c1-200"))
def dark():
    """Settings → Light or dark → Dark: every page of Settings turns at once, and the bar's letters with it."""
    b=Sheet('fix-dark',5); kept=lambda: sh("grep -o 'themeMode[^/]*' /data/data/com.phonethemes.launcher/shared_prefs/launcher_kit.xml")
    lit=lambda im: mean(im,12,600)
    goto(); sheet=lambda im: 60<lit(im)<215
    im=sure(lambda: tap(180,320,True),sheet); b.add(im,'Light or dark')
    im=sure(lambda: tap(180,663,True),lambda im: lit(im)<45); b.add(im,'Dark'); print(kept())
    b.add(tap(180,376,True),'Movement and touch'); b.add(home(),'home')
    sure(lambda: hold(180,560),lambda im: lit(im)<45 and mean(im,60,76,8)>20); im=sure(lambda: tap(180,320,True),lambda im: mean(im,180,430)>30); b.add(im,'again')
    tap(180,719,True); b.add(still(15,2.5),'Automatic'); print(kept()); b.save()
if __name__=='__main__':
    for p in sys.argv[1:]:
        if p in globals(): print('==',p,time.strftime('%H:%M:%S'),flush=True); globals()[p]()
