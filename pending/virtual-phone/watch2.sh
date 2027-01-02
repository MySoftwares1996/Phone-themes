#!/usr/bin/env bash
# Ends when a test that ended since now has a FAIL in it, when $1 tests have ended, or when a queue has nothing left. Prints what ended.
export S=${S:-$(cd "$(dirname "$0")" && pwd)}; cd $S; most=${1:-6}
a=$(wc -l < ran-1.txt); b=$(wc -l < ran-2.txt)
# Nothing in the list, and nothing of it running.
idle() { [ "$(grep -c . q-$1.txt)" = 0 ] && ! pgrep -P "$(pgrep -f "queue3.sh $1" | head -1)" timeout >/dev/null; }
while true; do
  new=$( { tail -n +$((a+1)) ran-1.txt; tail -n +$((b+1)) ran-2.txt; } | awk '{print $2}')
  n=0; bad=""
  for t in $new; do n=$((n+1)); grep -qa "FAIL\|Traceback" $t.txt 2>/dev/null && bad="$bad $t"; done
  left1=$(grep -c . q-1.txt); left2=$(grep -c . q-2.txt)
  if [ -n "$bad" ] || [ $n -ge $most ] || idle 1 || idle 2; then
    date -u +%T; echo "ended:" $new; echo "with a fault:$bad"; for t in $new; do echo "== $t: $(grep -ca PASS $t.txt) passed"; grep -a "FAIL\|Traceback" $t.txt | cut -c1-260; done; echo "left: $left1 and $left2"; exit 0
  fi
  sleep 20
done
