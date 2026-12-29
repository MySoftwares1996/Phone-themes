#!/bin/bash
# Copy, build, say how it went.
bash $S/sync.sh; bash $S/build.sh >$S/build.out 2>&1; echo "build $?"; grep -E "^e: |FAILURE|What went wrong|BUILD" -A2 $S/gradle.log | head -20; ls -la $S/build/app/android/app/build/outputs/apk/release/*.apk; date -u
