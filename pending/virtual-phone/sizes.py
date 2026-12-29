# The battery's three sizes (Settings → iPhone status bar → Battery size), with its number off, inside and outside: how wide
# each is on the screen, one sheet of all, and the page with its question: sizes.py, four minutes. sizes.py large: only
# everything large at once, where there is the least room, and then Home; one minute.
from t_fix import *
from t_pill import Strips, choice
CELL=dict(small=.82,normal=1,large=1.2)
def wide(im):
    """From the battery's left edge to the end of its nub, in pixels. The charge is 100 there: all of it is solid."""
    c=im.crop((740,62,1012,96)).convert('L'); w,h=c.size; p=c.load()
    page=max(set(p[x,0] for x in range(w)),key=lambda v:sum(1 for x in range(w) if p[x,0]==v))
    on=[any(abs(p[x,y]-page)>120 for y in range(h)) for x in range(w)]
    x=max(i for i in range(w) if on[i]); end=x; gap=0
    while x>0 and gap<8: gap=0 if on[x] else gap+1; x-=1
    return end-(x+gap)
def one(label,want=None):
    im=still(12,1.6); n=wide(im); ok='' if want is None else 'PASS' if abs(n-want)<=5 else 'FAIL'; b.add(f'{label}: {n} px',im); print(ok,label,n,'' if want is None else f'expected {want:.0f}',flush=True)
def charge(level,status=3): sh(f'dumpsys battery set level {level}; dumpsys battery set ac 1; dumpsys battery set status {status}')
def top(): return sh('dumpsys activity activities | grep -m1 topResumedActivity')
charge(100); im=goto(618)
if 'large' not in sys.argv:
    b=Strips('sizes',3,150); q=Sheet('sizes-page',2); q.add(im,'the page'); im=tap(180,273,True); q.add(still(8,2),'Battery size'); q.save(); tap(180,663,True)
    for i,number in enumerate(('off','in','out')):
        if i: choice(217,i,3,'percent',number)
        for k,size in enumerate(('small','normal','large')):
            choice(273,k,3,'battery',size); one(f'number {number}, {size}',(27.1+(2.5 if number=="in" else 0)-1.1)*3*CELL[size] if number!='out' else None)
    b.save()
else:
    b=Strips('sizes-large',2,150); choice(217,2,3,'percent','out'); choice(273,2,3,'battery','large'); choice(527,2,3,'size','large')
    one('everything large, the number outside'); charge(60); time.sleep(4); one('at 60 %, not charging'); charge(60,2); time.sleep(4); one('at 60 %, charging')
    sh('input keyevent KEYCODE_HOME'); t=time.time()
    while 'MainActivity' not in top() and time.time()-t<20: time.sleep(.5)
    time.sleep(3); im=look(); b.add('on Home, charging',im); b.save(); im.resize((540,1187)).save(S+'/snap/sizes-home.png'); charge(100)
    goto(618); choice(527,1,3,'size','normal')
choice(273,1,3,'battery','normal'); choice(217,0,3,'percent','off'); print('exit',flush=True)
