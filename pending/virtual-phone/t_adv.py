"""The advanced features with the new native part: t_adv.py part… (settings opens blur back feel speed dark)"""
import sys, time, re
from vp import *
P='com.phonethemes.launcher'
def mean(im,x,y,r=6):
    c=im.crop(((x-r)*3,(y-r)*3,(x+r)*3,(y+r)*3)).convert('L').tobytes(); return sum(c)/len(c)
def page_open(im): return mean(im,12,600)>225 and mean(im,28,90,3)>250
def first_open(im): return mean(im,12,600)>225 and not page_open(im)
def sure(do,good,times=4,most=20):
    """Does it, and again if after a while the screen is not as it should be."""
    for k in range(times):
        do(); t=time.time()
        while time.time()-t<most:
            im=look()
            if good(im): return still(12,1.6)
            time.sleep(.4)
    print('never came',flush=True); return look()
def goto(row=None,inner=None):
    """Settings (light), one of its pages, and a page inside that."""
    sure(lambda: (home(),hold(180,560)),first_open)
    if row is not None: sure(lambda: tap(180,row,True),page_open)
    if inner is not None: a=still(8,1.5); sure(lambda: tap(180,inner,True),lambda im: page_open(im) and far(a,im))
    return still(12,1.6)
def home(): a=look(); sh('input keyevent KEYCODE_HOME'); return still(15,1.2,before=a,start=4)
def movement():
    """Settings → Movement and touch"""
    home(); hold(180,560); return tap(180,376,True)
def choose(row,line,count):
    """In the page: the row at y, then answer `line` of `count` in the sheet at the bottom."""
    tap(180,row,True); return tap(180,719-56*(count-1-line),True)
def saved(): return re.findall(r'(?:movement|appsOpen|vibration)&quot;:&quot;(\w+)',sh(f'cat /data/data/{P}/shared_prefs/launcher_kit.xml'))
def opening(name,x,y,n=16,most=30):
    """Taps the icon at x y and films all that changes; Android's own movements go 8 times slower."""
    sh('settings put global transition_animation_scale 8; logcat -c'); b=Sheet(name,8); tap(x,y)
    for t,im in pick(changes(most,9),n): b.add(im,f'{t:.1f}s')
    sh('settings put global transition_animation_scale 1'); b.save(); print(' ',log('start default transition',2,420)); print(' ',sh("dumpsys activity activities | grep -m1 topResumedActivity | cut -c1-120"))
def settings():
    b=Sheet('adv-settings'); home(); b.add(hold(180,560),'Settings'); b.add(tap(180,376,True),'Movement and touch')
    for row,what,n in ((138,'Movement',3),(194,'Apps open',3),(266,'Vibration',3)): b.add(tap(180,row,True),what); a=look(); sh('input keyevent KEYCODE_BACK'); still(10,before=a)
    b.save(); print('saved',saved())
def way(line): movement(); choose(194,line,3); print(saved()); return home()
def icon(): way(0); opening('adv-open-icon',*FILES)
def reveal(): way(1); opening('adv-open-reveal',*FILES)
def phone(): way(2); opening('adv-open-phone',*FILES)
def centre(side='notes',slow=1):
    """Pulls a centre down and gives all pictures of it coming."""
    x=66 if side=='notes' else 294
    a=look(); move(x,200,500,x,3); up(); return changes(45,13)
def blurs(): return sh("dumpsys window windows | grep -oE 'blurBehindRadius=[0-9]+' | sort | uniq -c")
def blur():
    print('phone blurs:',sh("dumpsys window | grep -iE 'blur' | head -5; getprop ro.surface_flinger.supports_background_blur; dumpsys SurfaceFlinger | grep -i 'blur' | head -5"))
    home(); b=Sheet('adv-centre',8)
    for t,im in pick(centre(),15): b.add(im,f'{t:.1f}s')
    print('radius',blurs()); b.add(still(12),'at rest'); b.save(); print(log('PhoneThemes|ReactNativeJS',6))
def back():
    """The swipe back over the open centre: slowly, held half way, taken back; then let go."""
    b=Sheet('adv-back',8); home(); centre('controls'); b.add(still(12),'open')
    a=look(); put(1,400); move(40,400,300); time.sleep(.6); b.add(look(),'finger 40 dp'); move(110,400,500); time.sleep(1.5); b.add(look(),'110 dp, held'); move(200,400,500); time.sleep(1.5); b.add(look(),'200 dp, held'); print('radius',blurs())
    move(3,400,600); up(); b.add(still(12),'taken back'); print('radius',blurs())
    put(1,400); move(200,400,500); time.sleep(.8); b.add(look(),'again 200 dp'); up()
    for t,im in pick(changes(15,3),9): b.add(im,f'let go {t:.1f}s')
    b.save(); print(log('PhoneThemes|ReactNativeJS',6))
def places():
    """Where the icon of the file app lies on the home screen now."""
    return FILES
FILES=(295,378)
if __name__=='__main__':
    for p in sys.argv[1:]: print('==',p); globals()[p]()
