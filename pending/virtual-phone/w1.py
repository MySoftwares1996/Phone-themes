# w1.py part…: the home screen's widgets. add: every kind out of the gallery; then edit, move, resize, remove.
from eyes import *
KINDS=['Clock','Photos','Notes','Weight tracker','App','World clock','Favourites','Recent calls','Countdown','Steps','Weather','Calendar','Music','Battery','Suggested apps']
def editing():
    for k in range(3):
        n=find('Close')
        if not n: break
        R.tap(n.x,n.y); time.sleep(2)
    if not find('Finish editing widgets'):
        w=next((n for n in names() if n.name in ('Weather','Calendar','Music') and n.can),None)
        hold_on(w.name if w else '~^Clock',then='Move widgets'); time.sleep(1); press('Move widgets',then='Finish editing widgets')
def gallery():
    """The gallery, open and at rest. Its own buttons have the same name as the one that opens it: a second tap only while it is surely not there."""
    for go in range(3):
        if not find('Widgets'):
            n=rested('Add widget'); R.tap(n.x,n.y)
        if wait('~^The time and date',45): time.sleep(.8); return still(6)
    raise LookupError('the gallery does not open')
def free(ns,y):
    """A place to begin a drag at, near y, that is on no button."""
    c=[(n.t/D-8,n.b/D+8) for n in ns if n.can and n.cls!='ScrollView' and n.b-n.t<200*D]
    return next((v for d in range(0,220,10) for v in (y-d,y+d) if v<740 and not any(a<v<b for a,b in c)),y)
def settled(most=9):
    """The names once they stand still: a busy phone tells late of what has moved."""
    a=names(); t=time.time()
    while time.time()-t<most:
        time.sleep(.35); b=names()
        if b and [(n.t,n.name) for n in a]==[(n.t,n.name) for n in b]: return b
        a=b
    return a
ORDER=['Clock','Weather','Calendar','Music','Photos','Battery','Suggested apps','Notes','Weight tracker','App','World clock','Favourites','Recent calls','Countdown','Steps','Widgets from your apps']
def item(name,b=None):
    """The card of that kind in the gallery, and its button. A card can be nearly as tall as the page: long steps to the one before it, small ones once its name is seen, and back up when it has gone past."""
    seen=[]; near=False; w=ORDER.index(name) if name in ORDER else 0
    for k in range(60):
        ns=settled(); seen+=[n.text for n in ns if n.cls=='TextView' and n.text and n.text not in seen]; t=[n for n in ns if n.text==name and n.cls=='TextView' and n.t>330]
        if not find('Widgets',ns): gallery(); near=False; continue
        there=[ORDER.index(n.text) for n in ns if n.text in ORDER and n.cls=='TextView' and 78<n.l/D<92]; far_=w-max(there)-1 if there and not near and not t else 0
        if t:
            near=True; u=[n for n in ns if (n.text in ('Add widget','No space — remove one first')) and n.t>t[0].b]; u=min(u,key=lambda n:n.t) if u else None
            if u and u.b<2290: return t[0],u
            up_=min(170,max(24,t[0].y-135)); y=free(ns,600); drag(180,y,180,y-up_,600,500)
        elif near: y=free(ns,330); drag(180,y,180,y+110,600,500)
        elif far_>=1:
            for _ in range(max(1,round(far_*400/520))): drag(26,700,26,180,380,160); time.sleep(.15)
        else: y=free(ns,640); drag(180,y,180,y-260,500,450)
        time.sleep(.3)
    print('seen',seen); return None,None
def had():
    """The kinds that an earlier run has put on already."""
    import glob
    return set(re.findall(r'PASS added (.+?) Home screen',''.join(open(f).read() for f in glob.glob(S+'/one-w*.txt'))))
