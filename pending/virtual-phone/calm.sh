: ${S:?a folder outside the project}; A=$S/sdk/platform-tools/adb
L=$(tr ' ' '\n' <$S/heavy.txt | grep -vE "permission|nexuslauncher" | tr '\n' ' ')
$A shell "settings put global verifier_verify_adb_installs 0; settings put global package_verifier_enable 0; settings put global window_animation_scale 1; for p in $L; do pm disable-user --user 0 \$p >/dev/null 2>&1; done; pm list packages -d | wc -l"
$A install --no-incremental -r -g $S/pillbox/pillbox.apk; echo "pillbox $?"
$A install --no-incremental -r -g $S/build/app/android/app/build/outputs/apk/release/app-release.apk; echo "app $?"
$A shell uptime
