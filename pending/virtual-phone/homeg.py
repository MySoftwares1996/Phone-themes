"""A centre over a light app, left by the home gesture: the order of the screens' coming and going, and the bar afterwards."""
import os,subprocess,struct,time,sys
sys.path.insert(0,os.environ['S']); import finger
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def shot(name=None):
    d=subprocess.run([A,'exec-out','screencap'],capture_output=True,timeout=60).stdout
    if len(d)<16: return None
    w,h,_,_=struct.unpack('<4I',d[:16])
    if name: open(f'{S}/snap/{name}.raw','wb').write(d)
    px=lambda x,y:tuple(d[16+(y*w+x)*4:16+(y*w+x)*4+3])
    return dict(bar=px(12,126),page=px(12,150))
def top(): return sh("dumpsys activity activities | grep -m1 topResumed").split('u0 ')[-1].split(' ')[0].rstrip('}')
T=time.time(); say=lambda *a: print(f'{time.time()-T:5.0f}',*a,flush=True)
how=sys.argv[1] if len(sys.argv)>1 else 'gesture'
sh("am start -n com.android.settings/.Settings >/dev/null 2>&1; sleep 4; logcat -b events -c; logcat -c")
say('before',shot(),top())
sh("input swipe 200 6 200 600 1000")
for _ in range(20):
    s=shot()
    if s and sum(s['bar'])<400: break
    time.sleep(1)
time.sleep(4); say('open',s,top())
if how=='gesture': finger.swipe(540,2372,540,900,260)
elif how=='key': sh("input keyevent KEYCODE_HOME")
elif how=='intent': sh("am start -a android.intent.action.MAIN -c android.intent.category.HOME")
time.sleep(7); say('home',shot(f'homeg-{how}-home'),top())
sh("am start -n com.android.settings/.Settings >/dev/null 2>&1"); time.sleep(8)
say('app again',shot(f'homeg-{how}-app'),top())
print(sh("logcat -b events -d | grep -E 'wm_on_(paused|resume|stop|destroy)_called|wm_pause_activity|wm_resume_activity|wm_set_resumed|wm_finish' | sed 's/^[0-9-]* //' | tail -30"))
print(sh("logcat -d -s PhoneThemes | tail -20"))
