"""The same app twice (a second account in a clone profile): each with its own card, both open one after the other and side by side. t_copy.py part…"""
from t_rec import *
B='com.example.pillbox'; Q=f'{B}/.Front'
def user():
    """The clone profile's number, made if it is not there."""
    m=re.search(r'UserInfo\{(\d+):clone:',sh('pm list users'))
    if not m: print(sh('pm create-user --profileOf 0 --user-type android.os.usertype.profile.CLONE clone')); m=re.search(r'UserInfo\{(\d+):clone:',sh('pm list users'))
    return m.group(1)
def copy():
    """A clone profile with the two test apps in it, as a phone's App Cloner makes it."""
    global U; U=user(); print('profile',U,sh(f'am start-user -w {U}').strip()); print(sh(f'pm install-existing --user {U} {B}').strip()); print(sh('pm list users')); setup(); time.sleep(5)
    says(until(lambda: '1' in sh(f'pm list packages --user {U} {B} | grep -c {B}')),'the copy is there')
def begin(u): sh(f'cmd activity start-activity --user {u} -n {Q} >/dev/null'); front(B); time.sleep(6)
def ofuser():
    """The app in front and whose copy it is: 'u0 com…'."""
    m=re.search(r'topResumedActivity=ActivityRecord\{\S+ (u\d+) (\S+)',sh('dumpsys -t 60 activity activities')); return m.group(1)+' '+m.group(2) if m else ''
def lean():
    """The second account without the heavy apps that came along with it: they start again and again and choke this phone. Only this test phone, only its second account."""
    U=user(); sh(f"for p in $(pm list packages -e --user {U} | cut -d: -f2 | grep -E 'com.google.android.(apps|gm|youtube|googlequicksearchbox|calendar|dialer|contacts|documentsui|videos|as|tts|ext.services|settings.intelligence)|com.android.(chrome|managedprovisioning|imsserviceentitlement|cellbroadcast|traceur|dreams|wallpaper)' | grep -v nexuslauncher); do pm disable-user --user {U} $p >/dev/null 2>&1; done",170); print('left',sh(f'pm list packages -e --user {U} | wc -l').strip())
def cards2():
    """Both used: two cards, the later one first, and each opens its own."""
    global U; U=user(); b=Sheet('copy-cards',8); begin(0); b.add(look(),'the first one'); home(); time.sleep(3); begin(U); b.add(look(),'the copy'); home(); time.sleep(3)
    im=edge(); b.add(im,'recent apps'); drag(X-60,MID,X+190,MID,200); time.sleep(3); b.add(look(),'one further'); said('recents|Copies|copy',8); drag(X+60,MID,X-190,MID,200); time.sleep(3)
    tap(X,MID); until(lambda: not ours()); time.sleep(4); t=ofuser(); b.add(look(),'its card'); says(t.startswith(f'u{U} {B}'),'the front card opens the copy, which was used last',t)
    im=edge0(); b.add(im,'recent apps out of the copy'); drag(X-60,MID,X+190,MID,200); time.sleep(3); b.add(look(),'one further'); tap(X,MID); until(lambda: not ours()); time.sleep(4); t=ofuser(); b.add(look(),'the other card'); says(t.startswith(f'u0 {B}'),'out of the copy, the next card opens the first one',t)
    im=edge0(); b.add(im,'recent apps out of the first one'); drag(X-60,MID,X+190,MID,200); time.sleep(3); tap(X,MID); until(lambda: not ours()); time.sleep(4); t=ofuser(); b.add(look(),'and back'); says(t.startswith(f'u{U} {B}'),'and back to the copy',t); b.save(); home()
def edge0():
    """The list out of the app that is in front."""
    for n in range(3):
        note('out of the app'); up_hold(); time.sleep(5); up(); im=opened()
        if ours(): return im
        said('recents',4)
    return im
def alive(u): return sh(f"ps -A -o USER,NAME | grep -c 'u{u}_.*{B}$'").strip()!='0'
def close1():
    """Closed one at a time: the other stays in the list."""
    global U; U=user(); b=Sheet('copy-close',6); begin(0); home(); time.sleep(3); begin(U); home(); time.sleep(3); im=edge(); b.add(im,'both'); c0=dict(listed('recentsClosedAt') or {}); move(X,MID-150,450,X,MID+100); time.sleep(1); up()
    new=until(lambda: [k for k,v in (listed('recentsClosedAt') or {}).items() if v!=c0.get(k)]) or []; time.sleep(3); b.add(look(),'the copy closed'); says(new==[f'{B}@{serial()}'] ,'only the copy is closed',new)
    tap(X,MID); until(lambda: not ours()); time.sleep(4); t=ofuser(); b.add(look(),'the card left'); says(t.startswith(f'u0 {B}'),'the first one is still there and opens',t); b.save(); home()
def serial(): m=re.search(rf'UserInfo\{{{U}:clone[^\n]*\}}[\s\S]*?serialNo=(\d+)',sh('dumpsys -t 60 user')); return m.group(1) if m else U
def both():
    """The two copies side by side, by way of Split View."""
    global U; U=user(); b=Sheet('copy-both',6); begin(0); home(); time.sleep(3); begin(U); home(); time.sleep(3); edge(); a=look(); tap(X+CW/2-14,TOPY-32); m=b.add(still(before=a),'menu'); tap(X,menu_top(m)+8+50+25); b.add(still(),'choose'); tap(X,MID); print(until(lambda: int(sh("dumpsys -t 60 activity activities | grep -c 'mode=multi-window'").strip() or 0)>1,60)); time.sleep(8); b.add(look(),'the two'); print(log('recents',20,240))
    l=sh(f"dumpsys -t 60 activity activities | grep -E 'ActivityRecord.*{B}' | grep -oE 'u[0-9]+ {B}' | sort -u"); vis=sh(f"dumpsys -t 60 window visible-apps | grep -oE 'u[0-9]+ {B}' | sort -u"); says(f'u{U} ' in vis and 'u0 ' in vis,'the first one and the copy side by side',vis.split()); b.save(); home()
def notes():
    """A notification of each: two apps in the bar and in the Notification Center, and each opens its own."""
    global U; U=user(); b=Sheet('copy-notes',6)
    for u in (0,U): sh(f"cmd activity start-foreground-service --user {u} -n {B}/.Box --es do live --es n 1 >/dev/null 2>&1"); time.sleep(4)
    time.sleep(8); b.add(look(),'the bar'); sh("cmd activity start-activity -n com.phonethemes.launcher/expo.modules.launcherkit.PanelActivity --es panel notifications >/dev/null 2>&1"); time.sleep(12); b.add(look(),'Notification Center'); b.save(); home()
def library():
    """Both in the App Library; the copy's own App info."""
    b=Sheet('copy-info',4); sh(f'logcat -c'); home(); b.add(look(),'home'); b.save()
def clean():
    for u in (0,user()): sh(f'am force-stop --user {u} {B}')
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('==',p,flush=True)
        try: globals()[p]()
        except Exception as e: says(False,p,f'{type(e).__name__}: {e}'); up()
    print('done',flush=True)
