# Compiles only the launcher's own library (Kotlin), without the app round it.
export ANDROID_HOME=$S/sdk
cd $S/build/app/android && nice -n 5 ./gradlew :launcher-kit:compileReleaseKotlin -Pkotlin.incremental=false --max-workers=4 -I $S/mirror.init.gradle -PreactNativeArchitectures=x86_64 --build-cache >$S/kt2.log 2>&1; echo "kotlin $?"; grep -E "^e: |What went wrong|BUILD" -A2 $S/kt2.log | cut -c1-260 | head -40
