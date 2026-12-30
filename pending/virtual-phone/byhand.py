import sys
from vp import *
for a in sys.argv[1:]:
    if a[0]=='w': time.sleep(float(a[1:])); continue
    x,y=map(float,a.split(',')); put(x,y); time.sleep(.09); up()
look().resize((540,1187)).save(S+'/snap/x.png')
