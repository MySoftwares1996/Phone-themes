# The helper app twice: as "Pill Box", and under the name of a clock.
set -e
: ${S:?a folder outside the project}; T=$S/sdk/build-tools/36.0.0; J=$(ls -d $S/sdk/platforms/android-3[5-7]* | tail -1)/android.jar; cd $S/pillbox; mkdir -p out/classes
nice -n 5 javac -nowarn -source 11 -target 11 -classpath $J -d out/classes src/com/example/pillbox/*.java 2>&1 | grep -v "^Note\|warning" || true
nice -n 5 $T/d8 --lib $J --min-api 26 --output out $(find out/classes -name '*.class')
for as in pillbox alarmclock; do
  $T/aapt2 link -o out/$as.u.apk -I $J --manifest AndroidManifest.xml $([ $as = alarmclock ] && echo --rename-manifest-package com.example.alarmclock)
  (cd out && zip -q -j $as.u.apk classes.dex)
  $T/zipalign -f 4 out/$as.u.apk out/$as.a.apk
  $T/apksigner sign --ks k2.jks --ks-pass pass:${PW:-android} --out $as.apk out/$as.a.apk
done
ls -la *.apk
