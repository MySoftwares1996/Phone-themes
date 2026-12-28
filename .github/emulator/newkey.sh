#!/bin/bash
# Does an APK signed with the owner's private key install over the one the phone has (public debug key) and keep its
# data? old.apk and new.apk are the same build, signed the two ways. Report in out/report.txt.
set -u
PKG=com.phonethemes.launcher
OUT=out
mkdir -p "$OUT"
: >"$OUT/report.txt"
log() { echo "$*" | tee -a "$OUT/report.txt"; }
check() { if [ "$1" = 0 ]; then log "PASS  $2"; else log "FAIL  $2"; fi; }
sh_() { adb shell "$@" 2>/dev/null | tr -d '\r'; }
start() {
  adb logcat -c
  sh_ monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
  sleep 12
  adb logcat -d -b crash >"$OUT/crash-${1// /-}.txt"
  [ -n "$(sh_ pidof $PKG)" ] && ! grep -q "$PKG" "$OUT/crash-${1// /-}.txt"
  rc=$?
  check $rc "$1: the app starts and stays open"
  # Why not, in the report itself.
  [ $rc = 0 ] || grep -E "FATAL|Exception|Error|signal|backtrace|#0[0-9]" "$OUT/crash-${1// /-}.txt" | head -15 | sed 's/^/NOTE  /' | tee -a "$OUT/report.txt"
}
installed() { sh_ dumpsys package $PKG | grep -m1 firstInstallTime; }

adb install old.apk >"$OUT/install-old.txt" 2>&1
check $? "the APK with the old key installs"
start "old key"
adb root >/dev/null && sleep 3 && adb wait-for-device
sh_ "mkdir -p /data/data/$PKG/files && echo keep-me > /data/data/$PKG/files/newkey-marker && chown -R \$(stat -c %U /data/data/$PKG):\$(stat -c %G /data/data/$PKG) /data/data/$PKG/files"
first=$(installed)
files=$(sh_ "cd /data/data/$PKG && find files shared_prefs databases -type f | sort")

adb install -r new.apk >"$OUT/install-new.txt" 2>&1
rc=$?
check $rc "the APK with the new key installs over it ($(tail -1 "$OUT/install-new.txt"))"
[ "$(sh_ cat /data/data/$PKG/files/newkey-marker)" = keep-me ]
check $? "data is still there after the update"
[ "$(installed)" = "$first" ]
check $? "it was an update, not a fresh install"
missing=$(comm -23 <(echo "$files") <(sh_ "cd /data/data/$PKG && find files shared_prefs databases -type f | sort"))
[ -z "$missing" ]
check $? "no data file went missing ${missing}"
start "new key"

adb install -r new.apk >"$OUT/install-again.txt" 2>&1
check $? "a later APK with the new key installs over it"
# Expected to be refused: once on the new key, the phone no longer takes APKs signed with the public one.
! adb install -r old.apk >"$OUT/install-back.txt" 2>&1
check $? "an APK with the old public key is now refused"
grep -q '^FAIL' "$OUT/report.txt" && exit 1
exit 0
