# half.sh port apk part…: helpers and launcher onto the phone on <port>, then these parts of the bulk test
export S=${S:?folder with the copy of this directory} ANDROID_SERIAL=emulator-$1; A="$S/sdk/platform-tools/adb -s $ANDROID_SERIAL"; P=$1 K=$2; shift 2; cd $S
if [ -n "$K" ]; then for f in pillbox alarmclock quietbox calculator; do $A install --no-incremental -r -g $S/pillbox/$f.apk 2>&1 | tail -1; done; bash ready.sh $P $K
  # Compiled as a whole: interpreted, as after every install, it stood still for ten seconds at a time.
  $A shell 'cmd package compile -m speed -f com.phonethemes.launcher; am force-stop com.phonethemes.launcher'; bash on.sh; date -u +%T; fi
$A shell 'dumpsys battery set ac 1; dumpsys battery set status 3; logcat -G 16M'
($A logcat -v time > $S/log-$P.txt 2>&1 & echo $! > $S/log-$P.pid)
python3 t_rec.py "$@"; echo "end $(date -u +%T)"; kill $(cat $S/log-$P.pid)
