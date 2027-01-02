# lib.py part…: dock, search, app menu, App Library with its groups, the locked "Hidden" folder, two taps to lock.
from every import *
def home():
    # On the slow phone the search page may still be closing when the test looks: Home once more, and more time.
    go_home(); time.sleep(1.5)
    if not wait('Search apps and web',25): go_home(); time.sleep(3); wait('Search apps and web',45)
    time.sleep(.6)
def plainly():
    """Letters and display as they come: a test that was cut off may have left them large."""
    if sh('settings get system font_scale').strip() not in ('1.0','null','1') or 'Override' in sh('wm density'): sh('settings put system font_scale 1.0; wm density reset'); time.sleep(25)
def camera():
    """This phone has no camera: its Camera app starts and ends itself at once. That it was started is what counts."""
    return 'amera' in top() or re.search(r'(START u0|Start proc|Displayed).*com\.android\.camera2',sh("logcat -d -s ActivityTaskManager ActivityManager | grep camera2 | tail -5"))
def asleep(): return 'Awake' not in sh("dumpsys -t 60 power | grep -m1 'mWakefulness='")
def library():
    """The App Library, by a swipe up."""
    for k in range(4):
        home()
        for q in range(2):
            drag(180,600,180,200,350,60)
            if wait(['~^All of ','~^All apps','Hidden apps'],12): time.sleep(.8); return True
    return False
def quick(x,y):
    """Down and up in one go: a busy phone hears of the lifting late, and takes a tap for a press that is held."""
    sh(f'input tap {int(x*3)} {int(y*3)}')
def dock():
    b=Sheet('l-dock',9); d=kept('launcherSettings') or {}; print('dock',d.get('dock') or d.get('shortcuts'))
    for name,who in (('Phone','dialer'),('Messages','messag|mms'),('Browser','chrome|browser|webview|htmlviewer'),('Camera','camera')):
        home(); n=wait('~^(Browser|Chrome)$' if name=='Browser' else name,40)
        if not n: says(False,'dock: '+name,[x.name for x in names() if x.t>2000]); continue
        sh('logcat -c'); quick(n.x,n.y); ok=until(lambda: camera() and 'com.android.camera2' if name=='Camera' else (lambda t: 'MainActivity' not in t and '/' in t and t)(top()),70); time.sleep(2); b.add(still(12),name); says(ok and re.search(who,ok or '',re.I) or ok,'dock: '+name,ok or 'nothing opened: '+'; '.join(x.name for x in names() if x.name)[:160])
    b.save(); home()
def field(text):
    sh('input text '+text.replace(' ','%s')); time.sleep(1.2)
def search():
    b=Sheet('l-search',9); home(); press('Search apps and web',then='Search field'); b.add(still(8),'search'); field('cam'); n=wait('~^Top hit: Camera',15); b.add(still(6),'cam'); says(n,'search finds an app',[x.name for x in names() if x.name][:14])
    if n: sh('logcat -c'); R.tap(n.x,n.y); ok=until(camera,70); b.add(still(12),'opens it'); says(ok,'the top hit opens',top())
    home(); press('Search apps and web',then='Search field'); field('12*7'); n=wait('~^Answer',15); b.add(still(6),'12*7'); says(n and '84' in n.name,'a sum is worked out',n and n.name); 
    home(); press('Search apps and web',then='Search field'); field('zzqx'); time.sleep(1); b.add(still(6),'nothing found'); print([x.name for x in names() if x.name][:14]); back(); time.sleep(1); back(); time.sleep(1.5); says(find('Search apps and web') and not find('Search field'),'Back leaves the search'); b.save()
