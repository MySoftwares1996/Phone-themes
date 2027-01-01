"""startm.py [times]: how long the app's own start takes, from its first line of JavaScript to the home screen's first picture. For builds of after-start.sh only."""
import subprocess,sys,os,time,re
A=[os.environ['S']+'/sdk/platform-tools/adb','-s',os.environ['ANDROID_SERIAL'],'shell']
sh=lambda c,t=120: subprocess.run(A+[c],capture_output=True,text=True,timeout=t).stdout
all_=[]
for i in range(int(sys.argv[1]) if len(sys.argv)>1 else 4):
    sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; am force-stop com.phonethemes.launcher; sleep 8; logcat -c; input keyevent KEYCODE_HOME')
    got=None
    for _ in range(100):
        m=re.search(r'HOMEUP (\d+)',sh('logcat -d -s ReactNativeJS:*'))
        if m: got=int(m[1]); break
        time.sleep(3)
    print('start',i+1,got,'ms',flush=True); all_.append(got or 0); time.sleep(40)
print('done',sorted(all_))
