# Sets the virtual phone up like the owner's: 360 dp wide, 40 dp bar with a camera hole, launcher as home with both accesses.
: ${S:?a folder outside the project}; export PATH=$S/sdk/platform-tools:$PATH; PKG=com.phonethemes.launcher; KIT=expo.modules.launcherkit
adb shell "wm size 1080x2374; wm density 480; cmd overlay enable com.android.internal.display.cutout.emulation.hole
settings put system screen_off_timeout 1800000; settings put secure screensaver_enabled 0; svc power stayon true
cmd role add-role-holder android.app.role.HOME $PKG; cmd notification allow_listener $PKG/$KIT.NotificationCenterService
dumpsys deviceidle whitelist +$PKG >/dev/null
settings put secure enabled_accessibility_services $PKG/$KIT.LockScreenService; settings put secure accessibility_enabled 1
input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME"
sleep 15
adb shell "dumpsys window displays | grep -oE 'DisplayCutout\{insets=[^}]*\}' | head -2; cmd role get-role-holders android.app.role.HOME; dumpsys accessibility | grep -c 'LockScreenService'; pidof $PKG; dumpsys window | grep -E 'mCurrentFocus'; uptime"
adb exec-out screencap -p >$S/first.png; python3 $S/bar.py $S/first.png 3
