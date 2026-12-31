set -e
: ${S:?}; T=$S/sdk/build-tools/36.0.0; J=$(ls -d $S/sdk/platforms/android-3[5-7]* | tail -1)/android.jar; cd $S/films; mkdir -p out/classes
nice -n 19 javac -nowarn -source 11 -target 11 -classpath $J -d out/classes src/com/example/films/*.java 2>&1 | grep -v "^Note\|warning\|^Picked" || true
nice -n 19 $T/d8 --lib $J --min-api 28 --output out $(find out/classes -name '*.class') 2>&1 | grep -v "^Picked" || true
$T/aapt2 link -o out/u.apk -I $J --manifest AndroidManifest.xml; (cd out && zip -q -j u.apk classes.dex); $T/zipalign -f 4 out/u.apk out/a.apk
$T/apksigner sign --ks $S/pillbox/k2.jks --ks-pass pass:${PW:-android} --out films.apk out/a.apk 2>&1 | grep -v "^Picked" || true
ls -la films.apk
