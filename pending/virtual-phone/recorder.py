# recorder.py: the phone's own screen recorder (an imitation of it) in the pill: it is there, small; the card's Pause, Resume and Stop really do it.
from cc2 import *
import json, html
R0='com.probe.screenrecorder'; XML=f'/data/data/{P}/shared_prefs/launcher_kit.xml'
def tuned(**k):
    """What the launcher is told for this phone alone (setting:recentsTune): which app counts as the phone's recorder."""
    esc=lambda v: html.escape(json.dumps(v),quote=True).replace("'",'&apos;')
    sh(f'am force-stop {P}'); f=SHOTS+'/prefs.xml'; subprocess.run(ADB+['pull',XML,f],capture_output=True); s=open(f).read(); was=re.search(r'"setting:recentsTune">([^<]*)',s); d=json.loads(html.unescape(was.group(1))) if was else {}
    d.update(k); d={a:v for a,v in d.items() if v is not None}; s=re.sub(r'\s*<string name="setting:recentsTune">[^<]*</string>','',s)
    if d: s=s.replace('</map>',f'    <string name="setting:recentsTune">{esc(d)}</string>\n</map>')
    open(f,'w').write(s); subprocess.run(ADB+['push',f,XML],capture_output=True); sh(f'u=$(stat -c %u:%g /data/data/{P}); chown $u {XML}; chmod 660 {XML}; restorecon {XML}')
    subprocess.run(['bash',S+'/on.sh'],capture_output=True); home(); time.sleep(3)
def said(): return sh("logcat -d -s RECFAKE:I | grep -oE 'RECORDING|PAUSED|GOES ON|STOPPED and saved'").split('\n')
def recorder():
    b=Sheet('r-record',10); tuned(recorder=R0); sh(f'appops set {R0} SYSTEM_ALERT_WINDOW allow; pm grant {R0} android.permission.POST_NOTIFICATIONS'); base=black(still(6)); sh(f'logcat -c; cmd activity start-activity -n {R0}/.Rec >/dev/null'); time.sleep(7); home(); im=still(8,1); b.add(im,'it records'); says('RECORDING' in said() and black(im)-base<=4,'recorder: the pill stays small',said()); print('wide',wide(im))
    def card():
        tap(180,24); t=time.time()
        while time.time()-t<18:
            if black(look())-base>35: time.sleep(1.5); return look()
        return look()
    im=card(); b.add(im,'its card'); says(black(im)-base>35,'recorder: a tap opens the card'); 
    for name,x,word in (('Pause',100,'PAUSED'),('Resume',100,'GOES ON'),('Stop',259,'STOPPED and saved')):
        if black(look())-base<=35: b.add(card(),'the card again')
        t=time.time(); tap(x,112); ok=until(lambda: word in said(),40); time.sleep(2.5); b.add(look(),f'{name} after {time.time()-t:.0f}s'); says(ok,f'recorder: {name} really does it',said())
    time.sleep(4); tap(180,660); time.sleep(2); home(); im=still(8,1); b.add(im,'after it'); says(wide(im)<110 and black(im)-base<=4 and '0' == sh(f"dumpsys notification | grep -c 'pkg={R0}'"),'recorder: gone from the pill',wide(im)); print(log('recorder',14)); b.save(); tuned(recorder=None)
if __name__=='__main__': main(dict(recorder=recorder))
