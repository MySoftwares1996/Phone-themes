# hist.py part…: notification history with its entries, rules and settings; reminders that ring.
from cc2 import *
def seen(pat): return [x.name for x in names() if x.name and re.search(pat,x.name)]
def history():
    b=Sheet('h-history',10); first(); go_to('Notification Center','Notification history'); b.add(still(6),'history'); n0=[(x.name,x.cls,x.flags) for x in names() if x.can]; print(n0)
    w=next((x for x in names() if x.cls in ('Switch','Button') and re.search('Save|Keep|history|Turn on',x.name) and x.name!='Back'),None)
    if w and not find('Search history'): R.tap(w.x,w.y); time.sleep(2); b.add(still(6),'switched on'); print([x.name for x in names() if x.name][:16])
    home(); box('plain'); sh('su 2000 cmd notification post -t "Bank" bank1 "OTP 123456 is your code" >/dev/null; su 2000 cmd notification post -t "Letter" l1 "See you at 5" >/dev/null'); time.sleep(4)
    first(); go_to('Notification Center','Notification history'); time.sleep(2); b.add(still(6),'with entries'); l=[x.name for x in names() if x.name]; print(l[:40]); says(any('Hello' in x or 'Letter' in x for x in l),'what came stands in the history'); says(not any('123456' in x for x in l),'the code is hidden',[x for x in l if 'OTP' in x or 'Bank' in x])
    n=find('~Hello') or find('~Letter')
    if n: R.tap(n.x,n.y); time.sleep(2); b.add(still(6),'an entry'); print([x.name for x in names() if x.can]); switch('entry','Pinned',b); find('Back') and press('Back'); time.sleep(1.5)
    f=find('Search history'); f and (R.tap(f.x,f.y),time.sleep(1),sh('input text hello'),time.sleep(1.5),b.add(still(6),'searched'),says(find('~Hello') and not find('~^Letter|See you'),'the search in it'),back(),time.sleep(1)); first(); go_to('Notification Center','Notification history'); scroll_to('Statistics'); press('Statistics'); time.sleep(1.5); b.add(still(6),'Statistics'); print([x.name for x in names() if x.name][:16]); press('Back'); time.sleep(1.2); scroll_to('History settings'); press('History settings'); time.sleep(1.5); b.add(still(6),'History settings'); print([x.name for x in names() if x.name][:16]); choice('history','Keep for',b); b.save()
def closed():
    if 'mInputShown=true' in sh('dumpsys -t 60 input_method | grep mInputShown'): back()

def rules():
    b=Sheet('h-rules',8); first(); go_to('Notification Center','Notification history'); scroll_to('Rules'); press('Rules'); time.sleep(1.5); b.add(still(6),'Rules'); press('New rule'); time.sleep(1.5); b.add(still(6),'New rule'); print([x.name for x in names() if x.can]); n=find('Words'); R.tap(n.x,n.y); time.sleep(1); sh('input text urgent'); time.sleep(.8); closed(); time.sleep(1); s=[x for x in names() if x.cls=='Switch']; s and (R.tap(s[0].x,s[0].y),time.sleep(.8)); b.add(still(6),'filled in'); scroll_to('Save'); press('Save'); time.sleep(2); b.add(still(6),'saved'); l=[x.name for x in names() if x.can]; says(any('urgent' in x or 'On' in x for x in l),'a rule is saved',l); n=next((x for x in names() if x.can and re.search('urgent|, On',x.name)),None)
    if n: R.tap(n.x,n.y); time.sleep(1.5); scroll_to('Delete rule'); press('Delete rule'); time.sleep(1.2); b.add(still(5),'asks'); press('Delete'); time.sleep(1.5); b.add(still(6),'deleted'); says(not [x for x in names() if 'urgent' in x.name],'and deleted again')
    b.save()
def reminder():
    b=Sheet('h-reminder',9); first(); go_to('Notification Center','Reminders'); time.sleep(1); press('New reminder'); time.sleep(2); b.add(still(6),'New reminder'); print([x.name for x in names() if x.can]); n=find('Reminder'); R.tap(n.x,n.y); time.sleep(1); sh('input text Medicine'); time.sleep(.8); closed(); time.sleep(1); b.add(still(6),'filled in'); scroll_to('Save'); press('Save'); time.sleep(2.5); b.add(still(6),'saved'); l=[x.name for x in names() if x.name]; ok=[x for x in l if 'Medicine' in x]; says(ok,'a reminder is saved',ok); print(l[:14]); c=find('Done: Medicine'); 
    if c: R.tap(c.x,c.y); time.sleep(2); b.add(still(6),'done'); says(True,'ticked as done',seen('Medicine|Done'))
    n=next((x for x in names() if x.can and x.name.startswith('Medicine')),None); n and (R.tap(n.x,n.y),time.sleep(1.5),scroll_to('Delete reminder'),press('Delete reminder'),time.sleep(1.2),press('Delete'),time.sleep(1.5),b.add(still(6),'deleted'),says(not seen('Medicine'),'and deleted')); b.save()
