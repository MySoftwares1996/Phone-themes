"""The Control Center pulled down and at once swiped up (the random test's "centre c 0.2s up", which stayed open twice on
2 Jan): does it close, and does Back close it when it does not. t_centreup.py many"""
import os,subprocess,time,sys,re
S=os.environ['S']; A=S+'/sdk/platform-tools/adb'; T=time.time()
def sh(c,t=60):
    try: return subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def says(ok,what,more=''): print(f'{time.time()-T:5.0f}s','PASS' if ok else 'FAIL',what,more,flush=True); return ok
def top():
    m=re.search(r'(?:mResumedActivity|topResumedActivity)[^\n]*?([a-z0-9.]+/[A-Za-z0-9.$]+)',sh('dumpsys activity activities')); return m.group(1) if m else '?'
def gone(most):
    for k in range(int(most/0.5)):
        if 'PanelActivity' not in top(): return True
        time.sleep(0.5)
    return False
def many():
    stuck=0; back=0
    for i in range(20):
        sh('input keyevent KEYCODE_HOME'); time.sleep(3); sh('logcat -c')
        sh('input swipe 880 6 880 600 1000'); time.sleep(0.2); sh('input swipe 540 2250 540 900 1100')
        if gone(6): continue
        stuck+=1; print(f'  #{i} still open 6 s after the swipe up',flush=True)
        print(sh("logcat -d | grep -E 'PhoneThemes|ReactNativeJS|ActivityTaskManager|wm_|PanelActivity' | grep -vE 'Status bar: (solid|clear)' | tail -40"),flush=True)
        sh('input keyevent KEYCODE_BACK')
        if gone(4): print(f'  #{i} closed by Back',flush=True); continue
        back+=1; print(f'  #{i} still open after Back',flush=True)
        print(sh("logcat -d | grep -E 'PhoneThemes|ReactNativeJS|PanelActivity' | tail -12"),flush=True)
        sh('input keyevent KEYCODE_BACK')
        print(f'  #{i} '+('closed by a second Back' if gone(4) else 'still open after two Backs'),flush=True)
        print(sh("logcat -d | grep -E 'ReactNativeJS|PanelActivity' | tail -8"),flush=True)
        sh('input keyevent KEYCODE_HOME'); time.sleep(2)
    says(back==0,'the Control Center pulled down and swiped up at once: Back closes it where the swipe did not',f'{stuck} of 20 stayed open after the swipe, {back} after one Back')
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}')
    print('done',flush=True)
