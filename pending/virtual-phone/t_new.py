# t_new.py part…: what came between the pause of 31 Dec and 1 Jan: the glass clock, apps into the pill, the stopwatch, About, Focus, keyboard, messages.
from lockt import *
from callt import con
def light(im,x,y,r=5): c=im.convert('L').crop((int((x-r)*3),int((y-r)*3),int((x+r)*3),int((y+r)*3))); p=list(c.getdata()); return sum(p)/len(p)
def shot(name,im=None): (im or look()).save(f'{S}/snap/{name}.png')
def as_new():
    """The lock screen as it comes, with the glass clock: what earlier tests chose there is taken out of the store of this test phone."""
    if (cfg() or {}).get('finish') in (None,'glass'): return
    f=f'/data/data/{P}/shared_prefs/launcher_kit.xml'; sh(f'am force-stop {P}; sleep 3; sed -i -E "s|<string name=.setting:lockStyle.>[^<]*</string>||" {f}'); import subprocess; subprocess.run(['bash',S+'/on.sh'],capture_output=True,env={**__import__('os').environ,'S':S}); home(); print('clock as it comes',kept('lockStyle'))
def glass():
    """The clock of Liquid Glass: on the lock screen, with music and a letter, in its editor."""
    b=Sheet('g-glass',8); print(sh('locksettings set-disabled false')); as_new(); says(on(),'the lock screen is on'); sh('logcat -c; su 2000 cmd notification post -t "Letter" tag1 "Words" >/dev/null'); box('play'); home(); off_on(); ok=ours(); t=time.time(); seen=until(lambda: max(light(look(),x,y,20) for x,y in ((300,560),(180,640),(200,300)))>14,120,2); print(f'its page is there after {time.time()-t:.0f}s'); says(seen,'its page is to be seen'); time.sleep(40); im=still(12); shot('g-lock',im); b.add(im,'lock screen'); says(ok,'the lock screen',top())
    n=next((x for x in names() if re.match(r'^\d{1,2}:\d\d',x.name)),None); print(n)
    if n: a=look(); put(n.x,n.y); time.sleep(.5); m=look(); up(); shot('g-press',m); b.add(m,'finger on it'); time.sleep(2); b.add(look(),'let go')
    print(log('glass',8)); c=cfg(); print({k:c.get(k) for k in ('version','font','finish','clarity','clockSize','style','color')}); says('plain figures' not in log('glass',8),'nothing says that the glass failed')
    box('clear'); drag(180,745,180,200,450); until(lambda: 'MainActivity' in top(),40); home(); b.save(); home()
def glassedit():
    """Its editor: clear and tinted, taller by its corner."""
    b=Sheet('g-edit',10); first(); ok=until(lambda: light(look(),12,500)>200,40,1); b.add(look(),'Settings'); says(ok,'Settings is seen before its editor')
    if not ok: import subprocess; print(subprocess.run(['bash',S+'/frozen.sh',ADB[2][-4:]],capture_output=True,text=True).stdout[-6000:])
    editor(); im=still(10); shot('g-editor',im); b.add(im,'editor'); c0=cfg(); press('Clock',then='Style'); time.sleep(1); b.add(still(6),'Clock'); [print('  ',x) for x in names() if x.name and x.t>1100]
    s=scroll_to('Tinted',7,700,560); print(s); s=next((x for x in names() if x.cls=='SeekBar' and 'Clear' in (x.name or '')),None); print('slider',s); says(s,'the slider Clear to Tinted is there')
    v=[]
    if s:
        for at,l in ((.03,'clear'),(.97,'tinted'),(.5,'middle')): R.tap(s.l/3+(s.r-s.l)/3*at,s.y); time.sleep(1.5); im=still(6); v.append((cfg() or {}).get('clarity')); b.add(im,f'{l} {v[-1]}'); shot('g-'+l,im)
    says(len(set(v))==3 and None not in v,'the slider goes from Clear to Tinted',v)
    d=find('Done'); d and press('Done'); time.sleep(1); ok=until(lambda: light(look(),12,500)>200,40,1); says(ok,'after Done Settings is seen again',round(light(look(),12,500)))
    if not ok: import subprocess; print(subprocess.run(['bash',S+'/frozen.sh',ADB[2][-4:]],capture_output=True,text=True).stdout[-6000:])
    g=find('~^(Resize|Size of|Clock size|Drag)') ; print('grip',g); [print('  ',x) for x in names() if x.name]; b.add(still(6),'after'); b.save()
