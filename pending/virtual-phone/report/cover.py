# cover.py: each test still open, with the script that prints it, and whether that script is in a queue.
import re,glob,os
exec(open('make.py').read().split("count=dict(")[0])
src={os.path.basename(f):open(f).read() for f in glob.glob(S+'/*.py') if 'bak' not in f and '.old' not in f}
q=open(S+'/q-1.txt').read()+open(S+'/q-2.txt').read()
for t,_,_,rows in AREAS:
    for n,w,h in rows:
        s=state(n,w,h)
        if s[0] in('ok','mended'): continue
        k=h.split('/',1)[1] if re.match(r'^[\w-]+\*/',h) else h; k=k.rstrip('$')
        c=k.split(': ',1)[-1]
        f=[x for x,y in src.items() if k in y] or ['~'+x for x,y in src.items() if c in y] 
        print(s[0][:5],'|',t[:14],'|',n[:44],'|',h[:46],'|',' '.join(x+('*' if x.strip('~') in q else '') for x in f[:5]))
