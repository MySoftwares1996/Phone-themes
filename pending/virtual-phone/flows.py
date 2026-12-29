"""Each way out of a centre that lies over another (light) app: is the bar clear afterwards? flows.py way…"""
import os,subprocess,struct,time,sys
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
    return dict(top=px(12,8),bar=px(12,110),page=px(12,170),w=w)
def top(): return sh("dumpsys activity activities | grep -m1 topResumed").split('u0 ')[-1].split(' ')[0].rstrip('}')
T=time.time(); say=lambda *a: print(f'{time.time()-T:5.0f}',*a,flush=True)
dark=lambda s: s and sum(s['bar'])<400
def settings():
    sh("am start -n com.android.settings/.Settings >/dev/null 2>&1; sleep 3")
    for _ in range(10):
        s=shot()
        if s and not dark(s) and 'settings' in top(): return s
        time.sleep(1.5)
    return s
def pull(x=200):
    sh(f"input swipe {x} 6 {x} 600 1000")
    for _ in range(25):
        s=shot()
        if dark(s) and s['page']!=(0,0,0): break
        time.sleep(1)
    time.sleep(4)
    return s
KEYS={'back':'KEYCODE_BACK','home':'KEYCODE_HOME','sleep':'KEYCODE_SLEEP','recents':'KEYCODE_APP_SWITCH'}
for way in sys.argv[1:]:
    side,*steps=way.split(':')
    x=200 if side=='n' else 880
    b=settings(); sh('logcat -c'); say('==',way,'before',b)
    o=pull(x); say('open',o,top())
    for st in steps:
        if st in KEYS: sh('input keyevent '+KEYS[st])
        elif st=='wake': sh('input keyevent KEYCODE_WAKEUP')
        elif st=='up': sh('input swipe 540 2250 540 900 1200')
        elif st=='again': sh(f'input swipe {x} 6 {x} 600 1000'); time.sleep(12)
        elif st=='settings': sh("am start -n com.android.settings/.Settings >/dev/null 2>&1")
        elif st.startswith('tap'): _,a,c=st.split('-'); sh(f'input tap {int(a)*3} {int(c)*3}')
        elif st.startswith('w'): time.sleep(float(st[1:]))
        time.sleep(1)
    for _ in range(12):
        if 'Panel' not in top(): break
        time.sleep(1)
    time.sleep(3); a=shot('flow-'+way.replace(':','_')); say('after',a,top(), 'GREY BAND' if a and sum(a['page'])>600 and dark(a) else 'fine')
    print(sh("logcat -d -s PhoneThemes | grep -v beginning | tail -14"),flush=True)
