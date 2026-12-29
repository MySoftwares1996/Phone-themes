# snap.sh name [tap x y wait]…  (dp): taps, then one picture at a third of the size, with a ruler in dp down the left side.
: ${S:?a folder outside the project}; A="$S/sdk/platform-tools/adb -s ${ANDROID_SERIAL:-emulator-5554}"; N=$1; shift
C=""; while [ $# -gt 0 ]; do case $1 in
 tap) C="$C input tap $(( $2 * 3 )) $(( $3 * 3 )); sleep $4;"; shift 4;;
 hold) C="$C input swipe $(( $2 * 3 )) $(( $3 * 3 )) $(( $2 * 3 )) $(( $3 * 3 )) 1300; sleep $4;"; shift 4;;
 up) C="$C input swipe 540 1900 540 900 900; sleep $2;"; shift 2;;
 home) C="$C input keyevent KEYCODE_HOME; sleep $2;"; shift 2;;
 back) C="$C input keyevent KEYCODE_BACK; sleep $2;"; shift 2;;
 wait) C="$C sleep $2;"; shift 2;;
esac; done
[ -n "$C" ] && timeout 100 $A shell "$C"
mkdir -p $S/snap; timeout 60 $A exec-out screencap > $S/snap/$N.raw
python3 - $S/snap/$N <<'P'
import sys,struct
from PIL import Image,ImageDraw
p=sys.argv[1]; d=open(p+'.raw','rb').read(); w,h,_,_=struct.unpack('<4I',d[:16]); im=Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB'); im.save(p+'.png')
s=im.resize((w//2,h//2)); o=Image.new('RGB',(w//2+34,h//2),'white'); o.paste(s,(34,0)); g=ImageDraw.Draw(o)
for y in range(0,h//3,20): g.line((22 if y%100 else 0,y*1.5,34,y*1.5),fill='black'); (y%40==0) and g.text((0,y*1.5),str(y),fill='red')
o.save(p+'-r.png')
P