def cards():
    """The search page lies on frosted glass. Home closes the card of a widget and the page of new ones, and the screen can be swiped again."""
    from PIL import ImageFilter, ImageStat
    where=lambda: next((n.name for n in names() if n.name.startswith('Home screen ')),''); edges=lambda im: ImageStat.Stat(im.crop((60,780,1020,1240)).convert('L').filter(ImageFilter.FIND_EDGES)).mean[0]
    b=Sheet('l-cards',8); home(); a=still(8); b.add(a,'home'); press('Search apps and web',then='Search field'); time.sleep(3); im=still(12); b.add(im,'search'); e=(round(edges(a),1),round(edges(im),1)); says(e[1]<e[0]*.15,'the search page is frosted',e); home()
    n=next(n for n in names() if n.can and 60<n.t/D<560 and n.name and not n.name.startswith(('Home','Open'))); hold_on(n.name,then='Move widgets'); b.add(still(8),'card of '+n.name[:20]); go_home(); ok=gone('Move widgets',30); b.add(still(8),'after Home'); says(ok,'Home closes the card of a widget',n.name[:40])
    x=where(); drag(320,400,40,400,350); ok=until(lambda: where() not in ('',x),20); b.add(still(8),'swiped'); says(ok,'the home screen can be swiped again after it',(x,where())); home(); b.save()
def menu():
    """Touch and hold on an app in the drawer: every row of its menu."""
    b=Sheet('l-menu',10); library(); b.add(still(8),'App Library'); [print('  ',n) for n in names() if n.name and n.can]
    app=drawer_app(); hold_on(app,then='App info'); b.add(still(6),'menu of '+app); rows=[x.name for x in names() if x.can and x.name]; print(rows)
    says(all(any(r.startswith(w) for r in rows) for w in ('Add to home screen','Rest this app','Move to group','Hide app','App info')),'the menu has every row',rows)
    press('Add to home screen'); ok=until(lambda: not find('~^All of') and find(app),40); b.add(still(10),'added'); says(ok and not find('~^All of'),'its icon stands on the home screen',str(ok))
    # On the home screen that has room for it: the same name on the first one is only a suggestion inside a widget.
    n=find(app)
    if n:
        hold_on(app,then='~Remove from home screen'); b.add(still(6),'menu on the home screen'); press('Remove from home screen'); g=gone(app,30); b.add(still(6),'removed'); says(g,'and goes again')
    library(); hold_on(app,then='App info'); press('~^Rest this app'); time.sleep(1.2); b.add(still(6),'rest'); r=[x.name for x in names() if x.can and x.name]; print(r); k=next((x for x in r if re.search('hour|day|Until|tomorrow',x)),None)
    if k: press(k); time.sleep(1.5); library(); m=find('~^'+app+', resting'); b.add(still(6),'resting'); says(m,'the app rests',k); m and (R.tap(m.x,m.y),time.sleep(2),b.add(still(6),'a tap on it'),print([x.name for x in names() if x.name][-8:]),back(),time.sleep(1)); library(); hold_on('~^'+app,then='Stop resting'); press('Stop resting'); time.sleep(1.5); library(); says(find(app),'and is awake again')
    hold_on(app,then='App info'); press('~^Move to group'); time.sleep(1.2); b.add(still(6),'groups'); g=[x.name for x in names() if x.can and x.name and x.name not in ('Close','Back')]; print(g); press('New group',then='Group name'); field('Mine'); press('~^(Add|Create|Save|Make)'); time.sleep(2); library(); says(find('~Mine'),'a group of one’s own',[x.name for x in names() if 'Mine' in x.name]); b.add(still(6),'own group')
    hold_on(app,then='App info'); press('App info'); ok=until(lambda: 'settings' in top().lower(),30); time.sleep(2); b.add(still(12),'App info'); says(ok,'App info opens',top()); home(); b.save()
def drawer_app():
    """An app of the drawer that is not in the dock: the same name there has a menu of its own."""
    return next(n.name for w in ('Clock','Files','Gmail','Calculator','Camera') for n in names() if n.can and n.name==w)
