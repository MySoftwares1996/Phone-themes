"""The Notification Center's movements one after another, a picture after each: open, one off, clear all, over to the Control Center, back, Back."""
import os,sys,time,subprocess,struct
sys.path.insert(0,os.environ['S'])
import finger
from PIL import Image,ImageDraw
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'
def sh(c): return subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'shell',c],capture_output=True,text=True,timeout=90).stdout.strip()
out=[]; t0=time.time()
def shot(name):
    d=subprocess.run([A,'-s',os.environ.get('ANDROID_SERIAL','emulator-5554'),'exec-out','screencap'],capture_output=True,timeout=90).stdout
    w,h,_,_=struct.unpack('<4I',d[:16]); im=Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB').resize((w//3,h//3)); ImageDraw.Draw(im).text((8,770),f'{name} {time.time()-t0:.0f}s',fill='yellow',font_size=18); out.append(im)
sh('logcat -c; input keyevent KEYCODE_HOME; sleep 1; input swipe 200 6 200 600 1000; sleep 22'); shot('open')
finger.swipe(300,860,900,870,350); time.sleep(1); shot('off'); time.sleep(4); shot('after off')
sh('input tap 948 678'); time.sleep(.6); shot('clear all'); time.sleep(5); shot('all clear')
finger.swipe(900,1500,240,1500,400); time.sleep(.5); shot('to controls'); time.sleep(6); shot('controls')
finger.swipe(240,1900,900,1900,400); time.sleep(6); shot('back to notes')
sh('input keyevent KEYCODE_BACK'); time.sleep(.3); shot('Back'); time.sleep(4); shot('home')
o=Image.new('RGB',(sum(i.width+6 for i in out[:5]),2*out[0].height+6),'white')
for k,i in enumerate(out): o.paste(i,((k%5)*(i.width+6),(k//5)*(i.height+6)))
o.save(S+'/snap/'+sys.argv[1]+'.png')
print(sh("dumpsys notification --noredact | grep 'NotificationRecord(' | cut -c1-110; logcat -d -s PhoneThemes ReactNativeJS AndroidRuntime | tail -12"))
