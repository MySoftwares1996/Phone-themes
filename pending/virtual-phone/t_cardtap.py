# try2.py: one card tapped after a swipe that the phone took; everything that Android and the theme say of that tap.
import os
from t_grab import *
TAGS=['InputDispatcherInboundEvent','InputDispatcherOutboundEvent','InputDispatcherInjection','InputDispatcherTouchOcclusion']
def loud(how): sh('; '.join(f'setprop log.tag.{t} {how}' for t in TAGS))
def said2(pat,n=60): print(sh(f"logcat -d -v time | grep -E '{pat}' | grep -v 'BAR asks' | cut -c7-260 | tail -{n}"),flush=True)
def ears(): print(sh("dumpsys -t 30 accessibility | grep -oE 'sendMotionEventsEnabled[a-z]*|Enabled features of.*|motionEventSources[^,]*|GenericMotion[^,]*' | sort | uniq -c; dumpsys -t 30 input | grep -A6 'TouchStates' | cut -c1-200"),flush=True)
grab(); ready('all'); used(); openapp(); b=Sheet('try2-'+SER[-1],9); hold_(b,'app, up and rest'); print('before',top(),ours()); ears()
for k,(x,y) in enumerate(((X,MID),(X,MID),(X,60))):
    sh('logcat -c'); loud('VERBOSE'); print('tap',k,x,y,flush=True); put(x,y); time.sleep(.06); put(x,y); time.sleep(.06); up(); r=film(b,f'tap {k}',most=14); loud('INFO'); print(top(),ours()); said2('Inbound|notifyMotion|PhoneThemesRecents|PhoneThemes:|ropp|START u0|TouchExplor|AccessibilityInput',45)
    if not ours(): print('opened by tap',k); break
b.save(); ungrab(); print('done',flush=True)