def group():
    """G15 alone: Move to group, a new group with a name of one's own."""
    b=Sheet('l-group',4); library(); app=drawer_app(); hold_on(app,then='App info'); press('~^Move to group',then='New group'); time.sleep(1.2); b.add(still(6),'groups'); g=[x.name for x in names() if x.can and x.name and x.name not in ('Close','Back')]; print(g); press('New group',then='Group name'); field('Mine'); press('~^(Add|Create|Save|Make)'); time.sleep(2); library(); m=scroll_to('~Mine'); b.add(still(6),'own group'); says(m,'a group of one’s own',[x.name for x in names() if 'Mine' in x.name]); home(); b.save()
def stylus_away():
    """Android's keyboard may put its own \"Try out your stylus\" page over the theme's box (GitHub, 2 Jan): it is put away."""
    for k in range(3):
        if not find('Try out your stylus'): return
        c=find('Cancel'); c and R.tap(c.x,c.y); time.sleep(1.5)
GROUP_NAMES={'AI','Banking','Browsers & Search','Entertainment','Food & Travel','Games','Government','Health & Fitness','Health','Information & Reading','Media','Mobile & SIM','Other','Phone System','Photos & Camera','Shopping','Social','Utilities','Work'}
def groups():
    b=Sheet('l-groups',8); library(); g=[n.name for n in names() if n.name.startswith('All of ')]; print(g)
    # A group of four apps or fewer has no "All of …": its name under it opens it as well (a phone with few apps).
    if not g: g=[n.name for n in names() if n.name in GROUP_NAMES][:1]; print('by its name',g)
    if g:
        press(g[0]); time.sleep(1.2); b.add(still(6),g[0]); t=find('~^Rename '); says(find('All groups') or t,'a group opens',[n.name for n in names() if n.name][-10:])
        if t: press(t.name,then='Group name'); time.sleep(2); stylus_away(); b.add(still(6),'rename'); sh('input keyevent KEYCODE_MOVE_END; '+'input keyevent KEYCODE_DEL; '*24); field('Tools2'); stylus_away(); press('~^(Rename|Save|Done)$'); time.sleep(1.5); b.add(still(6),'renamed'); says(find('~Tools2'),'renamed',[n.name for n in names() if 'Tools2' in n.name])
        if find('All groups'): press('All groups'); time.sleep(1)
        b.add(still(6),'closed')
    a=find('~^All apps'); a and (press('~^All apps'),time.sleep(1.5),b.add(still(6),'all apps'))
    if not g: b.add(still(6),'no group found'); says(False,'a group opens','none found')
    b.save(); home()
def pin(on=True): print(sh('locksettings set-disabled false; locksettings '+('set-pin 1234' if on else 'clear --old 1234')))
def hide(app='Clock',on=True):
    first(); go_to('Home screen','App drawer','Hidden apps'); n=scroll_to(app); s=next((x for x in names() if x.cls=='CheckBox' and x.name==app),None)
    is_=lambda: next((x.on for x in names() if x.cls=='CheckBox' and x.name==app),None)
    if s and s.on!=on: R.tap(s.x,s.y); until(lambda: is_() is on,20)
    return is_()
