# cc2.py part…: Control Center, Notification Center and the pill, by their names.
from lib import *
import subprocess
BOX='com.example.pillbox'
def box(cmd,k=0,app='pillbox',wait=2.5): sh(f'cmd activity start-foreground-service -n com.example.{app}/com.example.pillbox.Box --es do {cmd} --es n {k} >/dev/null 2>&1'); time.sleep(wait)
def pull(side,what,most=60):
    for k in range(3):
        x=66 if side=='notes' else 294; put(x,3); move(x,430,450); up(); n=wait(what,most)
        if n: time.sleep(.8); return n
    return None
def controls(): return pull('controls','Brightness')
def notes(): return pull('notes',['Clear all','~No (new )?notifications','Clock style','Do not disturb'])
def g(key,where='global'): return sh(f'settings get {where} {key}')
STATES={'Wi-Fi':lambda: g('wifi_on')!='0','Bluetooth':lambda: g('bluetooth_on')!='0','Mobile data':lambda: g('mobile_data')!='0','Aeroplane mode':lambda: g('airplane_mode_on')!='0','Do not disturb':lambda: g('zen_mode')!='0',
 'Auto rotate':lambda: g('accelerometer_rotation','system')!='0','Dark mode':lambda: 'yes' in sh('cmd uimode night'),'Hotspot':lambda: 'ENABLED' in sh("dumpsys -t 60 tethering | grep -m1 -iE 'wlan|softap|Tether state' "),'Battery saver':lambda: g('low_power')!='0'}
def look_cc():
    b=Sheet('c-open',8); home(); n=controls(); b.add(still(10),'Control Center'); says(n,'a swipe down on the right opens it',top()); [print('  ',x) for x in names() if x.name]; drag(180,640,180,250,450,150); time.sleep(1); b.add(still(6),'further down'); [print('  ',x) for x in names() if x.name and x.can]; b.save()
def tile(name): return next((n for n in names() if n.can and (n.name==name or n.name.startswith(name+',') or n.name.startswith(name+' '))),None)
def switches():
    """Every switch: on and off again, without leaving the Control Center, and its light follows."""
    b=Sheet('c-switches',12); home(); controls()
    for name in (sys.argv[-1].split(',') if ',' in sys.argv[-1] else ('Dark mode','Bluetooth','Wi-Fi','Mobile data','Aeroplane mode')):
        if not find('Brightness'): home(); controls()
        n=tile(name)
        if not n: drag(180,600,180,260,450,150); time.sleep(.8); n=tile(name)
        if not n: says(False,'button '+name,'not there'); continue
        is_=STATES[name]; s0=is_(); lit0=n.on or 's' in n.flags; t=time.time(); R.tap(n.x,n.y); a=until(lambda: is_()!=s0,40,.4); t1=time.time()-t; time.sleep(2); m=tile(name); b.add(still(8),f'{name} {"off" if s0 else "on"}'); here=bool(find('Brightness')); lit=m and (m.on or 's' in m.flags)
        says(a and here,'button '+name,f'{"on" if s0 else "off"} → {"on" if is_() else "off"} in {t1:.0f}s, lit {lit0} → {lit}, still in the Control Center: {here} {"" if here else top()} | {m and m.name}')
        if not here: home(); controls()
        n=tile(name)
        if n: R.tap(n.x,n.y); z=until(lambda: is_()==s0,40,.4); time.sleep(1.5); says(z and find('Brightness'),'  and back',f'{is_()} {top() if not find("Brightness") else ""}')
        b.save()
    home()
