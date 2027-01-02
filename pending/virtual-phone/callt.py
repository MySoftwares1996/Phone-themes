# callt.py part…: the Phone app, a call that comes and one that goes, the pill in a call, missed calls, a ringing alarm.
from lockt import *
import socket, sys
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
def rows(uri,what): return re.findall(r'^Row: .*',sh(f"content query --uri content://{uri} --projection {what}"),re.M)
def seed():
    """Calls and people that do not exist, where this phone has none yet."""
    calls=rows('call_log/calls','number'); print('calls in the phone:',len(calls))
    if len(calls)<3:
        now=int(time.time()*1000); sh('; '.join(f"content insert --uri content://call_log/calls --bind number:s:{n} --bind type:i:{k} --bind date:l:{now-ago*60000} --bind duration:i:{d} --bind new:i:0" for n,k,ago,d in (('5550011',1,20,65),('5550012',2,45,12),('5550013',3,90,0))))
    people=rows('com.android.contacts/contacts','display_name'); print('people in the phone:',len(people)); return people
def tabs():
    """Every tab of the Phone app in the theme's look, with its calls and people; a number typed on the keypad."""
    people=seed(); b=Sheet('f-tabs',12); home(); print('dialer role:',role()); press('Phone'); n=wait(['Keypad','Recents','~[Dd]efault','Unlock'],60); time.sleep(2); b.add(still(12),'opened'); print(top(),[x.name for x in names() if x.name][:20])
    seen=lambda: [x.name for x in names() if x.name]
    for t,there in (('Favourites',lambda l: any(re.search('avourite',x) for x in l)),('Recents',lambda l: any('555' in x or 'Asha' in x or 'Ravi' in x for x in l)),('Contacts',lambda l: not people or any(re.search(r'display_name=(.+)',p).group(1).split(',')[0][:8] in ' '.join(l) for p in people)),('Keypad',lambda l: '5' in l and '0' in l)):
        if not find(t): says(False,'tab '+t,[x.name for x in names() if x.can][:12]); continue
        press(t); ok=until(lambda: there(seen()),60,1.5); time.sleep(1); b.add(still(8),t); says(ok,'tab '+t+' with what belongs in it',seen()[:14])
    says(find('5') and find('0'),'the keypad is there'); [press(d) for d in '5550001' if find(d)]; time.sleep(1); b.add(still(6),'a number typed'); print(seen()[:24]); b.save()
def person():
    b=Sheet('f-person',10); home(); press('Phone'); wait('Contacts',60); press('Contacts'); time.sleep(1.5); press('New contact'); time.sleep(2.5); b.add(still(8),'New contact'); print([(x.name,x.flags) for x in names() if x.name][:24]); e=[x for x in names() if 'e' in x.flags]; R.tap(e[0].x,e[0].y); time.sleep(1); sh('input text Asha'); time.sleep(.8); b.add(still(6),'a name'); k=find('~[Aa]dd phone'); k and (R.tap(k.x,k.y),time.sleep(1.2)); e=[x for x in names() if 'e' in x.flags and re.search('[Pp]hone|number|mobile',x.name)]; print(e)
    if e: R.tap(e[-1].x,e[-1].y); time.sleep(1); sh('input text 5550001')
    time.sleep(1); b.add(still(6),'a number'); press('Done'); time.sleep(4); b.add(still(8),'saved'); print([x.name for x in names() if x.name][:16]); find('Back') and press('Back'); time.sleep(1.5); ok=wait('~Asha',15); b.add(still(6),'the list'); says(ok,'a new contact is saved and listed'); b.save()
def incall(): return 'InCall' in top() or 'incall' in top().lower()
def comes(num='5550001',b=None):
    for n in re.findall(r'(\d{5,}) *: *(?:active|incoming|held)',' '.join(con('gsm list'))): con('gsm cancel '+n); time.sleep(6)
    idle=lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState')
    if not idle(): print('   a call of before is ended first'); sh('cmd telecom cleanup-stuck-calls'); until(idle,40,2); time.sleep(3)
    print(con(f'gsm call {num}')); ok=until(lambda: incall() or 'ncoming' in ' '.join(x.name for x in names()),60,.5); until(lambda: any(x.name in ('Accept','Answer','Decline') or 'ncoming' in x.name for x in names()),90,2); return ok
def traced(tag):
    """What every thread of the app is doing at this moment, into <tag>.trace on this machine."""
    import subprocess
    pid=sh('pidof com.phonethemes.launcher').split(); 
    if not pid: return print('   no app to ask')
    t=sh('date +%T').strip(); sh('kill -3 '+pid[0]); time.sleep(9); f=sh('ls -t /data/anr | head -1').strip(); d=subprocess.run(ADB+['exec-out','cat /data/anr/'+f],capture_output=True,timeout=60).stdout; open(f'{S}/{tag}.trace','wb').write(d); print('   trace',tag,t,f,len(d))
