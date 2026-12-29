# The "debug" part of run.sh: a phone with a lakh of calls, thousands of contacts and many notifications, then every
# main movement measured (slow and frozen frames), the memory before and after each is done many times, and thousands
# of random touches. Uses run.sh's helpers. The emulator draws without a graphics chip, so how many frames are late is
# noted, not judged; what is judged is the app stopping, hanging, freezing for long, or growing in memory.

DIAL=$PKG/com.mysoftwares.dialer.DialerActivity
mem() { sh_ dumpsys meminfo $PKG >"$OUT/_mem.txt"; }
mem_of() { grep -oE "$1:? +[0-9]+" "$OUT/_mem.txt" | head -1 | grep -oE '[0-9]+$'; }
frames_start() { sh_ dumpsys gfxinfo $PKG reset >/dev/null; adb logcat -c 2>/dev/null; }
# $1 what was done. Frames of every window of the app, and how long its main thread was held up at worst.
frames_end() {
  local g total late p50 p90 p99 frozen held anr
  sh_ dumpsys gfxinfo $PKG >"$OUT/_gfx.txt"
  g() { grep -m1 "$1" "$OUT/_gfx.txt" | grep -oE '[0-9.]+' | head -1; }
  total=$(g "Total frames rendered"); late=$(grep -m1 "Janky frames:" "$OUT/_gfx.txt" | sed 's/.*(\(.*\))/\1/')
  p50=$(grep -m1 "^50th percentile" "$OUT/_gfx.txt" | grep -oE '[0-9]+ms'); p90=$(grep -m1 "^90th percentile" "$OUT/_gfx.txt" | grep -oE '[0-9]+ms'); p99=$(grep -m1 "^99th percentile" "$OUT/_gfx.txt" | grep -oE '[0-9]+ms')
  held=$(adb logcat -d -v brief Choreographer:I '*:S' 2>/dev/null | grep "($(printf '%5s' "$(sh_ pidof $PKG | cut -d' ' -f1)"))" | grep -oE 'Skipped [0-9]+' | grep -oE '[0-9]+' | sort -n | tail -1)
  anr=$(adb logcat -d -v brief ActivityManager:E '*:S' 2>/dev/null | grep -c "ANR in $PKG")
  note "$1: ${total:-0} frames, half within ${p50:-?}, 9 of 10 within ${p90:-?}, 99 of 100 within ${p99:-?}, late ${late:-?}; longest hold-up of the main thread ${held:-0} frames"
  [ "$anr" = 0 ] || fail "$1: Android says the app is not responding"
  # 120 frames is two seconds.
  [ "${held:-0}" -lt 120 ] || fail "$1: the app stood still for $((held * 16)) ms"
  alive || fail "$1: the app stopped"
}
measured() { local what=$1; shift; frames_start; "$@" >/dev/null 2>&1; sleep 1; frames_end "$what"; }

log "== Debug: a full phone"
adb root >/dev/null 2>&1; sleep 4; adb wait-for-device
if [ "$(sh_ id -u)" = 0 ]; then
  # Every permission a phone app has; the call list and the contacts are written straight into Android's own.
  for p in READ_CALL_LOG WRITE_CALL_LOG READ_CONTACTS WRITE_CONTACTS CALL_PHONE READ_PHONE_STATE POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$p 2>/dev/null; done
  adb shell cmd role add-role-holder android.app.role.DIALER $PKG >/dev/null 2>&1
  sh_ content query --uri content://call_log/calls --projection _id >/dev/null
  sh_ content query --uri content://com.android.contacts/raw_contacts --projection _id >/dev/null
  sh_ content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: >/dev/null
  sh_ content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Ravi_Kumar >/dev/null
  sh_ content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:9000000000 --bind data2:i:2 >/dev/null
  sleep 3
  D=/data/data/com.android.providers.contacts/databases
  cat >"$OUT/_calls.sql" <<'SQL'
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000)
INSERT INTO calls (number, presentation, date, duration, type, new, is_read, features, name)
SELECT CASE WHEN i % 50 = 0 THEN '' WHEN i % 3 THEN '+9190000' || substr('00000' || (i % 40), -5) ELSE '0' || (9000000000 + (i * 7919) % 900000) END,
  CASE WHEN i % 50 = 0 THEN 3 ELSE 1 END, (strftime('%s', 'now') - i * 630) * 1000, (i * 37) % 900, 1 + i % 3, 0, 1, 0, NULL FROM n;
