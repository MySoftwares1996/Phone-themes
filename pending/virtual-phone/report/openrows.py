import sys
src=open('make.py').read().split("count=dict(")[0]; exec(src)
tot=0
for t,_,_,rows in AREAS:
    for n,w,h in rows:
        s=state(n,w,h)
        if s[0] in('again','todo'):
            tot+=1
            log,key='*',h
            m=re.match(r'^([\w-]+\*)/(.*)$',h)
            if m: log,key=m[1],m[2]
            k=key.rstrip('$'); hits=[x for x in lines if fnmatch.fnmatch(x[1],log) and x[3].startswith(k)]
            last=hits[-1] if hits else None
            print(f"{t[:28]:28} | {n} | {s[0]} | {s[1][:150]} | how={h[:60]} | {(when(last[0])+' '+last[1]+' '+('PASS' if last[2] else 'FAIL')+' '+last[3][:170]) if last else '-'}")
print(tot)