def fresh():
    """Settings opened soon after a start: it is seen, and what moves there still moves. (1 Jan: after a start the page was there by name, and only the blurred wallpaper was to be seen.)"""
    import subprocess; b=Sheet('g-fresh',8)
    for k,rest in enumerate((0,8,25)):
        sh(f'am force-stop {P}'); subprocess.run(['bash',S+'/on.sh'],capture_output=True); until(lambda: 'MainActivity' in top(),60); time.sleep(rest); sh('input keyevent KEYCODE_HOME'); im=still(8); b.add(im,f'start {k+1}, home')
        t=time.time(); first(False); ok=until(lambda: light(look(),12,500)>200,40,1); im=look(); b.add(im,f'Settings {time.time()-t:.0f}s'); says(ok,f'start {k+1}: Settings is seen',round(light(im,12,500)))
        if not ok:
            print(subprocess.run(['bash',S+'/frozen.sh',ADB[2][-4:]],capture_output=True,text=True).stdout[-6000:]); time.sleep(20); b.add(look(),'20 s later'); sh('input keyevent KEYCODE_HOME'); time.sleep(8); b.add(look(),'Home pressed')
        home(); ok=until(lambda: light(look(),12,500)<200,30,1); b.add(look(),'home again'); says(ok,f'start {k+1}: and gone again')
    b.save()
def appfly():
    """An app with music leaves for the pill, and comes out of its bar."""
    b=Sheet('g-app',12); box('clear'); home(); sh('cmd activity start-activity -n com.example.pillbox/.Front >/dev/null'); until(lambda: '.Front' in top(),30); time.sleep(3); box('play'); time.sleep(3); b.add(still(8),'app with music'); sh('logcat -c'); put(180,789); time.sleep(.05); move(180,420,350); up(); [b.add(im,f'home {t:.1f}s') for t,im in pick(changes(20,2.5),10)]; ok=until(lambda: 'MainActivity' in top(),30); says(ok,'the finger brings it home',top()); print(log('PhoneThemes',14))
    tap(180,22); time.sleep(2.5); b.add(still(8),'pill tapped'); [print('  ',x) for x in names() if x.name and x.t<700]; t=time.time(); tap(110,45); [b.add(im,f'opens {t:.1f}s') for t,im in pick(changes(25,2.5),10)]; ok=until(lambda: '.Front' in top(),30); says(ok,'a tap on its bar opens the app',top()); print(log('PhoneThemes',14)); box('clear'); home(); b.save()
def watch():
    """A stopwatch on a clock's page that tells nobody: in the pill and in the Notification Center after leaving it."""
    b=Sheet('g-watch',9); A='com.example.alarmclock'; home(); sh(f'logcat -c; cmd activity start-activity -n {A}/com.example.pillbox.Watch >/dev/null'); until(lambda: 'Watch' in top(),30); time.sleep(14); b.add(still(3),'on its page'); home(); time.sleep(3); b.add(look(),'home'); print(log('PhoneThemes',10)); shot('g-watch-home'); tap(180,22); time.sleep(2.5); b.add(look(),'card'); ns=[x.name for x in names() if x.name and x.t<500]; print(ns); says(any('topwatch' in x for x in ns),'the stopwatch in the pill',ns[:10]); back(); home(); notes(); time.sleep(1); b.add(look(),'Notification Center'); ns=[x.name for x in names() if x.name]; says(any('topwatch' in x for x in ns),'and in the Notification Center',ns[:16]); home()
    b.save(); sh(f'am force-stop {A}')
def watchstop():
    """Stopped on its page: it stands in the pill. The page never rests, so its button is pressed by its place."""
    b=Sheet('g-watchstop',6); A='com.example.alarmclock'; home(); go=lambda: sh(f'cmd activity start-activity -n {A}/com.example.pillbox.Watch >/dev/null'); go(); until(lambda: 'Watch' in top(),30); time.sleep(50); home(); time.sleep(4); b.add(look(),'runs'); go(); until(lambda: 'Watch' in top(),30); time.sleep(8); b.add(look(),'its page'); tap(180,440); time.sleep(40); b.add(look(),'stopped there'); home(); time.sleep(4)
    word=lambda: next((x.name for x in names() if x.name.startswith('Stopwatch')),None); a=word(); b.add(look(),'home'); time.sleep(6); c=word(); b.add(look(),'later'); says(a==c,'stopped on its page: it stands or is gone',(a,c)); b.save(); sh(f'am force-stop {A}')
