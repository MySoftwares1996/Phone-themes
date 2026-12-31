# goon.sh <1|2>: goes on with that phone's queue once the one before has ended ("stop", or its time was over), for as long as this computer runs.
export S=/tmp/claude-0/s/310474761129/scratchpad; cd $S; port=$([ $1 = 1 ] && echo 5556 || echo 5558)
busy() { pgrep -f "^bash queue.sh $1$" >/dev/null && return 0; for p in $(pgrep -f "^python3 -u"); do tr '\0' '\n' < /proc/$p/environ 2>/dev/null | grep -q "ANDROID_SERIAL=emulator-$port" && return 0; done; return 1; }
while busy $1; do sleep 1; done
sed -i '1{/^stop$/d}' q-$1.txt
exec bash $S/queue.sh $1
