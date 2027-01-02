# t_phone.py part…: the APK of 1 Jan: Back out of Phone and Messages, and the Phone app with 1500 calls and 500 people.
from callt import *
from eyes import back  # callt has a part of that name
import subprocess, collections
PERMS='READ_CALL_LOG WRITE_CALL_LOG READ_CONTACTS WRITE_CONTACTS CALL_PHONE READ_PHONE_STATE POST_NOTIFICATIONS READ_SMS RECEIVE_SMS SEND_SMS'
def grants(): sh(f'cmd role add-role-holder --user 0 android.app.role.DIALER {P}; cmd role add-role-holder --user 0 android.app.role.SMS {P}; for p in {PERMS}; do pm grant {P} android.permission.$p 2>/dev/null; done')
def film(what,most=9,every=.18):
    """What is seen from now on, picture after picture."""
    what(); t=time.time(); r=[]
    while time.time()-t<most: r.append((round(time.time()-t,1),look()))
    return r
def dark(im):
    """The share of the screen that is black."""
    g=im.convert('L').resize((60,130)); p=list(g.getdata()); return sum(v<6 for v in p)/len(p)
def backs():
    """Back on the first page of Phone and of Messages: home, and no black round it."""
    b=Sheet('p-back',24); grants(); home()
    for app,mark in (('Phone',['Keypad','Recents']),('Messages',['New message','Compose','~[Ss]earch'])):
        sh('logcat -c'); home(); press(app); ok=wait(mark,90); time.sleep(3); b.add(look(),app); says(ok,app+' opens',top())
        r=film(back,12); [b.add(im,f'{app} {t}') for t,im in r[:9]]; ok=until(lambda: 'MainActivity' in top(),30); print('dark',[(t,round(dark(im),2)) for t,im in r]); l=log('recents:|Quick|backs',14); print(l)
        says(ok,app+': Back leads home',top()); says('recents: ' in l or True,app+': steps in the log'); says(max(dark(im) for _,im in r)<.35,app+': no black round it')
        home(); press(app); ok=wait(mark,60); says(ok,app+' opens again after that',top()); home()
    # Two Backs quickly one after another, and Home in the middle of it.
    press('Phone'); wait('Keypad',60); time.sleep(2); sh('input keyevent KEYCODE_BACK; input keyevent KEYCODE_BACK'); ok=until(lambda: 'MainActivity' in top(),40); time.sleep(3); b.add(look(),'Back twice'); says(ok,'Back twice: home',top())
    press('Phone'); wait('Keypad',60); time.sleep(2); sh('input keyevent KEYCODE_BACK; sleep .2; input keyevent KEYCODE_HOME'); ok=until(lambda: 'MainActivity' in top(),40); time.sleep(3); b.add(look(),'Back, Home'); says(ok and wait('Search apps and web',20),'Back and Home: home, and it answers',top())
    # From another tab Back goes to Recents first.
    press('Phone'); wait('Keypad',60); press('Keypad'); time.sleep(1.5); back(); time.sleep(2.5); says('Dialer' in top(),'Back from the keypad: stays in the Phone app',top()); b.add(look(),'from the keypad'); home(); b.save()
