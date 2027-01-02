#!/bin/bash
# Drives the launcher on an Android emulator like a person would and records what the screen shows.
# Every step saves a screenshot (out/NN-name.png) and, where it checks something, a PASS/FAIL line in
# out/report.txt. Runs inside the emulator job of .github/workflows/emulator-test.yml.
set -u
# The tests of pending/virtual-phone, a group at a time ("vpcc", "vprecents", …): vp.sh.
case " ${ONLY:-} " in *" vp"*) exec bash "$(dirname "$0")/vp.sh";; esac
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
  rm -f "$OUT/_tap.xml"; adb shell rm -f /sdcard/ui.xml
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
dump() { rm -f "$OUT/_tap.xml"; adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/_tap.xml" >/dev/null 2>&1; LAST_XML="$OUT/_tap.xml"; }
# Press and hold the node matching $1.
hold_node() {
  dump
  local xy
  xy=$(find_node "$1") || return 1
  set -- $xy
  adb shell input swipe "$1" "$2" "$1" "$2" 900
}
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

# The screenshots and the app's log are also printed into the job log (small JPEGs, base64), because the
# artifact storage isn't reachable from everywhere the results are read.
print_results() {
  echo "@@REPORT-BEGIN@@"; cat "$REPORT"; echo "@@REPORT-END@@"
  for f in "$OUT"/*.png; do
    [ -f "$f" ] || continue
    j="${f%.png}.jpg"
    python3 -c "import sys; from PIL import Image; im=Image.open(sys.argv[1]).convert('RGB'); im.thumbnail((2200,2200) if 'sheet' in sys.argv[1] else (360,800)); im.save(sys.argv[2], quality=60)" "$f" "$j" 2>/dev/null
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
# Which parts run: all of them, or only those named in ONLY, e.g. ONLY="panels owner".
# Parts: panels centres settings lockscreen themes newapk crawlhome, crawllibrary, crawlwidgets, crawlsettings, crawlpickers, crawleditor, crawleditormore, owner, debug and recents (only when named) (setup always runs).
ONLY=${ONLY:-}
want() { [ -z "$ONLY" ] || [[ " $ONLY " == *" $1 "* ]]; }
[ -n "$ONLY" ] && note "Only these parts: $ONLY"

pull_down() { adb shell input swipe "$1" 2 "$1" $((H * 55 / 100)) 350; }
open_nc() { pull_down $((W / 5)); }
open_cc() { pull_down $((W * 4 / 5)); }
home() { adb shell input keyevent KEYCODE_HOME; sleep 2; }
back() { adb shell input keyevent KEYCODE_BACK; sleep 1; }

########## 1. Install and set up as a person would in Android's own settings ##########
log "== Install and setup"
# A clean start even on a reused emulator: no older copy (signed with another key), no PIN left from before.
adb uninstall $PKG >/dev/null 2>&1
adb shell locksettings clear --old $PIN >/dev/null 2>&1
if out=$(adb install -r -g "$APK" 2>&1); then pass "APK installed"; else fail "APK did not install: $(echo "$out" | tail -2 | tr '\n' ' ')"; fi
adb shell cmd role add-role-holder android.app.role.HOME $PKG >/dev/null 2>&1
adb shell cmd notification allow_listener $PKG/$KIT.NotificationCenterService
adb shell dumpsys deviceidle whitelist +$PKG >/dev/null 2>&1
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
sh_ dumpsys package $PKG | grep -qE "SYSTEM_ALERT_WINDOW" && fail "The app asks to draw over other apps" || pass "No drawing over other apps"
sh_ dumpsys notification | grep -q "NotificationCenterService" && pass "Notification reader bound" || note "Notification reader not listed as bound"

########## 2. Android's own panels: the launcher has none of its own ##########
shade_open() { sh_ dumpsys window | grep -E "mCurrentFocus" | grep -q "NotificationShade"; }
# $1 what, $2 the command that pulls it down
expect_shade() {
  local i try
  adb logcat -c 2>/dev/null
  # A freshly started emulator sometimes drops a status bar pull: up to six tries, and say when it took more.
  for try in 1 2 3 4 5 6; do
    $2
    for i in 1 2 3 4 5 6; do shade_open && break; sleep 0.5; done
    shade_open && break
    sleep 8
  done
  [ "$try" = 1 ] || note "$1: needed $try tries"
  shot "$(echo "$1" | tr ' ' '-')"
  # What was on the log if the panel shut again by itself, to tell the app's doing from the emulator's.
  if ! shade_open; then
    note "$1: accessibility services on: $(setting secure enabled_accessibility_services)"
    adb logcat -d -b all -v time 2>/dev/null | grep -iE "collaps|ShadeController|NotificationShade|phonethemes|START u0|input_focus" | grep -viE "Choreographer|NotificationListeners" | tail -30 | while read -r l; do log "NOTE  ${l:0:220}"; done
  fi
  if shade_open; then pass "$1: Android's own panel is open"
  elif [ "$try" != 6 ]; then fail "$1: Android's panel did not open to stay: it opened and closed again"
  else fail "$1: Android's panel did not open (front $(resumed))"; fi
  back; sleep 2
}
over_app() { adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3; }
if want panels; then
log "== Android's panels"
adb shell "cmd notification post -S bigtext -t 'Emulator test' nc-test 'Message from the emulator test'" >/dev/null
sleep 6
home; expect_shade "left edge at home" open_nc
home; expect_shade "right edge at home" open_cc
over_app; before=$(resumed)
expect_shade "left edge over an app" open_nc
[ "$(resumed)" = "$before" ] && pass "Back in the same app after the panel" || fail "After the panel the front is $(resumed), was $before"
# A swipe down in the middle of the home screen opens the theme's own centre (see the centres part).
home
# Control: if a pull failed, count the same pull over Settings with our app installed and without it, on this emulator.
pulls() {
  local n=0 k
  for k in 1 2 3 4 5 6 7 8 9 10; do
    over_app; open_nc; sleep 2.5
    shade_open && n=$((n + 1))
    back; sleep 2
  done
  echo $n
}
# The same from the home screen, with this app as home and then with Android's own.
home_pulls() {
  local n=0 k
  for k in 1 2 3 4 5 6 7 8 9 10; do
    home; open_nc; sleep 2.5
    shade_open && n=$((n + 1))
    back; sleep 2
  done
  echo $n
}
if grep -q "^FAIL.*panel did not open" "$REPORT"; then
  note "CONTROL at home: with the app, $(home_pulls) of 10 pulls left the panel open"
  adb uninstall $PKG >/dev/null 2>&1; home; sleep 5
  note "CONTROL at home: with Android's own home screen, $(home_pulls) of 10"
  adb install -r -g "$APK" >/dev/null 2>&1; adb shell cmd role add-role-holder android.app.role.HOME $PKG >/dev/null 2>&1
  home; sleep 8
  note "CONTROL: with the app, $(pulls) of 10 pulls opened the panel"
  adb uninstall $PKG >/dev/null 2>&1
  note "CONTROL: without the app, $(pulls) of 10 pulls opened the panel"
  adb install -r -g "$APK" >/dev/null 2>&1; adb shell cmd role add-role-holder android.app.role.HOME $PKG >/dev/null 2>&1
fi
fi

########## 3. Settings and the App Library ##########
# Waits (up to about 15 s) for $1 to be on screen; leaves the dump in LAST_XML.
see() {
  local i
  for i in 1 2 3 4 5; do dump; screen_has "$1" && return 0; sleep 2; done
  return 1
}
scroll_on() { adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 38 / 100)) 500; sleep 1; }
scroll_up() { local i; for i in 1 2 3 4 5 6; do adb shell input swipe $((W / 2)) $((H * 30 / 100)) $((W / 2)) $((H * 85 / 100)) 150; done; sleep 1; }
# Taps / looks for $1, scrolling down until it is there.
reach() { local i; for i in 1 2 3 4 5 6 7 8; do tap_node "$1" && return 0; scroll_on; done; return 1; }
find_down() { local i; for i in 1 2 3 4 5 6 7 8; do dump; screen_has "$1" && return 0; scroll_on; done; return 1; }
expect() { if see "$1"; then pass "$2"; else fail "$2 (not on screen: $1)"; fi; }
# Jiggling widgets never let the screen be read: "Remove animations" holds them still.
animations() { local s; for s in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $s "$1"; done; }
# Whether a node is named exactly $1.
there() { dump; find_node "$1" >/dev/null; }
open_drawer() { home; adb shell input swipe $((W / 2)) $((H * 70 / 100)) $((W / 2)) $((H * 20 / 100)) 200; sleep 2; }
# Holding empty space under the widgets opens Settings, whose first page has Phone check at the top.
open_settings() { home; adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 2; see "Phone check"; }
if want settings; then
log "== Settings"
home; dump
if xy=$(find_node "^Search apps and web$"); then
  y=${xy#* }
  adb shell input swipe $((W / 10)) "$y" $((W / 10)) "$y" 900; sleep 2; expect "Phone check" "Holding beside the Search button opens Settings"
fi
if open_settings; then
  shot settings
  expect "Home screen" "Settings opens with Home screen"
  expect "Lock screen" "Settings has Lock screen"
  expect "Themes" "Settings has Themes"
  tap_node "^Home screen$"; sleep 2; shot home-screen-settings
  expect "Rows on one screen" "Home screen settings open"
  # The arrow at the top left (not Android's Back).
  tap_node "^Back$"; sleep 3; shot after-back-arrow
  expect "Phone check" "The Back arrow returns to the first settings page"
  see "Phone check" || back
  tap_node "^Home screen$"; sleep 2
  # Android's Back: from a settings page to the first page, then out of Settings.
  back; sleep 1; expect "Phone check" "Back returns to the first settings page"
  back; sleep 2; shot back-to-home
  dump; screen_has "Phone check" && fail "Back did not close Settings" || pass "Back closes Settings"
else
  shot settings-not-open
  fail "Holding empty space did not show Settings"
fi
log "== Widget editing"
animations 0
# Holding a widget opens its menu; "Move widgets" there starts editing.
hold_at() { adb shell input swipe "$1" "$2" "$1" "$2" 900; sleep 2; tap_node "^Move widgets$"; sleep 2; }
hold_widget() { hold_at $((W / 4)) $((H * 19 / 100)); }
# The "Swipe is off" card lies over the top widgets until it is answered.
tap_node "^Not now$" && sleep 1
home; adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 2
expect "Phone check" "Holding empty space opens Settings, not widget editing"
home; hold_widget; shot widget-editing
expect "Add widget" "Move widgets in a widget's menu opens widget editing and it stays open"
if tap_node "^Add widget$"; then sleep 2; shot widget-picker; pass "The widget list opens"; back; else fail "No Add widget button"; fi
tap_node "^Done$" || fail "No Done button while editing"
sleep 2; expect "Open Settings" "Done ends widget editing"
hold_widget; home; sleep 1; dump; screen_has "Add widget" && fail "Home did not end widget editing" || pass "Home ends widget editing"
# A widget dragged to the right edge goes to a second home screen, and back again from the left edge.
touch_() { adb shell input motionevent "$@"; }
# Drags the widget at the top left to the screen edge at x=$1, waits there, then drops it at the top left.
drag_to_edge() {
  local x=${2:-$((W / 4))} y=$((H * 19 / 100))
  touch_ DOWN $x $y; touch_ MOVE $((W / 2)) $y; touch_ MOVE "$1" $y; sleep 0.8
  touch_ MOVE $((W / 4)) $y; touch_ UP $((W / 4)) $y; sleep 2
}
home; hold_widget; drag_to_edge $((W - 8)); shot widget-on-screen-2
expect "Home screen 2 of" "A widget dragged to the right edge moves to a second home screen"
tap_node "^Done$" || fail "No Done button after dragging"
sleep 2; expect "Home screen 2 of 2" "The second home screen stays after Done"
adb shell input swipe $((W / 5)) $((H * 55 / 100)) $((W * 4 / 5)) $((H * 55 / 100)) 250; sleep 2; shot swiped-to-screen-1
expect "Home screen 1 of 2" "A swipe to the right shows the first screen"
adb shell input swipe $((W * 4 / 5)) $((H * 55 / 100)) $((W / 5)) $((H * 55 / 100)) 250; sleep 2
expect "Home screen 2 of 2" "A swipe to the left shows the second screen"
hold_widget; expect "Add widget" "Holding a widget on the second screen opens editing"
drag_to_edge 8; tap_node "^Done$" || fail "No Done button after dragging back"
sleep 2; shot widget-back
if see "Open Settings" && ! screen_has "Home screen [0-9] of"; then pass "Dragged back, the empty second screen goes away"; else fail "The second home screen did not go away"; fi
animations 1
# With animations on, as on a phone: edit, finish, and swipe up must still work.
home; hold_widget; adb shell input keyevent KEYCODE_BACK; sleep 2
open_drawer; shot drawer-after-editing
expect "Social" "Swipe up works after widget editing"
log "== App Library"
open_drawer
if ! see "Social"; then note "The first swipe up after Home opened nothing"; open_drawer; fi
shot app-library
expect "Social" "Swipe up opens the App Library"
# The first group name that is a button: a box always has its name under it.
if tap_node "^(Utilities|Phone System|Social|Media|Work|Other|Browsers & Search|Health|Shopping)$"; then
  sleep 2; shot group
  if see "All groups"; then
    pass "A group opens"
    adb shell input tap $((W / 2)) $((H * 85 / 100)); sleep 2
    dump; screen_has "All groups" && fail "A tap on empty space did not close the group" || pass "A tap on empty space closes the group"
    shot group-closed
  else
    note "The group name opened no group"
  fi
else
  note "No group box found by name"
fi
log "== Search"
home
if tap_node "^Search apps and web$"; then
  sleep 2; shot search-empty
  expect "Cancel" "The Search button opens search"
  screen_has "Suggestions" && fail "Suggestions show although they are off" || pass "No suggestions while they are off"
  adb shell input text "cam"; sleep 2; shot search-typed
  expect "Top hit" "Typing shows a top hit"
  expect "Search the web" "Typing offers a web search"
  tap_node "^Cancel$"; sleep 2
  dump; screen_has "Top hit" && fail "Cancel did not close search" || pass "Cancel closes search"
  tap_node "^Search apps and web$"; sleep 2; back; back; sleep 1
  dump; screen_has "Cancel" && fail "Back did not close search" || pass "Back closes search"
else
  fail "No Search button on the home screen"
fi
open_drawer
expect "Social" "The drawer is open before its Search is tried"
if tap_node "^Search apps and web$"; then
  sleep 2; shot search-from-drawer
  expect "Cancel" "The Search button in the App Library opens search"
  home; dump; screen_has "Cancel" && fail "Home did not close search" || pass "Home closes search"
else
  fail "No Search button in the App Library"
fi
home
log "== Softer swipe"
# The calendar (top right) goes to a second screen; a tap on it there shows that touches land where it is drawn.
Y=$((H * 19 / 100))
animations 0
home; hold_at $((W * 3 / 4)) $Y
drag_to_edge $((W - 8)) $((W * 3 / 4)); tap_node "^Done$" || fail "No Done button after moving the calendar"
sleep 2; expect "Home screen 2 of 2" "The calendar is on a second screen"
animations 1
home; expect "Home screen 1 of 2" "Home shows the first screen"
adb shell input swipe $((W * 60 / 100)) $((H * 55 / 100)) $((W * 50 / 100)) $((H * 55 / 100)) 1500; sleep 2
expect "Home screen 1 of 2" "A short slow drag glides back"
adb shell input swipe $((W * 62 / 100)) $((H * 55 / 100)) $((W * 44 / 100)) $((H * 55 / 100)) 90; sleep 2
expect "Home screen 2 of 2" "A short quick flick turns to the next screen"
shot second-screen-after-flick
adb shell input tap $((W / 4)) $Y; sleep 6
case "$(resumed)" in
  *calendar*) pass "A tap on a widget on the second screen works with animations on" ;;
  *) shot calendar-tap; fail "A tap on the calendar on the second screen did not open it (front $(resumed))" ;;
esac
log "== Work screen"
hour=$((10#$(sh_ date +%H))); day=$(sh_ date +%u)
want_page=1
if [ "$day" -le 5 ] && [ "$hour" -ge 9 ] && [ "$hour" -lt 18 ]; then want_page=2; fi
note "Phone time: day $day, hour $hour, so the work screen should be screen $want_page"
work_switch() {
  open_settings && tap_node "^Home screen$" || return 1
  sleep 2; tap_node "^Apps$"; sleep 2
  adb shell input swipe $((W / 2)) $((H * 80 / 100)) $((W / 2)) $((H * 25 / 100)) 300; sleep 2
  tap_node "^Work screen$" && sleep 2
}
if work_switch; then
  shot work-screen-settings
  see "Saturday too" || { adb shell input swipe $((W / 2)) $((H * 70 / 100)) $((W / 2)) $((H * 45 / 100)) 500; sleep 1; }
  expect "Saturday too" "Work screen shows its hours"
  home; expect "Home screen $want_page of 2" "With Work screen on, Home shows screen $want_page"
  work_switch || fail "Work screen could not be switched off"
  home; expect "Home screen 1 of 2" "With Work screen off, Home shows the first screen"
else
  shot work-screen-missing; fail "No Work screen switch in Home screen settings"
fi
# The calendar goes back.
animations 0
home; adb shell input swipe $((W * 62 / 100)) $((H * 55 / 100)) $((W * 30 / 100)) $((H * 55 / 100)) 200; sleep 2
hold_at $((W / 4)) $Y
drag_to_edge 8; tap_node "^Done$" || fail "No Done button after moving the calendar back"
sleep 2
animations 1
log "== Hold an app"
social() { open_drawer; tap_node "^Social$" && sleep 2; }
if social && hold_node "^Gmail$"; then
  sleep 2; shot app-menu
  expect "Move to group" "Holding an app shows its menu"
  screen_has "App info" && screen_has "Uninstall" && pass "The menu has App info and Uninstall" || fail "App info or Uninstall is missing from the menu"
  tap_node "^Move to group$"; sleep 2; shot menu-groups
  tap_node "^New group$"; sleep 3
  adb shell input text "Office"; sleep 2; shot new-group
  if tap_node "^Create and move$"; then
    sleep 3; back; sleep 1
    for i in 1 2 3; do adb shell input swipe $((W / 2)) $((H * 75 / 100)) $((W / 2)) $((H * 25 / 100)) 250; sleep 1; done
    shot library-with-office
    there "^Office$" && pass "A new group appears with the app moved into it" || fail "The new group is not in the App Library"
    tap_node "^Office$"; sleep 2
    if tap_node "^Rename Office$"; then
      sleep 3; adb shell input text "2"; sleep 1; shot rename-group
      tap_node "^Save$"; sleep 3
      expect "Office2" "A group can be renamed"
      tap_node "^Rename Office2$"; sleep 2; tap_node "^Remove group$" || fail "No Remove group"; sleep 3
      shot group-removed
      there "^Office2$" && fail "The removed group is still there" || pass "A group of one's own can be removed"
      social; expect "Gmail" "Its app is back in its own group"
    else
      shot no-rename; fail "The group's name cannot be tapped to rename it"
    fi
  else
    fail "No Create and move button (is it under the keyboard?)"
  fi
  social; hold_node "^Gmail$" || { note "Gmail was not there to hold at first"; social; hold_node "^Gmail$"; }
  if [ $? -eq 0 ]; then
    sleep 2; tap_node "^App info$"; sleep 4; shot app-info
    case "$(resumed)" in
      *settings*) pass "App info opens the phone's page for the app" ;;
      *) fail "App info did not open (front $(resumed))" ;;
    esac
  else
    fail "The app menu did not open a second time"
  fi
else
  shot no-app-menu; fail "Could not hold Gmail in the Social group"
fi
log "== Background and photo wallpaper"
python3 - <<'EOF'
import struct, zlib
w, h = 540, 1200
raw = b''.join(b'\x00' + bytes([40 + y * 200 // h, 160 - y * 100 // h, 90]) * w for y in range(h))
chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
open('themeswall.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
EOF
adb push themeswall.png /sdcard/Pictures/themeswall.png >/dev/null 2>&1
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1
adb shell content call --uri content://media --method scan_file --arg /storage/emulated/0/Pictures/themeswall.png >/dev/null 2>&1
sleep 3
themes_page() { open_settings && tap_node "^Themes(,|$)" && sleep 2; }
if themes_page; then
  shot themes-page
  expect "Day and night" "Themes has Day and night"
  expect "Festival looks" "Themes has Festival looks"
  if reach "^Home screen photo"; then
    sleep 5; shot photo-picker
    if ! tap_node "^themeswall"; then
      note "Picture on the phone: $(sh_ ls /sdcard/Pictures | tr '\n' ' ')"
      tap_node "^Show roots$"; sleep 2
      tap_node "^(sdk_gphone|Android SDK|Internal storage)"; sleep 2
      tap_node "^Pictures$"; sleep 2
      shot photo-folder
      tap_node "^themeswall"
    fi
    sleep 6; shot after-picking
    if see "Remove photo"; then
      pass "A photo can be chosen as wallpaper"
      home; shot home-with-photo
      themes_page && tap_node "^Remove photo$"; sleep 2
      dump; screen_has "Remove photo" && fail "The photo was not removed" || pass "The photo can be removed"
    else
      fail "A photo can be chosen as wallpaper (not on screen: Remove photo)"
      back; back
    fi
  else
    fail "No Home screen photo row"
  fi
else
  shot no-themes-page; fail "Settings, Themes did not open"
fi
# A screen of the phone's opened from the app must still open after all that.
if social && hold_node "^Gmail$"; then
  sleep 2; tap_node "^App info$"; sleep 4
  case "$(resumed)" in
    *settings*) pass "App info opens again later" ;;
    *) shot app-info-again; fail "App info did not open a second time (front $(resumed))" ;;
  esac
else
  fail "The app menu did not open for the second App info"
fi
grep_log() { adb logcat -d -v brief 2>/dev/null | grep -E "ReactNativeJS.*\[[A-Za-z ]+\]" | tail -8; }
grep_log | while IFS= read -r line; do note "App error: $line"; done
home
fi

########## The launcher's own Notification Center and Control Center ##########
if want centres; then
log "== Centres"
SERVICE=$PKG/$KIT.LockScreenService
service_on() {
  adb shell settings put secure enabled_accessibility_services $SERVICE
  adb shell settings put secure accessibility_enabled 1
  sleep 6
}
# Each centre is known by something only it has: its heading, and the + at the top.
NC='text="Notification Center"'
CC='content-desc="Edit controls"'
shade_open() { sh_ dumpsys window | grep -E "mCurrentFocus" | grep -q "NotificationShade"; }
# Reading the screen pauses accessibility services: a moment for the strips to come back before a pull.
pull() { sleep 4; adb shell input swipe "$1" 5 "$1" $((H * 40 / 100)) 300; sleep 4; }
pull_left() { pull $((W / 5)); }
swipe_up() { adb shell input swipe $((W / 2)) $((H * 88 / 100)) $((W / 2)) $((H * 45 / 100)) 250; sleep 3; }
pull_right() { pull $((W * 4 / 5)); }
# A sideways swipe near the title, clear of the sliders.
slide_right() { adb shell input swipe $((W / 5)) $((H * 11 / 100)) $((W * 4 / 5)) $((H * 11 / 100)) 250; sleep 2; }
slide_left() { adb shell input swipe $((W * 4 / 5)) $((H * 11 / 100)) $((W / 5)) $((H * 11 / 100)) 250; sleep 2; }
# $1 which title, $2 what is being checked
is() {
  if see "$1"; then pass "$2"; else shot "$(echo "$2" | tr -c 'A-Za-z0-9' '-')"; fail "$2 (front $(resumed))"; why; fi
}
# $1 is on show and $2, the other one, is not: neither looped round to it nor lying over it. $3 what is being checked.
only() {
  if see "$1" && ! screen_has "$2"; then pass "$3"; else shot "$(echo "$3" | tr -c 'A-Za-z0-9' '-')"; fail "$3 (front $(resumed))"; why; fi
}
# A swipe between the centres, made again once if nothing came of it, and said so: $1 slide_left or slide_right.
slide_to() {
  "$1"
  see "$2" && { pass "$3"; return; }
  why; "$1"
  log "NOTE  $3: needed a second swipe"
  is "$2" "$3"
}
# Waits up to 12 seconds for an Android setting: $1 $2 where, $3 the value hoped for.
settled() {
  local i
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do [ "$(setting "$1" "$2")" = "$3" ] && return 0; sleep 1; done
  return 1
}
# The last things the swipe strips and the panel said, to tell a swipe the emulator dropped from one the app missed.
why() { adb logcat -d -v time -s PhoneThemes ReactNativeJS 2>/dev/null | tail -14 | while read -r l; do log "NOTE  $l"; done; }
in_panel() { case "$(resumed)" in *PanelActivity*) return 0 ;; *) return 1 ;; esac; }
service_on
adb shell "cmd notification post -S bigtext -t 'Centre sender' centre-test 'Centre test message'" >/dev/null
sleep 3
for where in home app; do
  if [ $where = app ]; then adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3; else home; fi
  before=$(resumed)
  # A slow emulator may not have the screen in front yet: nothing to come back to would fail the checks after.
  [ -n "$before" ] || { sleep 5; before=$(resumed); }
  for try in 1 2 3; do pull_left; in_panel && break; sleep 5; done
  [ "$try" = 1 ] || log "NOTE  The left pull at $where needed $try tries"
  shot "nc-from-$where"
  is "$NC" "Left pull at $where opens the theme's Notification Center"
  shade_open && fail "Android's panel also opened ($where)" || pass "Android's panel stays closed ($where, left)"
  # One row with an end on both sides: Notification Center, Control Center, its further shortcuts.
  slide_right; only "$NC" "$CC" "Swipe right on Notification Center leads nowhere ($where)"
  slide_to slide_left "$CC" "Swipe left goes to Control Center ($where)"
  slide_to slide_right "$NC" "Swipe right goes back to Notification Center ($where)"
  # As a thumb does it: across the middle of the screen, over cards and tiles, and not quite level.
  adb shell input swipe $((W * 4 / 5)) $((H * 55 / 100)) $((W / 5)) $((H * 47 / 100)) 250; sleep 2
  only "$CC" "$NC" "A slanted swipe left in the middle goes to Control Center ($where)"
  adb shell input swipe $((W / 5)) $((H * 66 / 100)) $((W * 4 / 5)) $((H * 74 / 100)) 250; sleep 2
  only "$NC" "$CC" "A slanted swipe right goes back ($where)"
  slide_left; slide_left; slide_left; slide_left
  only "$CC" "$NC" "Swiping left again and again stays in Control Center ($where)"
  adb shell input swipe $((W / 2)) $((H * 62 / 100)) $((W / 2)) $((H * 30 / 100)) 250; sleep 2
  only "$CC" "$NC" "A swipe up from the middle leaves Control Center as it is ($where)"
  slide_right; slide_right; slide_right; slide_right
  only "$NC" "$CC" "Swiping right again and again ends at Notification Center ($where)"
  back; sleep 2
  [ "$(resumed)" = "$before" ] && pass "Back returns to where it was ($where)" || fail "Back left the front at $(resumed), was $before ($where)"
  for try in 1 2 3; do pull_right; in_panel && break; sleep 5; done
  [ "$try" = 1 ] || log "NOTE  The right pull at $where needed $try tries"
  shot "cc-from-$where"
  is "$CC" "Right pull at $where opens the theme's Control Center"
  shade_open && fail "Android's panel also opened ($where)" || pass "Android's panel stays closed ($where, right)"
  slide_right; is "$NC" "Swipe right on Control Center goes to Notification Center ($where)"
  slide_left; is "$CC" "Swipe left from there returns to Control Center ($where)"
  back; sleep 3
  [ "$(resumed)" = "$before" ] && pass "Back closes Control Center ($where)" || fail "Back left the front at $(resumed), was $before ($where)"
  # Swiped up, from the empty part below the tiles and cards: each centre closes.
  for side in left right; do
    for try in 1 2 3; do pull_$side; in_panel && break; sleep 5; done
    swipe_up
    if in_panel; then swipe_up; fi
    [ "$(resumed)" = "$before" ] && pass "Swipe up closes the $side centre ($where)" || { fail "Swipe up left $(resumed) ($where, $side)"; back; sleep 2; }
  done
done
home
pull_left; pull_right
# The emulator sometimes drops a pull, as above: two more, and say so.
for try in 1 2 3; do see "$CC" && break; why; pull_right; done
[ "$try" = 1 ] || log "NOTE  The right pull over the Notification Center needed $try tries"
is "$CC" "A right pull while the Notification Center is open shows Control Center"
pull_left
for try in 1 2 3; do see "$NC" && break; why; pull_left; done
[ "$try" = 1 ] || log "NOTE  The left pull over the Control Center needed $try tries"
is "$NC" "A left pull while Control Center is open shows Notification Center"
home; sleep 2
in_panel && fail "Home did not leave the centre" || pass "Home leaves the centre"

# Films the screen while a switch is pressed, to look at every frame for Android's panel.
press_unseen() {
  scroll_to "$1" || return 1
  local xy film
  xy=$(find_node "$1") || return 1
  sleep 4
  film="$OUT/film-$2"
  adb shell screenrecord --time-limit 12 --bit-rate 4000000 /sdcard/film.mp4 >/dev/null 2>&1 &
  sleep 2; adb shell input tap $xy; wait $!; sleep 1
  adb pull /sdcard/film.mp4 "$film.mp4" >/dev/null 2>&1
  mkdir -p "$film" && ffmpeg -v error -i "$film.mp4" -vf "fps=10,scale=270:-2" "$film/%03d.png"
}
# The share of the screen (status and navigation bars left out) that differs from the first picture, at worst.
worst_change() {
  python3 - "$@" <<'PY'
import sys
from PIL import Image, ImageChops
def middle(p):
    return Image.open(p).convert('RGB').resize((270, 600)).crop((0, 36, 270, 570))
base = middle(sys.argv[1]); worst = 0.0
for p in sys.argv[2:]:
    d = ImageChops.difference(base, middle(p)).convert('L').point(lambda v: 255 if v > 24 else 0)
    worst = max(worst, d.histogram()[255] / (d.width * d.height))
print(round(worst * 100))
PY
}
unseen() {
  local frames worst
  frames=("$OUT/film-$1"/*.png)
  [ -f "${frames[0]}" ] || { fail "$2: the screen was not filmed"; return; }
  worst=$(worst_change "${frames[@]}")
  note "$2: at most $worst% of the screen changed over ${#frames[@]} frames"
  if [ "$worst" -le 12 ]; then pass "$2: Android's panel was never seen"; else fail "$2: the screen changed $worst% (Android's panel seen?)"; fi
  # The picture that differed most, to see what it was.
  if [ "$worst" -gt 12 ]; then
    local f
    for f in "${frames[@]}"; do
      [ "$(worst_change "${frames[0]}" "$f")" = "$worst" ] && { cp "$f" "$OUT/worst-$1.png"; cp "${frames[0]}" "$OUT/before-$1.png"; break; }
    done
  fi
}
log "== Centre contents"
pull_left
is "Centre test message" "A notification shows in the Now list"
if hold_node "Centre test message" && sleep 2 && tap_node "^Snooze 1 hour$"; then
  sleep 3; dump; screen_has "Centre test message" && fail "Snooze left it in the list" || pass "Snooze takes it off the list"
else
  shot no-snooze; fail "No Snooze button"
fi
# The history has a page of its own in Settings.
if open_settings && reach "^Notification history$" && sleep 2 && tap_node "^Start saving$"; then
  sleep 2
  adb shell "cmd notification post -S bigtext -t 'Bank sender' bank-test 'Rs 250 debited from your account'" >/dev/null
  sleep 5
  find_down "Bank sender" && pass "History saves a new notification once turned on" || { shot no-history; fail "The new notification is not in the history"; }
  shot history
  tap_node "Bank sender"; sleep 2
  find_down "Remind me" && pass "An entry opens with reminder, kind and priority" || fail "The history entry did not open"
  shot history-open
else
  shot no-start-saving; fail "No Start saving button"
fi
home; pull_right
# Scrolls down until a node is named $1.
# Control Center keeps most shortcuts in small pages moved sideways, with dots under them. There, the pages are
# turned (back to the first, then on): a swipe up would close the centre.
turn_pages_to() {
  local dots y i
  dots=$(find_node "^Shortcuts, page [0-9]+ of [0-9]+$") || return 2
  y=${dots#* }
  # To the later pages first: a swipe past the first page changes centre. Twice over, as a
  # slow emulator now and then drops a swipe; the page it is on is written down, to tell that from the app's fault.
  for i in left left left right right right left left left; do
    if [ $i = right ]; then adb shell input swipe $((W / 5)) $y $((W * 4 / 5)) $y 300
    else adb shell input swipe $((W * 4 / 5)) $y $((W / 5)) $y 300; fi
    sleep 1; dump
    log "NOTE  looking for $1: swiped $i, $(grep -o 'page [0-9]* of [0-9]*' "$LAST_XML" | head -1 || true)"
    find_node "$1" >/dev/null && return 0
    # Before the first page comes the other centre: straight back.
    find_node "^Shortcuts, page [0-9]+ of [0-9]+$" >/dev/null || slide_left
  done
  return 1
}
scroll_to() {
  local i turned
  dump; find_node "$1" >/dev/null && return 0
  turn_pages_to "$1"; turned=$?
  [ $turned = 2 ] || return $turned
  for i in 1 2 3 4 5 6 7 8 9; do
    dump; find_node "$1" >/dev/null && return 0
    adb shell input swipe $((W / 2)) $((H * 78 / 100)) $((W / 2)) $((H * 38 / 100)) 900; sleep 1
  done
  return 1
}
# Taps it a moment after finding it, when the accessibility service is connected again.
press_() {
  scroll_to "$1" || return 1
  local xy
  xy=$(find_node "$1") || return 1
  sleep 4; adb shell input tap $xy; sleep 2
}
adb shell appops set $PKG WRITE_SETTINGS allow
adb shell cmd notification allow_dnd $PKG
rot=$(setting system accelerometer_rotation)
press_ "^Auto rotate$"; [ "$(setting system accelerometer_rotation)" != "$rot" ] && pass "Auto rotate tile changes the phone" || fail "Auto rotate tile did not change the phone"
press_ "^Auto rotate$"; [ "$(setting system accelerometer_rotation)" = "$rot" ] && pass "Auto rotate tile changes it back" || fail "Auto rotate did not change back"
press_ "^Do not disturb$"; [ "$(setting global zen_mode)" != 0 ] && pass "Do not disturb tile turns it on" || fail "Do not disturb did not turn on"
press_ "^Do not disturb$"; [ "$(setting global zen_mode)" = 0 ] && pass "Do not disturb tile turns it off" || fail "Do not disturb stayed on"
shot controls
# Puts a shortcut on the Control Center: $1 what to type, $2 its name.
add_tile() {
  press_ "^Edit controls$" && sleep 1 && reach "^Search tiles$" && sleep 1 && adb shell input text "$1" && sleep 2 && reach "^Add $2$" && sleep 1
  shot tile-editor
  adb shell input keyevent KEYCODE_ESCAPE; sleep 1
  in_panel || pull_right
  scroll_up; press_ "^Done$"; sleep 1
}
# The switches Android keeps to itself: pressed for us in quick settings.
adb shell settings put secure sysui_qs_tiles "internet,bt,airplane,dark,location,battery"
adb shell cmd statusbar set-tiles "internet,bt,airplane,dark,location,battery" >/dev/null 2>&1
sleep 3
log "NOTE  quick settings tiles: $(setting secure sysui_qs_tiles)"
press_unseen "^Aeroplane mode$" airplane-on
settled global airplane_mode_on 1 && pass "Aeroplane mode turns on from its tile" || { shot quick-airplane; fail "Aeroplane mode did not turn on"; why; }
shade_open && fail "Quick settings stayed open" || pass "Quick settings are closed again"
unseen airplane-on "Aeroplane mode on"
adb logcat -d -s PhoneThemes 2>/dev/null | grep "Quick tap" | tail -6 | while read -r l; do log "NOTE  ${l#*PhoneThemes}"; done
in_panel || pull_right
press_unseen "^Aeroplane mode$" airplane-off
settled global airplane_mode_on 0 && pass "Aeroplane mode turns off from its tile" || { shot quick-airplane-off; fail "Aeroplane mode did not turn off"; why; }
unseen airplane-off "Aeroplane mode off"
# The same switch on the second page of Android's panel.
second="internet,bt,dark,battery,location,rotation,dnd,flashlight,cast,saver,nfc,airplane"
adb shell settings put secure sysui_qs_tiles "$second"
adb shell cmd statusbar set-tiles "$second" >/dev/null 2>&1
sleep 3
in_panel || pull_right
press_unseen "^Aeroplane mode$" second-page
settled global airplane_mode_on 1 && pass "A switch on the second page of Android's panel is pressed" || { fail "The second-page switch was not pressed"; why; }
unseen second-page "Second page"
in_panel || pull_right
press_ "^Aeroplane mode$"; sleep 8
settled global airplane_mode_on 0 && pass "And switched off again" || { fail "Aeroplane mode stayed on"; why; }
# The check must be able to tell the panel apart, or the passes above mean nothing.
in_panel || pull_right
adb exec-out screencap -p >"$OUT/_ours.png"
adb shell cmd statusbar expand-settings; sleep 1
adb exec-out screencap -p >"$OUT/_theirs.png"
seen=$(worst_change "$OUT/_ours.png" "$OUT/_theirs.png")
[ "$seen" -gt 12 ] && pass "The check does notice Android's panel ($seen% differs)" || note "The panel was gone before the check could be tried ($seen%)"
adb shell cmd statusbar collapse; sleep 3
adb shell cmd statusbar set-tiles "internet,bt,airplane,dark,location,battery" >/dev/null 2>&1
home; pull_right
in_panel || pull_right
night() { sh_ cmd uimode night | tr -d '\r'; }
was=$(night); press_ "^Dark mode$"; sleep 7
[ "$(night)" != "$was" ] && pass "Dark mode switches from its tile" || { shot quick-dark; fail "Dark mode did not switch"; why; }
home; pull_right
press_ "^Dark mode$"; sleep 7
home; pull_right
bright=$(setting system screen_brightness)
xy=$(dump; find_node "^Brightness$") && { x=${xy% *}; y=${xy#* }; sleep 4; adb shell input swipe $x $((y - H / 25)) $x $((y + H / 25)) 400; sleep 2; }
[ "$(setting system screen_brightness)" != "$bright" ] && pass "The upright brightness slider changes the phone" || fail "Brightness did not change"
press_ "^Edit controls$" && sleep 1 && back && sleep 2
in_panel && dump && screen_has 'content-desc="Edit controls"' && pass "Back leaves the tile editor, not the panel" || { fail "Back in the tile editor did not return to the controls"; why; }
in_panel || pull_right
add_tile screensh Screenshot
add_tile lock "Lock phone"
shots() { sh_ "ls /sdcard/Pictures/Screenshots 2>/dev/null" | grep -c . ; }
n=$(shots); press_ "^Screenshot$"; sleep 5
[ "$(shots)" -gt "$n" ] && pass "Screenshot tile saves a screenshot" || fail "No screenshot was saved"
in_panel && fail "The panel stayed open for the screenshot" || pass "The panel closes before the screenshot"
home; pull_right
if press_ "^Make QR$"; then
  sleep 1; tap_node "^Make a QR code$" && sleep 1 && adb shell input text "hello" && sleep 2
  shot make-qr
  is 'content-desc="QR code"' "A QR code is drawn for typed text"
  back; sleep 1
else
  shot no-make-qr; fail "No Make QR shortcut"
fi
home; pull_right
if press_ "^Edit controls$" && press_ "^More settings$"; then
  scroll_to "^Screen off after$|^SCREEN OFF AFTER$" && pass "More shows the other settings" || fail "More did not open"
  scroll_to "^This phone$|^THIS PHONE$" && pass "The phone's own details show" || fail "No This phone section"
  shot this-phone
else
  shot no-more; fail "No More settings button"
fi
home; pull_right
add_tile saver "Battery saver"
scroll_to "^Battery saver$" && pass "A shortcut can be added from the search" || { shot no-added-shortcut; fail "The added shortcut is not shown"; }
scroll_up
# A payment scanner is added like any shortcut; its app is not on the emulator, so the press must only not crash.
add_tile phonepe "PhonePe scanner"
if press_ "^PhonePe scanner$"; then sleep 3; alive && pass "A payment scanner shortcut can be added and pressed" || fail "The app stopped at the scanner shortcut"; else fail "No PhonePe scanner shortcut"; fi
home; pull_right
press_ "^Edit controls$" && reach "^Remove Calculator$" && sleep 1
scroll_up; press_ "^Done$"; sleep 1; dump
screen_has 'content-desc="Calculator"' && fail "The removed shortcut is still shown" || pass "A shortcut can be removed"
home; pull_right
# Screen recording: Android's own question, then a video in Movies.
videos() { sh_ "ls /sdcard/Movies/PhoneThemes 2>/dev/null" | grep -c '\.mp4' ; }
n=$(videos)
if press_ "^Screen record$"; then
  sleep 9; shot record-consent
  tap_node "^A single app$|^Share one app$|^Record one app$" && sleep 1 && tap_node "^Entire screen$|^Share entire screen$|^Record entire screen$" && sleep 1
  tap_node "^Start$|^Start now$|^Start recording$|^Share screen$|^Next$"; sleep 6
  shot recording
  in_panel || pull_right
  press_ "^Screen record$"; sleep 5
  [ "$(videos)" -gt "$n" ] && pass "Screen recording saves a video" || fail "No recording was saved"
else
  shot no-record; fail "No Screen record tile"
fi
home; pull_right
if press_ "^Lock phone$"; then
  sleep 3; if locked || [ "$(sh_ dumpsys power | grep -c 'mWakefulness=Awake')" = 0 ]; then pass "Lock tile locks the phone"; else shot lock-tile; fail "Lock tile did not lock"; fi
  adb shell input keyevent KEYCODE_WAKEUP; sleep 1; adb shell wm dismiss-keyguard; sleep 2
else
  shot no-lock-tile; fail "No Lock phone tile"
fi
home; pull_right
home
# Android's panel opened some other way (a phone that handles the status bar itself): taken over.
sleep 5
adb shell cmd statusbar expand-notifications; sleep 6; shot takeover
is "$NC" "Android's panel opened another way is replaced by the theme's"
shade_open && fail "Android's panel stayed open behind" || pass "Android's panel was put away"
adb logcat -d -s PhoneThemes 2>/dev/null | tail -8 | while read -r l; do log "NOTE  ${l#*PhoneThemes}"; done
home

log "== Centres from the home screen itself"
adb shell input swipe $((W / 4)) $((H * 45 / 100)) $((W / 4)) $((H * 75 / 100)) 250; sleep 3
is "$NC" "A swipe down on the left of the home screen opens Notification Center"
slide_left; is "$CC" "Swipe left from there goes to Control Center"
back; sleep 1
adb shell input swipe $((W * 3 / 4)) $((H * 45 / 100)) $((W * 3 / 4)) $((H * 75 / 100)) 250; sleep 3
is "$CC" "A swipe down on the right of the home screen opens Control Center"
back; sleep 1

log "== Lock screen and the switch"
adb shell locksettings set-pin $PIN >/dev/null 2>&1
sleep 6
adb shell input keyevent KEYCODE_SLEEP; sleep 4
adb shell input keyevent KEYCODE_WAKEUP; sleep 3
pull_left; shot pull-on-lock
in_panel && fail "A centre opened on the locked phone" || pass "No centre on the locked phone"
adb shell wm dismiss-keyguard; sleep 1; adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 3
adb shell locksettings clear --old $PIN >/dev/null 2>&1
home; sleep 3
pull_left
is "$NC" "After unlocking the pull works again"
back; sleep 1
if open_settings && tap_node "^Swipe from the top$"; then
  sleep 1; shot swipe-switch-off
  # The emulator sometimes drops a status bar pull: up to six tries, none of which may open a centre.
  for try in 1 2 3 4 5 6; do
    home; pull_left
    in_panel && break
    shade_open && break
    sleep 8
  done
  [ "$try" = 1 ] || log "NOTE  Android's panel needed $try pulls"
  if shade_open && ! in_panel; then pass "Switched off, Android's own panel is back"; else fail "Switched off, the pull still gave $(resumed)"; why; fi
  back; sleep 2; home
  open_settings && tap_node "^Swipe from the top$"
  home; pull_left
  is "$NC" "Switched on again, the theme's centre opens"
else
  shot no-control-settings; fail "No Swipe from the top switch in Settings"
fi
home
fi

########## 4. The lock screen ##########
if want lockscreen; then
log "== Lock screen"
# Android's one-off "Viewing full screen" note would cover the lock screen.
adb shell settings put secure immersive_mode_confirmations confirmed
SERVICE=$PKG/$KIT.LockScreenService
adb shell settings put secure enabled_accessibility_services $SERVICE
adb shell settings put secure accessibility_enabled 1
if open_settings && tap_node "^Customize lock screen$"; then
  sleep 2
  # The switch carries the page's name (the row title is not a button): turns the lock screen on.
  tap_node "^Lock screen$" >/dev/null 2>&1
  sleep 2; shot lock-settings
  expect "Customize" "Lock screen page has Customize"
  if tap_node "^Customize(,|$)"; then
    sleep 3; shot editor-cards
    expect "COLLECTIONS" "The saved screens show as cards"
    tap_node "^Customize$"; sleep 3; shot editor
    if tap_node "^More$"; then
      sleep 2; shot editor-more
      expect "Notifications" "The editor's lists open"
      tap_node "^Clock$"; sleep 2
      for style in "Small on top" "Tall solid" "Tall glass"; do
        if reach "^$style$"; then sleep 2; shot "editor-$(echo "$style" | tr ' A-Z' '-a-z')"; else fail "No $style style"; fi
      done
      back; sleep 1
      tap_node "^Background$"; sleep 2; shot editor-background
      expect "Same as home" "The background pictures are listed"
      back; sleep 1
      tap_node "^Widgets$"; sleep 2
      # The card starts empty: add a row, then take it away.
      reach "^＋ Next event$"; sleep 2; scroll_up
      tap_node "^Remove$"; sleep 2; shot editor-widgets
      find_down "＋ Next event" && pass "A widget can be removed" || fail "The removed widget is not offered again"
      back; sleep 1
      tap_node "^Notifications$"; sleep 2; shot editor-notifications
      find_down "Big music card" && pass "The music card has its own switch" || fail "No Big music card switch"
      back; sleep 1; back; sleep 2
    else
      fail "No More button in the editor"
    fi
    tap_node "^Done$"; sleep 2; tap_node "^Done$"; sleep 2
    expect "Customize" "Done returns to the lock screen page"
  else
    fail "No Customize row"
  fi
else
  fail "Could not open Settings, Lock screen"
fi
home
adb shell "cmd notification post -S bigtext -t 'Lock test sender' lock-test 'Secret code 4821'" >/dev/null
adb shell locksettings set-pin $PIN >/dev/null 2>&1
# Reading the screen pauses accessibility services: give it time to come back before the screen goes off.
sleep 8
sh_ dumpsys accessibility | grep -q "LockScreenService\|Phone Themes lock screen" && pass "Lock screen service on" || fail "Lock screen service not on"
adb shell input keyevent KEYCODE_SLEEP; sleep 5
adb shell input keyevent KEYCODE_WAKEUP; sleep 4
shot lock-screen
# Shown only the first few times the lock screen appears: look now.
expect "Swipe up to unlock" "Lock screen shows how to open"
case "$(resumed)" in *LockScreenActivity*) pass "Our lock screen is in front after waking" ;; *) fail "Lock screen not in front: $(resumed)" ;; esac
# Home while locked leaves for the phone's own screen; the next time the screen goes off, ours must be back.
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell input keyevent KEYCODE_SLEEP; sleep 4
adb shell input keyevent KEYCODE_WAKEUP; sleep 4
case "$(resumed)" in *LockScreenActivity*) pass "Ours is back after Home and screen off" ;; *) fail "After Home the lock screen did not come back: $(resumed)" ;; esac
# With gesture navigation, a swipe from the very bottom must not leave our screen.
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural >/dev/null 2>&1; sleep 6
adb shell input keyevent KEYCODE_SLEEP; sleep 4
adb shell input keyevent KEYCODE_WAKEUP; sleep 4
shot lock-screen-gestures
adb shell input swipe $((W / 2)) $((H - 3)) $((W / 2)) $((H / 2)) 200; sleep 3
shot after-edge-swipe
case "$(resumed)" in *LockScreenActivity*) pass "A swipe from the bottom edge stays on our lock screen" ;; *) fail "A bottom edge swipe left for: $(resumed)" ;; esac
back; sleep 2
shot lock-screen-notification
expect "Shell, [0-9]+ notification" "Lock screen shows which app has a notification"
screen_has "4821|Lock test sender" && fail "The message shows on the lock screen" || pass "The sender and text stay hidden"
adb shell "cmd notification post -t 'Second sender' lock-test-2 'two'" >/dev/null
adb shell "cmd notification post -t 'Third sender' lock-test-3 'three'" >/dev/null
sleep 3; shot notification-stack
dump
if xy=$(find_node "^Shell, [0-9]+ notifications$"); then
  y=${xy#* }
  adb shell input swipe $((W * 85 / 100)) "$y" $((W * 5 / 100)) "$y" 250; sleep 3
  shot swiped-left
  dump; screen_has "Shell, [0-9]+ notification" && fail "A swipe left did not clear the app's notifications" || pass "A swipe left clears them"
else
  fail "No stack of notifications from one app"
fi
adb shell "cmd notification post -t 'Fourth sender' lock-test-4 'four'" >/dev/null
sleep 3
if tap_node "^Clear all notifications$"; then
  sleep 3; shot cleared-all
  dump; screen_has "Shell, [0-9]+ notification" && fail "Clear all left notifications" || pass "Clear all clears them"
else
  fail "No Clear all button"
fi
adb shell input swipe $((W / 2)) $((H * 80 / 100)) $((W / 2)) $((H * 25 / 100)) 250; sleep 3
shot pin-pad
locked && pass "Swiping up asks for the PIN" || fail "Opened without the PIN"
adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 4
shot unlocked
locked && fail "Still locked after the PIN" || pass "The PIN opens the phone"
case "$(resumed)" in *LockScreenActivity*) fail "Lock screen still in front after unlocking" ;; *) pass "Lock screen gone after unlocking" ;; esac
# A tap on a notification card asks for the PIN.
adb shell locksettings set-pin $PIN >/dev/null 2>&1
adb shell "cmd notification post -t 'Tap sender' lock-test-5 'five'" >/dev/null
adb shell input keyevent KEYCODE_SLEEP; sleep 5
adb shell input keyevent KEYCODE_WAKEUP; sleep 4
shot before-tap
if tap_node "^Shell, [0-9]+ notifications?$"; then
  sleep 3; shot tap-pin
  locked && pass "A tapped notification asks for the PIN" || fail "A tapped notification opened without the PIN"
  adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 4
  locked && fail "Still locked after the PIN" || pass "The PIN opens the phone after a tap"
else
  fail "No notification card to tap"
fi
log "== A long list of notifications scrolls"
home
if open_settings && tap_node "^Customize lock screen$" && sleep 2 && tap_node "^Customize(,|$)" && sleep 3 && tap_node "^Customize$" && sleep 3 && tap_node "^More$" && sleep 2 && tap_node "^Notifications$" && sleep 2; then
  reach "^List$"; sleep 1; reach "^Show text$"; sleep 1
  adb shell locksettings set-pin $PIN >/dev/null 2>&1
  home
  for i in 1 2 3 4 5 6 7 8 9; do adb shell "cmd notification post -t 'Listed $i' list-$i 'message $i'" >/dev/null; sleep 1; done
  sleep 6
  adb shell input keyevent KEYCODE_SLEEP; sleep 5; adb shell input keyevent KEYCODE_WAKEUP; sleep 4
  shot list-before
  # A swipe that starts on a card and is long enough to unlock, were it not on the list: the list moves instead.
  # (The list fills roughly 41% to 84% of the height.)
  y_of() { local xy; xy=$(find_node "$1") && echo "${xy#* }" || echo 0; }
  dump; was=$(y_of "Listed 7")
  adb shell input swipe $((W / 2)) $((H * 66 / 100)) $((W / 2)) $((H * 43 / 100)) 500; sleep 3
  shot list-after
  expect "Notifications · " "A swipe up on a long list stays on the lock screen"
  now_at=$(y_of "Listed 7")
  note "Card 'Listed 7' was at $was, is at $now_at"
  # Gone from sight counts as moved: it has left the top.
  [ "$was" -gt 0 ] && [ "$now_at" -lt $((was - 100)) ] && pass "The list moves under the finger" || fail "The list did not move"
  # Above the list, the swipe up still unlocks.
  adb shell input swipe $((W / 2)) $((H * 38 / 100)) $((W / 2)) $((H * 8 / 100)) 250; sleep 3
  shot list-pin
  dump; screen_has "Notifications · " && fail "A swipe up above the list did not ask for the PIN" || pass "A swipe up above the list asks for the PIN"
  adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 4
else
  fail "Could not choose the list of notifications"
fi
adb shell locksettings clear --old $PIN >/dev/null 2>&1
log "== Charging animation"
home
overlay() { sh_ dumpsys window windows | grep -q "PhoneThemesCharging"; }
# The test emulator runs with animations off; turn them on so the moving drawing is what gets tried.
adb shell settings put global animator_duration_scale 1
adb shell dumpsys battery unplug >/dev/null; sleep 5
adb shell dumpsys battery set level 46 >/dev/null
adb shell dumpsys battery set ac 1 >/dev/null; sleep 2
if overlay; then pass "Charger in shows the animation"; else fail "No animation on charger in"; fi
burst charger-in
sleep 5
overlay && fail "The animation did not go away" || pass "The animation goes away by itself"
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3
adb shell dumpsys battery unplug >/dev/null; sleep 1
if overlay; then pass "Charger out shows it over another app"; else fail "No animation on charger out over an app"; fi
burst charger-out
sleep 4
adb shell dumpsys battery reset >/dev/null
home
fi

########## 5. One-tap themes and the phone check ##########
if want themes; then
log "== Themes and phone check"
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put secure enabled_accessibility_services $PKG/$KIT.LockScreenService
adb shell settings put secure accessibility_enabled 1
if open_settings && tap_node "^Phone check$"; then
  sleep 2; shot phone-check
  expect "Battery saving" "Phone check lists what the launcher needs"
  if tap_node "^Lock screen$"; then sleep 2; shot phone-check-lock-on; fi
else
  fail "No Phone check in Settings"
fi
unlock_ours() { adb shell input swipe $((W / 2)) $((H * 80 / 100)) $((W / 2)) $((H * 25 / 100)) 250; sleep 3; adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 4; }
adb shell locksettings set-pin $PIN >/dev/null 2>&1
sleep 8
for theme in Aurora Sunset Forest Midnight Original; do
  lower=$(echo "$theme" | tr 'A-Z' 'a-z')
  if open_settings && tap_node "^Themes$"; then
    sleep 2
    # Original is the theme already on at the start: it is tapped last, after the others.
    if tap_node "^$theme theme$"; then
      sleep 2; shot "theme-$lower-chosen"
      expect "$theme ✓" "$theme is chosen"
    else
      fail "No $theme theme to tap"
      continue
    fi
  else
    fail "Could not open Themes"
    continue
  fi
  home; sleep 1; shot "theme-$lower-home"
  open_drawer; shot "theme-$lower-library"
  home
  adb shell input keyevent KEYCODE_SLEEP; sleep 5
  adb shell input keyevent KEYCODE_WAKEUP; sleep 4
  shot "theme-$lower-lock"
  case "$(resumed)" in *LockScreenActivity*) pass "$theme lock screen shows" ;; *) fail "$theme: lock screen not in front: $(resumed)" ;; esac
  unlock_ours
done
adb shell locksettings clear --old $PIN >/dev/null 2>&1
if open_settings && tap_node "^Themes$"; then
  sleep 2
  tap_node "^Aurora theme$"; sleep 2
  expect "Aurora ✓" "A theme is put on, to be undone"
  adb shell input swipe $((W / 2)) $((H * 75 / 100)) $((W / 2)) $((H * 30 / 100)) 400; sleep 1
  if tap_node "^Undo theme$"; then
    sleep 2; shot theme-undone
    expect "Original ✓" "Undo brings back the theme before"
  else
    fail "No Undo theme"
  fi
fi
home
fi

########## 6. The new APK's native changes, and the newest features ##########
if want newapk; then
log "== New in this APK"
keyboard_away() { sh_ dumpsys input_method | grep -q "mInputShown=true" && back; }
front_is() { local i; for i in 1 2 3 4 5 6 7 8; do resumed | grep -qiE "$1" && return 0; sleep 1; done; return 1; }
search_for() { home; tap_node "^Search apps and web$" || return 1; sleep 2; adb shell input text "$1"; sleep 2; }

# A second app of our own, to rest and to uninstall: the emulator has only system apps.
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
JAR=$(ls "$ANDROID_HOME"/platforms/*/android.jar | sort -V | tail -1)
mkdir -p dummy
cat >dummy/AndroidManifest.xml <<'EOF'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.example.dummybox">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35" />
  <application android:label="Dummy Box" android:hasCode="false">
    <activity android:name="android.app.Activity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>
EOF
"$BT/aapt2" link -o dummy/plain.apk --manifest dummy/AndroidManifest.xml -I "$JAR" &&
  "$BT/zipalign" -f 4 dummy/plain.apk dummy/aligned.apk &&
  keytool -genkeypair -keystore dummy/k.jks -storepass android -keypass android -alias k -keyalg RSA -keysize 2048 -validity 100 -dname CN=Dummy >/dev/null 2>&1 &&
  "$BT/apksigner" sign --ks dummy/k.jks --ks-pass pass:android --out dummy/app.apk dummy/aligned.apk
has_dummy() { sh_ pm list packages com.example.dummybox | grep -q dummybox; }
adb install -r dummy/app.apk >/dev/null 2>&1
has_dummy && pass "Test app installed" || fail "Test app did not install"
sleep 4

log "-- Rest an app"
if { search_for Dummy && see "Top hit" || search_for Dummy; } && hold_node "^Top hit: Dummy Box"; then
  sleep 2; tap_node "^Rest this app"; sleep 2; shot rest-choices
  tap_node "^For 1 hour$"; sleep 2
  expect "Dummy Box, resting" "An app can be rested"
  tap_node "^Top hit: Dummy Box"; sleep 2; shot resting-question
  expect "Dummy Box is resting" "A resting app is asked about first"
  tap_node "^Cancel$"; sleep 2
  expect "Top hit" "Cancel leaves search open"
  tap_node "^Top hit: Dummy Box"; sleep 2; tap_node "^Open anyway$"
  front_is dummybox && pass "Open anyway opens the app" || fail "Open anyway did not open the app (front $(resumed))"
else
  shot rest-no-menu; fail "Could not hold the test app in search"
fi

log "-- Uninstall"
if { search_for Dummy && see "Top hit" || search_for Dummy; } && hold_node "^Top hit: Dummy Box"; then
  sleep 2
  if reach "^Uninstall$"; then
    sleep 3; shot uninstall-box
    front_is "packageinstaller|uninstall" && pass "Uninstall shows Android's own box" || fail "No uninstall box (front $(resumed))"
    tap_node "^(OK|Uninstall|UNINSTALL)$"; sleep 6
    has_dummy && fail "The app is still installed" || pass "The app is uninstalled from that box"
    search_for Dummy; dump; screen_has "Top hit: Dummy Box" && fail "The removed app still shows in search" || pass "The removed app is gone from search"
  else
    shot uninstall-missing; fail "No Uninstall in the menu"
  fi
else
  fail "Could not hold the test app a second time"
fi

log "-- Speak to search"
home
if tap_node "^Search apps and web$" && sleep 2 && tap_node "^Speak to search$"; then
  sleep 6; shot speech-box
  note "Speak to search: front is $(resumed)"
  alive && pass "Speak to search does not stop the app" || fail "The app stopped on Speak to search"
  # Leaving the speech box with Home must not leave the app unable to open things.
  home
  if search_for Settings && tap_node "^Top hit: Settings"; then
    front_is "settings" && pass "Apps still open after the speech box was left" || fail "Nothing opens after the speech box (front $(resumed))"
  else
    fail "Search did not work after the speech box"
  fi
else
  fail "No Speak to search button"
fi

log "-- Holiday, meeting and a declined meeting"
adb shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=test&account_type=LOCAL' --bind account_name:s:test --bind account_type:s:LOCAL --bind name:s:test --bind calendar_displayName:s:Testcal --bind calendar_color:i:255 --bind visible:i:1 --bind sync_events:i:1 --bind calendar_access_level:i:700 --bind ownerAccount:s:test" >/dev/null 2>&1
cal=$(sh_ content query --uri content://com.android.calendar/calendars --projection _id:calendar_displayName | grep "calendar_displayName=Testcal" | sed -E 's/.*_id=([0-9]+).*/\1/' | head -1)
now=$(sh_ date +%s); today=$((now - now % 86400))
# title, begin, end (seconds), all day, then more binds
event() {
  adb shell "content insert --uri 'content://com.android.calendar/events?caller_is_syncadapter=true&account_name=test&account_type=LOCAL' --bind calendar_id:i:$cal --bind title:s:$1 --bind dtstart:l:${2}000 --bind dtend:l:${3}000 --bind allDay:i:$4 --bind eventTimezone:s:UTC $5" >/dev/null 2>&1
}
if [ -z "$cal" ]; then
  fail "Could not make a test calendar"
elif [ "$((now - today))" -gt $((22 * 3600)) ]; then
  note "Too close to midnight on the emulator for the meeting check"
else
  event Holiday "$today" $((today + 86400)) 1 ""
  event Skipped $((now + 1800)) $((now + 3000)) 0 "--bind selfAttendeeStatus:i:2"
  event Standup $((now + 3600)) $((now + 5400)) 0 ""
  sh_ content query --uri content://com.android.calendar/events --projection title:selfAttendeeStatus | while IFS= read -r line; do note "Test event: $line"; done
  adb shell am force-stop $PKG; home; sleep 8; shot calendar-widget
  expect "Standup" "Today's meeting shows although there is a holiday"
  dump; screen_has "Skipped" && fail "A declined meeting shows" || pass "A declined meeting is left out"
fi

log "-- Save and restore"
save_page() { open_settings && reach "^Save and restore" && sleep 2; }
if save_page; then
  shot save-restore
  tap_node "^Save my things"; sleep 6; shot folder-picker
  tap_node "^Documents$" && sleep 3
  tap_node "^(USE THIS FOLDER|Use this folder)$"; sleep 3; shot folder-allow
  tap_node "^(ALLOW|Allow)$"; sleep 5; shot saved
  sh_ ls /sdcard/Documents | grep -q "Phone Themes .*json" && pass "Save my things writes the file" || fail "No saved file in Documents: $(sh_ ls /sdcard/Documents | tr '\n' ' ')"
  expect "Phone Themes [0-9-]+\.json" "The page says what was saved"
  if open_settings && tap_node "^Themes(,|$)" && sleep 2 && tap_node "^Forest theme$"; then
    sleep 2
    save_page; tap_node "^Restore"; sleep 6; shot file-picker
    if tap_node "^Phone Themes [0-9-]+( \\([0-9]+\\))?\\.json$"; then
      sleep 4; shot replace-question
      expect "Replace your things" "Restore asks before replacing"
      tap_node "^Restore$"; sleep 10; shot after-restore
      alive && pass "The app comes back after restoring" || fail "The app stopped after restoring"
      if open_settings && tap_node "^Themes(,|$)"; then
        sleep 2; shot themes-after-restore
        expect "Original ✓" "Restore brings the saved look back"
        dump; screen_has "Undo theme" && fail "Undo theme is left over after a restore" || pass "No Undo theme after a restore"
      else
        fail "Themes did not open after restoring"
      fi
    else
      fail "The saved file is not offered for restoring"
    fi
  else
    fail "Could not change the theme before restoring"
  fi
else
  fail "No Save and restore in Settings"
fi

log "-- Emergency card"
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put secure enabled_accessibility_services $PKG/$KIT.LockScreenService
adb shell settings put secure accessibility_enabled 1
if open_settings && tap_node "^Customize lock screen$"; then
  sleep 2; tap_node "^Lock screen$" >/dev/null 2>&1; sleep 2
  # At the foot of the page: brought well clear of the edge first, where a tap goes to Android's own bar.
  find_down "Emergency card"; scroll_on
  if tap_node "^Emergency card$" && sleep 2 && find_down "Who to call"; then
    scroll_on
    reach "^Who to call$" && sleep 1 && adb shell input text Asha; sleep 1; keyboard_away
    reach "^Their number$" && sleep 2; shot emergency-keyboard
    adb shell input text 5551234; sleep 1; keyboard_away; shot emergency-filled
    adb shell locksettings set-pin $PIN >/dev/null 2>&1
    home; sleep 8
    adb shell input keyevent KEYCODE_SLEEP; sleep 5; adb shell input keyevent KEYCODE_WAKEUP; sleep 4
    shot lock-with-emergency
    if tap_node "^Emergency card$"; then
      sleep 2; shot emergency-open
      expect "Please call: Asha, 5551234" "The card shows who to call"
      tap_node "^Call Asha$"; sleep 6; shot emergency-calling
      state=$(sh_ dumpsys telephony.registry | grep -m1 mCallState | tr -d ' ')
      case "$state" in
        *=[12]) pass "Call places the call from the locked phone" ;;
        *) fail "No call was placed ($state, front $(resumed))" ;;
      esac
      adb shell input keyevent KEYCODE_ENDCALL; sleep 3
    else
      fail "No Emergency button on the lock screen"
    fi
    # The phone may still be hanging up: the PIN is typed again until it is taken.
    for i in 1 2 3 4; do
      adb shell input keyevent KEYCODE_WAKEUP; sleep 2
      locked || break
      adb shell wm dismiss-keyguard; sleep 3
      adb shell input text $PIN; adb shell input keyevent KEYCODE_ENTER; sleep 4
    done
    locked && note "The phone stayed locked after the emergency call"
    adb shell locksettings clear --old $PIN >/dev/null 2>&1
  else
    fail "No Emergency card switch"
  fi
