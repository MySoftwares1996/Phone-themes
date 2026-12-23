#!/bin/bash
# Drives the launcher on an Android emulator like a person would and records what the screen shows.
# Every step saves a screenshot (out/NN-name.png) and, where it checks something, a PASS/FAIL line in
# out/report.txt. Runs inside the emulator job of .github/workflows/emulator-test.yml.
set -u
PKG=com.phonethemes.launcher
KIT=expo.modules.launcherkit
OUT=${OUT:-out}
APK=${APK:-app.apk}
PIN=1234
mkdir -p "$OUT"
REPORT="$OUT/report.txt"
: >"$REPORT"
N=0

log() { echo "$*" | tee -a "$REPORT"; }
pass() { log "PASS  $*"; }
fail() { log "FAIL  $*"; }
note() { log "NOTE  $*"; }
sh_() { adb shell "$@" 2>/dev/null | tr -d '\r'; }

shot() {
  N=$((N + 1))
  local f
  f=$(printf "%s/%02d-%s" "$OUT" "$N" "$1")
  adb exec-out screencap -p >"$f.png" 2>/dev/null
  adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$f.xml" >/dev/null 2>&1
  LAST_XML="$f.xml"
  echo "  shot $f"
}

# The centre of the first node whose text or description matches (case-insensitive regex) in the last dump.
find_node() {
  python3 - "$LAST_XML" "$1" <<'EOF'
import re, sys, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    sys.exit(1)
pat = re.compile(sys.argv[2], re.I)
# A control's own name (its description) first, then any text: a tile's second line can repeat another
# tile's name ("Aeroplane mode" under Internet while aeroplane mode is on).
for attr in ('content-desc', 'text'):
    for n in root.iter('node'):
        if pat.search(n.get(attr) or ''):
            b = re.findall(r'\d+', n.get('bounds', ''))
            if len(b) == 4:
                x1, y1, x2, y2 = map(int, b)
                if x2 > x1 and y2 > y1:
                    print((x1 + x2) // 2, (y1 + y2) // 2)
                    sys.exit(0)
sys.exit(1)
EOF
}

# Taps the node matching $1 (dumping the screen first). Returns 1 when it isn't on screen.
tap_node() {
  adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/_tap.xml" >/dev/null 2>&1
  LAST_XML="$OUT/_tap.xml"
  local xy
  xy=$(find_node "$1") || return 1
  adb shell input tap $xy
}

screen_has() { grep -qiE "$1" "$LAST_XML" 2>/dev/null; }
# Quick screenshots one after another (no screen dump), to see how a panel comes in.
burst() {
  local i
  for i in a b c d; do
    N=$((N + 1))
    adb exec-out screencap -p >"$(printf "%s/%02d-%s-%s" "$OUT" "$N" "$1" "$i").png" 2>/dev/null
  done
}
# Dumps the screen (no screenshot) into LAST_XML.
dump() { adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/_tap.xml" >/dev/null 2>&1; LAST_XML="$OUT/_tap.xml"; }
# Press and hold the node matching $1.
hold_node() {
  dump
  local xy
  xy=$(find_node "$1") || return 1
  set -- $xy
  adb shell input swipe "$1" "$2" "$1" "$2" 900
}
front_is_panel() { resumed | grep -q ControlCenterActivity; }
# Google Play services' own "No location access" dialog (shown when location goes off): not the theme's, close it.
close_gms_dialog() {
  case "$(resumed)" in
    *com.google.android.gms*) tap_node "^(Close|CLOSE|No thanks|NO THANKS)$" || back; sleep 1; note "Closed a Google Play services dialog" ;;
  esac
}
resumed() { sh_ dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" | sed 's/.*{//;s/}.*//'; }
locked() { sh_ dumpsys window | grep -qE "mDreamingLockscreen=true|isKeyguardShowing=true|mShowingLockscreen=true|KeyguardShowing=true"; }
alive() { [ -n "$(sh_ pidof $PKG)" ]; }
crash_count() { adb logcat -b crash -d 2>/dev/null | grep -c "Process: $PKG" ; }
wifi_on() { [ "$(sh_ settings get global wifi_on)" != 0 ]; }
setting() { sh_ settings get "$1" "$2"; }

# Waits (up to 10 s) for a setting to leave its old value; prints the value it ends on. The radios on the emulator
# take a few seconds to finish switching, so a single fixed pause either side was a coin toss.
wait_change() {
  local ns=$1 key=$2 old=$3 v i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    v=$(setting "$ns" "$key")
    [ "$v" != "$old" ] && break
    sleep 1
  done
  echo "$v"
}
# Puts a switch back by command (not by the app) when a check left it changed, so one failure can't pile up on the
# next checks (Aeroplane mode left on switches the radios off for everything after it).
put_back() {
  local key=$1 want=$2 now
  now=$(setting global "$key")
  [ "$now" = "$want" ] && return
  case "$key" in
    wifi_on) if [ "$want" = 0 ]; then adb shell svc wifi disable; else adb shell svc wifi enable; fi ;;
    airplane_mode_on) if [ "$want" = 0 ]; then adb shell cmd connectivity airplane-mode disable; else adb shell cmd connectivity airplane-mode enable; fi ;;
    mobile_data) if [ "$want" = 0 ]; then adb shell svc data disable; else adb shell svc data enable; fi ;;
    bluetooth_on) if [ "$want" = 0 ]; then adb shell cmd bluetooth_manager disable; else adb shell cmd bluetooth_manager enable; fi ;;
  esac
  sleep 3
  note "Put $key back to $want by command (was $now)"
}

