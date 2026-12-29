#!/bin/bash
# Everything that changed, once, on one phone, with one line of result for each: bulk.sh port. About ten minutes; no repeats.
export ANDROID_SERIAL=emulator-$1; cd $S
say() { grep -E 'PASS|FAIL|Error' $1 | tr '\n' ' ' | cut -c1-300; echo; }
timeout 170 python3 -u renew.py 0.2 0.8 1.6 > b1.txt 2>&1; echo "a centre pulled as the last one goes: $(say b1.txt)"
timeout 150 python3 -u blurlog.py 4 > b2.txt 2>&1; echo "blur: $(grep -cE '^PASS' b2.txt) right, $(grep -cE '^FAIL' b2.txt) wrong"
timeout 240 python3 -u t_pill.py hidden > b3.txt 2>&1; echo "an app off in the pill: $(say b3.txt)"
timeout 200 python3 -u homepics.py home > b4.txt 2>&1; echo "Home's pictures: $(grep -E 'all there|FAIL' b4.txt)"
timeout 200 python3 -u sizes.py large > b6.txt 2>&1; echo "everything large: $(grep -c ' px\|large' b6.txt) looks, see snap/sizes-large.png"
BAR=136 timeout 420 python3 -u stress.py 2912 6 > b5.txt 2>&1; echo "random use: $(tail -1 b5.txt)"
echo "crashes: $($S/sdk/platform-tools/adb shell "logcat -b crash -d | grep -c 'Process: com.phonethemes'")"