SQL
  cat >"$OUT/_people.sql" <<'SQL'
WITH RECURSIVE n(i) AS (SELECT 1000 UNION ALL SELECT i + 1 FROM n WHERE i < 5999)
INSERT INTO raw_contacts (_id, account_id, contact_id, aggregation_needed, display_name, display_name_alt, sort_key, sort_key_alt, version, dirty, deleted)
SELECT i, (SELECT min(_id) FROM accounts), i, 0, w, w, w, w, 1, 0, 0 FROM (SELECT i, CASE i % 6 WHEN 0 THEN 'Ravi' WHEN 1 THEN 'Lakshmi' WHEN 2 THEN 'Suresh' WHEN 3 THEN 'Anjali' WHEN 4 THEN 'Venkat' ELSE 'Divya' END || ' Test ' || i AS w FROM n);
INSERT INTO contacts (_id, name_raw_contact_id, has_phone_number, lookup) SELECT _id, _id, 1, 'test' || _id FROM raw_contacts WHERE _id >= 1000;
INSERT INTO data (raw_contact_id, mimetype_id, is_primary, is_super_primary, data_version, data1, data2)
SELECT _id, (SELECT _id FROM mimetypes WHERE mimetype = 'vnd.android.cursor.item/phone_v2'), 0, 0, 0, '+9190000' || substr('00000' || (_id - 1000), -5), 2 FROM raw_contacts WHERE _id >= 1000;
INSERT INTO data (raw_contact_id, mimetype_id, is_primary, is_super_primary, data_version, data1)
SELECT _id, (SELECT _id FROM mimetypes WHERE mimetype = 'vnd.android.cursor.item/name'), 0, 0, 0, display_name FROM raw_contacts WHERE _id >= 1000;
INSERT OR IGNORE INTO default_directory (_id) SELECT _id FROM contacts;
INSERT OR IGNORE INTO visible_contacts (_id) SELECT _id FROM contacts;
SQL
  for f in _calls _people; do adb push "$OUT/$f.sql" /data/local/tmp/$f.sql >/dev/null; done
  adb shell am force-stop com.android.providers.contacts
  e1=$(adb shell "sqlite3 $D/calllog.db < /data/local/tmp/_calls.sql" 2>&1 | tr -d '\r' | head -3)
  e2=$(adb shell "sqlite3 $D/contacts2.db < /data/local/tmp/_people.sql" 2>&1 | tr -d '\r' | head -3)
  adb shell am force-stop com.android.providers.contacts; sleep 2
  note "Calls on the phone: $(sh_ "sqlite3 $D/calllog.db 'select count(*) from calls'")${e1:+ ($e1)}; contacts: $(sh_ "sqlite3 $D/contacts2.db 'select count(*) from contacts'")${e2:+ ($e2)}"
else
  note "No root on this emulator: measured with an empty call list"
fi
for i in $(seq 1 45); do echo "cmd notification post -S bigtext -t 'Sender $i' debug-$i 'Message number $i with a few more words in it, as people write' >/dev/null"; done >"$OUT/_notes.sh"
adb push "$OUT/_notes.sh" /data/local/tmp/notes.sh >/dev/null; adb shell sh /data/local/tmp/notes.sh; sleep 4
adb shell settings put secure enabled_accessibility_services $PKG/$KIT.LockScreenService
adb shell settings put secure accessibility_enabled 1
adb shell settings put global animator_duration_scale 1
adb shell settings put global window_animation_scale 1
adb shell settings put global transition_animation_scale 1