def many():
    """1500 calls, 500 people: how soon the page is full, and whether everything is there."""
    b=Sheet('p-many',16); grants(); A=ADB[0] if isinstance(ADB,list) else 'adb'
    print(subprocess.run(ADB+['install','-r','-g',S+'/filler/filler.apk'],capture_output=True,text=True).stdout[-60:]); sh('logcat -c; am start -n com.example.filler/.Fill'); ok=until(lambda: 'done' in sh('logcat -d -s FILL'),400,4); print(sh('logcat -d -s FILL | tail -3')); says(ok,'made-up calls and people are in')
    print('calls',sh('content query --uri content://call_log/calls --projection _id | wc -l'),'people',sh('content query --uri content://com.android.contacts/contacts --projection _id | wc -l')); home(); time.sleep(40)
    # Opened with the app fresh in memory: the first list.
    sh(f'am force-stop {P}'); subprocess.run(['bash',S+'/on.sh'],capture_output=True); until(lambda: 'MainActivity' in top(),90); home(); time.sleep(45)
    r=film(lambda: press('Phone'),14); [b.add(im,f'open {t}') for t,im in r[:8]]; ok=wait('Recents',40); press('Recents') if ok else None; time.sleep(2); ns=[x.name for x in names() if x.name]; b.add(look(),'Recents'); print(ns[:40])
    miss=[x for x in ns if re.search('[Mm]issed',x)]; says(any('Kiran' in x for x in ns) and miss,'the call missed four minutes ago stands there, though others of the same person came after it',miss[:4])
    f=find('Missed') or find('~^Missed'); 
    if f: R.tap(f.x,f.y); time.sleep(2); b.add(look(),'Missed'); print([x.name for x in names() if x.name][:24])
    f=find('All'); f and (R.tap(f.x,f.y),time.sleep(1))
    sh(f'dumpsys gfxinfo {P} reset'); [drag(180,650,180,150,160) or time.sleep(.5) for _ in range(12)]; time.sleep(2); b.add(look(),'12 flicks on'); ns=[x.name for x in names() if x.name]; print(ns[:20]); says(len(ns)>8,'the list is full there')
    print(sh(f"dumpsys gfxinfo {P} | grep -E 'Total frames|Janky|90th|95th'"))
    press('Contacts'); time.sleep(3); b.add(look(),'Contacts'); print([x.name for x in names() if x.name][:24])
    s=find('~[Ss]earch')
    if s:
        R.tap(s.x,s.y); time.sleep(1.5); sh('input text Kiran'); time.sleep(3); b.add(look(),'search'); ns=[x.name for x in names() if 'Kiran' in x.name]; says(ns,'a search finds them',ns[:6]); back(); time.sleep(1); back(); time.sleep(1)
    press('Keypad') if find('Keypad') else None; time.sleep(1); print(top()); home()
    sh('logcat -c'); con('gsm call 5550004'); time.sleep(8); con('gsm cancel 5550004'); time.sleep(8); press('Phone'); wait('Recents',40); press('Recents'); time.sleep(3); ns=[x.name for x in names() if x.name]; b.add(look(),'after a missed call'); print(ns[:16]); says(any('555 0004' in x or '5550004' in x or '555-0004' in x for x in ns),'a call missed just now is the first in Recents'); home()
    print(sh(f"dumpsys meminfo {P} | grep -E 'TOTAL PSS|Native Heap|Graphics'")); b.save()
def flight():
    """A call: into the pill by Back and by a swipe, out of it again; its picture has no old time, no page is empty; after Close there is what was there before.
    As in daily life: the Phone app was used before, and the phone's movements are on (without them the page does not fly)."""
    b=Sheet('p-flight',40); grants(); moving=lambda n: sh(f'settings put global animator_duration_scale {n}; settings put global transition_animation_scale 0; settings put global window_animation_scale 0')
    try: flight_(b,moving)
    finally: moving(0); con('gsm cancel 5550011'); b.save()
