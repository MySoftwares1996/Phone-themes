const ts=require(__dirname+'/../../node_modules/typescript'),fs=require('fs');const R=__dirname+'/../../src/lockscreen/';
const js=ts.transpileModule(fs.readFileSync(R+'figures.ts','utf8'),{compilerOptions:{module:'commonjs',target:'es2022'}}).outputText;
const m={exports:{}};new Function('module','exports','require',js)(m,m.exports,()=>({WEIGHTS:['light','regular','heavy']}));const {figures}=m.exports;
const soft=JSON.parse(fs.readFileSync(R+'faces/soft.json'));
const out={};const add=(n,t,o)=>{const s=figures(t,{maxWidth:320,weight:'regular',pad:14,...o});out[n]=s};
add('a','9:41',{high:184});add('b','10:28',{high:184});add('c','12:35',{high:262});add('d','6:07',{high:112});add('e','8:59',{high:184,weight:'light'});add('f','3:24',{high:184,weight:'heavy'});
let x=0,parts=[];const k=.0145;for(const ch of 'Fri, 1 Jan'){if(ch===' '){x+=330;continue}const g=soft[ch]||soft['l'];const[adv,c,a]=g[0];let i=0,d='';for(const q of c){const n=q==='Z'?0:q==='C'?3:q==='Q'?2:1;d+=q;for(let j=0;j<n;j++,i+=2)d+=(j?' ':'')+(a[i]+x)+' '+a[i+1]}parts.push(`f ${k} ${k} 14 14 0|${d}`);x+=adv}
out.date={parts,wide:x*k,high:14.5,pen:0,ends:[]};
fs.writeFileSync(process.argv[2],Object.entries(out).map(([n,s])=>[n,s.wide,s.high,s.pen,s.ends.join(' '),...s.parts].join('\t')).join('\n'));