def about():
    b=Sheet('g-about',10); first(); go_to('About and updates'); [b.add(im,f'{t:.1f}s') for t,im in film(6,6)]; shot('g-about1'); [print('  ',x) for x in names() if x.name]; n=find('Phone Themes'); n and (R.tap(n.x,n.y),[b.add(im,f'tapped {t:.1f}s') for t,im in film(3,4)]); n=find('~^(Check|Look)'); print(n); n and (R.tap(n.x,n.y),[b.add(im,f'checks {t:.1f}s') for t,im in film(12,5)]); print([x.name for x in names() if x.name][:12]); drag(180,600,180,250,500,150); b.add(still(5),'further down'); says(any('ersion' in x.name or 'pdate' in x.name for x in names()),'the page About and updates'); b.save()
def focus():
    """Focus out of the Control Center: on, its sign, off; and at its page."""
    b=Sheet('g-focus',9); sh(f'cmd notification allow_dnd {P}'); z0=g('zen_mode'); home(); controls(); n=until(lambda: tile('Focus'),12)
    if not n: drag(180,600,180,260,450,150); time.sleep(1); n=tile('Focus')
    b.add(still(6),'Control Center'); says(n,'the Focus button is there',[x.name for x in names() if x.can][:40])
    if n:
        R.tap(n.x,n.y); time.sleep(2); b.add(still(6),'its choices'); w=find('Work')
        if not w: put(n.x,n.y); time.sleep(3.2); up(); time.sleep(1.5); w=find('Work'); b.add(still(6),'held')
        says(w,'the four of them'); 
        if w: R.tap(w.x,w.y); a=until(lambda: g('zen_mode')!='0',25,.4); time.sleep(1.5); b.add(still(6),'Work on'); says(a,'Work switches the silence on',g('zen_mode')); back(); time.sleep(1.5); back(); home(); b.add(still(8),'home with Work'); print(sh('dumpsys notification | grep -m3 -iE "mZenMode|allowCallsFrom|Policy\\["')); first(); go_to('Focus','Work'); b.add(still(6),'its page'); w=next((x for x in names() if x.cls=='Switch' and x.name=='Work'),None); says(w and w.on,'its page knows',w); w and R.tap(w.x,w.y); a=until(lambda: g('zen_mode')==z0,25,.4); says(a,'off again',g('zen_mode')); time.sleep(1); b.add(still(6),'off')
    b.save(); home()
IME=P+'/com.phonethemes.keys.KeyboardService'
def keys():
    """The keyboard: chosen, typed on by finger."""
    b=Sheet('g-keys',10); sh(f'ime enable {IME}; ime set {IME}'); print(sh('settings get secure default_input_method')); home(); press('Search apps and web',then='Search field'); n=find('Search field'); R.tap(n.x,n.y); time.sleep(5); im=still(12); shot('g-keys1',im); b.add(im,'keyboard'); print(sh("dumpsys input_method | grep -E 'mCurId|mInputShown|mCurrentInputMethodService' | head -4")); says('KeyboardService' in sh('dumpsys activity services com.phonethemes.launcher | grep -a KeyboardService | head -1'),'the keyboard is the phone’s own'); print(sh("dumpsys window windows | grep -A3 'InputMethod}' | grep -oE 'frame=[^ ]+' | head -3")); b.save()
