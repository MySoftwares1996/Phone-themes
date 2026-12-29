#!/bin/bash
# Starts the virtual phone t0. CORES= how many cores (one was three times faster than four in this QEMU).
export ANDROID_HOME=$S/sdk ANDROID_SDK_ROOT=$S/sdk ANDROID_AVD_HOME=$S/avd ANDROID_I_WANT_MY_TCG=yes
cd $S
nohup $S/sdk/emulator/emulator -avd t0 -port 5554 -accel off -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -camera-front none -no-snapshot-load -no-metrics -memory 4096 -cores ${CORES:-1} -show-kernel "$@" -qemu -append "mitigations=off pti=off nospectre_v2 nospectre_v1 audit=0" > $S/emu.log 2>&1 &
echo $! > $S/emu.pid
