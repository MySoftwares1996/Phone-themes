# held.py: Settings opened by a hold, the first time after a start and once more; how long each takes. One hold only, and patience.
from t_new import *
for i in range(3):
    if i==0: sh(f'am force-stop {P}; sleep 6; input keyevent KEYCODE_HOME'); time.sleep(100)
    n=rested('Open Settings',60); print(n)
    if not n: print('no Open Settings'); shot(f'held-{i}'); continue
    t=time.time(); put(n.x,n.y); time.sleep(3.2); up(); g=wait('Search settings',150); print('time',i,round(time.time()-t-3.2,1),'s',bool(g),flush=True); shot(f'held-{ADB[2][-4:]}-{i}')
    home(); time.sleep(15)
print('done')
