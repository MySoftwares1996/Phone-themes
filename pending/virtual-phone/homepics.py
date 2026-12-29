# Home after a message was tapped in the centre that lay over Home: wallpaper and icons there at once? homepics.py name [rounds]
from t_fix import *
name=sys.argv[1]; b=Sheet(name,8)
PLACES={'dock icon':(270,690,330,750),'suggestions':(205,350,325,460),'wallpaper':(20,480,340,640)}
def miss(im):
    r={}
    for k,(x0,y0,x1,y1) in PLACES.items():
        a,c=(p.crop((x0*3,y0*3,x1*3,y1*3)).convert('L').resize((60,60)) for p in (ref,im)); d=ImageChops.difference(a,c).tobytes(); r[k]=round(sum(d)/len(d))
    return r
def spread(im,x0,y0,x1,y1):
    c=im.crop((x0*3,y0*3,x1*3,y1*3)).convert('L').tobytes(); a=sum(c)/len(c); return (sum((v-a)**2 for v in c)/len(c))**.5
def full(im): return spread(im,20,558,340,562)>8 and spread(im,270,690,330,750)>25 and spread(im,205,350,325,460)>25
box('clear'); time.sleep(1); home(); t0=time.time()
while time.time()-t0<60 and not full(still(20,2)): time.sleep(1)
ref=still(20,3); b.add(ref,'home before'); print('home is complete' if full(ref) else 'home is NOT complete before the test')
for k in range(int(sys.argv[2]) if len(sys.argv)>2 else 1):
    box('plain'); time.sleep(2); move(66,200,500,66,3); up(); b.add(there(),'centre over Home'); tap(180,290); print('app',front('.Front')); time.sleep(6); b.add(look(),'app')
    sh('logcat -c; input keyevent KEYCODE_HOME'); t0=time.time(); first=None; r=[]
    while time.time()-t0<30:
        im=look(); m=miss(im); r.append((time.time()-t0,m,im)); ok=max(m.values())<6
        if ok and len(r)>3: break
    seen=[x for x in r if max(x[1].values())<90 and x[1]['wallpaper']<60]
    for t,m,im in [r[0]]+pick(seen,5)+[r[-1]]: b.add(im,f'{t:.1f}s '+' '.join(str(v) for v in m.values()))
    print('all there after' if max(r[-1][1].values())<6 else 'FAIL never there', f'{r[-1][0]:.1f}s',r[-1][1])
    print(sh("logcat -d -v time | grep -E 'unknown:|ReactNative|Fresco|DraweeEvent|PhoneThemes|OutOfMemory|ImagePipeline|Paused' | grep -v 'Status bar' | cut -c1-200 | tail -12"))
b.save()
