# barpeek.py: does Android's own status bar show through while a call runs in the pill, with its card closed and open?
from cc2 import *
def vis(): return sh("dumpsys window | grep -m3 -oE 'type=statusBars frame=[^ ]* visible=(true|false)' | sort | uniq -c | tr '\\n' ' '")
def watch(b,name,secs,every=1.0):
    t=time.time(); k=0
    while time.time()-t<secs:
        im=look(); v=vis(); k+=1; b.add(im,f'{name} {time.time()-t:.0f}s {"ANDROID BAR" if "true" in v else ""}'); print(f'{name} {time.time()-t:5.1f}s',v,flush=True); time.sleep(every)
def peek(what='call',k=3):
    b=Sheet('bar-'+what,10); box('clear'); home(); sh('logcat -c'); watch(b,'before',2)
    sh(f'cmd activity start-foreground-service -n com.example.pillbox/com.example.pillbox.Box --es do {what} --es n {k} >/dev/null 2>&1'); watch(b,'started',14); tap(180,24); watch(b,'tapped',12); tap(180,660); watch(b,'beside',10); b.save(); box('clear'); home()
    print(sh("logcat -d -v time -s PhoneThemes:V | cut -c7-170 | tail -40")); print(sh("dumpsys statusbar 2>/dev/null | grep -iE 'forceStatusBar|ongoingProcess|hasOngoing' | head"))
def forced(): return sh("dumpsys activity service com.android.systemui/.SystemUIService 2>/dev/null | grep -iE 'Active call|isCallAppVisible|mOngoingProcess|mForceStatusBar|statusBarSwipedAway|forciblyShown' | head -8; dumpsys window windows | grep -iE 'forciblyShown' | head -4")
def edge(im):
    """What stands in the strip above an open card: how many of its points differ from their neighbours to the left (Android's own small words do)."""
    a=im.crop((24,4,1056,20)).convert('L'); w,h=a.size; px=list(a.getdata()); return sum(abs(px[k]-px[k-1])>40 for k in range(1,w*h) if k%w)
def over(what='call',k=3,banner=False):
    """The large card is open while Android itself keeps its bar up (a call, a banner): nothing of that bar may be seen."""
    b=Sheet('bar-'+what+('-banner' if banner else ''),10); box('clear'); home(); r=[]
    sh(f'cmd activity start-foreground-service -n com.example.pillbox/com.example.pillbox.Box --es do {what} --es n {k} >/dev/null 2>&1'); time.sleep(9); tap(180,24); until(lambda: black(look())>40,20,.3); print(forced())
    if banner: sh("cmd activity start-foreground-service -n com.example.alarmclock/com.example.pillbox.Box --es do ring --es n 0 >/dev/null 2>&1")
    t=time.time()
    while time.time()-t<18: im=look(); r.append((round(time.time()-t,1),edge(im),black(im))); b.add(im,f'{r[-1]}'); time.sleep(.8)
    print(r); print(forced()); bad=[x for x in r if x[1]>12 and x[2]>30]; says(not bad,f'{what}{" and a banner" if banner else ""}: nothing of Android’s bar above the large card',bad); b.save(); box('clear'); box('clear',0,'alarmclock'); home()
if __name__=='__main__': main(dict(call=peek,play=lambda: peek('play',0),over=over,banner=lambda: over('timer',300,True)))
