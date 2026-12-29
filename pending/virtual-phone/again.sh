set -e
: ${S:?a folder outside the project}; P=/home/user/Phone-themes; B=$S/build/app
rm -rf $S/keep; mkdir -p $S/keep; cp -a $B/android/blurview $S/keep/; cp $B/android/build.gradle $B/android/settings.gradle $S/keep/
rm -rf $B/node_modules; cp -a $P/node_modules $B/node_modules
for d in src modules plugins tests; do rm -rf $B/$d; cp -a $P/$d $B/$d; done
cp $P/package.json $P/package-lock.json $P/app.json $P/App.tsx $P/index.ts $B/
cd $B; mv android $S/keep/android-old
EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 CI=1 npx expo prebuild -p android --no-install 2>&1 | tail -5
cp -a $S/keep/blurview android/
echo "include ':blurview'" >> android/settings.gradle
grep -A3 "blurview')) }\|project(':blurview').projectDir" $S/keep/settings.gradle || true
echo "allprojects { configurations.all { resolutionStrategy.dependencySubstitution { substitute module('com.github.Dimezis:BlurView') using project(':blurview') } } }" >> android/build.gradle
diff $S/keep/build.gradle android/build.gradle || true; diff $S/keep/settings.gradle android/settings.gradle || true
diff $S/keep/android-old/gradle.properties android/gradle.properties || true; diff $S/keep/android-old/app/build.gradle android/app/build.gradle || true; diff $S/keep/android-old/gradle/wrapper/gradle-wrapper.properties android/gradle/wrapper/gradle-wrapper.properties || true
