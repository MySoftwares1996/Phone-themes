# The pill's own page in Settings: every choice, and what the pill then does. One sheet of the top of the screen.
from t_adv import *
APP='com.example.pillbox'
def box(cmd,n=0): sh(f'cmd activity start-foreground-service -n {APP}/{APP}.Box --es do {cmd} --es n {n} >/dev/null 2>&1')
class Strips:
    def __init__(s,name,cols=3,tall=330): s.name,s.cols,s.tall,s.p=name,cols,tall,[]
    def add(s,label,im=None): im=im or look(); s.p.append((label,im.crop((0,0,1080,s.tall)).resize((540,s.tall//2)))); return im
    def save(s):
        h=s.tall//2+22; o=Image.new('RGB',(s.cols*546,((len(s.p)-1)//s.cols+1)*h),'white'); g=ImageDraw.Draw(o)
        for i,(l,im) in enumerate(s.p): x,y=(i%s.cols)*546,(i//s.cols)*h; o.paste(im,(x,y+18)); g.text((x+4,y),l[:60],fill='black',font_size=15)
        p=f'{S}/snap/{s.name}.png'; o.save(p); print(f'{time.time()-T0:.0f}s {p} {o.size}',flush=True)
PILL=(330,20,750,140)
def dark(im): 
    """What is in the pill: how many points of it are not black."""
    if wide(im)>130: return 9999
    c=im.crop((410,45,670,118)); return sum(1 for p in c.convert('L').tobytes() if p>60)
def wait(full,most=14):
    """Until the pill has something in it, or nothing."""
    t=time.time()
    while time.time()-t<most:
        im=look()
        if (dark(im)>250)==full and (wide(im)<130 or not full): time.sleep(.6); return look()
        time.sleep(.25)
    return look()
def page(): return goto(618,583)
def food():
    KINDS[:]=[k for k in KINDS if k[0]=='food']; kinds('pill-food')
def always(): page(); choice(137,0,3,'pill','always'); print('stored',says('pill'),flush=True)
KINDS=[('timer','Timers',596,300),('call','Phone calls',540,0),('load','Downloads',652,30),('way','Directions',709,0),('food','Food, cabs',765,0)]
def kinds(name='pill-kinds'):
    b=Strips(name); page(); box('clear'); wait(False)
    for cmd,name,y,n in KINDS:
        if y>740: a=look(); move(180,300,500,180,650); up(); still(12,1.2,a,3); y=636
        box(cmd,n); im=wait(True); a=dark(im); b.add(f'{name}: runs ({a})',im); tap(314,y); im=wait(False); c=dark(im); b.add(f'{name} switched off ({c})',im); tap(314,y); im=wait(True); d=dark(im); b.add(f'{name} on again ({d})',im)
        print('PASS' if a>250 and c<=250 and d>250 else 'FAIL',name,a,c,d,flush=True); box('clear'); wait(False)
    b.save()
def says(key):
    """What the launcher has stored for the bar."""
    m=re.search(r'setting:barLook">([^<]*)',sh("cat /data/data/com.phonethemes.launcher/shared_prefs/launcher_kit.xml")); import json
    return json.loads(m.group(1).replace('&quot;','"')).get(key) if m else None
def choice(row,line,count,key,val):
    for k in range(3):
        still(10,1.5); tap(180,row,True); still(10,1.5); tap(180,719-56*(count-1-line)); t=time.time()
        while time.time()-t<8:
            if says(key)==val: return still(12,1.5)
            time.sleep(.5)
        print('again:',key,val,'is',says(key),flush=True)
    return look()
def rest():
    b=Strips('pill-rest'); page(); box('clear'); wait(False)
    # Says what starts
    for on in (False,True):
        if not on: tap(314,373); time.sleep(1.5)
        box('play'); r=changes(9,3,cut=PILL); w=max(wide(im) for _,im in r); b.add(f'says what starts {"on" if on else "off"}: widest {w} dp',max(r,key=lambda v:wide(v[1]))[1]); print('PASS' if (w>150)==on else 'FAIL','says what starts',on,w,flush=True)
        box('clear'); wait(False)
        if not on: tap(314,373); time.sleep(1.5)
    # Show the pill: always, busy, off
    b.add('chosen: only while something runs',choice(137,1,3,'pill','busy')); e=wide(look()); box('play'); time.sleep(4); im=look(); f=wide(im); b.add('and music plays',im); print('PASS' if e<60<f else 'FAIL','only while something runs',e,f,flush=True)
    b.add('chosen: off',choice(137,2,3,'pill','off')); time.sleep(1); e=wide(look()); print('PASS' if e<60 else 'FAIL','off, with music',e,flush=True)
    b.add('always again',choice(137,0,3,'pill','always')); time.sleep(2); im=look(); b.add('music is back',im); print('PASS' if wide(im)>80 else 'FAIL','always',wide(im),flush=True)
    b.save()
def wide(im):
    """How wide the black in the middle is, in dp, at the pill's middle line."""
    y=80; row=[sum(im.getpixel((x,y)))<60 for x in range(1080)]; y2=[sum(im.getpixel((x,48)))<60 for x in range(1080)]
    best=0; n=0
    for v in y2:
        n=n+1 if v else 0; best=max(best,n)
    return round(best/3)
def taps():
    b=Strips('pill-taps',3,2374); page(); box('clear'); b.add('chosen: open the app',choice(309,1,2,'tap','app')); box('play'); wait(True); tap(180,26); time.sleep(3); im=still(12,1.5); f=sh('dumpsys window | grep mCurrentFocus'); b.add('tap on the pill',im); print('PASS' if APP in f else 'FAIL','a tap opens the app',f[-70:],flush=True)
    home(); a=look(); put(180,26); time.sleep(1.2); up(); im=still(10,1.2); b.add('touch and hold on the pill',im); print('see: the card is open',flush=True)
    tap(180,600); page(); choice(309,0,2,'tap','card'); tap(180,26); im=still(10,1.2); b.add('card chosen again, tap',im); tap(180,600); box('clear'); b.save()
def hidden():
    """An app switched off under "Apps" shows nothing in the pill; on again, it does."""
    off=lambda: (re.search(r'setting:pillHidden">([^<]*)',sh("cat /data/data/com.phonethemes.launcher/shared_prefs/launcher_kit.xml")) or [None,''])[1]
    b=Strips('pill-apps',4,2374); page(); box('clear'); a=look(); move(180,300,500,180,650); up(); still(12,1.2,a,3); b.add('Apps',tap(180,708,True)); y0=None
    for y in range(150,760,28):
        was=off(); tap(314,y); time.sleep(2.5); now=off()
        if now==was: continue
        if APP in now: y0=y; break
        tap(314,y); time.sleep(2.5)                      # another app's switch: back as it was
    if y0 is None: b.save(); return print('FAIL no switch of the helper app found',off())
    box('play'); time.sleep(6); im=look(); n=dark(im); b.add(f'off, music plays ({n})',im); tap(314,y0); im=wait(True); m=dark(im); b.add(f'on again ({m})',im)
    print('PASS' if n<=250 and m>250 else 'FAIL','an app off under Apps',n,m,flush=True); box('clear'); b.save()
def banner():
    """A banner that stays far longer than ten seconds over the home screen: only one bar at any time."""
    b=Strips('pill-banner',3,420); home(); sh('logcat -c'); b.add('before'); t=time.time(); box('ring')
    for at in (3,7,11,15,20,26):
        while time.time()-t<at: time.sleep(.1)
        b.add(f'{time.time()-t:.0f}s after it began')
    box('ringoff'); time.sleep(4); b.add('4 s after it ended'); time.sleep(6); b.add('10 s after'); b.save(); print(log('PhoneThemes',14)); print('FAIL' if 'lists its own bar' in log('PhoneThemes',40) else 'PASS','not taken for a phone that lists its hidden bar')
if __name__=='__main__':
    for p in sys.argv[1:]: print('==',p,flush=True); globals()[p]()
