# start.py part…: what is left of the first steps: battery without limits, lock screen out of Phone check, Bank mode off and on, all apps in a list.
from cc2 import *
def service(): return 'com.phonethemes.launcher' in g('enabled_accessibility_services','secure')
def allow(app='~^Phone Themes'):
    """Android's page for the service: the line of ours, its switch, and yes."""
    n=wait(app,60)
    if not n: n=scroll_to(app)
    use=lambda: next((x for x in names() if x.name.startswith('Use ')),None) or next((x for x in names() if x.cls=='Switch'),None)
    w=until(use,12,1.5)
    if n and not w: R.tap(n.x,n.y); w=until(use,60,1.5)
    if w and w is not True: R.tap(w.x,w.y); a=until(lambda: find('~^(Allow|ALLOW|Turn on|OK)$'),25,1.5); a and a is not True and (R.tap(a.x,a.y),time.sleep(3))
def battery():
    b=Sheet('s-battery',7); sh(f'dumpsys deviceidle whitelist -{P}'); first(); go_to('Phone check'); time.sleep(1); b.add(still(6),'Phone check'); n=find('~^Battery saving'); says(n,'start/battery is asked for',n and n.name); R.tap(n.x,n.y); until(lambda: 'settings' in top().lower(),60); time.sleep(2); b.add(still(10),'Android’s page'); print(top(),[x.name for x in names() if x.name][:16])
    says('settings' in top().lower(),'start/battery',top()); sh(f'dumpsys deviceidle whitelist +{P}'); back(); time.sleep(2); back(); time.sleep(1); until(lambda: 'MainActivity' in top(),20); time.sleep(1.5); 
    if not find('~^Home app'): first(); go_to('Phone check'); time.sleep(1)
    b.add(still(6),'after it'); says(not find('~^Battery saving, Your phone may'),'start/battery done is seen',[x.name for x in names() if 'attery' in x.name]); b.save()
def lockcheck():
    """Phone check: with the theme's lock screen off, its step says so, and a tap on it switches the lock screen on again."""
    b=Sheet('s-lock',6); on=lambda: kept('lockScreenOn')=='on'
    if on():
        # On already (a new phone of GitHub's has it on): off first, by its own switch, as the owner would.
        first(); go_to('Lock screen'); time.sleep(1); w=next((x for x in names() if x.cls in ('Switch','CheckBox') and x.name.startswith('Lock screen')),None) or find('~^Lock screen,')
        w and R.tap(w.x,w.y); until(lambda: not on(),20); b.add(still(6),'switched off')
    first(); go_to('Phone check'); time.sleep(1); b.add(still(6),'Phone check'); n=find('~^Lock screen'); print(n, 'on' if on() else 'off')
    # The row is pressed where it stands: it is not marked as a button for the eyes, though a tap on it works.
    if n and not on(): R.tap(n.x,n.y); ok=until(on,20); time.sleep(2); b.add(still(8),'its step'); says(ok,'lock screen: its step in Phone check switches it on',kept('lockScreenOn'))
    else: says(False,'lock screen: its step in Phone check switches it on',f'step {n and n.name}, lock screen {kept("lockScreenOn")}')
    b.save(); home()
def bank():
    """Bank mode: the service goes off, the bar with it; the switch back leads to Android's page, and all comes again."""
    b=Sheet('s-bank',9); first(); press('Themes'); time.sleep(2.5); scroll_to('Bank mode'); b.add(still(6),'off'); press('Bank mode'); ok=until(lambda: not service(),25); time.sleep(2.5); b.add(still(8),'on'); w=find('~^Bank mode'); says(ok,'Bank mode switches the service off',w and w.name); home(); b.add(still(8),'home screen meanwhile'); first(); press('Themes'); time.sleep(2.5); scroll_to('Bank mode'); press('Bank mode'); time.sleep(4); b.add(still(8),'Android’s page'); print(top(),[x.name for x in names() if x.name][:12]); allow(); b.add(still(8),'switched on there'); ok=until(service,20); says(ok,'and Android’s page brings it back'); home(); time.sleep(4); b.add(still(10),'home screen'); n=sh("dumpsys -t 60 window windows | grep -c 'PhoneThemes'"); says(n!='0','the status bar is back',n); b.save()
def list_():
    """The app drawer as one list from A to Z."""
    b=Sheet('s-list',9); first(); go_to('Home screen','App drawer'); press('Layout'); time.sleep(1); press('All apps'); time.sleep(1); choice('Home screen>App drawer','Rows on one screen',b); choice('Home screen>App drawer','Apps in a row',b); home(); drag(180,600,180,200,350,60); time.sleep(3); b.add(still(8),'all apps'); l=[x.name for x in names() if x.can and x.name]; print(l); says(any(x.startswith('Clock') for x in l) or len(l)>8,'all apps in one list',l[:8]); drag(300,400,60,400,300); time.sleep(2); b.add(still(8),'swiped on'); n=next((x for x in names() if x.can and re.match('Settings|Files|Clock|Camera',x.name)),None)
    if n: R.tap(n.x,n.y); ok=until(lambda: 'phonethemes' not in top(),25); b.add(still(10),n.name); says(ok,'an app opens out of the list',top())
    first(); go_to('Home screen','App drawer'); press('Layout'); time.sleep(1); press('App Library'); time.sleep(1); b.save(); home()
P4=dict(battery=battery,lockcheck=lockcheck,bank=bank,list=list_)
if __name__=='__main__': main(P4)
