# st.sh [lines]: how both phones' runs stand
S=${S:-/tmp/claude-0/s/310474761129/scratchpad}
for i in 1 2; do f=$(readlink -f $S/run-$i.txt); echo "-- phone $i $(basename $f)"; grep -E "PASS|FAIL|eye:|Trace|^done|^==|crashes" $f | cut -c1-${2:-210} | tail -${1:-6}; done; date -u +%T
