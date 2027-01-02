# queue3.sh <phone 1|2>: takes the lines of $S/q-<phone>.txt one after the other ("log script part part…"; "fit apk" installs a build; "stop" ends), so that no phone waits for me. What passed and failed is written into the project (testing/status.py read).
n=$1; p=$([ $n = 1 ] && echo 5556 || echo 5558); q=$S/q-$n.txt; touch $q; export ANDROID_SERIAL=emulator-$p; cd $S
while true; do
  # Without its phone it waits, or every test would be ticked off in a second.
  [ "$(timeout 30 $S/sdk/platform-tools/adb -s emulator-$p get-state 2>/dev/null)" = device ] || { sleep 5; continue; }
  l=$(head -1 $q); if [ -z "$l" ]; then sleep 2; continue; fi
  sed -i 1d $q; set -- $l
  case $1 in stop) echo "$(date +%T) stop" >> $S/ran-$n.txt; exit;; fit) MOVE=${3:-0} bash $S/fit.sh $p $2 > $S/fit-$n.txt 2>&1; echo "$(date +%T) $l" >> $S/ran-$n.txt; continue;; wait) while pgrep -f "$2" >/dev/null; do sleep 1; done; continue;; esac
  g=$1; s=$2; shift 2; echo "$g $(date +%s)" >> $S/starts.txt; ln -sfn $S/$g.txt $S/run-$n.txt; { echo "command: $s $*"; timeout 2400 python3 -u $s "$@"; } > $S/$g.txt 2>&1; echo "$(date +%T) $l" >> $S/ran-$n.txt; python3 ${PROJECT:-/home/user/Phone-themes}/testing/status.py read $S/$g.txt >> $S/ran-$n.txt 2>&1
done
