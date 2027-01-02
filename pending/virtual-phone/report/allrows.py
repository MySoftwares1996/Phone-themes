import sys,io,contextlib
src=open('make.py').read().split("count=dict(")[0]
exec(src)
want=sys.argv[1:] 
for t,_,_,rows in AREAS:
    if want and not any(w.lower() in t.lower() for w in want): continue
    print('##',t)
    for n,w,h in rows: print('  ',state(n,w,h),n,'|',h)
