# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Nothing is parked right now. The last APK build applied: app shortcuts, rich
notifications and snooze, Hotspot/NFC/Dark theme tiles, Usage-access Recents, and
the Glow icon colors.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost).
