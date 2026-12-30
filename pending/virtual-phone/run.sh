# run.sh <phone 1|2> <log name> <script> <parts…>: one test in the background on that phone, its lines in $S/<log>.txt; run-<phone>.txt points to it.
n=$1; l=$2; shift 2; echo "$l $(date +%s)" >> $S/starts.txt; p=$([ $n = 1 ] && echo 5556 || echo 5558); ln -sfn $S/$l.txt $S/run-$n.txt; s=$1; shift
export ANDROID_SERIAL=emulator-$p; cd $S; setsid nohup timeout 2400 python3 -u $s "$@" > $S/$l.txt 2>&1 &