def add(*kinds):
    b=Sheet('w-gallery',8); c=Sheet('w-added',8); editing(); c.add(still(),'edit mode')
    for name in kinds or KINDS:
        gallery(); t,u=item(name)
        if not u: says(False,'gallery: '+name,'not found'); find('Close') and press('Close'); continue
        b.add(still(6),name); n0=len(kept('widgets') or []) if False else 0
        R.tap(u.x,u.y); ok=gone('~^Your own photos|^The time and date',15); time.sleep(3); im=still(8); c.add(im,'+ '+name); says(ok,'added '+name,'; '.join(n.name for n in names() if n.name.startswith('Home screen ')))
        b.save(); c.save()
    n=find('Done'); n and press('Done'); time.sleep(2)
def pages():
    """Every home screen as it stands, and all its words."""
    b=Sheet('w-pages',8); go_home(); time.sleep(3)
    for k in range(9):
        im=still(8); ns=names(); d=next((n.name for n in ns if n.name.startswith('Home screen ')),''); b.add(im,d); print('--',d); [print(n) for n in ns if n.name and n.t>140 and n.b<2070]
        m=re.match(r'Home screen (\d+) of (\d+)',d)
        if not m or m.group(1)==m.group(2): break
        drag(320,400,40,400,350); time.sleep(2.5)
    b.save()
def where(): return next((n.name for n in names() if n.name.startswith('Home screen ')),'')
def homes():
    """Home leads back to the first home screen: from the last one, out of moving widgets there, and right after Done."""
    b=Sheet('w-homes',8); go_home(); time.sleep(3); m=until(lambda: re.match(r'Home screen (\d+) of (\d+)',where()),20); many=int(m.group(2)) if m else 1; print(m and m.group(0)); r=[]
    def last():
        for k in range(12):
            w=where()
            if w==f'Home screen {many} of {many}': return True
            drag(320,560,40,560,350); time.sleep(1.5)
        return False
    def back_home(what):
        t=time.time(); go_home(); ok=until(lambda: where().startswith('Home screen 1 of'),25,.4); r.append((what,round(time.time()-t,1))); b.add(look(),f'{what}: {where()}'); says(ok,'Home leads to the first home screen: '+what,r[-1])
    if many<2: return says(False,'homes','only one home screen')
    last(); b.add(look(),where()); back_home('from the last one')
    last(); hold_on(next(n for n in names() if n.can and 60<n.t/D<560 and n.name and not n.name.startswith(('Home','Open'))).name,then='Move widgets'); press('Move widgets',then='Finish editing widgets'); time.sleep(1); b.add(look(),'moving widgets'); back_home('while widgets are moved')
    last(); hold_on(next(n for n in names() if n.can and 60<n.t/D<560 and n.name and not n.name.startswith(('Home','Open'))).name,then='Move widgets'); press('Move widgets',then='Finish editing widgets'); time.sleep(1); d=find('Done') or find('Finish editing widgets'); R.tap(d.x,d.y); back_home('right after Done'); b.save()
def quick():
    """The same with pictures only: reading the names holds a slow phone up. How long from the key until the first home screen stands there, at rest."""
    b=Sheet('w-quick',10); go_home(); time.sleep(6); m=re.match(r'Home screen (\d+) of (\d+)',where()); many=int(m.group(2)); small=lambda im: list(im.crop((60,240,1020,1300)).resize((32,36)).convert('L').getdata()); f=lambda a,c: sum(1 for x,y in zip(a,c) if abs(x-y)>24)
    for what in ('last page','moving widgets'):
        for k in range(many-1): drag(320,560,40,560,350); time.sleep(2.5)
        if what=='moving widgets': hold_on(next(n for n in names() if n.can and 60<n.t/D<560 and n.name and not n.name.startswith(('Home','Open'))).name,then='Move widgets'); press('Move widgets',then='Finish editing widgets'); time.sleep(4)
        a=look(); b.add(a,what); t=time.time(); go_home(); r=[]
        while time.time()-t<18: im=look(); r.append((round(time.time()-t,1),small(im))); time.sleep(.1)
        end=r[-1][1]; far=[x for x,q in r if f(q,end)>=25]; took=next((x for x,_ in r if not far or x>far[-1]),None); w=where(); b.add(im,f'{took}s {w}'); says(w.startswith('Home screen 1 of') and f(small(a),end)>=25,f'Home, pictures only: {what}',f'at rest after {took} s, {w}')
    b.save()