log "== Debug: every movement measured"
adb shell am force-stop $PKG; sleep 2; adb logcat -c 2>/dev/null
note "Cold start: $(sh_ am start -W -c android.intent.category.HOME -a android.intent.action.MAIN | grep -E "TotalTime|WaitTime" | tr '\n' ' ')"
sleep 6; home; sleep 2
up() { adb shell input swipe $((W / 2)) $((H * 70 / 100)) $((W / 2)) $((H * 20 / 100)) 200; }
down() { adb shell input swipe $((W / 2)) $((H * 25 / 100)) $((W / 2)) $((H * 80 / 100)) 200; }
library() { local i; for i in 1 2 3; do up; sleep 1.2; back; done; }
library_scroll() { up; sleep 1; local i; for i in 1 2 3; do up; sleep 0.6; done; for i in 1 2 3; do down; sleep 0.6; done; home; }
centre_() { local i; for i in 1 2 3; do adb shell input swipe "$1" $((H * 45 / 100)) "$1" $((H * 75 / 100)) 250; sleep 1.5; back; done; }
notes_scroll() { adb shell input swipe $((W / 4)) $((H * 45 / 100)) $((W / 4)) $((H * 75 / 100)) 250; sleep 2; local i; for i in 1 2 3 4; do adb shell input swipe $((W / 2)) $((H * 80 / 100)) $((W / 2)) $((H * 35 / 100)) 200; sleep 0.6; done; for i in 1 2 3; do down; sleep 0.5; done; back; home; }
settings_() { local i; for i in 1 2; do adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 1.5; up; sleep 0.6; up; sleep 0.6; down; down; sleep 0.5; home; done; }
edit_() { adb shell input swipe $((W / 4)) $((H * 19 / 100)) $((W / 4)) $((H * 19 / 100)) 900; sleep 2; home; }
measured "App Library opens and closes" library
measured "App Library scrolls" library_scroll
measured "Notification Center opens and closes" centre_ $((W / 4))
measured "Notification Center scrolls, 45 notifications" notes_scroll
measured "Control Center opens and closes" centre_ $((W * 3 / 4))
measured "Settings open and scroll" settings_
measured "A widget is held" edit_
shot debug-home

log "== Debug: the phone app with a lakh of calls"
adb logcat -c 2>/dev/null
note "Opens in: $(sh_ am start -W -n $DIAL | grep -E "TotalTime" | tr '\n' ' ')"
sleep 6; dump
# The welcome page asks once.
for i in 1 2 3 4; do
  tap_node "^(Skip|Not now|Later|Continue|Allow|Get started|While using the app)$" || break
  sleep 2
done
case "$(resumed)" in *DialerActivity*) ;; *) sh_ am start -n $DIAL >/dev/null; sleep 3 ;; esac
sleep 4; shot debug-dialer
fling() { local i; for i in 1 2 3 4 5 6; do adb shell input swipe $((W / 2)) $((H * 75 / 100)) $((W / 2)) $((H * 25 / 100)) 150; sleep 0.7; done; for i in 1 2 3; do down; sleep 0.5; done; }
for tab in Recents Contacts Keypad; do
  frames_start
  if tap_node "^$tab"; then
    sleep 3; shot "debug-dialer-$tab"
    [ $tab = Keypad ] || fling
    frames_end "Dialer: $tab"
  else
    note "Dialer: no tab called $tab"
  fi
done
tap_node "^Contacts" && sleep 2 && tap_node "^Search" && sleep 1 && { frames_start; adb shell input text "lakshmi"; sleep 2; shot debug-dialer-search; frames_end "Dialer: search among the contacts"; }
home

