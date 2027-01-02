# kt.sh: does the Kotlin of launcher-kit compile? (beside two phones)
export ANDROID_HOME=$S/sdk; echo 1000 > /proc/self/oom_score_adj; cd $S/build/app/android
nice -n 8 ./gradlew :launcher-kit:compileReleaseKotlin --max-workers=1 -I $S/mirror.init.gradle -PreactNativeArchitectures=x86_64 --no-daemon --build-cache -Dorg.gradle.jvmargs=-Xmx1700m -Pkotlin.compiler.execution.strategy=in-process -Pkotlin.incremental=false > $S/kt.log 2>&1; echo "ended $? $(date -u +%T)" >> $S/kt.log; grep -E "^e: |BUILD|ended" $S/kt.log
