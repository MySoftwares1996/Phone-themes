"""unhost.py: takes the widgets of other apps out of what the launcher has stored, with the launcher stopped."""
from eyes import *
import json, html
KEY=sys.argv[1] if len(sys.argv)>1 else 'widgets'
XML=f'/data/data/{P}/shared_prefs/launcher_kit.xml'; sh(f'am force-stop {P}'); f=S+'/prefs-un.xml'; subprocess.run(ADB+['pull',XML,f],capture_output=True); s=open(f).read()
m=re.search(rf'(name="setting:{re.escape(KEY)}">)([^<]*)<',s); v=json.loads(html.unescape(m.group(2))); l=v if isinstance(v,list) else v.get('widgets') or v.get('list'); n=[w for w in l if w.get('type')!='android']; print(len(l),'→',len(n))
if isinstance(v,list): v=n
else: v['widgets' if 'widgets' in v else 'list']=n
s=s[:m.start(2)]+html.escape(json.dumps(v),quote=True)+s[m.end(2):]; open(f,'w').write(s); subprocess.run(ADB+['push',f,XML],capture_output=True); sh(f'u=$(stat -c %u:%g /data/data/{P}); chown $u {XML}; chmod 660 {XML}; restorecon {XML}')
go_home(); time.sleep(1); print([x[1] for x in __import__('w1').layout()] if False else 'ok')