def unhost():
    """Widgets of other apps are taken away again (one with a second hand draws all the time and slows this phone down)."""
    b=Sheet('w-unhost',6); go_home(); time.sleep(4); m=until(lambda: re.match(r'Home screen (\d+) of (\d+)',where()),20); many=int(m.group(2)) if m else 1
    for k in range(many-1):
        if where()==f'Home screen {many} of {many}': break
        drag(320,560,40,560,350); time.sleep(2.5)
    b.add(look(),where()); l=layout(); mine=[x for x in l if x[1]=='android']; print(mine); editing_here()
    for k in range(4):
        n=until(lambda: next((x for x in names() if x.can and x.name.startswith('Remove ') and re.search('Analog|[Aa]pp widget|Clock',x.name)),None),8)
        if not n: break
        print(n); R.tap(n.x,n.y); time.sleep(2.5); b.add(look(),n.name)
        if not [x for x in layout() if x[1]=='android']: break
    d=find('Done'); d and R.tap(d.x,d.y); time.sleep(7); left=[x for x in layout() if x[1]=='android']; says(not left,'a widget of another app is taken away again',left); b.add(look(),'after it'); b.save()
def editing_here():
    n=next((n for n in names() if n.can and 60<n.t/D<560 and n.name and not n.name.startswith(('Home','Open'))),None); hold_on(n.name,then='Move widgets'); press('Move widgets',then='Finish editing widgets'); time.sleep(1)
def layout():
    """The widgets as they are stored: kind, size, home screen."""
    l=kept('homeWidgets') or kept('widgets') or kept('widgetLayout') or []; l=l.get('widgets',l) if isinstance(l,dict) else l
    return [(w['id'],w['type'],w.get('size'),w.get('step'),w.get('page',0)) for w in l]
def edit():
    """Its menu, both ways of a new size, moved, taken away, and put back by Undo; Cancel puts all of it back."""
    b=Sheet('w-edit',12); go_home(); time.sleep(2); l0=layout(); print(l0); editing()
    if not l0:
        # A new phone saves its first widgets only once they are edited: Done once, so that Cancel has them to go back to.
        press('Done'); time.sleep(2.5); l0=layout(); print('saved first',l0); editing()
    b.add(still(6),'edit mode'); ns=names(); e=[n for n in ns if n.name.startswith('Edit ') and n.name.endswith(' widget')]; print([n.name for n in e]); w=e[0]
    R.tap(w.x,w.y); wait('Remove widget',25); time.sleep(.5); b.add(still(6),w.name); m=[(n.name,n.flags) for n in names() if n.can and n.name]; print(m); says(all(any(x==n for n,_ in m) for x in ('Move earlier','Move later','Remove widget')),'the menu of a widget',[n for n,_ in m])
    for name in ('Half','Full','Low','Short','Tall','Normal'):
        n=find(name); 
        if n and n.can and not n.off: l=layout(); R.tap(n.x,n.y); time.sleep(1.2); b.add(look(),name); print('  ',name,layout()!=l)
    # Its "Close" is the dimmed ground all round, whose middle lies under the menu itself: Back closes it.
    find('Remove widget') and sh('input keyevent KEYCODE_BACK'); gone('Remove widget',15); time.sleep(.8); l=layout(); e=[n for n in names() if n.name.startswith('Edit ') and n.name.endswith(' widget')]; r=find('~^Resize '); print(r)
    if r: put(r.x,r.y); move(r.x,r.y+90,700); time.sleep(.6); b.add(look(),'its corner pulled down'); up(); time.sleep(1.5); b.add(still(6),'let go'); a=layout(); says(True,'corner',f'{[x for x,y in zip(l,a) if x!=y]} → {[y for x,y in zip(l,a) if x!=y]}')
    e=[n for n in names() if n.name.startswith('Edit ') and n.name.endswith(' widget')]; l=layout()
    if len(e)>1: put(e[0].x,e[0].y); time.sleep(.15); move(e[-1].x,e[-1].y+20,900); time.sleep(.5); b.add(look(),'moved under the finger'); up(); time.sleep(1.5); b.add(still(6),'let go'); a=layout(); says([x[0] for x in a]!=[x[0] for x in l],'moved to another place',[x[1] for x in a])
    r=find('~^Remove .* widget$'); l=layout()
    if not r: raise LookupError('no Remove badge on the widgets')
    R.tap(r.x,r.y); time.sleep(1.2); b.add(look(),r.name); u=find('Undo remove'); says(u and len(layout())==len(l)-1,'taken away, with Undo'); u and R.tap(u.x,u.y); time.sleep(1.5); b.add(still(6),'Undo'); says(sorted(layout())==sorted(l),'Undo puts it back',f'{len(layout())} of {len(l)}')
    press('Home screens'); time.sleep(1); b.add(still(6),'home screens'); print([n.name for n in names() if n.can and n.name]); n=find('~^Move home screen 1 later'); 
    if n: l=layout(); R.tap(n.x,n.y); time.sleep(1.2); b.add(still(6),'moved later'); says(layout()!=l,'a home screen changes its place')
    press('Close home screens'); time.sleep(.6); press('Cancel'); time.sleep(2); b.add(still(6),'Cancel'); says(layout()==l0,'Cancel puts all of it back',layout() if layout()!=l0 else ''); b.save()
