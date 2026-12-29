"""cn.py name side step…: like cc.py, for either centre: side = notes | controls; steps tap, back, swipe, hold:x:y:label:wait and flick:x0:y0:x1:y1:ms:label:wait (dp)."""
import os,sys,time,subprocess,struct
sys.path.insert(0,os.environ['S'])
import finger
from PIL import Image,ImageDraw
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'
def sh(c): return subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'shell',c],capture_output=True,text=True,timeout=90).stdout.strip()
out=[]; t0=time.time()
def shot(name):
    d=subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'exec-out','screencap'],capture_output=True,timeout=90).stdout
    w,h,_,_=struct.unpack('<4I',d[:16]); im=Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB').resize((w//3,h//3)); ImageDraw.Draw(im).text((8,768),f'{name} {time.time()-t0:.0f}s',fill='yellow',font_size=18); out.append(im)
name,side,*steps=sys.argv[1:]
sh(f"logcat -c; input keyevent KEYCODE_HOME; sleep 2; input swipe {200 if side=='notes' else 880} 6 {200 if side=='notes' else 880} 600 1000; sleep 20"); shot('open')
for s in steps:
    k,*a=s.split(':')
    if k=='tap': sh(f'input tap {int(a[0])*3} {int(a[1])*3}'); a=a[2:]
    elif k=='hold': sh(f'input swipe {int(a[0])*3} {int(a[1])*3} {int(a[0])*3} {int(a[1])*3} 1500'); a=a[2:]
    elif k=='back': sh('input keyevent KEYCODE_BACK')
    elif k=='swipe': finger.swipe(*[int(v)*3 for v in a[:4]],400); a=a[4:]
    elif k=='flick': finger.swipe(*[int(v)*3 for v in a[:4]],int(a[4])); a=a[5:]
    time.sleep(float(a[1])); shot(a[0])
n=5; o=Image.new('RGB',(n*366,((len(out)-1)//n+1)*797),'white')
for i,im in enumerate(out): o.paste(im,((i%n)*366,(i//n)*797))
o.save(f'{S}/snap/{name}.png'); print(sh("logcat -d -s ReactNativeJS:W AndroidRuntime PhoneThemes | tail -8"))
