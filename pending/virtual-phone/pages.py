# pages.py part…: every page of Settings from its top to its foot, a picture of each screen of it and all its words.
from eyes import *
WAYS={'a':['Wallpaper','Themes','Movement and touch','Home screen','Home screen>Bottom icons','Home screen>Bottom icons>First icon','Home screen>App drawer','Home screen>App drawer>Hidden apps','Home screen>Recent apps','Home screen>Work screen','Widgets'],
 'b':['Lock screen','Lock screen>Notifications','Lock screen>Emergency card','iPhone status bar','iPhone status bar>Black pill','iPhone status bar>Black pill>Apps','Notification Center','Notification Center>Hide message words','Notification Center>Blocked apps','Notification Center>Notification history'],
 'c':['Notification Center>Reminders','Control Center','Control Center>Buttons','Phone calls','Charging','Phone check','Save and restore','About and updates']}
def first():
    """Settings on its first page, at its top."""
    for k in range(12):
        ns=names()
        if find('Search settings',ns) and not find('Back',ns): break
        if find('Back',ns): R.tap(find('Back',ns).x,find('Back',ns).y); time.sleep(1.5)
        elif find('Open Settings',ns): hold_on('Open Settings',then='Search settings'); time.sleep(1.5)
        else: go_home(); time.sleep(3)
    for k in range(4):
        n=find('Search settings')
        if n and n.y>100: return
        drag(180,250,180,650,500,150); time.sleep(1)
def walk(name,ways):
    b=Sheet('pages-'+name,8)
    for way in ways:
        first(); t=time.time(); at=None
        try: go_to(*way.split('>'))
        except LookupError as e: says(False,way,str(e)); b.add(look(),'?? '+way); continue
        time.sleep(1.5); was=None; seen=[]
        for k in range(8):
            im=still(12); ns=[n for n in names() if n.name and n.t>140]
            now=sorted((n.name,round(n.t/20)) for n in ns); k and now==at and (at:='end')
            if at=='end': break
            at=now
            b.add(im,f"{way.split('>')[-1]} {k+1}"); was=im
            for n in ns:
                w=(n.cls,n.desc,n.text,n.state)
                if n.cls!='TextView' or len(n.text)>1:
                    if w not in seen: seen.append(w); print('   ',n)
            drag(180,640,180,180,600,250); time.sleep(1.2)
        says(True,way,f'{k} screens, {time.time()-t:.0f}s'); b.save()
if __name__=='__main__':
    for p in sys.argv[1:]: walk(p,WAYS[p])
    print('crashes',sh("logcat -b crash -d | grep -c 'Process: com.phonethemes'"),'errors',log('E ReactNativeJS|FATAL|ANR in com.phone',6)); print('done',FAILS)