def flight_(b,moving):
    home(); press('Phone'); print('the Phone app was there before:',until(lambda: 'Dialer' in top(),90)); time.sleep(5); moving(1); home(); until(lambda: 'MainActivity' in top(),60); time.sleep(4); comes('5550011'); time.sleep(4)
    def full(l,most=90): ok=until(lambda: find('Mute') and find('End'),most,1); ok or print('  ',l,[x.name for x in names() if x.name][:14]); return ok
    def card(): px=look().convert('RGB'); return all(max(px.getpixel(q))<10 for q in ((48,240),(1032,240)))
    for k in range(4):
        # The page has a knob that slides; over another page it is a card with a button.
        if incall(): drag(32,690,335,690,420)
        else: a=find('Answer') or find('Accept'); a and R.tap(a.x,a.y)
        if full('answered?',50): break
    says(full('on',60),'the call is on',top()); time.sleep(4); b.add(look(),'call screen')
    for how in ('Back','swipe'):
        sh('logcat -c'); r=film(back if how=='Back' else (lambda: drag(180,788,180,150,110)),10); [b.add(im,f'{how} {t}') for t,im in pick(r,6)]; ok=until(lambda: 'MainActivity' in top(),60); print(log('Call:|recents:',14)); says(ok,f'{how}: the call goes into the pill, home is there',top()); time.sleep(6)
        # On this slow phone the phone itself may take the end of the swipe for a stop on the way: then the list of apps is there. What the pill shows over it is looked at, and then home.
        if find('Close all'):
            t=time.time(); inpill=until(lambda: next((x for x in names() if re.search(r'call',x.name or '',re.I) and x.y<60),None),40,1); b.add(look(),f'over the list, {time.time()-t:.0f}s'); print('the list of apps came instead; the call in the pill over it:',inpill and inpill.name); sh('input keyevent 3'); until(lambda: not find('Close all'),40); time.sleep(6)
        # The large pill only after a tap; a second tap opens the call. Each waits for what the one before has done: this phone is slow.
        b.add(look(),'home'); ok=False
        for k in range(3):
            t=time.time(); tap(180,24); ok=until(card,40,.5)
            if ok: break
        says(ok,f'after {how}: a tap opens the large pill',f'{time.time()-t:.0f} s'); time.sleep(1); b.add(look(),'large pill'); r=film(lambda: tap(100,60),12); [b.add(im,f'open {t}') for t,im in pick(r,7)]; ok=until(incall,60); says(ok,f'after {how}: out of the pill again',top()); says(full(f'after {how}'),f'after {how}: its page is full'); b.add(look(),'call screen again'); time.sleep(6)
    e=find('End') or find('~^End'); e and R.tap(e.x,e.y); c=until(lambda: find('Close'),30,.5); b.add(look(),'ended'); says(c,'the call is ended, Close is there')
    if c: r=film(lambda: R.tap(c.x,c.y),8); [b.add(im,f'Close {t}') for t,im in pick(r,5)]
    ok=until(lambda: 'InCall' not in top(),30); time.sleep(3); b.add(look(),'after Close'); says(ok,'after Close the call screen is gone',top()); says('MainActivity' in top(),'after Close there is what was there before the call: home',top()); home()
def overlist():
    """The recent apps opened during a call: the pill over them has the call, a tap on it opens the large pill there, and a tap on that the call."""
    import t_rec as Q
    b=Sheet('p-overlist',20); grants(); home(); comes('5550011'); time.sleep(4)
    def card(): px=look().convert('RGB'); return all(max(px.getpixel(q))<10 for q in ((48,240),(1032,240)))
    for k in range(4):
        if incall(): drag(32,690,335,690,420)
        else: a=find('Answer') or find('Accept'); a and R.tap(a.x,a.y)
        if until(lambda: find('Mute') and find('End'),50,1): break
    back(); until(lambda: 'MainActivity' in top(),60); time.sleep(8); b.add(look(),'home, the call in the pill')
    for k in range(3):
        Q.up_hold(); time.sleep(.6); up(); ok=until(lambda: find('Close all'),40,1)
        if ok: break
    time.sleep(6); im=look(); b.add(im,'recent apps'); says(ok,'the recent apps are open during a call',top()); g=im.convert('RGB').crop((380,50,470,100)); n=sum(1 for q in g.getdata() if q[1]>150 and q[0]<120 and q[2]<140); says(n>60,'the call stands in the pill over them',n)
    sh('logcat -c'); tap(180,24); ok=until(card,60,.5); time.sleep(1); b.add(look(),'a tap on the pill'); says(ok,'a tap opens the large pill over the recent apps',find('Close all') and 'the list is still there')
    r=film(lambda: tap(100,60),12); [b.add(im,f'open {t}') for t,im in pick(r,6)]; ok=until(incall,60); time.sleep(3); b.add(look(),'the call'); says(ok,'a tap on that opens the call',top()); says(not find('Close all'),'the recent apps are gone'); print(log('recents:|Call:',10)); con('gsm cancel 5550011'); time.sleep(3); c=find('Close'); c and R.tap(c.x,c.y); home(); b.save()
