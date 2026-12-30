# see.py name [what is on the screen: words]: one picture at full height and the names on it
from eyes import *
im=look(); im.resize((540,1187)).save(f'{S}/snap/{sys.argv[1]}.png'); print(top()); w,ns=R.read(); [print('window',x) for x in w]; [print(n) for n in ns if n.name or n.can]