TILES='com.example.tiles'
def mine():
    """A phone whose own panel has a switch for each, as ColorOS has: every one on and off again out of the theme's Control Center, which stays open, and its light follows. Stock Android has none for Wi-Fi, mobile data and Bluetooth (a press brings up its page), so a helper app gives them."""
    import threading; b=Sheet('c-mine',12); print(subprocess.run(ADB+['install','-r','-g',S+'/tiles/tiles.apk'],capture_output=True,text=True).stdout[-20:]); old=g('sysui_qs_tiles','secure'); print('tiles before',old); on=[True]
    sh("cmd statusbar set-tiles '"+','.join(f'custom({TILES}/.{x})' for x in ('Wifi','Data','Blue'))+",airplane,dark,flashlight,dnd,rotation,screenrecord,cast,location'"); time.sleep(8); print(g('sysui_qs_tiles','secure'))
    def phone():
        # Mobile data only the phone itself may switch: done here as soon as its switch says that it was pressed.
        last=''
        while on[0]:
            l=sh("logcat -d -s TILES | grep 'Data pressed' | tail -1")
            if l and l!=last: last=l; sh('svc data '+('enable' if 'now on' in l else 'disable'))
            time.sleep(1)
    sh('logcat -c'); threading.Thread(target=phone,daemon=True).start()
    def there(name):
        """The button, on the first page or under More; the picture of the page too."""
        if not find('Brightness') and not tile(name): home(); controls()
        n=until(lambda: tile(name),6)
        if not n: home(); controls(); n=until(lambda: tile(name),15)
        if not n:
            m=until(lambda: find('More connections'),20)
            if m: R.tap(m.x,m.y); n=until(lambda: tile(name),30)
            time.sleep(1.5); n=n and tile(name)
        return n
    lit_=lambda n: bool(n and (n.on or 's' in n.flags))
    try:
        for key,name in (('Wi-Fi','Wi-Fi'),('Mobile data','Mobile data'),('Bluetooth','Bluetooth'),('Aeroplane mode','Aeroplane mode'),('Dark mode','Dark mode')):
            n=there(name)
            if not n: b.add(still(8),name+' not there'); says(False,'button '+key,'not there'); continue
            is_=STATES[key]; s0=is_(); l0=lit_(n); res=[]
            for k in (1,2):
                n=there(name); t=time.time(); R.tap(n.x,n.y); a=until(lambda: is_()==(s0 if k==2 else not s0),60,.5); t1=time.time()-t; until(lambda: '0'==sh("dumpsys window | grep -c 'mCurrentFocus.*NotificationShade'"),20,1); m=until(lambda: (lambda q: q if q and lit_(q)==(l0 if k==2 else not l0) else None)(tile(name)),40,1); b.add(still(10),f'{name} {"back" if k==2 else "pressed"}'); here='PanelActivity' in top(); res.append((a is not False and a is not None,bool(m),here,f'{t1:.0f}s')); print('  ',name,k,res[-1],log('Quick tap',4),flush=True)
            says(all(r[0] and r[1] and r[2] for r in res),'button '+key,f'{"on" if s0 else "off"} → {"off" if s0 else "on"} → back; switched, its light follows, still in the Control Center: {res}'); b.save()
    finally:
        on[0]=False; sh(f"cmd statusbar set-tiles '{old}'; svc wifi enable; svc data enable; cmd uimode night no"); home(); b.save()
def scan():
    """Scan QR with the time a slow phone needs: Google's own scanner page is asked for, or the camera in its place."""
    b=Sheet('c-scan',5); home(); controls(); n=until(lambda: tile('Scan QR'),30); sh('logcat -c'); R.tap(n.x,n.y); t=time.time(); f=lambda: re.findall(r'START u0 \{[^}]*?cmp=(\S+?)[ }]',log('START u0 .*(CAMERA|mlkit|barcode|code.?scan|gms)',6,400))
    a=until(f,150,3) or []; took=time.time()-t; time.sleep(3); b.add(still(10),'after the tap'); w=said(); print('asked for',a,f'{took:.0f}s',w,top(),log('odule.?nstall|mlkit|barcode|ERR_SCAN|scanner',8)); says(a or w,'button Scan QR',f'asked for {a[-1] if a else w} after {took:.0f}s; this phone has no camera'); home(); b.save()
