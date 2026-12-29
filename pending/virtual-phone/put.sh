: ${S:?a folder outside the project}; A="$S/sdk/platform-tools/adb -s ${ANDROID_SERIAL:-emulator-5554}"
$A install -r $1 | tail -1
$A shell 'cmd notification allow_listener com.phonethemes.launcher/expo.modules.launcherkit.NotificationCenterService; settings put secure enabled_accessibility_services com.phonethemes.launcher/expo.modules.launcherkit.LockScreenService; settings put secure accessibility_enabled 1; cmd notification snooze --for 86400000 x >/dev/null 2>&1; input keyevent KEYCODE_HOME; sleep 6; pidof com.phonethemes.launcher; dumpsys window windows | grep -c PhoneThemesStatusBar'
