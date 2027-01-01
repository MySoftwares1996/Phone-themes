import sys,io,contextlib
src=open('make.py').read().split("count=dict(")[0]
exec(src)
for t,_,_,rows in AREAS:
    r=[(n,state(n,w,h)) for n,w,h in rows]
    a=[n for n,s in r if s[0]=='again']; o=[n for n,s in r if s[0]=='todo']; d=len(rows)-len(a)-len(o)
    print(f'## {t}: {d}/{len(rows)}'); 
    if a: print('   AGAIN:',' | '.join(a))
    if o: print('   TODO:',' | '.join(o))
