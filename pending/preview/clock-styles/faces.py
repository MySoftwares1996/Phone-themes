"""Letters as numbers: each glyph's outline, 0..1000 from the foot of the figures to their top; light and heavy where the font has both."""
import json,sys,os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
D=os.path.dirname(os.path.abspath(__file__))+'/../ttf/'
FACES=[('classic','figtree',dict(wght=300),dict(wght=900)),('soft','nunito',dict(wght=300),dict(wght=1000)),('tall','antonio',dict(wght=100),dict(wght=700)),
 ('serif','fraunces',dict(wght=300,opsz=144,SOFT=0,WONK=0),dict(wght=900,opsz=144,SOFT=0,WONK=0)),('wide','unbounded',dict(wght=200),dict(wght=900)),('stencil','stencil',dict(wght=300,opsz=72),dict(wght=900,opsz=72)),
 ('slab','alfa',None,None),('bubble','bagel',None,None),('deco','limelight',None,None),('lines','monoton',None,None),('tube','tiltneon',dict(XROT=0,YROT=0),None),('dots','doto',dict(wght=900,ROND=100),None),
 ('swing','shrikhand',None,None),('brush','caveat',None,None),('hindi','baloo',dict(wght=400),dict(wght=800)),('telugu','tammudu',dict(wght=400),dict(wght=800))]
import pathops
LET='ADFJMNOSTWabcdeghilmnoprstuvy,'; DIG='0123456789:'
SUB={'hindi':'०१२३४५६७८९:','telugu':'౦౧౨౩౪౫౬౭౮౯:'}
def cut(font,loc):
    f=TTFont(D+font+'.ttf')
    if loc is not None and 'fvar' in f:
        axes={a.axisTag:(a.minValue,a.maxValue) for a in f['fvar'].axes}; full={t:min(max(loc.get(t,0),lo),hi) for t,(lo,hi) in axes.items()}
        f=instantiateVariableFont(f,full,overlap=0)
    return f
def clean(f,name):
    gs=f.getGlyphSet(); p=pathops.Path(); gs[name].draw(p.getPen(glyphSet=gs)); p.simplify(fix_winding=True,keep_starting_points=False); q=DecomposingRecordingPen(gs); p.draw(q); return q.value
def rec(f,ch):
    gs=f.getGlyphSet(); n=f.getBestCmap().get(ord(ch))
    if n is None: return None
    # Figures that stand on the line, all as tall, where the font's own are not.
    if ch.isdigit():
        for alt in (n+'.lf',n+'.lnum',n+'.ln'):
            if alt in gs: n=alt; break
    return n,gs[n].width,clean(f,n)
def pack(v,scale,off):
    cmds=[];nums=[]
    for op,pts in v:
        if op=='moveTo': cmds.append('M'); nums+=[pts[0]]; cur=pts[0]
        elif op=='lineTo': cmds.append('L'); nums+=[pts[0]]
        elif op=='curveTo': 
            assert len(pts)==3; cmds.append('C'); nums+=list(pts)
        elif op=='qCurveTo':
            if pts[-1] is None:
                q=list(pts[:-1]); start=((q[-1][0]+q[0][0])/2,(q[-1][1]+q[0][1])/2); cmds.append('M'); nums+=[start]; pts=q+[start]
            q=list(pts)
            for i in range(len(q)-1):
                c=q[i]; e=q[i+1] if i==len(q)-2 else ((q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2); cmds.append('Q'); nums+=[c,e]
        elif op in('closePath','endPath'): cmds.append('Z')
    return ''.join(cmds),[round(z) for x,y in nums for z in ((x)*scale,1000-(y-off)*scale)]
out={}
for name,font,lo,hi in FACES:
    mid={k:lo[k]+(hi[k]-lo[k])*0.5 for k in lo} if hi else None
    fonts=[cut(font,lo),cut(font,mid),cut(font,hi)] if hi else [cut(font,lo)]; figs=SUB.get(name,DIG); g={}
    from fontTools.pens.boundsPen import BoundsPen
    def box(f,ch):
        gs=f.getGlyphSet(); r=rec(f,ch); bp=BoundsPen(gs); gs[r[0]].draw(bp); return bp.bounds
    def frame(f):
        bs=[box(f,c) for c in (figs[:10])]; top=sorted(x[3] for x in bs)[5]; low=sorted(x[1] for x in bs)[5]; return 1000/(top-low),low
    fr=[frame(f) for f in fonts]
    for ch,key in list(zip(figs,DIG))+([(c,c) for c in LET] if name not in SUB else []):
        e=[]
        for k in (range(len(fonts)) if key in DIG else [len(fonts)//2]):
            r=rec(fonts[k],ch); c,n=pack(r[2],*fr[k]); e.append([round(r[1]*fr[k][0]),c,n])
        g[key]=e
    out[name]=g; print(name,len(g),len(json.dumps(g,separators=(',',':'))))
json.dump(out,open(sys.argv[1],'w'),separators=(',',':')); print(os.path.getsize(sys.argv[1]))
