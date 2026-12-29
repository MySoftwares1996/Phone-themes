# The battery at given charges, on Home: batt.py 15 15c 16 …   (c after the number: charging). Always said to be plugged in:
# this Android's own low-battery warning is broken (its SystemUI ends and the screen is black for a minute).
from t_fix import *
b=Strips('batt',4,150); sh('input keyevent KEYCODE_WAKEUP'); home()
for a in sys.argv[1:]:
    n=int(a.rstrip('c')); c=a.endswith('c')
    sh(f"dumpsys battery set level {n}; dumpsys battery set ac 1; dumpsys battery set status {2 if c else 3}; input keyevent KEYCODE_WAKEUP"); time.sleep(5)
    im=still(15,2.5); b.add(a,im); print(a,sh('dumpsys power | grep -m1 mWakefulness='),flush=True)
sh('dumpsys battery set level 100; dumpsys battery set ac 1; dumpsys battery set status 5'); b.save()
