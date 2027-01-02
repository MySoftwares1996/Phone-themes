# on.sh: the app's two accesses on (stopping or installing it switches them off); says how many of our bars there are.
# After a stop a busy phone takes the access away late: that is waited for, or it would be gone again in the middle of a test.
A="$S/sdk/platform-tools/adb -s ${ANDROID_SERIAL:-emulator-5554}"
$A shell 'P=com.phonethemes.launcher; L=$P/expo.modules.launcherkit
has() { case "$(settings get secure enabled_accessibility_services)" in *phonethemes*) true;; *) false;; esac; }
bars() { dumpsys -t 60 SurfaceFlinger --list | grep -cE "[{][0-9a-f]+ PhoneThemesStatusBar"; }
put() { settings put secure enabled_accessibility_services $L.LockScreenService; settings put secure accessibility_enabled 1; }
cmd package set-home-activity $P/.MainActivity >/dev/null 2>&1; appops set $P GET_USAGE_STATS allow; cmd notification allow_listener $L.NotificationCenterService; svc power stayon true; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME
i=0; while has && [ $(bars) = 0 ] && [ $i -lt 30 ]; do sleep 3; i=$((i+1)); done; has || put
n=0; good=0; i=0; while [ $i -lt 30 ]; do sleep 2; i=$((i+1)); if has; then n=$(bars); [ $n -gt 0 ] && good=$((good+1)); [ $good -gt 1 ] && break; else echo "access given again"; good=0; put; fi; done; echo $n'
