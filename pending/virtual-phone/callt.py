# callt.py part…: the Phone app, a call that comes and one that goes, the pill in a call, missed calls, a ringing alarm.
from lockt import *
import socket
PORT=int(os.environ.get('ANDROID_SERIAL','emulator-5556')[-4:])
def con(*cmds):
    """The emulator's own console: gsm call 5550001, gsm accept …"""
    s=socket.create_connection(('127.0.0.1',PORT),5); s.settimeout(20); time.sleep(.1); s.recv(4096); t=open(os.path.expanduser('~/.emulator_console_auth_token')).read().strip(); out=[]
    for c in ('auth '+t,)+cmds:
        s.sendall((c+'\n').encode()); r=b''
        while not (r.rstrip().endswith(b'OK') or b'KO' in r): r+=s.recv(65536)
        out.append(r.decode(errors='replace').strip())
    s.close(); return out[1:]
def role(): return sh('cmd role get-role-holders android.app.role.DIALER')
# The theme is the phone app of this phone: only then are the calls its own.
if 'phonethemes' not in role(): print('phone app before:',role(),sh('cmd role add-role-holder --user 0 android.app.role.DIALER com.phonethemes.launcher 2>&1'),'now:',role())
def tabs():
    """Every tab of the Phone app, its search, a contact of one's own, its settings."""
    b=Sheet('f-tabs',12); home(); print('dialer role:',role()); press('Phone'); n=wait(['Keypad','Recents','~[Dd]efault','Unlock'],60); time.sleep(2); b.add(still(12),'opened'); print(top(),[x.name for x in names() if x.name][:20])
    for t in ('Favourites','Recents','Contacts','Keypad'):
        if not find(t): says(False,'tab '+t,[x.name for x in names() if x.can][:12]); continue
        press(t); time.sleep(1.5); b.add(still(6),t)
    says(find('5') and find('0'),'the keypad is there'); [press(d) for d in '5550001' if find(d)]; time.sleep(1); b.add(still(6),'a number typed'); print([x.name for x in names() if x.name][:24]); b.save()
def person():
    b=Sheet('f-person',10); home(); press('Phone'); wait('Contacts',60); press('Contacts'); time.sleep(1.5); press('New contact'); time.sleep(2.5); b.add(still(8),'New contact'); print([(x.name,x.flags) for x in names() if x.name][:24]); e=[x for x in names() if 'e' in x.flags]; R.tap(e[0].x,e[0].y); time.sleep(1); sh('input text Asha'); time.sleep(.8); b.add(still(6),'a name'); k=find('~[Aa]dd phone'); k and (R.tap(k.x,k.y),time.sleep(1.2)); e=[x for x in names() if 'e' in x.flags and re.search('[Pp]hone|number|mobile',x.name)]; print(e)
    if e: R.tap(e[-1].x,e[-1].y); time.sleep(1); sh('input text 5550001')
    time.sleep(1); b.add(still(6),'a number'); press('Done'); time.sleep(4); b.add(still(8),'saved'); print([x.name for x in names() if x.name][:16]); find('Back') and press('Back'); time.sleep(1.5); ok=wait('~Asha',15); b.add(still(6),'the list'); says(ok,'a new contact is saved and listed'); b.save()
def incall(): return 'InCall' in top() or 'incall' in top().lower()
def comes(num='5550001',b=None):
    print(con(f'gsm call {num}')); ok=until(lambda: incall() or 'ncoming' in ' '.join(x.name for x in names()),60,.5); until(lambda: any(x.name in ('Accept','Answer','Decline') or 'ncoming' in x.name for x in names()),90,2); return ok
