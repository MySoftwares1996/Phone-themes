# ready.sh port [apk]: makes a copied phone ready: installs the app when one is named, switches the accesses on.
export ANDROID_SERIAL=emulator-$1; A="$S/sdk/platform-tools/adb -s $ANDROID_SERIAL"
[ -n "$2" ] && $A install --no-incremental -r -g $2 2>&1 | tail -1
$A shell 'settings put system screen_off_timeout 86400000; settings put global transition_animation_scale 1; settings put global window_animation_scale 1; svc power stayon true'
bash $S/on.sh; $A shell 'uptime; dumpsys window | grep mCurrentFocus'; date
