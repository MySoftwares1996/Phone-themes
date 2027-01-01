# who.sh <port> [seconds]: which windows of the app put new pictures on the screen while nobody touches it (buffers per layer).
A="$S/sdk/platform-tools/adb -s emulator-$1"; g(){ timeout 40 $A shell 'dumpsys -t 30 SurfaceFlinger --frontend 2>/dev/null; dumpsys -t 30 SurfaceFlinger' | grep -aoE "(name=|Layer )[^ ]*.{0,90}|frame[ =]?[a-zA-Z]*[=:]? ?[0-9]+|mCurrentFrameNumber=[0-9]+" ; }
timeout 40 $A shell 'dumpsys -t 30 SurfaceFlinger' > $S/w1.txt; sleep ${2:-12}; timeout 40 $A shell 'dumpsys -t 30 SurfaceFlinger' > $S/w2.txt; wc -l $S/w1.txt