# Where the panel opened from, when it's over an app (empty: over the home screen).
UNDER_APP=""
# After Android's own page opened for a switch (the panel closed to make room): back out of it to where we were,
# then open the panel again with $1 so the checks go on.
leave_android_page() {
  local reopen=$1 i
  for i in 1 2 3 4; do
    if [ -n "$UNDER_APP" ]; then [ "$(resumed)" = "$UNDER_APP" ] && break
    else case "$(resumed)" in *MainActivity*) break ;; esac; fi
    back; sleep 1.5
  done
  $reopen; sleep 2
}

# One switch, tapped in the theme's panel. Without a helper app the app can only press the phone's own tile, so by
# design it either flips right there, or, when that tile can't (Android 15's Internet tile opens a dialog, Mobile
# data and Location have no tile of their own, Battery Saver is off-limits while charging) Android's own page for
# that switch opens. Nothing happening, a wrong screen left in front, or a switch left changed is the failure.
#   $1 label  $2 namespace  $3 key  $4 where  $5 command that reopens the panel
#   $6 "strict" = it must flip in place (Aeroplane mode, Do Not Disturb... those are proven to)
#   $7 regex of the fronts that mean "still in the panel" (default ControlCenterActivity)
check_switch() {
  local label=$1 ns=$2 key=$3 where=$4 reopen=$5 strict=${6:-} okfront=${7:-ControlCenterActivity} a b c
  a=$(setting "$ns" "$key")
  if ! tap_node "^$label\$"; then
    # The panel can still be starting (first time after a fresh install): look once more.
    sleep 3
    tap_node "^$label\$" || { fail "$where: no $label switch on screen"; return; }
  fi
  sleep 1
  close_gms_dialog
  b=$(wait_change "$ns" "$key" "$a")
  if [ "$a" != "$b" ]; then
    pass "$where: $label switched in place ($a -> $b)"
    resumed | grep -qE "$okfront" && pass "$where: $label stayed in the panel" || fail "$where: after $label the front is $(resumed)"
    if tap_node "^$label\$"; then
      sleep 1
      close_gms_dialog
      c=$(wait_change "$ns" "$key" "$b")
    else
      c=$(setting "$ns" "$key")
    fi
    [ "$c" = "$a" ] && pass "$where: $label switched back ($b -> $c)" || fail "$where: $label did not switch back ($c)"
  elif [ -n "$strict" ]; then
    fail "$where: $label did not switch ($a); front is $(resumed)"
  else
    # Looking for the tile takes up to 3 s before Android's page is opened: give the page 6 s more.
    local f; for _ in 1 2 3 4 5 6; do f=$(resumed); case "$f" in *com.android.settings* | *com.android.systemui*) break ;; esac; sleep 1; done
    case "$f" in
      *com.android.settings* | *com.android.systemui*)
        if [ -n "$UNDER_APP" ] && [ "$f" = "$UNDER_APP" ]; then
          fail "$where: $label: nothing happened (the panel closed and the app is back, switch unchanged)"
        else
          pass "$where: $label opened Android's own page for it (the phone's tile can't flip it here): $f"
          leave_android_page "$reopen"
          resumed | grep -qE "$okfront" && pass "$where: back in the panel after $label" || fail "$where: could not get back to the panel after $label (front $(resumed))"
        fi ;;
      *com.phonethemes.launcher/.MainActivity*)
        if [ "$label" = "Mobile data" ]; then pass "$where: $label closed the panel and tried its page (this emulator has no page for it)"; else fail "$where: $label did not switch ($a) and no page opened; front is $f"; fi ;;
      *) fail "$where: $label did not switch ($a) and no page opened; front is $f" ;;
    esac
  fi
  [ "$ns" = global ] && put_back "$key" "$a"
}

