"""A film that lies on its side: a swipe down over it opens the theme's centre and leaves the film as large as it was. t_land.py part…
The film page is a small app of its own (films/): "hint" goes small when it is left, "auto" by Android itself, "pause" whenever it is paused."""
from t_rec import *
F='com.example.films'; LW,LH=791,360; who=''
def flog(n=30): return sh(f"logcat -d -s Films | grep -v beginning | cut -c34-120 | tail -{n}")
def lput(x,y,down=1): put(W-y,x,down)          # a place on the lying screen
def lmove(x1,y1,ms,x0,y0): lput(x0,y0); time.sleep(.05); move(W-y1,x1,ms)
def lying(im): return im.rotate(90,expand=True)
class Wide(Sheet):
    def add(s,im,label): s.p.append((label,lying(im).resize((594,270)))); return im
    def save(s):
        r=(len(s.p)-1)//s.cols+1; o=Image.new('RGB',(s.cols*600,r*296),'white'); g=ImageDraw.Draw(o)
        for i,(l,im) in enumerate(s.p): x,y=(i%s.cols)*600,(i//s.cols)*296; o.paste(im,(x,y+22)); g.text((x+4,y+3),l[:70],fill='black',font_size=15)
        p=f'{S}/snap/{s.name}.png'; o.save(p); print(f'{time.time()-T0:.0f}s {p} {o.size}'); return p
def red(im):
    """How much of the picture is the film's own red."""
    s=im.resize((108,237)); d=list(s.getdata()); return sum(1 for r,g,b in d if r>120 and g<90 and b<90)/len(d)
def film(mode):
    home(); sh(f'am force-stop {F}'); sh('logcat -c'); sh(f'cmd activity start-activity -n {F}/.Player --es mode {mode} >/dev/null'); front('films'); ok=until(lambda: red(look())>.8,60); time.sleep(5); return ok
def state(): return sh("dumpsys -t 60 activity activities | grep -E 'topResumed|mode=pinned' | head -4")
def small(): return 'is small true' in flog(60)
def pull(b,name,x,most=60,keep=1):
    """Down from the upper edge at x (dp of the lying screen)."""
    global who
    sh('logcat -c'); lmove(x,190,420,x,2); up(); who=sh("logcat -b events -d -t 40 -v time -s input_interaction input_cancel | tail -4 | cut -c1-260"); r=changes(most,5); [b.add(im,f'{name} {t:.1f}s') for t,im in pick(r,4 if keep else 2)]
    until(lambda: 'PanelActivity' in top() or 'NotificationShade' in top(),40); time.sleep(3); im=look(); b.add(im,f'{name}: at rest'); return im
def back(b,name):
    # Back only where something is over the film: with none, Back would close the film itself (GitHub, 2 Jan).
    if 'films' not in top() or 'NotificationShade' in sh("dumpsys window | grep -m1 mCurrentFocus"): sh('input keyevent KEYCODE_BACK')
    until(lambda: 'films' in top(),40); time.sleep(4); im=look(); b.add(im,f'{name}: Back'); return im
def swipes(mode):
    b=Wide('land-'+mode,4); says(film(mode),f'{mode}: the film fills the whole screen',top()); b.add(look(),'the film')
    for name,x,want in (('left',120,'notes'),('middle',LW/2-2,'notes'),('middle right',LW/2+14,'controls'),('right',640,'controls'),('left again',300,'notes')):
        if 'films' not in top(): print('the film is started again before',name,film(mode),flush=True)
        im=pull(b,name,x,keep=name in('left','right')); t=top(); part=sh("logcat -d -s PhoneThemes | grep -oE 'Touch on the (notes|controls|notifications) strip' | tail -1")
        if 'PanelActivity' not in t: print(who,flush=True); print(sh("dumpsys -t 25 input | grep -a touchableRegion | head -14 | cut -c1-150"),flush=True)
        says('PanelActivity' in t and not small(),f'{mode}, {name}: the theme’s centre opens and the film stays large',f'{t[-40:]} | {part} | {flog(6)!r}'.replace('\n',' / '))
        im=back(b,name); says(red(im)>.8 and not small() and 'films' in top(),f'{mode}, {name}: closed, the film is there as before',f'{red(im):.2f} {top()[-30:]}')
    b.save(); home()
def hint(): swipes('hint')
def auto(): swipes('auto')
def stop():
    """A film that neither shrinks nor asks to: it only stops when something comes over it (S8)."""
    swipes('stop')
def pause():
    """An app that shrinks its film whatever is opened over it: once, and from then on the phone's own panel is left to it."""
    b=Wide('land-pause',4); film('pause'); b.add(look(),'the film'); im=pull(b,'first',640); time.sleep(3); print(flog(12)); print(sh('logcat -d -s PhoneThemes | grep Film')); s=small(); print('small the first time:',s); home()
    learnt=until(lambda: F in sh(f"grep -A3 filmsThatShrink /data/data/{P}/shared_prefs/launcher_kit.xml"),20); says(learnt or not s,'an app whose film shrinks all the same is remembered',learnt)
    film('pause'); time.sleep(6); im=pull(b,'second',640); says(not small() and 'PanelActivity' not in top(),'the second time the film stays large, under the phone’s own panel',top()+' | '+flog(5).replace('\n',' / ')); b.add(im,'the phone’s own panel'); im=back(b,'second'); says(red(im)>.8,'and is there as before',f'{red(im):.2f}'); b.save(); home()
def forget():
    """As if no film had ever shrunk."""
    sh(f'am force-stop {P}'); sh(f"cp {XML} /data/local/tmp/lk.xml; sed -i '/filmsThatShrink/,/<\\/set>/d' {XML}"); subprocess.run(['bash',S+'/on.sh'],capture_output=True); home()
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); up()
    print('done',flush=True)
