# lockt.py part…: the theme's lock screen: its editor, several of them, notifications, buttons, PIN, music, emergency card, alarm.
from cc2 import *
def cfg():
    """The lock screen in use, as it is stored."""
    s=kept('lockScreens'); 
    if isinstance(s,dict): l=s.get('screens') or s.get('list') or []; return l[s.get('at',0)] if l else {}
    return kept('lockStyle') or {}
def sheet(name): return next((n for n in names() if n.name==name or n.name.startswith(name+' ')),None)
def editor():
    first(); go_to('Lock screen'); press('Customize',then='Done'); time.sleep(1)
def edit():
    BEHIND=('Add widgets','Remove left button','Remove right button','Torch','Camera','Edit date','Font and colour','Clock height','Style','Colour','Size','Date','Done','Close Clock','Close Wallpaper','Choose photo','Your photo','Depth','Slow movement','Darker')
    b=Sheet('k-edit',40); fresh(); editor(); b.add(still(8),'editor'); [print('  ',x) for x in names() if x.name]; bad=[]
    def pick(name,key=None,want=None,label=None):
        """One choice of a panel: pressed, and stored."""
        c0=cfg(); n=find(name)
        if not n: bad.append(name+' not there'); return
        R.tap(n.x,n.y); ok=until(lambda: cfg()!=c0,25,.5) if key is None else until(lambda: str(cfg().get(key))==str(want),25,.5); b.add(look(),label or name); ok or bad.append(f'{name}: {key} is {cfg().get(key) if key else "as it was"}')
    press('Clock',then='Style'); time.sleep(.6); b.add(still(6),'Clock'); st=[n for n in names() if n.can and n.name and n.cls!='SeekBar' and n.t>1300 and n.name not in BEHIND]; print([n.name for n in st])
    for n in [n.name for n in st][:12]: pick(n,label='style '+n)
    press('Colour'); time.sleep(.8); b.add(still(6),'Colour'); cs=[n.name for n in names() if n.can and n.name and n.cls!='SeekBar' and n.t>1300 and n.name not in BEHIND]; print(cs)
    for n in cs[:9]: pick(n,label='colour '+n)
    press('Size'); time.sleep(.8); b.add(still(6),'Size'); print([n.name for n in names() if n.name and n.t>1300])
    for n in ('Middle','Lower','Top'): find(n) and pick(n,'position',n.lower())
    press('Date'); time.sleep(.8); b.add(still(6),'Date'); print([n.name for n in names() if n.name and n.t>1300])
    for n in ('Next event','Nothing','Weather'): find(n) and pick(n)
    for n in ('24-hour clock','Zero before the hour'): find(n) and (pick(n),pick(n))
    press('Done'); time.sleep(1); says(not bad,'the clock: every style, colour, place and date',bad)
    bad.clear(); press('Wallpaper',then='Close Wallpaper'); time.sleep(.8); b.add(still(6),'Wallpaper'); w=[n.name for n in names() if n.can and n.name and n.cls!='SeekBar' and n.t>1300 and n.name not in BEHIND]; print(w)
    for n in w[:6]: pick(n,label='wallpaper '+n)
    for n in ('Depth','Slow movement'): find(n) and (pick(n),pick(n))
    press('Done'); time.sleep(1); says(not bad,'its wallpaper',bad); bad.clear()
    press('Widgets',then='~^Widgets +\\d of'); time.sleep(.8); b.add(still(6),'Widgets'); print([n.name for n in names() if n.name and n.t>1300])
    for n in [n.name for n in names() if n.name.startswith('Remove ') and n.t>1300]: pick(n)
    for n in ('Add Battery','Add Steps','Add Storage'): 
        find(n) or (drag(180,640,180,540,400,150),time.sleep(.6)); find(n) and pick(n)
    pick('At the foot','widgetsAt','bottom'); pick('Under the clock','widgetsAt','top'); press('Done'); time.sleep(1); says(not bad,'its widgets',bad); bad.clear()
    press('Buttons',then='Close Buttons'); time.sleep(.8); b.add(still(6),'Buttons'); print([n.name for n in names() if n.name and n.t>1300]); find('Timer') and pick('Timer','left','timer'); press('Right'); time.sleep(.6); find('Calculator') and pick('Calculator','right','calculator'); press('Done'); time.sleep(.8); says(not bad,'its two buttons',bad+[cfg().get('left'),cfg().get('right')])
    b.add(still(8),'changed'); c1=cfg(); press('Cancel'); time.sleep(2.5); b.add(still(8),'Cancel'); says(cfg()!=c1,'Cancel puts all of it back',f"{cfg().get('style')} {cfg().get('left')}"); b.save()
