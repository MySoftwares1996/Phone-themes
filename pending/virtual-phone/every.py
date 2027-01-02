# every.py part…: visits each page of Settings once: pictures and words of all of it, then every choice and every switch is tried and put back.
from eyes import *
# page: its choices, its switches (both by name); '!' before a switch: only looked at here, it is tried in a test of its own.
PAGES={
 'a':[('',['Light or dark'],[]),
      ('Movement and touch',['Movement','Apps open','Vibration'],['Highest screen speed']),
      ('Home screen',['Icon shape','Icon size','Icon colour','Font'],['Search bar','Double tap to lock']),
      ('Home screen>App drawer',['Layout','Apps in a row'],['Suggested apps','App drawer']),
      ('Home screen>Work screen',[],['Work screen']),
      ('Widgets',['Widget style'],[])],
 'b':[('iPhone status bar',['Background','Battery percentage','Battery size','Notification icons','Size','Height'],['Internet speed','Second SIM']),
      ('iPhone status bar>Black pill',['Show the pill','Length','Light edge','A tap opens'],['Music','Phone calls','Timers and recordings','Downloads','Directions','Food, cabs and scores']),
      ('iPhone status bar>Black pill>Apps',[],[])],
 'x':[('iPhone status bar>Black pill>Apps',[],[]),('Lock screen>Notifications',[],['Darker cards'])],
 'c':[('Lock screen',[],['Darker at night','Night clock']),
      ('Lock screen>Notifications',['Before unlocking','Show them'],['Darker cards','Large album cover','Music player']),
      ('Lock screen>Emergency card',[],[]),
      ('Notification Center',[],['Notification Center','In every app','Large clock','Group by app']),
      ('Notification Center>Hide message words',[],[]),('Notification Center>Blocked apps',[],[]),('Notification Center>Notification history',[],[]),('Notification Center>Reminders',[],[])],
 'd':[('Control Center',['Blur behind it'],['Control Center']),
      ('Control Center>Buttons',[],[]),
      ('Phone calls',[],['Built-in phone app','Ask before calling']),
      ('Charging',[],['Charging animation','Remind me at 80%']),
      ('Phone check',[],[]),('Save and restore',[],[]),('About and updates',[],[])]}
SLIDES={'Control Center':['Frosted glass','See-through'],'Widgets':['Darkness']}
PAGES['n']=[('Movement and touch',[],['Tap the back twice']),
      ('Home screen',[],['Earphones card']),
      ('iPhone status bar',[],['Bluetooth battery','Fill the empty space']),
      ('Notification Center',['Clear button'],[]),
      ('Focus',[],[]),('Focus>Work',['Calls','Messages','Wallpaper'],['Two calls in a row','At a set time']),('Focus>Driving',[],[]),('Focus>Sleep',[],[]),('Focus>Personal',[],[]),
      ('Screen time',[],[]),('Messages',[],['Unknown senders apart','Delete codes after a day','Delivered sign']),
      ('Keyboard',['Light or dark','Size','Vibration'],['Comma and full stop','Numbers on the top row','Next words','Fix typing mistakes','Slide to type','Capital letters by itself','Two spaces make a full stop','Sound','Large letter over the finger','Learn my words','Copied words']),
      ('Keyboard>Short words',[],[]),('Charging',[],['Charging clock'])]
PAGES['m']=[('Movement and touch',['Tap the back twice'],[]),('Home screen',[],['Earphones card']),('iPhone status bar>Empty space',[],['Fill the empty space']),('Focus>Work',['Wallpaper'],[]),('Keyboard',[],['Comma and full stop','Numbers on the top row','Next words','Fix typing mistakes','Copied words']),('Keyboard>Short words',[],[])]
PAGES['r']=[('iPhone status bar>Empty space',[],['Fill the empty space'])]
PAGES['y']=[('Control Center',[],[]),('Widgets',[],[])]
def first(top=True):
    """Settings on its first page, at its top."""
    for k in range(12):
        ns=names()
        if find('Search settings',ns) and not find('Back',ns): break
        if find('Back',ns): R.tap(find('Back',ns).x,find('Back',ns).y); time.sleep(1.3)
        elif find('Open Settings',ns): hold_on('Open Settings',then='Search settings')
        elif find('Close',ns): R.tap(find('Close',ns).x,find('Close',ns).y); time.sleep(1)
        else: go_home(); time.sleep(2)
    for k in range(4 if top else 0):
        n=find('Search settings')
        if n and n.y>100: return
        drag(180,250,180,650,400,100); time.sleep(.8)
def row(title,ns=None):
    ns=names() if ns is None else ns; h=[n for n in ns if n.can and any(title in [w.strip() for w in v.split(', ')][:2] for v in (n.desc,n.text))]  # a sign before the name is a word too
    return h[-1] if h else None
