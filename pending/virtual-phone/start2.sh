#!/bin/bash
# start2.sh n port: starts the virtual phone t<n>, that is there already, on <port>; done when its home screen is up. It deletes nothing: the emulator takes over locks of a phone that is gone by itself.
export S=${S:-$(cd "$(dirname "$0")" && pwd)}
N=t$1; PORT=$2; A="$S/sdk/platform-tools/adb -s emulator-$PORT"
export ANDROID_HOME=$S/sdk ANDROID_SDK_ROOT=$S/sdk ANDROID_AVD_HOME=$S/avd ANDROID_I_WANT_MY_TCG=yes
nohup $S/sdk/emulator/emulator -avd $N -port $PORT -accel off -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -camera-front none -no-snapshot -no-metrics -memory 4096 -cores 1 -show-kernel -qemu -append "mitigations=off pti=off nospectre_v2 nospectre_v1 audit=0" > $S/emu-$N.log 2>&1 &
E=$!; echo $E > $S/emu-$N.pid; echo "$(date +%T) $N on $PORT"
# A phone that could not start is said at once; waiting for it would never end.
alive() { kill -0 $E 2>/dev/null || { echo "$(date +%T) $N has ended by itself:"; grep -E "FATAL|ERROR" $S/emu-$N.log | tail -3; exit 1; }; }
# More time for every wait of the system, before that has begun: it would think itself stuck and start again.
until $A shell true 2>/dev/null; do alive; sleep 1; done; $A root >/dev/null; sleep 2; until $A shell true 2>/dev/null; do alive; sleep 1; done
$A shell 'setprop ro.hw_timeout_multiplier 30; stop; sleep 1; start'; echo "$(date +%T) $N has more time"
until $A shell 'dumpsys -t 60 window displays 2>/dev/null | grep mCurrentFocus' 2>/dev/null | grep -qE "phonethemes|NotificationShade|Launcher"; do alive; sleep 5; done; echo "$(date +%T) $N shows its first screen"