def rights():
    """Without the right to change the phone's settings: the app says what is missing, its button leads there, and the switch works after it."""
    b=Sheet('c-rights',6); sh(f'appops set {P} WRITE_SETTINGS default'); home(); controls(); n=until(lambda: tile("Auto rotate"),30); s0=g('accelerometer_rotation','system'); R.tap(n.x,n.y); m=wait('Open the setting',30); b.add(still(6),'the card'); says(m,'a missing right: the app says so')
    if m:
        R.tap(m.x,m.y); ok=wait('~(?i)allow modifying|modify system settings',40); time.sleep(2); b.add(still(8),'Android\u2019s page'); says(ok and 'ettings' in top(),'  its button opens the right page',top()); w=find('~(?i)allow modifying') or ok; w and R.tap(w.x,w.y); until(lambda: 'allow' in sh(f'appops get {P} WRITE_SETTINGS'),12); print(sh(f'appops get {P} WRITE_SETTINGS')); b.add(still(6),'allowed')
    sh(f'appops set {P} WRITE_SETTINGS allow'); home(); controls(); n=until(lambda: tile("Auto rotate"),30); R.tap(n.x,n.y); z=until(lambda: g('accelerometer_rotation','system')!=s0,25,.4); time.sleep(1.5); b.add(still(6),'Auto rotate'); says(z,'button Auto rotate',g('accelerometer_rotation','system')); n=tile('Auto rotate'); R.tap(n.x,n.y); z=until(lambda: g('accelerometer_rotation','system')==s0,25,.4); says(z,'  and back'); home(); b.save()
def bar(name): return next((n for n in names() if n.cls=='SeekBar' and n.name==name),None)
def sliders():
    """A finger on each of the two upright bars, up and down, three times: the phone's own value follows."""
    b=Sheet('c-sliders',8); home(); controls(); bright=lambda: g('screen_brightness','system'); loud=lambda: (re.findall(r'volume is (\d+)',sh('cmd media_session volume --stream 3 --get')) or ['?'])[0]
    for name,of,words in (('Brightness',bright,'the finger on Brightness changes it'),('Media volume',loud,'and on Media volume')):
        n=until(lambda: bar(name),20); print(n); r=[of()]
        if not n: says(False,words,'no such bar'); continue
        for k in range(3):
            up_=k%2==1; a,z=(n.t/D+40,n.t/D+110) if not up_ else (n.b/D-40,n.b/D-120); drag(n.x,a,n.x,z,600,200); w=r[-1]; until(lambda: of()!=w,8,.5); r.append(of()); b.add(look(),f'{name} {w} → {r[-1]}')
        says(all(x!=y for x,y in zip(r,r[1:])),words,r)
    b.save(); home()
def said():
    """What the app says about it, in its own small dark card or in Android's."""
    return [x.name for x in names() if x.name and re.search(r'could not|has no|No |Point the|not available|mode on|Turn on',x.name)]
def opens(*which):
    """The buttons that open something: another window in front, or a line that says why not."""
    b=Sheet('c-opens',8)
    for name in which or ('Calculator','Camera','Scan QR','Torch','Cast','Bank mode'):
        home(); controls(); n=until(lambda: tile(name),20)
        if not n: drag(180,600,180,260,450,150); time.sleep(.8); n=tile(name)
        if not n: says(False,'button '+name,'not there'); continue
        if name=='Bank mode': b.add(still(6),'Bank mode there'); continue
        sh('logcat -c'); R.tap(n.x,n.y); t=time.time(); w=''; w0=[]
        while time.time()-t<(60 if name=='Cast' else 25):
            w0=said() or w0; w=top()
            if w0 or (w and 'PanelActivity' not in w and 'null' not in w): break
            time.sleep(.7)
        time.sleep(1.5); b.add(still(10),name); l=log('Quick tap|PhoneThemes',6); print(name,'→',w,w0,l); asked=re.findall(r'START u0 \{[^}]*?cmp=(\S+?)[ }]',log('START u0 .*(CAMERA|mlkit|barcode|code.?scan)',4,400)) if name in ('Camera','Scan QR') else []
        says(w0 or asked or (w and 'PanelActivity' not in w and 'null' not in w),'button '+name,f'{w} {w0}'+(f'; asked for {asked[-1]}, and this phone has no camera' if asked else ''))
    home(); b.save()
