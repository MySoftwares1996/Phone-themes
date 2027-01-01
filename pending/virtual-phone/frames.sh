# frames.sh <port> [seconds]: how many pictures each window of the app draws in that time while nobody touches it.
A="$S/sdk/platform-tools/adb -s emulator-$1"; g(){ timeout 40 $A shell 'dumpsys -t 30 gfxinfo com.phonethemes.launcher' | awk '/^Window: /{w=$2} /Total frames rendered/{t=$4; print (w==""?"all":w), t; w=""}'; }
g > $S/f1.txt; sleep ${2:-15}; g > $S/f2.txt; paste $S/f1.txt $S/f2.txt | awk '{print $4-$2, $1}'
