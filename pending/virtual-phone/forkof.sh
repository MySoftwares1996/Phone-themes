#!/bin/bash
# forkof.sh n port of ofport: a copy of the running virtual phone t<of> on <ofport> as t<n> on <port>, started from the beginning; done when its home screen is up.
N=t$1; PORT=$2; O=t$3; OP=$4; ADB=$S/sdk/platform-tools/adb; A="$ADB -s emulator-$PORT"; V=$S/avd
$ADB -s emulator-$OP shell sync; $ADB -s emulator-$OP emu avd stop >/dev/null; rm -rf $V/$N.avd; cp -a $V/$O.avd $V/$N.avd; $ADB -s emulator-$OP emu avd start >/dev/null
rm -rf $V/$N.avd/*.lock $V/$N.avd/tmpAdbCmds/* $V/$N.avd/snapshots
sed "s/$O\.avd/$N.avd/g" $V/$O.ini > $V/$N.ini
sed -i "s/$O\.avd/$N.avd/g; s/displayname=$O/displayname=$N/; s/^AvdId=$O/AvdId=$N/; s/^avd.name = $O/avd.name = $N/; s/^avd.id = $O/avd.id = $N/" $V/$N.avd/config.ini $V/$N.avd/hardware-qemu.ini
export ANDROID_HOME=$S/sdk ANDROID_SDK_ROOT=$S/sdk ANDROID_AVD_HOME=$V ANDROID_I_WANT_MY_TCG=yes
nohup $S/sdk/emulator/emulator -avd $N -port $PORT -accel off -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -camera-front none -no-snapshot -no-metrics -memory 4096 -cores 1 -show-kernel -qemu -append "mitigations=off pti=off nospectre_v2 nospectre_v1 audit=0" > $S/emu-$N.log 2>&1 &
echo $! > $S/emu-$N.pid; echo "$(date +%T) $N on $PORT"
# More time for every wait of the system, before that has begun: it would think itself stuck and start again.
until $A shell true 2>/dev/null; do sleep 1; done; $A root >/dev/null; sleep 2; until $A shell true 2>/dev/null; do sleep 1; done
$A shell 'setprop ro.hw_timeout_multiplier 30; stop; sleep 1; start'; echo "$(date +%T) $N has more time"
until $A shell 'dumpsys window 2>/dev/null | grep mCurrentFocus' 2>/dev/null | grep -q phonethemes; do sleep 5; done; echo "$(date +%T) $N shows the home screen"
