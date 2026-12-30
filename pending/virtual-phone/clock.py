import time,sys
from eyes import *
t=time.time(); R.start(); print('start',round(time.time()-t,1))
for w in ('all','all','front','all','all'):
    t=time.time(); R.p.stdin.write((w+'\n').encode())
    n=0
    while True:
        l=R.line(60); n+=1
        if l.startswith('end'): break
    print(w,round(time.time()-t,2),'s',l,n)
t=time.time(); im=look(); print('look',round(time.time()-t,2))