def camera(): opens('Camera','Scan QR')
def record():
    """Screen record: starts the phone's own recorder at a tap. Stock Android asks first (one app or the whole screen); then the button is lit, and a second tap ends it."""
    b=Sheet('c-record',9); on=lambda: '0' != sh("dumpsys -t 60 activity services com.android.systemui | grep -c 'RecordingService'"); lit_=lambda n: bool(n and (n.on or 's' in n.flags or 'ecording' in n.name)); print('recording before:',on())
    home(); controls(); n=until(lambda: tile('Screen record'),30); R.tap(n.x,n.y); q=until(lambda: find('~^(Start recording|Record screen|Share screen)$'),120,1); b.add(still(10),'tapped'); print(top(),[x.name for x in names() if x.name][:24])
    one=find('~^(A single app|Single app|One app)$')
    if one: R.tap(one.x,one.y); e=until(lambda: find('~^(Entire screen|Full screen)$'),40,1); b.add(still(8),'which'); e and R.tap(e.x,e.y); time.sleep(3); q=find('~^(Start recording|Record screen|Share screen|Start)$') or q; b.add(still(8),'the whole screen')
    if q: R.tap(q.x,q.y)
    ok=until(on,90,1); time.sleep(6); b.add(look(),'it records'); says(ok,'button Screen record',None if ok else top()); home(); controls(); m=until(lambda: (lambda x: x if lit_(x) else None)(tile('Screen record')),60,1); b.add(still(8),'in the Control Center'); m=m or tile('Screen record'); says(ok and lit_(m),'button Screen record is lit',m and m.name)
    if m and ok: R.tap(m.x,m.y); z=until(lambda: not on(),90,1); time.sleep(3); b.add(still(8),'tapped again'); says(z,'button Screen record ends it',top())
    if on(): sh('am stopservice com.android.systemui/.screenrecord.RecordingService >/dev/null 2>&1')
    home(); b.save()
def edit():
    """Touch and hold: the buttons are arranged; one more button, one away."""
    b=Sheet('c-edit',8); first(); go_to('Control Center','Buttons'); b.add(still(6),'Buttons'); n=[x.name for x in names() if x.can]; print(n); scroll_to('Add Timer 5 min'); press('Add Timer 5 min'); time.sleep(1); b.add(still(6),'Timer added'); home(); controls(); ok=tile('Timer 5 min') or (drag(180,600,180,260,450,150),time.sleep(.8),tile('Timer 5 min'))[-1]; b.add(still(6),'in the Control Center'); says(ok,'an added button is there')
    if ok: R.tap(ok.x,ok.y); time.sleep(4); b.add(still(8),'the timer runs'); print(top()); home(); time.sleep(3); b.add(still(6),'pill with the timer')
    first(); go_to('Control Center','Buttons'); scroll_to('Remove Timer 5 min'); press('Remove Timer 5 min'); time.sleep(1); home(); b.save()
def puts(*which):
    """Buttons that an earlier test took out are put on again, as they are in a new app."""
    first(); go_to('Control Center','Buttons'); on=lambda: [x.name[7:] for x in names() if x.name.startswith('Remove ') and x.can]; until(on,20); print('on',on())
    for name in which or ('Camera','Scan QR','Cast','Calculator'):
        if name in on(): continue
        for k in range(16):
            a=find('Add '+name)
            if a and 120<a.y<700: break
            drag(180,600,180,350,500,300); time.sleep(.6)
        a=rested('Add '+name)
        if not a: print('no such button',name); continue
        R.tap(a.x,a.y); time.sleep(1.5)
        for k in range(16):
            if find('Find a control or an app'): break
            drag(180,300,180,620,450,200); time.sleep(.5)
        print(name,'put on',name in on())
    home()
