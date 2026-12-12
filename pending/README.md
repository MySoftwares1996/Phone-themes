# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Nothing is parked right now. The last APK build applied the instant toggles
(Wi-Fi, Bluetooth, Airplane mode, Location and Battery saver are flipped by the
top-swipe service tapping the real quick-settings tile).
