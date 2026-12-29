"""The launcher's process starts anew, a centre is opened and closed again before its page is there: what is left on the bar?"""
import os,subprocess,struct,time,sys
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def shot(name=None):
    d=subprocess.run([A,'exec-out','screencap'],capture_output=True,timeout=60).stdout
    if len(d)<16: return 'no picture'
    w,h,_,_=struct.unpack('<4I',d[:16])
    if name: open(f'{S}/snap/{name}.raw','wb').write(d)
    px=lambda x,y:tuple(d[16+(y*w+x)*4:16+(y*w+x)*4+3])
    return f'bar {px(12,8)} {px(12,60)} {px(12,110)}  page {px(12,160)}'
def top(): return sh("dumpsys activity activities | grep -m1 topResumed")[-70:]
T=time.time(); say=lambda *a: print(f'{time.time()-T:5.0f}',*a,flush=True)
mode=sys.argv[1] if len(sys.argv)>1 else 'cold'
sh("am start -n com.android.settings/.Settings >/dev/null 2>&1; logcat -c")
if mode=='cold':
    say('kill', sh("p=$(pidof com.phonethemes.launcher); kill -9 $p; echo $p"))
    for _ in range(20):
        time.sleep(1)
        if 'Strip on' in sh("logcat -d -s PhoneThemes | grep 'Strip on'"): break
    say('service back', sh("pidof com.phonethemes.launcher"))
    sh("am start -n com.android.settings/.Settings >/dev/null 2>&1; sleep 4")
say('before', shot(), top())
sh("input swipe 200 6 200 500 900")
for _ in range(12):
    t=top()
    if 'PanelActivity' in t: break
    time.sleep(.3)
say('opened', t)
wait=float(sys.argv[2]) if len(sys.argv)>2 else 0
time.sleep(wait)
sh("input keyevent KEYCODE_BACK")
say('back pressed', top())
for k in range(5):
    time.sleep(4); say(shot(f'ghost-{mode}'), top())
print(sh("logcat -d -s PhoneThemes:* ReactNativeJS:* | tail -25"))