def tiles():
    """The editor of the buttons: "−" takes out the one it stands on, and no other; "+" puts one on."""
    b=Sheet('c-tiles',10); first(); go_to('Control Center','Buttons'); on=lambda: [x.name[7:] for x in names() if x.name.startswith('Remove ') and x.can]
    l=until(on,20); print(l); b.add(still(6),'Buttons')
    for name in ('Timer 5 min','Cast','Calculator'):
        l=on()
        if name not in l: print(name,'is not on'); continue
        n=rested('Remove '+name); print(n); R.tap(n.x,n.y); ok=until(lambda: name not in on(),12); time.sleep(1.2); m=on(); b.add(still(6),'− '+name); says(ok and sorted(m+[name])==sorted(l),'“−” takes out the right button',f'{name}: gone {[x for x in l if x not in m]}')
    for name in ('Auto rotate','Cast','Calculator'):
        if name in on(): continue
        for k in range(14):
            a=find('Add '+name)
            if a and 120<a.y<700: break
            drag(180,600,180,350,500,300); time.sleep(.6)
        a=rested('Add '+name); R.tap(a.x,a.y); time.sleep(1.5)
        for k in range(14):
            if find('Find a control or an app'): break
            drag(180,300,180,620,450,200); time.sleep(.5)
        time.sleep(.6); m=on(); b.add(still(6),'+ '+name); says(name in m,'“+” puts a button on',f'{name} {len(m)}')
    home(); controls(); time.sleep(1); b.add(still(6),'in the Control Center'); home(); b.save()
def nc():
    """The Notification Center: what came, by app; a group opened; one swiped away; all cleared."""
    b=Sheet('n-list',10); box('clear'); time.sleep(1); sh('for k in 1 2 3; do su 2000 cmd notification post -t "Letter $k" tag$k "Words $k" >/dev/null 2>&1; done'); box('plain'); home(); n=notes(); a=until(lambda: find('~Letter') and find('~Hello'),40); b.add(still(10),'Notification Center'); ns=[x for x in names() if x.name]; [print('  ',x) for x in ns if x.t>144]
    says(n and a,'a swipe down on the left opens it, with what came')
    s=find('~^Show all 3 from Shell'); l=[]
    if s: R.tap(s.x,s.y); until(lambda: find('Show less'),20); time.sleep(1); b.add(still(6),'a group opened'); l=sorted(set(re.findall(r'Letter \d',' '.join(x.name for x in names()))))
    says(len(l)==3,'the group shows all of them',l); q=find('Show less')
    if q: R.tap(q.x,q.y); until(lambda: not find('Show less'),15); time.sleep(1)
    h=find('~Hello')
    if h: put(60,h.y); move(330,h.y,900); up(); ok=until(lambda: not find('~Hello'),12); b.add(still(6),'swiped to the right'); says(ok,'a swipe to the right clears one',sh("dumpsys -t 60 notification | grep -c 'pkg=com.example.pillbox'"))
    c=find('Clear all'); c and R.tap(c.x,c.y); ok=until(lambda: sh("dumpsys -t 60 notification | grep -c 'pkg=com.android.shell'")=='0',15); time.sleep(1); b.add(still(8),'Clear all'); says(c and ok,'Clear all clears them',[x.name for x in names() if x.can and x.t>500][:6]); b.save(); home()
def black(im):
    """How much of the band just under the small pill (46 to 92 dp, nearly the whole width) is pure black, in per cent: the large card fills it."""
    p=im.crop((24*3,46*3,336*3,92*3)).resize((156,23)); d=list(p.getdata()); return round(100*sum(max(x)<12 for x in d)/len(d))
def wide(im):
    p=im.convert('L'); x=540
    while x<1077 and p.getpixel((x,14*3))<30: x+=3
    y=540
    while y>3 and p.getpixel((y,14*3))<30: y-=3
    return (x-y)/3