else
  fail "Could not open Settings, Lock screen"
fi

log "-- Another app's widget, with the Clear style"
animations_() { local s; for s in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $s "$1"; done; }
animations_ 0
home; adb shell input swipe $((W / 4)) $((H * 19 / 100)) $((W / 4)) $((H * 19 / 100)) 900; sleep 2; tap_node "^Move widgets$"; sleep 2
tap_node "^Remove .* widget$" && sleep 2
tap_node "^Remove .* widget$" && sleep 2
far_down() { local i; for i in $(seq 1 30); do dump; screen_has "$1" && return 0; adb shell input swipe $((W / 2)) $((H * 85 / 100)) $((W / 2)) $((H * 20 / 100)) 250; sleep 1; done; return 1; }
if tap_node "^Add widget$" && sleep 2 && far_down "Widgets from your apps|[0-9] widgets?\""; then
  scroll_on; shot widgets-from-apps
  # Always the Calendar's widget, found by searching: another app's may open a screen of its own first.
  if reach "^Search apps$" && sleep 1 && adb shell input text Calendar && sleep 2 && { keyboard_away; sleep 1; } && reach "[0-9] widgets?$" && sleep 2 && reach "^Add (?!widget$).+"; then
    sleep 3; shot widget-allow
    tap_node "^(CREATE|Create|ALLOW|Allow)$"; sleep 5
    tap_node "^Done$"; sleep 3; shot hosted-widget-glass
    dump
    if screen_has "Couldn.t add widget"; then
      fail "The other app's widget shows \"Couldn't add widget\""
      note "Widget log: $(adb logcat -d -v brief | grep -E "AppWidgetHostView|use method with RemoteViews|InflateException|ActionException" | head -4 | tr '\n' ' ' | cut -c1-700)"
    elif resumed | grep -q "$PKG"; then
      pass "The other app's widget is drawn"
    else
      fail "Another app's screen was left open after adding its widget: $(resumed)"
    fi
    # Holding beside the Search button.
    settings_beside() { home; dump; local xy; xy=$(find_node "^Search apps and web$") && adb shell input swipe $((W / 10)) "${xy#* }" $((W / 10)) "${xy#* }" 900; sleep 2; see "Phone check"; }
    if settings_beside && tap_node "^Home screen$" && sleep 2 && tap_node "^Look$" && sleep 1 && reach "^Clear$"; then
      sleep 2; home; sleep 4; shot hosted-widget-clear
      alive && pass "Another app's widget works with the Clear style" || fail "The app stopped with the Clear style"
    else
      fail "Could not choose the Clear widget style"
    fi
  else
    shot no-app-widget; fail "Could not add another app's widget"
  fi
