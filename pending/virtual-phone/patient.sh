#!/bin/bash
# patient.sh port: after a restart of the virtual phone the system has its short waits again. Longer ones, and its screens start anew; done when the home screen is there and open.
export S=/tmp/claude-0/s/310474761129/scratchpad; A="$S/sdk/platform-tools/adb -s emulator-$1"
$A root >/dev/null; sleep 2; until $A shell true 2>/dev/null; do sleep 1; done
$A shell 'setprop ro.hw_timeout_multiplier 30; settings put global hide_error_dialogs 1; stop; sleep 1; start'; echo "$(date +%T) more time"
sleep 40; until [ "$(timeout 20 $A shell getprop sys.boot_completed 2>/dev/null)" = 1 ] && timeout 30 $A shell 'dumpsys -t 60 window displays 2>/dev/null | grep mCurrentFocus' 2>/dev/null | grep -qE "phonethemes|NotificationShade|Launcher"; do sleep 5; done
sleep 20; timeout 60 $A shell 'getprop ro.hw_timeout_multiplier; wm dismiss-keyguard; input keyevent KEYCODE_HOME; settings get secure enabled_accessibility_services'; echo "$(date +%T) ready"
