# t_dec.py part…: what came on 31 December and was only tried on the computer: the row at the foot of the Notification Center, a swipe in the small list, brightness by the light.
from cc2 import *
import subprocess
def letters(n=3):
    for i in range(n): sh(f'su 2000 cmd notification post -t "Letter {i+1}" dec{i} "Words {i+1}" >/dev/null')
def row():
    """Torch (where the phone has one), DND, Clear and Camera stand in one row, and DND and Clear do what they say."""
    b=Sheet('d-row',6); home(); letters(); time.sleep(5); notes(); n=until(lambda: find('Camera') and find('Do not disturb') and find('~^Clear all'),60); b.add(still(8),'the row'); l=[x for x in (find('Torch'),find('Do not disturb'),find('~^Clear all'),find('Camera')) if x]; print([(x.name,x.x,x.y) for x in l])
    says(len(l)>=3 and max(x.y for x in l)-min(x.y for x in l)<8 and [x.x for x in l]==sorted(x.x for x in l),'new row: its buttons side by side, Clear between DND and Camera',f'{len(l)} of them'); z=g('zen_mode'); d=find('Do not disturb')
    if d: R.tap(d.x,d.y); ok=until(lambda: g('zen_mode')!=z,40); time.sleep(2); b.add(still(6),'DND'); says(ok,'its DND switches',f'{z} → {g("zen_mode")}'); d=find('Do not disturb'); d and R.tap(d.x,d.y); until(lambda: g('zen_mode')==z,40)
    c=find('~^Clear all')
    if c:
        R.tap(c.x,c.y); time.sleep(1.5); b.add(still(4),'Clear'); m=find('~tap to confirm'); m and R.tap(m.x,m.y); ok=until(lambda: 'dec1' not in sh('cmd notification list'),60); time.sleep(2); b.add(still(6),'cleared'); says(ok,'its Clear clears',sh('cmd notification list | head -5'))
    b.save(); home()
def swipe():
    """The small list out of the bar's signs: a swipe to the right clears one."""
    b=Sheet('d-swipe',6); home(); letters(); time.sleep(6); b.add(still(6),'the bar'); rows=lambda: sorted({re.match(r'Letter \d',x.name)[0] for x in names() if re.match(r'Letter \d',x.name or '')})
    for x in (88,70,100):
        R.tap(x,27)
        if until(rows,40,1): break
    r=rows(); b.add(still(6),'the small list'); print(r,[x.name for x in names() if x.name][:20]); says(len(r)>1,'the small list opens out of the bar',r)
    if r:
        n=next(x for x in names() if (x.name or '').startswith(r[0])); drag(n.l/3+40,n.y,n.l/3+300,n.y,300,60); ok=until(lambda: r[0] not in rows(),40); time.sleep(1.5); b.add(still(6),'after the swipe'); w=rows(); says(ok and len(w)==len(r)-1,'new swipe: one goes and the others stay',f'{r} → {w}')
    b.save(); home()
def light():
    """The sensor of this phone is told how light it is; the screen has to follow."""
    b=Sheet('d-light',6); adb=lambda v: subprocess.run(ADB+['emu','sensor','set','light',str(v)],capture_output=True); br=lambda: int(float(g('screen_brightness','system') or 0)); mode=lambda: g('screen_brightness_mode','system')
    adb(300); home(); controls(); n=tile('Auto brightness')
    if not n: drag(180,600,180,260,450,150); time.sleep(1); n=tile('Auto brightness')
    if not n:
        # A new phone may not have the button in its Control Center: it is added there, as the owner would (Settings › Buttons).
        from cc2 import first as cc_first
        cc_first(); go_to('Control Center','Buttons'); a=scroll_to('Add Auto brightness'); a and press('Add Auto brightness'); time.sleep(1); home(); controls(); n=tile('Auto brightness')
        if not n: drag(180,600,180,260,450,150); time.sleep(1); n=tile('Auto brightness')
    print('tile',n,'mode',mode(),'now',br())
    if n and not n.on: R.tap(n.x,n.y); time.sleep(3)
    b.add(still(6),'Auto brightness'); home(); v={}
    for name,lux in (('room',300),('dark room',2),('day',2500),('night',0),('room again',300),('sun',40000)):
        adb(lux); was=-1; t=time.time()
        while time.time()-t<100:
            time.sleep(8); now=br()
            if now==was and time.time()-t>30: break
            was=now
        v[name]=(br(),mode()); print(name,lux,'lux →',v[name],f'{time.time()-t:.0f}s',flush=True); b.add(look(),f'{name} {v[name][0]}')
    a={k:x[0] for k,x in v.items()}; says(a['night']<=a['dark room']<a['room']<a['day'] and a['room again']>a['night'] and (a['sun']>=a['day'] or v['sun'][1]=='1'),'new light: the screen follows the light',v); adb(300); b.save()
if __name__=='__main__': main(dict(row=row,swipe=swipe,light=light))
