#!/bin/bash
# first.sh part…: everything a new machine needs for the tests, from nothing. It makes things and deletes nothing. The parts, in this order:
#   tools   Android's command line tools, the build tools and the virtual phone's system (some minutes; 21 GB with what the first build adds)
#   copy    a copy of the project for the test build, with its own Android folder ($S/build/app)
#   small   the small helper apps of the tests, the finger of ColorOS and the eye (a minute)
#   app     the test build for the virtual phone: $S/test1.apk (the first time about 25 minutes; nothing else may run meanwhile)
#   phone   the virtual phone t1 on port 5556: made, started, set up like the owner's phone (about 20 minutes; 8 GB have to be free at its first start)
#   second  t2, a copy of t1, started on port 5558 (t1 has to be off: adb -s emulator-5556 emu kill; two at once need 16 GB)
# Before it:  export S=<a folder outside the project> P=<the project>; mkdir -p $S; cp -r $P/pending/virtual-phone/. $S/
# Then, as it takes longer than one command may:  (cd $S && setsid bash first.sh tools copy small app phone > first.txt 2>&1 &)
export S=${S:-$(cd "$(dirname "$0")" && pwd)}; P=${P:-/home/user/Phone-themes}; export PROJECT=$P; cd $S
export ANDROID_HOME=$S/sdk ANDROID_SDK_ROOT=$S/sdk ANDROID_AVD_HOME=$S/avd; say() { echo "$(date +%T) $*"; }
# In the project the files for TypeScript end in .txt, so that its own checks leave them alone.
find . -path ./build -prune -o -path ./sdk -prune -o -type f \( -name '*.ts.txt' -o -name '*.tsx.txt' -o -name '*.mjs.txt' -o -name '*.java.txt' \) -print | while read -r f; do [ -e "${f%.txt}" ] || cp "$f" "${f%.txt}"; done
tools() {
  mkdir -p sdk/cmdline-tools dl avd
  if [ ! -x sdk/cmdline-tools/latest/bin/sdkmanager ]; then
    curl -sS -o dl/repo.xml https://dl.google.com/android/repository/repository2-3.xml; Z=$(grep -o 'commandlinetools-linux-[0-9]*_latest.zip' dl/repo.xml | sort -t- -k3 -n | tail -1); say "$Z"
    curl -sS -o dl/$Z https://dl.google.com/android/repository/$Z && unzip -q -o dl/$Z -d dl/cmd && mv dl/cmd/cmdline-tools sdk/cmdline-tools/latest
  fi
  M=sdk/cmdline-tools/latest/bin/sdkmanager; yes 2>/dev/null | $M --licenses > lic.log 2>&1
  $M --install platform-tools emulator "platforms;android-37.0" "build-tools;36.0.0" "build-tools;37.0.0" "system-images;android-35;google_apis;x86_64" > sdk.log 2>&1; say "sdkmanager $?"
  python3 -c 'import PIL' 2>/dev/null || pip3 install --break-system-packages pillow 2>&1 | tail -1
}
copy() {
  mkdir -p build/app; P=$P bash sync.sh | tail -2; cd build/app; [ -d node_modules ] || { npm ci --no-audit --no-fund 2>&1 | tail -2; }
  [ -d android ] || CI=1 EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install 2>&1 | tail -3
  # BlurView comes from jitpack.io, which is mostly not reachable: here it is built from its own tag on GitHub (should that clone be refused: add the repository dimezis/blurview to the session, or allow jitpack.io).
  if ! grep -q "':blurview'" android/settings.gradle; then
    [ -d $S/dl/blurview ] || git -c advice.detachedHead=false clone -q --depth 1 --branch version-3.1.0 https://github.com/Dimezis/BlurView $S/dl/blurview
    mkdir -p android/blurview; cp -r $S/dl/blurview/library/src android/blurview/; cp $S/blurview/build.gradle android/blurview/
    echo "include ':blurview'" >> android/settings.gradle
    echo "allprojects { configurations.all { resolutionStrategy.dependencySubstitution { substitute module('com.github.Dimezis:BlurView') using project(':blurview') } } }" >> android/build.gradle
  fi
  # One worker for the JavaScript: with four the build needs more memory than there is beside a phone.
  grep -q max-workers android/app/build.gradle || sed -i 's/^react {$/react {\n    extraPackagerArgs = ["--max-workers", "1"]/' android/app/build.gradle
  cd $S; say "copy: $(ls build/app/android | tr '\n' ' ')"
}
# tiny <folder>: one small app without Gradle, signed with the key of these tests.
tiny() { (set -e; T=$S/sdk/build-tools/36.0.0; J=$(ls -d $S/sdk/platforms/android-3[5-7]* | tail -1)/android.jar; cd $S/$1; mkdir -p out/classes; javac -nowarn -source 11 -target 11 -classpath $J -d out/classes $(find src -name '*.java') 2>&1 | grep -v "^Note\|warning\|^Picked" || true
  $T/d8 --lib $J --min-api 26 --output out $(find out/classes -name '*.class') 2>&1 | grep -v "^Picked" || true; $T/aapt2 link -o out/u.apk -I $J --manifest AndroidManifest.xml; (cd out && zip -q -j u.apk classes.dex); $T/zipalign -f 4 out/u.apk out/a.apk
  $T/apksigner sign --ks $S/pillbox/k2.jks --ks-pass pass:android --out $1.apk out/a.apk 2>&1 | grep -v "^Picked" || true); ls -la $S/$1/$1.apk; }
