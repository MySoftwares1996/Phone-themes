# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now: nothing.

Applied in the latest APK build: the steadier status row over other apps,
and the notification centre passing on ongoing / "Silent" notifications and sale or promo notifications that have no
plain title or text.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost); a list of connected sound
output devices for the control centre.

Parked now (after the 6c4d5776 build):
- `sampler-guard.patch`: the status bar's colour reading could stay blocked for good if one screenshot never came
  back, and it read the screen every 1.5 s (a full-screen copy each time). It now gives up on a stuck reading after
  5 s and reads every 4 s. Needs an APK build (change the runtime), so it waits for the next one.
