# The test build in two parts, each with little memory: first the bundle of the JavaScript, then the rest.
echo 1000 > /proc/self/oom_score_adj; export ANDROID_HOME=$S/sdk; cd $S/build/app/android
g() { nice -n 6 ./gradlew "$1" --max-workers=1 -I $S/mirror.init.gradle -PreactNativeArchitectures=x86_64 --no-daemon --build-cache -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease "-Dorg.gradle.jvmargs=$2" -Pkotlin.compiler.execution.strategy=in-process -Pkotlin.incremental=false ${MORE:-} >$S/$3 2>&1; }
g :app:createBundleReleaseJsAndAssets "-Xmx700m -XX:+UseSerialGC" bundle.log; echo "js $?"; tail -2 $S/bundle.log; free -m | sed -n 2p
g assembleRelease "-Xmx1100m -XX:+UseSerialGC" gradle.log; c=$?; echo "b $c"; tail -4 $S/gradle.log; [ $c = 0 ] && cp app/build/outputs/apk/release/app-release.apk $S/front.apk; ls -la --time-style=+%T $S/front.apk
