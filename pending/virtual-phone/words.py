# words.py name: whether the words of the bar are black on the screen now, and what is behind them. For a phone 1080 wide.
import subprocess, struct, sys, os
S=os.environ['S']; A=[S+'/sdk/platform-tools/adb','-s',os.environ.get('ANDROID_SERIAL','emulator-5554')]
def shot():
    d=subprocess.run(A+['exec-out','screencap'],capture_output=True,timeout=60).stdout
    w,h=struct.unpack('<2I',d[:8]); return w,h,d[16:]
def look(name=None):
    from PIL import Image
    w,h,d=shot(); im=Image.frombytes('RGBA',(w,h),d[:w*h*4]).convert('RGB')
    top=im.crop((40,30,200,110)).convert('L'); v=sorted(top.getdata()); n=len(v)
    base=v[n//2]; dark=sum(1 for x in v if x<base-45)/n; lite=sum(1 for x in v if x>base+45)/n
    if name: im.crop((0,0,w,260)).save(f'{S}/snap/{name}.png')
    front=subprocess.run(A+['shell','dumpsys activity activities | grep -m1 topResumedActivity'],capture_output=True,text=True,timeout=60).stdout.strip().split('/')[-1].split()[0]
    return ('BLACK' if dark>lite else 'white'),base,round(dark,3),round(lite,3),front
if __name__=='__main__': print(*look(sys.argv[1] if len(sys.argv)>1 else None))
