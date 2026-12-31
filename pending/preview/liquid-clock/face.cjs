// Records figures.js as absolute path operations.
const fs=require('fs');const src=fs.readFileSync(__dirname+'/figures.js','utf8');
const {figure,wideOf}=new Function(src+';return{figure,wideOf}')();
class Ctx{constructor(){this.m=[1,0,0,1,0,0];this.st=[];this.out=[];this.p=[]}
pt(x,y){const m=this.m;return[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]}
save(){this.st.push([...this.m])}restore(){this.m=this.st.pop()}
translate(x,y){const[a,b]=this.pt(x,y);this.m[4]=a;this.m[5]=b}
rotate(r){const c=Math.cos(r),s=Math.sin(r),m=this.m;this.m=[m[0]*c+m[2]*s,m[1]*c+m[3]*s,-m[0]*s+m[2]*c,-m[1]*s+m[3]*c,m[4],m[5]]}
beginPath(){this.p=[]}moveTo(x,y){this.p.push(['M',...this.pt(x,y)])}lineTo(x,y){this.p.push(['L',...this.pt(x,y)])}
bezierCurveTo(a,b,c,d,e,f){this.p.push(['C',...this.pt(a,b),...this.pt(c,d),...this.pt(e,f)])}closePath(){this.p.push(['Z'])}
arc(x,y,r){const k=.5522847*r;this.moveTo(x+r,y);this.bezierCurveTo(x+r,y+k,x+k,y+r,x,y+r);this.bezierCurveTo(x-k,y+r,x-r,y+k,x-r,y);this.bezierCurveTo(x-r,y-k,x-k,y-r,x,y-r);this.bezierCurveTo(x+k,y-r,x+r,y-k,x+r,y);this.closePath()}
fill(r){this.out.push({k:'fill',r:r||'nonzero',p:this.p})}stroke(){this.out.push({k:'stroke',s:this.lineWidth,p:this.p})}}
const W=1000/2.8,all={};for(const ch of'0123456789:'){all[ch]=[.17,.275,.37].map(k=>{const s=W*k,c=new Ctx(),w=wideOf(ch,W,s);figure(c,ch,w,1000,s);return{w,ops:c.out}})}
fs.writeFileSync(process.argv[2],JSON.stringify({W,all}));
