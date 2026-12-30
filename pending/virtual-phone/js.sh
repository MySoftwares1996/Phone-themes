#!/bin/bash
# js.sh <from.apk> <name>: for repairs in the app's own TypeScript only. Packs it anew and swaps that one file in a build made before, in under a minute; mk.sh is needed for Android code, pictures and settings.
F=$(realpath $1); N=$2; B=$S/build/app; T=$S/js; rm -rf $T; mkdir -p $T/res; $S/sync.sh; cd $B
[ -n "$AFTER" ] && bash $AFTER $B; if [ -z "$FORCE" ] && [ -n "$(cd $B && find modules/*/android/src plugins app.json -newer $F -type f | head -1)" ]; then echo "Android code is newer than $F: use mk.sh"; exit 1; fi
E=${ENTRY:-$(node -p "require('./package.json').main")}; nice -n 8 npx expo export:embed --platform android --dev false --minify false --entry-file $E --bundle-output $T/index.js --assets-dest $T/res > $T/log 2>&1 || { tail -5 $T/log; exit 1; }
(cd $T/res && find . -type f | sort) > $T/have; (cd $B/android/app/build/generated/res/react/release && find . -type f | sort) > $T/had; if [ -n "$(comm -23 $T/have $T/had)" ]; then echo "new pictures: use mk.sh"; comm -23 $T/have $T/had | head -5; exit 1; fi
nice -n 8 $B/node_modules/hermes-compiler/hermesc/linux64-bin/hermesc -emit-binary -O -max-diagnostic-width=80 -w -out $T/index.android.bundle $T/index.js || exit 1
python3 - "$F" "$T" <<'PY'
import sys,zipfile,json,uuid,time
f,t=sys.argv[1:]; a=zipfile.ZipFile(f); b=zipfile.ZipFile(t+'/un.apk','w')
for i in a.infolist():
    if i.filename.startswith('META-INF/') and i.filename.rsplit('.',1)[-1] in ('SF','RSA','MF','EC','DSA'): continue
    d=a.read(i.filename)
    if i.filename=='assets/index.android.bundle': d=open(t+'/index.android.bundle','rb').read()
    if i.filename=='assets/app.manifest': m=json.loads(d); m['id']=str(uuid.uuid4()); m['commitTime']=int(time.time()*1000); d=json.dumps(m,separators=(',',':')).encode()
    n=zipfile.ZipInfo(i.filename,(1981,1,1,1,1,2)); n.compress_type=i.compress_type; n.external_attr=i.external_attr; b.writestr(n,d,compresslevel=6)
b.close()
PY
X=$S/sdk/build-tools/36.0.0; $X/zipalign -P 16 -f 4 $T/un.apk $T/al.apk && $X/apksigner sign --ks $B/android/app/debug.keystore --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey --out $S/$N.apk $T/al.apk && ls -la $S/$N.apk; date -u
