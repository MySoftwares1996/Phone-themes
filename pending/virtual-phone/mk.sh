#!/bin/bash
# mk.sh name: builds the project as it stands into $S/<name>.apk. Takes files out of the copy that the project does not have any more; new Android files are made when app.json or the plugins changed.
N=$1; P=${P:-/home/user/Phone-themes}; B=$S/build/app
for d in modules/launcher-kit/android/src modules/dialer/android/src; do (cd $B && find $d -type f) | while read -r f; do [ -e "$P/$f" ] || { rm "$B/$f"; echo "- $f"; }; done; done
cat $B/app.json $B/plugins/* | md5sum > $S/.look0; $S/sync.sh; cat $B/app.json $B/plugins/* | md5sum > $S/.look1
if ! cmp -s $S/.look0 $S/.look1; then echo "app.json or plugins changed: prebuild"; (cd $B && npx expo prebuild --platform android --no-install > $S/prebuild.log 2>&1; echo "prebuild $?"); fi
bash $S/build.sh > $S/build.out 2>&1; c=$?; echo "build $c"; grep -E "^e: |What went wrong|BUILD" -A2 $S/gradle.log | head -20
[ $c = 0 ] && cp $B/android/app/build/outputs/apk/release/app-release.apk $S/$N.apk && ls -la $S/$N.apk; date -u
