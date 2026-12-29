# The air update's version from end to end, waiting for what is to come instead of for a time. t_ota2.py part… (lock notes turn controls apps)
from t_fix import *
def letters():
    for k in range(5):
        d=sh('dumpsys notification --noredact')
        if 'mNotificationList' in d or 'NotificationRecord' in d: return sorted(set(re.findall('Letter [0-9]',d.split('Ranking Config')[0])))
        time.sleep(1)
    return ['not read']
def post(n):
    for k in range(n): sh(f"su 2000 cmd notification post -t 'Letter {k+1}' tag{k+1} 'Some words {k+1}' >/dev/null 2>&1")
def until(good,most=40,every=.5):
    t=time.time()
    while time.time()-t<most:
        if good(): return True
        time.sleep(every)
    return False
def rest(most=25): return still(most,2.8)
def hold(x,y,s=3.2): put(x,y); time.sleep(s); up(); return rest()   # a busy phone hears of the finger late: a short hold is a tap there
def ok(good,what): print('PASS' if good else 'FAIL',what,flush=True)
def pull(side): x=66 if side=='notes' else 294; move(x,200,500,x,3); up(); return there()
def lock():
    b=Sheet('ota2-lock',8); im=goto(561); b.add(im,'Lock screen page'); 
    on=lambda i: i.getpixel((283*3,587*3))[0]<120
    if not on(im): im=sure(lambda: tap(296,587,True),on,2)
    b.add(im,'switched on'); home(); post(3); sh('input keyevent KEYCODE_SLEEP'); until(lambda: 'Awake' not in sh('dumpsys power | grep mWakefulness=')); time.sleep(4); sh('logcat -c; input keyevent KEYCODE_WAKEUP')
    ok(front('LockScreenActivity',60),'the lock screen comes'); im=b.add(rest(),'lock screen'); print(letters())
    # one card to the left: its row is found by looking for the lowest card
    y=float(os.environ.get('Y','640'))
    n=len(letters()); move(60,y,450,300,y); up(); until(lambda: len(letters())<n,15); b.add(rest(),'one swiped left'); print(letters()); ok(len(letters())==n-1,'a swipe clears one')
    move(180,250,450,180,770); up(); ok(front('MainActivity',30),'a swipe up opens the phone'); b.add(rest(),'open'); b.save()
def notes():
    b=Sheet('ota2-notes',7); post(5); home(); b.add(pull('notes'),'Notification Center'); n=len(letters())
    a=hold(180,290); a=rest(); b.add(a,'held'); print(n,letters()); put(180,340); time.sleep(.12); up(); r=changes(25,4)
    for t,im in pick(r,8): b.add(im,f'Clear all {t:.1f}s')
    ok(until(lambda: not letters(),15),'Clear all'); b.add(rest(),'at rest'); b.save()
def turn():
    b=Sheet('ota2-turn',7); home(); post(2); b.add(pull('notes'),'Notification Center')
    for a,z,what in ((320,60,'left: Control Center'),(60,320,'right: Notification Center'),(60,320,'right again: stays'),(320,60,'left'),(320,60,'left again: stays')):
        move(z,500,450,a,500); up(); time.sleep(1); b.add(rest(),what)
    print(letters()); ok('Panel' in sh('dumpsys window | grep mCurrentFocus'),'still open'); move(180,300,500,180,735); up(); ok(front('MainActivity',30),'swipe up closes'); b.add(rest(),'closed'); b.save()
def controls():
    b=Sheet('ota2-controls',7); home(); b.add(pull('controls'),'Control Center')
    a=look(); sure(lambda: tap(34,73,True),lambda i: far(a,i)); b.add(rest(),'editor'); a=look(); tap(306,772,True); b.add(rest(),'one more'); tap(303,84,True); b.add(rest(),'Done'); 
    a=look(); sure(lambda: tap(34,73,True),lambda i: far(a,i)); rest(); tap(45,392,True); b.add(rest(),'first taken away'); tap(303,84,True); b.add(rest(),'Done'); move(180,300,500,180,735); up(); ok(front('MainActivity',30),'swipe up closes'); b.save()
def apps():
    b=Sheet('ota2-apps',7); home(); a=look(); move(60,500,350,320,500); up(); b.add(rest(),'swipe left'); home(); a=look(); move(320,500,350,60,500); up(); b.add(rest(),'swipe right'); home(); sure(lambda: tap(180,658,True),lambda i: far(a,i)); b.add(rest(),'search'); home(); put(180,790); move(180,560,500); time.sleep(.9); up(); b.add(rest(),'recents'); b.add(home(),'home'); b.save()
if __name__=='__main__':
    for p in sys.argv[1:]:
        if p in globals(): print('==',p,time.strftime('%H:%M:%S'),flush=True); globals()[p](); print(log('E/ReactNativeJS|E AndroidRuntime|FATAL',4),flush=True)
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"))