small() {
  # A key made here, for these test apps only.
  [ -e pillbox/k2.jks ] || keytool -genkeypair -keystore pillbox/k2.jks -storepass android -keypass android -alias a -dname CN=test -keyalg RSA -keysize 2048 -validity 9999 2>&1 | grep -v "^Picked"
  bash pillbox/make.sh 2>&1 | tail -6; bash films/make.sh 2>&1 | tail -1; bash sidebar/make.sh 2>&1 | tail -2; tiny filler; tiny tiles; bash eyes/make.sh 2>&1 | tail -1
  (T=$S/sdk/build-tools/36.0.0; J=$(ls -d $S/sdk/platforms/android-3[5-7]* | tail -1)/android.jar; cd grab; mkdir -p out out2; javac -nowarn -source 11 -target 11 -cp $J -d out $(find stubs -name '*.java') 2>&1 | grep -v "^Note\|warning\|^Picked"; javac -nowarn -source 11 -target 11 -cp out:$J -d out2 Grab.java 2>&1 | grep -v "^Note\|warning\|^Picked"; $T/d8 --release --min-api 30 --lib $J --classpath out --output out2 out2/*.class 2>&1 | grep -v "^Picked"; cp out2/classes.dex grab.dex; ls -la grab.dex)
}
app() { WORKERS=3 bash build.sh > build.out 2>&1; c=$?; say "build $c"; [ $c = 0 ] || { tail -30 gradle.log; return 1; }; cp build/app/android/app/build/outputs/apk/release/app-release.apk test1.apk; ls -la test1.apk; }
phone() {
  [ -d avd/t1.avd ] || { echo no | sdk/cmdline-tools/latest/bin/avdmanager create avd -n t1 -k "system-images;android-35;google_apis;x86_64" -d pixel_6 2>&1 | tail -1; sed -i 's/^hw.ramSize=.*/hw.ramSize=4096M/; s/^hw.lcd.density=.*/hw.lcd.density=420/; s/^disk.dataPartition.size=.*/disk.dataPartition.size=6G/' avd/t1.avd/config.ini; }
  export ANDROID_SERIAL=emulator-5556; A="$S/sdk/platform-tools/adb -s $ANDROID_SERIAL"; bash start2.sh 1 5556 || return 1
  # Google's own heavy apps choke this phone; Android's launcher stays, as it is the rival for the finger.
  $A shell "settings put global verifier_verify_adb_installs 0; settings put global package_verifier_enable 0; settings put global hide_error_dialogs 1; dumpsys battery set ac 1; dumpsys battery set status 3; for p in $(tr ' ' '\n' < heavy.txt | grep -vE 'permission|nexuslauncher' | tr '\n' ' '); do pm disable-user --user 0 \$p >/dev/null 2>&1; done; pm list packages -d | wc -l"
  for f in pillbox/pillbox pillbox/alarmclock pillbox/gallery pillbox/gallery2 pillbox/quietbox pillbox/calculator films/films; do $A install --no-incremental -r -g $f.apk 2>&1 | tail -1; done
  $A push eyes/eyes.dex /data/local/tmp/eyes.dex | tail -1; $A install --no-incremental -r -g ${APK:-test1.apk} 2>&1 | tail -1
  # As wide as the owner's phone, with a hole for the camera; the launcher is the home app and has both its accesses.
  $A shell "wm size 1080x2374; wm density 480; cmd overlay enable com.android.internal.display.cutout.emulation.hole; settings put secure screensaver_enabled 0; cmd role add-role-holder android.app.role.HOME com.phonethemes.launcher; dumpsys deviceidle whitelist +com.phonethemes.launcher >/dev/null; locksettings set-disabled false"
  bash fit.sh 5556 ${APK:-test1.apk}; say "phone 1 is ready"
}
second() {
  [ -d avd/t2.avd ] || { cp -a avd/t1.avd avd/t2.avd; sed 's/t1\.avd/t2.avd/g' avd/t1.ini > avd/t2.ini; sed -i 's/t1\.avd/t2.avd/g; s/displayname=t1/displayname=t2/; s/^AvdId=t1/AvdId=t2/; s/^avd.name = t1/avd.name = t2/; s/^avd.id = t1/avd.id = t2/' avd/t2.avd/config.ini avd/t2.avd/hardware-qemu.ini; }
  bash start2.sh 2 5558 || return 1; ANDROID_SERIAL=emulator-5558 bash on.sh; say "phone 2 is ready"
}
for p in "$@"; do say "== $p"; $p; [ $? = 0 ] || { say "$p FAILED"; exit 1; }; say "$p done"; done; echo "first.sh ended"
