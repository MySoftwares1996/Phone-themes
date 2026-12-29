# One row for each thing that runs: what the pill makes of it. Args: name, then "app:command:n:label:wait" …; one sheet of pictures.
: ${S:?a folder outside the project}; A=$S/sdk/platform-tools/adb; O=$S/kinds; mkdir -p $O; OUT=$1; shift; rm -f $O/$OUT-*
k=0
for c in "$@"; do
  IFS=: read app cmd n label wait <<<"$c"; k=$((k+1)); f=$(printf "%s/%s-%02d.raw" $O $OUT $k)
  timeout 60 $A shell "cmd activity start-foreground-service -n com.example.$app/com.example.pillbox.Box --es do $cmd --es n ${n:-0} >/dev/null 2>&1; sleep ${wait:-5}"
  timeout 60 $A exec-out screencap >$f; echo "${label:-$cmd}" >$f.txt; echo "$(date +%T) $cmd $(stat -c %s $f)"
done
python3 - "$O" "$OUT" <<'P'
import sys,glob,struct
from PIL import Image,ImageDraw
o,out=sys.argv[1:]; rows=[]
for f in sorted(glob.glob(f'{o}/{out}-*.raw')):
    d=open(f,'rb').read()
    if len(d)<16: print('empty',f); continue
    w,h,fmt,_=struct.unpack('<4I',d[:16])
    if len(d)<16+w*h*4: print('short',f); continue
    rows.append((open(f+'.txt').read().strip(),Image.frombytes('RGBA',(w,h),d[16:16+w*h*4]).convert('RGB').crop((0,30,w,int(w*.2)))))
H=rows[0][1].size[1]; s=Image.new('RGB',(540+230,(H+6)*len(rows)),'white'); g=ImageDraw.Draw(s)
for i,(t,im) in enumerate(rows): s.paste(im,(230,i*(H+6))); g.text((6,i*(H+6)+H//2-6),t,fill='black')
s.save(f'{o}/{out}.png'); print(len(rows),'rows')
P
