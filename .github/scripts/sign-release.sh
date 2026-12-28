#!/usr/bin/env bash
# Re-signs a release APK with the owner's private key, with a rotation record from the public debug key, so it
# installs over the app signed with that debug key (audit PT-02). Usage: sign-release.sh app.apk [apksigner args]
#
# From repository secrets: SIGNING_KEYSTORE_B64 (the keystore, base64), SIGNING_STORE_PASSWORD, SIGNING_KEY_ALIAS.
# The keystore must use one password for itself and its key. With none of the three set, the APK is left as it is.
# Once a phone has taken a re-signed APK, every later one needs the same private key.
set -euo pipefail

apk="$1"
shift

if [ -z "${SIGNING_KEYSTORE_B64:-}${SIGNING_STORE_PASSWORD:-}${SIGNING_KEY_ALIAS:-}" ]; then
  echo "::warning::No private signing key is set: the APK is signed with the public debug key."
  exit 0
fi
# Half set up is a mistake to stop at, not a reason to ship the public key.
: "${SIGNING_KEYSTORE_B64:?is not set}" "${SIGNING_STORE_PASSWORD:?is not set}" "${SIGNING_KEY_ALIAS:?is not set}"
export SIGNING_STORE_PASSWORD

debug="${DEBUG_KEYSTORE:-android/app/debug.keystore}"
tools="${APKSIGNER:-$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
printf '%s' "$SIGNING_KEYSTORE_B64" | base64 -d > "$work/release.keystore"

old=(--ks "$debug" --ks-pass pass:android --ks-key-alias androiddebugkey)
new=(--ks "$work/release.keystore" --ks-pass env:SIGNING_STORE_PASSWORD --ks-key-alias "$SIGNING_KEY_ALIAS")

# The old key may still be named as this app's past signer: no shared data or logins. It does keep "permission":
# the installed app owns a permission of its own (androidx declares one), and without this Android refuses the
# update as a duplicate (INSTALL_FAILED_DUPLICATE_PERMISSION).
"$tools" rotate --out "$work/lineage" \
  --old-signer "${old[@]}" --set-shared-uid false --set-permission true --set-auth false \
  --new-signer "${new[@]}"
"$tools" sign "${old[@]}" --next-signer "${new[@]}" --lineage "$work/lineage" "$@" "$apk"
"$tools" verify "$@" "$apk"
echo "Signed with the private key."
