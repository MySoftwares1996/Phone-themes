# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now: nothing.

Applied in the latest APK build: the steadier status row over other apps (only real screens decide when it shows),
and the notification centre passing on ongoing / "Silent" notifications and sale or promo notifications that have no
plain title or text.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost); a list of connected sound
output devices for the control centre.