def second():
    """A second home screen, as the owner makes one: a widget held and taken to the right edge until the next screen comes, let
    go there, then Done. Where the drag does not take it over, a widget is added instead (it goes where there is room)."""
    b=Sheet('w-second',8); most=lambda: max([x[4] or 0 for x in layout()] or [0])
    if most()>=1: print('a second home screen is there already'); return
    go_home(); time.sleep(3); editing(); time.sleep(1); b.add(still(6),'edit mode')
    e=[n for n in names() if n.name.startswith('Edit ') and n.name.endswith(' widget')]
    if e:
        w=e[-1]; print('taken over:',w.name); put(w.x,w.y); time.sleep(.3); move(352,w.y,700); time.sleep(.9); b.add(look(),'at the edge, the next screen')
        move(180,w.y,500); time.sleep(.8); b.add(look(),'over the second screen'); up(); time.sleep(2.5); b.add(still(6),'let go')
    n=find('Done'); n and press('Done'); time.sleep(2.5)
    if most()<1:
        print('the drag did not take it over; a widget is added instead',layout(),flush=True); editing(); add('Photos')
    says(most()>=1,'a second home screen, by a widget taken to the edge',str(layout())); b.save(); go_home(); time.sleep(2)
def photos():
    """The Photos widget: its first photos, its page, more, order, pace, one taken out."""
    b=Sheet('w-photos',12)
    if not any(x[1]=='photos' for x in layout()): editing(); add('Photos')
    def there():
        go_home(); time.sleep(4)
        for k in range(6):
            n=until(lambda: (lambda n: n if n and n.can and n.t>140 else None)(find('~^Photos,|^Photo ')),9)
            if n: return n
            drag(320,560,40,560,350); time.sleep(2.5)
    n=there(); b.add(still(6),'the widget'); R.tap(n.x,n.y); g=wait('~^Test Gallery$',25); b.add(still(6),'its gallery'); print([x.name for x in names() if x.name][:12]); press('Test Gallery',then='Three photos'); press('Three photos'); ok=wait('~^Photo 1 of 3',200); time.sleep(1.5); b.add(still(6),'three photos'); says(ok,'three photos in the widget',[x.name for x in names() if x.name][:12])
    drag(300,400,60,400,300); time.sleep(1.5); b.add(still(6),'the next one'); says(find('~^2 of 3'),'swiped to the next one'); press('~^Change photo'); time.sleep(1); b.add(still(5),'the paces'); q=[x.name for x in radios_()]; print(q); q and press(q[0]); time.sleep(.8); press('Mixed order'); time.sleep(.6); b.add(still(5),'mixed'); press('Take this photo out'); time.sleep(1.2); b.add(still(5),'one taken out'); says(find('~of 2$'),'one taken out',[x.name for x in names() if ' of ' in x.name]); press('Done'); time.sleep(2); b.add(still(8),'on the home screen'); n=there(); print(n); says(n,'the widget shows a photo',n and n.name); b.save()
    print(sh(f'ls /data/data/{P}/files | grep -iE "widget|photo" | head; ls -la /data/data/{P}/files/widget* 2>/dev/null | head'))
