# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `instant-toggles.patch` – Wi-Fi, Bluetooth, Airplane mode, Location and
  Battery saver flip straight from the control centre: the top-swipe
  accessibility service opens Android's quick settings, taps the real tile and
  closes the panel, then checks the switch really changed (otherwise the app
  falls back to opening the settings panel). Needs "Swipe from the very top"
  switched on. The JavaScript side is already in the app and ignores the
  missing native function until an APK with this patch is installed.
  Written without a local Android build, so it is compiled by the APK workflow
  only; try it on a phone before relying on it. Quick-settings tile names differ
  between phones, which is why the fallback exists.