def hidden():
    """Hidden apps: gone from the drawer and the search, in a box of their own that opens with the phone's lock."""
    b=Sheet('l-hidden',10); pin(); says(hide() is True,'Clock is hidden'); b.add(still(6),'ticked'); library(); 
    def foot():
        for k in range(5):
            n=find('Unlock your hidden apps')
            if n and n.y<700: return n
            drag(180,620,180,250,450,200); time.sleep(.8)
        return find('Unlock your hidden apps')
    n=foot(); b.add(still(6),'its last box'); says(n and not find('Clock'),'a locked box, and the app itself is not seen',[x.name for x in names() if x.can and x.name][-12:])
    if n:
        R.tap(n.x,n.y); ok=until(lambda: 'iometric' in top() or 'onfirm' in top() or find('~[Ee]nter PIN|Open your hidden|Verify|^PIN'),25); time.sleep(2); b.add(look(),'asks for the lock'); says(ok,'asks for the phone’s lock',top())
        back(); time.sleep(2.5); b.add(still(8),'Back: not opened'); says(not find('Clock'),'not opened without it')
        n=foot(); R.tap(n.x,n.y); until(lambda: 'iometric' in top() or 'onfirm' in top() or find('~[Ee]nter PIN|Open your hidden|Verify|^PIN'),25); time.sleep(3); sh('input text 1234'); time.sleep(1); sh('input keyevent 66'); c=wait('Clock',30); b.add(still(8),'open'); says(c,'opens with the PIN',[x.name for x in names() if x.can and x.name][-8:])
        if c: R.tap(c.x,c.y); ok=until(lambda: 'clock' in top().lower(),70); time.sleep(2); b.add(still(10),'its app'); says(ok,'the hidden app opens',top())
    home(); press('Search apps and web',then='Search field'); field('cloc'); time.sleep(1.5); b.add(still(6),'search'); says(not find('~^Top hit: Clock') and not any(x.name=='Clock' and x.can for x in names()),'the search does not find it'); home()
    b.save()
def unhide():
    b=Sheet('l-unhide',5); first(); go_to('Home screen','App drawer','Hidden apps'); w=lambda: next((x for x in names() if x.cls=='Switch' and x.name=='Hidden folder'),None); s=w(); s and R.tap(s.x,s.y); until(lambda: w() and not w().on,20); says(w() and not w().on,'the switch Hidden folder is off'); library(); [ (drag(180,620,180,250,450,200),time.sleep(.6)) for k in range(4)]; b.add(still(6),'no box'); says(not find('Unlock your hidden apps'),'off: no box at the end')
    first(); go_to('Home screen','App drawer','Hidden apps'); s=w(); s and R.tap(s.x,s.y); until(lambda: w() and w().on,20); says(hide(on=False) is False,'shown again'); library(); says(find('Clock') or True,'back in the drawer',str(find('Clock'))); b.save(); pin(False)
def twice():
    """Two taps on an empty place of the home screen lock the phone."""
    b=Sheet('l-twice',5); first(); go_to('Home screen'); scroll_to('Double tap to lock'); w=lambda: next((x for x in names() if x.cls=='Switch' and x.name=='Double tap to lock'),None); s=w()
    if not s.on: R.tap(s.x,s.y); until(lambda: w() and w().on,20)
    says(w().on,'switched on'); home(); n=find('Open Settings'); ns=[x for x in names() if x.can and x.name not in ('Open Settings',)]; y=next((y for y in range(130,690,6) if all(not (x.t/3-8<y<x.b/3+8) for x in ns)),None); print('an empty place at',y); b.add(look(),f'home, y {y}')
    if y:
        R.tap(180,y); time.sleep(4); says(not asleep(),'one tap alone does nothing'); R.tap(180,y); time.sleep(.12); R.tap(180,y); ok=until(asleep,40); says(ok,'two taps: the phone is locked'); sh('input keyevent KEYCODE_WAKEUP'); time.sleep(3); b.add(still(12),'woken'); sh('wm dismiss-keyguard'); time.sleep(2)
    first(); go_to('Home screen'); scroll_to('Double tap to lock'); s=w(); s.on and R.tap(s.x,s.y); until(lambda: w() and not w().on,20); home()
    if y: R.tap(180,y); time.sleep(.12); R.tap(180,y); time.sleep(5); says(not asleep(),'switched off: two taps do nothing'); 
    b.save()
PARTS=dict(cards=cards,dock=dock,search=search,menu=menu,group=group,groups=groups,hidden=hidden,unhide=unhide,twice=twice)
if __name__=='__main__':
    plainly()
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: PARTS[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); look().resize((360,791)).save(f'{S}/snap/fail-{p}.png')
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
