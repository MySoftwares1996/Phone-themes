# What the runs of the recent apps say: faults, the card tests, the end of each run. Lines already there at the start are not told.
cd $S; L="rec-three1 rec-first4 ph-many2 ph-flight2 two-lock4 one-lockph1 rec-all1 ph-many1 ph-flight1 two-call3 rec-first2 rec-quick3 rec-mute5 rec-foot1 rec-turns1 rec-renew1 rec-more3 rec-all1 rec-more2"; T0=$(date -d "-4 min" +%s)
see() { for f in $L; do [ -e $f.txt ] && [ $(stat -c %Y $f.txt) -gt $T0 ] && grep -aE "FAIL|card opens|first card|closed app|Traceback|Error:|^done" $f.txt | sed "s/^/$f /" | cut -c1-210; done | sort -u; tail -1 ran-1.txt | sed 's/^/ran1 /'; tail -1 ran-2.txt | sed 's/^/ran2 /'; }
see > mon5.was
for k in $(seq 215); do see > mon5.now; grep -avxFf mon5.was mon5.now; cat mon5.now >> mon5.was; sleep 8; done
