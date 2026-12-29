"""way.py name: the bar's letters and colour on a walk through light and dark screens; one strip of the top of every picture."""
import os,sys,time,subprocess,struct
sys.path.insert(0,os.environ['S'])
import finger
from PIL import Image,ImageDraw
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'; P='com.phonethemes.launcher'
def sh(c): return subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'shell',c],capture_output=True,text=True,timeout=100).stdout.strip()
out=[]; t0=time.time()
def shot(name):
    d=subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'exec-out','screencap'],capture_output=True,timeout=90).stdout
    w,h,_,_=struct.unpack('<4I',d[:16]); im=Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB').crop((0,0,w,420))
    v=sorted(im.crop((40,30,200,110)).convert('L').getdata()); n=len(v); base=v[n//2]; dark=sum(x<base-45 for x in v)/n; lite=sum(x>base+45 for x in v)/n
    page=im.getpixel((12,150)); bar=im.getpixel((12,126)); front=sh('dumpsys activity activities | grep -m1 topResumedActivity').split('/')[-1].split(' ')[0]
    word='BLACK' if dark>lite else 'white'
    print(f'{time.time()-t0:4.0f} {name:28s} letters {word} on {base:3d}  bar {bar} page {page}  {front}',flush=True)
    im=im.resize((w//2,210)); ImageDraw.Draw(im).text((8,182),f'{name}: {word}',fill='red',font_size=20); out.append(im)
sh('logcat -c; input keyevent KEYCODE_HOME; sleep 6'); shot('home')
sh('am start -n com.android.settings/.Settings >/dev/null 2>&1; sleep 8'); shot('light app')
sh('input swipe 200 6 200 600 1000; sleep 14'); shot('notes over light app')
finger.swipe(540,2372,540,900,260); time.sleep(9); shot('home by gesture')
sh(f'am start -n {P}/com.mysoftwares.dialer.DialerActivity >/dev/null 2>&1; sleep 12'); shot('phone app')
sh('input swipe 880 6 880 600 1000; sleep 14'); shot('controls over phone app')
sh('input keyevent KEYCODE_BACK; sleep 7'); shot('phone app again')
finger.swipe(540,2372,540,900,260); time.sleep(9); shot('home by gesture 2')
sh('input swipe 540 1410 540 1410 1300; sleep 9'); shot('own settings')
sh('input swipe 880 6 880 600 1000; sleep 14'); shot('controls over settings')
sh('input keyevent KEYCODE_HOME; sleep 8'); shot('home by key')
o=Image.new('RGB',(2*546,((len(out)+1)//2)*216),'white')
for k,i in enumerate(out): o.paste(i,((k%2)*546,(k//2)*216))
o.save(S+'/snap/'+sys.argv[1]+'.png')
print(sh("logcat -d -s PhoneThemes AndroidRuntime | grep -E 'Bar|Status bar|FATAL' | cut -c1-150 | tail -30"))
