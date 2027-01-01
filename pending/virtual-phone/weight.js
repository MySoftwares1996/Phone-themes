// Weight of what is loaded at start: walks static imports (not require() in functions) from index.ts through own files.
const fs=require('fs'),path=require('path'); const root=process.cwd(); const seen=new Map();
const res=(from,r)=>{ if(!r.startsWith('.'))return null; const b=path.resolve(path.dirname(from),r); for(const e of ['','.tsx','.ts','.android.tsx','.android.ts','.js','.json','/index.ts','/index.tsx']){const f=b+e; if(fs.existsSync(f)&&fs.statSync(f).isFile())return f;} return null;};
const cut=(process.env.CUT||'').split(',').filter(Boolean);
(function walk(f){ if(seen.has(f)||cut.some(c=>f.endsWith(c)))return; const s=fs.readFileSync(f,'utf8'); seen.set(f,s.length); if(f.endsWith('.json'))return; for(const m of s.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?from\s+)?['"]([^'"]+)['"]/gm)){const g=res(f,m[1]); if(g)walk(g);} })(path.join(root,'index.ts'));
const g={}; let t=0; for(const [f,n] of seen){const k=path.relative(root,f).split('/').slice(0,3).join('/').replace(/\/[^/]*\.\w+$/,''); g[k]=(g[k]||0)+n; t+=n;}
console.log(seen.size,'files',t,'bytes'); for(const [k,n] of Object.entries(g).sort((a,b)=>b[1]-a[1]).slice(0,25))console.log(n,k);
