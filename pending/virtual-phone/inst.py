# inst.py apk…: puts small test apps on the phone of ANDROID_SERIAL.
import subprocess,sys,os
for a in sys.argv[1:]: print(a,subprocess.run([os.environ['S']+'/sdk/platform-tools/adb','install','--no-incremental','-r','-g',a],capture_output=True,text=True,timeout=300))
print('done')
