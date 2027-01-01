cd $1; echo "(globalThis as any).t0 = Date.now(); export {};" > src/t0.ts
python3 - <<'P'
s=open('index.ts').read(); open('index.ts','w').write("import './src/t0';\n"+s)
s=open('App.tsx').read(); a="  useEffect(makeDialerReady, []);\n"; assert a in s
open('App.tsx','w').write(s.replace(a,a+"  useEffect(() => { console.log('HOMEUP ' + (Date.now() - (globalThis as any).t0)); }, []);\n"))
P
