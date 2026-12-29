# Centres pulled over one of the launcher's own pages, and what was said of the blur: blurlog.py rounds
from t_fix import *
sh('wm logging enable-text WM_DEBUG_DIMMER'); goto(); bad=0
for k in range(int(sys.argv[1])):
    sh('logcat -b all -c'); x=(200/3,880/3)[k%2]; move(x,200,500,x,2); up(); t=time.time(); front('PanelActivity'); still(20,3); time.sleep(2)
    l=sh("dumpsys SurfaceFlinger | grep -oE 'backgroundBlurRadius=[0-9]+' | sort -u") or 'none'; good='108' in l; bad+=not good
    print('PASS' if good else 'FAIL',k,'notes' if k%2==0 else 'controls',f'{time.time()-t:.0f}s','layer',l,'window',blurs(),flush=True)
    if not good or k<2: print('\n'.join(re.sub(r'host=.*?@0x\w+','',v)[6:230] for v in sh("logcat -b all -d -v time | grep -E 'Dimmer|Dim animation|Dim |PhoneThemes|wm_on_(create|resume)|START u0'").splitlines()),flush=True)
    sh('input keyevent KEYCODE_BACK'); time.sleep(4); still(12,1.5)
print('bad',bad)