def more():
    """A second lock screen, chosen, and taken away again."""
    b=Sheet('k-more',6); fresh(); first(); go_to('Lock screen'); n0=len([n for n in names() if re.match(r'Lock screen \d',n.name)]); n=find('New lock screen'); b.add(still(6),f'{n0} there')
    if not n: drag(300,250,60,250,400,100); time.sleep(1); n=find('New lock screen')
    says(n,'a new one is offered'); 
    if n: R.tap(n.x,n.y); time.sleep(3); b.add(still(8),'new'); d=find('Done'); d and press('Done'); time.sleep(2); l=(kept('lockScreens') or {}); says(len(l.get('screens',[]))==2,'two lock screens',len(l.get('screens',[]))); b.add(still(6),'two of them'); scroll_to('Delete this lock screen'); press('Delete this lock screen',then='Cancel'); time.sleep(.6); b.add(still(5),'asks'); press('Delete'); time.sleep(2); l=(kept('lockScreens') or {}); says(len(l.get('screens',[]))==1,'deleted again',len(l.get('screens',[])))
    b.save()
def on(want=True):
    """The switch, as it is stored: on a busy phone the screen says it late, and a second tap would take the first one back."""
    is_=lambda: (kept('lockScreenOn')=='on')==want
    if is_(): return True
    first(); go_to('Lock screen')
    for go in range(3):
        n=next((x for x in names() if x.cls=='Switch' and x.name=='Lock screen'),None)
        if n: R.tap(n.x,n.y)
        if until(is_,60,1): return True
    return is_()
def off_on(wait_=5): sh('input keyevent KEYCODE_SLEEP'); time.sleep(wait_); sh('input keyevent KEYCODE_WAKEUP')
def ours(most=60): return until(lambda: 'LockScreenActivity' in top(),most,.4)
def shown(most=90):
    """It is there, and drawn: this phone is some thirty times slower than a real one."""
    ok=ours(); return bool(ok and wait(['~Swipe up','~^Locked'],most) and (time.sleep(3) or True))
def fresh():
    """No PIN, nothing locked, and no recorder left from another test."""
    sh('for p in com.probe.screenrecorder com.example.bar com.oplus.screenrecorder; do am force-stop $p; done'); print(sh('locksettings clear --old 1234 2>&1')[:80]); sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard'); time.sleep(3); home()
def cancel():
    """The editor's Cancel puts back what was changed in it."""
    b=Sheet('k-cancel',5); fresh(); editor(); b.add(still(8),'before'); c0=cfg()
    press('Clock',then='Style'); time.sleep(.6)
    for n in ('Two lines','Soft'):
        c=cfg(); x=find(n); R.tap(x.x,x.y); until(lambda: cfg()!=c,25,.5)
    press('Done'); time.sleep(1); press('Buttons',then='Close Buttons'); time.sleep(.8)
    for n in ('Calculator','Camera'):
        x=find(n); x and R.tap(x.x,x.y); time.sleep(3)
    press('Done'); time.sleep(1); b.add(still(6),'changed'); c1=cfg(); d=min((x for x in names() if x.name=='Cancel' and x.can),key=lambda x:x.t); print('   ',d); R.tap(d.x,d.y); ok=until(lambda: cfg()==c0,30,.5); time.sleep(1.5); b.add(still(6),'Cancel'); says(c1!=c0 and ok,'Cancel puts all of it back',{k:(c0.get(k),c1.get(k),cfg().get(k)) for k in c0 if c0.get(k)!=c1.get(k)}); b.save()
