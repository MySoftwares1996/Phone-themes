# settle.py: after a start or a new version: waits until the theme's home screen is there, answers quickly, and no call rings any more.
from callt import *
import time
def main_():
    t0=time.time(); good=0
    if 'mCallState=0' not in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'): con('gsm list'); sh('cmd telecom cleanup-stuck-calls')
    sh('am force-stop com.google.android.deskclock'); sh('cmd statusbar collapse'); sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard')
    bad=0
    while time.time()-t0<1500 and good<3:
        # Android's own pages are put away, so that the theme's home screen is what is read (owner's rule: only the theme's screens).
        # Its notification panel left down over the home screen (GitHub, 2 Jan), a keyguard come back, a "not responding" box.
        sh('cmd statusbar collapse; wm dismiss-keyguard')
        if 'Application Not Responding' in sh('dumpsys window | grep -m1 mCurrentFocus'): sh('input keyevent KEYCODE_BACK'); print('a "not responding" box put away',flush=True)
        if bad>=6: sh('am force-stop com.phonethemes.launcher; am start -a android.intent.action.MAIN -c android.intent.category.HOME -n com.phonethemes.launcher/.MainActivity'); print('the theme started again',flush=True); bad=0; time.sleep(20)
        sh('input keyevent KEYCODE_HOME'); time.sleep(4); t=time.time(); ns=[x.name for x in names() if x.name]; took=time.time()-t; load=float((sh('cat /proc/loadavg') or '99').split()[0]); ok='Phone' in ns and 'Search' in ' '.join(ns) and took<6 and load<9; good=good+1 if ok else 0; bad=0 if ok else bad+1; print(f'{time.time()-t0:5.0f}s read in {took:.1f}s',ok,ns[:6],flush=True); time.sleep(4)
    says(good>=3,'the phone has settled',f'{time.time()-t0:.0f}s')
main_(); print('done')
