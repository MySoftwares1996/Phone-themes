# small.py: every widget on very full home screens, pictures to be looked at. The layout is written into the app's own store and put back at the end.
import html, json, subprocess
from w1 import *
F=f'/data/data/{P}/shared_prefs/launcher_kit.xml'
def lay(value):
    """Another layout, as after a start of the app."""
    sh(f'am force-stop {P}'); time.sleep(2); s=sh(f'cat {F}',60); n=re.sub(r'(name="setting:homeWidgets">)[^<]*(<)',lambda m: m.group(1)+html.escape(json.dumps(value,separators=(',',':')),quote=True)+m.group(2),s); assert n.startswith('<?xml') and n.rstrip().endswith('</map>'),n[:80]
    open(S+'/kit-new.xml','w').write(n); subprocess.run(ADB+['push',S+'/kit-new.xml','/data/local/tmp/kit-new.xml'],capture_output=True); sh(f'cat /data/local/tmp/kit-new.xml > {F}'); print(subprocess.run(['bash',S+'/on.sh'],capture_output=True,text=True).stdout[-60:]); go_home(); until(lambda: 'MainActivity' in top(),60); time.sleep(20)
def small():
    b=Sheet('w-small',6); was=kept('homeWidgets'); by={}
    for w in was: by.setdefault(w['type'],[]).append(w)
    def one(t,size,page):
        w=dict(by[t].pop(0)) if by.get(t) else dict(id='t'+t+size,type=t); w['size']=size; w['page']=page; w.pop('step',None); return w
    full=[('weather','small'),('calendar','small'),('music','small'),('battery','small'),('suggested','small'),('clock','small'),('notes','small'),('weight','small'),('worldclock','small'),('favourites','small'),('countdown','small'),('steps','small'),('money','small'),('photos','small')]
    wide=[('weather','medium'),('calendar','medium'),('music','medium'),('battery','medium'),('worldclock','medium'),('calls','medium')]
    rest=[('notes','medium'),('weight','medium'),('steps','medium'),('suggested','medium'),('favourites','medium'),('countdown','medium')]
    try:
        lay([one(t,s,p) for p,l in enumerate((full,wide,rest)) for t,s in l]); print(where())
        for p,l in enumerate((full,wide,rest)):
            im=still(25,2); b.add(im,f'{len(l)} widgets'); im.save(f'{S}/snap/w-small-{p}.png'); print(p,where()); [print('   ',x) for x in names() if x.name and x.b<2300]
            if p<2: drag(310,430,50,430,300,60); time.sleep(6)
        ok=sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"); says(ok.strip() in ('','0'),'every widget on very full home screens: no crash; the pictures are to be looked at',ok)
    finally: lay(was); b.add(still(20),'as before'); says(kept('homeWidgets')==was,'its own home screens are back'); b.save()
if __name__=='__main__': small(); print('done',FAILS)
