# wall.py part…: wallpapers, own photos, several that take turns, themes, save and restore.
from every import *
def page(*w): first(); go_to(*w); time.sleep(.5)
def seg(name,ns=None):
    """A part of a two- or three-way switch: its name, for whom, and whether it is chosen."""
    ns=names() if ns is None else ns; h=[n for n in ns if n.can and (n.name==name or n.name.startswith(name+',') or n.text==name)]; return h[-1] if h else None
def to_top():
    for k in range(6):
        if find('~^Lock screen$') and find('~^Home screen$'): return
        drag(180,220,180,690,300,60); time.sleep(.4)
def lock(): return kept('lockScreens') or kept('lockConfig') or {}
def shot(b,label): b.add(still(8,.5),label)
def pictures():
    """Every wallpaper once, on both screens; the picture on top of the page and the stored name follow."""
    b=Sheet('w-pictures',10); page('Wallpaper'); to_top(); press('Both'); time.sleep(.6); shot(b,'before'); bad=[]; done=set(); was=(kept('launcherSettings') or {}).get('wallpaper')
    for turn in range(8):
        for n in [n for n in names() if n.name.endswith(' wallpaper') and not n.name.startswith('Also') and n.can and 130<n.y<700 and n.name not in done]:
            done.add(n.name); R.tap(n.x,n.y); ok=until(lambda: 's' in (find(n.name) or n).flags,8,.2)
            if not ok: bad.append(n.name)
        at=[(n.name,n.t) for n in names() if n.name.endswith(' wallpaper')]; drag(180,640,180,330,450,200); time.sleep(.6)
        if [(n.name,n.t) for n in names() if n.name.endswith(' wallpaper')]==at: break
        shot(b,f'chosen {len(done)}')
    says(not bad and len(done)>12,'every wallpaper can be chosen',f'{len(done)} tried, stored {(kept("launcherSettings") or {}).get("wallpaper")}; not ringed: {bad}')
    for w in ('Black wallpaper','Burgundy wallpaper'):
        scroll_to(w); press(w); time.sleep(2); go_home(); time.sleep(3); b.add(still(12),'home: '+w); page('Wallpaper')
    b.save()
def sides():
    """Home alone, Lock alone."""
    b=Sheet('w-sides',8); page('Wallpaper'); to_top(); press('Home'); time.sleep(.6); scroll_to('Violet wallpaper'); press('Violet wallpaper'); time.sleep(1); to_top(); shot(b,'Home: Violet')
    h=(kept('launcherSettings') or {}).get('wallpaper'); press('Lock'); time.sleep(.6); scroll_to('Emerald wallpaper'); press('Emerald wallpaper'); time.sleep(1); to_top(); shot(b,'Lock: Emerald'); h2=(kept('launcherSettings') or {}).get('wallpaper')
    says(h==h2 and h,'home and lock screen each their own',f'home {h} then {h2}; lock {find_lock()}'); press('Both'); scroll_to('Burgundy wallpaper'); press('Burgundy wallpaper'); time.sleep(1); b.save()
def find_lock():
    m=re.findall(r'name="setting:(lock[A-Za-z]*)">([^<]*)<',sh(f'cat /data/data/{P}/shared_prefs/launcher_kit.xml')); return [(k,re.findall(r'wallpaper&quot;:&quot;([a-zA-Z]+)',v)) for k,v in m if 'wallpaper' in v]
def photo(which='One wide photo',app='Test Gallery',b=None,where='Both',row_='Your photo'):
    """One photo out of a gallery: the question which gallery, the gallery, the page to move and zoom."""
    page('Wallpaper'); to_top(); press(where); time.sleep(.5); scroll_to(row_); press(row_,then=['~photo.* from$','~^Test Gallery$'],tries=2); time.sleep(.5); b and shot(b,'which gallery'); g=[n.name for n in radios()]
    press(app,then=['One wide photo','~^Open from|^Recent']); time.sleep(1); b and shot(b,app); press(which); time.sleep(1); return g
def seen_photo():
    """Something else than black in the middle of the screen."""
    im=look().crop((60,500,1020,1700)).resize((24,30)).convert('L'); return sum(im.getdata())/720>12
