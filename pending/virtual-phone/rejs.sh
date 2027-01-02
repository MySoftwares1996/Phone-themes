#!/bin/bash
# rejs.sh <old.apk> <new.apk>: the test app with new JavaScript only. Much lighter than Gradle: about a minute, 1.5 GB at the most, and the first to be ended should memory run out.
echo 1000 > /proc/self/oom_score_adj; set -e
B=$S/build/app; O=$S/rejs; T=$S/sdk/build-tools/37.0.0; mkdir -p $O; cd $S; bash sync.sh
cd $B; export NODE_OPTIONS=--max-old-space-size=1500 CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
nice -n 6 node $(node --print "require.resolve('@expo/cli',{paths:[require.resolve('expo/package.json')]})") export:embed --platform android --dev false --entry-file index.ts --bundle-output $O/a.js --assets-dest $O/res --sourcemap-output $O/a.map --minify false --max-workers 1 2>&1 | tail -4
nice -n 6 node_modules/hermes-compiler/hermesc/linux64-bin/hermesc -w -emit-binary -max-diagnostic-width=80 -O -output-source-map -out $O/a.hbc $O/a.js
python3 - "$1" "$O/raw.apk" "$O/a.hbc" "$O/res" <<'PY'
import sys,zipfile,json,uuid,time,os
old,new,hbc,res=sys.argv[1:]; a=zipfile.ZipFile(old); names=set(a.namelist())
n=0
with zipfile.ZipFile(new,'w') as b:
    for i in a.infolist():
        if i.filename.startswith('META-INF/') and i.filename.rsplit('.',1)[-1] in ('SF','RSA','MF','DSA'): continue
        d=a.read(i.filename)
        if i.filename=='assets/index.android.bundle': n=len(d); d=open(hbc,'rb').read(); assert d[:4]==b'\xc6\x1f\xbc\x03',d[:8]; print('bundle',n,'→',len(d))
        # Another update to the app, or it would go on with the JavaScript it has unpacked before.
        if i.filename=='assets/app.manifest': m=json.loads(d); m['id']=str(uuid.uuid4()); m['commitTime']=int(time.time()*1000); d=json.dumps(m).encode(); print('assets',len(m['assets']))
        j=zipfile.ZipInfo(i.filename,(1981,1,1,1,1,2)); j.compress_type=i.compress_type; j.external_attr=i.external_attr; b.writestr(j,d)
PY
$T/zipalign -f -P 16 4 $O/raw.apk $O/al.apk
$T/apksigner sign --ks $B/android/app/debug.keystore --ks-pass pass:android --key-pass pass:android --out $2 $O/al.apk
$T/apksigner verify $2 && ls -la $2; strings -n 12 $O/a.hbc | grep -c "recents_probe_none" || true