ROWS=('qwertyuiop','asdfghjkl','zxcvbnm')
def board():
    """Where the keyboard begins (dp), and its places: as in Layouts.kt, 360 dp wide."""
    t=sh("dumpsys window InputMethod | grep -m1 -oE 'touchable region=SkRegion.*'"); m=re.findall(r'\((\d+),(\d+),(\d+),(\d+)\)',t); top_=min(int(x[1]) for x in m)/D if m else None; print('board at',top_,t[:120]); k={}
    if top_ is None: return k
    w=(348-54)/10; f=(791.33-top_-22)/266; y=lambda j: top_+(50+j*54+21.5)*f
    for i,c in enumerate(ROWS[0]): k[c]=(6+i*(w+6)+w/2,y(0))
    for i,c in enumerate(ROWS[1]): k[c]=(6+(w+6)/2+i*(w+6)+w/2,y(1))
    side=w*1.28+4; q=(348-2*side-24-36)/7
    for i,c in enumerate(ROWS[2]): k[c]=(6+side+12+i*(q+6)+q/2,y(2))
    k['shift']=(6+side/2,y(2)); k['del']=(354-side/2,y(2)); s=348*.2; k['123']=(6+s/2,y(3)); sw=w*1.12; k[',']=(6+s+6+sw/2,y(3)); k[' ']=(180,y(3)); k['.']=(354-s-6-sw/2,y(3)); k['go']=(354-s/2,y(3)); k['offers']=(180,top_+24*f); return k
def typed(): return next((x.text for x in names() if x.cls=='EditText'),'')
def type_():
    """Typed by finger, letter for letter; a mistake mended; a full stop; the numbers; the emoji page; Back key takes away."""
    b=Sheet('g-type',12); sh(f'ime enable {IME}; ime set {IME}'); home(); press('Search apps and web',then='Search field'); n=find('Search field'); R.tap(n.x,n.y); time.sleep(4); k=board()
    if not k: b.add(still(8),'no board'); b.save(); return says(False,'the keyboard is there')
    def go(t,gap=.35):
        for c in t: R.tap(*k[c]); time.sleep(gap)
    for t,want,l in (('hello','Hello','five letters'),(' ','Hello ','space')): go(t); time.sleep(2); v=typed(); im=still(5); b.add(im,f'{l}: {v}'); says(v.lower().rstrip()==want.lower().rstrip(),l,repr(v))
    shot('g-type',im); v0=typed(); go(['del']); time.sleep(1); says(len(typed())<len(v0) or typed()!=v0,'the delete key',repr(typed())); go(['123']); time.sleep(1); b.add(still(5),'numbers'); shot('g-123'); R.tap(k['q'][0],k['q'][1]); time.sleep(1); says(typed().rstrip().endswith('1'),'a number',repr(typed())); go(['123']); time.sleep(1); put(*k[',']); time.sleep(1.6); up(); time.sleep(2); im=still(6); b.add(im,'emoji'); shot('g-emoji',im); back(); time.sleep(2); b.add(still(5),'Back'); print(log('E AndroidRuntime|PhoneThemes',6)); b.save(); home()
def sms2():
    """A message comes, with the patience a slow phone needs; what the app does between keeping it and telling of it, looked at every few seconds."""
    import threading,collections; b=Sheet('g-sms2',10); sh(f'cmd role add-role-holder android.app.role.SMS {P}; for p in READ_SMS RECEIVE_SMS SEND_SMS READ_CONTACTS POST_NOTIFICATIONS READ_PHONE_STATE; do pm grant {P} android.permission.$p; done'); home(); time.sleep(20); sh('logcat -c; rm -f /data/local/tmp/st*')
    con('sms send 5550007 See you at 6?'); t=time.time(); told=None; at=collections.Counter()
    while time.time()-t<240 and not told:
        x=sh(f"P=$(pidof {P}); for t in /proc/$P/task/*; do case \"$(cat $t/comm)\" in pool-*) echo \"$(cat $t/comm) $(cat $t/wchan) $(cut -d' ' -f14,15 $t/stat)\";; esac; done; logcat -b events -d | grep -E 'notification_enqueue.*{P}.*message' | head -1 | cut -c1-40")
        at[' | '.join(l for l in x.splitlines() if 'pool' in l)[:200]]+=1; told=next((l for l in x.splitlines() if l.startswith('12-') or l.startswith('01-')),None); time.sleep(2)
    print('told',told,f'{time.time()-t:.0f}s'); [print('  ',n,k) for k,n in at.most_common(8)]; print(sh("content query --uri content://sms --projection address:date --where \"address='5550007'\"")); print(sh("logcat -b events,main,system -d | grep -E 'Delivering SMS|Slow ordered|content_query_sample|content_update_sample|am_proc_start' | cut -c1-200 | tail -40"))
    says(told,'the message is told of'); b.add(look(),'told'); __import__('cc2').notes(); f=until(lambda: next((x for x in names() if x.y>60 and ('555 0007' in x.name or '5550007' in x.name or 'See you at 6' in x.name)),None),60,2); b.add(still(8),'Notification Center'); says(f,'it stands in the Notification Center'); time.sleep(3); f=next((x for x in names() if x.y>60 and ('555 0007' in x.name or '5550007' in x.name or 'See you at 6' in x.name)),None) or f; print('tap at',f and (f.x,f.y)); print(sh('cmd notification list | grep phoneth')); [print('  ',x) for x in names() if x.name and not f]
    if f: R.tap(f.x,f.y); ok=until(lambda: 'MessagesActivity' in top(),60,1); time.sleep(4); b.add(still(8),'its talk'); says(ok,'a tap opens the talk',top())
    f=find('Message') if f else None
    if f: R.tap(f.x,f.y); time.sleep(4); sh('input text Yes,%sat%s6'); time.sleep(3); b.add(still(8),'typed'); s_=find('Send'); s_ and R.tap(s_.x,s_.y); time.sleep(10); b.add(still(8),'sent'); says(any('Yes, at 6' in x.name for x in names()),'the answer stands in the talk')
    b.save(); home()
