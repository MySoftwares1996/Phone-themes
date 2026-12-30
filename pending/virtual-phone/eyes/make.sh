#!/bin/bash
# Builds the eye (Eyes.java) into eyes.dex and puts it on the phone that ANDROID_SERIAL names.
: ${S:?a folder outside the project}; cd $S/eyes; J=$(ls -d $S/sdk/platforms/android-3*/android.jar | tail -1); B=$(ls -d $S/sdk/build-tools/* | tail -1)
rm -rf out; mkdir out; javac -nowarn -source 11 -target 11 -cp "$J" -d out Eyes.java 2>&1 | grep -v "^warning\|^Note\|^[0-9] warning"
$B/d8 --release --min-api 30 --lib "$J" --output out out/*.class && mv out/classes.dex eyes.dex && ls -la eyes.dex
[ -n "$ANDROID_SERIAL" ] && $S/sdk/platform-tools/adb -s $ANDROID_SERIAL push eyes.dex /data/local/tmp/eyes.dex
