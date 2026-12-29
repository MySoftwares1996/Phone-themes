# notes.sh n [from]: n test messages, as from the shell.
A="$S/sdk/platform-tools/adb -s ${ANDROID_SERIAL:-emulator-5554}"; f=${2:-1}
$A shell "i=$f; while [ \$i -lt $(( f + $1 )) ]; do su 2000 cmd notification post -t \"Message_\$i\" tag\$i \"This_is_test_message_\$i\" >/dev/null 2>&1; i=\$((i+1)); done; dumpsys notification --noredact | grep -c 'pkg=com.android.shell'"
