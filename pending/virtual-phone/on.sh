# on.sh: the app's two accesses on (stopping or installing it switches them off); says how many of our bars there are.
A="$S/sdk/platform-tools/adb -s emulator-5554"
$A shell 'cmd notification allow_listener com.phonethemes.launcher/expo.modules.launcherkit.NotificationCenterService; settings put secure enabled_accessibility_services com.phonethemes.launcher/expo.modules.launcherkit.LockScreenService; settings put secure accessibility_enabled 1; svc power stayon true; input keyevent KEYCODE_WAKEUP; input keyevent KEYCODE_HOME; sleep 12; dumpsys window windows | grep -c PhoneThemesStatusBar'
