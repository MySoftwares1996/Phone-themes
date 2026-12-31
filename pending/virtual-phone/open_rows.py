# Prints the rows of the report that are not done yet, with what each is looked for by.
import os,sys,io,contextlib
S=os.environ['S']; src=open(S+'/report/make.py').read().split('def font(codes)')[0]
sys.argv=['x']; exec(src)
for title,ic,tint,rows in AREAS:
    r=[(n,how,state(n,w,how)[0]) for n,w,how in rows]; o=[x for x in r if x[2] in('again','todo')]
    if o:
        print(f'## {title} {len(r)-len(o)}/{len(r)}')
        for n,how,st in o: print(f'  {st:5} {n[:70]:70} <- {how[:80]}')