def zoom():
    b=Sheet('w-zoom',8); g=photo('One wide photo','Test Gallery',b); says(set(g)>={'Test Gallery','Files'},'asks which gallery',g)
    t0=time.time(); n=wait('~Drag to move it',160); print('the page came after',round(time.time()-t0,1),'s'); t0=time.time(); lit=until(seen_photo,120,.5); print('the photo is seen after',round(time.time()-t0,1),'s more')
    says(n and lit and n.l<=0 and n.t<=0 and n.r>=1080 and n.b>=2300,'the photo fills the whole screen',str(n)); shot(b,'move and zoom'); a=look()
    drag(220,400,90,400,500,200); time.sleep(1); shot(b,'moved to the left'); says(far(a,look()),'a finger moves it'); [print('   ',x) for x in names() if x.name]
    m=look(); z=find('~[Ll]arger|Zoom in|Bigger'); z and R.tap(z.x,z.y); ok=until(lambda: far(m,look()),20,.5); shot(b,'larger'); says(z and ok,'the button makes it larger',str(z))
    l=find('~^Blur'); m=look(); l and R.tap(l.x,l.y); ok=until(lambda: far(m,look()),30,.5); shot(b,'blurred'); says(l and ok,'blur',str(l))
    press('~^(Done|Use|Set)'); ok=gone('~Drag to move it',60); q=lambda: kept('launcherSettings') or {}; h=until(lambda: q().get('wallpaper')=='photo' and q().get('photo'),90,1); time.sleep(2); to_top(); shot(b,'the page after'); says(ok and h,'the photo hangs',str(q().get('photo'))[-40:])
    print(sh(f'ls -la /data/data/{P}/files | grep -E "wallpaper|kept|lock_|turn|widget"')); go_home(); time.sleep(3); b.add(still(12),'home screen'); b.save()
def ways():
    """Closed without a choice, a broken one, the second gallery, Files, Back out of the page."""
    b=Sheet('w-ways',8); was=(kept('launcherSettings') or {}).get('photo')
    photo('None','Test Gallery',b); time.sleep(2); shot(b,'closed without one'); says((kept('launcherSettings') or {}).get('photo')==was,'closed without a choice: nothing changes')
    photo('A broken photo','Test Gallery',b); time.sleep(6); shot(b,'a broken one'); says((kept('launcherSettings') or {}).get('photo')==was and find('Your photo'),'a broken photo: nothing changes, the page stays',[n.name for n in names() if 'ould not' in n.name]); print(log('photo|Photos:',6))
    photo('One tall photo','Test Gallery',b); n=wait('~Drag to move it',60); back(); gone('~Drag to move it',20); shot(b,'Back'); says(n and (kept('launcherSettings') or {}).get('photo')==was,'Back out of move and zoom: nothing changes')
    photo('One face at the side','Test Gallery',b,'Home'); n=wait('~Drag to move it',60); shot(b,'a face at the side: first place'); press('~^(Done|Use|Set)'); gone('~Drag to move it',60); time.sleep(3); shot(b,'Home alone'); says((kept('launcherSettings') or {}).get('photo')!=was,'a photo for the home screen alone')
    b.save()
def several():
    b=Sheet('w-several',10); page('Wallpaper'); to_top(); press('Both'); time.sleep(.4); press('Several'); time.sleep(1.5); shot(b,'Several')
    s=lambda: (kept('launcherSettings') or {}).get('several') or {}; n0=len(s().get('ids',[]))
    scroll_to('Add your own photos'); press('Add your own photos',then='~^Test Gallery$'); press('Test Gallery',then='Three photos'); press('Three photos'); t0=time.time(); ok=until(lambda: len(s().get('ids',[]))==n0+3,240,1); print('three photos after',round(time.time()-t0,1),'s'); time.sleep(1); shot(b,'three photos more'); says(ok,'three photos at once',s())
    scroll_to('Ocean wallpaper'); press('Ocean wallpaper'); ok=until(lambda: 'ocean' in str(s().get('ids')).lower(),10); shot(b,'Ocean ticked'); says(ok,'a wallpaper joins them',s().get('ids'))
    press('Ocean wallpaper'); says(until(lambda: 'ocean' not in str(s().get('ids')).lower(),10),'and leaves again'); to_top(); r=scroll_to('Change'); press('~^Change$|Change, '); q=until(lambda: [n.name for n in radios()],25) or []; time.sleep(.6); shot(b,'the paces'); print(q); was=s().get('pace')
    if q: press(q[-1]); ok=until(lambda: s().get('pace')!=was,15); print(was,'then',s().get('pace')); until(lambda: not radios(),20); time.sleep(.6)
    says(len(q)>4 and ok,'the pace can be changed',f"{q}: {was} then {s().get('pace')}"); to_top(); switch('Wallpaper','Mixed order',b)
    # The next one: as the time goes on.
    b.save()
