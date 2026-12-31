# fit.sh <port> <apk>: puts that build on the phone, its accesses on, movements off (MOVE=1 leaves them on); says how many bars there are.
a=$2; case $a in *.apk) ;; *) a=$S/$a.apk;; esac
export ANDROID_SERIAL=emulator-$1; A="$S/sdk/platform-tools/adb -s $ANDROID_SERIAL"; m=${MOVE:-0}
$A install --no-incremental -r -g $a 2>&1 | tail -1; $A shell "settings put global animator_duration_scale $m; settings put global transition_animation_scale $m; settings put global window_animation_scale $m; settings put system screen_off_timeout 86400000"
bash $S/on.sh