def incoming():
    """It rings with the screen on: accepted, muted, speaker, keypad, held, ended; and what the pill and the Notification Center show."""
    b=Sheet('f-in',14); home(); ok=comes(); time.sleep(2.5); b.add(look(),'it rings'); ns=[x.name for x in names() if x.name]; print(top(),ns[:30]); says(ok and any(x in ns for x in ('Accept','Answer')),'a call that comes shows its page or its card',top())
    if not incall():
        n=find('~Open the call|Incoming call'); n and (R.tap(n.x,n.y),time.sleep(3)); b.add(look(),'opened'); print(top())
    a=find('Accept') or find('Answer'); a and R.tap(a.x,a.y); ok=wait('Mute',120); time.sleep(2); b.add(look(),'accepted'); says(ok,'accepted: the call screen',[x.name for x in names() if x.name][:24])
    for n in ('Mute','Speaker','Hold'):
        x=find(n); 
        if x: R.tap(x.x,x.y); time.sleep(1.5); y=find(n) or find('Resume'); print('  ',n,x.flags,'→',y and (y.name,y.flags)); b.add(look(),n)
    find('Resume') and press('Resume'); time.sleep(1.5); find('Keypad') and press('Keypad'); time.sleep(1.2); b.add(look(),'Keypad'); says(find('5') and find('Hide keypad'),'its keypad'); find('Hide keypad') and press('Hide keypad'); time.sleep(1); find('Notes') and press('Notes'); time.sleep(1.5); b.add(look(),'Notes'); find('Close') and press('Close'); time.sleep(1)
    go_home(); time.sleep(3); im=still(10); b.add(im,'home: the pill has the call'); print('[small]',top()); r=[x.name for x in names() if x.name][:10]; tap(180,24); time.sleep(3); b.add(still(8),'a tap on the pill'); print([x.name for x in names() if x.name][:14]); tap(180,600); time.sleep(1.5)
    notes(); time.sleep(1); b.add(still(8),'Notification Center in a call'); n=wait('~Return to the call',60); print([x.name for x in names() if x.name][:14]); n and (R.tap(n.x,n.y),time.sleep(3)); says(n and incall(),'its card leads back to the call',top()); b.add(look(),'back in the call')
    e=find('End'); e and R.tap(e.x,e.y); ok=until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),30); time.sleep(2.5); b.add(look(),'ended'); says(ok,'End ends it',[x.name for x in names() if x.name][:14]); c=find('Close'); time.sleep(6); b.add(look(),'6 s later'); print(top()); c and find('Close') and press('Close'); time.sleep(2); home(); b.add(still(8),'home'); b.save()
def declined():
    b=Sheet('f-declined',6); home(); comes('5550002'); time.sleep(2); b.add(look(),'it rings'); n=find('Decline'); n and R.tap(n.x,n.y); ok=until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),30); time.sleep(2); b.add(look(),'declined'); says(n and ok,'Decline ends the ringing'); home(); b.save()
def locked():
    """It rings while the phone is locked: over the lock screen, accepted there, ended, and the theme's lock screen is there again (never Android's own)."""
    b=Sheet('f-locked',10); home(); off_on(); ours(); time.sleep(2); sh('input keyevent KEYCODE_SLEEP'); time.sleep(4); ok=comes('5550003'); time.sleep(3); b.add(look(),'it rings, locked'); ns=[x.name for x in names() if x.name]; print(top(),ns[:20]); says(ok and incall(),'over the lock screen',top()); a=find('Answer') or find('Accept') or find('~[Ss]lide')
    if a:
        if a.r-a.l>150*D: put(a.l/D+30,a.y); move(a.r/D-10,a.y,700); up()
        else: R.tap(a.x,a.y)
    ok=wait('Mute',120); time.sleep(2); b.add(look(),'answered'); says(ok,'answered while locked',[x.name for x in names() if x.name][:20]); con('gsm cancel 5550003'); until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),30); t=time.time(); r=[]
    while time.time()-t<12: r.append((top(),look())); time.sleep(.6)
    seen=[]; [seen.append(x) for x,_ in r if not seen or seen[-1]!=x]; print('after the call:',seen); [b.add(im,x.split('/')[-1][-22:]) for x,im in r[::4]]; says(ours(30),'after it the theme’s lock screen is there again',top()); b.save(); sh('wm dismiss-keyguard'); time.sleep(2); home()
