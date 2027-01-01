# pmx.py enable|disable: Google's Messages on this test phone: without Google's services it posts a notification every two seconds and keeps the phone busy.
import subprocess,os,sys
print(subprocess.run([os.environ['S']+'/sdk/platform-tools/adb','shell',('pm enable ' if sys.argv[1]=='enable' else 'pm disable-user --user 0 ')+'com.google.android.apps.messaging'],capture_output=True,text=True).stdout); print('done')