def through(way,b):
    """The page from its top to its foot."""
    at=None; seen=set(); name=way.split('>')[-1] or 'Settings'
    for k in range(7):
        im=still(8,.5); ns=[n for n in names() if n.name and n.t>140]; now=sorted((n.name,round(n.t/20)) for n in ns)
        if now==at: break
        at=now; b.add(im,f'{name} {k+1}')
        for n in ns:
            w=(n.cls,n.desc,n.text,n.state)
            if (n.cls!='TextView' or len(n.text)>1) and w not in seen: seen.add(w); print('   ',n,flush=True)
        if len(ns)>3: drag(180,640,180,160,400,150); time.sleep(.7)
    return k
def radios(ns=None): return [n for n in (names() if ns is None else ns) if n.cls=='RadioButton']
DONE=f'{S}/passed.txt'
def passed(what): return os.path.exists(DONE) and what in open(DONE).read().split('\n')
def good(ok,where,what,more=''):
    """What has passed is not tried a second time."""
    says(ok,what,more); ok and open(DONE,'a').write(f'{where}|{what}\n')
def choice(where,title,b):
    n=scroll_to(title); r=row(title)
    if not n or not r: return says(False,title,'no such row')
    def opened():
        for go in range(3):
            r=row(title) or n; R.tap(r.x,r.y); q=until(radios,8,.1)
            if q: return radios() or q
        return []
    q=opened()
    if not q: return says(False,title,'its choices do not open')
    b.add(look(),title+' ?'); all_=[o.name for o in q]; was=next((o.name for o in q if o.on),None); bad=[]
    some=[o for o in all_ if o!=was]; some=some if len(some)<7 else some[:3]+some[-2:]
    for o in some+([was] if was else []):
        q=radios() or opened(); g=next((n for n in q if n.name==o),None)
        if not g: bad.append(o+' is not offered'); continue
        R.tap(g.x,g.y)
        def shows():
            ns=names(); r=None if radios(ns) else row(title,ns); return r and o in r.name and r
        v=until(shows,12,.1)
        if not v: bad.append(f'{o}: the row says {(row(title) or n).name}')
        if o!=was: b.add(look(),f'{title}: {o}')
    good(not bad,where,title,f'{all_} was {was} '+'; '.join(bad))
def switch(where,title,b):
    n=scroll_to(title); sw=lambda: next((x for x in names() if x.cls=='Switch' and x.name==title),None); r=sw()
    if not n or not r: return says(False,title,'no such switch')
    was=r.on; to=lambda want: until(lambda: (lambda x: x is not None and x.on==want)(sw()),12,.1)
    R.tap(r.x,r.y); a=to(not was); b.add(still(4,.3),f'{title} {"off" if was else "on"}')
    r=sw() or r; R.tap(r.x,r.y); z=to(was); good(a and z,where,'switch '+title,f'{"on" if was else "off"} → {"off" if was else "on"} → back')
def slide(where,title,b):
    """A slim slider: the finger moves it, the number follows, and back."""
    n=scroll_to(title); s=next((x for x in names() if x.name.startswith(title) and x.cls in('SeekBar','View','ViewGroup') and x.b-x.t<150 and x.r-x.l>600),None)
    pc=lambda: next((x.text for x in sorted(names(),key=lambda x:abs(x.y-n.y)) if x.text.endswith('%') and abs(x.y-n.y)<60),None)
    if not s: return says(False,'slide '+title,'no slider: '+str([(x.name,x.cls) for x in names() if x.name.startswith(title)]))
    was=pc(); k=int((was or '0').rstrip('%'))/100; x0=s.l/3+14+(s.r/3-s.l/3-28)*k; d=80 if k<.6 else -80
    drag(x0,s.y,x0+d,s.y,600,150); time.sleep(1); now=pc(); b.add(still(5),f'{title} {was} → {now}'); drag(x0+d,s.y,x0,s.y,600,150); time.sleep(1); z=pc(); good(now!=was and abs(int((z or '0').rstrip('%'))-int((was or '0').rstrip('%')))<=2,where,'slide '+title,f'{was} → {now} → {z}')
def go(part):
    b=Sheet('every-'+part,10); at=()
    for way,choices,switches in PAGES[part]:
        t=time.time(); w=tuple(way.split('>')) if way else ()
        try:
            # Only as far back as needed.
            if at and w[:len(at)]==at: go_to(*w[len(at):])
            else: first(); go_to(*w)
            k=0 if passed(f'{way}|read') else through(way,b); at=w; open(DONE,'a').write(f'{way}|read\n')
            if k and (choices or switches): 
                for q in range(k): drag(180,200,180,690,300,60); time.sleep(.3)
            for c in choices: passed(f'{way}|{c}') or choice(way,c,b)
            for s in switches: passed(f'{way}|switch {s}') or switch(way,s,b)
            for s in SLIDES.get(way,[]) if part=='y' else []: passed(f'{way}|slide {s}') or slide(way,s,b)
        except Exception as e: says(False,way,f'{type(e).__name__}: {e}'); b.add(look(),'?? '+way); at=(); continue
        says(True,'page '+(way or 'Settings'),f'{time.time()-t:.0f}s'); b.p and b.save()
if __name__=='__main__':
    for p in sys.argv[1:]: go(p)
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),'errors',log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