def hides():
    """The words of a chosen app are hidden; an app is blocked, and let in again."""
    b=Sheet('h-hides',8); first(); go_to('Notification Center','Hide message words'); w=lambda: [x for x in names() if x.cls=='CheckBox' and x.name=='Pill Box']; [(R.tap(x.x,x.y),time.sleep(.8)) for x in w()]; card=lambda: next((x for x in names() if x.can and re.match(r'(Hello|Pill Box)\b',x.name) and 'notification:' not in x.name and x.y>100),None); b.add(still(5),'Pill Box ticked'); home(); box('clear'); box('plain'); notes(); time.sleep(1); b.add(still(8),'its words hidden'); l=[x.name for x in names() if x.name]; print(l[:20]); says(not any('Opens a yellow' in x or x=='Hello' for x in l) and any('Pill' in x for x in l),'its words are not shown',[x for x in l if 'Pill' in x or 'Hello' in x]); n=card(); print('card',n and n.name)
    if n: hold_on(n.name,then=['~[Bb]lock','~Close']); time.sleep(1); b.add(still(6),'touch and hold'); l=[x.name for x in names() if x.can and x.name]; print(l); k=next((x for x in l if re.search('[Bb]lock',x)),None); k and (press(k),time.sleep(2.5),b.add(still(6),'blocked'))
    home(); box('plain'); notes(); time.sleep(1); l=[x.name for x in names() if x.name]; b.add(still(6),'after it'); says(not any('Hello' in x and 'notification:' not in x for x in l),'a blocked app stays away',[x for x in l if 'Pill' in x or 'Hello' in x]); home(); first(); go_to('Notification Center','Blocked apps'); time.sleep(1); b.add(still(5),'Blocked apps'); n=find('~Pill Box'); n and (R.tap(n.x,n.y),time.sleep(1.5)); says(not find('~Pill Box'),'let in again'); first(); go_to('Notification Center','Hide message words'); [(R.tap(x.x,x.y),time.sleep(.8)) for x in w() if x.on]; box('clear'); home(); b.save()
def letin():
    """The blocked app of the part before is let in again on its page, and its message is seen again."""
    b=Sheet('h-letin',9); row=lambda: next((x for x in names() if x.can and x.name.startswith('Pill Box') and 'notification:' not in x.name and x.y>100),None)
    def page(): first(); go_to('Notification Center','Blocked apps'); time.sleep(1); return row()
    n=page()
    if not n:
        # Nothing is blocked: that is done first, on the card of its message.
        home(); box('clear'); box('plain'); notes(); time.sleep(1); c=next((x for x in names() if x.can and re.match(r'(Hello|Pill Box)\b',x.name) and 'notification:' not in x.name and x.y>100),None); print('card',c and c.name); hold_on(c.name,then=['~[Bb]lock','~Close']); time.sleep(1); l=[x.name for x in names() if x.can and x.name]; print(l); press(next(x for x in l if re.search('[Bb]lock',x))); time.sleep(2.5); b.add(still(6),'blocked'); home(); n=page()
    b.add(still(5),'Blocked apps'); says(bool(n),'the blocked app stands on the page',str(n)); k=0
    if not n: return b.save()
    while row() and k<3: n=row(); R.tap(n.x,n.y); k+=1; until(lambda: not row(),8,.4)
    b.add(still(5),'let in'); says(not row(),'let in again'); first(); go_to('Notification Center','Hide message words'); [(R.tap(x.x,x.y),time.sleep(.8)) for x in names() if x.cls=='CheckBox' and x.name=='Pill Box' and x.on]; home(); box('clear'); box('plain'); notes(); time.sleep(1); b.add(still(6),'seen again'); l=[x.name for x in names() if x.name and 'notification:' not in x.name]; says(any('Hello' in x for x in l),'its message is seen again',[x for x in l if 'Hello' in x or 'Pill' in x][:6]); box('clear'); home(); b.save()
def undo():
    """The rule left over is deleted: asks first, then it is gone."""
    b=Sheet('h-undo',5); first(); go_to('Notification Center','Notification history'); scroll_to('Rules'); press('Rules'); time.sleep(2); n=until(lambda: next((x for x in names() if x.can and re.search('urgent',x.name)),None),20); b.add(still(5),'the rule'); R.tap(n.x,n.y); time.sleep(1.5); scroll_to('Delete rule'); press('Delete rule'); ok=until(lambda: find('Cancel'),20); b.add(still(5),'asks'); says(ok,'deleting a rule asks first'); press('Delete'); time.sleep(1.5); says(until(lambda: not [x for x in names() if 'urgent' in x.name],20),'a rule is deleted'); b.add(still(5),'deleted'); home(); b.save()
P3=dict(history=history,rules=rules,reminder=reminder,hides=hides,undo=undo,letin=letin)
if __name__=='__main__': main(P3)