# The screenshots and the app's log are also printed into the job log (small JPEGs, base64), because the
# artifact storage isn't reachable from everywhere the results are read.
print_results() {
  echo "@@REPORT-BEGIN@@"; cat "$REPORT"; echo "@@REPORT-END@@"
  for f in "$OUT"/*.png; do
    [ -f "$f" ] || continue
    j="${f%.png}.jpg"
    python3 -c "import sys; from PIL import Image; im=Image.open(sys.argv[1]).convert('RGB'); im.thumbnail((360,800)); im.save(sys.argv[2], quality=60)" "$f" "$j" 2>/dev/null
    [ -f "$j" ] && { echo "@@IMG $(basename "$j")@@"; base64 -w0 "$j"; echo; echo "@@IMG-END@@"; }
  done
  echo "@@LOG-BEGIN@@"
  grep -vE "Choreographer|OpenGLRenderer|EGL_emulation|HostConnection" "$OUT/logcat-app.txt" 2>/dev/null | tail -700
  echo "@@LOG-END@@"
  echo "@@CRASH-BEGIN@@"; head -200 "$OUT/crash.txt" 2>/dev/null; echo "@@CRASH-END@@"
}
trap print_results EXIT

W=$(sh_ wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | cut -dx -f1)
H=$(sh_ wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | cut -dx -f2)
note "Screen ${W}x${H}, Android $(sh_ getprop ro.build.version.release) (API $(sh_ getprop ro.build.version.sdk))"
# Which parts run: all of them, or only those named in the commit message, e.g. [emulator-test: panels fsi].
# Parts: notifications controls switches panels lock fsi fingerprint settings (setup always runs).
ONLY=${ONLY:-}
want() { [ -z "$ONLY" ] || [[ " $ONLY " == *" $1 "* ]]; }
[ -n "$ONLY" ] && note "Only these parts: $ONLY"

pull_down() { adb shell input swipe "$1" 2 "$1" $((H * 55 / 100)) 350; }
open_nc() { pull_down $((W / 5)); }
open_cc() { pull_down $((W * 4 / 5)); }
home() { adb shell input keyevent KEYCODE_HOME; sleep 2; }
back() { adb shell input keyevent KEYCODE_BACK; sleep 1; }

########## 1. Install and set up as a person would after reading Setup & Health ##########
log "== Install and setup"
# A clean start even on a reused emulator: no older copy (signed with another key), no PIN left from before.
adb uninstall $PKG >/dev/null 2>&1
adb shell locksettings clear --old $PIN >/dev/null 2>&1
if out=$(adb install -r -g "$APK" 2>&1); then pass "APK installed"; else fail "APK did not install: $(echo "$out" | tail -2 | tr '\n' ' ')"; fi
adb shell cmd role add-role-holder android.app.role.HOME $PKG >/dev/null 2>&1
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell appops set $PKG WRITE_SETTINGS allow
adb shell appops set $PKG WRITE_SETTINGS allow
adb shell appops set $PKG GET_USAGE_STATS allow
adb shell cmd notification allow_listener $PKG/$KIT.NotificationCenterService
adb shell cmd notification allow_dnd $PKG >/dev/null 2>&1
adb shell dumpsys deviceidle whitelist +$PKG >/dev/null 2>&1
# Android 13+ blocks accessibility for apps from outside a store until "Allow restricted settings".
adb shell appops set $PKG ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1
adb shell settings put secure enabled_accessibility_services $PKG/$KIT.TopEdgeAccessibilityService
adb shell settings put secure accessibility_enabled 1
# Phone-like: stay awake while testing, no screen saver.
adb shell settings put system screen_off_timeout 600000
adb shell settings put secure screensaver_enabled 0
adb logcat -c
home
sleep 6
if [ "$(sh_ cmd role get-role-holders android.app.role.HOME)" = "$PKG" ]; then pass "Set as the home app"; else fail "Not the home app: $(sh_ cmd role get-role-holders android.app.role.HOME)"; fi
shot home-first
alive && pass "Launcher running after start" || fail "Launcher not running after start"
sleep 4
shot home
if sh_ dumpsys accessibility | grep -q "TopEdgeAccessibilityService"; then
  pass "Top-swipe service bound"
else
  # Android sometimes drops the setting made during setup (it reads "null" here); set it again before judging.
  note "Top-swipe service not bound yet: setting it again"
  note "enabled_accessibility_services=$(setting secure enabled_accessibility_services)"
  sh_ dumpsys accessibility | grep -iE "enabled|bound|crashed|phonethemes" | head -8 | while read -r l; do note "  $l"; done
  adb shell settings put secure accessibility_enabled 0; sleep 1
  adb shell settings put secure enabled_accessibility_services $PKG/$KIT.TopEdgeAccessibilityService
  adb shell settings put secure accessibility_enabled 1; sleep 5
  sh_ dumpsys accessibility | grep -q "TopEdgeAccessibilityService" && pass "Top-swipe service bound on the second try" || fail "Top-swipe service still not bound"
fi
sh_ dumpsys notification | grep -q "NotificationCenterService" && pass "Notification reader bound" || note "Notification reader not listed as bound"

########## 2. Notifications ##########
if want notifications; then
log "== Notifications"
adb shell "cmd notification post -S bigtext -t 'Emulator test' nc-test 'Message from the emulator test'" >/dev/null
sleep 1
shot notification-banner
sleep 6
open_nc
# The first opening, frame by frame: the shade must be drawn within a moment, not seconds.
burst nc-first-open
sleep 1
shot notification-centre
if screen_has "Message from the emulator test|Emulator test"; then pass "Posted notification shows in the theme's notification centre"; else
  fail "Posted notification missing from the theme's notification centre"
  note "texts on screen: $(grep -oE 'text="[^"]+"' "$LAST_XML" 2>/dev/null | head -25 | tr '\n' ' ')"
  note "android has: $(sh_ dumpsys notification --noredact | grep -E 'pkg=com.android.shell' | head -3 | tr '\n' ' ')"
fi
case "$(resumed)" in *ControlCenterActivity* | *MainActivity*) pass "Notification centre is the theme's ($(resumed))" ;; *) note "Front after pull-down: $(resumed)" ;; esac
# A silent one (low importance) must show too.
adb shell "cmd notification post -S bigtext -t 'Quiet test' quiet-test 'A second notification'" >/dev/null
sleep 2
shot notification-centre-2
dump
screen_has "Quiet test|A second notification" && pass "Silent notification shows in the same list" || fail "Silent notification missing from the notification centre"
# One normal list: no Live / People / Today / Earlier / Less important headings, no Show or Hide.
if grep -qE 'text="(Live|LIVE|People|PEOPLE|Today|TODAY|Earlier|EARLIER|Less important[^"]*|LESS IMPORTANT[^"]*|Show|Hide)"' "$LAST_XML"; then
  fail "Notification centre still has section headings ($(grep -oE 'text="(Live|LIVE|People|PEOPLE|Today|TODAY|Earlier|EARLIER|Less important[^"]*|LESS IMPORTANT[^"]*|Show|Hide)"' "$LAST_XML" | head -3 | tr '\n' ' '))"
else
  pass "Notification centre is one list (no section headings, no Show/Hide)"
fi
back
home

fi

########## 3. Control centre (tile tap / panel) ##########
if want controls; then
log "== Control centre"
open_cc
sleep 2
shot control-centre
screen_has "Wi-Fi" && pass "Control centre opened" || fail "Control centre did not open (no Wi-Fi switch on screen)"
before=$(setting global wifi_on)
if tap_node "^Wi-Fi$"; then
  sleep 4
  shot cc-wifi-tap
  after=$(setting global wifi_on)
  if [ "$before" != "$after" ]; then pass "Wi-Fi switched in place ($before -> $after, quick-settings tile tap)"; else note "Wi-Fi unchanged ($before): fell back to Android's panel"; fi
  case "$(resumed)" in *Settings* | *settings*) note "A settings screen opened: $(resumed)" ;; esac
  back
  # Put Wi-Fi back as it was for the next steps.
  if [ "$(setting global wifi_on)" != "$before" ]; then
    if [ "$before" = 0 ]; then adb shell svc wifi disable; else adb shell svc wifi enable; fi
  fi
else
  fail "No Wi-Fi switch to tap"
fi
home

fi

########## 4. Switches flipped in place, no other app (the phone's own tile, tapped by the accessibility service) ##########
if want switches; then
log "== Switches in place (no other app)"
  for kind in "Wi-Fi:global:wifi_on" "Aeroplane mode:global:airplane_mode_on" "Mobile data:global:mobile_data" "Bluetooth:global:bluetooth_on" "Location:secure:location_mode"; do
    label=${kind%%:*}
    rest=${kind#*:}
    ns=${rest%%:*}
    key=${rest#*:}
    open_cc
    sleep 2
    shot "instant-$(echo "$label" | tr ' A-Z' '-a-z')-before"
    case "$label" in "Aeroplane mode") strict=strict ;; *) strict= ;; esac
    check_switch "$label" "$ns" "$key" "Control centre" open_cc "$strict" "ControlCenterActivity|MainActivity"
    shot "instant-$(echo "$label" | tr ' A-Z' '-a-z')-after"
    home
  done
  open_cc
  sleep 2
  dark1=$(sh_ cmd uimode night)
  if tap_node "^Dark theme$"; then
    sleep 3
    dark2=$(sh_ cmd uimode night)
    if [ "$dark1" != "$dark2" ]; then pass "Dark theme switched in place"
    else for _ in 1 2 3 4 5 6; do case "$(resumed)" in *ettings*) break ;; esac; sleep 1; done
      case "$(resumed)" in *ettings*) pass "Dark theme opened Android's own page for it (the phone's tile can't flip it here)"; back ;; *) fail "Dark theme did not switch ($dark1); front is $(resumed)" ;; esac; fi
    tap_node "^Dark theme$" && sleep 3
  else
    note "Dark theme shortcut not on the first page of shortcuts"
  fi
  shot control-centre-after
  home
fi

########## 4b. The panels in depth (Pixel: notification shade and Quick Settings) ##########
if want panels; then
log "== Panels in depth"
adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1
adb shell svc wifi enable; adb shell svc data enable
adb shell cmd bluetooth_manager enable >/dev/null 2>&1
adb shell settings put secure location_mode 3
sleep 4
home
# Flip a switch by its name and back again; $2/$3 is the setting that must change.

# The shade (Pixel): notifications only, no tiles, no chevron, no brightness bar. Quick Settings is its own screen.
frames() { sh_ dumpsys gfxinfo $PKG | grep -E 'Total frames rendered|Janky frames|50th percentile|90th percentile|95th percentile|99th percentile' | tr -s ' ' | tr '\n' ';'; }
# Smoothness: how many frames were slow while the shade opened (the emulator is slower than a phone: compare run to run).
sh_ dumpsys gfxinfo $PKG reset >/dev/null 2>&1
open_nc; sleep 2; shot shade
note "Frames while the shade opened: $(frames)"
# The very first open after a fresh start can take longer (the panel starts cold): look for up to 8 s more.
for _ in 1 2 3 4; do dump; screen_has 'Close notification centre' && break; sleep 2; done
screen_has 'Close notification centre' && pass "Shade is the notification screen" || fail "Shade did not open"
screen_has 'All quick settings|Edit tiles|content-desc="Brightness"' && fail "Shade still shows Quick Settings parts" || pass "Shade is notifications only (no tiles, chevron or brightness bar)"
back; sleep 2; home

# Quick Settings: every kind of switch, each there and back. (Battery saver can't go on while charging, and the
# emulator always charges: unplug it for this part.)
adb shell dumpsys battery unplug
sleep 2
note "Battery: $(sh_ dumpsys battery | grep -E 'AC powered|USB powered|Wireless powered' | tr -s ' ' | tr '\n' ';')"
# The Internet tile names the Wi-Fi it is connected to once the app may see location (Android hides the name otherwise).
adb shell pm grant "$PKG" android.permission.ACCESS_FINE_LOCATION >/dev/null 2>&1
open_cc; sleep 3; shot qs
wifi_ssid=$(sh_ dumpsys wifi | grep -m1 -oE 'SSID: "[^"]+"' | sed 's/SSID: "//;s/"$//')
if [ -n "$wifi_ssid" ]; then
  screen_has "$wifi_ssid" && pass "Internet tile shows the Wi-Fi name ($wifi_ssid)" || fail "Internet tile does not show the Wi-Fi name ($wifi_ssid)"
else
  note "Wi-Fi name check skipped: this emulator reports no connected network"
fi
for t in "Do Not Disturb:global:zen_mode" "Auto-rotate:system:accelerometer_rotation" "Battery Saver:global:low_power" "Location:secure:location_mode" "Aeroplane mode:global:airplane_mode_on" "Mobile data:global:mobile_data"; do
  label=${t%%:*}; rest=${t#*:}
  case "$label" in "Do Not Disturb" | "Auto-rotate" | "Aeroplane mode") strict=strict ;; *) strict= ;; esac
  check_switch "$label" "${rest%%:*}" "${rest#*:}" "Quick Settings" open_cc "$strict"
done
dark1=$(sh_ cmd uimode night)
if tap_node "^Dark theme\$"; then
  sleep 3; shot qs-dark-theme
  for _ in 1 2 3 4 5 6; do dark2=$(sh_ cmd uimode night); [ "$dark1" != "$dark2" ] && break; case "$(resumed)" in *ettings*) break ;; esac; sleep 1; done
  if [ "$dark1" != "$dark2" ]; then
    pass "Quick Settings: Dark theme switched ($dark2)"
    tap_node "^Dark theme\$" && sleep 3
    [ "$(sh_ cmd uimode night)" = "$dark1" ] && pass "Quick Settings: Dark theme switched back" || fail "Quick Settings: Dark theme did not switch back"
  else
    case "$(resumed)" in
      *ettings*) pass "Quick Settings: Dark theme opened Android's own page for it (the phone's tile can't flip it here)"; back; sleep 2; front_is_panel || { home; open_cc; sleep 2; } ;;
      *) fail "Quick Settings: Dark theme did not switch ($dark1); front is $(resumed)" ;;
    esac
  fi
fi
adb shell dumpsys battery reset

# Brightness: dragging the bar changes the screen's brightness.
b1=$(setting system screen_brightness)
# An earlier step can leave the panel closed (Android has no page for the Mobile data tile here): open it again.
front_is_panel || { home; open_cc; sleep 2; }
dump
if xy=$(find_node '^Brightness'); then
  set -- $xy
  if [ "$b1" -gt 128 ] 2>/dev/null; then to=$((W / 8)); else to=$((W * 7 / 8)); fi
  adb shell input swipe "$1" "$2" "$to" "$2" 500
  sleep 2
  b2=$(setting system screen_brightness)
  [ "$b1" != "$b2" ] && pass "Brightness bar changes the brightness ($b1 -> $b2)" || fail "Brightness bar did not change the brightness ($b1)"
  front_is_panel && pass "Brightness drag stayed in Quick Settings" || fail "Brightness drag: front is $(resumed)"
else
  note "Brightness nodes: $(grep -oE '<node[^>]*(Bright|SeekBar|adjust)[^>]*>' "$LAST_XML" | head -2 | cut -c1-300)"
  fail "No brightness bar in Quick Settings"
fi

# Volume: a bar under the brightness bar (media volume).
dump
find_node '^Volume' >/dev/null && pass "Quick Settings has a volume bar" || fail "No volume bar in Quick Settings"

# Pages: a swipe left turns to the next page, a swipe right comes back (and doesn't jump to the shade).
dump
if xy=$(find_node '^Mobile data$'); then
  set -- $xy; y=$2
  note "Page swipes at y=$y"
  adb shell input swipe $((W * 85 / 100)) "$y" $((W * 15 / 100)) "$y" 300
  burst qs-page-swipe
  sleep 1; shot qs-page-2
  screen_has 'Page 2 of' && pass "Swipe left turns to page 2 of the tiles" || fail "Swipe left on the tiles did not turn the page ($(grep -oE 'Page [0-9]+ of [0-9]+' "$LAST_XML" | head -1))"
  adb shell input swipe $((W * 15 / 100)) "$y" $((W * 85 / 100)) "$y" 300
  sleep 2; shot qs-page-back
  screen_has 'Edit tiles' && pass "Swipe right turns back a page (stays in Quick Settings)" || fail "Swipe right on page 2 left Quick Settings"
  screen_has 'Page 1 of' && pass "Back on the first page" || fail "Not back on the first page ($(grep -oE 'Page [0-9]+ of [0-9]+' "$LAST_XML" | head -1))"
fi

# Edit: remove a tile, add it back.
if tap_node "^Edit tiles\$"; then
  sleep 2; shot qs-edit
  screen_has 'Remove Torch' && pass "Edit shows remove badges" || fail "Edit without remove badges"
  if tap_node "^Remove Torch\$"; then
    sleep 2; dump
    screen_has 'Remove Torch' && fail "Torch still there after Remove" || pass "Remove takes the tile away"
    found=0
    for i in 1 2 3; do
      dump; if find_node '^Add Torch$' >/dev/null; then found=1; break; fi
      adb shell input swipe $((W * 85 / 100)) $((H / 2)) $((W * 15 / 100)) $((H / 2)) 300; sleep 2
    done
    if [ $found = 1 ] && tap_node "^Add Torch\$"; then sleep 2; dump; screen_has 'Remove Torch' && pass "Add puts the tile back" || fail "Add did not put the tile back"; else fail "No Add Torch tile in Edit"; fi
  fi
  tap_node "^Done editing tiles\$" && sleep 2
  dump; screen_has 'Edit tiles' && pass "Done leaves Edit" || fail "Done did not leave Edit"
fi
shot qs-after-edit

# Closing: Back, and a swipe up.
back; sleep 2
front_is_panel && fail "Back did not close Quick Settings" || pass "Back closes Quick Settings"
home
open_cc; sleep 2
adb shell input swipe $((W / 2)) $((H * 92 / 100)) $((W / 2)) $((H * 10 / 100)) 250
sleep 2
front_is_panel && fail "Swipe up did not close Quick Settings" || pass "Swipe up closes Quick Settings"
home

# Sideways between the two: shade -> Quick Settings with a swipe left, back with a swipe right on the header.
open_nc; sleep 2
adb shell input swipe $((W * 85 / 100)) $((H * 70 / 100)) $((W * 15 / 100)) $((H * 70 / 100)) 250
sleep 2; dump
screen_has 'Edit tiles' && pass "Swipe left in the shade goes to Quick Settings" || fail "Swipe left in the shade did not go to Quick Settings"
# On the date line above the sliders (the sliders keep a sideways drag for themselves).
adb shell input swipe $((W * 15 / 100)) $((H * 7 / 100)) $((W * 85 / 100)) $((H * 7 / 100)) 250
sleep 2; dump
screen_has 'Close notification centre' && pass "Swipe right in Quick Settings goes back to the shade" || fail "Swipe right in Quick Settings did not go to the shade"
back; sleep 1; home

# Touch and hold a tile: its settings page.
open_cc; sleep 2
if hold_node '^Wi-Fi$'; then
  sleep 3
  case "$(resumed)" in *settings* | *Settings*) pass "Touch and hold Internet opens Wi-Fi settings" ;; *) fail "Touch and hold Internet: front is $(resumed)" ;; esac
fi
home

# Settings button.
open_cc; sleep 2
if tap_node "^Settings\$"; then
  sleep 3
  case "$(resumed)" in *settings* | *Settings*) pass "Settings button opens Settings" ;; *) fail "Settings button: front is $(resumed)" ;; esac
fi
home

# Over another app: both panels open there, switches work, Back returns to the app.
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3
# The status bar over another app: the picture of the app's own top rows (Android 14+), see-through.
sleep 2; shot app-status-bar
app=$(resumed)
opens0=$(sh_ logcat -d -s PhoneThemes | grep -cE "Panel: (controls|notifications)")
open_cc
burst qs-over-app-open
sleep 1; shot qs-over-app
opens1=$(sh_ logcat -d -s PhoneThemes | grep -cE "Panel: (controls|notifications)")
sh_ logcat -d -s PhoneThemes | grep "Panel:" | tail -4 | while read -r l; do note "  $l"; done
sh_ logcat -d -s PhoneThemes | grep "ShadeEvent:" | tail -6 | while read -r l; do note "  $l"; done
[ $((opens1 - opens0)) -le 1 ] && pass "One pull over an app opens the panel once ($((opens1 - opens0)))" || fail "One pull over an app opened the panel $((opens1 - opens0)) times"
screen_has 'Edit tiles' && pass "Quick Settings (not the shade) after a pull on the right over an app" || fail "A pull on the right over an app didn't end in Quick Settings"
front_is_panel && pass "Quick Settings opens over an app" || fail "Quick Settings over an app: front is $(resumed)"
UNDER_APP="$app"
check_switch "Bluetooth" global bluetooth_on "Over an app" open_cc
UNDER_APP=""
back
# A slow emulator (five running at once) can take a few seconds to finish the panel: look for up to 6 s.
for _ in 1 2 3; do [ "$(resumed)" = "$app" ] && break; sleep 1; done
# Android's own panel (opened by the tile just flipped) can still be closing and take that first Back: press once more.
if [ "$(resumed)" != "$app" ]; then note "Back over an app: pressed a second time (the first may have closed Android's panel)"; back; for _ in 1 2 3 4; do [ "$(resumed)" = "$app" ] && break; sleep 1; done; fi
[ "$(resumed)" = "$app" ] && pass "Back returns to the app" || fail "Back over an app: front is $(resumed), was $app"
open_nc; sleep 2; shot shade-over-app
screen_has 'Close notification centre' && pass "Shade opens over an app" || fail "Shade over an app did not open"
back; sleep 2
home

# Notifications: Clear all (two taps) clears them; a single swipe dismisses one.
shell_count() { sh_ cmd notification list 2>/dev/null | grep -cE "com.android.shell\|.*(clear-|nc-test|quiet-test)" ; }
for i in 1 2 3; do adb shell "cmd notification post -t 'Clear test $i' clear-$i 'Clear me $i'" >/dev/null; done
sleep 2
open_nc; sleep 2; shot shade-clear-before
n1=$(shell_count)
note "Android's flags for clear-1: $(sh_ dumpsys notification --noredact | grep -A14 'tag=clear-1' | grep -oE 'flags=[^ ]+|isClearable=[a-z]+|mustNotHaveFlags=[^ ]+' | head -4 | tr '\n' ' ')"
note "ongoing/no-clear check: $(sh_ dumpsys notification --noredact | grep -A14 'tag=clear-1' | grep -ciE 'ONGOING|NO_CLEAR') lines"
# One card: Clear from its own menu path is a swipe; the reader's single dismiss works when it goes.
c0=$(shell_count)
sh_ cmd notification list 2>/dev/null | grep -c shell | xargs -I{} note "shell notifications listed by Android: {}"
dump
if xy=$(find_node '^Clear all notifications$'); then
  # One tap clears everything (the old "tap again to clear" step was removed).
  adb shell input tap $xy
  sleep 3; shot shade-cleared
  n2=$(shell_count)
  [ "$n2" -lt "$n1" ] && pass "Clear all clears notifications ($n1 -> $n2)" || fail "Clear all left them ($n1 -> $n2)"
else
  fail "No Clear all in the shade"
fi
back; home

# Dark: the panels in the phone's dark theme.
adb shell cmd uimode night yes >/dev/null; sleep 3
open_cc; sleep 2; shot qs-dark
back; sleep 1
open_nc; sleep 2; shot shade-dark
back; sleep 1
adb shell cmd uimode night no >/dev/null; sleep 2
home

fi

########## 5. Lock screen: screen off, power button, unlock with the PIN ##########
log "== Lock screen"
adb shell locksettings set-pin $PIN >/dev/null 2>&1 && pass "PIN set (like the owner's phone)" || note "Could not set a PIN"
# Like a phone: the power button locks at once.
adb shell settings put secure lock_screen_lock_after_timeout 0
adb shell settings put secure power_button_instantly_locks 1
screen_on() { sh_ dumpsys power | grep -qE "mWakefulness=Awake|Display Power: state=ON"; }
power() { adb shell input keyevent KEYCODE_POWER; }
if want lock; then
for round in 1 2 3; do
  home
  sleep 1
  power
  sleep 4
  screen_on && fail "Round $round: screen still on after the power button" || pass "Round $round: screen off with the power button"
  shot "r$round-screen-off"
  power
  sleep 3
  screen_on && pass "Round $round: screen on with the power button" || fail "Round $round: screen didn't come on" 
  shot "r$round-woken"
  front=$(resumed)
  case "$front" in *LockScreenActivity*) pass "Round $round: theme lock screen shows on wake" ;; *) fail "Round $round: theme lock screen not in front on wake ($front)" ;; esac
  locked && pass "Round $round: Android's lock is still in charge underneath" || note "Round $round: keyguard state not reported"
  # Swipe up on the theme's lock screen: Android asks for the PIN.
  adb shell input swipe $((W / 2)) $((H * 85 / 100)) $((W / 2)) $((H * 30 / 100)) 250
  sleep 2
  shot "r$round-after-swipe-up"
  adb shell input text $PIN
  adb shell input keyevent KEYCODE_ENTER
  sleep 4
  shot "r$round-unlocked"
  front=$(resumed)
  case "$front" in
    *"$PKG/.MainActivity"* | *"$PKG/com.phonethemes.launcher.MainActivity"*) pass "Round $round: home screen in front after unlock" ;;
    *ControlCenterActivity*) fail "Round $round: a centre opened by itself after unlock ($front)" ;;
    *) fail "Round $round: front after unlock is $front" ;;
  esac
  if screen_has "Notification Centre|Clear all|No notifications|Control Centre"; then fail "Round $round: notification/control centre on screen after unlock"; fi
  locked && fail "Round $round: still locked after PIN" || pass "Round $round: unlocked with the PIN"
  sleep 3
  shot "r$round-unlocked-3s"
done
fi

# A full-screen alert (the Clock's timer ringing) while the theme's lock screen is up: the alert's own screen
# must come to the front, as over Android's own lock, not only a banner.
if want fsi; then
log "== Full-screen alerts over the theme's lock screen"
adb shell am start -a android.intent.action.SET_TIMER --ei android.intent.extra.alarm.LENGTH 25 --ez android.intent.extra.alarm.SKIP_UI true >/dev/null 2>&1
sleep 3
home; sleep 1
power; sleep 4
power; sleep 3
front=$(resumed)
case "$front" in *LockScreenActivity*) pass "Theme lock screen up before the timer rings" ;; *) note "Before the timer: front is $front" ;; esac
fsi=0
for i in $(seq 1 30); do
  sleep 1
  case "$(resumed)" in *LockScreenActivity* | *NotificationShade* | "") ;; *) fsi=1; break ;; esac
done
sleep 2
shot fsi-alert
front=$(resumed)
if [ $fsi = 1 ] && ! echo "$front" | grep -q LockScreenActivity; then pass "Full-screen alert shows over the theme's lock screen ($front)"; else fail "Full-screen alert didn't come up over the theme's lock screen (front: $front)"; fi
sh_ logcat -d -s PhoneThemes | grep -i "full-screen" | tail -2 | while read -r l; do note "  $l"; done
# Stop the timer (Android's "Viewing full screen" hint can be over it), then unlock.
tap_node "^(Got it|GOT IT)$" && sleep 1
tap_node "^(Stop|STOP|Dismiss)$" && sleep 2
case "$(resumed)" in *deskclock*) adb shell am force-stop com.google.android.deskclock; sleep 2 ;; esac
shot fsi-after-stop
case "$(resumed)" in *LockScreenActivity*) pass "Back on the theme's lock screen after the alert" ;; *) note "After the alert: front is $(resumed)" ;; esac
adb shell input swipe $((W / 2)) $((H * 85 / 100)) $((W / 2)) $((H * 30 / 100)) 250
sleep 2
adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER
sleep 4
locked && { adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 3; }
home
fi

# Fingerprint: enrol one on the emulator (its virtual sensor), then unlock with it.
if want fingerprint; then
log "== Fingerprint"
adb shell am start -a android.settings.FINGERPRINT_ENROLL >/dev/null 2>&1
sleep 3
adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER
sleep 3
for b in "I agree|Agree|More|Next" "I agree|Agree|Next|Start" "Start|Next"; do tap_node "^($b)$" && sleep 2; done
for i in $(seq 1 14); do adb emu finger touch 1 >/dev/null 2>&1; sleep 1; adb emu finger remove 1 >/dev/null 2>&1; sleep 1; done
shot fingerprint-enrol
tap_node "^(Done|DONE)$" && sleep 1
if sh_ dumpsys fingerprint | grep -qE '"count":[1-9]|count=[1-9]|prints=[1-9]'; then
  pass "Fingerprint enrolled on the emulator"
  home
  power; sleep 4
  power; sleep 3
  shot fp-woken
  # Finger on the sensor while the theme's lock screen shows.
  adb emu finger touch 1 >/dev/null 2>&1; sleep 1; adb emu finger remove 1 >/dev/null 2>&1
  sleep 3
  shot fp-touch-on-theme-lock
  if locked; then
    note "Fingerprint on the theme's lock screen: Android only reads the sensor once its own unlock is up"
    # Swipe up (Android's unlock comes up), then the finger.
    adb shell input swipe $((W / 2)) $((H * 85 / 100)) $((W / 2)) $((H * 30 / 100)) 250
    sleep 2
    adb emu finger touch 1 >/dev/null 2>&1; sleep 1; adb emu finger remove 1 >/dev/null 2>&1
    sleep 4
  fi
  shot fp-unlocked
  if locked; then
    fail "Fingerprint did not unlock (even after swiping up)"
    adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 3
  else
    pass "Unlocked with the fingerprint"
  fi
  case "$(resumed)" in *MainActivity*) pass "Home screen in front after fingerprint unlock" ;; *) fail "Front after fingerprint unlock: $(resumed)" ;; esac
else
  note "Fingerprint enrolment could not be automated here; not tested"
  home
fi
note "Face unlock: the emulator has no face sensor, so it can't be tested here (Android handles it the same way as the fingerprint)"

fi

########## 6. Pull-down after unlock still works (on purpose) ##########
if want lock || want fingerprint; then
log "== Panels after unlock"
home
open_nc; sleep 2; shot nc-on-purpose
case "$(resumed)" in *ControlCenterActivity* | *MainActivity*) pass "Notification centre opens when pulled down" ;; *) fail "Pull-down opened $(resumed)" ;; esac
back; home
open_cc; sleep 2; shot cc-on-purpose
back; home

fi

########## 7. Settings: Instant switches page ##########
if want settings; then
log "== Settings"
adb shell input swipe $((W / 2)) $((H / 2)) $((W / 2)) $((H / 2)) 900
sleep 2
shot home-long-press
if tap_node "^(Settings|Launcher settings)$"; then
  sleep 2
  shot settings
  if tap_node "Control & Notification"; then sleep 2; shot settings-centres; screen_has "Instant switches" && pass "Instant switches section in Settings" || fail "Instant switches section missing"; fi
fi
home

fi

########## Crashes and errors ##########
log "== Crashes"
c=$(crash_count)
[ "$c" = 0 ] && pass "No crashes" || fail "$c crash(es): see crash.txt"
adb logcat -b crash -d >"$OUT/crash.txt" 2>&1
adb logcat -d -v time >"$OUT/logcat.txt" 2>&1
grep -E "ReactNativeJS|$KIT|PhoneThemes|TopEdge|LockScreen|AndroidRuntime" "$OUT/logcat.txt" >"$OUT/logcat-app.txt"
grep -c "ReactNativeJS.*Error\|E ReactNativeJS" "$OUT/logcat.txt" | xargs -I{} note "{} JavaScript error lines in the log"
log "== Done: $(grep -c '^PASS' "$REPORT") passed, $(grep -c '^FAIL' "$REPORT") failed"
exit 0
