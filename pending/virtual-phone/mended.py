# mended.py part…: looks again at each fault that was mended: words of the bar, small weather widget, corner of a widget, bottom icons, a missing app, cities.
from w1 import *
from every import first, go_to
def words(im):
    """The clock of the bar: how light its words are, and what they stand on (0 black … 255 white)."""
    v=sorted(im.crop((24,int(18*D),int(52*D),int(38*D))).convert('L').getdata()); n=len(v); ground=v[n//2]; a,z=v[int(n*.01)],v[int(n*.99)-1]
    return (z if abs(z-ground)>abs(a-ground) else a),ground
def readable(im): w,g_=words(im); return abs(w-g_)>=90
def bar():
    """A light page over the dark picture and back: the words follow each time, soon."""
    b=Sheet('m-bar',12); go_home(); time.sleep(3); b.add(look(),'home'); says(readable(look()),'bar: words on the home screen can be read',words(look())); bad=[]
    editing()
    for k in range(3):
        n=rested('Add widget'); R.tap(n.x,n.y); wait('~^The time and date',45); t=time.time(); ok=until(lambda: readable(look()),12,.3); took=time.time()-t; im=look(); b.add(im,f'Widgets {took:.1f}s'); ok or bad.append(('open',k,words(im)))
        c=rested('Close'); R.tap(c.x,c.y); gone('~^The time and date',20); t=time.time(); ok=until(lambda: readable(look()),12,.3); took=time.time()-t; im=look(); b.add(im,f'closed {took:.1f}s'); ok or bad.append(('closed',k,words(im)))
    time.sleep(3); im=look(); b.add(im,'later'); readable(im) or bad.append(('later',words(im))); says(not bad,'bar: words are black on the page Widgets and white after it',bad)
    first()
    for w in ('Home screen','Bottom icons'):
        go_to(w); im=look(); b.add(im,w); says(readable(im),'bar: words can be read on '+w,words(im))
    b.save(); go_home()
def weather():
    """While widgets are moved: "Try again" of the small weather widget is whole."""
    b=Sheet('m-weather',4); go_home(); time.sleep(3); editing(); b.add(still(8),'moving widgets'); ns=names(); w=next((n for n in ns if n.name.startswith('Weather') or n.name.startswith('Local weather')),None); t=find('Try again',ns); print(w,t); im=look(); im.crop((0,300,540,900)).save(S+'/snap/m-weather-big.png')
    says(t and t.b-t.t>=16*D and w and t.b<=w.b-6*D,'weather: “Try again” is whole',f'{t} in {w}'); b.save()
def icons():
    """Bottom icons in Settings: each sign can be told from what it stands on."""
    b=Sheet('m-icons',4); first(); go_to('Home screen'); time.sleep(.5); s=scroll_to('Bottom icons') or find('~[Bb]ottom'); print(s); s and (R.tap(s.x,s.y),time.sleep(2)); b.add(still(8),'Bottom icons'); print([x.name for x in names() if x.name][:30]); b.save()
def app():
    """A button for an app that this phone does not have says which one is missing."""
    import cc2
    b=Sheet("m-app",4); cc2.home(); cc2.controls(); n=until(lambda: cc2.tile('Calculator'),20); n and R.tap(n.x,n.y); m=until(lambda: find('~No calculator app was found'),12,.4); b.add(look(),'Calculator'); says(m,'a missing app: says which one',m and m.name); b.save(); cc2.home()
MPARTS=dict(bar=bar,weather=weather,icons=icons,app=app)
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: MPARTS[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); look().resize((360,791)).save(f'{S}/snap/fail-{p}.png')
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