log "== Debug: memory after doing it again and again"
round_() { up; sleep 0.8; back; adb shell input swipe $((W / 4)) $((H * 45 / 100)) $((W / 4)) $((H * 75 / 100)) 250; sleep 1; back; adb shell input swipe $((W * 3 / 4)) $((H * 45 / 100)) $((W * 3 / 4)) $((H * 75 / 100)) 250; sleep 1; back; adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 1; adb shell input keyevent KEYCODE_HOME; sleep 0.8; }
rounds() { local i; for i in $(seq 1 "$1"); do round_; done; adb shell am send-trim-memory $PKG RUNNING_CRITICAL 2>/dev/null; sleep 4; mem; }
rounds 5; pss=$(mem_of "TOTAL PSS"); views=$(mem_of "Views"); roots=$(mem_of "ViewRootImpl"); acts=$(mem_of "Activities")
rounds 25; pss2=$(mem_of "TOTAL PSS"); views2=$(mem_of "Views"); roots2=$(mem_of "ViewRootImpl"); acts2=$(mem_of "Activities")
note "Memory after 5 rounds: $((${pss:-0} / 1024)) MB, $views views, $roots windows, $acts screens; after 30: $((${pss2:-0} / 1024)) MB, $views2 views, $roots2 windows, $acts2 screens"
[ "${pss2:-0}" -le $((${pss:-0} * 130 / 100 + 20480)) ] && pass "Memory does not grow with use" || fail "Memory grew from $((pss / 1024)) to $((pss2 / 1024)) MB in 25 rounds"
[ "${views2:-0}" -le $((${views:-0} * 130 / 100 + 100)) ] && pass "No screens are left behind" || fail "Views left behind: $views before, $views2 after 25 rounds"
[ "${acts2:-0}" -le $((${acts:-0} + 1)) ] && pass "No Android screen is kept" || fail "Android screens kept: $acts before, $acts2 after"

log "== Debug: random touches"
adb logcat -c 2>/dev/null
# Where the app stood when Android gave it up: its main thread, and what had the focus.
hung_at() {
  { echo "-- focus"; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|mFocusedWindow" | head -6
    echo "-- last"; adb shell dumpsys activity lastanr | head -40
    echo "-- main thread"; adb shell 'f=$(ls -t /data/anr/* 2>/dev/null | head -1); grep -n -m1 "Cmd line: '$PKG'" "$f"; sed -n "/Cmd line: '$PKG'/,/^----- end/p" "$f" | sed -n "/^\"main\"/,/^$/p" | head -70'
    echo "-- log"; adb logcat -d -v time 2>/dev/null | grep -E "PhoneThemes|ActivityTaskManager|InputDispatcher|WindowManager|am_anr|ReactNativeJS" | tail -60
  } 2>/dev/null | tr -d '\r' | cut -c1-260 | sed 's/^/HUNG  /'
}
for seed in 11 42 2026; do
  timeout 200 adb shell monkey -p $PKG -c android.intent.category.HOME -c android.intent.category.LAUNCHER -c android.intent.category.DEFAULT -s $seed --throttle 60 --pct-syskeys 0 --pct-appswitch 3 --pct-anyevent 0 --ignore-security-exceptions 1500 >"$OUT/_monkey-$seed.txt" 2>&1
  adb shell am kill-all >/dev/null 2>&1
  if grep -qE "CRASH: $PKG|NOT RESPONDING: $PKG" "$OUT/_monkey-$seed.txt"; then
    [ "$(grep -c "NOT RESPONDING: $PKG" "$OUT/_monkey-$seed.txt")" = 0 ] || hung_at
    fail "Random touches (seed $seed): $(grep -A3 -E "CRASH: $PKG|NOT RESPONDING: $PKG" "$OUT/_monkey-$seed.txt" | tr '\n' ' ' | cut -c1-400)"
  else
    pass "Random touches (seed $seed): $(grep -oE "Events injected: [0-9]+" "$OUT/_monkey-$seed.txt" || echo "stopped early"), no crash or hang"
  fi
  adb shell pkill -f com.android.commands.monkey 2>/dev/null
  home
done
# A page the touches opened, or a switch they turned, must not have broken the home screen.
adb shell settings put system accelerometer_rotation 0; adb shell cmd uimode night yes >/dev/null
home; sleep 2; shot debug-after-touches
adb logcat -d -v brief ReactNativeJS:E '*:S' 2>/dev/null | grep -E '^[EF]/' | sort | uniq -c | sort -rn | head -5 | while read -r l; do fail "JavaScript error in the random touches: ${l:0:260}"; done