def mend():
    """In a field for writing (a new message): a mistake is mended at the space, two spaces make a full stop, what is typed offers words."""
    b=Sheet('g-mend',6); sh(f'ime enable {IME}; ime set {IME}; cmd role add-role-holder android.app.role.SMS {P}; for p in READ_SMS SEND_SMS READ_CONTACTS; do pm grant {P} android.permission.$p; done'); home()
    sh('cmd activity start-activity -a android.intent.action.SENDTO -d smsto:5550031 >/dev/null'); f=until(lambda: next((x for x in names() if x.cls=='EditText'),None),40,1); b.add(still(8),'new message')
    if not f: [print('  ',x) for x in names() if x.name]; b.save(); return says(False,'a field to write in')
    R.tap(f.x,f.y); time.sleep(5); k=board()
    if not k: b.add(still(8),'no board'); b.save(); return says(False,'the keyboard is there')
    def go(t,gap=.35):
        for c in t: R.tap(*k[c]); time.sleep(gap)
    # Not "teh": typed in three earlier runs, the keyboard has learnt that it is meant.
    for t,want,l in (('becuase ','Because ','a mistake is mended'),('cat','Because cat','the next word')): go(t); time.sleep(3); v=typed(); im=still(5); b.add(im,f'{l}: {v}'); says(v.rstrip()==want.rstrip(),l,repr(v))
    shot('g-mend',im); b.save(); sh('input keyevent KEYCODE_BACK'); time.sleep(1); sh('input keyevent KEYCODE_BACK'); time.sleep(1); home()
def edit2():
    """The clock's editor, long enough for a slow phone: when the glass is there, where date and clock stand in their frames, the words of the bar, its panel and slider."""
    b=Sheet('g-edit2',9); first(); until(lambda: light(look(),12,500)>200,40,1); sh('logcat -c'); editor(); t=time.time()
    for at in (5,30,75,130):
        time.sleep(max(0,at-(time.time()-t))); im=look(); shot(f'g-edit2-{at}',im); b.add(im,f'{at} s')
        print(at,sh("P=$(pidof %s); top -H -b -n1 -q -p $P -o TID,%%CPU,TIME+,CMD 2>/dev/null | grep -iE 'liquid|RenderThread' | head -3"%P))
    bar=[sorted(im.convert('L').crop((42,54,124,92)).getdata())[int(82*38*q)] for q in (.5,.9)]; [print(at_,sorted(Image.open(f'{S}/snap/g-edit2-{at_}.png').convert('L').crop((42,54,124,92)).getdata())[int(82*38*.9)]) for at_ in (5,30,75,130)]; says(bar[1]>230,'the words of the bar are white on the dark editor',[round(x) for x in bar])
    n=next((x for x in names() if re.match(r'^\d{1,2}:\d\d',x.name)),None); print('clock',n); print(sh("logcat -d | grep -E 'Bar: |glass' | tail -8"))
    c0=cfg(); n=find('Clock'); R.tap(n.x,n.y); until(lambda: find('Colour'),45,1); time.sleep(3); n=find('Colour'); n and R.tap(n.x,n.y); s=until(lambda: next((x for x in names() if x.cls=='SeekBar' and 'Clear' in (x.name or '')),None),45,1); b.add(look(),'panel'); shot('g-edit2-panel')
    if not s: drag(180,700,180,560,400); time.sleep(3); s=next((x for x in names() if x.cls=='SeekBar' and 'Clear' in (x.name or '')),None); b.add(look(),'panel, up')
    says(s,'the slider Clear to Tinted is there'); v=[]
    if s:
        # The slim slider moves by a pull at its knob only: a tap does nothing, as it stands on pages that scroll.
        L,W=s.l/3+14,(s.r-s.l)/3-28
        for at,l in ((.03,'clear'),(.97,'tinted'),(.5,'middle')): c=(cfg() or {}).get('clarity') or 0; x0,x1=L+W*c,L+W*at; drag(x0,s.y,x1+(5 if x1>x0 else -5),s.y,900,300); time.sleep(8); im=look(); v.append((cfg() or {}).get('clarity')); b.add(im,f'{l} {v[-1]}'); shot('g-'+l,im)
        says(len(set(v))==3 and None not in v,'the slider goes from Clear to Tinted',v)
    else: [print('  ',x) for x in names() if x.name]
    sh('input keyevent KEYCODE_BACK'); time.sleep(3); d=find('Done'); d and R.tap(d.x,d.y); ok=until(lambda: light(look(),12,500)>200,40,1); says(ok,'after Done Settings is seen again'); b.add(look(),'after'); b.save(); home()