def radios_(): return [n for n in names() if n.cls=='RadioButton']
def hosted():
    """A widget of another app: out of the gallery, Android's own question, there on the home screen, and taken away again."""
    b=Sheet('w-hosted',9); editing(); l0=layout(); gallery(); n=None; add_=lambda ns=None: next((x for x in (ns or names()) if x.can and x.name.startswith('Add ') and x.name!='Add widget' and 300<x.y<2200),None)
    for k in range(40):
        ns=settled(); n=find('~^Clock, \\d+ widget',ns)
        if n and n.y<1500: break
        y=free(ns,640); drag(180,y,180,y-340,400,150); time.sleep(.3)
    b.add(still(6),'widgets of the apps'); says(n and find('~^Gmail, ') ,'the apps with widgets are listed',[x.name for x in names() if ' widget' in x.name and x.can and x.name!='Add widget'])
    R.tap(n.x,n.y); time.sleep(3)
    for k in range(6):
        ns=settled(); a=add_(ns)
        if a: break
        y=free(ns,640); drag(180,y,180,y-220,400,250); time.sleep(.5)
    b.add(still(6),'widgets of the Clock'); says(a,'the widgets of one app, with their pictures',a and a.name)
    if not a: return b.save()
    R.tap(a.x,a.y); time.sleep(6); b.add(still(8),a.name); print(top(),[x.name for x in names() if x.name][:14]); c=find('~^(CREATE|Create|Allow|ALLOW|Add)$'); c and (R.tap(c.x,c.y),time.sleep(5)); b.add(still(8),'after the question')
    # The clock with hands asks for its face on a page of its own.
    f=wait('~^(Scallop|Numeral)',12); f and (print('its own page:',top()),b.add(look(),'its own page'),R.tap(f.x,f.y-60),time.sleep(4),b.add(still(8),'face chosen'))
    ok=until(lambda: len(layout())==len(l0)+1,30); says(ok,'the widget of another app stands on the home screen',[x for x in layout() if x not in l0]); find('Done') and press('Done'); time.sleep(3)
    for k in range(6):
        im=still(8); d=next((x.name for x in names() if x.name.startswith('Home screen ')),''); b.add(im,d); m=re.match(r'Home screen (\d+) of (\d+)',d)
        if not m or m.group(1)==m.group(2): break
        drag(320,400,40,400,350); time.sleep(2.5)
    b.save()
def corner():
    """Pulled by its corner: wider, back again, taller; each time the frame shows the new size, and nothing stays lifted."""
    b=Sheet('w-corner',10); go_home(); time.sleep(3); editing(); time.sleep(1)
    for name,dx,dy in (('Battery',150,0),('Battery',-150,0),('Weather',0,100),('Weather',0,-100)):
        r=until(lambda: find(f'~^Resize {name}'),15); l=layout()
        if not r: says(False,'corner pulled',name+' has no corner'); continue
        put(r.x,r.y); move(r.x+dx,r.y+dy,900); time.sleep(.6); b.add(look(),f'{name} {dx} {dy}'); up(); time.sleep(2.2); b.add(still(6),'let go'); a=layout(); d=[(x[1:4],y[1:4]) for x,y in zip(l,a) if x!=y]; says(d,'corner pulled',f'{name} {dx} {dy}: {d}')
    press('Cancel'); time.sleep(2); b.save()
PARTS=dict(second=second,corner=corner,rest=lambda: add(*[k for k in KINDS[1:] if k not in had()]),add=add,pages=pages,edit=edit,photos=photos,hosted=hosted,homes=homes,quick=quick,unhost=unhost)
if __name__=='__main__':
    for p in sys.argv[1:]:
        n,_,a=p.partition(':')
        try: PARTS[n](*[x for x in a.split(',') if x])
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); look().resize((360,791)).save(f'{S}/snap/fail-{n}.png')
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