def main_():
    """The lock screen itself, without a PIN."""
    b=Sheet('k-lock',12); fresh(); print(sh('locksettings set-disabled false')); says(on(),'the lock screen is switched on'); b.add(still(6),'switched on'); sh('cmd notification cancel_all 2>/dev/null; for k in 1 2 3; do su 2000 cmd notification post -t "Letter $k" tag$k "Words $k" >/dev/null; done'); box('plain'); home(); off_on(); ok=shown(); b.add(still(12),'lock screen'); says(ok,'waking shows the theme’s lock screen',top()); wait('~Letter|Shell|notification',30); ns=[x for x in names() if x.name]; [print('  ',x) for x in ns]
    n=next((x for x in ns if re.search('Letter|Shell|notification',x.name)),None); says(n,'what came stands on it',n and n.name)
    if n: R.tap(n.x,n.y); time.sleep(2); b.add(still(8),'a tap on it'); print([x.name for x in names() if x.name][:14])
    t=find('~^(Torch|Flashlight)'); print(t); 
    if t: put(t.x,t.y); time.sleep(1.4); up(); time.sleep(1.5); b.add(still(6),'the left button held')
    if not ours(2): off_on(); shown()
    drag(180,745,180,200,450); ok=until(lambda: 'MainActivity' in top(),40); time.sleep(1.5); b.add(still(10),'swiped up'); says(ok,'a swipe up opens the phone',top()); b.save()
def withpin():
    """With a PIN: the swipe up asks for it; a wrong one stays; the right one goes in to where one was."""
    b=Sheet('k-pin',10); pin(); home(); sh('cmd activity start-activity -n com.example.pillbox/.Front >/dev/null'); until(lambda: '.Front' in top(),20); time.sleep(2); off_on(); ok=shown(); b.add(still(12),'over an app'); says(ok,'the theme’s lock screen over an app',top()); print([x.name for x in names() if x.name][:20])
    drag(180,745,180,200,450); time.sleep(5); b.add(still(10),'swiped up'); print(top(),[x.name for x in names() if x.name][:16]); sh('input text 9999; input keyevent 66'); time.sleep(4); b.add(still(8),'a wrong PIN'); says('.Front' not in top(),'a wrong PIN does not open it',top()); sh('input text 1234; input keyevent 66'); ok=until(lambda: '.Front' in top(),40); time.sleep(1.5); b.add(still(8),'the right one'); says(ok,'the right PIN goes back to the app',top()); b.save(); home()
def music():
    b=Sheet('k-music',8); fresh(); box('play'); home(); off_on(); shown(); wait('~Song',30); b.add(still(10),'music on the lock screen'); ns=[x.name for x in names() if x.name]; says(any('Song' in x for x in ns),'what plays stands on it',ns[:24]); sh('logcat -c'); n=find('~^[Pp]ause'); n and R.tap(n.x,n.y); says(n and until(lambda: 'pause' in sh('logcat -d -s PillBox:I'),30,1),'Pause works there'); n=find('~^[Nn]ext$'); n and R.tap(n.x,n.y); says(n and until(lambda: 'next' in sh('logcat -d -s PillBox:I'),30,1),'Next works there'); b.add(still(8),'after'); box('clear'); b.save()
def card():
    """The emergency card: filled in, on the lock screen, away again."""
    b=Sheet('k-card',8); fresh(); first(); go_to('Lock screen','Emergency card'); w=lambda: next((x for x in names() if x.cls=='Switch' and x.name=='Emergency card'),None); s=w(); s and not s.on and (R.tap(s.x,s.y),time.sleep(1.5)); b.add(still(6),'switched on'); [print('  ',x) for x in names() if x.name]
    e=[x for x in names() if 'e' in x.flags]
    for i,x in enumerate(e[:3]):
        x=[y for y in names() if 'e' in y.flags][i]; R.tap(x.x,x.y); time.sleep(1.2); sh('input text '+('Ravi','O%sPositive','9000000001')[i]); time.sleep(.8); back(); time.sleep(.8)
    b.add(still(6),'filled in'); home(); off_on(); shown(); b.add(still(10),'lock screen'); ns=[x.name for x in names() if x.name]; n=find('~[Ee]mergency|SOS|Medical'); says(n,'the lock screen has it',ns[:24]); n and (R.tap(n.x,n.y),time.sleep(2.5),b.add(still(8),'opened'),print([x.name for x in names() if x.name][:16]),back(),time.sleep(1)); b.save()
