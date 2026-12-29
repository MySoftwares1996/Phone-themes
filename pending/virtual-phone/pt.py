"""Drives the virtual phone. python3 pt.py part … ; pictures and report in $S/pt."""
import os, subprocess, struct, sys, time, json, os, re
from PIL import Image
S=os.environ['S']; O=S+'/pt'; os.makedirs(O, exist_ok=True); sys.path.insert(0, S)
import bar
ADB=S+'/sdk/platform-tools/adb'; PKG='com.phonethemes.launcher'; T0=time.time()
rep=open(O+'/report.txt','a')
def say(*w):
    line=f"{time.time()-T0:5.0f}s "+' '.join(map(str,w)); print(line,flush=True); rep.write(line+'\n'); rep.flush()
def ok(good, what, seen=''): say('PASS ' if good else 'FAIL ', what, '' if good else f'(seen: {seen})'); return good
def sh(c, t=90):
    try: return subprocess.run([ADB,'shell',c],capture_output=True,timeout=t).stdout.decode(errors='replace')
    except subprocess.TimeoutExpired: say('…    slow:',c[:60]); return ''
def size():
    s=re.findall(r'(\d+)x(\d+)',sh('wm size'))[-1]; d=re.findall(r'(\d+)',sh('wm density'))[-1]; return int(s[0]),int(s[1]),int(d)/160
W,H,D=size()
n=[0]
def shot(name):
    n[0]+=1
    for _ in range(3):
        try: d=subprocess.run([ADB,'exec-out','screencap'],capture_output=True,timeout=90).stdout
        except subprocess.TimeoutExpired: continue
        if len(d)>16:
            w,h,_f,_c=struct.unpack('<4I',d[:16])
            if len(d)>=16+w*h*4: break
    else: raise SystemExit('no picture')
    im=Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB'); p=f'{O}/{n[0]:02d}-{name}.png'; im.save(p); m=bar.read(p,D); return im,m
def box(cmd,k=0,app='pillbox',wait=4): sh(f'cmd activity start-foreground-service -n com.example.{app}/com.example.pillbox.Box --es do {cmd} --es n {k} >/dev/null 2>&1; sleep {wait}')
def tap(x,y,wait=3): sh(f'input tap {round(x*D)} {round(y*D)}; sleep {wait}')
def swipe(x0,y0,x1,y1,ms=250,wait=3): sh(f'input swipe {round(x0*D)} {round(y0*D)} {round(x1*D)} {round(y1*D)} {ms}; sleep {wait}')
def home(wait=4): sh(f'input keyevent KEYCODE_HOME; sleep {wait}')
def dump():
    x=sh('rm -f /sdcard/u.xml; uiautomator dump --compressed /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml',120); r=[]
    for m in re.finditer(r'<node [^>]*>',x):
        t=m.group(0); w=' '.join(v for v in re.findall(r'(?:text|content-desc)="([^"]*)"',t) if v); b=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',t).group(1))))
        if w: r.append((w,(b[0]+b[2])/2/D,(b[1]+b[3])/2/D,b))
    return r
def find(nodes,pat): return next((v for v in nodes if re.search(pat,v[0],re.I)),None)
def told(word,tag='PillBox:I',tries=4):
    for _ in range(tries):
        if word in sh(f'logcat -d -s {tag}'): return True
        time.sleep(2)
    return False
def edge(m,by=40): return 'edge' in m and all(e>=o+by for e,o in zip(m['edge'],m['beyond']))

def look():
    home(5); im,m=shot('home'); say('     ',json.dumps(m))
    ok(abs(m['mid']-24)<=1 and 105<=m.get('wide',0)<=112,'The small pill stands 24 dp down (20 before), 108 dp wide',m); ok(edge(m),'A light edge all round it',m); ok(m['foot']<=39.6,'Inside the 40 dp bar',m)
def card():
    box('clear'); box('play',wait=7); im,m=shot('music'); say('     ',json.dumps(m)); ok(m['inside']>10,'Playing music shows in the pill',m)
    y=m['mid']; tap(W/D/2,y,4); im,m=shot('card'); say('     ',json.dumps(m)); ok(m.get('wide',0)>250 and m['foot']-m['top']>90,'A tap opens the card',m); ok(edge(m,30),'The light edge goes round the open card',m)
    f=m['foot']; sh('logcat -c'); tap(W/D/2,f-31,4); ok(told('pause'),"The card's pause button works"); tap(W/D/2+72,f-31,4); ok(told('next'),"The card's next button works"); shot('card-next')
    tap(W/D/2,600,4); im,m=shot('closed'); ok(m.get('wide',0)<200,'A tap beside the card closes it',m)
def two():
    box('play'); box('words',299,'alarmclock',6); im,m=shot('two'); say('     ',json.dumps(m)); box('stop',0,'alarmclock',1); box('clear',0,'alarmclock',1); box('clear',wait=6); im,m=shot('empty'); ok(m['inside']<=12 and 100<=m.get('wide',0)<=112,'With nothing left the pill is empty and small',m)
