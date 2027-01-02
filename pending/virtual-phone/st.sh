# st.sh [lines]: how both phones' runs stand
export S=${S:-$(cd "$(dirname "$0")" && pwd)}
for i in 1 2; do f=$(readlink -f $S/run-$i.txt); echo "-- phone $i $(basename $f)"; grep -E "PASS|FAIL|eye:|Trace|^done|^==|crashes" $f | cut -c1-${2:-210} | tail -${1:-6}; done; date -u +%T
