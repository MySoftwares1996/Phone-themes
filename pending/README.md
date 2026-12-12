# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now:
- `status-strip-steady.patch`: the status row over other apps flashed on and off instead of staying. Its own window
  and floating chips (the screen recorder timer) were counted as "the home screen is in front", which took the strip
  down again. Only real screens (Activities) now decide that, the strip is hidden from accessibility events, and a
  failed read no longer removes it. Needs an APK build.
- `silent-notifications.patch`: the notification centre skipped ongoing and foreground-service notifications (Caller ID
  is active, "In office", screen recording...) that Android's own panel lists under "Silent". They are now passed on
  with a `silent` flag (low importance or ongoing); the launcher's own service notifications stay out. The "Silent"
  section in the notification centre is already in the app and appears once this is built. Notifications whose
  app left the plain title/text empty (sale and promo apps with a custom layout) were dropped; they now show as the
  app name with "Tap to open". Needs an APK build.

The latest APK build applied: SIM signal bars and the call pill (`getCellularStatus`, `getPhoneCallStatus`), the
status row over every app (`StatusStrip.kt`), the call audio route picker (earpiece / speaker / Bluetooth / wired),
and conference calls with the "they put you on hold" indicator.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost); a list of connected sound
output devices for the control centre.
