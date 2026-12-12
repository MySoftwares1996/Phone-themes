# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

The instant toggles were applied in the last APK build
(Wi-Fi, Bluetooth, Airplane mode, Location and Battery saver are flipped by the
top-swipe service tapping the real quick-settings tile).

- `auto-brightness.patch` – adds `setAutoBrightness(on)`. Moving the control
  centre's brightness slider switches auto-brightness off (Android has no way to
  keep it on while setting a level), so the control centre gets an "Auto
  brightness" tile that switches it back on. Until an APK with this patch is
  installed the tile opens the Display settings page instead.