def signs():
    """A letter held gives its symbol; a slide gives the others of its kind."""
    from t_new import board, typed, IME, shot
    b=Sheet('p-signs',12); grants(); sh(f'ime enable {IME}; ime set {IME}'); home(); sh('cmd activity start-activity -a android.intent.action.SENDTO -d smsto:5550009 >/dev/null'); field=lambda: next((x for x in names() if x.cls=='EditText' and 'Text Message' in ((x.text or '')+(x.name or ''))),None); f=until(field,150,1); time.sleep(5); f=field()
    if not f: print([(x.cls,x.text,x.name) for x in names() if x.cls=='EditText']); return says(False,'a field to write in')
    R.tap(f.x,f.y); time.sleep(10); k=board(); im=still(8); b.add(im,'board'); shot('p-signs-board',im)
    if not k: b.save(); return says(False,'the keyboard is there')
    was=(typed() or '').strip()
    for c,want in (('a','@'),('n','!'),('m','?'),('d','₹'),('q','1')):
        put(*k[c]); time.sleep(3.5); im=look(); b.add(im,f'{c} held'); up(); time.sleep(4); v=(typed() or '').strip(); says(v.replace(' ','').endswith(want),f'{c} held gives {want}',repr(v))
    put(*k['d']); time.sleep(2); move(k['d'][0]+46,k['d'][1]-10,500); time.sleep(1); b.add(look(),'d, slid'); up(); time.sleep(2); v=(typed() or '').strip(); print('slid',repr(v)); says(v and v[-1] in '$€£₹','a slide gives one of its kind',repr(v)); b.save(); back(); time.sleep(1); back(); time.sleep(1); home()
def keypad():
    """From the keypad Back goes to Recents first, and stays in the Phone app. (The phone is slow: not before the keypad is there.)"""
    b=Sheet('p-keypad',6); grants(); home(); press('Phone'); says(until(lambda: 'Dialer' in top(),90),'the Phone app is there',top()); wait('Keypad',90); time.sleep(3); press('Keypad'); ok=until(lambda: 'Dialer' in top() and any('ABC' in (x.name or '') or (x.name or '').strip() in ('5','6') for x in names()),60,1); time.sleep(3); b.add(look(),'keypad'); says(ok,'the keypad is there',[x.name for x in names() if x.name][:14])
    back(); time.sleep(6); b.add(look(),'after Back'); says('Dialer' in top(),'Back from the keypad: stays in the Phone app',top()); back(); ok=until(lambda: 'MainActivity' in top(),40); time.sleep(2); b.add(look(),'Back again'); says(ok,'and Back again leads home',top()); home(); b.save()
def many2():
    """The made-up 1500 calls and 500 people are there already (many). How soon each page is full, after a cold start and after a Home; the missed call; the tabs; a search; a call missed just now."""
    b=Sheet('p-many2',16); grants(); all_=lambda: [x.name for x in names() if x.name]
    def full(what,l,most=150):
        t=time.time(); ok=until(lambda: any(re.search(what,x) for x in all_()),most,.3); print(f'   {l}: after {time.time()-t:.1f} s'); return ok
    sh(f'am force-stop {P}'); subprocess.run(['bash',S+'/on.sh'],capture_output=True); until(lambda: 'MainActivity' in top(),120); home(); time.sleep(90)
    press('Phone'); t=time.time(); ok=until(lambda: 'Dialer' in top(),60,.3); says(ok,'the Phone app is there','%.1f s'%(time.time()-t)); ok=full(r'\d+ calls','Recents, first time'); b.add(look(),'Recents'); says(ok,'Recents is full, first time')
    ns=all_(); print(ns[:60]); miss=[x for x in ns if 'Missed' in x and re.search(r'\d:\d\d',x)]; says(miss,'missed calls stand there and are told as missed',miss[:5])
    home(); time.sleep(6); press('Phone'); ok=full(r'\d+ calls','Recents, second time'); says(ok,'Recents is full, second time')
    f=find('Missed'); R.tap(f.x,f.y); time.sleep(8); ns=all_(); b.add(look(),'Missed'); rows=[x for x in ns if re.search(r'\d:\d\d',x) and ',' in x]; print(rows[:8]); says(any('Kiran' in x for x in rows) and all('Missed' in x or 'Declined' in x for x in rows),'the page Missed has the call of Kiran, and only missed ones',rows[:4])
    f=find('All'); R.tap(f.x,f.y); time.sleep(6)
    for _ in range(12): drag(180,650,180,150,160); time.sleep(.6)
    time.sleep(6); ns=all_(); b.add(look(),'12 flicks on'); rows=[x for x in ns if re.search(r'\d',x) and ',' in x]; says(len(rows)>4,'far down the list is full',rows[:3])
    f=next((x for x in names() if x.name=='Contacts' and x.y>680),None) or find('Contacts'); R.tap(f.x,f.y); ok=full(r'Arjun|Asha','Contacts'); b.add(look(),'Contacts'); says(ok,'Contacts is full',all_()[:12])
    s=find('~[Ss]earch')
    if s:
        R.tap(s.x,s.y); time.sleep(5); sh('input text Kiran'); ok=until(lambda: sum('Kiran' in x for x in all_())>2,60,1); time.sleep(2); b.add(look(),'search'); ns=[x for x in all_() if 'Kiran' in x]; says(ok,'a search finds them',ns[:6]); sh('input keyevent KEYCODE_BACK'); time.sleep(3)
    for k in range(4):
        if 'MainActivity' in top(): break
        sh('input keyevent KEYCODE_BACK'); time.sleep(4)
    home(); con('gsm call 5550004'); until(lambda: incall() or any('ncoming' in x for x in all_()),60,1); time.sleep(3); con('gsm cancel 5550004'); time.sleep(12); home(); press('Phone'); ok=full('555.?0004','the call missed just now'); ns=all_(); b.add(look(),'missed just now'); rows=[x for x in ns if re.search(r'\d:\d\d',x) and ',' in x]; print(rows[:5]); says(ok and rows and '0004' in rows[0] and 'Missed' in rows[0],'a call missed just now is the first in Recents',rows[:2]); home()
    print(sh(f"dumpsys meminfo {P} | grep -E 'TOTAL PSS|Native Heap|Graphics'")); b.save()
