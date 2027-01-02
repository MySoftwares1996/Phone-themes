# boot.py part…: a restart, as with "Restart" of the phone's own power menu. Nothing is switched on again by hand, and no page is opened: what belongs there has to come by itself.
from lockt import *
import subprocess
def adb(*a,most=900): return subprocess.run(ADB+list(a),capture_output=True,text=True,timeout=most).stdout
def access(): return sh('settings get secure enabled_accessibility_services',90).strip()
def bound(): return 'Phone Themes' in sh("dumpsys -t 60 accessibility | grep -a 'Bound services' | cut -c1-300",120)
def bar(): return layers('PhoneThemesStatusBar')
def screen():
    """A picture out of the phone itself; nothing while it has none to give."""
    try: return look()
    except Exception as e: print('   no picture yet:',type(e).__name__); return None
def restart():
    b=Sheet('boot',16); on(True) or print('lock screen: not on'); home(); time.sleep(2); s0=kept('launcherSettings'); w0=kept('homeWidgets'); l0=kept('lockScreens') or kept('lockStyle'); a0=access(); n0=bar(); b.add(still(8),'before')
    print('before:',a0,'| bound',bound(),'| bars',n0,'| lock screen',kept('lockScreenOn'),'| widgets',len(w0) if hasattr(w0,'__len__') else w0,flush=True); R.p and R.p.kill(); R.p=None
    says('LockScreenService' in a0 and n0>0 and kept('lockScreenOn')=='on','before the restart all is on')
    # As a person does it: the phone tells every app that it goes off, and writes down what it has to keep.
    up0=float(sh('cat /proc/uptime').split()[0]); t=time.time(); print(sh('svc power reboot restart_of_the_test 2>&1',60)[:100])
    gone=until(lambda: 'device' not in adb('get-state',most=30),240,1); print(f'   gone after {time.time()-t:.0f}s: {gone}',flush=True)
    if not gone: print('   asked again, by the root of the phone'); sh('reboot',30); until(lambda: 'device' not in adb('get-state',most=30),120,1)
    t=time.time(); adb('wait-for-device'); adb('root',most=60); time.sleep(2); adb('wait-for-device')
    # This phone is some thirty times slower than a real one: without more time for its own waits it would take itself for stuck. Said before its system is up, as at every start of it.
    until(lambda: 'yes' in sh('echo yes',20),120,1); print(sh('setprop ro.hw_timeout_multiplier 30; stop; sleep 1; start; getprop ro.hw_timeout_multiplier; cut -d" " -f1 /proc/uptime',120).split(),f'{time.time()-t:.0f}s',flush=True)
    ok=until(lambda: sh('getprop sys.boot_completed',30).strip()=='1',1500,5); print(f'   its system is up after {time.time()-t:.0f}s: {ok}',flush=True); im=screen(); im and b.add(im,'system up')
    says(float(sh('cat /proc/uptime').split()[0])<up0 or gone,'the phone did start again')
    seen=[]; t1=time.time(); first_=None
    while time.time()-t1<900:
        w=top(); 
        if not seen or seen[-1]!=w: seen.append(w); print(f'   {time.time()-t:.0f}s in front: {w}',flush=True); im=screen(); im and b.add(im,(w.split(".")[-1] or "nothing")[:22])
        if 'phonethemes' in w: first_=w; break
        time.sleep(3)
    print(f'   the theme is in front {time.time()-t:.0f}s after the restart: {first_}'); says(first_,'the theme comes by itself',seen)
    a=until(lambda: 'LockScreenService' in access(),200,4); k=until(bound,300,5); says(a and k,'the access is still on, and the service runs',access()); print(f'   {time.time()-t:.0f}s',flush=True)
    n=until(bar,300,4); says(n,'the status bar is there again by itself',n); print(f'   {time.time()-t:.0f}s',flush=True); im=screen(); im and b.add(im,'status bar')
    says(kept('launcherSettings')==s0 and kept('homeWidgets')==w0 and (kept('lockScreens') or kept('lockStyle'))==l0,'all settings, widgets and the lock screen as before')
    locks(b); b.save()
def locks(b=None):
    """The power button, off and on: the theme's lock screen; a swipe up: the home screen."""
    own=b is None; b=b or Sheet('boot-lock',8)
    until(lambda: int((re.findall(r'load average: ([\d.]+)',sh('uptime')) or ['0'])[0].split('.')[0])<12,300,10); print('load:',sh('uptime').split('average:')[-1].strip(),flush=True)
    sh('input keyevent KEYCODE_SLEEP'); time.sleep(8); sh('input keyevent KEYCODE_WAKEUP'); ok=until(lambda: 'LockScreenActivity' in top(),240,1); d=ok and wait(['~Swipe up','~^Locked'],240); time.sleep(3); im=screen(); im and b.add(im,'lock screen'); says(ok and d,'the lock screen too',top())
    for go in range(3):
        if 'LockScreenActivity' not in top(): break
        drag(180,760,180,260,350,0); until(lambda: 'LockScreenActivity' not in top(),90,1)
    h=until(lambda: 'MainActivity' in top(),120,1); time.sleep(4); im=screen(); im and b.add(im,'home'); says(h,'a swipe up opens the home screen',top())
    if own: b.save()
if __name__=='__main__': main(dict(restart=restart,locks=locks))