def cover():
    """With a PIN, off and on again at once: only the theme's own lock screen (or its cover) is ever seen."""
    b=Sheet('k-cover',12); pin(); home(); sh('logcat -c')
    for d in (0.2,0.9,2.5,7):
        sh('input keyevent KEYCODE_SLEEP'); time.sleep(d); sh('input keyevent KEYCODE_WAKEUP'); r=changes(16,4); [b.add(im,f'off {d}s: {t:.1f}s') for t,im in pick(r,9)]; ok=ours(20); says(ok,f'off for {d} s: the theme’s lock screen',top()); sh('input keyevent KEYCODE_WAKEUP'); drag(180,745,180,200,450); time.sleep(4); sh('input text 1234; input keyevent 66'); until(lambda: 'MainActivity' in top(),30); time.sleep(2)
    print(log('PhoneThemes: Lock',24)); b.save(); pin(False)
def lively(im):
    """Whether the middle of the page shows a picture, not plain black."""
    w,h=im.size; c=im.convert('L').crop((w//4,h//4,w*3//4,h*3//4)); return sum(c.getdata())/(c.size[0]*c.size[1])>30
def lockphoto():
    """One's own photo on the lock screen alone, out of its editor: which gallery, move and zoom, there behind the clock."""
    b=Sheet('k-photo',9); fresh(); editor(); press('Wallpaper',then='Close Wallpaper'); time.sleep(.8); n=find('Choose photo') or find('~photo'); print(n); R.tap(n.x,n.y); g=wait('~^Test Gallery$',30); b.add(still(6),'which gallery'); says(g,'the lock editor asks which gallery',[x.name for x in names() if x.name][:8]); press('Test Gallery',then='One tall photo'); press('One tall photo'); n=wait('~Drag to move it',60); time.sleep(1); b.add(still(6),'move and zoom'); says(n and n.l<=0 and n.t<=0 and n.r>=1080 and n.b>=2300,'the photo fills the whole screen there too',str(n)); t0=time.time(); ok=until(lambda: lively(look()),90,.4); print('   the photo is seen after',round(time.time()-t0,1),'s'); says(ok,'the photo is seen on the page'); time.sleep(1); a=look(); b.add(a,'the photo is there'); drag(180,300,180,430,500,200); time.sleep(1.5); b.add(still(6),'moved down'); says(far(a,look()),'a finger moves it'); a=look(); n=find('Larger'); R.tap(n.x,n.y); time.sleep(1.5); b.add(still(6),'larger'); says(far(a,look()),'the + makes it larger'); c0=cfg(); print('   Done:',*[x for x in names() if x.name=='Done'],sep='\n      '); d=min((x for x in names() if x.name=='Done' and x.can),key=lambda x:x.t); t0=time.time(); R.tap(d.x,d.y); ok=gone('~Drag to move it',25); print('   gone after',round(time.time()-t0,1),'s'); says(ok,'Done closes the page at the first tap')
    if not ok: R.tap(d.x,d.y); says(gone('~Drag to move it',25),'Done closes the page at the second tap')
    ok=until(lambda: cfg()!=c0,40,.5); print('   hung after',round(time.time()-t0,1),'s',{k:v for k,v in cfg().items() if c0.get(k)!=v}); says(ok,'the photo is hung on the lock screen'); time.sleep(2); b.add(still(8),'in the editor'); d=find('Close Wallpaper'); d and press('Close Wallpaper'); time.sleep(1); b.add(still(6),'editor'); press('Done'); time.sleep(3); print(sh(f'ls -la /data/data/{P}/files | grep -E "lock|photo" | head')); home(); off_on(); ok=shown(); b.add(still(12),'lock screen'); says(ok,'the lock screen with the photo',top()); sh('input text a'); time.sleep(1.5); b.add(still(6),'after a typed letter'); print(sh('dumpsys input | grep -i "TouchMode:"').strip()); sh('wm dismiss-keyguard'); time.sleep(1.5); home(); b.add(still(6),'home screen, unchanged'); b.save()
PARTS.update(cancel=cancel,lockphoto=lockphoto,cover=cover,edit=edit,more=more,main=main_,withpin=withpin,music=music,card=card)
if __name__=='__main__': main(PARTS)