def missed():
    b=Sheet('f-missed',6); sh('cmd notification cancel_all 2>/dev/null'); home(); con('gsm call 5550004'); time.sleep(9); b.add(look(),'it rings'); con('gsm cancel 5550004'); time.sleep(8); notes(); time.sleep(1); b.add(still(8),'Notification Center'); l=[x.name for x in names() if re.search('[Mm]issed',x.name)]; print(l); recs=sh("dumpsys -t 60 notification | grep -oE 'NotificationRecord\\(0x[0-9a-f]+: pkg=[^ ]+ user=[^ ]+ id=-?[0-9]+' | sort -u"); print(recs); says(len([x for x in l])>=1,'a missed call stands there'); home(); b.save()
def goes():
    """A call out of the keypad."""
    b=Sheet('f-out',8); home(); press('Phone'); wait('Keypad',60); press('Keypad'); time.sleep(1.2); [press(d) for d in '5550005']; time.sleep(.6); n=find('Call') or find('~^Call'); print(n); R.tap(n.x,n.y); ok=until(incall,40); time.sleep(3); b.add(look(),'calling'); print(top(),[x.name for x in names() if x.name][:20]); says(ok,'a call goes out',top()); con('gsm accept 5550005'); time.sleep(4); b.add(look(),'answered'); e=find('End'); e and R.tap(e.x,e.y); until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),30); time.sleep(3); b.add(look(),'ended'); home(); press('Phone'); wait('Recents',40); press('Recents'); time.sleep(2.5); b.add(still(8),'Recents'); l=[x.name for x in names() if '555' in x.name or 'Asha' in x.name]; says(len(l)>=2,'the calls stand in Recents',l[:8]); b.save(); home()
def alarm():
    """The phone's own Clock rings (a timer that runs out): the theme's card comes by itself, it stands in the Notification Center and in the pill; Stop ends it."""
    b=Sheet('f-alarm',9); home(); sh('logcat -c'); sh('am start -a android.intent.action.SET_TIMER --ei android.intent.extra.alarm.LENGTH 25 --ez android.intent.extra.alarm.SKIP_UI true --es android.intent.extra.alarm.MESSAGE Tea >/dev/null 2>&1'); time.sleep(5); home(); b.add(look(),'the timer runs'); t=time.time()
    ok=until(lambda: black(look())>40,90,1); print(f'  after {time.time()-t:.0f}s'); time.sleep(1.5); b.add(look(),'it rings'); print([x.name for x in names() if x.name][:16],log('Pill: .*clock',5)); says(ok,'a ringing alarm opens its card by itself')
    tap(180,640); time.sleep(2); b.add(look(),'a tap beside it'); notes(); wait('~Tea|[Tt]imer|Time.s up',40); time.sleep(1); b.add(still(8),'Notification Center'); l=[x.name for x in names() if re.search("[Tt]imer|Time.s up|Tea|larm",x.name)]; says(l,'and stands in the Notification Center',l[:6]); home(); time.sleep(2); tap(180,24); time.sleep(2.5); b.add(look(),'the pill, opened'); n=find('Stop') or find('~^(Stop|Dismiss|Reset)'); print(n); n and R.tap(n.x,n.y); time.sleep(3); b.add(look(),'Stop pressed'); r=sh('dumpsys -t 60 notification | grep -c "pkg=com.google.android.deskclock"'); ok=until(lambda: black(look())<41,20,1); says(n and ok,'Stop ends it',r); b.save()
PARTS.update(tabs=tabs,person=person,incoming=incoming,declined=declined,locked=locked,missed=missed,goes=goes,alarm=alarm)
if __name__=='__main__': main(PARTS)