def one():
    page('Wallpaper'); to_top(); press('One'); time.sleep(1.5); says((kept('launcherSettings') or {}).get('wallpaper')!='several','back to one',(kept('launcherSettings') or {}).get('wallpaper'))
def switches():
    b=Sheet('w-switches',6); page('Wallpaper'); switch('Wallpaper','Festival looks',b); switch('Wallpaper','Also the phone’s wallpaper',b); print(sh("dumpsys -t 60 wallpaper | grep -iE 'mWallpaperComponent|mName|crop' | head -6")); b.save()
def themes():
    b=Sheet('w-themes',10); page('Themes'); time.sleep(3); t=[n.name for n in names() if n.can and n.name!='Back' and 130<n.y<760]; print(t); bad=[]
    for name in ('Aurora','Sunset','Forest','Midnight','Original'):
        n=find('~^'+name); 
        if not n: bad.append(name+' not there'); continue
        R.tap(n.x,n.y); time.sleep(2); ok=until(lambda: (kept('launcherSettings') or {}).get('theme')==name.lower(),10); ok or bad.append(name); shot(b,name)
    says(not bad,'every theme',str(bad)+str((kept('launcherSettings') or {}).get('theme'))); u=find('~Undo'); print(u); b.save()
def save():
    """Into a file and back from it."""
    b=Sheet('w-save',10); page('Save and restore'); USE='~^USE THIS FOLDER$|^Use this folder$'; press('Save my things',then=USE,tries=2); time.sleep(2); shot(b,'Android asks where')
    if find('~^Can.t use this folder'): print('the picker begins where nothing can be saved'); press('Documents'); time.sleep(3); shot(b,'Documents')
    press(USE,then='~^ALLOW$|^Allow$'); time.sleep(.6); shot(b,'may it?'); press('~^ALLOW$|^Allow$'); n=wait('Saved',60); shot(b,'Saved'); says(n,'saved into a file',[x.name for x in names() if 'json' in x.name][:1])
    print(sh('ls -la /sdcard/Documents 2>/dev/null | grep -i phone')); s0=(kept('launcherSettings') or {}).get('wallpaper'); page('Wallpaper'); to_top(); press('Both'); press('One'); time.sleep(1); w='Emerald' if s0!='glass-emerald' else 'Silver'; scroll_to(w+' wallpaper'); press(w+' wallpaper'); time.sleep(2); s1=(kept('launcherSettings') or {}).get('wallpaper')
    page('Save and restore'); press('Restore',then=['~json','~^Open from|^Recent','~^Files on|^Documents$'],tries=2); time.sleep(3); shot(b,'which file'); n=find('~Phone Themes.*json') or scroll_to('~Phone Themes.*json')
    press('~Phone Themes.*json',then='~^Replace your things'); time.sleep(.6); shot(b,'asks'); press('Restore'); time.sleep(12); until(lambda: 'MainActivity' in top(),60); time.sleep(4); s2=(kept('launcherSettings') or {}).get('wallpaper'); b.add(still(20),'after')
    says(s0!=s1 and s2==s0,'restored from it',f'{s0} then {s1} then {s2}'); b.save()
PARTS=dict(pictures=pictures,sides=sides,zoom=zoom,ways=ways,several=several,one=one,switches=switches,themes=themes,save=save)
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: PARTS[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); look().resize((360,791)).save(f'{S}/snap/fail-{p}.png')
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
