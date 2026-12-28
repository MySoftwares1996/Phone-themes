#!/usr/bin/env bash
# Quick check, about a minute: bash scripts/check.sh
#   1. TypeScript  2. Lint  3. Logic and render tests (Jest)  4. The production Android bundle builds
# It never starts an emulator or an APK build. Native behaviour (widgets from other apps, the swipe down) still needs the
# emulator test or the phone. Also prints the native fingerprint: it must stay equal to the installed APK's, or
# over-the-air updates stop reaching the phone.
cd "$(dirname "$0")/.." || exit 1
failed=0
OUT=$(mktemp -d)
step() {
  local name=$1; shift
  local t0=$SECONDS
  if "$@" >"$OUT/log" 2>&1; then
    echo "PASS  $name ($((SECONDS - t0)) s)"
  else
    echo "FAIL  $name ($((SECONDS - t0)) s)"
    tail -n 40 "$OUT/log" | sed 's/^/      /'
    failed=1
  fi
}
step "TypeScript" npx tsc --noEmit
step "Lint" npx expo lint --no-cache
step "Tests (Jest)" npx jest --ci
step "Android bundle builds" npx expo export --platform android --output-dir "$OUT/bundle"
fp=$(npx expo-updates fingerprint:generate --platform android 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin)['hash'])" 2>/dev/null)
echo "NOTE  Native fingerprint: ${fp:-unknown} (the first 8 characters name the APK it belongs to)"
rm -rf "$OUT"
[ "$failed" = 0 ] && echo "ALL PASSED" || echo "FAILED"
exit "$failed"
