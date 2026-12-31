"""wake.py: after a start of the virtual phone: waits until it is there, takes Android's own lock screen away, switches the apps on that the tests
need, and sees to it that the phone's own launcher is connected (without it neither its list of recent apps nor its gestures come)."""
from eyes import *
import subprocess
shown=lambda: re.search('phonethemes|NotificationShade|Launcher|Recents',sh('dumpsys -t 60 window displays 2>/dev/null | grep mCurrentFocus',70))
says(until(shown,1200,5),'the phone is up'); time.sleep(5)
print(sh('locksettings clear --old 1234 2>&1 | tail -1; locksettings set-disabled true; wm dismiss-keyguard; svc power stayon true; settings put system screen_off_timeout 86400000; getprop ro.hw_timeout_multiplier'),flush=True)
for p in ('com.google.android.apps.nexuslauncher','com.google.android.apps.messaging','com.android.chrome'): sh('pm enable '+p,60)
# Asked of Android itself: a question to the system screens keeps them busy for a minute on this slow phone.
tied=lambda: 'received=true' in sh('dumpsys -t 60 activity services com.google.android.apps.nexuslauncher | grep -A40 TouchInteractionService',60)
ok=until(tied,120,5)
if not ok: sh('kill $(pidof com.android.systemui)'); time.sleep(40); ok=until(tied,300,6)
says(ok,'the phone’s own launcher is connected'); sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME'); time.sleep(8)
says(until(lambda: 'MainActivity' in top(),120,2),'the home screen is in front',top())