def answers():
    """The page is answered with a slide of the green knob, the card with a tap."""
    if find('~[Ss]lide to'): k=find('~[Ss]lide to'); put(46,k.y); time.sleep(.3); move(330,k.y,900); time.sleep(.2); up(); return
    a=find('Accept') or find('Answer'); a and R.tap(a.x,a.y)
def incoming():
    """It rings with the screen on: accepted, muted, speaker, keypad, held, ended; and what the pill and the Notification Center show."""
    b=Sheet('f-in',14); home(); ok=comes(); time.sleep(2.5); b.add(look(),'it rings'); until(lambda: any(x.name in ('Accept','Answer','Answer call') for x in names()),40,2); ns=[x.name for x in names() if x.name]; print(top(),ns[:30]); says(ok and any(x in ns for x in ('Accept','Answer','Answer call')),'a call that comes shows its page or its card',top())
    if not incall():
        n=find('~Open the call|Incoming call'); n and (R.tap(n.x,n.y),time.sleep(3)); b.add(look(),'opened'); print(top())
    answers(); ok=wait('Mute',120); time.sleep(2); b.add(look(),'accepted'); says(ok,'accepted: the call screen',[x.name for x in names() if x.name][:24])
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
    b=Sheet('f-locked',14); home(); off_on(); ours(); time.sleep(2); sh('input keyevent KEYCODE_SLEEP'); time.sleep(4); ok=comes('5550003'); time.sleep(3); b.add(look(),'it rings, locked'); ns=[x.name for x in names() if x.name]; print(top(),ns[:20]); says(ok and incall(),'over the lock screen',top()); answers()
    # The phone's own telephone part may take minutes here to connect, and to end, what the app has told it at once: its own book says when.
    time.sleep(1); b.add(look(),'just after the slide'); T=str(int(time.time())%100000); ok=wait('Mute',12)
    for n in range(3):
        if ok: break
        traced(f'call-{T}-{n}'); b.add(look(),f'still waiting {n}'); ok=wait('Mute',20)
    ok=ok or wait('Mute',240); time.sleep(2); b.add(look(),'answered'); says(ok,'answered while locked',[x.name for x in names() if x.name][:20]); print('   the phone’s book:',re.findall(r'(\d\d:\d\d:\d\d)\.\d+ - (SET_\w+)',sh('dumpsys -t 60 telecom'))[-4:])
    con('gsm cancel 5550003'); print('   ended:',until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),240,3)); t=time.time(); r=[]
    # Its telephone part takes the call away from the app only a while after that; the app's card of the ended call then stays for six seconds.
    k=until(lambda: find('Close') or find('Call Back') or 'LockScreen' in top(),300,2); print(f'   the phone took the call away after {time.time()-t:.0f}s:',k and getattr(k,'name',k),top()); b.add(look(),'the call is over'); t=time.time()
    while time.time()-t<20: r.append((top(),look())); time.sleep(.6)
    seen=[]; [seen.append(x) for x,_ in r if not seen or seen[-1]!=x]; print('after the call:',seen); [b.add(im,x.split('/')[-1][-22:]) for x,im in r[::6]]; says(ours(60),'after it the theme’s lock screen is there again',top()); b.save(); sh('wm dismiss-keyguard'); time.sleep(2); home()
def missed():
    b=Sheet('f-missed',6); sh('cmd notification cancel_all 2>/dev/null'); home(); con('gsm call 5550004'); time.sleep(9); b.add(look(),'it rings'); con('gsm cancel 5550004'); time.sleep(8); notes(); time.sleep(1); b.add(still(8),'Notification Center'); l=[x.name for x in names() if re.search('[Mm]issed',x.name)]; print(l); recs=sh("dumpsys -t 60 notification | grep -oE 'NotificationRecord\\(0x[0-9a-f]+: pkg=[^ ]+ user=[^ ]+ id=-?[0-9]+' | sort -u"); print(recs); says(len([x for x in l])>=1,'a missed call stands there'); home(); b.save()
def goes():
    """A call out of the keypad."""
    b=Sheet('f-out',8); home(); press('Phone'); wait('Keypad',60); press('Keypad'); time.sleep(1.2); [press(d) for d in '5550005']; time.sleep(.6); n=find('Call') or find('~^Call'); print(n); R.tap(n.x,n.y); ok=until(incall,40); time.sleep(3); b.add(look(),'calling'); print(top(),[x.name for x in names() if x.name][:20]); says(ok,'a call goes out',top()); con('gsm accept 5550005'); time.sleep(4); b.add(look(),'answered'); e=find('End'); e and R.tap(e.x,e.y); until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),30); time.sleep(3); b.add(look(),'ended'); home(); press('Phone'); wait('Recents',40); press('Recents'); time.sleep(2.5); b.add(still(8),'Recents'); l=[x.name for x in names() if '555' in x.name or 'Asha' in x.name]; says(len(l)>=2,'the calls stand in Recents',l[:8]); b.save(); home()
