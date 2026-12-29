# order.sh name: the phone app (light) opens on a second screen while the home screen is still in front, then goes away again.
A="$S/sdk/platform-tools/adb -s ${ANDROID_SERIAL:-emulator-5554}"; P=com.phonethemes.launcher; N=$1
$A shell "logcat -c; settings put global overlay_display_devices 720x1280/240; sleep 6; dumpsys display | grep -o 'mDisplayId=[0-9]*' | sort -u | tr '\n' ' '"
D=$($A shell "dumpsys display | grep -o 'mDisplayId=[0-9]*' | sort -u | tail -1" | tr -dc 0-9); echo "second screen: $D"
$A shell "am start --display $D -n $P/com.mysoftwares.dialer.DialerActivity 2>&1 | tail -1; sleep 25; dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | head -6"
python3 -W ignore $S/words.py $N-1both
$A shell "input -d $D keyevent KEYCODE_BACK; sleep 6; settings delete global overlay_display_devices; sleep 12; dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | head -6"
python3 -W ignore $S/words.py $N-2after
$A shell "input keyevent KEYCODE_HOME; sleep 8"; python3 -W ignore $S/words.py $N-3home
$A shell "logcat -d | grep -aE 'PhoneThemes|ReactNativeJS|current activity' | grep -aE 'Bar|Paus|activity|rror' | tail -12"
