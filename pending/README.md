# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Nothing is parked right now. The last APK build applied: app shortcuts in the
icon menu, notification pictures, sender photos, progress bars and snooze.

Ideas that need native code and are not written yet: a Recent apps list that
includes apps opened outside this launcher (needs the "Usage access" special
permission), real widgets from other apps (AppWidgetHost), more control tiles.