def apps():
    sh('cmd activity start-activity -n com.example.pillbox/.Front >/dev/null; sleep 7'); im,m=shot('bright'); say('     ',json.dumps(m)); ok(100<=m.get('wide',0)<=112,'The pill is there over a bright app',m); ok(m['left']>5 and m['right']>5,'Time and signs can be read there',m)
    sh('cmd activity start-activity -n com.example.pillbox/.Film >/dev/null; sleep 7'); im,m=shot('film'); ok(not 100<=m.get('wide',0)<=112,'No bar over a full screen app',m); home(5); im,m=shot('back'); ok(100<=m.get('wide',0)<=112,'Back home the bar is there again',m)
def switch():
    box('clear'); sh(f'input swipe {W//2} {round(H*.62)} {W//2} {round(H*.62)} 1300; sleep 5'); P=None
    for k in range(6):
        d=dump(); P=find(d,'iPhone status bar')
        if P: break
        go=find(d,r'^(Settings|Look|Status bar|All settings)'); say('     ',[v[0][:26] for v in d][:14]); swipe(W/D/2,600,W/D/2,280,500,2)
    if not ok(bool(P),'The switch "iPhone status bar" is found'): return shot('no-switch')
    b=P[3]; x,y=(b[2]/D-30 if b[2]-b[0]>W*.6 else P[1]),P[2]
    for k in range(3):
        sh(f'cmd activity start-foreground-service -n com.example.pillbox/com.example.pillbox.Box --es do {"play" if k==0 else "next"} >/dev/null 2>&1; input tap {round(x*D)} {round(y*D)}; sleep 4'); im,m=shot(f'off{k}')
        if k==0: ok(not 60<=m.get('wide',0)<=250,'Switched off, the bar is gone',m)
        tap(x,y,5)
    box('clear',wait=5); home(4); box('play',wait=7); im,m=shot('again'); say('     ',json.dumps(m)); ok(m['inside']>10,'After off and on the pill still shows new music',m); box('clear',wait=6)
def lock():
    sh('input keyevent KEYCODE_SLEEP; sleep 5; input keyevent KEYCODE_WAKEUP; sleep 8'); im,m=shot('lock'); say('     ',json.dumps(m)); ok(100<=m.get('wide',0)<=112,'The pill is on the lock screen',m); ok(edge(m,35),'With its light edge',m)
    sh(f'wm dismiss-keyguard; input swipe {W//2} {round(H*.93)} {W//2} {round(H*.25)} 300; sleep 4'); home()
def swipes():
    sh('for k in 1 2 3; do cmd notification post -t "Letter $k" tag$k "Words $k" >/dev/null; done; sleep 2'); home(3); swipe(70,3,90,420,300,6); im,m=shot('nc'); d=dump(); say('     ',[v[0][:30] for v in d][:24])
    L=[v for v in d if re.search(r'Letter \d',v[0])]; ok(bool(L),'Notification Center opens and lists them',len(d))
    return d
def there(): return sorted(set(re.findall(r'pkg=(\S+) user=\S+ id=(-?\d+)',sh('dumpsys notification | grep -oE "NotificationRecord\\(0x[0-9a-f]+: pkg=[^ ]+ user=[^ ]+ id=-?[0-9]+"'))))
def mine(): return [v for v in there() if 'example' in v[0]]
def nc(): swipe(70,3,90,420,300,6)
def row(d,pat):
    L=[v for v in d if re.search(pat,v[0]) and v[3][2]-v[3][0]>W*.6]; return L[0] if L else find(d,pat)
def swipeclear():
    if not find(dump(),'Notification Center'):
        box('clear'); box('clear',0,'alarmclock'); box('plain'); box('alarm',0,'alarmclock'); home(3); nc()
    d=dump(); n0=mine(); say('      Android has',n0); h=row(d,r'Hello')
    if not ok(bool(h),'Notification Center opens with them in it',[v[0][:24] for v in d][:20]): return
    y=h[2]; swipe(60,y,330,y,1200,4); shot('nc-right1'); n1=mine(); ok(len(n1)==len(n0)-1,'A finger to the right clears one, only one',(n0,n1))
    d=dump(); g=row(d,r'Hello'); ok(not g,'It is gone from the page',g); say('     ',[v[0][:26] for v in d][:18])
    b=[v for v in d if re.search(r'Song|larm|Pill',v[0]) and v[3][2]-v[3][0]>W*.6]
    if b:
        y=b[0][2]; n=mine(); swipe(300,y,40,y,1200,6); im,m=shot('nc-left'); d=dump(); cc=bool(find(d,r'Flashlight|Torch|Brightness|Wi-Fi|Bluetooth')); ok(cc and mine()==n,'A finger to the left turns to Control Center and clears nothing',[v[0][:24] for v in d][:14])
    home(4)
def alive():
    ok(bool(sh('pidof '+PKG).strip()),'The launcher still runs'); c=sh('logcat -b crash -d').count('Process: '+PKG); ok(c==0,'No crash',c)
if __name__=='__main__':
    say(f'== {" ".join(sys.argv[1:])} at {W}x{H}, {D} px a dp')
    for p in sys.argv[1:]: globals()[p]()