else
  shot no-gallery; fail "The widget list did not open"
fi
animations_ 1
home
fi

########## The launcher's recent apps in place of Android's own ##########
# Only when named: it turns a setting on that would change what the other parts see.
if [[ " $ONLY " == *" recents "* ]]; then
log "== Recent apps in place of the phone's own"
adb shell settings put secure enabled_accessibility_services $PKG/$KIT.LockScreenService
adb shell settings put secure accessibility_enabled 1
adb shell appops set $PKG GET_USAGE_STATS allow
home
# The switch, as a person turns it on: hold empty home screen, Home screen, Apps.
adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 3
tap_node "^Home screen" && sleep 2
tap_node "^Apps$" && sleep 2
tap_node "^Replace phone.s recent apps$" && sleep 2
shot recents-switch
screen_has "Usage access and Accessibility are allowed" && pass "The switch is on, with both permissions" || fail "The switch is not on with both permissions"
home
# Reading the screen pauses accessibility services: give it time to come back before each try.
to_recents() { sleep 6; adb logcat -c 2>/dev/null; adb shell input keyevent KEYCODE_APP_SWITCH; sleep 6; }
ours() {
  case "$(resumed)" in *$PKG/*) ;; *) fail "$1: the front is $(resumed)"; why; return 1 ;; esac
  return 0
}
open_apps() { adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3; adb shell am start -a android.intent.action.SHOW_ALARMS >/dev/null 2>&1; sleep 4; }

open_apps; to_recents; shot recents-over-app
ours "Over an app" && { screen_has "Close all" && screen_has "Tap to open" && pass "Over an app: the themed screen shows" || fail "Over an app: the themed screen is not on screen"; }
screen_has "No recent apps" && fail "Used apps are listed as none" || pass "Used apps are listed"
sleep 4; shot recents-stays
screen_has "Close all" && pass "It stays open" || fail "It closed by itself"

tap_node "^App options$" && sleep 2; shot recents-menu
screen_has "App info" && screen_has "\"Close\"" && pass "The menu has App info and Close" || fail "The menu is missing entries"
tap_node "^Close$" && sleep 3; shot recents-closed-one
screen_has "Tap to open|Search" && pass "Close takes one app off" || fail "Close left a broken screen"

home; open_apps; to_recents; shot recents-again
tap_node "^Close all$" && sleep 3; shot recents-close-all
screen_has "Search" && ! screen_has "Close all" && pass "Close all returns to the home screen" || fail "Close all did not return home"

to_recents; shot recents-empty
screen_has "No recent apps" && pass "Nothing left: it says so" || note "Something is listed after Close all"
adb shell input tap $((W / 2)) $((H * 75 / 100)); sleep 3; shot recents-empty-tapped
screen_has "No recent apps" && fail "A tap does not leave the empty screen" || pass "A tap leaves the empty screen"

open_apps; to_recents; ours "Third time" && pass "Opens again after being closed"
home; shot recents-home
screen_has "Close all" && fail "Home does not close it" || pass "Home closes it"

open_apps; to_recents
adb shell input tap $((W / 2)) $((H * 93 / 100)); sleep 3; shot recents-tap-outside
screen_has "Close all" && fail "A tap below the card does not go back" || pass "A tap below the card goes back"
adb logcat -d -v brief -s PhoneThemes 2>/dev/null | grep "recents:" | sort | uniq -c | head -10 | while read -r l; do note "$l"; done
home
fi

########## Every control on every screen (see crawl.py) ##########
for part in crawlhome crawllibrary crawlwidgets crawlsettings crawlpickers crawleditor crawleditormore; do
  if [[ " $ONLY " == *" $part "* ]]; then
    OUT="$OUT" python3 "$(dirname "$0")/crawl.py" "$part" || fail "The $part tester stopped early"
    home
  fi
done

########## Speed, memory and random touches on a full phone (see debug.sh) ##########
if [[ " $ONLY " == *" debug "* ]]; then . "$(dirname "$0")/debug.sh"; fi

########## The steps the owner found not working on the phone (see owner.sh) ##########
if want owner; then . "$(dirname "$0")/owner.sh"; fi

########## Crashes and errors ##########
log "== Crashes"
# After everything this part did: the memory in use, and whether Android ever found the app hanging.
sh_ dumpsys meminfo $PKG | grep -E "TOTAL PSS|Views:" | tr -s ' ' | while read -r l; do note "In use at the end: ${l:0:120}"; done
hung=$(adb logcat -d -v brief ActivityManager:E '*:S' 2>/dev/null | grep -c "ANR in $PKG")
[ "$hung" = 0 ] && pass "Never found hanging" || fail "Android found the app hanging $hung time(s)"
c=$(crash_count)
[ "$c" = 0 ] && pass "No crashes" || fail "$c crash(es): see crash.txt"
adb logcat -b crash -d >"$OUT/crash.txt" 2>&1
adb logcat -d -v time >"$OUT/logcat.txt" 2>&1
grep -E "ReactNativeJS|$KIT|PhoneThemes|AndroidRuntime" "$OUT/logcat.txt" >"$OUT/logcat-app.txt"
grep -c "ReactNativeJS.*Error\|E ReactNativeJS" "$OUT/logcat.txt" | xargs -I{} note "{} JavaScript error lines in the log"
log "== Done: $(grep -c '^PASS' "$REPORT") passed, $(grep -c '^FAIL' "$REPORT") failed"
exit 0
