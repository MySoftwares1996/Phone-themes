# both.sh: a picture of both phones beside each other in $S/snap/both.png, and what is in front.
A="$S/sdk/platform-tools/adb"
for k in 1 2; do p=$([ $k = 1 ] && echo 5556 || echo 5558); (timeout 40 $A -s emulator-$p exec-out screencap > $S/snap/p$k.raw 2>/dev/null; echo "$k $(timeout 15 $A -s emulator-$p shell 'cut -d" " -f1-2 /proc/loadavg; dumpsys window 2>/dev/null | grep -m1 mCurrentFocus' | tr '\n' ' ')") & done; wait
python3 - <<'P'
import os,struct
from PIL import Image
S=os.environ['S']; o=Image.new('RGB',(740,791),'white')
for i,k in enumerate((1,2)):
    d=open(f'{S}/snap/p{k}.raw','rb').read()
    if len(d)<1000: print('no picture of',k); continue
    w,h=struct.unpack('<2I',d[:8]); im=Image.frombytes('RGBA',(w,h),d[len(d)-w*h*4:]).convert('RGB'); o.paste(im.resize((360,791)),(i*380,0))
o.save(S+'/snap/both.png')
P
date -u +%T