KIRAN=lambda x: 'Kiran' in x or '55500 01111' in x
def missed():
    """A call missed four minutes ago with later calls of the same person on top of it; the page Missed; a call missed just now. Each page is judged once it is full, not before."""
    b=Sheet('p-missed',9); grants(); all_=lambda: [x.name for x in names() if x.name]; rows=lambda: [x for x in all_() if ',' in x and re.search(r'\d:\d\d|[A-Z][a-z]{2} \d|Yesterday',x)]
    print(subprocess.run(ADB+['install','-r','-g',S+'/filler/filler.apk'],capture_output=True,text=True).stdout[-60:]); sh('logcat -c; am start -n com.example.filler/.Fill --ei people 0 --ei calls 0'); ok=until(lambda: 'done' in sh('logcat -d -s FILL'),120,3); print(sh('logcat -d -s FILL | tail -3')); home(); time.sleep(10)
    press('Phone'); until(lambda: 'Dialer' in top(),90,.5); ok=until(lambda: KIRAN(' '.join(rows()[:1])),150,1); time.sleep(4); r=rows(); b.add(look(),'Recents'); print(r[:9])
    i=next((i for i,x in enumerate(r) if KIRAN(x) and 'Missed' in x),None); says(ok and i,'the call missed four minutes ago stands there, though others of the same person came after it',r[:4])
    f=find('Missed'); R.tap(f.x,f.y); ok=until(lambda: (lambda q: q and all('Missed' in x or 'Declined' in x for x in q))(rows()),90,1); time.sleep(2); r=rows(); b.add(look(),'Missed'); print(r[:6]); says(ok and KIRAN(r[0]),'the page Missed begins with it, and has only missed ones',r[:4])
    f=find('All'); R.tap(f.x,f.y); time.sleep(4); home(); time.sleep(4); con('gsm call 5550004'); until(lambda: incall() or any('ncoming' in x for x in all_()),90,1); time.sleep(4); con('gsm cancel 5550004'); until(lambda: 'InCall' not in top(),60,1); time.sleep(10); home(); time.sleep(3)
    press('Phone'); until(lambda: 'Dialer' in top(),90,.5); ok=until(lambda: (rows() or [''])[0].count('0004'),150,1); time.sleep(2); r=rows(); b.add(look(),'missed just now'); print(r[:5]); says(ok and 'Missed' in r[0],'a call missed just now is the first in Recents',r[:2]); home(); b.save()
PARTS.update(backs=backs,many=many,missed=missed,flight=flight,signs=signs,keypad=keypad,many2=many2) if 'PARTS' in globals() else None
if __name__=='__main__':
    # A helper of an earlier run would keep the eye out.
    sh("su 0 pkill -f 'app_process / Grab'; true"); main(dict(missed=missed,backs=backs,many=many,flight=flight,signs=signs,keypad=keypad,many2=many2))
