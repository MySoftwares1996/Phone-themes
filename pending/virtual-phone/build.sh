export ANDROID_HOME=$S/sdk
cd $S/build/app/android && nice -n 12 ./gradlew assembleRelease --max-workers=3 -I $S/mirror.init.gradle -PreactNativeArchitectures=x86_64 --no-daemon --build-cache -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease >$S/gradle.log 2>&1; c=$?
tail -30 $S/gradle.log; ls -la app/build/outputs/apk/release/; exit $c