def alarm():
    """The phone's own Clock rings (a timer that runs out): the theme's card comes by itself, it stands in the Notification Center and in the pill; Stop ends it."""
    b=Sheet('f-alarm',9); home(); sh('logcat -c'); sh('am start -a android.intent.action.SET_TIMER --ei android.intent.extra.alarm.LENGTH 45 --ez android.intent.extra.alarm.SKIP_UI true --es android.intent.extra.alarm.MESSAGE Tea >/dev/null 2>&1'); runs=until(lambda: re.search(r'deskclock\S*TIMER|TIMER_EXPIRED',sh('dumpsys -t 60 alarm | grep -i deskclock')),120,2); print('the timer of the Clock runs:',bool(runs)); home(); b.add(look(),'the timer runs'); t=time.time()
    ok=until(lambda: black(look())>40,90,1); print(f'  after {time.time()-t:.0f}s'); time.sleep(1.5); b.add(look(),'it rings'); print([x.name for x in names() if x.name][:16],log('Pill: .*clock',5)); says(ok,'a ringing alarm opens its card by itself')
    tap(180,640); time.sleep(2); b.add(look(),'a tap beside it'); notes(); wait('~Tea|[Tt]imer|Time.s up|^Ringing',40); time.sleep(1); b.add(still(8),'Notification Center'); l=[x.name for x in names() if re.search("[Tt]imer|Time.s up|Tea|larm|^Ringing",x.name)]; says(l,'and stands in the Notification Center',l[:6]); home(); time.sleep(2); tap(180,24); time.sleep(2.5); b.add(look(),'the pill, opened'); n=True; tap(258,112); time.sleep(3); b.add(look(),'Stop pressed'); r=sh('dumpsys -t 60 notification | grep -c "pkg=com.google.android.deskclock"'); ok=until(lambda: black(look())<41,20,1); says(n and ok,'Stop ends it',r); b.save()
def back():
    """A call goes on: its keypad; into the pill; the pill's card at a tap, and back by the card; back by the Notification Center; End. Patient: this phone is some thirty times slower than a real one."""
    b=Sheet('f-back',14); home(); comes(); until(lambda: find('~[Ss]lide to') or find('Accept') or find('Answer'),60,2); answers(); says(wait('Mute',120),'accepted'); time.sleep(1)
    press('Keypad'); ok=wait('Hide keypad',60); time.sleep(1.5); b.add(still(8),'Keypad'); says(ok and find('5'),'its keypad in a call'); find('Hide keypad') and press('Hide keypad'); wait('Mute',60)
    go_home(); ok=wait('~^Asha,',90); b.add(still(15),'home: in the pill'); says(ok,'home: the call is in the pill',[x.name for x in names() if x.name][:5]); t=time.time(); tap(180,24); ok=until(lambda: black(look())>40,40,1); print(f'  the card after {time.time()-t:.0f}s'); time.sleep(2); b.add(still(8),'a tap: its card'); print([x.name for x in names() if x.name][:14]); says(ok,'a tap on the pill opens its card',log('Touch on the',4))
    tap(150,75); ok=until(incall,60,1); wait('End',60); b.add(still(12),'a tap on the card'); says(ok,'the card leads back to the call',top())
    go_home(); wait('~^Asha,',90); notes(); n=wait('~Return to the call',90); b.add(still(8),'Notification Center'); n and R.tap(n.x,n.y); ok=until(incall,60,1); e=wait('End',60); b.add(still(12),'back in the call'); says(n and ok,'the card of the Notification Center leads back to the call',top())
    if e: R.tap(e.x,e.y)
    ok=until(lambda: 'mCallState=0' in sh('dumpsys -t 60 telephony.registry | grep -m1 mCallState'),60); b.add(look(),'ended'); says(ok,'End ends it',[x.name for x in names() if x.name][:10]); con('gsm cancel 5550001'); time.sleep(5); b.add(still(8),'6 s later'); home(); b.add(still(8),'home'); b.save()
def loud():
    """The same over the lock screen with the phone ringing aloud; afterwards on vibrate as before."""
    sh('cmd audio set-ringer-mode NORMAL'); time.sleep(2); print('ringer:',sh('settings get global mode_ringer').strip())
    try: locked()
    finally: sh('cmd audio set-ringer-mode VIBRATE'); print('ringer:',sh('settings get global mode_ringer').strip())
PARTS.update(tabs=tabs,person=person,incoming=incoming,declined=declined,locked=locked,missed=missed,goes=goes,alarm=alarm,back=back,loud=loud)
def theme_first():
    """Nothing is tested over Android's own pages (the owner, 1 Jan: "my current UI only"): the theme's Notification Center has to open first."""
    import subprocess
    for go in range(8):
        home(); n=notes(); t=top(); ok=bool(n) and 'PanelActivity' in t; print('the theme’s own pages are in front:',ok,t,flush=True)
        if ok: home(); time.sleep(2); return
        sh('cmd statusbar collapse'); home(); print('accesses:',subprocess.run(['bash','on.sh'],capture_output=True,text=True).stdout.strip(),flush=True); time.sleep(20)
    sys.exit('the theme is not in front: nothing was tested')
if __name__=='__main__': theme_first(); main(PARTS)
