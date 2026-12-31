# dark.py part…: the other look, large letters, and a restart. dark: every page of Settings in the dark, pictures only; large: the main screens with the largest letters and display; boot: after a restart all is there again by itself.
from lockt import *
PAGES_=['Wallpaper','Themes','Movement and touch','Home screen','Home screen>Bottom icons','Home screen>App drawer','Home screen>App drawer>Hidden apps','Widgets','iPhone status bar','iPhone status bar>Black pill','Lock screen','Lock screen>Notifications','Lock screen>Emergency card','Notification Center','Control Center','Control Center>Buttons','Phone calls','Charging','Phone check','Save and restore','About and updates']
def dark(*which):
    b=Sheet('d-dark',11); sh('cmd uimode night yes'); time.sleep(3); first(); b.add(still(8),'Settings'); at=(); bad=[]
    for w in PAGES_:
        w=tuple(w.split('>'))
        try:
            k=0
            while k<len(at) and k<len(w)-1 and at[k]==w[k]: k+=1
            for q in range(len(at)-k): press('Back'); time.sleep(.8)
            go_to(*w[k:]); at=w; im=still(8,.6); b.add(im,w[-1]); p=im.convert('L').resize((36,79)); m=sorted(p.getdata())[len(p.getdata())//2]; m<90 or bad.append(f'{w[-1]} {m}')
        except Exception as e: bad.append(f'{w}: {type(e).__name__} {e}'); first(); at=()
    says(not bad,'every page of Settings is dark in the dark',bad); b.save()
def dark2():
    """The other screens in the dark."""
    from lib import library
    b=Sheet('d-dark2',9); home(); b.add(still(8),'home'); library(); b.add(still(6),'App Library'); home(); press('Search apps and web',then='Search field'); b.add(still(6),'search'); home(); sh('for k in 1 2; do su 2000 cmd notification post -t "Letter $k" tag$k "Words $k" >/dev/null; done'); notes(); b.add(still(8),'Notification Center'); home(); controls(); b.add(still(8),'Control Center'); home(); off_on(); ours(); time.sleep(3); b.add(still(8),'lock screen'); sh('wm dismiss-keyguard'); time.sleep(2); home(); press('Phone'); time.sleep(6); b.add(still(8),'Phone app'); home(); sh('cmd uimode night no'); time.sleep(2); says(True,'the other screens in the dark: to be looked at'); b.save()
def pull(name,x):
    """One of the centres, down from the upper edge."""
    vp.move(x,200,500,x,3); vp.up(); until(lambda: 'PanelActivity' in top(),60); time.sleep(6)
def large():
    b=Sheet('d-large',9); sh('settings put system font_scale 1.3; wm density 540'); time.sleep(8); home(); b.add(still(12),'home, letters 1.3, display large'); first(); b.add(still(8),'Settings')
    for w in ('Wallpaper','iPhone status bar','Control Center'): first(); go_to(w); b.add(still(8),w)
    home(); drag(180,600,180,200,350,60); time.sleep(3); b.add(still(8),'App Library'); home(); pull('controls',294); b.add(still(12),'Control Center itself'); back(); time.sleep(3); home(); pull('notes',66); b.add(still(12),'Notification Center itself'); back(); time.sleep(3); home(); sh('settings put system font_scale 1.0; wm density reset'); time.sleep(40); home(); time.sleep(6); b.add(still(12),'back to normal'); says(True,'large letters: to be looked at'); b.save()
def boot():
    b=Sheet('d-boot',6); s0=kept('launcherSettings'); w0=kept('homeWidgets'); sh('reboot'); time.sleep(20); t=time.time(); subprocess.run(ADB+['wait-for-device'],timeout=900)
    until(lambda: sh('getprop sys.boot_completed',30)=='1',900,5); print(f'booted {time.time()-t:.0f}s'); subprocess.run(ADB+['root'],capture_output=True); time.sleep(5); subprocess.run(ADB+['wait-for-device'],timeout=300)
    ok=until(lambda: 'LockScreenActivity' in top() or 'MainActivity' in top(),400,4); time.sleep(15); b.add(still(20),'after the start'); print(top(),f'{time.time()-t:.0f}s'); a=sh('settings get secure enabled_accessibility_services'); says('LockScreenService' in a,'the access is still on',a); n=until(lambda: int(sh('dumpsys -t 60 window windows | grep -c PhoneThemesStatusBar') or 0)>0,200,4); says(n,'the status bar is there again by itself'); sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME'); time.sleep(8); b.add(still(20),'home screen'); says(kept('launcherSettings')==s0 and kept('homeWidgets')==w0,'all settings and widgets as before'); off_on(); ok=ours(90); time.sleep(5); b.add(still(12),'lock screen'); says(ok,'the lock screen too',top()); b.save()
P2=dict(dark=dark,dark2=dark2,large=large,boot=boot)
if __name__=='__main__': main(P2)
