# go.sh <apk or ""> [part ...]: the helpers and the launcher onto the phone, then the one bulk test (t_rec.py); with "" only the test
export S=${S:?folder with the copy of this directory} ANDROID_SERIAL=${ANDROID_SERIAL:-emulator-5556}; A="$S/sdk/platform-tools/adb -s $ANDROID_SERIAL"; APK=$1; shift
if [ -n "$APK" ]; then
  for f in $S/pillbox/pillbox.apk $S/pillbox/alarmclock.apk $S/pillbox/quietbox.apk $S/pillbox/calculator.apk; do $A install --no-incremental -r -g $f 2>&1 | tail -1; done
  bash $S/ready.sh ${ANDROID_SERIAL#emulator-} $APK
fi
$A shell 'dumpsys battery set ac 1; dumpsys battery set status 3'
cd $S; python3 $S/t_rec.py "$@"; echo "end $(date -u +%T)"
