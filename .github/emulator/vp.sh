#!/bin/bash
# The tests of pending/virtual-phone on GitHub's emulator (with KVM: many times faster than the session's own machine). One group
# of them per part ("vp…", see GROUPS); each part has its own emulator. Logs and pictures go into out/, a line per test into
# out/report.txt. Started by run.sh when ONLY names a part beginning with "vp".
set -u
P=$PWD; OUT=$P/${OUT:-out}; mkdir -p "$OUT"; REPORT=$OUT/report.txt; : > "$REPORT"
export S=$P/vpwork PROJECT=$P ANDROID_SERIAL=emulator-5554
mkdir -p "$S"; cp -r "$P/pending/virtual-phone/." "$S/"; ln -sfn "$ANDROID_HOME" "$S/sdk"; cd "$S"; mkdir -p snap host
say() { echo "$(date +%T) $*" | tee -a "$REPORT"; }

declare -A PARTS_OF=(
  [vpcc]="m-mine:cc2.py:mine m-scan:cc2.py:scan m-record:cc2.py:record m-volume:cc2.py:volume m-edit:cc2.py:edit"
  [vprecents]="z1-over:t_phone.py:overlist q13-split:t_rec.py:setup,split q21-open:t_rec.py:opening,centres"
  [vpwidgets]="h-edit:w1.py:edit h-photos:w1.py:photos,unhost z2-wall:wall.py:mended"
  [vpdrawer]="i-list:start.py:list,lockcheck i4-groups:lib.py:groups d-bank:start.py:bank"
  [vpsettings]="b3-edit2:t_new.py:edit2 pmx:pmx.py:enable f-every:every.py:y z3-every:every.py:r z5-small:small.py: z6-large:dark.py:large"
  [vpside]="k-side:t_side.py:setup,start,record,centre_stop,clean"
  [vpfilms]="s-land:t_land.py:hint,pause,forget"
  [vpdec]="v-dec:t_dec.py:swipe,light v6-copy:t_copy.py:lean,copy,both,clean"
  [vprandom]="u1-random:stress.py:11,15 u2-random:stress.py:22,15"
  # One check each, so that all that are open run at once, each on its own phone (owner's wish, 2 Jan).
  [vplock]="d8-lock:start.py:lockcheck"
  [vpbank]="d10-bank:start.py:bank"
  [vpwedit]="h21-second:w1.py:second h21-edit:w1.py:edit"
  [vpwphotos]="h23-photos:w1.py:photos,unhost"
  [vpgroups]="i4-groups:lib.py:groups"
  [vprecorder]="k-side:t_side.py:setup,start,record,centre_stop,clean"
  [vpccmine]="m-mine:cc2.py:mine"
  [vpccrec]="m-record:cc2.py:record"
  [vpfilmpause]="s8-pause:t_land.py:pause"
  [vpfilmstop]="s8-stop:t_land.py:stop"
  [vprandoma]="u1-random:stress.py:11,15"
  [vprandomb]="u2-random:stress.py:22,15"
  # The same two, under other names: with the parked native changes beside a run without them (a part's name is its queue).
  [vpbara]="u1-random:stress.py:11,15"
  [vpbarb]="u2-random:stress.py:22,15"
  # The bar over the home screen, as a picture, under two names so that two runs side by side do not stop each other (today's
  # APK and the parked changes). Only letters: the workflow drops every other sign from a part's name.
  [vpbarlook]="z3-barlook:t_barlook.py:home,back"
  [vpbarlooknow]="z3-barlook:t_barlook.py:home,back"
  # The Control Center pulled down and swiped up at once, twenty times: today's APK beside the parked changes.
  [vpcentreup]="z4-centreup:t_centreup.py:many"
  [vpcentreupnow]="z4-centreup:t_centreup.py:many"
  [vplight]="v3-light:t_dec.py:light"
  [vpover]="z1-setup:t_rec.py:setup z1-over:t_phone.py:overlist"
  [vpwall]="z2-several:wall.py:several z2-wall:wall.py:mended"
  [vpevery]="z3-every:every.py:r"
  [vpsmall]="z5-small:small.py:"
  [vplarge]="z6-large:dark.py:large"
)
part=$(printf '%s' "$ONLY" | tr ' ' '\n' | grep -m1 '^vp')
list=${PARTS_OF[$part]:-}; [ -n "$list" ] || { say "FAIL  no such group: $part (there are: ${!PARTS_OF[*]})"; exit 1; }

