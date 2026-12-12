# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Nothing is parked right now.

The latest APK build applied: SIM signal bars and the call pill (`getCellularStatus`, `getPhoneCallStatus`), the
status row over every app (`StatusStrip.kt`), the call audio route picker (earpiece / speaker / Bluetooth / wired),
and conference calls with the "they put you on hold" indicator.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost); a list of connected sound
output devices for the control centre.
