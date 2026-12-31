"""The recorder of a phone with ColorOS, by its side bar alone (sidebar/ stands in for both, and tells the service nothing): Start, Pause, Resume and Stop.
t_side.py setup, then parts."""
from t_rec import *
import t_rec
BASE=dict(hold=2600,wait=250,most=15000,late=20000,patience=12,cover=15000,recorder='com.oplus.screenrecorder',sideBar=True)
def fake(n=12): return sh(f"logcat -d -s RECFAKE PhoneThemes | grep -E 'RECFAKE|recorder' | cut -c32-200 | tail -{n}")
def bar(*a): sh('cmd activity start-activity -n com.example.bar/.Bar '+' '.join(a)+' >/dev/null'); time.sleep(3)
def off(): sh('cmd activity start-activity -n com.oplus.screenrecorder/com.example.bar.Rec --es do off >/dev/null'); time.sleep(2)
def setup():
    for f in ('Bar','Rec'): subprocess.run(ADB+['install','-r','-g',f'{S}/sidebar/{f}.apk'],capture_output=True)
    sh('cmd appops set com.example.bar SYSTEM_ALERT_WINDOW allow; cmd appops set com.oplus.screenrecorder SYSTEM_ALERT_WINDOW allow'); tune(**BASE); sh(f"sed -i '/recorderStart/d;/recorderStop/d' {XML}"); subprocess.run(['bash',S+'/on.sh'],capture_output=True); home(); off(); bar(); time.sleep(3); print(listed('recentsTune'),flush=True)
def running(): return 'com.oplus.screenrecorder' in sh('dumpsys -t 60 notification | grep -E "pkg=com.oplus" | head -2')
def ways(): return sh(f"grep -oE 'recorderSt(art|op)\">[^<]*' {XML}")
def start():
    """The Control Center's button starts it."""
    b=Sheet('side-start',9); home(); b.add(look(),'home, with the handle'); move(294,200,500,294,3); up(); until(lambda: 'PanelActivity' in top(),40); time.sleep(6); b.add(look(),'Control Center'); note('start')
    import eyes; n=eyes.find('Screen record') if hasattr(eyes,'find') else None
    from eyes import names; n=next((x for x in names() if x.name.startswith('Screen record')),None); print(n); tap(n.x,n.y); r=changes(40,6); [b.add(im,f'pressed {t:.1f}s') for t,im in pick(r,10)]; ok=until(running,30); print(fake()); says(ok,'the Control Center starts the recorder',ways()); home(); time.sleep(3); b.add(look(),'recording'); b.save()
def dark(im): return max(im.crop((60,250,1020,262)).convert('L').tobytes())<30
def card():
    for k in range(4):
        if dark(look()): return look()
        tap(X,20); until(lambda: dark(look()),12,.5)
    time.sleep(1); return look()
CARDY=104
def record():
    """The pill's card: Pause, Resume and Stop, over the home screen and over an app."""
    b=Sheet('side-card',9)
    for name,go in (('home',home),('app',lambda: (sh('cmd activity start-activity -n com.android.settings/.Settings >/dev/null'),front('settings'),time.sleep(5)))):
        if not running(): off(); sh('cmd activity start-activity -n com.oplus.screenrecorder/com.example.bar.Rec --es do sign >/dev/null'); until(running,30)
        go(); time.sleep(4); b.add(card(),name+': its card'); time.sleep(1.5); note(name+' pause'); put(100,CARDY); time.sleep(.08); up(); r=changes(25,6); [b.add(im,f'{name} pause {t:.1f}s') for t,im in pick(r,6)]; ok=until(lambda: 'PAUSED' in fake(),20); print(fake()); says(ok,f'{name}: Pause pauses it')
        b.add(card(),'card again'); time.sleep(1.5); note(name+' resume'); put(100,CARDY); time.sleep(.08); up(); ok=until(lambda: 'GOES ON' in fake(),40); print(fake(6)); says(ok,f'{name}: Resume goes on')
        b.add(card(),'card again'); time.sleep(1.5); note(name+' stop'); put(260,CARDY); time.sleep(.08); up(); r=changes(30,6); [b.add(im,f'{name} stop {t:.1f}s') for t,im in pick(r,6)]; ok=until(lambda: not running(),40); print(fake()); says(ok,f'{name}: Stop stops it',ways()); time.sleep(3); b.add(look(),name+': stopped')
    home(); b.save()
def centre_stop():
    """Stopped in the Control Center, as in the owner's film."""
    b=Sheet('side-cc',9); off(); sh('cmd activity start-activity -n com.oplus.screenrecorder/com.example.bar.Rec --es do sign >/dev/null'); until(running,30); home(); move(294,200,500,294,3); up(); until(lambda: 'PanelActivity' in top(),40); time.sleep(7); b.add(look(),'Control Center, recording'); from eyes import names
    n=next((x for x in names() if x.name.startswith('Screen record') or x.name.startswith('Recording')),None); print(n); note('stop'); tap(n.x,n.y); r=changes(30,6); [b.add(im,f'stop {t:.1f}s') for t,im in pick(r,10)]; ok=until(lambda: not running(),40); print(fake()); says(ok,'the Control Center stops it',ways()); time.sleep(3); b.add(look(),'stopped'); home(); b.save()
def clean(): off(); bar('--ez','off','true'); [subprocess.run(ADB+['uninstall',p],capture_output=True) for p in ('com.example.bar','com.oplus.screenrecorder')]; t_rec.setup()
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); up()
    print('done',flush=True)
