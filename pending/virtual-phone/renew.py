# A centre pulled down in the moment the one before it goes away (Back, then the pull): is one there at the end? renew.py gaps…
from t_fix import *
from t_ota2 import pull
home(); still(20,2); bad=0
for k,gap in enumerate(sys.argv[1:]):
    pull('notes' if k%2==0 else 'controls'); time.sleep(1); sh('logcat -b all -c')
    sh('input keyevent KEYCODE_BACK'); time.sleep(float(gap)); x=(200/3,880/3)[k%2]; move(x,200,500,x,2); up(); time.sleep(3); still(25,3)
    top=sh('dumpsys -t 60 activity activities | grep -m1 topResumed'); good='PanelActivity' in top; bad+=not good
    print('PASS' if good else 'FAIL','pulled again',gap,'s after Back:',top.split('/')[-1][:40],'layer',sh("dumpsys -t 60 SurfaceFlinger | grep -oE 'backgroundBlurRadius=[0-9]+' | sort -u") or 'none',flush=True)
    print('\n'.join(v[6:200] for v in sh("logcat -b all -d -v time | grep -E 'PhoneThemes|wm_(create|finish|destroy|relaunch|new_intent)|START u0' | grep -v 'Status bar'").splitlines()),flush=True)
    sh('input keyevent KEYCODE_HOME'); time.sleep(5); still(20,2)
print('bad',bad)