# The tools the helpers are made with.
SM=$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager
[ -d "$ANDROID_HOME/build-tools/36.0.0" ] || yes | $SM "build-tools;36.0.0" > /dev/null 2>&1
ls -d "$ANDROID_HOME"/platforms/android-3[5-7]* > /dev/null 2>&1 || yes | $SM "platforms;android-36" > /dev/null 2>&1
bash first.sh small > "$OUT/first.txt" 2>&1; say "helpers: $(ls pillbox/*.apk films/*.apk eyes/eyes.dex 2>/dev/null | wc -l) made"

# The phone as first.sh sets it up: like the owner's, with the helper apps, the eye and the test build.
A="adb -s $ANDROID_SERIAL"; cp "$P/${APK:-app.apk}" test.apk
$A root > /dev/null; sleep 3
$A shell "settings put global verifier_verify_adb_installs 0; settings put global package_verifier_enable 0; settings put global hide_error_dialogs 1; dumpsys battery set ac 1; dumpsys battery set status 3; for p in $(tr ' ' '\n' < heavy.txt | grep -vE 'permission|nexuslauncher|chrome' | tr '\n' ' '); do pm disable-user --user 0 \$p >/dev/null 2>&1; done"
for f in pillbox/pillbox pillbox/alarmclock pillbox/gallery pillbox/gallery2 pillbox/quietbox pillbox/calculator films/films; do [ -f $f.apk ] && $A install --no-incremental -r -g $f.apk 2>&1 | tail -1; done
case $part in vpfilm*) ;; *) $A shell pm disable-user --user 0 com.example.films > /dev/null 2>&1;; esac
$A push eyes/eyes.dex /data/local/tmp/eyes.dex | tail -1; $A install --no-incremental -r -g test.apk 2>&1 | tail -1
$A shell "wm size 1080x2374; wm density 480; cmd overlay enable com.android.internal.display.cutout.emulation.hole; settings put secure screensaver_enabled 0; cmd role add-role-holder android.app.role.HOME com.phonethemes.launcher; dumpsys deviceidle whitelist +com.phonethemes.launcher >/dev/null; locksettings set-disabled false; appops set com.phonethemes.launcher WRITE_SETTINGS allow; settings put secure stylus_handwriting_enabled 0; settings put secure stylus_handwriting_onboarding_shown 1"
bash fit.sh 5554 test.apk > "$OUT/fit.txt" 2>&1; sleep 30
$A shell "input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME"; sleep 10
timeout 600 python3 -u settle.py > "$OUT/settle.txt" 2>&1
say "phone ready"

for t in $list; do
  IFS=: read -r name script args <<< "$t"
  # Each test starts on the theme's own home screen, never on one of Android's (owner's rule: only the theme's screens).
  # The theme as home app and its service on, where an earlier test or the phone took them away.
  $A shell "cmd role add-role-holder android.app.role.HOME com.phonethemes.launcher; cmd package set-home-activity com.phonethemes.launcher/.MainActivity" > /dev/null 2>&1
  case "$($A shell settings get secure enabled_accessibility_services)" in *phonethemes*) ;; *) bash on.sh > /dev/null 2>&1;; esac
  $A shell "input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME" > /dev/null 2>&1; sleep 3
  front=$($A shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | grep -o '[a-z0-9.]*/[A-Za-z0-9.$]*')
  case $front in com.phonethemes.launcher/*) ;; *) $A shell "am start -a android.intent.action.MAIN -c android.intent.category.HOME -n com.phonethemes.launcher/.MainActivity" > /dev/null 2>&1; sleep 5;; esac
  say "start $name: $script ${args//,/ } (in front: ${front:-?})"
  { echo "command: $script ${args//,/ }"; timeout 1500 python3 -u "$script" ${args//,/ }; } > "$OUT/$name.txt" 2>&1
  grep -E ' (PASS|FAIL) ' "$OUT/$name.txt" | sed "s/^/  $name /" | cut -c1-300 | tee -a "$REPORT"
done
mkdir -p "$OUT/snap"; cp snap/*.png "$OUT/snap/" 2>/dev/null
say "end: $(grep -c ' PASS ' "$REPORT") PASS, $(grep -c ' FAIL ' "$REPORT") FAIL"