def pill():
    """What runs stands in the small pill; the large one comes only after a tap (the owner, 30 Dec)."""
    b=Sheet('p-pill',12); box('clear'); home(); a=still(6); print('empty: wide',wide(a),'black under it',black(a)); base=black(a)
    for what,k in (('timer',300),('play',0),('call',3),('load',40),('record',5),('way',0),('food',0)):
        sh(f'cmd activity start-foreground-service -n com.example.pillbox/com.example.pillbox.Box --es do {what} --es n {k} >/dev/null 2>&1'); t=time.time(); r=[]
        while time.time()-t<7: im=look(); r.append((black(im)-base,wide(im),im)); time.sleep(.2)
        m=max(r,key=lambda x:(x[0],x[1])); b.add(m[2],what+', largest'); b.add(r[-1][2],what+' in the pill'); says(m[0]<=4 and m[1]<230,f'{what}: the pill stays small by itself',f'{len(r)} looks: at most {m[0]}% black under it, {max(x[1] for x in r):.0f} dp wide')
        def until_black(want,most=18):
            t=time.time()
            while time.time()-t<most:
                im=look(); d=black(im)-base
                if want(d): time.sleep(.5); return im,d,time.time()-t-.5
                time.sleep(.25)
            return im,d,most
        tap(180,24); im,d,took=until_black(lambda d: d>35); im=still(6,.8); b.add(im,what+' tapped'); says(d>35,f'{what}: a tap opens the card',f'{d}% black after {took:.1f}s'); tap(180,660); im,d,took=until_black(lambda d: d<=4); says(d<=4,'  and a tap beside it closes it',f'{d}% black after {took:.1f}s'); box('clear',wait=1.5)
    home(); b.save()
def volume():
    """The phone's own volume keys: the theme's bar of glass comes, the volume follows, and the bar goes again."""
    b=Sheet('c-volume',6); home(); v=lambda: re.findall(r'volume is (\d+)',sh('cmd media_session volume --stream 3 --get')); there=lambda: layers('PhoneThemesVolume')
    ev=re.search(r'add device \d+: (\S+)(?:(?!add device).)*?KEY_VOLUMEUP',sh('getevent -pl'),re.S); ev=ev and ev.group(1); print('keys at',ev)
    def key(k): c=115 if 'UP' in k else 114; sh(f'sendevent {ev} 1 {c} 1; sendevent {ev} 0 0 0; sleep 0.12; sendevent {ev} 1 {c} 0; sendevent {ev} 0 0 0')
    # From the middle: an earlier run had let it run down to nothing.
    sh('cmd media_session volume --stream 3 --set 6'); time.sleep(6); until(lambda: not there() and not layers('VolumeDialogImpl'),30,1)
    v0=v(); key('KEY_VOLUMEUP'); time.sleep(1.2); im=look(); t=there(); v1=v(); b.add(im,f'louder {v0} → {v1}'); key('KEY_VOLUMEDOWN'); time.sleep(.8); b.add(look(),'quieter'); key('KEY_VOLUMEDOWN'); time.sleep(.8); v2=v(); b.add(look(),f'quieter {v2}'); print(v0,v1,v2,t,[x.name for x in names() if 'olume' in x.name])
    says(t and v1!=v0 and v2!=v1,'the volume keys show the theme’s bar',f'{v0} {v1} {v2}'); time.sleep(5); v3=v(); time.sleep(3); v4=v(); own=layers('VolumeDialogImpl'); b.add(look(),f'later {v4}')
    # A key whose end Android never heard is pressed again and again by it; any other key ends that.
    if v4!=v3 or own: sh('input keyevent 4')
    says(v3==v4 and not own and v0 and v4 and int(v4[0])==int(v0[0])-1,'the volume stands still after the last key, one step under where it was',f'{v0} → {v3} {v4}, Android’s own bar: {bool(own)}'); b.save()
PARTS=dict(scan=scan,mine=mine,puts=puts,tiles=tiles,rights=rights,volume=volume,look=look_cc,switches=switches,sliders=sliders,opens=opens,camera=camera,record=record,edit=edit,nc=nc,pill=pill)
def main(parts):
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: parts[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); look().resize((360,791)).save(f'{S}/snap/fail-{p}.png')
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
if __name__=='__main__': main(PARTS)
