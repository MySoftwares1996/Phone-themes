# make.py: reads the logs of the tests and writes the report page (index.html). "Now on the phones" comes from $S/now.txt, one line for each phone.
import os,re,sys,glob,html,base64,json,fnmatch,datetime as dt
S=os.environ['S']; sys.path[:0]=[S+'/report',S+'/py']
from list import AREAS,CANNOT,HAND,FOUND
IST=dt.timezone(dt.timedelta(hours=5,minutes=30)); e=html.escape
def clock(t): return dt.datetime.fromtimestamp(t,IST).strftime('%-I:%M %p').lower()
def when(t): return dt.datetime.fromtimestamp(t,IST).strftime('%-d %b, ')+clock(t)
SINCE=dt.datetime(2026,12,31,20,29,tzinfo=dt.timezone.utc).timestamp()  # the app of 1 January is on the phones from here on
starts={}
for l in open(S+'/starts.txt'):
    a=l.split(); starts[a[0]]=int(a[1])
lines=[]                                             # (time, log, ok, words)
for f in glob.glob(S+'/*.txt'):
    n=os.path.basename(f)[:-4]
    if n not in starts or os.path.islink(f): continue
    for l in open(f,errors='replace'):
        m=re.match(r'\s*(\d+)s (PASS|FAIL) (.*)',l)
        if m: lines.append((starts[n]+int(m[1]),n,m[2]=='PASS',m[3].strip()))
lines.sort()
def options(w):
    m=re.search(r"(\[.*?\]) was ",w); return ', '.join(re.findall(r"['\"]([^'\"]+)['\"]",m[1])) if m else ''
def state(name,what,how):
    """ok mended again todo, the words under the name, the time."""
    t=None; st='todo'
    if how.startswith('ok@'):
        h,_,more=how[3:].partition('|'); day=30
        if h[2]=='-': day=int(h[:2]); h=h[3:]
        t=dt.datetime(*((2027,1) if day<15 else (2026,12)),day,int(h[:2]),int(h[3:5]),tzinfo=dt.timezone.utc).timestamp(); st='ok'; what=what+(': '+more if more else '')
    else:
        log,key='*',how
        m=re.match(r'^([\w-]+\*)/(.*)$',how)
        if m: log,key=m[1],m[2]
        whole=key.endswith('$'); key=key.rstrip('$')
        hits=[x for x in lines if fnmatch.fnmatch(x[1],log) and ((x[3]==key or re.fullmatch(re.escape(key)+r'( \d+s)?',x[3])) if whole else x[3].startswith(key))]
        if hits:
            t,_,ok,w=hits[-1]; st='ok' if ok else 'again'; o=options(w)
            if o: what+=': '+o
            elif key.startswith('switch '): what+=': switched and switched back'
    if name in HAND and st!='ok' or name in HAND and HAND[name][0] in('mended','again!'): st,what=HAND[name]; st=st.rstrip('!')
    return st,what,(when(t) if t and st in('ok','mended') else ''),bool(t and t>=SINCE and st in('ok','mended') and not how.startswith('ok@'))
def font(codes):
    import io
    from fontTools import subset
    from fontTools.ttLib import TTFont
    f=TTFont('/home/user/Phone-themes/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'); o=subset.Options(); o.flavor='woff2'; s=subset.Subsetter(o); s.populate(unicodes=codes); s.subset(f); f.flavor='woff2'; b=io.BytesIO(); f.save(b); return base64.b64encode(b.getvalue()).decode()
G=json.load(open('/home/user/Phone-themes/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json'))
icon=lambda n: f'<i class="ion">&#{G[n]};</i>'
WORD={'ok':'Done','mended':'Mended and done','again':'Not passed yet, tried again','todo':'Not yet'}
SIGN={'ok':icon('checkmark'),'mended':icon('checkmark'),'again':icon('sync'),'todo':''}
count=dict(ok=0,mended=0,again=0,todo=0); cards=[]; links=[]; fresh=0
for k,(title,ic,tint,rows) in enumerate(AREAS):
    li=[]; done=0
    for name,what,how in rows:
        st,words,t,new=state(name,what,how); count[st]+=1; fresh+=new; done+=st in('ok','mended')
        li.append(f'<li class="{st}"><span class="tick" role="img" aria-label="{WORD[st]}">{SIGN[st]}</span><div><b>{e(name)}</b>{f"<small>{e(words)}</small>" if words else ""}</div><time>{t}</time></li>')
    full=' full' if done==len(rows) else ''
    links.append(f'<a href="#a{k}" class="{full.strip()}">{e(title.split(",")[0])} <span>{done}/{len(rows)}</span></a>')
    cards.append(f'<section id="a{k}"><h2><span class="round" style="background:{tint}">{icon(ic)}</span><span>{e(title)}</span><em class="{full.strip()}">{done} of {len(rows)}</em></h2><ul>{"".join(li)}</ul></section>')
all_=sum(count.values()); done=count['ok']+count['mended']; part=done/all_
now=[l.strip() for l in open(S+'/now.txt') if l.strip()] if os.path.exists(S+'/now.txt') else []
found=''.join(f'<li class="{"mended" if "to be looked" not in s and "to be tried" not in s else "again"}"><span class="tick">{icon("checkmark" if "to be looked" not in s and "to be tried" not in s else "sync")}</span><div><b>{e(a)}</b><small>{e(b)}</small><i class="now">{e(s)}</i></div></li>' for a,b,s in FOUND)
page=open(S+'/report/page.html').read()
R=26; C=2*3.14159*R
for k,v in dict(FONT=font([G[n] for n in set([a[1] for a in AREAS])|{'checkmark','sync','phone-portrait','construct','close-circle'}]),WHEN=clock(dt.datetime.now().timestamp()),DAY=dt.datetime.now(IST).strftime('%-d %B %Y'),DONE=str(done),FRESH=str(fresh),ALL=str(all_),PERCENT=f'{part*100:.0f}',ARC=f'{C*part:.1f} {C:.1f}',AGAIN=str(count['again']),TODO=str(count['todo']),MENDED=str(len(FOUND)),
    NOW=''.join(f'<li><span class="tick run">{icon("phone-portrait")}</span><div><b>Phone {i+1}</b><small>{e(n)}</small></div></li>' for i,n in enumerate(now)),LINKS=''.join(links),CARDS=''.join(cards),FOUND=found,
    CANNOT=''.join(f'<li class="no"><span class="tick">{icon("phone-portrait")}</span><div><b>{e(a)}</b><small>{e(b)}</small></div></li>' for a,b in CANNOT)).items(): page=page.replace('{{'+k+'}}',v)
open(S+'/report/index.html','w').write(page); print(count,all_,f'{part*100:.0f}%',len(page))
