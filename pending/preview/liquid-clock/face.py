import json,sys,pathops
from pathops import Path,LineCap,LineJoin,PathOp,op
D=json.load(open(sys.argv[1])); W=D['W']; out={}
for ch,ws in D['all'].items():
    out[ch]=[]
    for g in ws:
        tot=Path()
        for o in g['ops']:
            p=Path(fillType=pathops.FillType.EVEN_ODD if o.get('r')=='evenodd' else pathops.FillType.WINDING)
            for c in o['p']:
                a=c[1:]
                {'M':lambda:p.moveTo(*a),'L':lambda:p.lineTo(*a),'C':lambda:p.cubicTo(*a),'Z':lambda:p.close()}[c[0]]()
            if o['k']=='stroke': p.stroke(o['s'],LineCap.BUTT_CAP,LineJoin.MITER_JOIN,20)
            p.simplify(fix_winding=True); tot=op(tot,p,PathOp.UNION,fix_winding=True)
        cmds='';n=[]; gap=W*(.105 if ch==':' else .12); dx=gap/2; 
        for verb,pts in tot:
            v={'moveTo':'M','lineTo':'L','curveTo':'C','qCurveTo':'Q','closePath':'Z','endPath':'Z'}
            k=verb if isinstance(verb,str) else {0:'moveTo',1:'lineTo',2:'qCurveTo',4:'curveTo',5:'closePath'}[int(verb)]
            if k=='qCurveTo' and len(pts)>2:
                q=list(pts)
                for i in range(len(q)-1):
                    e=q[i+1] if i==len(q)-2 else ((q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2); cmds+='Q'; n+=[round(q[i][0]+dx),round(q[i][1]),round(e[0]+dx),round(e[1])]
                continue
            cmds+=v[k]
            for x,y in pts: n+=[round(x+dx),round(y)]
        out[ch].append([round(g['w']+gap),cmds,n])
json.dump(out,open(sys.argv[2],'w'),separators=(',',':')); print({k:len(v[1][1]) for k,v in out.items()})
