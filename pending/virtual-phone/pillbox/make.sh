# The helper app four times: as "Pill Box", under the name of a clock, as one without an icon on the home screen, and as a
# calculator that does not say it is one; and two galleries that give test photos.
set -e
: ${S:?a folder outside the project}; T=$S/sdk/build-tools/36.0.0; J=$(ls -d $S/sdk/platforms/android-3[5-7]* | tail -1)/android.jar; cd $S/pillbox; mkdir -p out/classes
nice -n 5 javac -nowarn -source 11 -target 11 -classpath $J -d out/classes src/com/example/pillbox/*.java 2>&1 | grep -v "^Note\|warning" || true
nice -n 5 $T/d8 --lib $J --min-api 26 --output out $(find out/classes -name '*.class')
while read -r as manifest name; do
  sed "s/\${authority}/$name.shots/" $manifest > out/$as.xml
  $T/aapt2 link -o out/$as.u.apk -I $J --manifest out/$as.xml $([ $as = pillbox ] || echo --rename-manifest-package $name)
  (cd out && zip -q -j $as.u.apk classes.dex)
  $T/zipalign -f 4 out/$as.u.apk out/$as.a.apk
  $T/apksigner sign --ks k2.jks --ks-pass pass:${PW:-android} --out $as.apk out/$as.a.apk
done <<'LIST'
pillbox AndroidManifest.xml com.example.pillbox
alarmclock AndroidManifest.xml com.example.alarmclock
quietbox Quiet.xml com.example.quiet
calculator Calc.xml com.coloros.calculator
gallery Gallery.xml com.example.gallery
gallery2 Gallery.xml com.example.album
LIST
ls -la *.apk