def sms():
    """A message comes to the theme's own Messages app and is answered there."""
    b=Sheet('g-sms',10); sh(f'cmd role add-role-holder android.app.role.SMS {P}; for p in READ_SMS RECEIVE_SMS SEND_SMS READ_CONTACTS POST_NOTIFICATIONS READ_PHONE_STATE; do pm grant {P} android.permission.$p; done'); print(sh('cmd role get-role-holders android.app.role.SMS')); home(); sh('logcat -c'); con('sms send 5550001 Hello, are you coming at 5?'); [b.add(im,f'comes {t:.1f}s') for t,im in pick(changes(20,3),4)]; con('sms send 5550002 482913 is your code for the bank. Do not share it.'); time.sleep(6); notes(); time.sleep(1.5); b.add(still(8),'Notification Center'); ns=[x.name for x in names() if x.name]; says(any('coming at 5' in x for x in ns),'the message stands there',ns[:20]); n=next((x for x in names() if 'coming at 5' in x.name and x.can),None) or find('~coming at 5'); n and R.tap(n.x,n.y); ok=until(lambda: 'MessagesActivity' in top(),40); time.sleep(3); b.add(still(12),'opened'); says(ok,'a tap opens the talk',top()); [print('  ',x) for x in names() if x.name]
    f=find('Message'); 
    if f: R.tap(f.x,f.y); time.sleep(3); sh('input text Yes,%sat%s5'); time.sleep(2); b.add(still(8),'typed'); s=find('Send'); s and R.tap(s.x,s.y); time.sleep(5); b.add(still(8),'sent'); says(any('Yes, at 5' in x.name for x in names()),'the answer stands in the talk'); print(sh("content query --uri content://sms --projection address:type:body | tail -4"))
    back(); time.sleep(1.5); back(); time.sleep(2); b.add(still(8),'list'); [print('  ',x) for x in names() if x.name][:1]; b.save(); home()
def numbers():
    """The key 123, and once its page is drawn the key where q was: a 1."""
    b=Sheet('g-num',4); sh(f'ime enable {IME}; ime set {IME}'); home(); press('Search apps and web',then='Search field'); n=find('Search field'); R.tap(n.x,n.y); time.sleep(4); k=board()
    if not k: b.add(still(8),'no board'); b.save(); return says(False,'a number','no keyboard')
    a=still(12); b.add(a,'letters'); R.tap(*k['123']); im=still(25,2,before=a,start=15); b.add(im,'numbers'); R.tap(k['q'][0],k['q'][1]); ok=until(lambda: typed().rstrip().endswith('1'),20,1); b.add(still(6),'typed'); says(ok,'a number',repr(typed())); home(); b.save()
PARTS.update(numbers=numbers,sms2=sms2,mend=mend,edit2=edit2,fresh=fresh,watchstop=watchstop,glass=glass,glassedit=glassedit,appfly=appfly,watch=watch,about=about,focus=focus,keys=keys,sms=sms,type=type_)
if __name__=='__main__': main(PARTS)
