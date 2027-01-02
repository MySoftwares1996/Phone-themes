"""Random use of the phone; after each step the bar's lowest row is compared with the page's first row under it. stress.py seed minutes"""
import os,subprocess,struct,time,sys,random
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'
seed=int(sys.argv[1]); minutes=float(sys.argv[2]); R=random.Random(seed)
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
BAR=int(os.environ.get('BAR','0'))
if BAR<=0:
    # Not given (GitHub's runs): the foot of the theme's own bar, as Android lists its window. Without it the test read
    # row -8, the foot of the screen, and called the bar wrong on every step (2 Jan).
    import re as _re
    _m=_re.search(r'PhoneThemesStatusBar[\s\S]{0,2000}?frame=\[\d+,(\d+)\]\[\d+,(\d+)\]',sh('dumpsys window windows'))
    BAR=int(_m.group(2)) if _m and int(_m.group(2))>int(_m.group(1)) else 0
    if BAR<=0:
        _n=_re.search(r'statusBars[^\n]*?frame=\[\d+,\d+\]\[\d+,(\d+)\]',sh('dumpsys window'))
        BAR=int(_n.group(1)) if _n else 0
    if BAR<=8: sys.exit(print('    0s FAIL random: the height of the status bar is not known, nothing was measured',flush=True))
def grab():
    d=subprocess.run([A,'exec-out','screencap'],capture_output=True,timeout=60).stdout
    if len(d)<16: return None
    w,h,_,_=struct.unpack('<4I',d[:16]); return w,h,d
def row(g,y):
    w,h,d=g; return [tuple(d[16+(y*w+x)*4:16+(y*w+x)*4+3]) for x in (10,30,1050,1070)]
def off(g,bar):
    a,b=row(g,bar-8),row(g,bar+10)
    return max(max(abs(p-q) for p,q in zip(u,v)) for u,v in zip(a,b)),a,b
from eyes import top
import zlib
def keep(g,path,rows):
    """The top of the screen as a picture, to be seen afterwards: only the bar and what lies under it."""
    w,h,d=g; rows=min(rows,h); raw=b''.join(b'\0'+d[16+y*w*4:16+(y+1)*w*4] for y in range(rows))
    part=lambda k,b: struct.pack('>I',len(b))+k+b+struct.pack('>I',zlib.crc32(k+b)&0xffffffff)
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+part(b'IHDR',struct.pack('>IIBBBBB',w,rows,8,6,0,0,0))+part(b'IDAT',zlib.compress(raw,6))+part(b'IEND',b''))
T=time.time(); say=lambda *a: print(f'{time.time()-T:5.0f}',*a,flush=True)
APPS=['com.android.settings/.Settings','com.google.android.contacts/com.android.contacts.activities.PeopleActivity','com.google.android.deskclock/com.android.deskclock.DeskClock','com.google.android.calculator/com.android.calculator2.Calculator']
def pull(side): sh(f"input swipe {200 if side=='n' else 880} 6 {200 if side=='n' else 880} 600 1000")
def unlock():
    """Opens the lock as the owner does after waking the phone; tried again, with a swipe up, while Android's keyguard stays."""
    for k in range(4):
        time.sleep(2); sh('wm dismiss-keyguard')
        time.sleep(1.5)
        if 'isKeyguardShowing=true' not in sh("dumpsys window | grep -m1 -o 'isKeyguardShowing=[a-z]*'") and 'mShowingLockscreen=true' not in sh("dumpsys window policy | grep -m1 -o 'mShowingLockscreen=[a-z]*'"): return
        sh('input swipe 540 2000 540 600 250')
def act():
    k=R.random()
    if k<.42:
        side=R.choice('nc'); wait=R.choice([.2,.8,2,5,9]); out=R.choice(['BACK','HOME','up','app','sleep','again'])
        pull(side); time.sleep(wait)
        if out in('BACK','HOME'): sh('input keyevent KEYCODE_'+out)
        elif out=='up': sh('input swipe 540 2250 540 900 1100')
        elif out=='app': sh('am start -n '+R.choice(APPS))
        elif out=='sleep': sh('input keyevent KEYCODE_SLEEP; sleep 2; input keyevent KEYCODE_WAKEUP'); unlock()
        else: pull(side); time.sleep(R.choice([1,4])); sh('input keyevent KEYCODE_BACK')
        return f'centre {side} {wait}s {out}'
    if k<.62: a=R.choice(APPS); sh('am start -n '+a); return 'app '+a.split('/')[0]
    if k<.78: sh('input keyevent KEYCODE_HOME'); return 'home'
    if k<.86: sh('input keyevent KEYCODE_APP_SWITCH; sleep 3; input keyevent KEYCODE_HOME'); return 'recents, home'
    if k<.93: sh('dumpsys battery set ac 1; dumpsys battery set status 2; sleep 2; dumpsys battery unplug; dumpsys battery set status 3'); return 'charger in and out'
    # Woken, the lock is opened as the owner opens it, so that the theme's own screens are what is looked at after (owner's
    # rule): left shut, Android's keyguard stood over the next six steps on GitHub's phone (2 Jan).
    sh('input keyevent KEYCODE_SLEEP; sleep 2; input keyevent KEYCODE_WAKEUP'); unlock(); return 'off and on'
def crashes(): return int(sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'") or 0)
CR=crashes()
bar=BAR
say('bar',bar,'seed',seed); bad=0; n=0
while time.time()-T<minutes*60:
    what=act(); n+=1; ok=False; d=None; a=b=[None]*4; stuck=True
    for k in range(9):
        time.sleep(1.6); g=grab(); t=top()
        if not g: continue
        if 'PanelActivity' in t: 
            if k==6: sh('input keyevent KEYCODE_BACK')
            continue
        stuck=False
        d,a,b=off(g,bar)
        if d<=14: ok=True; break
    if not ok:
        # A picture that lies under the bar may truly change just there: only a band that stays counts.
        bad+=1
        if g and bad<=12: keep(g,f'{S}/snap/stress-{seed}-{n}.png',bar+260)
        # A centre that never went is no wrong bar: said as what it is (2 Jan: "OFF by 5" was the step before's).
        if stuck: say(f'#{n} {what} -> a centre stayed open, Back too did not close it')
        else: say(f'#{n} {what} -> {t.split("/")[-1][-28:]} OFF by {d}: bar {a[0]} {a[2]} page {b[0]} {b[2]}')
        print(sh("logcat -d -s PhoneThemes | tail -6"),flush=True)
    elif n%8==0: say(f'#{n} fine so far, last {what}')
gone=crashes()-CR
say(f'{n} steps, {bad} wrong')
print(f'{time.time()-T:5.0f}s','PASS' if not bad and not gone else 'FAIL',f'random: {n} steps, {bad} wrong, {gone} crashes',flush=True); print('done',[] if not bad and not gone else ['random'])
