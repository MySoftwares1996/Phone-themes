"""top.py how…: only the top rows of the screen, as often as the phone can, while a finger goes home (gesture|key, with centre- before it: from an open centre)."""
import os,sys,time,subprocess,struct
sys.path.insert(0,os.environ['S'])
import finger
S=os.environ['S']; A=[S+'/sdk/platform-tools/adb','-s',os.environ.get('ANDROID_SERIAL','emulator-5554')]; W=1080; H=160
def sh(c,t=100): return subprocess.run(A+['shell',c],capture_output=True,text=True,timeout=t).stdout.strip()
def series(act,secs):
    """pictures of the top for so many seconds, act() a moment after the first"""
    sh('rm -rf /data/local/tmp/t; mkdir -p /data/local/tmp/t; touch /data/local/tmp/t/go')
    p=subprocess.Popen(A+['shell',f'cd /data/local/tmp/t; i=100; while [ -e go ]; do a=$(date +%s.%N); screencap | head -c {16+W*H*4} > $i.raw; echo $i $a $(date +%s.%N) >> times; i=$((i+1)); done'])
    time.sleep(1.5); act(); time.sleep(secs); sh('rm /data/local/tmp/t/go'); p.wait(60)
    subprocess.run(['rm','-rf',S+'/t']); subprocess.run(A+['pull','/data/local/tmp/t',S+'/t'],capture_output=True,timeout=100)
    out=[]
    for l in open(S+'/t/times'):
        i,a,b=l.split(); d=open(f'{S}/t/{i}.raw','rb').read()
        if len(d)<16+W*H*4: continue
        px=lambda x,y:tuple(d[16+(y*W+x)*4:16+(y*W+x)*4+3])
        v=sorted(px(x,y)[0] for x in range(40,200,3) for y in range(30,110,3)); n=len(v); base=v[n//2]
        dark=sum(x<base-45 for x in v)/n; lite=sum(x>base+45 for x in v)/n
        out.append((float(a),float(b),px(12,126),px(12,150),'BLACK' if dark>lite else 'white' if lite>0 else '-'))
    return out
def hm(t): return time.strftime('%M:%S',time.gmtime(t))+f'{t%1:.2f}'[1:]
def events(): return sh("logcat -b events -d -v epoch | grep -E 'wm_on_(paused|resume|start|stop)_called' | sed -E 's/\\(.*\\): /: /' | cut -c1-120").splitlines()
def tell(out):
    seen=None; rows=[]
    for a,b,bar,page,w in out:
        k=(bar,page,w)
        rows.append((a,f'{hm(a)}-{hm(b)[-5:]}  bar {bar} page {page} words {w}{"   <-- other than the page" if max(abs(x-y) for x,y in zip(bar,page))>26 else ""}'))
    for l in events():
        f=l.split(); 
        try: rows.append((float(f[0]),f'{hm(float(f[0]))}        {f[1]} {" ".join(f[2:])}'))
        except ValueError: pass
    for l in sh('logcat -d -v epoch -s PhoneThemes').splitlines():
        try: rows.append((float(l.split()[0]),f'{hm(float(l.split()[0]))}        {l.split("PhoneThemes")[-1]}'))
        except (ValueError,IndexError): pass
    first=out[0][0] if out else 0
    for t,l in sorted(rows):
        if t>=first-1: print(l)
if __name__=='__main__':
    for how in sys.argv[1:]:
        print('=====',how,flush=True); sh('input keyevent KEYCODE_HOME; sleep 5; am start -n com.android.settings/.Settings >/dev/null 2>&1; sleep 9')
        if 'centre' in how: sh('input swipe 200 6 200 600 1000; sleep 13')
        sh('logcat -c; logcat -b events -c')
        tell(series((lambda: sh('input keyevent KEYCODE_HOME')) if 'key' in how else (lambda: finger.swipe(540,2372,540,900,260)),20))
