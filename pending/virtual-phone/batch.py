"""Runs a list of taps on the phone itself in one go, a picture of the bar after each choice. batch.py <name> <file with steps>"""
import sys,os,subprocess,struct,time
from PIL import Image,ImageDraw,ImageFont
S=os.environ['S']; ADB=[S+'/sdk/platform-tools/adb','-s',os.environ.get('ANDROID_SERIAL','emulator-5554')]
name,steps=sys.argv[1],sys.argv[2]; O=f'{S}/opts/{name}'; os.makedirs(O,exist_ok=True); LOW=743
W=1080; ROWS=int(os.environ.get('ROWS','200')); lines=[]; pics=[]
def tap(x,y,w): lines.append(f'input tap {round(x*3)} {round(y*3)}; sleep {w}')
for l in open(steps):
    l=l.strip()
    if not l or l[0]=='#': continue
    a=l.split(' ',1); k=a[0]; r=a[1] if len(a)>1 else ''
    if k=='tap': x,y,w=map(float,r.split()); tap(x,y,w)
    elif k=='pick':                      # row's y, which of how many answers
        y,i,n=map(float,r.split()); tap(180,y,1.5); tap(180,LOW-56*(n-1-i),2)
    elif k=='sh': lines.append(r)
    elif k=='pic': pics.append(r); lines.append(f'screencap | head -c {16+W*4*ROWS} > /data/local/tmp/b{len(pics)}.raw')
lines.append('echo done')
t=time.time(); f=f'{O}/run.sh'; open(f,'w').write('\n'.join(lines)+'\n'); subprocess.run(ADB+['push',f,'/data/local/tmp/run.sh'],capture_output=True)
p=subprocess.run(ADB+['shell','sh /data/local/tmp/run.sh'],capture_output=True,text=True); print(p.stdout[-300:],p.stderr[-300:],round(time.time()-t),'s')
H=ROWS//2; font=ImageFont.load_default(20); sheet=Image.new('RGB',(W//2+300,(H+8)*len(pics)),'white'); g=ImageDraw.Draw(sheet)
for i,label in enumerate(pics,1):
    d=subprocess.run(ADB+['exec-out',f'cat /data/local/tmp/b{i}.raw'],capture_output=True).stdout
    if len(d)<16+W*4*ROWS: print('short',label); continue
    im=Image.frombytes('RGBA',(W,ROWS),d[16:16+W*4*ROWS]).convert('RGB'); im.save(f'{O}/{i:02d}.png'); sheet.paste(im.resize((W//2,H),Image.LANCZOS),(300,(i-1)*(H+8))); g.text((8,(i-1)*(H+8)+H//2-12),label,fill='black',font=font)
sheet.save(f'{S}/opts/{name}.png'); print('sheet',sheet.size)
