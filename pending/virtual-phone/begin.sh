# begin.sh <1|2>: once the phone shows its home screen and the build is there: the helper apps onto it, then its queue.
export S=/tmp/claude-0/s/310474761129/scratchpad; cd $S; n=$1; p=$([ $n = 1 ] && echo 5556 || echo 5558); A="$S/sdk/platform-tools/adb -s emulator-$p"
until grep -q "first screen" start-$n.log && [ -s glass2.apk ] && ! pgrep -f GradleWrapperMain >/dev/null; do sleep 3; done
$A shell 'settings put global hide_error_dialogs 1; dumpsys battery set ac 1; dumpsys battery set status 3'
for f in pillbox alarmclock; do $A install --no-incremental -r -g pillbox/$f.apk 2>&1 | tail -1; done
echo "$(date +%T) helpers on, queue begins"; exec bash $S/queue.sh $n
